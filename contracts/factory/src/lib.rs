//! Makes guards, and helps a key find its own. No admin and no upgrade: this code can never change.
#![no_std]
use common::{name, Fingerprint, PublicKey, Signature, BELONG};
use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, xdr::ToXdr, Address, Bytes, BytesN,
    ContractExecutable, Env, Vec,
};

#[contracterror]
#[derive(Copy, Clone, Debug, PartialEq)]
#[repr(u32)]
pub enum Refusal {
    NoSuchGuard = 1,
}

#[contracttype]
enum Slot {
    /// The guard's code.
    Code,
    /// Guards a key was added to later. Its first guards need no list: their address comes from the key.
    Guards(Fingerprint),
}

#[contract]
pub struct Factory;

#[contractimpl]
impl Factory {
    pub fn __constructor(env: Env, code: BytesN<32>) {
        env.storage().instance().set(&Slot::Code, &code);
    }

    /// Makes the guard for a key, or gives back the one that's there. Anyone may: the result is always the same.
    pub fn create(env: Env, first: Fingerprint, number: u32) -> Address {
        let at = Self::address(env.clone(), first.clone(), number);
        if at.exists() {
            return at;
        }
        let code: BytesN<32> = env.storage().instance().get(&Slot::Code).unwrap();
        let args = (env.current_contract_address(), first.clone(), number);
        env.deployer()
            .with_current_contract(salt(&env, &first, number))
            .deploy_contract(ContractExecutable::Wasm(code), args)
    }

    /// Where a key's guard is, whether or not it's been made. Numbers count a person's wallets from 0.
    pub fn address(env: Env, first: Fingerprint, number: u32) -> Address {
        env.deployer().with_current_contract(salt(&env, &first, number)).deployed_address()
    }

    /// Writes down that a key belongs to a guard. The key itself must say so, and say which key secrets go to: `to` is
    /// that one's sha256. The check is here and not in the guard, because a guard can be given new code by its owner,
    /// and new code could lie.
    pub fn list(
        env: Env,
        first: Fingerprint,
        number: u32,
        key: PublicKey,
        to: BytesN<32>,
        proof: Signature,
    ) -> Result<(), Refusal> {
        let guard = Self::address(env.clone(), first, number);
        if !guard.exists() {
            return Err(Refusal::NoSuchGuard);
        }
        let mut message = guard.clone().to_xdr(&env);
        message.append(&to.clone().into());
        env.crypto().ml_dsa_65_verify(&key, &message, &proof, &Bytes::from_slice(&env, BELONG));

        let slot = Slot::Guards(name(&env, &env.crypto().sha256(key.as_ref()).to_bytes(), &to));
        let mut guards = guards(&env, &slot);
        // Listing twice is fine. Anyone can copy a proof and send it first, and that must not get in the way.
        if !guards.contains(&guard) {
            guards.push_back(guard);
            env.storage().persistent().set(&slot, &guards);
        }
        Ok(())
    }

    /// The guards a key was added to. Ask each one if it still has the key.
    pub fn find(env: Env, key: Fingerprint) -> Vec<Address> {
        guards(&env, &Slot::Guards(key))
    }
}

fn guards(env: &Env, slot: &Slot) -> Vec<Address> {
    env.storage().persistent().get(slot).unwrap_or(Vec::new(env))
}

fn salt(env: &Env, first: &Fingerprint, number: u32) -> BytesN<32> {
    let mut bytes = Bytes::from(first.clone());
    bytes.extend_from_array(&number.to_be_bytes());
    env.crypto().sha256(&bytes).to_bytes()
}
