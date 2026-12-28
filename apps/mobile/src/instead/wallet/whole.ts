/** Nobody says yes to something they weren't shown: whether the end of the page has been in sight. As in the shared one. */
import { useLayoutEffect, useRef, useState } from 'react'
import { around, type Dom } from '../../draw/dom.ts'
import { sheet } from '../../draw/sheet.ts'

export function useWhole(parts = '') {
  const end = useRef<HTMLSpanElement>(null)
  const [saw, setSaw] = useState<string>()
  const seen = saw === parts
  /** The drawer it's in, or else the page. */
  const scrolls = () => (end.current ? around(end.current as unknown as Dom) : sheet.now)
  useLayoutEffect(() => {
    if (seen) return
    const look = () => {
      if (sheet.left(scrolls()) <= 4) setSaw(parts)
    }
    look()
    return sheet.watch(look)
  })
  const down = () => {
    const s = scrolls()
    s?.scrollBy(s.tall * 0.6)
  }
  return { end, seen, down }
}
