//! What the guard must refuse, tried against the compiled contracts with real ML-DSA-65 signatures.
//! Build first: `stellar contract build`, then `cargo test -p tests`.
#![cfg(test)]
#![allow(clippy::too_many_arguments)]
mod cost;
mod refuses;
mod rounds;
mod trades;
mod world;
