//! What the guard and the factory say to each other.
#![no_std]
use soroban_sdk::{contractclient, BytesN, Env};

/// ML-DSA-65, as FIPS 204 encodes it.
pub type PublicKey = BytesN<1952>;
pub type Signature = BytesN<3309>;
/// sha256 of a public key. All a guard remembers of one: keeping the whole key would be most of a wallet's cost.
pub type Fingerprint = BytesN<32>;

/// What a signature is for. One made for either of these is worthless for the other.
pub const APPROVE: &[u8] = b"stillmine/approve/v1";
pub const BELONG: &[u8] = b"stillmine/belong/v1";

#[contractclient(name = "FactoryClient")]
pub trait Factory {
    fn list(env: Env, first: Fingerprint, number: u32, key: PublicKey, proof: Signature);
}
