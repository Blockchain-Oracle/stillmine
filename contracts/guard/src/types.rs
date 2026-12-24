//! Everything a guard is told, remembers and answers.
use common::{Fingerprint, PublicKey, SealingKey, Signature};
use soroban_sdk::{
    contracterror, contractevent, contracttype, Address, Bytes, BytesN, Map, Symbol, Val, Vec,
};

/// Why the guard said no. Wallets turn these into words, so the numbers never change.
#[contracterror]
#[derive(Copy, Clone, Debug, PartialEq)]
#[repr(u32)]
pub enum Refusal {
    /// This action already happened. It means "paid", never "failed".
    AlreadyDone = 1,
    /// The key isn't on the list.
    UnknownKey = 2,
    /// The approval starts outside this guard.
    NotOurs = 3,
    NotProtected = 4,
    AlreadyProtected = 5,
    /// Less came back than was promised.
    TooLittle = 6,
    LastKey = 7,
    KeyTwice = 8,
    TooManyKeys = 9,
    /// Every key must be able to read every safe.
    SecretForEach = 10,
    /// The action's number was made too long ago, or too far ahead.
    OldNumber = 11,
    NoSuchSafe = 12,
    /// The keys shown aren't the ones this guard was made for.
    NotItsKeys = 13,
    /// A safe or a secret isn't the size of a real one.
    WrongSize = 14,
}

/// Something the owner lets the guard move.
#[contracttype]
#[derive(Clone)]
pub enum Grant {
    /// Any amount of one coin.
    Coin(Address),
    /// Every item the owner has in one collection.
    Collection(Address),
}

/// One action's own number, the same on every try. `made` is the block it was made in, so a number can't be used
/// after the guard has forgotten it.
#[contracttype]
#[derive(Clone)]
pub struct Number {
    pub made: u32,
    pub random: BytesN<16>,
}

/// What became of a number.
#[contracttype]
#[derive(Clone)]
pub struct Happened {
    pub block: u32,
    /// sha256 of the coins and calls. Tells two tries with one number apart, such as a swap at a newer price.
    pub what: BytesN<32>,
}

/// One coin in an action. Name each coin once.
#[contracttype]
#[derive(Clone)]
pub struct Coin {
    pub coin: Address,
    /// Taken from the owner before the calls. Zero for a coin that only comes back.
    pub take: i128,
    /// The least that must be there to hand back after them.
    pub least: i128,
}

#[contracttype]
#[derive(Clone)]
pub struct Call {
    pub contract: Address,
    pub function: Symbol,
    pub args: Vec<Val>,
}

/// The signature on every approval. It brings along what its name is made of.
#[contracttype]
#[derive(Clone)]
pub struct Approval {
    pub key: PublicKey,
    pub signature: Signature,
    /// sha256 of its ML-KEM key.
    pub to: BytesN<32>,
}

/// The one way to change the owner's account later, locked so that only this wallet's keys can read it.
#[contracttype]
#[derive(Clone)]
pub struct Safe {
    /// Hash of the opening transaction. Also a signer on the owner's account while the safe is the live one.
    pub id: BytesN<32>,
    /// The opening, locked with a secret made for this safe alone.
    pub opening: Bytes,
    /// That secret, sealed to each key.
    pub secrets: Map<Fingerprint, Bytes>,
}

/// Another device, or backup words.
#[contracttype]
#[derive(Clone)]
pub struct NewKey {
    pub key: PublicKey,
    /// Its own signature over the guard's address and `to`, so nobody adds a key that doesn't work, isn't theirs, or
    /// has someone else reading its secrets.
    pub proof: Signature,
    pub to: SealingKey,
}

/// What a name is made of, so whoever seals a secret can check first whom it's for.
#[contracttype]
#[derive(Clone)]
pub struct Reader {
    /// sha256 of its ML-DSA key.
    pub key: BytesN<32>,
    pub to: SealingKey,
}

#[contracttype]
pub(crate) enum Slot {
    Factory,
    /// The first key's fingerprint and the wallet's number. They make the guard's address.
    Born,
    Keys,
    Owner,
    /// The live safe and the ones stored after it. During a change nobody can be sure which of them counts.
    Safes,
    Reader(Fingerprint),
    /// Kept for a day.
    Done(Number),
}

#[contractevent(topics = ["done"])]
pub struct Done {
    #[topic]
    pub number: Number,
}

#[contractevent(topics = ["key_added"])]
pub struct KeyAdded {
    #[topic]
    pub key: Fingerprint,
}

#[contractevent(topics = ["key_removed"])]
pub struct KeyRemoved {
    #[topic]
    pub key: Fingerprint,
}
