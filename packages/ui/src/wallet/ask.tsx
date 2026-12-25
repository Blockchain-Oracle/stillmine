/** Asking someone for money, with a link or a code. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { toUnits } from '@stillmine/core/money'
import { type Ask, toLink, toPage } from '@stillmine/core/people/links'
import { ltr } from '@stillmine/core/say'
import { parseAmount } from '@stillmine/core/send/check'
import { sendProblem, short } from '@stillmine/core/words'
import { useState } from 'react'
import { useLocation } from 'wouter'
import { ChevronDown } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { AmountInput } from './amount.tsx'
import { useCalled, useHome, useNews, useSaved } from './bindings.tsx'
import { Code } from './code.tsx'
import { Page } from './frame.tsx'
import { site } from './link.ts'
import { brief, CopyButton, codeOf, exact, fromWhom, Logo, Net, Tag } from './pieces.tsx'
import { Rest } from './rest.tsx'

export function AskPage() {
  const { owner, network, place } = useSaved()
  const { data: home } = useHome()
  const called = useCalled()
  const [, go] = useLocation()
  const [coin, setCoin] = useState('native')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const units = parseAmount(amount)
  const [made, setMade] = useState(false)
  /** The payment they asked for, and not some speck from a stranger. */
  const paid = useNews((n) => made && n.coin === coin && !!units && toUnits(n.amount) >= units)
  const code = codeOf(coin)
  const coins = home?.coins ?? []

  if (made && paid) {
    const got = ltr(`+${brief(paid.amount)} ${paid.code}`)
    const who = fromWhom(paid, called)
    return (
      <Page
        title={t`Paid`}
        back="/"
        end={<Net />}
        rest={
          <Rest lands>
            <Logo id={paid.coin} code={paid.code} />
          </Rest>
        }
      >
        <p className="wl-say" role="status">
          <span className="wl-news">{t`${got} from ${who}`}</span>
        </p>
        <div className="wl-foot">
          <Button onClick={() => go('/')}>{t`Done`}</Button>
        </div>
      </Page>
    )
  }
  if (made) {
    const ask: Ask = {
      to: owner,
      coin,
      amount: amount.replace(/\.$/, ''),
      network,
      ...(note.trim() && { note: note.trim() }),
    }
    const page = toPage(site, ask)
    const share = 'share' in navigator
    const what = ltr(`${exact(units ?? 0n)}\u00a0${code}`)
    return (
      <Page title={t`Ask for ${what}`} back={() => setMade(false)} end={<Net />}>
        <p className="wl-say">
          {note.trim() && `${note.trim()} · `}
          {place.friendbot ? t`Only a test wallet can pay this.` : t`Any Stellar wallet can scan this.`}
        </p>
        <Code text={toLink(ask)} name={t`Code asking for ${what}`} />
        <div className={share ? 'wl-foot wl-both' : 'wl-foot'}>
          <CopyButton text={page} half={share} link />
          {share && (
            <Button quiet onClick={() => void navigator.share({ url: page }).catch(() => undefined)}>
              {t`Share`}
            </Button>
          )}
        </div>
      </Page>
    )
  }
  return (
    <Page title={t`Ask for money`} back="/receive" end={<Net />}>
      <form
        className="contents"
        onSubmit={(e) => {
          e.preventDefault()
          if (units) setMade(true)
        }}
      >
        <AmountInput value={amount} code={code} onChange={setAmount} />
        {coins.length > 1 && (
          <label className="wl-row wl-pick mt-4">
            <Logo id={coin} code={code} />
            <span className="wl-name">
              {coin === 'native' ? 'Stellar Lumens' : code}
              <ChevronDown size={16} className="ms-1 !inline align-[-2px] text-soft" />
              <small>
                <Trans>Coin</Trans>
              </small>
            </span>
            {/* The device's own list, under the whole row. */}
            <select aria-label={t`Coin`} value={coin} onChange={(e) => setCoin(e.target.value)}>
              {coins.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                  {/* Two makers can use the same name. */}
                  {coins.some((x) => x.code === c.code && x.id !== c.id) &&
                    ` · ${short(c.id.split(':')[1] ?? '')}`}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="wl-field">
          <Tag on={!!note}>{t`For`}</Tag>
          <input
            className="w-full outline-none placeholder:text-soft"
            placeholder={t`What it’s for`}
            maxLength={80}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            autoComplete="off"
          />
        </label>
        <div className="wl-foot">
          <Button type="submit" disabled={!units}>
            {units ? t`Make the link` : sendProblem('no-amount', '').button}
          </Button>
        </div>
      </form>
    </Page>
  )
}
