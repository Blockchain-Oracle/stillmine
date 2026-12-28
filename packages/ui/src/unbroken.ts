/** "quantum-safe" stays on one line, in letters this big. */
export const unbroken = (text: string) => text.replace(/(?<=\p{L})-(?=\p{L})/gu, '\u2060-\u2060')
