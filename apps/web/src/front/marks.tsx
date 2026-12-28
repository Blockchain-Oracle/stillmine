/** The marks this page draws by itself, so they can take the colour of the place they stand on. */
import { drawn, OTHER, placed, RING } from '@stillmine/ui/wires'

/** Stellar's own mark, in the colour of the words beside it. */
export const Stellar = () => <span className="stellar" aria-hidden="true" />

/** The two lines of our icon: 19.4 large in a square of 64, as in the file. */
const LINES = drawn(placed(RING, 19.4)) + drawn(placed(OTHER, 19.4))
/** Our icon, in the colour of the page behind it. */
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
    <path d={LINES} />
  </svg>
)
