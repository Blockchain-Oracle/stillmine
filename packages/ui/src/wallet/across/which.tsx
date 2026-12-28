import { useState } from 'react'
import { knownLogo } from '../known.ts'
import { Letter } from '../pieces.tsx'
import type { Their } from './here.ts'

/** The picture it gave us itself. Without one, or when that can't be drawn, it's the one everybody knows it by. */
export function TheirMark({ of: w }: { of: Their }) {
  const [failed, setFailed] = useState(false)
  const src = (!failed && w.picture) || knownLogo(w.name)
  if (!src) return <Letter of={w.name} />
  return <img className="sc-logo" src={src} alt="" onError={() => setFailed(true)} />
}
