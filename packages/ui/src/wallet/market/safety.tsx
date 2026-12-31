/** Whether it's the one people mean, what its maker can do with it, and who else uses the name. */
import { plural, t } from '@lingui/core/macro'
import type { Thing } from '@stillmine/core/market'
import type { Facts } from '@stillmine/core/market/facts'
import { locale } from '@stillmine/core/say'
import { short } from '@stillmine/core/words'
import type { ReactNode } from 'react'
import { Clock, Seal } from '../../icons/bold.tsx'
import { Freeze, Lock, Print, TakeBack } from '../../icons/bold-coin.tsx'
import { Warning } from '../../icons/bold-find.tsx'
import { Tick } from '../../icons/bold-more.tsx'
import { Unknown } from '../../icons/bold-safe.tsx'
import type { Icon } from '../../icons/few.tsx'
import { Copy } from '../../icons.tsx'
import { useCopy } from '../pieces-more.tsx'
import { ThingLogo } from '../thing.tsx'
import { nameOf } from '../thing-names.ts'
import { counted } from './since.ts'

const Asks = ({
  Mark,
  name,
  is,
  hot,
  children,
}: {
  Mark: Icon
  name: string
  is: string
  /** A reason not to. */
  hot?: boolean | undefined
  children?: string
}) => (
  <div className="sf-ask" data-hot={hot || undefined}>
    <Mark size={22} />
    <span>
      <b>{name}</b>
      {children && <small>{children}</small>}
    </span>
    <b>{is}</b>
  </div>
)
const SIGNS = { real: Seal, copy: Warning, open: Unknown }
const Verdict = ({ is, name, children }: { is: keyof typeof SIGNS; name: string; children: string }) => {
  const Sign = SIGNS[is]
  return (
    <section className="sf-is" data-is={is}>
      <span>
        <Sign size={30} />
      </span>
      <span>
        <b>{name}</b>
        <small>{children}</small>
      </span>
    </section>
  )
}

export interface Copied {
  /** The one its name belongs to, and what opens it. */
  real: Thing
  onOpen: () => void
}

export function Safety({
  of: it,
  facts,
  copies,
}: {
  of: Thing
  facts: Facts | undefined
  /** Somebody else's, under a name people know. */
  copies?: Copied | undefined
}) {
  const [yes, no] = [
    t({ message: 'Yes', context: 'The answer to: Can its maker freeze it?' }),
    t({ message: 'No', context: 'The answer to: Can its maker freeze it?' }),
  ]
  if (it.on === 'native')
    return (
      <>
        <Verdict is="real" name={t`Stellar’s own coin`}>
          {t`Nobody issues Lumens. They’re part of the network itself.`}
        </Verdict>
        <section>
          <Asks Mark={Freeze} name={t`Can anybody freeze it?`} is={no}>
            {t`No account can lock yours.`}
          </Asks>
          <Asks Mark={TakeBack} name={t`Can anybody take it back?`} is={no}>
            {t`Only you can move yours.`}
          </Asks>
          <Asks Mark={Print} name={t`Can more be made?`} is={no}>
            {t`The last ones were made in 2019.`}
          </Asks>
        </section>
      </>
    )
  const maker = it.on?.split(':')[1] ?? ''
  const by = it.by ?? short(maker)
  const rules = facts?.rules
  const bad = !!copies
  return (
    <>
      <Verdict
        is={bad ? 'copy' : it.by ? 'real' : 'open'}
        name={
          bad ? t`Not the ${it.code} people know` : it.by ? t`The real ${it.code}` : t`Nobody we know made it`
        }
      >
        {copies ? t`Made by ${by}, which isn’t ${copies.real.by ?? ''}.` : t`Made by ${by}.`}
      </Verdict>
      <section>
        {rules ? (
          <>
            <Asks
              Mark={Freeze}
              name={t`Can its maker freeze it?`}
              is={rules.freezes ? yes : no}
              hot={bad && rules.freezes}
            >
              {rules.freezes ? t`They can lock what an account has.` : t`Not in anybody’s account.`}
            </Asks>
            <Asks
              Mark={TakeBack}
              name={t`Can its maker take it back?`}
              is={rules.takes ? yes : no}
              hot={bad && rules.takes}
            >
              {rules.takes ? t`They can take it out of an account.` : t`What you have stays yours.`}
            </Asks>
            {rules.more !== undefined && (
              <Asks Mark={Print} name={t`Can more be made?`} is={rules.more ? yes : no} hot={bad}>
                {rules.more
                  ? t`${by} decides how many there are.`
                  : t`Its maker locked the account for good.`}
              </Asks>
            )}
          </>
        ) : (
          <Waits many={facts ? 0 : 3} />
        )}
        {it.one && (
          <Asks Mark={Lock} name={t`What’s behind it?`} is={nameOf(it)}>
            {t`${by} says it holds a real one for each.`}
          </Asks>
        )}
        {it.since && (
          <Asks
            Mark={Clock}
            name={t`On Stellar since`}
            is={new Date(it.since * 1_000).toLocaleDateString(locale(), { month: 'long', year: 'numeric' })}
          />
        )}
      </section>
      <section>
        <h3 className="cp-h">{t`Its address`}</h3>
        <Address of={maker} />
      </section>
      {copies ? (
        <section>
          <h3 className="cp-h">{t`The one people mean`}</h3>
          <Same
            of={copies.real}
            by={copies.real.by ?? ''}
            many={copies.real.holders}
            onOpen={copies.onOpen}
          />
        </section>
      ) : (
        rules &&
        rules.also.length > 0 && (
          <section>
            <h3 className="cp-h">
              {rules.over
                ? t`Over ${counted(rules.same)} others use this name`
                : plural(rules.same, { one: '# other uses this name', other: '# others use this name' })}
            </h3>
            {rules.also.map((a) => (
              <Same key={a.issuer} of={it} fake by={a.by ?? short(a.issuer)} many={a.many} />
            ))}
          </section>
        )
      )}
    </>
  )
}

const Waits = ({ many }: { many: number }) =>
  Array.from({ length: many }, (_, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: they're all the same
    <div key={i} className="sf-ask">
      <span className="ghost" />
    </div>
  ))

function Address({ of }: { of: string }) {
  const { copy, is } = useCopy()
  return (
    <button type="button" className="sf-address" onClick={() => void copy(of)}>
      <span>
        <b dir="ltr">{`${of.slice(0, 10)}…${of.slice(-10)}`}</b>
        <small role="status">
          {is === 'copied'
            ? t`Copied`
            : is === 'refused'
              ? t`Couldn’t copy`
              : t`The account that makes it. Press to copy`}
        </small>
      </span>
      {is === 'copied' ? <Tick size={20} /> : <Copy size={20} />}
    </button>
  )
}

function Same({
  of: it,
  by,
  many = 0,
  fake,
  onOpen,
}: {
  of: Thing
  by: string
  many?: number | undefined
  fake?: boolean
  onOpen?: () => void
}) {
  const inside: ReactNode = (
    <>
      <span className={fake ? 'cp-fake' : undefined}>
        <ThingLogo of={it} />
      </span>
      <span>
        <b>{it.code}</b>
        <small dir="auto">
          {plural(many, { one: `${by}, in # account`, other: `${by}, in ${counted(many)} accounts` })}
        </small>
      </span>
    </>
  )
  return onOpen ? (
    <button type="button" className="cp-row" onClick={onOpen}>
      {inside}
    </button>
  ) : (
    <div className="cp-row">{inside}</div>
  )
}
