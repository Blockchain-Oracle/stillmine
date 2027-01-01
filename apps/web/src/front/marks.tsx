/** The marks this page draws by itself, so they can take the colour of the place they stand on. */
import ring from '@stillmine/ui/logos/ring.webp'

/** Stellar's own mark, in the colour of the words beside it. */
export const Stellar = () => <span className="stellar" aria-hidden="true" />

/** Our icon: the ring, on the colour of the page behind it. */
export const Chip = ({ here, ...at }: { here?: boolean; x?: number; y?: number; width?: number }) => (
  <svg
    {...at}
    height={at.width}
    viewBox="118 118 64 64"
    className="chip"
    aria-hidden="true"
    data-face-here={here ? '' : undefined}
  >
    <rect x="118" y="118" width="64" height="64" rx="17" />
    <image href={ring} x="120" y="120" width="60" height="60" />
  </svg>
)
