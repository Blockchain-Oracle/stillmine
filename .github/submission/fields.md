# Stillmine · the entry for Stellar Hacks: Full Orbit

Ready to paste into DoraHacks, in the order of its form, as its [own guide](https://dorahacks.io/hackathon/shehacks-9/submission-guide-) shows it. Starred fields are required.

## 1. Profile

| Field | What goes in |
|---|---|
| **Name** * | Stillmine |
| **Logo** * | [`logo.png`](logo.png), 800 × 800 |
| **Vision** * (“the problem which this project solves”) | Stellar wallets send, swap and earn. To go long, bet on a price or follow a trader you leave the wallet, and to be quantum-safe you leave your address. Stillmine does it all in one wallet, on the address you already have, and pays the gas. |
| **Category** * | Crypto / Web3 |
| **Is this an AI agent?** * | No |
| **GitHub** | https://github.com/Blockchain-Oracle/stillmine |
| **Website** | https://stillmine.xyz |
| **Demo video** | The YouTube link. It plays inside the page |
| **Social links** * (one to three) | https://x.com/StillmineWallet |

## 2. Details *

All of [`story.md`](story.md), pasted as it is. The editor reads Markdown, and the pictures come from this repository.

## 3. Team *

**Team information:** One builder, Blockchain Oracle: blockchain engineer, auditor and researcher. The five contracts in Rust, the wallet on the web, in Chrome, on iPhone and on Android, the server and the docs were all written for this event.

**Open recruitment:** No

## 4. Contact

Telegram *, and Discord, WhatsApp or WeChat *. Only DoraHacks sees these.

## 5. Submission

**Track:** the only one there is. **Need teammates?** No. Then the organiser’s own questions. Their answers can’t be changed afterwards; everything else can, until the deadline.

If a question asks for it:

| | |
|---|---|
| In one line | No other Stellar wallet does this. Trade perps up to 10×, bet on where Bitcoin is in five minutes, and copy a trade you like. All on the Stellar address you already have, now quantum-safe. Gas is on us. |
| What’s new | Perps, bets on a price and copying a trade inside a Stellar wallet. ML-DSA on a normal `G…` address, today: a 354-line contract joins the check that came with Protocol 30 to the address people already have. And a market Stellar didn’t have: rounds on where a price goes, decided by Reflector in a contract without an owner. |
| Network | Stellar Mainnet and Testnet |
| Factory contract | Mainnet `CAYQXIBW4P3VNMSCCKWJMV35NS2AITQQAQAYOOI5BI6G6JL7EQMB4EZY` · Testnet `CCF73X7FHMR3YBKN2C6NDPYHP5IQ526AWZC633UFN3ZQA7ZR3DV2RSDA` |
| Up or Down’s contract | Mainnet `CCHY7BQ5W3JDISEHHSOZ3OJ6KQNTORN265KIBPPOTFBQRYM7SVTD5ECI` · Testnet `CC5Y5C6M4HQGSVEAQI4CFQTJIPK3NBBYAH6LM3FD74POR6LNCGO3GSLD` |
| What makes a long or short on Lumens in a contract of your own | Mainnet `CDT4377HP4E7CVZHLS5AP7XA65MBLW6IMC3WDG74WUSKNR4FNSZ7AXBA` |
| Long or short, up to 10× | On Mainnet on Lumens, from $1, at Zenex, `CCFAGINF6GMNNPIHXDIUM6KOSDMTKIU5J67O5Y75MGOJAYVOVHYUP5ZB`. On Testnet on 14 coins, at Noether, `CBHHWFAYLB3SXJCE232DC6WNSK74IBEOROAGCI2AFBA2H5NQOH2KYKNN` |
| The transactions that put them on Mainnet | https://github.com/Blockchain-Oracle/stillmine#on-mainnet |
| On Mainnet: an address with its old key off, and 42 transactions that anybody can check | https://stellar.expert/explorer/public/account/GDO56W2MBKZAD2LHZ4YLTHKYLPE76DT3QIZWGT2AUGXD4LK4PQ6CHRBM |
| A long at ten times with $1, on Mainnet | https://stellar.expert/explorer/public/tx/f67c80a3851d0c50a9ecd0715570443221cc8157e2e38781d2d265bd92280ba5 |
| A short with a loan from Blend, in our own contract, on Mainnet | https://stellar.expert/explorer/public/tx/9dd2e4c50da7900aa3c7b219bc1a5ec047222e80dd9c11e08886497384b16ea6 |
| On Testnet: the same, and 65 transactions | https://stellar.expert/explorer/testnet/account/GDQTTVCZX24SFBPKQ6NLNWEQBWTIPGHOKRM2WPB3BVBLUZBQ3F5SXK6P |
| How to run it | `git clone https://github.com/Blockchain-Oracle/stillmine && cd stillmine && pnpm install && pnpm start` |
| How to check it | `node proof/all.mjs`, with no account and no key |
| The wallet | https://wallet.stillmine.xyz |
| Look round ours, without signing up | https://stillmine.xyz/try |
| Android, iPhone simulator, Chrome | https://github.com/Blockchain-Oracle/stillmine/releases/latest |
| Docs, and all of them as one text file | https://docs.stillmine.xyz · https://docs.stillmine.xyz/llms-full.txt |
| Tags | Payments · DeFi · Soroban · Rust · Stablecoins |
