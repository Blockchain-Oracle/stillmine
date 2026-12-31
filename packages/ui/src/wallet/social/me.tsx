/** Their own page. Nobody sees it until they slide, and it shows itself exactly as others would see it. */
import { t } from '@lingui/core/macro'
import { NAME, type NameWhy, tidyName, whyName } from '@stillmine/core/social'
import { short } from '@stillmine/core/words'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useOnline } from '../../data.tsx'
import { Eye, EyeOff, Tick } from '../../icons/bold.tsx'
import { Share } from '../../icons/bold-coin.tsx'
import { Coins, People } from '../../icons/bold-earn.tsx'
import { Onward, Trend } from '../../icons/bold-market.tsx'
import { Pencil } from '../../icons/bold-more.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useNow, usePaused, useSaved } from '../bindings.tsx'
import { Face } from '../face.tsx'
import { useOpen, useWhileHere } from '../frame.tsx'
import { handOn } from '../market/more.tsx'
import { note } from '../note.tsx'
import { approving } from '../pay/explain.ts'
import { Slide } from '../swap/slide.tsx'
import { useOwn } from './asks.ts'
import { fansOf, linkTo, Trades } from './person.tsx'
import { Stand, type StandOf } from './stand.tsx'
import { Month } from './threads.tsx'
import { calledOf, Ghosts, None, type Opens } from './words.tsx'

/** Nothing is asked while they're still typing. In milliseconds. */
const PAUSE = 300
/** How long it stands there that the page is up. */
const SAYS = 3_500

function whySaid(why: NameWhy): string {
  if (why.code === 'signs') return t`Letters, numbers, dot, - and _ only`
  if (why.code === 'short') return t`Three letters at least`
  if (why.code === 'long') return t`At most ${NAME.most} letters`
  if (why.code === 'alphabet') return t`Letters of one alphabet only`
  if (why.code === 'address') return t`That looks like an address`
  if (why.code === 'often') return t`Three names in 30 days is all there is`
  if (why.code === 'held') return t`“${why.word}” can’t be in a name`
  if (why.code === 'like') return t`That looks like ${why.name}`
  return t`Somebody has that name`
}
/** What's wrong with a name: at once what this device can say, and a moment later whether somebody has it. */
function useWhy(typed: string, was: string) {
  const { server } = useAroundWallet()
  const { network, owner } = useSaved()
  const name = tidyName(typed)
  const here = whyName(name)
  const still = usePaused(name, PAUSE) === name
  const asks = !!name && name !== was && !here
  const { data, isFetching } = useQuery({
    queryKey: ['social', network, 'name', owner, name],
    queryFn: async ({ signal }) => (await server.people.name(network, owner, name, signal)) ?? null,
    ...{ enabled: asks && still, staleTime: 20_000, retry: 1, meta: { passing: true } },
  })
  return {
    name,
    why: name === was ? undefined : (here ?? (still ? data : undefined) ?? undefined),
    waits: asks && (!still || isFetching),
  }
}

export function MyPage({ onOpen, onBoard, ...p }: StandOf & { onOpen: Opens; onBoard: () => void }) {
  const { wallet } = useAroundWallet()
  const { network, owner } = useSaved()
  const { data, isError, refetch } = useOwn()
  const cache = useQueryClient()
  const online = useOnline()
  const here = useWhileHere()
  const open = useOpen()
  const at = useNow(30_000) / 1_000
  const [typed, setTyped] = useState<string>()
  const [edits, setEdits] = useState(false)
  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState<string>()
  const [up, setUp] = useState(false)
  const shown = data?.since !== undefined
  const was = data?.name ?? ''
  const said = typed ?? was
  const { name, why, waits } = useWhy(said, was)
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (edits) field.current?.focus()
  }, [edits])
  useEffect(() => {
    if (!up) return
    const id = setTimeout(() => setUp(false), SAYS)
    return () => clearTimeout(id)
  }, [up])

  const again = () => cache.invalidateQueries({ queryKey: ['social', network] })
  const show = async () => {
    const page = here()
    setBusy(true)
    setWrong(undefined)
    try {
      const no = await wallet.showPage(name, page)
      if (page.aborted) return
      if (no) return setWrong(whySaid(no))
      await again()
      if (page.aborted) return
      if (edits) note(name ? t`People see you as ${name}` : t`People see ${short(owner)}`)
      else setUp(true)
      setEdits(false)
      setTyped(undefined)
    } catch (e) {
      if (!page.aborted) setWrong(approving(e))
    } finally {
      if (!page.aborted) setBusy(false)
    }
  }
  const hide = async () => {
    const page = here()
    setBusy(true)
    setWrong(undefined)
    try {
      await wallet.hidePage(page)
      await again()
      note(t`Nobody can see your page now`)
    } catch (e) {
      if (!page.aborted) setWrong(approving(e))
    } finally {
      if (!page.aborted) setBusy(false)
    }
  }
  const any = !!data && data.done.length + data.open.length > 0
  const hint = wrong
    ? wrong
    : why
      ? whySaid(why)
      : was && name !== was
        ? t`${was} stays yours for 30 days, so nobody can take it and pretend to be you.`
        : name
          ? t`On your page and on the leaderboard.`
          : t`Without a name, people see ${short(owner)}.`
  const types = data && (!shown || edits)
  const slide = data && !shown && (
    <div className="so-show">
      {wrong ? (
        <p className="or-wrong" role="alert">
          {wrong}
        </p>
      ) : (
        <p>{t`Your address and your trades will stand together. You can take it down, but some may remember.`}</p>
      )}
      <Slide
        says={busy ? t`Waiting for your passkey` : online ? t`Slide to show my page` : t`No connection`}
        busy={busy}
        asks
        off={!online || !!why || waits}
        why={!online}
        onYes={() => void show()}
      />
    </div>
  )
  const done = up && (
    <div className="so-up" role="status">
      <i>
        <Tick size={16} />
      </i>
      <span>
        <b>{t`People can see your page`}</b>
        <small>{t`As ${calledOf(owner, was || undefined)}`}</small>
      </span>
    </div>
  )
  const foot = slide || done
  return (
    <Stand
      {...p}
      title={t`My page`}
      foot={foot}
      tools={
        shown && (
          <button
            type="button"
            className="cp-tool"
            aria-label={t`Share`}
            onClick={() => handOn(linkTo(owner))}
          >
            <Share size={23} />
          </button>
        )
      }
    >
      <div className="so-head">
        <Face of={owner} name={was || undefined} size={64} />
        {types ? (
          <label className="so-name">
            <small>{edits ? t`Your name here` : t`Your name, if you want one`}</small>
            <input
              ref={field}
              value={said}
              placeholder={short(owner)}
              maxLength={NAME.most}
              autoComplete="off"
              autoCapitalize="words"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="done"
              aria-invalid={!!why || undefined}
              disabled={busy}
              onChange={(e) => [setTyped(e.target.value), setWrong(undefined)]}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          </label>
        ) : (
          <span>
            <b>{calledOf(owner, was || undefined)}</b>
            <small>{data ? fansOf(data.fans) : ''}</small>
          </span>
        )}
        {shown &&
          (edits ? (
            <button
              type="button"
              className="so-follow"
              disabled={!!why || waits || busy || !online}
              onClick={() => (name === was ? [setEdits(false), setTyped(undefined)] : void show())}
            >
              {busy ? t`Wait` : t`Save`}
            </button>
          ) : (
            <button type="button" className="so-edit" onClick={() => setEdits(true)}>
              <Pencil size={16} />
              {was ? t`Edit` : t`Add a name`}
            </button>
          ))}
      </div>
      {types && (edits || typed || why) && (
        <p className="so-hint" role="status" data-bad={!!(why || wrong) || undefined}>
          {hint}
        </p>
      )}
      {shown && (
        <button
          type="button"
          role="switch"
          aria-checked
          className="so-switch"
          disabled={busy}
          onClick={() => void hide()}
        >
          <span>{t`People can see this page`}</span>
          <i />
        </button>
      )}
      {wrong && shown && !edits && (
        <p className="so-hint" role="alert" data-bad="">
          {wrong}
        </p>
      )}
      {data ? (
        any ? (
          <Month done={data.done} open={data.open} sent={data.sent} at={at} own />
        ) : (
          <Begins {...{ onBoard }} onGo={open} />
        )
      ) : isError || !online ? (
        <None
          title={online ? t`Couldn’t read your trades` : t`No connection`}
          text={t`Nothing is wrong with your money.`}
        >
          <Button quiet onClick={() => void refetch()}>{t`Try again`}</Button>
        </None>
      ) : (
        <>
          <div className="so-month" />
          <Ghosts many={4} label={t`Reading your trades`} />
        </>
      )}
      {data && !shown && (
        <section className="so-sees">
          <div>
            <Eye size={22} />
            <span>
              <b>{t`They’d see`}</b>
              <small>{t`Your address and your trades, as they are here. They can copy them`}</small>
            </span>
          </div>
          <div>
            <EyeOff size={22} />
            <span>
              <b>{t`They’d never see`}</b>
              <small>{t`What you have, who you pay, and who you follow`}</small>
            </span>
          </div>
        </section>
      )}
      {p.pane && foot}
      {data && any && <Trades of={{ ...data, address: owner }} {...{ at, onOpen }} />}
    </Stand>
  )
}

/** Tall as the ones of the last hour that are on their way, so there's something to hang on. */
const BONES = [44, 78, 60, 96, 52, 88, 66, 82, 58, 74]
export const Bones = () => (
  <div className="so-bones" aria-hidden="true">
    {BONES.map((tall, i) => (
      <i
        key={tall}
        className="so-bone"
        data-up={i % 2 === 0 || undefined}
        style={{ left: `${6 + i * 9.8}%`, height: tall, ...(i % 2 ? { top: '52%' } : { bottom: '48%' }) }}
      />
    ))}
    <i className="so-zero" style={{ top: '52%' }} />
  </div>
)
/** Nothing of theirs yet: the line is there, and three ways to hang something on it. */
function Begins({ onBoard, onGo }: { onBoard: () => void; onGo: (to: string) => void }) {
  const ways = [
    [Coins, t`Buy a coin`, t`From $1, and it’s yours`, () => onGo('/explore/coins')],
    [Trend, t`Up or Down`, t`Say where a price goes, from $1`, () => onGo('/explore/rounds')],
    [People, t`Copy somebody’s trade`, t`Pick them by how they really did`, onBoard],
  ] as const
  return (
    <>
      <div className="so-big" data-words="">
        <b>{t`Your trades hang here`}</b>
        <p>{t`Up when it went well, down when it didn’t`}</p>
      </div>
      <Bones />
      {ways.map(([Icon, name, under, go]) => (
        <button key={name} type="button" className="so-coinpage" onClick={go}>
          <i>
            <Icon size={22} />
          </i>
          <span>
            <b>{name}</b>
            <small>{under}</small>
          </span>
          <Onward size={18} />
        </button>
      ))}
    </>
  )
}
