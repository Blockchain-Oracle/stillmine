/** A collectible's picture in the shape it was made in. It's never cut, and a small one stays sharp. */
import type { Item } from '@stillmine/core/flow'
import { type CSSProperties, useState } from 'react'
import { EyeOff } from '../icons/bold.tsx'
import { useAroundWallet, useSaved } from './bindings.tsx'
import { drawn, inkOf } from './face.tsx'
import './item-picture.css'

/** Drawn dot by dot, so its dots stay square when it's shown large. */
const DOTS = 100
interface Shape {
  /** Its width as a part of its height. */
  ratio: number
  dots: boolean
}
/** Known after the first time, so the next page has the right room for it from the start. */
const shapes = new Map<string, Shape>()

export function Picture({
  of: i,
  covered,
  travels,
}: {
  /** `picture`: our server knows whether there is one. */
  of: Pick<Item, 'collection' | 'id'> & { picture?: boolean }
  /** Nobody asked for it, so what's on it isn't shown. */
  covered?: boolean
  /** It's the one that goes from page to page. */
  travels?: boolean
}) {
  const { server } = useAroundWallet()
  const { network } = useSaved()
  const key = `${network} ${i.collection} ${i.id}`
  const [shape, setShape] = useState(() => shapes.get(key))
  const [none, setNone] = useState(false)
  const named = travels ? { viewTransitionName: 'picture' } : undefined
  if (covered)
    return (
      <span className="pc pc-covered" style={named}>
        <EyeOff size={24} />
      </span>
    )
  if (none || !i.picture)
    return (
      <span className="pc pc-drawn" data-face={inkOf(i.collection)} style={named}>
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <path d={drawn(i.collection, false, false)} />
        </svg>
      </span>
    )
  const seen = (img: HTMLImageElement) => {
    const { naturalWidth: w, naturalHeight: h } = img
    if (!w || !h || shape) return
    const its = { ratio: w / h, dots: Math.max(w, h) < DOTS }
    shapes.set(key, its)
    setShape(its)
  }
  return (
    <span
      className={shape ? 'pc' : 'pc ghost'}
      data-dots={shape?.dots || undefined}
      style={{ ...named, '--ratio': shape?.ratio ?? 1 } as CSSProperties}
    >
      <img
        ref={(img) => {
          if (img?.complete) seen(img)
        }}
        src={server.picture(network, i)}
        alt=""
        loading="lazy"
        onLoad={(e) => seen(e.currentTarget)}
        onError={() => setNone(true)}
      />
    </span>
  )
}
