//! What the guard and the factory say to each other.
#![no_std]
use soroban_sdk::{contractclient, Bytes, BytesN, Env};

/// ML-DSA-65, as FIPS 204 encodes it.
pub type PublicKey = BytesN<1952>;
pub type Signature = BytesN<3309>;
/// ML-KEM-768, as FIPS 203 encodes it. Other devices seal secrets to it.
pub type SealingKey = BytesN<1184>;
/// The name of one device, or of backup words. It covers both of its keys, so nobody can keep the name and swap the
/// key that secrets are sealed to. All a guard checks: keeping the signing key would be most of a wallet's cost.
pub type Fingerprint = BytesN<32>;

/// From sha256 of each key.
pub fn name(env: &Env, key: &BytesN<32>, to: &BytesN<32>) -> Fingerprint {
    let mut both = Bytes::from(key.clone());
    both.append(&to.clone().into());
    env.crypto().sha256(&both).to_bytes()
}

/// What a signature is for. One made for either of these is worthless for the other.
pub const APPROVE: &[u8] = b"stillmine/approve/v1";
pub const BELONG: &[u8] = b"stillmine/belong/v1";

#[contractclient(name = "FactoryClient")]
pub trait Factory {
    fn list(env: Env, first: Fingerprint, number: u32, key: PublicKey, to: BytesN<32>, proof: Signature);
}
