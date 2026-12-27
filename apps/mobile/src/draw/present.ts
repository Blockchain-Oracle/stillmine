/** What can be pressed or typed in right now. Only while it's being built: it lets every state of a page be shown. */
import type { HostInstance } from 'react-native'
import type { Node } from './style.ts'

export interface Present {
  node: () => Node
  view: () => HostInstance | null
  press?: () => void
  type?: (text: string) => void
  leave?: () => void
}
export const present = new Set<Present>()
export function isPresent(w: Present) {
  present.add(w)
  return () => void present.delete(w)
}
