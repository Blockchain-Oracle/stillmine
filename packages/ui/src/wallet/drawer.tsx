/** The drawer itself. Only what's in it uses this, so the first page comes without it. */
import { Drawer } from '@base-ui/react/drawer'
import { t } from '@lingui/core/macro'
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { XClose } from '../icons.tsx'
import { useInside } from './frame.tsx'

/** The one drawer. `held` keeps it open while closing would lose something. */
export function Sheet({
  open,
  onClose,
  onClosed,
  held,
  children,
}: {
  open: boolean
  onClose: () => void
  /** After it has slid away, so what was inside doesn't vanish on the way down. */
  onClosed: () => void
  held?: boolean
  children: ReactNode
}) {
  const inside = useInside()
  if (!inside) return null
  return (
    <Drawer.Root
      open={open}
      onOpenChange={(next) => !next && !held && onClose()}
      onOpenChangeComplete={(now) => !now && onClosed()}
    >
      <Drawer.Portal container={inside}>
        <Drawer.Backdrop className="wl-dim" />
        <Drawer.Viewport className="wl-rail">
          <Drawer.Popup className="wl-sheet">
            <Drawer.Content>{children}</Drawer.Content>
            {!held && (
              <Drawer.Close className="wl-shut" aria-label={t`Close`}>
                <XClose size={22} />
              </Drawer.Close>
            )}
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  )
}

/** More than this in one piece can't stand beside the small badge of a 320 px phone. */
const BESIDE = 14
export const SheetTitle = ({ children }: { children: ReactNode }) => {
  const title = useRef<HTMLHeadingElement>(null)
  const [long, setLong] = useState(false)
  // An amount and its code are one piece, so the longest piece says whether it fits.
  useLayoutEffect(() => {
    const pieces = title.current?.textContent?.split(' ') ?? []
    setLong(pieces.some((p) => p.replace(/[\u2066-\u2069]/g, '').length > BESIDE))
  })
  return (
    <Drawer.Title ref={title} className="wl-title" data-long={long || undefined}>
      {children}
    </Drawer.Title>
  )
}
