import { LinkExternal } from '@stillmine/ui/icons/few'
import type { ReactNode } from 'react'

/** Somebody else's website, beside this page. */
export const Away = ({ to, children }: { to: string; children: ReactNode }) => (
  <a className="fr-away" href={to} target="_blank" rel="noreferrer">
    {children}
    {/* It never stands on a line of its own. */}
    <span>
      {'\u2060\u00a0'}
      <LinkExternal size={17} />
    </span>
  </a>
)
