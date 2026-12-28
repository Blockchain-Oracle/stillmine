import { flushSync } from 'react-dom'
import { placed, RING } from './wallet/gate/wires.ts'

const STEPS = 14
/** One line of our mark, this large, around a point: enough of its points to look round. */
const around = (x: number, y: number, r: number, turn: number) =>
  `polygon(${placed(RING, r, turn)
    .filter((_, i) => i % 3 === 0)
    .map(([a, b]) => `${(a - 150 + x).toFixed(1)}px ${(b - 150 + y).toFixed(1)}px`)
    .join()})`

/**
 * The other light, or the other language, comes out of whatever was pressed, as far as the corners. It opens in the
 * shape of our mark, turning as it grows.
 */
export async function opensFrom(pressed: HTMLElement, change: () => unknown) {
  const html = document.documentElement
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !document.startViewTransition) {
    await change()
    return
  }
  const { left, top, width, height } = pressed.getBoundingClientRect()
  const [x, y] = [left + width / 2, top + height / 2]
  // Where a wave comes in, the line stands nearest to the middle. There too it has to pass the farthest corner.
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) / 0.74
  html.dataset.goes = 'light'
  const over = () => void delete html.dataset.goes
  const moves = document.startViewTransition(async () => {
    await flushSync(change)
    // What came later than the press is drawn as well.
    flushSync(() => undefined)
  })
  moves.finished.then(over, over)
  moves.ready.then(
    () =>
      html.animate(
        Array.from({ length: STEPS + 1 }, (_, i) => ({
          clipPath: around(x, y, (far * i) / STEPS, (i / STEPS - 1) * 1.5),
        })),
        {
          duration: 780,
          easing: 'cubic-bezier(0.5, 0, 0.2, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      ),
    () => undefined,
  )
  await moves.updateCallbackDone
}
