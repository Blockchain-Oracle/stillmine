/** Pages that come with code of their own. */
import { type ComponentType, lazy, useState } from 'react'

/** What the screen itself is waiting for. */
const wanted = new Set<Promise<unknown>>()
/** When the page they opened is here. Whatever is only fetched ahead lets it go first, or they share one thin line. */
export const drawn = async () => {
  // Everything that's drawn together has asked by then.
  await new Promise((r) => setTimeout(r))
  while (wanted.size) await Promise.allSettled(wanted)
}

/**
 * `load` it ahead, and it's drawn at once when it's opened. React's own `lazy` shows what stands in for it first, and
 * then keeps that up for a third of a second. `unseen`: it stands ready beside the page, so the page comes first.
 */
export function later<P extends object>(get: () => Promise<ComponentType<P>>, unseen = false) {
  let here: ComponentType<P> | undefined
  const load = async () => {
    here = await get()
    return { default: here }
  }
  const Slow = lazy(() => {
    if (unseen) return drawn().then(load)
    const coming = load()
    wanted.add(coming)
    const over = () => void wanted.delete(coming)
    coming.then(over, over)
    return coming
  })
  // biome-ignore lint/correctness/noComponentHookFactories: made once for each page, and never while drawing
  const Page = (p: P) => {
    // Only when it opens: another one halfway would start the page again, without what they typed.
    const [It] = useState(() => here ?? (Slow as unknown as ComponentType<P>))
    return <It {...p} />
  }
  return Object.assign(Page, { load })
}
