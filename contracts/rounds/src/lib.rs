//! Up or Down. Everybody's money for one round goes into one pot. Those who were right get theirs back and share what
//! the others put in. Nobody owns this contract and nobody can change it: Stellar's clock closes the betting,
//! Reflector's public price decides, and anybody may end a round, because its money only goes where its bets said.
//!
//! Reflector's price of a moment is the average of the five minutes before it. So betting closes five minutes before a
//! round starts: every price that counts is made after the last bet, and nobody can have seen part of it.
#![no_std]
mod types;

use soroban_sdk::{
    contract, contractimpl, panic_with_error, token::TokenClient, vec, xdr::ScErrorType, Address, Env,
    IntoVal, Symbol, TryFromVal, Val, Vec,
};
pub use types::*;

const DAY: u64 = 86_400;
/// How often Reflector has a price, and how long one takes to make.
const STEP: u64 = 300;
/// A price older than this is late: two steps and a minute.
const LATE: u64 = 660;
/// In thousandths. Reflector's price moves at most a tenth in one step.
const JUMP: i128 = 99;
/// Minutes a round can run.
const LENGTHS: [u32; 5] = [5, 15, 60, 240, 1_440];
/// Of what's won, never of what was put in, in hundredths.
const OURS: i128 = 3;
const MOST_ROUNDS: u32 = 20;
/// Blocks in 120 days, at one every five seconds.
const KEEP: u32 = 120 * 17_280;

#[contract]
pub struct Rounds;

#[contractimpl]
impl Rounds {
    pub fn __constructor(env: Env, terms: Terms) {
        if terms.least <= 0 || terms.most < terms.least {
            panic_with_error!(&env, Refusal::TooLittle);
        }
        env.storage().instance().set(&Slot::Terms, &terms);
    }

    /// Puts this much on each side of a round, on top of what's there. It can't be taken back. `to` is paid when it
    /// ends, and it's part of what `who` approves.
    pub fn bet(
        env: Env,
        who: Address,
        round: Round,
        up: i128,
        down: i128,
        to: Address,
    ) -> Result<Stake, Refusal> {
        who.require_auth();
        let terms = Self::terms(env.clone());
        let (now, closes) = (env.ledger().timestamp(), closes(&round)?);
        if now >= closes {
            return Err(Refusal::TooLate);
        }
        // One round of each length takes bets at a time, so everybody meets in the same one.
        if closes - now > length(&round) {
            return Err(Refusal::TooEarly);
        }
        // Money sent to either of these stays there for good.
        if to == env.current_contract_address() || to == terms.coin {
            return Err(Refusal::NoWayBack);
        }
        calm(&env, &terms.oracle, &round.0)?;
        // A day is longer than Reflector remembers. So whoever bets on tomorrow's round writes down where today's began.
        let today = Round(round.0.clone(), round.1, round.2 - length(&round));
        if length(&round) == DAY && Self::pot(env.clone(), today.clone()).is_some() {
            let _ = Self::mark(env.clone(), today.0.clone(), today.2 - STEP);
            let _ = Self::mark(env.clone(), today.0, today.2);
        }
        if up < 0 || down < 0 || up + down < terms.least {
            return Err(Refusal::TooLittle);
        }

        let mine = Slot::Stake(round.clone(), who.clone());
        let mut stake = get(&env, &mine).unwrap_or(Stake { up: 0, down: 0, to: to.clone() });
        stake = Stake { up: stake.up + up, down: stake.down + down, to };
        if stake.up + stake.down > terms.most {
            return Err(Refusal::TooMuch);
        }
        let (list, mut rounds) = (Slot::In(who.clone()), rounds(&env, &who));
        if !rounds.contains(&round) {
            if rounds.len() >= MOST_ROUNDS {
                return Err(Refusal::TooMany);
            }
            rounds.push_back(round.clone());
            put(&env, &list, &rounds);
        }
        let mut pot = Self::pot(env.clone(), round.clone()).unwrap_or(Pot {
            up: 0,
            down: 0,
            from: 0,
            to: 0,
            went: Went::Open,
            waiting: 0,
            left: 0,
        });
        pot.up += up;
        pot.down += down;
        pot.left += up + down;
        put(&env, &mine, &stake);
        put(&env, &Slot::Pot(round.clone()), &pot);
        env.deployer().extend_ttl_for_contract_instance(env.current_contract_address(), KEEP / 4, KEEP);

        TokenClient::new(&env, &terms.coin).transfer(&who, env.current_contract_address(), &(up + down));
        let Stake { up, down, to } = stake.clone();
        Placed { who, round, up, down, to, pot_up: pot.up, pot_down: pot.down }.publish(&env);
        Ok(stake)
    }

    /// Writes a public price down for good, because Reflector only remembers the last 21 hours. Anybody may.
    pub fn mark(env: Env, coin: Symbol, time: u64) -> Result<i128, Refusal> {
        let price = price(&env, &Self::terms(env.clone()).oracle, &coin, time)?.ok_or(Refusal::NoPrice)?;
        put(&env, &Slot::Price(coin, time), &price);
        Ok(price)
    }

    /// Decides a round. Anybody may, and once it's decided it stays that way.
    pub fn end(env: Env, round: Round) -> Result<Pot, Refusal> {
        let mut pot = Self::pot(env.clone(), round.clone()).ok_or(Refusal::NoSuchRound)?;
        if pot.went != Went::Open {
            return Ok(pot);
        }
        pot.went = if pot.up == 0 || pot.down == 0 {
            // Nobody on the other side, and nobody can come any more. No reason to keep their money until the end.
            if env.ledger().timestamp() < closes(&round)? {
                return Err(Refusal::TooEarly);
            }
            Went::Back
        } else {
            let oracle = Self::terms(env.clone()).oracle;
            let from = price(&env, &oracle, &round.0, round.2)?;
            // Where it began may only be part of a fall that everybody saw before the betting closed.
            let before = price(&env, &oracle, &round.0, round.2 - STEP)?;
            let to = match from {
                Some(_) => price(&env, &oracle, &round.0, round.2 + length(&round))?,
                None => None,
            };
            (pot.from, pot.to) = (from.unwrap_or(0), to.unwrap_or(0));
            match (from, to) {
                (Some(from), _) if before.is_some_and(|before| jumps(before, from)) => Went::Back,
                (Some(from), Some(to)) if to > from => Went::Up,
                (Some(from), Some(to)) if to < from => Went::Down,
                _ => Went::Back,
            }
        };
        pot.waiting = match pot.went {
            Went::Up => pot.up,
            Went::Down => pot.down,
            _ => pot.up + pot.down,
        };
        put(&env, &Slot::Pot(round.clone()), &pot);
        Ended { round, from: pot.from, to: pot.to, went: pot.went }.publish(&env);
        Ok(pot)
    }

    /// Sends each of these people what's theirs, and decides the round first if nobody has. Anybody may, for as many
    /// people as fit into one transaction. Somebody who isn't in it, or was paid already, is skipped.
    pub fn pay(env: Env, round: Round, people: Vec<Address>) -> Result<Pot, Refusal> {
        let terms = Self::terms(env.clone());
        let mut pot = Self::end(env.clone(), round.clone())?;
        for who in people.iter() {
            let mine = Slot::Stake(round.clone(), who.clone());
            let Some(Stake { up, down, to }) = get(&env, &mine) else { continue };
            env.storage().persistent().remove(&mine);
            leave(&env, &who, &round);
            let (right, got) = share(&pot, up, down);
            pot.waiting -= right;
            pot.left -= got;
            if got > 0 {
                give(&env, &terms.coin, &to, got);
            }
            Paid { who, round: round.clone(), up, down, went: pot.went, got }.publish(&env);
        }
        // Everybody who gets something has it. What's left is our part and what rounding left over.
        if pot.waiting == 0 && pot.left > 0 {
            give(&env, &terms.coin, &terms.house, pot.left);
            pot.left = 0;
        }
        put(&env, &Slot::Pot(round), &pot);
        Ok(pot)
    }

    /// Sends an address what it couldn't take before. Anybody may, because it goes nowhere else.
    pub fn collect(env: Env, to: Address) -> Result<i128, Refusal> {
        let slot = Slot::Unpaid(to.clone());
        let amount: i128 = get(&env, &slot).ok_or(Refusal::NothingWaits)?;
        env.storage().persistent().remove(&slot);
        let coin = TokenClient::new(&env, &Self::terms(env.clone()).coin);
        coin.transfer(&env.current_contract_address(), &to, &amount);
        Ok(amount)
    }

    pub fn terms(env: Env) -> Terms {
        env.storage().instance().get(&Slot::Terms).unwrap()
    }

    pub fn pot(env: Env, round: Round) -> Option<Pot> {
        get(&env, &Slot::Pot(round))
    }

    /// Everything somebody has in rounds right now.
    pub fn stakes(env: Env, who: Address) -> Vec<(Round, Stake)> {
        let mut all = Vec::new(&env);
        for round in rounds(&env, &who).iter() {
            if let Some(stake) = get(&env, &Slot::Stake(round.clone(), who.clone())) {
                all.push_back((round, stake));
            }
        }
        all
    }

    pub fn unpaid(env: Env, to: Address) -> i128 {
        get(&env, &Slot::Unpaid(to)).unwrap_or(0)
    }
}

fn get<T: TryFromVal<Env, Val>>(env: &Env, slot: &Slot) -> Option<T> {
    env.storage().persistent().get(slot)
}

/// Money is never kept where Stellar deletes things. What nobody touches for months falls asleep and can be woken.
fn put<T: IntoVal<Env, Val>>(env: &Env, slot: &Slot, value: &T) {
    env.storage().persistent().set(slot, value);
    env.storage().persistent().extend_ttl(slot, KEEP / 4, KEEP);
}

fn rounds(env: &Env, who: &Address) -> Vec<Round> {
    get(env, &Slot::In(who.clone())).unwrap_or(Vec::new(env))
}

fn leave(env: &Env, who: &Address, round: &Round) {
    let (list, mut rounds) = (Slot::In(who.clone()), rounds(env, who));
    if let Some(at) = rounds.first_index_of(round) {
        rounds.remove(at);
    }
    if rounds.is_empty() {
        env.storage().persistent().remove(&list);
    } else {
        put(env, &list, &rounds);
    }
}

/// In seconds.
fn length(round: &Round) -> u64 {
    u64::from(round.1) * 60
}

fn closes(round: &Round) -> Result<u64, Refusal> {
    if !LENGTHS.contains(&round.1) || round.2 < DAY || !round.2.is_multiple_of(length(round)) {
        return Err(Refusal::NoSuchRound);
    }
    Ok(round.2 - STEP)
}

/// How much of `waiting` somebody's bet is, and what they get.
fn share(pot: &Pot, up: i128, down: i128) -> (i128, i128) {
    let wins =
        |mine: i128, right: i128, wrong: i128| (mine, mine + (wrong - wrong * OURS / 100) * mine / right);
    match pot.went {
        Went::Up => wins(up, pot.up, pot.down),
        Went::Down => wins(down, pot.down, pot.up),
        _ => (up + down, up + down),
    }
}

/// Somebody who can't be paid never stops the others: it waits under their address. Only the coin's own no counts, such
/// as no place for it. Anything else stops everything, so nobody can push a winner's money aside with a transaction
/// that leaves out what paying them needs.
fn give(env: &Env, coin: &Address, to: &Address, amount: i128) {
    match TokenClient::new(env, coin).try_transfer(&env.current_contract_address(), to, &amount) {
        Ok(Ok(())) => {}
        Err(Ok(no)) if no.is_type(ScErrorType::Contract) => {
            let slot = Slot::Unpaid(to.clone());
            let before: i128 = get(env, &slot).unwrap_or(0);
            put(env, &slot, &(before + amount));
            Waits { to: to.clone(), amount }.publish(env);
        }
        _ => panic_with_error!(env, Refusal::NotSent),
    }
}

fn ask<T: TryFromVal<Env, Val>>(env: &Env, oracle: &Address, what: &str, args: Vec<Val>) -> T {
    env.invoke_contract(oracle, &Symbol::new(env, what), args)
}

fn asset(env: &Env, coin: &Symbol) -> Val {
    Asset::Other(coin.clone()).into_val(env)
}

/// The public price of a moment. None when there will never be one, and then nobody can win or lose by it. A question
/// that fails is not a None: it stops everything, so a loser can't make a price disappear by how they ask.
fn price(env: &Env, oracle: &Address, coin: &Symbol, time: u64) -> Result<Option<i128>, Refusal> {
    if let Some(price) = get(env, &Slot::Price(coin.clone(), time)) {
        return Ok(Some(price));
    }
    let now = env.ledger().timestamp();
    if time > now {
        return Err(Refusal::TooEarly);
    }
    // Long forgotten there. Not asking means that money comes back even if Reflector is gone one day.
    if now - time > 30 * DAY {
        return Ok(None);
    }
    let said: Option<Price> = ask(env, oracle, "price", vec![env, asset(env, coin), time.into_val(env)]);
    match said {
        Some(p) if p.price > 0 && p.timestamp == time => Ok(Some(p.price)),
        // Reflector only ever writes forward, so what's missing behind its last price stays missing.
        _ if ask::<u64>(env, oracle, "last_timestamp", vec![env]) >= time || now - time > DAY => Ok(None),
        _ => Err(Refusal::TooEarly),
    }
}

/// As far as Reflector lets a price go in one step. The rest of the way comes in the next ones, so everybody knows
/// which way those go.
fn jumps(old: i128, new: i128) -> bool {
    (new - old).abs() * 1_000 >= old * JUMP
}

/// Whether the public price is there and moves as usual. Without this, whoever bets last could know more than the rest.
fn calm(env: &Env, oracle: &Address, coin: &Symbol) -> Result<(), Refusal> {
    let last: Option<Vec<Price>> =
        ask(env, oracle, "prices", vec![env, asset(env, coin), 2_u32.into_val(env)]);
    let last = last.ok_or(Refusal::NoPrice)?;
    let (Some(new), Some(old)) = (last.get(0), last.get(1)) else { return Err(Refusal::NoPrice) };
    if new.price <= 0 || old.price <= 0 || new.timestamp + LATE < env.ledger().timestamp() {
        return Err(Refusal::NoPrice);
    }
    if jumps(old.price, new.price) {
        return Err(Refusal::Jumping);
    }
    Ok(())
}
