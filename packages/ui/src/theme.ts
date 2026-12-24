/** Follows the device. Called before the first render, so no screen flashes the wrong colour. */
export function followTheme() {
  const dark = matchMedia('(prefers-color-scheme: dark)')
  const set = () => {
    document.documentElement.dataset.theme = dark.matches ? 'dark' : 'light'
  }
  set()
  dark.addEventListener('change', set)
}
