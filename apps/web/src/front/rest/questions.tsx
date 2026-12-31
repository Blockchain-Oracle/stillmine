/** What people ask before they start. */
import { t } from '@lingui/core/macro'
import { FIRST_NETWORK, NETWORKS } from '@stillmine/core/config'
import { Plus } from '@stillmine/ui/icons/few'
import { unbroken } from '@stillmine/ui/unbroken'

const asked = (): [string, string][] => [
  [
    t`Will you ask for my secret words?`,
    t`Never on a website, and this one has nowhere to type them. If a page that looks like ours asks, it isn’t us.`,
  ],
  [
    t`What happens to the wallet I have now?`,
    t`Your address and your money stay where they are. Your old wallet can still look, but it can’t pay any more. Stellar holds a small deposit at every address, and that’s on us. Your old key never works again, even if you leave.`,
  ],
  [
    t`What does quantum-safe cover?`,
    t`On Stellar, your address is your public key, and a big enough quantum computer could work out your old key from it. None can today. Stillmine switches that key off, and a new one made for this takes over. Stellar’s own network isn’t quantum-safe yet. Your backup words and your unlocked phone still open your wallet, so look after both.`,
  ],
  [
    t`What if Stillmine closes?`,
    t`What’s in your wallet stays at your own address, but you couldn’t pay from here any more. With your 24 backup words and our public code, you can move the address to an ordinary key without us. We’ve tried it with our server gone. Without those words you can’t, so save them.`,
  ],
  [
    t`What does it cost?`,
    t`Gas is on us: we pay Stellar’s network fee for every payment, swap, bet and trade, and Stellar’s deposit too. If you win in Up or Down, we keep 3% of the win, and that’s all we take. Whoever you swap, lend or trade with may take a fee of their own. You see what you get before you approve.`,
  ],
  [
    t`Can I lose money?`,
    t`Not by keeping it or paying with it. When you earn, you lend through others on Stellar, such as Blend, and if loans aren’t paid back you can lose some of it. A bet that’s wrong is gone. A long or short can lose what you put in, never more. The page says so before you slide.`,
  ],
  [
    t`Can others see what I trade?`,
    t`On Stellar everybody’s payments are public, with their address and without a name. In Stillmine you have a page others can follow and copy only if you turn it on, and one switch hides it again.`,
  ],
  [
    t`Can I connect it to Stellar dApps?`,
    t`Yes. Connect them with WalletConnect, or let them find our Chrome extension. You see what a dApp asks for before you say yes. Your address opens for about ten minutes and closes by itself. In those minutes it’s as safe as an ordinary address.`,
  ],
  ...((NETWORKS[FIRST_NETWORK].friendbot
    ? [
        [
          t`Is Stillmine on Mainnet?`,
          t`Yes, since 31 December 2026, with long or short on Lumens up to 10×, from $1. A new wallet starts on Testnet, where coins are free, so you can try all of it. The switch at the top of Home opens Mainnet. Each network is switched by itself: an address you made safe on Testnet still opens with its old key on Mainnet.`,
        ],
      ]
    : []) as [string, string][]),
]

export const Questions = () => (
  <section className="qs" id="questions" data-place="yellow">
    <h2>{t`Before you start`}</h2>
    <div>
      {asked().map(([q, a]) => (
        // One at a time. The browser itself opens and closes them, so they work before our code does.
        <details key={q} name="asks">
          <summary>
            <span>{unbroken(q)}</span>
            <Plus size={26} />
          </summary>
          <p>{a}</p>
        </details>
      ))}
    </div>
  </section>
)
