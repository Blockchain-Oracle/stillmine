'use client'
import { type ReactNode, useEffect, useRef } from 'react'

/** A short recording of the real wallet: `public/shots/<name>.mp4`. Plays while it's in sight, unless movement is off. */
export function Film({ name, alt, says }: { name: string; alt: string; says?: ReactNode }) {
  const film = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = film.current
    if (!v || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const seen = new IntersectionObserver(([is]) => {
      if (is?.isIntersecting) v.play().catch(() => {})
      else v.pause()
    })
    seen.observe(v)
    return () => seen.disconnect()
  }, [])
  return (
    <figure className="not-prose mx-0 my-6">
      <video
        ref={film}
        src={`/shots/${name}.mp4`}
        poster={`/shots/${name}.webp`}
        aria-label={alt}
        width={820}
        height={764}
        className="h-auto w-full max-w-[620px] rounded-[18px]"
        controls
        muted
        loop
        playsInline
        preload="none"
      />
      {says && <figcaption className="mt-3 text-fd-muted-foreground text-sm">{says}</figcaption>}
    </figure>
  )
}
