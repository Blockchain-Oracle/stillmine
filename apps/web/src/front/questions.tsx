/** What people ask before they start, on a sheet that comes up over the stage. */
import { t } from '@lingui/core/macro'
import { FIRST_NETWORK, NETWORKS } from '@stillmine/core/config'
import { ChevronDown } from '@stillmine/ui/icons/few'
import { unbroken } from './real.ts'

const asked = (): [string, string][] => [
  [
    t`Will you ask for my secret words?`,
    t`Never on a website, and this one has nowhere to type them. If a page that looks like ours asks, it isn’t us.`,
  ],
  [
    t`What happens to the wallet I have now?`,
    t`Your address and your money stay where they are. Your old wallet can still look, but it can’t pay any more. About 4 XLM is set aside while you use Stillmine. Your old key never works again, even if you leave.`,
  ],
  [
    t`What does quantum-safe cover?`,
    t`On Stellar, your address is your public key, and a big enough quantum computer could work out your old key from it. None can today. Stillmine switches that key off, and a new one made for this takes over. Stellar’s own network isn’t quantum-safe yet. Your backup words and your unlocked phone still open your wallet, so look after both.`,
  ],
  [
    t`What if Stillmine closes?`,
    t`Your money stays at your own address, but you couldn’t pay from here any more. With your 24 backup words and our public code, you can move the address to an ordinary key without us. We’ve tried it with our server gone. Without those words you can’t, so save them.`,
  ],
  [
    t`What does it cost?`,
    t`Nothing goes to us. We pay Stellar’s network fees, up to a limit each day. Whoever you swap, lend or move money with may take a fee of their own. You see what you get before you approve.`,
  ],
  [
    t`Can I still use other Stellar sites?`,
    t`Yes, if they have WalletConnect and don’t need you to sign a message. Your address opens for about ten minutes, then our server closes it. In those minutes it’s as safe as an ordinary address, not quantum-safe.`,
  ],
  ...((NETWORKS[FIRST_NETWORK].friendbot
    ? [
        [
          t`Is this real money?`,
          t`Not yet. Stillmine runs on Stellar’s test network until somebody else has checked our contract. You get free test coins there. They’re worth nothing. On the main network your address still opens with your old key, so keep that key safe.`,
        ],
      ]
    : []) as [string, string][]),
]

export const Questions = () => (
  <section className="fp-sheet">
    <div className="fp-asks">
      <h2>{t`Before you start`}</h2>
      <div>
        {asked().map(([q, a], i) => (
          // One at a time. The browser itself opens and closes them, so they work before our code does.
          <details key={q} name="asks" open={i === 0}>
            <summary>
              <span>{unbroken(q)}</span>
              <ChevronDown size={28} />
            </summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </div>
  </section>
)
