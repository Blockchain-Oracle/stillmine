<p align="center">
  <a href="https://stillmine.xyz"><img src=".github/assets/banner.jpg" alt="Stillmine: no other Stellar wallet does this. Quantum-safe. Gas is on us. Always." width="100%"></a>
</p>

<h1 align="center">Stillmine</h1>

<p align="center">
  <b>No other Stellar wallet does this.</b><br>
  Trade perps up to 10×, bet on where Bitcoin is in five minutes, and copy a trade you like.<br>
  All on the Stellar address you already have, now quantum-safe.<br>
  <b>Gas is on us. Always.</b>
</p>

<p align="center">
  <a href="#on-mainnet"><img src=".github/assets/stellar.svg" alt="" width="18" height="18" align="top"></a> <b><a href="#on-mainnet">Live on Stellar Mainnet</a></b> · <b><a href="https://stillmine.xyz/bounty">$500 bounty: hack our wallet, keep the money</a></b>
</p>

<p align="center">
  <b><a href="https://wallet.stillmine.xyz">Open the wallet</a> · <a href="https://github.com/Blockchain-Oracle/stillmine/releases/latest">Android, iPhone, Chrome</a> · <a href="https://docs.stillmine.xyz">Docs</a> · <a href="#quick-start">Quick start</a> · <a href="#check-it-yourself">Check it yourself</a> · <a href="#every-feature-with-its-transaction">Every feature</a> · <a href="https://x.com/StillmineWallet">X</a></b>
</p>

<p align="center">
  <a href="https://stillmine.xyz/demo"><img src=".github/assets/video.webp" alt="Watch Stillmine in one minute: perps up to 10×, prediction markets and copying a trade, in one Stellar wallet" width="720"></a><br>
  <a href="https://stillmine.xyz/demo">Demo</a> · <a href="https://youtu.be/7dgOCnrXOuU">YouTube</a>
</p>

**Stellar wallets send, swap and earn.** To go long, bet on a price or follow a trader, you leave the wallet for a website. And to be safe from a quantum computer, you leave your address. With Stillmine you leave neither.

**What we found in no other Stellar wallet:**

| | | On Stellar | In the code |
|---|---|---|---|
| **Long or short, up to 10×** | On Mainnet on Lumens, from $1. On Testnet on 14 coins, also with a stop that follows the price. Always with a stop loss, a take profit, and the price where it ends in sight from the start | On Mainnet: [$10 of Lumens with $1](https://stellar.expert/explorer/public/tx/f67c80a3851d0c50a9ecd0715570443221cc8157e2e38781d2d265bd92280ba5), [filled](https://stellar.expert/explorer/public/tx/98ecb6a2b7f51532d5a8338ea279b51b6ec735c87d4021b44553420eee8e807d), [closed](https://stellar.expert/explorer/public/tx/12318808dbe97131966711f4ea43d3958ac75da58bba4433144e95c7adf72cfc), [and the money back](https://stellar.expert/explorer/public/tx/5748b29ff31ef3ec6bd9f4b63460f27a427dc2a950f032f97f1f5d7a97602736). On Testnet: [$100 of Bitcoin with 20 USDC](https://stellar.expert/explorer/testnet/tx/1b39d2a2c6b83bbd83241f22267a3ea4f7dad410b6350055653ded0565a06194), [closed again](https://stellar.expert/explorer/testnet/tx/c6b0af488e1861d4a76c2681147170616d7ef062df61e19ca06af5edf743e9d1) | [`trade/zenex.ts`](packages/core/src/trade/zenex.ts), [`trade/noether.ts`](packages/core/src/trade/noether.ts) |
| **Bet on where a price goes** | Bitcoin, Ether, Solana, XRP or Lumens, up or down, in five minutes to a day. Everybody’s dollars go into one contract that nobody owns | On Mainnet: [1 USDC on up](https://stellar.expert/explorer/public/tx/d99f1a644f98683cdf39f237b2e9c4cacd86a034210ef1231cae46550e6d4171), [1 on down](https://stellar.expert/explorer/public/tx/eabfd54004d8593d5418e231d52f5e59b2a9e5bbd02a36499a146a9917e27795), and [the contract pays whoever was right](https://stellar.expert/explorer/public/tx/72a1da8dbbaa62c403cf2ffe5649a8093c69ecc00420280e5e75fa678fb4a124). On Testnet: [5 on up](https://stellar.expert/explorer/testnet/tx/197dec8b59a88d0259b50cf9b2fb435347d256a12d544b316b2c382ec16f757d), [5 on down](https://stellar.expert/explorer/testnet/tx/92fd6676003bf8a8a391085ac6404a89537e24e9600fa730a111df131b710fa8), [paid](https://stellar.expert/explorer/testnet/tx/2d3eef4b7bd69c55493e691531c7aba2a0edac511d20752356cd0e1e0edc5721) | [`contracts/rounds`](contracts/rounds/src/lib.rs) |
| **See what people trade, and copy it** | What’s bought and sold right now, what each person really won and lost, and one slide to copy one trade | Every result is [worked out from Stellar’s public record](#where-a-traders-results-come-from), so nobody can invent one | [`market/results.ts`](packages/core/src/market/results.ts), [`social/copy.tsx`](packages/ui/src/wallet/social/copy.tsx) |
| **Quantum-safe, on the address you already have** | Your old key is switched off and an ML-DSA-65 key takes over. Everybody pays you where they always did | On Mainnet: [the old key switches itself off](https://stellar.expert/explorer/public/tx/d9b0b278f91079b58627c9f2979860782570b129e5a5838330dd439a37d77537), [the new one pays](https://stellar.expert/explorer/public/tx/017307bc7312adf4fa3a926097630c993da6bfa42ce407051dcca27202ac0a61). On Testnet: [off](https://stellar.expert/explorer/testnet/tx/194574dcb3dbb1df0febb1c03b299aaa9a622f1d029b3db1c56246ffefec5815), [and it pays](https://stellar.expert/explorer/testnet/tx/3bf48d6da746810570ab70bfbfe7d9e64c00bc44c05e216c8ca6cf8bead8a2d7) | [`contracts/guard`](contracts/guard/src/lib.rs) |

<sub>Looked up on 31 December 2026, on the wallets’ own pages. Other quantum-safe wallets exist on Stellar, and they give you a new address.</sub>

**Watch one address change its key and carry on,** on 31 December 2026:

| UTC | |
|---|---|
| 10:29:02 | [Its old key switches itself off](https://stellar.expert/explorer/testnet/tx/194574dcb3dbb1df0febb1c03b299aaa9a622f1d029b3db1c56246ffefec5815) |
| | The old key tries to pay again. Stellar answers `tx_bad_auth` |
| 10:29:17 | [The same address pays 20 USDC with its quantum-safe key](https://stellar.expert/explorer/testnet/tx/3bf48d6da746810570ab70bfbfe7d9e64c00bc44c05e216c8ca6cf8bead8a2d7) |
| 10:29:42 | [Somebody pays it 35 USDC, at the address they always had](https://stellar.expert/explorer/testnet/tx/bddbb0157f66e39463c8375b5a7fead290bcc98b6acd46e9dd7a79411e53b1a9) |

**Same address, 40 seconds, money both ways.** What changed is who can spend from it: the ordinary key went to weight 0, and from then on a small contract, your guard, moves the money, only after it has checked an ML-DSA-65 signature. A few minutes later the same address [bought Bitcoin](https://stellar.expert/explorer/testnet/tx/d64cf221e067e6b93301738ce45748cf9d6b4b801d1115b6b88e728100c3bd6a), [bet on where it goes next](https://stellar.expert/explorer/testnet/tx/197dec8b59a88d0259b50cf9b2fb435347d256a12d544b316b2c382ec16f757d), [went long](https://stellar.expert/explorer/testnet/tx/1b39d2a2c6b83bbd83241f22267a3ea4f7dad410b6350055653ded0565a06194) and [lent dollars](https://stellar.expert/explorer/testnet/tx/5117f93e2425694c67bba583372b9b3e9567310fc77b9187001c07a427625f99). All 35 steps are [below, each with its transaction](#every-feature-with-its-transaction).

**And all of it on Mainnet.** On 1 January 2027 another address [switched its old key off](https://stellar.expert/explorer/public/tx/d9b0b278f91079b58627c9f2979860782570b129e5a5838330dd439a37d77537), [went long on $10 of Lumens with $1](https://stellar.expert/explorer/public/tx/f67c80a3851d0c50a9ecd0715570443221cc8157e2e38781d2d265bd92280ba5), [short on $20 with $10 and a loan](https://stellar.expert/explorer/public/tx/9dd2e4c50da7900aa3c7b219bc1a5ec047222e80dd9c11e08886497384b16ea6), [lent](https://stellar.expert/explorer/public/tx/74c76b5a5e960dbe818439561dd0c82d1253a1062be29966b53efe1547297269), [borrowed](https://stellar.expert/explorer/public/tx/17b70156e042f90642e41812637cb2ff22b78a2593a81ff397b382f542d51f33), [swapped](https://stellar.expert/explorer/public/tx/8b7978782e41b57b686ad2e12bca2e4664c29fa63fcff9c61afb2b0476c75119), [paid](https://stellar.expert/explorer/public/tx/017307bc7312adf4fa3a926097630c993da6bfa42ce407051dcca27202ac0a61), [sent a link](https://stellar.expert/explorer/public/tx/5814f2fc547a69561b02a49f1aebe1914a58f003a1eafc0fa0b2b190265dd5b8) and [bet on Bitcoin](https://stellar.expert/explorer/public/tx/d99f1a644f98683cdf39f237b2e9c4cacd86a034210ef1231cae46550e6d4171). [Every one of its 42 transactions](#on-mainnet), and who said yes to it.

**And everything you’re used to, so nobody needs a second app:**

| | |
|---|---|
| **Pay** | A person, a name, a link, an exchange, or a phone held against yours. Free for whoever pays |
| **The market** | Every coin on Stellar with its real price, its graph, who holds it and who made it. Buy or sell on the same page |
| **Swap** | One coin for another on Aquarius. If less arrives than you agreed to, everything comes back |
| **Earn and borrow** | Every place to earn beside the others: what a year brings, and who can change its rules. Or borrow dollars against XLM without selling it |
| **From anywhere** | Connect MetaMask, Rabby, Phantom or another wallet, and bring USDC in from eight other networks. Send it back out the same way |
| **Stellar dApps and collectibles** | Connect to sites, see what each request really does, and sign with the same address. Your pieces are there too |

Your face or finger approves each step, and **gas is on us:** Stellar charges a fee for every payment, swap and trade, and our server pays it. It’s one wallet on the web, in Chrome, on iPhone and on Android, and it speaks six languages: English, Spanish, Portuguese, French, Indonesian and Arabic.

Built for **Stellar Hacks: Full Orbit**, from the first line on 24 December 2026. Our five contracts are on **Stellar’s Mainnet** since 31 December 2026: [each transaction](#on-mainnet). A new wallet starts on Testnet, where coins are free, and one switch in it opens Mainnet.

## Quick start

You need [Node.js](https://nodejs.org) 24.8 or newer. No account anywhere, no key, nothing to set up.

**For a person.** This starts the whole wallet on your computer, its server too. It takes [pnpm](https://pnpm.io) 11:

```bash
git clone https://github.com/Blockchain-Oracle/stillmine && cd stillmine && pnpm install && pnpm start
```

Open `http://localhost:5180/app` and press **Make my wallet**, then **Check my passkey**. Two touches, about 20 seconds, and you have a quantum-safe Stellar address. Press **Add money**, then **Get**: 10,000 free Testnet XLM, a few seconds later. Pay somebody. Press the plus, then **Up or Down**, and put $5 on Bitcoin. The round ends 10 to 15 minutes later and pays by itself, also when you’ve closed the wallet. Then open **Safety**, **The old Stellar key**, **See for yourself**: that’s Stellar’s own record, with the ordinary key at 0.

**For an agent, or anybody with a terminal.** One command clones it, checks every transaction this page links to, runs the tests, builds the contracts again and makes a brand-new address pay:

```bash
git clone https://github.com/Blockchain-Oracle/stillmine && cd stillmine && node proof/all.mjs
```

```text
✓ 2  the libraries    4s  exactly the ones in the lockfile
✓ 1  the record       5s  65 of 65 on Testnet as the README says, 27 of 27 signatures real
   51 of 51 on Mainnet as the README says, 22 of 22 signatures real
✓ 3  the tests       27s  1117 passed, 0 failed
✓ 5  a new address   38s  its new key paid, and its ordinary key got tx_bad_auth
   https://stellar.expert/explorer/testnet/tx/58a2b6347bed5e7a50da5f04494d86d4d443fe3a53e754018b90b9e925a17691
✓ 4  the contracts   39s  the same code as on Stellar (guard cca99051…, factory a23d3572…, rounds c16d3751…, margin 0a33f50b…, pockets db0fe0a4…), and 80 tests passed

Everything holds. 1.2 minutes.
```

| | What it proves | Alone |
|---|---|---|
| **1** | 65 transactions on Stellar were approved by the key we say. Every ML-DSA-65 signature is verified on your computer, and turned down once a single bit is changed. What moved, whose coins they were, every fee and who paid it are compared too | `node proof/all.mjs 1`, a few seconds, installs nothing |
| **2, 3** | The wallet, the server, the extension and the phone app do what their tests ask | `node proof/all.mjs 3` |
| **4** | The contracts in this repository build to the same bytes that run on Stellar, by SHA-256, and they refuse what they should | `node proof/all.mjs 4`, takes Rust and [Stellar’s tool](https://developers.stellar.org/docs/tools/cli) |
| **5** | It isn’t a recording: a brand-new address is made now, pays with its quantum-safe key, and Stellar turns its ordinary key down | `node proof/all.mjs 5` |

It ends with exit code 0 when everything holds, 1 when something doesn’t, and 2 when a tool for one part is missing. [`proof/all.mjs`](proof/all.mjs) has no libraries, so you can read it first.

**The seven files to read first:** the guard, [`contracts/guard/src/lib.rs`](contracts/guard/src/lib.rs) · Up or Down, [`contracts/rounds/src/lib.rs`](contracts/rounds/src/lib.rs) · how a trader’s results are worked out, [`market/results.ts`](packages/core/src/market/results.ts) · what our server may carry, [`carry/allowed.ts`](apps/api/src/carry/allowed.ts) · how a locked address is changed, [`change/steps.ts`](packages/core/src/change/steps.ts) · how an action tells the truth, [`chain/judge.ts`](packages/core/src/chain/judge.ts) · the checker, [`proof/check.mjs`](proof/check.mjs). The rest is in the [code map](#code-map).

## At a glance

| | |
|---|---|
| **Who it’s for** | Anyone with a Stellar wallet who wants to do more in it than send, swap and earn, without giving up the address people pay. And anyone who needs their first one |
| **What’s new** | Perps, bets on a price and copying a trade, inside a Stellar wallet. And ML-DSA on a normal `G…` address. Since Protocol 30, Stellar checks ML-DSA for contract accounts. For normal ones it’s [planned for early 2027](https://stellar.org/blog/foundation-news/stellars-quantum-preparedness-update). The guard joins the two now, in 354 lines: [`contracts/guard/src/lib.rs`](contracts/guard/src/lib.rs) |
| **And a market Stellar didn’t have** | Up or Down: a round of 5 minutes to a day on Bitcoin, Ether, Solana, XRP or Lumens, in a contract without an owner. Reflector’s public price decides, betting closes before the first price that counts, and a price that’s late or jumps gives everybody their money back: [`contracts/rounds/src/lib.rs`](contracts/rounds/src/lib.rs) |
| **Uses on Stellar** | Zenex, Blend, Aquarius, Reflector, Noether, Circle’s CCTP, Etherfuse, Gami and ML-DSA in contracts. [Each with the line that calls it, and its transaction](#how-stillmine-uses-stellar) |
| **See it on Stellar** | [`GDQT…XK6P`](https://stellar.expert/explorer/testnet/account/GDQTTVCZX24SFBPKQ6NLNWEQBWTIPGHOKRM2WPB3BVBLUZBQ3F5SXK6P) lived a whole life in 23 minutes: [35 steps with their transactions](#every-feature-with-its-transaction). Its ordinary key counts for **0**. On Mainnet [`GDO5…HRBM`](https://stellar.expert/explorer/public/account/GDO56W2MBKZAD2LHZ4YLTHKYLPE76DT3QIZWGT2AUGXD4LK4PQ6CHRBM) did the same: [42 transactions](#on-mainnet) |
| **Prove all of it** | `node proof/all.mjs` from a clone: the transactions, the tests, the contracts and a new address, in [one command](#quick-start) |
| **Gas** | On us. Stellar’s own record names our account as the payer of 60 of the 65 transactions below: [see for yourself](#what-it-costs) |
| **Connects to** | Stellar dApps, by WalletConnect or through the extension. And MetaMask, Rabby, Phantom and other wallets, to bring USDC in from Ethereum, Base, Arbitrum, Polygon, Optimism, Avalanche, Arc and Solana |
| **What our server can do** | Pay the fee, carry an approval, and press what anybody may press: a round that’s over, a stop that’s reached. It can’t change an approval, add a key, or move a protected address’s money: [`apps/api/src/carry/allowed.ts`](apps/api/src/carry/allowed.ts) |
| **Contracts** | Five, in Rust, on [Mainnet](#on-mainnet) and on Testnet, and we hold no key to any of them. On Testnet the factory `CCF73X7FHMR3YBKN2C6NDPYHP5IQ526AWZC633UFN3ZQA7ZR3DV2RSDA` makes one guard for each wallet, and Up or Down is `CC5Y5C6M4HQGSVEAQI4CFQTJIPK3NBBYAH6LM3FD74POR6LNCGO3GSLD`. The other two hold [one person’s long or short on Lumens](#a-long-or-short-in-a-contract-of-your-own) |
| **Tested by** | 80 contract tests on the compiled code, 1117 others, and [23 proofs](#proof) that make real transactions, some with our server killed on the way |
| **Where it runs** | Web, Chrome, iPhone and Android, from one set of screens |
| **Languages** | English, Español, Português, Français, Bahasa Indonesia and العربية, which runs from right to left. Every screen and message, the search’s sentences too, with amounts in 20 currencies: [`locales/`](packages/ui/src/locales) |

## On this page

| | |
|---|---|
| **See it** | [Quick start](#quick-start) · [At a glance](#at-a-glance) · [Check it yourself](#check-it-yourself) · [Trade with it](#trade-with-it) · [Widgets](#on-your-home-screen) · [Tap to pay](#tap-to-pay) · [**Every screen**](#every-screen) · [Every feature, with its transaction](#every-feature-with-its-transaction) · [Look round without signing up](#look-round-without-signing-up) |
| **Why it’s here** | [The problem](#the-problem) · [What there is today](#what-there-is-today) · [After Stellar’s own comes](#and-after-stellars-own-comes) · [**How we’re different**](#how-were-different) · [**How Stillmine uses Stellar**](#how-stillmine-uses-stellar) · [The idea](#the-idea) · [Who it’s for](#who-its-for) |
| **How it works** | [A payment, block by block](#a-payment-block-by-block) · [What one approval says](#what-one-approval-says) · [Paying an exchange](#paying-an-exchange) · [Sending with a link](#sending-with-a-link) · [The switch, step by step](#the-switch-step-by-step) · [Your key](#your-key) · [Renewals](#renewals) · [Changing a locked address](#changing-a-locked-address) · [A round, minute by minute](#a-round-of-up-or-down-minute-by-minute) · [A stop that holds while you sleep](#a-stop-that-holds-while-you-sleep) · [Where a trader’s results come from](#where-a-traders-results-come-from) |
| **The contracts** | [What a guard does](#what-a-guard-does) · [What it remembers](#what-it-remembers) · [Every refusal](#every-refusal) · [The factory](#the-factory) · [Up or Down’s contract](#up-or-downs-contract) · [A long or short in a contract of your own](#a-long-or-short-in-a-contract-of-your-own) |
| **Why it’s safe** | [What was tried against it](#what-was-tried-against-it) · [The $500 bounty](#the-500-bounty) · [An action never lies about how it went](#an-action-never-lies-about-how-it-went) · [When two things happen at once](#when-two-things-happen-at-once) · [What our server may do](#what-our-server-may-do) · [If we disappear](#if-we-disappear) · [What anyone learns about you](#what-anyone-learns-about-you) |
| **Everything it does** | [Starting, paying, money, the market, Up or Down, long or short, swap, earn and borrow, Social, other networks, other sites, safety, where it runs](#everything-stillmine-does) · [One set of screens on four surfaces](#one-set-of-screens-on-four-surfaces) |
| **Numbers** | [What it costs](#what-it-costs) · [How long it takes](#how-long-it-takes) · [Limits](#limits) |
| **For developers** | [How to run](#how-to-run) · [Run the whole thing yourself](#run-the-whole-thing-yourself) · [Code map](#code-map) · [Let your site find Stillmine](#let-your-site-find-stillmine) · [Tests and proofs](#proof) · [How each part was tried](#how-each-part-was-tried) · [Decisions, and why](#decisions-and-why) · [How it was built](#how-it-was-built) |
| **The event** | [How Stillmine meets the hackathon](#how-stillmine-meets-the-hackathon) · [What’s next](#whats-next) · [Questions people ask](#questions-people-ask) |

## Check it yourself

From a clone of this repository, by hand or by any tool that can run a command. It takes Node.js 24.8 or newer. No account, no key, and none of our servers.

**1. The ordinary key counts for nothing.** Ask Stellar who may sign for the address:

```bash
node proof/check.mjs GDQTTVCZX24SFBPKQ6NLNWEQBWTIPGHOKRM2WPB3BVBLUZBQ3F5SXK6P
```

```text
GDQTTVCZX24SFBPKQ6NLNWEQBWTIPGHOKRM2WPB3BVBLUZBQ3F5SXK6P, from Stellar’s ledger
  its own key          counts for 0
  other ordinary keys  count for 0
  agreed to ahead      6 exact transactions, counting 1, 1, 1, 1, 2, 2
  it takes             1 to pay, 2 to change who may sign
```

Put your own address there after **Make my wallet**, and it says the same. It’s read from the ledger’s bytes, and [the account on Stellar](https://horizon-testnet.stellar.org/accounts/GDQTTVCZX24SFBPKQ6NLNWEQBWTIPGHOKRM2WPB3BVBLUZBQ3F5SXK6P) has it as `"weight": 0`.

**2. Every transaction was approved the way we say, and every quantum-safe signature is real.**

```bash
node proof/check.mjs
```

```text
✓ 10:28:17  Before               f7968e33…  change_trust, path_payment_strict_receive, manage_sell_offer  +150 USDC  −111.7748509 XLM  its ordinary key, checked
✓ 10:28:52                       7c810d1b…  protect                                     ML-DSA-65, 3,309 bytes, checked
✓ 10:29:02  The switch           194574dc…  set_options  +6 XLM                         its ordinary key, checked
✓ 10:30:12  Send with a link     0eed7bbd…  payment, account_merge  +25 XLM             somebody else
✓ 10:32:02  Add a coin           34c14776…  change_trust  +0.5 XLM                      a one-time key, let in by e07d5aa6…
… 60 more like these

GDQTTVCZX24SFBPKQ6NLNWEQBWTIPGHOKRM2WPB3BVBLUZBQ3F5SXK6P
✓ transactions             65 of 65 are on Stellar’s record, succeeded, and were approved as it says
✓ quantum-safe signatures  27 of 27 are real
✓ with one bit changed     0 of 27 are
✓ on Arc                   2 of 2 succeeded there too
✓ the fees                 2.1401225 XLM for all 65. Our server paid for 60 of them
✓ linked elsewhere         8 of 8 more that our pages point to succeeded too
✓ ordinary keys            0 of the 1 it takes to pay
✓ its guard                CAWJGWH7M7ET5DCQQJ2ADNDRWSNT67JJRFHEU3CQKVXYG3SARE64MUXX, and it belongs to this address
✓ the guard runs           cca990510529bd7d6860adefcb7b89f8c77e5a1ec889670405a87d9e6df43de0
✓ the factory runs         a23d3572cf57c30d428999eb9784a11623d5915f4d4c8b0da6c079f5ec61e235
✓ Up or Down runs          c16d3751e3f7389bbb70fe39a388cab1017901761b4caa13e6788d7595ef881e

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
| A round pays by itself | [Open the payout on Stellar](https://stellar.expert/explorer/testnet/tx/2d3eef4b7bd69c55493e691531c7aba2a0edac511d20752356cd0e1e0edc5721) | The dollars come from the contract `CC5Y…GSLD`, and whoever won approved nothing |
| Gas is on us | `curl -s https://horizon-testnet.stellar.org/transactions/1eca3c1bcebdf6be65fc750e6556c48a16ae7f87ae02bdd61d328fc8129dd87c \| grep fee_account` | Our account, and not the address that swapped |
| The code here is the code on Stellar | `cd contracts && stellar contract build` | `Wasm Hash:` `cca99051…3de0` for the guard, `a23d3572…e235` for the factory and `c16d3751…881e` for Up or Down. `check.mjs` asks Stellar for the same three, and [GitHub does both](.github/workflows/ci.yml) on every push |
| The guard refuses what it should | then `cargo test -p tests` | 80 passed: a changed amount, a used approval, a stranger’s key, a swap that pays too little, a bet that comes too late, a stop pressed too early |
| A brand-new address does it now | `cd packages/core && pnpm prove` | About two minutes. The new key pays, and `the real old key is refused` |
| The rest of the code does what it says | `pnpm install && pnpm test` | 1117 passed |
| You can use it | [`pnpm start`](#how-to-run) | A wallet at `localhost:5180/app`, with free coins to try it |

## The problem

**Stellar can do more than its wallets let you.** You can go long on Lumens on Stellar today, bet on a price, or look at what others trade. Each of those is a website of its own. So somebody with a Stellar wallet goes from site to site, connects to each one, approves a transaction that the wallet can’t always explain, keeps some XLM ready for the fees, and has to come back to every site to see how it went. On other networks the big wallets have most of this inside. On Stellar a wallet sends, swaps, earns, and opens other people’s sites.

**And the address itself won’t be safe forever.** On Stellar, your address **is** your public key. Everyone who has ever paid you has it, and so does everyone who reads the public record. A large enough quantum computer could work out the private key from it and spend your money. None exists today, but an address you use for ten years will still be public when one does.

Stellar can check quantum-safe signatures already, [for contract accounts](https://developers.stellar.org/docs/build/quantum-readiness). That’s a new kind of address, starting with `C`. To use one you move everything you have, tell everybody who pays you, and find out who can’t send to it. For the normal `G…` address that people and exchanges use, Stellar’s own answer is planned for the first quarter of 2027.

So somebody who’s been paid at one address for years has two choices today: give up the address, or wait.

[**Trade with it**](#trade-with-it) is our answer to the first half, and [**the idea**](#the-idea) to the second.

### What there is today

| | An ordinary `G…` address | A contract account, `C…` | Stellar’s plan for `G…` | **Stillmine** |
|---|---|---|---|---|
| **Quantum-safe signature** | No, Ed25519 | Yes, if its contract asks for one | Yes | **Yes, ML-DSA-65** |
| **You keep your address** | Yes | No, it’s a new one | Yes | **Yes** |
| **Everybody who pays you goes on as before** | Yes | Only if their wallet or exchange can pay a contract | Yes | **Yes** |
| **When** | Now | Now | [Early 2027](https://stellar.org/blog/foundation-news/stellars-quantum-preparedness-update) | **Now** |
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
| **The wallet** | Pay, swap, the market, Up or Down, long or short, earn, borrow, Social, bridge, collectibles, other sites and tap to pay, on four surfaces |

An address in Stillmine can take a new kind of key the way it takes every change today, through one of its ways in. So nobody has to move twice.

## How we’re different

Every Stellar wallet sends, and most of them swap. This is what we found in none of the others, and where it is in this repository:

| | **Stillmine** | Everyday Stellar wallets | Wallets for sending dollars | The other quantum-safe ones | In the code |
|---|---|---|---|---|---|
| **Long or short, up to 10×** | **Yes,** on Lumens on Mainnet, and on 14 coins on Testnet | No | No | No | [`trade/zenex.ts`](packages/core/src/trade/zenex.ts), [`trade/noether.ts`](packages/core/src/trade/noether.ts), [`wallet/perps`](packages/ui/src/wallet/perps) |
| **Bet on where a price goes** | **Yes,** in five minutes to a day | No | No | No | [`contracts/rounds`](contracts/rounds/src/lib.rs), [`wallet/rounds`](packages/ui/src/wallet/rounds) |
| **See what people trade, and copy a trade** | **Yes** | No | No | No | [`market/results.ts`](packages/core/src/market/results.ts), [`social/copy.tsx`](packages/ui/src/wallet/social/copy.tsx) |
| **Quantum-safe, and you keep your address** | **Yes** | Not quantum-safe | Not quantum-safe | Quantum-safe, and your money moves to a new address | [`contracts/guard`](contracts/guard/src/lib.rs), [`core/src/change`](packages/core/src/change) |
| **Who pays the gas** | **We do. Always, for everybody and for everything the wallet does:** a payment, a swap, a bet, a long, a loan, a new key. Stellar’s deposit too | You do, in XLM. One pays it for members of its loyalty programme | Some do. One writes that it may stop at any time | In the one we could read about it, you do, from a second account that you keep topped up | [`api/src/carry`](apps/api/src/carry), [what it costs](#what-it-costs) |

<sub>Looked up on 31 December 2026 for twelve wallets, on their own pages and in the stores, and not by using each of them. Wallets for many networks can hold XLM too, and some have perps or bets: those run on other networks, so the money leaves Stellar first. Here it stays on Stellar, at your own address.</sub>

**And how it does them is different too:**

| | What that means for you | In the code |
|---|---|---|
| **Results nobody can invent** | What a trader won is worked out from Stellar’s public record, never from what they say | [`market/results.ts`](packages/core/src/market/results.ts) |
| **A bet nobody can rig** | The price is public, betting closes before the first second that counts, and the contract pays by itself. It has no owner, and that includes us | [`rounds/src/lib.rs`](contracts/rounds/src/lib.rs) |
| **A stop that works while you sleep** | It goes off with the wallet closed, and nobody can press it early | [`margin/src/lib.rs`](contracts/margin/src/lib.rs), [how](#a-stop-that-holds-while-you-sleep) |
| **It never says “failed” too early** | As long as an approval can still land, it says so. That’s what keeps you from paying twice | [`chain/judge.ts`](packages/core/src/chain/judge.ts), [`core/src/flow`](packages/core/src/flow) |
| **No “sign anyway”** | What a site asks for is read from Stellar’s own dry run. What we can’t read, you’re never asked to sign | [`core/src/sites`](packages/core/src/sites) |
| **It works without us** | If we disappear, you leave with your backup words, and anybody can pay out every round | [`tools/leave.ts`](packages/core/tools/leave.ts), [`tools/settle.ts`](apps/api/tools/settle.ts) |
| **You type it the way you’d say it** | “20 to Ada”, “100 xlm in usdc”, in six languages, and it’s ready to approve | [`read/sentence.ts`](packages/core/src/read/sentence.ts) |

## How Stillmine uses Stellar

**Everything you press here ends in a call on Stellar:** to a contract like Zenex, Blend, Aquarius, Reflector, Noether or Circle’s bridge, to one of our own, or to Stellar itself. Five screens, and what each one calls:

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/tools-dark.webp">
    <img src=".github/assets/tools-light.webp" alt="Five real screens of Stillmine, and under each what it calls on Stellar. Long or short: Zenex, create_order, and Noether, open_with_price. Up or Down: Reflector, price, and our contract, bet. Swap: Aquarius, swap_chained, and your guard, run. Earn: Blend, submit, and Gami, deposit. Safety: your guard, ml_dsa_65_verify, and Stellar itself, setOptions." width="100%">
  </picture>
</p>

### Every tool, and the line that calls it

| When you… | What does it on Stellar | The line that calls it | On Stellar’s Mainnet |
|---|---|---|---|
| **Approve anything** | **ML-DSA in contracts** ([CAP-87](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0087.md), Protocol 30). Your guard checks the quantum-safe signature with `ml_dsa_65_verify`, which is built into Stellar | [`guard/lib.rs:259`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/contracts/guard/src/lib.rs#L259) | [1.05 USDC, approved with the new key](https://stellar.expert/explorer/public/tx/017307bc7312adf4fa3a926097630c993da6bfa42ce407051dcca27202ac0a61) |
| **Pay** | **XLM, USDC and every other coin on Stellar,** by `transfer_from` (SEP-41). Your guard takes the coins from your address and sends them on, in one step | [`guard/lib.rs:120`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/contracts/guard/src/lib.rs#L120) | [52.7 XLM](https://stellar.expert/explorer/public/tx/72b9c0cd655a14abe4269b0912ba1853f775ebebcc3e9a1ae920c17b4e251e05), [1.05 USDC](https://stellar.expert/explorer/public/tx/017307bc7312adf4fa3a926097630c993da6bfa42ce407051dcca27202ac0a61), [from a second device](https://stellar.expert/explorer/public/tx/269e548a12cc3cdf716f330ff754a787043073aa6c389f8085e7f7e599748f9b) |
| **Go long or short, up to 10×** | **Zenex,** for Lumens, from $1: `create_order`. It’s filled at the market’s next price | [`zenex.ts:48`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/trade/zenex.ts#L48) | [$10 of Lumens with $1](https://stellar.expert/explorer/public/tx/f67c80a3851d0c50a9ecd0715570443221cc8157e2e38781d2d265bd92280ba5), [filled](https://stellar.expert/explorer/public/tx/98ecb6a2b7f51532d5a8338ea279b51b6ec735c87d4021b44553420eee8e807d), [closed](https://stellar.expert/explorer/public/tx/12318808dbe97131966711f4ea43d3958ac75da58bba4433144e95c7adf72cfc), [paid back](https://stellar.expert/explorer/public/tx/5748b29ff31ef3ec6bd9f4b63460f27a427dc2a950f032f97f1f5d7a97602736) |
| **Go long or short in a contract of your own** | A loan from **Blend v2.1,** with `flash_loan`, and a swap on **Aquarius** in the same step. **Reflector’s** `lastprice` says when your stop goes off | [`blend.rs:259`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/contracts/margin/src/blend.rs#L259), [`blend.rs:63`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/contracts/margin/src/blend.rs#L63) | [$20 short with $10](https://stellar.expert/explorer/public/tx/9dd2e4c50da7900aa3c7b219bc1a5ec047222e80dd9c11e08886497384b16ea6), [closed](https://stellar.expert/explorer/public/tx/a01957a88c1cd349a6f721d425dd28b9d4275c229c46575393e576ddde3cb3cc) |
| **Go long or short on 14 coins** | **Noether,** on Testnet: `open_with_price`. Bitcoin, Ether, Solana and eleven more | [`noether.ts:70`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/trade/noether.ts#L70) | On Testnet: [$100 of Bitcoin with 20 USDC](https://stellar.expert/explorer/testnet/tx/1b39d2a2c6b83bbd83241f22267a3ea4f7dad410b6350055653ded0565a06194), [closed](https://stellar.expert/explorer/testnet/tx/c6b0af488e1861d4a76c2681147170616d7ef062df61e19ca06af5edf743e9d1) |
| **Bet on where a price goes** | **Reflector:** `price`, for the first and the last moment of a round. Our contract asks it, decides and pays. No company does | [`rounds/lib.rs:308`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/contracts/rounds/src/lib.rs#L308) | [The bet](https://stellar.expert/explorer/public/tx/d99f1a644f98683cdf39f237b2e9c4cacd86a034210ef1231cae46550e6d4171), [the other side](https://stellar.expert/explorer/public/tx/eabfd54004d8593d5418e231d52f5e59b2a9e5bbd02a36499a146a9917e27795), [the contract pays](https://stellar.expert/explorer/public/tx/72a1da8dbbaa62c403cf2ffe5649a8093c69ecc00420280e5e75fa678fb4a124) |
| **Swap, buy or sell** | **Aquarius:** `swap_chained`. And `swap_chained_strict_receive` when you need an exact amount, like a bet in USDC that you pay in XLM | [`swap/index.ts:145`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/swap/index.ts#L145), [`swap/index.ts:149`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/swap/index.ts#L149) | [75 XLM for USDC](https://stellar.expert/explorer/public/tx/8b7978782e41b57b686ad2e12bca2e4664c29fa63fcff9c61afb2b0476c75119), [and back](https://stellar.expert/explorer/public/tx/370fbcbaddbec81b6759c3ada81a4d6184877da2c812e709c9a8a15cf5592e21), [EURC for 0.4 USDC](https://stellar.expert/explorer/public/tx/593dccbc9f50cf8665f8107a0eee377585fcf825624affebc4eeaabeb81390da) |
| **Lend and borrow** | **Blend v2.1:** `submit` puts in, takes out, borrows and pays back. `claim` collects your BLND | [`earn/index.ts:95`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/earn/index.ts#L95), [`earn/index.ts:79`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/earn/index.ts#L79) | [Lent](https://stellar.expert/explorer/public/tx/74c76b5a5e960dbe818439561dd0c82d1253a1062be29966b53efe1547297269), [taken out](https://stellar.expert/explorer/public/tx/1ec51bd4571f6875ad087f6efe2a491f4818ebd2f84bb37184358b675613246f), [borrowed](https://stellar.expert/explorer/public/tx/17b70156e042f90642e41812637cb2ff22b78a2593a81ff397b382f542d51f33), [paid back](https://stellar.expert/explorer/public/tx/c2f145d77dce8d0c10943dff737736fc884118584874e39bf925c78dc636ea84) |
| **Keep treasury bills, or use a vault** | **Etherfuse’s** bills of the US, Brazil and Mexico are coins, so you buy them through Aquarius. **Gami’s** vaults for USDC and XLM take a `deposit` and give it back with `redeem` | [`ways.ts:54`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/earn/ways.ts#L54), [`earn/index.ts:112`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/earn/index.ts#L112), [`earn/index.ts:128`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/earn/index.ts#L128) | [US bills](https://stellar.expert/explorer/public/asset/USTRY-GCRYUGD5NVARGXT56XEZI5CIFCQETYHAPQQTHO2O3IQZTHDH4LATMYWC), [Gami’s USDC vault](https://stellar.expert/explorer/public/contract/CCL3WITWFFXIHV2I52ECV5DPIEOFSTU3PBPR53ILPLF2IP5KHECXRUTY) |
| **Take the other side of the traders** | **Noether’s** pot, on Testnet, with `deposit`: it pays the traders who win and keeps what the others lose. On Mainnet, **Zenex’s** pot stands beside the others in Earn with what it brings | [`earn/index.ts:111`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/earn/index.ts#L111) | On Testnet: [12 USDC into the pot](https://stellar.expert/explorer/testnet/tx/3a617b0f6cc37ffbb8f58e133a3174a3d396fc163663a31390cbb70c5c5678f0) |
| **Bring dollars over, or send them out** | **Circle’s CCTP:** `deposit_for_burn_with_hook` sends USDC out, `mint_and_forward` brings it in. Ethereum, Base, Arbitrum, Polygon, Optimism, Avalanche, Arc and Solana | [`across/index.ts:55`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/across/index.ts#L55), [`across/index.ts:137`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/across/index.ts#L137) | On Testnet: [12 USDC to Arc](https://stellar.expert/explorer/testnet/tx/1235c998a5d80f0e63f5efbba2763996ad83bffe072801e205fa66baf0dad1f3), [5 USDC home](https://stellar.expert/explorer/testnet/tx/3ad4f5d20b81f9750d891d7f4c81d7b5bf3b84ea50d2c3faf1ac27cd72e510c0) |
| **Pay no gas** | **Fee-bump transactions:** our account pays Stellar’s fee for a transaction that you approved, and can’t change a thing in it | [`send.ts:169`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/chain/send.ts#L169) | [Ours is the fee account](https://stellar.expert/explorer/public/tx/8b7978782e41b57b686ad2e12bca2e4664c29fa63fcff9c61afb2b0476c75119) |
| **Switch your old key off** | **The weight of a key** goes to 0, with `setOptions`. And **transactions agreed ahead** (`preAuthTx`) renew it and can undo it, without the old key | [`change.ts:68`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/chain/change.ts#L68-L72), [`change.ts:65`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/chain/change.ts#L65) | [The switch](https://stellar.expert/explorer/public/tx/d9b0b278f91079b58627c9f2979860782570b129e5a5838330dd439a37d77537), [a new wallet](https://stellar.expert/explorer/public/tx/7c34036ef03fc0b34a70e028d62697e00316b8e8caaef6828e7c29c0d5a860cf) |
| **Send money with a link** | **A Stellar account that lives for a week.** Whoever has the link takes the money, and `accountMerge` closes the account behind them | [`link.ts:118`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/chain/link.ts#L118) | [Set aside](https://stellar.expert/explorer/public/tx/5814f2fc547a69561b02a49f1aebe1914a58f003a1eafc0fa0b2b190265dd5b8), [taken](https://stellar.expert/explorer/public/tx/e3f6469b22b944a5d6b1af74c3feb90be52857e23e21511b90c852bc6f00a233) |
| **Use another Stellar site** | **A key for one visit,** put in with `setOptions` and taken out again by a transaction that was signed before the address opened | [`change.ts:63`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/chain/change.ts#L63) | [Opened](https://stellar.expert/explorer/public/tx/7143e9ae13592078a481666d2b537056432dd5259f4243a15aea4557dc4bd277), [paid there](https://stellar.expert/explorer/public/tx/961f668f5b213c9b4408deebb3baabcf5eb918fb336406d54c4dc0ff02ed76a8), [closed](https://stellar.expert/explorer/public/tx/89faebc6c32a28f1b3328ccd3765ee997e215f25d3e6bd2f319ffe35c31a14ca) |
| **Add a device or backup words** | **Contracts that make contracts:** our factory makes one guard for each wallet and writes down each key that joins it, so a passkey or 24 words alone find the wallet again | [`factory/lib.rs:43`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/contracts/factory/src/lib.rs#L43) | [24 words](https://stellar.expert/explorer/public/tx/bca822601738bd92914fe99e4ef448fe4a417c08541518bd315b7c87e77c88e7), [a laptop joins](https://stellar.expert/explorer/public/tx/2318f6206fd421f03ff6528925d798fa02c8ae09b97b108a1f73b08d8748dd0a), [and is shut out](https://stellar.expert/explorer/public/tx/02f543c6d611a0d5bae5e08e108f1a628ce0b3b4d3648fbc1cf19ed869869610) |
| **Look at a price, or at what others did** | **Stellar’s own record:** trades on its exchange (`trade_aggregations`), what every contract says it did (`getEvents`), and the files of its history, for who holds a coin | [`price.ts:61`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/read/price.ts#L61), [`main.ts:187`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/apps/api/src/market/main.ts#L187), [`state.ts:9`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/apps/api/src/market/state.ts#L9) | Read from Mainnet, all day |

<sub>The links lead to the code as it was at [`ec2dcf5`](https://github.com/Blockchain-Oracle/stillmine/tree/ec2dcf5), so the lines stay where they are. Every contract’s address is in one file, [`config/index.ts`](packages/core/src/config/index.ts). All 42 transactions of this one address on Mainnet: [On Mainnet](#on-mainnet).</sub>

### One approval, any tool

Your guard doesn’t know Zenex from Blend. Your approval names the contract, the function and the amounts, and the guard checks your quantum-safe signature over exactly that. Then it takes the coins from your address, calls the tool, and hands back everything that came out. If less comes out than you agreed to, all of it is undone: [`guard/lib.rs:119`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/contracts/guard/src/lib.rs#L119-L137)

```rust
for c in coins.iter().filter(|c| c.take != 0) {
    TokenClient::new(&env, &c.coin).transfer_from(&me, &owner, &me, &c.take);
}
for call in calls.iter() {
    let _: Val = env.invoke_contract(&call.contract, &call.function, call.args);
}
let mut left = Vec::new(&env);
for (c, before) in coins.iter().zip(before.iter()) {
    let coin = TokenClient::new(&env, &c.coin);
    let all = coin.balance(&me);
    if all - before < c.least {
        return Err(Refusal::TooLittle);
    }
    if all > 0 {
        coin.transfer(&me, &owner, &all);
    }
    left.push_back(all - before);
}
Done { number }.publish(&env);
```

That’s why a new tool on Stellar needs no new contract here, and why no tool ever gets to hold your key.

### What it follows, and what it’s built with

| Piece | What it does here | The line |
|---|---|---|
| **Custom accounts** (`__check_auth`) | The guard itself decides which approvals count. Stellar asks it every time | [`guard/lib.rs:242`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/contracts/guard/src/lib.rs#L242) |
| **Approvals that name their signer** ([CAP-71](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0071.md), Protocol 27) | An approval for one guard can’t be used on another | [`approval.ts:50`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/chain/approval.ts#L50) |
| **Allowances** ([SEP-41](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0041.md)) | A normal address lets its guard move its coins, for one guard only, and takes that back when it leaves | [`guard/lib.rs:288`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/contracts/guard/src/lib.rs#L288) |
| **Passkeys** (WebAuthn PRF) | A face or finger unlocks the secret that the key is made from. The key itself never leaves the device | [`web.ts:26`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/keys/web.ts#L26), [`keys/derive.ts`](packages/core/src/keys/derive.ts) |
| **Stellar’s SDKs** | `@stellar/stellar-sdk` 17.5 in the wallet and the server, `soroban-sdk` 30 in the contracts | [`pnpm-workspace.yaml:58`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/pnpm-workspace.yaml#L58), [`Cargo.toml:13`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/contracts/Cargo.toml#L13) |
| **SEP-60 and SEP-43** | A site that follows SEP-60 finds the extension by itself, and asks it the usual things | [`page.content.ts:1`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/apps/extension/entrypoints/page.content.ts#L1) |
| **WalletConnect** | Wallets on a phone, and Stellar dApps | [`line.ts:15`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/apps/api/src/phone/line.ts#L15), [`api/src/sites`](apps/api/src/sites) |
| **Stellar Wallets Kit** | Brings an address over from Varial, Rabet, Hana, Klever, OneKey or Bitget | [`theirs.ts:14`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/ui/src/wallet/theirs.ts#L14) |
| **SEP-2, 7 and 29** | Names like `ada*site`, payment links that any Stellar wallet reads, and exchanges that need a memo | [`names.ts:66`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/people/names.ts#L66), [`links.ts:40`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/people/links.ts#L40), [`read/index.ts:120`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/read/index.ts#L120) |
| **SEP-5** | The words of a Stellar wallet you already have, in the extension and the phone app | [`keys.ts:7`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/bring/keys.ts#L7) |
| **OpenZeppelin’s Stellar contracts** | The test collectibles | [`collection/lib.rs:30`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/contracts/collection/src/lib.rs#L30) |

## Trade with it

Going long, betting on a price, and copying a trade: here it’s all behind one bar and one plus, from the same quantum-safe address. Every approval says exactly what it does, and nobody has to leave for another site.

<table>
  <tr>
    <td width="25%"><img src="apps/docs/public/shots/explore.webp" alt="Explore: what moves now, coins, real assets, rounds, perps, places to earn and sites"></td>
    <td width="25%"><img src="apps/docs/public/shots/round.webp" alt="A round of Up or Down on Bitcoin while it runs, with the price to beat and the time that’s left"></td>
    <td width="25%"><img src="apps/docs/public/shots/long.webp" alt="An open long on Bitcoin, with its stop, its profit and the price where it would end"></td>
    <td width="25%"><img src="apps/docs/public/shots/person.webp" alt="Somebody’s page in Social: each finished trade as a thread, up when it won and down when it lost"></td>
  </tr>
</table>

### The market

**Every coin has a page, whether you own it or not.** A line that folds into candles from a minute to a week, who holds it, its last trades, who made it and whether they could freeze it. Buy and Sell are on the same page, with one slide, under a graph that stays in sight. A copy that only borrows a famous name says so and leads to the real one.

- **Tell me at a price.** Drag a line on the graph, and a message comes when the coin gets there, on the website, in Chrome and on the phone, also while they’re closed.
- **On the phone’s home screen:** a widget with one coin or your watchlist, on iPhone and Android. [How it works](#on-your-home-screen).
- **A shared coin says its price in the chat,** with a picture of its day.
- **On Testnet you can buy Bitcoin, Ether and euros at what they cost on Mainnet.** Nobody sells them there at a real price, so four pools of ours do, and our server puts their price right every minute. Their pages say that they stand in for the real coin.

### On your home screen

**Two widgets, on iPhone and on Android, say what your coins cost before you open anything.** Press one, and the app opens on that coin’s page, where Buy and Sell are.

<table>
  <tr>
    <td width="25%"><img src="apps/docs/public/shots/widget-iphone.webp" alt="An iPhone’s home screen with both Stillmine widgets: one coin with its price and the line of its day, and the watchlist"></td>
    <td width="25%"><img src="apps/docs/public/shots/widget-iphone-dark.webp" alt="The same two widgets on an iPhone in the dark"></td>
    <td width="25%"><img src="apps/docs/public/shots/widget-android.webp" alt="An Android home screen with both widgets: the watchlist with Bitcoin, Lumens, Ether and Zcash, and Bitcoin by itself with threads under its line"></td>
    <td width="25%"><img src="apps/docs/public/shots/widget-android-dark.webp" alt="The same two widgets on Android in the dark"></td>
  </tr>
</table>

| Widget | What it shows | How large |
|---|---|---|
| **One coin** | Its price, how far it moved, and the line of its day with the threads under it. You choose which one: hold the widget and press Edit Widget on an iPhone, or the pencil on Android | Small. On Android you can pull it larger |
| **Watchlist** | The coins you starred, and after them the best known ones, each with its day and its price | On an iPhone medium with three, or large with six. On Android as many as fit, up to six: pull at its edge |

- **It renews itself while the app is closed,** about every fifteen minutes, or when the phone lets it. The time of the price stands on it.
- **It never knows an address or an amount.** A home screen is seen by everybody nearby. The app leaves the widget only which coins you watch, your language and your currency, and that’s all our server is asked with.
- **In your language and your money:** six languages and 20 currencies, in light and dark, and from right to left in Arabic.
- **Drawn by the phone itself:** SwiftUI on an iPhone ([`Widget.swift`](apps/mobile/modules/glance/widget/Widget.swift)), Kotlin on Android ([`Widgets.kt`](apps/mobile/modules/glance/android/src/main/java/xyz/stillmine/glance/Widgets.kt)), and one answer from our server for both ([`market/glance.ts`](apps/api/src/market/glance.ts)).

### Up or Down

**Will Bitcoin be higher when the round ends?** Or Ether, Solana, XRP or Lumens. A round takes five minutes, fifteen, an hour, four hours or a day. Everybody’s dollars for one round go into one pot. Whoever was right gets theirs back and shares what the others put in. From one dollar, paid in USDC or in XLM.

- **No company decides who won.** [Reflector’s](https://reflector.network) public price does, inside a contract that has no owner and can’t be changed.
- **Nobody has to ask for their money.** The contract sends it to your address, on Testnet 32 to 43 seconds after the end, and after [the first round on Mainnet](https://stellar.expert/explorer/public/tx/72a1da8dbbaa62c403cf2ffe5649a8093c69ecc00420280e5e75fa678fb4a124) in 34. Anybody may press that, and it can only go where the bet said.
- **There’s always somebody to play against on Testnet:** as soon as somebody opens a round, an account of ours puts $55 on each side of it. The same on both, so it can’t want either one to win. The page says so.
- **We keep 3% of what’s won,** never of what’s put in. That’s the only place in Stillmine where we take anything.

[How a round runs, minute by minute](#a-round-of-up-or-down-minute-by-minute) · [Its contract](#up-or-downs-contract)

### Long or short

**On Mainnet: Lumens, up to ten times, from $1,** at [Zenex](https://zenex.trade), a market of its own on Stellar. Put in $1, take 10 times, and it counts as $10 of Lumens, [like this one](https://stellar.expert/explorer/public/tx/f67c80a3851d0c50a9ecd0715570443221cc8157e2e38781d2d265bd92280ba5). Lumens goes up 5%, you close it, and after everything Zenex takes you have about $1.47. At ten times Zenex ends the trade when the price goes about 9% the wrong way, and you never lose more than you put in.

**On Testnet: 14 coins, up to ten times,** at Noether, an exchange that lives in Stellar contracts: Bitcoin, Ether, Lumens, Solana, XRP, Cardano, BNB, Tron, Hyperliquid, Dogecoin, Zcash, Chainlink, Bitcoin Cash and Litecoin. The day Noether opens on Mainnet, the wallet turns them on there too.

You say how many dollars and how many times, and before you slide the page shows the most you can lose and the price where it would end.

- **The stop and the profit are tags on the graph.** Pull them. They go off by themselves, and the money comes home to your address. At Noether and in a contract of your own, a stop can also follow the price.
- **One wallet does all of it, on the address you have.** It opens the trade, adds money, closes all or a part, and sets a stop loss and a take profit. Your quantum-safe key says yes to each, the contract checks that key, and we pay the gas.
- **Zenex holds the money while your trade there is open.** Your order lands on Stellar, and Zenex fills it about 4 to 5 seconds later. If the price has moved further than you agreed to, Zenex opens nothing, and one slide brings your money back.
- **And one of our own, for Lumens on Mainnet.** We wrote a long or short on Lumens that needs nobody’s exchange: [one person’s trade in one person’s contract](#a-long-or-short-in-a-contract-of-your-own), one or two times, from $10, with a loan from Blend. On Mainnet it has [opened](https://stellar.expert/explorer/public/tx/9dd2e4c50da7900aa3c7b219bc1a5ec047222e80dd9c11e08886497384b16ea6) and [closed](https://stellar.expert/explorer/public/tx/a01957a88c1cd349a6f721d425dd28b9d4275c229c46575393e576ddde3cb3cc) a short. When Zenex takes no new trades, the wallet opens this one. On Testnet every long and short is Noether’s.

### Social, and copying one trade

**Look at what people did before you do anything yourself.** Live shows what’s bought and sold on Stellar right now. The leaderboard and everybody’s page show what they won and lost, trade by trade. Each finished trade hangs as a thread: up when it went well, down when it didn’t.

- **Nobody can invent a result.** Each one is worked out from Stellar’s public record, and [the rules against cheating](#where-a-traders-results-come-from) are in the open.
- **Copy it with one slide.** It shows what the trade costs now beside what they paid, and never pays more than the limit it names. When the one you copied sells, their trade says **You still have yours**, and you can sell from there.
- **Your page is off until you say so,** with your quantum-safe key. One switch hides it again. What you have, who you pay and who you follow are never on it.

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
3. **From then on your face or finger pays.** Your device makes an ML-DSA-65 key from your passkey’s secret, signs exactly one approval, and wipes the key. The guard checks that signature on Stellar.
4. **Your old wallet can still look, and can’t pay.** Stellar’s public record shows a 0 beside the old key.

Somebody without a wallet skips the first two: two touches, about 20 seconds, and the wallet starts out like this.

**One real example.** On 31 December 2026 the address `GDQT…XK6P` was an ordinary one, trading with an ordinary key. At 10:29:02 UTC [that key switched itself off](https://stellar.expert/explorer/testnet/tx/194574dcb3dbb1df0febb1c03b299aaa9a622f1d029b3db1c56246ffefec5815). When it tried to pay again, Stellar answered `tx_bad_auth`. At 10:29:17 [the same address paid 20 USDC](https://stellar.expert/explorer/testnet/tx/3bf48d6da746810570ab70bfbfe7d9e64c00bc44c05e216c8ca6cf8bead8a2d7) with its new key. And at 10:29:42 [somebody paid it 35 USDC](https://stellar.expert/explorer/testnet/tx/bddbb0157f66e39463c8375b5a7fead290bcc98b6acd46e9dd7a79411e53b1a9), where they always had.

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
| **thinks Bitcoin is about to go up** | They put a dollar or more on Up. If they’re right, the contract pays them, and nobody at a company decides who won |
| **wants to go long, and sleep** | A stop that holds while their phone is off. What they can lose is said before they slide |
| **doesn’t know what to buy** | They look at what others really won and lost, open one trade, and copy it with one slide. They see what it costs now beside what the other one paid |
| **has dollars lying about** | Every place to earn stands beside the others, with what a year brings and who could change its rules |
| **wants to borrow without selling their XLM** | One approval puts XLM down and takes dollars out. Home warns while there’s still time, and so does a message |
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

## Every screen

One wallet on a computer, on a phone and in Chrome. Every picture was taken in the running wallet on Stellar’s Testnet, with real balances and live prices, and each one shows something the others don’t. The phone’s were taken at a phone’s size, and the iPhone and Android app draws [the same screens](#one-set-of-screens-on-four-surfaces). Press a board to see it large, or walk through it all yourself at [stillmine.xyz/try](https://stillmine.xyz/try).

**Desktop, 100 screens**

<a href=".github/assets/screens-desktop.webp"><img src=".github/assets/screens-desktop.webp" alt="100 screens of Stillmine on a computer: Home, Explore, a coin, long or short, Up or Down, earn and borrow, Social, paying, getting paid, swap and bridge, people and other sites, safety, settings and the start" width="100%"></a>

**Phone, 106 screens**

<a href=".github/assets/screens-phone.webp"><img src=".github/assets/screens-phone.webp" alt="106 screens of Stillmine at the size of a phone, in the same parts" width="100%"></a>

**Chrome extension, 100 screens**

<a href=".github/assets/screens-extension.webp"><img src=".github/assets/screens-extension.webp" alt="100 screens of Stillmine in Chrome’s side panel, in the same parts" width="100%"></a>

## Every feature, with its transaction

One address’s whole life on 31 December 2026: ordinary first, then quantum-safe, with what a person does in the wallet done once each. A second wallet, made on the way, takes the money from a link, bets against the first one, receives the collectible and leaves at the end. ([Tap to pay](#tap-to-pay) takes two phones, so its transaction is above.) `pnpm prove:life` in `packages/core` does all of it again with a new address, in about 23 minutes: [`prove/life.ts`](packages/core/prove/life.ts). The same on Mainnet, with XLM and USDC that somebody paid for, is [under Proof](#on-mainnet).

| | What happened | What moved | Who said yes | Fee, XLM | UTC | On Stellar |
|---|---|---|---|---|---|---|
| **Before** | Its ordinary key adds USDC, swaps for 150 of them and leaves an offer open | +150 USDC, −111.7748509 XLM | Ordinary key | 0.0000400 *own* | 10:28:17 | [`f7968e33`](https://stellar.expert/explorer/testnet/tx/f7968e33c4be42223b1062d0efe098eb409b0d3ab1982775094c85f9e7a96a31) |
| **The switch** | The ordinary key sets its own weight to 0. The address stays the same | +6 XLM | Ordinary key | 0.3071394 | 10:29:02 | [`194574dc`](https://stellar.expert/explorer/testnet/tx/194574dcb3dbb1df0febb1c03b299aaa9a622f1d029b3db1c56246ffefec5815) and 3 more: [1](https://stellar.expert/explorer/testnet/tx/a7c6bae7c2d791d3011d5403895cb0783629bf7957a6e65de4abefc3a0b1524a) [2](https://stellar.expert/explorer/testnet/tx/60fab30efb1cdcd540a8ddbab5fd823bfd669a9bb75e5874f51bc2b43d6caed3) [3](https://stellar.expert/explorer/testnet/tx/7c810d1b3516f3fa67d2278b1c0ef8da5b7abac846a2cca8d4d8ba90f70bf2d5) |
| **Pay** | The same address pays 20 USDC with its new key | −20 USDC | ML-DSA-65 | 0.1412606 | 10:29:17 | [`3bf48d6d`](https://stellar.expert/explorer/testnet/tx/3bf48d6da746810570ab70bfbfe7d9e64c00bc44c05e216c8ca6cf8bead8a2d7) |
| **Pay an exchange** | 5 XLM for the exchange go to a one-time address, with 1.1 XLM that it borrows | −6.1 XLM | ML-DSA-65 | 0.0034892 | 10:29:27 | [`251143f4`](https://stellar.expert/explorer/testnet/tx/251143f4bfd9589b25783070769f685ab290c67e136188c729fb39a8245f373e) |
|  | They reach the exchange with its memo, and the 1.1 XLM come home | +1.1 XLM | The one-time address | 0.0000300 | 10:29:32 | [`78351685`](https://stellar.expert/explorer/testnet/tx/783516855dc1c22a698580798f9339add52a59eb1341a48de17a81294b036177) |
| **Get paid** | Somebody pays it 35 USDC, at the address they always had | +35 USDC | Somebody else | 0.0000100 *theirs* | 10:29:42 | [`bddbb015`](https://stellar.expert/explorer/testnet/tx/bddbb0157f66e39463c8375b5a7fead290bcc98b6acd46e9dd7a79411e53b1a9) |
| **Make my wallet** | A new wallet from one passkey. The transaction that finishes it switches its ordinary key off |  | Ordinary key | 0.0000900 | 10:29:57 | [`b4b635a1`](https://stellar.expert/explorer/testnet/tx/b4b635a116bc1b3b9649d7ec5b5abb7cfe294c8525ce2e0a323df25c654e34c3) |
| **Send with a link** | 25 XLM set aside for whoever has the link, back home in 7 days if nobody comes | −26.153487 XLM | ML-DSA-65 | 0.0034892 | 10:30:02 | [`77567f7e`](https://stellar.expert/explorer/testnet/tx/77567f7ea8a2eac87535170c73546bfc00876d4b67503630000e9cb2f4f1d64c) |
|  | The new wallet takes them | +25 XLM | Whoever has the link | 0.0000200 | 10:30:12 | [`0eed7bbd`](https://stellar.expert/explorer/testnet/tx/0eed7bbd7d6520bbbec23f102e8f6caa8f636704b19ba2a147c4d64de1a48fd5) |
| **Swap** | 500 XLM for USDC on Aquarius, or everything back | −500 XLM, +54.0647242 USDC | ML-DSA-65 | 0.0464367 | 10:30:27 | [`1eca3c1b`](https://stellar.expert/explorer/testnet/tx/1eca3c1bcebdf6be65fc750e6556c48a16ae7f87ae02bdd61d328fc8129dd87c) |
| **Lend** | 50 USDC into Blend v2.1 | −50 Blend USDC | ML-DSA-65 | 0.1178437 | 10:30:42 | [`5117f93e`](https://stellar.expert/explorer/testnet/tx/5117f93e2425694c67bba583372b9b3e9567310fc77b9187001c07a427625f99) |
|  | 20 of them back out | +20 Blend USDC | ML-DSA-65 | 0.0039430 | 10:30:57 | [`c59d1623`](https://stellar.expert/explorer/testnet/tx/c59d1623ff32aa5516534e16727fbf211f6b322b3dbf2edd009485caa41b15dd) |
| **Borrow** | 60 USDC, with 500 XLM put down in the same approval | −500 XLM, +60 Blend USDC | ML-DSA-65 | 0.1192760 | 10:31:07 | [`509353e8`](https://stellar.expert/explorer/testnet/tx/509353e8c362ee54538d09978d5a1ee090f9bf72d5f1f9010783650e51b62e83) |
|  | All of it paid back | −60.0000017 Blend USDC | ML-DSA-65 | 0.0043327 | 10:31:22 | [`79881c80`](https://stellar.expert/explorer/testnet/tx/79881c80f90fbb651c70cf91e37f1951e9d505bc639f1a3b224d900603f73fbe) |
|  | And the XLM taken back | +500.0004875 XLM | ML-DSA-65 | 0.0039325 | 10:31:37 | [`afe73087`](https://stellar.expert/explorer/testnet/tx/afe7308777cac8829d8e01c0f386a9444da34ca704b177e0f0c9037ec9e2e2c9) |
| **Add a coin** | Room for BLND, while the ordinary key stays off | +0.5 XLM | One-time key | 0.1196972 | 10:32:02 | [`34c14776`](https://stellar.expert/explorer/testnet/tx/34c14776e2c73d0eeeb80833246dbec050f3e1221556324de19056f55df3aff4) and 5 more: [1](https://stellar.expert/explorer/testnet/tx/7bbcd717ebe0de9a39d174c6774953605b8032fe8516155c32cf4413c0a28abf) [2](https://stellar.expert/explorer/testnet/tx/e07d5aa68e45db2ab0f4040823867854058ac9be60c6bd6e2eb246c81e7e297c) [3](https://stellar.expert/explorer/testnet/tx/b15963df6ea894663aeef21de76c2da39a8784fde0c242e1c4c60552ed5cc987) [4](https://stellar.expert/explorer/testnet/tx/de6545f84e37e99d57e77a6559a51a5cd957fbac77d82f2f0309794fd226829d) [5](https://stellar.expert/explorer/testnet/tx/ad224e31c071b4dde4fe8c7181c62f8c136374652eba198c6df9e533a15c00be) |
| **Collectibles** | The collection lets the wallet send its pieces |  | One-time key | 0.0534705 | 10:32:57 | [`769a061d`](https://stellar.expert/explorer/testnet/tx/769a061d4ae11a33ecd5aafc2c1db5a21ba9f115ef3cf946b13ab3d37de5fa22) and 4 more: [1](https://stellar.expert/explorer/testnet/tx/dd0336b3534c83358cc59f4aa09fc0352a77ebc8cd3110952bc98dfac0655f63) [2](https://stellar.expert/explorer/testnet/tx/1f6914adceb66eb0c7180900d2bab92a3c32152f0872865726d571a23636eae0) [3](https://stellar.expert/explorer/testnet/tx/d22f0d39a753719171b5e3ae907e7a63450f12e7377bc48ef22b4e19bb94c200) [4](https://stellar.expert/explorer/testnet/tx/a0819aa117c4c533e77e3f83b31c2b795b7171f9501a34ef873db789bdfe4315) |
|  | “Stone 43” goes to the other wallet |  | ML-DSA-65 | 0.0299001 | 10:33:22 | [`1de706a1`](https://stellar.expert/explorer/testnet/tx/1de706a1f2ed4ced61be80a47380b803538f0a81a75a7281e16f0a504694947a) |
| **Buy a coin** | Bitcoin for 25 USDC, on Stellar’s own exchange. Room for it was made on the way | +0.5 XLM, −25 USDC, +0.0004917 BTC | ML-DSA-65 | 0.1088471 | 10:34:32 | [`d64cf221`](https://stellar.expert/explorer/testnet/tx/d64cf221e067e6b93301738ce45748cf9d6b4b801d1115b6b88e728100c3bd6a) and 6 more: [1](https://stellar.expert/explorer/testnet/tx/53b24d6b047d4d1ec2be55058b48997b5426c8df2ca8daf8f7ee141293b36fe1) [2](https://stellar.expert/explorer/testnet/tx/928ebde2abed1c7b8170fcd42a297e8c73bef6fc9dbcf012c34dfdf70ccaf963) [3](https://stellar.expert/explorer/testnet/tx/11c42c5d8ff0d0e21e2296d74cdab9fa4a11740de1f7d51155e641d2ab491168) [4](https://stellar.expert/explorer/testnet/tx/e329f3816339aedf6aed5c5dca814521e1c8fb2d7abfd8364b0640cd2822c255) [5](https://stellar.expert/explorer/testnet/tx/e0371237de2fa00ceb1a314a8d1f97fe59cdd3a07eb592b7bc314c216fe6dab5) [6](https://stellar.expert/explorer/testnet/tx/150838f5ab82fe534ca14634135c7ad0ab38362c70b17c52c506161ee6f85b75) |
| **Long or short** | $100 of Bitcoin with 20 USDC, five times long at Noether | +0.5 XLM, −20.0794318 USDC | ML-DSA-65 | 0.1395006 | 10:35:42 | [`1b39d2a2`](https://stellar.expert/explorer/testnet/tx/1b39d2a2c6b83bbd83241f22267a3ea4f7dad410b6350055653ded0565a06194) and 6 more: [1](https://stellar.expert/explorer/testnet/tx/dc1102b65286e1c4d00775887b4b8697a84aa251377bb75ddca3a1a7b563172b) [2](https://stellar.expert/explorer/testnet/tx/7de7dea326dd535adb3a4bb9edce7afa09db8d01c0b06ea2ae2a10629d96122f) [3](https://stellar.expert/explorer/testnet/tx/14fdc577347be23fb56da2d0cf65323f63a5ccf1f0fa267b697471d674942816) [4](https://stellar.expert/explorer/testnet/tx/d0f4bb149c73c7b6132cf78ab83751c2bbd72bdb471d3787fbaff2c0213b67c8) [5](https://stellar.expert/explorer/testnet/tx/3129be0595cee5cc3f93679db3fdf5c8a234fea82d85948e898aa9ce9179fe42) [6](https://stellar.expert/explorer/testnet/tx/8acf22f8dce7ee19722b7f3fd4601e5190eb93b34b4bd0c21b6d9acc41ece865) |
|  | Closed again, and what it was worth is back | +19.9583903 Noether USDC | ML-DSA-65 | 0.0122091 | 10:35:57 | [`c6b0af48`](https://stellar.expert/explorer/testnet/tx/c6b0af488e1861d4a76c2681147170616d7ef062df61e19ca06af5edf743e9d1) |
| **The traders’ pot** | 12 USDC into the pot that pays Noether’s traders when they win, and earns what they lose | −12.0491958 USDC | ML-DSA-65 | 0.0345024 | 10:36:12 | [`3a617b0f`](https://stellar.expert/explorer/testnet/tx/3a617b0f6cc37ffbb8f58e133a3174a3d396fc163663a31390cbb70c5c5678f0) |
| **Up or Down** | 5 USDC on Bitcoin being higher when the five-minute round ends | −5 USDC | ML-DSA-65 | 0.3020588 | 10:36:32 | [`197dec8b`](https://stellar.expert/explorer/testnet/tx/197dec8b59a88d0259b50cf9b2fb435347d256a12d544b316b2c382ec16f757d) |
|  | The other wallet puts 5 on lower, and pays in XLM | −46.2476617 XLM | ML-DSA-65 | 0.3571568 | 10:36:47 | [`92fd6676`](https://stellar.expert/explorer/testnet/tx/92fd6676003bf8a8a391085ac6404a89537e24e9600fa730a111df131b710fa8) |
| **Other Stellar sites** | The address opens for one visit, and lets in a key made for it |  | One-time key | 0.0029098 | 10:37:17 | [`9270e4c2`](https://stellar.expert/explorer/testnet/tx/9270e4c27feeb6eddbd8b2f54f199d8ccb62d6bfc8718761288747e281c7b1ec) and 2 more: [1](https://stellar.expert/explorer/testnet/tx/24b78a3af1d0fc7d42bd68e727d61b516868fc7d16b0980afa0474e02571518f) [2](https://stellar.expert/explorer/testnet/tx/4c2503b764ea67e79a4cbd2033dff400a31e02c491a8a87077e8c88fa5aa869e) |
|  | A payment that a site asks for, signed with that key | −3 XLM | One-time key | 0.0000100 *own* | 10:37:37 | [`0181bf8c`](https://stellar.expert/explorer/testnet/tx/0181bf8ca50e5ead04b883cd5a7430bdec54e7274aa2c1af823932d334e69587) |
|  | The address closes again. This was signed before it opened |  | One-time key | 0.0001700 | 10:38:27 | [`b7adde75`](https://stellar.expert/explorer/testnet/tx/b7adde757d3bfdb309835f1b762ae63d06cc1fad945f0b1d37bc17cd57f91833) |
| **Backup words** | 24 words become a second key of their own |  | ML-DSA-65 | 0.1037820 | 10:38:47 | [`705fb28e`](https://stellar.expert/explorer/testnet/tx/705fb28ed035a0a5bacfac04ff3b909fdc78accdb74fce13e5ef66a9f27627b0) |
| **Another device** | A laptop joins with its own key, by a link that works once |  | ML-DSA-65 | 0.1038863 | 10:39:07 | [`0cad4032`](https://stellar.expert/explorer/testnet/tx/0cad4032a25ef131966aaf7f7b21412170cadd6938923e3bdbb4e76388bec660) |
|  | The laptop pays, with its own key | −2 XLM | ML-DSA-65 | 0.0033199 | 10:39:22 | [`e677b0d4`](https://stellar.expert/explorer/testnet/tx/e677b0d4d3a4e4480c3aaa6d60702a6423cd3c7085b968561ba119de525b1aa5) |
| **Shut out a device** | The laptop is lost, so its key goes |  | ML-DSA-65 | 0.0041114 | 10:39:52 | [`4f8f49f1`](https://stellar.expert/explorer/testnet/tx/4f8f49f116590735bb2705d685c419109e6a9b55057813bc324f37b1851655cf) and 2 more: [1](https://stellar.expert/explorer/testnet/tx/a59d9484ea003ab8e281479bf53cd19f1c63789c941f07d64297211a87b21eb2) [2](https://stellar.expert/explorer/testnet/tx/8e0bf296d33a9ace8430defe4f19dc651839acfca90d760b217a0d26b57c1a13) |
| **To another network** | 12 USDC to an address on Arc, through Circle’s CCTP ([on Arc](https://explorer.testnet.arc.io/tx/0x06aa6e465418c0f7a647f04fa8297d5108e03725b6c950ab02bc324bc88a3834)) | −12 USDC | ML-DSA-65 | 0.0048583 | 10:40:42 | [`1235c998`](https://stellar.expert/explorer/testnet/tx/1235c998a5d80f0e63f5efbba2763996ad83bffe072801e205fa66baf0dad1f3) |
| **From another network** | 5 USDC home from Arc, to the same Stellar address ([on Arc](https://explorer.testnet.arc.io/tx/0x27bf92b49920a7fd4e4c074209717d44f98d8ceca8fb82f2039318c1db8af398)) | +5 USDC | Somebody else | 0.0052181 | 10:41:22 | [`3ad4f5d2`](https://stellar.expert/explorer/testnet/tx/3ad4f5d20b81f9750d891d7f4c81d7b5bf3b84ea50d2c3faf1ac27cd72e510c0) |
| **Up or Down** | Bitcoin was lower, so the other wallet gets paid. Nobody had to ask | +9.85 USDC | Nobody has to | 0.0021645 | 10:50:32 | [`2d3eef4b`](https://stellar.expert/explorer/testnet/tx/2d3eef4b7bd69c55493e691531c7aba2a0edac511d20752356cd0e1e0edc5721) |
| **Leaving** | The other wallet goes back to an ordinary key, and out of Stillmine |  | One-time key | 0.0010166 | 10:50:57 | [`7aa0aee1`](https://stellar.expert/explorer/testnet/tx/7aa0aee19a72a6866aaad7bb9d7fc72a1bec9110a381e72a1efe0b8686b1068e) and 2 more: [1](https://stellar.expert/explorer/testnet/tx/1bce388ea2b3e4af1f79ec3d66a82736a3303904da8d86636a20bc0200f86841) [2](https://stellar.expert/explorer/testnet/tx/d923e15ecc9f7efb6cfbe7b1105987acc8e9c978c6985d6c7aa9807e75607a89) |

**Who said yes**

| | |
|---|---|
| *ML-DSA-65* | The wallet’s quantum-safe key. Stellar checked the signature inside the guard |
| *One-time key* | A change of the address itself. First the quantum-safe key stores the next way in. Then a way in that was agreed to earlier lets in a key that only the quantum-safe key could read, that one makes the change, and it’s taken off again. [How that works](#changing-a-locked-address) |
| *Ordinary key* | The address’s own first key, before it was switched off |
| *Somebody else* | A person who pays it, an exchange’s one-time address, or whoever has the link |
| *Nobody has to* | A round that’s over is paid out by its contract. Our server pressed here, and anybody may |

“And 4 more” are the other transactions of the same change, in their order. All 65 together cost 2.1401225 XLM in fees, and [our server paid](#what-it-costs) for 60 of them. The other five: what its ordinary key did first, before the switch, and the payment that the site wrote (both *own*), the person who paid it (*theirs*), the link, whose one-time address brings its own fee, and the round’s payout, which has an account of ours to itself.

**What stood in for what.** A program presses here, so nobody’s face is asked: its passkeys are random bytes in memory, and everything after that is the wallet’s own code. The exchange, the site and the person on Arc are accounts of ours that behave like one. Blend’s pool on Testnet has a dollar of its own, so right after the first step another account of ours borrowed 100 of them for the address. The table calls them Blend USDC. Noether has a dollar of its own there too, Noether USDC. The swap’s USDC is Circle’s, and so are the dollars in the round. The Bitcoin is the one that stands in for the real coin on Testnet, bought at Bitcoin’s real price. The address stays open for a site for 45 seconds here, and for about ten minutes in the app. A real site, Stellar’s Laboratory, is under [Other Stellar sites](#everything-stillmine-does), and real passkeys are in [How each part was tried](#how-each-part-was-tried).

**And what Stellar or the guard refused,** in the same run. A refused payment leaves no transaction:

| | What was tried | The answer |
|---|---|---|
| **The switch** | The ordinary key tries to pay afterwards | `tx_bad_auth` |
| **Shut out a device** | The lost laptop tries to pay | `key-removed` |

## Look round without signing up

[**stillmine.xyz/try**](https://stillmine.xyz/try) opens a wallet of ours, a real one with real Testnet transactions. It’s the live wallet, and not a film of it: open every page, type a payment, get a price for a swap. Only our passkey can spend. [**Make my wallet**](https://wallet.stillmine.xyz) gives you your own in about 20 seconds, with free coins.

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

This is the real payment of 20 USDC from [the run above](https://stellar.expert/explorer/testnet/tx/3bf48d6da746810570ab70bfbfe7d9e64c00bc44c05e216c8ca6cf8bead8a2d7). Its approval was written in block 6,537,858, and the money moved in block 6,537,859.

```mermaid
sequenceDiagram
    autonumber
    actor You
    participant Device as Your device
    participant Server as Our server
    participant Stellar
    participant Guard as Your guard, on Stellar
    You->>Device: Pay 20 USDC to GCAL…2UUO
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
    Stellar-->>Device: Yes, in block 6,537,859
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
signed by        CAWJ…MUXX                              the guard. An approval for one guard fits no other
nonce            153361930388771190                     Stellar takes it once
last block       6537882                                24 blocks after it was written, about two minutes
call             guard.run(
  number           { made: 6537858, random: b5d251f9f11b410ec76e1869f5efadad }
  coins            []                                   a payment brings nothing back, so nothing is named here
  calls            [ USDC.transfer_from(
                       spender   CAWJ…MUXX              the guard
                       from      GDQT…XK6P              your address
                       to        GCAL…2UUO              the person
                       amount    200000000 ) ]          20 USDC, in ten-millionths
```

All of it becomes 32 bytes with SHA-256, and those are signed with ML-DSA-65 for the purpose `stillmine/approve/v1`. Change one letter of the address or one digit of the amount and the 32 bytes are different, so the signature is worth nothing.

A swap names what goes in and the least that must come out. [The one from the run](https://stellar.expert/explorer/testnet/tx/1eca3c1bcebdf6be65fc750e6556c48a16ae7f87ae02bdd61d328fc8129dd87c) says: take 500 XLM, at least 53.5240770 USDC has to be there afterwards, and the only call is to Aquarius’s router. If less arrives, the guard answers `TooLittle` and Stellar undoes everything.

**The device writes the approval itself.** It never signs one that it was handed. It also tries every action out first, and if Stellar’s answer holds anything that you didn’t ask for, it stops before your passkey is asked: [`chain/approval.ts`](packages/core/src/chain/approval.ts).

### Paying an exchange

An exchange needs a memo, the few digits that say whose deposit it is. A contract’s transfer can’t carry one. So the money goes through an address that exists for a few seconds:

1. **Your approval opens it,** and names exactly what goes there: [the 5 XLM and 1.1 XLM](https://stellar.expert/explorer/testnet/tx/251143f4bfd9589b25783070769f685ab290c67e136188c729fb39a8245f373e) for the address to exist. The 1.1 are only lent.
2. **The same look or touch signs the rest,** with a key your device makes for this one payment: a paper that pays the exchange with your memo, and a paper that brings everything home.
3. **Our server sends the first.** [The exchange has its 5 XLM and the memo](https://stellar.expert/explorer/testnet/tx/783516855dc1c22a698580798f9339add52a59eb1341a48de17a81294b036177), the address closes, and the 1.1 XLM come back to you.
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

**The last one, operation by operation.** [`194574dc`](https://stellar.expert/explorer/testnet/tx/194574dcb3dbb1df0febb1c03b299aaa9a622f1d029b3db1c56246ffefec5815) has seven, and every one is `set_options`:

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

### A round of Up or Down, minute by minute

```text
        betting is open            closes          starts                      ends
  ├──────────────────────────────────┤───── 5 min ───┤──────── 5 min ─────────────┤
  everybody meets in the same round   the price to    who’s ahead moves            Reflector’s price of
  the pot and both sides are public   beat is made    with every price             this moment decides
```

**Why betting closes five minutes before the start.** Reflector’s price of a moment is the average of the five minutes before it. If somebody could still bet in those minutes, they’d have seen part of the answer. So the last bet comes before the first second that counts.

| What could go wrong | What the contract does |
|---|---|
| The public price is late, missing, or just jumped as far as it can in one step | It takes no bets: `NoPrice`, `Jumping` |
| The round starts in the middle of such a jump | Everybody gets their money back |
| The start and the end cost exactly the same | Everybody gets their money back |
| Nobody bet on the other side | Everybody gets their money back as soon as betting closes |
| Reflector stops for good | Everybody gets their money back after a day at most |
| Somebody’s address can’t take dollars any more | Theirs waits under their address, and nobody else has to wait for them |
| Our server is gone | `pnpm settle testnet` pays every round of the last week. It asks only Stellar, and whoever runs it can’t take anything: [`tools/settle.ts`](apps/api/tools/settle.ts) |

**A round, worked out.** There’s $60 on Up and $40 on Down, and $10 of the 60 are yours. Bitcoin is higher at the end:

```text
the other side        $40.00
we keep 3% of that    − 1.20
to share              $38.80
your part of Up       10 ÷ 60
you get               10 + 38.80 × 10 ÷ 60  =  $16.47
```

[`rounds/src/lib.rs`](contracts/rounds/src/lib.rs) (`share`) · the same sums on the page: [`core/src/rounds/check.ts`](packages/core/src/rounds/check.ts)

### A stop that holds while you sleep

| | At Zenex, on Lumens, on Mainnet | At Noether, on 14 coins, on Testnet | On Lumens, in a contract of your own |
|---|---|---|---|
| **Who holds the trade** | Zenex’s market, under your guard. The money you put in lies in its contract while the trade is open | Noether’s market, under your guard | A small contract that belongs to you. Its loan comes from Blend |
| **Who watches the price** | Zenex’s own machine, also while our server is off | Noether’s keepers, also while our server is off | Our server, as soon as there’s a new price. A minute later anybody may, for a small thank-you |
| **What it may sell for** | The signed price that Zenex brings at that moment | Noether’s signed price of that moment | Never more than 1% under the public price at first, and at most 3% if the market keeps running |
| **Where the money goes** | To your guard, and the guard sends it to your address and nowhere else (`home`) | The same: to your guard, and home from there | To your address and nowhere else |

**In a contract of your own, nobody can push the price to make your stop go off and win by it.** Whoever does has to pay the exchange’s fee twice, and your contract sells so little at a time that what they’d win back is less than that. The rest follows in the next blocks: [`pockets/src/lib.rs`](contracts/pockets/src/lib.rs) (`room`), and the test that tries it, `pushing_the_price_and_pressing_costs_more_than_it_brings`.

### Where a trader’s results come from

Nobody types in how well they did. One function works it out from the address’s own history on Stellar, and the leaderboard, a person’s page and a single trade all use that one: [`market/results.ts`](packages/core/src/market/results.ts).

| What somebody could try | What it brings them |
|---|---|
| Sell coins they were sent, and call it a win | Nothing. What nobody saw them buy isn’t counted |
| Move a losing coin to another wallet | It’s closed at that minute’s price, so the loss stays |
| Sell to a friend at a silly price | A price more than 2% better than the public one counts as the public one |
| Trade with themselves, back and forth | Three times in and out within five minutes, for nearly the same, and they have no place |
| Keep a losing trade open, so nobody counts it | It counts as it stands. An open win doesn’t |
| Let a robot trade | More than 14 trades a day have no place |
| Get lucky once | It takes five finished trades, from ten dollars each |
| Call themselves by somebody else’s name | Names that look alike are refused, in one alphabet at a time, and somebody’s old name stays theirs for 30 days after they pick another one |

**A page is a sentence, signed with ML-DSA-65.** “People may see this page, under this name”, for a purpose of its own, `stillmine/say/v1`, so that signature can never move money. Our server looks up in your guard on Stellar whether that key is yours: [`social/say.ts`](packages/core/src/social/say.ts).

## The contracts

**Two of them keep every wallet:** a guard for each one, and the factory that makes them. The guard’s rules are 354 lines, the factory 94, and the types and messages they use 183: 631 lines of Rust, comments and all.

**Three more are for trading,** and a wallet that never trades never touches them: [Up or Down](#up-or-downs-contract) in 487 lines, and [a long or short in a contract of your own](#a-long-or-short-in-a-contract-of-your-own) in two contracts with 1,441. None of the five has an admin. A guard’s code changes only with its own wallet’s two approvals, and the other four can’t be changed by anybody.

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
| `home(coin)` | Sends what somebody else paid to the guard to its owner’s address. A stop that goes off while you sleep pays the guard, and this brings it home | Nobody. It can’t go anywhere else |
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

### Up or Down’s contract

Nine functions, and not one is only ours: [`rounds/src/lib.rs`](contracts/rounds/src/lib.rs).

| Function | What it does | Who may |
|---|---|---|
| `bet(who, round, up, down, to)` | Puts dollars on one side or both, until betting closes. Where the money goes back to is part of what’s approved | Whoever’s money it is |
| `end(round)` | Reads the price of the start and the end, and decides. Once it’s decided, it stays that way | Anybody |
| `pay(round, people)` | Sends each of them what’s theirs, twenty in one step. Whoever was paid already is skipped | Anybody |
| `collect(to)` | Sends an address what it couldn’t take before | Anybody. It goes nowhere else |
| `mark(coin, time)` | Writes a public price down for good, because Reflector forgets it after 21 hours | Anybody |
| `pot`, `stakes`, `unpaid`, `terms` | Only read | Anybody |

One person can be in 20 rounds at once, with 1 to 1,000 dollars in each on Testnet. **Every unit that goes in comes out again:** a test plays thousands of random rounds and adds them up, `every_unit_that_goes_in_comes_out_again`.

### A long or short in a contract of your own

On most exchanges everybody’s money lies in one place. Here each person has a small contract, a pocket, and only their trade is in it. So nobody’s loss can touch anybody else’s money, and whoever finds a mistake in one trade finds nothing else behind it.

It’s for Lumens on Mainnet, one or two times, from $10. For more times there’s [Zenex](#long-or-short), and the wallet opens a trade here when Zenex takes no new ones.

- **It opens as a whole or not at all.** For a long at two times Blend lends the other half, the exchange turns it into Lumens, and those are put down for the loan, all in one step.
- **It closes the same way backwards.** If Blend can’t lend for that moment, it closes bit by bit instead.
- **Its money has one way out:** your address. That holds for whoever presses.
- **Nobody can change it.** [`pockets`](contracts/pockets/src/lib.rs) makes them and has no admin. A better one would come from a new contract beside it, and yours closes where it was opened.

On Mainnet: [$20 short on Lumens with $10](https://stellar.expert/explorer/public/tx/9dd2e4c50da7900aa3c7b219bc1a5ec047222e80dd9c11e08886497384b16ea6), and [closed again](https://stellar.expert/explorer/public/tx/a01957a88c1cd349a6f721d425dd28b9d4275c229c46575393e576ddde3cb3cc). `pnpm prove:pocket` tries every part of it with real transactions on Testnet. The code: [`margin/src/lib.rs`](contracts/margin/src/lib.rs), and Blend’s sums in [`margin/src/blend.rs`](contracts/margin/src/blend.rs).

[Where they are on Mainnet and Testnet, and how to compare the code](#proof).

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
| Let a second call fail and keep the first one’s money | Both are undone, and the number with them | `a_refused_second_call_undoes_the_first_payment_and_its_mark` |
| Come back with a device that was shut out, to store a way in or add a key | Refused | `a_removed_device_cannot_store_a_safe_or_let_itself_back_in` |
| Send home what’s in the middle of an action, to anybody else, or before there’s an owner | Refused, or it goes to the owner | `nothing_goes_home_in_the_middle_of_an_action`, `what_lands_on_the_guard_goes_home_and_nowhere_else` |
| Reach a real coin through a coin that lies | Refused | `a_fake_coin_cannot_reach_a_real_one` |

The others hold what must work: `the_owner_pays_from_the_same_address`, `the_check_gives_its_reason`, `a_payment_bigger_than_the_balance_does_not_use_up_its_number`, `a_full_guard_fits` with ten keys and four ways in, `whoever_leaves_takes_every_permission_back`, and `every_step_stays_well_under_what_we_pay_for_one`.

<details>
<summary><b>What was tried against Up or Down</b>, 19 tests in <code>rounds.rs</code></summary>

| What somebody could try | What happens | The test |
|---|---|---|
| Bet a moment too late, or on a round that isn’t next | Refused, by Stellar’s own clock | `betting_closes_by_stellars_clock`, `only_rounds_that_are_on_the_clock` |
| Bet while the public price is late or has just jumped, and so know more than the others | Refused | `no_bets_while_the_public_price_is_late_or_jumps` |
| Win because the round began in the middle of a fall that everybody saw | Everybody gets their money back | `a_start_in_the_middle_of_a_fall_gives_everything_back` |
| Be paid twice | The second time does nothing | `nobody_is_paid_twice` |
| Stop everybody’s money with an address that can’t be paid | The others are paid, and that one’s waits | `one_who_cant_be_paid_stops_nobody` |
| Have it paid to a place that nobody can take it from | Refused before the bet | `never_paid_to_where_nobody_gets_it` |
| Wait until Reflector has gone, so the money stays inside | It comes back | `a_feed_that_stopped_gives_everything_back_after_a_day`, `a_feed_that_is_gone_keeps_nobodys_money` |
| Find a sum where the contract owes more than it has | Thousands of random rounds, and none | `every_unit_that_goes_in_comes_out_again` |

And with a real guard and a real ML-DSA-65 key: `a_quantum_safe_wallet_bets_and_is_paid_at_its_address`. [`contracts/tests/src/rounds.rs`](contracts/tests/src/rounds.rs)

</details>

<details>
<summary><b>What was tried against a long or short in a contract of your own</b>, 28 tests in <code>trades.rs</code></summary>

| What somebody could try | What happens | The test |
|---|---|---|
| Push the price, press somebody’s stop, and buy cheap | It costs them more than it brings | `pushing_the_price_and_pressing_costs_more_than_it_brings` |
| Press it before our server does | They wait a minute, and may only sell a little at once | `a_stranger_waits_a_minute_and_sells_little` |
| Put money in the pool for a moment, so that more may be sold | It gives no more room | `a_pool_that_swells_for_a_moment_gives_no_more_room` |
| Use an old approval on a trade that has changed | It does nothing | `only_its_owner_changes_it_and_an_old_approval_does_nothing` |
| Open one that would end at once | Refused | `nothing_opens_that_would_end_right_away_or_pays_too_little` |
| Set a stop where it couldn’t be sold any more | Refused | `a_stop_stands_where_it_can_be_kept` |
| Let the exchange and the price fail, so it can’t be closed | It closes without them, with the dollars it owes | `it_closes_without_the_exchange_and_without_a_price` |
| Wait until Blend stops lending, so it can’t be closed | It closes by hand and by its stop, with Blend’s own code on ice or frozen | `it_closes_while_blend_lends_nothing` |
| Pass a contract off as somebody’s pocket | Only those the maker knows count | `everybody_has_their_own_pocket_and_only_those_count` |

And `whatever_happens_the_sums_hold` plays random trades at random prices to their end. [`contracts/tests/src/trades.rs`](contracts/tests/src/trades.rs)

</details>

And on Stellar itself, with real transactions: `pnpm prove:thief` tries what a stranger without a key can do, and `pnpm prove` makes a new address and lets its real old key try to pay. Stellar answers `tx_bad_auth`.

### The $500 bounty

**We’ll publish a wallet’s secret key, with 500 USDC behind it.** It opens on Mainnet, at [stillmine.xyz/bounty](https://stillmine.xyz/bounty), and until then the page says “Soon”.

| | |
|---|---|
| **What’s in it** | 500 USDC, in one Stillmine wallet on Stellar |
| **What you get** | Its address and its secret key |
| **How you win** | Move the USDC out. It’s yours, and you don’t have to ask |
| **How long** | 14 days |
| **What we do** | Nothing. We don’t open the wallet until it’s over |
| **Not allowed** | Going after people, our servers or anybody else’s wallet |
| **Look out** | Never send anything to that address. Nobody from us will ask you to |

It’s the shortest way to say what the guard is for: the key that opens every other Stellar account opens nothing here. The key and even the address stay on the server until that minute, and are nowhere in the code: [`api/src/bounty.ts`](apps/api/src/bounty.ts), [`front/hack/page.tsx`](apps/web/src/front/hack/page.tsx). [The same in the docs](https://docs.stillmine.xyz/check/bounty).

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
| Press what anybody may press: a round that’s over, a stop that’s reached, money that comes home | Decide who won, choose where money goes, or press a stop before its price is there |
| Keep the list of who shows their page, and work out their results | Show a page nobody signed for, or make up a trade: each one names its transaction |

**What it carries is one list.** It takes eleven kinds of action and reads each call itself, argument by argument. A payment has to take from the wallet’s own address, a swap has to go to the one exchange we know with the same least amount in both places, a bet has to be paid out to the wallet’s own address, and a guard has to run our own code. Anything else is refused before it costs anything: [`carry/allowed.ts`](apps/api/src/carry/allowed.ts).

**A crowd can’t empty it.** Payments, safety, new wallets, dollars coming in and renewals each have a budget of their own. When payments have used up theirs, a lost device can still be shut out, and a renewal still goes out: [`settings.ts`](apps/api/src/settings.ts).

**When the wallet you bring is on a phone, our server asks it,** because a phone stops our page while you’re in the other app. It writes what that wallet shows you, so read it there. What comes back has to be exactly what was asked for, signed by that address, and your page checks the result on Stellar itself: [`api/src/phone`](apps/api/src/phone).

**It writes down before it sends.** Every approval is saved before the first try, in SQLite on one disk. If it’s killed right after, it goes on where it was.

<details>
<summary><b>What you can ask it</b></summary>

| | What it’s for |
|---|---|
| `POST /:network/actions`, `GET …/:id`, `POST …/:id/way` | Take an approved action, say how it stands, and choose for money that an exchange wouldn’t take |
| `POST /:network/wallets`, `/tidy`, `/allow`, `/lock` · `GET …/permissions/:address` | Make a guard, put an old address in order, tie it to its guard, switch the old key off |
| `POST /:network/changes`, `GET …/:id`, `POST …/:id/off` | Carry a change of a locked address, and end one early |
| `POST` and `GET /:network/pairs/:place` | The place where two devices meet, once, for 15 minutes |
| `GET /:network/safes/:guard`, `/renewals/:address` | The encrypted ways in, and a copy of the renewals |
| `POST /:network/across`, `…/:id`, `GET …/:id`, `/coming/:address` | Dollars on their way from another network |
| `POST /:network/sites`, `GET`, `POST /:network/site/:what` | Other Stellar sites, by WalletConnect |
| `GET /:network/phone-apps`, `POST /:network/phones`, `/phone/:what` | A wallet on a phone that an address is brought from |
| `GET /:network/home/:address`, `/money/:address`, `/history/:address`, `/moves/:address` | What Home and Activity show, in one answer. If it’s down, the device asks Stellar |
| `GET /:network/chart`, `/worth`, `/traded`, `/quotes`, `/rates`, `/coins`, `/known/:two` | Prices, currencies, coins, and who’s known behind an address |
| `GET /market`, `/market/line/:id`, `/candles/:id`, `/coin/:id`, `/trades/:id`, `/logo/:id`, `/glance` | The one list of everything with its price, a coin’s own page, and what a widget shows. The same answer for everybody, so the question says nothing about who asks |
| `GET /ways`, `/way-logo/:by` | What each place to earn brings, and what it brought before |
| `GET /:network/rounds`, `…/:name/who`, `/rounds/:coin/:minutes/earlier`, `POST …/:name/pay/:who`, `/collect/:to` | Rounds of Up or Down as they stand, and pressing for somebody’s money |
| `GET /:network/trades/:guard` | How a long or short ended. A market forgets a trade once it’s closed, and we don’t |
| `GET /social/live`, `/social/person/:address`, `/:network/people/…`, `POST …/say`, `/off`, `/follow`, `/copied` | Social: what’s traded right now, a person’s page, the leaderboard, and showing or hiding your own page |
| `POST /alerts` | A price somebody wants to hear about. The coin, the price and where to send it, with no name and no address |
| `GET` and `POST /:network/collectibles/:address`, `GET …/picture/…`, `…/logo/…`, `/wallet-logo/:id`, `/site-logo/:host` | Pictures, so whoever hosts them doesn’t learn who looked |
| `POST /:network/test-money`, `/:network/coins` | Free Testnet coins, and a coin’s contract for whoever adds it first |
| `/live` | The open line that tells a wallet at once that money came |
| `POST /messages`, `GET /messages/key` | Turns the messages of a phone or a browser on and off |
| `GET /bounty` | When the bounty opens, and from then on its address and its key |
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
| **Money in a round** | `pnpm settle testnet` ends every round of the last week and sends everybody theirs. Anybody can run it, and it can’t send money anywhere else |
| **An open long or short** | At Zenex and at Noether its stop still goes off. A pocket’s stop can be pressed by anybody, and the money goes to your address |

### What anyone learns about you

- **Everybody:** your address and every payment. Stellar is a public record.
- **Whoever looks at your page in Social,** if you turned it on: your address, your name there and your trades. Never what you have, who you pay or who you follow.
- **Our server:** your address, your guard and what it carried. No name unless you show a page under one, no e-mail address, no phone number. Visitors’ internet addresses are scrambled, and deleted after 8 days. Saved people, settings and names of wallets stay on your device. Whom you follow does too, until your own page is public: then a scrambled mark for each of them is kept, to count followers.
- **Whoever hosts a picture:** nothing. Pictures come through our server.
- **Apple and Google:** what a notification says, if you turn them on. Your addresses and sites are in it only as marks that nobody but your phone can read: [`wallet/marks.ts`](packages/core/src/wallet/marks.ts).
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
| **The same payment twice** | You paid the same amount there a moment ago? It asks **Pay again?**, says when that was, and the slide says so too. The first time you pay somebody, it suggests a small amount first | [`send/check.tsx`](packages/ui/src/wallet/send/check.tsx) |
| **A payment link that isn’t what it says** | A link can say which site it’s from. The wallet asks that site. If they don’t confirm it: **Don’t pay this.** If they can’t be reached: **Don’t pay yet** | [`send/opening.tsx`](packages/ui/src/wallet/send/opening.tsx) |
| **Pay a MetaMask or Phantom address** | Paste an address from Ethereum’s family or Solana into **Pay**. It asks which network, shows what each one costs, and opens the bridge with the address filled in. The USDC arrives there | [`send/who.tsx`](packages/ui/src/wallet/send/who.tsx), [`across/places.tsx`](packages/ui/src/wallet/across/places.tsx) |
| **Type it in your own money** | Naira, euros, reais or any of 20 currencies. It works out the coin | [`pay/figure.tsx`](packages/ui/src/wallet/pay/figure.tsx) |
| **Pay an exchange** | The memo is asked for when it’s needed, and what an exchange refuses comes home | [`chain/helper.ts`](packages/core/src/chain/helper.ts) |
| **Send with a link** | For somebody without a wallet. Whoever opens it first can take it, and make a wallet with it. If nobody does, it comes home on the date you picked, by itself | [`chain/link.ts`](packages/core/src/chain/link.ts) |
| **Get paid** | Your code, or a code and link that ask for an amount and say what it’s for. They’re Stellar’s own payment links (SEP-7), so other Stellar wallets can pay them, and Stillmine can open theirs. The page says so when the money lands | [`paid/index.tsx`](packages/ui/src/wallet/paid/index.tsx) |
| **Add money** | 10,000 free XLM on Testnet, once a day. From another Stellar wallet, from another network, and on Mainnet from an exchange, with what to fill in there line by line | [`topup/`](packages/ui/src/wallet/topup), [`test-money.ts`](apps/api/src/test-money.ts) |
| **Take money out** | To a person or a wallet, to another network, or to an exchange | [`topup/`](packages/ui/src/wallet/topup) |
| **Receipts** | Every payment has one, with what it was worth that day, a code and a link to the public record. Share it as a picture | [`send/receipt.tsx`](packages/ui/src/wallet/send/receipt.tsx) |
| **People** | Saved on your device, with everything between the two of you | [`person/`](packages/ui/src/wallet/person) |

</details>

<details>
<summary><b>Money</b>: balance, graph, coins, collectibles, history and search</summary>

| | What happens | Where |
|---|---|---|
| **Home** | What you have in your own currency (20 of them), and its graph. Touch the line to see what you had that day and who paid. Your watchlist, what moved most, and whatever is open right now. One press hides every amount | [`home.tsx`](packages/ui/src/wallet/home.tsx), [`line.tsx`](packages/ui/src/wallet/line.tsx) |
| **The plus** | Everything that can be started, one press away on every page: pay, get paid, swap, bridge, Up or Down, long or short, earn. While a round runs, its time is a ring round the plus | [`plus.tsx`](packages/ui/src/wallet/plus.tsx) |
| **Coins** | Up to 40, any coin on Stellar. A coin with nothing left in it can be removed, and Stellar’s deposit comes back to you | [`adding/`](packages/ui/src/wallet/adding) |
| **Collectibles** | See them, send them, and pick which ones are on Home. One that wasn’t found comes in by its link | [`wall.tsx`](packages/ui/src/wallet/wall.tsx), [`item.tsx`](packages/ui/src/wallet/item.tsx), [`adding/missing.tsx`](packages/ui/src/wallet/adding/missing.tsx) |
| **Activity** | Stellar’s own record in words, with our server or without it. Filter it, search it, save a year as a file | [`read/activity.ts`](packages/core/src/read/activity.ts) |
| **Money in and out** | What came in above the line and what went out below it, for each of the last seven days, thirty days or twelve months. A swap counts as neither | [`inout.tsx`](packages/ui/src/wallet/inout.tsx) |
| **Search that does it** | ⌘K, then type it the way you’d say it: “20 to Ada”, “ask Bayo for 5”, “100 xlm in usdc”, “long btc 5x 20”. It’s ready to approve. It understands all six languages, finds people, payments and every coin on the market, and changes settings on the spot | [`read/sentence.ts`](packages/core/src/read/sentence.ts) |
| **What needs you now** | Home shows one thing at a time, the most urgent first: a loan at risk, a payment nobody took, a device that was shut out, a site that waits for an answer, dollars on their way, no backup yet | [`need.tsx`](packages/ui/src/wallet/need.tsx) |
| **Shown around** | Five things on the first visit, on the real screen. Again whenever you like, from Settings or by typing it | [`tour/`](packages/ui/src/wallet/tour) |
| **For everyone** | Six languages, picked from your device or by hand, with Arabic from right to left. Digits typed in Arabic, Persian, Hindi or wide letters are understood in amounts. Light and dark, by keyboard, and with less movement for who asks for it | [`locales/`](packages/ui/src/locales) |

**It looks out for you**

| | |
|---|---|
| **A friend’s name that leads somewhere new** | You saved `ada*site`, and today it gives another address. The wallet stops, shows the old one and the new one side by side, and tells you to ask Ada first: [`pay/payee.ts`](packages/ui/src/wallet/pay/payee.ts) |
| **Money that would be lost** | A contract that isn’t there, a coin’s own contract, or a guard can’t give money back. It’s refused before you approve: [`people/look.ts`](packages/core/src/people/look.ts) (`whatIs`) |
| **A secret in the wrong place** | Paste backup words or a secret key into search and they’re wiped at once, with a warning. They aren’t kept or sent anywhere: [`find/index.tsx`](packages/ui/src/wallet/find/index.tsx) |
| **A site that isn’t who it says** | WalletConnect tells where a page really is. If the name doesn’t match, you see both. One that’s on its list of thieves is turned away: [`api/src/sites`](apps/api/src/sites/index.ts) (`whoIs`) |
| **Crumbs from strangers** | Thieves send a tiny payment from an address that looks like your friend’s, and hope you copy it. Payments under a cent from somebody you never paid are counted and not listed: [`read/activity.ts`](packages/core/src/read/activity.ts) (`isTiny`) |
| **An address that looks like one you know** | Said before you pay, letter by letter: [`people/index.ts`](packages/core/src/people/index.ts) (`looksLike`) |
| **An address people reported** | Before you pay, the wallet looks whether an address was reported for fraud, was given up by its owner, or belongs to an exchange that only pays out from it. Those are refused, and an exchange that needs a memo is asked about. Our server hears two characters of a fingerprint that many addresses share, and never whom you’re paying: [`read/known.ts`](packages/core/src/read/known.ts) |
| **A coin with strings attached** | Before you add one it says when its maker can freeze it or take it back, has to say yes first, or was reported for fraud: [`adding/index.tsx`](packages/ui/src/wallet/adding/index.tsx) |
| **When Stellar’s account service is down** | The balance is read from the ledger itself. If one coin can’t be accounted for, it shows nothing instead of a wrong number: [`read/ledger.ts`](packages/core/src/read/ledger.ts) |
| **A file for the tax office** | A year of payments as a table. Text that starts like a formula is made plain text, so a coin’s name can’t run anything in a spreadsheet: [`read/activity.ts`](packages/core/src/read/activity.ts) (`asFile`) |
| **Your own Stellar server** | Type one in under Settings. It’s used for reading and sending. Whether a payment failed or an address is safe is still asked of the public ones, because a server that lies could make you pay twice: [`reach.ts`](packages/core/src/reach.ts) |
| **A collectible nobody asked for** | Kept apart, and its picture comes through our server, so its maker doesn’t learn who looked: [`items.ts`](packages/ui/src/wallet/items.ts), [`api/src/collectibles.ts`](apps/api/src/collectibles.ts) |
| **Seven places and six** | Stellar counts dollars to seven places and Circle to six. What can’t go across stays with you, and it’s taken off before you approve: [`across/circle.ts`](packages/core/src/across/circle.ts) (`whole`) |
| **Three kinds of USDC on Testnet** | Blend’s pool and Noether each have a dollar of their own there. The wallet keeps them apart, and changes one into the other in the same approval when you need it |

</details>

<details>
<summary><b>The market</b>: every coin with its real price, and a page of its own</summary>

| | What happens | Where |
|---|---|---|
| **Explore** | What moves right now, and how many coins are up over a day, a week, a month or a year. Then coins, real assets, Up or Down, perps, places to earn and Stellar sites, each with its real logo and price. Filter them (starred, on Stellar, memecoins, new), order them by most traded, moved or held, and hold a row to star it | [`explore/`](packages/ui/src/wallet/explore) |
| **One list** | Our server makes it once a minute, and it’s the same for everybody. A coin of Stellar’s has the price people really paid for it on Mainnet. Bitcoin, Ether, Lumens, stocks, metals and other large ones have the price of the biggest open order book, Hyperliquid’s, and Stellar’s own when that one is silent. A coin that’s hardly traded has no price, and the page says so | [`api/src/market`](apps/api/src/market) |
| **A coin’s page** | A line or candles, from a minute to a week each, held and pulled with a finger. **Overview** with its market cap, its volume day by day and its highest ever, **Holders** with how much the largest ones have, **Trades** with how much was bought and how much sold, and **Safety:** is it the one people mean, who made it, can they freeze it or take it back | [`wallet/market`](packages/ui/src/wallet/market) |
| **What traders look at** | Moving average, Bollinger’s bands, RSI, volume and MACD over the candles, as you left them. Your own buys and sells are dots on the line | [`market/signals.ts`](packages/core/src/market/signals.ts), [`market/graph.tsx`](packages/ui/src/wallet/market/graph.tsx) |
| **Buy and Sell** | An amount in your own money or in the coin, one slide, and what’s left of your money stays in sight. A coin you never had gets its place in the same approval | [`market/trade.tsx`](packages/ui/src/wallet/market/trade.tsx) |
| **A copy of a famous coin** | “This isn’t the BTC from …”, and a button that opens the real one | [`api/src/market/copies.ts`](apps/api/src/market/copies.ts) |
| **Tell me at a price** | Pull a line on the graph, type it, or take one of the steps. 20 at once, from 2% of today’s price to 20 times it. It goes off once, by a message on the website, in Chrome or on the phone | [`market/alert.tsx`](packages/ui/src/wallet/market/alert.tsx), [`messages/web.ts`](apps/api/src/messages/web.ts) |
| **The phone’s widgets** | One coin, or your watchlist, in Swift and Kotlin. In your language and currency, light, dark and right to left. A press opens that coin’s page, and it never knows an address: [on your home screen](#on-your-home-screen) | [`modules/glance`](apps/mobile/modules/glance), [`mobile/src/glance.tsx`](apps/mobile/src/glance.tsx) |
| **A shared coin** | A short link whose picture shows the coin’s day, drawn by our server when a chat asks for it | [`api/src/links`](apps/api/src/links) |
| **Without a wallet** | Somebody who was sent a link sees the coin’s whole page, Explore, search and Social, and can ask to be told at a price. When they make a wallet, they come back to what they came for | [`stranger.tsx`](packages/ui/src/wallet/stranger.tsx) |
| **Both networks** | The market is Mainnet’s on both. Switch to Mainnet and its real screens open, without a wallet there too | [`network.tsx`](packages/ui/src/wallet/network.tsx) |

</details>

<details>
<summary><b>Up or Down</b>: five coins, five lengths, and a contract that pays by itself</summary>

| | What happens | Where |
|---|---|---|
| **A round** | The live price against the price to beat, the time as a ring, and both sides of the pot. The line comes from the biggest open order book, up to four times a second. Reflector’s public price decides | [`rounds/page.tsx`](packages/ui/src/wallet/rounds/page.tsx), [`api/src/rounds/line.ts`](apps/api/src/rounds/line.ts) |
| **Who’s really ahead** | A round is decided by an average, so that’s what the wallet looks at, and not the last price. A lead smaller than one usual swing says “Too close to call” | [`rounds/turns.ts`](packages/core/src/rounds/turns.ts) (`aheadIn`) |
| **Betting** | From $1, in USDC or XLM. Before you slide it says what you’d get back if it ended like this. Once in, a bet stays in: you can add to it, or take the other side too, until betting closes. If it closes while you approve, nothing leaves your wallet and the next round is offered | [`rounds/bet.tsx`](packages/ui/src/wallet/rounds/bet.tsx), [`bet-after.tsx`](packages/ui/src/wallet/rounds/bet-after.tsx) |
| **While it runs** | You can close the wallet. A ring round the plus goes on on every page, and a message says how it ended | [`rounds/time-ring.tsx`](packages/ui/src/wallet/rounds/time-ring.tsx) |
| **The end** | A receipt prints itself with both prices and the money that came, and leads to Stellar’s record | [`rounds/receipt.tsx`](packages/ui/src/wallet/rounds/receipt.tsx) |
| **Who’s in, and your rounds** | Read from the contract itself. Our server only fills in what’s between two blocks | [`core/src/rounds/read.ts`](packages/core/src/rounds/read.ts) |
| **Earlier rounds** | The last 24 on a phone and 30 on a computer, as bars with how far each one moved. Your own are listed with what came of them: “3 of 5 won” | [`rounds/yours.tsx`](packages/ui/src/wallet/rounds/yours.tsx) |
| **Share a round** | A link whose picture asks the question in the chat while the round runs, and shows how it ended afterwards | [`api/src/links/round.ts`](apps/api/src/links/round.ts) |
| **Money that couldn’t land** | If a payout is more than two minutes late, your open wallet asks for it itself. If your address couldn’t take it, Home has a **Collect** button | [`rounds/collect.tsx`](packages/ui/src/wallet/rounds/collect.tsx) |
| **On both networks at once** | A round or trade on the other network stays in the ring and behind the plus | [`rounds/elsewhere.tsx`](packages/ui/src/wallet/rounds/elsewhere.tsx) |

</details>

<details>
<summary><b>Long or short</b>: Lumens on Mainnet from $1, 14 coins on Testnet, up to ten times, with stops you can pull on the graph</summary>

| | What happens | Where |
|---|---|---|
| **Opening** | At Zenex from $1, with up to $200 of your own in one trade and $2,000 in size. At Noether from $10, up to $100,000 in size. How many dollars, how many times, long or short. Before you slide: the price where it ends, the most you can lose, and what opening costs. Pull the line where it ends on the graph, and it picks how many times for you | [`perps/open.tsx`](packages/ui/src/wallet/perps/open.tsx), [`trade/sums.ts`](packages/core/src/trade/sums.ts) |
| **Practice first** | Before the first one: five short pages with the coin’s real price and $10 that isn’t there. You pull the price up and down and see what becomes of the money, with the same sums as a real trade. **How long and short work** opens it again | [`perps/first.tsx`](packages/ui/src/wallet/perps/first.tsx) |
| **Would I have survived?** | For 2, 3, 5 and 10 times it says how often the coin really moved that far: “In 120 days Bitcoin fell 9% in a single day twice.” 120 days on a phone, 365 on a computer, and each day can be touched | [`perps/days.tsx`](packages/ui/src/wallet/perps/days.tsx) |
| **What it costs at Zenex** | At most 0.07% of the size for opening and the same again for closing, and one cent for each order. With $1 at ten times that’s about 3 cents for both. A trade ends when 1% of its size is left, which at ten times is about 9% away | [`trade/sums.ts`](packages/core/src/trade/sums.ts), [`core/src/config`](packages/core/src/config/index.ts) (`ORDER`) |
| **What it costs at Noether** | 0.05% for opening and nothing for closing. A trade ends when 2% of its size is left | [`trade/sums.ts`](packages/core/src/trade/sums.ts) |
| **What holding it costs** | At both, longs and shorts pay each other a little as time goes by. At Zenex the side with more in it also pays interest to the pot. What the page says your trade is worth has all of that in it already | [`trade/read.ts`](packages/core/src/trade/read.ts) |
| **An order at Zenex** | Your yes lands on Stellar, and Zenex fills it about 4 to 5 seconds later. The page says so while it waits. If the price has moved further than you agreed to, Zenex opens nothing. After three minutes the page has **Take it back**, and one slide brings your money home | [`trade/zenex.ts`](packages/core/src/trade/zenex.ts), [`perps/lies.tsx`](packages/ui/src/wallet/perps/lies.tsx) |
| **Stop loss and take profit** | As dollars or as a price, typed or pulled on the graph. At Noether and in a contract of your own, a stop can follow the price, from 0.1% to 50% behind it. One on the wrong side, or too near the end to work, is refused | [`perps/ends.tsx`](packages/ui/src/wallet/perps/ends.tsx), [`trade/sums.ts`](packages/core/src/trade/sums.ts) (`stopWrong`) |
| **Adding money** | From $1. Moves the price where it ends further away, and shows from where to where | [`perps/add.tsx`](packages/ui/src/wallet/perps/add.tsx) |
| **Closing** | A quarter, half or all of it. At Zenex from 30 seconds after it was opened. A slip says how it went, in whole cents. A won one can be shared as a picture | [`perps/close.tsx`](packages/ui/src/wallet/perps/close.tsx), [`perps/slip.tsx`](packages/ui/src/wallet/perps/slip.tsx) |
| **A warning before it’s too late** | A trade without a stop tells you twice, also with the wallet closed: halfway to its end, and in the last quarter. “It ends at $X. Add money or close it.” | [`api/src/trades/run.ts`](apps/api/src/trades/run.ts) |
| **When the market pauses** | The wallet reads from Noether’s contract whether everything or one coin is paused, and stops new trades there. While only new ones are paused, closing still works. It reads the same from Zenex’s contract, and when that takes no new trades, a long or short on Lumens opens in a contract of your own | [`trade/read.ts`](packages/core/src/trade/read.ts) |
| **When the market closes a part** | The card says how much Zenex or Noether closed and how much is still open | [`perps/card.tsx`](packages/ui/src/wallet/perps/card.tsx) |
| **When it ends by itself** | The market pays the guard, the guard pays you, and our server keeps how it ended, because the market forgets it | [`api/src/trades/ended.ts`](apps/api/src/trades/ended.ts) |

**One trade in the running app,** on 31 December 2026: $10 long on Bitcoin at five times. A stop at −$2 was set in 6.2 seconds. $5 more went in after 6.1 and moved its end from $42,008 to $36,888. It closed in 5.4, and $15.00 came back.

</details>

<details>
<summary><b>Social</b>: what others really did, and copying one trade</summary>

| | What happens | Where |
|---|---|---|
| **Live** | Everybody who bought or sold on Stellar’s Mainnet in the last hour, buyers above the line and sellers below it. From $10, $100 or $1,000, for one coin or all. Addresses that trade more than 14 times a day are left out as robots | [`social/live.tsx`](packages/ui/src/wallet/social/live.tsx), [`people/index.ts`](apps/api/src/people/index.ts) |
| **A person** | What they won, how often, how long they hold, what’s open and what’s finished. Somebody who doesn’t use Stillmine has a page with their last swaps | [`social/person.tsx`](packages/ui/src/wallet/social/person.tsx) |
| **The leaderboard** | Over 7 or 30 days, by what was really won. It opens once ten people are on it, and says so until then | [`social/board.tsx`](packages/ui/src/wallet/social/board.tsx), [`people/did.ts`](apps/api/src/people/did.ts) |
| **Copying a trade** | A coin, a long or a short. What it costs now beside what they paid, your own amount, one slide. It stops if the price has moved more than 2% for a coin or 1% for a long or short, and you can change that. A copy starts at three times at most, even when theirs has more. The trade says how many copied it | [`social/copy.tsx`](packages/ui/src/wallet/social/copy.tsx), [`market/theirs.tsx`](packages/ui/src/wallet/market/theirs.tsx) |
| **Following** | Your list is on your device. Once your own page is public, our server also keeps a scrambled mark for each person you follow, to count them. The person sees how many follow them, never who | [`social/following.tsx`](packages/ui/src/wallet/social/following.tsx), [`people/store.ts`](apps/api/src/people/store.ts) |
| **Your own page** | Off until you show it, with a name or without. Before you slide it says what people would see and what they never would | [`social/me.tsx`](packages/ui/src/wallet/social/me.tsx) |
| **Share a person or a trade** | A link with a picture of its own, for a page or for one trade | [`social/person.tsx`](packages/ui/src/wallet/social/person.tsx), [`social/one.tsx`](packages/ui/src/wallet/social/one.tsx) |
| **Don’t show them to me** | Takes a person out of every list you see | [`social/person.tsx`](packages/ui/src/wallet/social/person.tsx) |

</details>

<details>
<summary><b>Swap, earn and borrow</b>: one approval each, and we add no fee</summary>

| | What happens | Where |
|---|---|---|
| **Swap** | The price renews every 15 seconds. The guard gives everything back unless at least what you agreed to arrives, and you choose how far the price may move: 0.5, 1 or 3% | [`core/src/swap`](packages/core/src/swap) |
| **As much as you give, or as much as you get** | Type either side. The exchange takes no more than the most you agreed to, and the rest is back in the same moment | [`swap/exactly.ts`](packages/core/src/swap/exactly.ts) |
| **A coin you never had** | The same yes adds it and swaps into it. So do lending, a round and a long | [`swap/review.tsx`](packages/ui/src/wallet/swap/review.tsx) |
| **Earn** | Every place beside the others, as a column for what a year brings: Blend, Gami’s vaults, treasury bills of the US, Brazil and Mexico through Etherfuse, and the pot on the other side of the traders, at Zenex. For each one who runs it, and how many keys can change its rules: four of seven people at Blend, three of five at Etherfuse, one at Gami. **On Testnet** money goes into Blend, in USDC or XLM, and into Noether’s pot. The others are shown there with Mainnet’s real rates | [`wallet/earn`](packages/ui/src/wallet/earn), [`earn/ways.ts`](packages/core/src/earn/ways.ts) |
| **Put in and take out** | With the coin you have, in one approval. What you can lose is said before you press, and what bills really cost to buy and sell | [`earn/put-in.tsx`](packages/ui/src/wallet/earn/put-in.tsx) |
| **Borrow** | Dollars, with XLM put down in the same approval. Our own rule asks for 1.5 times the loan, though the pool would allow less. XLM’s own graph shows the price where it would be sold | [`earn/check.ts`](packages/core/src/earn/check.ts), [`earn/borrow.tsx`](packages/ui/src/wallet/earn/borrow.tsx) |
| **Paying back** | A part or all of it. The cents that grow while you slide come from another coin by themselves, so no loan stays open over one cent | [`earn/pay-back.tsx`](packages/ui/src/wallet/earn/pay-back.tsx) |
| **More behind a loan, or less** | Put more XLM behind it while it runs, or take some back. It shows the new price at which it would be sold | [`earn/more.tsx`](packages/ui/src/wallet/earn/more.tsx) |
| **Blend’s reward** | BLND that a loan or a deposit earned, with a button to collect it. The same yes makes room for the coin | [`earn/collect.tsx`](packages/ui/src/wallet/earn/collect.tsx) |
| **A loan that’s close to being sold** | Home says so while there’s time to stop it, and your phone or browser says it twice: with 20% of room left, and with 10 | [`earn/loan.ts`](packages/ui/src/wallet/earn/loan.ts), [`api/src/messages`](apps/api/src/messages) |

**A loan, worked out.** [In the run](https://stellar.expert/explorer/testnet/tx/509353e8c362ee54538d09978d5a1ee090f9bf72d5f1f9010783650e51b62e83) 500 XLM were put down for 60 dollars. The pool counts XLM at 90% of its price, and dollars that are owed at 1 ÷ 0.95. Say XLM costs $0.40:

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

Ethereum, Base, Arbitrum, Polygon, Optimism, Avalanche, Arc and Solana. **Connect the wallet that has them:** MetaMask, Rabby, Phantom or any other in the same browser, or one on your phone by WalletConnect. The dollars arrive as USDC at your own Stellar address, and we pay the gas on Stellar’s side. From 1 USDC, up to 30 times a day. It’s Circle’s own transfer, so no pool of anybody’s money stands in between.

Our server starts looking for a transfer before the other wallet is asked, so the page can be closed. If we disappear halfway, [anyone can finish it](https://docs.stillmine.xyz/check/late). The calls to the other networks are written by hand and held byte for byte against another tool, instead of adding two large libraries: [`core/src/across`](packages/core/src/across).

</details>

<details>
<summary><b>Other Stellar sites</b>: the address opens for about ten minutes and closes by itself</summary>

**Connect a Stellar dApp in two ways:** with its WalletConnect code, or through the extension, which sites that follow SEP-60 find by themselves. A site can’t ask for an ML-DSA signature yet. So the address opens for it: about ten minutes, with a key made for that one visit. The closing is signed **before** the opening, and both our server and your device hold it. While it’s open the wallet says “Not quantum-safe right now”.

| | |
|---|---|
| **What you see** | What leaves, what arrives and to whom, from Stellar’s own dry run and never from what the site says |
| **What’s refused** | Anything we can’t read, anything about the wallet’s protection, a permission that would go on afterwards, a message to sign. There’s no “sign anyway” |
| **Where to go** | The wallet lists places to open: Blend, Aquarius and Stellar’s Laboratory on Testnet. On Mainnet Blend, Aquarius, StellarX, Soroswap and DeFindex: [`sites/places.ts`](packages/ui/src/wallet/sites/places.ts) |
| **Tried on** | Stellar’s own Laboratory, on 26 December 2026: [a payment](https://stellar.expert/explorer/testnet/tx/b9d4154723b4d52d40c5023c8ae6c2c557fea135161fd2d320239bea199bd1d4), [closed by itself](https://stellar.expert/explorer/testnet/tx/b5bc275f38860ae4561715d789f5e3b9033ffbde371cb916751abf6a85d5ea0b), [a contract call](https://stellar.expert/explorer/testnet/tx/f2f264ff47762c3a5780f7ebd88f8f6c5efb4591081acffa88a021acdafd0752), [closed again](https://stellar.expert/explorer/testnet/tx/17791198aad07f8fd254e4bc24d52f2608e5bf79f871dce6fe354715a9bf6885) |

[`core/src/sites`](packages/core/src/sites) · [`wallet/sites/`](packages/ui/src/wallet/sites) · [For people who build sites](https://docs.stillmine.xyz/how/for-sites)

</details>

<details>
<summary><b>Safety</b>: devices, backup words, renewals and leaving</summary>

| | What happens | Where |
|---|---|---|
| **Backup words** | 24 words that are a key of their own, and not a copy of your passkey. Asked about when the first money lands, not before | [`keys/words.ts`](packages/core/src/keys/words.ts) |
| **New backup words** | Make new ones, and the old ones work until you switch them off | [`protection/words.tsx`](packages/ui/src/wallet/protection/words.tsx) |
| **Shut out a device** | About half a minute later its key can do nothing any more, and it can’t read the next ways in | [`guard/src/lib.rs`](contracts/guard/src/lib.rs) (`keep_only`) |
| **A lost phone that shares your passkey** | Passkeys travel between your own devices. So the wallet makes you a new passkey first and then cuts the old one off. **Keep only this passkey** cuts off everything else at once | [`protection/inside.tsx`](packages/ui/src/wallet/protection/inside.tsx) |
| **Is anybody else in?** | Home says “Someone may still have a way in”, and one button shuts them out. Keys it can’t name stand under “Not yours?”, with **Cut off too** beside them | [`protection/stays.tsx`](packages/ui/src/wallet/protection/stays.tsx) |
| **Lock** | After a minute, a quarter of an hour, an hour or twelve, or right now. Every payment asks for your face or finger anyway | [`prefs/index.ts`](packages/core/src/prefs/index.ts) |
| **Private on the phone** | What the wallet knows stays out of the phone’s backups, and the list of open apps doesn’t show your money. While backup words are on the screen, no screenshot can be taken | [`modules/quiet`](apps/mobile/modules/quiet), [`draw/unseen.tsx`](apps/mobile/src/draw/unseen.tsx) |
| **Messages you choose** | Six kinds, each with its own switch: money coming in, price alerts, your rounds, your trades, your loan, other sites. In a browser they’re encrypted for that browser alone | [`settings/messages.tsx`](packages/ui/src/wallet/settings/messages.tsx), [`messages/web.ts`](apps/api/src/messages/web.ts) |
| **Renewals** | Four, agreed to ahead. They carry an address for more than two years. Our server sends them, and anybody with a copy can | [Renewals](https://docs.stillmine.xyz/how/renewals) |
| **Leaving** | Inside the wallet: it lists what only it can end (a loan, money you lent, rounds, trades), each with its button, and then gives you 24 words for an ordinary key. It works without us too: `pnpm leave` needs only the backup words, and asks only Stellar | [`protection/leave.tsx`](packages/ui/src/wallet/protection/leave.tsx), [`tools/leave.ts`](packages/core/tools/leave.ts) |
| **Taking a wallet off a device** | The money stays at its address. It asks for a backup first, and waits while something is unfinished | [`settings/inside.tsx`](packages/ui/src/wallet/settings/inside.tsx) |

</details>

<details>
<summary><b>Where it runs</b>: web, Chrome, iPhone and Android, from one set of screens</summary>

| | |
|---|---|
| **Web** | [`apps/web`](apps/web): the front page and the wallet |
| **Chrome** | [`apps/extension`](apps/extension): beside the page, in a small window or in a full tab. Click away in the middle of a payment, and it opens again where you were. Sites that follow SEP-60 find it by themselves |
| **iPhone and Android** | [`apps/mobile`](apps/mobile): no web page inside, and no second copy of the screens. A piece of our own reads the website’s components and CSS, and draws them with the phone’s own text, lists, buttons and movements: [`mobile/src/draw`](apps/mobile/src/draw). It adds tap to pay, the camera, a widget for the home screen, and messages when money comes, a coin reaches your price, a trade ends, a loan needs you or a site asks |
| **Our server** | [`apps/api`](apps/api): pays fees, carries approvals, sends renewals and closings. A second program beside it reads the market, ends rounds and watches stops, so a busy market never holds up a payment. It keeps no key of yours |

</details>

### One set of screens on four surfaces

| | How |
|---|---|
| **The screens** | React components in [`packages/ui`](packages/ui). They don’t know where they run |
| **What only one place can do** | Passkeys, storage, the camera, sharing and tapping stand behind small interfaces. Each app brings its own: [`keys/passkey.ts`](packages/core/src/keys/passkey.ts) is one of them |
| **On a phone** | The compiler hands every `<div>` of the shared screens to a small renderer of ours ([`draw/jsx-runtime.ts`](apps/mobile/src/draw/jsx-runtime.ts)). It reads the website’s own CSS, worked out ahead of time, and makes the phone’s own views, text fields, lists, sheets and movements. There’s no web page inside the app |
| **In Chrome** | A site talks to a small script on its page, that one to the extension’s background, and only our own window can ask for your passkey. Sizes and shapes are checked before anything is written down, and only the page itself gets an answer, never a frame inside it: [`sites/hear.ts`](apps/extension/src/sites/hear.ts) |

A fix lands on all four. That’s why the wallet could be redrawn in two days, and why a long or short came to the website, Chrome, iPhone and Android on the same morning.

## Numbers

### What it costs

**Gas is on us, and Stellar’s deposit too.** Stellar charges a fee for every transaction, and our server pays it: for making the wallet, for putting an old address in order, for the switch, and for every payment, swap, loan, new coin, device, backup and renewal after that. A wallet that holds dollars never has to buy XLM for gas. Stellar’s record says who paid. This is the swap from the run:

```bash
curl -s https://horizon-testnet.stellar.org/transactions/1eca3c1bcebdf6be65fc750e6556c48a16ae7f87ae02bdd61d328fc8129dd87c | grep -E '"fee_(account|charged)"'
```

```text
  "fee_account": "GCIHXTZITFNIK34YGK5AWKKNDOSBUMFUT7QJ4TPSFMHCNMZSIFNEEGCJ",
  "fee_charged": "464367",
```

That account is ours, and the address that swapped is `GDQTTVCZX24SFBPKQ6NLNWEQBWTIPGHOKRM2WPB3BVBLUZBQ3F5SXK6P`. The table under [Every feature](#every-feature-with-its-transaction) has the real fee of each step, and who paid it. **Mainnet uses the same code,** with an account of its own and a budget for each kind of action, so nobody can use up what pays for everybody: [`settings.ts`](apps/api/src/settings.ts).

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
| A bet on a round, the first one in it or a later one | 0.213, or 0.102 |
| A round ended, and twenty people paid | 0.054 |
| A long or short in a contract of your own: opened, given a stop, closed by it | 0.190 to 0.334, 0.011, 0.015 |

**And what it really cost there.** On 1 January 2027 [one address did all of it on Mainnet](#on-mainnet). Our account paid 4.42 XLM of gas for all of it, two new wallets among it:

| Step | XLM that Stellar charged |
|---|---|
| Making a wallet, once | [0.057](https://stellar.expert/explorer/public/tx/be7d08689de95825138710f3a6770688d6a97eb6a338e69e1bfbfce338a29396) and [0.638](https://stellar.expert/explorer/public/tx/9f7af6dbd1a07796cd690b8b52b06c0d35ae7671caf4eb6f34d58795ba0a741a) |
| A payment | 0.003 |
| A swap | 0.006 |
| Money set aside for a link | 0.003 |
| A long at ten times, opened and closed | 0.218 and 0.079 |
| A short with a loan, in a contract made for it, opened and closed | 0.380 and 0.089 |
| A bet, the first one in a round and the second | 0.218 and 0.084 |
| Lending, and taking it back out | 0.047 and 0.004 |
| Borrowing, and paying it back | 0.140 and 0.004 |
| Room for another coin, the first change to a wallet | [0.304](https://stellar.expert/explorer/public/tx/3e91db5e050f4509c986249341b362b29895f418e26c269c32ad9934101cea10) and 0.038 |
| Backup words | 0.670 |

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

A swap costs what Aquarius’s pools take, the bridge what Circle takes, a loan what Blend takes, and a long or short what Zenex or Noether takes. We add nothing to any of them. **The one thing we keep is 3% of what’s won in a round of Up or Down,** and it’s [written into the contract](#a-round-of-up-or-down-minute-by-minute).

### How long it takes

Measured on Testnet between 24 and 31 December 2026. Stellar closes a block about every 5 seconds, and nobody can be faster than that.

| | |
|---|---|
| Both keys and one signature | About 1 ms on a laptop |
| A new wallet, from the finger to Home | 19 to 21 s |
| An address that’s brought over, with two approvals | 29 s |
| A swap | 4.5 to 5.9 s |
| Lending | 6.8 s |
| A bet on a round | 6.7 to 8.1 s |
| Paid after a round has ended, by our server | 32 to 43 s, and 21 to 44 of them until Reflector has the price |
| A long at Noether: a stop set, money added, closed | 6.2 s, 6.1 s, 5.4 s |
| An order at Zenex, from when it has landed until it’s filled | about 4 to 5 s |
| Borrowing, paying a part back, paying all of it back | 8.2 s, 6.0 s, 4.6 s |
| Copying somebody’s trade | 10 s, or up to 44 with a coin you never had |
| Room for a coin you never had, made on the way | about 30 s, once for each coin |
| Dollars in from Arc | about 16 s |
| Dollars out to Arc, Base or Solana | 12 to 23 s |
| The first request of another site, for which the address opens | about 20 s, then 2 to 3 s each |
| Leaving with the backup words, without our server | 45 s for the first part |

**The build fails when it gets heavier than this,** compressed: the wallet 203 kB, the front page 80 kB, the extension’s window 200 kB. [`scripts/size.mjs`](scripts/size.mjs)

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
| A bet | $1 to $1,000 for one person in one round on Testnet, and 20 rounds at once |
| A long or short at Zenex, on Mainnet | From $1, up to ten times, with up to $200 of your own and $2,000 in size. The price may move 1% until it’s filled |
| A long or short at Noether, on Testnet | From $10, up to ten times and $100,000 in size. The price may move 1% while you approve |
| A long or short in a contract of your own | From $10, and from $15 for a long at two times |
| Price alerts | 20 at once |
| A copied trade | Starts at three times at most |
| Dollars from another network | From 1 USDC, 30 times a day for each visitor |
| A place on the leaderboard | Five finished trades from $10 each, in 7 or 30 days |
| A name in Social | 3 to 18 letters, and three names in 30 days |
| The wallet locks itself | After 12 hours without use, or sooner if you choose. Every payment asks for the passkey anyway |
| New wallets, on Testnet | 20 a day for each visitor, 2,000 for everybody |
| Actions, on Testnet | 20 a minute and 500 a day for each wallet |
| Actions at the same moment, on Testnet | 50 in each block |

All of them have a name and one place: [`core/src/config`](packages/core/src/config/index.ts) and [`api/src/settings.ts`](apps/api/src/settings.ts).

## How Stillmine meets the hackathon

| The event’s words | How Stillmine meets them | Check it |
|---|---|---|
| **Working product** (30): “Does it build, run and do what your README says?” | One command starts it, one command checks it from a fresh clone, and every feature has its transaction | [Quick start](#quick-start), [the 35 steps on Stellar](#every-feature-with-its-transaction) |
| **Innovation** (25): “Is this new for Stellar, or a real twist on a known idea?” | Perps, bets on a price and copying a trade inside a Stellar wallet, where we found no other that has them. ML-DSA on a normal `G…` address, which keeps its number. A round on a price that no company decides and that pays by itself. A stop that nobody can push into going off. And a leaderboard that can’t be lied to, because every result comes from Stellar’s record | [`guard/src/lib.rs`](contracts/guard/src/lib.rs), [`rounds/src/lib.rs`](contracts/rounds/src/lib.rs), [`pockets/src/lib.rs`](contracts/pockets/src/lib.rs), [`market/results.ts`](packages/core/src/market/results.ts) |
| **Market fit** (25): “Who is it for, and would they actually use it?” | Everybody with a Stellar wallet. There’s a reason to open this one every day: a round, a long or a short, what others did, what their dollars bring. And whoever is paid at a Stellar address keeps the one every customer has, and changes who can spend from it without changing a single invoice. It’s a whole wallet, so they need no second app | [Trade with it](#trade-with-it), [Everything Stillmine does](#everything-stillmine-does) |
| **Code quality** (20): “Would another developer trust it and build on it?” | A guard small enough to read in one sitting, one core under four surfaces, 1117 tests and 80 more on the contracts, and the same checks on every push | [Code map](#code-map), [`ci.yml`](.github/workflows/ci.yml) |
| “Something that runs on Stellar… Include your contract IDs or a few transaction hashes” | Five contracts of ours, on [Mainnet](#on-mainnet) and Testnet, and every action a transaction. And eight tools of other people on Stellar, each with the line that calls it | [How Stillmine uses Stellar](#how-stillmine-uses-stellar), [Proof](#proof) |
| “If something is unfinished or mocked, say so.” | Every payment here really moved, on Testnet and on Mainnet. [What a program pressed and what a hand did](#how-each-part-was-tried) is one table | [How each part was tried](#how-each-part-was-tried), [what’s next](#whats-next) |

Five of [the event’s own ideas](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/ideas) are inside, at least one from each of its four levels:

| The event’s idea | In Stillmine | In the code |
|---|---|---|
| Wild: “**A market Stellar doesn’t have yet.** A prediction market, an options venue or a collateral-backed stablecoin, with proper oracle guards.” | Up or Down, a prediction market on five prices. Its guards are in the contract: no bets while the price is late or jumping, and betting closes before the first second that counts | No bets while the price jumps: [`rounds/lib.rs:67`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/contracts/rounds/src/lib.rs#L67). The price: [`rounds/lib.rs:308`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/contracts/rounds/src/lib.rs#L308) |
| Spicy: “**Quantum-safe account.** A smart account that verifies ML-DSA signatures, new in Protocol 30.” | The guard. And the account it protects is the ordinary one people already have | [`guard/lib.rs:242`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/contracts/guard/src/lib.rs#L242), [`guard/lib.rs:259`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/contracts/guard/src/lib.rs#L259) |
| Medium: “**Yield router.** Move a balance between vaults and lending pools (DeFindex, Blend, Spectra) based on live rates, with clear risk labels.” | Earn puts a lending pool, vaults and treasury bills beside each other with their live rates. Each one says who runs it, who can change its rules alone, and what can be lost. The person picks, and one approval puts the money in with whatever coin they have | The places: [`ways.ts:48`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/earn/ways.ts#L48). Blend: [`earn/index.ts:95`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/earn/index.ts#L95). The vaults: [`earn/index.ts:112`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/earn/index.ts#L112) |
| Mild: “**Deposit from any chain.** Add a Circle CCTP flow to an app so a user can arrive with USDC from another chain and land on Stellar in one step.” | Bridge: connect MetaMask or another wallet, bring USDC in from eight networks, and send it back out | In: [`across/index.ts:137`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/across/index.ts#L137). Out: [`across/index.ts:55`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/across/index.ts#L55) |
| Mild: “**No seed phrase, no fees.** Passkey sign-up with a smart account and sponsored transactions, wired into an app people already use.” | Make my wallet: a face or finger, about 20 seconds, no words, and gas is on us | The passkey: [`web.ts:26`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/keys/web.ts#L26). The fee: [`send.ts:169`](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/chain/send.ts#L169) |

## Proof

### On Mainnet

All five contracts went up on 31 December 2026, in these transactions:

| | What happened on Mainnet | Fee, XLM | UTC | On Stellar |
|---|---|---|---|---|
| **Our contracts** | The guard’s code | 23.9224413 | 20:49:02 | [`214ea49d`](https://stellar.expert/explorer/public/tx/214ea49d91db422a76b7106b0fd32dbb14bbeb07884153fd53d7f8f26cc2e6f7) |
|  | The factory’s code | 4.7954789 | 20:49:07 | [`bba42b9b`](https://stellar.expert/explorer/public/tx/bba42b9bf08d51928ec74e041cb3c303ca9ac43d0bf6c175fe3de61e0f9f6523) |
|  | Up or Down’s code | 27.1492186 | 20:49:12 | [`e2199f3d`](https://stellar.expert/explorer/public/tx/e2199f3d4cd6658d0e8686ac2055989c99e6591fd6d8d1c82d48857c52be566f) |
|  | The code of a pocket, one person’s long or short on Lumens | 48.4848266 | 20:49:17 | [`1cd6195a`](https://stellar.expert/explorer/public/tx/1cd6195abf29f8ddff1870be4e5a8e2a7c63d1dd33daac3a75887f4febb6b40e) |
|  | The code of what makes pockets | 14.7157450 | 20:49:22 | [`4a0b1182`](https://stellar.expert/explorer/public/tx/4a0b1182a4e1f143d74d579d70574817f21018361e085c950f5210db5effc22d) |
|  | The factory is made | 0.0291645 | 20:49:27 | [`73a58d42`](https://stellar.expert/explorer/public/tx/73a58d42585346abf75869186fab3f82ad094c1fe1ec40de3498f47a870dc73a) |
|  | Up or Down is made | 0.0646045 | 20:49:32 | [`7a986443`](https://stellar.expert/explorer/public/tx/7a9864438971bb4a712a8b7223d67a330dc464d9a788d4ced6a6001d5d07334a) |
|  | What makes pockets is made | 0.1251772 | 20:49:37 | [`d3eb991d`](https://stellar.expert/explorer/public/tx/d3eb991d63e3d801d9c9d693bb76dc4dd647ecc1347a4306f62fa58ee47843ac) |
|  | The account that pays rounds out is opened | 0.0000100 | 20:49:42 | [`84a89d5f`](https://stellar.expert/explorer/public/tx/84a89d5fdf5d13b028014fef0f1ad059573719d11b190aeef86e2d49499e8004) |

| | Where it is on Mainnet | Its code, SHA-256 |
|---|---|---|
| Factory | [`CAYQXIBW4P3VNMSCCKWJMV35NS2AITQQAQAYOOI5BI6G6JL7EQMB4EZY`](https://stellar.expert/explorer/public/contract/CAYQXIBW4P3VNMSCCKWJMV35NS2AITQQAQAYOOI5BI6G6JL7EQMB4EZY) | `a23d3572cf57c30d428999eb9784a11623d5915f4d4c8b0da6c079f5ec61e235` |
| Every guard | One for each wallet | `cca990510529bd7d6860adefcb7b89f8c77e5a1ec889670405a87d9e6df43de0` |
| Up or Down | [`CCHY7BQ5W3JDISEHHSOZ3OJ6KQNTORN265KIBPPOTFBQRYM7SVTD5ECI`](https://stellar.expert/explorer/public/contract/CCHY7BQ5W3JDISEHHSOZ3OJ6KQNTORN265KIBPPOTFBQRYM7SVTD5ECI) | `c16d3751e3f7389bbb70fe39a388cab1017901761b4caa13e6788d7595ef881e` |
| What makes a pocket | [`CDT4377HP4E7CVZHLS5AP7XA65MBLW6IMC3WDG74WUSKNR4FNSZ7AXBA`](https://stellar.expert/explorer/public/contract/CDT4377HP4E7CVZHLS5AP7XA65MBLW6IMC3WDG74WUSKNR4FNSZ7AXBA) | `db0fe0a436ae06574ace37ff418b74cb52271903b9647d898623defe9923853b` |
| A pocket, one person’s long or short on Lumens | One for each person | `0a33f50b0db1f02737f43064198a34ea0e7c7110405d89f0ee012b3726bf95cb` |

It’s the same code as on Testnet, byte for byte. Fetch it from Mainnet and take its fingerprint yourself, with [Stellar’s tool](https://developers.stellar.org/docs/tools/cli):

```bash
stellar contract fetch --id CAYQXIBW4P3VNMSCCKWJMV35NS2AITQQAQAYOOI5BI6G6JL7EQMB4EZY --out-file factory.wasm \
  --rpc-url https://mainnet.sorobanrpc.com --network-passphrase "Public Global Stellar Network ; September 2015" && shasum -a 256 factory.wasm
```

**One address did all of it on Mainnet:** [`GDO56W2MBKZAD2LHZ4YLTHKYLPE76DT3QIZWGT2AUGXD4LK4PQ6CHRBM`](https://stellar.expert/explorer/public/account/GDO56W2MBKZAD2LHZ4YLTHKYLPE76DT3QIZWGT2AUGXD4LK4PQ6CHRBM), in 42 transactions. It began with an ordinary key and swapped with it. Then it switched, and since then its new key says yes to everything: a payment, a link, a trade with leverage, a bet, a loan. It’s our own wallet’s code, through the same server as everybody’s. “What moved” is Stellar’s own number.

| | What happened on Mainnet | What moved | Who said yes | Fee, XLM | UTC | On Stellar |
|---|---|---|---|---|---|---|
| **Before** | Its ordinary key adds USDC and swaps 22 XLM for it | +2.3309915 USDC, −22 XLM | Ordinary key | 0.0000274 | 00:27:59 | [`beb88707`](https://stellar.expert/explorer/public/tx/beb88707199195b062ecd7989b5190356dd30267bbf35795c70cd59bc06bd6ec) |
| **The switch** | The ordinary key sets its own weight to 0. The address stays the same | +5.5001 XLM | Ordinary key | 0.0001137 | 00:28:24 | [`d9b0b278`](https://stellar.expert/explorer/public/tx/d9b0b278f91079b58627c9f2979860782570b129e5a5838330dd439a37d77537) and 2 more: [1](https://stellar.expert/explorer/public/tx/2f3b5b46e31cd423aa592ce53247087c9099657eb849c36ce28158be286139d0) [2](https://stellar.expert/explorer/public/tx/66d2c27016d3f5b3765cc9176fc2dac335be6a9d625dd49c0956cd5a270b8aea) |
| **Long or short** | $10 of Lumens with $1 of its own, ten times long at Zenex | −1.01 USDC | ML-DSA-65 | 0.2180368 | 00:28:34 | [`f67c80a3`](https://stellar.expert/explorer/public/tx/f67c80a3851d0c50a9ecd0715570443221cc8157e2e38781d2d265bd92280ba5) |
|  | Zenex fills it at $0.1060 |  | Somebody else | 0.0035095 | 00:28:39 | [`98ecb6a2`](https://stellar.expert/explorer/public/tx/98ecb6a2b7f51532d5a8338ea279b51b6ec735c87d4021b44553420eee8e807d) |
|  | Closed again, all of it | −0.01 USDC | ML-DSA-65 | 0.0788989 | 00:29:24 | [`12318808`](https://stellar.expert/explorer/public/tx/12318808dbe97131966711f4ea43d3958ac75da58bba4433144e95c7adf72cfc) |
|  | Zenex pays $0.99 of the dollar back, at $0.1061 |  | Somebody else | 0.0038345 | 00:29:29 | [`5748b29f`](https://stellar.expert/explorer/public/tx/5748b29ff31ef3ec6bd9f4b63460f27a427dc2a950f032f97f1f5d7a97602736) |
| **Lend** | 0.5 USDC into Blend v2.1 | −0.5 USDC | ML-DSA-65 | 0.0474748 | 00:29:44 | [`74c76b5a`](https://stellar.expert/explorer/public/tx/74c76b5a5e960dbe818439561dd0c82d1253a1062be29966b53efe1547297269) |
|  | All of it back out | +0.4999999 USDC | ML-DSA-65 | 0.0038015 | 00:29:59 | [`1ec51bd4`](https://stellar.expert/explorer/public/tx/1ec51bd4571f6875ad087f6efe2a491f4818ebd2f84bb37184358b675613246f) |
| **Borrow** | 1 USDC, with 66 XLM put down in the same approval | −66 XLM, +1 USDC | ML-DSA-65 | 0.1396760 | 00:30:14 | [`17b70156`](https://stellar.expert/explorer/public/tx/17b70156e042f90642e41812637cb2ff22b78a2593a81ff397b382f542d51f33) |
|  | All of it paid back | −1.0000001 USDC | ML-DSA-65 | 0.0044607 | 00:30:29 | [`c2f145d7`](https://stellar.expert/explorer/public/tx/c2f145d77dce8d0c10943dff737736fc884118584874e39bf925c78dc636ea84) |
|  | And the XLM taken back | +65.9999999 XLM | ML-DSA-65 | 0.0041021 | 00:30:44 | [`5be3ab66`](https://stellar.expert/explorer/public/tx/5be3ab66489d2c04ddcd74fe34b6f337af34112584df50eb76f9f88899b0dd92) |
| **Swap** | 75 XLM for USDC on Aquarius, or everything back | −75 XLM, +7.9532251 USDC | ML-DSA-65 | 0.0058736 | 00:31:04 | [`8b797878`](https://stellar.expert/explorer/public/tx/8b7978782e41b57b686ad2e12bca2e4664c29fa63fcff9c61afb2b0476c75119) |
| **Long or short** | $20 short on Lumens with $10, two times, with a loan from Blend | −10 USDC | ML-DSA-65 | 0.3801704 | 00:31:19 | [`9dd2e4c5`](https://stellar.expert/explorer/public/tx/9dd2e4c50da7900aa3c7b219bc1a5ec047222e80dd9c11e08886497384b16ea6) |
|  | Closed again, and what it was worth is back | +9.9599816 USDC | ML-DSA-65 | 0.0889245 | 00:31:39 | [`a01957a8`](https://stellar.expert/explorer/public/tx/a01957a88c1cd349a6f721d425dd28b9d4275c229c46575393e576ddde3cb3cc) |
| **Swap** | 7.56 USDC back into XLM | −7.56 USDC, +71.2082371 XLM | ML-DSA-65 | 0.0074935 | 00:31:54 | [`370fbcba`](https://stellar.expert/explorer/public/tx/370fbcbaddbec81b6759c3ada81a4d6184877da2c812e709c9a8a15cf5592e21) |
| **Pay** | 52.7 XLM go back to where they came from | −52.7 XLM | ML-DSA-65 | 0.0031726 | 00:32:09 | [`72b9c0cd`](https://stellar.expert/explorer/public/tx/72b9c0cd655a14abe4269b0912ba1853f775ebebcc3e9a1ae920c17b4e251e05) |
| **Make my wallet** | A new wallet from one passkey. The transaction that finishes it switches its ordinary key off |  | Ordinary key | 0.0000900 | 00:32:34 | [`7c34036e`](https://stellar.expert/explorer/public/tx/7c34036ef03fc0b34a70e028d62697e00316b8e8caaef6828e7c29c0d5a860cf) |
| **Pay** | The same address pays 1.05 USDC with its new key | −1.05 USDC | ML-DSA-65 | 0.0031852 | 00:32:44 | [`017307bc`](https://stellar.expert/explorer/public/tx/017307bc7312adf4fa3a926097630c993da6bfa42ce407051dcca27202ac0a61) |
| **Send with a link** | 1 XLM set aside for whoever has the link, back home in 7 days if nobody comes | −2.153574 XLM | ML-DSA-65 | 0.0033427 | 00:32:54 | [`5814f2fc`](https://stellar.expert/explorer/public/tx/5814f2fc547a69561b02a49f1aebe1914a58f003a1eafc0fa0b2b190265dd5b8) |
|  | The new wallet takes it | +1 XLM | Whoever has the link | 0.0000200 | 00:33:04 | [`e3f6469b`](https://stellar.expert/explorer/public/tx/e3f6469b22b944a5d6b1af74c3feb90be52857e23e21511b90c852bc6f00a233) |
| **Up or Down** | 1 USDC on Bitcoin being higher when the five-minute round ends | −1 USDC | ML-DSA-65 | 0.0838199 | 00:33:14 | [`d99f1a64`](https://stellar.expert/explorer/public/tx/d99f1a644f98683cdf39f237b2e9c4cacd86a034210ef1231cae46550e6d4171) |
|  | The other wallet puts 1 USDC on lower | −1 USDC | ML-DSA-65 | 0.2175341 | 00:33:14 | [`eabfd540`](https://stellar.expert/explorer/public/tx/eabfd54004d8593d5418e231d52f5e59b2a9e5bbd02a36499a146a9917e27795) |
| **Add a coin** | Room for EURC, while the ordinary key stays off | +0.5 XLM | One-time key | 0.0375186 | 00:33:39 | [`3587ed48`](https://stellar.expert/explorer/public/tx/3587ed480ef6214abde15635a282a06515f4c32bb1f3932b7f5a05fa07c55d42) and 4 more: [1](https://stellar.expert/explorer/public/tx/976c4b3c57313e4a0e0b0972b21d6e5fe34bf3d78e79ad2a3d1a9ae373de1bd8) [2](https://stellar.expert/explorer/public/tx/2a36ae7592f4609070a479243166902d057a242804d6cd74e21f9be333c063ee) [3](https://stellar.expert/explorer/public/tx/4f8f63a10c42959399a625e700458adbfc790b37724f628322740ef0a804daa8) [4](https://stellar.expert/explorer/public/tx/39e356f867f5a8f9f6517058ca681c2a5c2f40a13e3ad3b96328bfa8565acb20) |
| **Buy a coin** | EURC for 0.4 USDC | −0.4 USDC, +0.380366 EURC | ML-DSA-65 | 0.0434494 | 00:34:04 | [`593dccbc`](https://stellar.expert/explorer/public/tx/593dccbc9f50cf8665f8107a0eee377585fcf825624affebc4eeaabeb81390da) |
| **Up or Down** | Bitcoin was lower, so the other wallet gets paid. Nobody had to ask | +1.97 USDC | Nobody has to | 0.0021636 | 00:45:34 | [`72a1da8d`](https://stellar.expert/explorer/public/tx/72a1da8dbbaa62c403cf2ffe5649a8093c69ecc00420280e5e75fa678fb4a124) |
| **Other Stellar sites** | The address opens for one visit, and lets in a key made for it |  | One-time key | 0.0000400 | 00:46:09 | [`7143e9ae`](https://stellar.expert/explorer/public/tx/7143e9ae13592078a481666d2b537056432dd5259f4243a15aea4557dc4bd277) and 1 more: [1](https://stellar.expert/explorer/public/tx/8413f0de49512299baa78618fde6b55e35aeec94f03e9bae5f2b405314ad5763) |
|  | A payment that a site asks for, signed with that key | −0.5 XLM | One-time key | 0.0000100 | 00:46:24 | [`961f668f`](https://stellar.expert/explorer/public/tx/961f668f5b213c9b4408deebb3baabcf5eb918fb336406d54c4dc0ff02ed76a8) |
|  | The address closes again. This was signed before it opened |  | One-time key | 0.0001700 | 00:56:34 | [`89faebc6`](https://stellar.expert/explorer/public/tx/89faebc6c32a28f1b3328ccd3765ee997e215f25d3e6bd2f319ffe35c31a14ca) |
| **Backup words** | 24 words become a second key of their own |  | ML-DSA-65 | 0.6696460 | 00:56:49 | [`bca82260`](https://stellar.expert/explorer/public/tx/bca822601738bd92914fe99e4ef448fe4a417c08541518bd315b7c87e77c88e7) |
| **Another device** | A laptop joins with its own key, by a link that works once |  | ML-DSA-65 | 0.6697512 | 00:57:09 | [`2318f620`](https://stellar.expert/explorer/public/tx/2318f6206fd421f03ff6528925d798fa02c8ae09b97b108a1f73b08d8748dd0a) |
|  | The laptop pays, with its own key | −0.5 XLM | ML-DSA-65 | 0.0031902 | 00:57:29 | [`269e548a`](https://stellar.expert/explorer/public/tx/269e548a12cc3cdf716f330ff754a787043073aa6c389f8085e7f7e599748f9b) |
| **Shut out a device** | The laptop is lost, so its key goes |  | ML-DSA-65 | 0.0041569 | 00:57:44 | [`02f543c6`](https://stellar.expert/explorer/public/tx/02f543c6d611a0d5bae5e08e108f1a628ce0b3b4d3648fbc1cf19ed869869610) and 2 more: [1](https://stellar.expert/explorer/public/tx/1f5cc7d8b40ed059e5cce743d631b4c5c70e1264c266dce6f7b67f23750a8034) [2](https://stellar.expert/explorer/public/tx/5cc0020a2794b67bb7cbcc204736948087c8088a9415344e7f524e5d64ac3572) |
| **Pay** | 19.5 XLM that are left go back to where they came from | −19.5 XLM | ML-DSA-65 | 0.0031727 | 00:58:19 | [`b78a0067`](https://stellar.expert/explorer/public/tx/b78a0067f8850197fb1ae01e59971ca6b55c118b3a142f180697eef92b9fc9ec) |

Check every one of them yourself, with nothing to install. It takes each quantum-safe signature apart and checks it:

```bash
node proof/check.mjs mainnet
```

### On Testnet

| | Where it is on Testnet | Its code, SHA-256 |
|---|---|---|
| Factory | [`CCF73X7FHMR3YBKN2C6NDPYHP5IQ526AWZC633UFN3ZQA7ZR3DV2RSDA`](https://stellar.expert/explorer/testnet/contract/CCF73X7FHMR3YBKN2C6NDPYHP5IQ526AWZC633UFN3ZQA7ZR3DV2RSDA) | `a23d3572cf57c30d428999eb9784a11623d5915f4d4c8b0da6c079f5ec61e235` |
| Every guard. This one belongs to `GDQT…XK6P` | [`CAWJGWH7M7ET5DCQQJ2ADNDRWSNT67JJRFHEU3CQKVXYG3SARE64MUXX`](https://stellar.expert/explorer/testnet/contract/CAWJGWH7M7ET5DCQQJ2ADNDRWSNT67JJRFHEU3CQKVXYG3SARE64MUXX) | `cca990510529bd7d6860adefcb7b89f8c77e5a1ec889670405a87d9e6df43de0` |
| Up or Down | [`CC5Y5C6M4HQGSVEAQI4CFQTJIPK3NBBYAH6LM3FD74POR6LNCGO3GSLD`](https://stellar.expert/explorer/testnet/contract/CC5Y5C6M4HQGSVEAQI4CFQTJIPK3NBBYAH6LM3FD74POR6LNCGO3GSLD) | `c16d3751e3f7389bbb70fe39a388cab1017901761b4caa13e6788d7595ef881e` |
| What makes a pocket | Made anew by `pnpm prove:pocket` | `db0fe0a436ae06574ace37ff418b74cb52271903b9647d898623defe9923853b` |
| A pocket, one person’s long or short on Lumens | One for each person | `0a33f50b0db1f02737f43064198a34ea0e7c7110405d89f0ee012b3726bf95cb` |

GitHub builds all five from this code on every push, and stops if a fingerprint is different from the one the wallet insists on. Then it runs `check.mjs`, which asks Stellar. [Compare them yourself](https://docs.stillmine.xyz/check/contracts#compare-it-yourself).

**Tests:** 80 for the contracts, and 1,117 for the rest: core 618, server 362, the screens 103, extension 19, phone app 15. [GitHub](.github/workflows/ci.yml) has them all as its checks, with the linter, types, builds, size limits and a search for secrets. The screens are pressed the way a person presses them: an amount typed in, a slide that stops halfway, a passkey that’s cancelled, a server that doesn’t answer. `pnpm coverage` shows, line by line, what the tests reach.

**Proofs** make real transactions on Testnet and stop at the first thing that isn’t true. The first one, `pnpm prove` in `packages/core`, ends like this:

```text
 36s T1  old key off, 0.00008 XLM 64b1d0d7…
 42s T1  paid from the same address, 0.1555218 XLM 016a33e7…
 48s T1  refused: same number (1), old number (11), a stranger's key (HostError: Error(Auth, InvalidAction))
 48s T1  the real old key is refused: tx_bad_auth
 48s T1  backup words alone can open the wallet for a change
101s T1  PASSED
101s T5  PASSED
101s T6  PASSED
101s T9  PASSED
```

| In `packages/core` | What it proves |
|---|---|
| `pnpm prove` | The same address pays with the new key, and its old key is refused. A device that dies halfway, a key that’s shut out, and a renewal that needs nobody |
| `pnpm prove:life` | One address’s whole life in 35 steps, from its ordinary key to other sites and other networks, with a second wallet that leaves at the end. It writes what it did into `proof/testnet.json`. `node proof/all.mjs --life` does the same and leaves the published list as it is. The dollars home from Arc take [Foundry’s](https://getfoundry.sh) `cast` |
| `pnpm prove:crash` | Our server is killed at the worst moments. Two payments arrive, never three |
| `pnpm prove:change` | 24 changes of keys and coins, most of them interrupted or attacked on the way |
| `pnpm prove:thief` | What a stranger without a key can try |
| `pnpm prove:link`, `:memo`, `:deposit` | Money by link with races and thieves, an exchange with everything going wrong on purpose, and a wallet opened with its owner’s own XLM |
| `pnpm prove:swap`, `:earn`, `:across`, `:solana` | Swaps, loans, and dollars to and from other networks. The Solana one runs a Solana on your own computer |
| `pnpm prove:rounds` | A real five-minute round with three bets on two sides, paid out by our server alone |
| `pnpm prove:pot` | Dollars into the pot on the traders’ other side at Noether, and out again after its half hour |
| `pnpm prove:pocket` | A long and a short on Lumens in contracts of their own: opened, stopped, followed, closed in parts, and pressed by a stranger |
| `pnpm prove:sites`, `:collect`, `:read` | An address that closes again whatever a site does, a collectible’s whole way, and a history of a thousand payments with none missing and none twice |
| `pnpm prove:bring`, `:wallet`, `:server` | Bringing an address that has a loan, an offer and an owner who changes their mind. Losing everything and coming back with the words. A wallet from start to end through our server |
| `pnpm prove:leave` | Leaving with nothing but backup words, stopped and killed on the way |

`prove:thief` and `prove:change` need `stellar contract build` in `contracts/liar` first. `prove:server` and `prove:bring` need `pnpm dev:api` running, and `prove:across` needs [Foundry’s](https://getfoundry.sh) `cast`.

### Checked on every change

[![checks](https://github.com/Blockchain-Oracle/stillmine/actions/workflows/ci.yml/badge.svg)](https://github.com/Blockchain-Oracle/stillmine/actions/workflows/ci.yml) [![review](https://github.com/Blockchain-Oracle/stillmine/actions/workflows/review.yml/badge.svg)](https://github.com/Blockchain-Oracle/stillmine/actions/workflows/review.yml)

A change gets to `main` through a pull request, once GitHub has done all of this with it:

| | What it looks at |
|---|---|
| **code** | Style, types, every sentence in six languages, and that no secret is in it |
| **tests** | All 1117 tests, and that they still reach as much of the code as before. Each package has a floor, and the table is on every run’s page |
| **builds** | The website, the extension, the server and the docs, and that no surface grew past its limit |
| **contracts** | Builds all five from the code here. The result has to be byte for byte what runs on Stellar. Then 80 tests on the compiled code |
| **record** | Asks Stellar again about every transaction of the address above |
| **images** | Makes the three containers, starts them, and asks each one something |
| **review** | CodeQL follows what comes in from outside through the code to where it could do harm, in TypeScript, Rust and the workflows |
| **packages** | Only releases at least two weeks old get in, so a stolen one is found before it gets here. None may run a script while it’s installed: [`pnpm-workspace.yaml`](pnpm-workspace.yaml) |

Then it makes the extension and the phone apps again, if something in them changed, checks that the Android app is signed with our key and asks for no permission it doesn’t need, and puts them under [Releases](https://github.com/Blockchain-Oracle/stillmine/releases/latest). How to take part: [CONTRIBUTING.md](CONTRIBUTING.md). The files: [`ci.yml`](.github/workflows/ci.yml), [`review.yml`](.github/workflows/review.yml).

### How each part was tried

Every payment in the table of features moved on Stellar’s Testnet. What pressed the button differs:

| | By a program, on Testnet | By hand, in the running app |
|---|---|---|
| Making a wallet, paying, being paid | Yes | Web, extension, iPhone app, Android app |
| Bringing an address over | Yes | Web, with a stand-in for the other wallet. Extension, with the words typed in |
| Swap | Yes | Web, iPhone app |
| Buying and selling on a coin’s page | Yes | Web, iPhone app, Android app |
| Up or Down | Yes, also paid out without our server | Web, iPhone app, Android app. Won, lost, and both sides at once |
| Long or short on Lumens at Zenex | Yes: $10 of Lumens with $1, opened, filled and closed | Web: a long and a short at ten times, more added, a stop and a profit, half closed, all closed, and one taken back that Zenex didn’t fill. iPhone app: opened, a stop set, closed |
| Long or short at Noether | Yes | Web, iPhone app, Android app: opened, stopped, more added, closed |
| Long or short on Lumens in a contract of its own | Yes, with a stage for the price, because Blend’s pool on Testnet always says the same one | |
| Earn and borrow | Yes | Web, iPhone app, Android app, with a loan to its very end |
| Social: a page shown and hidden, a trade copied | | Web, iPhone app, Android app: Bitcoin and a long on Bitcoin |
| Messages at a price | | Web and extension, also while closed |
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
| `MAINNET_SECRET` | The same for Mainnet, for real wallets there. Without it, Mainnet’s real screens and prices are there to look at |
| `PORT`, `DATA` | The server’s port, and the file it keeps everything in |
| `ORIGINS`, `SITE` | The website’s address, when it isn’t `http://localhost:5180` |
| `RUNNER_SECRET` | Our part in the market on Testnet: the pools at Mainnet’s prices, and ending rounds as soon as they’re over. Only one server in the world has it. Without it a round is still paid when somebody presses, or by `pnpm settle testnet` |
| `MARKET`, `RECORD`, `COPIES`, `MARKET_OFF` | Where the prices are kept, a copy of them every hour, or no market at all |
| `ZENEX_OFF` | While it’s set, no new long or short goes into Zenex. Closing there and taking money back always work |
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
contracts/                Five contracts, in Rust
  guard/                  Checks ML-DSA signatures and moves the owner’s coins
  factory/                Makes one guard per wallet. No owner, can’t be changed
  rounds/                 Up or Down: bets, who won, and paying them
  pockets/ pocket/        Makes one small contract per person, for a long or short on Lumens
  margin/                 What such a contract can do, with its loan from Blend
  tests/                  80 tests against the compiled code
  common/                 What they share
  collection/ liar/ stage/  A test collectible, a hostile coin, and a price for the proofs to move
packages/
  core/                   Everything that isn’t a screen
    src/keys/             Passkey → keys
    src/change/           The switch, and every later change
    src/flow/             One engine for every payment, with its states and times
    src/market/           Coins, prices and signals. results.ts: what a trader really made
    src/rounds/ trade/    Up or Down, and long or short
    src/social/ alerts/   A page shown by a signed sentence, and a message at a price
    src/send/ swap/ earn/ across/ sites/
    prove/                Proofs that make real transactions
    tools/leave.ts        Leaving without us
  ui/                     The screens, shared by all four surfaces
  tokens/                 Colours, type and spacing, made once
apps/
  web/                    The website and its front page
  extension/              Chrome: small window, side panel, tab
  mobile/                 iPhone and Android, with the widgets in modules/glance
  api/                    Our server
    src/carry/            What it may carry for anybody
    src/market/ rounds/ trades/ people/   The program beside it that reads and presses
    tools/settle.ts       Paying every round without us
  docs/                   docs.stillmine.xyz
proof/                    One address’s life, and the program that checks it
deploy/                   How each one is packed for a server
scripts/                  Size limits, the search for secrets, credits
LICENSES/                 The one licence that isn’t MIT’s kind
```

**Read these first:** [`contracts/guard/src/lib.rs`](contracts/guard/src/lib.rs) · [`contracts/tests/src/refuses.rs`](contracts/tests/src/refuses.rs) · [`contracts/rounds/src/lib.rs`](contracts/rounds/src/lib.rs) · [`packages/core/src/market/results.ts`](packages/core/src/market/results.ts) · [`packages/core/src/chain/change.ts`](packages/core/src/chain/change.ts) · [`packages/core/src/keys/derive.ts`](packages/core/src/keys/derive.ts) · [`packages/core/src/flow/engine.ts`](packages/core/src/flow/engine.ts) · [`apps/api/src/carry/allowed.ts`](apps/api/src/carry/allowed.ts)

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
| **Betting closes five minutes before the start** | The public price is an average. Whoever could bet inside those minutes would have seen a part of the answer |
| **Reflector decides, and the contract has no owner** | Then nobody has to trust us about who won, and we can’t be talked into anything |
| **No field for a result** | A trader’s numbers come from Stellar’s record or they aren’t there. A screenshot proves nothing |
| **One contract for each person’s long or short on Lumens** | A shared one is a pot worth breaking into. In ours there’s one person’s trade |
| **A page in Social is off until it’s signed for** | An address is public anyway, but standing on a list beside your results is something you decide |
| **A price nobody trades at isn’t shown** | “No price” is an answer. A made-up one costs somebody money |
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
| **29 and 30 December** | A new look, from the first screen on: one bar, one plus, white and near-black. The market with every coin’s real price, its page with candles, holders, trades and safety, search over all of it, a message at a price, widgets and shared coins. Up or Down, contract and screens. The guard learns to send home what a stop brought |
| **31 December** | All five contracts [on Mainnet](#on-mainnet). Long or short on 14 coins, and a contract of its own for Lumens. Every place to earn, and borrowing. Social with the leaderboard and copying a trade. All of it on the website, iPhone and Android, paid for with real Testnet transactions |
| **1 January 2027** | Lumens on Mainnet up to ten times, from $1, at Zenex: open, add, close a part, a stop, a profit, and taking back what wasn’t filled. And one address does all of it [on Mainnet](#on-mainnet): 42 transactions |

## What’s next

- **An outside review of the contracts,** by people who do this for Stellar. They’re [on Mainnet](#on-mainnet) already.
- **The App Store, Google Play and the Chrome Web Store.** Until then [every app is here](https://github.com/Blockchain-Oracle/stillmine/releases/latest).
- **Cash.** Take dollars out of the wallet as cash at a MoneyGram desk, in [more than 170 countries](https://moneygram.com/us/en/ramps), and bring cash in where they accept it. Their service already runs on Stellar.
- **Bitcoin and other coins from more networks,** straight to your Stellar address, through NEAR Intents.
- **Copy a trader.** Everything they do, within a sum and a limit that you set ahead.
- **More to bet on:** gold, stocks and currencies, over a week or a month. And getting out of a round before it ends.

## Questions people ask

**Is there a quantum computer that can do this?** No. Nobody has one today, and nobody knows the year. But an address you use now will still be public then. The time to change the key is before.

**Why not wait for Stellar’s own?** You can. It’s planned for early 2027. Until then the address stays as it is, and you’d still need a wallet that uses it.

**And when it arrives?** Your address can take a new kind of key the way it takes every change today: through one of its ways in. The address doesn’t move, and nobody who pays you notices.

**Can you take my money?** No. The only function that moves it wants a signature from your key, and the contract checks that. We don’t have the key, there’s no admin, and we can’t change your guard’s code.

**Can the old key ever come back?** No. Only your quantum-safe key can change who signs for the address, and Stillmine never gives the old one its weight back, not even when you leave. Nothing in Stillmine closes the address either.

**Can exchanges and friends still pay me?** Yes. It’s the same address, and they see no difference.

**What if I lose my phone?** If your passkey is in your Apple or Google account, it’s on your next phone too. If not: another device, or your 24 words in the extension or the phone app. Then press **I lost a device**.

**What if I lose everything?** Then nobody can open it, and that includes us. That’s why the wallet asks for backup words when the first money lands.

**Is a passkey quantum-safe?** Its own signature isn’t, so we don’t use it. We use the secret behind it, 32 bytes that no public key belongs to.

**Does my old wallet still work?** It can look, and it can’t pay. On Mainnet the same words still open the same address there. A switch is for one network at a time.

**Can I leave?** Yes, inside the wallet, or with `pnpm leave` and your words if we’re gone. The address then has an ordinary key again.

**What does it cost me?** Nothing for gas. It’s on us, for every payment, swap, trade and loan. Stellar’s deposit is on us too, so the balance you see is all yours to use. If you win a round, 3% of the win stays with us.

**Who decides whether I won a round?** Reflector’s public price on Stellar, read by a contract that nobody can change. We press the button that ends it, and so can you.

**Can I lose more than I put in?** No. In a round it’s what you bet. In a long or short it’s what you put behind it, and the page shows the price where that would happen before you open it.

**Can somebody fake their results in Social?** They can’t type them in. Every trade there names its transaction on Stellar, and coins that somebody was sent don’t count as won. [What was thought of](#where-a-traders-results-come-from).

**Does everybody see what I trade?** Only when you turn your page on, and your key has to sign for that. Your address is public on Stellar with or without us. We don’t put a name to it.

**How can you pay for everybody?** On Mainnet a payment costs us about 0.003 XLM, so a thousand of them cost 3. Making a wallet is the real cost, about 0.7 XLM, once. That’s why [each kind of action has its own budget](#what-our-server-may-do).

**Which networks do dollars come from?** Ethereum, Base, Arbitrum, Polygon, Optimism, Avalanche, Arc and Solana, and they go back out to all of them.

## Licence

[MIT](LICENSE). Every library inside, with its licence: [`credits.txt`](apps/web/public/credits.txt).

Connecting a wallet on a phone uses WalletConnect, under [its own licence](LICENSES/walletconnect.md). Portions © 2025 Reown, Inc. All Rights Reserved.
