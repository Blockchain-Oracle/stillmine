/**
 * Our own keys under quick thumbs, which overlap. A phone makes a press only of a finger that's alone, so "1.5" became
 * "15". Here a key counts when its finger lifts, or as soon as the next one comes down, so they always count in order.
 */
type Spot = readonly [x: number, y: number]

/** A finger that ended this far from where it began meant something else. In pixels. */
const SLID = 30
/** A finger's own press comes right after it's up. In milliseconds. */
const LATE = 700

/** `finger`: the number the phone gave it. It may be told twice of the same one, once for each key that's held. */
export function fingers(press: (key: string) => void) {
  const held = new Set<number>()
  let on: { finger: number; key: string; from: Spot } | undefined
  let ended = 0
  const counts = () => {
    const key = on?.key
    on = undefined
    if (key !== undefined) press(key)
  }
  const lifts = (finger: number) => {
    if (!held.delete(finger)) return false
    ended = Date.now()
    return on?.finger === finger
  }
  return {
    /** No `key`: it's beside them. */
    down(finger: number, key: string | undefined, from: Spot) {
      if (held.has(finger)) return
      held.add(finger)
      if (key === undefined) return
      counts()
      on = { finger, key, from }
    },
    up(finger: number, [x, y]: Spot) {
      if (!lifts(finger) || !on) return
      if (Math.hypot(x - on.from[0], y - on.from[1]) < SLID) counts()
      else on = undefined
    },
    /** The page took it, to scroll. */
    gone(finger: number) {
      if (lifts(finger)) on = undefined
    },
    /** A press without a finger: from a keyboard, a mouse, or a phone that reads the page aloud. */
    click(key: string) {
      if (!held.size && Date.now() - ended > LATE) press(key)
    },
  }
}

/** Which of our keys is there: they stand in rows of three, all of one size. The last is the room they all take together. */
export function keyAt(
  keys: readonly string[],
  [x, y]: Spot,
  { left, top, width, height }: { left: number; top: number; width: number; height: number },
) {
  const column = Math.floor(((x - left) / width) * 3)
  const row = Math.floor(((y - top) / height) * Math.ceil(keys.length / 3))
  return column < 0 || column > 2 || row < 0 ? undefined : keys[row * 3 + column]
}
