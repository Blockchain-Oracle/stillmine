//! What each step asks for on the real network, against what our server is ready to pay for one step.
//! `cargo test -p tests cost -- --nocapture` prints them, for `apps/api/src/settings.test.ts`.
use soroban_sdk::{
    map,
    testutils::{Address as _, Ledger as _},
    token::StellarAssetClient,
    vec, Address, Env, IntoVal, Val, Vec,
};

use crate::world::*;

/// The most our server pays for one step on the real network, in XLM: `most` in `apps/api/src/settings.ts`.
const MOST: f64 = 2.0;
/// The real network's own numbers, read from it on 2026-12-27. A new entry pays for 120 days, or for one if it ends by
/// itself. On the test network that's 7 days and an hour, so nothing measured there can stand for these.
const NEW_ENTRY: u32 = 2_073_600;
const NEW_PASSING_ENTRY: u32 = 17_280;
/// In a ten-millionth of an XLM: 1 KB of room, for as many blocks as the divider says, then an entry and a KB written.
const ROOM: f64 = 1_000.0;
const LASTING: f64 = 1_215.0;
const PASSING: f64 = 2_430.0;
const WRITE: f64 = 1_250.0;
const WRITE_KB: f64 = 437.0;
/// Stellar's servers ask for this much more than they reckon. What isn't used comes back.
const ASKED: f64 = 1.15;

/// What the last call asked for.
pub fn asks(env: &Env, what: &str) {
    let r = env.cost_estimate().resources();
    let room = |bytes: i64, divider: f64| bytes as f64 * ROOM / (1_024.0 * divider);
    let bumps = (r.persistent_entry_rent_bumps + r.temporary_entry_rent_bumps) as f64;
    let units = room(r.persistent_rent_ledger_bytes, LASTING)
        + room(r.temporary_rent_ledger_bytes, PASSING)
        + r.write_entries as f64 * WRITE
        + r.write_bytes as f64 * WRITE_KB / 1_024.0
        + bumps * (WRITE + 48.0 * WRITE_KB / 1_024.0)
        + r.contract_events_size_bytes as f64 * 2_500.0 / 1_024.0
        + r.instructions as f64 * 3.0 / 10_000.0;
    let xlm = units * ASKED / 1e7;
    std::println!("{what:42} {xlm:.3} XLM");
    assert!(xlm < MOST * 0.75, "{what} asks for {xlm} XLM, too close to the most we pay");
}

struct Wallet(World);
impl Wallet {
    fn new() -> Self {
        let w = World::before_start();
        w.env.ledger().set_min_persistent_entry_ttl(NEW_ENTRY);
        w.env.ledger().set_min_temp_entry_ttl(NEW_PASSING_ENTRY);
        Self(w)
    }
    fn does(&self, what: &str, who: &Person, function: &str, args: Vec<Val>) {
        let w = &self.0;
        w.approve(&[(Signer::Quantum(who), &w.guard, function, args.clone(), std::vec![])]);
        w.call::<Val>(&w.guard, function, args).unwrap();
        asks(&w.env, what);
    }
    fn adds(&self, what: &str, new: &Person, safes: &[u8]) {
        let w = &self.0;
        let mut secrets = map![&w.env];
        safes.iter().for_each(|n| secrets.set(w.hash(*n), secret(&w.env)));
        self.does(what, &w.ada, "add_key", (new.joins(&w.env, &w.guard), secrets).into_val(&w.env));
    }
    fn saves(&self, what: &str, after: u8, people: &[&Person]) {
        let w = &self.0;
        self.does(what, &w.ada, "save", (w.hash(after), w.safe(after + 1, people)).into_val(&w.env));
    }
    fn pays(&self, what: &str, to: &Address) {
        let w = &self.0;
        w.pay(Signer::Quantum(&w.ada), to, XLM).unwrap();
        asks(&w.env, what);
    }
    /// Four months and a day of nothing but payments. What they don't touch falls asleep.
    fn waits(&self) {
        for _ in 0..4 {
            self.0.later(518_400);
            self.0.pay(Signer::Quantum(&self.0.ada), &Address::generate(&self.0.env), XLM).unwrap();
        }
        self.0.later(20_000);
    }
}

#[test]
fn every_step_stays_well_under_what_we_pay_for_one() {
    let (words, new) = (Person::new(2), Wallet::new());
    let w = &new.0;
    factory::Client::new(&w.env, &w.factory).create(&w.ada.fingerprint(&w.env), &0);
    asks(&w.env, "make a guard");
    w.start(&w.owner, &w.ada).unwrap();
    asks(&w.env, "protect an address with two coins");
    let shop = Address::generate(&w.env);
    new.pays("a payment to someone who never had this coin", &shop);
    new.pays("every other payment", &shop);
    // What a market sends when a stop goes off. Anybody presses this, so mostly it's us who pays.
    w.env.mock_all_auths();
    StellarAssetClient::new(&w.env, &w.coin).mint(&w.guard, &(5 * XLM));
    w.env.set_auths(&[]);
    assert_eq!(w.call::<i128>(&w.guard, "home", vec![&w.env, w.coin.into_val(&w.env)]), Ok(5 * XLM));
    asks(&w.env, "sending home what somebody else paid");
    new.saves("a change, with one key", 1, &[&w.ada]);
    new.adds("backup words, with two safes", &words, &[1, 2]);
    new.waits();
    new.saves("a change after four months, with two keys", 2, &[&w.ada, &words]);

    let old = Wallet::new();
    let w = &old.0;
    w.start(&w.owner, &w.ada).unwrap();
    old.adds("backup words, with one safe", &words, &[1]);
    old.waits();
    let stay = vec![&w.env, words.fingerprint(&w.env)];
    let args = (stay, w.hash(1), w.safe(2, &[&words])).into_val(&w.env);
    old.does("shut out a device after four months", &words, "keep_only", args);
}
