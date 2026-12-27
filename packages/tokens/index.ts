// Made by build.mjs from tokens.json. Change that file, then run `pnpm tokens`.
export const tokens = {
  light: {
    page: '#ffffff',
    ink: '#111110',
    soft: '#63635e',
    fill: '#f2f2f0',
    press: '#e8e8e5',
    hair: '#e6e5e1',
    ghost: '#ebebe8',
    surround: '#ededea',
    ask: '#f2f2f0',
    'ask-ink': '#111110',
    in: '#0a7f45',
    out: '#c92a2f',
    off: '#e3e3df',
    'off-ink': '#111110',
    'off-quiet': '#55554f',
    'off-raised': '#d2d2cd',
  },
  dark: {
    page: '#0f0f0e',
    ink: '#f2f1ee',
    soft: '#a3a19b',
    fill: '#1d1d1b',
    press: '#282825',
    hair: '#2b2a27',
    ghost: '#252523',
    surround: '#080807',
    ask: '#1d1d1b',
    'ask-ink': '#f2f1ee',
    in: '#45cf86',
    out: '#ff7a74',
    off: '#2a2a28',
    'off-ink': '#f2f1ee',
    'off-quiet': '#b3b1aa',
    'off-raised': '#3b3b38',
  },
  both: {
    money: '#1f1607',
    'lamp-core': '#fff0bf',
    lamp: '#ffcb50',
    'lamp-edge': '#f9a822',
    glow: '#8a5b0e',
    'glow-low': '#35240a',
  },
  text: {
    arrived: {
      size: 116,
      line: 128,
      weight: 600,
      spacing: -4.06,
    },
    money: {
      size: 76,
      line: 92,
      weight: 600,
      spacing: -2.66,
    },
    hero: {
      size: 62,
      line: 63,
      weight: 600,
      spacing: -2.36,
    },
    say: {
      size: 49,
      line: 51,
      weight: 600,
      spacing: -1.57,
    },
    balance: {
      size: 64,
      line: 64,
      weight: 600,
      spacing: -1.28,
    },
    title: {
      size: 24,
      line: 28,
      weight: 600,
      spacing: -0.48,
    },
    body: {
      size: 16,
      line: 22,
      weight: 450,
    },
    button: {
      size: 17,
      line: 24,
      weight: 600,
    },
    line: {
      size: 16,
      line: 22,
      weight: 450,
    },
    heading: {
      size: 17,
      line: 24,
      weight: 600,
    },
    small: {
      size: 14,
      line: 20,
      weight: 450,
    },
    tab: {
      size: 12,
      line: 16,
      weight: 560,
    },
  },
  radius: {
    chip: 20,
    box: 16,
    button: 29,
    sheet: 30,
  },
  press: {
    ms: 180,
    curve: [0.2, 0.8, 0.2, 1],
  },
  lamp: {
    ms: 1500,
    curve: [0.4, 0.12, 0.3, 1],
  },
} as const

export type Theme = 'light' | 'dark'
export type ColorName = keyof typeof tokens.light
export type InkName = 'teal' | 'indigo' | 'cobalt' | 'plum' | 'slate' | 'yellow' | 'sky' | 'apricot'
