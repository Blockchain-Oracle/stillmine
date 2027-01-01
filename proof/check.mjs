/**
 * Asks Stellar about every transaction in `testnet.json` again. Nothing to install, and none of our servers is asked:
 *
 *     node proof/check.mjs
 *     node proof/check.mjs mainnet      the same for Mainnet, with `mainnet.json`
 *     node proof/check.mjs G…           only who may sign for one address, of ours or your own, from Stellar's ledger
 *     node proof/check.mjs mainnet G…   the same on Mainnet
 *
 * The file only says what happened. Who said yes to it is worked out here, from the bytes on Stellar's record:
 *
 *   a quantum-safe yes     its ML-DSA-65 signature is checked on this computer, by Node's own cryptography
 *   an ordinary yes        the same for the address's own Ed25519 key
 *   agreed to earlier      it has no signature. Its fingerprint has to be one that an earlier transaction agreed to
 *   a one-time key         its signature has to be by a key that an earlier transaction let in
 *
 * Then every quantum-safe signature is held against something that differs in one bit, to see that the check can say
 * no. What moved, whose coins they were, what it cost and who paid that have to be what the file says. Every other
 * transaction that the README, the entry or the docs point to has to be there too. Of the address: that no ordinary key counts for anything on it. Of its guard: whose it is, and that the code it
 * runs is the one this repository builds. Node 24.8 or newer: an older one can't check ML-DSA, and then it doesn't
 * hold. `--write` puts what Stellar says moved into the file. `pnpm prove:life` does that once, at its end.
 */
import { createHash, createPublicKey, verify } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'

const real = process.argv[2] === 'mainnet'
const FILE = new URL(real ? 'mainnet.json' : 'testnet.json', import.meta.url)
const list = JSON.parse(readFileSync(FILE, 'utf8'))
const NETWORK = createHash('sha256')
  .update(real ? 'Public Global Stellar Network ; September 2015' : 'Test SDF Network ; September 2015')
  .digest()
const WALLETS = [list, list.other].filter((w) => w?.guard)
const GUARDS = WALLETS.map((w) => bytesOf(w.guard).toString('hex'))
const sha = (...bytes) => createHash('sha256').update(Buffer.concat(bytes)).digest()
const hexed = (text) => Buffer.from(text, 'hex')
/** `contracts/common/src/lib.rs`: what our key is for, so a yes for a payment can't be used for anything else. */
const PURPOSE = Buffer.from('stillmine/approve/v1')

/** What stands before a plain key so that Node takes it (RFC 9881 and RFC 8410). */
const PLAIN = {
  quantum: '308207b2300b0609608648016503040312038207a100',
  ordinary: '302a300506032b6570032100',
}
const nodeKey = (kind, bytes) =>
  createPublicKey({ key: Buffer.concat([hexed(PLAIN[kind]), bytes]), format: 'der', type: 'spki' })
const quantumSays = (message, key, signature) =>
  verify(null, message, { key: nodeKey('quantum', key), context: PURPOSE }, signature)
const ordinarySays = (message, address, signature) =>
  verify(null, message, nodeKey('ordinary', bytesOf(address)), signature)
/** The same bytes with one bit the other way round. */
const bent = (bytes) => Buffer.from(bytes.map((b, i) => (i ? b : b ^ 1)))
const canCheck = (() => {
  const [major, minor] = process.versions.node.split('.').map(Number)
  return major > 24 || (major === 24 && minor >= 8)
})()

/** A G…, C… or T… address as its 32 bytes. */
function bytesOf(address) {
  let bits = ''
  for (const c of address) bits += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')
  return Buffer.from(bits.match(/.{8}/g).map((b) => Number.parseInt(b, 2))).subarray(1, 33)
}

/** Reads Stellar's bytes (XDR), only as far as an approval needs. */
class Bytes {
  constructor(all, at = 0) {
    Object.assign(this, { all, at })
  }
  number() {
    this.at += 4
    return this.all.readUInt32BE(this.at - 4)
  }
  take(n) {
    this.at += n
    return this.all.subarray(this.at - n, this.at)
  }
  /** Any length, filled up to four. */
  any() {
    const n = this.number()
    const it = this.take(n)
    this.at += (4 - (n % 4)) % 4
    return it
  }
  address() {
    const kind = this.number()
    if (kind === 1 || kind === 4) return this.take(32)
    if (kind === 0 || kind === 3) this.at += 4
    if (kind === 2) this.at += 8
    return this.take(32)
  }
  /** One value: bytes and words come back, a map as an object, everything else is only stepped over. */
  value() {
    const kind = this.number()
    const wide = { 0: 4, 1: 0, 2: 8, 3: 4, 4: 4, 5: 8, 6: 8, 7: 8, 8: 8, 9: 16, 10: 16, 11: 32, 12: 32 }[kind]
    if (wide !== undefined) return void this.take(wide)
    if (kind <= 15) return this.any()
    if (kind === 18) return void this.address()
    if ((kind !== 16 && kind !== 17) || !this.number()) throw new Error('Not in an approval')
    const many = this.number()
    if (kind === 16) return Array.from({ length: many }, () => this.value())
    return Object.fromEntries(Array.from({ length: many }, () => [String(this.value()), this.value()]))
  }
  /** What's approved: a contract, what it's asked to do, and everything it may do inside. */
  call() {
    if (this.number() !== 0) throw new Error('Not in an approval')
    this.address()
    this.any()
    for (let n = this.number(); n; n--) this.value()
    for (let n = this.number(); n; n--) this.call()
  }
}

/** Every approval in a transaction that was signed with a quantum-safe key, and whether its signature is real. */
function quantumSafe(envelope) {
  const found = []
  // An approval that names its signer: 2, then a contract's address.
  const begins = hexed('0000000200000001')
  for (let at = envelope.indexOf(begins); at >= 0; at = envelope.indexOf(begins, at + 4)) {
    try {
      const r = new Bytes(envelope, at + 4)
      const guard = r.address()
      const once = r.take(12)
      const { key, signature } = r.value() ?? {}
      if (key?.length !== 1952 || signature?.length !== 3309) continue
      const from = r.at
      r.call()
      // CAP-71: the network, the number and its last block, who approves, and what.
      const what = [envelope.subarray(at + 4, at + 40), envelope.subarray(from, r.at)]
      const message = sha(hexed('0000000a'), NETWORK, once, ...what)
      found.push({
        guard: guard.toString('hex'),
        size: signature.length,
        real: canCheck && quantumSays(message, key, signature),
        bent: canCheck && quantumSays(bent(message), key, signature),
      })
    } catch {
      // Those bytes meant something else.
    }
  }
  return found
}

/** The transaction's own fingerprint, worked out from its bytes. One whose fee somebody else pays has another around it. */
function fingerprints(envelope, inner, outer) {
  const signed = (n) => 4 + 72 * n
  const plain = (bytes) => sha(NETWORK, hexed('00000002'), bytes).toString('hex')
  if (!outer) {
    const hash = plain(envelope.subarray(4, envelope.length - signed(inner)))
    return { hash, own: hash }
  }
  const end = envelope.length - signed(outer)
  const own = plain(envelope.subarray(52, end - 4 - signed(inner)))
  return { hash: sha(NETWORK, hexed('00000005'), envelope.subarray(4, end)).toString('hex'), own }
}

const ask = async (path) => {
  for (let left = 4; ; left--) {
    const r = await fetch(`${list.horizon}${path}`).catch(() => undefined)
    if (r?.ok) return r.json()
    if (!left || r?.status === 404) throw new Error(r ? `Stellar says ${r.status}` : 'Stellar didn’t answer')
    await new Promise((next) => setTimeout(next, 1_500))
  }
}
const short = (hash) => `${hash.slice(0, 8)}…`

/** The coins by who makes them. Blend's pool and Noether each have a dollar of their own on Testnet, not Circle's. */
const COINS = {
  'USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5': 'USDC',
  'USDC:GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56': 'Blend USDC',
  'USDC:GCKIUOTK3NWD33ONH7TQERCSLECXLWQMA377HSJR4E2MV7KPQFAQLOLN': 'Noether USDC',
  'BTC:GA65UXERDWVYNWEBE7JN3HC5FAY3BXHXRDLBOLOAEQ3VTG6UPGIK3VWM': 'BTC',
  'USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN': 'USDC',
  'EURC:GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2': 'EURC',
}
/** What came to an address, less what left it. Stellar's own numbers, coin by coin, without the network's fee. */
function moved(steps, whose) {
  const sum = {}
  for (const e of steps.flatMap((s) => s.effects)) {
    if (e.account !== whose || !/^account_(credited|debited)$/.test(e.type)) continue
    const id = `${e.asset_code}:${e.asset_issuer}`
    const coin = e.asset_type === 'native' ? 'XLM' : (COINS[id] ?? id)
    const units = BigInt(e.amount.replace('.', ''))
    sum[coin] = (sum[coin] ?? 0n) + (e.type === 'account_credited' ? units : -units)
  }
  return Object.fromEntries(
    Object.entries(sum)
      .filter(([, n]) => n)
      .map(([coin, n]) => [coin, `${n < 0n ? '−' : '+'}${inWhole(n < 0n ? -n : n)}`]),
  )
}
/** Stellar's smallest units, seven places, as a person writes the amount. */
function inWhole(units) {
  const digits = `${units}`.padStart(8, '0')
  return `${digits.slice(0, -7)}.${digits.slice(-7)}`.replace(/\.?0+$/, '')
}

/** What Stellar has of one transaction, and nothing yet about who said yes to it. */
async function read(hash) {
  const [did, changed] = await Promise.all([
    ask(`/transactions/${hash}/operations?limit=100&join=transactions`),
    ask(`/transactions/${hash}/effects?limit=200`),
  ])
  const operations = did._embedded.records
  const t = operations[0].transaction
  const envelope = Buffer.from(t.envelope_xdr, 'base64')
  const signatures = (t.inner_transaction ?? t).signatures
  const outer = t.fee_bump_transaction?.signatures.length ?? 0
  const [, second] = operations[0].parameters ?? []
  const say = second?.type === 'Sym' ? second.value : undefined
  return {
    ...{ hash, operations, signatures, at: t.created_at, block: t.ledger, good: t.successful },
    ...{ source: t.source_account, approvals: quantumSafe(envelope), effects: changed._embedded.records },
    fee: { units: BigInt(t.fee_charged), by: t.fee_account },
    ...fingerprints(envelope, signatures.length, outer),
    asked: hash,
    // A contract's function, or the kinds of steps in it.
    does: say
      ? Buffer.from(say, 'base64').subarray(8).toString().replaceAll('\0', '')
      : [...new Set(operations.map((o) => o.type))].join(', '),
  }
}

/** Who said yes, from the bytes alone. `agreed` and `let in` were filled by the transactions before this one. */
const agreed = new Map()
const letIn = new Map()
function whoseYes(t) {
  const wrong = []
  if (!t.good) wrong.push('it failed')
  if (t.hash !== t.asked) wrong.push('its bytes have another fingerprint')
  const signed = t.signatures.map((s) => Buffer.from(s, 'base64'))
  const by = (address) => signed.some((s) => ordinarySays(hexed(t.own), address, s))
  const ours = WALLETS.some((w) => w.address === t.source)
  let yes = { by: 'someone', says: 'somebody else' }
  if (t.approvals.length) {
    if (t.approvals.some((a) => !GUARDS.includes(a.guard))) wrong.push('signed for somebody else’s guard')
    if (canCheck && t.approvals.some((a) => !a.real)) wrong.push('its signature isn’t real')
    const size = t.approvals[0].size.toLocaleString('en')
    yes = { by: 'ml-dsa-65', says: `ML-DSA-65, ${size} bytes${canCheck ? ', checked' : ', NOT checked'}` }
  } else if (!signed.length) {
    const before = agreed.get(t.own)
    if (!before) wrong.push('nobody signed it or agreed to it')
    yes = { by: 'ahead', says: `agreed to in ${short(before ?? '')}` }
  } else if (by(t.source)) {
    if (ours) yes = { by: 'ordinary', says: 'its ordinary key, checked' }
  } else {
    const [key, before] = [...letIn].find(([address]) => by(address)) ?? []
    if (!key) wrong.push('signed by a key nobody let in')
    yes = { by: 'one-time', says: `a one-time key, let in by ${short(before ?? '')}` }
  }
  for (const o of t.operations)
    if (o.signer_key && o.signer_weight) {
      if (o.signer_key.startsWith('T')) agreed.set(bytesOf(o.signer_key).toString('hex'), t.hash)
      else letIn.set(o.signer_key, t.hash)
    }
  return { ...yes, wrong }
}

const one = process.argv[real ? 3 : 2]
if (/^G[A-Z2-7]{55}$/.test(one ?? '')) {
  const a = await signersOf(one)
  const says = {
    'its own key': `counts for ${a.first}`,
    'other ordinary keys': `count for ${a.ordinary - a.first}`,
    'agreed to ahead': `${a.agreed.length} exact transactions, counting ${a.agreed.sort().join(', ') || 'nothing'}`,
    'it takes': `${a.medium} to pay, ${a.high} to change who may sign`,
  }
  console.log(`${one}, from Stellar’s ledger`)
  for (const [what, is] of Object.entries(says)) console.log(`  ${what.padEnd(21)}${is}`)
  process.exit(0)
}

const hashes = list.rows.flatMap((r) => r.steps ?? [r.hash])
const records = new Map()
for (let i = 0; i < hashes.length; i += 8)
  await Promise.all(
    hashes
      .slice(i, i + 8)
      .map(async (h) => records.set(h, await read(h).catch((e) => ({ hash: h, lost: e.message })))),
  )

let right = 0
const seen = []
for (const row of list.rows) {
  const steps = (row.steps ?? [row.hash]).map((h) => records.get(h))
  const whole = steps.every((s) => !s.lost)
  const found = whole ? moved(steps, row.of ?? list.address) : {}
  if (process.argv.includes('--write')) row.moved = found
  for (const t of steps) {
    const { says, by, wrong } = t.lost ? { wrong: [t.lost] } : whoseYes(t)
    const main = t.hash === row.hash
    if (main && whole) {
      if (by !== (row.by ?? 'someone')) wrong.push(`the file says it was ${row.by}`)
      if (t.at !== row.at) wrong.push(`it was at ${t.at}`)
      if (JSON.stringify(found) !== JSON.stringify(row.moved ?? {}))
        wrong.push(`it moved ${JSON.stringify(found)}`)
    }
    if (!wrong.length) right++
    seen.push(...(t.approvals ?? []))
    const sums = main ? Object.entries(found).map(([code, n]) => `${n} ${code}`) : []
    const what = [t.does, ...sums].join('  ')
    console.log(
      `${wrong.length ? '✗' : '✓'} ${(t.at ?? '').slice(11, 19)}  ${(main ? row.feature : '').padEnd(20)} ${short(t.hash)}  ${what.padEnd(42)}  ${wrong.join(', ') || says}`,
    )
  }
}

/** What Stellar charged for all of it, and how many of them our own server paid for. */
const paid = [...records.values()].flatMap((r) => (r.fee ? [r.fee] : []))
const server = records.get(list.rows.find((r) => r.by === 'ml-dsa-65')?.hash)?.fee?.by
const fees = {
  ...{ by: server, transactions: paid.filter((f) => f.by === server).length },
  all: inWhole(paid.reduce((all, f) => all + f.units, 0n)),
}
if (process.argv.includes('--write')) {
  list.fees = fees
  writeFileSync(FILE, `${JSON.stringify(list, null, 2)}\n`)
}

/** Every other transaction that a page of ours points to: the README, the entry and the docs. */
const ROOT = new URL('../', import.meta.url)
const pages = ['README.md', '.github/submission', 'apps/docs/content'].flatMap((path) => {
  const at = new URL(path, ROOT)
  if (!existsSync(at)) return []
  if (path.endsWith('.md')) return [at]
  const files = readdirSync(at, { recursive: true }).filter((f) => /\.mdx?$/.test(f))
  return files.map((f) => new URL(`${path}/${f}`, ROOT))
})
const linked = new Set(
  pages.flatMap((page) =>
    [
      ...readFileSync(page, 'utf8').matchAll(
        real ? /public\/tx\/([0-9a-f]{64})/g : /testnet\/tx\/([0-9a-f]{64})/g,
      ),
    ].map(([, hash]) => hash),
  ),
)
const others = [...linked].filter((hash) => !records.has(hash))
const alsoThere = await Promise.all(
  others.map((hash) =>
    ask(`/transactions/${hash}`).then(
      (t) => t.successful,
      () => false,
    ),
  ),
)

/** One entry of Stellar's ledger, asked of a node. */
async function entryAt(key) {
  const r = await fetch(list.rpc, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      ...{ jsonrpc: '2.0', id: 1, method: 'getLedgerEntries' },
      params: { keys: [key.toString('base64')] },
    }),
  })
  return Buffer.from((await r.json()).result.entries[0].xdr, 'base64')
}
const entryOf = (contract) =>
  entryAt(Buffer.concat([hexed('0000000600000001'), bytesOf(contract), hexed('0000001400000001')]))

/**
 * Who may sign for an address, read from the ledger's own bytes: its first key's weight, all ordinary keys together, the
 * transactions it agreed to ahead, and what it takes to pay and to change any of that.
 */
async function signersOf(address) {
  const entry = await entryAt(Buffer.concat([hexed('0000000000000000'), bytesOf(address)]))
  // Its kind, its address, its XLM, the number of its last transaction, and how many things it has.
  let left = entry.subarray(4 + 36 + 8 + 8 + 4)
  const take = (bytes) => {
    const some = left.subarray(0, bytes)
    left = left.subarray(bytes)
    return some
  }
  const number = () => take(4).readUInt32BE()
  const text = () => take(Math.ceil(number() / 4) * 4)
  // Where its inflation goes, if anywhere, then its flags and its home page.
  if (number()) take(36)
  number()
  text()
  const [first, , medium, high] = take(4)
  let ordinary = first
  const agreed = []
  const added = number()
  for (let i = 0; i < added; i++) {
    const kind = number()
    take(32)
    // An ordinary key is kind 0, and kind 3 is one with a text of its own.
    if (kind === 3) text()
    const weight = number()
    if (kind === 0 || kind === 3) ordinary += weight
    if (kind === 1) agreed.push(weight)
  }
  return { first, ordinary, medium, high, agreed }
}
/** The 32 bytes right after something. */
const behind = (entry, begins) => {
  const at = entry.indexOf(begins)
  return at < 0 ? '' : entry.subarray(at + begins.length, at + begins.length + 32).toString('hex')
}
const codeIn = (entry) => behind(entry, hexed('0000001300000000'))
/** The guard's own slot for it: the word “Owner”, and then an ordinary address. */
const OWNER = Buffer.concat([
  hexed('0000000f00000005'),
  Buffer.from('Owner\0\0\0'),
  hexed('000000120000000000000000'),
])

/** What crossed to the other network or came from there, asked of that network. `undefined`: it didn't answer. */
const crossed = list.rows.map((r) => r.there).filter(Boolean)
const landed = async (hash) => {
  const body = { jsonrpc: '2.0', id: 1, method: 'eth_getTransactionReceipt', params: [hash] }
  const headers = { 'content-type': 'application/json' }
  const r = await fetch('https://rpc.testnet.arc.io', { method: 'POST', headers, body: JSON.stringify(body) })
  return (await r.json()).result?.status === '0x1'
}

const nothing = Buffer.alloc(0)
const [arc, account, guard, factory, rounds] = await Promise.all([
  Promise.all(crossed.map(landed)).catch(() => undefined),
  signersOf(list.address),
  entryOf(list.guard).catch(() => nothing),
  entryOf(list.factory).catch(() => nothing),
  entryOf(list.rounds).catch(() => nothing),
])
/** The fingerprints this repository works with. GitHub builds the contracts and holds them against these. */
const ours = readFileSync(new URL('../packages/core/src/config/index.ts', import.meta.url), 'utf8')
/** Each contract against its own line there, so one can't pass for the other. */
const named = (name) => ours.match(new RegExp(`${name}[^=]*=[^']*'([0-9a-f]{64})'`))?.[1]
const its = behind(guard, OWNER) === bytesOf(list.address).toString('hex')
const [genuine, fooled] = ['real', 'bent'].map((is) => seen.filter((a) => a[is]).length)
const codes = [codeIn(guard), codeIn(factory), codeIn(rounds)]

const all = [
  [
    'transactions',
    `${right} of ${hashes.length} are on Stellar’s record, succeeded, and were approved as it says`,
    right === hashes.length,
  ],
  [
    'quantum-safe signatures',
    canCheck ? `${genuine} of ${seen.length} are real` : `${seen.length}. Checking them takes Node 24.8`,
    canCheck && seen.length > 0 && genuine === seen.length,
  ],
  ['with one bit changed', canCheck ? `${fooled} of ${seen.length} are` : 'the same', canCheck && !fooled],
  ...(crossed.length
    ? [
        [
          'on Arc',
          arc
            ? `${arc.filter(Boolean).length} of ${arc.length} succeeded there too`
            : 'no answer from Arc’s node',
          arc?.every(Boolean),
        ],
      ]
    : []),
  [
    'the fees',
    `${fees.all} XLM for all ${hashes.length}. Our server paid for ${fees.transactions} of them`,
    JSON.stringify(fees) === JSON.stringify(list.fees),
  ],
  [
    'linked elsewhere',
    `${alsoThere.filter(Boolean).length} of ${others.length} more that our pages point to succeeded too`,
    alsoThere.every(Boolean),
  ],
  ['ordinary keys', `${account.ordinary} of the ${account.medium} it takes to pay`, !account.ordinary],
  ['its guard', its ? `${list.guard}, and it belongs to this address` : 'belongs to somebody else', its],
  ['the guard runs', codes[0] || 'no answer from Stellar’s node', codes[0] === named('GUARD_CODES')],
  ['the factory runs', codes[1] || 'no answer from Stellar’s node', codes[1] === named('FACTORY_CODE')],
  ['Up or Down runs', codes[2] || 'no answer from Stellar’s node', codes[2] === named('ROUNDS_CODE')],
]
console.log(`\n${list.address}`)
for (const [what, says, good] of all)
  console.log(`${good ? '✓' : good === undefined ? '–' : '✗'} ${what.padEnd(25)}${says}`)
// Arc is somebody else's network. When it says nothing, that's no answer about Stellar.
const good = all.every(([, , holds]) => holds ?? true)
console.log(
  good ? '\nEverything holds.' : canCheck ? '\nSomething does not hold.' : '\nNot everything was checked.',
)
process.exit(good ? 0 : canCheck ? 1 : 2)
