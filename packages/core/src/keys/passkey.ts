/** What every surface's passkey code must do. The web and the phone each have their own way of asking. */

/** What the passkey is asked to mix. Changing it gives every person a different key: never change it. */
export const PRF_INPUT = 'stillmine.xyz/key/v1'

/** Why a passkey gave no key. Each one has its own words and its own way out. */
export type PasskeyProblem =
  | 'unsupported'
  /** A phone where no app keeps passkeys. */
  | 'no-keeper'
  /** This passkey can't give secret bytes. Chrome's own profile passkeys never do. */
  | 'no-secret'
  | 'cancelled'
  /** The prompt never came back. Seen in the browser's side panel. */
  | 'no-answer'
  /** The phone hasn't checked our website yet, so it won't let our app use its passkeys. Passes by itself. */
  | 'not-linked'
  /** A real passkey, but not the one this wallet belongs to. */
  | 'wrong-passkey'
  | 'failed'

export class PasskeyError extends Error {
  readonly problem: PasskeyProblem
  constructor(problem: PasskeyProblem, detail?: string) {
    super(detail ?? problem)
    this.problem = problem
  }
}

export interface PasskeySecret {
  /** Which passkey answered. Public. */
  id: string
  /** 32 bytes only this passkey can make. Wipe after use. */
  secret: Uint8Array
}

export interface Passkeys {
  available(): Promise<boolean>
  /** Make a new passkey called `name`, and read its secret. */
  create(name: string): Promise<PasskeySecret>
  /** Read the secret of one passkey, or let the person pick. `here`: its end closes the prompt, where that's possible. */
  read(id?: string, here?: AbortSignal): Promise<PasskeySecret>
}
