# Stillmine, for agents and anybody new to the code

Stillmine is a Stellar wallet with what we found in no other one: long or short up to 10×, bets on where Bitcoin is in five minutes, and copying a trade. It does all of it on the Stellar address a person already has, and makes that address quantum-safe: its old key is set to 0 on Stellar, and a contract moves its money only for a new ML-DSA-65 key. Around that is the everyday wallet: pay, get paid, swap, bridge, lend, borrow, collectibles, other Stellar sites. It runs as a website, a Chrome extension and an app for iPhone and Android. The contracts are on Stellar's Mainnet and on its Testnet. A new wallet starts on Testnet, where coins are free, and every transaction in the proof is real.

The whole story, with every transaction, is in [README.md](README.md). The docs as one plain file: [docs.stillmine.xyz/llms-full.txt](https://docs.stillmine.xyz/llms-full.txt).

## How to run

Needs [Node.js](https://nodejs.org) 24.8 or newer and [pnpm](https://pnpm.io) 11. No account, no key and no settings.

```bash
pnpm install
pnpm start
```

`pnpm start` runs the server on `http://localhost:8787` and the website on `http://localhost:5180`. The first time, the server makes itself a Testnet key in `apps/api/.env` and gets free coins for it, which takes about ten seconds. It's ready when it prints `"at":"ready"`, and `curl localhost:8787/health` answers.

Then open `http://localhost:5180/app` in a browser with passkeys and press **Make my wallet**. In the new wallet, **Add money** and then **Get** puts 10,000 free Testnet XLM in it, and with those every feature can be tried: a bet or a swap can be paid in XLM. To drive it from a program, give the browser a virtual authenticator that supports PRF.

Without running anything: the website is [stillmine.xyz](https://stillmine.xyz), the wallet is [wallet.stillmine.xyz](https://wallet.stillmine.xyz), and every app is under [Releases](https://github.com/Blockchain-Oracle/stillmine/releases/latest).

### Environment variables

All optional. They go in `apps/api/.env`; [`apps/api/.env.example`](apps/api/.env.example) lists them with what each turns on. Never commit a real one.

### Other surfaces

| | |
|---|---|
| Extension | `pnpm dev:extension` opens Chrome with it |
| Phone app | `cd apps/mobile`, then `pnpm ios` or `pnpm android`. Needs Xcode or Android Studio. [How to work on it](#working-on-the-phone-app) |
| Docs | `pnpm dev:docs`, on `http://localhost:5181` |
| Containers | `deploy/*.Dockerfile`, one each for the server, the website and the docs |

## How to check it

| | |
|---|---|
| Everything the README promises, in one go | `node proof/all.mjs`. About two minutes, exit code 0 when it all holds |
| Only the transactions on Stellar | `node proof/all.mjs 1`. Installs nothing |
| Linter, types, tests, builds, sizes, secrets | `pnpm check` |
| How much of the code the tests reach | `pnpm coverage`. Fails under each package's floor, and so does GitHub |
| One package's tests | `pnpm --filter @stillmine/core test`, and the same for `ui`, `api`, `web`, `extension`, `mobile` |
| The contracts | `cd contracts && stellar contract build && cargo test -p tests`. Needs Rust and [Stellar's tool](https://developers.stellar.org/docs/tools/cli) |
| The money rules, with real Testnet transactions | in `packages/core`: `pnpm prove T1`, `pnpm prove:crash`, `pnpm prove:change`, `pnpm prove:earn` |

The contracts' addresses are [below](#what-it-does-and-where), and the transactions with who signed each one in [`proof/mainnet.json`](proof/mainnet.json) and [`proof/testnet.json`](proof/testnet.json). `node proof/check.mjs mainnet` checks the ones on Mainnet alone.

## What it does, and where

| What a person can do | The screens | What's behind it |
|---|---|---|
| Go long or short up to 10×, with stops: on Mainnet on Lumens, from $1, at Zenex. On Testnet on 14 coins, at Noether | [`wallet/perps`](packages/ui/src/wallet/perps) | [`core/src/trade`](packages/core/src/trade): [`zenex.ts`](packages/core/src/trade/zenex.ts), [`noether.ts`](packages/core/src/trade/noether.ts), and who runs which coin where in `marketsFor` in [`sums.ts`](packages/core/src/trade/sums.ts). [`api/src/trades`](apps/api/src/trades). And our own contract for Lumens on Mainnet, [`contracts/margin`](contracts/margin/src/lib.rs) |
| Bet on where a price goes, in five minutes to a day | [`wallet/rounds`](packages/ui/src/wallet/rounds) | [`contracts/rounds`](contracts/rounds/src/lib.rs), [`core/src/rounds`](packages/core/src/rounds), [`api/src/rounds`](apps/api/src/rounds) |
| See what people trade, and copy a trade | [`wallet/social`](packages/ui/src/wallet/social) | [`core/src/market/results.ts`](packages/core/src/market/results.ts), [`core/src/social`](packages/core/src/social), [`api/src/people`](apps/api/src/people) |
| Make the address quantum-safe, and keep it | [`wallet/gate`](packages/ui/src/wallet/gate), [`wallet/protection`](packages/ui/src/wallet/protection) | [`contracts/guard`](contracts/guard/src/lib.rs), [`contracts/factory`](contracts/factory/src/lib.rs), [`core/src/change`](packages/core/src/change) |
| Look at a coin, buy it, sell it, be told at a price | [`wallet/market`](packages/ui/src/wallet/market), [`wallet/explore`](packages/ui/src/wallet/explore) | [`core/src/market`](packages/core/src/market), [`core/src/alerts`](packages/core/src/alerts), [`api/src/market`](apps/api/src/market) |
| See prices on the phone's home screen, in two widgets | [`modules/glance`](apps/mobile/modules/glance): Swift for iPhone, Kotlin for Android | [`mobile/src/glance.tsx`](apps/mobile/src/glance.tsx), [`market/glance.ts`](apps/api/src/market/glance.ts) |
| Pay, get paid, send with a link, tap two phones | [`wallet/send`](packages/ui/src/wallet/send), [`wallet/paid`](packages/ui/src/wallet/paid), [`wallet/touch`](packages/ui/src/wallet/touch) | [`core/src/send`](packages/core/src/send), [`core/src/flow`](packages/core/src/flow) |
| Swap, earn, borrow | [`wallet/swap`](packages/ui/src/wallet/swap), [`wallet/earn`](packages/ui/src/wallet/earn) | [`core/src/swap`](packages/core/src/swap), [`core/src/earn`](packages/core/src/earn) |
| Bring USDC from eight networks, and send it back | [`wallet/across`](packages/ui/src/wallet/across) | [`core/src/across`](packages/core/src/across), [`api/src/across.ts`](apps/api/src/across.ts) |
| Use other Stellar sites | [`wallet/sites`](packages/ui/src/wallet/sites) | [`core/src/sites`](packages/core/src/sites) |
| Pay no gas | | [`api/src/carry`](apps/api/src/carry), [`api/src/settings.ts`](apps/api/src/settings.ts) |

Every feature with its transaction on Stellar: [README](README.md#every-feature-with-its-transaction).

**Every tool on Stellar that it calls** (Zenex, Blend, Aquarius, Reflector, Noether, Circle's CCTP, Etherfuse, Gami, ML-DSA in contracts), with the line of code that calls it and its transaction: [README](README.md#how-stillmine-uses-stellar).

**Our contracts.** All in one file, with everybody else's that we use: [`packages/core/src/config/index.ts`](packages/core/src/config/index.ts).

| | |
|---|---|
| The factory, which makes one guard for each wallet | Mainnet `CAYQXIBW4P3VNMSCCKWJMV35NS2AITQQAQAYOOI5BI6G6JL7EQMB4EZY`<br>Testnet `CCF73X7FHMR3YBKN2C6NDPYHP5IQ526AWZC633UFN3ZQA7ZR3DV2RSDA` |
| Up or Down | Mainnet `CCHY7BQ5W3JDISEHHSOZ3OJ6KQNTORN265KIBPPOTFBQRYM7SVTD5ECI`<br>Testnet `CC5Y5C6M4HQGSVEAQI4CFQTJIPK3NBBYAH6LM3FD74POR6LNCGO3GSLD` |
| What makes one small contract per person, for a long or short on Lumens, 1 or 2 times, with a loan from Blend. Used on Mainnet when Zenex takes no new trades | Mainnet `CDT4377HP4E7CVZHLS5AP7XA65MBLW6IMC3WDG74WUSKNR4FNSZ7AXBA`<br>On Testnet `pnpm prove:pocket` in `packages/core` makes a new one and tries it |
| Not ours: Zenex's market, for a long or short on Lumens, 1 to 10 times, from $1. It holds the money while a trade is open. Used on Mainnet | Mainnet `CCFAGINF6GMNNPIHXDIUM6KOSDMTKIU5J67O5Y75MGOJAYVOVHYUP5ZB`<br>Testnet `CDNT4MLYK7FDJJIPMAWZQZ2IM2OOTSP7UVCO6WFLX6MMSXC3MGEWT5F4`, for trying it |
| Not ours: Noether's market, for a long or short on 14 coins. Used on Testnet. On Mainnet the wallet turns it on by itself the day it opens | Mainnet `CBC2XPFPI2DI7CVGRHDLVIHENIPFJJOGSUPAHLWZ43UTHK5TFJVIHJTC`<br>Testnet `CBHHWFAYLB3SXJCE232DC6WNSK74IBEOROAGCI2AFBA2H5NQOH2KYKNN` |
| One address that did all of it on Mainnet, a long at ten times among it, 42 transactions | [`GDO56W2MBKZAD2LHZ4YLTHKYLPE76DT3QIZWGT2AUGXD4LK4PQ6CHRBM`](https://stellar.expert/explorer/public/account/GDO56W2MBKZAD2LHZ4YLTHKYLPE76DT3QIZWGT2AUGXD4LK4PQ6CHRBM) |
| One address that did all of it on Testnet, 65 transactions | [`GDQTTVCZX24SFBPKQ6NLNWEQBWTIPGHOKRM2WPB3BVBLUZBQ3F5SXK6P`](https://stellar.expert/explorer/testnet/account/GDQTTVCZX24SFBPKQ6NLNWEQBWTIPGHOKRM2WPB3BVBLUZBQ3F5SXK6P) |

## Working on the phone app

One command drives the app in a simulator, so nobody presses around by hand or waits for a guess. Start the bundler once with `npx expo start --dev-client --port 8081` in `apps/mobile`, and then:

```bash
node apps/mobile/look/phone.mjs ios go=/earn "tap=Put in more" "wait=Slide to" shot=tray.png
```

It opens a page at once, presses a button by its name, waits for words, and takes a small picture when the page has come to rest. When something isn't there, it stops and says what is. All its steps are at the top of [the file](apps/mobile/look/phone.mjs). `android` instead of `ios` does the same there.

1. **Save, and look.** A change in a component is in the app within a second. `reload` (about five seconds) is for a new constant or a new app start. After a change in CSS, run `node apps/mobile/look/read.mjs` first: the phone draws the website's CSS itself.
2. **Many steps in one command.** Open the page you want by its address with `go=`. Never press through three pages to get there.
3. **Wait for a word, never for a number of seconds.** `wait=You owe`, `gone=Sending`. A payment gets longer with `WAIT=60`.
4. **Something flickers or jumps?** `film=jump.png tap=Close` lays its moments side by side.
5. **Something is slow?** `why=5` names the parts that were drawn again and what changed in them. `busy=2` says how much of the time its code ran. On a page where nothing happens, that's close to none.
6. **Build the app itself again** only for native code, a new native package or a change in `app.config`. Everything else is JavaScript, and is there after a save. For Android on a Mac with Apple's chip: `-PreactNativeArchitectures=arm64-v8a`.

**Memory.** An iPhone simulator takes 3 GB, an Android one 5, the bundler 1. On a Mac with 16 GB run one phone at a time, and one heavy build at a time. Close what you started when you're done with it (`xcrun simctl shutdown`, `adb emu kill`). When everything is slow, look at the memory before you look at the code: `sysctl vm.swapusage`. Never uninstall the app from a simulator: the wallet in it goes with it.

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
| `proof/` | One address's life on Mainnet and another's on Testnet, and the program that checks both |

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
