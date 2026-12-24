/** Who, then how much. One question on each page. The review opens over the second. */
import { isAddress } from '@stillmine/core/address'
import type { Send } from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import { type Held, holdings } from '@stillmine/core/read/holdings'
import { accountQuery } from '@stillmine/core/read/query'
import { checkReceiver, checkTyped, cleanAmount, parseAmount } from '@stillmine/core/send/check'
import { called, sendProblem, short } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { type CSSProperties, type FormEvent, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { ArrowUp, ChevronDown } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useAroundWallet, useHome, useSaved, useWallet } from './bindings.tsx'
import { useDraft, writeDraft } from './draft.ts'
import { Page } from './frame.tsx'
import { brief, dollars, exact, Ghost, Logo, Wrong } from './pieces.tsx'
import { when } from './rows.tsx'
import type { Showing } from './sheets.tsx'

const clean = (text: string) => text.replace(/\s/g, '').toUpperCase()

/** Looked up as soon as the address is whole, and again only if it's old. */
function useReceiver(to: string) {
  const { network, owner } = useSaved()
  return useQuery({
    ...accountQuery(network, to),
    enabled: isAddress(to) && to !== owner,
    refetchInterval: false,
  })
}

export function WhoPage() {
  const { owner } = useSaved()
  const { to } = useDraft(owner)
  const { data: home } = useHome()
  const [, go] = useLocation()
  const [left, setLeft] = useState(false)
  const receiver = useReceiver(to)

  const wrong = !to
    ? undefined
    : receiver.data?.memo
      ? 'needs-memo'
      : checkTyped({ to, amount: '1', from: owner, coin: { id: '', units: 1n, free: 1n } })
  const about = wrong === 'no-amount' || wrong === 'too-much' || wrong === 'kept-back' ? undefined : wrong
  const says = about && sendProblem(about, '')
  // Half an address isn't a mistake yet.
  const said = about !== 'bad-address' || left || to.length >= 56 || !to.startsWith('G')
  const next = (e?: FormEvent) => {
    e?.preventDefault()
    if (to && !about) go('/send/amount')
  }
  const paste = async () => {
    const text = await navigator.clipboard.readText().catch(() => '')
    if (text) writeDraft(owner, { to: clean(text) })
  }

  // Only people you've paid. A stranger can put themselves in your history by sending you a crumb.
  const recent = [
    ...new Map(
      (home?.history?.rows ?? []).filter((r) => r.kind === 'sent' && r.who).map((r) => [r.who, r] as const),
    ).values(),
  ].slice(0, 5)

  return (
    <Page title="Who’s it for?" back="/">
      <form onSubmit={next} className="contents">
        <div className="wl-field">
          <span className="wl-grow">
            <span aria-hidden="true">{to || 'Stellar address'}</span>
            <textarea
              rows={1}
              value={to}
              aria-label="Stellar address"
              placeholder="Stellar address"
              aria-invalid={!!says && said}
              spellCheck={false}
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              enterKeyHint="next"
              onChange={(e) => writeDraft(owner, { to: clean(e.target.value) })}
              onBlur={() => setLeft(true)}
              onFocus={() => setLeft(false)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return
                e.preventDefault()
                next()
              }}
            />
          </span>
          {to ? (
            <button type="button" className="wl-pill" onClick={() => writeDraft(owner, { to: '' })}>
              Clear
            </button>
          ) : (
            'clipboard' in navigator &&
            'readText' in navigator.clipboard && (
              <button type="button" className="wl-pill" onClick={paste}>
                Paste
              </button>
            )
          )}
        </div>
        <div className="wl-under mt-3">
          {says && said ? (
            <Wrong>{says.text}</Wrong>
          ) : (
            receiver.data && (
              <p>
                {receiver.data.opened
                  ? 'If an exchange gave you a memo too, don’t send yet. Stillmine can’t add one.'
                  : 'Nobody has used this address yet, so check it’s right. Your payment will open it.'}
              </p>
            )
          )}
        </div>
        {!!recent.length && !to && (
          <section className="wl-latest !mt-2" aria-label="People you’ve paid">
            <h2>People you’ve paid</h2>
            <ul>
              {recent.map((r) => (
                <li key={r.who}>
                  <button
                    type="button"
                    className="wl-row"
                    onClick={() => {
                      writeDraft(owner, { to: r.who })
                      go('/send/amount')
                    }}
                  >
                    <span className="wl-mark">
                      <ArrowUp size={18} />
                    </span>
                    <span className="wl-name">
                      {called(r.who ?? '')}
                      <small>
                        {brief(r.amount ?? '0')} {r.coin?.code} · {when(r.at)}
                      </small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="wl-foot">
          <Button type="submit" disabled={!to || !!about}>
            {!to ? sendProblem('no-address', '').button : says && said ? says.button : 'Continue'}
          </Button>
        </div>
      </form>
    </Page>
  )
}

export function AmountPage({ show }: { show: (s: Showing) => void }) {
  const { wallet } = useAroundWallet()
  const { owner } = useSaved()
  const { actions } = useWallet()
  const { online } = useAround()
  const { data: home } = useHome()
  const { to, amount, coin: picked } = useDraft(owner)
  const [, go] = useLocation()
  const receiver = useReceiver(to)
  const list = home ? holdings(home, actions) : []
  const coin = list.find((h) => h.id === picked) ?? list[0]

  const units = parseAmount(amount)
  // Whether they can have this coin at all is known before there's an amount, so it's said first.
  const theirs = coin && receiver.data && checkReceiver(asked(receiver.data), coin.id, units || 2n ** 62n)
  const wrong =
    coin &&
    (theirs === 'opens-with-more'
      ? (checkTyped({ to, amount, from: owner, coin }) ?? theirs)
      : (theirs ?? checkTyped({ to, amount, from: owner, coin })))
  const says = wrong && sendProblem(wrong, coin.code)
  const ready = !!coin && !wrong && !!receiver.data && online
  const what: Send | undefined =
    ready && units !== undefined
      ? {
          kind: 'send',
          coin: { id: coin.id, code: coin.code },
          amount: units.toString(),
          to,
          ...(!receiver.data?.opened && { opens: true }),
        }
      : undefined

  // The dry run starts while they're still looking at the number, so the review opens ready.
  const key = what && [what.coin.id, what.amount, what.to].join()
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` says everything about `what`
  useEffect(() => {
    if (!what) return
    const id = setTimeout(() => void wallet.prepare(what).catch(() => undefined), 400)
    return () => clearTimeout(id)
  }, [key])
  // Opened without anyone chosen, such as from an old link.
  useEffect(() => {
    if (!isAddress(to)) go('/send', { replace: true })
  }, [to, go])

  const usd = coin?.usd !== undefined && Number(coin.amount) > 0 && units !== undefined
  const wide = [...(amount || '0')].reduce((w, c) => w + (c === '.' ? 0.3 : 0.64), 0)
  const next = (e: FormEvent) => {
    e.preventDefault()
    if (what) show({ kind: 'review', what })
  }

  return (
    <Page title={`To ${short(to)}`} back="/send">
      <form onSubmit={next} className="contents">
        <label
          className="wl-amount"
          style={{ '--wide': Math.max(wide, 1), '--code': coin?.code.length ?? 3 } as CSSProperties}
        >
          <span className="wl-typed">
            <span aria-hidden="true">{amount || '0'}</span>
            <input
              // biome-ignore lint/a11y/noAutofocus: the page has one question, and this is its answer
              autoFocus
              inputMode="decimal"
              enterKeyHint="next"
              autoComplete="off"
              placeholder="0"
              aria-label={`Amount in ${coin?.code ?? 'XLM'}`}
              aria-invalid={says?.field === 'amount'}
              value={amount}
              onChange={(e) => {
                const pasted = (e.nativeEvent as InputEvent).inputType === 'insertFromPaste'
                writeDraft(owner, { amount: cleanAmount(e.target.value, pasted) })
              }}
            />
          </span>
          <span>{coin?.code}</span>
        </label>
        <div className="wl-under">
          {!online ? (
            <p>You can send when you’re back online.</p>
          ) : says?.text ? (
            <Wrong>{says.text}</Wrong>
          ) : receiver.isError && isAddress(to) ? (
            <Wrong>Couldn’t check this address.</Wrong>
          ) : (
            <p>{usd && coin.usd ? dollars((Number(amount) * coin.usd) / Number(coin.amount)) : ' '}</p>
          )}
        </div>
        {coin ? (
          <From
            coin={coin}
            onPick={list.filter((h) => h.free > 0n).length > 1 ? () => show({ kind: 'pick' }) : undefined}
            onMax={() => writeDraft(owner, { amount: fromUnits(coin.free) })}
          />
        ) : (
          <Ghost name={124} mark="wl-logo" />
        )}
        <div className="wl-foot">
          {receiver.isError && !says && online ? (
            <Button busy={receiver.isFetching} onClick={() => receiver.refetch()}>
              Try again
            </Button>
          ) : (
            <Button type="submit" busy={!says && online && !receiver.data && !!coin} disabled={!what}>
              {!online ? 'You’re offline' : (says?.button ?? 'Review')}
            </Button>
          )}
        </div>
      </form>
    </Page>
  )
}

const asked = (a: { opened: boolean; coins: { id: string }[]; memo: boolean }) => ({
  opened: a.opened,
  coins: a.coins.map((c) => c.id),
  memo: a.memo,
})

/** The coin it comes from. It can only be pressed when there's another to pick. */
function From({ coin: h, onPick, onMax }: { coin: Held; onPick?: () => void; onMax: () => void }) {
  const inside = (
    <>
      <Logo id={h.id} code={h.code} />
      <span className="wl-name">
        {h.name}
        {onPick && <ChevronDown size={16} className="ml-1 !inline align-[-2px] text-soft" />}
        <small>
          {exact(h.free)} {h.code} to spend
        </small>
      </span>
    </>
  )
  return (
    <div className="wl-row">
      {onPick ? (
        <button
          type="button"
          className="wl-row min-w-0"
          onClick={onPick}
          aria-label={`${h.name}. Change coin`}
        >
          {inside}
        </button>
      ) : (
        <span className="wl-row min-w-0">{inside}</span>
      )}
      <button type="button" className="wl-pill" onClick={onMax} disabled={h.free === 0n}>
        Max
      </button>
    </div>
  )
}
