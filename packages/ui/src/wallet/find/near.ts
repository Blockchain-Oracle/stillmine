/** How well a name fits what was typed, and which name was meant when none does. */
import { plain } from '@stillmine/core/read/find'

/** How well it fits: it is that, it starts with it, a word of it does, or it's somewhere in it. */
export function nearness(of: string | undefined, typed: string): number | undefined {
  if (!of) return undefined
  const s = plain(of)
  if (s === typed) return 0
  if (s.startsWith(typed)) return 1
  if (s.split(/[\s·*]+/).some((w) => w.startsWith(typed))) return 2
  return typed.length > 2 && s.includes(typed) ? 3 : undefined
}
export const nearest = (all: (number | undefined)[]) => {
  const some = all.filter((n) => n !== undefined)
  return some.length ? Math.min(...some) : undefined
}

/** How many letters are missing, wrong, too many, or in each other's place. */
function slips(a: string, b: string): number {
  let [before, last] = [[] as number[], Array.from({ length: b.length + 1 }, (_, i) => i)]
  for (let i = 1; i <= a.length; i++) {
    const now = [i]
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1]
      const turned = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]
      now[j] = Math.min(
        (now[j - 1] ?? 0) + 1,
        (last[j] ?? 0) + 1,
        (last[j - 1] ?? 0) + (same ? 0 : 1),
        ...(turned ? [(before[j - 2] ?? 0) + 1] : []),
      )
    }
    ;[before, last] = [last, now]
  }
  return last[b.length] ?? 0
}
/** The name they nearly typed. A short one may have one slip in it, a longer one two. */
export function closest(typed: string, names: readonly (string | undefined)[]): string | undefined {
  const text = plain(typed.trim())
  if (text.length < 3 || text.length > 24) return undefined
  const may = text.length < 6 ? 1 : 2
  const near = names.flatMap((name) => {
    if (!name || Math.abs(name.length - text.length) > may) return []
    const by = slips(text, plain(name))
    return by <= may ? [{ name, by }] : []
  })
  return near.sort((a, b) => a.by - b.by)[0]?.name
}
