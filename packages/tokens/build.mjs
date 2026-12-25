/**
 * Turns tokens.json into the files each surface reads: web.css (Tailwind 4 for the website and extension),
 * native.css (Tailwind 4 through Uniwind for the phone) and index.ts (plain values for code).
 */
import { readFileSync, writeFileSync } from 'node:fs'

const at = (f) => new URL(f, import.meta.url)
const t = JSON.parse(readFileSync(at('tokens.json'), 'utf8'))
const note = '/* Made by build.mjs from tokens.json. Change that file, then run `pnpm tokens`. */\n'
const vars = (theme, pad) =>
  Object.entries(t[theme])
    .map(([k, v]) => `${pad}--color-${k}: ${v};`)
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
  --font-sans: "Mona Sans Variable", system-ui, sans-serif;
  --ease-press: ${curve(t.press.curve)};
  --ease-lamp: ${curve(t.lamp.curve)};
  --lamp-ms: ${t.lamp.ms}ms;
}

@layer theme {
  [data-theme="dark"] {
${vars('dark', '    ')}
  }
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
export const tokens = ${JSON.stringify(t, null, 2)} as const

export type Theme = 'light' | 'dark'
export type ColorName = keyof typeof tokens.light
`,
)
