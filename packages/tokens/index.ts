// Made by build.mjs from tokens.json. Change that file, then run `pnpm tokens`.
export const tokens = {
  light: {
    page: '#ffffff',
    sheet: '#fcfcfc',
    tile: '#f8f8f8',
    card: '#f3f3f3',
    strong: '#ededed',
    line: '#e2e2e2',
    ink: '#171717',
    muted: '#6f6f6f',
    faint: '#8f8f8f',
    'on-ink': '#ffffff',
    accent: '#30a46c',
    good: '#18794e',
    'good-bg': '#ddf3e4',
    warn: '#ad5700',
    'warn-bg': '#fff4d5',
    bad: '#cd2b31',
    'bad-bg': '#ffefef',
    bar: '#ffffffdb',
    sweep: '#ffffffb8',
  },
  dark: {
    page: '#000000',
    sheet: '#161616',
    tile: '#161616',
    card: '#232323',
    strong: '#282828',
    line: '#343434',
    ink: '#ededed',
    muted: '#a0a0a0',
    faint: '#707070',
    'on-ink': '#171717',
    accent: '#30a46c',
    good: '#4cc38a',
    'good-bg': '#113123',
    warn: '#f1a10d',
    'warn-bg': '#341c00',
    bad: '#ff6369',
    'bad-bg': '#3c181a',
    bar: '#1c1c1ceb',
    sweep: '#ffffff14',
  },
  text: {
    balance: {
      size: 32,
      line: 40,
      weight: 600,
      spacing: -0.64,
    },
    amount: {
      size: 24,
      line: 29,
      weight: 500,
    },
    title: {
      size: 16,
      line: 24,
      weight: 600,
    },
    body: {
      size: 14,
      line: 20,
      weight: 500,
    },
    button: {
      size: 14,
      line: 22,
      weight: 600,
    },
    small: {
      size: 12,
      line: 18,
      weight: 500,
    },
  },
  radius: {
    chip: 8,
    card: 16,
    button: 20,
    sheet: 24,
  },
  press: {
    ms: 100,
    curve: [0.65, 0.05, 0.36, 1],
  },
  page: {
    ms: 300,
  },
} as const

export type Theme = 'light' | 'dark'
export type ColorName = keyof typeof tokens.light
