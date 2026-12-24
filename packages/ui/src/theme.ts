/** The colours: the device's, or the ones somebody chose. */
export type Theme = 'device' | 'light' | 'dark'
const KEPT = 'stillmine-theme'
const dark = () => matchMedia('(prefers-color-scheme: dark)')

const kept = (): Theme => {
  try {
    const t = localStorage.getItem(KEPT)
    return t === 'light' || t === 'dark' ? t : 'device'
  } catch {
    return 'device'
  }
}
const paint = () => {
  const t = kept()
  document.documentElement.dataset.theme = t === 'device' ? (dark().matches ? 'dark' : 'light') : t
}

/** Called before the first render, so no screen flashes the wrong colour. That's why the choice is kept here too. */
export function followTheme() {
  paint()
  dark().addEventListener('change', paint)
}
export function setTheme(t: Theme) {
  if (t === kept()) return
  try {
    localStorage.setItem(KEPT, t)
  } catch {
    // It still changes, for as long as this page is open.
  }
  paint()
}
