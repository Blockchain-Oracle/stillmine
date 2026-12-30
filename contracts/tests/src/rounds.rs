//! Up or Down, tried against the compiled contract: who wins what, when betting closes, and everything somebody could
//! try who wants more than their part. Reflector is played by `Feed`, which keeps its rules: it only writes forward,
//! and forgets after 256 steps.
use crate::cost::asks;
use crate::world::{Signer::*, *};
use soroban_sdk::{
    contractimpl, contracttype, symbol_short,
    testutils::{Address as _, EnvTestConfig, IssuerFlags, Ledger as _},
    token::{StellarAssetClient, TokenClient},
    vec, Address, Env, IntoVal, Symbol, Vec,
};

pub mod contract {
    soroban_sdk::contractimport!(file = "../target/wasm32v1-none/release/rounds.wasm");
}
use self::contract::{Client, Pot, Refusal, Round, Stake, Terms, Went};

#[contracttype]
pub enum Asset {
    Stellar(Address),
    Other(Symbol),
}
#[contracttype]
#[derive(Clone)]
pub struct Price {
    pub price: i128,
    pub timestamp: u64,
}
#[soroban_sdk::contract]
pub struct Feed;
#[contractimpl]
impl Feed {
    pub fn set(env: Env, coin: Symbol, time: u64, price: i128) {
        env.storage().persistent().set(&(coin, time), &price);
        let last = Self::last_timestamp(env.clone()).max(time);
        env.storage().instance().set(&symbol_short!("last"), &last);
    }
    pub fn last_timestamp(env: Env) -> u64 {
        env.storage().instance().get(&symbol_short!("last")).unwrap_or(0)
    }
    pub fn price(env: Env, asset: Asset, timestamp: u64) -> Option<Price> {
        let Asset::Other(coin) = asset else { return None };
        if Self::last_timestamp(env.clone()).saturating_sub(timestamp) / STEP > 255 {
            return None;
        }
        env.storage().persistent().get(&(coin, timestamp)).map(|price| Price { price, timestamp })
    }
    /// One more than asked for, as the real one does.
    pub fn prices(env: Env, asset: Asset, records: u32) -> Option<Vec<Price>> {
        let Asset::Other(coin) = asset else { return None };
        let (mut all, last) = (Vec::new(&env), Self::last_timestamp(env.clone()));
        for i in 0..256 {
            let time = last - i * STEP;
            if let Some(price) = env.storage().persistent().get(&(coin.clone(), time)) {
                all.push_back(Price { price, timestamp: time });
            }
            if all.len() > records {
                break;
            }
        }
        (!all.is_empty()).then_some(all)
    }
}

const STEP: u64 = 300;
const HOUR: u64 = 3_600;
const DAY: u64 = 86_400;
/// Midnight, and the coin's smallest units in a dollar.
const NIGHT: u64 = 1_798_588_800;
const DOLLAR: i128 = 10_000_000;
const MOST: i128 = 1_000 * DOLLAR;
/// Random ones each time. 400 held on 2026-12-30, in six minutes.
const ROUNDS: u32 = 40;

struct Table {
    env: Env,
    at: Address,
    feed: Address,
    coin: Address,
    house: Address,
    btc: Symbol,
}

impl Table {
    /// Ten in the morning, with the price of Bitcoin known for the last hour.
    fn new() -> Self {
        let env = Env::new_with_config(EnvTestConfig { capture_snapshot_at_drop: false });
        env.mock_all_auths();
        env.cost_estimate().budget().reset_unlimited();
        env.ledger().with_mut(|l| {
            l.sequence_number = 1_000;
            l.timestamp = NIGHT + 9 * HOUR;
            l.min_persistent_entry_ttl = 2_073_600;
            l.min_temp_entry_ttl = 17_280;
            l.max_entry_ttl = 3_110_400;
        });
        let coin = env.register_stellar_asset_contract_v2(Address::generate(&env));
        coin.issuer().set_flag(IssuerFlags::RevocableFlag);
        Self::with(env, coin.address())
    }
    fn with(env: Env, coin: Address) -> Self {
        let (feed, house) = (env.register(Feed, ()), Address::generate(&env));
        let terms = Terms {
            coin: coin.clone(),
            house: house.clone(),
            least: DOLLAR,
            most: MOST,
            oracle: feed.clone(),
        };
        let at = env.register(contract::WASM, (terms,));
        let btc = Symbol::new(&env, "BTC");
        let t = Self { env, at, feed, coin, house, btc };
        for i in 0..12 {
            t.price(NIGHT + 9 * HOUR + i * STEP, 48_000);
        }
        t.clock(NIGHT + 10 * HOUR);
        t.price(NIGHT + 10 * HOUR, 48_000);
        t
    }
    fn ask(&self) -> Client<'_> {
        Client::new(&self.env, &self.at)
    }
    fn clock(&self, time: u64) {
        self.env.ledger().with_mut(|l| {
            l.sequence_number += (time.saturating_sub(l.timestamp) / 5) as u32;
            l.timestamp = time;
        });
    }
    fn price(&self, time: u64, dollars: i128) {
        FeedClient::new(&self.env, &self.feed).set(&self.btc, &time, &(dollars * 100_000_000_000_000));
    }
    fn person(&self) -> Address {
        let who = Address::generate(&self.env);
        StellarAssetClient::new(&self.env, &self.coin).mint(&who, &(1_000 * DOLLAR));
        who
    }
    fn has(&self, who: &Address) -> i128 {
        TokenClient::new(&self.env, &self.coin).balance(who)
    }
    /// The five minutes from 10:10, on which betting closes at 10:05.
    fn round(&self) -> Round {
        self.other(5, NIGHT + 10 * HOUR + 600)
    }
    fn other(&self, minutes: u32, start: u64) -> Round {
        Round(self.btc.clone(), minutes, start)
    }
    fn bet(&self, who: &Address, up: i128, down: i128) {
        self.ask().bet(who, &self.round(), &up, &down, who);
    }
    /// Its two prices, and the time a second later.
    fn runs(&self, round: &Round, from: i128, to: i128) {
        let end = round.2 + u64::from(round.1) * 60;
        self.price(round.2, from);
        self.price(end, to);
        self.clock(end + 30);
    }
    fn pay(&self, people: &[&Address]) -> Pot {
        self.pays(&self.round(), people)
    }
    fn pays(&self, round: &Round, people: &[&Address]) -> Pot {
        let mut all = Vec::new(&self.env);
        people.iter().for_each(|p| all.push_back((*p).clone()));
        self.ask().pay(round, &all)
    }
    fn refuses<T, C, E>(&self, said: Result<Result<T, C>, Result<Refusal, E>>, why: Refusal) {
        assert_eq!(said.err().and_then(|e| e.ok()), Some(why));
    }
}

#[test]
fn whoever_was_right_shares_what_the_others_put_in() {
    let t = Table::new();
    let (ada, ben, cy) = (t.person(), t.person(), t.person());
    t.bet(&ada, 20 * DOLLAR, 0);
    t.bet(&ben, 60 * DOLLAR, 0);
    t.bet(&cy, 0, 40 * DOLLAR);
    t.runs(&t.round(), 48_286, 48_376);
    let pot = t.pay(&[&ada, &ben, &cy]);
    // A quarter of 40, less 3% of it. Then three quarters.
    assert_eq!(t.has(&ada), 1_000 * DOLLAR + 97_000_000);
    assert_eq!(t.has(&ben), 1_000 * DOLLAR + 291_000_000);
    assert_eq!(t.has(&cy), 960 * DOLLAR);
    assert_eq!(t.has(&t.house), 12_000_000);
    assert_eq!((t.has(&t.at), pot.left, pot.waiting, pot.went), (0, 0, 0, Went::Up));
    assert!(t.ask().stakes(&ada).is_empty());
}

#[test]
fn betting_closes_by_stellars_clock() {
    let t = Table::new();
    let (ada, round) = (t.person(), t.round());
    let bet = |round: &Round| t.ask().try_bet(&ada, round, &DOLLAR, &0, &ada);
    t.clock(round.2 - STEP - 1);
    bet(&round).unwrap().unwrap();
    // The next one isn't open yet, so nobody sits alone in a round while the others are in this one.
    t.refuses(bet(&t.other(5, round.2 + STEP)), Refusal::TooEarly);
    t.clock(round.2 - STEP);
    t.refuses(bet(&round), Refusal::TooLate);
    bet(&t.other(5, round.2 + STEP)).unwrap().unwrap();
    assert_eq!(t.has(&ada), 998 * DOLLAR);
    // Neither while it runs, nor when it's over.
    for time in [round.2, round.2 + 299, round.2 + DAY] {
        t.clock(time);
        t.refuses(bet(&round), Refusal::TooLate);
    }
}

#[test]
fn only_rounds_that_are_on_the_clock() {
    let t = Table::new();
    let ada = t.person();
    let start = t.round().2;
    let bet = |minutes, start| t.ask().try_bet(&ada, &t.other(minutes, start), &DOLLAR, &0, &ada);
    for (minutes, start) in [(5, start + 1), (6, start), (0, start), (15, start), (5, 0), (1_440, start)] {
        t.refuses(bet(minutes, start), Refusal::NoSuchRound);
    }
    for (minutes, start) in [
        (5, start),
        (15, NIGHT + 10 * HOUR + 900),
        (60, NIGHT + 11 * HOUR),
        (240, NIGHT + 12 * HOUR),
        (1_440, NIGHT + DAY),
    ] {
        bet(minutes, start).unwrap().unwrap();
    }
    assert_eq!(t.ask().stakes(&ada).len(), 5);
    let doge = Round(Symbol::new(&t.env, "DOGE"), 5, start);
    t.refuses(t.ask().try_bet(&ada, &doge, &DOLLAR, &0, &ada), Refusal::NoPrice);
}

#[test]
fn nobody_on_the_other_side_gets_it_back_as_soon_as_betting_closes() {
    let t = Table::new();
    let (ada, round) = (t.person(), t.round());
    t.bet(&ada, 20 * DOLLAR, 0);
    t.refuses(t.ask().try_end(&round), Refusal::TooEarly);
    t.clock(round.2 - STEP);
    let pot = t.pay(&[&ada]);
    assert_eq!((pot.went, pot.from, pot.to, pot.left), (Went::Back, 0, 0, 0));
    assert_eq!((t.has(&ada), t.has(&t.house)), (1_000 * DOLLAR, 0));
}

#[test]
fn the_same_price_twice_gives_everything_back() {
    let t = Table::new();
    let (ada, ben) = (t.person(), t.person());
    t.bet(&ada, 20 * DOLLAR, 0);
    t.bet(&ben, 0, 7 * DOLLAR);
    t.runs(&t.round(), 48_286, 48_286);
    assert_eq!(t.pay(&[&ada, &ben]).went, Went::Back);
    assert_eq!((t.has(&ada), t.has(&ben), t.has(&t.house)), (1_000 * DOLLAR, 1_000 * DOLLAR, 0));
}

#[test]
fn a_price_that_never_came_gives_everything_back() {
    let t = Table::new();
    let (ada, ben, round) = (t.person(), t.person(), t.round());
    t.bet(&ada, 20 * DOLLAR, 0);
    t.bet(&ben, 0, 7 * DOLLAR);
    let end = round.2 + STEP;
    t.price(round.2, 48_286);
    t.clock(end + 30);
    // It's only late: nobody can end it yet, whatever they stand to lose.
    t.refuses(t.ask().try_end(&round), Refusal::TooEarly);
    t.clock(end + DAY);
    t.refuses(t.ask().try_end(&round), Refusal::TooEarly);
    // The feed went on without it, so it won't come any more.
    t.price(end + STEP, 48_300);
    assert_eq!(t.pay(&[&ada, &ben]).went, Went::Back);
    assert_eq!((t.has(&ada), t.has(&ben)), (1_000 * DOLLAR, 1_000 * DOLLAR));
}

#[test]
fn a_feed_that_stopped_gives_everything_back_after_a_day() {
    let t = Table::new();
    let (ada, ben, round) = (t.person(), t.person(), t.round());
    t.bet(&ada, 20 * DOLLAR, 0);
    t.bet(&ben, 0, 7 * DOLLAR);
    t.clock(round.2 + DAY);
    t.refuses(t.ask().try_end(&round), Refusal::TooEarly);
    t.clock(round.2 + DAY + 1);
    assert_eq!(t.pay(&[&ada, &ben]).went, Went::Back);
}

#[test]
fn a_price_written_down_outlives_the_feed() {
    let t = Table::new();
    let (ada, ben) = (t.person(), t.person());
    let round = t.other(1_440, NIGHT + DAY);
    t.ask().bet(&ada, &round, &(20 * DOLLAR), &0, &ada);
    t.ask().bet(&ben, &round, &0, &(20 * DOLLAR), &ben);
    t.refuses(t.ask().try_mark(&t.btc, &round.2), Refusal::TooEarly);
    t.price(round.2, 48_286);
    t.clock(round.2 + 30);
    assert_eq!(t.ask().mark(&t.btc, &round.2), 48_286 * 100_000_000_000_000);
    // Whatever the feed says later, what's written stays.
    t.price(round.2, 1);
    assert_eq!(t.ask().mark(&t.btc, &round.2), 48_286 * 100_000_000_000_000);
    // A day later the feed has forgotten the first one.
    t.runs(&t.other(1_440, NIGHT + DAY), 1, 48_000);
    assert_eq!(t.pays(&round, &[&ada, &ben]).went, Went::Down);

    // Whoever bets on the next day's round writes down where this one began.
    let round = t.other(1_440, NIGHT + 3 * DAY);
    let next = t.other(1_440, NIGHT + 4 * DAY);
    (1..4).for_each(|i| t.price(round.2 - STEP * i, 48_000));
    t.clock(round.2 - STEP * 2);
    t.ask().bet(&ada, &round, &(20 * DOLLAR), &0, &ada);
    t.ask().bet(&ben, &round, &0, &(20 * DOLLAR), &ben);
    t.price(round.2, 48_000);
    t.clock(round.2 + 30);
    t.ask().bet(&ben, &next, &DOLLAR, &0, &ben);
    t.runs(&round, 1, 50_000);
    assert_eq!(t.pays(&round, &[&ada, &ben]).went, Went::Up);

    // The same without anybody writing it down: nobody can say who won, so nobody lost.
    let round = t.other(1_440, NIGHT + 6 * DAY);
    t.price(round.2 - STEP * 3, 48_000);
    t.price(round.2 - STEP * 2, 48_000);
    t.clock(round.2 - STEP * 2);
    t.ask().bet(&ada, &round, &(20 * DOLLAR), &0, &ada);
    t.ask().bet(&ben, &round, &0, &(20 * DOLLAR), &ben);
    t.runs(&round, 48_000, 50_000);
    assert_eq!(t.pays(&round, &[&ada, &ben]).went, Went::Back);
}

#[test]
fn a_feed_that_is_gone_keeps_nobodys_money() {
    let t = Table::new();
    let (ada, ben, round) = (t.person(), t.person(), t.round());
    t.bet(&ada, 20 * DOLLAR, 0);
    t.bet(&ben, 0, 7 * DOLLAR);
    // Nothing there answers any more.
    t.env.register_at(&t.feed, Agrees, ());
    t.clock(round.2 + 30 * DAY);
    assert!(t.ask().try_end(&round).is_err());
    t.clock(round.2 + 30 * DAY + 1);
    assert_eq!(t.pay(&[&ada, &ben]).went, Went::Back);
    assert_eq!((t.has(&ada), t.has(&ben)), (1_000 * DOLLAR, 1_000 * DOLLAR));
}

#[test]
fn nobody_is_paid_twice() {
    let t = Table::new();
    let (ada, ben, stranger) = (t.person(), t.person(), t.person());
    t.bet(&ada, 20 * DOLLAR, 0);
    t.bet(&ben, 0, 20 * DOLLAR);
    t.runs(&t.round(), 48_286, 48_376);
    t.pay(&[&ada, &stranger, &ada, &ada]);
    t.pay(&[&ada]);
    t.pay(&[&ben, &ben]);
    assert_eq!(t.has(&ada), 1_000 * DOLLAR + 194_000_000);
    assert_eq!((t.has(&ben), t.has(&stranger)), (980 * DOLLAR, 1_000 * DOLLAR));
    assert_eq!((t.has(&t.house), t.has(&t.at)), (6_000_000, 0));
    // Nor does it come out differently when somebody asks again after the price moved on.
    t.price(t.round().2 + 2 * STEP, 40_000);
    assert_eq!(t.ask().end(&t.round()).went, Went::Up);
    let nobody = t.other(5, t.round().2 + STEP);
    t.refuses(t.ask().try_pay(&nobody, &vec![&t.env, ada]), Refusal::NoSuchRound);
}

#[test]
fn one_who_cant_be_paid_stops_nobody() {
    let t = Table::new();
    let (ada, ben, cy) = (t.person(), t.person(), t.person());
    let coin = StellarAssetClient::new(&t.env, &t.coin);
    t.bet(&ada, 20 * DOLLAR, 0);
    t.bet(&ben, 20 * DOLLAR, 0);
    t.bet(&cy, 0, 40 * DOLLAR);
    t.runs(&t.round(), 48_286, 48_376);
    // Whoever makes the coin froze Ada's address.
    coin.set_authorized(&ada, &false);
    let pot = t.pay(&[&ada, &ben, &cy]);
    let won = 20 * DOLLAR + 194_000_000;
    assert_eq!((pot.left, t.has(&ben), t.has(&t.house)), (0, 980 * DOLLAR + won, 12_000_000));
    assert_eq!((t.ask().unpaid(&ada), t.has(&t.at)), (won, won));
    assert!(t.ask().try_collect(&ada).is_err());
    assert_eq!(t.ask().unpaid(&ada), won);
    coin.set_authorized(&ada, &true);
    assert_eq!(t.ask().collect(&ada), won);
    assert_eq!((t.has(&ada), t.has(&t.at)), (980 * DOLLAR + won, 0));
    t.refuses(t.ask().try_collect(&ada), Refusal::NothingWaits);
}

#[test]
fn no_bets_while_the_public_price_is_late_or_jumps() {
    let t = Table::new();
    let ada = t.person();
    let at = |minutes: u64| t.other(5, NIGHT + 10 * HOUR + minutes * 60);
    let bet = |round: &Round| t.ask().try_bet(&ada, round, &DOLLAR, &0, &ada);
    // The last one is from ten o'clock.
    t.clock(NIGHT + 10 * HOUR + 660);
    bet(&at(20)).unwrap().unwrap();
    t.clock(NIGHT + 10 * HOUR + 661);
    t.refuses(bet(&at(20)), Refusal::NoPrice);
    t.price(NIGHT + 10 * HOUR + 600, 52_752);
    t.refuses(bet(&at(20)), Refusal::Jumping);
    t.price(NIGHT + 10 * HOUR + 600, 43_248);
    t.refuses(bet(&at(20)), Refusal::Jumping);
    t.price(NIGHT + 10 * HOUR + 600, 52_751);
    bet(&at(20)).unwrap().unwrap();
}

/// It fell by a quarter seconds before the betting closed. Reflector shows that in steps of a tenth, so the start is one
/// of them, and whoever saw it would have known the end.
#[test]
fn a_start_in_the_middle_of_a_fall_gives_everything_back() {
    let t = Table::new();
    let (ada, ben, round) = (t.person(), t.person(), t.round());
    t.bet(&ada, 20 * DOLLAR, 0);
    t.bet(&ben, 0, 7 * DOLLAR);
    t.price(round.2 - STEP, 47_900);
    t.runs(&round, 43_110, 38_799);
    assert_eq!(t.pay(&[&ada, &ben]).went, Went::Back);

    // One that falls while it runs is a round like any other.
    let round = t.other(5, round.2 + 4 * STEP);
    (2..4).for_each(|i| t.price(round.2 - STEP * i, 48_000));
    t.clock(round.2 - STEP * 2);
    t.ask().bet(&ada, &round, &(20 * DOLLAR), &0, &ada);
    t.ask().bet(&ben, &round, &0, &(20 * DOLLAR), &ben);
    t.price(round.2 - STEP, 48_000);
    t.runs(&round, 48_000, 43_200);
    assert_eq!(t.pays(&round, &[&ada, &ben]).went, Went::Down);
}

#[test]
fn never_paid_to_where_nobody_gets_it() {
    let t = Table::new();
    let ada = t.person();
    for to in [&t.at, &t.coin] {
        t.refuses(t.ask().try_bet(&ada, &t.round(), &DOLLAR, &0, to), Refusal::NoWayBack);
    }
    assert_eq!(t.has(&ada), 1_000 * DOLLAR);
}

#[test]
fn how_much_and_how_many() {
    let t = Table::new();
    let (ada, round) = (t.person(), t.round());
    let bet = |up, down| t.ask().try_bet(&ada, &round, &up, &down, &ada);
    for (up, down) in [(0, 0), (DOLLAR - 1, 0), (-1, 5 * DOLLAR), (5 * DOLLAR, -1), (-DOLLAR, -DOLLAR)] {
        t.refuses(bet(up, down), Refusal::TooLittle);
    }
    // Both sides at once is one bet, and more can be put on top until it's too much.
    bet(DOLLAR / 2, DOLLAR / 2).unwrap().unwrap();
    bet(998 * DOLLAR, 0).unwrap().unwrap();
    t.refuses(bet(DOLLAR, DOLLAR / 2), Refusal::TooMuch);
    let stake = Stake { up: 998 * DOLLAR + DOLLAR / 2, down: DOLLAR / 2, to: ada.clone() };
    assert_eq!(t.ask().stakes(&ada), vec![&t.env, (round.clone(), stake)]);
    assert_eq!(t.has(&ada), DOLLAR);

    let ben = t.person();
    let coins: std::vec::Vec<_> = (0..21).map(|i| Symbol::new(&t.env, &std::format!("C{i}"))).collect();
    let feed = FeedClient::new(&t.env, &t.feed);
    for (i, coin) in coins.iter().enumerate() {
        (0..3).for_each(|i| feed.set(coin, &(NIGHT + 10 * HOUR - i * STEP), &48));
        let said = t.ask().try_bet(&ben, &Round(coin.clone(), 5, round.2), &DOLLAR, &0, &ben);
        if i < 20 {
            said.unwrap().unwrap();
        } else {
            t.refuses(said, Refusal::TooMany);
        }
    }
}

/// Ada's quantum-safe wallet bets through its guard, and what she wins lands at her own address.
#[test]
fn a_quantum_safe_wallet_bets_and_is_paid_at_its_address() {
    let w = World::new();
    w.env.mock_all_auths();
    w.env.ledger().set_timestamp(NIGHT + 9 * HOUR);
    let t = Table::with(w.env.clone(), w.coin.clone());
    let (house, before) = (t.person(), w.balance(&w.coin, &w.owner));
    t.bet(&house, 55 * DOLLAR, 55 * DOLLAR);
    w.env.set_auths(&[]);

    let args = (w.guard.clone(), t.round(), 20 * DOLLAR, 0_i128, w.owner.clone()).into_val(&w.env);
    let bet = Call { contract: t.at.clone(), function: Symbol::new(&w.env, "bet"), args };
    let coins = || vec![&w.env, Coin { coin: w.coin.clone(), take: 20 * DOLLAR, least: 0 }];
    let moves = (w.guard.clone(), t.at.clone(), 20 * DOLLAR).into_val(&w.env);
    let inside = std::vec![(w.coin.clone(), "transfer", moves)];
    let calls = || vec![&w.env, bet.clone()];
    let thief = Person::new(66);
    let said = w.run(Quantum(&thief), &w.number(), coins(), calls(), inside.clone());
    assert_eq!(said, Err(not_approved()));
    // Without the approval naming the payment inside, nothing moves either.
    assert!(w.run(Quantum(&w.ada), &w.number(), coins(), calls(), std::vec![]).is_err());
    w.run(Quantum(&w.ada), &w.number(), coins(), calls(), inside).unwrap();
    assert_eq!(w.balance(&w.coin, &w.owner), before - 20 * DOLLAR);
    // Nobody can bet for her, or with her money, from outside.
    assert!(t.ask().try_bet(&w.guard, &t.round(), &DOLLAR, &0, &t.house).is_err());

    t.runs(&t.round(), 48_286, 48_376);
    // Anybody may press it. The money still goes to her.
    t.pay(&[&w.guard, &house]);
    let won = 55 * DOLLAR * 97 / 100 * 20 / 75;
    assert_eq!(w.balance(&w.coin, &w.owner), before + won);
    assert_eq!(w.balance(&w.coin, &w.guard), 0);
}

/// How many are paid at once: `ROUND.paid` in `packages/core/src/config/index.ts`. Stellar allows 16 kB of events in one step.
#[test]
fn twenty_are_paid_in_one_step() {
    let t = Table::new();
    let people: std::vec::Vec<_> = (0..20).map(|_| t.person()).collect();
    for (i, p) in people.iter().enumerate() {
        t.bet(p, 20 * DOLLAR * (i as i128 % 2), 20 * DOLLAR * (1 - i as i128 % 2));
        if i % 19 == 0 {
            asks(&t.env, "a bet");
        }
    }
    t.runs(&t.round(), 48_286, 48_376);
    assert_eq!(t.pay(&people.iter().collect::<std::vec::Vec<_>>()).left, 0);
    asks(&t.env, "a round ended and twenty people paid");
    let r = t.env.cost_estimate().resources();
    std::println!("{r:?}");
    assert!(r.contract_events_size_bytes < 16_384 * 3 / 4);
}

/// A small, steady source of numbers, so a failure can be looked at again.
struct Dice(u64);
impl Dice {
    fn roll(&mut self, below: u64) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0 % below
    }
}

/// What a bet should bring, worked out a second way: with one division at the very end.
fn should(pot: &Pot, up: i128, down: i128) -> i128 {
    let (mine, right, wrong) = match pot.went {
        Went::Up => (up, pot.up, pot.down),
        Went::Down => (down, pot.down, pot.up),
        _ => return up + down,
    };
    let kept = wrong * 3 / 100;
    (mine * right + (wrong - kept) * mine) / right
}

#[test]
fn every_unit_that_goes_in_comes_out_again() {
    let t = Table::new();
    let mut dice = Dice(20_261_230);
    let people: std::vec::Vec<_> = (0..12).map(|_| t.person()).collect();
    let mint = StellarAssetClient::new(&t.env, &t.coin);
    people.iter().for_each(|p| mint.mint(p, &(1_000_000 * DOLLAR)));
    let everything = |t: &Table| people.iter().map(|p| t.has(p)).sum::<i128>() + t.has(&t.house);
    let all = everything(&t);
    let mut start = t.round().2;
    for _ in 0..ROUNDS {
        let round = t.other(5, start);
        t.price(start - 3 * STEP, 48_000);
        t.price(start - 2 * STEP, 48_000);
        t.clock(start - 2 * STEP);
        let mut put = std::vec![(0_i128, 0_i128); people.len()];
        for _ in 0..1 + dice.roll(14) {
            let (i, amount) =
                (dice.roll(12) as usize, i128::from(dice.roll(100_000_000 - 10_000_000) + 10_000_000));
            let (up, down) = match dice.roll(5) {
                0 => (amount / 3, amount - amount / 3),
                1 | 2 => (0, amount),
                _ => (amount, 0),
            };
            t.ask().bet(&people[i], &round, &up, &down, &people[i]);
            put[i] = (put[i].0 + up, put[i].1 + down);
        }
        t.runs(&round, 48_000, 47_999 + dice.roll(3) as i128);
        let before: std::vec::Vec<_> = people.iter().map(|p| t.has(p)).collect();
        // In any order, a few at a time, some asked for twice.
        let mut order: std::vec::Vec<_> = (0..people.len()).collect();
        for i in 0..order.len() {
            let with = dice.roll(12) as usize;
            order.swap(i, with);
        }
        let mut pot = t.ask().end(&round);
        for some in order.chunks(1 + dice.roll(5) as usize) {
            let some: std::vec::Vec<_> = some.iter().chain(some.first()).map(|i| &people[*i]).collect();
            pot = t.pays(&round, &some);
        }
        for (i, (up, down)) in put.iter().enumerate() {
            assert_eq!(t.has(&people[i]) - before[i], should(&pot, *up, *down));
        }
        assert_eq!((pot.left, pot.waiting, t.has(&t.at)), (0, 0, 0));
        start += 4 * STEP;
    }
    assert_eq!(everything(&t), all);
}

/// The rule for the page's own sums stands in `packages/core/src/rounds/check.ts`. These are the cases it's held
/// against. `WRITE=1 cargo test -p tests cases` writes them again.
#[test]
fn cases_for_the_page() {
    let mut dice = Dice(7);
    let mut lines = std::string::String::from("[\n");
    for n in 0..300 {
        let mut some = || i128::from(dice.roll(10_u64.pow(1 + (n % 10) as u32)) + DOLLAR as u64);
        let (up, down, more) = (some(), some(), some());
        let went = [Went::Up, Went::Down, Went::Back][n % 3];
        let pot = Pot { down, from: 0, left: 0, to: 0, up: up + more, waiting: 0, went };
        let word = ["up", "down", "back"][n % 3];
        let got = should(&pot, up, down);
        let end = if n == 299 { "\n]\n" } else { ",\n" };
        lines += &std::format!(
            "  [\"{}\", \"{down}\", \"{up}\", \"{down}\", \"{word}\", \"{got}\"]{end}",
            up + more
        );
    }
    let file = concat!(env!("CARGO_MANIFEST_DIR"), "/rounds.json");
    if std::env::var("WRITE").is_ok() {
        std::fs::write(file, &lines).unwrap();
    }
    assert_eq!(std::fs::read_to_string(file).unwrap(), lines);
}
