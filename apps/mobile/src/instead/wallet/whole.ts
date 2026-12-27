/** Nobody says yes to something they weren't shown: whether the end of the page has been in sight. As in the shared one. */
import { useLayoutEffect, useRef, useState } from 'react'
import { sheet } from '../../draw/sheet.ts'

export function useWhole(parts = '') {
  const end = useRef<HTMLSpanElement>(null)
  const [saw, setSaw] = useState<string>()
  const seen = saw === parts
  useLayoutEffect(() => {
    if (seen) return
    const look = () => {
      if (sheet.left() <= 4) setSaw(parts)
    }
    look()
    return sheet.watch(look)
  }, [seen, parts])
  return { end, seen, down: () => sheet.now?.scrollBy(sheet.now.tall * 0.6) }
}
