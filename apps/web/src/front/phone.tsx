/** The wallet on our front page: its own styles and parts, showing what one address really did. It can't be pressed. */
import { t } from '@lingui/core/macro'
import { ltr, point } from '@stillmine/core/say'
import { Act, Coins, Cross, Steps } from '@stillmine/ui/drawn'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Backspace,
  Check,
  ClockRewind,
  FaceId,
  HomeFilled,
  Key,
  Percent,
  Plus,
  Repeat,
  ShieldTick,
} from '@stillmine/ui/icons/few'
import usdc from '@stillmine/ui/logos/usdc.svg'
import xlm from '@stillmine/ui/logos/xlm.svg'
import type { ReactNode } from 'react'
import { act, HERO, type Moment, STEP } from './moments.ts'
import { amount, clock, exact, type Now, real, short, when } from './real.ts'

type Lines = [name: string, value: string, under?: string][]
/** One thing somebody does with the wallet, from the amount to the receipt. */
interface Scene {
  moments: Moment[]
  at: string
  digits: string
  code: string
  coin: { name: string; has: string; logo: string; dark?: boolean }
  /** Over the amount, before and after. */
  over: string
  after: string
  worth: string
  check: { title: string; say?: string; facts: Lines; does: string }
  doing: { title: string; names: [string, string, string] }
  done: { title?: string; chip: string; facts: Lines }
}

const nothing = () => undefined
const coins = (n: string, code: string) => ltr(`${n} ${code}`)
const free = (): [string, string] => [t`Fee`, t`None. We pay it.`]
const soon = (): [string, string] => [t`Arrives`, t`In under 10 seconds`]

const pay = (): Scene => ({
  ...{ moments: PAY, at: real.pay.at, digits: '20', code: 'USDC', worth: '$20.00' },
  coin: { name: 'USDC', has: coins(amount(String(Number(real.pay.left) + 20)), 'USDC'), logo: usdc },
  ...{ over: t`To Ada`, after: t`You paid Ada` },
  check: {
    title: t`Check and pay`,
    facts: [
      [t`Address`, ltr(`${real.pay.to.slice(0, 4)}…${real.pay.to.slice(-4)}`)],
      ...([free(), soon()] satisfies Lines),
    ],
    does: t`Pay`,
  },
  doing: { title: t`Sending`, names: [t`Approve`, t`Send`, t`Confirm`] },
  done: {
    chip: t`Arrived`,
    facts: [
      [t`When`, when(real.pay.at)],
      [t`Fee`, t`None`],
      [t`You have left`, coins(amount(real.pay.left), 'USDC')],
    ],
  },
})
const swap = (): Scene => ({
  ...{ moments: SWAP, at: real.swap.at, digits: '500', code: 'XLM' },
  worth: ltr(`1 XLM = ${exact((Number(real.swap.gets) / 500).toFixed(4))} USDC`),
  coin: {
    name: 'Stellar Lumens',
    has: coins(amount(String(Number(real.swap.after.xlm) + 500)), 'XLM'),
    logo: xlm,
    dark: true,
  },
  ...{ over: t`You give`, after: t`You gave` },
  check: {
    title: t`You get ${coins(amount(real.swap.gets), 'USDC')}`,
    facts: [
      [t`At least`, coins(exact(real.swap.least), 'USDC'), t`Or nothing happens`],
      ...([free(), soon()] satisfies Lines),
    ],
    does: t`Swap`,
  },
  doing: { title: t`Swapping`, names: [t`Approve`, t`Swap`, t`Confirm`] },
  done: {
    title: t`You got ${coins(amount(real.swap.got), 'USDC')}`,
    chip: t`Swapped`,
    facts: [
      [t`When`, when(real.swap.at)],
      [t`Fee`, t`None`],
      [
        t`You have now`,
        coins(amount(real.swap.after.usdc), 'USDC'),
        coins(amount(real.swap.after.xlm), 'XLM'),
      ],
    ],
  },
})
const lend = (): Scene => ({
  ...{ moments: LEND, at: real.lend.at, digits: '100', code: 'USDC', worth: '$100.00' },
  coin: { name: 'USDC', has: coins('100', 'USDC'), logo: usdc },
  ...{ over: t`You lend`, after: t`You lent` },
  check: {
    title: t`Check and lend`,
    say: t`You can lose money, if loans aren’t paid back.`,
    facts: [
      [t`Who has it`, t`People who borrow on Blend`, t`They put down more than they take`],
      [t`Take it out`, t`Any time there’s enough`],
      free(),
    ],
    does: t`Lend`,
  },
  doing: { title: t`Lending`, names: [t`Approve`, t`Lend`, t`Confirm`] },
  done: {
    title: t`It earns from now on`,
    chip: t`Lent`,
    facts: [
      [t`When`, when(real.lend.at)],
      [t`Fee`, t`None`],
      [t`Lent now`, coins('100', 'USDC')],
    ],
  },
})
const [PAY, SWAP, LEND] = [act(2), act(3), act(3)]
const SCENES = [pay, swap, lend]
/** What plays at each step of the page. */
export const MOMENTS: [Moment[], ...Moment[][]] = [HERO, PAY, SWAP, LEND]

export function Phone({ step, now, moment }: { step: number; now: Now; moment: Moment }) {
  const scene = SCENES[step - 1]?.()
  return (
    <div className="fp-phone" aria-hidden="true" inert>
      <div className="fp-body">
        <div className="wl">
          {scene ? <Doing of={scene} moment={moment} /> : <Home now={now} moment={moment} />}
        </div>
        <span className="fp-status" data-on={scene ? 'light' : undefined}>
          {clock(scene?.at ?? real.off.at)}
        </span>
        <span className="fp-line" />
      </div>
    </div>
  )
}

const Field = ({
  lit,
  page,
  top,
  children,
  sheet,
}: {
  lit: boolean
  page: string
  top: ReactNode
  children: ReactNode
  sheet: ReactNode
}) => (
  <div className="sc" data-lit={lit ? 'on' : 'off'} data-already={page === 'home' ? undefined : true}>
    <div className="sc-field">
      <span className="sc-light" />
      <div className="sc-top">
        {top}
        <span>{t`Test money`}</span>
      </div>
      {children}
    </div>
    <div className="sc-sheet">
      <div key={page} className="sc-work">
        {sheet}
      </div>
    </div>
  </div>
)

function Home({ now, moment }: { now: Now; moment: Moment }) {
  const off = !!moment.off && now.off
  const [whole = '', part] = amount(now.xlm).split(point())
  const rows = [
    ['Stellar Lumens', now.xlm, 'XLM', xlm],
    ['USDC', now.usdc, 'USDC', usdc],
  ] as const
  return (
    <>
      <Field
        lit={moment.lit && now.off}
        page="home"
        top={
          <span className="sc-who">
            <span className="sc-face">{short.charAt(0)}</span>
            <span dir="ltr">{short}</span>
          </span>
        }
        sheet={
          <>
            <button type="button" role="switch" className="sc-row sc-need" aria-checked={!off}>
              <span className="sc-what">
                <b>{off ? t`Your old key is off` : t`Your old key is on`}</b>
                <small>{off ? t`Only you can move this money` : t`Turn it off to be quantum-safe`}</small>
              </span>
              <span className="sc-toggle" />
            </button>
            <div className="sc-lists">
              <section>
                <div className="wl-filter">
                  <button type="button" aria-pressed="true">{t`Coins`}</button>
                  <button type="button">{t`Collectibles`}</button>
                </div>
                <ul>
                  {rows.map(([name, has, code, logo]) => (
                    <li key={code} className="sc-row">
                      <Logo of={logo} dark={code === 'XLM'} />
                      <span className="sc-what">
                        <b>{name}</b>
                      </span>
                      <b>{coins(amount(has), code)}</b>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </>
        }
      >
        <div className="sc-held">
          <p className="sc-money fp-money">
            <span dir="ltr">
              {whole}
              <i>{`${part ? `${point()}${part}` : ''} XLM`}</i>
            </span>
          </p>
          <Cross of={moment.lit ? 'safe' : 'not'}>
            <span className="sc-chip">
              {moment.lit && now.off ? <ShieldTick size={18} /> : <Key size={18} />}
              {moment.lit && now.off ? t`Quantum-safe` : t`Not quantum-safe yet`}
            </span>
          </Cross>
        </div>
        <div className="sc-acts">
          <Act main Icon={ArrowUp} onPress={nothing}>
            {t`Pay`}
          </Act>
          <Act Icon={ArrowDown} onPress={nothing}>
            {t`Get paid`}
          </Act>
          <Act Icon={Plus} onPress={nothing}>
            {t({ message: 'Add money', context: 'One or two short words, under a round button' })}
          </Act>
        </div>
      </Field>
      <div className="wl-tabs">
        {(
          [
            [t`Home`, HomeFilled],
            [t`Swap`, Repeat],
            [t`Earn`, Percent],
            [t`Activity`, ClockRewind],
          ] as const
        ).map(([name, Icon], i) => (
          <a key={name} href="/app" aria-current={i ? undefined : 'page'}>
            <Icon size={24} />
            {name}
          </a>
        ))}
      </div>
    </>
  )
}

const Logo = ({ of, dark }: { of: string; dark?: boolean }) => (
  <span className={`wl-logo ${dark ? 'wl-xlm' : ''}`}>
    <img src={of} alt="" />
  </span>
)
const Facts = ({ of }: { of: Lines }) => (
  <dl className="wl-facts">
    {of.map(([name, value, under]) => (
      <div key={name}>
        <dt>{name}</dt>
        <dd>
          {value}
          {under && <small>{under}</small>}
        </dd>
      </div>
    ))}
  </dl>
)
const Main = ({ down, quiet, children }: { down?: boolean; quiet?: boolean; children: ReactNode }) => (
  <div className="sc-foot">
    <span className={`fp-main ${quiet ? 'fp-quiet' : ''}`} data-down={down}>
      {children}
    </span>
  </div>
)

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'erase']
function Doing({ of: s, moment: m }: { of: Scene; moment: Moment }) {
  const { page } = m
  const typed = s.digits.slice(0, m.typed)
  const back = page === 'amount' || page === 'check'
  const sheet = {
    home: null,
    amount: (
      <>
        <div className="sc-from">
          <span className="sc-row">
            <Logo of={s.coin.logo} dark={s.coin.dark} />
            <span className="sc-what">
              <b>{s.coin.name}</b>
              <small>{s.coin.has}</small>
            </span>
          </span>
        </div>
        <div className="sc-keys fp-keys">
          {KEYS.map((k) => (
            <button key={k} type="button" data-hit={(m.hit && k === typed.at(-1)) || undefined}>
              {k === 'erase' ? <Backspace size={26} /> : k === '.' ? point() : k}
            </button>
          ))}
        </div>
        <Main down={m.down}>{t`Continue`}</Main>
      </>
    ),
    check: (
      <>
        <p className="sc-title">{s.check.title}</p>
        {s.check.say && <p className="sc-say">{s.check.say}</p>}
        <Facts of={s.check.facts} />
        <Main down={m.down}>
          {s.check.does}
          <FaceId size={22} />
        </Main>
      </>
    ),
    doing: (
      <>
        <p className="sc-title">{s.doing.title}</p>
        <Steps steps={s.doing.names.map((name) => ({ name, ms: STEP }))} done={m.steps ?? 0} />
        <p className="sc-say">{t`Takes under 10 seconds. You can close this.`}</p>
        <Main quiet>{t`Close`}</Main>
      </>
    ),
    done: (
      <>
        {s.done.title && <p className="sc-title">{s.done.title}</p>}
        <Facts of={s.done.facts} />
        <Main>{t`Done`}</Main>
      </>
    ),
  }[page]
  return (
    <Field
      lit
      page={page}
      top={
        back ? (
          <span className="sc-back">{<ArrowLeft size={24} />}</span>
        ) : (
          <span className="sc-name">Stillmine</span>
        )
      }
      sheet={sheet}
    >
      <div className="sc-held">
        <span className="sc-above">{page === 'done' ? s.after : s.over}</span>
        <Coins amount={typed || '0'} code={s.code} />
        <Cross of={page === 'done' ? 'done' : 'worth'}>
          <span className="sc-chip">
            {page === 'done' && <Check size={18} />}
            {page === 'done' ? s.done.chip : s.worth}
          </span>
        </Cross>
      </div>
    </Field>
  )
}
