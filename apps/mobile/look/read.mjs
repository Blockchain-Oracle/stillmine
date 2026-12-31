/**
 * Reads the look the website has, for the phone to draw by. A phone has no CSS, so every rule is taken apart here, and
 * `src/draw` puts them on. What a phone can't do stops this, until `phone.css` says what to do instead. That way the
 * two never drift apart without anyone noticing.
 */
import { globSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compile } from '@tailwindcss/node'
import { Scanner } from '@tailwindcss/oxide'
import postcss from 'postcss'
import parser from 'postcss-selector-parser'
import { widthsOf } from './letters.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const find = createRequire(import.meta.url).resolve
const ui = dirname(find('@stillmine/ui/styles.css'))
export const TO = join(here, '../src/draw/look.gen.json')

/** A phone has none of these, or does them its own way. */
const NOT_HERE = new Set(
  `accent-color animation animation-delay animation-name appearance backdrop-filter border-collapse border-style border-top-style caret-color clip-path color-scheme contain-intrinsic-size
   content-visibility counter-increment counter-reset cursor field-sizing filter font-variant-numeric image-rendering isolation list-style-type outline outline-color
   outline-offset outline-style outline-width overflow-anchor overscroll-behavior overscroll-behavior-x resize scroll-margin-bottom scroll-padding
   scroll-snap-align scroll-snap-type scrollbar-width text-decoration-thickness
   text-underline-offset transform-box transition transition-delay transition-duration transition-property
   transition-timing-function user-select vertical-align will-change word-spacing hyphens`.split(/\s+/),
)
/** What `src/draw/style.ts` knows how to put on. */
const KNOWN = new Set(
  `-webkit-line-clamp -webkit-text-security align-content align-items align-self aspect-ratio background background-color border border-block-end
   border-block-start border-bottom border-color border-radius border-top border-top-color border-top-width border-width
   bottom box-shadow box-sizing color column-gap container-type content direction display fill flex flex-basis flex-direction flex-grow
   flex-shrink flex-wrap font-size font-style font-weight gap grid-area grid-auto-columns grid-auto-flow grid-column grid-row grid-template-columns grid-template-rows height
   inset inset-block inset-block-end inset-block-start inset-inline inset-inline-end inset-inline-start
   justify-content justify-items justify-self
   left letter-spacing line-height list-style mask mask-image margin margin-block margin-bottom margin-inline margin-inline-end margin-inline-start
   margin-left margin-right margin-top max-height max-width min-height min-width object-fit opacity order overflow
   overflow-wrap overflow-x overflow-y padding padding-block padding-block-end padding-block-start padding-bottom
   padding-inline padding-inline-end padding-inline-start padding-left padding-right padding-top place-items
   mix-blend-mode pointer-events position right rotate row-gap scale stroke stroke-dasharray stroke-dashoffset stroke-linecap stroke-linejoin stroke-width text-align text-anchor text-decoration
   text-decoration-color text-decoration-line text-overflow text-wrap top touch-action transform transform-origin translate unicode-bidi vector-effect visibility white-space width word-break z-index zoom
   -rn-moves -rn-tears font-family`.split(/\s+/),
)
/** A finger never rests on something without pressing it, and nothing here has a browser's own parts. */
const NO_SUCH =
  /:hover|:focus-visible|::(?!placeholder|before|after)|::?-(webkit|moz|ms)-|:marker|:popover-open|:target|:host/
const ORDER = { properties: 0, theme: 0, base: 1, components: 2, utilities: 3 }
const PLAIN = 4

const wrong = []
/** The ones other pages build on come before them, as in what those pages ask for. */
const ORDERED = ['swap.css', 'send.css', 'settings.css', 'coin.css', 'paid.css', 'safety.css']
const turn = (f) => (ORDERED.indexOf(basename(f)) + ORDERED.length + 1) % (ORDERED.length + 1)

/** Whatever a rule asks of the screen, or nothing when no phone is ever like that. */
function one(params, now) {
  if (/prefers-reduced-motion|hover|forced-colors|print|prefers-color-scheme|orientation/.test(params))
    return undefined
  const is = { ...now }
  for (const [, side, name, px] of params.matchAll(/\((min|max)-(width|height):\s*([\d.]+)(?:px)?\)/g))
    is[side + name[0]] = Number(px)
  for (const [, name, sign, n, unit] of params.matchAll(
    /\((width|height)\s*(>=|<=|<|>)\s*([\d.]+)(px|rem)\)/g,
  ))
    is[(sign[0] === '>' ? 'min' : 'max') + name[0]] = Number(n) * (unit === 'rem' ? 16 : 1)
  // One column, on the biggest phone too.
  return is.minw >= 480 ? undefined : is
}
/** With a comma any of them will do, so each stands by itself. */
const when = (params, now) =>
  split(params)
    .map((p) => one(p, now))
    .filter(Boolean)

/** `a :is(b, c)` as `a b` and `a c`, so what's left to compare is simple. */
function spread(selector) {
  const out = [selector]
  for (;;) {
    const at = out.findIndex((s) => /:(is|where)\(/.test(s))
    if (at < 0) return out
    const s = out[at]
    const m = /:(is|where)\(/.exec(s)
    const from = m.index + m[0].length
    let depth = 1
    let to = from
    while (depth) {
      if (s[to] === '(') depth++
      if (s[to] === ')') depth--
      to++
    }
    // Whatever stands in `:where()` weighs nothing, so what it would weigh is written behind it, to be taken off again.
    const parts = split(s.slice(from, to - 1)).map((p) =>
      m[1] === 'where' ? `${p}:weighs(n${spread(p).map(take)[0].weight})` : p,
    )
    const [before, after] = [s.slice(0, m.index), s.slice(to)]
    out.splice(
      at,
      1,
      ...parts.map((p) => {
        // Names of tags come first: `.a:is(button)` is `button.a`.
        const last = /[^\s>+~]*$/.exec(before)[0]
        const tag = /^[a-z][a-z0-9]*/.exec(p.trim())?.[0]
        return tag && last && !/\s/.test(p.trim())
          ? `${before.slice(0, before.length - last.length)}${tag}${last}${p.trim().slice(tag.length)}${after}`
          : `${before}${p.trim()}${after}`
      }),
    )
  }
}
function split(list) {
  const out = ['']
  let depth = 0
  for (const c of list) {
    if (c === '(' || c === '[') depth++
    if (c === ')' || c === ']') depth--
    if (c === ',' && !depth) out.push('')
    else out[out.length - 1] += c
  }
  return out.map((s) => s.trim())
}

const asked = []
/** Right to left: what the element itself must be, then what stands around it. */
function take(selector) {
  const root = parser().astSync(selector).nodes[0]
  const parts = [{}]
  const links = []
  let weight = 0
  for (const n of root.nodes) {
    const p = parts.at(-1)
    if (n.type === 'combinator') {
      links.push(n.value.trim() || ' ')
      parts.push({})
    } else if (n.type === 'tag') {
      p.tag = n.value
      weight += 1
    } else if (n.type === 'class') {
      p.cls = [...(p.cls ?? []), n.value]
      weight += 100
    } else if (n.type === 'attribute') {
      p.attr = [...(p.attr ?? []), n.value === undefined ? [n.attribute] : [n.attribute, n.value]]
      weight += 100
    } else if (n.type === 'pseudo' && n.value === ':weighs') {
      weight -= Number(`${n.nodes[0]}`.slice(1))
    } else if (n.type === 'pseudo' && n.value === ':not') {
      const all = n.nodes.flatMap((x) => spread(`${x}`.trim())).map(take)
      p.not = [...(p.not ?? []), ...all.map(({ weight: _, ...s }) => s)]
      weight += Math.max(...all.map((s) => s.weight))
    } else if (n.type === 'pseudo' && n.value === ':has') {
      const all = n.nodes.flatMap((x) => spread(`${x}`.trim()))
      p.has = [...(p.has ?? []), all.map(ask)]
      weight += 100
    } else if (n.type === 'pseudo' && /^::(before|after)$/.test(n.value)) {
      // Drawn as one more thing inside it.
      links.push('>')
      parts.push({ tag: n.value })
      weight += 1
    } else if (n.type === 'pseudo') {
      const is = `${n}`.trim()
      if (
        !/^:(first-child|last-child|only-child|only-of-type|first-of-type|last-of-type|nth-child\(\d+\)|nth-of-type\(\d+\)|disabled|enabled|active|checked|empty|focus|focus-within|root|placeholder-shown)$|^::placeholder$/.test(
          is,
        )
      )
        wrong.push(`${selector}: ${is}`)
      p.is = [...(p.is ?? []), is.replace(/^:+/, '')]
      weight += 100
    } else if (n.type !== 'universal' && n.type !== 'comment') wrong.push(`${selector}: ${n.type}`)
  }
  parts.reverse()
  links.reverse()
  return { parts, links, weight }
}
/** What stands inside, or after it, for `:has()`. Whatever fits it says so to those above it. */
function ask(inner) {
  const lead = /^[>+~]/.exec(inner)?.[0] ?? ' '
  const known = asked.findIndex((a) => a.inner === inner)
  if (known >= 0) return known
  const i = asked.push({ inner }) - 1
  const { weight: _, ...sel } = take(inner.replace(/^[>+~]\s*/, ''))
  asked[i] = { inner, lead, ...sel }
  return i
}

/** A colour mixed from ours has one without them before it, for old browsers. What counts is the one behind `@supports`. */
const real = (d) => (d.name === 'supports' && d.params.includes('color-mix') ? d.nodes : [d])

const rules = []
function walk(container, { layer, now, above }) {
  for (const n of container.nodes ?? []) {
    if (n.type === 'atrule') {
      if (n.name === 'layer') {
        if (n.nodes) walk(n, { layer: ORDER[n.params] ?? PLAIN, now, above })
      } else if (n.name === 'media' || n.name === 'container') {
        for (const is of when(n.params, now)) walk(n, { layer, now: is, above })
      } else if (
        !['keyframes', 'property', 'supports', 'font-face', 'starting-style', 'charset'].includes(n.name)
      )
        wrong.push(`@${n.name} ${n.params}`)
    } else if (n.type === 'rule') {
      const names = n.selectors.flatMap((s) =>
        (above ?? ['']).map((a) => (!a ? s : s.includes('&') ? s.replaceAll('&', a) : `${a} ${s}`)),
      )
      const mine = names.flatMap(spread).filter((s) => !NO_SUCH.test(s))
      if (!mine.length) continue
      const does = []
      for (const d of (n.nodes ?? []).flatMap(real)) {
        if (d.type !== 'decl') continue
        if (!d.prop.startsWith('--') && !KNOWN.has(d.prop)) {
          if (!NOT_HERE.has(d.prop) && !/^-(webkit|moz)/.test(d.prop))
            wrong.push(`${n.selector} { ${d.prop}: ${d.value} }`)
          continue
        }
        // For Tailwind's own workings.
        if (/^--tw-/.test(d.value)) continue
        does.push(d.important ? [d.prop, d.value, 1] : [d.prop, d.value])
      }
      if (does.length)
        for (const s of mine) {
          const { weight, ...sel } = take(s)
          rules.push({ ...sel, w: [layer, weight, rules.length], does, ...(now && { now }) })
        }
      walk(n, { layer, now, above: mine })
    }
  }
}

export async function readLook() {
  rules.length = asked.length = wrong.length = 0
  const entry = join(ui, 'styles.css')
  // The browser's own reset is left out: `src/draw/style.ts` starts from what a tag means on a phone.
  const css = readFileSync(entry, 'utf8')
    .replace(
      '@import "tailwindcss";',
      `@layer theme, base, components, utilities;
       @import "${find('tailwindcss/theme.css')}" layer(theme);
       @import "${find('tailwindcss/utilities.css')}" layer(utilities);`,
    )
    .replace(/@import "@fontsource[^;]+;/, '')
    .replace('@stillmine/tokens/web.css', find('@stillmine/tokens/web.css'))
  // Every page's own look too, which the website only downloads with that page. The front page isn't in the app, and
  // nobody looks around in it without a wallet of their own.
  const pages = globSync('wallet/**/*.css', { cwd: ui })
    .filter((f) => !/^wallet\/(wallet|scene|home|guest)\.css$|\/front\//.test(f))
    .sort((a, b) => turn(a) - turn(b) || a.localeCompare(b))
    .map((f) => readFileSync(join(ui, f), 'utf8'))
  const made = await compile(css, { base: ui, onDependency: () => undefined })
  const words = new Scanner({ sources: [{ base: ui, pattern: '**/*', negated: false }] }).scan()
  walk(postcss.parse(made.build(words)), { layer: PLAIN })
  for (const page of pages) walk(postcss.parse(page), { layer: PLAIN })
  walk(postcss.parse(readFileSync(join(here, 'phone.css'), 'utf8')), { layer: PLAIN + 1 })
  if (wrong.length)
    throw new Error(
      `The phone can't draw these. Say what it does instead in look/phone.css:\n${[...new Set(wrong)].join('\n')}`,
    )
  rules.sort((a, b) => a.w[0] - b.w[0] || a.w[1] - b.w[1] || a.w[2] - b.w[2])
  const font = (name) => widthsOf(find(`@expo-google-fonts/geist/${name}/Geist_${name}.ttf`))
  return {
    rules: rules.map(({ w: _, ...r }) => r),
    asked: asked.map(({ inner: _, ...a }) => a),
    letters: { 500: font('500Medium'), 600: font('600SemiBold') },
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const look = await readLook()
  writeFileSync(TO, JSON.stringify(look))
  console.log(
    `${look.rules.length} rules, ${look.asked.length} asked about, ${Math.round(JSON.stringify(look).length / 1024)} kB`,
  )
}
