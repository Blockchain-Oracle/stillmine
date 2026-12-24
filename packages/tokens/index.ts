// Made by build.mjs from tokens.json. Change that file, then run `pnpm tokens`.
export const tokens = {
  light: {
    page: '#fbfbfa',
    ink: '#141413',
    soft: '#6b6a67',
    fill: '#f0f0ee',
    press: '#e7e7e4',
    hair: '#e8e8e5',
    ghost: '#dededa',
    surround: '#efefec',
    ask: '#fff3d6',
    'ask-ink': '#5b3d00',
  },
  dark: {
    page: '#111110',
    ink: '#f3f3f1',
    soft: '#a09f9b',
    fill: '#21211f',
    press: '#2b2b29',
    hair: '#262624',
    ghost: '#2a2a28',
    surround: '#000000',
    ask: '#33270c',
    'ask-ink': '#ffdf9a',
  },
  text: {
    balance: {
      size: 64,
      line: 64,
      weight: 600,
      spacing: -1.28,
    },
    title: {
      size: 28,
      line: 34,
      weight: 600,
      spacing: -0.56,
    },
    body: {
      size: 17,
      line: 24,
      weight: 500,
      spacing: -0.17,
    },
    button: {
      size: 17,
      line: 24,
      weight: 600,
      spacing: -0.17,
    },
    line: {
      size: 16,
      line: 24,
      weight: 500,
      spacing: -0.16,
    },
    heading: {
      size: 15,
      line: 22,
      weight: 600,
      spacing: -0.15,
    },
    small: {
      size: 14,
      line: 20,
      weight: 500,
      spacing: -0.14,
    },
    tab: {
      size: 12,
      line: 16,
      weight: 500,
    },
  },
  radius: {
    chip: 8,
    button: 18,
    sheet: 28,
  },
  press: {
    ms: 160,
    curve: [0.3, 0.7, 0.3, 1],
  },
} as const

export type Theme = 'light' | 'dark'
export type ColorName = keyof typeof tokens.light
