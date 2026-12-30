use soroban_sdk::{contracterror, contractevent, contracttype, Address, Symbol};

#[contracterror]
#[derive(Copy, Clone, Debug, PartialEq)]
#[repr(u32)]
pub enum Refusal {
    /// No such length, a start that isn't on its clock, or nobody ever bet on it.
    NoSuchRound = 1,
    /// Betting has closed.
    TooLate = 2,
    /// Too soon: it isn't the next round yet, or its price isn't there yet.
    TooEarly = 3,
    TooLittle = 4,
    TooMuch = 5,
    /// In too many rounds at once.
    TooMany = 6,
    /// The public price is missing or late.
    NoPrice = 7,
    /// The public price just moved as far as it can in one step, so everybody knows which way the next one goes.
    Jumping = 8,
    NothingWaits = 9,
    /// A payment failed, and not because the coin said no.
    NotSent = 10,
    /// Nobody could ever get it from where it should be paid.
    NoWayBack = 11,
}

/// Fixed when the contract is made. Nobody can change them.
#[contracttype]
#[derive(Clone)]
pub struct Terms {
    /// Reflector's contract with the prices of large coins.
    pub oracle: Address,
    /// What bets are made in.
    pub coin: Address,
    /// Gets what's kept of the wins.
    pub house: Address,
    /// For one bet, and for one person in one round.
    pub least: i128,
    pub most: i128,
}

/// A coin by Reflector's name for it, how many minutes it runs, and the second it starts. Its price to beat is made in
/// the five minutes before, so betting has closed by then.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Round(pub Symbol, pub u32, pub u64);

#[contracttype]
#[derive(Copy, Clone, Debug, PartialEq)]
#[repr(u32)]
pub enum Went {
    Open = 0,
    Up = 1,
    Down = 2,
    /// Everybody gets back what they put in.
    Back = 3,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Pot {
    /// Put in on each side.
    pub up: i128,
    pub down: i128,
    /// The price it started and ended with. 0 when it wasn't needed, or never came.
    pub from: i128,
    pub to: i128,
    pub went: Went,
    /// Of what was put in and gets paid, how much hasn't been yet.
    pub waiting: i128,
    /// What's here of this round.
    pub left: i128,
}

/// What one person put in, and where it's paid.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Stake {
    pub up: i128,
    pub down: i128,
    pub to: Address,
}

#[contracttype]
pub(crate) enum Slot {
    Terms,
    Pot(Round),
    Stake(Round, Address),
    /// The rounds somebody is in, so their wallet finds them on any device.
    In(Address),
    /// A public price, written down before Reflector forgets it.
    Price(Symbol, u64),
    /// What an address couldn't be paid.
    Unpaid(Address),
}

/// How Reflector is asked, and what it says.
#[contracttype]
pub(crate) enum Asset {
    #[allow(dead_code)]
    Stellar(Address),
    Other(Symbol),
}
#[contracttype]
#[derive(Clone)]
pub struct Price {
    pub price: i128,
    pub timestamp: u64,
}

/// `up` and `down` are all this person has in it, `pot_up` and `pot_down` all that everybody has.
#[contractevent(topics = ["bet"])]
pub struct Placed {
    #[topic]
    pub who: Address,
    pub round: Round,
    pub up: i128,
    pub down: i128,
    pub to: Address,
    pub pot_up: i128,
    pub pot_down: i128,
}

#[contractevent(topics = ["ended"])]
pub struct Ended {
    #[topic]
    pub round: Round,
    pub from: i128,
    pub to: i128,
    pub went: Went,
}

#[contractevent(topics = ["paid"])]
pub struct Paid {
    #[topic]
    pub who: Address,
    pub round: Round,
    pub up: i128,
    pub down: i128,
    pub went: Went,
    pub got: i128,
}

/// It couldn't be sent, so it waits here under this address.
#[contractevent(topics = ["waits"])]
pub struct Waits {
    #[topic]
    pub to: Address,
    pub amount: i128,
}
