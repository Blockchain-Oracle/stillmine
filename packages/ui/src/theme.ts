import { tokens } from '@stillmine/tokens'

/** Light, until somebody chooses the dark, or whatever their device has. */
export type Theme = 'device' | 'light' | 'dark'
const KEPT = 'stillmine-theme'
const dark = () => matchMedia('(prefers-color-scheme: dark)')

const kept = (): Theme => {
  try {
    const t = localStorage.getItem(KEPT)
    return t === 'device' || t === 'dark' ? t : 'light'
  } catch {
    return 'light'
  }
}
const paint = () => {
  const t = kept()
  const now = t === 'device' ? (dark().matches ? 'dark' : 'light') : t
  document.documentElement.dataset.theme = now
  // The browser's own bar goes with it.
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tokens[now].page)
}

/** The one they chose on this device, if they ever did. */
export const pickedTheme = (): Theme | undefined => {
  try {
    return localStorage.getItem(KEPT) === null ? undefined : kept()
  } catch {
    return undefined
  }
}
/** What's on screen now. */
export const isDark = () => document.documentElement.dataset.theme === 'dark'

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
