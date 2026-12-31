import { LEND, USDC } from '@stillmine/core/config'
import type { Pool } from '@stillmine/core/earn/read'
import { wayOn } from '@stillmine/core/earn/ways'
import { readLink } from '@stillmine/core/people/links'
import type { SiteAsk } from '@stillmine/core/server'
import { render, renderHook, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { useLocation } from 'wouter'
import { CONTRACT, OWNER, TO } from '../test/addresses.ts'
import { home, walletPage } from '../test/wallet.tsx'
import { ActivityPage } from './activity.tsx'
import { COVER, useBorrowing } from './earn/borrowing.ts'
import type { Place } from './earn/places.ts'
import { PutIn } from './earn/put-in.tsx'
import { useFinding } from './find/index.tsx'
import { useGetting } from './paid/index.tsx'
import Protection from './protection/index.tsx'
import { Asking } from './sites/asking.tsx'
import { Card } from './swap/card.tsx'
import { writeSwap } from './swap/draft.ts'

const dollars = LEND.testnet.borrows
const noop = () => {}
function Getting() {
  const [at] = useLocation()
  return useGetting(at, noop)?.children
}
function Finding() {
  const s = useFinding('/find')
  return (
    <>
      {s?.field}
      {s?.children}
    </>
  )
}
const pool = (): Pool => ({
  oracle: CONTRACT,
  block: 100,
  at: Math.floor(Date.now() / 1000),
  status: 0,
  least: 5,
  coins: ['native', dollars].map((id, index) => ({
    id,
    index,
    code: id === 'native' ? 'XLM' : 'USDC',
    all: 5_000_0000000n,
    left: 1_000_0000000n,
    room: 500_0000000n,
    lends: 0.03,
    borrows: 0.05,
    counts: 0.75,
    owes: 0.95,
    open: true,
  })),
  mine: {
    lent: { [dollars]: 50_0000000n },
    owed: { [dollars]: 10_0000000n },
    down: { native: 150_0000000n },
  },
})

test('getting paid makes a link for the amount typed and keeps the wallet address in it', async () => {
  const p = await walletPage()
  window.history.replaceState(null, '', '/receive/ask')
  render(<Getting />, { wrapper: p.wrapper })
  const user = userEvent.setup()
  await user.type(screen.getByRole('textbox', { name: 'Amount in XLM' }), '3.0000001')
  await user.click(screen.getByRole('button', { name: /Ask for 3/ }))
  expect(window.history.state).toMatchObject({ amount: '3.0000001', to: OWNER, network: 'testnet' })
  await user.click(screen.getByRole('button', { name: 'Copy' }))
  expect(readLink(await navigator.clipboard.readText())).toMatchObject({
    kind: 'ask',
    ask: { to: OWNER, amount: '3.0000001', network: 'testnet' },
  })
  expect(p.passkeys.read).not.toHaveBeenCalled()
})

test('search fills in a typed payment without approving anything', async () => {
  const p = await walletPage()
  render(<Finding />, { wrapper: p.wrapper })
  const user = userEvent.setup()
  await user.type(screen.getByRole('textbox'), `pay ${TO} 5 XLM`)
  await user.keyboard('{Enter}')
  expect(window.location.pathname).toBe('/send')
  expect(window.history.state).toBe('on')
  expect(p.passkeys.read).not.toHaveBeenCalled()
})

test('a backup pasted into search disappears before it can be saved or looked up', async () => {
  const p = await walletPage()
  render(<Finding />, { wrapper: p.wrapper })
  const user = userEvent.setup()
  await user.click(screen.getByRole('textbox'))
  await user.paste(Array(24).fill('word').join(' '))
  expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('')
  expect(window.history.state.words).toBe('')
  expect(screen.getByText(/Never type your key/i)).toBeTruthy()
})

test('an unreadable request from another site has a refusal and no sign anyway button', async () => {
  const p = await walletPage()
  const ask = { id: 1, envelope: 'broken' } as SiteAsk
  await p.client.prefetchQuery({
    queryKey: ['testnet', OWNER, 'site-ask', 'test', 1],
    queryFn: () => p.wallet.readAsk(ask),
  })
  render(
    <Asking
      site="test"
      who={{ name: 'example.com', says: 'example.com' }}
      ask={ask}
      hold={noop}
      leave={noop}
      to={noop}
      onAnswered={noop}
    />,
    { wrapper: p.wrapper },
  )
  expect(screen.getByText('We can’t tell what this would do')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /approve|sign/i })).toBeNull()
})

test('lending more than they have can’t be slid for', async () => {
  const p = await walletPage()
  p.client.setQueryData(['testnet', OWNER, 'home'], {
    ...home(),
    coins: [
      { id: 'native', code: 'XLM', amount: '0' },
      { id: dollars, code: 'USDC', amount: '20' },
    ],
  })
  p.client.setQueryData(['testnet', OWNER, 'pool'], pool())
  const place = {
    ...{ id: 'blend', way: wayOn('blend', 'testnet'), coin: dollars, usd: 1, how: 'pool', open: true },
    ...{ now: undefined, rate: 0.03, extra: 0, until: undefined, units: 0n, worth: 0, left: 0n },
    ...{ from: undefined, keeps: 0 },
  } as Place
  render(
    <PutIn
      {...{ place, circles: USDC.testnet, holds: { current: false } }}
      {...{ onTask: noop, onSum: noop, onMade: noop, onClose: noop, onUse: noop }}
    />,
    { wrapper: p.wrapper },
  )
  await userEvent.setup().type(screen.getByRole('textbox'), '21')
  const over = screen.getAllByText('You have $20')
  expect(over.some((x) => x.closest('.sl'))).toBe(true)
  expect(p.passkeys.read).not.toHaveBeenCalled()
})

test('nothing can be borrowed before the pool’s prices are read', async () => {
  const p = await walletPage()
  p.client.setQueryData(['testnet', OWNER, 'pool'], pool())
  const { result } = renderHook(() => useBorrowing(), { wrapper: p.wrapper })
  expect(result.current.known).toBeFalsy()
  expect(result.current.needs(50_0000000n, 2)).toBeUndefined()
  expect(result.current.mostAt(2)).toBeUndefined()
})

test('activity search keeps the matching payment and removes unrelated ones', async () => {
  const p = await walletPage()
  p.client.setQueryData(['testnet', OWNER, 'home'], {
    ...home(),
    history: {
      rows: [
        {
          id: 'one',
          hash: 'one',
          at: Date.now(),
          kind: 'sent',
          coin: { id: 'native', code: 'XLM' },
          amount: '2',
          who: TO,
          memo: { kind: 'text', value: 'invoice' },
        },
        {
          id: 'two',
          hash: 'two',
          at: Date.now() - 100,
          kind: 'received',
          coin: { id: 'native', code: 'XLM' },
          amount: '9',
          who: TO,
          memo: { kind: 'text', value: 'refund' },
        },
      ],
    },
  })
  render(<ActivityPage top={null} />, { wrapper: p.wrapper })
  const box = screen.getByRole('textbox')
  await userEvent.setup().type(box, 'invoice')
  expect(screen.getByText('1 found')).toBeTruthy()
  expect(screen.getAllByText(/2\s*XLM/).length).toBeGreaterThan(0)
  expect(screen.queryByText(/9\s*XLM/)).toBeNull()
})

test('the most they can borrow never needs more Lumens than they have', async () => {
  const p = await walletPage()
  p.client.setQueryData(['testnet', OWNER, 'pool'], pool())
  p.client.setQueryData(['testnet', 'pool-prices', CONTRACT], {
    native: { usd: 0.4, at: Date.now() / 1000 },
    [dollars]: { usd: 1, at: Date.now() / 1000 },
  })
  const { result } = renderHook(() => useBorrowing(), { wrapper: p.wrapper })
  const { mostAt, needs, xlm } = result.current
  for (const times of COVER) {
    const most = mostAt(times)
    expect(most).toBeGreaterThan(0n)
    expect(needs(most ?? 0n, times)).toBeLessThanOrEqual(xlm)
  }
})

test('turning a swap round twice brings back the amount originally typed', async () => {
  const p = await walletPage()
  const dollar = USDC.testnet
  p.client.setQueryData(['testnet', OWNER, 'home'], {
    ...home(),
    coins: [...home().coins, { id: dollar, code: 'USDC', amount: '10' }],
  })
  p.client.setQueryData(['testnet', 'route', 'native', dollar, '120000000'], {
    gives: 120000000n,
    gets: 24000000n,
  })
  writeSwap(`testnet ${OWNER}`, { give: 'native', into: dollar, amount: '12' })
  render(<Card top={null} />, { wrapper: p.wrapper })
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Turn them around' }))
  expect((screen.getByRole('textbox', { name: 'Amount in USDC' }) as HTMLInputElement).value).toBe('2.4')
  await user.click(screen.getByRole('button', { name: 'Turn them around' }))
  expect((screen.getByRole('textbox', { name: 'Amount in XLM' }) as HTMLInputElement).value).toBe('12')
  expect(p.passkeys.read).not.toHaveBeenCalled()
})

test('an unknown device stays visible and can be opened for inspection', async () => {
  const p = await walletPage()
  const stranger = 'ab'.repeat(32)
  p.client.setQueryData(['testnet', OWNER, 'health', p.saved.key], {
    stands: 'fine',
    keys: [p.saved.key, stranger],
  })
  render(<Protection />, { wrapper: p.wrapper })
  expect(screen.getByText('This device')).toBeTruthy()
  await userEvent.setup().click(screen.getByRole('button', { name: /Another key/ }))
  expect(window.location.pathname).toBe(`/protection/key/${stranger}`)
  expect(p.passkeys.read).not.toHaveBeenCalled()
})

test('a device which Stellar removed is offered recovery instead of another approval', async () => {
  const p = await walletPage()
  p.client.setQueryData(['testnet', OWNER, 'health', p.saved.key], { stands: 'fine', keys: [] })
  render(<Protection />, { wrapper: p.wrapper })
  expect(screen.getByText('This device was removed')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Use my backup words' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Slide to/ })).toBeNull()
})
