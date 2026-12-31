/** What can be started from the plus and from Home, with whatever has to be written down before its page opens. */
import { useLocation } from 'wouter'
import { useSaved } from './bindings.tsx'
import { aboutMoney } from './draft.ts'
import { writeSwap } from './swap/draft.ts'
import { USUAL } from './swap/usual.ts'

export type Start = 'pay' | 'paid' | 'swap' | 'bridge' | 'add' | 'earn' | 'round' | 'perps'

const BLANK = { amount: '', of: undefined, onto: undefined, intoAt: undefined }

/** `from`: the page they go back to. `replace`: the step in the browser's list that was only the menu is taken. */
export function useStarts() {
  const { id } = useSaved()
  const [, go] = useLocation()
  return (what: Start, how: { from?: string; replace?: boolean } = {}) => {
    const { from = '/', replace } = how
    const to = (path: string, state: unknown = { from }) => go(path, { state, ...(replace && { replace }) })
    switch (what) {
      case 'pay':
        aboutMoney(id)
        return to('/send')
      case 'paid':
        return to('/receive')
      case 'add':
        return to('/add')
      case 'earn':
        return to('/earn')
      case 'round':
        return to('/explore/rounds')
      case 'perps':
        return to('/explore/perps')
      case 'swap':
        writeSwap(id, { ...BLANK, giveAt: undefined })
        return to('/swap')
      // The page opens as a swap unless it's told.
      case 'bridge':
        writeSwap(id, { ...BLANK, giveAt: USUAL })
        return to('/swap', 'bridge')
    }
  }
}
