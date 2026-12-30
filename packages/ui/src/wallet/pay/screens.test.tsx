import { type Action, begin } from '@stillmine/core/flow'
import { onlineManager } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { useLocation } from 'wouter'
import { OWNER, TO } from '../../test/addresses.ts'
import { walletPage } from '../../test/wallet.tsx'
import { draftFor, writeWho } from '../draft.ts'
import { NotHere } from '../not-here.tsx'
import { Checked } from '../send/check.tsx'
import { usePaying } from '../send/going.tsx'
import { NotePage } from '../send/note.tsx'
import { WhoPage } from '../send/who.tsx'
import { Slide } from '../swap/slide.tsx'

const what = { kind: 'send', coin: { id: 'native', code: 'XLM' }, amount: '125000000', to: TO } as const
const draft = draftFor(TO, { amount: '12.5' })
const noop = () => {}
function Following({ id }: { id: string }) {
  return usePaying(id, noop)?.children
}
function Payment() {
  const [at] = useLocation()
  if (at === '/send') return <WhoPage />
  const [, , step, id] = at.split('/')
  return <NotePage step={step ?? 'amount'} on={id} />
}
const review = (onPaid = noop) => (
  <Checked what={what} draft={draft} onBusy={noop} onBack={noop} onOther={noop} onPaid={onPaid} />
)

test('paying starts with an address and an exact amount before the passkey is asked', async () => {
  const p = await walletPage()
  window.history.replaceState(null, '', '/send')
  render(<Payment />, { wrapper: p.wrapper })
  const user = userEvent.setup()
  const field = screen.getByRole('textbox')
  await user.type(field, TO)
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  const amount = screen.getByRole('textbox', { name: 'Amount in XLM' })
  await user.type(amount, '12.5000001')
  expect((amount as HTMLInputElement).value).toBe('12.5000001')
  await user.click(screen.getByRole('button', { name: 'Review' }))
  expect(await screen.findByText('12.5000001 XLM', {}, { timeout: 3_000 })).toBeTruthy()
  expect(await screen.findByText('None. We pay it.', {}, { timeout: 3_000 })).toBeTruthy()
  expect(p.passkeys.read).not.toHaveBeenCalled()
})

test('an address cannot pay itself even before an amount is typed', async () => {
  const p = await walletPage()
  render(<WhoPage />, { wrapper: p.wrapper })
  await userEvent.setup().type(screen.getByRole('textbox'), OWNER)
  expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull()
  expect(screen.getByText(/already yours|own address|your own/i)).toBeTruthy()
})

test('a review asks the real passkey only after a keyboard approval and hands over one payment', async () => {
  const p = await walletPage()
  await p.wallet.prepare(what)
  const paid = vi.fn()
  render(review(paid), { wrapper: p.wrapper })
  const button = screen.getByRole('button', { name: 'Slide to pay' })
  await waitFor(() => expect(button.hasAttribute('disabled')).toBe(false), { timeout: 3_000 })
  button.focus()
  await userEvent.setup().keyboard('{Enter}')
  await waitFor(() => expect(paid).toHaveBeenCalledOnce(), { timeout: 3_000 })
  expect(p.passkeys.read).toHaveBeenCalledOnce()
  expect(p.handed).toHaveLength(1)
  expect(p.wallet.get().actions[0]?.what).toEqual(what)
})

test('cancelling a passkey leaves a payment unsigned and puts its approval back', async () => {
  const p = await walletPage()
  await p.wallet.prepare(what)
  p.cancel()
  render(review(), { wrapper: p.wrapper })
  const button = screen.getByRole('button', { name: 'Slide to pay' })
  await waitFor(() => expect(button.hasAttribute('disabled')).toBe(false), { timeout: 3_000 })
  button.focus()
  await userEvent.setup().keyboard('{Enter}')
  expect(await screen.findByText(/Nothing was sent/, {}, { timeout: 3_000 })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Slide to pay' }).hasAttribute('disabled')).toBe(false)
  expect(p.handed).toHaveLength(0)
})

test('a lost connection on the review disables approval before anything can leave', async () => {
  const p = await walletPage()
  act(() => onlineManager.setOnline(false))
  render(review(), { wrapper: p.wrapper })
  expect(screen.getByRole('button', { name: 'You’re offline' }).hasAttribute('disabled')).toBe(true)
  expect(p.handed).toHaveLength(0)
  act(() => onlineManager.setOnline(true))
})

test('a refusal during the dry run says that nothing was sent and offers no approval', async () => {
  const p = await walletPage()
  p.network.state.error = 'Error(Auth, InvalidInput)'
  render(review(), { wrapper: p.wrapper })
  expect(await screen.findByText('Nothing was sent.', { exact: false }, { timeout: 3_000 })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Slide to pay' })).toBeNull()
  expect(p.passkeys.read).not.toHaveBeenCalled()
})

test('a payment whose server has not answered stays on its way until Stellar sees it', async () => {
  const p = await walletPage()
  const prepared = await p.wallet.prepare(what)
  const id = await p.wallet.pay(prepared)
  render(<Following id={id} />, { wrapper: p.wrapper })
  expect(screen.queryByText('Arrived')).toBeNull()
  expect(screen.queryByText('Didn’t go through')).toBeNull()
  await act(async () => {
    p.arrived(id)
    await Promise.resolve()
  })
  await waitFor(() => expect(p.wallet.get().actions[0]?.state).toBe('done'), { timeout: 3_000 })
  expect(screen.getByText('Arrived')).toBeTruthy()
})

test('a finished payment reopened later shows its receipt and its exact amount', async () => {
  const base = begin(
    {
      network: 'testnet',
      owner: OWNER,
      what,
      job: {
        id: 'receipt',
        network: 'testnet',
        call: '',
        approvals: [],
        proof: { by: 'mark', guard: TO, made: 100, until: 124, random: '00' },
      },
    },
    Date.now(),
  )
  const p = await walletPage([{ ...base, state: 'done', end: { block: 101 } }])
  render(<Following id="receipt" />, { wrapper: p.wrapper })
  expect(await screen.findByText(/You paid/, {}, { timeout: 3_000 })).toBeTruthy()
  expect(screen.getByText('−12.5 XLM')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy()
})

test('a payment refused publicly is still being checked while its approval can land', async () => {
  const a = begin(
    {
      network: 'testnet',
      owner: OWNER,
      what,
      job: {
        id: 'checking',
        network: 'testnet',
        call: '',
        approvals: [],
        proof: { by: 'mark', guard: TO, made: 100, until: 124, random: '00' },
      },
    },
    Date.now(),
  )
  const p = await walletPage([{ ...a, state: 'checking', no: { code: 'busy' }, sent: 'hash' } as Action])
  render(<Following id="checking" />, { wrapper: p.wrapper })
  expect(screen.getByText(/Still checking/)).toBeTruthy()
  expect(screen.queryByText('Didn’t go through')).toBeNull()
})

test('a short slide and a mouse click cannot approve money but a full slide does once', async () => {
  const yes = vi.fn()
  render(<Slide says="Slide to pay" off={false} busy={false} onYes={yes} />)
  const button = screen.getByRole('button')
  // Its knob is as wide as the track is high, so there are 236 to go.
  Object.defineProperties(button.parentElement, { offsetWidth: { value: 300 }, offsetHeight: { value: 64 } })
  const user = userEvent.setup()
  await user.click(button)
  expect(yes).not.toHaveBeenCalled()
  await user.pointer([
    { target: button, keys: '[MouseLeft>]', coords: { clientX: 0 } },
    { coords: { clientX: 100 } },
    { keys: '[/MouseLeft]', coords: { clientX: 100 } },
  ])
  expect(yes).not.toHaveBeenCalled()
  await user.pointer([
    { target: button, keys: '[MouseLeft>]', coords: { clientX: 0 } },
    { coords: { clientX: 230 } },
    { keys: '[/MouseLeft]', coords: { clientX: 230 } },
  ])
  expect(yes).toHaveBeenCalledOnce()
  await user.keyboard('{Enter}')
  expect(yes).toHaveBeenCalledOnce()
})

test('the lost connection page becomes usable again when the connection returns', async () => {
  onlineManager.setOnline(false)
  render(<NotHere />)
  const retry = screen.getByRole('button', { name: 'Try again' })
  expect(retry.hasAttribute('disabled')).toBe(true)
  expect(screen.getByText('You’re offline')).toBeTruthy()
  act(() => onlineManager.setOnline(true))
  expect(retry.hasAttribute('disabled')).toBe(false)
  expect(screen.getByText('Your money is fine.')).toBeTruthy()
})

test('clearing the amount takes away the way to approve a payment', async () => {
  const p = await walletPage()
  writeWho(`testnet ${OWNER}`, TO, { amount: '2' })
  render(<NotePage step="amount" />, { wrapper: p.wrapper })
  await userEvent.setup().clear(screen.getByRole('textbox', { name: 'Amount in XLM' }))
  expect(screen.getByRole('button', { name: 'Enter an amount' }).hasAttribute('disabled')).toBe(true)
})
