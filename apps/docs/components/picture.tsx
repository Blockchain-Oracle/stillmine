/** Where a screen was photographed, from its picture's name: `…-web`, `…-pop` or `ext-…`, and else a phone. */
export const inOf = (name: string) =>
  name.endsWith('-web')
    ? ('web' as const)
    : name.endsWith('-pop') || name.startsWith('ext-')
      ? ('extension' as const)
      : undefined

export const sizeOf = (name: string) =>
  name.endsWith('-web')
    ? { width: 1500, height: 960 }
    : name.endsWith('-pop')
      ? { width: 600, height: 1000 }
      : name.endsWith('-phone')
        ? { width: 640, height: 1451 }
        : { width: 780, height: 1688 }

/** One screen of the real wallet: `public/shots/<name>.webp`, and `-dark` beside it. The page's look picks one. */
export function Picture({ name, alt, now }: { name: string; alt: string; now?: boolean }) {
  return ['', '-dark'].map((look) => (
    // biome-ignore lint/performance/noImgElement: already the size it's shown at, twice over
    <img
      key={look}
      src={`/shots/${name}${look}.webp`}
      alt={alt}
      loading={now ? 'eager' : 'lazy'}
      draggable={false}
      {...sizeOf(name)}
    />
  ))
}
