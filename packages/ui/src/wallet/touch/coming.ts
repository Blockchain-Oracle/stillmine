/** Two hands that bring their phones together. Moved frame by frame, on a page and on a phone, by the real distance. */
import { DRAWN } from './hands.tsx'

/** Degrees. One comes from below on the left, and the other from above on the right. */
export const TILT = 50
/** Metres: further away than this they stay apart. From this near on, they touch. */
const [FAR, NEAR] = [1.2, 0.15]
/** Between the two phones, as parts of the drawing: apart, and touching. Back to back, one lies behind the other. */
const [APART, TOPS, BACKS] = [170, 0, -116]
/** Where a face stands on a screen, from the phone's top. */
const SCREEN = 104
/** Milliseconds of one time that it shows the way: there, together, back, and until the next. How often. */
const [THERE, BACK, EVERY, TIMES] = [1_150, 900, 3_900, 6]
const [LANDS, RINGS] = [440, 1_250]
/** What's asked for goes over to whoever pays it. From where on a phone, below the face, and how long it takes. */
const [SUM, GOES] = [232, 640]
/** A coin goes from phone to phone: how long that takes, how long it lies there, and how long the rings go out. */
const [TOSS, LIES, KNOCKS, RING] = [980, 380, 720, 1_300]
/** The coin's size, and how far our mark opens to let it through. */
export const COIN = 44
const OPENS = 0.42
/** How large our mark is, and from how near on nothing fits between the phones. */
export const MARK = 76
const TIGHT = 14
/** How far in and out the line of our mark goes. */
const WAVE = 0.24

const inside = (v: number) => Math.min(1, Math.max(0, v))
const soft = (v: number) => v * v * (3 - 2 * v)
/** A little too far, and back: two solid things that touch. */
const lands = (part: number) => 1 - Math.cos(part * Math.PI * 1.5) * Math.exp(-4.2 * part) * (1 - part)
/** A part of a round line, from one angle to another. `wave`: as in our mark, how far in and out it goes. */
const along = (x: number, y: number, r: number, wave: number, from = 0, to = 2 * Math.PI, points = 96) =>
  `M${Array.from({ length: points }, (_, i) => {
    const a = from + ((to - from) * i) / (points - 1)
    const out = r * (1 + wave * Math.cos(4 * a))
    return `${(x + out * Math.cos(a)).toFixed(1)} ${(y + out * Math.sin(a)).toFixed(1)}`
  }).join('L')}`

interface Page {
  w: number
  h: number
}
/** How large the hands are, and where the phones touch. */
export const sizeOf = ({ w, h }: Page) => Math.min(w / 600, h / 1300)
const middle = ({ w, h }: Page) => [w / 2, h * 0.355] as const

export interface Moved {
  mine: HTMLElement | null
  theirs: HTMLElement | null
  myFace: HTMLElement | null
  theirFace: HTMLElement | null
  /** The light that goes out over the page, under the hands. */
  lights: readonly (SVGPathElement | null)[]
  /** What goes from one phone to the other, and later out from between them: three of ours, then three of theirs. */
  waves: readonly (SVGPathElement | null)[]
  /** Our mark, where they touch. */
  mark: HTMLElement | null
  /** How much, if that has been said. */
  sum: HTMLElement | null
  /** Money, for as long as nobody has said how much. Its two sides are two coins. */
  coin: HTMLElement | null
  sides: readonly (HTMLElement | null)[]
}
/** Whose phone the money is on. Nobody has said who pays: it can't decide. */
export type Holds = 'mine' | 'theirs' | 'either'
export interface Coming {
  /** How far away the other phone really is. Nothing: nobody is there. */
  near: (far: number | undefined) => void
  /** They touch, and stay so. */
  meet: () => void
  /** From the start again. */
  part: () => void
  /** `knocks`: they wait for the other one, so it goes as far as our mark, and back. */
  holds: (by: Holds, knocks: boolean) => void
  end: () => void
}

export function startComing(
  page: Page,
  /** `face`: how large one is. */
  parts: () => Moved & { face: number },
  /** `asks`: we're the one who's paid, so what's asked for starts on our phone. `pays`: so the money does. */
  { backs, still, asks, pays }: { backs: boolean; still: boolean; asks: boolean; pays: boolean },
): Coming {
  const size = sizeOf(page)
  const [x, y] = middle(page)
  const [dx, dy] = [Math.sin((TILT * Math.PI) / 180), -Math.cos((TILT * Math.PI) / 180)]
  const touches = backs ? BACKS : TOPS
  /** How long they stay together while it shows the way: long enough to hand something over. */
  const stays = 1_250
  const [w, h] = [DRAWN.w * size, DRAWN.h * size]
  let far: number | undefined
  /** 0 apart, 1 touching. */
  let at = 0
  let met: { from: number; since: number } | undefined
  let began: number | undefined
  let last = 0
  let frame = 0

  let holds: { by: Holds; knocks: boolean } = { by: pays ? 'mine' : 'theirs', knocks: false }
  /** Where the coin is: −1 on our phone, 1 on theirs, and 0 in our mark. It goes from one place to another. */
  let coin = 0
  let leg: { from: number; to: number; since: number; rests: number } | undefined
  /** It went through our mark, from whom, and when. */
  let ring: { way: 1 | -1; since: number } | undefined
  /** It landed on one of them, which gives a little. */
  let kick: { way: 1 | -1; since: number } | undefined

  /** `way`: 1 for theirs, which is up along the line between them, and −1 for ours. */
  const put = (
    el: HTMLElement | null,
    face: HTMLElement | null,
    wide: number,
    way: 1 | -1,
    apart: number,
  ) => {
    const tip = [x + (dx * way * apart) / 2, y + (dy * way * apart) / 2] as const
    const [toMiddle, toFace] = [(DRAWN.h / 2 - DRAWN.top) * size, SCREEN * size]
    const [cx, cy] = [tip[0] + dx * way * toMiddle, tip[1] + dy * way * toMiddle]
    if (el)
      el.style.setProperty(
        'transform',
        `translate(${(cx - w / 2).toFixed(1)}px, ${(cy - h / 2).toFixed(1)}px) rotate(${way === 1 ? TILT + 180 : TILT}deg)`,
      )
    const [fx, fy] = [tip[0] + dx * way * toFace, tip[1] + dy * way * toFace]
    face?.style.setProperty(
      'transform',
      `translate(${(fx - wide / 2).toFixed(1)}px, ${(fy - wide / 2).toFixed(1)}px)`,
    )
  }
  /** From the top of one phone towards the other, one after the other, and closer together the closer they are. */
  const wave = (
    el: SVGPathElement | null | undefined,
    i: number,
    way: 1 | -1,
    apart: number,
    now: number,
  ) => {
    const free = apart - TIGHT
    // The other one's answer comes when ours has arrived.
    const turn = (((now / 1_250 - i * 0.16 - (way === 1 ? 0.42 : 0)) % 1) + 1) % 1
    const thick = still ? 1 : Math.max(0.16, Math.sin(Math.PI * inside(turn / 0.62)))
    el?.setAttribute('stroke-width', free > 0 ? (size * 8 * thick * inside(free / 26)).toFixed(1) : '0')
    if (free <= 0) return el?.setAttribute('d', '')
    const [from, to] = [(dx * way * apart) / 2, (dy * way * apart) / 2]
    const towards = Math.atan2(-dy * way, -dx * way)
    const r = (apart / 2) * ((i + 1) / 3.5)
    el?.setAttribute('d', along(x + from, y + to, r, 0, towards - 0.72, towards + 0.72, 14))
  }
  /** Out from our mark, in its shape, when a coin has gone through it. */
  const goesOut = (el: SVGPathElement | null | undefined, i: number, since: number) => {
    const its = inside((since - i * 150) / (RING - 300))
    const goes = its > 0 && its < 1
    const out = 1 - (1 - its) ** 2
    el?.setAttribute('stroke-width', goes ? (size * 9 * (1 - its) ** 1.4).toFixed(1) : '0')
    const r = MARK * 0.4 + 190 * size * out
    el?.setAttribute('d', goes ? `${along(x, y, r, WAVE * (1 - out * 0.7))}Z` : '')
  }
  /** On the line between them. `side`: −1 on our phone, 1 on theirs. */
  const stand = (el: HTMLElement | null, apart: number, side: number, wide: number, high: number) => {
    const along = side * (apart / 2 + SUM * size)
    // A long one stays on the page, wherever its phone is.
    const cx = Math.min(page.w - wide / 2 - 10, Math.max(wide / 2 + 10, x + dx * along))
    return (scale: string) =>
      el?.style.setProperty(
        'transform',
        `translate(${(cx - wide / 2).toFixed(1)}px, ${(y + dy * along - high / 2).toFixed(1)}px) ${scale}`,
      )
  }
  /** `side`: where it is on its way. It turns over as it goes, and shows its other coin in our mark. */
  const toss = (
    el: HTMLElement | null,
    sides: Moved['sides'],
    apart: number,
    side: number,
    there: number,
  ) => {
    const turned = Math.cos((side + 1) * Math.PI)
    const size = Math.max(0.001, there)
    stand(
      el,
      apart,
      side,
      COIN,
      COIN,
    )(`scaleX(${(size * Math.max(0.05, Math.abs(turned))).toFixed(3)}) scaleY(${size.toFixed(3)})`)
    sides.forEach((one, i) => void one?.style.setProperty('opacity', turned >= 0 === (i === 0) ? '1' : '0'))
  }

  interface Drawn {
    /** 0 apart, 1 touching. */
    part: number
    now: number
    /** How far the light is on its way. */
    out?: number
    /** How much of our mark is there. */
    joined: number
    /** How far the amount is on its way to whoever pays, or the coin to whoever is paid. */
    side: number
    /** How much of what they hand over is to be seen. */
    there: number
  }
  const draw = ({ part, now, out = 0, joined, side, there }: Drawn) => {
    const { mine, theirs, myFace, theirFace, lights, waves, mark, sum, coin, sides, face } = parts()
    const apart = (APART + (touches - APART) * part) * size
    const gives = (way: 1 | -1) => {
      if (kick?.way !== way) return 0
      const t = (now - kick.since) / 1_000
      return t > 0 && t < 1 ? 22 * size * Math.exp(-6 * t) * Math.sin(15 * t) : 0
    }
    put(theirs, theirFace, face, 1, apart + gives(1))
    put(mine, myFace, face, -1, apart + gives(-1))
    if (sum)
      stand(
        sum,
        apart,
        side,
        sum.offsetWidth,
        sum.offsetHeight,
      )(`scale(${Math.max(0.001, there).toFixed(3)})`)
    toss(coin, sides, apart, side, there)
    waves.forEach((el, i) => {
      const way = i < 3 ? -1 : 1
      if (ring && ring.way === way) goesOut(el, i % 3, now - ring.since)
      else wave(el, i % 3, way, apart, now)
    })
    const reach = Math.hypot(page.w, page.h) * 0.72
    lights.forEach((el, i) => {
      const its = inside(out * 1.24 - i * 0.12)
      const goes = its > 0 && its < 1
      el?.setAttribute('d', goes ? `${along(x, y, 10 + reach * its, WAVE * (1 - its * 0.55))}Z` : '')
      el?.setAttribute('fill-opacity', goes ? (0.8 * (1 - its) ** 1.9).toFixed(3) : '0')
    })
    // It opens for a coin that comes through, and is turned by it. An eighth of the way round it looks the same again.
    const through = coin ? soft(inside(1 - Math.abs(side) / 0.62)) * there : 0
    const turn = (1 - joined) * -70 + (coin ? 45 * inside((side + 0.62) / 1.24) : 0)
    mark?.style.setProperty(
      'transform',
      `translate(${(x - MARK / 2).toFixed(1)}px, ${(y - MARK / 2).toFixed(1)}px) rotate(${turn.toFixed(1)}deg) scale(${Math.max(0.001, joined * (1 + OPENS * through)).toFixed(3)})`,
    )
  }

  const home = () => (holds.by === 'either' ? (coin > 0 ? -1 : 1) : holds.by === 'mine' ? -1 : 1)
  /** Where it goes from here, if anywhere. */
  const next = (now: number) => {
    const to = coin !== home() ? home() : holds.knocks ? 0 : undefined
    if (to === undefined) return undefined
    const rests = to === 0 ? 0 : holds.by === 'either' ? LIES : KNOCKS
    return { from: coin, to, since: now, rests }
  }
  /** Further along its way. True while there's still something to see. */
  const goOn = (now: number) => {
    leg ??= next(now)
    if (!leg) return !!ring || !!kick
    const long = TOSS * Math.max(0.4, Math.abs(leg.to - leg.from) / 2)
    const since = now - leg.since
    const was = coin
    coin = leg.from + (leg.to - leg.from) * soft(inside(since / long))
    if ((was < 0 && coin >= 0) || (was > 0 && coin <= 0)) ring = { way: was < 0 ? -1 : 1, since: now }
    if (Math.abs(coin) === 1 && was !== coin) kick = { way: coin === 1 ? 1 : -1, since: now }
    if (since > long + leg.rests) leg = next(now)
    if (ring && now - ring.since > RING) ring = undefined
    if (kick && now - kick.since > 1_000) kick = undefined
    return true
  }

  const step = (now: number) => {
    began ??= now
    const passed = Math.min(64, now - (last || now))
    last = now
    if (met) {
      met.since ||= now
      const since = now - met.since
      at = met.from + (1 - met.from) * lands(inside(since / LANDS))
      const out = 1 - (1 - inside((since - LANDS * 0.35) / RINGS)) ** 2
      const joined = lands(inside((since - 130) / 520))
      // What we ask for was on our phone already. Anything else comes once they've met.
      const there = asks ? 1 : lands(inside((since - 200) / 400))
      const goes = since > 620 && goOn(now)
      draw({ part: at, now, out, joined, side: coin, there })
      if (since < LANDS + RINGS || goes) frame = requestAnimationFrame(step)
      else frame = 0
      return
    }
    let to = 0.9 * inside(1 - ((far ?? 0) - NEAR) / (FAR - NEAR))
    /** Whoever hands something over: the amount that's asked for, or the money itself. */
    const from = asks || pays ? -1 : 1
    let [joined, gone, there] = [0, 0, asks ? 1 : 0]
    if (far === undefined) {
      // Nobody yet, so it shows what to do: together, and apart again.
      const shown = now - began - 500
      const turn = Math.floor(shown / EVERY)
      const since = shown - turn * EVERY
      to = 0
      if (shown > 0 && turn < TIMES) {
        const leaves = since - THERE - stays
        to = leaves < 0 ? soft(inside(since / THERE)) : 1 - soft(inside(leaves / BACK))
        joined = leaves < 0 ? lands(inside((since - THERE * 0.92) / 420)) : 1 - soft(inside(leaves / 260))
        gone = soft(inside((since - THERE - 260) / GOES))
        // It has been handed over. The next time it's where it began.
        there =
          leaves < 0
            ? turn || !asks
              ? lands(inside(since / 340))
              : 1
            : 1 - soft(inside((leaves - 420) / 240))
      } else if (shown > 0) to = 0.72
    }
    // It follows at once and without shaking, however uneven the numbers come.
    at += (to - at) * (1 - Math.exp(-passed / (far === undefined ? 34 : 70)))
    draw({ part: at, now, joined, side: from * (1 - 2 * gone), there })
    frame = requestAnimationFrame(step)
  }
  const run = () => {
    cancelAnimationFrame(frame)
    if (!still) frame = requestAnimationFrame(step)
    // In our mark, between the two of them.
    else if (met) draw({ part: 1, now: 0, joined: 1, side: holds.by === 'either' ? 0 : home(), there: 1 })
    else draw({ part: 0.3, now: 0, joined: 0, side: -1, there: asks ? 1 : 0 })
  }
  run()
  return {
    near(now) {
      if (far === undefined && now !== undefined) began = undefined
      far = now
    },
    meet() {
      if (met) return
      met = { from: at, since: 0 }
      // What was asked for is still with whoever asks. Money begins with whoever has it.
      coin = parts().sum ? (asks ? -1 : 1) : holds.by === 'theirs' ? 1 : -1
      run()
    },
    part() {
      if (!met) return
      met = undefined
      began = undefined
      last = 0
      leg = undefined
      ring = undefined
      kick = undefined
      run()
    },
    holds(by, knocks) {
      if (holds.by === by && holds.knocks === knocks) return
      holds = { by, knocks }
      // From wherever it is now, so nothing jumps when somebody decides.
      leg = undefined
      if (met) run()
    },
    end: () => cancelAnimationFrame(frame),
  }
}
