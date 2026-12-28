<p align="center">
  <a href="https://stillmine.xyz"><img src=".github/assets/banner.jpg" alt="Stillmine: an everyday Stellar wallet that’s already quantum-safe" width="100%"></a>
</p>

<h1 align="center">Stillmine</h1>

<p align="center">
  <b>An everyday Stellar wallet that’s already quantum-safe.</b><br>
  Pay, get paid, swap, bridge, lend and borrow, on the address you already have.
</p>

<p align="center">
  <b><a href="https://stillmine.xyz/app">Open the wallet</a> · <a href="https://github.com/Blockchain-Oracle/stillmine/releases/latest">Android, iPhone, Chrome</a> · <a href="https://docs.stillmine.xyz">Docs</a> · <a href="#check-it-yourself">Check it yourself</a> · <a href="#every-feature-with-its-transaction">Every feature</a> · <a href="#how-to-run">How to run</a></b>
</p>

**Stillmine makes the Stellar address you already have quantum-safe today.** The address’s ordinary key goes to weight 0. From then on a small contract, your guard, moves the money, and only after Stellar itself has checked an ML-DSA-65 signature. The address stays the same, and so does everybody who pays you there.

Around that is a whole wallet. Pay a person, a name, a link, an exchange, or a phone held against yours. Swap, lend and borrow. Bring dollars in from eight other networks and send them back. Keep collectibles, and use other Stellar sites. Your face or finger approves each payment, and we pay the fees. It’s one wallet on the web, in Chrome, on iPhone and on Android, in six languages.

Built for **Stellar Hacks: Full Orbit**, from the first line on 24 December 2026. It runs on Stellar’s Testnet, and Mainnet is next.

## At a glance

| | |
|---|---|
| **Who it’s for** | Anyone who’s paid at a Stellar address they don’t want to give up, and anyone who needs their first one |
| **What’s new** | ML-DSA on a normal `G…` address. Since Protocol 30, Stellar checks ML-DSA for contract accounts. For normal ones it’s [planned for early 2027](https://stellar.org/blog/foundation-news/stellars-quantum-preparedness-update). The guard joins the two now, in 341 lines: [`contracts/guard/src/lib.rs`](contracts/guard/src/lib.rs) |
| **See it on Stellar** | [`GB7Z…VKTT`](https://horizon-testnet.stellar.org/accounts/GB7ZCLRUUZOLKIE56TKDWH3MX32ZDEKJ4IBYX7HM4E2VDTXZR3ZWVKTT) has done everything this wallet can do, [27 transactions](#every-feature-with-its-transaction), with its ordinary key at **0** |
| **Check all of it** | `node proof/check.mjs`. Nothing to install, a few seconds, and it asks Stellar and not us. [What it answers](#check-it-yourself) |
| **What our server can do** | Pay the fee and carry an approval. It can’t change one, add a key, or move a protected address’s money: [`apps/api/src/carry/allowed.ts`](apps/api/src/carry/allowed.ts) |
| **Contracts** | Factory `CDRPE2OIJZAB3UF5OUKFOVA3YE73WJGTZVIUE63H6KDWZ2KAYYZY7XU3`. It has no owner and can’t be changed. It makes one guard for each wallet |
| **Tested by** | 26 contract tests on the compiled code, 707 others, and [19 proofs](#proof) that make real transactions, some with our server killed on the way |

## Check it yourself

By hand, or by any tool that can run a command. No account, no key, and none of our servers.

**1. The ordinary key counts for nothing.** Ask Stellar who may sign for the address:

```bash
curl -s https://horizon-testnet.stellar.org/accounts/GB7ZCLRUUZOLKIE56TKDWH3MX32ZDEKJ4IBYX7HM4E2VDTXZR3ZWVKTT | grep -A3 '"weight": 0'
```

```text
      "weight": 0,
      "key": "GB7ZCLRUUZOLKIE56TKDWH3MX32ZDEKJ4IBYX7HM4E2VDTXZR3ZWVKTT",
      "type": "ed25519_public_key"
    }
```

The `key` is the address itself. It takes a weight of 1 to pay.

**2. The address did all of it, and every quantum-safe signature is real.** From a clone of this repository, with Node.js 24.8 or newer:

```bash
node proof/check.mjs
```

```text
✓ 15:42:16  Before               bf93091a…  its ordinary key
✓ 15:43:01  The switch           77bffb7a…  its ordinary key
✓ 15:43:16  Pay                  e62a0537…  ML-DSA-65, 3,309 bytes, signature checked
✓ 15:43:26  Pay an exchange      1d30371c…  ML-DSA-65, 3,309 bytes, signature checked
… 23 more like these

GB7ZCLRUUZOLKIE56TKDWH3MX32ZDEKJ4IBYX7HM4E2VDTXZR3ZWVKTT
  transactions             27 of 27 are on Stellar’s record and succeeded
  quantum-safe signatures  18 of 18 are real
  with one bit changed     0 of 18 are
  ordinary keys            0 of the 1 it takes to pay
  the guard runs           7351df8f99b4b1bbf6335078767a3a17d3ab552e05bef38b1703e4926a32494e, the code in contracts/guard

Everything holds.
```

It takes the signatures out of Stellar’s own record and verifies them on your computer. Then it changes one bit of each payment and verifies again, to show that the check can say no: [`proof/check.mjs`](proof/check.mjs), [`proof/testnet.json`](proof/testnet.json).

**3. The rest, one command each**

| The claim | Run | You should see |
|---|---|---|
| The code here is the code on Stellar | `cd contracts && stellar contract build` | `Wasm Hash:` `7351df8f…2494e` for the guard, and `a23d3572…1e235` for the factory. GitHub compares them [on every push](.github/workflows/ci.yml) |
| The guard refuses what it should | then `cargo test -p tests` | 26 passed: a changed amount, a used approval, a stranger’s key, a swap that pays too little |
| A brand-new address does it now | `cd packages/core && pnpm prove` | About two minutes. The new key pays, and `the real old key is refused` |
| The rest of the code does what it says | `pnpm install && pnpm test` | 707 passed |
| You can use it | [`pnpm start`](#how-to-run) | A wallet at `localhost:5180/app`, with free coins to try it |

## The problem

On Stellar, your address **is** your public key. Everyone who has ever paid you has it, and so does everyone who reads the public record. A large enough quantum computer could work out the private key from it and spend your money. None exists today, but an address you use for ten years will still be public when one does.

Stellar can check quantum-safe signatures already, [for contract accounts](https://developers.stellar.org/docs/build/quantum-readiness). That’s a new kind of address, starting with `C`. To use one you move everything you have, tell everybody who pays you, and find out who can’t send to it. For the normal `G…` address that people and exchanges use, Stellar’s own answer is planned for the first quarter of 2027.

So somebody who’s been paid at one address for years has two choices today: give up the address, or wait.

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

Somebody without a wallet skips the first two: one look or touch, about 20 seconds, and the wallet starts out like this.

**One real example.** On 28 December 2026 the address `GB7Z…VKTT` was an ordinary one, trading with an ordinary key. At 15:43:01 UTC [that key switched itself off](https://stellar.expert/explorer/testnet/tx/77bffb7a75226ec7acf1c91399c2d63f8210faea974fcd1685f4161998dbbd35). When it tried to pay again, Stellar answered `tx_bad_auth`. At 15:43:16 [the same address paid 20 USDC](https://stellar.expert/explorer/testnet/tx/e62a05377c6603aab320f0802e6074db72f1a7f6a8b968296fcc906091af6312) with its new key. And at 15:43:41 [somebody paid it 35 USDC](https://stellar.expert/explorer/testnet/tx/7183c6cbda81690188d6b9ab89c3cbf4dbcae9c88653626bf223c697a933fd10), where they always had.

<table>
  <tr>
    <td width="25%"><img src="apps/docs/public/shots/old-key.webp" alt="An address from another wallet, before the switch. It says that the old key is on"></td>
    <td width="25%"><img src="apps/docs/public/shots/pay-check.webp" alt="Checking a payment before the approval"></td>
    <td width="25%"><img src="apps/docs/public/shots/swap.webp" alt="Swapping one coin for another"></td>
    <td width="25%"><img src="apps/docs/public/shots/protection.webp" alt="The Safety page, with the old key off"></td>
  </tr>
</table>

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

One address’s whole life on 28 December 2026: ordinary first, then quantum-safe, with everything a person can do in the wallet done once. ([Tap to pay](#tap-to-pay) takes two phones, so its transaction is above.) `pnpm prove:life` in `packages/core` does all of it again with a new address, in about ten minutes: [`prove/life.ts`](packages/core/prove/life.ts).

| | What happened | Who said yes | UTC | On Stellar |
|---|---|---|---|---|
| **Before** | Its ordinary key adds USDC, swaps for 150 of them and leaves an offer open | Its ordinary key | 15:42:16 | [`bf93091a`](https://stellar.expert/explorer/testnet/tx/bf93091a025fb1baea4acf37bd5c0aa16ecfeb06017da58757ea538238917afa) |
| **The switch** | The ordinary key sets its own weight to 0. The address stays the same | Its ordinary key | 15:43:01 | [`77bffb7a`](https://stellar.expert/explorer/testnet/tx/77bffb7a75226ec7acf1c91399c2d63f8210faea974fcd1685f4161998dbbd35) |
| **Pay** | The same address pays 20 USDC with its new key | ML-DSA-65 | 15:43:16 | [`e62a0537`](https://stellar.expert/explorer/testnet/tx/e62a05377c6603aab320f0802e6074db72f1a7f6a8b968296fcc906091af6312) |
| **Pay an exchange** | 5 XLM with the memo the exchange asks for | ML-DSA-65 | 15:43:26 | [`1d30371c`](https://stellar.expert/explorer/testnet/tx/1d30371c1d56706b52580ad24fafa7c34632d8223e9603ae2278d21f517be78a) |
| **Get paid** | Somebody pays it 35 USDC, at the address they always had | Somebody else | 15:43:41 | [`7183c6cb`](https://stellar.expert/explorer/testnet/tx/7183c6cbda81690188d6b9ab89c3cbf4dbcae9c88653626bf223c697a933fd10) |
| **Make my wallet** | A new wallet from one passkey. Its own ordinary key is off from the start | Its ordinary key | 15:43:56 | [`6826c5bb`](https://stellar.expert/explorer/testnet/tx/6826c5bb17091e13eaf35d2c1918d4c6341dac24ab783c3712c3c342489ab3f5) |
| **Send with a link** | 25 XLM set aside for whoever has the link, back home in 7 days if nobody comes | ML-DSA-65 | 15:44:06 | [`0812ef43`](https://stellar.expert/explorer/testnet/tx/0812ef430c6d414b8c5e76341ef8f3c920a9f6443dd27bfe35ba95b8ab509186) |
|  | The new wallet takes them | Whoever has the link | 15:44:16 | [`2f0babae`](https://stellar.expert/explorer/testnet/tx/2f0babae3d3db427882e730a6d2c1cde76d29540b54954d842fa0420d6aea9b0) |
| **Swap** | 500 XLM for USDC on Aquarius, or everything back | ML-DSA-65 | 15:44:31 | [`a7fb7940`](https://stellar.expert/explorer/testnet/tx/a7fb7940a2c87c3a2e7499b29b2e98c6c936da670e9a5613b4474f0cbdfa3a5e) |
| **Lend** | 50 USDC into Blend v2.1 | ML-DSA-65 | 15:44:41 | [`5ea52efa`](https://stellar.expert/explorer/testnet/tx/5ea52efa8ff1defe9e26c6817d92f674ad2c6cab9c22b796ed11a2e76c88aa44) |
|  | 20 of them back out | ML-DSA-65 | 15:44:56 | [`fe134810`](https://stellar.expert/explorer/testnet/tx/fe134810ed15ccb99aa02f0d982bb9097804c28d289ba3a64ceb4990710da848) |
| **Borrow** | 60 USDC, with 500 XLM put down in the same approval | ML-DSA-65 | 15:45:06 | [`774daacb`](https://stellar.expert/explorer/testnet/tx/774daacb311efbf2d131f9c636be4b625d05d4741a6767024a740d00080c428a) |
|  | All of it paid back | ML-DSA-65 | 15:45:16 | [`b573e4d8`](https://stellar.expert/explorer/testnet/tx/b573e4d86bfeb0b24d996dd7457decad5173866dd667c0f04e76d66675da10ca) |
|  | And the XLM taken back | ML-DSA-65 | 15:45:31 | [`a5281d7d`](https://stellar.expert/explorer/testnet/tx/a5281d7dc03f869dafea9a360047aba8b50a5949affe4346739e8453d43958b3) |
| **Add a coin** | Room for BLND, while the ordinary key stays off | ML-DSA-65 | 15:45:51 | [`9e0d31c1`](https://stellar.expert/explorer/testnet/tx/9e0d31c1931a89520edce2ef14f73909a720a2f51e243f893e1171c59a36cbac) |
| **Collectibles** | The collection lets the wallet send its pieces | ML-DSA-65 | 15:46:46 | [`c1febd8f`](https://stellar.expert/explorer/testnet/tx/c1febd8fefb6a3ed59a7ac6b1e54028a1e05ddc610eef6ced8bf41fca362b736) |
|  | “Stone 40” goes to the other wallet | ML-DSA-65 | 15:47:21 | [`8856ffc3`](https://stellar.expert/explorer/testnet/tx/8856ffc39a4c88d78f9c102c7ec40a412def71c5754c3a97eedff18507d74e68) |
| **Other Stellar sites** | The address opens for one visit, with a key made for it | ML-DSA-65 | 15:47:36 | [`c34249ee`](https://stellar.expert/explorer/testnet/tx/c34249eeda4e04c1396508d8e066ef119e3a63d7956dc50bd75c9738d0d7959e) |
|  | A payment that a site asks for, signed for it | A key for one visit | 15:48:01 | [`bfcb2f28`](https://stellar.expert/explorer/testnet/tx/bfcb2f2856cad6e5de0b209eafcf028c582c8068251d66912d66fbff3e38a801) |
|  | It closes by itself, with a paper signed before it was opened | Agreed ahead | 15:48:56 | [`41d073dc`](https://stellar.expert/explorer/testnet/tx/41d073dc68b05c0efdf16a4ca61eca8727ea668bcfa463c219631b104d38ace1) |
| **Backup words** | 24 words become a second key of their own | ML-DSA-65 | 15:49:11 | [`3f4715b1`](https://stellar.expert/explorer/testnet/tx/3f4715b106ff8af3b41fbb09c61ac075e6d33ca606cdb73e685efa1a2849ee9b) |
| **Another device** | A laptop joins with its own key, by a link that works once | ML-DSA-65 | 15:49:31 | [`31d33a39`](https://stellar.expert/explorer/testnet/tx/31d33a391ca94f138a9a4152f49fae14e063d756a4ce6321e61b1e50483212b9) |
|  | The laptop pays, with its own key | ML-DSA-65 | 15:49:46 | [`add7bb85`](https://stellar.expert/explorer/testnet/tx/add7bb85146300aaa0b070be649106540f2478de8d34f8bfc3084a986a508916) |
| **Shut out a device** | The laptop is lost, so its key goes | ML-DSA-65 | 15:50:01 | [`9ff472c1`](https://stellar.expert/explorer/testnet/tx/9ff472c1f4c4e185fe2706a7aabbe5c05b52850cd9aac2c66c78f2714b976d50) |
| **To another network** | 12 USDC to an address on Arc, through Circle’s CCTP ([on Arc](https://explorer.testnet.arc.io/tx/0xe8bd1a28fd32d3d95153be104475fff02ff7cd3b5ec240f7ca9cafd4d1c12e1b)) | ML-DSA-65 | 15:50:36 | [`9fed69c9`](https://stellar.expert/explorer/testnet/tx/9fed69c9200e49b87ae365d665de10f317285ae0e4c2837b660524c4c5cc4c83) |
| **From another network** | 5 USDC home from Arc, to the same Stellar address ([on Arc](https://explorer.testnet.arc.io/tx/0x2a951a4c1bc9c9668d7a4d1cda5af0083bd4506d3401186d05805aff41235c4b)) | Somebody else | 15:51:11 | [`e1e54b76`](https://stellar.expert/explorer/testnet/tx/e1e54b76d2ef6a39a44d1fb9ae26dcb7502bdb11c527e1adddb415351d87d6b2) |
| **Leaving** | The other wallet goes back to an ordinary key, and out of Stillmine | Agreed ahead | 15:51:36 | [`0025844e`](https://stellar.expert/explorer/testnet/tx/0025844e6cfa0c18b264a21e877d7e02011e2b08c6e9986ec829194f9b2049cb) |

**Who said yes:** *ML-DSA-65* is the wallet’s quantum-safe key, checked by Stellar. *Agreed ahead* is a transaction the address approved earlier and anybody may send. *A key for one visit* counts for ten minutes at most. [`proof/testnet.json`](proof/testnet.json) has the full numbers. `https://horizon-testnet.stellar.org/transactions/` with one of them behind it is Stellar’s own record as JSON. The exchange and the site in this run are accounts of ours that behave like one. A real site, Stellar’s Laboratory, is under [Other Stellar sites](#everything-stillmine-does).

**And what Stellar or the guard refused,** in the same run. A refused payment leaves no transaction:

| | What was tried | The answer |
|---|---|---|
| **The switch** | The ordinary key tries to pay afterwards | `tx_bad_auth` |
| **Shut out a device** | The lost laptop tries to pay | `key-removed` |

## Look round without signing up

[**stillmine.xyz/try**](https://stillmine.xyz/try) opens a wallet of ours, a real one with real Testnet transactions. You can look at everything, and only our passkey can spend. [**Make my wallet**](https://stillmine.xyz/app) gives you your own in about 20 seconds, with free coins.

Android, iPhone simulator and Chrome: [the newest build of each](https://github.com/Blockchain-Oracle/stillmine/releases/latest), made by GitHub from this code whenever it changes.

## How it works

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/system-dark.png">
    <img src=".github/assets/system-light.png" alt="Your device makes a key from your passkey, uses it and wipes it. The approval it writes goes to our server, which pays the fee. On Stellar your guard checks the approval and moves the money from your address, which is the same as before. Your old key counts for nothing. What really happened, your device asks Stellar and not us." width="860">
  </picture>
</p>

[How Stillmine works](https://docs.stillmine.xyz/how) · [How the old key is switched off](https://docs.stillmine.xyz/how/old-key) · [What the server can and can’t do](https://docs.stillmine.xyz/how/server) · [All of the docs as one text file](https://docs.stillmine.xyz/llms-full.txt)

### What it uses on Stellar

Most of this shipped in 2026.

| Piece | What it does here | Where |
|---|---|---|
| **ML-DSA in contracts** ([CAP-87](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0087.md), Protocol 30) | `ml_dsa_65_verify`: Stellar itself checks the quantum-safe signature | [`guard/src/lib.rs`](contracts/guard/src/lib.rs) |
| **Approvals that name their signer** ([CAP-71](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0071.md), Protocol 27) | An approval for one guard can’t be used on another | [`chain/approval.ts`](packages/core/src/chain/approval.ts) |
| **Custom accounts** (`__check_auth`) | The guard decides which approvals count | [`guard/src/lib.rs`](contracts/guard/src/lib.rs) |
| **Weights and transactions agreed ahead** | The old key goes to 0. Renewals and later changes are approved in advance | [`chain/change.ts`](packages/core/src/chain/change.ts) |
| **Allowances** (SEP-41) | A normal address lets its guard, and nobody else, move its coins | [`guard/src/lib.rs`](contracts/guard/src/lib.rs) (`allow`) |
| **Passkeys** (WebAuthn PRF) | A face or finger unlocks the secret that the key is made from | [`keys/derive.ts`](packages/core/src/keys/derive.ts) |
| **Blend v2.1** | Lend, borrow, collect BLND | [`core/src/earn`](packages/core/src/earn) |
| **Aquarius** | Swaps | [`core/src/swap`](packages/core/src/swap) |
| **Circle’s CCTP** | Dollars to and from Ethereum, Base, Arbitrum, Polygon, Optimism, Avalanche, Arc and Solana | [`core/src/across`](packages/core/src/across) |
| **SEP-60 and SEP-43** | Stellar sites find the extension by themselves, and ask it the usual things | [`page.content.ts`](apps/extension/entrypoints/page.content.ts) |
| **Stellar Wallets Kit** | Brings an address over from Varial, Rabet, Hana, Klever, OneKey or Bitget | [`theirs.ts`](packages/ui/src/wallet/theirs.ts) |
| **WalletConnect** | Wallets on a phone, and other Stellar sites | [`api/src/phone`](apps/api/src/phone), [`api/src/sites`](apps/api/src/sites) |
| **OpenZeppelin’s Stellar contracts** | The test collectibles | [`contracts/collection`](contracts/collection) |
| **SEP-2, 7, 29** | Names like `ada*site`, payment links, and exchanges that need a memo | [`people/names.ts`](packages/core/src/people/names.ts), [`people/links.ts`](packages/core/src/people/links.ts), [`read/index.ts`](packages/core/src/read/index.ts) |

## Everything Stillmine does

<details>
<summary><b>Starting</b>: a new wallet, the one you have, or a second device</summary>

| | What happens | Where |
|---|---|---|
| **Make my wallet** | One look or touch, about 20 seconds. The new address has its own key off from the start, and its first XLM is on us | [`core/src/make`](packages/core/src/make) |
| **Bring the wallet you have**, in the same browser | Finds the ones that are installed. What stays, what changes and what’s set aside is said first, and until the last step it can be undone | [`gate/connect.tsx`](packages/ui/src/wallet/gate/connect.tsx), [`gate/switch.tsx`](packages/ui/src/wallet/gate/switch.tsx) |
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
| **Pay an exchange** | The memo is asked for when it’s needed, and what an exchange refuses comes home | [`chain/helper.ts`](packages/core/src/chain/helper.ts) |
| **Send with a link** | For somebody without a wallet. Whoever opens it first can take it, and make a wallet with it. If nobody does, it comes home on the date you picked, by itself | [`chain/link.ts`](packages/core/src/chain/link.ts) |
| **Get paid** | Your code, or a code and link that ask for an amount. The page says so when the money lands | [`paid/index.tsx`](packages/ui/src/wallet/paid/index.tsx) |
| **Receipts** | Every payment has one, with a code and a link to the public record, to share as a picture | [`send/receipt.tsx`](packages/ui/src/wallet/send/receipt.tsx) |
| **People** | Saved on your device, with everything between the two of you | [`person/`](packages/ui/src/wallet/person) |

</details>

<details>
<summary><b>Money</b>: balance, graph, coins, collectibles, history and search</summary>

| | What happens | Where |
|---|---|---|
| **Home** | What you have in your own currency (20 of them), and its graph. Touch the line to see what you had that day and who paid | [`home.tsx`](packages/ui/src/wallet/home.tsx), [`line.tsx`](packages/ui/src/wallet/line.tsx) |
| **Coins** | Up to 40, any coin on Stellar. Each says who made it and whether they can freeze it, and warns when it’s been reported | [`coin.tsx`](packages/ui/src/wallet/coin.tsx), [`adding/`](packages/ui/src/wallet/adding) |
| **Collectibles** | See them, send them, hide the ones you didn’t ask for | [`wall.tsx`](packages/ui/src/wallet/wall.tsx), [`item.tsx`](packages/ui/src/wallet/item.tsx) |
| **Activity** | Read from Stellar and not from us, in words. Filter it, search it, save a year as a file | [`read/activity.ts`](packages/core/src/read/activity.ts) |
| **Search** | ⌘K. It finds people, coins, payments and settings, and understands “pay Ada 5” | [`read/sentence.ts`](packages/core/src/read/sentence.ts) |
| **For everyone** | English, Spanish, Portuguese, French, Indonesian and Arabic, right to left. Light and dark, by keyboard, and with less movement for who asks for it | [`locales/`](packages/ui/src/locales) |

</details>

<details>
<summary><b>Swap, lend and borrow</b>: one approval each, and we add no fee</summary>

| | What happens | Where |
|---|---|---|
| **Swap** | The price renews every 15 seconds. The guard gives everything back unless at least what you agreed to arrives | [`core/src/swap`](packages/core/src/swap) |
| **Lend and take out** | Into a pool on Blend v2.1. What you can lose is said before you press | [`core/src/earn`](packages/core/src/earn) |
| **Borrow** | Dollars, with XLM put down in the same approval. Our own rule asks for 1.5 times the loan, though the pool would allow less. A slider shows how far XLM may fall | [`earn/check.ts`](packages/core/src/earn/check.ts), [`earn/fall.tsx`](packages/ui/src/wallet/earn/fall.tsx) |
| **A loan that’s close to being sold** | Home says so while there’s time to stop it, and so does your phone | [`earn/loan.ts`](packages/ui/src/wallet/earn/loan.ts), [`api/src/messages`](apps/api/src/messages) |

</details>

<details>
<summary><b>Dollars from other networks, and back</b>: eight of them, through Circle</summary>

Ethereum, Base, Arbitrum, Polygon, Optimism, Avalanche, Arc and Solana. The dollars come out of a wallet in the same browser or on a phone, and arrive as USDC at your own Stellar address. It’s Circle’s own transfer, so no pool of anybody’s money stands in between.

Our server starts looking for a transfer before the other wallet is asked, so the page can be closed. If we disappear halfway, [anyone can finish it](https://docs.stillmine.xyz/check/late). The calls to the other networks are written by hand and held byte for byte against another tool, instead of adding two large libraries: [`core/src/across`](packages/core/src/across).

</details>

<details>
<summary><b>Other Stellar sites</b>: the address opens for ten minutes and closes by itself</summary>

A site can’t ask for an ML-DSA signature yet. So the address opens for it: at most ten minutes, with a key made for that one visit. The closing is signed **before** the opening, and both our server and your device hold it. While it’s open the wallet says “Not quantum-safe right now”.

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
| **Renewals** | Four, agreed to ahead. They carry an address for more than two years. Our server sends them, and anybody with a copy can | [Renewals](https://docs.stillmine.xyz/how/renewals) |
| **Leaving** | Everything goes back to an ordinary key. It works without us too: `pnpm leave` needs only the backup words, and asks only Stellar | [`tools/leave.ts`](packages/core/tools/leave.ts) |

</details>

<details>
<summary><b>Where it runs</b>: web, Chrome, iPhone and Android, from one set of screens</summary>

| | |
|---|---|
| **Web** | [`apps/web`](apps/web): the front page and the wallet |
| **Chrome** | [`apps/extension`](apps/extension): beside the page, in a small window or in a full tab. Stellar sites find it by themselves |
| **iPhone and Android** | [`apps/mobile`](apps/mobile): no web page inside, and no second copy of the screens. A piece of our own reads the website’s components and CSS, and draws them with the phone’s own text, lists, buttons and movements: [`mobile/src/draw`](apps/mobile/src/draw). It adds tap to pay, the camera, and messages when money comes, a loan needs you or a site asks |
| **Our server** | [`apps/api`](apps/api): pays fees, carries approvals, sends renewals and closings. It keeps no key of yours |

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

[`core/src/change`](packages/core/src/change) · `pnpm prove:change`: 24 changes, most of them interrupted or attacked on the way

</details>

<details>
<summary><b>Never paid twice, never “failed” too early</b></summary>

An approval that got lost may still land until its two minutes are over. So Stillmine never says that a payment failed before then. “Try again” keeps the same number, and the guard takes each number once. Every action goes through one engine, with its states and time limits in one place.

[`core/src/flow`](packages/core/src/flow) · `pnpm prove:crash` kills our server at the worst moments

</details>

<details>
<summary><b>Our server isn’t believed</b></summary>

Whether an address is safe, whether a payment arrived and what somebody holds is read from Stellar by the device. If our server says “paid” and Stellar never saw it, the wallet doesn’t show it as paid: [`flow.test.ts`](packages/core/src/flow/flow.test.ts), “our server says it was paid and Stellar never saw it”.

It carries only the calls on [one list](apps/api/src/carry/allowed.ts), and pays fees within daily limits for each wallet and each visitor, so a crowd can’t empty it: [`settings.ts`](apps/api/src/settings.ts).

</details>

<details>
<summary><b>Your key exists for a moment</b></summary>

The passkey answers with 32 secret bytes. HKDF-SHA256 turns them into an ML-DSA-65 key for approvals and an ML-KEM-768 key for what only you may read. Both are wiped after use. They’re never stored and never sent.

[`keys/derive.ts`](packages/core/src/keys/derive.ts), with [@noble/post-quantum](https://github.com/paulmillr/noble-post-quantum)

</details>

## How Stillmine meets the hackathon

| The event’s words | How Stillmine meets them | Check it |
|---|---|---|
| **Working product** (30): “Does it build, run and do what your README says?” | One command starts it, and every feature has its transaction | [How to run](#how-to-run), [the 27 transactions](#every-feature-with-its-transaction) |
| **Innovation** (25): “Is this new for Stellar, or a real twist on a known idea?” | ML-DSA on a normal `G…` address, which keeps its number | [`guard/src/lib.rs`](contracts/guard/src/lib.rs), [an address with its key at 0](#check-it-yourself) |
| **Market fit** (25): “Who is it for, and would they actually use it?” | Everybody with a Stellar address. It’s a wallet first: they keep the address they’re paid at, and need no second app | [Everything Stillmine does](#everything-stillmine-does) |
| **Code quality** (20): “Would another developer trust it and build on it?” | A guard of 341 lines, one core under four surfaces, tests where a mistake costs money, and the same checks on every push | [Code map](#code-map), [`ci.yml`](.github/workflows/ci.yml) |
| “Something that runs on Stellar… Include your contract IDs or a few transaction hashes” | Two contracts of ours, and every action a transaction | [Proof](#proof) |
| “If something is unfinished or mocked, say so.” | Nothing is mocked. What’s unfinished is one short list | [What isn’t finished](#what-isnt-finished) |

Three of [the event’s own ideas](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/ideas) are inside:

| The event’s idea | In Stillmine |
|---|---|
| “**Quantum-safe account.** A smart account that verifies ML-DSA signatures, new in Protocol 30.” | The guard. And the account it protects is the ordinary one people already have |
| “**Deposit from any chain.** Add a Circle CCTP flow to an app so a user can arrive with USDC from another chain and land on Stellar in one step.” | Bridge, from eight networks, and back out again |
| “**No seed phrase, no fees.** Passkey sign-up with a smart account and sponsored transactions, wired into an app people already use.” | Make my wallet: a face or finger, about 20 seconds, no words, and we pay the fees |

## Proof

**Contracts on Testnet**

| | |
|---|---|
| Factory | [`CDRPE2OIJZAB3UF5OUKFOVA3YE73WJGTZVIUE63H6KDWZ2KAYYZY7XU3`](https://stellar.expert/explorer/testnet/contract/CDRPE2OIJZAB3UF5OUKFOVA3YE73WJGTZVIUE63H6KDWZ2KAYYZY7XU3) |
| Factory’s code, SHA-256 | `a23d3572cf57c30d428999eb9784a11623d5915f4d4c8b0da6c079f5ec61e235` |
| Every guard’s code, SHA-256 | `7351df8f99b4b1bbf6335078767a3a17d3ab552e05bef38b1703e4926a32494e` |
| The guard of `GB7Z…VKTT` | [`CBU2GYGQSI4V4IJPO5XC7WSB6LFBUPCICO54XPRJTYEKLRBVMILDDKVO`](https://stellar.expert/explorer/testnet/contract/CBU2GYGQSI4V4IJPO5XC7WSB6LFBUPCICO54XPRJTYEKLRBVMILDDKVO) |

GitHub builds both from this code on every push, and stops if a fingerprint is different. [Compare them yourself](https://docs.stillmine.xyz/check/contracts#compare-it-yourself).

**Tests:** 26 for the contracts, and 707 for the rest: core 464, server 220, extension 13, phone app 10. [GitHub](.github/workflows/ci.yml) runs them all on every push, with the linter, types, builds, size limits and a search for secrets.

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
| `pnpm prove` | The same address pays with the new key, and its old key is refused |
| `pnpm prove:life` | Everything a person can do, once, on one address |
| `pnpm prove:crash` | Our server is killed at the worst moments. Two payments arrive, never three |
| `pnpm prove:change` | 24 changes of keys and coins, most of them interrupted or attacked on the way |
| `pnpm prove:thief` | What a stranger without a key can try |
| `pnpm prove:link`, `:memo`, `:deposit` | Money by link with races and thieves, an exchange with everything going wrong on purpose, and a wallet opened with its owner’s own XLM |
| `pnpm prove:swap`, `:earn`, `:across`, `:solana` | Swaps, loans, and dollars to and from other networks. The Solana one runs a Solana on your own computer |
| `pnpm prove:sites`, `:collect`, `:read` | An address that closes again whatever a site does, a collectible’s whole way, and a history of a thousand payments with none missing and none twice |
| `pnpm prove:bring`, `:wallet`, `:server` | Bringing an address that has a loan, an offer and an owner who changes their mind. Losing everything and coming back with the words. A wallet from start to end through our server |
| `pnpm prove:leave` | Leaving with nothing but backup words, stopped and killed on the way |

`prove:thief` and `prove:change` need `stellar contract build` in `contracts/liar` first. `prove:server` and `prove:bring` need `pnpm dev:api` running, and `prove:across` needs [Foundry’s](https://getfoundry.sh) `cast`.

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
| `pnpm dev:extension` | Chrome with the extension in it |
| `pnpm dev:docs` | The docs |
| The phone app | `cd apps/mobile`, then `pnpm android` or `pnpm ios`. Needs Android Studio or Xcode. Or [take the built one](https://github.com/Blockchain-Oracle/stillmine/releases/latest) |

**Settings,** all optional, in `apps/api/.env`:

| Name | What it turns on |
|---|---|
| `WALLETCONNECT_PROJECT_ID` | Connecting a wallet on a phone, and other Stellar sites. Needs a free project at [WalletConnect](https://dashboard.walletconnect.com) |
| `TESTNET_SECRET` | The server’s own key for Testnet. Made for you if it’s missing |
| `ORIGINS`, `SITE` | The website’s address, when it isn’t `http://localhost:5180` |
| `APPLE_KEY`, `APPLE_KEY_ID`, `APPLE_TEAM`, `GOOGLE_KEY` | Messages to phones while the app is closed. Needs accounts at Apple and Firebase |

## Code map

```text
contracts/                The guard and the factory, in Rust
  guard/                  Checks ML-DSA signatures and moves the owner’s coins
  factory/                Makes one guard per wallet. No owner, can’t be changed
  tests/                  26 tests against the compiled code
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
proof/                    27 transactions, and the program that checks them
deploy/                   How each one is packed for a server
scripts/                  Size limits, the search for secrets, credits
LICENSES/                 The one licence that isn’t MIT’s kind
```

**Read these first:** [`contracts/guard/src/lib.rs`](contracts/guard/src/lib.rs) · [`contracts/tests/src/refuses.rs`](contracts/tests/src/refuses.rs) · [`packages/core/src/chain/change.ts`](packages/core/src/chain/change.ts) · [`packages/core/src/keys/derive.ts`](packages/core/src/keys/derive.ts) · [`packages/core/src/flow/engine.ts`](packages/core/src/flow/engine.ts) · [`apps/api/src/carry/allowed.ts`](apps/api/src/carry/allowed.ts)

## What isn’t finished

- **Mainnet is next.** Today it runs on Testnet, and nobody outside Stillmine has reviewed the contracts yet.
- **It protects your address, not the network.** The computers that run Stellar still sign with ordinary keys.
- **While an address is open for another site it isn’t quantum-safe:** ten minutes at most, and the wallet says so. During a change such as adding a coin, it’s a few seconds.
- **The phone app** has been tried on simulators, not on a real phone yet. That goes for tap to pay too: two iPhone simulators did it, and the NFC way is built and waits for two real phones.
- **Bridge:** Arc has been tried both ways, Base and Solana outwards. The others use the same code and haven’t had a real transfer yet.
- **The extension** isn’t in the Chrome Web Store yet, so it’s installed from a file.

The longer list, with what could still go wrong: [What we don’t claim](https://docs.stillmine.xyz/check/limits).

## Earlier work

Stillmine is new code, started on 24 December 2026. How the passkey is asked for its secret follows [Kannuki](https://kannuki.xyz), an earlier wallet by the same author.

## Licence

[MIT](LICENSE). Every library inside, with its licence: [`credits.txt`](apps/web/public/credits.txt).

Connecting a wallet on a phone uses WalletConnect, under [its own licence](LICENSES/walletconnect.md). Portions © 2025 Reown, Inc. All Rights Reserved.
