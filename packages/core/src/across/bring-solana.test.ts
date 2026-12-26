/** Asking a wallet on Solana for dollars: what it's shown, and when "Nothing was sent" is true. */
import assert from 'node:assert/strict'
import { afterEach, mock, test } from 'node:test'
import { Keypair } from '@stellar/stellar-sdk'
import { bytesOf } from '../address.ts'
import { BRIDGE } from '../config/index.ts'
import { SOLANA } from '../config/others.ts'
import { type Bringing, OtherError } from './bring.ts'
import { bringFromSolana, markOf } from './bring-solana.ts'
import { wayIn } from './circle.ts'
import { leftWith, paper, readPaper, unsigned, whose } from './from-solana.ts'
import { fromHex, fromLetters, inHex, inLetters } from './letters.ts'
import { hasKey, MONEY, WORDS } from './solana.ts'
import type { SolWallet } from './standard.ts'

const OWNER = 'GCSSSSENYB5B25I3SFRXRNFCSF3QR4WIT6WOX5HFWY5LKDXFM5SG2LQS'
const key = Keypair.fromRawEd25519Seed(new Uint8Array(32).fill(5))
const BY = inLetters(key.rawPublicKey())
const ID = 'ab'.repeat(16)
const NEWEST = inLetters(new Uint8Array(32).fill(9))
const say = { id: ID, owner: OWNER, guard: 'C1', from: 'solana', by: BY, units: '2000000' } as const

const { fetch } = globalThis
afterEach(() => {
  globalThis.fetch = fetch
})
/** An account on Solana that says dollars left, the way Circle's program writes it down. In `p`, what's wrong with it. */
interface Said {
  program?: string
  goes?: number
  sender?: string
  coin?: string
  lands?: string
  caller?: string
  end?: string
}
const written = (p: Said = {}) => {
  const n = (v: number | bigint, size: number) =>
    BigInt(v)
      .toString(16)
      .padStart(size * 2, '0')
  const none = '0'.repeat(64)
  const hex = (letters: string) => inHex(fromLetters(letters) as Uint8Array)
  const gives = inHex(bytesOf(BRIDGE.testnet.gives))
  const { program = MONEY, goes = 27, coin = SOLANA.testnet.usdc, lands = gives, caller = gives } = p
  const head = [n(1, 4), n(5, 4), n(goes, 4), none, hex(program), none, caller, n(1_000, 4), n(0, 4)]
  const body = [n(1, 4), hex(coin), lands, n(2_000_000, 32), hex(BY), n(260, 32), n(0, 32), n(0, 32)]
  const to = `${'0'.repeat(56)}${n(OWNER.length, 4)}${Buffer.from(OWNER).toString('hex')}${p.end ?? ''}`
  const words = [...head, ...body, to].join('')
  const long = Buffer.alloc(4)
  long.writeUInt32LE(words.length / 2)
  return Buffer.concat([Buffer.alloc(48), long, Buffer.from(words, 'hex')]).toString('base64')
}
interface Node {
  /** What handing one in is answered with. */
  takes?: () => unknown
  /** Whether it's in a block by now. */
  there?: () => boolean
  height?: () => number
  against?: unknown
  fuel?: number
  said?: Said
  /** Whether anything is at an address there. */
  used?: (address: string) => boolean
}
const handed: Uint8Array[] = []
function solana({
  takes = () => 'ok',
  there = () => handed.length > 0,
  height = () => 100,
  against = null,
  fuel = 1e9,
  said,
  used = () => true,
}: Node = {}) {
  handed.length = 0
  globalThis.fetch = (async (_, p) => {
    const { method, params } = JSON.parse(String(p?.body)) as { method: string; params: unknown[] }
    const accounts = (all: string[]) =>
      all.map((a) =>
        a === markOf(ID)
          ? there()
            ? { owner: WORDS, lamports: 1, executable: false, data: [written(said), 'base64'] }
            : null
          : used(a)
            ? { owner: '1'.repeat(32), lamports: fuel, executable: false, data: ['', 'base64'] }
            : null,
      )
    const says: Record<string, () => unknown> = {
      getMultipleAccounts: () => {
        // One that's behind says so. It never says how things were before.
        const { minContextSlot = 0 } = params[1] as { minContextSlot?: number }
        if (minContextSlot > height() + 1_000) throw new Error('Minimum context slot has not been reached')
        return { context: { slot: 0 }, value: accounts(params[0] as string[]) }
      },
      getLatestBlockhash: () => ({ value: { blockhash: NEWEST, lastValidBlockHeight: 200 } }),
      getEpochInfo: () => {
        const at = height()
        return { blockHeight: at, absoluteSlot: at + 1_000 }
      },
      simulateTransaction: () => ({ value: { err: against } }),
      sendTransaction: () => {
        const said = takes()
        handed.push(Uint8Array.from(Buffer.from(String(params[0]), 'base64')))
        return said
      },
    }
    try {
      return new Response(JSON.stringify({ result: says[method]?.() }))
    } catch (e) {
      if (e instanceof TypeError) throw e
      const { message, code = -32_002 } = e as Error & { code?: number }
      return new Response(JSON.stringify({ error: { code, message } }))
    }
  }) as typeof globalThis.fetch
}
/** Its owner says yes. */
const yes = async (_: string, whole: Uint8Array) => {
  const it = readPaper(whole)
  return it?.with(it.who.indexOf(BY), key.sign(it.words)) as Uint8Array
}
const asked: Uint8Array[] = []
function brings(
  p: Partial<Pick<SolWallet, 'sign' | 'awake'>> & {
    shows?: string[]
    ok?: boolean
    signal?: AbortSignal
  } = {},
) {
  asked.length = 0
  const steps: Bringing[] = []
  const said: string[] = []
  const wallet: SolWallet = {
    accounts: () => p.shows ?? [BY],
    ...(p.awake && { awake: p.awake }),
    sign: (by, whole) => {
      asked.push(whole)
      return (p.sign ?? yes)(by, whole)
    },
  }
  const end = bringFromSolana({
    ...{ network: 'testnet', wallet, say, way: { quick: true, most: 260n }, signal: p.signal },
    announce: async (a) => {
      said.push(a.id)
      return p.ok === false ? { ok: false, reason: { code: 'busy' } } : { ok: true }
    },
    on: (s) => void steps.push(s),
  })
  return { end, steps, said }
}
const why = (is: OtherError['why']) => (e: unknown) => e instanceof OtherError && e.why === is

test('one paper, both names on it, and the record it’s found by', async () => {
  solana()
  const { end, steps, said } = brings()
  const hash = await end
  assert.deepEqual([steps, said], [['moving', 'sending', 'signed'], [ID]])
  const it = readPaper(handed[0] as Uint8Array)
  assert.deepEqual(it?.who, [BY, markOf(ID)])
  for (const [i, who] of [key, undefined].entries()) {
    const other = who ?? Keypair.fromPublicKey(publicOf(markOf(ID)))
    assert.ok(other.verify(it?.words as Uint8Array, it?.name(i) as Uint8Array))
  }
  assert.equal(hash, inLetters(it?.name(0) as Uint8Array))
  // What its owner was shown had nobody's name on it yet: wallets warn about a paper that somebody signed before them.
  assert.ok(asked[0]?.slice(1, 129).every((b) => b === 0))
})
const publicOf = (mark: string) =>
  new Keypair({ type: 'ed25519', publicKey: fromLetters(mark) as Uint8Array }).publicKey()

test('the mark comes from the number alone, so our server knows it too', () => {
  assert.equal(markOf(ID), markOf(ID))
  assert.notEqual(markOf(ID), markOf('cd'.repeat(16)))
})
test('a no, whatever words that wallet has for it, and nothing was handed in', async () => {
  for (const no of [{ code: 4001 }, new Error('User rejected the request.'), new Error('Approval Denied')]) {
    solana()
    await assert.rejects(brings({ sign: () => Promise.reject(no) }).end, why('no'))
    assert.equal(handed.length, 0)
  }
  solana()
  await assert.rejects(brings({ sign: () => Promise.reject(new Error('Oops')) }).end, why('other'))
  assert.equal(handed.length, 0)
})
test('another address, a silent server, a full stop: it’s never asked', async () => {
  solana()
  await assert.rejects(brings({ shows: [] }).end, why('changed'))
  await assert.rejects(brings({ ok: false }).end, why('server'))
  const stop = new AbortController()
  stop.abort()
  await assert.rejects(brings({ signal: stop.signal }).end)
  assert.equal(asked.length, 0)
})
test('stopped while its question is open, a late yes moves nothing', async () => {
  solana()
  const stop = new AbortController()
  const { end } = brings({
    signal: stop.signal,
    sign: (by, whole) => {
      stop.abort()
      return yes(by, whole)
    },
  })
  await assert.rejects(end)
  assert.equal(handed.length, 0)
})
test('one that wouldn’t work is never shown, and too little SOL is said as that', async () => {
  solana({ against: { InstructionError: [2, { Custom: 1 }] }, fuel: 1_000_000 })
  await assert.rejects(brings().end, why('fuel'))
  solana({ against: { InstructionError: [2, { Custom: 1 }] } })
  await assert.rejects(brings().end, why('other'))
  assert.equal(asked.length, 0)
})
test('a yes that took too long isn’t taken any more, and that’s what it says', async () => {
  const no = () => {
    throw new Error('Transaction simulation failed: Blockhash not found')
  }
  solana({ takes: no, there: () => false, height: () => 201 })
  await assert.rejects(brings().end, why('late'))
  // Taken, but never in a block before its time was up.
  let now = 199
  solana({ there: () => false, height: () => now++ })
  await assert.rejects(brings().end, why('late'))
})
test('nobody answering isn’t a no: it’s looked for until it’s there', async () => {
  let n = 0
  solana({
    takes: () => {
      throw new TypeError('Nobody there')
    },
    there: () => ++n > 2,
  })
  assert.ok(await brings().end)
})
test('a node that’s busy or behind doesn’t throw away their yes', async () => {
  for (const [code, message] of [
    [429, 'Too many requests'],
    [-32_005, 'Node is behind by 120 slots'],
    [-32_002, 'Transaction simulation failed: Blockhash not found'],
  ] as const) {
    let n = 0
    const takes = () => {
      if (++n < 3) throw Object.assign(new Error(message), { code })
      return 'ok'
    }
    solana({ takes, there: () => n > 2 })
    assert.ok(await brings().end, message)
  }
})
test('a paper that’s no good is said at once, and it never left our hands', async () => {
  solana({
    there: () => false,
    takes: () => {
      throw new Error('Transaction simulation failed: Error processing Instruction 2')
    },
  })
  await assert.rejects(brings().end, why('other'))
})
test('their wallet wrote a newer paper: nobody says that nothing was sent', async () => {
  // It may put a newer block in it, and then we can't know when its time is up.
  const newer = async (_: string, whole: Uint8Array) => {
    const at = Buffer.from(whole).indexOf(Buffer.from(fromLetters(NEWEST) as Uint8Array))
    const next = whole.slice()
    next.set(new Uint8Array(32).fill(8), at)
    return yes(_, next)
  }
  mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  try {
    solana({ there: () => false, height: () => 999 })
    let end: unknown
    brings({ sign: newer }).end.catch((e) => {
      end = e
    })
    for (let i = 0; i < 400 && !end; i++) {
      for (let n = 0; n < 20; n++) await new Promise(setImmediate)
      mock.timers.tick(1_000)
    }
    assert.ok(why('unsure')(end), String(end))
  } finally {
    mock.timers.reset()
  }
})
test('its half minute only begins when their wallet is open', async () => {
  solana()
  const order: string[] = []
  const { fetch } = globalThis
  globalThis.fetch = (async (to, p) => {
    if (String(p?.body).includes('getLatestBlockhash')) order.push('written')
    return fetch(to, p)
  }) as typeof globalThis.fetch
  await brings({ awake: async () => void order.push('open') }).end
  assert.deepEqual(order, ['open', 'written'])
})
test('what a mark says is only believed the way we send it', async () => {
  const at = (said?: Said) => {
    solana({ there: () => true, said })
    return leftWith('testnet', markOf(ID))
  }
  assert.deepEqual(await at(), { by: BY, units: 2_000_000n, to: OWNER, quick: true })
  assert.equal(await leftWith('testnet', BY), undefined)
  // Anyone can have Circle carry words of their own, with somebody's address in them, and no dollars at all.
  const other = 'ee'.repeat(32)
  for (const bad of [
    ...[{ program: BY }, { program: WORDS }, { coin: BY }, { goes: 6 }],
    ...[{ lands: other }, { caller: other }, { caller: '0'.repeat(64) }, { end: '00' }],
  ])
    assert.equal(await at(bad), undefined, JSON.stringify(bad))
})
test('an address nobody has used yet is new, also when no key fits it', async () => {
  const both = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => new Uint8Array(32).fill(n))
  for (const key of [true, false]) {
    const one = inLetters(both.find((b) => hasKey(b) === key) as Uint8Array)
    solana({ used: () => false })
    assert.deepEqual(await whose('testnet', one), { is: 'new', opens: true }, one)
    solana({ used: (a) => a === one })
    assert.equal((await whose('testnet', one)).is, key ? 'person' : 'app', one)
  }
})
test('from Solana it costs nothing, and nobody has to be asked what it costs', async () => {
  globalThis.fetch = () => assert.fail('It was asked')
  assert.deepEqual(await wayIn('testnet', 'solana', 2_000_000n), { quick: false, fee: 0n, most: 0n })
})
test('a paper names every address once, and is small enough', () => {
  const words = paper('testnet', {
    ...{ by: BY, mark: markOf(ID), owner: OWNER, units: 2_000_000n, after: NEWEST },
    way: { quick: true, most: 260n },
  })
  const whole = unsigned(words)
  // The most there may be is 1,232 bytes. Some wallets add a line or two of their own.
  assert.ok(whole.length < 1_050, `${whole.length}`)
  assert.ok(inHex(words).includes(Buffer.from(OWNER).toString('hex')))
  assert.ok(inHex(words).includes(inHex(fromLetters(SOLANA.testnet.usdc) as Uint8Array)))
  assert.equal(readPaper(fromHex('00')), undefined)
  assert.throws(() =>
    paper('testnet', {
      by: OWNER,
      mark: BY,
      owner: OWNER,
      units: 1n,
      after: NEWEST,
      way: { quick: true, most: 0n },
    }),
  )
})
