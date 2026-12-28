/** What still opens the wallet once something is cut off, and a list of keys to choose from. */
import { t } from '@lingui/core/macro'
import type { Listed } from './keys.ts'
import { Mark, markOf } from './strands.tsx'

/** Small marks and their names, for what stays when something goes. */
export const List = ({
  list,
  does,
  onPress,
}: {
  list: Listed[] | undefined
  does?: string
  onPress?: (k: Listed) => void
}) => (
  <ul className="sf-list" aria-busy={!list}>
    {list
      ? list.map((k) => {
          const Of = markOf(k)
          const its = (
            <>
              <Mark is="on">
                <Of size={20} />
              </Mark>
              <span className="pk-what">
                <b>{k.name}</b>
                <small>{k.note}</small>
              </span>
              {k.tag && <b className="sf-tag">{k.tag}</b>}
            </>
          )
          return (
            <li key={k.key}>
              {onPress && !does ? (
                <button type="button" className="sf-row" onClick={() => onPress(k)}>
                  {its}
                </button>
              ) : (
                <div className="sf-row">
                  {its}
                  {onPress && (
                    <button type="button" className="sf-too" onClick={() => onPress(k)}>
                      {does}
                    </button>
                  )}
                </div>
              )}
            </li>
          )
        })
      : [120, 104].map((long) => (
          <li key={long} className="sf-row">
            <i className="ghost" style={{ width: 44, height: 44, borderRadius: 99 }} />
            <i className="ghost" style={{ width: long, height: 15 }} />
          </li>
        ))}
  </ul>
)

/** What will still open the wallet. Someone holding a lost phone may have added a key of their own, so that can go too. */
export function Stays({ list, onCut }: { list: Listed[] | undefined; onCut?: (key: string) => void }) {
  const odd = (onCut && list?.filter((k) => k.is === 'other')) || []
  const sure = list?.filter((k) => !odd.includes(k))
  return (
    <>
      {(!sure || !!sure.length) && (
        <section>
          <h3 className="sf-head">{t`These stay`}</h3>
          <List list={sure} />
        </section>
      )}
      {!!odd.length && (
        <section>
          <h3 className="sf-head">{t`Not yours?`}</h3>
          <List list={odd} does={t`Cut off too`} onPress={(k) => onCut?.(k.key)} />
        </section>
      )}
    </>
  )
}
