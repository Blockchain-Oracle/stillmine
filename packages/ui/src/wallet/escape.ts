import { useEffect, useRef } from 'react'

/** Escape closes this, wherever the focus is. A drawer in front of it closes first. The phone app has its own. */
export function useEscape(shut: (() => void) | undefined) {
  const now = useRef(shut)
  now.current = shut
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]'))
        now.current?.()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])
}
