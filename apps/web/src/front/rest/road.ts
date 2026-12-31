/**
 * One line runs through pages of the wallet, and one coin travels on it and does what each page does. It stays over the
 * words, so it never crosses what they read.
 */
import { clamp, drawn, glides, mix, type Point } from '@stillmine/ui/wires'
import { follows, still, turned } from '../moves.ts'

const smooth = (p: number) => clamp(p) ** 2 * (3 - 2 * clamp(p))
/** The loop of a payment, from the wallet's own first page. */
const loop = (x0: number, x1: number, y: number, R: number) =>
  Array.from({ length: 121 }, (_, i): Point => {
    const u = i / 120
    const r = R * smooth(u / 0.4) * smooth((1 - u) / 0.4)
    const round = smooth((u - 0.12) / 0.76) * Math.PI * 2
    return [mix(x0, x1, u) + r * Math.sin(round), y - r + r * Math.cos(round)]
  })

/** Up stairs that get higher each time, as a long does with its times. From the right to the left. */
function stairs(x0: number, x1: number, low: number, to: number) {
  const [run, all] = [(x0 - x1) / 3, low - to]
  let [d, x, y] = ['', x0, low]
  for (const part of [0.2, 0.32, 0.48]) {
    const [next, up] = [x - run, all * part]
    const c = Math.min(26, up / 2, run / 2)
    d += `L${next + c} ${y}Q${next} ${y} ${next} ${y - c}L${next} ${y - up + c}Q${next} ${y - up} ${next - c} ${y - up}`
    ;[x, y] = [next, y - up]
  }
  return d
}
/** How a price goes: how far along, and how high, from 0 to 1. It ends higher than it began. */
const PRICE = [
  [0.13, 0.36],
  [0.24, 0.2],
  [0.4, 0.62],
  [0.52, 0.42],
  [0.64, 0.56],
  [0.8, 0.12],
  [1, 0.78],
] as const

export type Way = 'pay' | 'swap' | 'earn' | 'long' | 'round' | 'copy'

interface Stop {
  from: number
  /** Where it's in the device, and where it leaves this page. */
  into: number
  out: number
  top: number
  high: number
}

export function rides(road: HTMLElement): () => void {
  const $ = <E extends Element = HTMLElement>(q: string, from: Element = road) =>
    from.querySelector(q) as unknown as E
  const [svg, coin] = [$<SVGSVGElement>('.way'), $('.coin')]
  const [all, gone] = [$<SVGPathElement>('.way-all'), $<SVGPathElement>('.way-gone')]
  const colours = [...road.querySelectorAll('stop')]
  const pans = [...road.querySelectorAll<HTMLElement>('.pan')].map((pan) => ({
    way: pan.dataset.way as Way,
    ...{ pan, inside: $('.pan-in', pan), trio: $('.trio', pan), says: $('h2', pan) },
    front: $('.trio > [data-front]', pan),
  }))
  const swaps = pans.findIndex((p) => p.way === 'swap')
  let stops: Stop[] = []
  let whole = 1

  function fits() {
    const o = road.getBoundingClientRect()
    const [W, H, over] = [road.clientWidth, road.clientHeight, turned()]
    /** Everything is worked out from the left. In Arabic both the page and this are turned over. */
    const box = (e: Element) => {
      const { left, right, top, bottom } = e.getBoundingClientRect()
      const [l, r] = [left - o.left, right - o.left]
      return { l: over ? W - r : l, r: over ? W - l : r, t: top - o.top, b: bottom - o.top }
    }
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`)
    svg.querySelector('linearGradient')?.setAttribute('y2', String(H))
    const probe = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    const long = (d: string) => {
      probe.setAttribute('d', d)
      return probe.getTotalLength()
    }
    let [d, before] = ['', 0]
    stops = []
    pans.forEach(({ way, pan, inside, trio, says, front }, i) => {
      const [{ t: top, b: end }, s, f, t] = [box(pan), box(trio), box(front), box(says)]
      const [high, words, under] = [end - top, t.t, t.b]
      // It goes in behind the three, and comes out under the one in front.
      const mid = (f.l + f.r) / 2
      const start = d ? long(d) : 0
      colours[i * 2]?.setAttribute('offset', String(top / H))
      colours[i * 2 + 1]?.setAttribute('offset', String(end / H))
      if (W >= 900 && !d && way !== 'pay') {
        before = t.l + 70
        d = `M${before} ${top - 40}L${before} ${top}`
      }
      if (W < 900) {
        // Out at the side before the words begin, and back in under them.
        d += d
          ? `C${before} ${top + 74} ${W + 34} ${top + 8} ${W + 34} ${words + 10}L${W + 34} ${under - 34}`
          : `M${W + 30} ${top - 40}L${W + 30} ${under - 30}`
        d += `C${W + 34} ${under + 64} ${mid} ${s.t - 96} ${mid} ${s.t + 40}`
      } else if (way === 'pay') {
        const [x0, low] = [t.l + 70, words - 56]
        const R = Math.min(118, (low - top) * 0.27)
        d = `M${x0} ${top - 40}L${x0} ${low - 150}C${x0} ${low - 40} ${x0 + 30} ${low} ${x0 + 130} ${low}`
        d += drawn(loop(x0 + 130, s.l + 50, low, R)).replace('M', 'L')
      } else if (way === 'swap') {
        // Out to the right over the words, round, and back into the extension.
        const [y1, y2] = [top + (words - top) * 0.26, words - 76]
        const R = (y2 - y1) / 2
        const side = parseFloat(getComputedStyle(inside).paddingInlineEnd)
        const far = Math.max(before + 170, W - side - R - 10)
        d += `C${before} ${mix(top, y1, 0.75)} ${before + 34} ${y1} ${before + 130} ${y1}L${far} ${y1}`
        d += `C${far + R * 1.34} ${y1} ${far + R * 1.34} ${y2} ${far} ${y2}L${s.r - 50} ${y2}`
      } else if (way === 'long') {
        // A long: out to the right and down, up the stairs until it's over the three, and into them from above.
        const [low, to] = [words - 70, Math.max(top + 70, s.t - 96)]
        const side = parseFloat(getComputedStyle(inside).paddingInlineEnd)
        const [far, r, into] = [Math.max(before + 150, W - side - 60), 64, s.r - 130]
        d += `C${before} ${mix(top, low, 0.24)} ${far} ${mix(top, low, 0.1)} ${far} ${mix(top, low, 0.56)}`
        d += `L${far} ${low - r}Q${far} ${low} ${far - r} ${low}${stairs(far - r, s.r + 46, low, to)}`
        d += `L${into + r} ${to}Q${into} ${to} ${into} ${to + r}L${into} ${s.t + 60}`
      } else if (way === 'round') {
        // A round: it jumps about as a price does, and ends up.
        const [x0, low, high] = [t.l + 40, words - 70, top + (words - top) * 0.2]
        d += `C${before} ${mix(top, low, 0.3)} ${x0} ${mix(top, low, 0.2)} ${x0} ${mix(top, low, 0.6)}`
        for (const [along, up] of PRICE) d += `L${mix(x0, s.l + 50, along)} ${mix(low, high, up)}`
      } else if (way === 'copy') {
        // Somebody's trade, and then the same one again.
        const low = words - 62
        const side = parseFloat(getComputedStyle(inside).paddingInlineEnd)
        const [far, to] = [Math.max(before + 120, W - side - 40), s.r - 50]
        const [half, R] = [(far - 70 + to) / 2, Math.min(84, (low - top) * 0.2, (far - to) * 0.14)]
        d += `C${before} ${mix(top, low, 0.3)} ${far} ${mix(top, low, 0.12)} ${far} ${mix(top, low, 0.62)}`
        d += `L${far} ${low - 70}Q${far} ${low} ${far - 70} ${low}`
        const once = loop(0, far - 70 - half, low, R)
        for (const from of [far - 70, half])
          d += drawn(once.map(([x, y]): Point => [from - x, y])).replace('M', 'L')
      } else {
        // What's lent: it goes down, and comes up higher than the words.
        const [x0, low, to] = [t.l + 74, words - 76, s.t + (s.b - s.t) * 0.24]
        const x1 = x0 + 190
        const down = (part: number) => mix(top, low, part)
        d += `C${before} ${down(0.46)} ${x0} ${down(0.1)} ${x0} ${down(0.62)}`
        d += `C${x0} ${down(0.92)} ${x0 + 70} ${low} ${x1} ${low}`
        d += `C${mix(x1, s.l, 0.62)} ${low} ${mix(x1, s.l, 0.5)} ${to} ${s.l + 50} ${to}`
      }
      const into = long(d)
      if (pans[i + 1]) d += `L${mid} ${s.b - 90}L${mid} ${end}`
      before = mid
      stops.push({ from: start, into, out: long(d), top, high })
    })
    all.setAttribute('d', d)
    gone.setAttribute('d', d)
    whole = all.getTotalLength()
    gone.style.strokeDasharray = `${whole} ${whole}`
    moves()
  }

  function moves() {
    const calm = still()
    // The three come together as they rise into the page.
    for (const { pan } of pans) {
      const { top } = pan.getBoundingClientRect()
      const away = calm ? 0 : 1 - glides((innerHeight - top) / innerHeight, 0.3, 0.98)
      pan.style.setProperty('--away', away.toFixed(3))
    }
    const y = innerHeight * 0.62 - road.getBoundingClientRect().top
    // It's still on its way when the page fills the screen, and it's in the device before they leave it.
    const [goes, comes] = innerWidth < 900 ? [0.02, 0.5] : [0.14, 0.9]
    let far = 0
    for (const s of stops) {
      const p = (y - s.top) / s.high
      if (p <= 0) break
      far =
        p < 0.92
          ? mix(s.from, s.into, calm ? 1 : glides(p, goes, comes))
          : mix(s.into, s.out, clamp((p - 0.92) / 0.08))
    }
    const at = all.getPointAtLength(far)
    const x = turned() ? road.clientWidth - at.x : at.x
    gone.style.strokeDashoffset = `${whole - far}`
    coin.style.transform = `translate(${x}px, ${at.y}px) translate(-50%, -50%) rotate(${(far * 0.55).toFixed(1)}deg)`
    // It goes into the swap as lumens and comes out as dollars. Where nothing is swapped, it's dollars all along.
    coin.dataset.is = swaps < 0 || far > (stops[swaps]?.into ?? 0) - 4 ? 'usdc' : 'xlm'
  }
  return follows({ fits, moves }, [road, ...pans.map((p) => p.says)])
}
