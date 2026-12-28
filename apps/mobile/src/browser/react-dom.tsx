/** The two things our screens ask of a browser's own React. */
import type { ReactNode } from 'react'
import { Layer } from '../draw/layers.tsx'

/** Over everything, drawers too. Where on a page it would be put makes no difference here. */
export const createPortal = (is: ReactNode, _where?: unknown) => <Layer high={10}>{is}</Layer>
/** Here nothing takes a picture of the page before and after it, so nothing has to wait. */
export const flushSync = <T,>(change: () => T): T => change()
