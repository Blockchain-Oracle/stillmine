//! One person's long or short on Lumens, at 1 or 2 times, with a stop that holds while everybody sleeps.
//!
//! At 2 times, and for every short, Blend lends the other half, in one step: what's borrowed is swapped, and what comes
//! out is put down for it. Closing is the same step backwards. When Blend lends nothing, it closes bit by bit instead:
//! some is taken out, sold, and pays back. Whatever comes out goes to the owner's address and nowhere else, whoever
//! asks for it.
#![no_std]
mod blend;
mod types;

use blend::{config, price, Book};
use pocket::{awake, home, home_if, PocketsClient, Pool, Price, Swap, ALL, ONE};
use soroban_sdk::{contract, contractimpl, token::TokenClient, Address, Env, IntoVal, Vec};
pub use types::*;

/// In the smallest units there are, a millionth of a cent. Rounding may leave this much, and Blend takes no payment
/// that rounds to nothing. So the last one is this much larger, and Blend hands back what it didn't need.
pub(crate) const DUST: i128 = 10;
/// Steps at Blend in one transaction, when it closes bit by bit. Each takes four of the 40 megabytes there are.
const STEPS: u32 = 4;
/// What isn't sold of coins lent for a moment. Blend's rounding takes some of it, and the rest goes home.
const SPARE: i128 = 2 * DUST;
/// Of what's borrowed when it opens, how much has to be left before Blend sells. With 7 decimals.
const HEALTHY: i128 = ONE * 105 / 100;
/// The same where a stop stands. Nearer to the end, nobody could finish before it.
const SELLABLE: i128 = ONE * 1_025 / 1_000;
/// Interest eats up the distance between a stop and the end. This close to it, the stop goes off as well.
const CLOSE: i128 = ONE * 101 / 100;
/// Below this Blend leaves no loan standing.
const STANDS: i128 = ONE * 10_001 / 10_000;
/// What a sale may get under the public price, in hundredths of a percent: at first, for each further price that's
/// still beyond the stop, and at most.
const UNDER: i128 = 100;
const MORE: i128 = 50;
const MOST_UNDER: i128 = 300;
/// Seconds after a new price in which only our runner may press.
const WAIT: u64 = 60;
/// What a stranger gets for pressing, in hundredths of a percent of what was sold, and at most.
const THANKS: i128 = 5;
const MOST_THANKS: i128 = ONE / 20;

/// For where only the coins count, and not what they're worth.
const BLIND: (Price, Price) = (Price { price: 1, timestamp: 0 }, Price { price: 1, timestamp: 0 });

/// How something is sold.
enum How {
    /// The owner approved it, with the least they want to get for all of it.
    Approved(Pool),
    /// It closes by itself: never under this price, and no more at once than all pockets may. `true`: a stranger asked.
    Fair(Pool, i128, bool),
    /// Nothing is sold. The loan is paid with what was brought along.
    Not,
}

#[contract]
pub struct Margin;

#[contractimpl]
impl Margin {
    pub fn __constructor(env: Env, owner: Address, guard: Address, terms: Terms) {
        let store = env.storage().instance();
        store.set(&Slot::Owner, &owner);
        store.set(&Slot::Guard, &guard);
        store.set(&Slot::Terms, &terms);
        awake(&env);
    }

    /// Opens a trade with this many dollars. `least` is what has to be behind it in the end: Lumens for a long, dollars
    /// for a short. It opens as a whole or not at all.
    pub fn open(
        env: Env,
        who: Address,
        long: bool,
        times: u32,
        amount: i128,
        least: i128,
        pool: Address,
    ) -> Result<Trade, Refusal> {
        let terms = by(&env, &who)?;
        let before = Self::trade(env.clone());
        // Blend may have ended the last one.
        if before.open && Self::held(env.clone()) != (Held { behind: 0, owed: 0 }) {
            return Err(Refusal::StillOpen);
        }
        if !(1..=2).contains(&times) || amount < terms.least {
            return Err(Refusal::TooLittle);
        }
        take(&env, &who, &terms.dollar, amount);
        let mut trade = Trade {
            number: before.number + 1,
            version: 0,
            open: true,
            long,
            times,
            put: amount,
            back: 0,
            size: 0,
            worth: 0,
            kept: 0,
            stop: 0,
            profit: 0,
            follow: 0,
            going: false,
            seen: 0,
            tries: 0,
        };
        let buys = Pool::new(&pool, &terms.dollar, &terms.lumens);
        let behind = if long && times == 1 {
            trade.kept = buys.swap(&env, amount);
            (trade.size, trade.worth) = (trade.kept, amount);
            trade.kept
        } else {
            let prices = prices(&env, &terms)?;
            let blend = config(&env, &terms.lends);
            let mut book = Book::new(&env, &terms, long, &prices, &blend);
            // Blend wants a few dollars to count behind a loan until its last cent is paid. A quarter down, half of a
            // long at 2 times is left.
            let left = if long { amount / 2 } else { amount };
            if !book.is_enough(left * prices.1.price / book.down.price) {
                return Err(Refusal::TooLittle);
            }
            let (sells, borrows, into) = if long {
                let me = env.current_contract_address();
                TokenClient::new(&env, &terms.dollar).transfer(&me, &terms.pockets, &amount);
                (buys, amount, &terms.lumens)
            } else {
                let borrows = amount * i128::from(times) * prices.1.price / prices.0.price;
                (Pool::new(&pool, &terms.lumens, &terms.dollar), borrows, &terms.dollar)
            };
            let all = if long { amount + borrows } else { borrows };
            let out = sells.would(&env, all);
            let puts = if long { out } else { amount + out };
            if book.health_of(puts, borrows) < HEALTHY {
                return Err(Refusal::TooClose);
            }
            (trade.size, trade.worth) = if long { (out, all) } else { (all, out) };
            let swap = Swap { pool, coin: sells.coin, into: into.clone(), sells: all, wanted: 0 };
            book.starts(&env, &terms.pockets, swap, borrows, puts);
            book.behind
        };
        if behind < least {
            return Err(Refusal::Less);
        }
        save(&env, &trade);
        Opened { owner: owner(&env), trade: trade.clone() }.publish(&env);
        Ok(trade)
    }

    /// Where it closes by itself, as public prices of a Lumen in dollars. 0 takes one away. With `follow` the stop
    /// starts that far from today's price and goes along with it, only ever towards a better one.
    pub fn set(
        env: Env,
        who: Address,
        number: u32,
        version: u32,
        stop: i128,
        profit: i128,
        follow: u32,
    ) -> Result<Trade, Refusal> {
        let terms = by(&env, &who)?;
        let mut trade = this(&env, number, version)?;
        let prices = prices(&env, &terms)?;
        let now = prices.0.price;
        let stop = if follow > 0 { behind(now, trade.long, follow) } else { stop };
        // On the right side of the price: below it is a loss for a long and a win for a short.
        let (low, high) = if trade.long { (stop, profit) } else { (profit, stop) };
        if low < 0 || low >= now || high < 0 || (high > 0 && high <= now) {
            return Err(Refusal::BadStop);
        }
        if stop > 0 && !(trade.long && trade.times == 1) {
            let there = (Price { price: stop, ..prices.0 }, prices.1);
            let blend = config(&env, &terms.lends);
            let book = Book::read(&env, &terms, trade.long, &there, &blend);
            let left = book.left() * ONE / book.down.price;
            if book.owed > 0 && (book.health() < SELLABLE || !book.is_enough(left)) {
                return Err(Refusal::BadStop);
            }
        }
        (trade.stop, trade.profit, trade.follow) = (stop, profit, follow);
        (trade.going, trade.seen, trade.tries) = (false, 0, 0);
        change(&env, trade)
    }

    /// Puts more dollars behind it: a long pays back some of its loan, a short puts them down. The end moves away.
    pub fn add(env: Env, who: Address, number: u32, version: u32, amount: i128) -> Result<Trade, Refusal> {
        let terms = by(&env, &who)?;
        let mut trade = this(&env, number, version)?;
        let mut book = look(&env, &terms, trade.long)?;
        if book.owed == 0 {
            return Err(Refusal::NothingOwed);
        }
        if amount < ONE {
            return Err(Refusal::TooLittle);
        }
        take(&env, &who, &terms.dollar, amount);
        let puts = if trade.long { amount.min(book.owed) } else { amount };
        if trade.long {
            book.does(&env, puts, 0, 0);
        } else {
            book.does(&env, 0, 0, puts);
        }
        trade.put += puts;
        home(&env, &terms.dollar, &owner(&env), 0);
        change(&env, trade)
    }

    /// Closes `part` of a hundred. At least `least` dollars have to come home, or nothing happens. `brought` is of what's
    /// owed, for a trade so far down that nothing can be sold before some of it is paid. What isn't needed goes home
    /// too. Without a pool nothing is sold: the loan is paid with what's brought, and the coins go home as they are.
    #[allow(clippy::too_many_arguments)]
    pub fn close(
        env: Env,
        who: Address,
        number: u32,
        version: u32,
        part: u32,
        least: i128,
        brought: i128,
        pool: Option<Address>,
    ) -> Result<i128, Refusal> {
        let terms = by(&env, &who)?;
        let mut trade = this(&env, number, version)?;
        if !(1..=100).contains(&part) {
            return Err(Refusal::TooLittle);
        }
        let owes = if trade.long { &terms.dollar } else { &terms.lumens };
        // From an earlier sale that couldn't be sent. It goes home too, and isn't what this one brings.
        let lay = TokenClient::new(&env, &terms.dollar).balance(&env.current_contract_address());
        if brought > 0 {
            take(&env, &who, owes, brought);
        }
        let sells = |pool: &Address| {
            if trade.long {
                Pool::new(pool, &terms.lumens, &terms.dollar)
            } else {
                Pool::new(pool, &terms.dollar, &terms.lumens)
            }
        };
        let how = pool.map_or(How::Not, |pool| How::Approved(sells(&pool)));
        let mut book = if trade.kept > 0 {
            None
        } else {
            // Without a price Blend still lets somebody out who pays back everything.
            let prices = prices(&env, &terms).unwrap_or(BLIND);
            Some(Book::read(&env, &terms, trade.long, &prices, &config(&env, &terms.lends)))
        };
        let done = unwind(&env, &mut trade, &mut book, part, brought, &how)?;
        if !done.all {
            return Err(Refusal::BringMoney);
        }
        let brought = if trade.long { brought } else { 0 };
        let back = home(&env, &terms.dollar, &owner(&env), 0) - brought - lay;
        rest(&env, &terms.lumens, trade.kept);
        if back < least {
            return Err(Refusal::Less);
        }
        if part < 100 && left(&env, &terms, &trade, &book)? < terms.least {
            return Err(Refusal::TooLittle);
        }
        trade.open = part < 100;
        trade.version += 1;
        shrink(&mut trade, &book);
        end(&env, trade, who, back);
        Ok(back)
    }

    /// Anybody may tell it that its stop or its profit is reached, our runner as soon as there's a new price and
    /// everybody else a minute later. It looks at the public price itself. What it sells never goes for much less than
    /// that, and a stranger can only make it sell so little at once that moving the price first costs them more.
    pub fn press(env: Env, who: Address, number: u32) -> Result<Pressed, Refusal> {
        who.require_auth();
        let terms = terms(&env);
        let mut trade = Self::trade(env.clone());
        if !trade.open || trade.number != number {
            return Err(Refusal::NotThisOne);
        }
        let prices = prices(&env, &terms)?;
        let (now, at) = (prices.0.price, prices.0.timestamp);
        let ours = who == terms.runner;
        if !ours && env.ledger().timestamp() < at + WAIT {
            return Err(Refusal::NotYet);
        }
        // For a short everything is the other way round.
        let beyond = |price: i128| price > 0 && if trade.long { now <= price } else { now >= price };
        let mut book = if trade.kept > 0 {
            None
        } else {
            Some(Book::read(&env, &terms, trade.long, &prices, &config(&env, &terms.lends)))
        };
        let near = trade.stop > 0 && book.as_ref().is_some_and(|book| book.health() < CLOSE);
        let stopped = trade.going || near || beyond(trade.stop);
        let won = trade.profit > 0 && if trade.long { now >= trade.profit } else { now <= trade.profit };
        if !stopped && !won {
            let next = behind(now, trade.long, trade.follow);
            if trade.follow == 0
                || beyond(next)
                || (trade.long && next <= trade.stop)
                || (!trade.long && next >= trade.stop)
            {
                return Err(Refusal::NotYet);
            }
            trade.stop = next;
            save(&env, &trade);
            return Ok(Pressed::Moved);
        }
        if stopped {
            // A new price, and it's still not sold: from now on it takes a little less.
            if trade.seen > 0 && at > trade.seen && (near || beyond(trade.stop)) {
                trade.tries += 1;
            }
            trade.seen = at;
            trade.going = true;
        }
        let under = if stopped { (UNDER + MORE * i128::from(trade.tries)).min(MOST_UNDER) } else { UNDER };
        let (gives, gets) = if trade.long { (now, prices.1.price) } else { (prices.1.price, now) };
        let worst = gives * ONE / gets * (ALL - under) / ALL;
        let sells = if trade.long {
            Pool::new(&terms.pool, &terms.lumens, &terms.dollar)
        } else {
            Pool::new(&terms.pool, &terms.dollar, &terms.lumens)
        };
        let how = How::Fair(sells, worst, !ours);
        let done = unwind(&env, &mut trade, &mut book, 100, 0, &how)?;
        if !done.all && done.sold == 0 {
            save(&env, &trade);
            return Ok(Pressed::Waits);
        }
        if done.thanks > 0 {
            home_if(&env, &terms.dollar, &who, done.thanks);
        }
        // What the owner's address can't take right now stays here until it can: `home` sends it.
        let dollars = TokenClient::new(&env, &terms.dollar).balance(&env.current_contract_address());
        let back = if home_if(&env, &terms.dollar, &owner(&env), dollars) { dollars } else { 0 };
        if done.all {
            rest(&env, &terms.lumens, 0);
            trade.open = false;
        }
        shrink(&mut trade, &book);
        end(&env, trade, who, back);
        Ok(if done.all { Pressed::Closed } else { Pressed::Part })
    }

    /// Sends the owner whatever lies here and isn't part of an open trade. Anybody may.
    pub fn home(env: Env, coin: Address) -> i128 {
        awake(&env);
        let kept = if coin == terms(&env).lumens { Self::trade(env.clone()).kept } else { 0 };
        home(&env, &coin, &owner(&env), kept)
    }

    /// Fetches what Blend gives those who put something down or borrow, if it gives anything. `home` sends it on.
    pub fn rewards(env: Env, ids: Vec<u32>) -> i128 {
        let me = env.current_contract_address();
        pocket::ask(&env, &terms(&env).lends, "claim", (me.clone(), ids, me).into_val(&env))
    }

    pub fn trade(env: Env) -> Trade {
        env.storage().instance().get(&Slot::Trade).unwrap_or(Trade {
            number: 0,
            version: 0,
            open: false,
            long: true,
            times: 0,
            put: 0,
            back: 0,
            size: 0,
            worth: 0,
            kept: 0,
            stop: 0,
            profit: 0,
            follow: 0,
            going: false,
            seen: 0,
            tries: 0,
        })
    }

    /// What's behind the trade and what's owed right now, with today's interest.
    pub fn held(env: Env) -> Held {
        let trade = Self::trade(env.clone());
        if trade.kept > 0 {
            return Held { behind: trade.kept, owed: 0 };
        }
        let terms = terms(&env);
        let book = Book::read(&env, &terms, trade.long, &BLIND, &config(&env, &terms.lends));
        Held { behind: book.behind, owed: book.owed }
    }

    /// Whose it is, who may use it for them, and what it was told when it was made.
    pub fn told(env: Env) -> (Address, Address, Terms) {
        (owner(&env), env.storage().instance().get(&Slot::Guard).unwrap(), terms(&env))
    }
}

struct Done {
    /// Whether everything that should be closed is.
    all: bool,
    /// Of what was put down or kept, how much was sold.
    sold: i128,
    /// Dollars set aside for a stranger who pressed.
    thanks: i128,
}

/// Closes `part` of a hundred, or as much of it as can be sold right now. Whatever is left is safer than before.
fn unwind(
    env: &Env,
    trade: &mut Trade,
    book: &mut Option<Book>,
    part: u32,
    brought: i128,
    how: &How,
) -> Result<Done, Refusal> {
    let stays = |all: i128| all * i128::from(100 - part) / 100;
    let mut done = Done { all: false, sold: 0, thanks: 0 };
    let Some(book) = book else {
        let goal = trade.kept - stays(trade.kept);
        let sells = piece(env, how, goal);
        if sells > 0 {
            swap(env, how, sells, None, &mut done);
        }
        trade.kept -= sells;
        done.all = sells == goal;
        return Ok(done);
    };
    let (keeps, owes) = (stays(book.behind), stays(book.owed));
    if brought == 0 && at_once(env, trade.long, book, keeps, owes, how, &mut done)? {
        done.all = book.behind <= keeps + DUST && book.owed <= owes + DUST;
        return Ok(done);
    }
    // Bit by bit: takes out what's free, sells it, pays back with that, and more is free.
    let mut cash = brought;
    for step in 1..=STEPS {
        let due = if owes == 0 && book.owed > 0 { book.owed + DUST } else { book.owed - owes };
        let pays = if cash < DUST || due < DUST { 0 } else { cash.min(due) };
        let wants = if due < DUST { 0 } else { due - pays };
        let free = book.free(pays, keeps);
        let sells = if step == STEPS {
            // What the last sale brought still pays back, so nothing is taken out that wouldn't.
            0
        } else if trade.long || wants > 0 {
            piece(env, how, free)
        } else {
            // A short has nothing left to sell once its loan is paid: what's behind it is dollars.
            free
        };
        if pays == 0 && sells == 0 {
            break;
        }
        cash -= pays.min(book.owed);
        book.does(env, pays, sells, 0);
        if sells > 0 && (trade.long || wants > 0) {
            cash += swap(env, how, sells, if trade.long { None } else { Some(wants) }, &mut done);
        }
        if wants <= 0 {
            break;
        }
    }
    done.all = book.behind <= keeps + DUST && book.owed <= owes + DUST;
    Ok(done)
}

/// Closes in one step at Blend, if it can. Gives back whether it did, or whether there was nothing to sell yet.
fn at_once(
    env: &Env,
    long: bool,
    book: &mut Book,
    keeps: i128,
    owes: i128,
    how: &How,
    done: &mut Done,
) -> Result<bool, Refusal> {
    let (How::Approved(pool) | How::Fair(pool, ..)) = how else { return Ok(false) };
    let due = if owes == 0 { book.owed + DUST } else { book.owed - owes };
    let goes = book.behind - keeps;
    if owes > 0 && !book.is_enough(keeps) {
        return Err(Refusal::TooLittle);
    }
    if book.owed == 0 || due < DUST || !book.turns(goes, goes) {
        return Ok(false);
    }
    // A long sells everything that goes. A short only buys back what it owes, and the rest of what goes is dollars.
    let all = if long { goes } else { pool.costs(env, due).map_or(goes + 1, |costs| costs + SPARE) };
    if all > goes && matches!(how, How::Approved(_)) {
        return Err(Refusal::BringMoney);
    }
    let mut turns = piece(env, how, all.min(goes));
    // What a stranger may sell in this block isn't used up by somebody who sells nothing.
    let nothing =
        if matches!(how, How::Fair(_, _, true)) && turns > 0 { Err(Refusal::NotYet) } else { Ok(true) };
    if turns < all {
        // Enough has to stay for Blend to go on lending.
        let least = 2 * book.least * ONE / book.down.price;
        turns = turns.min(book.behind - least);
    }
    if turns <= SPARE {
        return nothing;
    }
    let (sells, whole) = (turns - SPARE, turns == all);
    let out = if whole && !long { due } else { pool.would(env, sells) };
    let thanks = thanks(how, if long { out } else { sells });
    let pays = if long { (out - thanks).min(due) } else { out };
    if whole && pays < due {
        return Err(Refusal::BringMoney);
    }
    let takes = if whole { goes } else { turns + if long { 0 } else { thanks } };
    // Blend lets nobody leave a loan behind that it would sell right away.
    if book.owed - pays > 0 && book.health_of(book.behind - takes, book.owed - pays) < STANDS {
        return if matches!(how, How::Approved(_)) { Err(Refusal::TooClose) } else { nothing };
    }
    let swap = Swap {
        pool: pool.at.clone(),
        coin: pool.coin.clone(),
        into: book.owes.coin.clone(),
        sells,
        wanted: if whole && !long { due } else { 0 },
    };
    book.ends(env, &terms(env).pockets, swap, turns, pays, takes);
    (done.sold, done.thanks) = (sells, thanks);
    Ok(true)
}

/// What a stranger gets of these dollars.
fn thanks(how: &How, dollars: i128) -> i128 {
    if matches!(how, How::Fair(_, _, true)) {
        (dollars * THANKS / ALL).min(MOST_THANKS)
    } else {
        0
    }
}

/// How much of it can be sold right now.
fn piece(env: &Env, how: &How, amount: i128) -> i128 {
    match how {
        How::Approved(_) => amount,
        How::Not => amount,
        How::Fair(pool, worst, stranger) => {
            let fits = pool.fits(env, amount, *worst);
            if fits <= 0 {
                return 0;
            }
            let pockets = PocketsClient::new(env, &terms(env).pockets);
            pockets.room(&env.current_contract_address(), &pool.at, &pool.first, &fits, &!*stranger)
        }
    }
}

/// Sells it, or buys exactly `wanted` with it if that's enough. Gives back what came out.
fn swap(env: &Env, how: &How, amount: i128, wanted: Option<i128>, done: &mut Done) -> i128 {
    let (How::Approved(pool) | How::Fair(pool, ..)) = how else { return 0 };
    done.sold += amount;
    // Once for all steps together.
    let gives = |dollars: i128, so_far: i128| if so_far > 0 { 0 } else { thanks(how, dollars) };
    match wanted {
        None => {
            let out = pool.swap(env, amount);
            let thanks = gives(out, done.thanks);
            done.thanks += thanks;
            out - thanks
        }
        Some(wanted) => {
            let thanks = gives(amount, done.thanks);
            done.thanks += thanks;
            pool.buy(env, wanted, amount - thanks)
        }
    }
}

fn owner(env: &Env) -> Address {
    env.storage().instance().get(&Slot::Owner).unwrap()
}

fn terms(env: &Env) -> Terms {
    env.storage().instance().get(&Slot::Terms).unwrap()
}

/// The owner, or the guard that acts for them.
fn by(env: &Env, who: &Address) -> Result<Terms, Refusal> {
    let guard: Address = env.storage().instance().get(&Slot::Guard).unwrap();
    if *who != guard && *who != owner(env) {
        return Err(Refusal::NotYours);
    }
    who.require_auth();
    Ok(terms(env))
}

/// The trade an approval was made for, as it was then.
fn this(env: &Env, number: u32, version: u32) -> Result<Trade, Refusal> {
    let trade = Margin::trade(env.clone());
    if !trade.open || trade.number != number || trade.version != version {
        return Err(Refusal::NotThisOne);
    }
    Ok(trade)
}

fn save(env: &Env, trade: &Trade) {
    env.storage().instance().set(&Slot::Trade, trade);
    awake(env);
}

fn change(env: &Env, mut trade: Trade) -> Result<Trade, Refusal> {
    trade.version += 1;
    save(env, &trade);
    Changed { owner: owner(env), trade: trade.clone() }.publish(env);
    Ok(trade)
}

fn end(env: &Env, mut trade: Trade, by: Address, back: i128) {
    trade.back += back;
    save(env, &trade);
    Closed { owner: owner(env), number: trade.number, by, back, open: trade.open }.publish(env);
}

/// How many Lumens it's still about, and what the exchange gave or took for those.
fn shrink(trade: &mut Trade, book: &Option<Book>) {
    let now = match book {
        Some(book) if trade.long => book.behind,
        Some(book) => book.owed,
        None => trade.kept,
    };
    if now < trade.size {
        (trade.size, trade.worth) = (now, trade.worth * now / trade.size);
    }
}

fn take(env: &Env, who: &Address, coin: &Address, amount: i128) {
    TokenClient::new(env, coin).transfer(who, env.current_contract_address(), &amount);
}

/// Lumens that are left go home too. Not a crumb of a hundred-thousandth, which would only be a line in somebody's
/// history. `home` still sends that.
fn rest(env: &Env, lumens: &Address, kept: i128) {
    let lies = TokenClient::new(env, lumens).balance(&env.current_contract_address()) - kept;
    if lies > 10 * DUST {
        home(env, lumens, &owner(env), kept);
    }
}

/// Of a Lumen and of a dollar.
fn prices(env: &Env, terms: &Terms) -> Result<(Price, Price), Refusal> {
    let oracle = config(env, &terms.lends).oracle;
    Ok((price(env, &oracle, &terms.lumens)?, price(env, &oracle, &terms.dollar)?))
}

fn look(env: &Env, terms: &Terms, long: bool) -> Result<Book, Refusal> {
    Ok(Book::read(env, terms, long, &prices(env, terms)?, &config(env, &terms.lends)))
}

/// What the rest of a trade is worth to its owner.
fn left(env: &Env, terms: &Terms, trade: &Trade, book: &Option<Book>) -> Result<i128, Refusal> {
    match book {
        Some(book) => Ok(book.left()),
        None => Ok(trade.kept * prices(env, terms)?.0.price / ONE),
    }
}

/// This far behind the price, in hundredths of a percent.
fn behind(price: i128, long: bool, follow: u32) -> i128 {
    let far = price * i128::from(follow) / ALL;
    if long {
        price - far
    } else {
        price + far
    }
}
