//! Makes pockets, and knows which ones are real. No admin and no upgrade: a better pocket comes from a new contract
//! beside this one, and what's open here is closed here.
#![no_std]
use pocket::{awake, holds, home, Pool, Swap, ALL, KEEP};
use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, panic_with_error, xdr::ToXdr, Address, BytesN,
    ContractExecutable, Env, Map, Val, Vec,
};

/// How many times a stranger's share our own runner may sell in a block. Nobody can put its sale between two of their own
/// in one transaction, but they can guess when it comes.
const OURS: i128 = 4;

#[contracterror]
#[derive(Copy, Clone, Debug, PartialEq)]
#[repr(u32)]
pub enum Refusal {
    NoSuchKind = 1,
    /// Whoever asks isn't a pocket of ours.
    NotOurs = 2,
    /// Not a pool a pocket sells in by itself.
    NoSuchPool = 3,
}

#[contracttype]
enum Slot {
    /// The code of each kind of pocket.
    Kinds,
    /// What every one of a kind is told when it's made.
    Terms,
    /// Plain pools of two coins, the only ones a pocket sells in by itself, with what each had of both when this was made.
    Pools,
    Real(Address),
    /// What pockets have sold by themselves in a pool, one way, and in which block.
    Sold(Address, bool),
    /// What a pocket is about to have swapped, in the same transaction.
    Next(Address),
}

#[contract]
pub struct Pockets;

#[contractimpl]
impl Pockets {
    pub fn __constructor(env: Env, kinds: Vec<BytesN<32>>, terms: Vec<Val>, pools: Vec<Address>) {
        env.storage().instance().set(&Slot::Kinds, &kinds);
        env.storage().instance().set(&Slot::Terms, &terms);
        let mut all = Map::new(&env);
        for pool in pools.iter() {
            let (first, second, _) = holds(&env, &pool, true);
            all.set(pool, (first, second));
        }
        env.storage().instance().set(&Slot::Pools, &all);
    }

    /// Makes somebody's pocket, or gives back the one that's there. Anyone may: whose it is and who may use it are
    /// part of its address, so a pocket for anybody else is another pocket.
    pub fn make(
        env: Env,
        owner: Address,
        guard: Address,
        kind: u32,
        number: u32,
    ) -> Result<Address, Refusal> {
        let at = Self::at(env.clone(), owner.clone(), guard.clone(), kind, number);
        if at.exists() {
            return Ok(at);
        }
        let kinds: Vec<BytesN<32>> = env.storage().instance().get(&Slot::Kinds).unwrap();
        let code = kinds.get(kind).ok_or(Refusal::NoSuchKind)?;
        let terms: Vec<Val> = env.storage().instance().get(&Slot::Terms).unwrap();
        env.deployer()
            .with_current_contract(salt(&env, &owner, &guard, kind, number))
            .deploy_contract(ContractExecutable::Wasm(code), (owner, guard, terms.get_unchecked(kind)));
        let real = Slot::Real(at.clone());
        env.storage().persistent().set(&real, &kind);
        env.storage().persistent().extend_ttl(&real, KEEP / 4, KEEP);
        awake(&env);
        Ok(at)
    }

    /// Where it is, whether or not it's been made.
    pub fn at(env: Env, owner: Address, guard: Address, kind: u32, number: u32) -> Address {
        env.deployer().with_current_contract(salt(&env, &owner, &guard, kind, number)).deployed_address()
    }

    pub fn real(env: Env, pocket: Address) -> Option<u32> {
        env.storage().persistent().get(&Slot::Real(pocket))
    }

    /// How much of `amount` this pocket may sell by itself right now, and takes note of it. For everybody's pockets
    /// together that's half the exchange's fee on one side of its pool, in each block, and four times that when our
    /// runner asks. To move the price by more than such a sale brings, somebody has to pay more in fees than they could
    /// win back from us, even if half the pool is theirs. What the pool had when this was made is the most that counts,
    /// so putting money in for a moment changes nothing.
    pub fn room(env: Env, pocket: Address, pool: Address, first: bool, amount: i128, ours: bool) -> i128 {
        pocket.require_auth();
        if Self::real(env.clone(), pocket).is_none() {
            panic_with_error!(&env, Refusal::NotOurs);
        }
        let pools: Map<Address, (i128, i128)> = env.storage().instance().get(&Slot::Pools).unwrap();
        let Some((one, two)) = pools.get(pool.clone()) else {
            panic_with_error!(&env, Refusal::NoSuchPool);
        };
        let (has, _, fee) = holds(&env, &pool, first);
        let share = has.min(if first { one } else { two }) * fee / ALL / 2;
        let most = if ours { share * OURS } else { share };
        let slot = Slot::Sold(pool, first);
        let now = env.ledger().sequence();
        let sold = match env.storage().temporary().get::<_, (u32, i128)>(&slot) {
            Some((block, sold)) if block == now => sold,
            _ => 0,
        };
        let may = amount.min(most - sold).max(0);
        env.storage().temporary().set(&slot, &(now, sold + may));
        may
    }

    /// A pocket says what it wants done with the coins Blend is about to lend it for a moment.
    pub fn next(env: Env, pocket: Address, swap: Swap) {
        pocket.require_auth();
        env.storage().temporary().set(&Slot::Next(pocket), &swap);
    }

    /// Blend calls this in the middle of such a loan, with the coins already here. A pocket can't be called back while
    /// it's at work, so this one swaps for it. Nothing ever stays here, and somebody who calls it without a loan finds
    /// nothing to swap.
    pub fn exec_op(env: Env, caller: Address, _coin: Address, _amount: i128, _fee: i128) {
        let slot = Slot::Next(caller.clone());
        let swap: Swap = env.storage().temporary().get(&slot).unwrap();
        env.storage().temporary().remove(&slot);
        let pool = Pool::new(&swap.pool, &swap.coin, &swap.into);
        if swap.wanted > 0 {
            pool.exactly(&env, swap.wanted, swap.sells);
        } else {
            pool.swap(&env, swap.sells);
        }
        home(&env, &swap.coin, &caller, 0);
        home(&env, &swap.into, &caller, 0);
    }
}

fn salt(env: &Env, owner: &Address, guard: &Address, kind: u32, number: u32) -> BytesN<32> {
    let mut bytes = owner.clone().to_xdr(env);
    bytes.append(&guard.clone().to_xdr(env));
    bytes.extend_from_array(&kind.to_be_bytes());
    bytes.extend_from_array(&number.to_be_bytes());
    env.crypto().sha256(&bytes).to_bytes()
}
