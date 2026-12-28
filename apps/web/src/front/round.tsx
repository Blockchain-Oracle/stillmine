import { drawn, inkOf } from '@stillmine/ui/shape'

/** Somebody else's logo in a circle. `on`: what it's drawn to stand on, if it doesn't fill the circle itself. */
export const Round = ({
  logo,
  on,
  name = '',
}: {
  logo: string
  on?: 'black' | 'white' | undefined
  name?: string
}) => (
  <span className="rd" data-on={on}>
    <img src={logo} alt={name} title={name || undefined} />
  </span>
)

/** An address's face. `open`: in lines, so its old key still works. */
export const Face = ({ of, open }: { of: string; open?: boolean }) => (
  <span className="rd rd-face" data-face={inkOf(of)} data-open={open || undefined}>
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <path d={drawn(of, false, false)} />
    </svg>
  </span>
)
