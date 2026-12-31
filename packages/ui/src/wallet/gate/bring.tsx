/** Bringing in a wallet by its words, or by its secret key. Never on a website: only in the extension's full tab. */
import { plural, t } from '@lingui/core/macro'
import { readTyped } from '@stillmine/core/bring/words'
import { DOCS, NETWORKS } from '@stillmine/core/config'
import { toUnits } from '@stillmine/core/money'
import type { Account } from '@stillmine/core/read'
import { listed, ltr } from '@stillmine/core/say'
import { short } from '@stillmine/core/words'
import { typedProblem } from '@stillmine/core/words/more'
import { type FormEvent, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Search } from '../../icons/bold.tsx'
import { Pencil } from '../../icons/bold-more.tsx'
import { ChevronRight, Lock } from '../../icons.tsx'
import { Button, ButtonLink } from '../../parts.tsx'
import { useAroundWallet, useNetwork } from '../bindings.tsx'
import { Face } from '../face.tsx'
import { site } from '../link.ts'
import { usePasskey } from '../outside.tsx'
import { brief } from '../pieces.tsx'
import { offline, TextButton } from '../pieces-more.tsx'
import { Figure } from './figure.tsx'
import { Gate } from './gate.tsx'
import { NewKey } from './newkey.tsx'
import { Switch } from './switch.tsx'
import { useTyped, WordsField } from './words.tsx'

interface Props {
  onBack: () => void
  onCreate?: () => void
}

/** On a website nobody types words, ours included. So a page that asks for them can't be Stillmine. Every way here ends here. */
export default function Bring(props: Props) {
  const { site: web, extension } = useAroundWallet()
  if (web) return <NotHere onBack={props.onBack} />
  // One click beside it, and half of what they typed would be gone.
  const { Instead } = extension ?? {}
  return Instead ? <Instead /> : <Typed {...props} />
}

function Typed({ onBack, onCreate }: Props) {
  const { wallet } = useAroundWallet()
  const network = useNetwork()
  const { online } = useAround()
  const typing = useTyped()
  const [accounts, setAccounts] = useState<Account[]>()
  const [owner, setOwner] = useState<string>()
  /** The wallet these words are a backup key of. */
  const [ours, setOurs] = useState<string>()
  const passkey = usePasskey()
  const [, go] = useLocation()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  /** They pressed "Use backup words". Any words work either way. */
  const [backup] = useState(() => window.history.state === 'backup')

  // Leaving wipes what was typed. Except into the next step, which seals it to the new passkey.
  useEffect(
    () => () => {
      if (wallet.get().phase !== 'checking-key') wallet.forget()
    },
    [wallet],
  )

  const find = async (e?: FormEvent) => {
    e?.preventDefault()
    const typed = readTyped(typing.text, true)
    typing.setLeft(true)
    if (!online || (typed.is !== 'words' && typed.is !== 'secret')) return
    setBusy(true)
    setProblem(undefined)
    try {
      // 24 words can be an old wallet's, or our own backup words. They look the same, so both are asked.
      const [all, found] = await Promise.all([
        wallet.bring(network, typed),
        typed.is === 'words' ? wallet.whose(network, typed.words) : undefined,
      ])
      if (found?.done) {
        setBusy(false)
        return setOurs(found.owner)
      }
      const xlm = (a: Account) => toUnits(a.coins.find((c) => c.id === 'native')?.amount ?? '0')
      all.sort((a, b) => (xlm(a) < xlm(b) ? 1 : -1))
      setAccounts(all)
      if (all.length === 1) setOwner(all[0]?.address)
    } catch {
      setProblem(t`Couldn’t reach Stellar. Try again.`)
    }
    setBusy(false)
  }

  if (ours)
    return (
      <NewKey
        title={t`Found your wallet`}
        owner={ours}
        busy={!!passkey.busy}
        problem={online ? passkey.problem : offline()}
        onBack={() => setOurs(undefined)}
        ask={passkey.ask}
        onReady={(fresh) =>
          passkey.ask('new-key', async () => {
            await wallet.restore(fresh)
            go('/', { replace: true })
          })
        }
      />
    )
  if (owner)
    return (
      <Switch
        key={owner}
        owner={owner}
        words={typing.typed.is === 'words'}
        others={(accounts ?? []).filter((a) => a.address !== owner && a.oldKey).map((a) => a.address)}
        onBack={() => {
          setOwner(undefined)
          if (accounts?.length === 1) setAccounts(undefined)
        }}
      />
    )
  if (accounts && !accounts.length)
    return (
      <Gate
        art={
          <Figure>
            <Search size={44} />
          </Figure>
        }
        step="none"
        title={t`No wallet found`}
        onBack={() => setAccounts(undefined)}
        says={[
          NETWORKS[network].friendbot ? t`You’re on Testnet, so only what’s there shows.` : '',
          typing.typed.is === 'secret'
            ? t`Nobody has sent anything to this key’s address.`
            : t`Know there’s one? Use its secret key. It starts with S.`,
        ].join(' ')}
        acts={
          <>
            <Button onClick={() => setAccounts(undefined)}>{t`Try something else`}</Button>
            {onCreate && <TextButton onClick={onCreate}>{t`Create a new wallet`}</TextButton>}
          </>
        }
      />
    )
  if (accounts)
    return (
      <Gate
        much
        art={<Figure />}
        step="which"
        title={t`Which address?`}
        says={t`You can bring in the others later.`}
        onBack={() => setAccounts(undefined)}
      >
        <ul className="gt-body">
          {accounts.map((a) => (
            <li key={a.address}>
              <button type="button" className="sc-row" onClick={() => setOwner(a.address)}>
                <Face of={a.address} size={46} />
                <span className="sc-what">
                  <b dir="ltr">{short(a.address)}</b>
                  <small>
                    {holds(a)}
                    {!a.oldKey && ` · ${t`Old key already off`}`}
                  </small>
                </span>
                <ChevronRight size={22} />
              </button>
            </li>
          ))}
        </ul>
      </Gate>
    )

  const missing = typedProblem(typing.typed)
  const { typed } = typing
  const count = typed.is === 'words' ? typed.words.split(' ').length : typed.is === 'more' ? typed.count : 0
  return (
    <Gate
      much
      onSubmit={find}
      art={
        <Figure doing={{ at: count, of: count > 12 || backup ? 24 : 12, ms: 300, still: true }}>
          {count ? <b>{count}</b> : <Pencil size={44} />}
        </Figure>
      }
      step="type"
      title={backup ? t`Use your backup words` : t`Type your words`}
      says={
        backup ? t`Type all 24, in order.` : t`Your 24 backup words, or an old wallet’s words or secret key.`
      }
      onBack={onBack}
      acts={
        <>
          <Button type="submit" busy={busy} disabled={!!missing || !online}>
            {busy ? t`Looking` : (missing?.button ?? (problem ? t`Try again` : t`Continue`))}
          </Button>
          {/* Another wallet can sign for it, and then nobody types a thing. Only a website can ask it. */}
          {!backup && (
            <a href={`${site}/app/connect`} target="_blank" rel="noreferrer" className="wl-text">
              {t`Connect my wallet instead`}
            </a>
          )}
        </>
      }
    >
      <WordsField of={typing} wrong={online ? problem : offline()} backup={backup} onEnter={find}>
        <p>
          {/^\s*s[a-z2-7]{20}/i.test(typing.text)
            ? t`It never leaves this device.`
            : t`They never leave this device.`}
        </p>
      </WordsField>
    </Gate>
  )
}

/** Their backup words open their wallet. The place to type them isn't a website, and this one says so. */
const NotHere = ({ onBack }: { onBack: () => void }) => (
  <Gate
    art={
      <Figure>
        <Lock size={44} />
      </Figure>
    }
    title={t`We never ask for words here`}
    says={t`Scams copy websites to steal words. So yours are only typed in Stillmine’s browser extension, on a computer.`}
    onBack={onBack}
    acts={
      <>
        <ButtonLink href={`${DOCS}/use/extension`} away>
          {t`Get the extension`}
        </ButtonLink>
        <TextButton onClick={onBack}>{t`Go back`}</TextButton>
      </>
    }
  />
)

const holds = ({ coins }: Account) => {
  const others = coins.filter((c) => c.id !== 'native' && Number(c.amount) > 0)
  const xlm = ltr(`${brief(coins.find((c) => c.id === 'native')?.amount ?? '0')} XLM`)
  if (!others.length) return xlm
  return listed([
    xlm,
    others[0] && others.length === 1
      ? sum(others[0].amount, others[0].id)
      : plural(others.length, { one: '# other coin', other: '# other coins' }),
  ])
}

/** An amount and its coin, never on two lines. */
const sum = (amount: string, id: string) =>
  ltr(`${brief(amount)}\u00a0${id === 'native' ? 'XLM' : (id.split(':')[0] ?? id)}`)
