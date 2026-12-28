/** The way back at the top of a page, and the same arrow over the page once that has been scrolled away. */
import { t } from '@lingui/core/macro'
import { useEffect, useState } from 'react'
import { ArrowLeft } from '../../../../../packages/ui/src/icons.tsx'
import { Layer } from '../../draw/layers.tsx'
import { sheet } from '../../draw/sheet.ts'

/** Scrolled this far, most of the arrow at the top of a page is behind the clock. */
const LINE = 34

export function Back({ onBack }: { onBack: () => void }) {
  const [away, setAway] = useState(false)
  useEffect(() => sheet.watch(() => setAway((sheet.page?.top ?? 0) > LINE)), [])
  return (
    <>
      <button type="button" className="sc-back" aria-label={t`Back`} onClick={onBack}>
        <ArrowLeft size={24} />
      </button>
      {away && (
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
