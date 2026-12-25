/** The mark: a coin that has come to rest. The same drawing as `apps/web/public/mark.svg` and every app icon. */
export const Brand = () => (
  <span className="wl-brand">
    <svg viewBox="0 0 64 64" width="28" height="28" aria-hidden="true">
      <rect width="64" height="64" rx="15" fill="currentColor" />
      <circle cx="32" cy="39" r="15" fill="var(--color-page)" />
    </svg>
    Stillmine
  </span>
)
