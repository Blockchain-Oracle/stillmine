/**
 * Line icons from the Stellar Design System 3.2.8 (Apache-2.0, github.com/stellar/stellar-design-system), as small
 * components. Decorative: the words beside them, or the button's label, say what they mean.
 * Only the ones our front page shows too, so a visitor doesn't fetch the wallet's. The rest: `../icons.tsx` and `more.tsx`.
 */
import type { ReactNode } from 'react'

export type Icon = (p: { size?: number; className?: string }) => ReactNode

/** `drawn`: the line itself, or whatever else is drawn. */
export const icon =
  (drawn: ReactNode, box = 24, turns = ''): Icon =>
  ({ size = 16, className = '' }) => (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${box} ${box}`}
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
      className={`block shrink-0 ${turns} ${className}`}
    >
      {typeof drawn === 'string' ? (
        <path d={drawn} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        drawn
      )}
    </svg>
  )

/** One that's a shape and not a line. */
export const solid =
  (d: string): Icon =>
  ({ size = 16, className = '' }) => (
    <svg
      width={size}
      height={size}
      viewBox="0 0 256 256"
      fill="currentColor"
      aria-hidden="true"
      className={`block shrink-0 ${className}`}
    >
      <path d={d} />
    </svg>
  )

/** Points along the line, so it turns round in a language that runs the other way. */
export const ALONG = [24, 'wl-turns'] as const

export const AlertCircle = icon(
  'M12 8V12M12 16H12.01M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z',
)
export const ArrowLeft = icon('M19 12H5M5 12L12 19M5 12L12 5', ...ALONG)
export const Check = icon('M20 6L9 17L4 12')
export const ChevronDown = icon('M6 9L12 15L18 9')
export const FaceId = icon(
  'M8 3H7.8C6.11984 3 5.27976 3 4.63803 3.32698C4.07354 3.6146 3.6146 4.07354 3.32698 4.63803C3 5.27976 3 6.11984 3 7.8V8M8 21H7.8C6.11984 21 5.27976 21 4.63803 20.673C4.07354 20.3854 3.6146 19.9265 3.32698 19.362C3 18.7202 3 17.8802 3 16.2V16M21 8V7.8C21 6.11984 21 5.27976 20.673 4.63803C20.3854 4.07354 19.9265 3.6146 19.362 3.32698C18.7202 3 17.8802 3 16.2 3H16M21 16V16.2C21 17.8802 21 18.7202 20.673 19.362C20.3854 19.9265 19.9265 20.3854 19.362 20.673C18.7202 21 17.8802 21 16.2 21H16M7.5 8V9.5M16.5 8V9.5M11 12.6001C11.8 12.6001 12.5 11.9001 12.5 11.1001V8M15.2002 15.2C13.4002 17 10.5002 17 8.7002 15.2',
)
export const Globe = icon(
  'M12 2C14.5013 4.73835 15.9228 8.29203 16 12C15.9228 15.708 14.5013 19.2616 12 22M12 2C9.49872 4.73835 8.07725 8.29203 8 12C8.07725 15.708 9.49872 19.2616 12 22M12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22M2.50002 9H21.5M2.5 15H21.5',
)
export const LinkExternal = icon(
  'M21 9L21 3M21 3H15M21 3L13 11M10 5H7.8C6.11984 5 5.27976 5 4.63803 5.32698C4.07354 5.6146 3.6146 6.07354 3.32698 6.63803C3 7.27976 3 8.11984 3 9.8V16.2C3 17.8802 3 18.7202 3.32698 19.362C3.6146 19.9265 4.07354 20.3854 4.63803 20.673C5.27976 21 6.11984 21 7.8 21H14.2C15.8802 21 16.7202 21 17.362 20.673C17.9265 20.3854 18.3854 19.9265 18.673 19.362C19 18.7202 19 17.8802 19 16.2V14',
)
export const Plus = icon('M12 5V19M5 12H19')
/** Takes back the last digit. Numbers run the same way in every language, so it never turns round. */
/** Ours: the one mark everybody already reads as earning on savings. */
