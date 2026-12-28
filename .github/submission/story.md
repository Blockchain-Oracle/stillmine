**Keep your Stellar address. Make it quantum-safe.**

Everybody who has your address can keep paying you there. Every invoice, saved contact and printed code still works. What changes is who can spend from it: the address’s ordinary key goes to weight 0, and from then on a small contract, your guard, moves the money, only after Stellar itself has checked an ML-DSA-65 signature.

**Watch one address do it,** on 28 December 2026:

| UTC | |
|---|---|
| 15:43:01 | [Its old key switches itself off](https://stellar.expert/explorer/testnet/tx/77bffb7a75226ec7acf1c91399c2d63f8210faea974fcd1685f4161998dbbd35) |
| | The old key tries to pay again. Stellar answers `tx_bad_auth` |
| 15:43:16 | [The same address pays 20 USDC with its quantum-safe key](https://stellar.expert/explorer/testnet/tx/e62a05377c6603aab320f0802e6074db72f1a7f6a8b968296fcc906091af6312) |
| 15:43:41 | [Somebody pays it 35 USDC, at the address they always had](https://stellar.expert/explorer/testnet/tx/7183c6cbda81690188d6b9ab89c3cbf4dbcae9c88653626bf223c697a933fd10) |

**Same address, 40 seconds, money both ways.**

Around that is a whole wallet: pay, get paid, swap, bridge, lend and borrow, with your face or finger, on the web, in Chrome, on iPhone and on Android. It runs on Stellar’s Testnet, and Mainnet is next.

![Stillmine: keep your Stellar address, make it quantum-safe](https://raw.githubusercontent.com/Blockchain-Oracle/stillmine/main/.github/assets/banner.jpg)

## Check it yourself

No account, no key, and none of our servers. **One command checks all of it:** every transaction linked here, the tests, the contracts, and a brand-new address on Stellar.

```bash
git clone https://github.com/Blockchain-Oracle/stillmine && cd stillmine && node proof/all.mjs
```

Or one thing at a time:

| Do this | You should see |
|---|---|
| `node proof/check.mjs GB7ZCLRUUZOLKIE56TKDWH3MX32ZDEKJ4IBYX7HM4E2VDTXZR3ZWVKTT`, from a clone | The address’s own key `counts for 0`, and so does every ordinary one. Then put your own wallet’s address there |
| `node proof/check.mjs`, from a clone | Who approved each of 44 transactions, worked out from Stellar’s own bytes on your computer. Every ML-DSA-65 signature is real, and none is once a bit is changed. What moved, every fee and who paid it are compared too. It ends with `Everything holds.` |
| `node proof/all.mjs 5` | A brand-new address pays with its new key, and Stellar turns its ordinary one down |
| [Open the wallet](https://stillmine.xyz/app), press **Make my wallet**, take the free coins, pay someone | Your own wallet, quantum-safe from the start. **Safety**, **The old Stellar key**, **See for yourself** opens Stellar’s own record |

- Factory on Testnet: `CDRPE2OIJZAB3UF5OUKFOVA3YE73WJGTZVIUE63H6KDWZ2KAYYZY7XU3`
- Every guard’s code, SHA-256: `7351df8f99b4b1bbf6335078767a3a17d3ab552e05bef38b1703e4926a32494e`
- The address that lived the life below: `GB7ZCLRUUZOLKIE56TKDWH3MX32ZDEKJ4IBYX7HM4E2VDTXZR3ZWVKTT`

## The problem

On Stellar, your address **is** your public key. Everyone who has ever paid you has it, and so does everyone who reads the public record. A large enough quantum computer could work out the private key from it and spend your money. None exists today, but an address you use for ten years will still be public when one does.

Stellar can check quantum-safe signatures already, for contract accounts. That’s a new kind of address, starting with `C`. To use one you move everything you have, tell everybody who pays you, and find out who can’t send to it. For the normal `G…` address that people and exchanges use, Stellar’s own answer is planned for the first quarter of 2027.

So somebody who’s been paid at one address for years has two choices today: give up the address, or wait.

## The idea

**Keep the address. Change what may spend from it.**

![The same address before and after: the old key counts for nothing, and a quantum-safe one takes over](https://raw.githubusercontent.com/Blockchain-Oracle/stillmine/main/.github/assets/switch-light.png)

1. You connect the wallet you have. Its secret words stay in it.
2. You approve a few steps there. The address lets its guard move its coins, then sets its own key’s weight to 0.
3. From then on your face or finger pays. Your device makes an ML-DSA-65 key from your passkey, signs one approval, and wipes the key. Stellar checks that signature inside the guard.
4. Your old wallet can still look, and can’t pay.

Somebody without a wallet skips the first two: two touches, about 20 seconds, no words to write down first, and gas is on us.

## Everything it does, with a transaction for each

![Checking a payment before it goes](https://raw.githubusercontent.com/Blockchain-Oracle/stillmine/main/apps/docs/public/shots/pay-check.webp)

![A swap, with the least that arrives](https://raw.githubusercontent.com/Blockchain-Oracle/stillmine/main/apps/docs/public/shots/swap.webp)

![The Safety page: the old Stellar key is switched off](https://raw.githubusercontent.com/Blockchain-Oracle/stillmine/main/apps/docs/public/shots/protection.webp)

One address on 28 December 2026, ordinary first and then quantum-safe:

- **Before:** [Its ordinary key adds USDC, swaps for 150 of them and leaves an offer open](https://stellar.expert/explorer/testnet/tx/bf93091a025fb1baea4acf37bd5c0aa16ecfeb06017da58757ea538238917afa)
- **The switch:** [The ordinary key sets its own weight to 0. The address stays the same](https://stellar.expert/explorer/testnet/tx/77bffb7a75226ec7acf1c91399c2d63f8210faea974fcd1685f4161998dbbd35)
- **Pay:** [The same address pays 20 USDC with its new key](https://stellar.expert/explorer/testnet/tx/e62a05377c6603aab320f0802e6074db72f1a7f6a8b968296fcc906091af6312)
- **Pay an exchange:** [5 XLM for the exchange go to a one-time address, with 1.1 XLM that it borrows](https://stellar.expert/explorer/testnet/tx/1d30371c1d56706b52580ad24fafa7c34632d8223e9603ae2278d21f517be78a) · [they reach the exchange with its memo, and the 1.1 XLM come home](https://stellar.expert/explorer/testnet/tx/5c1a6c910f76028afe6000cced8f901c35b2d47352f5631952e0a15cf6e3c391)
- **Get paid:** [Somebody pays it 35 USDC, at the address they always had](https://stellar.expert/explorer/testnet/tx/7183c6cbda81690188d6b9ab89c3cbf4dbcae9c88653626bf223c697a933fd10)
- **Make my wallet:** [A new wallet from one passkey. The transaction that finishes it switches its ordinary key off](https://stellar.expert/explorer/testnet/tx/6826c5bb17091e13eaf35d2c1918d4c6341dac24ab783c3712c3c342489ab3f5)
- **Send with a link:** [25 XLM set aside for whoever has the link, back home in 7 days if nobody comes](https://stellar.expert/explorer/testnet/tx/0812ef430c6d414b8c5e76341ef8f3c920a9f6443dd27bfe35ba95b8ab509186) · [the new wallet takes them](https://stellar.expert/explorer/testnet/tx/2f0babae3d3db427882e730a6d2c1cde76d29540b54954d842fa0420d6aea9b0)
- **Swap:** [500 XLM for USDC on Aquarius, or everything back](https://stellar.expert/explorer/testnet/tx/a7fb7940a2c87c3a2e7499b29b2e98c6c936da670e9a5613b4474f0cbdfa3a5e)
- **Lend:** [50 USDC into Blend v2.1](https://stellar.expert/explorer/testnet/tx/5ea52efa8ff1defe9e26c6817d92f674ad2c6cab9c22b796ed11a2e76c88aa44) · [20 of them back out](https://stellar.expert/explorer/testnet/tx/fe134810ed15ccb99aa02f0d982bb9097804c28d289ba3a64ceb4990710da848)
- **Borrow:** [60 USDC, with 500 XLM put down in the same approval](https://stellar.expert/explorer/testnet/tx/774daacb311efbf2d131f9c636be4b625d05d4741a6767024a740d00080c428a) · [all of it paid back](https://stellar.expert/explorer/testnet/tx/b573e4d86bfeb0b24d996dd7457decad5173866dd667c0f04e76d66675da10ca) · [and the XLM taken back](https://stellar.expert/explorer/testnet/tx/a5281d7dc03f869dafea9a360047aba8b50a5949affe4346739e8453d43958b3)
- **Add a coin:** [Room for BLND, while the ordinary key stays off](https://stellar.expert/explorer/testnet/tx/0a8936dfa6590ef857e22aff17b6c1da39d014cd6e8e2dc4ce2b5cee2bda4a91)
- **Collectibles:** [The collection lets the wallet send its pieces](https://stellar.expert/explorer/testnet/tx/0c2bbdf106dbe01565d801ab12a920fea73d0f7c09c01e7b3ef102720689ad60) · [“Stone 40” goes to the other wallet](https://stellar.expert/explorer/testnet/tx/8856ffc39a4c88d78f9c102c7ec40a412def71c5754c3a97eedff18507d74e68)
- **Other Stellar sites:** [The address opens for one visit, and lets in a key made for it](https://stellar.expert/explorer/testnet/tx/bfec3d8adc101a2e1a206da7b163f17f51d412ef1fada51890d78e59c07aaede) · [a payment that a site asks for, signed with that key](https://stellar.expert/explorer/testnet/tx/bfcb2f2856cad6e5de0b209eafcf028c582c8068251d66912d66fbff3e38a801) · [the address closes again. This was signed before it opened](https://stellar.expert/explorer/testnet/tx/41d073dc68b05c0efdf16a4ca61eca8727ea668bcfa463c219631b104d38ace1)
- **Backup words:** [24 words become a second key of their own](https://stellar.expert/explorer/testnet/tx/3f4715b106ff8af3b41fbb09c61ac075e6d33ca606cdb73e685efa1a2849ee9b)
- **Another device:** [A laptop joins with its own key, by a link that works once](https://stellar.expert/explorer/testnet/tx/31d33a391ca94f138a9a4152f49fae14e063d756a4ce6321e61b1e50483212b9) · [the laptop pays, with its own key](https://stellar.expert/explorer/testnet/tx/add7bb85146300aaa0b070be649106540f2478de8d34f8bfc3084a986a508916)
- **Shut out a device:** [The laptop is lost, so its key goes](https://stellar.expert/explorer/testnet/tx/9ff472c1f4c4e185fe2706a7aabbe5c05b52850cd9aac2c66c78f2714b976d50)
- **To another network:** [12 USDC to an address on Arc, through Circle’s CCTP](https://stellar.expert/explorer/testnet/tx/9fed69c9200e49b87ae365d665de10f317285ae0e4c2837b660524c4c5cc4c83)
- **From another network:** [5 USDC home from Arc, to the same Stellar address](https://stellar.expert/explorer/testnet/tx/e1e54b76d2ef6a39a44d1fb9ae26dcb7502bdb11c527e1adddb415351d87d6b2)
- **Leaving:** [The other wallet goes back to an ordinary key, and out of Stillmine](https://stellar.expert/explorer/testnet/tx/0025844e6cfa0c18b264a21e877d7e02011e2b08c6e9986ec829194f9b2049cb)

**Tap to pay.** Hold two phones together, and nobody types or scans an address. Between two Android phones, and from an iPhone to an Android, it’s NFC. Between two iPhones it’s Apple’s Nearby Interaction. The payer sees who it is, sets the amount, slides and approves. [A payment from one app to the other that way](https://stellar.expert/explorer/testnet/tx/db57ac271649bd9cfc955ee3bedcbe44e7f06a8f8b086846609b73214f67abfa).

![Two phones held together, and a real payment](https://raw.githubusercontent.com/Blockchain-Oracle/stillmine/main/.github/assets/tap-to-pay.gif)

**And the rest of a wallet:** your balance in 20 currencies with a graph you can touch, receipts you can share, people you’ve saved, history you can search and take with you, collectibles, a camera for codes, and messages on your phone when money comes. **It speaks six languages:** English, Spanish, Portuguese, French, Indonesian, and Arabic from right to left. The phone apps are drawn with the phone’s own parts, with no web page inside. No ads, and no counting of visits.

**It does what you type.** “20 to Ada”, “ask Bayo for 5” or “100 xlm in usdc”, in six languages, and it’s ready to approve.

**It looks out for you.** It stops when a friend’s name suddenly leads to a new address, when an address only looks like one you know, and when money would go where nobody can get it out. It never says “failed” while a payment can still arrive, so nobody pays twice.

**Nobody else has a key.** The contract that makes the guards has no owner and can’t be changed. A guard’s code changes only with your own approval. And you can leave without us: 24 words and one command that asks only Stellar.

**Gas is on us, and so is Stellar’s deposit.** Stellar charges a fee for every payment, swap and loan, and holds a few XLM at every address. Our server pays both, so the number you see is the number you can use. Stellar’s record names our account as the payer of 39 of the 44 transactions above.

**It connects.** Stellar dApps connect by WalletConnect or through the extension, and you see what they ask for before you say yes. And you can connect MetaMask, Rabby, Phantom or another wallet, and bring USDC in from Ethereum, Base, Arbitrum, Polygon, Optimism, Avalanche, Arc and Solana. Or paste one of their addresses into **Pay**, and USDC goes there.

## What it uses on Stellar

- **ML-DSA in contracts** (CAP-87, Protocol 30): Stellar itself checks the quantum-safe signature
- **Approvals that name their signer** (CAP-71, Protocol 27), and custom accounts with `__check_auth`
- **Signer weights and transactions agreed ahead,** for the switch, renewals and a way out
- **Blend v2.1** to lend and borrow, **Aquarius** to swap, **Circle’s CCTP** for dollars from eight other networks
- **SEP-60 and SEP-43,** so a Stellar site can find the extension and ask it for a payment, and the **Stellar Wallets Kit** to bring an address over from Varial and others

![Who does what: your device signs, our server pays the fee, and the guard on Stellar decides](https://raw.githubusercontent.com/Blockchain-Oracle/stillmine/main/.github/assets/system-light.png)

The guard’s rules are 341 lines of Rust. Its `run` is the only function that moves money, and it takes each approval once. Our server pays the fees and carries approvals. It can’t change one, add a key, or move a protected address’s money, and the device asks Stellar and not us what really happened.

## How it answers the four questions

| | |
|---|---|
| **Working product:** does it build, run and do what the README says? | `pnpm start` runs all of it from a fresh clone. Every feature has its transaction above |
| **Innovation:** is this new for Stellar? | ML-DSA on a normal `G…` address that keeps its number. Stellar plans its own for early 2027 |
| **Market fit:** who is it for, and would they use it? | Everybody who’s paid at a Stellar address. They keep the one every customer has, and change who can spend from it without changing a single invoice. It’s a whole wallet, so they need no second app |
| **Code quality:** would another developer build on it? | One core under four surfaces. 29 contract tests, 912 others, and proofs that make real transactions, some with our server killed on the way. GitHub’s checks rebuild the contracts, compare their fingerprints, and ask Stellar about every transaction above again |

It also has three of the event’s own ideas inside: the quantum-safe account, a deposit from any chain through CCTP, and passkey sign-up without a seed phrase or gas.

## What’s next

- **Mainnet,** after an outside review of the contracts. What each step costs there is worked out already.
- **The App Store, Google Play and the Chrome Web Store.** Until then every app is on [GitHub](https://github.com/Blockchain-Oracle/stillmine/releases/latest).
- **Tap to pay between two phones in two hands,** and a first transfer on five more of the bridge’s networks. Arc has gone both ways, and Base and Solana outwards.
- **Stellar’s own quantum-safe keys,** when they come. Your address takes one the way it takes every change today, and stays where it is.

Every payment here really moved on Testnet. In the life above a program presses the buttons, and the README has a table of what was also tried by hand. The code for every claim is linked in the [README](https://github.com/Blockchain-Oracle/stillmine#readme).
