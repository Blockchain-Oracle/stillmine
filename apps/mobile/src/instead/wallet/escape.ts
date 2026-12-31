/**
 * What Escape does on a computer, the phone's own ways back do here: a swipe from the edge, or Android's button. They
 * close the tray, and leave the page only once nothing on it is open.
 */
import { useEffect, useRef } from 'react'
import { arrow } from '../../draw/arrow.ts'

export function useEscape(shut: (() => void) | undefined) {
  const now = useRef(shut)
  now.current = shut
  const open = !!shut
  useEffect(() => (open ? arrow.is(() => now.current?.()) : undefined), [open])
}
