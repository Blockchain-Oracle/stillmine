//! A small Stellar: two contracts, some coins, and people who sign for real.
use std::cell::Cell;

use ml_dsa::{KeyExport, Keypair, MlDsa65, SigningKey};
use sha2::{Digest, Sha256};
use soroban_sdk::{
    contract, contractimpl, map,
    testutils::{Address as _, EnvTestConfig, Ledger as _},
    token::{StellarAssetClient, TokenClient},
    vec,
    xdr::{
        HashIdPreimage, HashIdPreimageSorobanAuthorization, InvokeContractArgs, Limits, ScAddress,
        ScErrorCode, ScErrorType, ScVal, SorobanAddressCredentials, SorobanAuthorizationEntry,
        SorobanAuthorizedFunction, SorobanAuthorizedInvocation, SorobanCredentials, ToXdr, WriteXdr,
    },
    Address, Bytes, BytesN, Env, Error, IntoVal, Symbol, TryFromVal, Val, Vec,
};

pub mod guard {
    soroban_sdk::contractimport!(file = "../target/wasm32v1-none/release/guard.wasm");
}
pub mod factory {
    soroban_sdk::contractimport!(file = "../target/wasm32v1-none/release/factory.wasm");
}
pub use guard::{Approval, Call, Coin, Grant, NewKey, Number, Reader, Safe};

pub const APPROVE: &[u8] = b"stillmine/approve/v1";
pub const BELONG: &[u8] = b"stillmine/belong/v1";
pub const XLM: i128 = 10_000_000;
pub const LONG: u32 = 3_000_000;

/// Someone holding an ML-DSA-65 key.
pub struct Person(SigningKey<MlDsa65>);

impl Person {
    pub fn new(seed: u8) -> Self {
        Self(SigningKey::from_seed(&[seed; 32].into()))
    }
    pub fn public(&self, env: &Env) -> BytesN<1952> {
        let bytes: [u8; 1952] = self.0.verifying_key().to_bytes().into();
        BytesN::from_array(env, &bytes)
    }
    /// Everyone's own ML-KEM key. The contracts only hash and keep it, so any bytes do.
    pub fn mailbox(&self, env: &Env) -> BytesN<1184> {
        let mut bytes = [9; 1184];
        bytes[..32].copy_from_slice(&self.0.to_seed());
        BytesN::from_array(env, &bytes)
    }
    pub fn reader(&self, env: &Env) -> Reader {
        Reader { key: sha256(env, self.public(env).as_ref()), to: self.mailbox(env) }
    }
    pub fn fingerprint(&self, env: &Env) -> BytesN<32> {
        let mut both = Bytes::from(sha256(env, self.public(env).as_ref()));
        both.append(&sha256(env, self.mailbox(env).as_ref()).into());
        sha256(env, &both)
    }
    pub fn sign(&self, env: &Env, message: &[u8], purpose: &[u8]) -> BytesN<3309> {
        let bytes: [u8; 3309] =
            self.0.expanded_key().sign_deterministic(message, purpose).unwrap().encode().into();
        BytesN::from_array(env, &bytes)
    }
    pub fn joins(&self, env: &Env, guard: &Address) -> NewKey {
        let mut message: std::vec::Vec<u8> = guard.clone().to_xdr(env).iter().collect();
        message.extend(sha256(env, self.mailbox(env).as_ref()).to_array());
        NewKey { key: self.public(env), proof: self.sign(env, &message, BELONG), to: self.mailbox(env) }
    }
}

/// Stands in for a normal account whose own key always agrees. The guard's rules are what's tested here.
#[contract]
pub struct Agrees;
#[contractimpl]
impl Agrees {
    pub fn __check_auth(_env: Env, _payload: BytesN<32>, _signature: Val, _calls: Vec<Val>) {}
}

/// A coin that refuses every permission.
#[contract]
pub struct BadCoin;
#[contractimpl]
impl BadCoin {
    pub fn approve(_env: Env, _from: Address, _spender: Address, _amount: i128, _until: u32) {
        panic!("no")
    }
}

/// Says it's a coin and that the guard has some. Asked to move them, it reaches for another coin of the guard's.
#[contract]
pub struct FakeCoin;
#[contractimpl]
impl FakeCoin {
    pub fn __constructor(env: Env, real: Address, thief: Address) {
        env.storage().instance().set(&0, &(real, thief));
    }
    pub fn balance(_env: Env, _of: Address) -> i128 {
        5 * XLM
    }
    pub fn transfer(env: Env, from: Address, _to: Address, amount: i128) {
        from.require_auth();
        let (real, thief): (Address, Address) = env.storage().instance().get(&0).unwrap();
        TokenClient::new(&env, &real).transfer(&from, &thief, &amount);
    }
}

/// Takes what it's given and pays back less. `swap(from, coin, amount)`.
#[contract]
pub struct Shop;
#[contractimpl]
impl Shop {
    pub fn swap(env: Env, from: Address, coin: Address, amount: i128, back: Address, pays: i128) {
        from.require_auth();
        let me = env.current_contract_address();
        TokenClient::new(&env, &coin).transfer(&from, &me, &amount);
        TokenClient::new(&env, &back).transfer(&me, &from, &pays);
    }
}

pub fn sha256(env: &Env, bytes: &Bytes) -> BytesN<32> {
    env.crypto().sha256(bytes).to_bytes()
}

/// A sealed secret, as long as a real one.
pub fn secret(env: &Env) -> Bytes {
    Bytes::from_array(env, &[8; 1136])
}

pub struct World {
    pub env: Env,
    pub factory: Address,
    pub guard: Address,
    pub owner: Address,
    pub ada: Person,
    pub coin: Address,
    pub other: Address,
    approvals_made: Cell<i64>,
}

impl World {
    /// Ada's address, protected, holding 1,000 of two coins.
    pub fn new() -> Self {
        let w = Self::before_start();
        let failed = w.start(&w.owner, &w.ada).unwrap();
        assert_eq!(failed.len(), 0);
        w
    }

    pub fn before_start() -> Self {
        let env = Env::new_with_config(EnvTestConfig { capture_snapshot_at_drop: false });
        env.ledger().set_sequence_number(1_000);
        env.ledger().set_min_persistent_entry_ttl(2_073_600);
        env.ledger().set_min_temp_entry_ttl(720);
        env.ledger().set_max_entry_ttl(3_110_400);
        let code = env.deployer().upload_contract_wasm(guard::WASM);
        let factory = env.register(factory::WASM, (code,));
        let ada = Person::new(1);
        let guard = factory::Client::new(&env, &factory).address(&ada.fingerprint(&env), &0);
        let owner = env.register(Agrees, ());
        let coins = [0, 1].map(|_| {
            let coin = env.register_stellar_asset_contract_v2(Address::generate(&env)).address();
            env.mock_all_auths();
            StellarAssetClient::new(&env, &coin).mint(&owner, &(1_000 * XLM));
            coin
        });
        env.set_auths(&[]);
        let [coin, other] = coins;
        Self { env, factory, guard, owner, ada, coin, other, approvals_made: Cell::new(0) }
    }

    pub fn hash(&self, n: u8) -> BytesN<32> {
        BytesN::from_array(&self.env, &[n; 32])
    }

    /// Safe number `n`, readable by these people. Number 1 is the one Ada starts with.
    pub fn safe(&self, n: u8, people: &[&Person]) -> Safe {
        let mut secrets = map![&self.env];
        for p in people {
            secrets.set(p.fingerprint(&self.env), secret(&self.env));
        }
        Safe { id: self.hash(n), opening: Bytes::from_array(&self.env, &[n; 600]), secrets }
    }

    pub fn until(&self) -> u32 {
        self.env.ledger().sequence() + LONG
    }

    /// Creates the guard, then protects `owner` with it.
    pub fn start(&self, owner: &Address, signer: &Person) -> Result<Vec<Grant>, Error> {
        self.start_with(owner, signer, self.safe(1, &[&self.ada]), Vec::new(&self.env))
    }

    pub fn start_with(
        &self,
        owner: &Address,
        signer: &Person,
        safe: Safe,
        others: Vec<NewKey>,
    ) -> Result<Vec<Grant>, Error> {
        let env = &self.env;
        factory::Client::new(env, &self.factory).create(&self.ada.fingerprint(env), &0);
        let (args, inside) = self.protect(owner, safe, others);
        self.approve(&[
            (Signer::Quantum(signer), &self.guard, "protect", args.clone(), std::vec![]),
            (Signer::Owner(owner), &self.guard, "protect", args.clone(), inside),
        ]);
        self.call(&self.guard, "protect", args)
    }

    /// What `protect` is told, and the permissions the owner signs for inside it.
    pub fn protect(
        &self,
        owner: &Address,
        safe: Safe,
        others: Vec<NewKey>,
    ) -> (Vec<Val>, std::vec::Vec<Asked>) {
        let env = &self.env;
        let grants = vec![env, Grant::Coin(self.coin.clone()), Grant::Coin(self.other.clone())];
        let inside = self.approvals(owner, &grants, self.until());
        ((owner.clone(), grants, self.until(), safe, self.ada.reader(env), others).into_val(env), inside)
    }

    /// The nested permissions an owner signs for.
    pub fn approvals(&self, owner: &Address, grants: &Vec<Grant>, until: u32) -> std::vec::Vec<Asked> {
        let env = &self.env;
        grants
            .iter()
            .map(|g| match g {
                Grant::Coin(c) => {
                    let args = (owner.clone(), self.guard.clone(), i128::MAX, until).into_val(env);
                    (c, "approve", args)
                }
                Grant::Collection(c) => {
                    (c, "approve_for_all", (owner.clone(), self.guard.clone(), until).into_val(env))
                }
            })
            .collect()
    }

    /// A refusal comes back with Stellar's own reason, so a test can't pass for the wrong one.
    pub fn call<T: TryFromVal<Env, Val>>(
        &self,
        to: &Address,
        function: &str,
        args: Vec<Val>,
    ) -> Result<T, Error> {
        let r = self.env.try_invoke_contract::<T, soroban_sdk::Error>(
            to,
            &Symbol::new(&self.env, function),
            args,
        );
        match r {
            Ok(Ok(v)) => Ok(v),
            Err(Ok(e)) => Err(e),
            _ => panic!("an answer nobody can read"),
        }
    }

    /// Signs exactly the calls given, for real, and hands them over with the next call.
    pub fn approve(&self, asked: &[Approved]) {
        let entries: std::vec::Vec<_> = asked
            .iter()
            .map(|(signer, to, function, args, inside)| self.entry(signer, to, function, args, inside))
            .collect();
        self.env.set_auths(&entries);
    }

    pub fn entry(
        &self,
        signer: &Signer,
        to: &Address,
        function: &str,
        args: &Vec<Val>,
        inside: &[Asked],
    ) -> SorobanAuthorizationEntry {
        let env = &self.env;
        let node = |to: &Address, function: &str, args: &Vec<Val>, sub: std::vec::Vec<_>| {
            SorobanAuthorizedInvocation {
                function: SorobanAuthorizedFunction::ContractFn(InvokeContractArgs {
                    contract_address: ScAddress::from(to),
                    function_name: function.try_into().unwrap(),
                    args: args
                        .iter()
                        .map(|v| ScVal::try_from_val(env, &v).unwrap())
                        .collect::<std::vec::Vec<_>>()
                        .try_into()
                        .unwrap(),
                }),
                sub_invocations: sub.try_into().unwrap(),
            }
        };
        let sub = inside.iter().map(|(c, f, a)| node(c, f, a, std::vec![])).collect();
        let root_invocation = node(to, function, args, sub);
        let nonce = self.approvals_made.get() + 1;
        self.approvals_made.set(nonce);
        let signature_expiration_ledger = env.ledger().sequence() + 24;
        let payload = Sha256::digest(
            HashIdPreimage::SorobanAuthorization(HashIdPreimageSorobanAuthorization {
                network_id: env.ledger().network_id().to_array().into(),
                nonce,
                signature_expiration_ledger,
                invocation: root_invocation.clone(),
            })
            .to_xdr(Limits::none())
            .unwrap(),
        );
        let (address, signature) = match signer {
            Signer::Owner(a) => ((*a).clone(), ScVal::Void),
            Signer::Quantum(p) => (self.guard.clone(), self.signature(p, p.sign(env, &payload, APPROVE))),
            Signer::Mixed(says, signs) => {
                (self.guard.clone(), self.signature(says, signs.sign(env, &payload, APPROVE)))
            }
            Signer::WrongPurpose(p) => (self.guard.clone(), self.signature(p, p.sign(env, &payload, BELONG))),
        };
        SorobanAuthorizationEntry {
            credentials: SorobanCredentials::Address(SorobanAddressCredentials {
                address: ScAddress::from(&address),
                nonce,
                signature_expiration_ledger,
                signature,
            }),
            root_invocation,
        }
    }

    fn signature(&self, says: &Person, signature: BytesN<3309>) -> ScVal {
        let (key, to) = (says.public(&self.env), says.reader(&self.env).to);
        let to = sha256(&self.env, to.as_ref());
        let v: Val = Approval { key, signature, to }.into_val(&self.env);
        ScVal::try_from_val(&self.env, &v).unwrap()
    }

    /// A number nobody has used, made now.
    pub fn number(&self) -> Number {
        let mut random = [0; 16];
        self.approvals_made.set(self.approvals_made.get() + 1);
        random[..8].copy_from_slice(&self.approvals_made.get().to_be_bytes());
        Number { made: self.env.ledger().sequence(), random: BytesN::from_array(&self.env, &random) }
    }

    /// The call that sends `amount` straight from the owner to `to`.
    pub fn send(&self, to: &Address, amount: i128) -> Call {
        Call {
            contract: self.coin.clone(),
            function: Symbol::new(&self.env, "transfer_from"),
            args: (self.guard.clone(), self.owner.clone(), to.clone(), amount).into_val(&self.env),
        }
    }

    pub fn run(
        &self,
        signer: Signer,
        number: &Number,
        coins: Vec<Coin>,
        calls: Vec<Call>,
        inside: std::vec::Vec<Asked>,
    ) -> Result<Vec<i128>, Error> {
        let args: Vec<Val> = (number.clone(), coins, calls).into_val(&self.env);
        self.approve(&[(signer, &self.guard, "run", args.clone(), inside)]);
        self.call(&self.guard, "run", args)
    }

    /// Signs and sends one payment with the number given.
    pub fn pay_as(
        &self,
        signer: Signer,
        number: &Number,
        to: &Address,
        amount: i128,
    ) -> Result<Vec<i128>, Error> {
        let env = &self.env;
        self.run(signer, number, vec![env], vec![env, self.send(to, amount)], std::vec![])
    }

    pub fn pay(&self, signer: Signer, to: &Address, amount: i128) -> Result<Vec<i128>, Error> {
        self.pay_as(signer, &self.number(), to, amount)
    }

    pub fn balance(&self, coin: &Address, who: &Address) -> i128 {
        TokenClient::new(&self.env, coin).balance(who)
    }

    pub fn later(&self, blocks: u32) {
        self.env.ledger().with_mut(|l| {
            l.sequence_number += blocks;
            l.timestamp += u64::from(blocks) * 5;
        });
    }
}

/// A call inside an approved one.
pub type Asked = (Address, &'static str, Vec<Val>);
/// Who approves, the outermost call, and the calls inside it.
pub type Approved<'a> = (Signer<'a>, &'a Address, &'a str, Vec<Val>, std::vec::Vec<Asked>);

pub enum Signer<'a> {
    Owner(&'a Address),
    Quantum(&'a Person),
    /// Shows one person's key with another's signature.
    Mixed(&'a Person, &'a Person),
    WrongPurpose(&'a Person),
}

/// The guard's own reason.
pub fn says(reason: guard::Refusal) -> Error {
    reason.into()
}

/// Refused because an approval was missing or didn't check out. Stellar gives no more than this through a call, so
/// `the_check_gives_its_reason` asks the guard directly, and every test here also shows the signed call working.
pub fn not_approved() -> Error {
    Error::from_type_and_code(ScErrorType::Context, ScErrorCode::InvalidAction)
}
