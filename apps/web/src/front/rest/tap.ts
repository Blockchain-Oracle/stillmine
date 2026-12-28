/** Two phones come together, and the money goes from one to the other. */
import { clamp, drawn, glides, mix, placed, RING } from '@stillmine/ui/wires'
import { follows, still, turned } from '../moves.ts'

/** By when they touch, by when it's checked, and from when until when the coin is on its way. */
const T = { meets: 0.3, checks: 0.46, leaves: 0.6, lands: 0.8 } as const
const RINGS = [0, 0.07, 0.14]
export const WAVE = drawn(placed(RING, 100))

export function taps(tap: HTMLElement): () => void {
  const $ = (q: string) => tap.querySelector(q) as HTMLElement
  const [stage, two, coin] = [$('.tap-in'), $('.tap-two'), $('.tap-coin')]
  const rings = [...tap.querySelectorAll<SVGElement>('.tap-ring')]
  let last = -1

  function draw(p: number) {
    const near = glides(p, 0.02, T.meets)
    const paid = glides(p, T.lands, 0.94)
    two.style.setProperty('--far', (1 - near).toFixed(3))
    // They lean to each other for as long as they talk.
    two.style.setProperty('--lean', (near * (1 - paid)).toFixed(3))
    stage.dataset.step = String(p < T.meets ? 0 : p < T.checks ? 1 : p < T.lands ? 2 : 3)
    rings.forEach((ring, i) => {
      const u = clamp((p - T.meets + 0.02 - (RINGS[i] as number)) / 0.3)
      ring.style.transform = `scale(${mix(0.08, 1.2, 1 - (1 - u) ** 2)})`
      ring.style.opacity = String(u && u < 1 ? (1 - u) ** 1.4 : 0)
    })
    const u = glides(p, T.leaves, T.lands)
    const [w, h] = [two.clientWidth, two.clientHeight]
    const x = mix(0.21, 0.79, turned() ? 1 - u : u) * w
    const y = (0.44 - 0.42 * Math.sin(Math.PI * u)) * h
    const is = Math.min(glides(p, T.leaves - 0.05, T.leaves), 1 - glides(p, T.lands - 0.04, T.lands))
    coin.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${(turned() ? -1 : 1) * u * 360}deg) scale(${is})`
  }
  function moves(force = false) {
    const long = tap.clientHeight - stage.clientHeight
    const p = still() ? 1 : clamp(-tap.getBoundingClientRect().top / Math.max(1, long))
    if (force || p !== last) draw(p)
    last = p
  }
  return follows({ fits: () => moves(true), moves: () => moves() }, [stage, two])
}
