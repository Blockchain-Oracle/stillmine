<p align="center">
  <a href="https://stillmine.xyz"><img src=".github/assets/banner.jpg" alt="Stillmine: an everyday Stellar wallet that’s already quantum-safe" width="100%"></a>
</p>

<h1 align="center">Stillmine</h1>

<p align="center">
  <b>An everyday Stellar wallet that’s already quantum-safe.</b><br>
  Pay anyone, swap and earn. Keep the Stellar address you already have, or start fresh with your face or finger.
</p>

<p align="center">
  <b><a href="https://stillmine.xyz/app">Open the wallet</a> · <a href="https://docs.stillmine.xyz">Docs</a> · <a href="https://stellar.expert/explorer/testnet/account/GAE5GGUBFHV6BYYF7DFDA7LRKUDBMQX4YCOHPKM53BHYN2G2TMQE54DB">A real address with its old key off</a> · <a href="#proof">Proof</a> · <a href="#how-to-run">How to run</a></b>
</p>

Stillmine switches off the ordinary key of a normal Stellar address and lets a quantum-safe one take over. **The address stays the same.** From then on a small contract on Stellar, the guard, moves the money only when it has checked an ML-DSA-65 signature. Around that is a whole wallet: pay, get paid, swap, lend and borrow, bring dollars in from other networks, and use other Stellar sites.

Built for **Stellar Hacks: Full Orbit**. [How it meets the event’s rules](#how-stillmine-meets-the-hackathon). It runs on Stellar’s Testnet.

## At a glance

| | |
|---|---|
| **What it is** | A self-custodial Stellar wallet on the web. A Chrome extension and an iPhone and Android app use the same screens, and [this is where they stand](#what-is-not-finished) |
| **Who it’s for** | Anyone with a Stellar address they don’t want to give up, and anyone who needs their first one |
| **What’s new** | A normal `G…` address, protected by ML-DSA today, without a new address and without waiting for the network’s own fix. [`contracts/guard/src/lib.rs`](contracts/guard/src/lib.rs) |
| **See it on Stellar** | [This address](https://horizon-testnet.stellar.org/accounts/GAE5GGUBFHV6BYYF7DFDA7LRKUDBMQX4YCOHPKM53BHYN2G2TMQE54DB) has its own key at weight **0**. It has [paid](https://stellar.expert/explorer/testnet/tx/625c16cd2d46baa0f06bbd34bdb78570ac5673005d8e8b95e1e9655d78a355ac), [swapped](https://stellar.expert/explorer/testnet/tx/f4233f99f886ff502081dda92fc32b2d5acea4f155561c6bce092ae1f3b1fe06) and [lent](https://stellar.expert/explorer/testnet/tx/eb5c5f396d78a8c2b7b7633e031e935b0cb9dbdccaefb2359c1a1e2b2b361731) since |
| **How you act** | One look or touch for each payment. The key is made from your passkey, used once and wiped. [`packages/core/src/keys`](packages/core/src/keys) |
| **What our server can do** | Pay the fee and carry your approval. It can’t move a protected address’s money, change an amount or add a key. [`apps/api/src`](apps/api/src) |
| **Contracts** | Factory `CDRPE2OIJZAB3UF5OUKFOVA3YE73WJGTZVIUE63H6KDWZ2KAYYZY7XU3`, without an owner and without a way to change it. It makes one guard for each wallet |
| **Checked by** | 26 contract tests and 707 others, and [proofs](#proof) that make real transactions, some of them with our server killed on the way |
| **Try it in two minutes** | Open the wallet, press **Make my wallet**, take the free coins, pay someone. Then press **Quantum-safe** and **See for yourself**: on Stellar’s public record the address’s own key stands with `w:0` |

**Reviewing with an AI assistant?** Give it this README and [`llms-full.txt`](https://docs.stillmine.xyz/llms-full.txt), the whole documentation as one text file. Every claim below links to the code that does it. [Everything Stillmine does](#everything-stillmine-does) and [Under the hood](#under-the-hood) are the full reference, and the [code map](#code-map) says where each piece lives.

## The problem

On Stellar, your address **is** your public key. Everyone who has ever paid you has it, and so does everyone who reads the public record. A large enough quantum computer could work out the private key from it and pay with your money. No such computer exists today, but an address you use for ten years will still be public when one does.

Stellar can check quantum-safe signatures already, [for contract accounts](https://developers.stellar.org/docs/build/quantum-readiness). That’s a new kind of address, starting with `C`. To use one you move everything you have, tell everybody who pays you, and find out which services can’t send to it. For the normal `G…` address that people and exchanges use, Stellar’s own fix is planned for the first quarter of 2027.

So somebody who has had one address for years, with their pay coming in there, has two choices today: give up the address, or wait.

## The idea

**Keep the address. Change what may spend from it.**

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/switch-dark.png">
    <img src=".github/assets/switch-light.png" alt="Before: your old key can do everything, and your address is public to all. After: your new quantum-safe key approves, your guard checks the approval, and your address is the same as before. Your old key counts for nothing. Four renewals and two ways in for later changes were agreed to ahead." width="860">
  </picture>
</p>

1. **You connect the wallet you have.** Your secret words stay in it. Our website has no field where anybody could type such words.
2. **You approve a few steps there.** Your address gives the guard permission to move its coins, then sets its own key’s weight to 0. In the same transaction it agrees to four renewals and two ways in for later changes, because afterwards it can’t sign any more.
3. **From then on your face or finger pays.** Your device makes an ML-DSA-65 key from your passkey’s secret, signs exactly one approval, and wipes the key. Stellar checks that signature inside the guard.
4. **Your old wallet can still look, and can’t pay.** Stellar’s own public record shows a zero beside the old key.

Somebody without a wallet skips the first two steps: one look or touch, about 15 seconds, and the wallet starts out like this.

**One real example.** On 26 December 2026 the address `GAE5…54DB` [switched its key off](https://stellar.expert/explorer/testnet/tx/50e9e676589eb3d2502e5e38c4b72c5458315c4a0033c87cf21ddb0fcb055946) at 16:19:00 UTC. Ten seconds later [it paid](https://stellar.expert/explorer/testnet/tx/625c16cd2d46baa0f06bbd34bdb78570ac5673005d8e8b95e1e9655d78a355ac) from the same address with its new key, and after that it [swapped XLM for 198.24 USDC](https://stellar.expert/explorer/testnet/tx/f4233f99f886ff502081dda92fc32b2d5acea4f155561c6bce092ae1f3b1fe06). The front page shows these very transactions, and reads the address from Stellar again while you look.

<table>
  <tr>
    <td width="25%"><img src="apps/docs/public/shots/old-key.webp" alt="An address from another wallet, before the switch. It says that the old key is on"></td>
    <td width="25%"><img src="apps/docs/public/shots/pay-check.webp" alt="Checking a payment before the approval"></td>
    <td width="25%"><img src="apps/docs/public/shots/swap.webp" alt="Swapping one coin for another"></td>
    <td width="25%"><img src="apps/docs/public/shots/protection.webp" alt="The Safety page, with the old key off"></td>
  </tr>
</table>

## How it works

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/system-dark.png">
    <img src=".github/assets/system-light.png" alt="Your device makes a key from your passkey, uses it and wipes it. The approval it writes goes to our server, which pays the fee. On Stellar your guard checks the approval and moves the money from your address, which is the same as before. Your old key counts for nothing. What really happened, your device asks Stellar and not us." width="860">
  </picture>
</p>

The full story, with every step you can check yourself: [How Stillmine works](https://docs.stillmine.xyz/how) · [How the old key is switched off](https://docs.stillmine.xyz/how/old-key) · [What the server can and can’t do](https://docs.stillmine.xyz/how/server)

### What it uses on Stellar

| Piece | What it does here | Where |
|---|---|---|
| `ml_dsa_65_verify`, in Protocol 30 | Stellar itself checks the quantum-safe signature | [`contracts/guard/src/lib.rs`](contracts/guard/src/lib.rs) |
| Custom accounts (`__check_auth`) | The guard decides which approvals count | [`contracts/guard/src/lib.rs`](contracts/guard/src/lib.rs) |
| Allowances (SEP-41 `approve`) | A normal address lets its guard move its coins | [`contracts/guard/src/lib.rs`](contracts/guard/src/lib.rs) (`allow`) |
| Account weights and pre-approved transactions | The old key goes to 0. Renewals and later changes are agreed to in advance | [`packages/core/src/chain/change.ts`](packages/core/src/chain/change.ts) |
| Passkeys (WebAuthn PRF) | Your face or finger unlocks the secret the key is made from | [`packages/core/src/keys/derive.ts`](packages/core/src/keys/derive.ts) |
| SEP-43 and SEP-60 | Stellar sites find the extension by themselves, and ask it the usual things | [`page.content.ts`](apps/extension/entrypoints/page.content.ts), [`apps/extension/src/sites`](apps/extension/src/sites) |
| WalletConnect | Connects wallets on a phone, and other Stellar sites | [`apps/api/src/phone`](apps/api/src/phone), [`apps/api/src/sites`](apps/api/src/sites) |
| Aquarius | Swaps | [`packages/core/src/swap`](packages/core/src/swap) |
| Blend | Lending and borrowing | [`packages/core/src/earn`](packages/core/src/earn) |
| Circle’s CCTP | Dollars to and from eight other networks | [`packages/core/src/across`](packages/core/src/across) |

## Everything Stillmine does

<details>
<summary><b>Starting</b>: a new wallet, the one you have, or a second device</summary>

| | What happens | Where |
|---|---|---|
| **Make my wallet** | One look or touch, and about 15 seconds. The new address has its own key off from the start | [`packages/core/src/make`](packages/core/src/make) |
| **Connect my wallet**, in the same browser | Finds the wallets that are installed, and switches after two or three approvals there | [`packages/ui/src/wallet/connect.tsx`](packages/ui/src/wallet/connect.tsx) |
| **Connect my wallet**, on a phone | Opens the wallet’s app or shows a code to scan. Our server sends each approval as the last one is done, so it takes one visit | [`apps/api/src/phone`](apps/api/src/phone) |
| Before the switch | It’s only looked at. What stays, what changes and what’s set aside is said first, and until the last step it can be undone | [`packages/ui/src/wallet/gate/bring.tsx`](packages/ui/src/wallet/gate/bring.tsx) |
| **Open my wallet** | The same passkey finds its wallet again, with nothing stored | [`contracts/factory/src/lib.rs`](contracts/factory/src/lib.rs) |
| Another device | Joins with its own key, by a link that works once and for 15 minutes | [`packages/core/src/change/pair.ts`](packages/core/src/change/pair.ts) |

</details>

<details>
<summary><b>Every day</b>: pay, get paid, people, history, coins and collectibles</summary>

| | What happens | Where |
|---|---|---|
| Pay | To an address, a saved person, a `name*site` or a code from the camera. Coins the other side can’t hold are caught before you approve | [`packages/core/src/send`](packages/core/src/send) |
| Pay an exchange | Memos are asked for when they’re needed, and a payment that an exchange refuses comes home | [`packages/core/src/send/onward.ts`](packages/core/src/send/onward.ts) |
| Send with a link | For somebody without a wallet. Whoever has the link can take it once. If nobody does, it comes back on the date you picked | [`packages/core/src/chain/link.ts`](packages/core/src/chain/link.ts) |
| Get paid | Your code, your address, or a link that asks for an amount | [`packages/ui/src/wallet/receive.tsx`](packages/ui/src/wallet/receive.tsx) |
| History | Read from Stellar and not from us, in words, with a file you can save | [`packages/core/src/read/activity.ts`](packages/core/src/read/activity.ts) |
| Coins and collectibles | Up to 40 coins. Each says who made it, or “Nobody we know” when it isn’t on a list | [`packages/ui/src/wallet/coin.tsx`](packages/ui/src/wallet/coin.tsx) |
| Six languages | English, Arabic (right to left), Spanish, French, Indonesian and Portuguese, and your own currency | [`packages/ui/src/locales`](packages/ui/src/locales) |

</details>

<details>
<summary><b>Swap, lend and borrow</b>: one approval each, and we add no fee</summary>

| | What happens | Where |
|---|---|---|
| Swap | The price renews every 15 seconds. The guard gives everything back unless at least “At least” arrives | [`packages/core/src/swap`](packages/core/src/swap) |
| Lend and take out | One pool on Blend. What you can lose is said before you press | [`packages/core/src/earn`](packages/core/src/earn) |
| Borrow | Dollars, with XLM put down in the same approval. Our own rule asks for 1.5 times the loan, though the pool would allow less | [`packages/core/src/earn/check.ts`](packages/core/src/earn/check.ts) |
| A loan that’s close to being sold | Home says so while there’s time to stop it | [`packages/ui/src/wallet/need.tsx`](packages/ui/src/wallet/need.tsx) |

</details>

<details>
<summary><b>Dollars from other networks, and back</b>: Ethereum, Base, Arbitrum, Polygon, OP, Avalanche, Arc and Solana</summary>

Out of a wallet in this browser or on a phone, through Circle’s own transfer, so no pool of anybody’s money stands in between. Our server starts looking for the transfer before the other wallet is asked, so the page can be closed. If we disappear halfway, [anyone can finish it](https://docs.stillmine.xyz/check/late).

The calls to the other networks are written by hand and held byte for byte against another tool, instead of adding two large libraries: [`packages/core/src/across`](packages/core/src/across).

[What has been tried with Testnet coins, and what hasn’t](#what-is-not-finished).

</details>

<details>
<summary><b>Other Stellar sites</b>: the address opens for ten minutes and closes by itself</summary>

A site can’t ask for an ML-DSA signature, so the address opens for it: at most ten minutes, with a key made for that one visit. The closing is signed **before** the opening, and both our server and your device hold it. While it’s open the wallet says “Not quantum-safe right now”.

| | |
|---|---|
| What you see | What leaves, what arrives and to whom, from Stellar’s own dry run and never from what the site says |
| What’s refused | Anything we can’t read, anything about the wallet’s protection, a permission that would go on afterwards, a message to sign. There’s no “sign anyway” |
| Tried on | Stellar’s own Laboratory: a payment and a contract call. [Transactions](#proof) |

[`packages/core/src/sites`](packages/core/src/sites) · [`packages/core/src/wallet/sites.ts`](packages/core/src/wallet/sites.ts) · [For people who build sites](https://docs.stillmine.xyz/how/for-sites)

</details>

<details>
<summary><b>The extension</b>: the whole wallet beside the page</summary>

As a popup, beside the page or in a full tab: [`apps/extension`](apps/extension). Sites find it by themselves, through SEP-60. It’s also where backup words from paper are typed, because an installed app is harder to fake than a page.

It isn’t in the Chrome Web Store yet. `pnpm --filter @stillmine/extension zip` packs it, and [these are the steps](https://docs.stillmine.xyz/use/extension).

</details>

<details>
<summary><b>The phone app</b>: iPhone and Android, drawn with the phone’s own parts</summary>

There’s no second copy of the screens and no web page inside. A small piece of our own reads the website’s components and CSS and draws them with the phone’s text, lists, buttons and movements: [`apps/mobile/src/draw`](apps/mobile/src/draw). What a phone does differently is a short list: [`apps/mobile/src/instead`](apps/mobile/src/instead).

It reads codes with the camera, opens when a pay link or a site’s code is pressed, and can say when money comes, when a loan is close to being sold and when a connected site asks: [`apps/api/src/messages`](apps/api/src/messages). A message never holds your own address or a site’s web address: [what each one says](https://docs.stillmine.xyz/check/privacy#notifications-on-your-phone).

Built, and tried in the iPhone simulator and the Android emulator. It isn’t given out yet.

</details>

<details>
<summary><b>Safety</b>: devices, backup words, renewals and leaving</summary>

| | What happens | Where |
|---|---|---|
| Backup words | 24 words that are a key of their own, and not a copy of your passkey. Asked about once, when the first money lands | [`packages/core/src/keys/words.ts`](packages/core/src/keys/words.ts) |
| Shut out a device | About half a minute later its key can do nothing any more, and it can’t read the next ways in | [`contracts/guard/src/lib.rs`](contracts/guard/src/lib.rs) (`keep_only`) |
| Renewals | Four, agreed to in advance. They carry an address for about two years and two months. Our server sends them, and anybody with a copy can | [Renewals](https://docs.stillmine.xyz/how/renewals) |
| Leaving | Takes the address out of Stillmine with a new ordinary key. Also without us: `pnpm leave` needs only the backup words, and asks only Stellar | [`packages/core/tools/leave.ts`](packages/core/tools/leave.ts) |

</details>

## Under the hood

<details>
<summary><b>Only your key can spend</b>: what the guard checks</summary>

- `run` is the only function that moves money. It takes coins from the owner, makes the approved calls and hands everything back, or undoes all of it when less than promised is there.
- The signature covers the coins, the amounts, the receiver and a random number. An approval lives for 24 blocks, about two minutes, and works once. The guard keeps its mark for a day, longer than any approval can live.
- There’s no admin. The factory can’t be changed, and a guard’s code only with one of its keys **and** its owner’s account together.
- A guard’s address follows from its first key, so making it first gains a stranger nothing.

Every one of these is a test against the compiled code: [`contracts/tests/src/refuses.rs`](contracts/tests/src/refuses.rs).

</details>

<details>
<summary><b>An address never gets stuck</b>: every change can stop anywhere</summary>

Stellar can’t undo a key that’s off, so nothing depends on one device or on us. The next way in is always stored, and read back from Stellar, before the last one is used. There are two of them, because Stellar uses one up even when it fails. If our server stops halfway, the device finishes. If both stop, any other key of the wallet can finish.

[`packages/core/src/change`](packages/core/src/change) · proof: [`packages/core/prove/change.ts`](packages/core/prove/change.ts), 24 changes, most of them interrupted or attacked on the way

</details>

<details>
<summary><b>Never paid twice, never “failed” too early</b></summary>

An approval that got lost may still land until its two minutes are over. So Stillmine never says that a payment failed before then. “Try again” keeps the same number, and the guard takes each number once. Every action goes through one engine, with its states and time limits in one place.

[`packages/core/src/flow`](packages/core/src/flow) · proof: [`packages/core/prove/crash.ts`](packages/core/prove/crash.ts) kills our server at the worst moments

</details>

<details>
<summary><b>Our server isn’t believed</b></summary>

Whether an address is safe, whether a payment arrived and what somebody holds is read from Stellar by the device. When we made our own server lie about the balance, the history and the live line, none of it showed. It pays fees within daily limits for each wallet and each visitor, so a crowd can’t empty it: [`apps/api/src/limits.ts`](apps/api/src/limits.ts), [`apps/api/src/carry/allowed.ts`](apps/api/src/carry/allowed.ts).

</details>

<details>
<summary><b>Your key exists for a moment</b></summary>

The passkey answers with 32 secret bytes. HKDF-SHA256 turns them into an ML-DSA-65 key for approvals and an ML-KEM-768 key for what only you may read. Both are wiped after use. They’re never stored and never sent.

[`packages/core/src/keys/derive.ts`](packages/core/src/keys/derive.ts), with [@noble/post-quantum](https://github.com/paulmillr/noble-post-quantum)

</details>

## How Stillmine meets the hackathon

| The event asks | How Stillmine meets it | Check it |
|---|---|---|
| “Something that runs on Stellar… Include your contract IDs or a few transaction hashes” | Two contracts of ours on Testnet, and every action a transaction there | [Proof](#proof) |
| “what it does, who it is for, and how to run it” | This page | [At a glance](#at-a-glance), [How to run](#how-to-run) |
| “If something is unfinished or mocked, say so.” | Nothing in the wallet is mocked. What’s unfinished is listed | [What is not finished](#what-is-not-finished) |
| **Working product** (30) | Make a wallet, get free coins, pay, swap, lend, and read each one on Stellar’s public record | [Open the wallet](https://stillmine.xyz/app) |
| **Innovation** (25) | ML-DSA protection for a normal `G…` address that keeps its number. Stellar plans its own for early 2027 | [`contracts/guard`](contracts/guard/src/lib.rs), [an address](https://horizon-testnet.stellar.org/accounts/GAE5GGUBFHV6BYYF7DFDA7LRKUDBMQX4YCOHPKM53BHYN2G2TMQE54DB) with a 0 beside its own key |
| **Market fit** (25) | It’s a wallet first. People keep the address they’re paid at, and need no second app to pay, swap, lend or use a Stellar site | [Everything Stillmine does](#everything-stillmine-does) |
| **Code quality** (20) | A guard of 341 lines, one shared core for four surfaces, tests where a mistake would cost money, and the same checks on every push | [Code map](#code-map), [`ci.yml`](.github/workflows/ci.yml) |

## Proof

All on Stellar’s Testnet. Stellar wipes it now and then, so these links won’t last forever.

**Contracts**

| | |
|---|---|
| Factory | [`CDRPE2OIJZAB3UF5OUKFOVA3YE73WJGTZVIUE63H6KDWZ2KAYYZY7XU3`](https://stellar.expert/explorer/testnet/contract/CDRPE2OIJZAB3UF5OUKFOVA3YE73WJGTZVIUE63H6KDWZ2KAYYZY7XU3) |
| Factory’s code, SHA-256 | `a23d3572cf57c30d428999eb9784a11623d5915f4d4c8b0da6c079f5ec61e235` |
| Every guard’s code, SHA-256 | `7351df8f99b4b1bbf6335078767a3a17d3ab552e05bef38b1703e4926a32494e` |

[How to compare them with this code yourself](https://docs.stillmine.xyz/check/contracts#compare-it-yourself)

**Transactions**

| When (UTC) | What it did | Transaction |
|---|---|---|
| 26 Dec 2026, 16:19:00 | The old key of `GAE5…54DB` goes to weight 0 | [`50e9e676…`](https://stellar.expert/explorer/testnet/tx/50e9e676589eb3d2502e5e38c4b72c5458315c4a0033c87cf21ddb0fcb055946) |
| 26 Dec 2026, 16:19:10 | The same address pays, approved with ML-DSA-65 | [`625c16cd…`](https://stellar.expert/explorer/testnet/tx/625c16cd2d46baa0f06bbd34bdb78570ac5673005d8e8b95e1e9655d78a355ac) |
| 26 Dec 2026, 16:19:25 | It swaps XLM for USDC | [`f4233f99…`](https://stellar.expert/explorer/testnet/tx/f4233f99f886ff502081dda92fc32b2d5acea4f155561c6bce092ae1f3b1fe06) |
| 26 Dec 2026, 16:19:40 | It lends | [`eb5c5f39…`](https://stellar.expert/explorer/testnet/tx/eb5c5f396d78a8c2b7b7633e031e935b0cb9dbdccaefb2359c1a1e2b2b361731) |
| 26 Dec 2026, 14:45:10 | Signed for Stellar’s own Laboratory while the address was open: a payment | [`b9d41547…`](https://stellar.expert/explorer/testnet/tx/b9d4154723b4d52d40c5023c8ae6c2c557fea135161fd2d320239bea199bd1d4) |
| 26 Dec 2026, 14:54:50 | That address closes by itself | [`b5bc275f…`](https://stellar.expert/explorer/testnet/tx/b5bc275f38860ae4561715d789f5e3b9033ffbde371cb916751abf6a85d5ea0b) |
| 26 Dec 2026, 14:58:45 | Open again, for a contract call in the Laboratory | [`f2f264ff…`](https://stellar.expert/explorer/testnet/tx/f2f264ff47762c3a5780f7ebd88f8f6c5efb4591081acffa88a021acdafd0752) |
| 26 Dec 2026, 15:08:30 | And closed again by itself | [`17791198…`](https://stellar.expert/explorer/testnet/tx/17791198aad07f8fd254e4bc24d52f2608e5bf79f871dce6fe354715a9bf6885) |

**Tests:** 26 for the contracts, against the compiled code, and 707 for the rest (core 464, server 220, extension 13, phone app 10). [CI](.github/workflows/ci.yml) runs the linter, types, tests, builds, size limits, a search for secrets and the contract tests.

**Proofs** make real transactions on Testnet and stop at the first thing that isn’t true. In `packages/core`:

| Command | What it proves |
|---|---|
| `pnpm prove` | The same address pays with the new key, and its old key is refused |
| `pnpm prove:crash` | Our server is killed at the worst moments. Two payments arrive, never three |
| `pnpm prove:change` | 24 changes, most of them interrupted or attacked on the way |
| `pnpm prove:thief` | What a stranger without a key can try. Run `stellar contract build` in `contracts/liar` first |
| `pnpm prove:link` | Money by link, with races and thieves |
| `pnpm prove:leave` | Leaving with nothing but backup words, stopped and killed on the way |

## How to run

You need [Node.js](https://nodejs.org) 24.5 or newer and [pnpm](https://pnpm.io) 11.

```bash
git clone https://github.com/Blockchain-Oracle/stillmine && cd stillmine && pnpm install
```

**One command starts it,** the server and the website:

```bash
pnpm start
```

Open `http://localhost:5180/app` in a browser with passkeys. There’s nothing to set up: the first time, the server makes itself a key for Testnet and gets free coins for it. That takes about ten seconds, and then it prints `"at":"ready"`.

| Also | |
|---|---|
| `pnpm check` | Linter, types, tests, builds, size limits, search for secrets |
| `cd contracts && stellar contract build && cargo test -p tests` | The contracts’ own tests. Needs Rust and [Stellar’s command-line tool](https://developers.stellar.org/docs/tools/cli) |
| `cd packages/core && pnpm prove` | The first proof, on Testnet |
| `pnpm dev:extension` | Chrome with the extension in it |
| `pnpm dev:docs` | The docs |

**Settings,** all optional, in `apps/api/.env`:

| Name | What it turns on |
|---|---|
| `WALLETCONNECT_PROJECT_ID` | Connecting a wallet on a phone, and other Stellar sites. Needs a free project at [WalletConnect](https://dashboard.walletconnect.com) |
| `TESTNET_SECRET` | The server’s own key for Testnet. Made for you if it’s missing |
| `ORIGINS`, `SITE` | The website’s address, when it isn’t `http://localhost:5180` |
| `APPLE_KEY`, `APPLE_KEY_ID`, `APPLE_TEAM`, `GOOGLE_KEY` | Messages to phones while the app is closed. Needs accounts at Apple and Firebase |

## Code map

```text
contracts/          The guard and the factory, in Rust
  guard/              Checks ML-DSA signatures and moves the owner’s coins
  factory/            Makes one guard per wallet. No owner, can’t be changed
  tests/              26 tests against the compiled code
  common/             What both of them share
  collection/ liar/   A test collectible, and a hostile coin for the proofs
packages/
  core/             Everything that isn’t a screen
    src/keys/         Passkey → keys
    src/change/       The switch, and every later change
    src/flow/         One engine for every payment, with its states and times
    src/send/ swap/ earn/ across/ sites/
    prove/            Proofs that make real transactions
    tools/leave.ts    Leaving without us
  ui/               The screens, shared by all four surfaces
  tokens/           Colours, type and spacing, made once
apps/
  web/              The website and its front page
  extension/        Chrome: popup, side panel, tab
  mobile/           iPhone and Android
  api/              Our server
  docs/             docs.stillmine.xyz
deploy/             How each one is packed for a server
scripts/            Size limits, the search for secrets, credits
LICENSES/           The one licence that isn’t MIT’s kind
```

**Read these first:** [`contracts/guard/src/lib.rs`](contracts/guard/src/lib.rs) · [`contracts/tests/src/refuses.rs`](contracts/tests/src/refuses.rs) · [`packages/core/src/change/index.ts`](packages/core/src/change/index.ts) · [`packages/core/src/flow/engine.ts`](packages/core/src/flow/engine.ts) · [`packages/core/src/keys/derive.ts`](packages/core/src/keys/derive.ts) · [`apps/api/src/carry/allowed.ts`](apps/api/src/carry/allowed.ts)

## What is not finished

- **It runs on Testnet only.** Nobody outside Stillmine has reviewed the contracts yet.
- **The guard checks ML-DSA, not Stellar itself.** The computers that run Stellar still sign with ordinary keys. Stillmine protects your address, not the network.
- **For about ten minutes at a time an address isn’t quantum-safe:** while it’s open for another site. A few seconds, too, during a change such as adding a coin.
- **The phone app** has been tried on simulators and not on a real phone yet. **The extension** isn’t in the Chrome Web Store yet. GitHub makes both again when they change, and puts them on [Releases](https://github.com/Blockchain-Oracle/stillmine/releases/latest).
- **Paying by holding two phones together** was tried with two iPhone simulators. Between two Android phones it’s built and hasn’t been tried on real ones.
- **Other networks:** Arc has been tried both ways, and Base and Solana outwards. The rest is built and hasn’t had a real test transfer yet.
- **Connecting a wallet on a phone trusts our server** to ask it for the right thing, so that way stays off on Mainnet until your own device writes each question.
- **Paying, swapping, lending and making a wallet need our server.** Seeing your money, getting paid, changing keys and leaving don’t.
- **There’s no spending limit.** Any one of your keys can do everything, so look after each of them.

The longer list, with what could still go wrong: [What we don’t claim](https://docs.stillmine.xyz/check/limits).

## Earlier work

Stillmine is new code, started on 24 December 2026. How the passkey is asked for its secret follows [Kannuki](https://kannuki.xyz), an earlier wallet by the same author.

## Licence

[MIT](LICENSE). Every library inside, with its licence: [`credits.txt`](apps/web/public/credits.txt).

Connecting a wallet on a phone uses WalletConnect, under [its own licence](LICENSES/walletconnect.md). Portions © 2025 Reown, Inc. All Rights Reserved.
