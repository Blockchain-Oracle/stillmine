# Stillmine · the entry for Stellar Hacks: Full Orbit

Ready to paste into DoraHacks, in the order of its form, as its [own guide](https://dorahacks.io/hackathon/shehacks-9/submission-guide-) shows it. Starred fields are required.

## 1. Profile

| Field | What goes in |
|---|---|
| **Name** * | Stillmine |
| **Logo** * | [`logo.png`](logo.png), 512 × 512 |
| **Vision** * (“the problem which this project solves”) | On Stellar, your address is your public key, so a large quantum computer could spend your money. Stillmine keeps your address, switches its old key off, and a quantum-safe one takes over. |
| **Category** * | Crypto / Web3 |
| **Is this an AI agent?** * | No |
| **GitHub** | https://github.com/Blockchain-Oracle/stillmine |
| **Website** | https://stillmine.xyz |
| **Demo video** | The YouTube link. It plays inside the page |
| **Social links** * (one to three) | https://x.com/Chain_Oracle |

## 2. Details *

All of [`story.md`](story.md), pasted as it is. The editor reads Markdown, and the pictures come from this repository.

## 3. Team *

**Team information:** One builder, Blockchain Oracle: blockchain engineer, auditor and researcher. The contracts in Rust, the wallet on the web, in Chrome, on iPhone and on Android, the server and the docs were all written for this event.

**Open recruitment:** No

## 4. Contact

Telegram *, and Discord, WhatsApp or WeChat *. Only DoraHacks sees these.

## 5. Submission

**Track:** the only one there is. **Need teammates?** No. Then the organiser’s own questions. Their answers can’t be changed afterwards; everything else can, until the deadline.

If a question asks for it:

| | |
|---|---|
| In one line | Keep your Stellar address. Make it quantum-safe. The old key is switched off, a new one takes over, and everybody pays you as before. Pay, tap, swap, bridge, lend and borrow. Gas is on us. |
| What’s new | ML-DSA on a normal `G…` address, today. A 341-line contract joins the check that came with Protocol 30 to the address people already have. |
| Network | Stellar Testnet |
| Factory contract | `CDRPE2OIJZAB3UF5OUKFOVA3YE73WJGTZVIUE63H6KDWZ2KAYYZY7XU3` |
| An address with its old key off, and 44 transactions that anybody can check | https://stellar.expert/explorer/testnet/account/GB7ZCLRUUZOLKIE56TKDWH3MX32ZDEKJ4IBYX7HM4E2VDTXZR3ZWVKTT |
| How to run it | `git clone https://github.com/Blockchain-Oracle/stillmine && cd stillmine && pnpm install && pnpm start` |
| How to check it | `node proof/all.mjs`, with no account and no key |
| The wallet | https://stillmine.xyz/app |
| Look round ours, without signing up | https://stillmine.xyz/try |
| Android, iPhone simulator, Chrome | https://github.com/Blockchain-Oracle/stillmine/releases/latest |
| Docs, and all of them as one text file | https://docs.stillmine.xyz · https://docs.stillmine.xyz/llms-full.txt |
| Tags | Payments · DeFi · Soroban · Rust · Stablecoins |
