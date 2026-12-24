import type { ButtonHTMLAttributes, ReactNode } from 'react'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { quiet?: boolean; busy?: boolean }

/** 56 high. `quiet` is the grey one. A disabled one often says what's missing, so its words stay readable. `busy` keeps its size and says so to screen readers. */
export function Button({ quiet, busy, className = '', children, ...rest }: ButtonProps) {
  const look = quiet ? 'bg-fill text-ink hover:bg-press' : 'bg-ink text-page'
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || busy}
      aria-busy={busy || undefined}
      className={`flex h-14 w-full items-center justify-center gap-2 whitespace-nowrap rounded-button px-5 text-button transition duration-160 ease-press active:scale-[.97] disabled:active:scale-100 motion-reduce:active:scale-100 ${busy ? '' : 'disabled:bg-fill disabled:text-soft'} ${look} ${className}`}
    >
      {busy && <Spinner />}
      {children}
    </button>
  )
}

export const Spinner = ({ size = 18 }: { size?: number }) => (
  <span
    aria-hidden="true"
    style={{ width: size, height: size }}
    className="block shrink-0 animate-spin rounded-full border-2 border-current/25 border-t-current motion-reduce:animate-none"
  />
)

/** A block in the exact size of what's coming, so nothing moves when it lands. */
export const Shimmer = ({ className }: { className: string }) => (
  <span aria-hidden="true" className={`ghost ${className}`} />
)

/** One small line for something worth knowing, such as "You're offline. Updated 10:42". */
export const Quiet = ({ children }: { children: ReactNode }) => (
  <p role="status" className="text-center text-small text-soft">
    {children}
  </p>
)

export function Row({ title, note, end }: { title: ReactNode; note?: ReactNode; end?: ReactNode }) {
  return (
    <li className="flex min-h-14 items-center justify-between gap-3">
      <span className="min-w-0">
        <span className="block truncate">{title}</span>
        {note && <span className="block truncate text-small text-soft">{note}</span>}
      </span>
      {end && <span className="shrink-0 text-right tabular-nums">{end}</span>}
    </li>
  )
}
