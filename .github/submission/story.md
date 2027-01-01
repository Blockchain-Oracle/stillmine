**No other Stellar wallet does this.**

Trade perps up to 10×, bet on where Bitcoin is in five minutes, and copy a trade you like. All on the Stellar address you already have, now quantum-safe. **Gas is on us. Always.**

![Stillmine: no other Stellar wallet does this](https://raw.githubusercontent.com/Blockchain-Oracle/stillmine/main/.github/assets/banner.jpg)

**[Watch it in one minute](https://youtu.be/7dgOCnrXOuU)**

Stellar wallets send, swap and earn. To go long, bet on a price or follow a trader, you leave the wallet for a website. And to be safe from a quantum computer, you leave your address. With Stillmine you leave neither.

**What we found in no other Stellar wallet** (looked up on 31 December 2026, on their own pages):

- **Long or short, up to 10×:** on Mainnet on Lumens, from $1. On Testnet on 14 coins. With a stop loss, a take profit, and the price where it ends in sight from the start. [$10 of Lumens with $1, on Mainnet](https://stellar.expert/explorer/public/tx/f67c80a3851d0c50a9ecd0715570443221cc8157e2e38781d2d265bd92280ba5), and [$100 of Bitcoin with 20 USDC, on Testnet](https://stellar.expert/explorer/testnet/tx/1b39d2a2c6b83bbd83241f22267a3ea4f7dad410b6350055653ded0565a06194).
- **Bet on where a price goes:** will Bitcoin be higher when the five-minute round ends? Everybody’s dollars go into one contract that nobody owns. [5 USDC on up](https://stellar.expert/explorer/testnet/tx/197dec8b59a88d0259b50cf9b2fb435347d256a12d544b316b2c382ec16f757d), [5 on down](https://stellar.expert/explorer/testnet/tx/92fd6676003bf8a8a391085ac6404a89537e24e9600fa730a111df131b710fa8), and [it pays whoever was right by itself](https://stellar.expert/explorer/testnet/tx/2d3eef4b7bd69c55493e691531c7aba2a0edac511d20752356cd0e1e0edc5721).
- **See what people trade, and copy it:** what’s bought and sold right now, what each person really won and lost, and one slide to copy one trade. Every result is worked out from Stellar’s public record, so nobody can invent one.
- **Quantum-safe, on the address you already have:** your old key is switched off and an ML-DSA-65 key takes over. Other quantum-safe wallets give you a new address. Here everybody pays you where they always did.

**Watch one address change its key and carry on,** on 31 December 2026:

| UTC | |
|---|---|
| 10:29:02 | [Its old key switches itself off](https://stellar.expert/explorer/testnet/tx/194574dcb3dbb1df0febb1c03b299aaa9a622f1d029b3db1c56246ffefec5815) |
| | The old key tries to pay again. Stellar answers `tx_bad_auth` |
| 10:29:17 | [The same address pays 20 USDC with its quantum-safe key](https://stellar.expert/explorer/testnet/tx/3bf48d6da746810570ab70bfbfe7d9e64c00bc44c05e216c8ca6cf8bead8a2d7) |
| 10:29:42 | [Somebody pays it 35 USDC, at the address they always had](https://stellar.expert/explorer/testnet/tx/bddbb0157f66e39463c8375b5a7fead290bcc98b6acd46e9dd7a79411e53b1a9) |

**Same address, 40 seconds, money both ways.** A few minutes later the same address [bought Bitcoin](https://stellar.expert/explorer/testnet/tx/d64cf221e067e6b93301738ce45748cf9d6b4b801d1115b6b88e728100c3bd6a), [bet on where it goes next](https://stellar.expert/explorer/testnet/tx/197dec8b59a88d0259b50cf9b2fb435347d256a12d544b316b2c382ec16f757d), [went long](https://stellar.expert/explorer/testnet/tx/1b39d2a2c6b83bbd83241f22267a3ea4f7dad410b6350055653ded0565a06194) and [lent dollars](https://stellar.expert/explorer/testnet/tx/5117f93e2425694c67bba583372b9b3e9567310fc77b9187001c07a427625f99).

**And all of it on Mainnet.** On 1 January 2027 another address [switched its old key off](https://stellar.expert/explorer/public/tx/d9b0b278f91079b58627c9f2979860782570b129e5a5838330dd439a37d77537), [went long on $10 of Lumens with $1](https://stellar.expert/explorer/public/tx/f67c80a3851d0c50a9ecd0715570443221cc8157e2e38781d2d265bd92280ba5), [short on $20 with $10 and a loan](https://stellar.expert/explorer/public/tx/9dd2e4c50da7900aa3c7b219bc1a5ec047222e80dd9c11e08886497384b16ea6), [lent](https://stellar.expert/explorer/public/tx/74c76b5a5e960dbe818439561dd0c82d1253a1062be29966b53efe1547297269), [borrowed](https://stellar.expert/explorer/public/tx/17b70156e042f90642e41812637cb2ff22b78a2593a81ff397b382f542d51f33), [swapped](https://stellar.expert/explorer/public/tx/8b7978782e41b57b686ad2e12bca2e4664c29fa63fcff9c61afb2b0476c75119), [paid](https://stellar.expert/explorer/public/tx/017307bc7312adf4fa3a926097630c993da6bfa42ce407051dcca27202ac0a61) and [bet on Bitcoin](https://stellar.expert/explorer/public/tx/d99f1a644f98683cdf39f237b2e9c4cacd86a034210ef1231cae46550e6d4171). [Every one of its 42 transactions](https://github.com/Blockchain-Oracle/stillmine#on-mainnet), and who said yes to it.

**And everything you’re used to, so nobody needs a second app:** pay a person, a name, a link, an exchange, or a phone held against yours. Every coin on Stellar with its real price and its graph. Swap, earn and borrow. USDC in from eight other networks, and back out. Other Stellar sites, and collectibles.

With your face or finger, on the web, in Chrome, on iPhone and on Android. Our five contracts are on **Stellar’s Mainnet** since 31 December. A new wallet starts on Testnet, where coins are free, and one switch in it opens Mainnet.

## Check it yourself

No account, no key, and none of our servers. **One command checks all of it:** every transaction linked here, the tests, the contracts, and a brand-new address on Stellar.

```bash
git clone https://github.com/Blockchain-Oracle/stillmine && cd stillmine && node proof/all.mjs
```

Or one thing at a time:

| Do this | You should see |
|---|---|
| `node proof/check.mjs GDQTTVCZX24SFBPKQ6NLNWEQBWTIPGHOKRM2WPB3BVBLUZBQ3F5SXK6P`, from a clone | The address’s own key `counts for 0`, and so does every ordinary one. Then put your own wallet’s address there |
| `node proof/check.mjs`, from a clone | Who approved each of 65 transactions, worked out from Stellar’s own bytes on your computer. Every ML-DSA-65 signature is real, and none is once a bit is changed. What moved, every fee and who paid it are compared too. It ends with `Everything holds.` |
| `node proof/all.mjs 5` | A brand-new address pays with its new key, and Stellar turns its ordinary one down |
| [Open the wallet](https://wallet.stillmine.xyz), press **Make my wallet**, take the free coins, pay someone | Your own wallet, quantum-safe from the start. **Safety**, **The old Stellar key**, **See for yourself** opens Stellar’s own record |

- Factory on Mainnet: [CAYQXIBW4P3VNMSCCKWJMV35NS2AITQQAQAYOOI5BI6G6JL7EQMB4EZY](https://stellar.expert/explorer/public/contract/CAYQXIBW4P3VNMSCCKWJMV35NS2AITQQAQAYOOI5BI6G6JL7EQMB4EZY), on Testnet: `CCF73X7FHMR3YBKN2C6NDPYHP5IQ526AWZC633UFN3ZQA7ZR3DV2RSDA`
- Every guard’s code, SHA-256: `cca990510529bd7d6860adefcb7b89f8c77e5a1ec889670405a87d9e6df43de0`
- Up or Down on Mainnet: [CCHY7BQ5W3JDISEHHSOZ3OJ6KQNTORN265KIBPPOTFBQRYM7SVTD5ECI](https://stellar.expert/explorer/public/contract/CCHY7BQ5W3JDISEHHSOZ3OJ6KQNTORN265KIBPPOTFBQRYM7SVTD5ECI), on Testnet: `CC5Y5C6M4HQGSVEAQI4CFQTJIPK3NBBYAH6LM3FD74POR6LNCGO3GSLD`, SHA-256 `c16d3751e3f7389bbb70fe39a388cab1017901761b4caa13e6788d7595ef881e`
- What makes a long or short on Lumens in a contract of your own, on Mainnet: [CDT4377HP4E7CVZHLS5AP7XA65MBLW6IMC3WDG74WUSKNR4FNSZ7AXBA](https://stellar.expert/explorer/public/contract/CDT4377HP4E7CVZHLS5AP7XA65MBLW6IMC3WDG74WUSKNR4FNSZ7AXBA)
- [Every Mainnet transaction](https://github.com/Blockchain-Oracle/stillmine#on-mainnet) that put them there
- **One address that did all of it on Mainnet:** [GDO56W2MBKZAD2LHZ4YLTHKYLPE76DT3QIZWGT2AUGXD4LK4PQ6CHRBM](https://stellar.expert/explorer/public/account/GDO56W2MBKZAD2LHZ4YLTHKYLPE76DT3QIZWGT2AUGXD4LK4PQ6CHRBM), 42 transactions: the switch, a long at ten times, a short with a loan, payments, a bet, lending. `node proof/check.mjs mainnet` checks each of them. [Each one, with who signed it](https://github.com/Blockchain-Oracle/stillmine#on-mainnet)
- The address that lived the life below: `GDQTTVCZX24SFBPKQ6NLNWEQBWTIPGHOKRM2WPB3BVBLUZBQ3F5SXK6P`

## The problem

**Stellar can do more than its wallets let you.** You can go long on Lumens on Stellar today, bet on a price, or look at what others trade. Each of those is a website of its own. So somebody with a Stellar wallet goes from site to site, connects to each one, approves a transaction that the wallet can’t always explain, keeps some XLM ready for the fees, and has to come back to every site to see how it went. On other networks the big wallets have most of this inside.

**And the address itself won’t be safe forever.** On Stellar, your address **is** your public key. Everyone who has ever paid you has it, and so does everyone who reads the public record. A large enough quantum computer could work out the private key from it and spend your money. None exists today, but an address you use for ten years will still be public when one does.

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

## Trade with it

![Explore: what moves now, coins, real assets, rounds, perps, places to earn and sites](https://raw.githubusercontent.com/Blockchain-Oracle/stillmine/main/apps/docs/public/shots/explore.webp)

**Up or Down is a market Stellar didn’t have.** Bitcoin, Ether, Solana, XRP or Lumens, in rounds of five minutes to a day, from one dollar. [Reflector’s](https://reflector.network) public price decides, inside a contract without an owner. Betting closes five minutes before the start, because the price is an average and nobody should know a part of it. A price that’s late, missing or jumping gives everybody their money back. Anybody may end a round, and the money can only go where each bet said.

![A round while it runs, with the price to beat and the time that’s left](https://raw.githubusercontent.com/Blockchain-Oracle/stillmine/main/apps/docs/public/shots/round.webp)

**Ten times, from one dollar, on Mainnet.** You can go long or short on Lumens at [Zenex](https://zenex.trade), a market of its own on Stellar. Put in $1, take 10 times, and it counts as $10 of Lumens. Lumens goes up 5%, you close it, and you have about $1.47. The same wallet opens it, adds money, closes all or a part, and sets a stop loss and a take profit. Your quantum-safe key says yes to each, we pay the gas, and the money comes home to the same address. Zenex holds it while the trade is open, and you never lose more than you put in.

**A stop holds while you sleep.** On Testnet long or short runs at Noether, on 14 coins, and the wallet turns them on on Mainnet the day Noether opens there. At Zenex and at Noether the stop and the profit are tags on the graph that you can pull, they go off with your phone and our server off, and the money comes home to your address. For Lumens on Mainnet we also wrote a contract of our own: one person’s trade in one person’s contract, with a loan from Blend. The wallet opens it when Zenex takes no new trades.

![An open long on Bitcoin, with its stop, its profit and the price where it would end](https://raw.githubusercontent.com/Blockchain-Oracle/stillmine/main/apps/docs/public/shots/long.webp)

**Copy one trade, and see what it costs you.** Each person’s finished trades hang as threads: up when they went well, down when they didn’t. Coins they were sent don’t count as won, a loss that’s moved to another wallet stays a loss, and robots have no place. Before you copy, it shows today’s price beside theirs. Your own page is off until you sign for it with your quantum-safe key.

![Somebody’s page in Social, with each finished trade as a thread](https://raw.githubusercontent.com/Blockchain-Oracle/stillmine/main/apps/docs/public/shots/person.webp)

## Every screen

One wallet on a computer, on a phone and in Chrome. Every picture was taken in the running wallet on Testnet.

**Desktop, 100 screens**

![100 screens of Stillmine on a computer](https://raw.githubusercontent.com/Blockchain-Oracle/stillmine/main/.github/assets/screens-desktop.webp)

**Phone, 106 screens**

![106 screens of Stillmine at the size of a phone](https://raw.githubusercontent.com/Blockchain-Oracle/stillmine/main/.github/assets/screens-phone.webp)

**Chrome extension, 100 screens**

![100 screens of Stillmine in Chrome’s side panel](https://raw.githubusercontent.com/Blockchain-Oracle/stillmine/main/.github/assets/screens-extension.webp)

## Everything it does, with a transaction for each

![Checking a payment before it goes](https://raw.githubusercontent.com/Blockchain-Oracle/stillmine/main/apps/docs/public/shots/pay-check.webp)

![A swap, with the least that arrives](https://raw.githubusercontent.com/Blockchain-Oracle/stillmine/main/apps/docs/public/shots/swap.webp)

![The Safety page: the old Stellar key is switched off](https://raw.githubusercontent.com/Blockchain-Oracle/stillmine/main/apps/docs/public/shots/protection.webp)

One address on 31 December 2026, ordinary first and then quantum-safe:

- **Before:** [Its ordinary key adds USDC, swaps for 150 of them and leaves an offer open](https://stellar.expert/explorer/testnet/tx/f7968e33c4be42223b1062d0efe098eb409b0d3ab1982775094c85f9e7a96a31)
- **The switch:** [The ordinary key sets its own weight to 0. The address stays the same](https://stellar.expert/explorer/testnet/tx/194574dcb3dbb1df0febb1c03b299aaa9a622f1d029b3db1c56246ffefec5815)
- **Pay:** [The same address pays 20 USDC with its new key](https://stellar.expert/explorer/testnet/tx/3bf48d6da746810570ab70bfbfe7d9e64c00bc44c05e216c8ca6cf8bead8a2d7)
- **Pay an exchange:** [5 XLM for the exchange go to a one-time address, with 1.1 XLM that it borrows](https://stellar.expert/explorer/testnet/tx/251143f4bfd9589b25783070769f685ab290c67e136188c729fb39a8245f373e) · [they reach the exchange with its memo, and the 1.1 XLM come home](https://stellar.expert/explorer/testnet/tx/783516855dc1c22a698580798f9339add52a59eb1341a48de17a81294b036177)
- **Get paid:** [Somebody pays it 35 USDC, at the address they always had](https://stellar.expert/explorer/testnet/tx/bddbb0157f66e39463c8375b5a7fead290bcc98b6acd46e9dd7a79411e53b1a9)
- **Make my wallet:** [A new wallet from one passkey. The transaction that finishes it switches its ordinary key off](https://stellar.expert/explorer/testnet/tx/b4b635a116bc1b3b9649d7ec5b5abb7cfe294c8525ce2e0a323df25c654e34c3)
- **Send with a link:** [25 XLM set aside for whoever has the link, back home in 7 days if nobody comes](https://stellar.expert/explorer/testnet/tx/77567f7ea8a2eac87535170c73546bfc00876d4b67503630000e9cb2f4f1d64c) · [the new wallet takes them](https://stellar.expert/explorer/testnet/tx/0eed7bbd7d6520bbbec23f102e8f6caa8f636704b19ba2a147c4d64de1a48fd5)
- **Swap:** [500 XLM for USDC on Aquarius, or everything back](https://stellar.expert/explorer/testnet/tx/1eca3c1bcebdf6be65fc750e6556c48a16ae7f87ae02bdd61d328fc8129dd87c)
- **Lend:** [50 USDC into Blend v2.1](https://stellar.expert/explorer/testnet/tx/5117f93e2425694c67bba583372b9b3e9567310fc77b9187001c07a427625f99) · [20 of them back out](https://stellar.expert/explorer/testnet/tx/c59d1623ff32aa5516534e16727fbf211f6b322b3dbf2edd009485caa41b15dd)
- **Borrow:** [60 USDC, with 500 XLM put down in the same approval](https://stellar.expert/explorer/testnet/tx/509353e8c362ee54538d09978d5a1ee090f9bf72d5f1f9010783650e51b62e83) · [all of it paid back](https://stellar.expert/explorer/testnet/tx/79881c80f90fbb651c70cf91e37f1951e9d505bc639f1a3b224d900603f73fbe) · [and the XLM taken back](https://stellar.expert/explorer/testnet/tx/afe7308777cac8829d8e01c0f386a9444da34ca704b177e0f0c9037ec9e2e2c9)
- **Add a coin:** [Room for BLND, while the ordinary key stays off](https://stellar.expert/explorer/testnet/tx/34c14776e2c73d0eeeb80833246dbec050f3e1221556324de19056f55df3aff4)
- **Collectibles:** [The collection lets the wallet send its pieces](https://stellar.expert/explorer/testnet/tx/769a061d4ae11a33ecd5aafc2c1db5a21ba9f115ef3cf946b13ab3d37de5fa22) · [“Stone 43” goes to the other wallet](https://stellar.expert/explorer/testnet/tx/1de706a1f2ed4ced61be80a47380b803538f0a81a75a7281e16f0a504694947a)
- **Buy a coin:** [Bitcoin for 25 USDC, on Stellar’s own exchange. Room for it was made on the way](https://stellar.expert/explorer/testnet/tx/d64cf221e067e6b93301738ce45748cf9d6b4b801d1115b6b88e728100c3bd6a)
- **Long or short:** [$100 of Bitcoin with 20 USDC, five times long at Noether](https://stellar.expert/explorer/testnet/tx/1b39d2a2c6b83bbd83241f22267a3ea4f7dad410b6350055653ded0565a06194) · [closed again, and what it was worth is back](https://stellar.expert/explorer/testnet/tx/c6b0af488e1861d4a76c2681147170616d7ef062df61e19ca06af5edf743e9d1)
- **The traders’ pot:** [12 USDC into the pot that pays Noether’s traders when they win, and earns what they lose](https://stellar.expert/explorer/testnet/tx/3a617b0f6cc37ffbb8f58e133a3174a3d396fc163663a31390cbb70c5c5678f0)
- **Up or Down:** [5 USDC on Bitcoin being higher when the five-minute round ends](https://stellar.expert/explorer/testnet/tx/197dec8b59a88d0259b50cf9b2fb435347d256a12d544b316b2c382ec16f757d) · [the other wallet puts 5 on lower, and pays in XLM](https://stellar.expert/explorer/testnet/tx/92fd6676003bf8a8a391085ac6404a89537e24e9600fa730a111df131b710fa8) · [bitcoin was lower, so the other wallet gets paid. Nobody had to ask](https://stellar.expert/explorer/testnet/tx/2d3eef4b7bd69c55493e691531c7aba2a0edac511d20752356cd0e1e0edc5721)
- **Other Stellar sites:** [The address opens for one visit, and lets in a key made for it](https://stellar.expert/explorer/testnet/tx/9270e4c27feeb6eddbd8b2f54f199d8ccb62d6bfc8718761288747e281c7b1ec) · [a payment that a site asks for, signed with that key](https://stellar.expert/explorer/testnet/tx/0181bf8ca50e5ead04b883cd5a7430bdec54e7274aa2c1af823932d334e69587) · [the address closes again. This was signed before it opened](https://stellar.expert/explorer/testnet/tx/b7adde757d3bfdb309835f1b762ae63d06cc1fad945f0b1d37bc17cd57f91833)
- **Backup words:** [24 words become a second key of their own](https://stellar.expert/explorer/testnet/tx/705fb28ed035a0a5bacfac04ff3b909fdc78accdb74fce13e5ef66a9f27627b0)
- **Another device:** [A laptop joins with its own key, by a link that works once](https://stellar.expert/explorer/testnet/tx/0cad4032a25ef131966aaf7f7b21412170cadd6938923e3bdbb4e76388bec660) · [the laptop pays, with its own key](https://stellar.expert/explorer/testnet/tx/e677b0d4d3a4e4480c3aaa6d60702a6423cd3c7085b968561ba119de525b1aa5)
- **Shut out a device:** [The laptop is lost, so its key goes](https://stellar.expert/explorer/testnet/tx/4f8f49f116590735bb2705d685c419109e6a9b55057813bc324f37b1851655cf)
- **To another network:** [12 USDC to an address on Arc, through Circle’s CCTP](https://stellar.expert/explorer/testnet/tx/1235c998a5d80f0e63f5efbba2763996ad83bffe072801e205fa66baf0dad1f3)
- **From another network:** [5 USDC home from Arc, to the same Stellar address](https://stellar.expert/explorer/testnet/tx/3ad4f5d20b81f9750d891d7f4c81d7b5bf3b84ea50d2c3faf1ac27cd72e510c0)
- **Leaving:** [The other wallet goes back to an ordinary key, and out of Stillmine](https://stellar.expert/explorer/testnet/tx/7aa0aee19a72a6866aaad7bb9d7fc72a1bec9110a381e72a1efe0b8686b1068e)

**Tap to pay.** Hold two phones together, and nobody types or scans an address. Between two Android phones, and from an iPhone to an Android, it’s NFC. Between two iPhones it’s Apple’s Nearby Interaction. The payer sees who it is, sets the amount, slides and approves. [A payment from one app to the other that way](https://stellar.expert/explorer/testnet/tx/db57ac271649bd9cfc955ee3bedcbe44e7f06a8f8b086846609b73214f67abfa).

![Two phones held together, and a real payment](https://raw.githubusercontent.com/Blockchain-Oracle/stillmine/main/.github/assets/tap-to-pay.gif)

**And the rest of a wallet:** your balance in 20 currencies with a graph you can touch, receipts you can share, people you’ve saved, history you can search and take with you, collectibles, a camera for codes, two widgets with your coins’ prices for the home screen of an iPhone or Android, and messages when money comes, a coin reaches your price or a trade ends. **It speaks six languages:** English, Spanish, Portuguese, French, Indonesian, and Arabic from right to left. The phone apps are drawn with the phone’s own parts, with no web page inside. No ads, and no counting of visits.

**It does what you type.** “20 to Ada”, “ask Bayo for 5” or “100 xlm in usdc”, in six languages, and it’s ready to approve.

**It looks out for you.** It stops when a friend’s name suddenly leads to a new address, when an address only looks like one you know, and when money would go where nobody can get it out. It never says “failed” while a payment can still arrive, so nobody pays twice.

**Nobody else has a key.** The contract that makes the guards has no owner and can’t be changed. A guard’s code changes only with your own approval. And you can leave without us: 24 words and one command that asks only Stellar.

**Gas is on us, and so is Stellar’s deposit.** Stellar charges a fee for every payment, swap, trade and loan, and holds a few XLM at every address. Our server pays both, so the number you see is the number you can use. Stellar’s record names our account as the payer of 60 of the 65 transactions above.

**It connects.** Stellar dApps connect by WalletConnect or through the extension, and you see what they ask for before you say yes. And you can connect MetaMask, Rabby, Phantom or another wallet, and bring USDC in from Ethereum, Base, Arbitrum, Polygon, Optimism, Avalanche, Arc and Solana. Or paste one of their addresses into **Pay**, and USDC goes there.

## What it uses on Stellar

Everything you press ends in a call on Stellar. Each tool with the line of code that calls it, and its transaction on Mainnet:

![Five real screens, and what each one calls on Stellar: Zenex, Reflector, Aquarius, Blend and the guard](https://raw.githubusercontent.com/Blockchain-Oracle/stillmine/main/.github/assets/tools-light.webp)

- **ML-DSA in contracts** (CAP-87, Protocol 30) checks every approval: [guard/lib.rs:259](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/contracts/guard/src/lib.rs#L259). [1.05 USDC, approved with the new key](https://stellar.expert/explorer/public/tx/017307bc7312adf4fa3a926097630c993da6bfa42ce407051dcca27202ac0a61)
- **Zenex** for a long or short on Lumens, up to 10×: [zenex.ts:48](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/trade/zenex.ts#L48). [$10 of Lumens with $1](https://stellar.expert/explorer/public/tx/f67c80a3851d0c50a9ecd0715570443221cc8157e2e38781d2d265bd92280ba5), [filled](https://stellar.expert/explorer/public/tx/98ecb6a2b7f51532d5a8338ea279b51b6ec735c87d4021b44553420eee8e807d), [closed](https://stellar.expert/explorer/public/tx/12318808dbe97131966711f4ea43d3958ac75da58bba4433144e95c7adf72cfc), [paid back](https://stellar.expert/explorer/public/tx/5748b29ff31ef3ec6bd9f4b63460f27a427dc2a950f032f97f1f5d7a97602736)
- **Blend v2.1** to lend and borrow: [earn/index.ts:95](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/earn/index.ts#L95). [Lent](https://stellar.expert/explorer/public/tx/74c76b5a5e960dbe818439561dd0c82d1253a1062be29966b53efe1547297269), [borrowed](https://stellar.expert/explorer/public/tx/17b70156e042f90642e41812637cb2ff22b78a2593a81ff397b382f542d51f33). And its loan behind a long or short in a contract of your own: [blend.rs:259](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/contracts/margin/src/blend.rs#L259). [$20 short with $10](https://stellar.expert/explorer/public/tx/9dd2e4c50da7900aa3c7b219bc1a5ec047222e80dd9c11e08886497384b16ea6)
- **Aquarius** to swap, buy and sell: [swap/index.ts:145](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/swap/index.ts#L145). [75 XLM for USDC](https://stellar.expert/explorer/public/tx/8b7978782e41b57b686ad2e12bca2e4664c29fa63fcff9c61afb2b0476c75119), [EURC for 0.4 USDC](https://stellar.expert/explorer/public/tx/593dccbc9f50cf8665f8107a0eee377585fcf825624affebc4eeaabeb81390da)
- **Reflector,** whose public price decides a round: [rounds/lib.rs:308](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/contracts/rounds/src/lib.rs#L308). [The bet](https://stellar.expert/explorer/public/tx/d99f1a644f98683cdf39f237b2e9c4cacd86a034210ef1231cae46550e6d4171), [the contract pays](https://stellar.expert/explorer/public/tx/72a1da8dbbaa62c403cf2ffe5649a8093c69ecc00420280e5e75fa678fb4a124)
- **Key weights and transactions agreed ahead,** for the switch, renewals and a way out: [change.ts:68](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/chain/change.ts#L68-L72). [The switch](https://stellar.expert/explorer/public/tx/d9b0b278f91079b58627c9f2979860782570b129e5a5838330dd439a37d77537)
- **Fee-bump transactions,** so gas is on us: [send.ts:169](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/chain/send.ts#L169)
- **Noether** for a long or short on 14 coins, on Testnet: [noether.ts:70](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/trade/noether.ts#L70). [$100 of Bitcoin with 20 USDC](https://stellar.expert/explorer/testnet/tx/1b39d2a2c6b83bbd83241f22267a3ea4f7dad410b6350055653ded0565a06194)
- **Circle’s CCTP** for dollars from eight other networks and back: [across/index.ts:137](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/across/index.ts#L137), [across/index.ts:55](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/across/index.ts#L55). On Testnet: [to Arc](https://stellar.expert/explorer/testnet/tx/1235c998a5d80f0e63f5efbba2763996ad83bffe072801e205fa66baf0dad1f3), [home from Arc](https://stellar.expert/explorer/testnet/tx/3ad4f5d20b81f9750d891d7f4c81d7b5bf3b84ea50d2c3faf1ac27cd72e510c0)
- **Etherfuse’s** treasury bills and **Gami’s** vaults, beside Blend in Earn: [ways.ts:48](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/packages/core/src/earn/ways.ts#L48)
- **Approvals that name their signer** (CAP-71, Protocol 27), and custom accounts: [guard/lib.rs:242](https://github.com/Blockchain-Oracle/stillmine/blob/ec2dcf5/contracts/guard/src/lib.rs#L242)
- **SEP-60 and SEP-43,** so a Stellar site can find the extension and ask it for a payment, and the **Stellar Wallets Kit** to bring an address over from Varial and others

[Every tool, with every line and every transaction](https://github.com/Blockchain-Oracle/stillmine#how-stillmine-uses-stellar)

![Who does what: your device signs, our server pays the fee, and the guard on Stellar decides](https://raw.githubusercontent.com/Blockchain-Oracle/stillmine/main/.github/assets/system-light.png)

The guard’s rules are 354 lines of Rust. Its `run` is the only function that moves money, and it takes each approval once. Our server pays the fees and carries approvals. It can’t change one, add a key, or move a protected address’s money, and the device asks Stellar and not us what really happened.

## How it answers the four questions

| | |
|---|---|
| **Working product:** does it build, run and do what the README says? | `pnpm start` runs all of it from a fresh clone. Every feature has its transaction above |
| **Innovation:** is this new for Stellar? | ML-DSA on a normal `G…` address that keeps its number. Stellar plans its own for early 2027. A round on a price that no company decides and that pays by itself. And a leaderboard that can’t be lied to |
| **Market fit:** who is it for, and would they use it? | Everybody who’s paid at a Stellar address. They keep the one every customer has, and change who can spend from it without changing a single invoice. The market, a round and what others did are a reason to open it every day. It’s a whole wallet, so they need no second app |
| **Code quality:** would another developer build on it? | One core under four surfaces. 80 contract tests, 1117 others, and proofs that make real transactions, some with our server killed on the way. GitHub’s checks rebuild the contracts, compare their fingerprints, and ask Stellar about every transaction above again |

It also has five of the event’s own ideas inside, from all four levels: a market Stellar doesn’t have yet, the quantum-safe account, places to earn side by side with their rates and risks, a deposit from any chain through CCTP, and passkey sign-up without a seed phrase or gas.

## What’s next

- **An outside review of the contracts,** by people who do this for Stellar. They’re on Mainnet already.
- **The App Store, Google Play and the Chrome Web Store.** Until then every app is on [GitHub](https://github.com/Blockchain-Oracle/stillmine/releases/latest).
- **Cash.** Take dollars out as cash at a MoneyGram desk, in [more than 170 countries](https://moneygram.com/us/en/ramps). Their service already runs on Stellar.
- **Bitcoin and other coins from more networks,** straight to your Stellar address.
- **Copy a trader:** everything they do, within a sum you set ahead. **More to bet on:** gold, stocks and currencies, over a week or a month.

Every payment in the two lives above really moved, one on Mainnet and one on Testnet. In both a program presses the buttons, and the README has a table of what was also tried by hand. The code for every claim is linked in the [README](https://github.com/Blockchain-Oracle/stillmine#readme).

On X: [@StillmineWallet](https://x.com/StillmineWallet)
