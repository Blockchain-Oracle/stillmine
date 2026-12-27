/**
 * The few parts of a browser our screens speak to, on a phone that has none: the list of pages that were open, what's
 * kept, the colours the phone is set to, and whether it's in sight. Loaded before any of them.
 */
import 'expo-sqlite/localStorage/install'
import * as Clipboard from 'expo-clipboard'
import * as Haptics from 'expo-haptics'
import { getLocales } from 'expo-localization'
import * as Network from 'expo-network'
import { Appearance, AppState, NativeModules, Platform, Share } from 'react-native'
import { isStill } from '../draw/moves.tsx'
import { sheet } from '../draw/sheet.ts'
import { isTyping } from '../draw/style.ts'

type Hears = (e: { type: string; [k: string]: unknown }) => void
/** Whoever listens, by what for. */
function hearing() {
  const by = new Map<string, Set<Hears>>()
  return {
    addEventListener(type: string, f: Hears) {
      by.set(type, (by.get(type) ?? new Set()).add(f))
    },
    removeEventListener(type: string, f: Hears) {
      by.get(type)?.delete(f)
    },
    dispatchEvent(e: { type: string }) {
      for (const f of [...(by.get(e.type) ?? [])]) f(e)
      return true
    },
  }
}
const put = (to: object, all: object) => {
  for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(all)))
    Object.defineProperty(to, k, { ...d, configurable: true })
}
const page = hearing()
put(globalThis, page)

/** Only its kind is ever looked at. */
if (!('Event' in globalThis))
  put(globalThis, {
    Event: class {
      type: string
      constructor(type: string) {
        this.type = type
      }
    },
  })

/* ---- The pages that were open ---- */
interface Entry {
  url: string
  state: unknown
}
let entries: Entry[] = [{ url: '/', state: null }]
let at = 0
const now = () => entries[at] as Entry
const cut = (mark: RegExp) => now().url.match(mark)?.[0] ?? ''
export const pages = {
  /** There's somewhere to go back to in the app. */
  get deep() {
    return at > 0
  },
  /** As if the app had just been opened. */
  afresh(url = '/') {
    entries = [{ url, state: null }]
    at = 0
    page.dispatchEvent({ type: 'popstate' })
  },
}
const move = (by: number) => {
  const to = at + by
  if (!entries[to] || !by) return
  // A browser goes there a moment later too, and the code that asked has ended by then.
  setTimeout(() => {
    at = to
    page.dispatchEvent({ type: 'popstate' })
  }, 0)
}
/** While it's being built, the app fetches its parts from the computer it's built on. */
const served = () => /^https?:\/\/[^/]+/.exec(NativeModules.SourceCode?.getConstants().scriptURL)?.[0]
put(globalThis, {
  location: {
    get pathname() {
      return cut(/^[^?#]*/)
    },
    get search() {
      return cut(/\?[^#]*/)
    },
    get hash() {
      return cut(/#.*/)
    },
    get href() {
      return `stillmine:/${now().url}`
    },
    protocol: 'stillmine:',
    origin: (__DEV__ && served()) || 'null',
    host: '',
    hostname: '',
    reload: () => pages.afresh(),
  },
  history: {
    get state() {
      return now().state
    },
    get length() {
      return entries.length
    },
    pushState(state: unknown, _: string, url?: string) {
      entries = [...entries.slice(0, at + 1), { url: url ?? now().url, state }]
      at++
    },
    replaceState(state: unknown, _: string, url?: string) {
      entries[at] = { url: url ?? now().url, state }
    },
    back: () => move(-1),
    forward: () => move(1),
    go: (by: number) => move(by),
  },
})

/* ---- What's kept only until the app is closed ---- */
const held = new Map<string, string>()
put(globalThis, {
  sessionStorage: {
    getItem: (k: string) => held.get(k) ?? null,
    setItem: (k: string, v: string) => void held.set(k, v),
    removeItem: (k: string) => void held.delete(k),
    clear: () => held.clear(),
  },
})

/* ---- What the phone is set to ---- */
const sets = new Set<() => void>()
Appearance.addChangeListener(() => {
  for (const f of sets) f()
})
/** A finger, one column, and the colours the phone has. No page asks for more. */
const isSo = (q: string) =>
  /prefers-color-scheme: dark/.test(q)
    ? Appearance.getColorScheme() === 'dark'
    : /prefers-reduced-motion/.test(q)
      ? isStill()
      : /pointer: coarse/.test(q)
put(globalThis, {
  matchMedia: (q: string) => ({
    get matches() {
      return isSo(q)
    },
    addEventListener: (_: string, f: () => void) => sets.add(f),
    removeEventListener: (_: string, f: () => void) => sets.delete(f),
  }),
})

/* ---- Whether anyone is looking, and what the page says about itself ---- */
const watching = new Set<() => void>()
let root = { theme: 'light', dir: 'ltr' }
const paint = (more: Partial<typeof root>) => {
  root = { ...root, ...more }
  for (const f of watching) f()
}
export const theRoot = {
  get: () => root,
  watch(f: () => void) {
    watching.add(f)
    return () => watching.delete(f)
  },
}
const seen = hearing()
const A_FIELD = { matches: () => true }
const A_PAGE = {
  get scrollTop() {
    return sheet.now?.top ?? 0
  },
  scrollTo: (_: number, y: number) => sheet.now?.scrollTo(y),
}
let front = AppState.currentState !== 'background'
AppState.addEventListener('change', (is) => {
  // "Inactive" is only a call or a peek at the open apps: nothing has left yet.
  if (is === 'inactive' || front === (is === 'active')) return
  front = is === 'active'
  seen.dispatchEvent({ type: 'visibilitychange' })
  page.dispatchEvent({ type: 'visibilitychange' })
})
put(globalThis, {
  document: {
    ...seen,
    title: '',
    get activeElement() {
      return isTyping() ? A_FIELD : null
    },
    get hidden() {
      return !front
    },
    get visibilityState() {
      return front ? 'visible' : 'hidden'
    },
    /** Only the open page is ever looked for by name: to find it again where it was read, and to go back to its top. */
    querySelector: (what: string) => (what === '.sc' ? A_PAGE : null),
    documentElement: {
      lang: 'en',
      dataset: {
        get theme() {
          return root.theme
        },
        set theme(theme: string) {
          paint({ theme })
          // The keyboard and the phone's own lists follow it too. Back on the phone's colours, it says which those are.
          const follows = localStorage.getItem('stillmine-theme') === 'device'
          Appearance.setColorScheme(follows ? 'unspecified' : (theme as 'light' | 'dark'))
        },
      },
      get dir() {
        return root.dir
      },
      set dir(dir: string) {
        paint({ dir })
      },
    },
  },
})

/** Says when the end of a list is near. The only one that's watched is at the end of the page it's on. */
put(globalThis, {
  IntersectionObserver: class {
    #stop: (() => void) | undefined
    #tell: (all: { isIntersecting: boolean }[]) => void
    #from: number
    constructor(tell: (all: { isIntersecting: boolean }[]) => void, { rootMargin = '0' } = {}) {
      this.#tell = tell
      this.#from = Number.parseFloat(rootMargin)
    }
    observe() {
      let was: boolean | undefined
      this.#stop = sheet.watch(() => {
        const is = sheet.left() <= this.#from
        if (is !== was) this.#tell([{ isIntersecting: is }])
        was = is
      })
    }
    disconnect() {
      this.#stop?.()
    }
  },
})

/* ---- The phone itself ---- */
let online = true
const hear = (s: Network.NetworkState) => {
  const is = !!s.isConnected && s.isInternetReachable !== false
  if (is === online) return
  online = is
  page.dispatchEvent({ type: is ? 'online' : 'offline' })
}
void Network.getNetworkStateAsync().then(hear, () => undefined)
Network.addNetworkStateListener(hear)

const phone = {
  get onLine() {
    return online
  },
  get languages() {
    return getLocales().map((l) => l.languageTag)
  },
  // What another device of theirs calls this one.
  userAgent: Platform.OS === 'ios' ? (Platform.isPad ? 'iPad' : 'iPhone') : 'Android',
  maxTouchPoints: 5,
  // Every press here is somebody's own.
  userActivation: { hasBeenActive: true },
  vibrate: () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined),
  clipboard: {
    readText: () => Clipboard.getStringAsync(),
    writeText: async (text: string) => {
      if (!(await Clipboard.setStringAsync(text))) throw new Error('Not copied')
    },
  },
  async share({ text, url }: { text?: string; url?: string }) {
    const { action } = await Share.share({ message: [text, url].filter(Boolean).join('\n') })
    if (action === Share.dismissedAction) throw Object.assign(new Error('Closed'), { name: 'AbortError' })
  },
  mediaDevices: {},
}
put(globalThis.navigator, phone)
