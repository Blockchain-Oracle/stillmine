/** What a value in the look comes to on this screen: a length, a colour, a list of either. */

export interface Screen {
  /** The room the wallet has, without what a keyboard covers. */
  w: number
  h: number
  /** What the phone keeps for its own bars. */
  top: number
  bottom: number
  /** Inside something whose own size is what counts there: how large that is. */
  cw?: number
  ch?: number
}
/** How tall it is inside those bars. What the look calls a short screen goes by this. */
export const tall = (s: Screen) => s.h - s.top - s.bottom
export interface Around {
  screen: Screen
  vars: Readonly<Record<string, string>>
  /** The size of the letters here, for `em`. */
  em: number
  /** How tall a line is here, for `lh`. */
  line: number
  color: string
}

/** The words of a value, with everything in brackets kept whole. */
export function words(s: string, by: ' ' | ',' | '/' = ' '): string[] {
  const out = ['']
  let depth = 0
  for (const c of s.trim()) {
    if (c === '(') depth++
    if (c === ')') depth--
    if (!depth && (by === ' ' ? /\s/.test(c) : c === by)) out.push('')
    else out[out.length - 1] += c
  }
  return out.map((w) => w.trim()).filter(Boolean)
}

/** With every name in it replaced by what it stands for here. Nothing, when one of them stands for nothing. */
export function named(value: string, vars: Around['vars']): string | undefined {
  let s = value
  for (let i = 0; i < 40; i++) {
    const at = s.indexOf('var(')
    if (at < 0) return s
    let depth = 1
    let end = at + 4
    while (depth && end < s.length) {
      if (s[end] === '(') depth++
      if (s[end] === ')') depth--
      end++
    }
    const [name = '', ...rest] = words(s.slice(at + 4, end - 1), ',')
    const is = vars[name] ?? (rest.length ? rest.join(',') : undefined)
    if (is === undefined) return undefined
    s = s.slice(0, at) + is + s.slice(end)
  }
  return undefined
}

/** So many points, and so much of what it stands in. */
interface Length {
  px: number
  part: number
}
const UNITS: Record<string, (n: number, a: Around) => number> = {
  '': (n) => n,
  px: (n) => n,
  rem: (n) => n * 16,
  em: (n, a) => n * a.em,
  lh: (n, a) => n * a.line,
  // A nought of Host Grotesk.
  ch: (n, a) => n * a.em * 0.65,
  cqw: (n, a) => (n * (a.screen.cw ?? a.screen.w)) / 100,
  vw: (n, a) => (n * a.screen.w) / 100,
  cqh: (n, a) => (n * (a.screen.ch ?? tall(a.screen))) / 100,
  cqmin: (n, a) => (n * Math.min(a.screen.cw ?? a.screen.w, a.screen.ch ?? tall(a.screen))) / 100,
  dvh: (n, a) => (n * a.screen.h) / 100,
  vmax: (n, a) => (n * Math.max(a.screen.w, a.screen.h)) / 100,
  vh: (n, a) => (n * a.screen.h) / 100,
  ms: (n) => n,
  s: (n) => n * 1000,
  deg: (n) => n,
}
const TOKEN = /\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?[a-z%]*|[a-z-]+\(|[()+\-*/,])\s*/iy

/** Works out `calc`, `min`, `max` and `clamp`, however deep. */
export function length(value: string, a: Around): Length | undefined {
  // As much as can be, for corners that are round all the way.
  value = value.replace('infinity', '9999')
  TOKEN.lastIndex = 0
  let bad = false
  const take = () => {
    const from = TOKEN.lastIndex
    const m = TOKEN.exec(value)
    if (!m) TOKEN.lastIndex = from
    return m?.[1]
  }
  const peek = () => {
    const from = TOKEN.lastIndex
    const t = take()
    TOKEN.lastIndex = from
    return t
  }
  const one = (): Length => {
    const t = take() ?? ''
    const n = /^([+-]?[\d.]+(?:e[+-]?\d+)?)([a-z%]*)$/i.exec(t)
    if (n) {
      if (n[2] === '%') return { px: 0, part: Number(n[1]) }
      const unit = UNITS[(n[2] ?? '').toLowerCase()]
      if (unit) return { px: unit(Number(n[1]), a), part: 0 }
    } else if (t === '-') {
      const l = one()
      return { px: -l.px, part: -l.part }
    } else if (t === 'env(') {
      const end = value.indexOf(')', TOKEN.lastIndex)
      const name = value.slice(TOKEN.lastIndex, end)
      TOKEN.lastIndex = end + 1
      return { px: /-top/.test(name) ? a.screen.top : /-bottom/.test(name) ? a.screen.bottom : 0, part: 0 }
    } else if (t === '(' || t === 'calc(') return inside()[0] ?? zero
    else if (t === 'round(') {
      TOKEN.lastIndex = value.indexOf(',', TOKEN.lastIndex) + 1
      const [is = zero, step = zero] = inside()
      return { px: Math.floor(is.px / step.px) * step.px, part: 0 }
    } else if (t === 'min(' || t === 'max(' || t === 'clamp(') {
      const all = inside()
      const pick = (f: 'min' | 'max', of: Length[]): Length => {
        // A part of something can't be weighed against points before it's laid out.
        if (of.some((l) => l.part) && of.some((l) => l.px)) bad = true
        return { px: Math[f](...of.map((l) => l.px)), part: Math[f](...of.map((l) => l.part)) }
      }
      if (t !== 'clamp(') return pick(t === 'min(' ? 'min' : 'max', all)
      const [least = zero, is = zero, most = zero] = all
      return pick('max', [least, pick('min', [is, most])])
    }
    bad = true
    return zero
  }
  const times = (): Length => {
    let l = one()
    for (let t = peek(); t === '*' || t === '/'; t = peek()) {
      take()
      const r = one()
      // Whichever of the two is a plain number.
      l =
        t === '/'
          ? { px: l.px / r.px, part: l.part / r.px }
          : { px: l.px * r.px, part: l.part * r.px + r.part * l.px }
    }
    return l
  }
  const sum = (): Length => {
    let l = times()
    for (let t = peek(); t !== undefined && t !== ')' && t !== ','; t = peek()) {
      if (t === '+' || t === '-') take()
      else if (!/^[+-]/.test(t)) {
        bad = true
        return l
      }
      const r = times()
      const sign = t === '-' ? -1 : 1
      l = { px: l.px + sign * r.px, part: l.part + sign * r.part }
    }
    return l
  }
  const inside = (): Length[] => {
    const all = [sum()]
    while (peek() === ',') {
      take()
      all.push(sum())
    }
    if (take() !== ')') bad = true
    return all
  }
  const is = sum()
  if (bad || TOKEN.lastIndex < value.trimEnd().length || Number.isNaN(is.px + is.part)) return undefined
  return is
}
const zero: Length = { px: 0, part: 0 }

type Color = [r: number, g: number, b: number, a: number]
function read(c: string, a: Around): Color | undefined {
  const s = c.trim().toLowerCase()
  if (s === 'transparent') return [0, 0, 0, 0]
  if (s === 'currentcolor') return a.color.toLowerCase() === 'currentcolor' ? undefined : read(a.color, a)
  if (s.startsWith('#')) {
    const h = s.length < 6 ? [...s.slice(1)].map((x) => x + x).join('') : s.slice(1)
    const n = (i: number) => Number.parseInt(h.slice(i, i + 2), 16) / 255
    return [n(0), n(2), n(4), h.length > 6 ? n(6) : 1]
  }
  if (/^rgba?\(/.test(s)) {
    const [r = 0, g = 0, b = 0, o = 1] = (s.match(/[\d.]+/g) ?? []).map(Number)
    return [r / 255, g / 255, b / 255, o]
  }
  if (s.startsWith('color-mix(')) {
    const [way = '', ...both] = words(s.slice(10, -1), ',')
    const of = both.map((p) => {
      const part = /([\d.]+)%/.exec(p.replace(/\(.*\)/, ''))
      return { is: read(p.replace(/\s+[\d.]+%$/, ''), a), part: part ? Number(part[1]) / 100 : undefined }
    })
    const [x, y] = of
    if (!x?.is || !y?.is) return undefined
    const p = x.part ?? 1 - (y.part ?? 0.5)
    return mix(x.is, y.is, p, way.includes('oklab'))
  }
  return s === 'white' ? [1, 1, 1, 1] : s === 'black' ? [0, 0, 0, 1] : undefined
}
/** The way an eye sees it: halfway between two of these looks halfway. */
const toLab = ([r, g, b, o]: Color): Color => {
  const f = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const [x, y, z] = [f(r), f(g), f(b)]
  const l = Math.cbrt(0.4122214708 * x + 0.5363325363 * y + 0.0514459929 * z)
  const m = Math.cbrt(0.2119034982 * x + 0.6806995451 * y + 0.1073969566 * z)
  const s = Math.cbrt(0.0883024619 * x + 0.2817188376 * y + 0.6299787005 * z)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    o,
  ]
}
const fromLab = ([L, A, B, o]: Color): Color => {
  const f = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
  return [
    f(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    f(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    f(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    o,
  ]
}
function mix(x: Color, y: Color, p: number, lab: boolean): Color {
  const [m, n] = lab ? [toLab(x), toLab(y)] : [x, y]
  const o = m[3] * p + n[3] * (1 - p)
  const one = (i: 0 | 1 | 2) => (o ? (m[i] * m[3] * p + n[i] * n[3] * (1 - p)) / o : 0)
  const is: Color = [one(0), one(1), one(2), o]
  return lab ? fromLab(is) : is
}
const write = ([r, g, b, o]: Color) => {
  const n = (c: number) => Math.round(Math.min(1, Math.max(0, c)) * 255)
  return `rgba(${n(r)},${n(g)},${n(b)},${Math.round(o * 1000) / 1000})`
}
export function color(value: string, a: Around): string | undefined {
  const is = read(value, a)
  return is && write(is)
}
/** One colour on its way to another. */
export function between(from: string, to: string, p: number, a: Around): string {
  const [x, y] = [read(from, a), read(to, a)]
  return x && y ? write(mix(y, x, p, true)) : to
}

const COLOR = /color-mix\((?:[^()]|\([^()]*\))*\)|currentcolor|#[\da-f]{3,8}\b/gi
/** A phone passes through black on its way from nothing. A browser doesn't, so nothing takes the colour beside it. */
function clear(s: string): string {
  return s.replace(/\btransparent\b/g, (_, at: number) => {
    const near = /rgba\([^)]*\)/.exec(s.slice(at)) ?? /rgba\([^)]*\)(?!.*rgba)/.exec(s.slice(0, at))
    return near?.[0].replace(/[\d.]+\)$/, '0)') ?? 'transparent'
  })
}
/** Colours and lengths inside something longer, such as a shadow or a gradient. */
export const within = (value: string, a: Around) =>
  clear(value.replace(COLOR, (c) => color(c, a) ?? c)).replace(
    /calc\((?:[^()]|\([^()]*\))*\)|(?<![\w.#(-])-?[\d.]+(?:em|rem|cqw|cqh|dvh)\b/g,
    (l) => {
      const is = length(l, a)
      return is ? (is.part ? `${is.part}%` : `${is.px}px`) : l
    },
  )
