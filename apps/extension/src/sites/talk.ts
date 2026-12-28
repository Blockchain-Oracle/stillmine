/**
 * What a website and the wallet say to each other, and the errors they agreed on (SEP-43). The page asks a small script
 * of ours in it, that one asks the background, and the wallet's own pages answer.
 */

export const CALLS = ['getAddress', 'signTransaction', 'signAuthEntry', 'signMessage', 'getNetwork'] as const
export type Call = (typeof CALLS)[number]

export interface Options {
  networkPassphrase?: string
  address?: string
  submit?: boolean
}
/** From the page to our script in it. `id`: this one question, so its answer finds its way. */
export interface Asked {
  stillmine: 'ask'
  id: string
  call: Call
  text?: string
  options?: Options
}
export type Answer = Record<string, string> | { error: { code: number; message: string } }
/** And back. */
export interface Answered {
  stillmine: 'answer'
  id: string
  is: Answer
}

/** From our script to the background. It answers at once, or says that somebody has to look at it first. */
export type ToBackground = Omit<Asked, 'stillmine'> & {
  kind: 'ask'
  /** Someone has pressed something on this page. One that nobody touched opens no windows. */
  touched: boolean
  /** The page's own icon, as a small picture. */
  icon?: string | undefined
}
export type AtOnce = { is: Answer } | { waits: number }

/** The page still listens for this long after its time is up, for a yes that was given just before that. */
export const LISTENS = 60_000

/** From the wallet to our script. `there`: is anybody still waiting for it? */
export type ToPage = { kind: 'answer'; id: string; is: Answer } | { kind: 'there'; id: string }

/** The four kinds SEP-43 has. */
const CODES = { ours: -1, outside: -2, asked: -3, refused: -4 } as const
export const no = (kind: keyof typeof CODES, message: string): Answer => ({
  error: { code: CODES[kind], message },
})
export const REFUSED = no('refused', 'The person said no in Stillmine.')
/** Neither yes nor no. A site that hears no asks for the money again. */
export const UNSURE = no(
  'ours',
  'Stillmine can’t say how this ended. It may still have been sent, so look before you ask again.',
)
export const OTHER_ADDRESS = no('asked', 'This address isn’t the one that’s connected in Stillmine.')
