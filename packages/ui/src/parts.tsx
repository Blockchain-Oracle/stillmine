import type { ButtonHTMLAttributes, ReactNode } from 'react'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { quiet?: boolean; busy?: boolean }

/** 58 high. `quiet` is the grey one. A disabled one often says what's missing, so its words stay readable. `busy` keeps its size and says so to screen readers. */
/** The look of everything big that's pressed. */
const pressed = (quiet?: boolean) =>
  `flex h-14.5 w-full items-center justify-center gap-2.5 text-balance rounded-button px-5 text-button transition duration-160 ease-press active:scale-[.97] disabled:active:scale-100 motion-reduce:active:scale-100 ${
    quiet ? 'bg-fill text-ink hover:bg-press' : 'bg-ink text-page'
  }`

export function Button({ quiet, busy, className = '', children, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || busy}
      aria-busy={busy || undefined}
      className={`${pressed(quiet)} ${busy ? '' : 'disabled:bg-fill disabled:text-soft'} ${className}`}
    >
      {busy && <Spinner />}
      {children}
    </button>
  )
}

/** One that opens another app. A phone only lets a real link do that. `away`: another website, beside this page. */
export const ButtonLink = ({
  href,
  onClick,
  away,
  children,
}: {
  href: string
  onClick?: () => void
  away?: boolean
  children: ReactNode
}) => (
  <a
    href={href}
    onClick={onClick}
    className={pressed()}
    {...(away && { target: '_blank', rel: 'noreferrer' })}
  >
    {children}
  </a>
)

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
      {end && <span className="shrink-0 text-right lining-nums">{end}</span>}
    </li>
  )
}
