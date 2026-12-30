//! Two parts played for Blend on the test network, so that a price can be moved there: where it reads its prices, and
//! those who insure it. Everything else in that proof is the real thing: Blend's own code, and the real exchange.
#![no_std]
use soroban_sdk::{contract, contractimpl, contracttype, Address, Env, Symbol};

#[contracttype]
pub enum Asset {
    Stellar(Address),
    Other(Symbol),
}
#[contracttype]
pub struct Price {
    pub price: i128,
    pub timestamp: u64,
}
#[contracttype]
pub struct Behind {
    pub blnd: i128,
    pub q4w_pct: i128,
    pub shares: i128,
    pub token_spot_price: i128,
    pub tokens: i128,
    pub usdc: i128,
}

#[contract]
pub struct Stage;

#[contractimpl]
impl Stage {
    /// Whoever made it says what a coin costs.
    pub fn __constructor(env: Env, by: Address) {
        env.storage().instance().set(&0, &by);
    }
    pub fn says(env: Env, coin: Address, price: i128) {
        let by: Address = env.storage().instance().get(&0).unwrap();
        by.require_auth();
        let timestamp = env.ledger().timestamp();
        env.storage().persistent().set(&coin, &Price { price, timestamp });
    }
    pub fn lastprice(env: Env, asset: Asset) -> Option<Price> {
        let Asset::Stellar(coin) = asset else { return None };
        env.storage().persistent().get(&coin)
    }
    pub fn decimals() -> u32 {
        7
    }
    pub fn pool_data(_env: Env, _pool: Address) -> Behind {
        let much = 10_000_000_000_000;
        Behind { blnd: much, q4w_pct: 0, shares: much, token_spot_price: 10_000_000, tokens: much, usdc: much }
    }
}
