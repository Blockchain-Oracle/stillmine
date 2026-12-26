/** A device with nothing on it, for the proofs: its passkeys and its memory live in this process. */
import type { Action } from '../src/flow/index.ts'
import type { Passkeys } from '../src/keys/passkey.ts'
import type { OurServer } from '../src/server/index.ts'
import { createWallet, type Kept } from '../src/wallet/index.ts'

export function keyring(): Passkeys {
  const all = new Map<string, Uint8Array>()
  const read = async (id = [...all.keys()].at(-1)) => {
    const secret = all.get(id ?? '')
    if (!id || !secret) throw new Error('No such passkey')
    return { id, secret: Uint8Array.from(secret) }
  }
  return {
    available: async () => true,
    read,
    create: async (name) => {
      const id = `${name} ${all.size}`
      all.set(id, crypto.getRandomValues(new Uint8Array(32)))
      return read(id)
    },
  }
}

/** `done`: what it was doing, for a page that's closed and opened again. */
export function device(
  server: OurServer,
  base: string,
  passkeys = keyring(),
  kept?: Kept,
  done = new Map<string, Action>(),
) {
  let on = kept
  const w = createWallet({
    keep: {
      read: async () => structuredClone(on),
      write: async (k) => {
        on = structuredClone(k)
      },
    },
    store: { all: async () => [...done.values()], save: async (a) => void done.set(a.id, a) },
    passkeys,
    server,
    base,
  })
  return { w, kept: () => on, passkeys, done }
}
