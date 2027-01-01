/**
 * Ten of the transactions in `mainnet.json`, for the tape that runs past at the top of our front page and of the docs.
 * Each is found by its feature and how its line begins. One that isn't in the proof stops the build, so nothing can run
 * past there that isn't on Stellar.
 */
import proof from './mainnet.json' with { type: 'json' }

const picks = {
  long: ['Long or short', '$10 of Lumens'],
  up: ['Up or Down', '1 USDC on Bitcoin'],
  off: ['The switch', 'The ordinary key'],
  short: ['Long or short', '$20 short'],
  pay: ['Pay', 'The same address'],
  won: ['Up or Down', 'Bitcoin was lower'],
  lend: ['Lend', '0.5 USDC'],
  swap: ['Swap', '75 XLM'],
  borrow: ['Borrow', '1 USDC'],
  link: ['Send with a link', '1 XLM'],
} as const

export type Ran = keyof typeof picks
export interface Line {
  is: Ran
  hash: string
  /** The time of day, in UTC. */
  at: string
}

export const tape: Line[] = Object.entries(picks).map(([is, [feature, begins]]) => {
  const row = proof.rows.find((r) => r.feature === feature && r.what.startsWith(begins))
  if (!row) throw new Error(`The proof has no "${feature}: ${begins}"`)
  return { is: is as Ran, hash: row.hash, at: row.at.slice(11, 19) }
})
