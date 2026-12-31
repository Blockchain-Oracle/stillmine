import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Account, Keypair, MuxedAccount, StrKey } from '@stellar/stellar-sdk'
import { NETWORKS } from '../config/index.ts'
import type { Row } from '../read/rows.ts'
import { compared, looksLike, recentPeople } from './index.ts'
import { type Ask, holdsKey, holdsMoney, readLink, readTake } from './links.ts'
import { reallyBy, toLink, toPage, toTake } from './make-link.ts'
import { lookUp, tomlValue } from './names.ts'

const a = Keypair.random().publicKey()
const issuer = Keypair.random().publicKey()
const ask = (text: string) => {
  const l = readLink(text)
  return l?.kind === 'ask' ? l.ask : l
}

test('a code we make says the same when it’s read', () => {
  const full: Ask = {
    ...{ to: a, coin: `USDC:${issuer}`, amount: '12.5', network: 'testnet', note: 'Rent & food, 50%' },
    memo: { kind: 'text', value: 'Ada’s 42' },
  }
  assert.deepEqual(ask(toLink(full)), full)
  assert.deepEqual(ask(toPage('https://example.com', full)), full)
  const hash: Ask = {
    to: a,
    coin: 'native',
    network: 'mainnet',
    memo: { kind: 'hash', value: 'ab'.repeat(32) },
  }
  assert.deepEqual(ask(toLink(hash)), hash)
  assert.deepEqual(ask(`  ${a} `), { to: a })
})

test('a money link carries its key after the #, and says when it’s Testnet money', () => {
  const key = Uint8Array.from({ length: 32 }, (_, i) => 255 - i)
  for (const network of ['mainnet', 'testnet'] as const) {
    const page = toTake('https://example.com', { network, key })
    const [before = '', after = ''] = page.split('#')
    assert.equal(before, 'https://example.com/app')
    assert.match(after, network === 'testnet' ? /^take=test\.[\w-]{43}$/ : /^take=[\w-]{43}$/)
    assert.deepEqual(readLink(page), { kind: 'take', text: after, network })
    assert.deepEqual(readTake(after), { network, key })
    // A messenger that cuts a long link short mustn't turn it into another address.
    assert.deepEqual(readLink(page.slice(0, -1)), { kind: 'no', why: 'cut' })
    // The whole message it came in, pasted at once.
    for (const words of [`${page}.`, `Dinner money: ${page}. Take it soon!`, `${page}\nTake it soon`])
      assert.deepEqual(readLink(words), { kind: 'take', text: after, network }, words)
    assert.deepEqual(readLink(`Here: ${page.slice(0, -1)} bye`), { kind: 'no', why: 'cut' })
    assert.ok(holdsMoney(`Here: ${page.slice(0, -9)}`))
  }
})

test('no network named means the real one', () => {
  assert.equal((ask(`web+stellar:pay?destination=${a}`) as Ask).network, 'mainnet')
})

test('what a link may not do', () => {
  const pay = `web+stellar:pay?destination=${a}`
  const many = new MuxedAccount(new Account(a, '0'), '7').accountId()
  const why = (t: string) => {
    const l = readLink(t)
    return l?.kind === 'no' ? l.why : l?.kind
  }
  assert.equal(why('web+stellar:tx?xdr=AAAA'), 'transaction')
  assert.equal(why(`${pay}&callback=url%3Ahttps%3A%2F%2Fx.com`), 'sends-back')
  assert.equal(why(`${pay}&network_passphrase=Other`), 'network')
  assert.equal(why(`${pay}&destination=${issuer}`), 'broken')
  assert.equal(why(`${pay}&amount=-5`), 'broken')
  assert.equal(why(`${pay}&amount=0`), 'broken')
  assert.equal(why(`${pay}&asset_code=USDC`), 'broken')
  assert.equal(why(`${pay}&memo=x&memo_type=MEMO_RETURN`), 'broken')
  assert.equal(why(`${pay}&memo=twelve&memo_type=MEMO_ID`), 'broken')
  assert.equal(why(`web+stellar:pay?destination=${many}&memo=5&memo_type=MEMO_ID`), 'broken')
  assert.equal(why(`${pay}&origin_domain=example.com`), 'broken')
  assert.equal(why(`${pay}&msg=%E0%A4%A`), 'broken')
  assert.equal(readLink('hello'), undefined)
  assert.equal(readLink('https://example.com/#/pricing'), undefined)
})

test('a signed link is checked with the key on that site', async () => {
  const key = Keypair.random()
  const text = `web+stellar:pay?destination=${a}&origin_domain=shop.example.com`
  const payload = Buffer.concat([
    Buffer.alloc(35),
    Buffer.from([4]),
    Buffer.from(`stellar.sep.7 - URI Scheme${text}`),
  ])
  const whole = `${text}&signature=${encodeURIComponent(Buffer.from(key.sign(payload)).toString('base64'))}`
  const l = readLink(whole)
  assert.ok(l?.kind === 'ask' && l.signed)
  const site = (k: string) => async (url: string) => {
    assert.equal(url, 'https://shop.example.com/.well-known/stellar.toml')
    return `URI_REQUEST_SIGNING_KEY="${k}"`
  }
  assert.equal(await reallyBy(l.signed, site(key.publicKey())), true)
  assert.equal(await reallyBy(l.signed, site(issuer)), false)
  const changed = readLink(whole.replace(a, issuer))
  assert.ok(changed?.kind === 'ask' && changed.signed)
  assert.equal(await reallyBy(changed.signed, site(key.publicKey())), false)
  assert.equal(ask(`${whole}&amount=5`) && readLink(`${whole}&amount=5`)?.kind, 'no')
})

test('a name is looked up on its own site', async () => {
  const pages: Record<string, string> = {
    'https://example.com/.well-known/stellar.toml': `# hi\nFEDERATION_SERVER = "https://api.example.com/fed?x=1"\n[[CURRENCIES]]\nFEDERATION_SERVER="https://evil.com"`,
    'https://api.example.com/fed?x=1&q=ada%2B1*Example.com&type=name': JSON.stringify({
      ...{ account_id: a, memo_type: 'id', memo: 42 },
    }),
  }
  const outside = async (u: string) => pages[u] ?? assert.fail(u)
  assert.deepEqual(await lookUp('ada+1*Example.com', outside), {
    address: a,
    memo: { kind: 'id', value: '42' },
  })
  await assert.rejects(lookUp('ada*nowhere', outside))
  assert.equal(tomlValue('[A]\nX="1"', 'X'), undefined)
})

test('an address made to look like one you know', () => {
  const twin = `${a.slice(0, 5)}${'A'.repeat(46)}${a.slice(-5)}`
  assert.equal(looksLike(twin, [issuer, a]), a)
  assert.equal(looksLike(a, [twin, a]), undefined)
  assert.equal(looksLike(issuer, [a]), undefined)
  const c = compared(a, twin)
  assert.deepEqual([c[0]?.same, c[5]?.same, c.at(-1)?.same], [true, false, true])
})

test('an M… address made to look like one you know, by picking its number', () => {
  const many = (key: Uint8Array, id: number) => {
    const all = Buffer.concat([key, Buffer.alloc(8)])
    all.writeUInt32BE(id, 36)
    return StrKey.encodeMed25519PublicKey(all)
  }
  const mine = StrKey.decodeEd25519PublicKey(a)
  const thief = Buffer.concat([mine.subarray(0, 3), Buffer.alloc(29, 7)])
  const known = many(mine, 42)
  let id = 0
  while (many(thief, id).slice(-3) !== known.slice(-3)) id++
  assert.equal(looksLike(many(thief, id), [known]), known)
  // Another number at the same account is another customer of the same exchange.
  assert.equal(looksLike(many(mine, 43), [known]), undefined)
})

test('recent people are the ones paid, newest first, once each', () => {
  const row = (kind: Row['kind'], who: string, at: number, more = {}): Row => ({
    ...{ id: String(at), hash: String(at), kind, who, at },
    ...more,
  })
  const rows = [
    row('received', 'THIEF', 9),
    row('sent', 'B', 8, { memo: { kind: 'id', value: '7' } }),
    row('sent', 'HELPER', 7, { halfway: { address: 'X', number: '1' } }),
    row('sent', 'C', 6),
    row('sent', 'B', 5),
    row('sent', 'ME', 4),
    // What a stranger's own collection says about them, and a payment of nothing.
    row('sent', 'FAKE', 3, { item: { collection: 'C', id: '1', number: '1' } }),
    row('sent', 'FAKE', 2, { amount: '0.0000000' }),
  ]
  assert.deepEqual(recentPeople(rows, 'ME'), [
    { address: 'B', at: 8, memo: { kind: 'id', value: '7' } },
    { address: 'C', at: 6 },
  ])
  assert.ok(NETWORKS.testnet)
})

test('somebody’s words or key are known by their look, and nobody’s address or name is', () => {
  const words = 'abandon ability able about above absent'
  const key = `S${'ABCDEFGH234567'.repeat(4)}`.slice(0, 56)
  for (const t of [words, words.replaceAll(' ', '\n'), 'a, b, c, d', key, `my key: ${key}`, key.slice(0, 20)])
    assert.ok(holdsKey(t), t)
  for (const t of [`0x${'a1'.repeat(32)}`, 'b2'.repeat(32), '5'.repeat(88)]) assert.ok(holdsKey(t), t)
  const small = Keypair.random().secret().toLowerCase()
  for (const t of [small, small.slice(0, 40), `my key: ${small}`]) assert.ok(holdsKey(t), t)
  const fine = [
    ...['stefaniebernhardt', 'somebodywithaverylongname'],
    ...['', 'ana', 'ana*example.com', `${'a'.repeat(80)}*example.com`, 'S', 'SAM', 'Ana Maria Silva'],
    ...[
      'GAE5SVIZGUSX4FTPKDZBMFAIOPCBZHM6QUHVFZVXKXXXXXXXXXXX54DB',
      `M${'A'.repeat(68)}`,
      `C${'B'.repeat(55)}`,
    ],
    ...['0x52908400098527886E0F7030069857D2E4169EE7', 'So11111111111111111111111111111111111111112'],
    ...['SysvarC1ock11111111111111111111111111111111'],
  ]
  for (const t of fine) assert.ok(!holdsKey(t), t)
})

test('a message made to be slow is read at once, and the link in it is still found', () => {
  const ask = `web+stellar:pay?destination=${Keypair.random().publicKey()}`
  const slow = [
    `${'http://'.repeat(40_000)} `,
    `web+stellar:pay${'!'.repeat(200_000)}x `,
    '#'.repeat(200_000),
  ]
  const from = performance.now()
  for (const text of slow) assert.equal(readLink(`${text}#`)?.kind === 'ask', false)
  assert.equal(readLink(`${slow[0]}Here: https://stillmine.xyz/app#${ask}.`)?.kind, 'ask')
  // One look at every letter takes a few milliseconds. The old way took twenty seconds.
  assert.ok(performance.now() - from < 2_000)
})
