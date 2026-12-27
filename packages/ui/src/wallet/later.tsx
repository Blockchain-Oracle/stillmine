/** Pages that come with code of their own. */
import { type ComponentType, lazy, useState } from 'react'

/**
 * `load` it ahead, and it's drawn at once when it's opened. React's own `lazy` shows what stands in for it first, and
 * then keeps that up for a third of a second.
 */
export function later<P extends object>(get: () => Promise<ComponentType<P>>) {
  let here: ComponentType<P> | undefined
  const load = async () => {
    here = await get()
    return { default: here }
  }
  const Slow = lazy(load)
  // biome-ignore lint/correctness/noComponentHookFactories: made once for each page, and never while drawing
  const Page = (p: P) => {
    // Only when it opens: another one halfway would start the page again, without what they typed.
    const [It] = useState(() => here ?? (Slow as unknown as ComponentType<P>))
    return <It {...p} />
  }
  return Object.assign(Page, { load })
}
