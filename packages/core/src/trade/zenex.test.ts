/** What Stellar says about a wallet at Zenex, turned into what a page shows. The numbers are from our own $1 there. */
import assert from 'node:assert/strict'
import { type TestContext, test } from 'node:test'
import { scValToNative, xdr } from '@stellar/stellar-sdk'
import { i128, list, struct, u32 } from '../chain/value.ts'
import { NETWORKS, ZENEX } from '../config/index.ts'
import { worthAt } from './check.ts'
import { readTrades } from './read.ts'

const guard = 'CD6F546D2SHOGWRRPNLA6OGGD6RHCUFDOIITOMINJJGVTISREWNZS5R4'
const market = ZENEX.testnet?.market
const u64 = (n: number) => xdr.ScVal.scvU64(BigInt(n))
const sides = (long: bigint, short: bigint) => struct({ long: i128(long), short: i128(short) })

const position = (p: { margin?: bigint; notional?: bigint; tokens?: bigint; off?: number[] } = {}) =>
  struct({
    borrowing_idx: i128(0n),
    decrease_orders: list((p.off ?? []).map(u32)),
    funding_idx: i128(0n),
    locked_notional: i128(0n),
    margin: i128(p.margin ?? 0n),
    notional: i128(p.notional ?? 0n),
    priced_at: u64(0),
    tokens: i128(p.tokens ?? 0n),
    unlocks_at: u64(p.notional ? 1_798_754_662 : 0),
  })
const order = (
  kind: number,
  p: { long?: boolean; size?: bigint; puts?: bigint; at?: bigint; until?: number },
) =>
  struct({
    created_at: u64(1_798_754_627),
    exec_fee: i128(100_000n),
    expiration: u32(p.until ?? 4_294_967_295),
    is_long: xdr.ScVal.scvBool(p.long ?? true),
    kind: u32(kind),
    margin: i128(p.puts ?? 0n),
    notional: i128(p.size ?? 0n),
    price_bound: i128(0n),
    trigger_price: i128(p.at ?? 0n),
  })
const itself = (status: number, adl = false) => {
  const own = new Map<xdr.ScVal, xdr.ScVal>([
    [list([xdr.ScVal.scvSymbol('Status')]), u32(status)],
    [
      list([xdr.ScVal.scvSymbol('Config')]),
      struct({
        borrow_rate: i128(32_000_000_000n),
        fee_dom: i128(700_000_000_000_000n),
        maintenance_margin: i128(10_000_000_000_000_000n),
        notional_lock: u64(30),
      }),
    ],
    [
      list([xdr.ScVal.scvSymbol('Adl')]),
      struct({ long: xdr.ScVal.scvBool(adl), short: xdr.ScVal.scvBool(false) }),
    ],
  ])
  return xdr.ScVal.scvContractInstance(
    new xdr.ScContractInstance({
      executable: xdr.ContractExecutable.contractExecutableWasm(new Uint8Array(32) as never),
      storage: [...own].map(([key, val]) => new xdr.ScMapEntry({ key, val })),
    }),
  )
}

function stellar(c: TestContext, has: Record<string, xdr.ScVal>, status = 0, adl = false) {
  // What it costs grows with every second, so the clock stands still.
  c.mock.timers.enable({ apis: ['Date'], now: 1_798_760_000_000 })
  c.mock.method(globalThis, 'fetch', async (_: unknown, init: RequestInit) => {
    const { keys } = (JSON.parse(String(init.body)) as { params: { keys: string[] } }).params
    const entries = keys.flatMap((raw) => {
      const key = xdr.LedgerKey.fromXdr(raw, 'base64')
      if (key.type !== 'contractData') return []
      const { contract } = key.value
      if (scValToNative(xdr.ScVal.scvAddress(contract)) !== market) return []
      const name =
        key.value.key.type === 'scvVec' ? (scValToNative(key.value.key) as unknown[]).join(' ') : 'itself'
      const val = { itself: itself(status, adl), ...has }[name]
      if (!val) return []
      const entry = new xdr.ContractDataEntry({ ...key.value, ext: new xdr.ExtensionPointV0(), val })
      return [{ xdr: xdr.LedgerEntryData.contractData(entry).toXdr('base64') }]
    })
    return Response.json({ result: { latestLedger: 500, entries } })
  })
}
const data = (rate = 0n) =>
  struct({
    accrued_at: u64(1_798_760_000),
    borrowing_idx: sides(0n, 0n),
    funding_idx: sides(1_000_000_000_000_000n, -1_000_000_000_000_000n),
    funding_rate: i128(rate),
    tokens: sides(10n, 5n),
  })

test('a dollar at ten times: what it’s worth, where it ends, and what waits beside it', async (c) => {
  stellar(c, {
    MarketData: data(),
    [`OrderCounter ${guard}`]: u32(6),
    [`Position ${guard} true`]: position({
      ...{ margin: 9_930_000n, notional: 100_000_000n, tokens: 1_000_000_000n, off: [3, 4] },
    }),
    [`Position ${guard} false`]: position(),
    [`Order ${guard} 3`]: order(5, { size: 2n ** 127n - 1n, at: 95_000_000_000_000_000n }),
    [`Order ${guard} 4`]: order(4, { size: 2n ** 127n - 1n, at: 120_000_000_000_000_000n }),
    [`Order ${guard} 5`]: order(0, { puts: 20_000_000n, until: 510 }),
  })
  const its = await readTrades(NETWORKS.testnet, { guard })
  const [one, ...others] = its.open
  assert.ok(one && !others.length)
  assert.deepEqual(
    [one.by, one.long, one.times, one.put, one.from],
    ['zenex', true, 10, 10_000_000n, 1_000_000n],
  )
  // A thousandth of its size went to the other side since it was opened, and closing takes seven ten-thousandths.
  assert.equal(worthAt(one, 1_000_000n), 9_930_000n - 100_000n - 70_000n)
  assert.equal(worthAt(one, one.ends as bigint) / 1_000n, 1_000n)
  assert.deepEqual(
    [one.stop, one.profit],
    [
      { at: 950_000n, order: '3' },
      { at: 1_200_000n, order: '4' },
    ],
  )
  assert.equal(one.since, 1_798_754_632)
  assert.deepEqual(
    its.waiting?.map((w) => [w.id, w.does, w.put, w.until]),
    [['5', 'add', 20_000_000n, 510]],
  )
  assert.equal(its.zenex, undefined)
})
test('what the other side pays isn’t counted as money of the trade', async (c) => {
  stellar(c, {
    MarketData: data(),
    [`OrderCounter ${guard}`]: u32(1),
    [`Position ${guard} false`]: position({
      margin: 9_930_000n,
      notional: 100_000_000n,
      tokens: 1_000_000_000n,
    }),
  })
  const [one] = (await readTrades(NETWORKS.testnet, { guard })).open
  assert.ok(one)
  assert.equal(worthAt(one, 1_000_000n), 9_930_000n - 70_000n)
  assert.equal(worthAt(one, 900_000n), 9_930_000n - 70_000n + 10_000_000n)
})
test('nobody who never asked it for anything is asked about twice, and a stop of the market is told', async (c) => {
  stellar(c, { MarketData: data() }, 1)
  const its = await readTrades(NETWORKS.testnet, { guard })
  assert.deepEqual([its.open, its.waiting, its.zenex], [[], undefined, 'new'])
})
test('a frozen market says that nothing closes, and too much won on one side only stops new ones', async (c) => {
  stellar(c, { MarketData: data() }, 2)
  assert.equal((await readTrades(NETWORKS.testnet, { guard })).zenex, 'shut')
  c.mock.restoreAll()
  c.mock.timers.reset()
  stellar(c, { MarketData: data() }, 0, true)
  assert.equal((await readTrades(NETWORKS.testnet, { guard })).zenex, 'new')
})
