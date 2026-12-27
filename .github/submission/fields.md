# Stillmine · the entry for Stellar Hacks: Full Orbit

Ready to paste into DoraHacks. The form’s own questions and limits only show after its terms are accepted, so they aren’t confirmed here. The short text stays under 200 characters to be safe.

**Name:** Stillmine

**Logo:** [`logo.png`](logo.png) (512 × 512)

**Short text:** An everyday Stellar wallet that’s already quantum-safe. Pay anyone, swap and earn. Keep the Stellar address you already have, or start fresh with your face or finger.

**Problem it solves:** On Stellar, your address is your public key, so everyone who has ever paid you has it. A large enough quantum computer could work out the private key from it and pay with your money. Stellar can check quantum-safe signatures already, but only for a new kind of address. So somebody who has had one address for years can give it up, or wait. With Stillmine they keep it: the old key is switched off, and a quantum-safe one takes over.

**Tags:** Payments · DeFi · Soroban · Rust · Stablecoins

**Links**

| | |
|---|---|
| Code | https://github.com/Blockchain-Oracle/stillmine |
| The wallet | https://stillmine.xyz/app |
| Docs | https://docs.stillmine.xyz |
| Docs as one text file, for an AI reviewer | https://docs.stillmine.xyz/llms-full.txt |
| Factory contract, test network | `CDRPE2OIJZAB3UF5OUKFOVA3YE73WJGTZVIUE63H6KDWZ2KAYYZY7XU3` |
| An address with its old key off | https://horizon-testnet.stellar.org/accounts/GAE5GGUBFHV6BYYF7DFDA7LRKUDBMQX4YCOHPKM53BHYN2G2TMQE54DB |

**Long text:** [`story.md`](story.md). Its pictures, in order:

1. `.github/assets/banner.jpg`
2. `.github/assets/switch-light.png`: the address before and after. The address stays, the old key counts for nothing.
3. `apps/docs/public/shots/pay-check.webp`, `swap.webp` and `protection.webp`: checking a payment, a swap, and the Safety page with the old key off.
4. `.github/assets/system-light.png`: who does what. Our server pays the fee, and the guard on Stellar decides.
