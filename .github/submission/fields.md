# Stillmine · the entry for Stellar Hacks: Full Orbit

Ready to paste into DoraHacks. The form’s own questions and limits only show after its terms are accepted, so they aren’t confirmed here. The short text stays under 200 characters to be safe.

**Name:** Stillmine

**Logo:** [`logo.png`](logo.png) (512 × 512)

**Short text:** Keep your Stellar address. Make it quantum-safe. The old key is switched off, a new one takes over, and everybody pays you as before. Pay, tap, swap, bridge, lend and borrow. Gas is on us.

**Problem it solves:** On Stellar, your address is your public key, so everyone who has ever paid you has it. A large enough quantum computer could work out the private key from it and spend your money. Stellar can check quantum-safe signatures already, but only for a new kind of address. So somebody who’s been paid at one address for years can give it up, or wait. With Stillmine they keep it: the old key is switched off, and a quantum-safe one takes over.

**What’s new:** ML-DSA on a normal `G…` address, today. A 341-line contract joins the check that came with Protocol 30 to the address people already have.

**Tags:** Payments · DeFi · Soroban · Rust · Stablecoins

**Links**

| | |
|---|---|
| Code | https://github.com/Blockchain-Oracle/stillmine |
| The wallet | https://stillmine.xyz/app |
| Look round ours, without signing up | https://stillmine.xyz/try |
| Android, iPhone simulator, Chrome | https://github.com/Blockchain-Oracle/stillmine/releases/latest |
| Docs | https://docs.stillmine.xyz |
| Docs as one text file | https://docs.stillmine.xyz/llms-full.txt |
| Factory contract, Testnet | `CDRPE2OIJZAB3UF5OUKFOVA3YE73WJGTZVIUE63H6KDWZ2KAYYZY7XU3` |
| An address with its old key off, and 44 transactions that anybody can check | https://stellar.expert/explorer/testnet/account/GB7ZCLRUUZOLKIE56TKDWH3MX32ZDEKJ4IBYX7HM4E2VDTXZR3ZWVKTT |

**Video:** on YouTube, 1 minute 30 at most. The link goes here and at the top of the long text.

**Long text:** [`story.md`](story.md). Its pictures, in order:

1. `.github/assets/banner.jpg`
2. `.github/assets/switch-light.png`: the address before and after. The address stays, the old key counts for nothing.
3. `apps/docs/public/shots/pay-check.webp`, `swap.webp` and `protection.webp`: checking a payment, a swap, and the Safety page with the old key off.
4. `.github/assets/tap-to-pay.gif`: two phones held together, and a real payment.
5. `.github/assets/system-light.png`: who does what. Our server pays the fee, and the guard on Stellar decides.
