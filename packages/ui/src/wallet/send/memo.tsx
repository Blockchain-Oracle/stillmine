/** What an exchange needs to know whose money it is. */
import { t } from '@lingui/core/macro'
import { sendProblem } from '@stillmine/core/words/more'
import { Button } from '../../parts.tsx'
import { useSaved } from '../bindings.tsx'
import { memoIn, useDraft, writeDraft } from '../draft.ts'
import { publicly, useReceiver } from '../pay/payee.ts'
import { AsWhat, copied, TextButton } from '../pieces-more.tsx'
import { Foot } from '../swap/deal.tsx'

export function MemoForm({ onDone }: { onDone: () => void }) {
  const { id } = useSaved()
  const d = useDraft(id)
  const { data: r } = useReceiver(d.to)
  const theirs = publicly(r)
  const who = theirs?.name
  const must = r?.memo || theirs?.memo === 'must'
  const memo = memoIn(d, r?.memoKind)
  const bad = memo === 'bad-memo'
  const digits = memo && !bad && /^\d{1,19}$/.test(memo.value)
  const number = memo && !bad && memo.kind === 'id'
  const write = (text: string) =>
    writeDraft(id, { memo: text, kind: undefined, said: { ...d.said, noMemo: false } })
  return (
    <form
      className="wh"
      onSubmit={(e) => {
        e.preventDefault()
        if (memo && !bad) onDone()
      }}
    >
      <p className="ck-says">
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
      <div className="wh-field" data-wrong={bad || undefined}>
        <input
          // biome-ignore lint/a11y/noAutofocus: this drawer asks one thing
          autoFocus={!d.memo}
          placeholder={t`Memo`}
          aria-label={t`Memo`}
          value={d.memo}
          readOnly={d.fixed}
          aria-invalid={bad}
          onChange={(e) => write(e.target.value)}
          spellCheck={false}
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          enterKeyHint="done"
        />
        {!d.memo && (
          <button
            type="button"
            className="sw-pill"
            onClick={async (e) => {
              const text = await copied(e.currentTarget)
              if (text) write(text.trim())
            }}
          >
            {t`Paste`}
          </button>
        )}
      </div>
      <div className="wh-says" role="status" data-wrong={bad || undefined}>
        {bad
          ? sendProblem('bad-memo', '').text
          : digits && !d.fixed && <AsWhat number={!!number} onPick={(kind) => writeDraft(id, { kind })} />}
      </div>
      <Foot>
        <Button type="submit" disabled={!memo || bad}>
          {bad ? t`Check the memo` : t`Done`}
        </Button>
        {!must && !d.fixed && (
          <TextButton
            onClick={() => {
              writeDraft(id, { memo: '', kind: undefined, said: { ...d.said, noMemo: true } })
              onDone()
            }}
          >
            {t`Send without one`}
          </TextButton>
        )}
      </Foot>
    </form>
  )
}
