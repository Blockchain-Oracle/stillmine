/**
 * Adding a collectible that isn't on the wall: the public log only goes back so far. They paste where it's from, see what
 * of theirs is there, and hang it. The phone's app has a page of its own for it.
 */
import { t } from '@lingui/core/macro'
import { isAddress } from '@stillmine/core/address'
import { type Collectible, collectibleIn } from '@stillmine/core/read/collectibles'
import { short } from '@stillmine/core/words'
import { useEffect, useRef, useState } from 'react'
import { useAround } from '../../data.tsx'
import { Close } from '../../icons/bold-more.tsx'
import { Link } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, usePaused, useSaved } from '../bindings.tsx'
import { useAdd, useSeen } from '../item-asks.ts'
import { Picture } from '../item-picture.tsx'
import { markOf, useSorted } from '../items.ts'
import { itemName } from '../pieces.tsx'
import { offline, TextButton } from '../pieces-more.tsx'
import type { Shown } from '../sheet.tsx'
import { Foot } from '../swap/deal.tsx'

export const useMissing = (at: string, onClose: () => void): Shown | undefined =>
  at === '/items/find'
    ? { ...{ name: t`Add a collectible`, view: 'missing' }, children: <Missing onClose={onClose} /> }
    : undefined

function Missing({ onClose }: { onClose: () => void }) {
  const { wallet } = useAroundWallet()
  const { network } = useSaved()
  const { online } = useAround()
  const { shown } = useSorted()
  const add = useAdd()
  const field = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [typed, setTyped] = useState('')
  const [is, setIs] = useState<'adding' | 'silent'>()
  useEffect(() => {
    if (matchMedia('(hover: hover)').matches) field.current?.focus()
  }, [])
  const its = collectibleIn(text)
  const number = usePaused(typed.trim(), 400)
  const which = its && { ...its, ...(!its.number && number && { number }) }
  const q = useSeen(which)
  const seen = which && q.data
  const has = new Set(shown.map((i) => markOf(network, i)))
  const fresh = seen?.items.filter((i) => !has.has(markOf(network, i))) ?? []
  // Past the first few, only the number of them is known.
  const more = seen ? seen.found - seen.items.length : 0
  const waits = !!which && q.isLoading && online
  const none = !!seen && !seen.found
  const change = (now: string) => [setText(now), setTyped(''), setIs(undefined)]
  const paste = async () => {
    const got = await navigator.clipboard.readText().catch(() => '')
    if (got) change(got.trim())
    field.current?.focus()
  }
  const hang = async () => {
    if (!which) return
    setIs('adding')
    try {
      await add(which)
      const marks = fresh.map((i) => markOf(network, i))
      // Our server remembers it, and this device does either way.
      await wallet.prefer((p) => ({
        keptItems: [...new Set([...p.keptItems, ...marks])],
        hiddenItems: p.hiddenItems.filter((m) => !marks.includes(m)),
      }))
      onClose()
    } catch {
      setIs('silent')
    }
  }
  const wrong = !online ? offline() : is === 'silent' ? t`Couldn’t add it right now. Try again.` : undefined
  const plain = { spellCheck: false, autoComplete: 'off', autoCapitalize: 'none' }
  return (
    <form
      className="ck ms"
      onSubmit={(e) => {
        e.preventDefault()
        if (fresh.length || more) void hang()
      }}
    >
      <label className="pk-find">
        <Link size={20} />
        <input
          ref={field}
          value={text}
          onChange={(e) => change(e.target.value)}
          placeholder={t`Link or address`}
          aria-label={t`A link, or the collection’s address`}
          enterKeyHint="go"
          dir={text ? 'ltr' : undefined}
          {...plain}
        />
        {text ? (
          <button type="button" aria-label={t`Clear`} onClick={() => [change(''), field.current?.focus()]}>
            <Close size={16} />
          </button>
        ) : (
          'clipboard' in navigator &&
          'readText' in navigator.clipboard && (
            <button type="button" className="ms-paste" onClick={() => void paste()}>
              {t`Paste`}
            </button>
          )
        )}
      </label>
      <div className="ms-found" aria-busy={waits} aria-live="polite">
        {waits ? (
          <ul data-one role="status" aria-label={t`Looking for it`}>
            <li>
              <span className="pc-in">
                <span className="pc ghost" />
              </span>
              <span className="ghost" />
            </li>
          </ul>
        ) : fresh.length ? (
          <Found of={fresh} more={more} />
        ) : seen?.found ? (
          <p>{t`It’s on Home already.`}</p>
        ) : q.isError && which && online ? (
          <p>
            {t`Couldn’t look right now.`}
            <TextButton onClick={() => void q.refetch()}>{t`Try again`}</TextButton>
          </p>
        ) : none ? (
          <p>
            {which?.number
              ? t`Couldn’t find one of yours there.`
              : t`Couldn’t find one of yours there. Try adding its number.`}
          </p>
        ) : (
          <p>
            {!text.trim()
              ? t`Copy it where you got it. The collection’s address is in the link, and starts with C.`
              : isAddress(text.trim())
                ? t`That’s somebody’s address. A collection’s starts with C.`
                : t`There’s no collection’s address in that. It starts with C.`}
          </p>
        )}
        {its && !its.number && (none || typed) && (
          <label className="pk-find">
            <span>{t`Number`}</span>
            <input
              value={typed}
              onChange={(e) => [setTyped(e.target.value.replace(/\D/g, '')), setIs(undefined)]}
              inputMode="numeric"
              {...plain}
            />
          </label>
        )}
      </div>
      <Foot wrong={wrong}>
        <Button type="submit" busy={is === 'adding'} disabled={!online || !(fresh.length || more)}>
          {fresh.length + more > 1 ? t`Add ${fresh.length + more}` : t`Add it`}
        </Button>
      </Foot>
    </form>
  )
}

/** What will hang there. One is shown large. */
const Found = ({ of, more }: { of: Collectible[]; more: number }) => (
  <ul data-one={of.length + more === 1 || undefined}>
    {of.map((i) => (
      <li key={i.id}>
        <span className="pc-in">
          <Picture of={i} />
        </span>
        <b>{itemName(i)}</b>
        {of.length === 1 && <small>{i.from?.slice(0, 60) ?? short(i.collection)}</small>}
      </li>
    ))}
    {more > 0 && <li className="ms-more">{t`and ${more} more`}</li>}
  </ul>
)
