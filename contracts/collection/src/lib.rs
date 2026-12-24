//! Stones: a small collection for the test network. Anyone can make one for anyone. The standard library does the
//! owning and sending. The name and the picture are drawn right here, so they can't go missing.
#![no_std]
use soroban_sdk::{contract, contractimpl, Address, Env, String};
use stellar_tokens::non_fungible::{
    enumerable::{Enumerable, NonFungibleEnumerable},
    Base, Compose, NonFungibleToken,
};

#[contract]
pub struct Stones;

#[contractimpl]
impl Stones {
    pub fn __constructor(e: &Env) {
        Base::set_metadata(
            e,
            String::from_str(e, ""),
            String::from_str(e, "Test stones"),
            String::from_str(e, "STONE"),
        );
    }

    pub fn mint(e: &Env, to: Address) -> u32 {
        Enumerable::mint(e, &to)
    }
}

#[contractimpl(contracttrait)]
impl NonFungibleToken for Stones {
    type ContractType = Compose<(Enumerable,)>;

    fn token_uri(e: &Env, token_id: u32) -> String {
        // Stops here for one that doesn't exist.
        let _ = Base::owner_of(e, token_id);
        draw(e, token_id)
    }
}

#[contractimpl(contracttrait)]
impl NonFungibleEnumerable for Stones {}

/// Six faces around one point. How far each corner reaches and how bright each face is come from the number.
const AROUND: [(i32, i32); 6] = [(0, -100), (87, -50), (87, 50), (0, 100), (-87, 50), (-87, -50)];

fn draw(e: &Env, id: u32) -> String {
    let mut out = Text { bytes: [0; 1500], len: 0 };
    out.add("data:application/json,{\"name\":\"Stone ");
    out.number(id as i32);
    out.add("\",\"description\":\"A test stone. No two are cut the same.\",\"image\":\"data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 400'><path fill='hsl(");
    let hue = (id.wrapping_mul(137) % 360) as i32;
    out.number(hue);
    out.add(",8%25,12%25)' d='M0 0h400v400H0z'/>");
    let reach = |n: usize| 110 + (id.wrapping_mul(2_654_435_761).rotate_left(5 * n as u32) % 60) as i32;
    let corner = |n: usize| {
        let (x, y) = AROUND[n % 6];
        (200 + x * reach(n % 6) / 100, 200 + y * reach(n % 6) / 100)
    };
    for n in 0..6 {
        let ((ax, ay), (bx, by)) = (corner(n), corner(n + 1));
        out.add("<path fill='hsl(");
        out.number(hue);
        out.add(",24%25,");
        out.number(38 + [30, 18, 6, 0, 12, 24][n] + (id.wrapping_add(n as u32 * 7) % 6) as i32);
        out.add("%25)' d='M200 200L");
        for (i, v) in [ax, ay, bx, by].into_iter().enumerate() {
            if i > 0 {
                out.add(" ");
            }
            out.number(v);
        }
        out.add("z'/>");
    }
    out.add("</svg>\"}");
    String::from_bytes(e, &out.bytes[..out.len])
}

struct Text {
    bytes: [u8; 1500],
    len: usize,
}
impl Text {
    fn add(&mut self, s: &str) {
        self.bytes[self.len..self.len + s.len()].copy_from_slice(s.as_bytes());
        self.len += s.len();
    }
    fn number(&mut self, n: i32) {
        let (mut digits, mut at, mut n) = ([0u8; 10], 10, n);
        loop {
            at -= 1;
            digits[at] = b'0' + (n % 10) as u8;
            n /= 10;
            if n == 0 {
                break;
            }
        }
        self.bytes[self.len..self.len + 10 - at].copy_from_slice(&digits[at..]);
        self.len += 10 - at;
    }
}
