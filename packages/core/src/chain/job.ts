/** Something approved, in the shape our server carries. It can be carried twice and still happens once. */
import type { xdr } from '@stellar/stellar-sdk'
import type { Job } from '../flow/action.ts'
import { type Approval, approvalNumber } from './approval.ts'
import { hostFunction, type Stellar } from './stellar.ts'

/** One call, with everyone's yes. The first approval is the one that proves whether it happened. */
export function toJob(
  stellar: Stellar,
  first: Approval,
  signed: (xdr.SorobanAuthorizationEntry | undefined)[],
): Job {
  const base64 = (x: xdr.HostFunction | xdr.SorobanAuthorizationEntry) => x.toXdr('base64')
  return {
    id: approvalNumber(first, stellar.network.passphrase),
    network: stellar.network.id,
    call: base64(hostFunction(first.tree)),
    approvals: signed.flatMap((s) => (s ? [base64(s)] : [])),
    proof: { by: 'approval', who: first.by, nonce: first.nonce.toString(), until: first.until },
  }
}
