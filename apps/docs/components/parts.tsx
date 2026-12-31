import { Step, Steps } from 'fumadocs-ui/components/steps'
import { Tab, Tabs } from 'fumadocs-ui/components/tabs'
import defaults from 'fumadocs-ui/mdx'
import type { ReactNode } from 'react'
import { Drawing } from './drawings'
import { Film } from './film'
import { inOf, Picture } from './picture'

/** A screen of the real wallet. A press opens it large (`large.tsx`), unless it's `flat`, inside something else that's pressed. */
export function Shot({
  name,
  alt,
  says,
  now,
  flat,
}: {
  name: string
  alt: string
  says?: ReactNode
  now?: boolean
  flat?: boolean
}) {
  const shot = { className: 'shot', 'data-in': inOf(name), 'data-shot': name }
  const picture = <Picture name={name} alt={alt} now={now} />
  return (
    <figure className="not-prose m-0">
      {flat ? (
        <div {...shot}>{picture}</div>
      ) : (
        <button type="button" aria-haspopup="dialog" {...shot}>
          {picture}
        </button>
      )}
      {says && <figcaption className="mt-3 text-fd-muted-foreground text-sm">{says}</figcaption>}
    </figure>
  )
}

/** The same part of the wallet on the web, in Chrome and on a phone, in one row. */
const Devices = ({ children }: { children: ReactNode }) => (
  <div className="devices not-prose" data-group="">
    <div>{children}</div>
  </div>
)

/** Screens side by side. On a phone they're pushed along with a finger. */
export const Shots = ({ children }: { children: ReactNode }) => (
  <div className="shots not-prose" data-group="">
    {children}
  </div>
)

/** Something to know before going on. */
const Callout = ({ title, children }: { title?: string; children: ReactNode }) => (
  <aside className="note">
    {title && <p className="font-semibold">{title}</p>}
    {children}
  </aside>
)

export const parts = { ...defaults, Callout, Step, Steps, Tab, Tabs, Shot, Shots, Devices, Film, Drawing }
