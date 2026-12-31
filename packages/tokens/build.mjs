/**
 * Turns tokens.json into the files each surface reads: web.css (Tailwind 4 for the website and extension),
 * native.css (Tailwind 4 through Uniwind for the phone), index.ts (plain values for code), page.ts (the two colours the very
 * first moment needs) and inks.ts (the wallets' own colours, for code).
 */
import { readFileSync, writeFileSync } from 'node:fs'

const at = (f) => new URL(f, import.meta.url)
const t = JSON.parse(readFileSync(at('tokens.json'), 'utf8'))
const note = '/* Made by build.mjs from tokens.json. Change that file, then run `pnpm tokens`. */\n'
const vars = (theme, pad) =>
  Object.entries(t[theme])
    .map(([k, v]) => `${pad}--color-${k}: ${v};`)
    .join('\n')
const own = (values, pad) =>
  Object.entries(values)
    .map(([k, v]) => `${pad}--${k}: ${v};`)
    .join('\n')
/** A wallet's own colour, on whatever says `data-ink`, with the one that stands out on black (`lit`), and the picture of an address, on whatever says `data-face`. */
const inks = Object.entries(t.inks)
  .map(
    ([name, { light, dark, face }]) => `  [data-ink="${name}"] {
${own({ ...light, lit: dark.accent }, '    ')}
  }
  [data-theme="dark"] [data-ink="${name}"] {
${own(dark, '    ')}
  }
  [data-face="${name}"] {
${own(face, '    ')}
  }`,
  )
  .join('\n')
const curve = (c) => `cubic-bezier(${c.join(', ')})`
const px = (n) => `${n}px`
const scale = [
  ...Object.entries(t.text).flatMap(([k, v]) => [
    `  --text-${k}: ${px(v.size)};`,
    `  --text-${k}--line-height: ${px(v.line)};`,
    `  --text-${k}--font-weight: ${v.weight};`,
    // Always said: `text-balance` is also the name of a way to wrap, and lends its spacing to a size that has none.
    `  --text-${k}--letter-spacing: ${px(v.spacing ?? 0)};`,
  ]),
  ...Object.entries(t.radius).map(([k, v]) => `  --radius-${k}: ${px(v)};`),
].join('\n')

writeFileSync(
  at('web.css'),
  `${note}@custom-variant dark (&:where([data-theme=dark], [data-theme=dark] *));

@theme {
${vars('light', '  ')}
${vars('both', '  ')}
${scale}
  --font-sans: "Geist Variable", system-ui, sans-serif;
  --ease-press: ${curve(t.press.curve)};
  --ease-lamp: ${curve(t.lamp.curve)};
  --lamp-ms: ${t.lamp.ms}ms;
}

@layer theme {
  [data-theme="dark"] {
${vars('dark', '    ')}
  }
${inks}
}
`,
)

writeFileSync(
  at('native.css'),
  `${note}@theme {
${vars('both', '  ')}
${scale}
  --font-sans: "Inter";
  --font-mono: "Menlo";
  --font-mono-android: "monospace";
}

@layer theme {
  :root {
    @variant light {
${vars('light', '      ')}
    }

    @variant dark {
${vars('dark', '      ')}
    }
  }
}
`,
)

writeFileSync(
  at('index.ts'),
  `// Made by build.mjs from tokens.json. Change that file, then run \`pnpm tokens\`.
export const tokens = ${JSON.stringify({ ...t, inks: undefined }, null, 2)} as const

export type Theme = 'light' | 'dark'
export type ColorName = keyof typeof tokens.light
export type InkName = ${Object.keys(t.inks)
    .map((k) => `'${k}'`)
    .join(' | ')}
`,
)

writeFileSync(
  at('inks.ts'),
  `// Made by build.mjs from tokens.json. Change that file, then run \`pnpm tokens\`.
/** In a file of their own, so a page that only needs the plain colours doesn't carry them. */
export const inks = ${JSON.stringify(t.inks, null, 2)} as const
`,
)

writeFileSync(
  at('page.ts'),
  `// Made by build.mjs from tokens.json. Change that file, then run \`pnpm tokens\`.
/** What the browser's own bar takes on, before anything else is here. */
export const page = { light: '${t.light.page}', dark: '${t.dark.page}' } as const
`,
)
