import { flushSync } from 'react-dom'

/** The other light comes out of whatever was pressed, as far as the corners. */
export function opensFrom(pressed: HTMLElement, change: () => void) {
  const { dataset, style } = document.documentElement
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !document.startViewTransition) return change()
  const { left, top, width, height } = pressed.getBoundingClientRect()
  style.setProperty('--x', `${left + width / 2}px`)
  style.setProperty('--y', `${top + height / 2}px`)
  dataset.goes = 'light'
  const over = () => void delete dataset.goes
  document.startViewTransition(() => flushSync(change)).finished.then(over, over)
}
