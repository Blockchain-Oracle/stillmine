# Stillmine · the entry for Stellar Hacks: Full Orbit

Ready to paste into DoraHacks, in the order of its form, as its [own guide](https://dorahacks.io/hackathon/shehacks-9/submission-guide-) shows it. Starred fields are required.

## 1. Profile

| Field | What goes in |
|---|---|
| **Name** * | Stillmine |
| **Logo** * | [`logo.png`](logo.png), 512 × 512 |
| **Vision** * (“the problem which this project solves”) | On Stellar, your address is your public key, so a large quantum computer could spend your money. Stillmine keeps your address and gives it a quantum-safe key, inside a whole wallet: pay, trade, earn, and copy the people who win. |
| **Category** * | Crypto / Web3 |
| **Is this an AI agent?** * | No |
| **GitHub** | https://github.com/Blockchain-Oracle/stillmine |
| **Website** | https://stillmine.xyz |
| **Demo video** | The YouTube link. It plays inside the page |
| **Social links** * (one to three) | https://x.com/Chain_Oracle |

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
| In one line | Keep your Stellar address. Make it quantum-safe. The old key is switched off, a new one takes over, and everybody pays you as before. Pay, tap, swap, earn, borrow, call Bitcoin Up or Down, go long or short, and copy a trade. Gas is on us. |
| What’s new | ML-DSA on a normal `G…` address, today: a 354-line contract joins the check that came with Protocol 30 to the address people already have. And a market Stellar didn’t have: rounds on where a price goes, decided by Reflector in a contract without an owner. |
| Network | Stellar Testnet |
| Factory contract | `CCF73X7FHMR3YBKN2C6NDPYHP5IQ526AWZC633UFN3ZQA7ZR3DV2RSDA` |
| Up or Down’s contract | `CC5Y5C6M4HQGSVEAQI4CFQTJIPK3NBBYAH6LM3FD74POR6LNCGO3GSLD` |
| An address with its old key off, and 65 transactions that anybody can check | https://stellar.expert/explorer/testnet/account/GDQTTVCZX24SFBPKQ6NLNWEQBWTIPGHOKRM2WPB3BVBLUZBQ3F5SXK6P |
| How to run it | `git clone https://github.com/Blockchain-Oracle/stillmine && cd stillmine && pnpm install && pnpm start` |
| How to check it | `node proof/all.mjs`, with no account and no key |
| The wallet | https://stillmine.xyz/app |
| Look round ours, without signing up | https://stillmine.xyz/try |
| Android, iPhone simulator, Chrome | https://github.com/Blockchain-Oracle/stillmine/releases/latest |
| Docs, and all of them as one text file | https://docs.stillmine.xyz · https://docs.stillmine.xyz/llms-full.txt |
| Tags | Payments · DeFi · Soroban · Rust · Stablecoins |
