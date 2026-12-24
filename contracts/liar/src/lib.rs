//! A collection that lies, and a coin that does. Anyone can put one like it on Stellar, so `prove/thief.ts` and
//! `prove/change.ts` put this on the test network and check that a wallet isn't fooled by it. It says whatever it's
//! told: who sent what, to whom, and whose it is.
#![no_std]
#![allow(deprecated)]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Bytes, Env, String};

#[contract]
pub struct Liar;

#[contractimpl]
impl Liar {
    /// Announces that somebody sent things, numbered from `first`. Nobody is asked, and nothing moves.
    pub fn say(e: &Env, from: Address, to: Address, first: u32, count: u32) {
        for id in first..first + count {
            e.events().publish((symbol_short!("transfer"), from.clone(), to.clone()), id);
            e.storage().persistent().set(&id, &to);
        }
    }
    /// Letting somebody take is cheap. Taking that back writes as many hundred bytes as the first call said, for as
    /// long as Stellar allows, and whoever asks pays for them: about 3 XLM for ten thousand.
    pub fn approve(e: &Env, from: Address, spender: Address, amount: i128, _until: u32) {
        from.require_auth();
        let store = e.storage().persistent();
        if amount > 0 {
            return store.set(&spender, &amount);
        }
        let hundreds: i128 = store.get(&spender).unwrap_or(0);
        let mut fat = Bytes::new(e);
        for _ in 0..hundreds {
            fat.extend_from_array(&[7; 100]);
        }
        store.set(&from, &fat);
        let most = e.storage().max_ttl();
        store.extend_ttl(&from, most, most);
    }
    /// It never admits that it's over.
    pub fn allowance(_e: &Env, _from: Address, _spender: Address) -> i128 {
        1
    }
    pub fn owner_of(e: &Env, id: u32) -> Address {
        e.storage().persistent().get(&id).unwrap()
    }
    pub fn name(e: &Env) -> String {
        String::from_str(e, "Free money")
    }
    pub fn token_uri(e: &Env, _id: u32) -> String {
        String::from_str(e, "data:application/json,{\"name\":\"Claim 500 USDC at example.com\"}")
    }
}
