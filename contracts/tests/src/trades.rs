//! Long and short on Lumens, tried against the compiled contracts and against Blend's own code as it runs on the real
//! network (`theirs/blend.wasm`, read from it on 2026-12-30), with its real settings. Played here: the price source, and
//! the exchange, by the formula its plain pools use.
use crate::cost::asks;
use soroban_sdk::{
    contract, contractimpl, contracttype,
    testutils::{Address as _, EnvTestConfig, IssuerFlags, Ledger as _, MockAuth, MockAuthInvoke},
    token::{StellarAssetClient, TokenClient},
    vec, Address, Env, IntoVal, String, Val, Vec,
};

pub mod margin {
    soroban_sdk::contractimport!(file = "../target/wasm32v1-none/release/margin.wasm");
}
pub mod pockets {
    soroban_sdk::contractimport!(file = "../target/wasm32v1-none/release/pockets.wasm");
}
pub mod blend {
    soroban_sdk::contractimport!(file = "theirs/blend.wasm");
}
use self::margin::{Held, Pressed, Refusal, Terms, Trade};

const ONE: i128 = 10_000_000;
const NOW: u64 = 1_798_657_500;
const STEP: u64 = 300;

#[contracttype]
pub enum Asset {
    Stellar(Address),
    Other(soroban_sdk::Symbol),
}
#[contracttype]
#[derive(Clone)]
pub struct Price {
    pub price: i128,
    pub timestamp: u64,
}
#[contract]
pub struct Source;
#[contractimpl]
impl Source {
    pub fn says(env: Env, coin: Address, price: i128, timestamp: u64) {
        env.storage().persistent().set(&coin, &Price { price, timestamp });
    }
    pub fn silent(env: Env, coin: Address) {
        env.storage().persistent().remove(&coin);
    }
    pub fn lastprice(env: Env, asset: Asset) -> Option<Price> {
        let Asset::Stellar(coin) = asset else { return None };
        env.storage().persistent().get(&coin)
    }
    pub fn decimals() -> u32 {
        7
    }
}

/// What Blend asks its insurers before it opens.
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
pub struct Insurers;
#[contractimpl]
impl Insurers {
    pub fn pool_data(_env: Env, _pool: Address) -> Behind {
        let much = 1_000_000 * ONE;
        Behind { blnd: much, q4w_pct: 0, shares: much, token_spot_price: ONE, tokens: much, usdc: much }
    }
}

/// A plain pool of two coins, 0.1%. It has as much of both as it needs, and `holds` is what its price comes from.
#[contract]
pub struct Plain;
#[contractimpl]
impl Plain {
    pub fn __constructor(env: Env, coins: Vec<Address>) {
        env.storage().instance().set(&0, &coins);
    }
    pub fn holds(env: Env, reserves: Vec<u128>) {
        env.storage().instance().set(&1, &reserves);
    }
    pub fn get_reserves(env: Env) -> Vec<u128> {
        env.storage().instance().get(&1).unwrap()
    }
    pub fn get_fee_fraction() -> u32 {
        10
    }
    pub fn estimate_swap(env: Env, in_idx: u32, out_idx: u32, in_amount: u128) -> u128 {
        let has = Self::get_reserves(env);
        let (a, b) = (has.get(in_idx).unwrap(), has.get(out_idx).unwrap());
        let out = b * in_amount / (a + in_amount);
        out - (out * 10).div_ceil(10_000)
    }
    pub fn estimate_swap_strict_receive(env: Env, in_idx: u32, out_idx: u32, out_amount: u128) -> u128 {
        let has = Self::get_reserves(env);
        let (a, b) = (has.get(in_idx).unwrap(), has.get(out_idx).unwrap());
        let out = (out_amount * 10_000).div_ceil(9_990);
        a * out / (b - out) + 1
    }
    pub fn swap(env: Env, user: Address, in_idx: u32, out_idx: u32, in_amount: u128, out_min: u128) -> u128 {
        user.require_auth();
        let out = Self::estimate_swap(env.clone(), in_idx, out_idx, in_amount);
        assert!(out >= out_min);
        Self::moves(&env, &user, in_idx, out_idx, in_amount, 0, out);
        out
    }
    pub fn swap_strict_receive(
        env: Env,
        user: Address,
        in_idx: u32,
        out_idx: u32,
        out_amount: u128,
        in_max: u128,
    ) -> u128 {
        user.require_auth();
        let costs = Self::estimate_swap_strict_receive(env.clone(), in_idx, out_idx, out_amount);
        assert!(costs <= in_max);
        Self::moves(&env, &user, in_idx, out_idx, in_max, in_max - costs, out_amount);
        costs
    }
}
impl Plain {
    fn moves(env: &Env, user: &Address, a: u32, b: u32, takes: u128, returns: u128, gives: u128) {
        let coins: Vec<Address> = env.storage().instance().get(&0).unwrap();
        let (from, to) = (coins.get(a).unwrap(), coins.get(b).unwrap());
        let (me, mut has) = (env.current_contract_address(), Self::get_reserves(env.clone()));
        TokenClient::new(env, &from).transfer(user, &me, &(takes as i128));
        if returns > 0 {
            TokenClient::new(env, &from).transfer(&me, user, &(returns as i128));
        }
        TokenClient::new(env, &to).transfer(&me, user, &(gives as i128));
        has.set(a, has.get(a).unwrap() + takes - returns);
        has.set(b, has.get(b).unwrap() - gives);
        env.storage().instance().set(&1, &has);
    }
}

pub struct Desk {
    pub env: Env,
    lumens: Address,
    dollar: Address,
    source: Address,
    plain: Address,
    lends: Address,
    pockets: Address,
    runner: Address,
}

/// Somebody with a wallet, and their pocket.
struct One {
    owner: Address,
    guard: Address,
    at: Address,
}

/// The price of a Lumen on 2026-12-30, and what the exchange's plain pool held.
const LUMEN: i128 = 1_066_596;
const DEEP: i128 = 783_825 * ONE;

fn reserve(index: u32) -> blend::ReserveConfig {
    let lumens = index == 0;
    let of = |a: u32, b: u32| if lumens { a } else { b };
    blend::ReserveConfig {
        index,
        decimals: 7,
        enabled: true,
        c_factor: of(7_500_000, 9_500_000),
        l_factor: of(7_500_000, 9_500_000),
        util: of(4_000_000, 8_000_000),
        max_util: of(7_000_000, 9_000_000),
        r_base: of(100_000, 300_000),
        r_one: of(300_000, 400_000),
        r_two: of(3_000_000, 1_200_000),
        r_three: 50_000_000,
        reactivity: of(50, 20),
        supply_cap: 10_000_000_000_000_000,
    }
}

impl Desk {
    pub fn new() -> Self {
        let env = Env::new_with_config(EnvTestConfig { capture_snapshot_at_drop: false });
        env.cost_estimate().budget().reset_unlimited();
        env.ledger().with_mut(|l| {
            l.sequence_number = 1_000;
            l.timestamp = NOW;
            l.min_persistent_entry_ttl = 2_073_600;
            l.min_temp_entry_ttl = 17_280;
            l.max_entry_ttl = 3_110_400;
        });
        env.mock_all_auths_allowing_non_root_auth();
        let coin = || {
            let coin = env.register_stellar_asset_contract_v2(Address::generate(&env));
            coin.issuer().set_flag(IssuerFlags::RevocableFlag);
            coin.address()
        };
        let (lumens, dollar, admin) = (coin(), coin(), Address::generate(&env));
        let source = env.register(Source, ());
        let insurers = env.register(Insurers, ());
        let name = String::from_str(&env, "Fixed");
        let lends = env.register(
            blend::WASM,
            (&admin, name, &source, 2_000_000_u32, 6_u32, 5 * ONE, &insurers, &Address::generate(&env)),
        );
        let coins = if lumens < dollar { [&lumens, &dollar] } else { [&dollar, &lumens] };
        let plain = env.register(Plain, (vec![&env, coins[0].clone(), coins[1].clone()],));
        // Both know each other's address, and neither can be changed. So one is worked out before it's made.
        let runner = Address::generate(&env);
        let code = env.deployer().upload_contract_wasm(margin::WASM);
        let pockets = Address::generate(&env);
        let terms = Terms {
            pockets: pockets.clone(),
            lends: lends.clone(),
            dollar: dollar.clone(),
            lumens: lumens.clone(),
            pool: plain.clone(),
            runner: runner.clone(),
            least: 10 * ONE,
        };
        let terms: Vec<Val> = vec![&env, terms.into_val(&env)];
        let d = Self { env, lumens, dollar, source, plain, lends, pockets, runner };
        // It looks at what the pool has at that moment.
        d.pays(LUMEN);
        let told = (vec![&d.env, code], terms, vec![&d.env, d.plain.clone()]);
        d.env.register_at(&d.pockets, pockets::WASM, told);
        for coin in [&d.lumens, &d.dollar] {
            StellarAssetClient::new(&d.env, coin).mint(&d.plain, &(1_000_000_000 * ONE));
        }
        d.price(LUMEN);
        let lend = d.blend();
        for (index, coin) in [&d.lumens, &d.dollar].into_iter().enumerate() {
            lend.queue_set_reserve(coin, &reserve(index as u32));
            lend.set_reserve(coin);
        }
        lend.set_status(&0);
        let rich = Address::generate(&d.env);
        for (coin, much) in [(&d.lumens, 700_000_000), (&d.dollar, 28_000_000)] {
            StellarAssetClient::new(&d.env, coin).mint(&rich, &(much * ONE));
            d.asks(&rich, coin, much * ONE, 2);
        }
        d.asks(&rich, &d.dollar, 20_000_000 * ONE, 4);
        d.env.set_auths(&[]);
        d
    }
    fn blend(&self) -> blend::Client<'_> {
        blend::Client::new(&self.env, &self.lends)
    }
    fn asks(&self, who: &Address, coin: &Address, amount: i128, request_type: u32) {
        let asks = vec![&self.env, blend::Request { address: coin.clone(), amount, request_type }];
        self.blend().submit(who, who, who, &asks);
    }
    fn gives(&self, coin: &Address, to: &Address, amount: i128) {
        self.env.mock_all_auths();
        StellarAssetClient::new(&self.env, coin).mint(to, &amount);
        self.env.set_auths(&[]);
    }
    fn has(&self, coin: &Address, who: &Address) -> i128 {
        TokenClient::new(&self.env, coin).balance(who)
    }
    /// The same price at the source and on the exchange.
    fn price(&self, lumen: i128) {
        self.says(lumen);
        self.pays(lumen);
    }
    fn says(&self, lumen: i128) {
        let (source, now) = (SourceClient::new(&self.env, &self.source), self.env.ledger().timestamp());
        source.says(&self.lumens, &lumen, &now);
        source.says(&self.dollar, &(ONE - 1_864), &now);
    }
    /// What a Lumen costs on the exchange, with as many dollars in its pool as on the real one.
    fn pays(&self, lumen: i128) {
        let (dollars, lumens) = (DEEP as u128, (DEEP * ONE / lumen) as u128);
        let both = if self.lumens < self.dollar { [lumens, dollars] } else { [dollars, lumens] };
        PlainClient::new(&self.env, &self.plain).holds(&vec![&self.env, both[0], both[1]]);
    }
    fn later(&self, seconds: u64) {
        self.env.ledger().with_mut(|l| {
            l.sequence_number += (seconds / 5) as u32;
            l.timestamp += seconds;
        });
    }
    /// The next price five minutes later, and a second for our runner to hear of it.
    fn next(&self, lumen: i128) {
        self.later(STEP - 1);
        self.price(lumen);
        self.later(1);
    }
    fn person(&self, dollars: i128) -> One {
        let (owner, guard) = (Address::generate(&self.env), Address::generate(&self.env));
        self.gives(&self.dollar, &guard, dollars * ONE);
        let at = pockets::Client::new(&self.env, &self.pockets).make(&owner, &guard, &0, &0);
        One { owner, guard, at }
    }
    /// Only what this one signs, and only for exactly this. Everything the pocket does by itself it has to allow
    /// itself, as on Stellar.
    fn call(
        &self,
        who: &Address,
        one: &One,
        name: &str,
        args: Vec<Val>,
        takes: Option<(&Address, i128)>,
    ) -> bool {
        let inside = takes.map(|(coin, amount)| MockAuthInvoke {
            contract: coin,
            fn_name: "transfer",
            args: (who.clone(), one.at.clone(), amount).into_val(&self.env),
            sub_invokes: &[],
        });
        let inside: std::vec::Vec<_> = inside.into_iter().collect();
        self.env.mock_auths(&[MockAuth {
            address: who,
            invoke: &MockAuthInvoke { contract: &one.at, fn_name: name, args, sub_invokes: &inside },
        }]);
        true
    }
    fn pocket(&self, one: &One) -> margin::Client<'_> {
        margin::Client::new(&self.env, &one.at)
    }
    fn open(&self, one: &One, long: bool, times: u32, dollars: i128) -> Result<Trade, Refusal> {
        self.opens(one, long, times, dollars * ONE, 0)
    }
    fn opens(&self, one: &One, long: bool, times: u32, amount: i128, least: i128) -> Result<Trade, Refusal> {
        let args = (one.guard.clone(), long, times, amount, least, self.plain.clone()).into_val(&self.env);
        self.call(&one.guard, one, "open", args, Some((&self.dollar, amount)));
        said(self.pocket(one).try_open(&one.guard, &long, &times, &amount, &least, &self.plain))
    }
    fn set(&self, one: &One, stop: i128, profit: i128, follow: u32) -> Result<Trade, Refusal> {
        let t = self.pocket(one).trade();
        let args = (one.guard.clone(), t.number, t.version, stop, profit, follow).into_val(&self.env);
        self.call(&one.guard, one, "set", args, None);
        said(self.pocket(one).try_set(&one.guard, &t.number, &t.version, &stop, &profit, &follow))
    }
    fn close(&self, one: &One, part: u32) -> Result<i128, Refusal> {
        self.closes(one, part, i128::MIN, 0, Some(self.plain.clone()))
    }
    fn closes(
        &self,
        one: &One,
        part: u32,
        least: i128,
        brought: i128,
        pool: Option<Address>,
    ) -> Result<i128, Refusal> {
        let t = self.pocket(one).trade();
        let args =
            (one.guard.clone(), t.number, t.version, part, least, brought, pool.clone()).into_val(&self.env);
        let coin = if t.long { &self.dollar } else { &self.lumens };
        self.call(&one.guard, one, "close", args, (brought > 0).then_some((coin, brought)));
        said(self.pocket(one).try_close(&one.guard, &t.number, &t.version, &part, &least, &brought, &pool))
    }
    fn press(&self, who: &Address, one: &One) -> Result<Pressed, Refusal> {
        let number = self.pocket(one).trade().number;
        self.call(who, one, "press", (who.clone(), number).into_val(&self.env), None);
        said(self.pocket(one).try_press(who, &number))
    }
    /// Nothing of this trade is left anywhere but with its owner.
    fn is_empty(&self, one: &One) {
        assert_eq!(self.pocket(one).held(), Held { behind: 0, owed: 0 });
        // At most a crumb, and only of Lumens.
        assert!(self.has(&self.dollar, &one.at) == 0 && self.has(&self.lumens, &one.at) <= 100);
        assert!(!self.pocket(one).trade().open);
    }
    /// How far the price goes until Blend sells, in thousandths.
    fn ends(&self, one: &One, long: bool) -> i128 {
        let Held { behind, owed } = self.pocket(one).held();
        let holds = 7_500 * 9_500;
        if long {
            1_000 - owed * (ONE - 1_864) / behind * 100_000_000_000 / holds / LUMEN
        } else {
            behind * (ONE - 1_864) / owed * holds / LUMEN * ONE / 1_000_000_000_000 - 1_000
        }
    }
}

fn said<T, C: std::fmt::Debug, E: std::fmt::Debug>(
    r: Result<Result<T, C>, Result<Refusal, E>>,
) -> Result<T, Refusal> {
    match r {
        Ok(got) => Ok(got.unwrap()),
        Err(no) => Err(no.unwrap()),
    }
}

/// Random ones each time. More with `LIVES=2000 cargo test -p tests whatever`.
const LIVES: u64 = 25;

const KINDS: [(bool, u32); 4] = [(true, 1), (true, 2), (false, 1), (false, 2)];

#[test]
fn each_of_the_four_opens_and_comes_home() {
    let d = Desk::new();
    for (long, times) in KINDS {
        let ada = d.person(100);
        let t = d.open(&ada, long, times, 100).unwrap();
        let held = d.pocket(&ada).held();
        std::println!("{long} {times}x {held:?} ends {}", d.ends(&ada, long));
        assert_eq!(
            (t.number, t.version, t.open, t.long, t.times, t.put),
            (1, 0, true, long, times, 100 * ONE)
        );
        // As many Lumens as the money at that many times buys, less what the exchange takes.
        let whole = 100 * ONE * i128::from(times) * ONE / LUMEN;
        assert!((whole - t.size).abs() < whole / 300, "{} of {whole}", t.size);
        let price = t.worth * ONE / t.size;
        assert!((price - LUMEN).abs() < LUMEN / 300, "{price}");
        let back = d.close(&ada, 100).unwrap();
        std::println!("   back {back}");
        assert!(back > (100 - i128::from(times)) * ONE && back < 100 * ONE);
        assert_eq!(d.has(&d.dollar, &ada.owner), back);
        // At most a crumb of what was bought back a little too much.
        assert!(d.has(&d.lumens, &ada.owner) < 100, "{}", d.has(&d.lumens, &ada.owner));
        d.is_empty(&ada);
    }
}

#[test]
fn it_wins_and_loses_what_the_price_says() {
    for (long, times) in KINDS {
        for moves in [-24, -10, 5, 30] {
            if !long && times == 2 && moves > 6 {
                continue;
            }
            let d = Desk::new();
            let ada = d.person(1_000);
            d.open(&ada, long, times, 1_000).unwrap();
            d.next(LUMEN * (100 + moves) / 100);
            let back = d.close(&ada, 100).unwrap() / ONE;
            let way = if long { 1 } else { -1 };
            let fair = 1_000 + 10 * moves * i128::from(times) * way;
            std::println!("{long} {times}x {moves}% gives {back}, fair {fair}");
            // The exchange takes 0.1% each time, and moves by 0.26% for every $2,000.
            assert!(back <= fair && fair - back <= 5 + 9 * i128::from(times), "{back} and not {fair}");
            d.is_empty(&ada);
        }
    }
}

#[test]
fn a_part_leaves_the_rest_as_it_was() {
    for (long, times) in KINDS {
        let d = Desk::new();
        let ada = d.person(100);
        d.open(&ada, long, times, 100).unwrap();
        let (before, ends) =
            (d.pocket(&ada).held(), if times == 2 || !long { d.ends(&ada, long) } else { 0 });
        let back = d.close(&ada, 25).unwrap();
        assert!(back > 24 * ONE && back < 25 * ONE, "{back}");
        let after = d.pocket(&ada).held();
        assert!(
            (after.behind - before.behind * 3 / 4).abs() < 10
                && (after.owed - before.owed * 3 / 4).abs() < 10
        );
        if times == 2 || !long {
            assert!((d.ends(&ada, long) - ends).abs() <= 1);
        }
        // What would stay has to be worth a trade.
        assert_eq!(d.close(&ada, 95), Err(Refusal::TooLittle));
        d.close(&ada, 100).unwrap();
        d.is_empty(&ada);
    }
}

/// A trade of each kind, its price moved past a stop three percent away, and what came home.
#[test]
fn a_stop_holds_while_everybody_sleeps() {
    for (long, times) in KINDS {
        let d = Desk::new();
        let ada = d.person(100);
        d.open(&ada, long, times, 100).unwrap();
        let (stop, past) = if long { (97, 96) } else { (103, 104) };
        d.set(&ada, LUMEN * stop / 100, 0, 0).unwrap();
        // Not there yet. Not even our runner can close it.
        assert_eq!(d.press(&d.runner, &ada), Err(Refusal::NotYet));
        d.next(LUMEN * past / 100);
        assert_eq!(d.press(&d.runner, &ada), Ok(Pressed::Closed));
        let back = d.has(&d.dollar, &ada.owner);
        let fair = (100 - 4 * i128::from(times)) * ONE;
        assert!(back < fair && fair - back < ONE * i128::from(times), "{back}");
        assert_eq!(d.pocket(&ada).trade().back, back);
        d.is_empty(&ada);
        assert_eq!(d.press(&d.runner, &ada), Err(Refusal::NotThisOne));
    }
}

#[test]
fn a_profit_is_taken_and_only_while_its_there() {
    for (long, times) in KINDS {
        let d = Desk::new();
        let ada = d.person(100);
        d.open(&ada, long, times, 100).unwrap();
        let (goal, past) = if long { (105, 106) } else { (95, 94) };
        d.set(&ada, 0, LUMEN * goal / 100, 0).unwrap();
        // The public price is there, and the exchange isn't. It waits, and never takes less for it.
        for _ in 0..8 {
            d.later(STEP);
            d.says(LUMEN * past / 100);
            assert_eq!(d.press(&d.runner, &ada), Ok(Pressed::Waits));
        }
        assert!(!d.pocket(&ada).trade().going);
        d.next(LUMEN);
        assert_eq!(d.press(&d.runner, &ada), Err(Refusal::NotYet));
        d.next(LUMEN * past / 100);
        assert_eq!(d.press(&d.runner, &ada), Ok(Pressed::Closed));
        assert!(d.has(&d.dollar, &ada.owner) > (100 + 5 * i128::from(times)) * ONE);
        d.is_empty(&ada);
    }
}

#[test]
fn a_stop_follows_the_price_and_never_back() {
    for long in [true, false] {
        let d = Desk::new();
        let ada = d.person(100);
        d.open(&ada, long, 1, 100).unwrap();
        // Five percent behind.
        let at = |price: i128| if long { price - price * 500 / 10_000 } else { price + price * 500 / 10_000 };
        assert_eq!(d.set(&ada, 0, 0, 500).unwrap().stop, at(LUMEN));
        let way = |percent: i128| LUMEN * if long { 100 + percent } else { 100 - percent } / 100;
        d.next(way(4));
        assert_eq!(d.press(&d.runner, &ada), Ok(Pressed::Moved));
        assert_eq!(d.pocket(&ada).trade().stop, at(way(4)));
        assert_eq!(d.press(&d.runner, &ada), Err(Refusal::NotYet));
        d.next(way(1));
        assert_eq!(d.press(&d.runner, &ada), Err(Refusal::NotYet));
        assert_eq!(d.pocket(&ada).trade().stop, at(way(4)));
        // An approval from before it moved still counts: the owner changed nothing.
        assert_eq!(d.pocket(&ada).trade().version, 1);
        d.next(way(-2));
        assert_eq!(d.press(&d.runner, &ada), Ok(Pressed::Closed));
        d.is_empty(&ada);
    }
}

/// When the exchange pays much less than the public price, somebody may be pushing it. A stop waits for the next
/// price, and takes half a percent less at each one, down to three.
#[test]
fn a_stop_gives_way_slowly() {
    let d = Desk::new();
    let ada = d.person(100);
    d.open(&ada, true, 2, 100).unwrap();
    d.set(&ada, LUMEN * 97 / 100, 0, 0).unwrap();
    let falls = |under: i128| {
        d.later(STEP);
        d.says(LUMEN * 95 / 100);
        d.pays(LUMEN * 95 / 100 * (1_000 - under) / 1_000);
        d.press(&d.runner, &ada)
    };
    // 2.3% under, and the fee. At first it takes 1%, then 1.5%, 2% and 2.5%.
    for tries in 0..3 {
        assert_eq!(falls(23), Ok(Pressed::Waits));
        assert_eq!(d.pocket(&ada).trade().tries, tries);
        // Pressing again before there's a new price changes nothing.
        assert_eq!(d.press(&d.runner, &ada), Ok(Pressed::Waits));
        assert_eq!(d.pocket(&ada).trade().tries, tries);
    }
    assert_eq!(falls(23), Ok(Pressed::Closed));
    d.is_empty(&ada);
    // Never more than three.
    let ben = d.person(100);
    d.price(LUMEN);
    d.open(&ben, true, 1, 100).unwrap();
    d.set(&ben, LUMEN * 97 / 100, 0, 0).unwrap();
    for _ in 0..12 {
        d.later(STEP);
        d.says(LUMEN * 95 / 100);
        d.pays(LUMEN * 95 / 100 * 965 / 1_000);
        assert_eq!(d.press(&d.runner, &ben), Ok(Pressed::Waits));
    }
    // The price is back above the stop. What was set off stays set off.
    d.next(LUMEN);
    assert_eq!(d.press(&d.runner, &ben), Ok(Pressed::Closed));
    d.is_empty(&ben);
}

#[test]
fn a_large_one_sells_in_pieces() {
    for (long, times) in KINDS {
        let d = Desk::new();
        let ada = d.person(8_000);
        d.open(&ada, long, times, 8_000).unwrap();
        // Buying back twice this much moved the exchange so far that its end is only five percent away.
        let (stop, past) = if long { (97, 96) } else { (101, 102) };
        d.price(LUMEN);
        d.set(&ada, LUMEN * stop / 100, 0, 0).unwrap();
        d.next(LUMEN * past / 100);
        let mut parts = 0;
        loop {
            let before = d.pocket(&ada).held();
            match d.press(&d.runner, &ada).unwrap() {
                Pressed::Closed => break,
                Pressed::Part => parts += 1,
                other => panic!("{other:?}"),
            }
            // Each piece makes the rest safer.
            let now = d.pocket(&ada).held();
            assert!(now.behind < before.behind && now.owed <= before.owed);
            // Somebody else trades it back to where the public price is.
            d.later(5);
            d.pays(LUMEN * past / 100);
        }
        let back = d.has(&d.dollar, &ada.owner) / ONE;
        let fair = 8_000 - (if long { 320 } else { 160 }) * i128::from(times);
        std::println!("{long} {times}x in {parts} parts and the rest, {back} of {fair}");
        assert!(parts > 0 && back < fair && fair - back < 200 * i128::from(times * times), "{back}");
        assert_eq!(d.pocket(&ada).trade().back / ONE, back);
        d.is_empty(&ada);
    }
}

#[test]
fn a_stranger_waits_a_minute_and_sells_little() {
    let d = Desk::new();
    let (ada, ben, eve) = (d.person(1_000), d.person(1_000), Address::generate(&d.env));
    for one in [&ada, &ben] {
        d.open(one, true, 1, 1_000).unwrap();
        d.price(LUMEN);
        d.set(one, LUMEN * 97 / 100, 0, 0).unwrap();
    }
    // Eve has a place for dollars. Somebody without one presses too, and what they'd get goes to the owner.
    d.next(LUMEN * 96 / 100);
    assert_eq!(d.press(&eve, &ada), Err(Refusal::NotYet));
    d.later(58);
    assert_eq!(d.press(&eve, &ada), Err(Refusal::NotYet));
    d.later(1);
    assert_eq!(d.press(&eve, &ada), Ok(Pressed::Part));
    let sold = d.has(&d.dollar, &ada.owner) + d.has(&d.dollar, &eve);
    // Half the exchange's fee on one side of its pool, in one block. For everybody's pockets together. It's counted in
    // coins, and those are worth 4% less now.
    assert!(sold > 370 * ONE && sold < 378 * ONE, "{sold}");
    assert_eq!(d.has(&d.dollar, &eve), ONE / 20);
    assert_eq!(d.press(&eve, &ada), Ok(Pressed::Waits));
    assert_eq!(d.press(&eve, &ben), Ok(Pressed::Waits));
    d.later(5);
    assert_eq!(d.press(&eve, &ada), Ok(Pressed::Part));
    d.later(5);
    assert_eq!(d.press(&eve, &ada), Ok(Pressed::Closed));
    assert_eq!(d.press(&eve, &ben), Ok(Pressed::Part));
    // Our runner sells four times as much in a block, and no more than that.
    let had = d.has(&d.dollar, &ben.owner);
    assert_eq!(d.press(&d.runner, &ben), Ok(Pressed::Closed));
    assert!(d.has(&d.dollar, &ben.owner) - had > 700 * ONE);
    d.is_empty(&ada);
    d.is_empty(&ben);
}

/// The worst somebody can do who may press: push the exchange down, press, and buy it back, all in one block.
#[test]
fn pushing_the_price_and_pressing_costs_more_than_it_brings() {
    for tries in [0, 5] {
        for push in [2_000, 4_000, 8_000, 12_000, 30_000] {
            let d = Desk::new();
            let (ada, eve) = (d.person(2_000), Address::generate(&d.env));
            d.open(&ada, true, 1, 2_000).unwrap();
            d.price(LUMEN);
            d.set(&ada, LUMEN * 97 / 100, 0, 0).unwrap();
            for _ in 0..tries {
                d.later(STEP);
                d.says(LUMEN * 96 / 100);
                d.pays(LUMEN * 90 / 100);
                assert_eq!(d.press(&d.runner, &ada), Ok(Pressed::Waits));
            }
            d.next(LUMEN * 96 / 100);
            d.later(60);
            let lumens = push * ONE * ONE / LUMEN;
            d.gives(&d.lumens, &eve, lumens);
            let swap = |coin: &Address, much: i128| {
                let first = (*coin == d.lumens) == (d.lumens < d.dollar);
                let (a, b) = if first { (0_u32, 1_u32) } else { (1, 0) };
                d.env.mock_all_auths();
                PlainClient::new(&d.env, &d.plain).swap(&eve, &a, &b, &(much as u128), &1);
                d.env.set_auths(&[]);
            };
            swap(&d.lumens, lumens);
            let pressed = d.press(&eve, &ada);
            swap(&d.dollar, d.has(&d.dollar, &eve));
            let won = (d.has(&d.lumens, &eve) - lumens) * LUMEN / ONE;
            std::println!("after {tries} prices, pushing with ${push}: {pressed:?}, {:.2}", won as f64 / 1e7);
            assert!(won < ONE / 10, "{won}");
        }
    }
}

#[test]
fn only_its_owner_changes_it_and_an_old_approval_does_nothing() {
    let d = Desk::new();
    let (ada, eve) = (d.person(300), d.person(300));
    let theirs = One { owner: ada.owner.clone(), guard: eve.guard.clone(), at: ada.at.clone() };
    assert_eq!(d.open(&theirs, true, 1, 100), Err(Refusal::NotYours));
    d.open(&ada, true, 2, 100).unwrap();
    assert_eq!(d.close(&theirs, 100), Err(Refusal::NotYours));
    assert_eq!(d.set(&theirs, LUMEN / 2, 0, 0), Err(Refusal::NotYours));
    assert_eq!(d.open(&ada, true, 1, 100), Err(Refusal::StillOpen));
    // With another number, or a version from before it was changed.
    let try_close = |number: u32, version: u32| {
        let pool = Some(d.plain.clone());
        let args =
            (ada.guard.clone(), number, version, 100_u32, 0_i128, 0_i128, pool.clone()).into_val(&d.env);
        d.call(&ada.guard, &ada, "close", args, None);
        said(d.pocket(&ada).try_close(&ada.guard, &number, &version, &100, &0, &0, &pool))
    };
    assert_eq!(try_close(2, 0), Err(Refusal::NotThisOne));
    d.set(&ada, LUMEN * 9 / 10, 0, 0).unwrap();
    assert_eq!(try_close(1, 0), Err(Refusal::NotThisOne));
    try_close(1, 1).unwrap();
    assert_eq!(try_close(1, 2), Err(Refusal::NotThisOne));
    // The owner's address may too: for somebody who left our guard behind.
    let out = One { owner: ada.owner.clone(), guard: ada.owner.clone(), at: ada.at.clone() };
    assert_eq!(d.open(&out, true, 2, 50).unwrap().number, 2);
    d.close(&out, 100).unwrap();
    d.is_empty(&ada);
}

#[test]
fn nothing_opens_that_would_end_right_away_or_pays_too_little() {
    let d = Desk::new();
    let ada = d.person(1_000_000);
    assert_eq!(d.open(&ada, true, 1, 9), Err(Refusal::TooLittle));
    assert_eq!(d.open(&ada, true, 3, 100), Err(Refusal::TooLittle));
    assert_eq!(d.open(&ada, true, 0, 100), Err(Refusal::TooLittle));
    // Blend wants five dollars to count, also when a quarter of it is gone.
    assert_eq!(d.open(&ada, true, 2, 13), Err(Refusal::TooLittle));
    d.open(&ada, true, 2, 15).unwrap();
    d.close(&ada, 100).unwrap();
    d.price(LUMEN);
    // Less than was promised: nothing happens at all.
    let had = d.has(&d.dollar, &ada.guard);
    assert_eq!(d.opens(&ada, true, 1, 100 * ONE, 100 * ONE * ONE / LUMEN), Err(Refusal::Less));
    assert_eq!(d.opens(&ada, false, 2, 100 * ONE, 300 * ONE), Err(Refusal::Less));
    // So large that the exchange itself moves it to its end.
    assert_eq!(d.open(&ada, false, 2, 100_000), Err(Refusal::TooClose));
    assert_eq!(d.has(&d.dollar, &ada.guard), had);
    assert_eq!(d.pocket(&ada).trade().number, 1);
    d.open(&ada, true, 1, 100).unwrap();
    assert_eq!(d.closes(&ada, 100, 100 * ONE, 0, Some(d.plain.clone())), Err(Refusal::Less));
    assert_eq!(d.close(&ada, 0), Err(Refusal::TooLittle));
    assert_eq!(d.close(&ada, 101), Err(Refusal::TooLittle));
}

#[test]
fn a_stop_stands_where_it_can_be_kept() {
    let at = |thousandths: i128| LUMEN * thousandths / 1_000;
    let d = Desk::new();
    let one = |long: bool, times: u32| {
        let ada = d.person(100);
        d.price(LUMEN);
        d.open(&ada, long, times, 100).unwrap();
        ada
    };
    let ada = one(true, 1);
    assert_eq!(d.set(&ada, at(1_001), 0, 0), Err(Refusal::BadStop));
    assert_eq!(d.set(&ada, -1, 0, 0), Err(Refusal::BadStop));
    assert_eq!(d.set(&ada, 0, at(999), 0), Err(Refusal::BadStop));
    // Without a loan it can stand anywhere below, and it can be taken away again.
    d.set(&ada, at(10), at(9_000), 0).unwrap();
    assert_eq!(d.set(&ada, 0, 0, 0).unwrap().stop, 0);
    // It ends 29.8% down, and a stop has to stand a little before that.
    let ben = one(true, 2);
    assert_eq!(d.set(&ben, at(710), 0, 0), Err(Refusal::BadStop));
    d.set(&ben, at(725), 0, 0).unwrap();
    let cy = one(false, 1);
    assert_eq!(d.set(&cy, at(999), 0, 0), Err(Refusal::BadStop));
    assert_eq!(d.set(&cy, at(1_400), 0, 0), Err(Refusal::BadStop));
    d.set(&cy, at(1_385), 0, 0).unwrap();
    let dee = one(false, 2);
    assert_eq!(d.set(&dee, at(1_050), 0, 0), Err(Refusal::BadStop));
    d.set(&dee, at(1_040), at(900), 0).unwrap();
}

/// The furthest stop of every kind, with the exchange paying three percent too little at the end.
#[test]
fn even_the_furthest_stop_can_be_sold() {
    for (long, times, furthest) in [(true, 2, 725), (false, 1, 1_385), (false, 2, 1_040)] {
        let d = Desk::new();
        let ada = d.person(100);
        d.open(&ada, long, times, 100).unwrap();
        d.price(LUMEN);
        d.set(&ada, LUMEN * furthest / 1_000, 0, 0).unwrap();
        let past = LUMEN * if long { furthest - 2 } else { furthest + 2 } / 1_000;
        for _ in 0..4 {
            d.later(STEP);
            d.says(past);
            d.pays(past * if long { 960 } else { 1_040 } / 1_000);
            assert_eq!(d.press(&d.runner, &ada), Ok(Pressed::Waits));
        }
        d.pays(past * if long { 980 } else { 1_020 } / 1_000);
        assert_eq!(d.press(&d.runner, &ada), Ok(Pressed::Closed), "{long} {times}");
        d.is_empty(&ada);
    }
}

#[test]
fn more_money_moves_the_end_away() {
    let d = Desk::new();
    for (long, times) in [(true, 2), (false, 1), (false, 2)] {
        d.price(LUMEN);
        let ada = d.person(200);
        d.open(&ada, long, times, 100).unwrap();
        let ends = d.ends(&ada, long);
        let args = (ada.guard.clone(), 1_u32, 0_u32, 20 * ONE).into_val(&d.env);
        d.call(&ada.guard, &ada, "add", args, Some((&d.dollar, 20 * ONE)));
        let t = d.pocket(&ada).add(&ada.guard, &1, &0, &(20 * ONE));
        assert_eq!((t.put, t.version), (120 * ONE, 1));
        assert!(d.ends(&ada, long) > ends + 50, "{} {ends}", d.ends(&ada, long));
        let back = d.close(&ada, 100).unwrap();
        assert!(back > 118 * ONE && back < 120 * ONE);
        d.is_empty(&ada);
    }
    // More than the whole loan: what's too much comes back, and the trade goes on without one.
    d.price(LUMEN);
    let ben = d.person(400);
    d.open(&ben, true, 2, 100).unwrap();
    d.call(
        &ben.guard,
        &ben,
        "add",
        (ben.guard.clone(), 1_u32, 0_u32, 250 * ONE).into_val(&d.env),
        Some((&d.dollar, 250 * ONE)),
    );
    let t = d.pocket(&ben).add(&ben.guard, &1, &0, &(250 * ONE));
    assert!((t.put - 200 * ONE).abs() < 10, "{}", t.put);
    assert!((d.has(&d.dollar, &ben.owner) - 150 * ONE).abs() < 10);
    assert_eq!(d.pocket(&ben).held().owed, 0);
    d.set(&ben, LUMEN / 5, 0, 0).unwrap();
    d.next(LUMEN / 6);
    assert_eq!(d.press(&d.runner, &ben), Ok(Pressed::Closed));
    d.is_empty(&ben);
}

/// Far past every stop: the exchange stood still for a day, say.
#[test]
fn a_trade_that_fell_too_far_needs_money_for_a_moment() {
    for (long, times, falls) in [(true, 2, 71), (false, 2, 106)] {
        let d = Desk::new();
        let ada = d.person(1_000);
        d.open(&ada, long, times, 100).unwrap();
        d.next(LUMEN * falls / 100);
        // Next to its end there's nothing to take out and sell.
        let alone = d.close(&ada, 100);
        let coin = if long { &d.dollar } else { &d.lumens };
        let owed = d.pocket(&ada).held().owed;
        let brings = if alone == Err(Refusal::BringMoney) { owed / 3 } else { continue };
        d.gives(coin, &ada.guard, brings);
        let back = d.closes(&ada, 100, 0, brings, Some(d.plain.clone())).unwrap();
        // What was brought isn't theirs twice: dollars go straight home again, and Lumens saved buying as many.
        let back = if long { back } else { back - brings * falls / 100 * LUMEN / ONE };
        assert!(back > 40 * ONE && back < 90 * ONE, "{back}");
        d.is_empty(&ada);
    }
}

#[test]
fn it_closes_without_the_exchange_and_without_a_price() {
    for (long, times) in KINDS {
        let d = Desk::new();
        let ada = d.person(1_000);
        d.open(&ada, long, times, 100).unwrap();
        SourceClient::new(&d.env, &d.source).silent(&d.lumens);
        assert_eq!(d.press(&d.runner, &ada), Err(Refusal::NoPrice));
        assert_eq!(d.set(&ada, 1, 0, 0), Err(Refusal::NoPrice));
        // They bring all of what's owed, and a little more. It comes home with what was behind it.
        let held = d.pocket(&ada).trade();
        let owes = if long { &d.dollar } else { &d.lumens };
        let brings = if long && times == 1 { 0 } else { 21_000 * ONE };
        d.gives(owes, &ada.guard, brings);
        let back = d.closes(&ada, 100, i128::MIN, brings, None).unwrap();
        assert_eq!(d.has(&d.dollar, &ada.owner), if long { back + brings } else { back });
        if long {
            assert!((d.has(&d.lumens, &ada.owner) - held.size).abs() < 10);
        } else {
            assert!(back > (100 + 99 * i128::from(times)) * ONE);
            assert!((brings - d.has(&d.lumens, &ada.owner) - held.size).abs() < 20);
        }
        d.is_empty(&ada);
    }
}

/// It fell past its end, and Blend is about to sell what's behind it to whoever asks for the least.
/// Blend stops lending: put on ice (2), or frozen (4). What's open still closes, by hand and by its stop.
#[test]
fn it_closes_while_blend_lends_nothing() {
    for (status, (long, times)) in [2, 4].into_iter().flat_map(|s| KINDS.map(|k| (s, k))) {
        let d = Desk::new();
        let (ada, ben) = (d.person(100), d.person(100));
        for one in [&ada, &ben] {
            d.open(one, long, times, 100).unwrap();
        }
        d.set(&ben, LUMEN * if long { 98 } else { 102 } / 100, 0, 0).unwrap();
        d.env.mock_all_auths();
        d.blend().set_status(&status);
        d.env.set_auths(&[]);

        // A short at 2 times has too little free to pay all of its loan with. A quarter goes, and for the rest its owner
        // brings some of the Lumens it owes for one step. They come back as dollars that weren't needed.
        let back = d.close(&ada, 100).unwrap_or_else(|no| {
            assert!(!long && times == 2 && no == Refusal::BringMoney, "{status} {long} {times}: {no:?}");
            let first = d.close(&ada, 25).unwrap();
            let brings = d.pocket(&ada).held().owed / 4;
            d.gives(&d.lumens, &ada.guard, brings);
            let rest = d.closes(&ada, 100, i128::MIN, brings, Some(d.plain.clone())).unwrap();
            first + rest - brings * LUMEN / ONE
        });
        assert!(back > 99 * ONE && back < 100 * ONE, "{status} {long} {times}: {back}");
        d.is_empty(&ada);

        // Nobody's there for this one: three prices at most, and it's home.
        let closed = (0..3).any(|_| {
            d.next(LUMEN * if long { 97 } else { 103 } / 100);
            d.press(&d.runner, &ben) == Ok(Pressed::Closed)
        });
        let home = d.has(&d.dollar, &ben.owner);
        assert!(closed && home > 93 * ONE && home < 97 * ONE, "{status} {long} {times}: {home}");
        d.is_empty(&ben);
    }
}

#[test]
fn a_running_sale_is_called_off_by_adding_money_or_closing() {
    for closes in [true, false] {
        let d = Desk::new();
        let ada = d.person(1_000);
        d.open(&ada, true, 2, 100).unwrap();
        d.next(LUMEN * 69 / 100);
        let (bid, lot) = (vec![&d.env, d.dollar.clone()], vec![&d.env, d.lumens.clone()]);
        assert!((1..100).any(|part| d.blend().try_new_auction(&0, &ada.at, &bid, &lot, &part).is_ok()));
        d.later(100);
        if closes {
            let back = d.closes(&ada, 100, 0, 40 * ONE, Some(d.plain.clone())).unwrap();
            assert!(back > 36 * ONE && back < 38 * ONE, "{back}");
            d.is_empty(&ada);
        } else {
            let args = (ada.guard.clone(), 1_u32, 0_u32, 20 * ONE).into_val(&d.env);
            d.call(&ada.guard, &ada, "add", args, Some((&d.dollar, 20 * ONE)));
            d.pocket(&ada).add(&ada.guard, &1, &0, &(20 * ONE));
            assert!(d.blend().try_get_auction(&0, &ada.at).is_err());
            d.close(&ada, 100).unwrap();
        }
    }
}

#[test]
fn after_blend_sold_it_the_next_one_can_open() {
    let d = Desk::new();
    let ada = d.person(1_000);
    d.open(&ada, true, 2, 100).unwrap();
    d.set(&ada, LUMEN * 80 / 100, 0, 0).unwrap();
    d.next(LUMEN * 55 / 100);
    let (bid, lot) = (vec![&d.env, d.dollar.clone()], vec![&d.env, d.lumens.clone()]);
    d.blend().new_auction(&0, &ada.at, &bid, &lot, &100);
    d.later(1_000);
    let fills = d.person(10_000);
    d.gives(&d.lumens, &fills.guard, 10_000 * ONE);
    d.env.mock_all_auths();
    let asks = vec![
        &d.env,
        blend::Request { address: ada.at.clone(), amount: 100, request_type: 6 },
        blend::Request { address: d.dollar.clone(), amount: 200 * ONE, request_type: 5 },
    ];
    d.blend().submit(&fills.guard, &fills.guard, &fills.guard, &asks);
    d.env.set_auths(&[]);
    let left = d.pocket(&ada).held();
    std::println!("left {left:?}");
    assert_eq!(left.owed, 0);
    if left.behind > 0 {
        d.close(&ada, 100).unwrap();
    }
    assert_eq!(d.open(&ada, true, 1, 100).unwrap().number, 2);
}

#[test]
fn what_an_address_cant_take_waits_for_it() {
    let d = Desk::new();
    let ada = d.person(100);
    d.open(&ada, false, 2, 100).unwrap();
    d.set(&ada, LUMEN * 103 / 100, 0, 0).unwrap();
    d.next(LUMEN * 104 / 100);
    let may = |yes: bool| {
        d.env.mock_all_auths();
        StellarAssetClient::new(&d.env, &d.dollar).set_authorized(&ada.owner, &yes);
        d.env.set_auths(&[]);
    };
    may(false);
    assert_eq!(d.press(&d.runner, &ada), Ok(Pressed::Closed));
    let waits = d.has(&d.dollar, &ada.at);
    assert!(waits > 90 * ONE);
    assert!(d.pocket(&ada).try_home(&d.dollar).is_err());
    may(true);
    assert_eq!(d.pocket(&ada).home(&d.dollar), waits);
    assert_eq!(d.has(&d.dollar, &ada.owner), waits);
    // What lies there from before doesn't count as what the next one brings.
    d.price(LUMEN);
    d.gives(&d.dollar, &ada.guard, 100 * ONE);
    d.open(&ada, true, 1, 100).unwrap();
    d.gives(&d.dollar, &ada.at, 50 * ONE);
    let pool = Some(d.plain.clone());
    assert_eq!(d.closes(&ada, 100, 110 * ONE, 0, pool.clone()), Err(Refusal::Less));
    let back = d.closes(&ada, 100, 99 * ONE, 0, pool).unwrap();
    assert_eq!(d.has(&d.dollar, &ada.owner), waits + 50 * ONE + back);
}

#[test]
fn only_what_isnt_part_of_a_trade_can_be_sent_home() {
    let d = Desk::new();
    let ada = d.person(100);
    let t = d.open(&ada, true, 1, 100).unwrap();
    d.gives(&d.lumens, &ada.at, 7 * ONE);
    assert_eq!(d.pocket(&ada).home(&d.lumens), 7 * ONE);
    assert_eq!(d.pocket(&ada).home(&d.lumens), 0);
    assert_eq!(d.has(&d.lumens, &ada.at), t.size);
    d.close(&ada, 100).unwrap();
    d.is_empty(&ada);
}

#[test]
fn everybody_has_their_own_pocket_and_only_those_count() {
    let d = Desk::new();
    let maker = pockets::Client::new(&d.env, &d.pockets);
    let (ada, eve) = (d.person(100), Address::generate(&d.env));
    // Made by anybody, it's the same one, and it's already hers.
    assert_eq!(maker.make(&ada.owner, &ada.guard, &0, &0), ada.at);
    assert_eq!(maker.at(&ada.owner, &ada.guard, &0, &0), ada.at);
    // With somebody else's guard it's another pocket.
    let other = maker.make(&ada.owner, &eve, &0, &0);
    assert!(other != ada.at && maker.make(&ada.owner, &ada.guard, &0, &1) != ada.at);
    assert_eq!((maker.real(&ada.at), maker.real(&eve)), (Some(0), None));
    assert!(maker.try_make(&eve, &eve, &1, &0).is_err());
    d.env.mock_all_auths();
    let not = |why: pockets::Refusal| Err(Ok(why.into()));
    assert_eq!(maker.try_room(&eve, &d.plain, &true, &ONE, &true), not(pockets::Refusal::NotOurs));
    assert_eq!(maker.try_room(&ada.at, &eve, &true, &ONE, &true), not(pockets::Refusal::NoSuchPool));
}

/// Somebody puts a lot into the exchange's pool for a moment, so that its fee on one side looks like a lot too.
#[test]
fn a_pool_that_swells_for_a_moment_gives_no_more_room() {
    let d = Desk::new();
    let maker = pockets::Client::new(&d.env, &d.pockets);
    let ada = d.person(100);
    d.price(LUMEN);
    d.env.mock_all_auths();
    let dollars = |ours: bool| maker.room(&ada.at, &d.plain, &(d.dollar < d.lumens), &(DEEP * 9), &ours);
    let holds = PlainClient::new(&d.env, &d.plain).get_reserves();
    let times = |n: u128| {
        let both = vec![&d.env, holds.get(0).unwrap() * n / 10, holds.get(1).unwrap() * n / 10];
        PlainClient::new(&d.env, &d.plain).holds(&both);
    };
    let share = DEEP / 2_000;
    times(10_000);
    assert_eq!(dollars(false), share);
    // It counts what was sold, so the pool's size can't bring any of it back, and one that shrank gives less.
    times(20_000);
    assert_eq!(dollars(false), 0);
    assert_eq!(dollars(true), 3 * share);
    assert_eq!(dollars(true), 0);
    d.later(5);
    times(5);
    assert_eq!(dollars(false), share / 2);
}

/// Interest moves the end towards the stop, a little every day. It goes off before Blend sells, wherever the price is.
#[test]
fn a_stop_goes_off_before_interest_takes_its_place() {
    let d = Desk::new();
    let ada = d.person(100);
    d.open(&ada, true, 2, 100).unwrap();
    d.price(LUMEN);
    d.set(&ada, LUMEN * 725 / 1_000, 0, 0).unwrap();
    let above = LUMEN * 727 / 1_000;
    d.next(above);
    assert_eq!(d.press(&d.runner, &ada), Err(Refusal::NotYet));
    let mut days = 0;
    loop {
        d.later(5 * 86_400);
        days += 5;
        d.price(above);
        match d.press(&d.runner, &ada) {
            Err(Refusal::NotYet) => assert!(days < 600),
            other => break assert_eq!(other, Ok(Pressed::Closed)),
        }
    }
    std::println!("after {days} days");
    assert!(days > 20);
    d.is_empty(&ada);
}

/// Past its end nothing can be sold in part. Whoever presses it doesn't use up what others may still sell.
#[test]
fn somebody_who_sells_nothing_uses_up_nothing() {
    let d = Desk::new();
    let (ada, ben, eve) = (d.person(8_000), d.person(100), Address::generate(&d.env));
    d.open(&ada, true, 2, 8_000).unwrap();
    d.price(LUMEN);
    d.set(&ada, LUMEN * 80 / 100, 0, 0).unwrap();
    d.open(&ben, true, 1, 100).unwrap();
    d.price(LUMEN);
    d.set(&ben, LUMEN * 80 / 100, 0, 0).unwrap();
    d.next(LUMEN * 68 / 100);
    d.later(60);
    assert_eq!(d.press(&eve, &ada), Err(Refusal::NotYet));
    assert_eq!(d.press(&eve, &ben), Ok(Pressed::Closed));
    d.is_empty(&ben);
}

/// Random lives of a trade: any kind and size, a price that jumps by up to eight percent, an exchange up to two
/// percent beside it, and everything its owner, our runner and strangers can do to it, in any order. After each step nothing
/// may lie around, Blend may not be about to sell because of something we did, and nobody may have won or lost more
/// than the exchange takes.
#[test]
fn whatever_happens_the_sums_hold() {
    let lives: u64 = option_env!("LIVES").map_or(LIVES, |n| n.parse().unwrap());
    let mut counts = [0_u32; 12];
    let mut d = Desk::new();
    for life in 0..lives {
        // A test's market never forgets anything, and each step then copies more of it.
        if life % 40 == 39 {
            d = Desk::new();
        }
        let mut dice = life.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1;
        let mut roll = |most: u64| {
            dice ^= dice << 13;
            dice ^= dice >> 7;
            dice ^= dice << 17;
            (dice % most) as i128
        };
        d.later(3_600);
        d.price(LUMEN);
        let (ada, eve) = (d.person(1_000_000), Address::generate(&d.env));
        d.gives(&d.lumens, &ada.guard, 100_000_000 * ONE);
        let (long, times) = KINDS[roll(4) as usize];
        let large = roll(3) == 0;
        let put = 15 + roll(if large { 6_000 } else { 200 });
        if d.open(&ada, long, times, put).is_err() {
            continue;
        }
        let (mut lumen, mut fresh) = (LUMEN, false);
        for step in 0..24 {
            // What it's worth at the public price, with what already came home.
            let worth = || {
                let Held { behind, owed } = d.pocket(&ada).held();
                let (a, b) = if long { (behind, -owed) } else { (-owed, behind) };
                let dollar = ONE - 1_864;
                let at = |who: &Address| d.has(&d.lumens, who) * lumen + d.has(&d.dollar, who) * dollar;
                (a * lumen + b * dollar + at(&ada.owner) + at(&ada.guard) + at(&eve)) / ONE
            };
            // Interest comes with every block, so it moves before anything is counted.
            d.later(5);
            let (t, before) = (d.pocket(&ada).trade(), worth());
            let what = if fresh { 5 + roll(3) } else { roll(9) };
            fresh = false;
            let mut sold = true;
            let went = match what {
                0 => {
                    lumen = lumen * (920 + roll(161)) / 1_000;
                    d.later(1 + roll(3 * 86_400) as u64);
                    d.says(lumen);
                    d.pays(lumen * (980 + roll(41)) / 1_000);
                    d.later(60);
                    fresh = true;
                    continue;
                }
                1 | 2 => {
                    let (up, down) = (lumen * (1_005 + roll(80)) / 1_000, lumen * (995 - roll(80)) / 1_000);
                    let (worse, better) = if long { (down, up) } else { (up, down) };
                    let stop = if roll(4) > 0 { worse } else { 0 };
                    let profit = if roll(2) > 0 { better } else { 0 };
                    let follow = if roll(4) == 0 { 50 + roll(900) as u32 } else { 0 };
                    sold = false;
                    d.set(&ada, stop, profit, follow).map(|_| 0)
                }
                3 => {
                    let more = (1 + roll(put as u64)) * ONE;
                    let args = (ada.guard.clone(), t.number, t.version, more).into_val(&d.env);
                    d.call(&ada.guard, &ada, "add", args, Some((&d.dollar, more)));
                    sold = false;
                    said(d.pocket(&ada).try_add(&ada.guard, &t.number, &t.version, &more)).map(|_| 1)
                }
                4 => d.close(&ada, 1 + roll(100) as u32).map(|_| 2),
                5 | 6 => d.press(&d.runner, &ada).map(|p| 3 + p as u32),
                7 => d.press(&eve, &ada).map(|p| 3 + p as u32),
                _ => {
                    d.pocket(&ada).home(&d.lumens);
                    d.pocket(&ada).home(&d.dollar);
                    sold = false;
                    Ok(7)
                }
            };
            match went {
                Ok(n) => counts[n as usize] += 1,
                // Whatever is refused changes nothing.
                Err(_) => assert_eq!((d.pocket(&ada).trade(), worth()), (t.clone(), before)),
            }
            let told = std::format!("life {life} step {step} {long} {times}x ${put} did {what}: {went:?}");
            let now = d.pocket(&ada).trade();
            let crumbs = d.has(&d.lumens, &ada.at) - now.kept;
            assert!(d.has(&d.dollar, &ada.at) == 0 && (0..=100).contains(&crumbs), "{told} left {crumbs}");
            // Three percent under what's fair and the exchange's fee, of all of it, and nothing otherwise.
            let (lost, most) = (before - worth(), if sold { t.size * lumen / ONE * 6 / 100 } else { 0 });
            assert!(lost <= most + 200 && lost >= -most - 200, "{told} lost {lost} of {most}");
            if went.is_ok() && what != 8 && now.kept == 0 {
                let Held { behind, owed } = d.pocket(&ada).held();
                if owed > 0 && what != 1 && what != 2 {
                    let pool = d.blend().get_positions(&ada.at);
                    assert!(pool.collateral.len() == 1 && pool.liabilities.len() == 1, "{told}");
                }
                assert!(now.open || (behind, owed) == (0, 0), "{told} {behind} {owed}");
            }
            if !now.open {
                break;
            }
        }
        // And out: whatever happened, it can be closed, if need be with money brought along for a moment.
        if d.pocket(&ada).trade().open {
            d.price(lumen);
            let owed = d.pocket(&ada).held().owed;
            let out = d.close(&ada, 100);
            if out == Err(Refusal::BringMoney) {
                counts[8] += 1;
                d.closes(&ada, 100, i128::MIN, owed + 100, Some(d.plain.clone())).unwrap();
            } else {
                out.unwrap();
            }
            counts[9] += 1;
        }
        d.is_empty(&ada);
    }
    std::println!(
        "set {} added {} part {} moved {} waited {} pieces {} closed {} home {} brought {} out {}",
        counts[0],
        counts[1],
        counts[2],
        counts[3],
        counts[4],
        counts[5],
        counts[6],
        counts[7],
        counts[8],
        counts[9]
    );
}

/// `cargo test -p tests margin::each_step -- --nocapture` prints them. The exchange here is a small stand-in for the
/// real one, which takes about seven million instructions more for each swap.
#[test]
fn each_step_stays_well_under_what_we_pay_for_one() {
    for (long, times) in KINDS {
        let d = Desk::new();
        let ada = d.person(1_000);
        let what = |what: &str| {
            asks(&d.env, &std::format!("{} at {times}x, {what}", if long { "long" } else { "short" }));
            let used = d.env.cost_estimate().resources();
            let (work, memory) = (used.instructions as f64 / 1e6, used.mem_bytes as f64 / 1e6);
            std::println!("   {work:.0} million instructions, {memory:.1} MB");
        };
        d.open(&ada, long, times, 100).unwrap();
        what("open");
        d.set(&ada, LUMEN * if long { 97 } else { 103 } / 100, 0, 0).unwrap();
        what("a stop");
        d.close(&ada, 25).unwrap();
        what("a quarter closed");
        d.next(LUMEN * if long { 96 } else { 104 } / 100);
        d.press(&d.runner, &ada).unwrap();
        what("the stop goes off");
        if times == 2 && long {
            d.price(LUMEN);
            d.open(&ada, true, 2, 100).unwrap();
            d.next(LUMEN * 76 / 100);
            d.close(&ada, 100).unwrap();
            what("closed a quarter down");
        }
    }
}
