/**
 * A coin's own colour, for the top of its page, and a collectible's, for the room it hangs in. It's read off the logo or
 * the picture, and comes in two shades: a light one with dark writing for a white page, and a deep one with light writing
 * for a black page. The logo is seen on both.
 */
import { USDC } from '@stillmine/core/config'
import type { Collectible } from '@stillmine/core/read/collectibles'
import { inks } from '@stillmine/tokens/inks'
import { useQuery } from '@tanstack/react-query'
import type { CSSProperties } from 'react'
import { useAroundWallet, usePicture, useSaved } from './bindings.tsx'
import { inkOf } from './face.tsx'

/** Lightness, and how far to green or red and to blue or yellow, the way an eye sees them. */
type Lab = readonly [number, number, number]
type Rgb = readonly [number, number, number]

const hex = (text: string): Rgb => {
  const n = Number.parseInt(text.slice(1), 16)
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
const css = (c: Rgb) =>
  `#${c
    .map((v) =>
      Math.round(Math.min(1, Math.max(0, v)) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const curved = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
/** bottosson.github.io/posts/oklab */
function labOf(c: Rgb): Lab {
  const [r, g, b] = c.map(linear) as unknown as Rgb
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}
function rgbOf([L, a, b]: Lab): Rgb {
  // Less colourful until a screen can show it, so its hue stays what it was.
  for (let k = 1; ; k -= 0.04) {
    const l = (L + 0.3963377774 * a * k + 0.2158037573 * b * k) ** 3
    const m = (L - 0.1055613458 * a * k - 0.0638541728 * b * k) ** 3
    const s = (L - 0.0894841775 * a * k - 1.291485548 * b * k) ** 3
    const c = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ].map(curved) as unknown as Rgb
    if (k <= 0 || c.every((v) => v > -0.004 && v < 1.004)) return c
  }
}
const light = (c: Rgb) => {
  const [r, g, b] = c.map(linear) as unknown as Rgb
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
/** 1 to 21. Writing needs 4.5. */
const between = (a: Rgb, b: Rgb) => {
  const [x, y] = [light(a), light(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** What's smaller still has to be read easily, so it's well above the 4.5 that writing needs at least. */
const NEEDS = 6.2
const mixed = (a: Rgb, b: Rgb, part: number) =>
  a.map((v, i) => v * part + (b[i] ?? 0) * (1 - part)) as unknown as Rgb
/** How light the field is on a white page and on a black one. Halfway, neither white nor black can be read on it. */
const [DAY, NIGHT] = [0.84, 0.34]
/** Less colour than this and it's grey. */
const GREY = 0.03
/** From orange to yellow. Dark, they'd be brown and olive, so they stay bright at night too. */
const WARM = [45, 120] as const

/** The field, what's written on it, what's written smaller, and a tile that lies on it. */
function setOf([L, a, b]: Lab, dark: boolean) {
  const strong = Math.hypot(a, b) || 1
  const turned = (Math.atan2(b, a) * 180) / Math.PI
  const deep = dark && !(strong > GREY && turned > WARM[0] && turned < WARM[1])
  const most = Math.min(1, (deep ? 0.12 : 0.19) / strong)
  const of = (light: number): Rgb => rgbOf([light, a * most, b * most])
  // A bright logo needs a field that's brighter still, or its circle is gone.
  const bright = L > DAY ? Math.min(0.92, L) : Math.max(DAY, L + 0.075)
  const at = deep ? NIGHT : bright - (dark ? 0.02 : 0)
  const [field, raised] = [of(at), of(at + (deep ? 0.07 : -0.055))]
  // Nearly white or nearly black, with a little of the colour in it.
  const part = (deep ? 0.012 : 0.035) / strong
  const ink = rgbOf([deep ? 0.975 : 0.19, a * part, b * part])
  let much = 0.6
  const quiet = () => mixed(ink, field, much)
  while (much < 1 && Math.min(between(quiet(), field), between(quiet(), raised)) < NEEDS) much += 0.02
  return [field, ink, quiet(), raised].map(css)
}

const NAMES = ['field', 'ink', 'quiet', 'raised']
/** For day and for night, under names that `coin.css` picks from. */
export const tinted = (colour: string) =>
  Object.fromEntries(
    [false, true].flatMap((dark) =>
      setOf(labOf(hex(colour)), dark).map((c, i) => [`--${dark ? 'night' : 'day'}-${NAMES[i]}`, c]),
    ),
  ) as CSSProperties

const SIDE = 40
const HUES = 24
/** What a picture is mostly made of, leaving out its white and its black. */
async function mainOf(picture: string): Promise<string | null> {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.src = picture
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIDE
  const to = canvas.getContext('2d', { willReadFrequently: true })
  if (!to) return null
  to.drawImage(img, 0, 0, SIDE, SIDE)
  const { data } = to.getImageData(0, 0, SIDE, SIDE)
  const by = Array.from({ length: HUES }, () => [0, 0, 0, 0] as [number, number, number, number])
  let seen = 0
  for (let i = 0; i < data.length; i += 4) {
    if ((data[i + 3] ?? 0) < 200) continue
    seen++
    const [L, a, b] = labOf([(data[i] ?? 0) / 255, (data[i + 1] ?? 0) / 255, (data[i + 2] ?? 0) / 255])
    const strong = Math.hypot(a, b)
    if (strong < GREY) continue
    const hue = by[Math.floor(((Math.atan2(b, a) / Math.PI + 1) / 2) * HUES) % HUES]
    if (!hue) continue
    hue[0] += L * strong
    hue[1] += a * strong
    hue[2] += b * strong
    hue[3] += strong
  }
  const most = by.reduce((x, y) => (y[3] > x[3] ? y : x))
  if (!seen || most[3] < seen * 0.003) return null
  return css(rgbOf([most[0] / most[3], most[1] / most[3], most[2] / most[3]]))
}

/** Two whose logos come with the page. Stellar's own logo is black, and its colour is this yellow. */
const OURS: Record<string, string> = {
  native: '#fdda24',
  ...Object.fromEntries(Object.values(USDC).map((id) => [id, '#2775ca'])),
}
/** A logo with no colour in it at all. */
const GRAPHITE = '#3b3b3e'

/** Nothing while it's being read. A coin with no logo has the colour its picture is drawn in. */
export function useTint(id: string, waits: boolean): string | undefined {
  const picture = usePicture(id)
  const ours = OURS[id]
  const { data, isError } = useQuery({
    queryKey: ['tint', id],
    queryFn: async () => (await mainOf(picture ?? '')) ?? GRAPHITE,
    enabled: !ours && !!picture,
    ...{ staleTime: Number.POSITIVE_INFINITY, refetchInterval: false, retry: 1 },
  })
  return ours ?? data ?? (isError || (!picture && !waits) ? inks[inkOf(id)].light.field : undefined)
}

/** Nothing while it's being read. One without a picture has the colour its collection is drawn in. */
export function useRoom(i: Collectible | undefined): string | undefined {
  const { server } = useAroundWallet()
  const { network } = useSaved()
  const { data, isError } = useQuery({
    queryKey: ['room', network, i?.collection, i?.id],
    queryFn: async () => (i && (await mainOf(server.picture(network, i)))) || GRAPHITE,
    enabled: !!i?.picture,
    ...{ staleTime: Number.POSITIVE_INFINITY, refetchInterval: false, retry: 1 },
  })
  return i && (data ?? (isError || !i.picture ? inks[inkOf(i.collection)].light.field : undefined))
}
