/**
 * Asks Stellar about every transaction in `testnet.json` again. Nothing to install, and none of our servers is asked:
 *
 *     node proof/check.mjs
 *
 * Of each transaction: that Stellar has it, that it succeeded and when, and who said yes to it. A quantum-safe yes is
 * checked here, on this computer, by Node's own cryptography and from the bytes on Stellar's record. Then the same check
 * is given a payment that was changed by one bit, to see that it can say no. Of the address: that no ordinary key counts
 * for anything on it. Of its guard: that the code it runs is the code in `contracts/guard`.
 * Node 24.8 or newer. An older one checks everything but the signatures, and says so.
 */
import { createHash, createPublicKey, verify } from 'node:crypto'
import { readFileSync } from 'node:fs'

const list = JSON.parse(readFileSync(new URL('testnet.json', import.meta.url), 'utf8'))
const NETWORK = createHash('sha256').update('Test SDF Network ; September 2015').digest()
const GUARDS = [list.guard, list.other.guard].map((g) => bytesOf(g).toString('hex'))
const sha = (bytes) => createHash('sha256').update(bytes).digest()
/** `contracts/common/src/lib.rs`: what our key is for, so a yes for a payment can't be used for anything else. */
const PURPOSE = Buffer.from('stillmine/approve/v1')

/** What stands before a plain ML-DSA-65 key so that Node takes it (RFC 9881). */
const PLAIN = Buffer.from('308207b2300b0609608648016503040312038207a100', 'hex')
function holds(message, key, signature) {
  const k = createPublicKey({ key: Buffer.concat([PLAIN, key]), format: 'der', type: 'spki' })
  return verify(null, message, { key: k, context: PURPOSE }, signature)
}
/** The same bytes with one bit the other way round. */
const bent = (bytes) => Buffer.from(bytes.map((b, i) => (i ? b : b ^ 1)))
const canCheck = (() => {
  const [major, minor] = process.versions.node.split('.').map(Number)
  return major > 24 || (major === 24 && minor >= 8)
})()

/** A G… or C… address as its 32 bytes. */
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
  const begins = Buffer.from('0000000200000001', 'hex')
  for (let at = envelope.indexOf(begins); at >= 0; at = envelope.indexOf(begins, at + 4)) {
    try {
      const r = new Bytes(envelope, at + 4)
      const guard = r.address()
      const once = r.take(12)
      const { key, signature } = r.value() ?? {}
      if (key?.length !== 1952 || signature?.length !== 3309) continue
      const from = r.at
      r.call()
      const call = envelope.subarray(from, r.at)
      // CAP-71: the network, the number and its last block, who approves, and what.
      const signed = [Buffer.from([0, 0, 0, 10]), NETWORK, once, envelope.subarray(at + 4, at + 40), call]
      const message = sha(Buffer.concat(signed))
      found.push({
        guard: guard.toString('hex'),
        size: signature.length,
        real: canCheck ? holds(message, key, signature) : undefined,
        bent: canCheck ? holds(bent(message), key, signature) : undefined,
      })
    } catch {
      // Those bytes meant something else.
    }
  }
  return found
}

const ask = async (path) => {
  for (let left = 4; ; left--) {
    const r = await fetch(`${list.horizon}${path}`).catch(() => undefined)
    if (r?.ok) return r.json()
    if (!left || r?.status === 404) throw new Error(r ? `Stellar says ${r.status}` : 'Stellar didn’t answer')
    await new Promise((next) => setTimeout(next, 1_500))
  }
}

async function look(row) {
  try {
    const t = await ask(`/transactions/${row.hash}`)
    const approvals = quantumSafe(Buffer.from(t.envelope_xdr, 'base64'))
    const wrong = [
      !t.successful && 'it failed',
      t.created_at !== row.at && `it was at ${t.created_at}`,
      row.by === 'ml-dsa-65' && !approvals.length && 'no quantum-safe signature in it',
      approvals.some((a) => a.real === false) && 'its signature isn’t real',
      approvals.some((a) => !GUARDS.includes(a.guard)) && 'signed for somebody else’s guard',
      ...(await Promise.all(
        (row.also ?? []).map(async (h) => !(await ask(`/transactions/${h}`)).successful && `${h} failed`),
      )),
    ].filter(Boolean)
    return { row, approvals, wrong, whose: t.source_account }
  } catch (e) {
    return { row, approvals: [], wrong: [e.message] }
  }
}

const seen = []
for (let i = 0; i < list.rows.length; i += 6)
  seen.push(...(await Promise.all(list.rows.slice(i, i + 6).map(look))))
const says = {
  ordinary: 'its ordinary key',
  ahead: 'signed ahead of time',
  visit: 'a key for one visit',
  someone: 'somebody else',
}
for (const { row, approvals, wrong } of seen) {
  const yes = approvals.length
    ? `ML-DSA-65, ${approvals[0].size.toLocaleString('en')} bytes${approvals[0].real ? ', signature checked' : ''}`
    : (says[row.by] ?? row.by)
  console.log(
    `${wrong.length ? '✗' : '✓'} ${row.at.slice(11, 19)}  ${row.feature.padEnd(20)} ${row.hash.slice(0, 8)}…  ${wrong.join(', ') || yes}`,
  )
}

/** Which code a contract runs, asked of a Stellar node: the fingerprint of it, in hex. */
async function codeOf(contract) {
  const key = Buffer.concat([
    Buffer.from('0000000600000001', 'hex'),
    bytesOf(contract),
    Buffer.from('0000001400000001', 'hex'),
  ])
  const r = await fetch(list.rpc, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'getLedgerEntries',
      params: { keys: [key.toString('base64')] },
    }),
  })
  const entry = Buffer.from((await r.json()).result.entries[0].xdr, 'base64')
  const at = entry.indexOf(Buffer.from('0000001300000000', 'hex')) + 8
  return entry.subarray(at, at + 32).toString('hex')
}

const { signers, thresholds } = await ask(`/accounts/${list.address}`)
const ordinary = signers.filter((s) => s.type === 'ed25519_public_key').reduce((all, s) => all + s.weight, 0)
const approvals = seen.flatMap((s) => s.approvals)
const [real, fooled] = ['real', 'bent'].map((is) => approvals.filter((a) => a[is]).length)
const right = seen.filter((s) => !s.wrong.length).length
const code = await codeOf(list.guard).catch(() => '')
const lines = [
  ['transactions', `${right} of ${seen.length} are on Stellar’s record and succeeded`],
  [
    'quantum-safe signatures',
    canCheck
      ? `${real} of ${approvals.length} are real`
      : `${approvals.length}. Checking them takes Node 24.8`,
  ],
  ...(canCheck ? [['with one bit changed', `${fooled} of ${approvals.length} are`]] : []),
  ['ordinary keys', `${ordinary} of the ${thresholds.med_threshold} it takes to pay`],
  [
    'the guard runs',
    code === list.code ? `${code}, the code in contracts/guard` : code || 'no answer from Stellar’s node',
  ],
]
console.log(`\n${list.address}\n${lines.map(([what, says]) => `  ${what.padEnd(25)}${says}`).join('\n')}`)
const good =
  right === seen.length &&
  !ordinary &&
  code === list.code &&
  !fooled &&
  (!canCheck || real === approvals.length)
console.log(good ? '\nEverything holds.' : '\nSomething does not hold.')
process.exit(good ? 0 : 1)
