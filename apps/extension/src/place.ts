/**
 * Where they were. A popup closes at the first click beside it, also when that click was only to copy an address for the
 * payment they're writing. So it opens again on the same page, with its way back, for a few minutes.
 */
const KEPT = 'stillmine-popup'
const MINUTE = 60_000
const KEEPS = 5 * MINUTE

interface Page {
  at: string
  state: unknown
}
interface Pages {
  when: number
  pages: Page[]
}

/** Where words are typed or shown, nothing is found again by whoever opens it next. */
const secret = (at: string) => /^\/(bring|backup|protection\/words)/.test(at)
/** Something that's over is only looked at once. */
const over = (at: string) => /^\/(payment|activity\/)/.test(at)

/** What stands after the # is the wallet's own page. */
const at = (url: string | null) => `/${new URL(url ?? '', location.href).hash.replace(/^#?\/?/, '')}`

export function keepPlace() {
  const states = new Map<string, unknown>()
  const { navigation } = window
  const save = () => {
    const now = navigation.currentEntry
    if (!now) return
    states.set(now.key, history.state)
    const pages = navigation
      .entries()
      .slice(0, now.index + 1)
      .map((e) => ({ at: at(e.url), state: states.get(e.key) }))
    localStorage.setItem(KEPT, JSON.stringify({ when: Date.now(), pages } satisfies Pages))
  }
  try {
    const was = JSON.parse(localStorage.getItem(KEPT) ?? 'null') as Pages | null
    const age = Date.now() - (was?.when ?? 0)
    const last = was?.pages.at(-1)
    if (!location.hash && was && last && !secret(last.at) && age < (over(last.at) ? MINUTE : KEEPS)) {
      const pages = was.pages.filter((p) => !secret(p.at))
      for (const [i, p] of pages.entries()) {
        history[i ? 'pushState' : 'replaceState'](p.state, '', `#${p.at}`)
        if (navigation.currentEntry) states.set(navigation.currentEntry.key, p.state)
      }
    }
  } catch {
    // Unreadable is the same as nowhere.
  }
  save()
  // What a page keeps with itself is written into its entry a moment after it's opened, and changes while they type.
  navigation.addEventListener('currententrychange', () => queueMicrotask(save))
  // Counted from when it was closed, and not from the last page they opened.
  setInterval(save, 5_000)
  window.addEventListener('pagehide', save)
}

/** A full tab that was opened for something. `?for=backup#/bring` says so to the page, and then leaves the address bar. */
export function fromAddress() {
  const why = new URLSearchParams(location.search).get('for')
  if (why) history.replaceState(why, '', location.pathname + location.hash)
}
