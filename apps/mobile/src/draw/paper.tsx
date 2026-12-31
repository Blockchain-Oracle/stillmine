/**
 * A canvas for what's drawn again on every frame, like the graph of a price. Whatever the pen draws is handed to shapes
 * that are there already, and the page hears nothing of it: only the words on it are drawn anew when they change.
 */
import { type RefObject, useImperativeHandle, useRef, useState } from 'react'
import { Animated, StyleSheet, Text, type TextStyle, View, type ViewStyle } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { inFont, widthOf } from './canvas.tsx'

interface Shape {
  d: string
  /** Where it's filled, it has no line round it. */
  fills: boolean
  ink: string
  wide: number
  alpha: number
  /** Lines this one was made of. */
  of: number
}
interface Word {
  says: string
  x: number
  y: number
  size: number
  bold: boolean
  ink: string
  align: 'left' | 'center' | 'right'
  alpha: number
  /** The colour around its letters, where it stands on something. */
  halo?: string | undefined
}
/** Lines as faint as each other, to an eye, are drawn as one: how far apart, and how many. */
const [ALIKE, AT_ONCE] = [0.07, 3]
/** The knots of a dotted line, in pixels. They're round, so this is hardly longer than nothing. */
const DOT = 0.6
/** From this weight on, the heavier of the two there are. */
const BOLD = 520
const tenth = (n: number) => Math.round(n * 10) / 10

/** As much of a browser's pen as our graph asks for. */
export class QuickPen {
  fillStyle: unknown = '#000'
  strokeStyle: unknown = '#000'
  lineWidth = 1
  lineCap = 'round'
  lineJoin = 'round'
  globalAlpha = 1
  font = ''
  textAlign = 'left'
  textBaseline = 'middle'
  shapes: Shape[] = []
  words: Word[] = []
  #line = ''
  /** The same, for filling. At the edge of what's in sight it follows the edge. */
  #field = ''
  #at: [number, number] = [0, 0]
  #dots: readonly number[] = []
  /** What's in sight, from left to right. It's always as high as the page. */
  #sight: [number, number] | undefined
  #box: [number, number] = [0, 0]
  #halo: { says: string; ink: string } | undefined
  readonly #were: [QuickPen['globalAlpha'], [number, number] | undefined][] = []

  #kept: { name: string; shapes: readonly Shape[] } | undefined
  #since = 0

  clearRect() {
    this.shapes = []
    this.words = []
  }
  /** What was drawn under this name is there again, or it's drawn now and `kept` remembers it. */
  again(name: string) {
    const is = this.#kept?.name === name
    if (is) this.shapes.push(...(this.#kept?.shapes ?? []))
    else this.#kept = { name, shapes: [] }
    this.#since = this.shapes.length
    return is
  }
  kept() {
    if (this.#kept) this.#kept.shapes = this.shapes.slice(this.#since)
  }
  save() {
    this.#were.push([this.globalAlpha, this.#sight])
  }
  restore() {
    ;[this.globalAlpha, this.#sight] = this.#were.pop() ?? [1, undefined]
  }
  clip() {
    this.#sight = this.#box
  }
  setLineDash(dots: readonly number[]) {
    this.#dots = dots
  }
  beginPath() {
    this.#line = this.#field = ''
  }
  moveTo(x: number, y: number) {
    this.#at = [x, y]
    const s = this.#sight
    if (!s || (x >= s[0] && x <= s[1])) this.#line += `M${tenth(x)} ${tenth(y)}`
    if (s) this.#field += `M${tenth(Math.max(s[0], Math.min(s[1], x)))} ${tenth(y)}`
  }
  lineTo(x: number, y: number) {
    const [a, b] = this.#at
    this.#at = [x, y]
    if (this.#dots.length) return this.#dotted(a, b, x, y)
    const s = this.#sight
    if (!s) {
      this.#line += `L${tenth(x)} ${tenth(y)}`
      return
    }
    const [left, right] = s
    this.#field += `L${tenth(Math.max(left, Math.min(right, x)))} ${tenth(y)}`
    if (a >= left && a <= right && x >= left && x <= right) {
      this.#line += `L${tenth(x)} ${tenth(y)}`
      return
    }
    if (Math.max(a, x) <= left || Math.min(a, x) >= right) return
    // Only the part of it that's in sight.
    const cut = (v: number): [number, number] => {
      const to = Math.max(left, Math.min(right, v))
      return [to, b + ((y - b) * (to - a)) / (x - a)]
    }
    const [from, to] = [cut(a), cut(x)]
    this.#line += `M${tenth(from[0])} ${tenth(from[1])}L${tenth(to[0])} ${tenth(to[1])}`
  }
  #dotted(a: number, b: number, x: number, y: number) {
    const long = Math.hypot(x - a, y - b)
    const every = this.#dots.reduce((n, d) => n + d, 0)
    const [dx, dy] = [(x - a) / long, (y - b) / long]
    this.#line = ''
    for (let i = 0; i < long; i += every)
      this.#line += `M${tenth(a + dx * i)} ${tenth(b + dy * i)}l${tenth(dx * DOT)} ${tenth(dy * DOT)}`
  }
  closePath() {
    this.#line += 'Z'
    this.#field += 'Z'
  }
  /** Only ever all the way round. */
  arc(x: number, y: number, r: number) {
    this.#line += `M${tenth(x + r)} ${tenth(y)}a${r} ${r} 0 1 1 ${-2 * r} 0a${r} ${r} 0 1 1 ${2 * r} 0Z`
  }
  roundRect(x: number, y: number, w: number, h: number, r: number) {
    this.#box = [x, x + w]
    const s = this.#sight
    const from = s ? Math.max(s[0], x) : x
    const wide = (s ? Math.min(s[1], x + w) : x + w) - from
    if (wide <= 0) return
    const c = tenth(Math.min(r, wide / 2, h / 2))
    const [across, down] = [tenth(wide - 2 * c), tenth(h - 2 * c)]
    const d = c
      ? `M${tenth(from + c)} ${tenth(y)}h${across}a${c} ${c} 0 0 1 ${c} ${c}v${down}a${c} ${c} 0 0 1 ${-c} ${c}h${-across}a${c} ${c} 0 0 1 ${-c} ${-c}v${-down}a${c} ${c} 0 0 1 ${c} ${-c}Z`
      : `M${tenth(from)} ${tenth(y)}h${across}v${down}h${-across}Z`
    this.#line += d
    this.#field += d
  }
  stroke() {
    if (!this.#line) return
    const [ink, wide, alpha] = [`${this.strokeStyle}`, this.lineWidth, this.globalAlpha]
    const last = this.shapes.length > this.#since ? this.shapes.at(-1) : undefined
    if (
      last &&
      !last.fills &&
      last.ink === ink &&
      last.wide === wide &&
      last.of < AT_ONCE &&
      Math.abs(last.alpha - alpha) < ALIKE
    ) {
      last.d += this.#line
      last.alpha = (last.alpha * last.of + alpha) / (last.of + 1)
      last.of++
    } else this.shapes.push({ d: this.#line, fills: false, ink, wide, alpha, of: 1 })
  }
  fill() {
    const d = this.#sight ? this.#field : this.#line
    if (d)
      this.shapes.push({ d, fills: true, ink: `${this.fillStyle}`, wide: 0, alpha: this.globalAlpha, of: 1 })
  }
  fillRect(x: number, y: number, w: number, h: number) {
    const d = `M${tenth(x)} ${tenth(y)}h${tenth(w)}v${tenth(h)}h${tenth(-w)}Z`
    this.shapes.push({ d, fills: true, ink: `${this.fillStyle}`, wide: 0, alpha: this.globalAlpha, of: 1 })
  }
  measureText(says: string) {
    const { size } = inFont(this.font)
    return { width: ([...says].reduce((n, c) => n + widthOf(c), 0) * size) / 100 }
  }
  /** Only ever around a word that's written next. */
  strokeText(says: string) {
    this.#halo = { says, ink: `${this.strokeStyle}` }
  }
  fillText(says: string, x: number, y: number) {
    const { size, weight } = inFont(this.font)
    const bold = weight >= BOLD
    const align = this.textAlign === 'center' || this.textAlign === 'right' ? this.textAlign : 'left'
    const halo = this.#halo?.says === says ? this.#halo.ink : undefined
    this.#halo = undefined
    this.words.push({
      says,
      x,
      y,
      size,
      bold,
      ink: `${this.fillStyle}`,
      align,
      alpha: this.globalAlpha,
      halo,
    })
  }
}

/** A word on it. Where it stands is moved without drawing it again. */
interface Written extends Word {
  key: number
  place: Animated.ValueXY
  shows: Animated.Value
}
const alike = (a: Word, b: Word) =>
  a.size === b.size && a.bold === b.bold && a.ink === b.ink && a.align === b.align && a.halo === b.halo

export interface Paged {
  /** What the pen drew is what's seen from here on. */
  show(pen: QuickPen): void
}
/** Shapes there are to begin with. More come when they're asked for. */
const FIRST = 24

export function Paper({ at, wide, high }: { at: RefObject<Paged | null>; wide: number; high: number }) {
  const [many, setMany] = useState(FIRST)
  const [words, setWords] = useState<Written[]>([])
  const paths = useRef<(Path | null)[]>([])
  const was = useRef<(Shape | undefined)[]>([])
  const written = useRef<Written[]>([])
  const last = useRef(0)
  useImperativeHandle(
    at,
    () => ({
      show({ shapes, words: now }) {
        if (shapes.length > many) setMany((n) => Math.max(n, Math.ceil(shapes.length / 12) * 12))
        for (let i = 0; i < many; i++) {
          const [el, s, w] = [paths.current[i], shapes[i], was.current[i]]
          if (!el || (!s && !w)) continue
          was.current[i] = s
          if (!s) {
            el.setNativeProps({ d: 'M0 0', strokeOpacity: 0, fillOpacity: 0 })
            continue
          }
          const same = w && w.ink === s.ink && w.wide === s.wide && w.fills === s.fills
          if (same && w.d === s.d && w.alpha === s.alpha) continue
          const drawn = s.fills
            ? { d: s.d, fillOpacity: s.alpha, strokeOpacity: 0 }
            : { d: s.d, strokeOpacity: s.alpha, fillOpacity: 0 }
          el.setNativeProps(
            same
              ? drawn
              : { ...drawn, ...(s.fills ? { fill: s.ink } : { stroke: s.ink, strokeWidth: s.wide }) },
          )
        }

        // A word stays the one it was. A new one is written where one that left stood, if they look alike.
        const free = new Set(written.current)
        const take = (fits: (w: Written) => boolean) => {
          for (const w of free)
            if (fits(w)) {
              free.delete(w)
              return w
            }
          return undefined
        }
        const stays = now.map((n) => take((w) => w.says === n.says && alike(w, n)))
        let other = false
        const next = now.map((n, i): Written => {
          const old = stays[i] ?? take((w) => alike(w, n))
          if (old && old.says === n.says) {
            if (old.x !== n.x || old.y !== n.y) old.place.setValue({ x: n.x, y: n.y })
            if (old.alpha !== n.alpha) old.shows.setValue(n.alpha)
            return Object.assign(old, { x: n.x, y: n.y, alpha: n.alpha })
          }
          other = true
          if (!old)
            return {
              ...n,
              key: ++last.current,
              place: new Animated.ValueXY({ x: n.x, y: n.y }, { useNativeDriver: true }),
              shows: new Animated.Value(n.alpha, { useNativeDriver: true }),
            }
          old.place.setValue({ x: n.x, y: n.y })
          old.shows.setValue(n.alpha)
          return { ...old, ...n }
        })
        if (other || next.length !== written.current.length) setWords(next)
        written.current = next
      },
    }),
    [many],
  )
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} aria-hidden>
      <Svg width={wide} height={high}>
        {Array.from({ length: many }, (_, i) => (
          <Path
            // biome-ignore lint/suspicious/noArrayIndexKey: they never change places
            key={i}
            ref={(el) => {
              paths.current[i] = el as Path | null
            }}
            {...{ d: 'M0 0', fill: '#000', stroke: '#000', strokeWidth: 1, fillOpacity: 0, strokeOpacity: 0 }}
            {...{ strokeLinecap: 'round', strokeLinejoin: 'round' }}
          />
        ))}
      </Svg>
      {words.map((w) => (
        <Animated.View
          key={w.key}
          style={[boxOf(w), { opacity: w.shows, transform: w.place.getTranslateTransform() }]}
        >
          <Text allowFontScaling={false} numberOfLines={1} style={lettersOf(w)}>
            {w.says}
          </Text>
        </Animated.View>
      ))}
    </View>
  )
}
/** Wider than any of them. It's written against the side it stands at. */
const ROOM = 240
/** As large as its word: of one that hangs out of its box, the phone draws only what's inside while it's see-through. */
const boxOf = ({ size, align }: Word): ViewStyle => ({
  position: 'absolute',
  ...{ width: ROOM, height: size * 1.4 },
  left: align === 'left' ? 0 : align === 'right' ? -ROOM : -ROOM / 2,
  top: -size * 0.7,
})
const lettersOf = ({ size, bold, ink, align, halo }: Word): TextStyle => ({
  ...{ fontFamily: 'Geist', fontWeight: bold ? '600' : '500', fontSize: size, lineHeight: size * 1.4 },
  ...{ color: ink, textAlign: align, includeFontPadding: false, textAlignVertical: 'center' },
  ...(halo && { textShadowColor: halo, textShadowRadius: 5, textShadowOffset: { width: 0, height: 0 } }),
})
