/** The drawers of Safety: one key, cutting off, a lost device, renewals, the old key, and a change on its way. */
import { t } from '@lingui/core/macro'
import { TIME } from '@stillmine/core/config'
import { locale } from '@stillmine/core/say'
import type { Fresh } from '@stillmine/core/wallet'
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react'
import { useAround } from '../../data.tsx'
import { Scissors } from '../../icons/bold-safe.tsx'
import { FaceId, Key, LinkExternal } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { saveFile } from '../../save.ts'
import { useAroundWallet, useHealth, useHome, useNow, useSaved, useWallet } from '../bindings.tsx'
import { useOpen, useWhileHere } from '../frame.tsx'
import { useTurnOff } from '../need.tsx'
import { usePasskey } from '../outside.tsx'
import { addressOf, offline, SeeRest, Slow, TextButton } from '../pieces-more.tsx'
import { Foot } from '../swap/deal.tsx'
import { useWhole } from '../whole.ts'
import { Adding } from './add.tsx'
import { ChangeOn } from './change.tsx'
import type { Guarding } from './drawer.tsx'
import { changed, type Listed, listed, namesOf, others, useKeys } from './keys.ts'
import { on } from './says.ts'
import { List, Stays } from './stays.tsx'
import { type Is, Mark, markOf, OneStrand } from './strands.tsx'
import './safety.css'

export interface Way {
  /** To another part of it, in the place of this one. */
  to: (path: string, more?: object) => void
  onClose: () => void
  /** While it's held, it can't be waved away. */
  hold: (held: boolean) => void
}
export default function Inside({ of, ...way }: Way & { of: Guarding }) {
  switch (of.is) {
    case 'key':
      return <OneKey {...way} its={of.key} />
    case 'cut':
      return <Cutting {...way} one={of.key} />
    case 'rest':
      return <Cutting {...way} />
    case 'old':
      return <TheOld />
    case 'add':
      return <Adding {...way} />
    case 'lost':
      return <Lost {...way} />
    case 'shared':
      return <Shared {...way} />
    case 'renewals':
      return <Renewals {...way} />
    case 'change':
      return <ChangeOn />
  }
}

export const useHold = (hold: Way['hold'], held: boolean) =>
  useEffect(() => {
    hold(held)
    return () => hold(false)
  }, [hold, held])

const Drawn = ({ is, k }: { is: Is; k?: Listed | undefined }) => {
  const { owner, name } = useSaved()
  const Of = k ? markOf(k) : Scissors
  return (
    <OneStrand {...{ is, owner, name }}>
      <Of size={30} />
    </OneStrand>
  )
}
export const Says = ({ big, children }: { big: string; children?: ReactNode }) => (
  <p className="go-says">
    <b>{big}</b>
    <span>{children}</span>
  </p>
)

/** Whichever of them was pressed. It can be gone by the time this opens: another device can cut it off too. */
function OneKey({ its, to, onClose }: Way & { its: string }) {
  const { all, isError, again } = useKeys()
  const { site } = useAroundWallet()
  const { key, keys } = useSaved()
  const open = useOpen()
  const { online } = useAround()
  const k = all?.find((x) => x.key === its)
  const gone = !!all && !k
  useEffect(() => {
    if (gone) onClose()
  }, [gone, onClose])
  if (!k)
    return (
      <div className="ck ck-waits">
        {isError && online && (
          <Foot wrong={t`Couldn’t reach Stellar.`}>
            <Button onClick={again}>{t`Try again`}</Button>
          </Foot>
        )}
      </div>
    )
  const cut = () => to(`/protection/key/${encodeURIComponent(its)}/cut`)
  return (
    <div className="ck">
      <Drawn is="on" {...{ k }} />
      <Says big={k.name}>
        {k.is === 'here'
          ? t`Any device that shares its passkey opens this wallet too.`
          : k.is === 'words'
            ? site
              ? t`${k.note}. You type them only in our browser extension, never on a website.`
              : t`${k.note}. They open this wallet if every device is gone.`
            : k.is === 'other'
              ? t`This device doesn’t know it. It could be your backup words, or a device you added elsewhere.`
              : `${k.note}.`}
      </Says>
      <Foot>
        {k.is === 'here' ? (
          <Button quiet onClick={() => to('/protection/lost/shared')}>{t`One of them is lost`}</Button>
        ) : k.is === 'words' ? (
          <Button quiet onClick={() => open('/protection/words')}>
            {keys?.[k.key]?.copy?.to === key ? t`Show my words` : t`Make new ones`}
          </Button>
        ) : (
          <Button quiet disabled={!online} onClick={cut}>
            <Scissors size={20} /> {t`Cut it off`}
          </Button>
        )}
      </Foot>
    </div>
  )
}

/** Every Stellar address starts with one. */
function TheOld() {
  const { network, owner, name } = useSaved()
  const { data: home } = useHome()
  const turnOff = useTurnOff()
  const is = home?.oldKey
  return (
    <div className="ck">
      <OneStrand is={is ? 'open' : 'off'} {...{ owner, name }}>
        <Key size={30} />
      </OneStrand>
      <Says big={is ? t`The old key still works` : t`The old key is off`}>
        {is
          ? t`Every Stellar address starts with a normal key. Until yours is off, this wallet isn’t quantum-safe.`
          : t`Every Stellar address starts with a normal key. Yours opens nothing anymore, and Stellar’s public record shows it.`}
      </Says>
      <Foot>
        {is ? (
          <Button onClick={turnOff}>{t`Turn it off`}</Button>
        ) : (
          <a className="sf-out" href={addressOf(network, owner)} target="_blank" rel="noreferrer">
            {t`See for yourself`} <LinkExternal size={18} />
          </a>
        )}
      </Foot>
    </div>
  )
}

/**
 * While it's open for the change, whoever still holds a key can get in the way. So their money can go first.
 * `one`: the key they pressed. Without it, everything goes but this device and their words.
 */
function Cutting({ one, onClose, hold }: Way & { one?: string }) {
  const { wallet } = useAroundWallet()
  const { all, sure, isError, again, changed } = useKeys()
  const { busy, problem, ask, say: tell } = usePasskey()
  const here = useWhileHere()
  const [too, setToo] = useState<string[]>([])
  useHold(hold, !!busy)
  const lost = !!all && (one ? !all.some((k) => k.key === one) : !others(all).length)
  useEffect(() => {
    if (lost) onClose()
  }, [lost, onClose])
  if (!all || lost) return <div className="ck ck-waits">{isError && <Again {...{ again }} />}</div>
  const gone = one ? all.filter((k) => k.key === one || too.includes(k.key)) : others(all)
  const stay = all.filter((k) => !gone.includes(k))
  const [first, ...more] = gone
  const [title, says] = asking(all, gone, !one)
  const cut = () =>
    ask('change', async () => {
      // When everything goes, a new one goes too. Asking again each time would let a thief hold them up.
      const no = one && (await changed())
      if (no) return tell(no)
      await wallet.change(
        {
          kind: 'remove',
          keys: gone.map((k) => k.key),
          keep: stay.map((k) => k.key),
          ...(!one && { rest: true }),
          ...(!more.length && first?.is === 'old' && { was: 'passkey' }),
        },
        here(),
      )
    })
  return (
    <div className="ck">
      <Drawn is="on" k={more.length ? undefined : first} />
      <Says big={title}>{says}</Says>
      <Stays list={stay} onCut={(k) => setToo((was) => [...was, k])} />
      <Cut
        {...{ isError, again, problem, cut }}
        ready={sure}
        busy={!!busy}
        parts={namesOf(stay)}
        does={more.length ? t`Cut them off` : t`Cut it off`}
      />
    </div>
  )
}
const Again = ({ again }: { again: () => void }) => (
  <Foot wrong={t`Couldn’t reach Stellar.`}>
    <Button onClick={again}>{t`Try again`}</Button>
  </Foot>
)

/** What cutting these off means, in one question and one line. `rest`: everything but this device and the words. */
function asking(all: Listed[], gone: Listed[], rest: boolean): [string, string] {
  const [first, ...more] = gone
  const odd = gone.some((k) => k.is === 'other')
  const words = all.some((k) => k.is === 'words')
  // One that nobody named can be newer words, also when this device knows some.
  if (rest)
    return [
      t`Keep only this passkey?`,
      odd
        ? t`Everything else stops, maybe your backup words too. If someone can unlock a device, send your money first.`
        : words
          ? t`Your backup words stay too. If someone can unlock a device, it can show them: send your money first, and make new words after.`
          : t`Everything else stops. If someone can unlock a device, send your money first.`,
    ]
  if (more.length)
    return [
      more.length > 1 ? t`Cut off these ${gone.length}?` : t`Cut off both?`,
      t`If someone can unlock one, send your money first.`,
    ]
  if (odd)
    return [
      t`Cut off this key?`,
      t`It could be your backup words. If someone else has it, send your money first.`,
    ]
  return [
    first?.is === 'old'
      ? t`Cut off the old passkey?`
      : first?.kind
        ? t`Cut off ${first.name}?`
        : t`Cut off that device?`,
    // Words made on a device can be seen again on it.
    words
      ? t`If someone can unlock it, it can show your backup words too. Send your money first, and make new words after.`
      : t`If someone can unlock it, send your money first.`,
  ]
}

/** The button comes once all of what stays was in sight, and works once that was read from Stellar. */
function Cut({
  ready,
  busy,
  isError,
  again,
  problem,
  parts,
  does,
  cut,
}: {
  ready: boolean
  busy: boolean
  isError: boolean
  again: () => void
  problem?: string | undefined
  /** What stays, so a new one has to be in sight too. */
  parts: string
  does: string
  cut: () => void
}) {
  const { online } = useAround()
  const open = useOpen()
  const { end, seen, down } = useWhole(parts)
  return (
    <>
      <span ref={end} />
      <Foot wrong={online ? (problem ?? (isError && t`Couldn’t reach Stellar.`)) : offline()}>
        {isError && online ? (
          <Button onClick={again}>{t`Try again`}</Button>
        ) : ready && !seen ? (
          <SeeRest onClick={down} />
        ) : (
          <Button busy={busy || (online && !ready)} disabled={!online || !ready} onClick={cut}>
            {!busy && ready && <FaceId size={22} />} {does}
          </Button>
        )}
        <TextButton disabled={busy} onClick={() => open('/send')}>{t`Send money first`}</TextButton>
      </Foot>
    </>
  )
}

/** Which one it was decides what to do, so that comes first. */
function Lost(way: Way) {
  const { to } = way
  const { online } = useAround()
  const { all, isError, again } = useKeys()
  const list = all && others(all)
  // This wallet has one passkey, so whatever was lost shares it.
  const only = !!list && !list.length
  useEffect(() => {
    if (only) to('/protection/lost/shared', { only: true })
  })
  if (only) return <div className="ck ck-waits" />
  return (
    <div className="ck">
      <p className="ck-says">{t`Which one? It stops opening this wallet, and your money stays.`}</p>
      <List
        list={list}
        onPress={(k) => to(`/protection/key/${encodeURIComponent(k.key)}/cut`, { lost: true })}
      />
      {list && (
        <button type="button" className="sf-row" onClick={() => to('/protection/lost/shared')}>
          <Mark is="on">
            <FaceId size={22} />
          </Mark>
          <span className="pk-what">
            <b>{t`It isn’t here`}</b>
            <small>{t`It shares this device’s passkey`}</small>
          </span>
        </button>
      )}
      <Foot wrong={online ? isError && t`Couldn’t reach Stellar.` : offline()}>
        {isError && online && <Button onClick={again}>{t`Try again`}</Button>}
        {list && list.length > 1 && (
          <TextButton onClick={() => to('/protection/lost/rest')}>{t`Keep only this passkey`}</TextButton>
        )}
      </Foot>
    </div>
  )
}

/**
 * Apple and Google copy one passkey to all of someone's devices, so cutting off the lost one would cut off this one
 * too. This device moves to a passkey of its own first.
 */
function Shared({ hold }: Way) {
  const { wallet } = useAroundWallet()
  const saved = useSaved()
  const { online } = useAround()
  const { busy, problem, ask, say } = usePasskey()
  const here = useWhileHere()
  const [fresh, setFresh] = useState<Fresh>()
  const [moved, setMoved] = useState(false)
  const { data, isError, isFetching, refetch } = useHealth(moved)
  /** Keys nobody knows. Whoever has the lost device may have added one of their own. */
  const [too, setToo] = useState<string[]>([])
  const before = useRef(saved.key)
  useHold(hold, !!busy)
  // Read after the move, so the new passkey is in it.
  const seen = moved && data?.keys.includes(saved.key) ? listed(data, saved) : undefined
  const gone = [before.current, ...too]
  const stay = seen?.filter((k) => !gone.includes(k.key))
  // Stellar's list can be a few blocks behind the passkey that was just added, so it's looked at until it shows.
  const behind = moved && !stay && !isFetching && !isError
  useEffect(() => {
    if (!behind) return
    const id = setTimeout(() => void refetch(), TIME.block)
    return () => clearTimeout(id)
  }, [behind, refetch])
  const old: Listed = { key: before.current, name: '', note: '', is: 'old' }

  if (moved)
    return (
      <div className="ck">
        <Drawn is="on" k={old} />
        <Says big={t`Now cut off the old one`}>
          {t`If someone can unlock the lost device, send your money first.`}
        </Says>
        <Stays list={stay} onCut={(k) => setToo((all) => [...all, k])} />
        <Cut
          isError={isError}
          again={() => void refetch()}
          ready={!!stay && !isError}
          busy={!!busy}
          problem={problem}
          parts={namesOf(stay)}
          does={too.length ? t`Cut them off` : t`Cut it off`}
          cut={() =>
            ask('change', async () => {
              const no = await changed(refetch, data)
              if (no) return say(no)
              await wallet.change(
                {
                  kind: 'remove',
                  keys: gone,
                  keep: stay?.map((k) => k.key) ?? [],
                  ...(!too.length && { was: 'passkey' }),
                },
                here(),
              )
            })
          }
        />
      </div>
    )
  return (
    <div className="ck">
      <Drawn is={fresh ? 'on' : 'none'} k={{ ...old, is: 'here' }} />
      <Says big={fresh ? t`Check your new passkey` : t`A new passkey first`}>
        {fresh
          ? t`First the new passkey, then the one you use now.`
          : t`The lost device shares this one’s passkey. Then you cut the old one off.`}
      </Says>
      <Slow busy={busy === 'change'}>{t`Keep this open.`}</Slow>
      <Foot wrong={online ? problem : offline()}>
        <Button
          busy={!!busy}
          disabled={!online}
          onClick={() =>
            fresh
              ? ask('change', async () => {
                  await wallet.replace(fresh, here())
                  setMoved(true)
                })
              : ask('new-key', async () => setFresh(await wallet.makeKey(saved.owner)))
          }
        >
          {!busy && <FaceId size={22} />} {fresh ? t`Check both` : t`Make a new passkey`}
        </Button>
      </Foot>
    </div>
  )
}

/** The months it's good for, each one filled as far as it goes. Half a year always stands there, so little of it looks little. */
function Months({ from, until }: { from: number; until: number }) {
  const [first, last] = [new Date(from), new Date(until)]
  const many = (last.getFullYear() - first.getFullYear()) * 12 + last.getMonth() - first.getMonth() + 1
  const start = (i: number) => new Date(first.getFullYear(), first.getMonth() + i, 1)
  const name = new Intl.DateTimeFormat(locale(), { month: 'short' })
  return (
    <ol className="sf-months" aria-hidden="true">
      {Array.from({ length: Math.min(Math.max(many, 6), 12) }, (_, i) => {
        const [at, next] = [start(i), start(i + 1)]
        const part = (x: number) => Math.min(1, Math.max(0, (x - +at) / (+next - +at)))
        return (
          <li key={+at} style={{ '--a': part(from), '--b': part(until) } as CSSProperties}>
            <i />
            {name.format(at)}
          </li>
        )
      })}
    </ol>
  )
}

/** Stellar forgets what isn't renewed, every few months. We do it, and they can too. */
function Renewals({ hold }: Way) {
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const { data: h } = useHealth()
  const { change } = useWallet()
  const { busy, problem, ask, say } = usePasskey()
  const here = useWhileHere()
  const [copy, setCopy] = useState<'making' | 'saved'>()
  const now = useNow()
  useHold(hold, !!busy)
  const soon = h?.ends !== undefined && h.ends - now < TIME.renews
  /** Renewals are already signed, so a copy of them works without us. */
  const keep = async () => {
    setCopy('making')
    say(undefined)
    try {
      const kept = await saveFile('stillmine-renewals.json', await wallet.renewals(), 'application/json')
      setCopy(kept ? 'saved' : undefined)
    } catch {
      setCopy(undefined)
      say(t`Couldn’t get them right now. Try again.`)
    }
  }
  return (
    <div className="ck">
      {h?.ends && <Months until={h.ends} from={now} />}
      <Says big={h?.ends ? t`Good until ${on(h.ends)}` : t`It renews itself`}>
        {soon
          ? t`Sending stops that day. Our own renewal didn’t get through.`
          : t`Stellar asks for this every few months. We renew it long before, for free.`}
      </Says>
      {copy === 'saved' && (
        <p className="ck-says" role="status">
          {t`Copy saved. Save a new one after any change.`}
        </p>
      )}
      <Foot wrong={online ? problem : offline()}>
        <Button
          quiet={!soon}
          busy={!!busy}
          disabled={!online || !!change}
          onClick={() => ask('change', () => wallet.change({ kind: 'renew' }, here()))}
        >
          {!busy && <FaceId size={22} />} {t`Renew now`}
        </Button>
        {copy !== 'saved' && (
          <TextButton disabled={!online || !!busy || copy === 'making'} onClick={keep}>
            {t`Save a copy, in case we’re gone`}
          </TextButton>
        )}
      </Foot>
    </div>
  )
}
