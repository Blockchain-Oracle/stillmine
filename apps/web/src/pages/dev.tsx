import { webPasskeys } from '@stillmine/core/keys/web'
import { Mark } from '@stillmine/ui'
import { CheckAddress } from '@stillmine/ui/check'
import { Proof, sendProof } from '@stillmine/ui/proof'
import { Link } from 'wouter'

/** What works so far, on real services. */
export default function Dev() {
  return (
    <main className="mx-auto grid max-w-md gap-10 px-6 py-8">
      <Link href="/" aria-label="Stillmine, start" className="justify-self-start">
        <Mark />
      </Link>
      <CheckAddress />
      <Proof surface="Web" passkeys={webPasskeys} report={sendProof(import.meta.env.VITE_API)} />
    </main>
  )
}
