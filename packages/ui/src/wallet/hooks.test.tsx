import type { History, Home } from '@stillmine/core/read/home'
import type { Row } from '@stillmine/core/read/rows'
import { act, render, renderHook, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expect, test, vi } from 'vitest'
import { CONTRACT, OWNER, TO } from '../test/addresses.ts'
import { home, walletPage } from '../test/wallet.tsx'
import { useCash } from './cash.ts'
import { useHistory } from './history.ts'
import { beforeFirst, useLanding } from './landing.ts'
import { TypedInput } from './pay/typed.tsx'
import { useFile } from './settings/file.ts'

function Cash({ usd = 0.2 }: { usd?: number }) {
  const [amount, write] = useState('10')
  const cash = useCash({ amount, usd, write })
  return (
    <>
      <TypedInput of={cash.typed} code={cash.sign ? cash.money : 'XLM'} wrong={false} keys={false} />
      <button type="button" onClick={() => cash.turn(BigInt(Math.round(Number(amount) * 1e7)))}>
        Change units
      </button>
      <output>{amount} XLM</output>
    </>
  )
}

test('typing in dollars writes the equivalent coin amount rather than the dollar amount', async () => {
  const p = await walletPage()
  render(<Cash />, { wrapper: p.wrapper })
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Change units' }))
  const input = screen.getByRole('textbox', { name: 'Amount in USD' })
  expect((input as HTMLInputElement).value).toBe('2')
  await user.clear(input)
  await user.type(input, '2.5')
  expect(screen.getByText('12.5 XLM')).toBeTruthy()
})

test('losing a price returns the amount to coins without changing the money written', async () => {
  const p = await walletPage()
  const view = render(<Cash />, { wrapper: p.wrapper })
  await userEvent.setup().click(screen.getByRole('button', { name: 'Change units' }))
  view.rerender(<Cash usd={0} />)
  expect((screen.getByRole('textbox', { name: 'Amount in XLM' }) as HTMLInputElement).value).toBe('10')
  expect(screen.getByText('10 XLM')).toBeTruthy()
})

const row = (id: string, amount: string, who = TO): Row => ({
  id,
  hash: id,
  at: Date.now(),
  landed: Date.now(),
  kind: 'received',
  coin: { id: 'native', code: 'XLM' },
  amount,
  who,
})

test('money which arrived while another tab was in front waits until the person can see it', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  let hidden = false
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
  const before = home()
  const seen: { current: Home | undefined } = { current: before }
  const h = renderHook(({ fresh }) => useLanding(fresh, seen, new Set()), { initialProps: { fresh: before } })
  hidden = true
  const next = { ...before, history: { rows: [row('arrived', '5')] } }
  h.rerender({ fresh: next })
  await act(async () => {
    vi.advanceTimersByTime(150)
    await Promise.resolve()
  })
  expect(h.result.current.news).toBeUndefined()
  hidden = false
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'))
    await Promise.resolve()
  })
  expect(h.result.current.news?.amount).toBe('5')
  expect(seen.current).toBe(next)
})

test('money returning from this wallet’s guard is a balance change and never a new payer', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const before = home()
  const seen = { current: before as Home | undefined }
  const h = renderHook(({ fresh }) => useLanding(fresh, seen, new Set([CONTRACT])), {
    initialProps: { fresh: before },
  })
  const next = { ...before, history: { rows: [row('own', '5', CONTRACT)] } }
  h.rerender({ fresh: next })
  await act(async () => {
    vi.advanceTimersByTime(150)
    await Promise.resolve()
  })
  expect(h.result.current.now).toBe(next)
  expect(h.result.current.news).toBeUndefined()
  expect(h.result.current.none).toBe(true)
})

test('the first balance can announce its first receipt without announcing older outgoing money', () => {
  const first = beforeFirst({
    ...home(),
    history: { rows: [row('incoming', '5'), { ...row('outgoing', '2'), kind: 'sent' }] },
  })
  expect(first.history?.rows.map((r) => r.hash)).toEqual(['outgoing'])
  expect(first.coins).toEqual(home().coins)
})

test('two presses for older activity make one request and overlapping pages do not repeat a payment', async () => {
  const p = await walletPage()
  const first = row('new', '2')
  const second = row('old', '3')
  p.client.setQueryData(['testnet', OWNER, 'home'], { ...home(), history: { rows: [first], more: '10' } })
  let answer: (page: History) => void = () => {}
  const history = vi.fn(
    () =>
      new Promise<History>((done) => {
        answer = done
      }),
  )
  Object.assign(p.server, { history })
  const h = renderHook(useHistory, { wrapper: p.wrapper })
  let done: Promise<void> = Promise.resolve()
  act(() => {
    done = h.result.current.older()
    void h.result.current.older()
  })
  expect(history).toHaveBeenCalledOnce()
  await act(async () => {
    answer({ rows: [first, second] })
    await done
  })
  await waitFor(() => expect(h.result.current.pages?.rows.map((r) => r.id)).toEqual(['new', 'old']), {
    timeout: 3_000,
  })
  expect(h.result.current.is).toBe('idle')
})

test('a failed history page leaves what was read in sight and the next press can try again', async () => {
  const p = await walletPage()
  p.client.setQueryData(['testnet', OWNER, 'home'], {
    ...home(),
    history: { rows: [row('new', '2')], more: '10' },
  })
  const history = vi
    .fn()
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValue({ rows: [row('old', '3')] })
  Object.assign(p.server, { history })
  const h = renderHook(useHistory, { wrapper: p.wrapper })
  await act(() => h.result.current.older())
  expect(h.result.current.is).toBe('failed')
  expect(h.result.current.pages?.rows).toHaveLength(1)
  await act(() => h.result.current.older())
  await waitFor(() => expect(h.result.current.pages?.rows).toHaveLength(2), { timeout: 3_000 })
})

test('an activity export uses every page in the year and downloads a UTF-8 spreadsheet', async () => {
  const p = await walletPage()
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(Date.UTC(2026, 11, 28, 12))
  const history = vi
    .fn()
    .mockResolvedValueOnce({ rows: [row('first', '2')], more: '10' })
    .mockResolvedValueOnce({ rows: [{ ...row('second', '3'), at: Date.now() - 1000 }] })
  Object.assign(p.server, { history })
  let contents: Blob | undefined
  vi.stubGlobal(
    'URL',
    class extends URL {
      static override createObjectURL(blob: Blob) {
        contents = blob
        return 'blob:test'
      }
      static override revokeObjectURL() {}
    },
  )
  let filename = ''
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    filename = this.download
  })
  const h = renderHook(useFile, { wrapper: p.wrapper })
  await act(() => h.result.current.save())
  expect(h.result.current.is).toBe('done')
  expect(h.result.current.rows).toBe(2)
  expect(history).toHaveBeenCalledTimes(2)
  expect(filename).toBe('stillmine-2026-12-28.csv')
  expect(contents?.type).toBe('text/csv')
  expect(contents?.size).toBeGreaterThan(100)
  if (!contents) throw new Error('No file was downloaded')
  const file = contents
  const first = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as ArrayBuffer)
    reader.onerror = reject
    reader.readAsArrayBuffer(file.slice(0, 3))
  })
  expect(Array.from(new Uint8Array(first))).toEqual([239, 187, 191])
})
