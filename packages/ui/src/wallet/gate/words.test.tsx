import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { walletPage } from '../../test/wallet.tsx'
import { useTyped, WordsField } from './words.tsx'

const ALL = `${'abandon '.repeat(23)}art`

function Page() {
  const of = useTyped()
  return (
    <>
      <WordsField of={of} onEnter={() => undefined}>
        They never leave this device.
      </WordsField>
      <output data-testid="typed">{of.text}</output>
    </>
  )
}
const open = async () => {
  render(<Page />, { wrapper: (await walletPage()).wrapper })
  const field = () => screen.getByRole<HTMLInputElement>('textbox')
  return {
    field,
    type: (value: string) => fireEvent.change(field(), { target: { value } }),
    typed: () => screen.getByTestId('typed').textContent,
  }
}

test('one field takes every word, so a phone never loses its keyboard between two', async () => {
  const p = await open()
  const first = p.field()
  await userEvent.setup().type(first, 'zoo apple river ')
  expect(p.typed()).toBe('zoo apple river ')
  expect(p.field()).toBe(first)
  expect(first.getAttribute('aria-label')).toBe('Word 4')
  expect(first.value).toBe('')
})

test('a letter typed before the field was emptied belongs to the next word', async () => {
  const p = await open()
  p.type('zoo ')
  // The phone hadn't taken the first word out yet, so it still comes with it.
  p.type('zoo a')
  expect(p.typed()).toBe('zoo a')
  p.type('ap')
  expect(p.typed()).toBe('zoo ap')
})

test('all the words pasted at once replace what was typed before', async () => {
  const p = await open()
  p.type('zoo ')
  p.type(ALL)
  expect(p.typed()).toBe(ALL)
})

test('with every place full, one more word is called too many, and Backspace goes back into the last one', async () => {
  const p = await open()
  p.type(ALL)
  const user = userEvent.setup()
  await user.type(p.field(), ' ')
  expect(p.field().style.opacity).toBe('0')
  await user.keyboard('zoo')
  expect(screen.getByText('That’s 25 words. A wallet has 12 or 24.')).toBeTruthy()
  await user.keyboard('{Backspace}{Backspace}{Backspace}{Backspace}')
  expect(p.typed()).toBe(ALL)
  expect(p.field().value).toBe('art')
  expect(p.field().style.opacity).toBe('')
})
