/** Our mark unfolds once, when the wallet is opened, and not again each time it's locked. */
import { useEffect, useState } from 'react'

let had = false
export const hadFirstSight = () => {
  had = true
}
export function useFirstSight(): boolean {
  const [is] = useState(() => !had)
  useEffect(hadFirstSight, [])
  return is
}
