/** What an exchange needs to know whose money it is. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { isContract, isMany } from '@stillmine/core/address'
import { sendProblem } from '@stillmine/core/words'
import { useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { Button } from '../../parts.tsx'
import { useSaved } from '../bindings.tsx'
import { memoIn, useDraft, writeDraft } from '../draft.ts'
import { Title } from '../frame.tsx'
import { TextButton, Wrong } from '../pieces.tsx'
import { publicly, useAnswered, useReceiver } from './payee.ts'
import { Asking } from './top.tsx'

export function MemoPage() {
  const { id } = useSaved()
  const d = useDraft(id)
  const [, go] = useLocation()
  const { data: r } = useReceiver(d.to)
  useAnswered(d)
  /** `check`: they were about to pay, and go back there. `on`: the amount came with a link. */
  const [came] = useState(() => window.history.state)
  const set = (came === 'on' || came === 'check') && !!d.amount
  const next = () => go(set ? '/send/check' : '/send/amount')
  const theirs = publicly(r)
  const who = theirs?.name
  const must = r?.memo || theirs?.memo === 'must'
  const memo = memoIn(d, r?.memoKind)
  const bad = memo === 'bad-memo'
  // Nobody chosen, or an address that already has the number inside.
  const lost = !d.to || isMany(d.to) || isContract(d.to)
  useEffect(() => {
    if (lost) go('/send', { replace: true })
  }, [lost, go])
  const digits = memo && !bad && /^\d{1,19}$/.test(memo.value)
  const number = memo && !bad && memo.kind === 'id'
  return (
    <Asking step="memo" set={set} onBack={() => go(came === 'check' ? '/send/check' : '/send')}>
      <form
        className="contents"
        onSubmit={(e) => {
          e.preventDefault()
          if (memo && !bad) next()
        }}
      >
        <Title className="sc-title">
          {d.fixed ? t`Their memo` : must ? t`Add the memo` : t`Did they give you a memo?`}
        </Title>
        <p className="sc-say">
          {d.fixed
            ? d.star
              ? t`It came with ${d.star}, so it can’t be changed.`
              : t`It came with the link, so it can’t be changed.`
            : must
              ? who
                ? t`${who} needs it to know the money is yours. It’s on their deposit page.`
                : t`An exchange needs it to know the money is yours. It’s on their deposit page.`
              : who
                ? t`Without it, ${who} may not know the money is yours.`
                : t`Without it, an exchange may not know the money is yours.`}
        </p>
        <label className="wl-field">
          <span className="sr-only">
            <Trans>Memo</Trans>
          </span>
          <input
            // biome-ignore lint/a11y/noAutofocus: this page asks one thing
            autoFocus={!d.memo}
            className="w-full outline-none placeholder:text-soft"
            placeholder={t`Memo`}
            value={d.memo}
            readOnly={d.fixed}
            aria-invalid={bad}
            onChange={(e) =>
              writeDraft(id, { memo: e.target.value, kind: undefined, said: { ...d.said, noMemo: false } })
            }
            spellCheck={false}
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            enterKeyHint="next"
          />
        </label>
        <div className="sc-under">
          {bad ? (
            <Wrong>{sendProblem('bad-memo', '').text}</Wrong>
          ) : (
            digits &&
            !d.fixed && (
              <p className="flex items-center justify-between gap-3">
                {number ? t`As a number` : t`As text`}
                <button
                  type="button"
                  className="wl-pill !text-ink"
                  onClick={() => writeDraft(id, { kind: number ? 'text' : 'id' })}
                >
                  {number ? t`Use text` : t`Use a number`}
                </button>
              </p>
            )
          )}
        </div>
        <div className="sc-foot">
          <Button type="submit" disabled={!memo || bad}>
            {bad ? t`Check the memo` : t`Continue`}
          </Button>
          {!must && !d.fixed && (
            <TextButton
              onClick={() => {
                writeDraft(id, { memo: '', kind: undefined, said: { ...d.said, noMemo: true } })
                next()
              }}
            >
              {t`Send without one`}
            </TextButton>
          )}
        </div>
      </form>
    </Asking>
  )
}
