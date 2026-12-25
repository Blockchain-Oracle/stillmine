// Made by build.mjs from tokens.json. Change that file, then run `pnpm tokens`.
export const tokens = {
  light: {
    page: '#fffefb',
    ink: '#1f1a12',
    soft: '#6d675c',
    fill: '#f4f2ec',
    press: '#eae7de',
    hair: '#ebe8e0',
    ghost: '#e6e3da',
    surround: '#edece8',
    ask: '#f4f2ec',
    'ask-ink': '#1f1a12',
    off: '#dcdbd7',
    'off-low': '#cfcec9',
  },
  dark: {
    page: '#181613',
    ink: '#f5f1e8',
    soft: '#a8a297',
    fill: '#25221d',
    press: '#302c26',
    hair: '#2b2823',
    ghost: '#322e28',
    surround: '#0f0e0c',
    ask: '#25221d',
    'ask-ink': '#f5f1e8',
    off: '#b0aea8',
    'off-low': '#a09e98',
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
      line: 23,
      weight: 500,
    },
    button: {
      size: 17,
      line: 24,
      weight: 600,
    },
    line: {
      size: 16,
      line: 23,
      weight: 500,
    },
    heading: {
      size: 17,
      line: 24,
      weight: 600,
    },
    small: {
      size: 14,
      line: 20,
      weight: 500,
    },
    tab: {
      size: 12,
      line: 16,
      weight: 600,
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
