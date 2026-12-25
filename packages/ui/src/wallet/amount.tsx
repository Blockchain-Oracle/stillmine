/** The one big number someone types, with the coin beside it. */
import { t } from '@lingui/core/macro'
import { locale, point } from '@stillmine/core/say'
import { cleanAmount } from '@stillmine/core/send/check'
import { pastedAmount } from '@stillmine/core/send/typing'
import type { CSSProperties } from 'react'

export function AmountInput({
  value,
  code,
  wrong,
  onChange,
}: {
  value: string
  code: string
  wrong?: boolean
  onChange: (t: string) => void
}) {
  // Kept with a point, shown with whatever this language puts there.
  const shown = value.replace('.', point())
  const wide = [...(value || '0')].reduce((w, c) => w + (c === '.' ? 0.3 : 0.64), 0)
  return (
    <label
      className="wl-amount"
      style={{ '--wide': Math.max(wide, 1), '--code': code.length } as CSSProperties}
    >
      <span className="wl-typed">
        <span aria-hidden="true">{shown || '0'}</span>
        <input
          // biome-ignore lint/a11y/noAutofocus: the page has one question, and this is its answer
          autoFocus
          inputMode="decimal"
          enterKeyHint="next"
          autoComplete="off"
          placeholder="0"
          aria-label={t`Amount in ${code}`}
          aria-invalid={wrong}
          value={shown}
          onChange={(e) =>
            onChange(
              (e.nativeEvent as InputEvent).inputType === 'insertFromPaste'
                ? pastedAmount(e.target.value, locale())
                : cleanAmount(e.target.value),
            )
          }
        />
      </span>
      <span>{code}</span>
    </label>
  )
}
