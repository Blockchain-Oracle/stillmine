/** Dollars between networks: addresses that aren't Stellar's, Circle's words, and the call that takes them out. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { xdr } from '@stellar/stellar-sdk'
import { contractFrom } from '../address.ts'
import { guardCalls, type Tree } from '../chain/index.ts'
import { address, i128, list } from '../chain/value.ts'
import { BRIDGE, NETWORKS, OTHERS, otherBy, USDC } from '../config/index.ts'
import { PLACES, SOLANA } from '../config/others.ts'
import type { Out } from '../flow/action.ts'
import { isNobody, isOther, isSame, landsAt, likeOther, narrow, readOther, wide, written } from './address.ts'
import { dollarsIn, isAbout, meantFor, partOf, sentBy, toCircle, whole } from './circle.ts'
import { outIn, outStops, outTree } from './index.ts'
import { carriedTo, fromHex, fromLetters, inLetters } from './letters.ts'
import { leftIn, letTake, sendHere } from './other.ts'
import { accountFor, hasKey } from './solana.ts'

/** From the standard that says which letters are large (EIP-55). */
const GOOD = [
  '0x52908400098527886E0F7030069857D2E4169EE7',
  '0xde709f2102306220921060314715629080e2fb77',
  '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed',
  '0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359',
  '0xdbF03B407c01E7cD3CBea99509d93f8DDDC8C6FB',
  '0xD1220A0cf47c7B9Be7A2E6BA89F429762e7b9aDb',
] as const
const [, , BASE] = GOOD
const OWNER = 'GCSSSSENYB5B25I3SFRXRNFCSF3QR4WIT6WOX5HFWY5LKDXFM5SG2LQS'
/** Real words of Circle's, for two test dollars from Arc: 0x365af144ae40fff4044fa46cbc2d99f2272b66cd1e7210d81999326fde21b120 */
const WORDS =
  '0x000000010000001a0000001bfd3a776bca509d073d1bf9eded1f84e0f25fcdf0c0272beaa5a2b82d05049e6a0000000000000000000000008fe6b999dc680ccfdd5bf7eb0974218be2542daada6f9ee0786c812344d82817ef19b648b4af120f8bd10bf658e6b99eacff24b83de86ac50b47eaf2840fe23e48179551660fd1072fba6f445d4a6bd7af4ab93e000007d0000007d00000000100000000000000000000000036000000000000000000000000000000000000003de86ac50b47eaf2840fe23e48179551660fd1072fba6f445d4a6bd7af4ab93e00000000000000000000000000000000000000000000000000000000001e848000000000000000000000000040fa4bcd07e1fb3e9e112b04e4677390c97ac4100000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000038474353535353454e594235423235493353465258524e464353463351523457495436574f583548465759354c4b4458464d355347324c5153'

test('an address is only one when every letter is right', () => {
  for (const a of GOOD) {
    assert.equal(written(a.toLowerCase()), a === GOOD[1] ? written(a) : a)
    assert.deepEqual(readOther(` ${a}\n`), { to: written(a) })
  }
  assert.ok(isOther(BASE.toLowerCase()))
  // One letter that should be large and isn't, one too few, one too many, and one that's no digit at all.
  for (const bad of [BASE.replace('A', 'a'), `${BASE}0`, BASE.replace('5', 'g')])
    assert.deepEqual(readOther(bad), { part: true, wrong: true }, bad)
  assert.deepEqual(readOther(BASE.slice(0, 41)), { part: true, wrong: false })
  assert.deepEqual(readOther('0x26'), { part: true, wrong: false })
  for (const none of ['', OWNER, 'Ada', BASE.slice(2)]) assert.equal(readOther(none), undefined, none)
})

test('nobody has the coin, the bridge, or the first addresses', () => {
  const usdc = PLACES.testnet.find((o) => o.id === 'base')?.usdc ?? ''
  for (const a of [
    usdc,
    usdc.toLowerCase(),
    `0x${'0'.repeat(38)}26`,
    '0x000000000000000000000000000000000000dEaD',
  ])
    assert.ok(isNobody('testnet', a), a)
  assert.ok(!isNobody('testnet', BASE))
})

test('the bridge writes an address in 32 bytes, and it comes back the same', () => {
  assert.equal(wide(BASE).length, 64)
  assert.equal(narrow(`0x${wide(BASE)}`), BASE)
})

test('every network is there twice, under one number', () => {
  for (const all of Object.values(PLACES)) {
    assert.deepEqual([...all.map((o) => o.id), 'solana'].sort(), Object.keys(OTHERS).sort())
    for (const o of all) {
      assert.equal(otherBy(OTHERS[o.id].number), o.id)
      assert.ok(isOther(o.usdc), o.usdc)
    }
  }
})

test('Circle’s words say who sent how much, from where, and to whom', () => {
  assert.deepEqual(dollarsIn('testnet', WORDS), {
    from: 'arc',
    by: '0x40FA4BcD07e1FB3E9E112B04E4677390c97ac410',
    units: 2_000_000n,
    fee: 0n,
    to: OWNER,
    quick: false,
  })
  // For another network, or with somebody's name cut short, it isn't meant for anyone here.
  assert.equal(dollarsIn('testnet', WORDS.replace('0000001b', '0000001a'))?.to, undefined)
  assert.equal(dollarsIn('testnet', WORDS.slice(0, -2))?.to, undefined)
  for (const bad of ['', '0x', WORDS.slice(0, 400), `${WORDS}0`])
    assert.equal(dollarsIn('testnet', bad), undefined)
  assert.ok(WORDS.endsWith(meantFor(OWNER).slice(2)))
})

/** And for four that went to Base: f541d5f34ce2fc270b4826794e4998f0c9b606e10a527c13cc418f120a487d37 */
const LEFT =
  '0x000000010000001b00000006bedcb4e0eb2a803aeda67c890b355d60bc3e3c36e59ed8104687d37212cc89b7da6f9ee0786c812344d82817ef19b648b4af120f8bd10bf658e6b99eacff24b80000000000000000000000008fe6b999dc680ccfdd5bf7eb0974218be2542daa0000000000000000000000000000000000000000000000000000000000000000000007d0000007d0000000015045cd5ec0729a768fd5ad02505852df4f028dce830e5ac52209ba48483b2f0100000000000000000000000040fa4bcd07e1fb3e9e112b04e4677390c97ac41000000000000000000000000000000000000000000000000000000000003d0900a529488dc07a1d751b916378b4a2917708f2c89facebf4e5b63ab50ee567646d000000000000000000000000000000000000000000000000000000000000d4b1000000000000000000000000000000000000000000000000000000000000d4b10000000000000000000000000000000000000000000000000000000000000000636374702d666f72776172640000000000000000000000000000000000000000'
test('words about other dollars don’t say that these arrived', () => {
  const w = { amount: '40000000', there: 'base', to: '0x40FA4BcD07e1FB3E9E112B04E4677390c97ac410' } as const
  assert.ok(isAbout('testnet', LEFT, w))
  assert.ok(!isAbout('testnet', LEFT, { ...w, amount: '40000010' }))
  assert.ok(!isAbout('testnet', LEFT, { ...w, there: 'arc' }))
  assert.ok(!isAbout('testnet', LEFT, { ...w, to: BASE }))
  assert.ok(!isAbout('testnet', WORDS, w))
  // Which dollars they are, for the guard that sent them and for no other.
  const mine = contractFrom(
    Uint8Array.from(LEFT.slice(2 + 248 * 2, 2 + 280 * 2).match(/../g) ?? [], (b) => Number.parseInt(b, 16)),
  )
  assert.deepEqual(sentBy('testnet', LEFT, mine), { ...w, fee: '544490' })
  assert.equal(sentBy('testnet', LEFT, BRIDGE.testnet.gives), undefined)
})

test('a fee is never less than it is', () => {
  assert.equal(partOf(200_000_000n, 1.3), 26_000n)
  assert.equal(partOf(1n, 1), 1n)
  assert.equal(partOf(200_000_000n, 0), 0n)
  assert.deepEqual([whole(12_345_678n), toCircle(12_345_670n)], [12_345_670n, 1_234_567n])
})

const net = NETWORKS.testnet
const guard = BRIDGE.testnet.gives
const number = { made: 1_000, random: new Uint8Array(16).fill(7) }
const out: Out = {
  ...{ kind: 'out', coin: { id: USDC.testnet, code: 'USDC' }, amount: '500000000', fee: '524800' },
  ...{ there: 'base', to: BASE },
}
/** As it comes back from its bytes. */
const again = (t: Tree): Tree => ({
  ...t,
  args: t.args.map((a) => xdr.ScVal.fromXdr(a.toXdr('base64'), 'base64')),
})

test('what leaves is read back from the call itself, and nothing else fits in it', () => {
  const tree = again(outTree(net, { guard, what: out }, number))
  assert.deepEqual(outIn(net, tree), out)
  const [n, coins, calls] = tree.args as [xdr.ScVal, xdr.ScVal, xdr.ScVal]
  const steps = calls.type === 'scvVec' ? (calls.value ?? []) : []
  assert.equal(outIn(net, { ...tree, args: [n, coins, list(steps.slice(1))] }), undefined)
  assert.equal(outIn(net, { ...tree, args: [n, coins, list([...steps, ...steps.slice(0, 1)])] }), undefined)
  // Every call that isn't ours, however close.
  const others: Partial<Out>[] = [
    { to: '0x0000000000000000000000000000000000000026' },
    { amount: '500000001' },
    { fee: '0' },
    { fee: '500000000' },
  ]
  for (const o of others)
    assert.equal(outIn(net, outTree(net, { guard, what: { ...out, ...o } }, number)), undefined)
  const pays = guardCalls(guard).run(
    number,
    [],
    [{ contract: guard, function: 'transfer', args: [address(guard), address(OWNER), i128(1n)] }],
  )
  assert.equal(outIn(net, pays), undefined)
})

test('what wouldn’t arrive isn’t sent', () => {
  assert.equal(outStops('testnet', out), undefined)
  assert.equal(outStops('testnet', { ...out, amount: '524800' }), 'too-little')
  assert.equal(outStops('mainnet', out), 'not-allowed')
  assert.equal(outStops('testnet', { ...out, to: BASE.replace('A', 'a') }), 'not-allowed')
})

/** What a wallet really signed on Arc for those two dollars, and the record of it: 0x365af144…. */
const SIGNED =
  '0x779b432d00000000000000000000000000000000000000000000000000000000001e8480000000000000000000000000000000000000000000000000000000000000001b3de86ac50b47eaf2840fe23e48179551660fd1072fba6f445d4a6bd7af4ab93e00000000000000000000000036000000000000000000000000000000000000003de86ac50b47eaf2840fe23e48179551660fd1072fba6f445d4a6bd7af4ab93e000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000007d0000000000000000000000000000000000000000000000000000000000000010000000000000000000000000000000000000000000000000000000000000000580000000000000000000000000000000000000000000000000000000000000038474353535353454e594235423235493353465258524e464353463351523457495436574f583548465759354c4b4458464d355347324c51530000000000000000'
const RECORD = {
  ...{
    address: '0x8fe6b999dc680ccfdd5bf7eb0974218be2542daa',
    transactionHash: '0x365af144ae40fff4044fa46cbc2d99f2272b66cd1e7210d81999326fde21b120',
  },
  ...{
    blockNumber: '0x4babc43',
    topics: [
      '0x0c8c1cbdc5190613ebd485511d4e2812cfa45eecb79d845893331fedad5130a5',
      '0x0000000000000000000000003600000000000000000000000000000000000000',
      '0x00000000000000000000000040fa4bcd07e1fb3e9e112b04e4677390c97ac410',
      '0x00000000000000000000000000000000000000000000000000000000000007d0',
    ],
  },
  data: '0x00000000000000000000000000000000000000000000000000000000001e84803de86ac50b47eaf2840fe23e48179551660fd1072fba6f445d4a6bd7af4ab93e000000000000000000000000000000000000000000000000000000000000001bda6f9ee0786c812344d82817ef19b648b4af120f8bd10bf658e6b99eacff24b83de86ac50b47eaf2840fe23e48179551660fd1072fba6f445d4a6bd7af4ab93e000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000e000000000000000000000000000000000000000000000000000000000000000580000000000000000000000000000000000000000000000000000000000000038474353535353454e594235423235493353465258524e464353463351523457495436574f583548465759354c4b4458464d355347324c51530000000000000000',
}
test('the two calls are byte for byte what another tool writes, and what Circle took', () => {
  const way = { quick: false, most: 0n }
  assert.deepEqual(sendHere('testnet', 'arc', { owner: OWNER, units: 2_000_000n, way }), {
    to: '0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA',
    data: SIGNED,
  })
  assert.deepEqual(letTake('testnet', 'arc', 2_000_000n), {
    to: '0x3600000000000000000000000000000000000000',
    // Written by `cast calldata`.
    data: '0x095ea7b30000000000000000000000008fe6b999dc680ccfdd5bf7eb0974218be2542daa00000000000000000000000000000000000000000000000000000000001e8480',
  })
  assert.throws(() => sendHere('testnet', 'arc', { owner: BASE, units: 1n, way }))
})

test('their record says whose dollars they are, and one bent anywhere says nothing', () => {
  assert.deepEqual(leftIn('testnet', 'arc', RECORD), {
    ...{ hash: RECORD.transactionHash, block: Number(RECORD.blockNumber), to: OWNER },
    ...{ by: '0x40FA4BcD07e1FB3E9E112B04E4677390c97ac410', units: 2_000_000n, quick: false },
  })
  const [first = '', coin = '', ...rest] = RECORD.topics
  const bent = [
    { ...RECORD, address: BASE },
    { ...RECORD, topics: [coin, coin, ...rest] },
    // Another coin, another way across, another network, and somebody's name with one letter less.
    { ...RECORD, topics: [first, `0x${wide(BASE)}`, ...rest] },
    { ...RECORD, data: RECORD.data.replace('3de86ac5', '3de86ac6') },
    { ...RECORD, data: RECORD.data.replace(/1b(da6f9ee0)/, '1a$1') },
    { ...RECORD, data: RECORD.data.replace('4c5153', '4c5100') },
  ]
  for (const [i, log] of bent.entries()) assert.equal(leftIn('testnet', 'arc', log), undefined, `${i}`)
})

test('an address that only looks like one they know', () => {
  const friend = '0x40fa4bcd07e1fb3e9e112b04e4677390c97ac410'
  const alike = '0x40fa00000000000000000000000000000000c410'
  assert.equal(likeOther(alike, [friend])?.toLowerCase(), friend)
  assert.equal(likeOther(friend.toUpperCase().replace('0X', '0x'), [friend]), undefined)
  assert.equal(likeOther('0x40fb00000000000000000000000000000000c410', [friend]), undefined)
})

/** Somebody on Solana, and the account for test dollars that `spl-token address` says is theirs. */
const SOL = 'BRRQ4qUdTgWtoGQBV6bpQgFeYWBe4iP1FdRSd4ahPEqo'
const SOLS = 'FMNAWCgXYcvf9FxvQ113npFaH8TTvokh1J2Ho39b44gX'
const EMPTY = '1'.repeat(32)
test('an address on Solana is read back letter by letter, and carries no check', () => {
  assert.deepEqual(readOther(` ${SOL} `), { to: SOL, on: 'solana' })
  assert.equal(inLetters(fromLetters(SOL) as Uint8Array), SOL)
  assert.deepEqual(fromLetters(EMPTY), new Uint8Array(32))
  // One too many, and one that's cut short while somebody types it.
  assert.deepEqual(readOther(`${SOL}4`), { part: true, wrong: true })
  assert.deepEqual(readOther(SOL.slice(0, 30)), { part: true, wrong: false })
  for (const none of [SOL.slice(0, 10), OWNER, OWNER.slice(0, 30), 'AlexanderMaximilianSmithson'])
    assert.equal(readOther(none), undefined, none)
  assert.ok(!isOther(SOL))
  // Large and small letters are two people there. On the others they're the same one.
  assert.ok(!isSame(SOL, SOL.toLowerCase()))
  assert.ok(isSame(BASE, BASE.toLowerCase()))
  assert.equal(written(SOL), SOL)
})
test('dollars there go to an account worked out from the address', () => {
  assert.equal(inLetters(accountFor(SOL, SOLANA.testnet.usdc)), SOLS)
  assert.equal(inLetters(fromHex(landsAt('testnet', 'solana', SOL))), SOLS)
  assert.ok(hasKey(fromLetters(SOL) as Uint8Array))
  assert.ok(!hasKey(fromLetters(SOLS) as Uint8Array))
  for (const a of [SOLANA.testnet.usdc, EMPTY, 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'])
    assert.ok(isNobody('testnet', a), a)
  assert.ok(!isNobody('testnet', SOL))
})
test('somebody who only looks like the one they know, on Solana too', () => {
  const alike = `BRRQ${SOL.slice(4, -4).toLowerCase().replaceAll('l', 'L').replaceAll('0', '1')}PEqo`
  assert.equal(likeOther(alike, [SOL, BASE]), SOL)
  assert.equal(likeOther(SOL, [SOL]), undefined)
  assert.equal(likeOther(SOL, [BASE]), undefined)
})
const far: Out = { ...out, there: 'solana', to: SOL }
test('what leaves for Solana always names whose it is, and only the account that’s theirs', () => {
  for (const what of [far, { ...far, opens: true as const }]) {
    const tree = again(outTree(net, { guard, what }, number))
    assert.deepEqual(outIn(net, tree), what)
    // Somebody else's account with this owner's name beside it: that's how it would be stolen.
    const [n, coins, calls] = tree.args as [xdr.ScVal, xdr.ScVal, xdr.ScVal]
    const whole = calls.toXdr('hex')
    const mine = landsAt('testnet', 'solana', SOL)
    assert.equal(whole.split(mine).length, 2)
    const bent = xdr.ScVal.fromXdr(whole.replace(mine, landsAt('testnet', 'solana', SOLS)), 'hex')
    assert.equal(outIn(net, { ...tree, args: [n, coins, bent] }), undefined)
  }
  assert.equal(outStops('testnet', { ...far, to: BASE }), 'not-allowed')
  assert.equal(outStops('testnet', { ...out, to: SOL }), 'not-allowed')
  assert.equal(outStops('testnet', { ...far, to: SOLANA.testnet.usdc }), 'not-allowed')
})
/** Two test dollars that really went to that address: 894a9d1b8ce7e69669c723c2fc41a26ac3ef44121d9aa55562138f593ccaccb3 */
const SOL_LEFT =
  '0x000000010000001b00000005e926c2c7183fa470c21bfdd931ff0f21cfdd2b5e670cbed7b3adabd9094f3792da6f9ee0786c812344d82817ef19b648b4af120f8bd10bf658e6b99eacff24b8a65fc81d0fefa8860cb3b83f089b0224be8a6687b7ae49f594c0b9b4d7e938930000000000000000000000000000000000000000000000000000000000000000000007d0000007d0000000015045cd5ec0729a768fd5ad02505852df4f028dce830e5ac52209ba48483b2f01d53b29c72a7fe22de1eed5394d483d2fcebbd3f7ac8b15d5d632f7a0284b857800000000000000000000000000000000000000000000000000000000001e8480e0337680eec92c8be2ef1efd79b0c33da8b0eda769f645a0627f20ded48331a800000000000000000000000000000000000000000000000000000000000127ec00000000000000000000000000000000000000000000000000000000000127ec0000000000000000000000000000000000000000000000000000000000000000636374702d666f727761726400000000000000000000000000000000000000009ad6652e6beaeee89d7bf909747e1662344ea033724630111782931a6bca7f32'
test('Circle’s own words about them say the same', () => {
  const w = { amount: '20000000', there: 'solana', to: SOL } as const
  assert.ok(isAbout('testnet', SOL_LEFT, w))
  assert.ok(!isAbout('testnet', SOL_LEFT, { ...w, to: SOLS }))
  const mine = contractFrom(fromHex(SOL_LEFT.slice(2 + 248 * 2, 2 + 280 * 2)))
  const { fee, ...rest } = sentBy('testnet', SOL_LEFT, mine) ?? {}
  assert.deepEqual(rest, w)
  assert.ok(Number(fee) > 0)
  // The name beside it isn't believed: it has to lead to the account the dollars went to.
  const other = SOL_LEFT.replace(/.{64}$/, Buffer.from(fromLetters(SOLS) as Uint8Array).toString('hex'))
  assert.equal(sentBy('testnet', other, mine), undefined)
  assert.equal(carriedTo(''), undefined)
})
