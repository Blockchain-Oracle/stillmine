import type { ButtonHTMLAttributes, ReactNode } from 'react'

export const Mark = ({ size = 28 }: { size?: number }) => (
  <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
    <circle cx="16" cy="16" r="16" fill="var(--color-accent)" />
    <path
      d="M16 8.2a4.7 4.7 0 0 0-2.5 8.7l-1.2 5.7c-.1.7.4 1.3 1 1.3h5.4c.7 0 1.2-.6 1-1.3l-1.2-5.7A4.7 4.7 0 0 0 16 8.2Z"
      fill="#fff"
    />
  </svg>
)

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { quiet?: boolean; busy?: boolean }

/** 40 px pill. `quiet` is the grey one. `busy` keeps its width and says so to screen readers. */
export function Button({ quiet, busy, className = '', children, ...rest }: ButtonProps) {
  const look = quiet ? 'bg-strong text-ink hover:bg-line' : 'bg-ink text-on-ink hover:opacity-90'
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || busy}
      aria-busy={busy || undefined}
      className={`flex h-10 w-full items-center justify-center gap-2 rounded-button px-5 text-button transition duration-100 ease-press active:scale-[.98] disabled:opacity-50 ${look} ${className}`}
    >
      {busy && <Spinner />}
      {children}
    </button>
  )
}

export const Spinner = () => (
  <span
    aria-hidden="true"
    className="size-3.5 animate-spin rounded-full border-2 border-current/25 border-t-current motion-reduce:animate-none"
  />
)

/** A block in the exact size of what's coming, so nothing moves when it lands. */
export const Shimmer = ({ className }: { className: string }) => (
  <span aria-hidden="true" className={`shimmer block bg-card ${className}`} />
)

/** One small line for something worth knowing, such as "You're offline. Updated 10:42". */
export const Quiet = ({ children }: { children: ReactNode }) => (
  <p role="status" className="text-center text-small font-normal text-muted">
    {children}
  </p>
)

export function Row({ title, note, end }: { title: ReactNode; note?: ReactNode; end?: ReactNode }) {
  return (
    <li className="flex min-h-14 items-center justify-between gap-3 border-line border-t first:border-0">
      <span className="min-w-0">
        <span className="block truncate">{title}</span>
        {note && <span className="block truncate text-muted text-small">{note}</span>}
      </span>
      {end && <span className="shrink-0 text-right tabular-nums">{end}</span>}
    </li>
  )
}
