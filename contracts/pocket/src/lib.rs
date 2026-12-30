//! What every pocket does the same way. A pocket is a small contract of one person, for one thing that has to act by
//! itself. It can pay one address and no other: its owner's.
#![no_std]
use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contractclient, contracttype,
    token::TokenClient,
    vec, Address, Env, IntoVal, Symbol, TryFromVal, Val, Vec,
};

/// Stellar's coins have 7 decimals, and so do the prices here.
pub const ONE: i128 = 10_000_000;
/// Hundredths of a percent.
pub const ALL: i128 = 10_000;
/// Blocks in 120 days, at one every five seconds.
pub const KEEP: u32 = 120 * 17_280;

/// The contract that made this pocket. It counts what strangers sell for everybody's pockets in one block.
#[contractclient(name = "PocketsClient")]
pub trait Pockets {
    fn room(env: Env, pocket: Address, pool: Address, first: bool, amount: i128, ours: bool) -> i128;
    fn next(env: Env, pocket: Address, swap: Swap);
}

/// What to do with the coins somebody lends for a moment: sell this much of them on this pool, or buy exactly `wanted`
/// with no more than that. Everything goes back to the pocket.
#[contracttype]
pub struct Swap {
    pub pool: Address,
    pub coin: Address,
    pub into: Address,
    pub sells: i128,
    pub wanted: i128,
}

/// How a price is asked for, and what comes back.
#[contracttype]
pub enum Asset {
    Stellar(Address),
    Other(Symbol),
}
#[contracttype]
#[derive(Clone, Debug)]
pub struct Price {
    pub price: i128,
    pub timestamp: u64,
}

pub fn ask<T: TryFromVal<Env, Val>>(env: &Env, at: &Address, what: &str, args: Vec<Val>) -> T {
    env.invoke_contract(at, &Symbol::new(env, what), args)
}

/// Lets the next contract we call take exactly this from us, for itself.
pub fn allow(env: &Env, coin: &Address, to: &Address, amount: i128) -> InvokerContractAuthEntry {
    InvokerContractAuthEntry::Contract(SubContractInvocation {
        context: ContractContext {
            contract: coin.clone(),
            fn_name: Symbol::new(env, "transfer"),
            args: (env.current_contract_address(), to.clone(), amount).into_val(env),
        },
        sub_invocations: Vec::new(env),
    })
}

/// A pool of two coins on the exchange, seen from the coin that goes in.
#[derive(Clone)]
pub struct Pool {
    pub at: Address,
    /// Whether what goes in is the first of its two coins.
    pub first: bool,
    /// What goes in.
    pub coin: Address,
}

impl Pool {
    pub fn new(at: &Address, coin: &Address, other: &Address) -> Self {
        // The exchange keeps every pair in the order of its addresses.
        Pool { at: at.clone(), first: coin < other, coin: coin.clone() }
    }

    /// Swaps this much. Gives back what came out.
    pub fn swap(&self, env: &Env, amount: i128) -> i128 {
        let (from, to) = ways(self.first);
        env.authorize_as_current_contract(vec![env, allow(env, &self.coin, &self.at, amount)]);
        let me = env.current_contract_address();
        let out: u128 = ask(env, &self.at, "swap", (me, from, to, amount as u128, 1_u128).into_val(env));
        out as i128
    }

    /// What a swap of this much would bring right now, to the last unit.
    pub fn would(&self, env: &Env, amount: i128) -> i128 {
        let (from, to) = ways(self.first);
        let out: u128 = ask(env, &self.at, "estimate_swap", (from, to, amount as u128).into_val(env));
        out as i128
    }

    /// What it costs to buy exactly this much, if there's that much.
    pub fn costs(&self, env: &Env, wanted: i128) -> Option<i128> {
        let (from, to) = ways(self.first);
        let args = (from, to, wanted as u128).into_val(env);
        let what = Symbol::new(env, "estimate_swap_strict_receive");
        match env.try_invoke_contract::<u128, soroban_sdk::Error>(&self.at, &what, args) {
            Ok(Ok(costs)) => Some(costs as i128),
            _ => None,
        }
    }

    /// Buys exactly this much, with no more than `most`.
    pub fn exactly(&self, env: &Env, wanted: i128, most: i128) {
        let (from, to) = ways(self.first);
        // The exchange takes all of `most` and hands the rest back.
        env.authorize_as_current_contract(vec![env, allow(env, &self.coin, &self.at, most)]);
        let me = env.current_contract_address();
        let args = (me, from, to, wanted as u128, most as u128).into_val(env);
        let _: u128 = ask(env, &self.at, "swap_strict_receive", args);
    }

    /// Buys exactly this much if `most` is enough for it, and otherwise what `most` buys. Gives back what came out.
    pub fn buy(&self, env: &Env, wanted: i128, most: i128) -> i128 {
        if self.costs(env, wanted).is_some_and(|costs| costs <= most) {
            self.exactly(env, wanted, most);
            return wanted;
        }
        self.swap(env, most)
    }

    /// The most of `amount` that still gets `worst` for each whole one that goes in, all of it together. Only for plain
    /// pools, where what comes out follows from how much is in it.
    pub fn fits(&self, env: &Env, amount: i128, worst: i128) -> i128 {
        let (has, gives, fee) = holds(env, &self.at, self.first);
        let most = gives * (ALL - fee) / ALL * ONE / worst - has;
        // A little less, for what rounding takes.
        amount.min(most - most / 1_000).max(0)
    }
}

/// What a pool has of the coin that goes in, of the one that comes out, and its fee.
pub fn holds(env: &Env, pool: &Address, first: bool) -> (i128, i128, i128) {
    let has: Vec<u128> = ask(env, pool, "get_reserves", Vec::new(env));
    let fee: u32 = ask(env, pool, "get_fee_fraction", Vec::new(env));
    let (from, to) = ways(first);
    (has.get_unchecked(from) as i128, has.get_unchecked(to) as i128, i128::from(fee))
}

fn ways(first: bool) -> (u32, u32) {
    if first {
        (0, 1)
    } else {
        (1, 0)
    }
}

/// Everything of this coin that lies here beyond `kept` goes to the owner. Gives back how much.
pub fn home(env: &Env, coin: &Address, owner: &Address, kept: i128) -> i128 {
    let (coin, me) = (TokenClient::new(env, coin), env.current_contract_address());
    let all = coin.balance(&me) - kept;
    if all > 0 {
        coin.transfer(&me, owner, &all);
    }
    all.max(0)
}

/// The same, when nobody who could mend it is there: what the owner's address can't take stays here under their name.
pub fn home_if(env: &Env, coin: &Address, to: &Address, amount: i128) -> bool {
    let (coin, me) = (TokenClient::new(env, coin), env.current_contract_address());
    amount <= 0 || matches!(coin.try_transfer(&me, to, &amount), Ok(Ok(())))
}

pub fn awake(env: &Env) {
    env.deployer().extend_ttl_for_contract_instance(env.current_contract_address(), KEEP / 4, KEEP);
}
