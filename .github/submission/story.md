**An everyday Stellar wallet that’s already quantum-safe.** Pay anyone, swap and earn. Keep the Stellar address you already have, or start fresh with your face or finger.

*[picture: banner]*

## The problem

On Stellar, your address **is** your public key. Everyone who has ever paid you has it, and so does everyone who reads the public record. A large enough quantum computer could work out the private key from it and pay with your money. No such computer exists today, but an address you use for ten years will still be public when one does.

Stellar can check quantum-safe signatures already, for contract accounts. That’s a new kind of address, starting with `C`. To use one you move everything you have, tell everybody who pays you, and find out which services can’t send to it. For the normal `G…` address that people and exchanges use, Stellar’s own fix is planned for the first quarter of 2027.

So somebody who has had one address for years, with their pay coming in there, has two choices today: give up the address, or wait.

## The idea

**Keep the address. Change what may spend from it.**

*[picture: before and after]*

1. You connect the wallet you have. Your secret words stay in it.
2. You approve a few steps there. Your address lets a small contract on Stellar, the guard, move its coins, and then sets its own key’s weight to 0.
3. From then on your face or finger pays. Your device makes an ML-DSA-65 key from your passkey, signs one approval, and wipes the key. Stellar checks that signature inside the guard.
4. Your old wallet can still look, and can’t pay. Stellar’s own public record shows a zero beside the old key.

Somebody without a wallet skips the first two steps: one look or touch, about 15 seconds, and the wallet starts out like this.

## See it in two minutes

1. Open the wallet and press **Make my wallet**.
2. Take the free test money and pay someone.
3. Press **Quantum-safe**, then **See for yourself**. On Stellar’s public record the address’s own key stands with `w:0`.

Or look at [an address that did it](https://horizon-testnet.stellar.org/accounts/GAE5GGUBFHV6BYYF7DFDA7LRKUDBMQX4YCOHPKM53BHYN2G2TMQE54DB). On 26 December 2026 it [switched its key off](https://stellar.expert/explorer/testnet/tx/50e9e676589eb3d2502e5e38c4b72c5458315c4a0033c87cf21ddb0fcb055946). Ten seconds later it [paid](https://stellar.expert/explorer/testnet/tx/625c16cd2d46baa0f06bbd34bdb78570ac5673005d8e8b95e1e9655d78a355ac) with its new key. Then it [swapped](https://stellar.expert/explorer/testnet/tx/f4233f99f886ff502081dda92fc32b2d5acea4f155561c6bce092ae1f3b1fe06) and [lent](https://stellar.expert/explorer/testnet/tx/eb5c5f396d78a8c2b7b7633e031e935b0cb9dbdccaefb2359c1a1e2b2b361731).

## It’s a whole wallet

*[picture: the pay page, the swap page, the Safety page]*

- **Pay and get paid:** to an address, a saved person or a code from the camera, or with a link to somebody who has no wallet yet. If nobody takes that money, it comes back on the date you picked.
- **Swap** on Aquarius. Everything comes back unless at least the amount you were shown arrives.
- **Lend and borrow** on Blend. What you can lose is said before you press.
- **Dollars from other networks, and back,** through Circle’s own transfer.
- **Other Stellar sites.** The address opens for one visit, ten minutes at most, and closes by itself.
- **Safety:** more devices, backup words, and a way to leave that works without us.

## How it works

*[picture: the system]*

The guard is 341 lines of Rust. Its `run` is the only function that moves money, and it takes each approval once. Our server pays the fees and carries approvals. It can’t move a protected address’s money, change an amount or add a key, and the device asks Stellar and not us what really happened.

Factory on the test network: `CDRPE2OIJZAB3UF5OUKFOVA3YE73WJGTZVIUE63H6KDWZ2KAYYZY7XU3`

## How it answers the four questions

| | |
|---|---|
| **Working product** | Make a wallet, get test money, pay, swap, lend, and read each one on Stellar’s public record. From a fresh clone, `pnpm start` runs all of it |
| **Innovation** | ML-DSA protection for a normal `G…` address that stays the same. Stellar plans its own for early 2027 |
| **Market fit** | It’s a wallet first. People keep the address they’re paid at, and need no second app to pay, swap, lend or use a Stellar site |
| **Code quality** | One shared core for the website, the extension and the phone app. 26 contract tests, 681 others, and proofs that make real transactions, some of them with our server killed on the way |

## What isn’t finished

- **It runs on the test network only.** Nobody outside Stillmine has reviewed the contracts yet.
- **The guard checks ML-DSA, not Stellar itself.** The computers that run Stellar still sign with ordinary keys. Stillmine protects your address, not the network.
- **For about ten minutes at a time an address isn’t quantum-safe:** while it’s open for another site. A few seconds, too, during a change such as adding a coin.
- **The phone app** hasn’t been on a real phone yet and isn’t given out. **The extension** isn’t in the Chrome Web Store yet.
- **Other networks:** Arc has been tried both ways, and Base and Solana outwards. The rest is built and hasn’t had a real test transfer yet.

Nothing in the wallet is mocked. The full list, with a link to the code for every claim, is in the [README](https://github.com/Blockchain-Oracle/stillmine#what-is-not-finished).

Stillmine is new code, started on 24 December 2026. How the passkey is asked for its secret follows [Kannuki](https://kannuki.xyz), an earlier wallet by the same author.
