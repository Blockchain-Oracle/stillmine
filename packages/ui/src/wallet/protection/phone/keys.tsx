/** The keys that open this wallet, as the phone's app draws them. */
import { t } from '@lingui/core/macro'
import { Laptop, Phone } from '../../../icons/more.tsx'
import { Key, Lock } from '../../../icons.tsx'
import type { Listed } from '../keys.ts'

/** What it looks like, when it's known. A padlock is a key nobody can name. */
const MarkOf = ({ k }: { k: Listed }) =>
  k.is === 'words' ? (
    <Key size={22} />
  ) : k.kind === 'laptop' ? (
    <Laptop size={22} />
  ) : k.kind || k.is === 'device' ? (
    <Phone size={22} />
  ) : (
    <Lock size={22} />
  )

const Said = ({ k }: { k: Listed }) => (
  <>
    <span className="sc-mark">
      <MarkOf k={k} />
    </span>
    <span className="sc-what">
      <b>{k.name}</b>
      <small>{k.note}</small>
    </span>
  </>
)

/** `act`: what pressing one does, if anything. */
export const Keys = ({ list, act }: { list: Listed[]; act?: (k: Listed) => (() => void) | undefined }) =>
  list.map((k) => {
    const press = act?.(k)
    return (
      <li key={k.key}>
        {press ? (
          <button type="button" className="sc-row" onClick={press}>
            <Said k={k} />
          </button>
        ) : (
          <div className="sc-row">
            <Said k={k} />
            {k.tag && <b>{k.tag}</b>}
          </div>
        )}
      </li>
    )
  })

/** Their outline, until Stellar was read. */
export const Waits = () =>
  [120, 104].map((width) => (
    <li key={width} className="sc-row">
      <span className="ghost sc-mark" />
      <span className="ghost" style={{ width, height: 16 }} />
    </li>
  ))

/**
 * What will still open the wallet, or its outline until that was read. `onCut`: someone holding a lost phone may have
 * added a key of their own before this, so what nobody can name can go too.
 */
export const Staying = ({ list, onCut }: { list?: Listed[]; onCut?: (key: string) => void }) => {
  const odd = (onCut && list?.filter((k) => k.is === 'other')) || []
  const sure = list?.filter((k) => !odd.includes(k))
  return (
    <>
      {(!sure || !!sure.length) && (
        <section>
          <h2 className="sc-head">{t`These stay`}</h2>
          <ul className="sc-list" aria-busy={!sure}>
            {sure ? <Keys list={sure} /> : <Waits />}
          </ul>
        </section>
      )}
      {!!odd.length && (
        <section>
          <h2 className="sc-head">{t`Not yours?`}</h2>
          <ul className="sc-list">
            {odd.map((k) => (
              <li key={k.key} className="sc-row">
                <Said k={k} />
                <button type="button" className="wl-pill" onClick={() => onCut?.(k.key)}>
                  {t`Cut off too`}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
