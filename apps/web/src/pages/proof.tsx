import { webPasskeys } from '@stillmine/core/keys/web'
import { DataProvider } from '@stillmine/ui'
import { CheckAddress } from '@stillmine/ui/check'
import { Proof } from '@stillmine/ui/proof'
import { Link } from 'wouter'

/** What works so far, on real services. */
export default function ProofPage() {
  return (
    <DataProvider>
      <main className="mx-auto grid max-w-md gap-10 px-6 py-8">
        <Link href="/" className="justify-self-start text-button">
          Stillmine
        </Link>
        <CheckAddress />
        <Proof surface="Web" passkeys={webPasskeys} api={import.meta.env.VITE_API} />
      </main>
    </DataProvider>
  )
}
