/**
 * The real wallet, for somebody who only looks: on an address of ours on Testnet, with a memory of its own and no
 * passkey. Everything in it works until a yes is needed. Our front page has it in a phone, and shows what it likes in it.
 */
import './guest.css'
import { t } from '@lingui/core/macro'
import type { Action } from '@stillmine/core/flow'
import { PasskeyError, type Passkeys } from '@stillmine/core/keys/passkey'
import type { Prefs } from '@stillmine/core/prefs'
import { QUERY_DEFAULTS } from '@stillmine/core/read/query'
import { type Kept, type Saved, walletId } from '@stillmine/core/wallet'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { InLanguage } from '../language.tsx'
import { Button } from '../parts.tsx'
import { WalletApp } from './app.tsx'
import { type Around, browserWallet, useAroundWallet, useHome, useSaved, useWallet } from './bindings.tsx'
import { type Draft, writeDraft } from './draft.ts'
import { writeEarn } from './earn/draft.ts'
import { type Draft as SwapDraft, writeSwap } from './swap/draft.ts'

/** What the page around it asks for: one of the wallet's pages, and what's already written on it. */
export interface Show {
  /** Nothing: where it is now is fine. */
  at?: string
  send?: Partial<Draft>
  swap?: Partial<SwapDraft>
  earn?: Parameters<typeof writeEarn>[1]
  theme?: Prefs['theme']
}
export interface Whose extends Pick<Saved, 'owner' | 'guard' | 'key' | 'name'> {
  people: { name: string; address: string }[]
}

/**
 * Whoever looks may have a wallet of their own on this website. This one can't see what that keeps, or change it: only
 * the light and the language they picked come along.
 */
function apart(shares: readonly string[]) {
  const own = new Map<string, string>([['stillmine-tips', 'seen']])
  for (const name of shares) {
    const is = localStorage.getItem(name)
    if (is !== null) own.set(name, is)
  }
  Object.assign(Storage.prototype, {
    getItem: (name: string) => own.get(name) ?? null,
    setItem: (name: string, is: string) => void own.set(name, `${is}`),
    removeItem: (name: string) => void own.delete(name),
  })
}

let asked: ((no: () => void) => void) | undefined
/** There's nobody here who could say yes. It waits until they've read that, as a passkey's own window would. */
const nobody = () =>
  new Promise<never>((_, failed) => {
    const no = () => failed(new PasskeyError('cancelled'))
    if (asked) asked(no)
    else no()
  })
const passkeys: Passkeys = { available: async () => true, create: nobody, read: nobody }

export function guestWallet(base: string, { people, ...whose }: Whose): Around {
  apart(['stillmine-theme', 'stillmine-language'])
  const at = Date.now()
  const wallet: Saved = { network: 'testnet', passkey: '', words: 'saved', asked: true, ...whose }
  let kept: Kept = {
    ...{ wallets: [wallet], current: walletId(wallet), used: at },
    people: people.map((p) => ({ ...p, network: 'testnet', at })),
  }
  const actions = new Map<string, Action>()
  const around = browserWallet({
    ...{ base, passkeys },
    keep: {
      read: async () => structuredClone(kept),
      write: async (k) => {
        kept = structuredClone(k)
      },
    },
    store: { all: async () => [...actions.values()], save: async (a) => void actions.set(a.id, a) },
  })
  // Nobody has to open it again after a while.
  setInterval(() => around.wallet.used(), 60_000)
  return around
}

/** What it read, for as long as this page is open. */
const client = new QueryClient({ defaultOptions: QUERY_DEFAULTS })

/** `own`: where somebody gets a wallet that's theirs. */
export const Guest = ({ value, own }: { value: Around; own: string }) => (
  <QueryClientProvider client={client}>
    <div className="gs" data-alone={alone || undefined}>
      {alone && (
        <InLanguage>
          <Ours own={own} />
        </InLanguage>
      )}
      <WalletApp value={value}>
        <Told />
        <Asks own={own} />
      </WalletApp>
    </div>
  </QueryClientProvider>
)
const alone = window.parent === window

function Asks({ own }: { own: string }) {
  const [no, setNo] = useState<() => void>()
  useEffect(() => {
    asked = (f) => setNo(() => f)
    return () => {
      asked = undefined
    }
  }, [])
  const close = () => {
    setNo(undefined)
    no?.()
  }
  return no ? <NotYours own={own} onClose={close} /> : null
}

/** Opened by itself, and not in a page of ours. */
const Ours = ({ own }: { own: string }) => (
  <p className="gs-ours">
    <span>{t`This wallet is ours, on Testnet`}</span>
    <a href={own}>{t`Get my own`}</a>
  </p>
)

/** Where a passkey's own window would come. */
function NotYours({ own, onClose }: { own: string; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => box.current?.showModal(), [])
  return (
    <dialog
      ref={box}
      className="gs-ask"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <h2>{t`This wallet is ours`}</h2>
      <p>{t`Only its owner’s passkey can approve this. In yours, that’s your face, finger or passcode.`}</p>
      <Button onClick={() => window.top?.location.assign(own)}>{t`Get my own wallet`}</Button>
      <Button quiet onClick={onClose}>{t`Keep looking`}</Button>
    </dialog>
  )
}

const Told = () => (useWallet().phase === 'open' ? <Follows /> : null)
/** Goes where the page around it says, and tells it when there's something to see. */
function Follows() {
  const { wallet } = useAroundWallet()
  const { id } = useSaved()
  const [, go] = useLocation()
  const here = !!useHome().data
  useEffect(() => {
    const heard = ({ source, origin, data }: MessageEvent<Show>) => {
      if (source !== window.parent || origin !== location.origin || !data) return
      if (data.theme) void wallet.prefer({ theme: data.theme })
      if (!data.at) return
      for (const write of [writeDraft, writeSwap, writeEarn]) write(id)
      if (data.send) writeDraft(id, data.send)
      if (data.swap) writeSwap(id, data.swap)
      if (data.earn) writeEarn(id, data.earn)
      go(data.at, { replace: true, state: null })
    }
    window.addEventListener('message', heard)
    return () => window.removeEventListener('message', heard)
  }, [wallet, id, go])
  useEffect(() => {
    if (here && window.parent !== window) window.parent.postMessage('stillmine-here', location.origin)
  }, [here])
  return null
}
