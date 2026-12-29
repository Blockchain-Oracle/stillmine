<p align="center">
  <a href="https://stillmine.xyz"><img src=".github/assets/banner.jpg" alt="Stillmine: keep your Stellar address, make it quantum-safe" width="100%"></a>
</p>

<h1 align="center">Stillmine</h1>

<p align="center">
  <b>Keep your Stellar address. Make it quantum-safe.</b><br>
  The old key is switched off, a quantum-safe one takes over, and everybody pays you where they always did.<br>
  Then pay, tap, swap, bridge, lend and borrow with it, with your face or finger. Gas is on us.
</p>

<p align="center">
  <b><a href="https://stillmine.xyz/app">Open the wallet</a> · <a href="https://github.com/Blockchain-Oracle/stillmine/releases/latest">Android, iPhone, Chrome</a> · <a href="https://docs.stillmine.xyz">Docs</a> · <a href="#quick-start">Quick start</a> · <a href="#check-it-yourself">Check it yourself</a> · <a href="#every-feature-with-its-transaction">Every feature</a></b>
</p>

**Everybody who has your address can keep paying you there.** Every invoice, saved contact and printed code still works. What changes is who can spend from it: the address’s ordinary key goes to weight 0, and from then on a small contract, your guard, moves the money, only after Stellar itself has checked an ML-DSA-65 signature.

**Watch one address do it,** on 28 December 2026:

| UTC | |
|---|---|
| 15:43:01 | [Its old key switches itself off](https://stellar.expert/explorer/testnet/tx/77bffb7a75226ec7acf1c91399c2d63f8210faea974fcd1685f4161998dbbd35) |
| | The old key tries to pay again. Stellar answers `tx_bad_auth` |
| 15:43:16 | [The same address pays 20 USDC with its quantum-safe key](https://stellar.expert/explorer/testnet/tx/e62a05377c6603aab320f0802e6074db72f1a7f6a8b968296fcc906091af6312) |
| 15:43:41 | [Somebody pays it 35 USDC, at the address they always had](https://stellar.expert/explorer/testnet/tx/7183c6cbda81690188d6b9ab89c3cbf4dbcae9c88653626bf223c697a933fd10) |

**Same address, 40 seconds, money both ways.**

Around that is a whole wallet. Pay a person, a name, a link, an exchange, or a phone held against yours. Swap, lend and borrow. Connect MetaMask, Rabby, Phantom or another wallet and bring USDC in from eight other networks, then send it back out. Connect Stellar dApps and sign for them. Keep collectibles. Your face or finger approves each payment, and **gas is on us:** Stellar charges a fee for every payment, swap and loan, and our server pays it. It’s one wallet on the web, in Chrome, on iPhone and on Android, and it speaks six languages: English, Spanish, Portuguese, French, Indonesian and Arabic.

Built for **Stellar Hacks: Full Orbit**, from the first line on 24 December 2026. It runs on Stellar’s Testnet, and Mainnet is next.

## Quick start

You need [Node.js](https://nodejs.org) 24.8 or newer. No account anywhere, no key, nothing to set up.

**For a person.** This starts the whole wallet on your computer, its server too. It takes [pnpm](https://pnpm.io) 11:

```bash
git clone https://github.com/Blockchain-Oracle/stillmine && cd stillmine && pnpm install && pnpm start
```

Open `http://localhost:5180/app` and press **Make my wallet**, then **Check my passkey**. Two touches, about 20 seconds, and you have a quantum-safe Stellar address with free Testnet coins in it. Pay somebody. Then open **Safety**, **The old Stellar key**, **See for yourself**: that’s Stellar’s own record, with the ordinary key at 0.

**For an agent, or anybody with a terminal.** One command clones it, checks every transaction this page links to, runs the tests, builds the contracts again and makes a brand-new address pay:

```bash
git clone https://github.com/Blockchain-Oracle/stillmine && cd stillmine && node proof/all.mjs
```

```text
✓ 2  the libraries    3s  exactly the ones in the lockfile
✓ 1  the record       5s  44 of 44 transactions as the README says, 19 of 19 signatures real
✓ 3  the tests       29s  912 passed, 0 failed
✓ 5  a new address   43s  its new key paid, and its ordinary key got tx_bad_auth
   https://stellar.expert/explorer/testnet/tx/04aa7c249ee02973c94d8888a7b7187ac04f4482172be2519dac653a3a8ff918
✓ 4  the contracts   69s  the same code as on Stellar (guard 7351df8f…, factory a23d3572…), and 29 tests passed

Everything holds. 1.7 minutes.
```

| | What it proves | Alone |
|---|---|---|
| **1** | 44 transactions on Stellar were approved by the key we say. Every ML-DSA-65 signature is verified on your computer, and turned down once a single bit is changed. What moved, whose coins they were, every fee and who paid it are compared too | `node proof/all.mjs 1`, a few seconds, installs nothing |
| **2, 3** | The wallet, the server, the extension and the phone app do what their tests ask | `node proof/all.mjs 3` |
| **4** | The contracts in this repository build to the same bytes that run on Stellar, by SHA-256, and they refuse what they should | `node proof/all.mjs 4`, takes Rust and [Stellar’s tool](https://developers.stellar.org/docs/tools/cli) |
| **5** | It isn’t a recording: a brand-new address is made now, pays with its quantum-safe key, and Stellar turns its ordinary key down | `node proof/all.mjs 5` |

It ends with exit code 0 when everything holds, 1 when something doesn’t, and 2 when a tool for one part is missing. [`proof/all.mjs`](proof/all.mjs) has no libraries, so you can read it first.

**The five files to read first:** the guard, [`contracts/guard/src/lib.rs`](contracts/guard/src/lib.rs) · what our server may carry, [`carry/allowed.ts`](apps/api/src/carry/allowed.ts) · how a locked address is changed, [`change/steps.ts`](packages/core/src/change/steps.ts) · how an action tells the truth, [`chain/judge.ts`](packages/core/src/chain/judge.ts) · the checker, [`proof/check.mjs`](proof/check.mjs). The rest is in the [code map](#code-map).

## At a glance

| | |
|---|---|
| **Who it’s for** | Anyone who’s paid at a Stellar address they don’t want to give up, and anyone who needs their first one |
| **What’s new** | ML-DSA on a normal `G…` address. Since Protocol 30, Stellar checks ML-DSA for contract accounts. For normal ones it’s [planned for early 2027](https://stellar.org/blog/foundation-news/stellars-quantum-preparedness-update). The guard joins the two now, in 341 lines: [`contracts/guard/src/lib.rs`](contracts/guard/src/lib.rs) |
| **See it on Stellar** | [`GB7Z…VKTT`](https://stellar.expert/explorer/testnet/account/GB7ZCLRUUZOLKIE56TKDWH3MX32ZDEKJ4IBYX7HM4E2VDTXZR3ZWVKTT) lived a whole life in ten minutes: [28 steps with their transactions](#every-feature-with-its-transaction). Its ordinary key counts for **0** |
| **Prove all of it** | `node proof/all.mjs` from a clone: the transactions, the tests, the contracts and a new address, in [one command](#quick-start) |
| **Gas** | On us. Stellar’s own record names our account as the payer of 39 of the 44 transactions below: [see for yourself](#what-it-costs) |
| **Connects to** | Stellar dApps, by WalletConnect or through the extension. And MetaMask, Rabby, Phantom and other wallets, to bring USDC in from Ethereum, Base, Arbitrum, Polygon, Optimism, Avalanche, Arc and Solana |
| **What our server can do** | Pay the fee and carry an approval. It can’t change one, add a key, or move a protected address’s money: [`apps/api/src/carry/allowed.ts`](apps/api/src/carry/allowed.ts) |
| **Contracts** | Factory `CDRPE2OIJZAB3UF5OUKFOVA3YE73WJGTZVIUE63H6KDWZ2KAYYZY7XU3`. It has no owner and can’t be changed. It makes one guard for each wallet |
| **Tested by** | 29 contract tests on the compiled code, 912 others, and [19 proofs](#proof) that make real transactions, some with our server killed on the way |
| **Where it runs** | Web, Chrome, iPhone and Android, from one set of screens |
| **Languages** | English, Español, Português, Français, Bahasa Indonesia and العربية, which runs from right to left. Every screen and message, the search’s sentences too, with amounts in 20 currencies: [`locales/`](packages/ui/src/locales) |

## On this page

| | |
|---|---|
| **See it** | [Quick start](#quick-start) · [At a glance](#at-a-glance) · [Check it yourself](#check-it-yourself) · [Tap to pay](#tap-to-pay) · [Every feature, with its transaction](#every-feature-with-its-transaction) · [Look round without signing up](#look-round-without-signing-up) |
| **Why it’s here** | [The problem](#the-problem) · [What there is today](#what-there-is-today) · [After Stellar’s own comes](#and-after-stellars-own-comes) · [The idea](#the-idea) · [Who it’s for](#who-its-for) |
| **How it works** | [A payment, block by block](#a-payment-block-by-block) · [What one approval says](#what-one-approval-says) · [Paying an exchange](#paying-an-exchange) · [Sending with a link](#sending-with-a-link) · [The switch, step by step](#the-switch-step-by-step) · [Your key](#your-key) · [Renewals](#renewals) · [Changing a locked address](#changing-a-locked-address) · [What it uses on Stellar](#what-it-uses-on-stellar) |
| **The contracts** | [What a guard does](#what-a-guard-does) · [What it remembers](#what-it-remembers) · [Every refusal](#every-refusal) · [The factory](#the-factory) |
| **Why it’s safe** | [What was tried against it](#what-was-tried-against-it) · [An action never lies about how it went](#an-action-never-lies-about-how-it-went) · [When two things happen at once](#when-two-things-happen-at-once) · [What our server may do](#what-our-server-may-do) · [If we disappear](#if-we-disappear) · [What anyone learns about you](#what-anyone-learns-about-you) |
| **Everything it does** | [Starting, paying, money, swap and lend, other networks, other sites, safety, where it runs](#everything-stillmine-does) · [One set of screens on four surfaces](#one-set-of-screens-on-four-surfaces) |
| **Numbers** | [What it costs](#what-it-costs) · [How long it takes](#how-long-it-takes) · [Limits](#limits) |
| **For developers** | [How to run](#how-to-run) · [Run the whole thing yourself](#run-the-whole-thing-yourself) · [Code map](#code-map) · [Let your site find Stillmine](#let-your-site-find-stillmine) · [Tests and proofs](#proof) · [How each part was tried](#how-each-part-was-tried) · [Decisions, and why](#decisions-and-why) · [How it was built](#how-it-was-built) |
| **The event** | [How Stillmine meets the hackathon](#how-stillmine-meets-the-hackathon) · [What’s next](#whats-next) · [Questions people ask](#questions-people-ask) |

## Check it yourself

From a clone of this repository, by hand or by any tool that can run a command. It takes Node.js 24.8 or newer. No account, no key, and none of our servers.

**1. The ordinary key counts for nothing.** Ask Stellar who may sign for the address:

```bash
node proof/check.mjs GB7ZCLRUUZOLKIE56TKDWH3MX32ZDEKJ4IBYX7HM4E2VDTXZR3ZWVKTT
```

```text
GB7ZCLRUUZOLKIE56TKDWH3MX32ZDEKJ4IBYX7HM4E2VDTXZR3ZWVKTT, from Stellar’s ledger
  its own key          counts for 0
  other ordinary keys  count for 0
  agreed to ahead      6 exact transactions, counting 1, 1, 1, 1, 2, 2
  it takes             1 to pay, 2 to change who may sign
```

Put your own address there after **Make my wallet**, and it says the same. It’s read from the ledger’s bytes, and [the account on Stellar](https://horizon-testnet.stellar.org/accounts/GB7ZCLRUUZOLKIE56TKDWH3MX32ZDEKJ4IBYX7HM4E2VDTXZR3ZWVKTT) has it as `"weight": 0`.

**2. Every transaction was approved the way we say, and every quantum-safe signature is real.**

```bash
node proof/check.mjs
```

```text
✓ 15:42:16  Before               bf93091a…  change_trust, path_payment_strict_receive, manage_sell_offer  +150 USDC  −94.0383461 XLM  its ordinary key, checked
✓ 15:43:01  The switch           77bffb7a…  set_options                                 its ordinary key, checked
✓ 15:43:16  Pay                  e62a0537…  run  −20 USDC                               ML-DSA-65, 3,309 bytes, checked
✓ 15:44:31  Swap                 a7fb7940…  run  −500 XLM  +192.4504619 USDC            ML-DSA-65, 3,309 bytes, checked
✓ 15:46:01  Add a coin           0a8936df…  change_trust                                a one-time key, let in by be3dd2db…
… 39 more like these

GB7ZCLRUUZOLKIE56TKDWH3MX32ZDEKJ4IBYX7HM4E2VDTXZR3ZWVKTT
✓ transactions             44 of 44 are on Stellar’s record, succeeded, and were approved as it says
✓ quantum-safe signatures  19 of 19 are real
✓ with one bit changed     0 of 19 are
✓ on Arc                   2 of 2 succeeded there too
✓ the fees                 0.9456106 XLM for all 44. Our server paid for 39 of them
✓ linked elsewhere         8 of 8 more that our pages point to succeeded too
✓ ordinary keys            0 of the 1 it takes to pay
✓ its guard                CBU2GYGQSI4V4IJPO5XC7WSB6LFBUPCICO54XPRJTYEKLRBVMILDDKVO, and it belongs to this address
✓ the guard runs           7351df8f99b4b1bbf6335078767a3a17d3ab552e05bef38b1703e4926a32494e
✓ the factory runs         a23d3572cf57c30d428999eb9784a11623d5915f4d4c8b0da6c079f5ec61e235

Everything holds.
```

[`proof/testnet.json`](proof/testnet.json) only says what happened. [`proof/check.mjs`](proof/check.mjs) works out who approved it from the bytes on Stellar’s record, on your computer:

| Approved by | How it’s checked |
|---|---|
| The quantum-safe key | The ML-DSA-65 signature is verified by Node’s own cryptography. Then one bit is changed and it’s verified again, to show that the check can say no |
| The address’s ordinary key | Its Ed25519 signature is verified |
| Something agreed to earlier | It has no signature. Its fingerprint must be one that an earlier transaction in the list agreed to |
| A one-time key | Its signature is verified, and an earlier transaction in the list must have let that key in |

It also adds up what moved and whose coins they were, what it cost and who paid, all from Stellar’s own numbers, and checks whose guard it is and which code it and the factory run. Then it looks up every other transaction that the README, the entry or the docs link to. If the file says anything else, it ends with an error: change one amount in it and try.

**3. The rest, one command each**

| The claim | Run | You should see |
|---|---|---|
| Gas is on us | `curl -s https://horizon-testnet.stellar.org/transactions/a7fb7940a2c87c3a2e7499b29b2e98c6c936da670e9a5613b4474f0cbdfa3a5e \| grep fee_account` | Our account, and not the address that swapped |
| The code here is the code on Stellar | `cd contracts && stellar contract build` | `Wasm Hash:` `7351df8f…2494e` for the guard, and `a23d3572…1e235` for the factory. `check.mjs` asks Stellar for the same two, and [GitHub does both](.github/workflows/ci.yml) on every push |
| The guard refuses what it should | then `cargo test -p tests` | 29 passed: a changed amount, a used approval, a stranger’s key, a swap that pays too little |
| A brand-new address does it now | `cd packages/core && pnpm prove` | About two minutes. The new key pays, and `the real old key is refused` |
| The rest of the code does what it says | `pnpm install && pnpm test` | 912 passed |
| You can use it | [`pnpm start`](#how-to-run) | A wallet at `localhost:5180/app`, with free coins to try it |

## The problem

On Stellar, your address **is** your public key. Everyone who has ever paid you has it, and so does everyone who reads the public record. A large enough quantum computer could work out the private key from it and spend your money. None exists today, but an address you use for ten years will still be public when one does.

Stellar can check quantum-safe signatures already, [for contract accounts](https://developers.stellar.org/docs/build/quantum-readiness). That’s a new kind of address, starting with `C`. To use one you move everything you have, tell everybody who pays you, and find out who can’t send to it. For the normal `G…` address that people and exchanges use, Stellar’s own answer is planned for the first quarter of 2027.

So somebody who’s been paid at one address for years has two choices today: give up the address, or wait.

### What there is today

| | An ordinary `G…` address | A contract account, `C…` | Stellar’s plan for `G…` | **Stillmine** |
|---|---|---|---|---|
| **Quantum-safe signature** | No, Ed25519 | Yes, if its contract asks for one | Yes | **Yes, ML-DSA-65** |
| **You keep your address** | Yes | No, it’s a new one | Yes | **Yes** |
| **Everybody who pays you goes on as before** | Yes | Only if their wallet or exchange can pay a contract | Yes | **Yes** |
| **When** | Now | Now | [Early 2027](https://stellar.org/blog/foundation-news/stellars-quantum-preparedness-update) | **Now, on Testnet** |
| **A wallet to use it in** | Many | Few | Not yet | **Web, Chrome, iPhone, Android** |

Stillmine doesn’t compete with Stellar’s plan. It uses the half that’s already there, contracts that can check ML-DSA, to protect the kind of address that people already have.

### And after Stellar’s own comes

Then somebody still needs a wallet that uses it. The guard is the smallest part of Stillmine:

| What stays useful | Why |
|---|---|
| **The move itself** | Finding old offers, permissions and loans, and putting an address in order before its key goes off, is needed whichever signature takes over |
| **Shutting out a key** | A lost phone’s key stops in about half a minute, while the address and the other keys stay |
| **Losing a passkey isn’t the end** | Devices, backup words and ways in that were agreed to ahead don’t come with a new kind of signature |
| **An action that never lies about how it went** | [The engine](#an-action-never-lies-about-how-it-went) doesn’t care who signs |
| **The wallet** | Pay, swap, lend, borrow, bridge, collectibles, other sites, tap to pay, on four surfaces |

An address in Stillmine can take a new kind of key the way it takes every change today, through one of its ways in. So nobody has to move twice.

## The idea

**Keep the address. Change what may spend from it.**

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/switch-dark.png">
    <img src=".github/assets/switch-light.png" alt="Before: your old key can do everything, and your address is public to all. After: your new quantum-safe key approves, your guard checks the approval, and your address is the same as before. Your old key counts for nothing. Four renewals and two ways in for later changes were agreed to ahead." width="860">
  </picture>
</p>

1. **You connect the wallet you have.** Its secret words stay in it. Our website has no field where anybody could type them.
2. **You approve a few steps there.** The address lets its guard move its coins, then sets its own key’s weight to 0. In that same transaction it agrees to four renewals and two ways in for later changes, because afterwards it can’t sign any more.
3. **From then on your face or finger pays.** Your device makes an ML-DSA-65 key from your passkey’s secret, signs exactly one approval, and wipes the key. Stellar checks that signature inside the guard.
4. **Your old wallet can still look, and can’t pay.** Stellar’s public record shows a 0 beside the old key.

Somebody without a wallet skips the first two: two touches, about 20 seconds, and the wallet starts out like this.

**One real example.** On 28 December 2026 the address `GB7Z…VKTT` was an ordinary one, trading with an ordinary key. At 15:43:01 UTC [that key switched itself off](https://stellar.expert/explorer/testnet/tx/77bffb7a75226ec7acf1c91399c2d63f8210faea974fcd1685f4161998dbbd35). When it tried to pay again, Stellar answered `tx_bad_auth`. At 15:43:16 [the same address paid 20 USDC](https://stellar.expert/explorer/testnet/tx/e62a05377c6603aab320f0802e6074db72f1a7f6a8b968296fcc906091af6312) with its new key. And at 15:43:41 [somebody paid it 35 USDC](https://stellar.expert/explorer/testnet/tx/7183c6cbda81690188d6b9ab89c3cbf4dbcae9c88653626bf223c697a933fd10), where they always had.

<table>
  <tr>
    <td width="25%"><img src="apps/docs/public/shots/old-key.webp" alt="An address from another wallet, before the switch. It says that the old key is on"></td>
    <td width="25%"><img src="apps/docs/public/shots/pay-check.webp" alt="Checking a payment before the approval"></td>
    <td width="25%"><img src="apps/docs/public/shots/swap.webp" alt="Swapping one coin for another"></td>
    <td width="25%"><img src="apps/docs/public/shots/protection.webp" alt="The Safety page, with the old key off"></td>
  </tr>
</table>

## Who it’s for

| Somebody who… | What Stillmine does for them |
|---|---|
| **is paid in USDC at one address,** and has given it to every customer | The address stays. What may spend from it changes, in about a minute, and no customer hears of it |
| **has savings on Stellar for years** | The longer an address is used, the longer its public key has been out. After the switch that key can’t spend anything |
| **has never had a wallet** | A face or finger, about 20 seconds, no words to write down first and no XLM to buy first, because gas is on us |
| **sends money to a friend who has no wallet** | A link. The friend opens it, makes a wallet with two touches and has the money |
| **sells at a market, or splits a bill** | Hold the phones together, or show a code that asks for the exact amount |
| **has dollars in MetaMask or Phantom** | They connect it, and the USDC comes over from Ethereum, Base, Solana or five more networks to the same Stellar address. And back out again |
| **wants to borrow without selling their XLM** | One approval puts XLM down and takes dollars out. Home warns while there’s still time |
| **uses Stellar dApps** | The wallet connects to them, shows what each request really does, and closes itself afterwards |

They don’t have to know what ML-DSA is. The wallet says “your old key is off” and shows it on Stellar’s public record.

## Tap to pay

**Hold two phones together, and nobody types or scans an address.** The phone that’s paid hands over who it is. The payer sees who it is, sets the amount, slides, and approves with a face or finger. A touch alone never pays.

<p align="center">
  <img width="620" src=".github/assets/tap-to-pay.gif" alt="Two phones are held together. The payer sees who it is, types 3 XLM, slides and approves, and the other phone shows that it was paid">
</p>

| Paying | Being paid | What carries it |
|---|---|---|
| Android | Android | NFC. The paid phone answers like a card |
| iPhone | Android | NFC, read by the iPhone |
| iPhone | iPhone | Apple’s Nearby Interaction, which measures how close they are |
| Android | iPhone | The code on the screen |

[The payment in this recording, on Stellar](https://stellar.expert/explorer/testnet/tx/db57ac271649bd9cfc955ee3bedcbe44e7f06a8f8b086846609b73214f67abfa) · Code: [`TapService.kt`](apps/mobile/modules/tap/android/src/main/java/xyz/stillmine/tap/TapService.kt), [`TapModule.swift`](apps/mobile/modules/tap/ios/TapModule.swift), [`Near.swift`](apps/mobile/modules/tap/ios/Near.swift), [`touch/`](packages/ui/src/wallet/touch)

## Every feature, with its transaction

One address’s whole life on 28 December 2026: ordinary first, then quantum-safe, with what a person does in the wallet done once each. A second wallet, made on the way, takes the money from a link, receives the collectible and leaves at the end. ([Tap to pay](#tap-to-pay) takes two phones, so its transaction is above.) `pnpm prove:life` in `packages/core` does all of it again with a new address, in about ten minutes: [`prove/life.ts`](packages/core/prove/life.ts). We did, from a fresh clone, and [`GDMR…SMD7`](https://stellar.expert/explorer/testnet/account/GDMRXMLSNTPGSG3PCOLXA22LBCCXP65SSUT6J2LRLK4XGVVOPUB3SMD7) came out the same.

| | What happened | What moved | Who said yes | Fee, XLM | UTC | On Stellar |
|---|---|---|---|---|---|---|
| **Before** | Its ordinary key adds USDC, swaps for 150 of them and leaves an offer open | +150 USDC, −94.0383461 XLM | Ordinary key | 0.0000400 *own* | 15:42:16 | [`bf93091a`](https://stellar.expert/explorer/testnet/tx/bf93091a025fb1baea4acf37bd5c0aa16ecfeb06017da58757ea538238917afa) |
| **The switch** | The ordinary key sets its own weight to 0. The address stays the same |  | Ordinary key | 0.2414574 | 15:43:01 | [`77bffb7a`](https://stellar.expert/explorer/testnet/tx/77bffb7a75226ec7acf1c91399c2d63f8210faea974fcd1685f4161998dbbd35) and 2 more: [1](https://stellar.expert/explorer/testnet/tx/8607a6838e563a3da2dce607e3e2697bb0ee6e7ba67321a56917de7d35535d3a) [2](https://stellar.expert/explorer/testnet/tx/cedd900003602f5cdff48889aec6333ea30c87c43da47246f8bbd7294f1212de) |
| **Pay** | The same address pays 20 USDC with its new key | −20 USDC | ML-DSA-65 | 0.1108929 | 15:43:16 | [`e62a0537`](https://stellar.expert/explorer/testnet/tx/e62a05377c6603aab320f0802e6074db72f1a7f6a8b968296fcc906091af6312) |
| **Pay an exchange** | 5 XLM for the exchange go to a one-time address, with 1.1 XLM that it borrows | −6.1 XLM | ML-DSA-65 | 0.0034092 | 15:43:26 | [`1d30371c`](https://stellar.expert/explorer/testnet/tx/1d30371c1d56706b52580ad24fafa7c34632d8223e9603ae2278d21f517be78a) |
|  | They reach the exchange with its memo, and the 1.1 XLM come home | +1.1 XLM | The one-time address | 0.0000300 | 15:43:31 | [`5c1a6c91`](https://stellar.expert/explorer/testnet/tx/5c1a6c910f76028afe6000cced8f901c35b2d47352f5631952e0a15cf6e3c391) |
| **Get paid** | Somebody pays it 35 USDC, at the address they always had | +35 USDC | Somebody else | 0.0000100 *theirs* | 15:43:41 | [`7183c6cb`](https://stellar.expert/explorer/testnet/tx/7183c6cbda81690188d6b9ab89c3cbf4dbcae9c88653626bf223c697a933fd10) |
| **Make my wallet** | A new wallet from one passkey. The transaction that finishes it switches its ordinary key off |  | Ordinary key | 0.0000900 | 15:43:56 | [`6826c5bb`](https://stellar.expert/explorer/testnet/tx/6826c5bb17091e13eaf35d2c1918d4c6341dac24ab783c3712c3c342489ab3f5) |
| **Send with a link** | 25 XLM set aside for whoever has the link, back home in 7 days if nobody comes | −26.1530864 XLM | ML-DSA-65 | 0.0034098 | 15:44:06 | [`0812ef43`](https://stellar.expert/explorer/testnet/tx/0812ef430c6d414b8c5e76341ef8f3c920a9f6443dd27bfe35ba95b8ab509186) |
|  | The new wallet takes them | +25 XLM | Whoever has the link | 0.0000200 | 15:44:16 | [`2f0babae`](https://stellar.expert/explorer/testnet/tx/2f0babae3d3db427882e730a6d2c1cde76d29540b54954d842fa0420d6aea9b0) |
| **Swap** | 500 XLM for USDC on Aquarius, or everything back | −500 XLM, +192.4504619 USDC | ML-DSA-65 | 0.0371862 | 15:44:31 | [`a7fb7940`](https://stellar.expert/explorer/testnet/tx/a7fb7940a2c87c3a2e7499b29b2e98c6c936da670e9a5613b4474f0cbdfa3a5e) |
| **Lend** | 50 USDC into Blend v2.1 | −50 Blend USDC | ML-DSA-65 | 0.0930109 | 15:44:41 | [`5ea52efa`](https://stellar.expert/explorer/testnet/tx/5ea52efa8ff1defe9e26c6817d92f674ad2c6cab9c22b796ed11a2e76c88aa44) |
|  | 20 of them back out | +20 Blend USDC | ML-DSA-65 | 0.0038634 | 15:44:56 | [`fe134810`](https://stellar.expert/explorer/testnet/tx/fe134810ed15ccb99aa02f0d982bb9097804c28d289ba3a64ceb4990710da848) |
| **Borrow** | 60 USDC, with 500 XLM put down in the same approval | −500 XLM, +60 Blend USDC | ML-DSA-65 | 0.0944433 | 15:45:06 | [`774daacb`](https://stellar.expert/explorer/testnet/tx/774daacb311efbf2d131f9c636be4b625d05d4741a6767024a740d00080c428a) |
|  | All of it paid back | −60.0000037 Blend USDC | ML-DSA-65 | 0.0044333 | 15:45:16 | [`b573e4d8`](https://stellar.expert/explorer/testnet/tx/b573e4d86bfeb0b24d996dd7457decad5173866dd667c0f04e76d66675da10ca) |
|  | And the XLM taken back | +500.0006537 XLM | ML-DSA-65 | 0.0038532 | 15:45:31 | [`a5281d7d`](https://stellar.expert/explorer/testnet/tx/a5281d7dc03f869dafea9a360047aba8b50a5949affe4346739e8453d43958b3) |
| **Add a coin** | Room for BLND, while the ordinary key stays off |  | One-time key | 0.0950220 | 15:46:01 | [`0a8936df`](https://stellar.expert/explorer/testnet/tx/0a8936dfa6590ef857e22aff17b6c1da39d014cd6e8e2dc4ce2b5cee2bda4a91) and 4 more: [1](https://stellar.expert/explorer/testnet/tx/9e0d31c1931a89520edce2ef14f73909a720a2f51e243f893e1171c59a36cbac) [2](https://stellar.expert/explorer/testnet/tx/be3dd2db3e020c74a23adfdbeedbdaab595482d4760a7c1f64eef9b4a0df6822) [3](https://stellar.expert/explorer/testnet/tx/7949b7d5b08dec51518dd876818f3ca5417da37d620cfbd8c722da141a6ef4bf) [4](https://stellar.expert/explorer/testnet/tx/8f60af3efcdd288a9e487316417ab7c2e4228c64a4ff29629f12c2fcaf8f34b1) |
| **Collectibles** | The collection lets the wallet send its pieces |  | One-time key | 0.0435828 | 15:47:01 | [`0c2bbdf1`](https://stellar.expert/explorer/testnet/tx/0c2bbdf106dbe01565d801ab12a920fea73d0f7c09c01e7b3ef102720689ad60) and 4 more: [1](https://stellar.expert/explorer/testnet/tx/c1febd8fefb6a3ed59a7ac6b1e54028a1e05ddc610eef6ced8bf41fca362b736) [2](https://stellar.expert/explorer/testnet/tx/811e9c499bd9f30d2a88a41b1ea4ec80618084446d19d42e337988b78ebcfa0d) [3](https://stellar.expert/explorer/testnet/tx/3f0e0e2fe3e47625dda2f5876462338bfb33e59d7ab509aa9320cdaa9ddaf01f) [4](https://stellar.expert/explorer/testnet/tx/54d354373adb2d064168340f985084faea5cd0272464aea75cdec7436082dfe2) |
|  | “Stone 40” goes to the other wallet |  | ML-DSA-65 | 0.0244180 | 15:47:21 | [`8856ffc3`](https://stellar.expert/explorer/testnet/tx/8856ffc39a4c88d78f9c102c7ec40a412def71c5754c3a97eedff18507d74e68) |
| **Other Stellar sites** | The address opens for one visit, and lets in a key made for it |  | One-time key | 0.0030887 | 15:47:46 | [`bfec3d8a`](https://stellar.expert/explorer/testnet/tx/bfec3d8adc101a2e1a206da7b163f17f51d412ef1fada51890d78e59c07aaede) and 2 more: [1](https://stellar.expert/explorer/testnet/tx/c34249eeda4e04c1396508d8e066ef119e3a63d7956dc50bd75c9738d0d7959e) [2](https://stellar.expert/explorer/testnet/tx/b050f37f685ff93ef9ed6f1dcc978d3d04c06fb6b20c9f4a6976203b43169ede) |
|  | A payment that a site asks for, signed with that key | −3 XLM | One-time key | 0.0000100 *own* | 15:48:01 | [`bfcb2f28`](https://stellar.expert/explorer/testnet/tx/bfcb2f2856cad6e5de0b209eafcf028c582c8068251d66912d66fbff3e38a801) |
|  | The address closes again. This was signed before it opened |  | One-time key | 0.0001700 | 15:48:56 | [`41d073dc`](https://stellar.expert/explorer/testnet/tx/41d073dc68b05c0efdf16a4ca61eca8727ea668bcfa463c219631b104d38ace1) |
| **Backup words** | 24 words become a second key of their own |  | ML-DSA-65 | 0.0826871 | 15:49:11 | [`3f4715b1`](https://stellar.expert/explorer/testnet/tx/3f4715b106ff8af3b41fbb09c61ac075e6d33ca606cdb73e685efa1a2849ee9b) |
| **Another device** | A laptop joins with its own key, by a link that works once |  | ML-DSA-65 | 0.0827917 | 15:49:31 | [`31d33a39`](https://stellar.expert/explorer/testnet/tx/31d33a391ca94f138a9a4152f49fae14e063d756a4ce6321e61b1e50483212b9) |
|  | The laptop pays, with its own key | −2 XLM | ML-DSA-65 | 0.0032405 | 15:49:46 | [`add7bb85`](https://stellar.expert/explorer/testnet/tx/add7bb85146300aaa0b070be649106540f2478de8d34f8bfc3084a986a508916) |
| **Shut out a device** | The laptop is lost, so its key goes |  | ML-DSA-65 | 0.0041103 | 15:50:01 | [`9ff472c1`](https://stellar.expert/explorer/testnet/tx/9ff472c1f4c4e185fe2706a7aabbe5c05b52850cd9aac2c66c78f2714b976d50) and 2 more: [1](https://stellar.expert/explorer/testnet/tx/7212ee4f6152e63ac744e6657b90ba67bc4f7f8959d28fb8c0c6ef02c43bf3f3) [2](https://stellar.expert/explorer/testnet/tx/7eb343f1985dd6880ba4871f684e49891ef0617e42abf81d51bbf2514d85fb70) |
| **To another network** | 12 USDC to an address on Arc, through Circle’s CCTP ([on Arc](https://explorer.testnet.arc.io/tx/0xe8bd1a28fd32d3d95153be104475fff02ff7cd3b5ec240f7ca9cafd4d1c12e1b)) | −12 USDC | ML-DSA-65 | 0.0047294 | 15:50:36 | [`9fed69c9`](https://stellar.expert/explorer/testnet/tx/9fed69c9200e49b87ae365d665de10f317285ae0e4c2837b660524c4c5cc4c83) |
| **From another network** | 5 USDC home from Arc, to the same Stellar address ([on Arc](https://explorer.testnet.arc.io/tx/0x2a951a4c1bc9c9668d7a4d1cda5af0083bd4506d3401186d05805aff41235c4b)) | +5 USDC | Somebody else | 0.0045940 | 15:51:11 | [`e1e54b76`](https://stellar.expert/explorer/testnet/tx/e1e54b76d2ef6a39a44d1fb9ae26dcb7502bdb11c527e1adddb415351d87d6b2) |
| **Leaving** | The other wallet goes back to an ordinary key, and out of Stillmine |  | One-time key | 0.0010165 | 15:51:36 | [`0025844e`](https://stellar.expert/explorer/testnet/tx/0025844e6cfa0c18b264a21e877d7e02011e2b08c6e9986ec829194f9b2049cb) and 2 more: [1](https://stellar.expert/explorer/testnet/tx/0485fb44e03b0e09a490cfcddd30833238d81193445863ed56683ab719afef82) [2](https://stellar.expert/explorer/testnet/tx/3df50e7c060921544c1bf657ca0c508435690cedd1aa58a09d1311925402ec6f) |

**Who said yes**

| | |
|---|---|
| *ML-DSA-65* | The wallet’s quantum-safe key. Stellar checked the signature inside the guard |
| *One-time key* | A change of the address itself. First the quantum-safe key stores the next way in. Then a way in that was agreed to earlier lets in a key that only the quantum-safe key could read, that one makes the change, and it’s taken off again. [How that works](#changing-a-locked-address) |
| *Ordinary key* | The address’s own first key, before it was switched off |
| *Somebody else* | A person who pays it, an exchange’s one-time address, or whoever has the link |

“And 4 more” are the other transactions of the same change, in their order. All 44 together cost 0.9456106 XLM in fees, and [our server paid](#what-it-costs) for 39 of them. The other five: the two things its ordinary key signed before the switch, the payment that the site wrote (*own*), the person who paid it (*theirs*), and the link, whose one-time address brings its own fee.

**What stood in for what.** A program presses here, so nobody’s face is asked: its passkeys are random bytes in memory, and everything after that is the wallet’s own code. The exchange, the site and the person on Arc are accounts of ours that behave like one. Blend’s pool on Testnet has a dollar of its own, so right after the first step another account of ours borrowed 100 of them for the address. The table calls them Blend USDC. The swap’s USDC is Circle’s. The address stays open for a site for 45 seconds here, and for about ten minutes in the app. A real site, Stellar’s Laboratory, is under [Other Stellar sites](#everything-stillmine-does), and real passkeys are in [How each part was tried](#how-each-part-was-tried).

**And what Stellar or the guard refused,** in the same run. A refused payment leaves no transaction:

| | What was tried | The answer |
|---|---|---|
| **The switch** | The ordinary key tries to pay afterwards | `tx_bad_auth` |
| **Shut out a device** | The lost laptop tries to pay | `key-removed` |

## Look round without signing up

[**stillmine.xyz/try**](https://stillmine.xyz/try) opens a wallet of ours, a real one with real Testnet transactions. It’s the live wallet, and not a film of it: open every page, type a payment, get a price for a swap. Only our passkey can spend. [**Make my wallet**](https://stillmine.xyz/app) gives you your own in about 20 seconds, with free coins.

Android, iPhone simulator and Chrome: [the newest build of each](https://github.com/Blockchain-Oracle/stillmine/releases/latest), made by GitHub from this code whenever it changes.

## How it works

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/system-dark.png">
    <img src=".github/assets/system-light.png" alt="Your device makes a key from your passkey, uses it and wipes it. The approval it writes goes to our server, which pays the fee. On Stellar your guard checks the approval and moves the money from your address, which is the same as before. Your old key counts for nothing. What really happened, your device asks Stellar and not us." width="860">
  </picture>
</p>

[How Stillmine works](https://docs.stillmine.xyz/how) · [How the old key is switched off](https://docs.stillmine.xyz/how/old-key) · [What the server can and can’t do](https://docs.stillmine.xyz/how/server) · [All of the docs as one text file](https://docs.stillmine.xyz/llms-full.txt)

### A payment, block by block

This is the real payment of 20 USDC from [the run above](https://stellar.expert/explorer/testnet/tx/e62a05377c6603aab320f0802e6074db72f1a7f6a8b968296fcc906091af6312). Its approval was written in block 6,489,786, and the money moved in block 6,489,787.

```mermaid
sequenceDiagram
    autonumber
    actor You
    participant Device as Your device
    participant Server as Our server
    participant Stellar
    participant Guard as Your guard, on Stellar
    You->>Device: Pay 20 USDC to GAFQ…A6XP
    Device->>Stellar: What would happen? (a dry run)
    Stellar-->>Device: Exactly this, and nothing else
    You->>Device: Slide, then face or finger
    Note over Device: Passkey → key → signature. The key is wiped
    Note over Device: The approval is saved here first
    Device->>Server: The approval
    Note over Server: Is it on the list? Writes it down
    Server->>Stellar: The approval in a transaction. We pay the fee
    Stellar->>Guard: run(number, coins, calls)
    Note over Guard: Key on the list? Signature real? Number new?
    Guard->>Stellar: 20 USDC from your address to theirs
    Device->>Stellar: Is the number marked in the guard?
    Stellar-->>Device: Yes, in block 6,489,787
    Device-->>You: Arrived, with a receipt
```

| When | What the wallet does | What you see |
|---|---|---|
| The page opens | Opens its line to our server and loads signing quietly | The form, at once |
| You go on | Reads the address, tries the payment out on Stellar, checks the receiver | Who, how much and the fee |
| Face or finger | Makes the key, signs one approval, wipes the key | Your phone’s own question |
| Right after | **Saves the approval on the device,** then hands it over | Sending |
| Our server has it | It wrote the approval down before sending it, so a crash can’t lose it | You can close this |
| The next block, about 5 seconds | Looks in the guard for the payment’s number | Arrived, and the new balance |
| After 10 seconds | The server offers the same approval again. It can’t count twice | Taking longer than usual |
| After 20 seconds | The device asks Stellar and not our server | Still checking |
| After about 2 minutes | The approval has run out, so the answer is final either way | Arrived, or: your money didn’t move |

Code: [`core/src/send`](packages/core/src/send) · [`core/src/flow/engine.ts`](packages/core/src/flow/engine.ts) · [`api/src/carry`](apps/api/src/carry)

### How the other side knows it’s paid

Somebody who sells something hands it over when the money is there. So when our server says that more has come in, the wallet asks Stellar itself before it says so:

| | What happens |
|---|---|
| The block closes | Every transfer on Stellar leaves an event. Our server picks out the ones for wallets that are open, and for phones that want a message: [`incoming.ts`](apps/api/src/incoming.ts) |
| At once | It tells the open wallet over a line that stays open. A phone whose app is closed gets a message with the amount and who it’s from |
| Before you see it | The device asks Stellar for the balance and for the payment itself. A payment that Stellar never heard of is taken out: [`read/sure.ts`](packages/core/src/read/sure.ts) |
| Then | The balance rolls up and the receipt slides in, with its link to the public record |
| Stellar can’t be reached | The payment stays in the list with a mark, and it’s only announced once Stellar shows it |

Payments that arrive together are added up by coin and held against what Stellar shows, so one payment written down twice doesn’t count twice. And it costs the same however many people look: up to 50 open wallets are asked for by name, and beyond that each block is read once and sorted.

### What one approval says

This is what was signed for that payment, read back out of Stellar’s record:

```text
network          Test SDF Network ; September 2015      one for Testnet is worth nothing on Mainnet
signed by        CBU2…DKVO                              the guard. An approval for one guard fits no other
nonce            5300751054587277117                    Stellar takes it once
last block       6489810                                24 blocks after it was written, about two minutes
call             guard.run(
  number           { made: 6489786, random: bbb98e3c149fd98df9111fbf7a8d26d5 }
  coins            []                                   a payment brings nothing back, so nothing is named here
  calls            [ USDC.transfer_from(
                       spender   CBU2…DKVO              the guard
                       from      GB7Z…VKTT              your address
                       to        GAFQ…A6XP              the person
                       amount    200000000 ) ]          20 USDC, in ten-millionths
```

All of it becomes 32 bytes with SHA-256, and those are signed with ML-DSA-65 for the purpose `stillmine/approve/v1`. Change one letter of the address or one digit of the amount and the 32 bytes are different, so the signature is worth nothing.

A swap names what goes in and the least that must come out. [The one from the run](https://stellar.expert/explorer/testnet/tx/a7fb7940a2c87c3a2e7499b29b2e98c6c936da670e9a5613b4474f0cbdfa3a5e) says: take 500 XLM, at least 190.5259573 USDC has to be there afterwards, and the only call is to Aquarius’s router. If less arrives, the guard answers `TooLittle` and Stellar undoes everything.

**The device writes the approval itself.** It never signs one that it was handed. It also tries every action out first, and if Stellar’s answer holds anything that you didn’t ask for, it stops before your passkey is asked: [`chain/approval.ts`](packages/core/src/chain/approval.ts).

### Paying an exchange

An exchange needs a memo, the few digits that say whose deposit it is. A contract’s transfer can’t carry one. So the money goes through an address that exists for a few seconds:

1. **Your approval opens it,** and names exactly what goes there: [the 5 XLM and 1.1 XLM](https://stellar.expert/explorer/testnet/tx/1d30371c1d56706b52580ad24fafa7c34632d8223e9603ae2278d21f517be78a) for the address to exist. The 1.1 are only lent.
2. **The same look or touch signs the rest,** with a key your device makes for this one payment: a paper that pays the exchange with your memo, and a paper that brings everything home.
3. **Our server sends the first.** [The exchange has its 5 XLM and the memo](https://stellar.expert/explorer/testnet/tx/5c1a6c910f76028afe6000cced8f901c35b2d47352f5631952e0a15cf6e3c391), the address closes, and the 1.1 XLM come back to you.
4. **If the exchange can’t take it,** you’re asked: try again, or bring it back. After an hour it comes home by itself.

Our server gets signatures and never the key. It can send those two papers and nothing else: [`chain/helper.ts`](packages/core/src/chain/helper.ts).

### Sending with a link

The same idea, for somebody who has no address yet. The approval puts the money at a new address, and the link holds its key, behind a `#`, which no browser sends to any server. Whoever opens it first can take it. The papers that bring it home were signed when you sent it, and Stellar refuses them before the date you picked: [`chain/link.ts`](packages/core/src/chain/link.ts).

- **Anybody with the link has the money.** The wallet says so before you share it, and it’s like cash in an envelope.
- **You can cancel** as long as nobody took it.
- **The date is on Stellar’s record,** in the last digits of the XLM that goes along, so everybody reads the same one.

### The switch, step by step

Bringing an address over takes two approvals in the wallet you have. When there’s something to tidy up first, there are a few more, and the page says how many before it starts.

| | What the old wallet is asked | Why |
|---|---|---|
| 1, if needed | Cancel open offers, up to 100 at once | An offer goes on working without any key |
| 2, if needed | End old permissions, one approval for each | An app that was once allowed to take a coin could still take it. Stillmine reads everything the address signed in the last 180 days, the longest a permission can live |
| 3 | Let the guard move the coins | The new key and the old one both have to agree. If only one does, nothing happens |
| 4 | Switch the old key off | One transaction, all of it or none of it |

**The last one, operation by operation.** [`77bffb7a`](https://stellar.expert/explorer/testnet/tx/77bffb7a75226ec7acf1c91399c2d63f8210faea974fcd1685f4161998dbbd35) has seven, and every one is `set_options`:

| # | What it sets | What it’s for |
|---|---|---|
| 1 to 4 | Four `preauth_tx` signers, weight **1** | Four renewals, 160 days apart. Each is the fingerprint of one exact transaction |
| 5 and 6 | Two `preauth_tx` signers, weight **2** | Two ways in for later changes |
| 7 | The address’s own key: weight **0**. Limits: 1, 1 and 2 | The old key can’t sign for anything. Changing the address itself takes 2, so a renewal can’t do it |

After it the device reads the address back from Stellar. It says that the old key is off only when the record shows these six signers and no other, the address’s own key at 0, and the three limits in place: [`change/steps.ts`](packages/core/src/change/steps.ts) (`asLeft`).

**Until the last one lands, the old key is in charge, and you can stop.** The guard’s permission is then taken back. Before it, the page says what stops working, what stays, and that Stellar’s deposit and every fee are on us.

Code: [`chain/change.ts`](packages/core/src/chain/change.ts) · [`core/src/bring`](packages/core/src/bring) · Proof: `pnpm prove:bring`

**Can this address be switched?** The wallet reads it from Stellar first, and says so before it asks for anything:

| It finds | What happens |
|---|---|
| Open offers, old permissions, money that waits to be claimed | Tidied up first, each step signed by the old key. Our server pays for it, and [refuses](apps/api/src/carry/allowed.ts) anything that isn’t tidying up (`readTidy`) |
| Shares in a trading pool | You choose: take them out first, or leave them where they are |
| Hardly any XLM | Our deposit goes in first, then the key goes off |
| A loan that’s still open | It can’t be paid back once the key is off, so it has to be paid back first |
| Other people sign for it too, or it needs more than one key | Not switched. [`bring/look.ts`](packages/core/src/bring/look.ts) (`stopOf`) names each reason |
| It makes a coin of its own | Not switched. The coin would lose its maker |
| It’s in Stillmine already | Opens it |

**One last look before the key goes off.** The device reads everything back from Stellar: that the guard belongs to this address, that it has exactly these keys, that it may move every coin for long enough, and that the way in for later is stored. Then it opens that way in with nothing but your own key, and compares. One wrong answer, and the old key stays on: [`chain/ready.ts`](packages/core/src/chain/ready.ts).

### Your key

```text
your face or finger
  └─ the passkey answers with 32 secret bytes (WebAuthn PRF). Only to stillmine.xyz, and always the same ones
       └─ HKDF-SHA256, salt “stillmine.xyz”
            ├─ stillmine/sign/ml-dsa-65/v1      → ML-DSA-65    approves          (FIPS 204)
            ├─ stillmine/seal/ml-kem-768/v1     → ML-KEM-768   reads what’s sealed to you   (FIPS 203)
            └─ stillmine/first/ed25519/v1       → the first key of a new address, until it’s switched off
```

| | |
|---|---|
| **Sizes** | ML-DSA-65: public key 1,952 bytes, signature 3,309. ML-KEM-768: public key 1,184 |
| **How long it exists** | Both keys and one signature take about a millisecond on a laptop. Then the bytes are overwritten |
| **What’s stored** | Nothing. The same passkey makes the same key again. A test holds the recipe still, because changing it would cut every wallet off: [`keys/known.ts`](packages/core/src/keys/known.ts) |
| **The passkey’s own signature** | Not used for anything. It’s an ordinary elliptic curve, which is what a quantum computer breaks. Only the secret behind the PRF counts |
| **Its name on Stellar** | `sha256(sha256(ML-DSA key) + sha256(ML-KEM key))`. The guard keeps this name and not the key, which makes a wallet much cheaper. The key itself comes along with each approval |
| **Backup words** | 24 words are 32 random bytes of their own. The same recipe makes a second full key from them, so words can be switched off without touching the passkey |
| **More devices** | Up to 10 keys. A device with its own passkey joins with a key of its own |

**Not every passkey can do this.** It has to be able to answer with a secret (WebAuthn’s PRF), and the wallet finds out before it makes anything:

| What it finds | What it says |
|---|---|
| A browser that can’t make a passkey | Use Chrome or Safari |
| A passkey that can’t give a secret. Those that Chrome keeps in its own profile never do | Save it on your phone instead |
| A phone where nothing keeps passkeys | Turn on a password manager in the settings |
| Another passkey than this wallet’s | Pick the one you made for it |
| The question was closed | Cancelled. Nothing was made |

[`keys/passkey.ts`](packages/core/src/keys/passkey.ts)

Code: [`keys/derive.ts`](packages/core/src/keys/derive.ts) · [`keys/sign.ts`](packages/core/src/keys/sign.ts) · [`keys/words.ts`](packages/core/src/keys/words.ts)

### Renewals

On Stellar no permission lives longer than 180 days. If the guard’s ran out, the money would stay where it is and couldn’t be sent. So the address agrees to four renewals in the same transaction that switches its old key off.

```text
day    0        160       320       480       640       814
       ├── first permission, 174 days
                ├── renewal 1, 174 days
                          ├── renewal 2
                                    ├── renewal 3
                                              ├── renewal 4 ┤
```

- **Each starts 160 days after the one before,** and lasts 3,000,000 blocks, about 174 days. They always overlap by two weeks: 4 × 160 + 174 = **814 days**.
- **They need no key.** Our server sends each one when its day has come. So can anybody else: Safety has **Save a copy, in case we’re gone**, and `stellar tx send` takes what’s in it.
- **Too early is harmless.** Stellar answers `TxTooEarly`, because each waits for its block.
- **Every change of the address makes it four again,** counted from the permission that stands: a new coin, a device that’s shut out, a visit to a site. A new device or new backup words leave the four as they are.
- **One bad coin can’t stop the others.** The guard skips a coin that refuses and names it: [`renewing_skips_a_bad_coin_and_names_it`](contracts/tests/src/refuses.rs).

### Changing a locked address

Adding a coin means changing the address itself, and its key is off for good. So everything that will ever be needed was agreed to earlier.

```mermaid
stateDiagram-v2
    direction LR
    Locked --> Signed: the device signs every step first, the closing too
    Signed --> Stored: the next two ways in are stored in the guard
    Stored --> Open: a way in brings a one-time key
    Open --> Changed: the change itself
    Changed --> Locked: the closing takes the one-time key off and agrees to four new renewals
```

1. **The way in was agreed to when the address was locked.** It’s kept in the guard, in public, and encrypted with XChaCha20-Poly1305. The key to it is sealed with ML-KEM-768 to each of your keys, so only they can read it.
2. **The closing is signed before the opening is sent,** and our server and your device both hold it. If one stops, the other finishes. If both do, any other key of the wallet can. Without our server your device first asks the guard whether it will take the next ways in, and stores them right after the opening.
3. **There are two ways in,** because Stellar uses one up even when it fails.
4. **The old key is never switched back on.** It would give a thief who has it a moment.

**Why nothing can overtake anything else.** Stellar counts an account’s transactions, and each one here has its number long before it’s sent. After a change that ended at number *n*:

| Number | What waits there |
|---|---|
| *n* + 1 to *n* + 4 | The four renewals. They can’t be sent any more once the address opens, and the closing agrees to four new ones |
| *n* + 100 | The first way in |
| *n* + 200 | The second one, for when the first was used up |
| from *n* + 201 | The change itself, step by step |
| *n* + 1,100 | The closing. Whoever sends it ends the change, whatever was or wasn’t done before it |

So a step that was forgotten can’t come back later and open something: [`chain/change.ts`](packages/core/src/chain/change.ts) (`openings`, `room`, `closing`).

`pnpm prove:change` makes 24 such changes on Testnet and interrupts or attacks most of them on the way. Code: [`change/steps.ts`](packages/core/src/change/steps.ts), a function without network or clock that says what comes next from what Stellar shows, and [`chain/safe.ts`](packages/core/src/chain/safe.ts).

### What it uses on Stellar

| Piece | What it does here | Where |
|---|---|---|
| **ML-DSA in contracts** ([CAP-87](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0087.md), Protocol 30) | `ml_dsa_65_verify`: Stellar itself checks the quantum-safe signature | [`guard/src/lib.rs`](contracts/guard/src/lib.rs) |
| **Approvals that name their signer** ([CAP-71](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0071.md), Protocol 27) | An approval for one guard can’t be used on another | [`chain/approval.ts`](packages/core/src/chain/approval.ts) |
| **Custom accounts** (`__check_auth`) | The guard decides which approvals count | [`guard/src/lib.rs`](contracts/guard/src/lib.rs) |
| **Weights and transactions agreed ahead** | The old key goes to 0. Renewals and later changes are approved in advance | [`chain/change.ts`](packages/core/src/chain/change.ts) |
| **Allowances** (SEP-41) | A normal address lets its guard move its coins | [`guard/src/lib.rs`](contracts/guard/src/lib.rs) (`allow`) |
| **Passkeys** (WebAuthn PRF) | A face or finger unlocks the secret that the key is made from | [`keys/derive.ts`](packages/core/src/keys/derive.ts) |
| **Blend v2.1** | Lend, borrow, collect BLND | [`core/src/earn`](packages/core/src/earn) |
| **Aquarius** | Swaps | [`core/src/swap`](packages/core/src/swap) |
| **Circle’s CCTP** | Dollars to and from Ethereum, Base, Arbitrum, Polygon, Optimism, Avalanche, Arc and Solana | [`core/src/across`](packages/core/src/across) |
| **SEP-60 and SEP-43** | A site that follows SEP-60 finds the extension by itself, and asks it the usual things | [`page.content.ts`](apps/extension/entrypoints/page.content.ts) |
| **Stellar Wallets Kit** | Brings an address over from Varial, Rabet, Hana, Klever, OneKey or Bitget | [`theirs.ts`](packages/ui/src/wallet/theirs.ts) |
| **WalletConnect** | Wallets on a phone, and Stellar dApps | [`api/src/phone`](apps/api/src/phone), [`api/src/sites`](apps/api/src/sites) |
| **OpenZeppelin’s Stellar contracts** | The test collectibles | [`contracts/collection`](contracts/collection) |
| **SEP-2, 7, 29** | Names like `ada*site`, payment links, and exchanges that need a memo | [`people/names.ts`](packages/core/src/people/names.ts), [`people/links.ts`](packages/core/src/people/links.ts), [`read/index.ts`](packages/core/src/read/index.ts) |

## The contracts

Two contracts do the work: a guard for each wallet, and one factory that makes them. The guard’s rules are 341 lines, the factory 94, and the types and messages they use 183: 618 lines of Rust, comments and all.

### What a guard does

This is every function that changes something. “Your key” is an ML-DSA-65 signature that Stellar’s own `ml_dsa_65_verify` has checked.

| Function | What it does | Who has to agree |
|---|---|---|
| `protect(owner, grants, until, safe, me, others)` | Ties the guard to your address for good, takes its permissions, keeps the first way in. Works once | Your key **and** your address |
| `run(number, coins, calls)` | **The only one that moves money.** Marks the number, measures the coins, takes what’s named, makes the calls, hands everything back, and undoes all of it if less than promised is there | Your key |
| `add_key(new, secrets)` | Adds a device or backup words. It has to bring the secret of every way in, sealed to the new key | Your key **and** the new one |
| `keep_only(stay, live, next)` | Names the keys that stay. All others stop at once, also one that a thief added a moment ago | Your key |
| `save(live, next)` | Stores the next way in beside the one that counts now | Your key |
| `renew(grants, until)` | Makes the permissions last longer, for this guard only | Your address, which agreed ahead |
| `release(grants)` | Takes the permissions back, for somebody who leaves | Your address |
| `upgrade(code)` | New code for this one guard. No screen of ours uses it, and our server doesn’t carry it | Your key **and** your address |

Five more only read: `owner`, `keys`, `done`, `safes` and `reader`. `done(number)` is how a device finds out by itself whether a payment happened.

**The check itself is short** ([`guard/src/lib.rs`](contracts/guard/src/lib.rs)):

```rust
match calls.first() {
    Some(Context::Contract(call)) if call.contract == env.current_contract_address() => {}
    _ => return Err(Refusal::NotOurs),
}
if !keys(&env).contains(name(&env, &sha256(&env, approval.key.as_ref()), &approval.to)) {
    return Err(Refusal::UnknownKey);
}
let message = Bytes::from(payload.to_bytes());
let purpose = Bytes::from_slice(&env, APPROVE);
env.crypto().ml_dsa_65_verify(&approval.key, &message, &approval.signature, &purpose);
```

The first lines matter as much as the last one. An approval has to start at the guard, or a bare transfer could slip past `run` without a number.

### What it remembers

| | How long | Limit |
|---|---|---|
| The names of its keys, its owner, its factory | For as long as the wallet is used. A payment or renewal that finds less than 30 days left makes it 120 again, and our server looks after the rest | 10 keys |
| The ways in, encrypted | The same | 4 at a time. Each 2,048 bytes at most, and 1,136 more for every key that can read it |
| The number of each action, with its block and the hash of what it did | One day. A number can’t be used later than half a day after it was made, so none outlives its mark | |

Events: `done` with the action’s number, `key_added` and `key_removed` with the key’s name.

### Every refusal

Wallets turn these numbers into words, so they never change.

| | Name | When |
|---|---|---|
| 1 | `AlreadyDone` | This number was already carried out, by this try or an earlier one. So it happened, and it never means “failed” |
| 2 | `UnknownKey` | The key isn’t on the list |
| 3 | `NotOurs` | The approval doesn’t start at this guard |
| 4 | `NotProtected` | The guard has no address yet |
| 5 | `AlreadyProtected` | It has one already, and that’s for good |
| 6 | `TooLittle` | Less came back than was promised |
| 7 | `LastKey` | Somebody tried to remove every key |
| 8 | `KeyTwice` | The key is there already |
| 9 | `TooManyKeys` | An eleventh key |
| 10 | `SecretForEach` | A way in comes without its secret for one of the keys |
| 11 | `OldNumber` | The number was made more than half a day ago, or lies more than half a day ahead |
| 12 | `NoSuchSafe` | The way in that was named isn’t stored |
| 13 | `NotItsKeys` | The keys shown aren’t the ones this guard was made for |
| 14 | `WrongSize` | A way in, or a secret, that isn’t the size of a real one |

### The factory

`create`, `address`, `list` and `find`, in 94 lines: [`factory/src/lib.rs`](contracts/factory/src/lib.rs). It has no owner, nobody can change its code, and it refuses one thing: `NoSuchGuard`.

- **A guard’s address follows from its first key** and a small number. So a passkey alone finds its wallet again, with nothing stored anywhere. And a stranger who makes the guard first has only paid for it.
- **A key is listed only with its own signature,** made for the purpose `stillmine/belong/v1` over that one guard. So backup words find their wallet too, and nobody can list a key that isn’t theirs.

[Where both of them are on Testnet, and how to compare the code](#proof).

## Why it’s safe

### What was tried against it

Each row is a test that runs against the compiled contracts, on every push: [`refuses.rs`](contracts/tests/src/refuses.rs).

| What somebody could try | What happens | The test |
|---|---|---|
| Pay with a key that isn’t on the list, with somebody else’s signature, with a signature made for another purpose, or with the address’s old key | Refused, and the same payment signed properly goes through | `only_a_listed_key_can_pay` |
| Change the amount or the receiver on the way | Refused | `a_changed_payment_is_refused` |
| Send the same approval twice | `AlreadyDone` | `one_number_pays_once` |
| Keep an approval until the guard has forgotten its number | The number is too old before that | `a_number_never_outlives_its_mark` |
| Pass one try off as another | The mark holds a hash of what was done | `a_mark_tells_two_tries_apart` |
| Approve a bare transfer that never goes through `run` | `NotOurs` | `an_approval_must_start_at_the_guard` |
| Make somebody’s guard before they do | They gain nothing. It obeys only the first key | `a_stranger_making_the_guard_first_gains_nothing` |
| Tie a guard to an address with only one of the two keys | Refused | `protecting_needs_both_keys` |
| Start a guard with keys that aren’t its own | `NotItsKeys` | `a_guard_starts_only_with_its_own_keys` |
| Start without a way back that every key can read | `SecretForEach` | `nobody_starts_without_a_way_back_for_every_key` |
| Use a guard that has no address | `NotProtected` | `an_unprotected_guard_does_nothing` |
| Push out the way in that counts now by storing others | It stays | `the_live_safe_is_never_lost` |
| Fill the guard with something so big that nothing fits any more | `WrongSize` | `nothing_oversized_gets_in` |
| Give back less in a swap, or let coins that were already there pass for the result | `TooLittle`, and nothing has moved | `less_than_promised_moves_nothing` |
| Use one hostile coin to stop all renewals | It’s skipped and named | `renewing_skips_a_bad_coin_and_names_it` |
| Add a key that never agreed, agreed to another guard, or is borrowed | Refused | `a_key_joins_only_if_both_sides_agree` |
| Put a key in the list under somebody else’s name | Refused | `nobody_lists_another_persons_key` |
| Let a new device in that can’t read the ways in | `SecretForEach` | `a_new_key_can_read_every_safe` |
| Go on paying with a device that was shut out | Refused, and the next way in is closed to it as well | `a_removed_key_is_really_gone` |
| As a thief: put the owner’s words back with secrets that go to the thief, or add one more key just before being shut out | Both are gone | `a_thief_cant_stay_under_another_name` |
| Replace the guard’s code with only one of the two approvals | Refused | `new_code_needs_the_guards_key_and_the_account` |

The other five hold what must work. A second call that fails takes the first payment back with it, and the mark too, so the same number can be used again: `the_owner_pays_from_the_same_address`, `the_check_gives_its_reason`, `a_full_guard_fits` with ten keys and four ways in, `whoever_leaves_takes_every_permission_back`, and `every_step_stays_well_under_what_we_pay_for_one`.

And on Stellar itself, with real transactions: `pnpm prove:thief` tries what a stranger without a key can do, and `pnpm prove` makes a new address and lets its real old key try to pay. Stellar answers `tx_bad_auth`.

### An action never lies about how it went

An approval that got lost can still land until it runs out. A wallet that says “failed” before then makes people pay twice. So every action, on all four surfaces, goes through one engine with these states:

```mermaid
stateDiagram-v2
    [*] --> handing: approved, and saved on this device
    handing --> waiting: our server wrote it down
    handing --> checking: no answer, or a no
    waiting --> checking: Stellar is slow, or somebody says no
    waiting --> halfway: on its way to an exchange or another network
    halfway --> done: it arrived, or it came home
    waiting --> done: Stellar shows it
    checking --> done: it did land
    checking --> failed: it ran out unseen
    failed --> checking: “already done” comes late
```

- **“It happened” beats everything,** also an earlier no. If the guard answers “already done” later on, the payment is looked up again, because that means it paid.
- **“It didn’t happen” is only believed from Stellar,** and only once every approval ever given for it has run out.
- **Try again keeps the number.** The first try and the second can’t both pay. That holds for a swap too, even when the new one has another price or other coins.
- **Typing the same payment in again** within ten minutes asks: Pay again?
- **What our server says is never enough.** From the engine’s own tests: “our server says it was paid and Stellar never saw it: it’s never shown as paid”, and “our server dies right after taking it: Stellar alone settles it”.

When something doesn’t go through, the wallet says which of these it was, and what to do: too little money, more XLM needed to open an address, the receiver doesn’t take this coin, the coin’s maker blocked it, it took too long, this key was shut out, the permission has to be renewed, the price moved, nobody trades these two, the pool is closed or full, too much for what was put down, the network’s busy, or enough for today.

Code: [`flow/action.ts`](packages/core/src/flow/action.ts), [`flow/engine.ts`](packages/core/src/flow/engine.ts), [`flow/flow.test.ts`](packages/core/src/flow/flow.test.ts) · Proof: `pnpm prove:crash`, which kills the server at the worst moments

### When two things happen at once

| | What happens |
|---|---|
| **Two windows of the same wallet** | The browser’s own lock lets one change run at a time. The other window says that something’s going on: [`wallet/turn.ts`](packages/core/src/wallet/turn.ts) |
| **Two devices change the address** | Both hold a way in, and Stellar takes the first. The other device sees that it was overtaken, and starts from what’s there now: [`change/steps.ts`](packages/core/src/change/steps.ts) |
| **Two payments at once** | Each has its own number, so both go through |
| **The same payment twice** | The same number goes through once. After ten seconds without an answer our server offers the approval again, and the guard answers `AlreadyDone`, which means “paid” |
| **The app is closed halfway** | The approval was saved before it was sent. Opening the app looks it up again |
| **The server is killed halfway** | It had written the approval down first, and goes on where it was. If it stays away, the device asks Stellar |

**A retry, second by second.** You swap at 12:00:00 and your train goes into a tunnel. The approval was on its way, and no answer came back. The wallet says it’s checking. At 12:00:30 you’re out again, and it asks the guard whether this number is marked. If it is: done, whoever delivered it. If not, it waits until block 24 has passed, because until then the first approval may still land. Only then does it say that nothing moved, and **Try again** uses the same number once more.

### What our server may do

| It can | It can’t |
|---|---|
| Carry an approval, or refuse to | Make one |
| Pay Stellar’s fee, so gas is on us | Change an amount or a person. The signature would break |
| Send renewals, or fail to | Add a key, or remove one |
| Show prices, names and history, and get them wrong | Read your key, your passkey or your backup words |
| Hold the closing of a change, and send it | Open your address. Only your keys can read the way in |

**What it carries is one list.** It takes nine kinds of action and reads each call itself, argument by argument. A payment has to take from the wallet’s own address, a swap has to go to the one exchange we know with the same least amount in both places, and a guard has to run our own code. Anything else is refused before it costs anything: [`carry/allowed.ts`](apps/api/src/carry/allowed.ts).

**A crowd can’t empty it.** Payments, safety, new wallets, dollars coming in and renewals each have a budget of their own. When payments have used up theirs, a lost device can still be shut out, and a renewal still goes out: [`settings.ts`](apps/api/src/settings.ts).

**When the wallet you bring is on a phone, our server asks it,** because a phone stops our page while you’re in the other app. It writes what that wallet shows you, so read it there. What comes back has to be exactly what was asked for, signed by that address, and your page checks the result on Stellar itself: [`api/src/phone`](apps/api/src/phone).

**It writes down before it sends.** Every approval is saved before the first try, in SQLite on one disk. If it’s killed right after, it goes on where it was.

<details>
<summary><b>What you can ask it</b></summary>

| | What it’s for |
|---|---|
| `POST /:network/actions`, `GET …/:id`, `POST …/:id/way` | Take an approved action, say how it stands, and choose for money that an exchange wouldn’t take |
| `POST /:network/wallets`, `/allow`, `/lock` · `GET …/permissions/:address` | Make a guard, tie it to its address, switch the old key off |
| `POST /:network/changes`, `GET …/:id`, `POST …/:id/off` | Carry a change of a locked address, and end one early |
| `POST` and `GET /:network/pairs/:place` | The place where two devices meet, once, for 15 minutes |
| `GET /:network/safes/:guard`, `/renewals/:address` | The encrypted ways in, and a copy of the renewals |
| `POST /:network/across`, `…/:id`, `GET …/:id`, `/coming/:address` | Dollars on their way from another network |
| `POST /:network/sites`, `GET`, `POST /:network/site/:what` | Other Stellar sites, by WalletConnect |
| `GET /:network/phone-apps`, `POST /:network/phones`, `/phone/:what` | A wallet on a phone that an address is brought from |
| `GET /:network/home/:address`, `/money/:address`, `/history/:address`, `/moves/:address` | What Home and Activity show, in one answer. If it’s down, the device asks Stellar |
| `GET /:network/chart`, `/worth`, `/traded`, `/quotes`, `/rates`, `/coins`, `/known/:two` | Prices, currencies, coins, and who’s known behind an address |
| `GET` and `POST /:network/collectibles/:address`, `GET …/picture/…`, `…/logo/…`, `/wallet-logo/:id`, `/site-logo/:host` | Pictures, so whoever hosts them doesn’t learn who looked |
| `POST /:network/test-money`, `/:network/coins` | Free Testnet coins, and a coin’s contract for whoever adds it first |
| `/live` | The open line that tells a wallet at once that money came |
| `POST /messages` | Turns a phone’s notifications on and off |
| `GET /health`, `/trip/:network` | Whether it’s well, how much is left, and how long it waits for Stellar |

</details>

### If we disappear

| | What happens |
|---|---|
| **For an hour** | Balances and history go on, read from Stellar. So does being paid. Adding a coin, shutting out a device, renewing and leaving work too: your own device does the server’s part, and your address pays the small fee. Paying waits until the server is back |
| **For five months** | Stellar charges rent for keeping the guard’s code. We pay for 180 days ahead, every month. After that it falls asleep, and the money stays where it is. Anybody can wake it for every wallet with one command, for about 23 XLM on Mainnet: [how](https://docs.stillmine.xyz/how/renewals#if-weve-been-gone-for-more-than-five-months) |
| **For good** | `pnpm leave` with your 24 backup words. It asks only Stellar, brings home what you lent, pays back what you owe, and hands the address to an ordinary key. Tried with our server switched off, stopped and killed on the way: [`tools/leave.ts`](packages/core/tools/leave.ts) |
| **Renewals** | They need no key and none of our servers. Anybody with the copy from **Safety** can send them, for 814 days |
| **Dollars on their way** | Circle’s signed note names the receiver, so [anybody can bring them home](https://docs.stillmine.xyz/check/late), and nobody can change where they go |
| **Money behind a link** | It comes home by papers that were signed when it was sent. Your wallet sends them when it opens |

### What anyone learns about you

- **Everybody:** your address and every payment. Stellar is a public record.
- **Our server:** your address, your guard and what it carried. No name, no e-mail address, no phone number. Visitors’ internet addresses are scrambled, and deleted after 8 days. Saved people, settings and names of wallets stay on your device.
- **Whoever hosts a picture:** nothing. Pictures come through our server.
- **Apple and Google:** what a notification says, if you turn them on.
- **Two phones held together:** only the two phones.

No ads, no counting of visits. [All of it, company by company](https://docs.stillmine.xyz/check/privacy).

## Everything Stillmine does

<details>
<summary><b>Starting</b>: a new wallet, the one you have, or a second device</summary>

| | What happens | Where |
|---|---|---|
| **Make my wallet** | A look or touch makes the passkey, a second one tries it, and about 20 seconds later the wallet is there. The transaction that finishes the wallet switches the address’s own key off, before anything is in it but our first XLM | [`core/src/make`](packages/core/src/make) |
| **Bring the wallet you have**, in the same browser | Finds the ones that are installed. What stays, what changes and what it costs is said first, and until the last step you can stop | [`gate/connect.tsx`](packages/ui/src/wallet/gate/connect.tsx), [`gate/switch.tsx`](packages/ui/src/wallet/gate/switch.tsx) |
| **Bring it from a phone** | Opens that wallet’s app or shows a code to scan. Every approval is given in one visit | [`api/src/phone`](apps/api/src/phone) |
| **Bring it by words or secret key** | In the extension and the phone app, and never on a website. It looks through ten addresses of the same words | [`gate/words.tsx`](packages/ui/src/wallet/gate/words.tsx), [`core/src/bring`](packages/core/src/bring) |
| **Open my wallet** | The same passkey finds its wallet again, with nothing stored | [`factory/src/lib.rs`](contracts/factory/src/lib.rs) (`find`) |
| **Another device** | Joins with its own key, by a link that works once, for 15 minutes. Both show the same letters | [`change/pair.ts`](packages/core/src/change/pair.ts) |
| **Several wallets** | Add, name and switch between them. An address can also be looked at without its key | [`wallets.tsx`](packages/ui/src/wallet/wallets.tsx) |

</details>

<details>
<summary><b>Paying and getting paid</b>: a person, a name, a link, an exchange or a phone beside yours</summary>

| | What happens | Where |
|---|---|---|
| **Pay** | An address, a saved person, `name*site`, a scanned code, or a phone held against yours. A coin the other side can’t hold is caught before you approve, and so is an address that only looks like one you know | [`core/src/send`](packages/core/src/send), [`people/typed.ts`](packages/core/src/people/typed.ts) |
| **Pay a MetaMask or Phantom address** | Paste an address from Ethereum’s family or Solana into **Pay**. It asks which network, shows what each one costs, and opens the bridge with the address filled in. The USDC arrives there | [`send/who.tsx`](packages/ui/src/wallet/send/who.tsx), [`across/places.tsx`](packages/ui/src/wallet/across/places.tsx) |
| **Type it in your own money** | Naira, euros, reais or any of 20 currencies. It works out the coin | [`pay/figure.tsx`](packages/ui/src/wallet/pay/figure.tsx) |
| **Pay an exchange** | The memo is asked for when it’s needed, and what an exchange refuses comes home | [`chain/helper.ts`](packages/core/src/chain/helper.ts) |
| **Send with a link** | For somebody without a wallet. Whoever opens it first can take it, and make a wallet with it. If nobody does, it comes home on the date you picked, by itself | [`chain/link.ts`](packages/core/src/chain/link.ts) |
| **Get paid** | Your code, or a code and link that ask for an amount and say what it’s for. They’re Stellar’s own payment links (SEP-7), so other Stellar wallets can pay them, and Stillmine can open theirs. The page says so when the money lands | [`paid/index.tsx`](packages/ui/src/wallet/paid/index.tsx) |
| **Receipts** | Every payment has one, with what it was worth that day, a code and a link to the public record. Share it as a picture | [`send/receipt.tsx`](packages/ui/src/wallet/send/receipt.tsx) |
| **People** | Saved on your device, with everything between the two of you | [`person/`](packages/ui/src/wallet/person) |

</details>

<details>
<summary><b>Money</b>: balance, graph, coins, collectibles, history and search</summary>

| | What happens | Where |
|---|---|---|
| **Home** | What you have in your own currency (20 of them), and its graph. Touch the line to see what you had that day and who paid. One press hides every amount | [`home.tsx`](packages/ui/src/wallet/home.tsx), [`line.tsx`](packages/ui/src/wallet/line.tsx) |
| **Coins** | Up to 40, any coin on Stellar. Each has a page of its own: its price over a day, a week, a month or a year, with the highest and the lowest marked, who made it, and whether they can freeze it. On Mainnet it also warns when people have reported its maker | [`coin.tsx`](packages/ui/src/wallet/coin.tsx), [`adding/`](packages/ui/src/wallet/adding) |
| **Collectibles** | See them, send them, hide the ones you didn’t ask for | [`wall.tsx`](packages/ui/src/wallet/wall.tsx), [`item.tsx`](packages/ui/src/wallet/item.tsx) |
| **Activity** | Stellar’s own record in words, with our server or without it. Filter it, search it, save a year as a file | [`read/activity.ts`](packages/core/src/read/activity.ts) |
| **Search that does it** | ⌘K, then type it the way you’d say it: “20 to Ada”, “ask Bayo for 5”, “100 xlm in usdc”. It’s ready to approve. It understands all six languages, finds people, coins and payments, and changes settings on the spot | [`read/sentence.ts`](packages/core/src/read/sentence.ts) |
| **For everyone** | Six languages, picked from your device or by hand, with Arabic from right to left. Digits typed in Arabic, Persian, Hindi or wide letters are understood in amounts. Light and dark, by keyboard, and with less movement for who asks for it | [`locales/`](packages/ui/src/locales) |

**It looks out for you**

| | |
|---|---|
| **A friend’s name that leads somewhere new** | You saved `ada*site`, and today it gives another address. The wallet stops, shows the old one and the new one side by side, and tells you to ask Ada first: [`pay/payee.ts`](packages/ui/src/wallet/pay/payee.ts) |
| **Money that would be lost** | A contract that isn’t there, a coin’s own contract, or a guard can’t give money back. It’s refused before you approve: [`people/look.ts`](packages/core/src/people/look.ts) (`whatIs`) |
| **A secret in the wrong place** | Paste backup words or a secret key into search and they’re wiped at once, with a warning. They aren’t kept or sent anywhere: [`find/index.tsx`](packages/ui/src/wallet/find/index.tsx) |
| **A site that isn’t who it says** | WalletConnect tells where a page really is. If the name doesn’t match, you see both. One that’s on its list of thieves is turned away: [`api/src/sites`](apps/api/src/sites/index.ts) (`whoIs`) |
| **Crumbs from strangers** | Thieves send a tiny payment from an address that looks like your friend’s, and hope you copy it. Payments under a cent from somebody you never paid are counted and not listed: [`read/activity.ts`](packages/core/src/read/activity.ts) (`isTiny`) |
| **An address that looks like one you know** | Said before you pay, letter by letter: [`people/typed.ts`](packages/core/src/people/typed.ts) |
| **A file for the tax office** | A year of payments as a table. Text that starts like a formula is made plain text, so a coin’s name can’t run anything in a spreadsheet: [`read/activity.ts`](packages/core/src/read/activity.ts) (`asFile`) |
| **Your own Stellar server** | Type one in under Settings. It’s used for reading and sending. Whether a payment failed or an address is safe is still asked of the public ones, because a server that lies could make you pay twice: [`reach.ts`](packages/core/src/reach.ts) |
| **A collectible nobody asked for** | Kept apart, and its picture comes through our server, so its maker doesn’t learn who looked |
| **Seven places and six** | Stellar counts dollars to seven places and Circle to six. What can’t go across stays with you, and it’s taken off before you approve: [`across/circle.ts`](packages/core/src/across/circle.ts) (`whole`) |
| **Two kinds of USDC on Testnet** | Blend’s pool there has a dollar of its own. The wallet keeps the two apart |

</details>

<details>
<summary><b>Swap, lend and borrow</b>: one approval each, and we add no fee</summary>

| | What happens | Where |
|---|---|---|
| **Swap** | The price renews every 15 seconds. The guard gives everything back unless at least what you agreed to arrives, and you choose how far the price may move: 0.5, 1 or 3% | [`core/src/swap`](packages/core/src/swap) |
| **A coin you never had** | The same yes adds it and swaps into it. So does lending | [`swap/review.tsx`](packages/ui/src/wallet/swap/review.tsx) |
| **Lend and take out** | Into a pool on Blend v2.1. What you can lose is said before you press | [`core/src/earn`](packages/core/src/earn) |
| **Borrow** | Dollars, with XLM put down in the same approval. Our own rule asks for 1.5 times the loan, though the pool would allow less. A slider shows how far XLM may fall | [`earn/check.ts`](packages/core/src/earn/check.ts), [`earn/fall.tsx`](packages/ui/src/wallet/earn/fall.tsx) |
| **A loan that’s close to being sold** | Home says so while there’s time to stop it, and so does your phone | [`earn/loan.ts`](packages/ui/src/wallet/earn/loan.ts), [`api/src/messages`](apps/api/src/messages) |

**A loan, worked out.** [In the run](https://stellar.expert/explorer/testnet/tx/774daacb311efbf2d131f9c636be4b625d05d4741a6767024a740d00080c428a) 500 XLM were put down for 60 dollars. The pool counts XLM at 90% of its price, and dollars that are owed at 1 ÷ 0.95. Say XLM costs $0.40:

```text
put down   500 × 0.40 × 0.90   =  $180.00
owed        60 ÷ 0.95          =   $63.16
covered    180.00 ÷ 63.16      =   2.85 times
sold at    0.40 ÷ 2.85         =   $0.14 for one XLM
```

Blend allows a loan down to 1 time. We ask for 1.5, say it on Home below 1.25, and nobody can borrow here while the pool’s price is older than ten minutes or, on Mainnet, 3% away from the market’s: [`earn/check.ts`](packages/core/src/earn/check.ts).

**Before you swap,** three prices are held against each other: what a hundredth of the same swap would bring, what both coins cost on the market, and what Stellar’s own exchange would give. The worst one counts. Testnet’s coins have no market, so there it’s the first. At a loss of 3% the wallet says so, and from 10% on the big button is **Change the amount**: [`swap/check.ts`](packages/core/src/swap/check.ts).

</details>

<details>
<summary><b>Dollars from other networks, and back</b>: eight of them, through Circle</summary>

Ethereum, Base, Arbitrum, Polygon, Optimism, Avalanche, Arc and Solana. **Connect the wallet that has them:** MetaMask, Rabby, Phantom or any other in the same browser, or one on your phone by WalletConnect. The dollars arrive as USDC at your own Stellar address, and we pay the gas on Stellar’s side. It’s Circle’s own transfer, so no pool of anybody’s money stands in between.

Our server starts looking for a transfer before the other wallet is asked, so the page can be closed. If we disappear halfway, [anyone can finish it](https://docs.stillmine.xyz/check/late). The calls to the other networks are written by hand and held byte for byte against another tool, instead of adding two large libraries: [`core/src/across`](packages/core/src/across).

</details>

<details>
<summary><b>Other Stellar sites</b>: the address opens for about ten minutes and closes by itself</summary>

**Connect a Stellar dApp in two ways:** with its WalletConnect code, or through the extension, which sites that follow SEP-60 find by themselves. A site can’t ask for an ML-DSA signature yet. So the address opens for it: about ten minutes, with a key made for that one visit. The closing is signed **before** the opening, and both our server and your device hold it. While it’s open the wallet says “Not quantum-safe right now”.

| | |
|---|---|
| **What you see** | What leaves, what arrives and to whom, from Stellar’s own dry run and never from what the site says |
| **What’s refused** | Anything we can’t read, anything about the wallet’s protection, a permission that would go on afterwards, a message to sign. There’s no “sign anyway” |
| **Tried on** | Stellar’s own Laboratory, on 26 December 2026: [a payment](https://stellar.expert/explorer/testnet/tx/b9d4154723b4d52d40c5023c8ae6c2c557fea135161fd2d320239bea199bd1d4), [closed by itself](https://stellar.expert/explorer/testnet/tx/b5bc275f38860ae4561715d789f5e3b9033ffbde371cb916751abf6a85d5ea0b), [a contract call](https://stellar.expert/explorer/testnet/tx/f2f264ff47762c3a5780f7ebd88f8f6c5efb4591081acffa88a021acdafd0752), [closed again](https://stellar.expert/explorer/testnet/tx/17791198aad07f8fd254e4bc24d52f2608e5bf79f871dce6fe354715a9bf6885) |

[`core/src/sites`](packages/core/src/sites) · [`wallet/sites/`](packages/ui/src/wallet/sites) · [For people who build sites](https://docs.stillmine.xyz/how/for-sites)

</details>

<details>
<summary><b>Safety</b>: devices, backup words, renewals and leaving</summary>

| | What happens | Where |
|---|---|---|
| **Backup words** | 24 words that are a key of their own, and not a copy of your passkey. Asked about when the first money lands, not before | [`keys/words.ts`](packages/core/src/keys/words.ts) |
| **Shut out a device** | About half a minute later its key can do nothing any more, and it can’t read the next ways in | [`guard/src/lib.rs`](contracts/guard/src/lib.rs) (`keep_only`) |
| **Is anybody else in?** | Home says “Someone may still have a way in”, and one button shuts them out. Keys it can’t name stand under “Not yours?”, with **Cut off too** beside them | [`protection/stays.tsx`](packages/ui/src/wallet/protection/stays.tsx) |
| **Lock** | After a minute, a quarter of an hour, an hour or twelve, or right now. Every payment asks for your face or finger anyway | [`prefs/index.ts`](packages/core/src/prefs/index.ts) |
| **Private on the phone** | What the wallet knows stays out of the phone’s backups, and the list of open apps doesn’t show your money | [`modules/quiet`](apps/mobile/modules/quiet) |
| **Renewals** | Four, agreed to ahead. They carry an address for more than two years. Our server sends them, and anybody with a copy can | [Renewals](https://docs.stillmine.xyz/how/renewals) |
| **Leaving** | Everything goes back to an ordinary key. It works without us too: `pnpm leave` needs only the backup words, and asks only Stellar | [`tools/leave.ts`](packages/core/tools/leave.ts) |

</details>

<details>
<summary><b>Where it runs</b>: web, Chrome, iPhone and Android, from one set of screens</summary>

| | |
|---|---|
| **Web** | [`apps/web`](apps/web): the front page and the wallet |
| **Chrome** | [`apps/extension`](apps/extension): beside the page, in a small window or in a full tab. Click away in the middle of a payment, and it opens again where you were. Sites that follow SEP-60 find it by themselves |
| **iPhone and Android** | [`apps/mobile`](apps/mobile): no web page inside, and no second copy of the screens. A piece of our own reads the website’s components and CSS, and draws them with the phone’s own text, lists, buttons and movements: [`mobile/src/draw`](apps/mobile/src/draw). It adds tap to pay, the camera, and messages when money comes, a loan needs you or a site asks |
| **Our server** | [`apps/api`](apps/api): pays fees, carries approvals, sends renewals and closings. It keeps no key of yours |

</details>

### One set of screens on four surfaces

| | How |
|---|---|
| **The screens** | React components in [`packages/ui`](packages/ui). They don’t know where they run |
| **What only one place can do** | Passkeys, storage, the camera, sharing and tapping stand behind small interfaces. Each app brings its own: [`keys/passkey.ts`](packages/core/src/keys/passkey.ts) is one of them |
| **On a phone** | The compiler hands every `<div>` of the shared screens to a small renderer of ours ([`draw/jsx-runtime.ts`](apps/mobile/src/draw/jsx-runtime.ts)). It reads the website’s own CSS, worked out ahead of time, and makes the phone’s own views, text fields, lists, sheets and movements. There’s no web page inside the app |
| **In Chrome** | A site talks to a small script on its page, that one to the extension’s background, and only our own window can ask for your passkey. Sizes and shapes are checked before anything is written down, and only the page itself gets an answer, never a frame inside it: [`sites/hear.ts`](apps/extension/src/sites/hear.ts) |

A fix lands on all four. That’s why the wallet could be redrawn in two days.

## Numbers

### What it costs

**Gas is on us, and Stellar’s deposit too.** Stellar charges a fee for every transaction, and our server pays it: for making the wallet, for putting an old address in order, for the switch, and for every payment, swap, loan, new coin, device, backup and renewal after that. A wallet that holds dollars never has to buy XLM for gas. Stellar’s record says who paid. This is the swap from the run:

```bash
curl -s https://horizon-testnet.stellar.org/transactions/a7fb7940a2c87c3a2e7499b29b2e98c6c936da670e9a5613b4474f0cbdfa3a5e | grep -E '"fee_(account|charged)"'
```

```text
  "fee_account": "GASOY7PMMY33EXLNLYOYVFD3VK3SWKJ53ZF5YKMN57LZWFMV7SIWS46N",
  "fee_charged": "371862",
```

That account is ours, and the address that swapped is `GB7ZCLRUUZOLKIE56TKDWH3MX32ZDEKJ4IBYX7HM4E2VDTXZR3ZWVKTT`. The table under [Every feature](#every-feature-with-its-transaction) has the real fee of each step, and who paid it. **Mainnet uses the same code,** with an account of its own and a budget for each kind of action, so nobody can use up what pays for everybody: [`settings.ts`](apps/api/src/settings.ts).

What another wallet or site sends carries its own fee: a transaction that a dApp wrote, and the network that dollars leave from.

On Mainnet, storing something new costs more than on Testnet. So one of the contract tests works out what each step would cost there, with Mainnet’s own prices of 27 December 2026. Run it with `cargo test -p tests cost -- --nocapture`:

| Step | XLM on Mainnet |
|---|---|
| Make a guard | 0.065 |
| Protect an address with two coins | 0.746 |
| The first payment to somebody | 0.045 |
| Another payment to them | 0.002 |
| Storing the next way in, which every change does, with one key | 0.365 |
| Backup words, with one way in stored, or two | 0.537, or 0.764 |
| A change after four months, with two keys | 1.202 |
| Shut out a device, after four months | 0.975 |

Our server pays at most 2 XLM for one step, and 0.2 more for each coin that gets a permission in it.

**The number you see is the number you can use.** Stellar holds a deposit at every address, half an XLM for each thing the address keeps. We put it down, so it’s never counted in your balance:

| Stellar’s deposit, on us | XLM |
|---|---|
| The address itself | 1 |
| Four renewals and two ways in | 3 |
| Kept ready, so that a later change always fits | 1 |
| Each coin besides XLM. USDC comes with a new wallet | 0.5 |
| **A new wallet, all together** | **5.5** |

Bring an address that has 9,999.9388364 XLM, two other coins, an offer and two permissions, and it has 9,999.9388364 XLM to use afterwards. `pnpm prove:bring` does exactly that on Testnet, and stops if a single unit is missing. The code: [`keptXlm`](packages/core/src/send/check.ts) says what Stellar holds, and [`cover`](apps/api/src/wallets.ts) puts it down. A wallet can also be opened with its owner’s own XLM: `pnpm prove:deposit`.

A swap costs what Aquarius’s pools take, and the bridge what Circle takes. We add nothing.

### How long it takes

Measured on Testnet between 24 and 28 December 2026. Stellar closes a block about every 5 seconds, and nobody can be faster than that.

| | |
|---|---|
| Both keys and one signature | About 1 ms on a laptop |
| A new wallet, from the finger to Home | 19 to 21 s |
| An address that’s brought over, with two approvals | 29 s |
| A swap | 4.5 to 5.9 s |
| Lending | 6.8 s |
| Dollars in from Arc | about 16 s |
| Dollars out to Arc, Base or Solana | 12 to 23 s |
| The first request of another site, for which the address opens | about 20 s, then 2 to 3 s each |
| Leaving with the backup words, without our server | 45 s for the first part |

**The build fails when it gets heavier than this,** compressed: the wallet 200 kB, the front page 80 kB, the extension’s window 200 kB. [`scripts/size.mjs`](scripts/size.mjs)

### Limits

| | |
|---|---|
| Keys for one wallet | 10 |
| Coins in one wallet | 40 |
| An approval | 24 blocks, about 2 minutes |
| “Try again” with the same number | 30 minutes |
| A link that lets a device in | 15 minutes, once |
| Money by link | 1, 7 or 30 days, then it comes home |
| Money that an exchange wouldn’t take | Sent home after an hour, or as soon as you ask |
| An address open for another site | About 10 minutes |
| The highest fee of another site’s transaction | 5 XLM |
| A swap that would lose 3% | Warns. From 10% on the button is **Change the amount** |
| A loan | At least 1.5 times what’s borrowed is put down |
| The wallet locks itself | After 12 hours without use, or sooner if you choose. Every payment asks for the passkey anyway |
| New wallets, on Testnet | 20 a day for each visitor, 2,000 for everybody |
| Actions, on Testnet | 20 a minute and 500 a day for each wallet |
| Actions at the same moment, on Testnet | 50 in each block |

All of them have a name and one place: [`core/src/config`](packages/core/src/config/index.ts) and [`api/src/settings.ts`](apps/api/src/settings.ts).

## How Stillmine meets the hackathon

| The event’s words | How Stillmine meets them | Check it |
|---|---|---|
| **Working product** (30): “Does it build, run and do what your README says?” | One command starts it, one command checks it from a fresh clone, and every feature has its transaction | [Quick start](#quick-start), [the 28 steps on Stellar](#every-feature-with-its-transaction) |
| **Innovation** (25): “Is this new for Stellar, or a real twist on a known idea?” | ML-DSA on a normal `G…` address, which keeps its number | [`guard/src/lib.rs`](contracts/guard/src/lib.rs), [an address with its key at 0](#check-it-yourself) |
| **Market fit** (25): “Who is it for, and would they actually use it?” | Everybody who’s paid at a Stellar address. They keep the one every customer has, and change who can spend from it without changing a single invoice. It’s a whole wallet, so they need no second app | [Everything Stillmine does](#everything-stillmine-does) |
| **Code quality** (20): “Would another developer trust it and build on it?” | A guard small enough to read in one sitting, one core under four surfaces, 912 tests and 29 more on the contracts, and the same checks on every push | [Code map](#code-map), [`ci.yml`](.github/workflows/ci.yml) |
| “Something that runs on Stellar… Include your contract IDs or a few transaction hashes” | Two contracts of ours, and every action a transaction | [Proof](#proof) |
| “If something is unfinished or mocked, say so.” | Every payment here really moved on Testnet. [What a program pressed and what a hand did](#how-each-part-was-tried) is one table | [How each part was tried](#how-each-part-was-tried), [what’s next](#whats-next) |

Three of [the event’s own ideas](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/ideas) are inside:

| The event’s idea | In Stillmine |
|---|---|
| “**Quantum-safe account.** A smart account that verifies ML-DSA signatures, new in Protocol 30.” | The guard. And the account it protects is the ordinary one people already have |
| “**Deposit from any chain.** Add a Circle CCTP flow to an app so a user can arrive with USDC from another chain and land on Stellar in one step.” | Bridge: connect MetaMask or another wallet, bring USDC in from eight networks, and send it back out |
| “**No seed phrase, no fees.** Passkey sign-up with a smart account and sponsored transactions, wired into an app people already use.” | Make my wallet: a face or finger, about 20 seconds, no words, and gas is on us |

## Proof

**Contracts on Testnet**

| | |
|---|---|
| Factory | [`CDRPE2OIJZAB3UF5OUKFOVA3YE73WJGTZVIUE63H6KDWZ2KAYYZY7XU3`](https://stellar.expert/explorer/testnet/contract/CDRPE2OIJZAB3UF5OUKFOVA3YE73WJGTZVIUE63H6KDWZ2KAYYZY7XU3) |
| Factory’s code, SHA-256 | `a23d3572cf57c30d428999eb9784a11623d5915f4d4c8b0da6c079f5ec61e235` |
| Every guard’s code, SHA-256 | `7351df8f99b4b1bbf6335078767a3a17d3ab552e05bef38b1703e4926a32494e` |
| The guard of `GB7Z…VKTT` | [`CBU2GYGQSI4V4IJPO5XC7WSB6LFBUPCICO54XPRJTYEKLRBVMILDDKVO`](https://stellar.expert/explorer/testnet/contract/CBU2GYGQSI4V4IJPO5XC7WSB6LFBUPCICO54XPRJTYEKLRBVMILDDKVO) |

GitHub builds both from this code on every push, and stops if a fingerprint is different from the one the wallet insists on. Then it runs `check.mjs`, which asks Stellar. [Compare them yourself](https://docs.stillmine.xyz/check/contracts#compare-it-yourself).

**Tests:** 29 for the contracts, and 912 for the rest: core 490, server 301, the screens 88, extension 19, phone app 14. [GitHub](.github/workflows/ci.yml) has them all as its checks, with the linter, types, builds, size limits and a search for secrets. The screens are pressed the way a person presses them: an amount typed in, a slide that stops halfway, a passkey that’s cancelled, a server that doesn’t answer. `pnpm coverage` shows, line by line, what the tests reach.

**Proofs** make real transactions on Testnet and stop at the first thing that isn’t true. The first one, `pnpm prove` in `packages/core`, ends like this:

```text
 32s T1  old key off, 0.00008 XLM 43d7a457…
 37s T1  paid from the same address, 0.1217107 XLM eb378525…
 41s T1  refused: same number (1), old number (11), a stranger's key (HostError: Error(Auth, InvalidAction))
 42s T1  the real old key is refused: tx_bad_auth
 42s T1  backup words alone can open the wallet for a change
101s T1  PASSED
101s T5  PASSED
101s T6  PASSED
101s T9  PASSED
```

| In `packages/core` | What it proves |
|---|---|
| `pnpm prove` | The same address pays with the new key, and its old key is refused. A device that dies halfway, a key that’s shut out, and a renewal that needs nobody |
| `pnpm prove:life` | One address’s whole life in 28 steps, from its ordinary key to other sites and other networks, with a second wallet that leaves at the end. It writes what it did into `proof/testnet.json`. `node proof/all.mjs --life` does the same and leaves the published list as it is. The dollars home from Arc take [Foundry’s](https://getfoundry.sh) `cast` |
| `pnpm prove:crash` | Our server is killed at the worst moments. Two payments arrive, never three |
| `pnpm prove:change` | 24 changes of keys and coins, most of them interrupted or attacked on the way |
| `pnpm prove:thief` | What a stranger without a key can try |
| `pnpm prove:link`, `:memo`, `:deposit` | Money by link with races and thieves, an exchange with everything going wrong on purpose, and a wallet opened with its owner’s own XLM |
| `pnpm prove:swap`, `:earn`, `:across`, `:solana` | Swaps, loans, and dollars to and from other networks. The Solana one runs a Solana on your own computer |
| `pnpm prove:sites`, `:collect`, `:read` | An address that closes again whatever a site does, a collectible’s whole way, and a history of a thousand payments with none missing and none twice |
| `pnpm prove:bring`, `:wallet`, `:server` | Bringing an address that has a loan, an offer and an owner who changes their mind. Losing everything and coming back with the words. A wallet from start to end through our server |
| `pnpm prove:leave` | Leaving with nothing but backup words, stopped and killed on the way |

`prove:thief` and `prove:change` need `stellar contract build` in `contracts/liar` first. `prove:server` and `prove:bring` need `pnpm dev:api` running, and `prove:across` needs [Foundry’s](https://getfoundry.sh) `cast`.

### How each part was tried

Every payment in this file moved on Stellar’s Testnet. What pressed the button differs:

| | By a program, on Testnet | By hand, in the running app |
|---|---|---|
| Making a wallet, paying, being paid | Yes | Web, extension, iPhone app, Android app |
| Bringing an address over | Yes | Web, with a stand-in for the other wallet. Extension, with the words typed in |
| Swap | Yes | Web, iPhone app |
| Lend and borrow | Yes | Web |
| Links, exchanges, coins, collectibles | Yes | Web and extension |
| Devices, backup words, leaving | Yes | Web, with two browsers. A computer that joined from the iPhone app |
| Another Stellar site | Yes | Stellar’s Laboratory, connected and paid from |
| Dollars to and from Arc | Yes | Web |
| Dollars out to Base and Solana | Yes | Solana on the web, with the page closed halfway |
| Dollars in from Solana | On a Solana of our own, up to Circle’s part | The same, with a stand-in wallet |
| Tap to pay, iPhone to iPhone | | iPhone app to iPhone app, [on Stellar](https://stellar.expert/explorer/testnet/tx/db57ac271649bd9cfc955ee3bedcbe44e7f06a8f8b086846609b73214f67abfa) |
| Renewals | Yes, with the 160 days shortened | |

## How to run

You need [Node.js](https://nodejs.org) 24.8 or newer and [pnpm](https://pnpm.io) 11.

```bash
git clone https://github.com/Blockchain-Oracle/stillmine && cd stillmine && pnpm install
```

**One command starts it,** the server and the website:

```bash
pnpm start
```

Open `http://localhost:5180/app` in a browser with passkeys. There’s nothing to set up: the first time, the server makes itself a key for Testnet and gets free coins for it. That takes about ten seconds, and then it prints `"at":"ready"`.

**Nothing in it is mocked.** The wallet you start is the real one, on Stellar’s Testnet, and everything it says it did is on the public record. The same steps, short and for a coding agent, are in [`AGENTS.md`](AGENTS.md).

| Also | |
|---|---|
| `pnpm check` | Linter, types, tests, builds, size limits, search for secrets |
| `cd contracts && stellar contract build && cargo test -p tests` | The contracts’ own tests. Needs Rust and [Stellar’s command-line tool](https://developers.stellar.org/docs/tools/cli) |
| `pnpm dev:extension` | Chrome with the extension in it |
| `pnpm dev:docs` | The docs |
| The phone app | `cd apps/mobile`, then `pnpm android` or `pnpm ios`. Needs Android Studio or Xcode. Or [take the built one](https://github.com/Blockchain-Oracle/stillmine/releases/latest) |

**Environment variables,** all optional. They go in `apps/api/.env`, and [`.env.example`](apps/api/.env.example) has them ready to copy:

| Name | What it turns on |
|---|---|
| `WALLETCONNECT_PROJECT_ID` | Connecting a wallet on a phone, and other Stellar sites. Needs a free project at [WalletConnect](https://dashboard.walletconnect.com) |
| `TESTNET_SECRET` | The server’s own key for Testnet. Made for you if it’s missing |
| `ORIGINS`, `SITE` | The website’s address, when it isn’t `http://localhost:5180` |
| `BOUNTY` | The bounty: when it opens, its address and the key it gives away, as `{"opens":"…","address":"G…","key":"S…"}`. The key stays on the server until that minute, and is never in the code |
| `APPLE_KEY`, `APPLE_KEY_ID`, `APPLE_TEAM`, `GOOGLE_KEY` | Messages to phones while the app is closed. Needs accounts at Apple and Firebase. The Android app also needs Firebase’s own file when it’s built, in `GOOGLE_SERVICES` |

### Run the whole thing yourself

Three containers, and none needs an account anywhere:

| | Build | Port | Keep |
|---|---|---|---|
| Server | `docker build -f deploy/api.Dockerfile .` | 8787 | A disk on `/data`. Everything it promised to send is written there first |
| Website and wallet | `docker build -f deploy/web.Dockerfile .` | 8080 | |
| Docs | `docker build -f deploy/docs.Dockerfile .` | 8080 | |

- Give the server a key with some XLM in `TESTNET_SECRET`, and your website’s address in `ORIGINS`. It tells how it is on `/health`, and says there when its XLM is running low.
- **Only one server for one key.** Two would use the same numbers.
- GitHub builds all three on every push, starts them and asks each one something: [`ci.yml`](.github/workflows/ci.yml).
- A passkey belongs to one website’s address. A wallet that was made at yours opens at yours.

## Let your site find Stillmine

A Stellar site needs nothing from us. The extension announces itself by [SEP-60](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0060.md) and answers the calls of [SEP-43](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0043.md):

```js
let stillmine
addEventListener('sep0060:announceProvider', ({ detail }) => {
  if (detail.info.rdns === 'xyz.stillmine') stillmine = detail.provider
})
dispatchEvent(new Event('sep0060:requestProvider'))

// Later, after somebody has pressed Connect:
const { address, error } = await stillmine.getAddress()
```

**A whole payment,** from the address to Stellar’s answer. Only the two lines with `stillmine` have anything to do with us:

```js
import { Asset, BASE_FEE, Networks, Operation, rpc, TransactionBuilder } from '@stellar/stellar-sdk'
const server = new rpc.Server('https://soroban-testnet.stellar.org')

async function pay(to, amount) {
  const { address, error: noAddress } = await stillmine.getAddress()
  if (noAddress) return noAddress.message

  const account = await server.getAccount(address)
  const paper = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.payment({ destination: to, asset: Asset.native(), amount }))
    .setTimeout(300)
    .build()

  const { signedTxXdr, error } = await stillmine.signTransaction(paper.toXDR(), {
    networkPassphrase: Networks.TESTNET,
    address,
  })
  if (error) return error.message

  // Send what came back, not what you made: the address was opened for you, so its number has moved on.
  const signed = TransactionBuilder.fromXDR(signedTxXdr, Networks.TESTNET)
  const { hash } = await server.sendTransaction(signed)
  const { status } = await server.pollTransaction(hash)
  return `${status} ${hash}`
}
```

| You ask for | What happens |
|---|---|
| `getAddress` | A window the first time. After a yes it answers at once |
| `getNetwork` | Answers at once, to a site that’s connected |
| `signTransaction` | A window each time, with what really moves. With `submit: true` we send it, and answer when Stellar has it |
| `signMessage`, `signAuthEntry` | Always refused. We couldn’t show anybody what they do |

Errors come back and are never thrown: `-1` something went wrong here, `-2` Stellar refused it, `-3` we don’t do that, `-4` the person said no. On a phone or without the extension it’s WalletConnect, with `stellar_signXDR` and `stellar_signAndSubmitXDR`. [What’s different about the signature you get back](https://docs.stillmine.xyz/how/for-sites).

## Code map

```text
contracts/                The guard and the factory, in Rust
  guard/                  Checks ML-DSA signatures and moves the owner’s coins
  factory/                Makes one guard per wallet. No owner, can’t be changed
  tests/                  29 tests against the compiled code
  common/                 What both of them share
  collection/ liar/       A test collectible, and a hostile coin for the proofs
packages/
  core/                   Everything that isn’t a screen
    src/keys/             Passkey → keys
    src/change/           The switch, and every later change
    src/flow/             One engine for every payment, with its states and times
    src/send/ swap/ earn/ across/ sites/
    prove/                Proofs that make real transactions
    tools/leave.ts        Leaving without us
  ui/                     The screens, shared by all four surfaces
  tokens/                 Colours, type and spacing, made once
apps/
  web/                    The website and its front page
  extension/              Chrome: small window, side panel, tab
  mobile/                 iPhone and Android
  api/                    Our server
  docs/                   docs.stillmine.xyz
proof/                    One address’s life, and the program that checks it
deploy/                   How each one is packed for a server
scripts/                  Size limits, the search for secrets, credits
LICENSES/                 The one licence that isn’t MIT’s kind
```

**Read these first:** [`contracts/guard/src/lib.rs`](contracts/guard/src/lib.rs) · [`contracts/tests/src/refuses.rs`](contracts/tests/src/refuses.rs) · [`packages/core/src/chain/change.ts`](packages/core/src/chain/change.ts) · [`packages/core/src/keys/derive.ts`](packages/core/src/keys/derive.ts) · [`packages/core/src/flow/engine.ts`](packages/core/src/flow/engine.ts) · [`apps/api/src/carry/allowed.ts`](apps/api/src/carry/allowed.ts)

## Decisions, and why

| We decided | Because |
|---|---|
| **A small guard of our own** and not a ready-made account library | The published one can’t check ML-DSA yet. And one that’s this small can be read in one sitting |
| **The old key is never switched back on,** not even for a second | Whoever has it would get that second. A one-time key does the job |
| **The guard keeps a key’s name and not the key** | An ML-DSA key is 1,952 bytes, and storing it would be most of what a wallet costs |
| **`keep_only` says who stays,** and not who goes | A thief who adds one more key in the same moment loses that one too |
| **24 backup words,** not 12 | 12 words carry half the strength, and this is a quantum-safe wallet |
| **Backup words are a key of their own** | They can be switched off without touching the passkey, and they work where no passkey does |
| **No field for words on the website** | Then every page that asks for them is a fake. Only the extension, the phone app and `pnpm leave` take them |
| **“Arrived” only after Stellar says so** | Showing it early feels faster, and is a lie when it goes wrong |
| **Our server sends, and the device checks without it** | One trip is faster from a phone, and nobody has to believe us |
| **No “sign anyway”** | What we can’t read, nobody can agree to |
| **SQLite on one disk** | One server, one writer. Writing an action down takes less than a millisecond, so saving before sending costs nobody any time |
| **Bridge calls written by hand,** held byte for byte against another tool | Two large libraries fewer inside a wallet |
| **One set of screens for web, extension and phone** | A fix lands everywhere. The phone draws them with its own parts, without a web page inside |
| **We say “on a public warning list”,** never “scanned” | That’s what we do: a dry run, an explanation and a public list |

### What’s inside a build

A wallet is only as safe as what’s built into it, so:

- **Every library’s version is at least two weeks old,** and exact, so a poisoned release has been found before it gets here. The one exception is a security fix, with its reason beside it. Install scripts are off, except for one on a list: [`pnpm-workspace.yaml`](pnpm-workspace.yaml).
- **GitHub’s steps are pinned by their hash,** and every push searches for secrets: [`ci.yml`](.github/workflows/ci.yml).
- **The page may only talk to servers on one list,** and the browser enforces it. The list is in [`core/src/config`](packages/core/src/config), and [`vite.config.ts`](apps/web/vite.config.ts) makes the page’s rule from it.
- **GitHub builds the contracts itself,** and stops if their fingerprints aren’t the ones the wallet insists on. Then it asks Stellar which code runs there, and stops if that’s another one.
- **The Android app is signed with our own key,** and GitHub makes it from this code.
- **Every download can be traced.** The line under each file on [the Release](https://github.com/Blockchain-Oracle/stillmine/releases/latest) names the commit it was made from, and GitHub shows its SHA-256 beside it: [`release.sh`](scripts/release.sh).

### How it was built

New code from the first line, in this repository, with every step in [the history](https://github.com/Blockchain-Oracle/stillmine/commits/main):

| | What was finished |
|---|---|
| **24 December 2026** | The guard, the factory and the tests that try to break them. A locked wallet proven on Testnet. The server that carries payments and tells the truth when it dies. Bringing in an old address while a thief tries its real key. Backup words, devices, renewals and leaving |
| **25 December** | Six languages. Connecting the wallet you have, in the browser or on a phone, without typing a word. Home, Pay, Get paid, Activity, People, coins and collectibles |
| **26 December** | Money by link. Swap. Lend and borrow. Dollars from other networks and back, Solana too. Other Stellar sites. The extension. The docs |
| **27 December** | The phone app for iPhone and Android. Mainnet’s own costs worked out for every step. Limits, so that one visitor can’t bring the server down. One search for everything. The first pages of the new design |
| **28 December** | The rest of the design. Tap to pay. Blend v2.1. GitHub makes all the apps, and compares the contracts with the ones on Stellar. One address lives its whole life on Testnet, and a program checks it |

## What’s next

- **Mainnet,** after an outside review of the contracts. What each step costs there is [worked out](#what-it-costs), and the pool, the exchange and Circle’s contracts for it are already [in the code](packages/core/src/config/index.ts).
- **The stores:** the App Store, Google Play and the Chrome Web Store. Until then [every app is here](https://github.com/Blockchain-Oracle/stillmine/releases/latest).
- **Tap to pay, from hand to hand.** NFC and Apple’s Nearby Interaction are in the phone apps, [a payment from one app to the other](#tap-to-pay) is on Stellar, and two phones in two hands come next.
- **A first transfer on five more networks.** Dollars have crossed both ways with Arc, and out to Base and Solana. Ethereum, Arbitrum, Polygon, Optimism and Avalanche use the same code.
- **Stellar’s own quantum-safe keys,** when they come. Your address takes one the way it takes every change today, and stays where it is.

## Questions people ask

**Is there a quantum computer that can do this?** No. Nobody has one today, and nobody knows the year. But an address you use now will still be public then. The time to change the key is before.

**Why not wait for Stellar’s own?** You can. It’s planned for early 2027. Until then the address stays as it is, and you’d still need a wallet that uses it.

**And when it arrives?** Your address can take a new kind of key the way it takes every change today: through one of its ways in. The address doesn’t move, and nobody who pays you notices.

**Can you take my money?** No. The only function that moves it wants a signature from your key, and Stellar checks that. We don’t have the key, there’s no admin, and we can’t change your guard’s code.

**Can the old key ever come back?** No. Only your quantum-safe key can change who signs for the address, and Stillmine never gives the old one its weight back, not even when you leave. Nothing in Stillmine closes the address either.

**Can exchanges and friends still pay me?** Yes. It’s the same address, and they see no difference.

**What if I lose my phone?** If your passkey is in your Apple or Google account, it’s on your next phone too. If not: another device, or your 24 words in the extension or the phone app. Then press **I lost a device**.

**What if I lose everything?** Then nobody can open it, and that includes us. That’s why the wallet asks for backup words when the first money lands.

**Is a passkey quantum-safe?** Its own signature isn’t, so we don’t use it. We use the secret behind it, 32 bytes that no public key belongs to.

**Does my old wallet still work?** It can look, and it can’t pay. On Mainnet the same words still open the same address there. A switch is for one network at a time.

**Can I leave?** Yes, inside the wallet, or with `pnpm leave` and your words if we’re gone. The address then has an ordinary key again.

**What does it cost me?** Nothing for gas. It’s on us, for every payment, swap and loan. Stellar’s deposit is on us too, so the balance you see is all yours to use.

**How can you pay for everybody?** On Mainnet a payment costs us about 0.002 XLM, so a thousand of them cost 2. Making a wallet is the real cost, about 0.8 XLM, once. That’s why [each kind of action has its own budget](#what-our-server-may-do).

**Which networks do dollars come from?** Ethereum, Base, Arbitrum, Polygon, Optimism, Avalanche, Arc and Solana, and they go back out to all of them.

## Licence

[MIT](LICENSE). Every library inside, with its licence: [`credits.txt`](apps/web/public/credits.txt).

Connecting a wallet on a phone uses WalletConnect, under [its own licence](LICENSES/walletconnect.md). Portions © 2025 Reown, Inc. All Rights Reserved.
