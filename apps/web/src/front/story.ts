/**
 * Three devices, one secret key and our two lines. All of it is worked out from how far they scrolled, so the same place
 * on the page is always the same moment. Where there's no key, as at the top of the page, they only stand there.
 */
import { clamp, drawn, even, glides, knock, type Line, mix, type Point } from '@stillmine/ui/wires'
import { follows, still, turned } from './moves.ts'
import { APART, type At, GROUP, HIGH, NAMES, type Name, TOGETHER } from './trio.ts'

/** Enough that a line round the largest window has no corners of its own. */
const POINTS = 420
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
/** What a secret key looks like. It's made up here each time, and its check letters are wrong: no wallet takes it. */
const EXAMPLE = Array.from({ length: 56 }, (_, i) =>
  i ? (ABC[(i * i * 5 + i * 13 + 7) % 32] as string) : 'S',
)
/** In which order its letters are found. The same every time. */
const ORDER = EXAMPLE.map((_, i) => ((i * 37 + 11) % 56) / 56)

/* ---- The shapes ---- */
const line = (f: (u: number) => Point): Line => {
  const e = even(f)
  return Array.from({ length: POINTS }, (_, i) => e(i / (POINTS - 1)))
}
interface Box extends At {
  h: number
  r: number
}
/** Round a box with round corners, from the middle of its left side and up. `out`: how far off its edge. */
function hug({ x, y, w, h, r }: Box, out: (u: number) => number): (u: number) => Point {
  const [W, H, B] = [w - 2 * r, h - 2 * r, (Math.PI / 2) * r]
  const parts = [H / 2, B, W, B, H, B, W, B, H / 2]
  const all = parts.reduce((a, b) => a + b, 0)
  const [L, R, T, D] = [x + r, x + w - r, y + r, y + h - r]
  return (u) => {
    let left = clamp(u) * all
    let at = 0
    while (at < 8 && left > (parts[at] as number)) left -= parts[at++] as number
    const f = r + out(u)
    const a = left / r
    const [cos, sin] = [f * Math.cos(a), f * Math.sin(a)]
    const places: Point[] = [
      [L - f, y + h / 2 - left],
      [L - cos, T - sin],
      [L + left, T - f],
      [R + sin, T - cos],
      [R + f, T + left],
      [R + cos, D + sin],
      [R - left, D + f],
      [L - sin, D + cos],
      [L - f, D - left],
    ]
    return places[at] as Point
  }
}
type Curve = (t: number) => Point
const curve =
  (a: Point, b: Point, c: Point, d: Point): Curve =>
  (t) => {
    const k = 1 - t
    const at = (i: 0 | 1) => k ** 3 * a[i] + 3 * k * k * t * b[i] + 3 * k * t * t * c[i] + t ** 3 * d[i]
    return [at(0), at(1)]
  }
/** One curve after another, as one line. */
const joined = (all: Curve[]) =>
  line((u) => {
    const at = clamp(u) * all.length
    const i = Math.min(all.length - 1, Math.floor(at))
    return (all[i] as Curve)(at - i)
  })
/** The lock: two waves round the whole group, and where the second crosses over the first. */
function woven(g: At, amp: number, off: number, small: boolean) {
  const box: Box = { x: g.x, y: g.y, w: g.w, h: g.w * GROUP, r: Math.max(18, g.w * 0.05) }
  const round = 2 * (box.w + box.h) - 8 * box.r + 2 * Math.PI * box.r
  const times = Math.round(round / (small ? 84 : 190) / 2) * 2
  const wave = (way: number) => line(hug(box, (u) => off + way * amp * Math.cos(u * Math.PI * 2 * times)))
  const [one, two] = [wave(1), wave(-1)]
  /** How far a point is from the line both of them wave round. */
  const far = ([x, y]: Point) => {
    const dx = Math.abs(x - box.x - box.w / 2) - box.w / 2 + box.r
    const dy = Math.abs(y - box.y - box.h / 2) - box.h / 2 + box.r
    return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - box.r - off
  }
  const meets: number[] = []
  for (let i = 0; i < POINTS - 1; i++)
    if (far(two[i] as Point) < 0 !== far(two[i + 1] as Point) < 0) meets.push(i)
  return { one, two, meets: meets.filter((_, i) => i % 2) }
}

/* ---- The moments. `pace` says how many screens they scroll for one. ---- */
const T = {
  opens: [0.12, 0.8],
  finds: [1.12, 1.95],
  shuts: [2.25, 2.85],
  hits: [2.85, 3.12],
  falls: 3.62,
  turns: [3.95, 4.45],
  ends: 4.9,
} as const
/** From when until when each sentence stands there. */
const SAID = [
  [-1, 0.26],
  [0.52, 1.12],
  [1.17, 2.28],
  [2.7, 3.93],
  [4, 99],
] as const
/** Without movement there's one still picture for each of them. */
const STILLS = [0, 1, 2.1, 3.7, 4.9]

/** Tells the story on what's inside `tale`, until it's told to stop. */
export function tells(tale: HTMLElement): () => void {
  const $ = <E extends Element = HTMLElement>(q: string) => tale.querySelector(q) as unknown as E
  const [stage, trio, note] = [$('.stage'), $('.trio'), $('.card-note')]
  const card = tale.querySelector<HTMLElement>('.card')
  const says = [...tale.querySelectorAll<HTMLElement>('.says')]
  const letters = [...tale.querySelectorAll<HTMLElement>('.front i')]
  const devices = NAMES.map((n) => $(`.t-${n}`))
  const [wireB, wireA, wireOver] = [
    $<SVGPathElement>('.w-b'),
    $<SVGPathElement>('.w-a'),
    $<SVGPathElement>('.w-o'),
  ]

  /** Where everything stands on a screen this large. */
  function place() {
    const [W, H] = [stage.clientWidth, stage.clientHeight]
    const small = W < 900
    const wide = W >= 600
    const M = small ? (wide ? 40 : 20) : Math.max(48, Math.min((W - 1280) / 2, W * 0.1), (W - 1800) / 2)
    const thick = small ? (wide ? 14 : 10) : 21
    const amp = small ? (wide ? 13 : 9) : 24
    const off = amp * 0.55 + thick / 2 + (small ? 5 : 11)
    /** How much room the lock needs round what's in it. */
    const reach = off + amp + thick / 2
    let [first, tight, apart, cw, cx, cy]: [At, At, Record<Name, At>, number, number, number] = [
      { x: 0, y: 0, w: 0 },
      { x: 0, y: 0, w: 0 },
      APART,
      0,
      0,
      0,
    ]
    if (small) {
      const hero = says[0] as HTMLElement
      const others = Math.max(0, ...says.slice(1, 4).map((el) => el.offsetHeight))
      // All of it can be seen before they scroll, with the strip still there.
      const [top, floor] = [
        hero.offsetTop + hero.offsetHeight,
        H - (document.querySelector<HTMLElement>('.strip')?.offsetHeight ?? 0),
      ]
      const w = Math.min(W - 2 * reach - 12, 600, Math.max(190, (floor - top - 2 * reach - 26) / GROUP))
      const spare = Math.max(0, floor - top - 2 * reach - w * GROUP - 16)
      first = { x: (W - w) / 2, y: top + 8 + reach + spare * 0.5, w }
      cw = Math.min(W - 2 * M, 460, H * 0.46)
      const over = Math.max(0, H - 76 - others - 18 - cw * 0.365 - W * 1.02)
      cy = 76 + others + 18 + over * 0.4
      cx = (W - cw) / 2
      const low = cy + cw * 0.365
      // Three that stand apart: the phone on the left, the browser over on the right, and the extension under it.
      const [t, d] = [low + 36, Math.min(H - 14, low + 36 + W * 0.98)]
      const [side, room] = [wide ? 56 : 16, d - t]
      const phone = Math.min((room * 0.7) / HIGH.phone, W * 0.25)
      const win = Math.min(W - 2 * side - phone - 32, (room * 0.6) / HIGH.win)
      const pop = Math.min((room - win * HIGH.win - 16) / HIGH.pop, W * 0.24)
      apart = {
        win: { x: W - side - win, y: t, w: win },
        phone: { x: side, y: d - phone * HIGH.phone - room * 0.03, w: phone },
        pop: { x: W - side - pop, y: d - pop * HIGH.pop, w: pop },
      }
      const last = Math.min(W - 2 * reach - 12, 600, (H - low - 44 - 2 * reach - 12) / GROUP)
      const free = Math.max(0, H - low - 56 - 2 * reach - last * GROUP)
      tight = { x: (W - last) / 2, y: low + 44 + reach + free * 0.4, w: last }
    } else {
      const w = Math.min(W * 0.41, (H - 2 * reach - 96) / GROUP, 900)
      first = tight = {
        x: W - Math.max(16, M * 0.4) - reach - w,
        y: H * 0.515 - (w * GROUP) / 2,
        w,
      }
      apart = Object.fromEntries(
        NAMES.map((n) => {
          const { x, y, w: own } = APART[n]
          return [n, { x: tight.x + x * w, y: tight.y + y * w, w: own * w }]
        }),
      ) as Record<Name, At>
      cx = M
      cw = Math.min(540, apart.phone.x - M - Math.max(130, W * 0.1))
      cy = H * 0.565
    }
    const ch = cw * 0.365
    const { phone: P, win: B, pop: O } = apart
    const [right, mid] = [P.x + P.w, P.x + P.w / 2]
    const y2 = P.y + P.w * HIGH.phone * (small ? 0.72 : 0.64)
    const [under, y3] = [B.y + B.w * HIGH.win, O.y + O.w * HIGH.pop * 0.5]
    const [xa, xb] = [B.x + B.w * (small ? 0.2 : 0.26), B.x + B.w * (small ? 0.46 : 0.58)]
    const [kx, ky] = [cx + cw, cy + ch / 2]
    // The key's wire goes through all three: the same key opens every one of them.
    const wire = joined([
      ...(small
        ? [
            curve([mid + 26, cy + ch - 6], [mid + 26, cy + ch + 40], [mid, P.y - 46], [mid, P.y + 8]),
            curve([mid, P.y + 8], [mid, P.y + 60], [mid, y2], [right - 4, y2]),
          ]
        : [
            curve(
              [kx - 10, ky],
              [mix(kx, P.x, 0.62), ky + 70],
              [mix(kx, P.x, 0.38), ky - 70],
              [P.x + 10, ky],
            ),
            curve([P.x + 10, ky], [mid - 10, ky + 30], [mid + 10, y2], [right - 4, y2]),
          ]),
      curve([right - 4, y2], [mix(right, xa, 0.8), y2], [xa, mix(under, y2, 0.7)], [xa, under - 8]),
      curve([xa, under - 8], [xa, under - B.w * 0.3], [xb, under - B.w * 0.3], [xb, under - 8]),
      curve([xb, under - 8], [xb, mix(under, y3, 0.8)], [mix(xb, O.x, 0.35), y3], [O.x + 12, y3]),
    ])
    return {
      ...{ W, H, small, M, first, tight, apart, cw, ch, cx, cy, thick, off, reach, wire },
      ...{ lock: woven(first, amp, off, small), last: woven(tight, amp, off, small) },
      ...{ pace: small ? 0.56 : 0.84, over: turned() },
    }
  }
  let L = place()

  /** Where the lines are: round all three, or one wire from the key through each of them. */
  function wires(p: number) {
    const open = glides(p, ...T.opens)
    const shut = glides(p, ...T.shuts)
    const t = shut > 0 ? 1 - shut : open
    const { one, two } = shut > 0 ? L.last : L.lock
    if (t <= 0) return { a: one, b: two, lock: 1 }
    if (t >= 1) return { a: L.wire, b: L.wire, lock: 0 }
    // Each line lets go from one end to the other, and never leaves the room the two shapes take up between them.
    const goes = (l: Line, back: boolean): Line =>
      l.map(([x, y], i) => {
        const [tx, ty] = L.wire[i] as Point
        const u = i / (POINTS - 1)
        const late = (back ? 1 - u : u) * 0.34
        const own = glides(t, late, 0.66 + late)
        return [mix(x, tx, own), mix(y, ty, own)]
      })
    return { a: goes(one, false), b: goes(two, true), lock: clamp(1 - t * 3.4) }
  }

  /** What hits it leaves a dent for a moment. */
  function dented(l: Line, much: number): Line {
    if (!much) return l
    const [hx, hy] = L.small ? [L.W / 2, L.tight.y - L.off] : [L.tight.x - L.off, L.cy + L.ch / 2]
    const wide = L.small ? 60 : 110
    return l.map(([x, y]) => {
      const k = much * Math.exp(-((Math.hypot(x - hx, y - hy) / wide) ** 2))
      return L.small ? [x, y + k] : [x + k, y]
    })
  }
  const seen = (l: Line) => drawn(L.over ? l.map(([x, y]): Point => [L.W - x, y]) : l)

  function draw(p: number) {
    const { W, H, small } = L
    const open = glides(p, ...T.opens)
    const shut = glides(p, ...T.shuts)
    const greys = clamp(open * (1 - shut) * 3 - 1).toFixed(3)
    if (stage.style.getPropertyValue('--greys') !== greys) stage.style.setProperty('--greys', greys)
    // The header takes its colour from here.
    const place = Number(greys) > 0.5 ? 'off' : 'yellow'
    if (tale.dataset.place !== place) tale.dataset.place = place

    const since = clamp((p - T.hits[1]) / (T.falls - T.hits[1]))
    const dent = p > T.hits[1] ? (small ? 9 : 17) * knock(since * 760, 0) * 1.5 : 0

    const { a, b, lock } = wires(p)
    const [da, db] = [dented(a, dent), dented(b, dent)]
    wireB.setAttribute('d', seen(db))
    wireA.setAttribute('d', seen(da))
    let over = ''
    if (lock > 0.02) {
      const [q, r] = [b[0] as Point, b[1] as Point]
      const step = Math.max(1, Math.hypot(r[0] - q[0], r[1] - q[1]))
      const reach = Math.max(2, Math.round(((small ? 20 : 46) * lock) / step))
      for (const i of (shut > 0 ? L.last : L.lock).meets)
        over += seen(
          Array.from(
            { length: reach * 2 + 1 },
            (_, k) => db[(i - reach + k + POINTS - 1) % (POINTS - 1)] as Point,
          ),
        )
    }
    wireOver.setAttribute('d', over)

    // Locked, they stand together. Let go, they drift apart, one after the other.
    const near = shut > 0 ? L.tight : L.first
    NAMES.forEach((n, i) => {
      const later = i * (shut > 0 ? 0.05 : 0.06)
      const away =
        shut > 0
          ? 1 - glides(p, T.shuts[0] + later, T.shuts[1] - 0.1 + later)
          : glides(p, T.opens[0] + later, T.opens[1] - 0.12 + later)
      const [from, to, own] = [TOGETHER[n], L.apart[n], TOGETHER[n].w * L.first.w]
      const x = mix(near.x + from.x * near.w, to.x, away) + (small ? 0 : dent * 0.35)
      const y = mix(near.y + from.y * near.w, to.y, away) + (small ? dent * 0.35 : 0)
      const w = mix(from.w * near.w, to.w, away)
      ;(devices[i] as HTMLElement).style.transform =
        `translate(${L.over ? W - x - w : x}px, ${y}px) scale(${w / own})`
    })

    says.forEach((el, i) => {
      const [from, to] = SAID[i] as readonly [number, number]
      const on = p >= from && p < to
      el.classList.toggle('on', on)
      el.inert = !on
    })
    if (!card) return
    // The card: it comes, it's found out, it flies at the lock, it's thrown back, and it turns round.
    const comes = glides(p, 0.3, 0.84)
    const flies = clamp((p - T.hits[0]) / (T.hits[1] - T.hits[0])) ** 2.2
    const round = glides(p, ...T.turns)
    const [toX, toY] = small ? [0, L.tight.y - L.reach - L.cy - L.ch] : [L.tight.x - L.reach - L.cx - L.cw, 0]
    const back = 1 - (1 - since) ** 3
    const lies = 1 - round
    // It's thrown up a little, and never over the sentence above it.
    const arc = small ? 0 : 28 * Math.sin(Math.PI * back) * (1 - back * 0.2)
    const x = since > 0 ? mix(toX, small ? -8 : -26, back) * lies : toX * flies
    const y = since > 0 ? (mix(toY, small ? L.cw * 0.035 : 46, back) - arc) * lies : toY * flies
    const tilt = (since > 0 ? (small ? -5 : -9) * back : 0) * lies * (L.over ? -1 : 1)
    // On a phone there's no room to come from below without covering the balance, so it opens in its place.
    const rises = small ? 0 : (1 - comes) * (H - L.cy + 40)
    const at = L.cx + x
    card.style.transform = `translate(${L.over ? W - at - L.cw : at}px, ${L.cy + y + rises}px) rotate(${tilt}deg) rotateX(${round * 180}deg) scale(${small ? mix(0.6, 1, comes) : 1})`
    card.style.opacity = small ? String(clamp(comes * 2.5)) : '1'
    card.style.visibility = comes > 0 ? 'visible' : 'hidden'

    const found = clamp((p - T.finds[0]) / (T.finds[1] - T.finds[0]))
    letters.forEach((el, i) => {
      const its = i ? 0.06 + (ORDER[i] as number) * 0.86 : 0
      const is = found >= its + 0.08 || (!i && comes > 0) ? 'yes' : found > its ? 'maybe' : 'no'
      const tries = ABC[(Math.floor(found * 170) + i * 7) % 32] as string
      const reads = is === 'yes' ? (EXAMPLE[i] as string) : is === 'maybe' ? tries : ''
      if (el.dataset.is !== is) el.dataset.is = is
      if (el.textContent !== reads) el.textContent = reads
    })
    note.dataset.says = p > 1 && p < T.hits[0] ? 'key' : p > T.turns[1] ? 'address' : ''
  }

  let last = -1
  function moves(force = false) {
    let p = card ? clamp((scrollY - tale.offsetTop) / (L.H * L.pace * T.ends)) * T.ends : 0
    if (still()) p = STILLS.reduce((a, b) => (Math.abs(b - p) < Math.abs(a - p) ? b : a))
    if (force || p !== last) draw(p)
    last = p
  }
  function fits() {
    L = place()
    const { style } = stage
    style.setProperty('--thick', `${L.thick}px`)
    style.setProperty('--says', `${L.tight.x - L.reach - L.M - 24}px`)
    style.setProperty('--card', `${L.cy}px`)
    tale.style.height = `${L.H * (card ? T.ends * L.pace + 1 : 1)}px`
    trio.style.width = `${L.first.w}px`
    moves(true)
    if (!card) return
    Object.assign(card.style, {
      width: `${L.cw}px`,
      height: `${L.ch}px`,
      fontSize: `${L.cw * 0.054}px`,
    })
    const [near, far] = L.small === L.over ? ['left', 'right'] : ['right', 'left']
    Object.assign(note.style, { [near]: `${L.cx + 4}px`, [far]: '', top: `${L.cy + L.ch + 14}px` })
  }
  return follows({ fits, moves: () => moves() }, [stage, ...says])
}
