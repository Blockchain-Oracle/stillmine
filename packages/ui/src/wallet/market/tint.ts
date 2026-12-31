/** A coin's own colour as lines and small pictures wear it. Too light for a white page, or too dark for a black one, it's shifted. */
import type { CSSProperties } from 'react'

const mix = (a: number, b: number, k: number) => a + (b - a) * k
/** From here on it's hard to see on white, and under this on black. */
const [LIGHT, DARK] = [0.78, 0.5]
export function weaves(tint: string): CSSProperties {
  const rgb = [1, 3, 5].map((i) => Number.parseInt(tint.slice(i, i + 2), 16))
  const [r = 0, g = 0, b = 0] = rgb
  const light = (r * 0.299 + g * 0.587 + b * 0.114) / 255
  const to = (end: number, k: number) => `rgb(${rgb.map((v) => Math.round(mix(v, end, k))).join(' ')})`
  return {
    '--day-weave': light > LIGHT ? to(0, 0.22) : tint,
    '--night-weave': light < DARK ? to(255, mix(0.6, 0.22, light / DARK)) : tint,
  } as CSSProperties
}
