use soroban_sdk::{contracterror, contractevent, contracttype, Address, Map};

#[contracterror]
#[derive(Copy, Clone, Debug, PartialEq)]
#[repr(u32)]
pub enum Refusal {
    /// Neither the owner nor their guard.
    NotYours = 1,
    /// One trade at a time, and one is open.
    StillOpen = 2,
    /// Another trade, or an approval from before it was changed.
    NotThisOne = 3,
    TooLittle = 4,
    /// Less came out than was promised.
    Less = 5,
    /// It would end right away.
    TooClose = 6,
    /// A stop on the wrong side of the price, or so near the end that nobody could finish selling before it.
    BadStop = 7,
    /// The public price is missing.
    NoPrice = 8,
    /// The price hasn't reached it, or a stranger is too early.
    NotYet = 9,
    /// What's behind it doesn't pay for the loan on this exchange, or Blend lends nothing right now and too little is
    /// free to begin with. Some of the loan has to be paid with money brought along.
    BringMoney = 10,
    /// Nothing is owed here.
    NothingOwed = 11,
}

/// Fixed when it's made. Nobody can change them.
#[contracttype]
#[derive(Clone)]
pub struct Terms {
    pub pockets: Address,
    /// Blend's pool.
    pub lends: Address,
    pub dollar: Address,
    pub lumens: Address,
    /// Where a stop sells.
    pub pool: Address,
    /// Tells it at once when a stop is reached. Anybody else may a minute later.
    pub runner: Address,
    pub least: i128,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Trade {
    /// Every trade has a number, and every change its owner makes a new version. An approval names both.
    pub number: u32,
    pub version: u32,
    pub open: bool,
    pub long: bool,
    pub times: u32,
    /// Dollars put in, and dollars that went home so far.
    pub put: i128,
    pub back: i128,
    /// Lumens it's about, and what the exchange gave or took for them.
    pub size: i128,
    pub worth: i128,
    /// Lumens lying here, of a long without a loan.
    pub kept: i128,
    /// The public price where it closes by itself. 0 for never.
    pub stop: i128,
    pub profit: i128,
    /// How far behind the price the stop follows, in hundredths of a percent. 0 when it stays.
    pub follow: u32,
    /// The stop went off, and not everything is sold yet.
    pub going: bool,
    /// The last public price a sale was tried at, and how many prices in a row the exchange paid too little.
    pub seen: u64,
    pub tries: u32,
}

/// What it holds at Blend, or here. `behind` is Lumens for a long and dollars for a short, `owed` the other one.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Held {
    pub behind: i128,
    pub owed: i128,
}

#[contracttype]
#[derive(Copy, Clone, Debug, PartialEq)]
#[repr(u32)]
pub enum Pressed {
    /// The stop went up behind the price, or down for a short.
    Moved = 0,
    /// The exchange pays too little for now. It tries again at the next price, and takes a little less.
    Waits = 1,
    /// Some of it is sold. The rest goes on in the next block.
    Part = 2,
    Closed = 3,
}

#[contracttype]
pub(crate) enum Slot {
    Owner,
    Guard,
    Terms,
    Trade,
}

/// Blend's own shapes.
#[contracttype]
pub(crate) struct Request {
    pub address: Address,
    pub amount: i128,
    pub request_type: u32,
}
/// A loan for one transaction: `contract` gets it, does something with it, and the requests settle it.
#[contracttype]
pub(crate) struct FlashLoan {
    pub amount: i128,
    pub asset: Address,
    pub contract: Address,
}
pub(crate) const PUT_DOWN: u32 = 2;
pub(crate) const TAKE_OUT: u32 = 3;
pub(crate) const PAY_BACK: u32 = 5;
pub(crate) const CALL_OFF: u32 = 9;

#[contracttype]
pub(crate) struct Positions {
    pub collateral: Map<u32, i128>,
    pub liabilities: Map<u32, i128>,
    pub supply: Map<u32, i128>,
}
#[contracttype]
pub(crate) struct ReserveConfig {
    pub c_factor: u32,
    pub decimals: u32,
    pub enabled: bool,
    pub index: u32,
    pub l_factor: u32,
    pub max_util: u32,
    pub r_base: u32,
    pub r_one: u32,
    pub r_three: u32,
    pub r_two: u32,
    pub reactivity: u32,
    pub supply_cap: i128,
    pub util: u32,
}
#[contracttype]
pub(crate) struct ReserveData {
    pub b_rate: i128,
    pub b_supply: i128,
    pub backstop_credit: i128,
    pub d_rate: i128,
    pub d_supply: i128,
    pub ir_mod: i128,
    pub last_time: u64,
}
#[contracttype]
pub(crate) struct Reserve {
    pub asset: Address,
    pub config: ReserveConfig,
    pub data: ReserveData,
    pub scalar: i128,
}
#[contracttype]
pub(crate) struct PoolConfig {
    pub bstop_rate: u32,
    pub max_positions: u32,
    pub min_collateral: i128,
    pub oracle: Address,
    pub status: u32,
}

#[contractevent(topics = ["opened"])]
pub struct Opened {
    #[topic]
    pub owner: Address,
    pub trade: Trade,
}

/// Its owner changed something: the stop, or how much is behind it.
#[contractevent(topics = ["changed"])]
pub struct Changed {
    #[topic]
    pub owner: Address,
    pub trade: Trade,
}

/// Part of it, or all, is closed. `by` is whoever asked: their own guard, our runner, or somebody else.
#[contractevent(topics = ["closed"])]
pub struct Closed {
    #[topic]
    pub owner: Address,
    pub number: u32,
    pub by: Address,
    /// Dollars that went home with this.
    pub back: i128,
    pub open: bool,
}
