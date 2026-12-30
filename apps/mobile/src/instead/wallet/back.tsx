/** The way back at the top of a page, and the same arrow over the page once that has been scrolled away. */
import { t } from '@lingui/core/macro'
import { useEffect, useState } from 'react'
import { ArrowLeft } from '../../../../../packages/ui/src/icons.tsx'
import { Layer } from '../../draw/layers.tsx'
import { useHere } from '../../draw/page.tsx'
import { sheet } from '../../draw/sheet.ts'
import type { Node } from '../../draw/style.ts'

/** Scrolled this far, most of the arrow at the top of a page is behind the clock. */
const LINE = 34
/** The top of some pages stays where it is, with the arrow in it. */
const stays = (n: Node | undefined): boolean => !!n && (n.drawn.stays !== undefined || stays(n.up))

export function Back({ onBack }: { onBack: () => void }) {
  const [away, setAway] = useState(false)
  const held = stays(useHere().node)
  useEffect(() => (held ? undefined : sheet.watch(() => setAway((sheet.page?.top ?? 0) > LINE))), [held])
  return (
    <>
      <button type="button" className="sc-back" aria-label={t`Back`} onClick={onBack}>
        <ArrowLeft size={24} />
      </button>
      {away && !held && (
        // Over the page, and under every drawer.
        <Layer high={-1}>
          <button type="button" className="wl-back" aria-label={t`Back`} onClick={onBack}>
            <ArrowLeft size={22} />
          </button>
        </Layer>
      )}
    </>
  )
}
