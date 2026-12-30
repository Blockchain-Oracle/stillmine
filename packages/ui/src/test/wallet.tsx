import type { Action, Job } from '@stillmine/core/flow'
import { nameOf } from '@stillmine/core/keys/derive'
import { PasskeyError, type Passkeys } from '@stillmine/core/keys/passkey'
import { sealingKey, signingKey } from '@stillmine/core/keys/sign'
import type { Home } from '@stillmine/core/read/home'
import type { OurServer } from '@stillmine/core/server'
import { createWallet, type Kept, type Saved } from '@stillmine/core/wallet'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { vi } from 'vitest'
import * as stellar from '../../../core/src/chain/stellar.ts'
import { paymentNetwork } from '../../../core/src/test/network.ts'
import { InLanguage } from '../language.tsx'
import { WalletProvider } from '../wallet/bindings.tsx'
import { writeDraft } from '../wallet/draft.ts'
import { writeEarn } from '../wallet/earn/draft.ts'
import { writeSwap } from '../wallet/swap/draft.ts'
import { CONTRACT, OWNER, TO } from './addresses.ts'

export const home = (): Home => ({
  address: OWNER,
  block: 100,
  opened: true,
  oldKey: false,
  things: 2,
  offered: '0',
  memo: false,
  coins: [{ id: 'native', code: 'XLM', amount: '100' }],
  prices: { native: { usd: 0.2, day: 0 } },
  history: { rows: [] },
})

export async function walletPage(initial: Action[] = []) {
  writeDraft(`testnet ${OWNER}`)
  writeEarn(`testnet ${OWNER}`)
  writeSwap(`testnet ${OWNER}`)
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  onlineManager.setOnline(true)
  const network = paymentNetwork(CONTRACT)
  vi.spyOn(stellar, 'connect').mockImplementation(network.connect)
  const lines: { onmessage?: (e: { data: string }) => void }[] = []
  vi.stubGlobal(
    'WebSocket',
    class {
      static OPEN = 1
      readyState = 0
      onmessage?: (e: { data: string }) => void
      constructor() {
        lines.push(this)
      }
      send() {}
      close() {}
    },
  )
  const keys = {
    signing: signingKey(new Uint8Array(32).fill(1)),
    sealing: sealingKey(new Uint8Array(32).fill(1)),
  }
  const saved: Saved = {
    network: 'testnet',
    owner: OWNER,
    guard: CONTRACT,
    key: nameOf(keys),
    passkey: 'test',
    name: 'Wallet',
  }
  let kept: Kept = { wallets: [saved], used: Date.now(), prefs: { currency: 'USD' } }
  let actions = initial
  let cancelled = false
  const passkeys: Passkeys = {
    available: async () => true,
    create: async () => ({ id: 'test', secret: new Uint8Array(32).fill(1) }),
    read: vi.fn(async () => {
      if (cancelled) throw new PasskeyError('cancelled')
      return { id: 'test', secret: new Uint8Array(32).fill(1) }
    }),
  }
  const handed: Job[] = []
  const server = {
    coins: async () => [],
    ready: async () => ({ testnet: true }),
    siteLogo: () => '',
    marketLogo: () => '',
    hand: async (job: Job) => {
      handed.push(job)
      return { type: 'taken' }
    },
    ask: async () => undefined,
    home: async () => home(),
  } as unknown as OurServer
  const wallet = createWallet({
    base: 'https://example.com',
    server,
    passkeys,
    keep: {
      read: async () => kept,
      write: async (value) => {
        kept = value
      },
    },
    store: {
      all: async () => actions,
      save: async (a) => {
        actions = [a, ...actions.filter((x) => x.id !== a.id)]
      },
    },
  })
  await wallet.start()
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: Infinity,
        gcTime: Infinity,
        refetchOnMount: false,
        refetchInterval: false,
      },
    },
  })
  client.setQueryData(['testnet', OWNER, 'home'], home())
  client.setQueryData(['testnet', TO, 'receiver'], { opened: true, memo: false, coins: [], oldKey: true })
  client.setQueryData(['listed'], [])
  const wrapper = ({ children }: { children: ReactNode }) => (
    <InLanguage>
      <QueryClientProvider client={client}>
        <WalletProvider value={{ wallet, server, site: true }}>{children}</WalletProvider>
      </QueryClientProvider>
    </InLanguage>
  )
  return {
    wallet,
    client,
    wrapper,
    saved,
    server,
    passkeys,
    handed,
    network,
    cancel: () => {
      cancelled = true
    },
    arrived: (id: string) => {
      network.state.paid = true
      lines[0]?.onmessage?.({
        data: JSON.stringify({
          type: 'action',
          id,
          network: 'testnet',
          owner: OWNER,
          report: { type: 'happened', block: 101 },
        }),
      })
    },
  }
}
