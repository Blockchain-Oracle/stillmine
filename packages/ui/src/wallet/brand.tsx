/** The mark: a coin that stays still, with the light on behind it. The same drawing as `scripts/icons.mjs` makes for every app. */
export const Mark = ({ size = 28 }: { size?: number }) => (
  <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" className="shrink-0">
    <defs>
      <radialGradient id="mark-light" r=".75">
        <stop stopColor="var(--color-lamp-core)" />
        <stop offset=".6" stopColor="var(--color-lamp)" />
        <stop offset="1" stopColor="var(--color-lamp-edge)" />
      </radialGradient>
      <radialGradient id="mark-glow">
        <stop offset=".58" stopColor="#fff7dc" />
        <stop offset=".78" stopColor="#ffe29a" />
        <stop offset="1" stopColor="var(--color-lamp)" stopOpacity="0" />
      </radialGradient>
    </defs>
    <rect width="64" height="64" rx="15" fill="url(#mark-light)" />
    <circle cx="32" cy="32" r="27" fill="url(#mark-glow)" />
    <circle cx="32" cy="32" r="16" fill="var(--color-money)" />
  </svg>
)

export const Brand = () => (
  <span className="wl-brand">
    <Mark />
    Stillmine
  </span>
)
