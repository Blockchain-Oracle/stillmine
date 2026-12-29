# Stillmine, for agents and anybody new to the code

Stillmine is a Stellar wallet. It keeps the address a person already has and makes it quantum-safe: the address's old key is set to 0 on Stellar, and a contract moves its money only for a new ML-DSA-65 key. Around that is the everyday wallet: pay, get paid, swap, bridge, lend, borrow, collectibles, other Stellar sites. It runs as a website, a Chrome extension and an app for iPhone and Android. Everything here runs on Stellar's Testnet, with real transactions.

The whole story, with every transaction, is in [README.md](README.md). The docs as one plain file: [docs.stillmine.xyz/llms-full.txt](https://docs.stillmine.xyz/llms-full.txt).

## How to run

Needs [Node.js](https://nodejs.org) 24.8 or newer and [pnpm](https://pnpm.io) 11. No account, no key and no settings.

```bash
pnpm install
pnpm start
```

`pnpm start` runs the server on `http://localhost:8787` and the website on `http://localhost:5180`. The first time, the server makes itself a Testnet key in `apps/api/.env` and gets free coins for it, which takes about ten seconds. It's ready when it prints `"at":"ready"`, and `curl localhost:8787/health` answers.

Then open `http://localhost:5180/app` in a browser with passkeys and press **Make my wallet**. A new wallet has free Testnet coins in it, so every feature can be tried at once. To drive it from a program, give the browser a virtual authenticator that supports PRF.

Without running anything: the website is [stillmine.xyz](https://stillmine.xyz), and every app is under [Releases](https://github.com/Blockchain-Oracle/stillmine/releases/latest).

### Environment variables

All optional. They go in `apps/api/.env`; [`apps/api/.env.example`](apps/api/.env.example) lists them with what each turns on. Never commit a real one.

### Other surfaces

| | |
|---|---|
| Extension | `pnpm dev:extension` opens Chrome with it |
| Phone app | `cd apps/mobile`, then `pnpm ios` or `pnpm android`. Needs Xcode or Android Studio |
| Docs | `pnpm dev:docs`, on `http://localhost:5181` |
| Containers | `deploy/*.Dockerfile`, one each for the server, the website and the docs |

## How to check it

| | |
|---|---|
| Everything the README promises, in one go | `node proof/all.mjs`. About two minutes, exit code 0 when it all holds |
| Only the transactions on Stellar | `node proof/all.mjs 1`. Installs nothing |
| Linter, types, tests, builds, sizes, secrets | `pnpm check` |
| One package's tests | `pnpm --filter @stillmine/core test`, and the same for `ui`, `api`, `web`, `extension`, `mobile` |
| The contracts | `cd contracts && stellar contract build && cargo test -p tests`. Needs Rust and [Stellar's tool](https://developers.stellar.org/docs/tools/cli) |
| The money rules, with real Testnet transactions | in `packages/core`: `pnpm prove T1`, `pnpm prove:crash`, `pnpm prove:change`, `pnpm prove:earn` |

The contracts' addresses are in [`packages/core/src/config/index.ts`](packages/core/src/config/index.ts), and the transactions with who signed each one in [`proof/testnet.json`](proof/testnet.json).

## Where things are

| | |
|---|---|
| `contracts/` | The guard, which checks ML-DSA and moves the owner's coins, and the factory that makes one per wallet. Rust |
| `packages/core/` | Everything that isn't a screen: keys, the switch, the engine for every action, swap, bridge, lending, reading Stellar |
| `packages/ui/` | The screens, shared by the website, the extension and the phone |
| `packages/tokens/` | Colours, type and spacing |
| `apps/web`, `apps/extension`, `apps/mobile` | The three surfaces |
| `apps/api/` | Our server. It pays the fees and reads for everybody. It can't move anybody's money |
| `apps/docs/` | docs.stillmine.xyz |
| `proof/` | One address's life on Testnet, and the program that checks it |

Networks, coins, limits and times are named constants in `packages/core/src/config/`. A change in `packages/ui/src/wallet` reaches all three surfaces; the few parts a phone draws differently are in `apps/mobile/src/instead/wallet`.

## Rules when you change it

**Money**

- Every action goes through [`packages/core/src/flow`](packages/core/src/flow). Never say a payment failed while its approval can still land: that's two minutes.
- A failed contract transaction doesn't use up the approval. Send the same one again; don't ask the person again. "Already used" means it was paid, so look it up.
- Before a wallet's key changes, the new safe is stored and read back from Stellar. The server's word is never proof.
- Amounts are whole units in `bigint`. Stellar has 7 decimals; Circle's bridge has 6.
- Dollars from another network come in only through Circle's forwarder.
- The website never has a field for backup words or a secret key. Only the extension, the phone app and `pnpm leave` take them.
- Say "the contract checks the quantum-safe key", never that Stellar itself does.

**Code**

- `pnpm lint` (Biome) and `pnpm typecheck` pass before a commit. `pnpm size` fails when a surface grows past its limit, so a new page is its own lazily loaded piece.
- Every sentence on a screen goes through Lingui: `t`, `plural` or `Trans` in `packages/ui`, `say(msg…)` in `packages/core`. Then run `pnpm words` and fill the six languages in `packages/ui/src/locales/*.po`.
- Real answers only. No mocks in what ships, and no invented prices or balances: when something can't be read, the screen says so.
- A price comes from Mainnet trades, and the screen says that while the wallet is on Testnet.
- Tests are for places where a bug loses money. Try the rest in the running app.
