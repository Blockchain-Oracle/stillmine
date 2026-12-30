//! The guard. A person's normal Stellar address lets it move their coins, then switches its own key off for good.
//! From then on only an ML-DSA-65 key on the guard's list can spend. Nobody else can: there is no admin.
//!
//! Changing the owner's account later takes an *opening*: a transaction approved in advance that brings in a one-time
//! key. It sits here in a safe that only the wallet's own keys can read. The next safe is always stored before the
//! live one is used, so a phone that dies halfway never leaves a wallet that can't be opened again.
#![no_std]
mod types;

use common::{name, FactoryClient, Fingerprint, APPROVE};
use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contractimpl,
    crypto::Hash,
    token::TokenClient,
    vec,
    xdr::ToXdr,
    Address, Bytes, BytesN, ContractExecutable, Env, Error, IntoVal, Map, Symbol, Val, Vec,
};
pub use types::*;

/// Blocks in a day, at one every five seconds.
const DAY: u32 = 17_280;
/// Every use keeps the guard itself alive this long.
const KEEP: u32 = 120 * DAY;
/// More devices than anyone has. Every safe holds a secret for each, and Stellar lets a guard keep 64 KB of them.
const MOST_KEYS: u32 = 10;
const MOST_SAFES: u32 = 4;
/// Without a limit, a stolen device could store something so big that nothing fits beside it anymore.
const MOST_OPENING: u32 = 2_048;
/// What sealing 32 bytes to one ML-KEM-768 key always comes to.
const SECRET: u32 = 1_136;

#[contract]
pub struct Guard;

#[contractimpl]
impl Guard {
    pub fn __constructor(env: Env, factory: Address, first: Fingerprint, number: u32) {
        let store = env.storage().instance();
        store.set(&Slot::Factory, &factory);
        store.set(&Slot::Keys, &vec![&env, first.clone()]);
        store.set(&Slot::Born, &(first, number));
    }

    /// Once, before the old key goes off: remembers the owner for good, takes its permissions, keeps the first safe.
    /// `me` is the key it was made for. Gives back the permissions that failed, so the wallet can stop in time.
    pub fn protect(
        env: Env,
        owner: Address,
        grants: Vec<Grant>,
        until: u32,
        safe: Safe,
        me: Reader,
        others: Vec<NewKey>,
    ) -> Result<Vec<Grant>, Refusal> {
        env.current_contract_address().require_auth();
        owner.require_auth();
        let store = env.storage().instance();
        if store.has(&Slot::Owner) {
            return Err(Refusal::AlreadyProtected);
        }
        store.set(&Slot::Owner, &owner);
        let first = keys(&env).first_unchecked();
        if name(&env, &me.key, &sha256(&env, me.to.as_ref())) != first {
            return Err(Refusal::NotItsKeys);
        }
        env.storage().persistent().set(&Slot::Reader(first), &me);
        for new in others.iter() {
            join(&env, new)?;
        }
        readable_by_all(&env, &safe)?;
        env.storage().persistent().set(&Slot::Safes, &vec![&env, safe]);
        Ok(allow(&env, &owner, grants, i128::MAX, until))
    }

    /// Permissions again, or for a new coin. Either a transaction the owner approved long ago, or its one-time key.
    /// They only ever go to this guard. Gives back the ones that failed.
    pub fn renew(env: Env, grants: Vec<Grant>, until: u32) -> Result<Vec<Grant>, Refusal> {
        let owner = owner(&env)?;
        owner.require_auth();
        keep_alive(&env);
        Ok(allow(&env, &owner, grants, i128::MAX, until))
    }

    /// Takes permissions back, all at once, for someone who leaves. Gives back the ones that wouldn't end.
    pub fn release(env: Env, grants: Vec<Grant>) -> Result<Vec<Grant>, Refusal> {
        let owner = owner(&env)?;
        owner.require_auth();
        Ok(allow(&env, &owner, grants, 0, 0))
    }

    /// One action, approved once: take coins from the owner, use them, hand everything back.
    /// Gives back how much of each coin the calls left, in the order they were named.
    pub fn run(env: Env, number: Number, coins: Vec<Coin>, calls: Vec<Call>) -> Result<Vec<i128>, Refusal> {
        // First, so that asking twice always gets this answer and no other.
        let mark = Slot::Done(number.clone());
        if env.storage().temporary().has(&mark) {
            return Err(Refusal::AlreadyDone);
        }
        let block = env.ledger().sequence();
        if number.made.abs_diff(block) > DAY / 2 {
            return Err(Refusal::OldNumber);
        }
        let me = env.current_contract_address();
        me.require_auth();
        let owner = owner(&env)?;

        let what = env.crypto().sha256(&(coins.clone(), calls.clone()).to_xdr(&env)).to_bytes();
        env.storage().temporary().set(&mark, &Happened { block, what });
        env.storage().temporary().extend_ttl(&mark, DAY, DAY);
        keep_alive(&env);

        // Measured first, so coins that were already here can't pass for what an action earned.
        let mut before = Vec::new(&env);
        for c in coins.iter() {
            before.push_back(TokenClient::new(&env, &c.coin).balance(&me));
        }
        for c in coins.iter().filter(|c| c.take != 0) {
            TokenClient::new(&env, &c.coin).transfer_from(&me, &owner, &me, &c.take);
        }
        for call in calls.iter() {
            let _: Val = env.invoke_contract(&call.contract, &call.function, call.args);
        }
        let mut left = Vec::new(&env);
        for (c, before) in coins.iter().zip(before.iter()) {
            let coin = TokenClient::new(&env, &c.coin);
            let all = coin.balance(&me);
            if all - before < c.least {
                return Err(Refusal::TooLittle);
            }
            if all > 0 {
                coin.transfer(&me, &owner, &all);
            }
            left.push_back(all - before);
        }
        Done { number }.publish(&env);
        Ok(left)
    }

    /// Sends the owner what somebody else paid to this guard, like a market when a stop goes off. Anybody may ask,
    /// because it can't go anywhere else. Gives back how much there was.
    pub fn home(env: Env, coin: Address) -> Result<i128, Refusal> {
        let owner = owner(&env)?;
        let me = env.current_contract_address();
        let coin = TokenClient::new(&env, &coin);
        let all = coin.balance(&me);
        if all > 0 {
            coin.transfer(&me, &owner, &all);
        }
        Ok(all)
    }

    /// Stores the next safe. Always before the live one, named by its id, is opened. The live one stays, and so does
    /// everything stored after it: two devices can be at it in the same moment, and only the account knows who won.
    pub fn save(env: Env, live: BytesN<32>, next: Safe) -> Result<(), Refusal> {
        env.current_contract_address().require_auth();
        save(&env, live, next)
    }

    /// Adds a device or backup words. `secrets` holds each stored safe's secret, sealed to the new key.
    pub fn add_key(env: Env, new: NewKey, secrets: Map<BytesN<32>, Bytes>) -> Result<(), Refusal> {
        env.current_contract_address().require_auth();
        let key = join(&env, new)?;
        let mut safes = safes(&env)?;
        for i in 0..safes.len() {
            let mut safe = safes.get_unchecked(i);
            let secret = secrets.get(safe.id.clone()).ok_or(Refusal::SecretForEach)?;
            if secret.len() != SECRET {
                return Err(Refusal::WrongSize);
            }
            safe.secrets.set(key.clone(), secret);
            safes.set(i, safe);
        }
        env.storage().persistent().set(&Slot::Safes, &safes);
        Ok(())
    }

    /// Stops every key but these, at once. It says who stays and not who goes, so a thief who adds one more key in the
    /// same moment loses that one too. Whoever goes still knows the live safe's secret, so the next safe comes with it,
    /// sealed only for those who stay. The wallet then opens and closes the account, and what they know is worthless.
    pub fn keep_only(env: Env, stay: Vec<Fingerprint>, live: BytesN<32>, next: Safe) -> Result<(), Refusal> {
        env.current_contract_address().require_auth();
        let before = keys(&env);
        if stay.is_empty() {
            return Err(Refusal::LastKey);
        }
        // In the order they came, each once, whatever order they're named in.
        let mut keys = Vec::new(&env);
        for key in before.iter() {
            if stay.contains(&key) {
                keys.push_back(key);
            } else {
                env.storage().persistent().remove(&Slot::Reader(key.clone()));
                KeyRemoved { key }.publish(&env);
            }
        }
        if keys.len() != stay.len() {
            return Err(Refusal::UnknownKey);
        }
        env.storage().instance().set(&Slot::Keys, &keys);
        save(&env, live, next)
    }

    /// New code for this one guard. Asks the owner's account too, which only answers during an opening, because the
    /// waiting renewals name the old code and must be replaced with it.
    pub fn upgrade(env: Env, code: BytesN<32>) -> Result<(), Refusal> {
        env.current_contract_address().require_auth();
        owner(&env)?.require_auth();
        env.deployer().update_current_contract(ContractExecutable::Wasm(code));
        Ok(())
    }

    pub fn owner(env: Env) -> Option<Address> {
        owner(&env).ok()
    }

    pub fn keys(env: Env) -> Vec<Fingerprint> {
        keys(&env)
    }

    /// What became of an action, for a day after it happened.
    pub fn done(env: Env, number: Number) -> Option<Happened> {
        env.storage().temporary().get(&Slot::Done(number))
    }

    pub fn safes(env: Env) -> Vec<Safe> {
        safes(&env).unwrap_or(Vec::new(&env))
    }

    /// What to seal a secret to, for one of this guard's keys.
    pub fn reader(env: Env, key: Fingerprint) -> Option<Reader> {
        env.storage().persistent().get(&Slot::Reader(key))
    }
}

#[contractimpl]
impl CustomAccountInterface for Guard {
    type Signature = Approval;
    type Error = Refusal;

    fn __check_auth(
        env: Env,
        payload: Hash<32>,
        approval: Approval,
        calls: Vec<Context>,
    ) -> Result<(), Refusal> {
        // The outermost call comes first. Starting anywhere else would let a bare transfer slip past `run`,
        // with no number and nothing handed back.
        match calls.first() {
            Some(Context::Contract(call)) if call.contract == env.current_contract_address() => {}
            _ => return Err(Refusal::NotOurs),
        }
        if !keys(&env).contains(name(&env, &sha256(&env, approval.key.as_ref()), &approval.to)) {
            return Err(Refusal::UnknownKey);
        }
        let message = Bytes::from(payload.to_bytes());
        let purpose = Bytes::from_slice(&env, APPROVE);
        env.crypto().ml_dsa_65_verify(&approval.key, &message, &approval.signature, &purpose);
        Ok(())
    }
}

fn owner(env: &Env) -> Result<Address, Refusal> {
    env.storage().instance().get(&Slot::Owner).ok_or(Refusal::NotProtected)
}

fn keys(env: &Env) -> Vec<Fingerprint> {
    env.storage().instance().get(&Slot::Keys).unwrap()
}

fn safes(env: &Env) -> Result<Vec<Safe>, Refusal> {
    env.storage().persistent().get(&Slot::Safes).ok_or(Refusal::NotProtected)
}

fn sha256(env: &Env, bytes: &Bytes) -> BytesN<32> {
    env.crypto().sha256(bytes).to_bytes()
}

/// Only this guard's own record. Its code is shared by every guard and costs far more to keep, so our server pays for
/// that, and nobody's payment ever does.
fn keep_alive(env: &Env) {
    env.deployer().extend_ttl_for_contract_instance(env.current_contract_address(), KEEP / 4, KEEP);
}

/// Lets the guard move this much of each coin, and every collection, until a block. Nothing until 0 ends it. One that
/// refuses is skipped and named, so it can't stop the others.
fn allow(env: &Env, owner: &Address, grants: Vec<Grant>, amount: i128, until: u32) -> Vec<Grant> {
    let me = env.current_contract_address();
    let mut failed = Vec::new(env);
    for grant in grants.iter() {
        let (contract, function, args) = match &grant {
            Grant::Coin(coin) => {
                (coin, Symbol::new(env, "approve"), (owner, &me, amount, until).into_val(env))
            }
            Grant::Collection(collection) => {
                (collection, Symbol::new(env, "approve_for_all"), (owner, &me, until).into_val(env))
            }
        };
        if !matches!(env.try_invoke_contract::<(), Error>(contract, &function, args), Ok(Ok(()))) {
            failed.push_back(grant);
        }
    }
    failed
}

/// Puts a key on the list. The factory checks that the key agreed, and writes it down so the key can find its way here.
fn join(env: &Env, new: NewKey) -> Result<Fingerprint, Refusal> {
    let store = env.storage().instance();
    let (signing, to) = (sha256(env, new.key.as_ref()), sha256(env, new.to.as_ref()));
    let (mut keys, key) = (keys(env), name(env, &signing, &to));
    if keys.contains(&key) {
        return Err(Refusal::KeyTwice);
    }
    if keys.len() >= MOST_KEYS {
        return Err(Refusal::TooManyKeys);
    }
    let factory: Address = store.get(&Slot::Factory).unwrap();
    let (first, number): (Fingerprint, u32) = store.get(&Slot::Born).unwrap();
    FactoryClient::new(env, &factory).list(&first, &number, &new.key, &to, &new.proof);

    keys.push_back(key.clone());
    store.set(&Slot::Keys, &keys);
    env.storage().persistent().set(&Slot::Reader(key.clone()), &Reader { key: signing, to: new.to });
    KeyAdded { key: key.clone() }.publish(env);
    Ok(key)
}

fn save(env: &Env, live: BytesN<32>, next: Safe) -> Result<(), Refusal> {
    readable_by_all(env, &next)?;
    let safes = safes(env)?;
    let live = safes.iter().position(|s| s.id == live).ok_or(Refusal::NoSuchSafe)? as u32;
    let mut kept = vec![env, safes.get_unchecked(live)];
    for i in (live + 1).max((safes.len() + 2).saturating_sub(MOST_SAFES))..safes.len() {
        let safe = safes.get_unchecked(i);
        if safe.id != next.id {
            kept.push_back(safe);
        }
    }
    kept.push_back(next);
    env.storage().persistent().set(&Slot::Safes, &kept);
    Ok(())
}

fn readable_by_all(env: &Env, safe: &Safe) -> Result<(), Refusal> {
    let keys = keys(env);
    if safe.secrets.len() != keys.len() || !keys.iter().all(|k| safe.secrets.contains_key(k)) {
        return Err(Refusal::SecretForEach);
    }
    if safe.opening.len() > MOST_OPENING || safe.secrets.values().iter().any(|s| s.len() != SECRET) {
        return Err(Refusal::WrongSize);
    }
    Ok(())
}
