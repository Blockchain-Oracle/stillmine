/** When something was, said as short as it can be: under the graph, and beside the price a finger is on. */
import { t } from '@lingui/core/macro'
import type { Step } from '@stillmine/core/market/facts'
import { DAY, isMonths } from '@stillmine/core/market/look'
import { day, locale } from '@stillmine/core/say'

/** Making one of these is slow, and a graph asks sixty times a second. */
const made = new Map<string, Intl.DateTimeFormat>()
const dates = (name: string, how: Intl.DateTimeFormatOptions) => {
  const key = `${locale()} ${name}`
  const is = made.get(key) ?? new Intl.DateTimeFormat(locale(), how)
  made.set(key, is)
  return is
}
const clock = (at: number) => dates('clock', { hour: '2-digit', minute: '2-digit' }).format(at)
const shortDay = (at: number) => dates('day', { day: 'numeric', month: 'short' }).format(at)

export function momentOf(at: number, step: Step) {
  if (step >= 1440) return day(at, 'long')
  const midnight = new Date().setHours(0, 0, 0, 0)
  if (at >= midnight) return t`Today, ${clock(at)}`
  if (at >= midnight - DAY) return t`Yesterday, ${clock(at)}`
  return `${shortDay(at)}, ${clock(at)}`
}
/** Under the graph there's room for a time or a day, not both. `long`: how far apart they stand there. */
export function timeOf(at: number, long: number) {
  if (long < DAY) return clock(at)
  if (!isMonths(long)) return shortDay(at)
  const month = new Date(at).getMonth()
  return month ? dates('month', { month: 'short' }).format(at) : dates('year', { year: 'numeric' }).format(at)
}
