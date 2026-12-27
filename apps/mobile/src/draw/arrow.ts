/** The arrow at the top of a page that has one. The phone's own ways back, a swipe or a button, do what it does. */
const all: (() => void)[] = []
export const arrow = {
  /** The page that opened last. */
  get now() {
    return all.at(-1)
  },
  is(press: () => void) {
    all.push(press)
    return () => void all.splice(all.indexOf(press), 1)
  },
}
