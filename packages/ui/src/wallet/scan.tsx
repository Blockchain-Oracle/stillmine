/**
 * The scanner. What the camera sees fills the screen, the corners close on the code wherever it is, and whoever it
 * belongs to stands between them before anything else happens. Nothing it sees is kept or sent anywhere.
 */
import { t } from '@lingui/core/macro'
import { meant } from '@stillmine/core/people/typed'
import { ltr } from '@stillmine/core/say'
import { brokenCode, siteCode } from '@stillmine/core/sites/code'
import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Close, Picture, Torch } from '../icons/bold-more.tsx'
import { Globe, Link } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useCalled } from './bindings.tsx'
import { Face } from './face.tsx'
import { codeOf, TextButton } from './pieces.tsx'
import { reader, readPicture, type Seen } from './reader.ts'
import './scan.css'

const EVERY = 120
/** Long enough to read whose it is, and no longer. */
const SHOWN = 800
/** What it says about a code that's of no use, before it can say so again. */
const SAID = 3_000

/** Whose it is, or what it does. */
interface Whose {
  of?: string
  name: string
  more?: string | undefined
  mark?: ReactNode
}
/** Nothing: it isn't for a wallet, or not for this page. */
function useWhose(code?: boolean, sites?: boolean) {
  const called = useCalled()
  return (text: string): Whose | undefined => {
    if (siteCode(text) || (code && brokenCode(text)))
      return code || sites ? { name: t`A site`, mark: <Globe size={44} /> } : undefined
    if (code) return undefined
    const is = meant(text)
    if (is.is === 'address') return { of: is.to, name: called(is.to) }
    if (is.is === 'star') return { name: is.name, mark: <Link size={44} /> }
    if (is.is === 'other') return { name: t`An address on another network`, mark: <Globe size={44} /> }
    if (is.is !== 'link') return undefined
    const { link } = is
    if (link.kind !== 'ask') return { name: t`Money sent by link`, mark: <Link size={44} /> }
    const { to, amount, coin } = link.ask
    return {
      ...{ of: to, name: called(to) },
      more: amount && t`Asks for ${ltr(`${amount}\u00a0${codeOf(coin)}`)}`,
    }
  }
}

/** Where a code is on the screen, when the camera's picture fills it and its edges are cut. */
function placeOf(at: Seen['at'], video: HTMLVideoElement, turned: boolean): CSSProperties | undefined {
  const { videoWidth: w, videoHeight: h, clientWidth: wide, clientHeight: high } = video
  if (at.length < 3 || !w || !h) return undefined
  const by = Math.max(wide / w, high / h)
  const xs = at.map((p) => p.x * by + (wide - w * by) / 2)
  const ys = at.map((p) => p.y * by + (high - h * by) / 2)
  const [left, right, up, down] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const side = Math.max(right - left, down - up) * 1.16
  const x = (left + right) / 2
  return {
    '--x': `${turned ? wide - x : x}px`,
    '--y': `${(up + down) / 2}px`,
    '--side': `${side}px`,
  } as CSSProperties
}

export default function Scan({
  code,
  sites,
  onFound,
  onClose,
  onMine,
}: {
  /** They're after a site's code, and not somebody's address. */
  code?: boolean
  /** A site's code is welcome here too. */
  sites?: boolean
  onFound: (text: string) => void
  onClose: () => void
  /** Their own code, for whoever is scanning them. */
  onMine?: () => void
}) {
  const box = useRef<HTMLDialogElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const track = useRef<MediaStreamTrack>(undefined)
  /** They said no to the camera, or there isn't one. */
  const [problem, setProblem] = useState<'refused' | 'none'>()
  const [sees, setSees] = useState(false)
  /** It looks back at them, so it's shown the way a mirror would. */
  const [turned, setTurned] = useState(false)
  const [lit, setLit] = useState<boolean>()
  const [found, setFound] = useState<{ text: string; whose: Whose; at?: CSSProperties | undefined }>()
  const [says, setSays] = useState('')
  const whose = useWhose(code, sites)

  useLayoutEffect(() => {
    if (!box.current?.open) box.current?.showModal()
  }, [])

  /** The last one that was no use, so it isn't said again while it's still in sight. */
  const last = useRef({ text: '', at: 0 })
  const take = (seen: Seen, from?: HTMLVideoElement): boolean => {
    const is = whose(seen.text)
    if (is) {
      navigator.vibrate?.(12)
      setSays('')
      setFound({ text: seen.text, whose: is, at: from && placeOf(seen.at, from, turned) })
      return true
    }
    const now = Date.now()
    if (seen.text !== last.current.text || now - last.current.at > SAID)
      setSays(code ? t`This isn’t a site’s code.` : t`This code isn’t for a wallet.`)
    last.current = { text: seen.text, at: now }
    return false
  }
  const taking = useRef(take)
  taking.current = take

  useEffect(() => {
    let over = false
    let stream: MediaStream | undefined
    let timer: ReturnType<typeof setTimeout>
    const start = async () => {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
      })
      const el = video.current
      if (over || !el) return stop()
      el.srcObject = stream
      await el.play()
      const [one] = stream.getVideoTracks()
      track.current = one
      const { facingMode } = one?.getSettings() ?? {}
      // A computer's camera doesn't say which way it looks.
      setTurned(facingMode ? facingMode === 'user' : matchMedia('(pointer: fine)').matches)
      setSees(true)
      const can = one?.getCapabilities?.() as { torch?: boolean } | undefined
      if (can?.torch) setLit(false)
      const read = await reader()
      const look = async () => {
        const seen = await read(el).catch(() => undefined)
        if (over) return
        // It stands still under the corners.
        if (seen && taking.current(seen, el)) return el.pause()
        timer = setTimeout(look, EVERY)
      }
      void look()
    }
    const stop = () => {
      for (const t of stream?.getTracks() ?? []) t.stop()
    }
    start().catch((e: Error) => {
      if (!over) setProblem(e.name === 'NotAllowedError' ? 'refused' : 'none')
    })
    return () => {
      over = true
      clearTimeout(timer)
      stop()
    }
  }, [])

  const done = useRef(onFound)
  done.current = onFound
  useEffect(() => {
    if (!found) return
    const id = setTimeout(() => done.current(found.text), SHOWN)
    return () => clearTimeout(id)
  }, [found])
  useEffect(() => {
    if (!says) return
    const id = setTimeout(() => setSays(''), SAID)
    return () => clearTimeout(id)
  }, [says])

  const open = async (picture?: Blob | null) => {
    if (!picture || found) return
    const seen = await readPicture(picture).catch(() => undefined)
    if (!seen) setSays(t`There’s no code in that picture.`)
    else taking.current(seen)
  }
  const light = async () => {
    try {
      await track.current?.applyConstraints({ advanced: [{ torch: !lit } as MediaTrackConstraintSet] })
      setLit(!lit)
    } catch {
      setLit(undefined)
    }
  }
  const choose = () => file.current?.click()
  const who = found?.whose
  return (
    <dialog
      ref={box}
      className="cm"
      aria-label={t`Scan a code`}
      data-sees={sees || undefined}
      data-found={!!found || undefined}
      data-turned={turned || undefined}
      style={found?.at}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onPaste={(e) => void open(e.clipboardData.files[0])}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        void open(e.dataTransfer.files[0])
      }}
    >
      {!problem && <video ref={video} playsInline muted aria-label={t`What your camera sees`} />}
      <header>
        <button type="button" aria-label={t`Close`} onClick={onClose}>
          <Close size={20} />
        </button>
        <h2>{t`Scan a code`}</h2>
      </header>
      {problem && !found ? (
        <div className="cm-none" role="alert">
          <p>
            {problem === 'refused'
              ? t`Stillmine can’t use the camera. Allow it in your browser, or choose a picture of the code.`
              : t`There’s no camera here. Choose a picture of the code instead.`}
          </p>
          <Button onClick={choose}>{t`Choose a picture`}</Button>
          <TextButton onClick={onClose}>{t`Go back`}</TextButton>
        </div>
      ) : (
        <div className="cm-frame">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <path d="M2 24V14A12 12 0 0 1 14 2H24M76 2H86A12 12 0 0 1 98 14V24M98 76V86A12 12 0 0 1 86 98H76M24 98H14A12 12 0 0 1 2 86V76" />
          </svg>
          {who && (
            <span className="cm-face">
              {who.of ? (
                <Face of={who.of} name={/^[A-Z2-7]{4}…/.test(who.name) ? undefined : who.name} size={92} />
              ) : (
                who.mark
              )}
            </span>
          )}
        </div>
      )}
      <div className="cm-says" role="status" data-wrong={!!says || undefined}>
        {who ? (
          <>
            <b>{who.name}</b>
            {who.more}
          </>
        ) : (
          says ||
          (!problem &&
            (code
              ? t`Point it at the code on the site.`
              : sites
                ? t`An address, a request for money, or a site’s code`
                : t`Point it at somebody’s code.`))
        )}
      </div>
      <footer>
        {!problem && (
          <button type="button" aria-label={t`Choose a picture`} onClick={choose}>
            <Picture size={24} />
          </button>
        )}
        {onMine && (
          <button type="button" className="cm-mine" onClick={onMine}>
            {t`My code`}
          </button>
        )}
        {lit !== undefined && (
          <button type="button" aria-label={t`Light`} aria-pressed={lit} onClick={() => void light()}>
            <Torch size={24} />
          </button>
        )}
      </footer>
      <input
        ref={file}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          void open(e.target.files?.[0])
          e.target.value = ''
        }}
      />
    </dialog>
  )
}
