import { wordsOf } from '@stillmine/core/keys/words'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { walletPage } from '../../test/wallet.tsx'
import { useWhole } from '../whole.ts'
import { Checked, Written } from './sheet-of-words.tsx'

const all = wordsOf(Uint8Array.from({ length: 32 }, (_, i) => i)).split(' ')
const noop = () => {}

test('backup words stay out of the document until the person opens their cover', async () => {
  const p = await walletPage()
  render(<Written all={all} title="Your backup words" says="Keep them safe" onBack={noop} onDone={noop} />, {
    wrapper: p.wrapper,
  })
  expect(screen.queryByText(all[0] ?? '')).toBeNull()
  const button = screen.getByRole('button', { name: 'Hold to see them' })
  button.focus()
  await userEvent.setup().keyboard('{Enter}')
  expect(screen.getAllByText(all[0] ?? '').length).toBeGreaterThan(0)
  act(() => window.dispatchEvent(new Event('blur')))
  expect(screen.queryByText(all[0] ?? '')).toBeNull()
  expect(screen.getByRole('button', { name: 'Hold to see them' })).toBeTruthy()
})

test('copying backup words clears the clipboard once they are saved', async () => {
  const p = await walletPage()
  const user = userEvent.setup()
  const copy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
  const done = vi.fn()
  render(<Written all={all} title="Your backup words" says="Keep them safe" onBack={noop} onDone={done} />, {
    wrapper: p.wrapper,
  })
  await user.click(screen.getByRole('button', { name: 'Copy' }))
  expect(copy).toHaveBeenLastCalledWith(all.join(' '))
  await user.click(screen.getByRole('button', { name: 'I saved them' }))
  expect(copy).toHaveBeenLastCalledWith('')
  expect(done).toHaveBeenCalledExactlyOnceWith(true)
})

test('a refused clipboard tells the person to write the words down and never says they were copied', async () => {
  const p = await walletPage()
  const user = userEvent.setup()
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('Denied'))
  render(<Written all={all} title="Your backup words" says="Keep them safe" onBack={noop} onDone={noop} />, {
    wrapper: p.wrapper,
  })
  await user.click(screen.getByRole('button', { name: 'Copy' }))
  expect(screen.getByText('Couldn’t copy. Write them down instead.')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'I saved them' })).toBeNull()
})

test('three correct backup answers are needed and a wrong answer cannot advance the check', async () => {
  const p = await walletPage()
  const done = vi.fn()
  render(<Checked all={all} onBack={noop} onDone={done} />, { wrapper: p.wrapper })
  await screen.findByRole('heading', { name: /Which one is word/ }, { timeout: 3_000 })
  const schedule = globalThis.setTimeout
  let advance = () => {}
  vi.spyOn(globalThis, 'setTimeout').mockImplementation((handler, ms, ...args) => {
    if (ms === 700) {
      advance = () => {
        if (typeof handler === 'function') handler(...args)
      }
      return schedule(() => {}, 0)
    }
    return schedule(handler, ms, ...args)
  })
  const user = userEvent.setup()
  for (let i = 0; i < 3; i++) {
    const heading = screen.getByRole('heading', { name: /Which one is word/ })
    const n = Number(/word (\d+)/.exec(heading.textContent ?? '')?.[1])
    expect(n).toBeGreaterThan(0)
    const right = all[n - 1] ?? ''
    if (i === 0) {
      const wrong = screen
        .getAllByRole('button')
        .find((b) => all.includes(b.textContent ?? '') && b.textContent !== right)
      if (!wrong) throw new Error('No alternative answer')
      await user.click(wrong)
      expect(screen.getByRole('alert').textContent).toContain(`isn’t word ${n}`)
      expect(done).not.toHaveBeenCalled()
    }
    await user.click(screen.getByRole('button', { name: right }))
    expect(done).not.toHaveBeenCalled()
    act(advance)
  }
  expect(done).toHaveBeenCalledOnce()
})

function Whole({ text }: { text: string }) {
  const w = useWhole(text)
  return (
    <main className="sc">
      <p>{text}</p>
      <span ref={w.end} data-testid="end" />
      <footer>
        <button type="button" onClick={w.down}>
          {w.seen ? 'Approve' : 'Read the rest'}
        </button>
      </footer>
    </main>
  )
}

test('approval waits for the end of what is being read and a changed payment must be read again', async () => {
  let end = 300
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return { top: this.dataset.testid === 'end' ? end : 100 } as DOMRect
  })
  const page = render(<Whole text="First payment" />)
  expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()
  end = 100
  await userEvent.setup().click(screen.getByRole('button', { name: 'Read the rest' }))
  expect(screen.getByRole('button', { name: 'Approve' })).toBeTruthy()
  end = 300
  page.rerender(<Whole text="Another payment" />)
  expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()
})
