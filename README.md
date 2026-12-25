# Stillmine

**Keep your Stellar address. Make it quantum-safe.**

A Stellar wallet for the browser, iPhone, Android and the web. Your address stays the same. A new key, made by your passkey, takes over approving payments, and the old key loses its say.

> Being built now for Stellar Hacks: Full Orbit. This page says only what already works.

## What works today

- Reads any address live from Stellar, on mainnet and testnet, with its loading, offline and couldn't-reach-Stellar states.
- Makes an ML-DSA-65 signing key from a passkey, on the device. Nothing secret is stored or sent.

## Run it

Node 24.5 or newer, and pnpm 11.

```bash
pnpm install
pnpm dev            # website on localhost:5180
pnpm dev:api        # server on localhost:8787
pnpm dev:extension  # Chrome with the extension loaded
pnpm check          # lint, types, builds, size limits, secret scan
```

| Folder | What's in it |
|---|---|
| `packages/core` | Everything that isn't a screen: networks, reading, keys |
| `packages/ui` | Screens shared by the website and the extension |
| `packages/tokens` | Colours, type and spacing, made once for every surface |
| `apps/web`, `apps/extension`, `apps/mobile` | The website, the extension, and the iPhone and Android app |
| `apps/api`, `apps/docs` | Our server, and the docs |
| `deploy` | How each one is packed for the server |

## Earlier work

Stillmine is new code, started on 24 December 2026. How the passkey is asked for its secret follows [Kannuki](https://kannuki.xyz), an earlier wallet by the same author.

## Licence

[MIT](LICENSE)

Connecting a wallet on a phone uses WalletConnect, under [its own licence](LICENSES/walletconnect.md). Portions © 2025 Reown, Inc. All Rights Reserved.
