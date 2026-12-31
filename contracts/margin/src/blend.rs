//! One place at Blend: something put down, something else borrowed against it.
use crate::{types::*, DUST};
use pocket::{allow, ask, Asset, PocketsClient, Price, Swap, ONE};
use soroban_sdk::{token::TokenClient, vec, Address, Env, IntoVal, Symbol, Val, Vec};

/// Blend's rates have 12 decimals.
const RATE: i128 = 1_000_000_000_000;

pub struct Book {
    lends: Address,
    /// The coin that's put down, and the one that's owed.
    pub down: Side,
    pub owes: Side,
    /// In whole units of those coins. A hair too much of what's owed, never too little.
    pub behind: i128,
    pub owed: i128,
    /// Dollars that have to count behind a loan until its last cent is paid.
    pub least: i128,
    /// Whether Blend lends at all.
    open: bool,
    /// Blend is selling it right now, because it fell too far.
    selling: bool,
}

pub struct Side {
    pub coin: Address,
    pub price: i128,
    index: u32,
    rate: i128,
    /// How much of its worth counts, with 7 decimals.
    pub counts: i128,
    /// Of everybody's together: put down, lent out, and the most of it that may be lent out, with 7 decimals.
    all: i128,
    lent: i128,
    most: i128,
}

impl Side {
    fn new(env: &Env, lends: &Address, coin: &Address, price: i128, down: bool) -> Self {
        let Reserve { config, data, .. } = ask(env, lends, "get_reserve", vec![env, coin.into_val(env)]);
        let (rate, counts) =
            if down { (data.b_rate, config.c_factor) } else { (data.d_rate, config.l_factor) };
        Side {
            coin: coin.clone(),
            price,
            index: config.index,
            rate,
            counts: i128::from(counts),
            all: data.b_supply * data.b_rate / RATE,
            lent: over(data.d_supply * data.d_rate, RATE),
            most: if config.enabled { i128::from(config.max_util) } else { 0 },
        }
    }
}

fn over(a: i128, b: i128) -> i128 {
    (a + b - 1) / b
}

/// The public price of a coin, from where Blend takes it. So a stop and the end it stands before see the same number.
pub fn price(env: &Env, oracle: &Address, coin: &Address) -> Result<Price, Refusal> {
    let said: Option<Price> =
        ask(env, oracle, "lastprice", vec![env, Asset::Stellar(coin.clone()).into_val(env)]);
    said.filter(|p| p.price > 0).ok_or(Refusal::NoPrice)
}

pub fn config(env: &Env, lends: &Address) -> PoolConfig {
    ask(env, lends, "get_config", Vec::new(env))
}

impl Book {
    /// An empty one, for a trade that's about to open.
    pub fn new(env: &Env, terms: &Terms, long: bool, prices: &(Price, Price), blend: &PoolConfig) -> Self {
        let (lumens, dollar) = ((&terms.lumens, prices.0.price), (&terms.dollar, prices.1.price));
        let (down, owes) = if long { (lumens, dollar) } else { (dollar, lumens) };
        Book {
            lends: terms.lends.clone(),
            down: Side::new(env, &terms.lends, down.0, down.1, true),
            owes: Side::new(env, &terms.lends, owes.0, owes.1, false),
            behind: 0,
            owed: 0,
            least: blend.min_collateral,
            open: blend.status < 2,
            selling: false,
        }
    }

    /// As it stands.
    pub fn read(env: &Env, terms: &Terms, long: bool, prices: &(Price, Price), blend: &PoolConfig) -> Self {
        let mut book = Self::new(env, terms, long, prices, blend);
        let me: Val = env.current_contract_address().into_val(env);
        let sale = Symbol::new(env, "get_auction");
        let sale = env.try_invoke_contract::<Val, soroban_sdk::Error>(
            &terms.lends,
            &sale,
            vec![env, 0_u32.into(), me],
        );
        book.selling = matches!(sale, Ok(Ok(_)));
        book.reads(&ask(env, &terms.lends, "get_positions", vec![env, me]));
        book
    }

    fn reads(&mut self, now: &Positions) {
        self.behind = now.collateral.get(self.down.index).unwrap_or(0) * self.down.rate / RATE;
        self.owed = over(now.liabilities.get(self.owes.index).unwrap_or(0) * self.owes.rate, RATE);
    }

    /// How much of `owes` one whole `down` holds up, with 7 decimals. Below that Blend sells.
    fn holds_up(&self) -> i128 {
        self.down.price * self.down.counts / self.owes.price * self.owes.counts / ONE
    }

    /// 1 is where Blend starts to sell. With 7 decimals.
    pub fn health(&self) -> i128 {
        self.health_of(self.behind, self.owed)
    }

    pub fn health_of(&self, behind: i128, owed: i128) -> i128 {
        if owed == 0 {
            return i128::MAX;
        }
        behind * self.holds_up() / owed
    }

    /// Whether this much of what's put down is enough for Blend to go on lending against it.
    pub fn is_enough(&self, behind: i128) -> bool {
        behind * self.down.price / ONE * self.down.counts / ONE > self.least
    }

    /// Whether Blend would lend this much of what's put down for a moment, while `takes` of it leaves.
    pub fn turns(&self, amount: i128, takes: i128) -> bool {
        let stays = self.down.all - takes - DUST;
        self.open
            && self.down.lent + amount + DUST < self.down.all
            && self.down.lent * ONE < stays * self.down.most
    }

    /// What can be taken out once `paid` is paid back, if at least `stays` stays.
    pub fn free(&self, paid: i128, stays: i128) -> i128 {
        let owed = self.owed - paid;
        let holds = if owed > 0 {
            let most = owed * ONE / self.holds_up();
            let least = self.least * ONE / self.down.price * ONE / self.down.counts;
            most.max(least)
        } else {
            0
        };
        // A little more than Blend asks for, for what rounding takes.
        (self.behind - stays.max(holds + holds / 2_000 + i128::from(owed > 0))).max(0)
    }

    /// What's left for its owner when everything is paid, in dollars.
    pub fn left(&self) -> i128 {
        (self.behind * self.down.price - self.owed * self.owes.price) / ONE
    }

    fn asks(&mut self, env: &Env) -> Vec<Request> {
        let mut asks = Vec::new(env);
        if self.selling {
            asks.push_back(Request { address: self.down.coin.clone(), amount: 0, request_type: CALL_OFF });
            self.selling = false;
        }
        asks
    }

    /// All of it, to the last unit: Blend takes no more than there is.
    fn all(&self, takes: i128) -> i128 {
        if takes == self.behind && takes > 0 {
            takes + 2
        } else {
            takes
        }
    }

    /// Pays back, takes out, and puts down, in one step at Blend.
    pub fn does(&mut self, env: &Env, pays: i128, takes: i128, puts: i128) {
        let me = env.current_contract_address();
        let mut asks = self.asks(env);
        let mut may = Vec::new(env);
        for (coin, amount, request_type) in [
            (&self.owes.coin, pays, PAY_BACK),
            (&self.down.coin, self.all(takes), TAKE_OUT),
            (&self.down.coin, puts, PUT_DOWN),
        ] {
            if amount > 0 {
                asks.push_back(Request { address: coin.clone(), amount, request_type });
                if request_type != TAKE_OUT {
                    may.push_back(allow(env, coin, &self.lends, amount));
                }
            }
        }
        if asks.is_empty() {
            return;
        }
        env.authorize_as_current_contract(may);
        let args = (me.clone(), me.clone(), me, asks).into_val(env);
        self.reads(&ask(env, &self.lends, "submit", args));
    }

    /// Opens it whole: Blend lends `owes`, `swap` turns that into what's put down, and `puts` of it is.
    pub fn starts(&mut self, env: &Env, pockets: &Address, swap: Swap, borrows: i128, puts: i128) {
        let mut asks = self.asks(env);
        asks.push_back(Request { address: self.down.coin.clone(), amount: puts, request_type: PUT_DOWN });
        let coin = self.owes.coin.clone();
        self.turn(
            env,
            pockets,
            swap,
            coin,
            borrows,
            asks,
            [(self.down.coin.clone(), puts), (self.owes.coin.clone(), 0)],
        );
    }

    /// Closes some of it, or all: Blend lends `turns` of what's put down for a moment, `swap` turns that into what's
    /// owed, `pays` of it pays back, and what's taken out settles the moment.
    pub fn ends(&mut self, env: &Env, pockets: &Address, swap: Swap, turns: i128, pays: i128, takes: i128) {
        let mut asks = self.asks(env);
        for (coin, amount, request_type) in [
            (&self.down.coin, turns + DUST, PAY_BACK),
            (&self.owes.coin, pays, PAY_BACK),
            (&self.down.coin, self.all(takes), TAKE_OUT),
        ] {
            asks.push_back(Request { address: coin.clone(), amount, request_type });
        }
        let coin = self.down.coin.clone();
        self.turn(
            env,
            pockets,
            swap,
            coin,
            turns,
            asks,
            [(self.owes.coin.clone(), pays), (self.down.coin.clone(), DUST)],
        );
    }

    #[allow(clippy::too_many_arguments)]
    fn turn(
        &mut self,
        env: &Env,
        pockets: &Address,
        swap: Swap,
        asset: Address,
        amount: i128,
        asks: Vec<Request>,
        may: [(Address, i128); 2],
    ) {
        let me = env.current_contract_address();
        // In such a loan Blend fetches coins by an allowance. This one ends with this block.
        for (coin, amount) in may {
            if amount > 0 {
                TokenClient::new(env, &coin).approve(&me, &self.lends, &amount, &env.ledger().sequence());
            }
        }
        PocketsClient::new(env, pockets).next(&me, &swap);
        let loan = FlashLoan { amount, asset, contract: pockets.clone() };
        self.reads(&ask(env, &self.lends, "flash_loan", (me, loan, asks).into_val(env)));
    }
}
