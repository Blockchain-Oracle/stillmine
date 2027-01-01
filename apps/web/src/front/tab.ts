/**
 * The header: a tab that hangs from the top edge, drawn as one shape. It pulls up into the edge while they read, comes
 * back down when they go up, and stretches into Get Stillmine when they press it. The banner over it goes and comes with it.
 */
import { clamp, mix } from '@stillmine/ui/wires'
import { follows, still } from './moves.ts'

/** A spring that rests. `k`: how strong, `d`: how fast it calms down. */
function spring(k: number, d: number) {
  const s = {
    ...{ at: 0, to: 0, v: 0 },
    step(dt: number) {
      for (let t = dt; t > 0; t -= 0.004) {
        const h = Math.min(t, 0.004)
        s.v += (k * (s.to - s.at) - d * s.v) * h
        s.at += s.v * h
      }
      if (Math.abs(s.to - s.at) < 0.0005 && Math.abs(s.v) < 0.005) [s.at, s.v] = [s.to, 0]
      return s.at !== s.to || s.v !== 0
    },
  }
  return s
}

/**
 * From its top left corner. The shoulders curve out into the edge it hangs from. `sag`: how far the middle of its lower
 * edge runs ahead of the rest while it moves.
 */
function shape(w: number, h: number, shoulder: number, round: number, sag: number): string {
  const s = Math.min(shoulder, h * 0.5)
  const r = Math.min(round, h - s)
  const k = 0.42
  return [
    `M${-s - 1} -2H${w + s + 1}V0H${w + s}C${w + s * k} 0 ${w} ${s * k} ${w} ${s}V${h - r}`,
    `C${w} ${h - r * k} ${w - r * k} ${h} ${w - r} ${h}Q${w / 2} ${h + sag * 2} ${r} ${h}`,
    `C${r * k} ${h} 0 ${h - r * k} 0 ${h - r}V${s}C0 ${s * k} ${-s * k} 0 ${-s} 0H${-s - 1}Z`,
  ].join('')
}

export interface Tab {
  opens: (is: boolean) => void
  stop: () => void
}
/** `asks`: something closed it that wasn't its own button. `back`: the button has the keyboard again. */
export function tab(hd: HTMLElement, asks: (back?: boolean) => void): Tab {
  const $ = <E extends Element = HTMLElement>(q: string) => hd.querySelector(q) as unknown as E
  const [path, row, get] = [$<SVGPathElement>('.hd-shape path'), $('.hd-row'), $('.hd-get')]
  const strip = document.querySelector<HTMLElement>('.strip')
  const [here, open, tall] = [spring(380, 30), spring(330, 29), spring(330, 29)]
  let [W, w0, h0, w1, edge, was, asked, then, openedAt] = [0, 0, 0, 0, 0, scrollY, 0, 0, 0]
  let isOpen = false
  // The banner is there from the first picture. It only moves with the tab once that has come down.
  let down = false
  const under = () => edge * (down ? clamp(still() ? here.to : here.at) : 1)
  const all = new AbortController()
  const on = { signal: all.signal }

  function draw() {
    const calm = still()
    const [at, o] = calm ? [here.to, open.to] : [here.at, open.at]
    const small = W < 900
    const w = mix(w0, w1, o)
    // One panel can be taller than the other, and they can change while it's open.
    const h1 = h0 + (calm ? tall.to : tall.at)
    const full = mix(h0, h1, o)
    const h = Math.max(0, full * at)
    const runs = (here.v * full + open.v * (h1 - h0)) * 0.006
    const sag = calm ? 0 : Math.max(-9, Math.min(9, runs))
    if (at >= 1) down = true
    const top = under()
    if (strip) strip.style.transform = `translateY(${top - edge}px)`
    // Pulled down past the top, the page takes the banner with it, and the tab follows.
    hd.style.transform = `translate(${(W - w) / 2}px, ${top + Math.max(0, -scrollY)}px)`
    hd.style.visibility = 'visible'
    const round = mix(small ? 24 : 28, small ? 30 : 38, clamp(o))
    path.setAttribute('d', shape(w, h, small ? 14 : 24, round, sag))
    // What's in it is fixed to the lower edge, so it goes up with it and not through it.
    Object.assign(row.style, {
      width: `${w}px`,
      transform: `translateY(${h - full}px)`,
      opacity: String(clamp(at * 3 - 1.7)),
    })
    const beside = Math.max(0, (w1 - w) / 2)
    Object.assign(get.style, {
      transform: `translate(${(w - w1) / 2}px, ${mix(-22, 0, clamp(o))}px)`,
      opacity: String(clamp(o * 2.6 - 1.4)),
      clipPath: `inset(0 ${beside}px ${Math.max(0, h0 + tall.to - h)}px round ${clamp(1 - o) ? 28 : 0}px)`,
    })
  }
  function runs(now: number) {
    const dt = Math.min(0.032, (now - then) / 1000)
    then = now
    const moving = [here.step(dt), open.step(dt), tall.step(dt)].some(Boolean)
    draw()
    asked = moving && !still() ? requestAnimationFrame(runs) : 0
    if (!asked && !isOpen) get.style.visibility = 'hidden'
  }
  function goes() {
    if (asked) return
    then = performance.now()
    asked = requestAnimationFrame(runs)
  }
  const shows = (is: boolean) => {
    if (here.to === +is) return
    here.to = +is
    if (!is) down = true
    // What hangs from it goes up with it.
    hd.toggleAttribute('data-away', !is)
    goes()
  }

  /** The place behind the tab decides its colours. */
  function paints() {
    const y = edge + h0 / 2
    for (const p of document.querySelectorAll<HTMLElement>('[data-place]')) {
      const { top, bottom } = p.getBoundingClientRect()
      if (top > y || bottom <= y) continue
      const { place = 'yellow' } = p.dataset
      if (hd.dataset.ink !== place) hd.dataset.ink = place
      return
    }
  }
  function moves() {
    const y = scrollY
    if (isOpen && Math.abs(y - openedAt) > 90) asks()
    if (!isOpen) {
      if (y < edge + 60) shows(true)
      else if (Math.abs(y - was) > 2) shows(y < was)
    }
    if (Math.abs(y - was) > 2 || y < edge + 60) was = y
    paints()
    if (!asked) draw()
  }
  function fits() {
    W = document.documentElement.clientWidth
    const small = W < 900
    row.style.width = 'max-content'
    delete hd.dataset.tight
    w0 = small ? Math.min(W - 32, 560) : Math.ceil(row.offsetWidth)
    // Where the words are longer, the mark stands for the name.
    if (small && row.offsetWidth > w0) hd.dataset.tight = ''
    h0 = small ? 60 : 68
    w1 = small ? w0 : Math.max(w0, 800)
    get.style.width = `${w1}px`
    tall.to = get.offsetHeight
    if (!isOpen) [tall.at, tall.v] = [tall.to, 0]
    else if (tall.at !== tall.to) goes()
    edge = strip?.offsetHeight ?? 0
    draw()
    paints()
  }

  addEventListener('keydown', (e) => e.key === 'Escape' && isOpen && asks(true), on)
  addEventListener('pointerdown', (e) => isOpen && !hd.contains(e.target as Node) && asks(), on)
  // It stays reachable while it's away: the Tab key brings it back down.
  for (const it of [hd, strip]) it?.addEventListener('focusin', () => shows(true), on)
  hd.addEventListener(
    'focusout',
    (e) => isOpen && e.relatedTarget && !hd.contains(e.relatedTarget as Node) && asks(),
    on,
  )
  // The story and the eight colours change what's behind it while nobody scrolls.
  const changed = new MutationObserver(paints)
  changed.observe(document.body, { subtree: true, attributeFilter: ['data-place'] })
  const words = $('nav')
  const stops = follows({ fits, moves }, [document.documentElement, words, get])
  // It comes down once its letters are there, so it's never seen changing its width.
  document.fonts.ready.then(() => {
    if (all.signal.aborted) return
    fits()
    shows(true)
  })
  return {
    opens(is) {
      if (is === isOpen) return
      isOpen = is
      open.to = +is
      openedAt = scrollY
      if (is) {
        get.style.visibility = 'visible'
        shows(true)
      }
      goes()
    },
    stop() {
      all.abort()
      changed.disconnect()
      stops()
      cancelAnimationFrame(asked)
    },
  }
}
