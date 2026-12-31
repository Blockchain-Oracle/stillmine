import { Step, Steps } from 'fumadocs-ui/components/steps'
import { Tab, Tabs } from 'fumadocs-ui/components/tabs'
import defaults from 'fumadocs-ui/mdx'
import type { ReactNode } from 'react'
import { Drawing } from './drawings'
import { Film } from './film'

/** One screen of the real wallet: `public/shots/<name>.webp`, and `-dark` beside it. `<name>-web` is the website on a laptop, `ext-<name>` the extension. */
export function Shot({
  name,
  alt,
  says,
  now,
}: {
  name: string
  alt: string
  says?: ReactNode
  now?: boolean
}) {
  const web = name.endsWith('-web')
  const browser = web ? 'web' : name.startsWith('ext-') ? 'extension' : undefined
  const size = web ? { width: 1500, height: 1039 } : { width: 780, height: 1688 }
  const loading = now ? 'eager' : 'lazy'
  return (
    <figure className="not-prose m-0">
      <div className="shot" data-in={browser}>
        {/* biome-ignore lint/performance/noImgElement: already the size it's shown at, twice over */}
        <img src={`/shots/${name}.webp`} alt={alt} loading={loading} {...size} />
        {/* biome-ignore lint/performance/noImgElement: already the size it's shown at, twice over */}
        <img src={`/shots/${name}-dark.webp`} alt={alt} loading={loading} {...size} />
      </div>
      {says && <figcaption className="mt-3 text-fd-muted-foreground text-sm">{says}</figcaption>}
    </figure>
  )
}

/** Screens side by side. On a phone they're pushed along with a finger. */
export const Shots = ({ children }: { children: ReactNode }) => (
  <div className="shots not-prose">{children}</div>
)

/** Something to know before going on. */
const Callout = ({ title, children }: { title?: string; children: ReactNode }) => (
  <aside className="note">
    {title && <p className="font-semibold">{title}</p>}
    {children}
  </aside>
)

export const parts = { ...defaults, Callout, Step, Steps, Tab, Tabs, Shot, Shots, Film, Drawing }
