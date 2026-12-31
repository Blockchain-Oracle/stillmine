/**
 * The scanner. What the camera sees fills the screen, the corners close on the code wherever it is, and whoever it
 * belongs to stands between them before anything else happens. Nothing it sees is kept or sent anywhere.
 */
import { t } from '@lingui/core/macro'
import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button } from '../parts.tsx'
import { TextButton } from './pieces-more.tsx'
import { reader, readPicture, type Seen } from './reader.ts'
import { type Scans, useSeen, Viewfinder } from './viewfinder.tsx'

/** Milliseconds between two looks. */
const EVERY = 120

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

export default function Scan(p: Scans) {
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
  const seen = useSeen(p)
  const { found, say } = seen

  useLayoutEffect(() => {
    if (!box.current?.open) box.current?.showModal()
  }, [])

  const take = ({ text, at }: Seen, from?: HTMLVideoElement) =>
    seen.take(text, from && placeOf(at, from, turned))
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
        const one = await read(el).catch(() => undefined)
        if (over) return
        // It stands still under the corners.
        if (one && taking.current(one, el)) return el.pause()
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

  const open = async (picture?: Blob | null) => {
    if (!picture || found) return
    const read = await readPicture(picture).catch(() => undefined)
    if (!read) say(t`There’s no code in that picture.`)
    else taking.current(read)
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
        p.onClose()
      }}
      onPaste={(e) => void open(e.clipboardData.files[0])}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        void open(e.dataTransfer.files[0])
      }}
    >
      {!problem && <video ref={video} playsInline muted aria-label={t`What your camera sees`} />}
      <Viewfinder
        of={p}
        seen={seen}
        onChoose={choose}
        light={lit === undefined ? undefined : { on: lit, turn: () => void light() }}
        instead={
          problem && (
            <>
              <p>
                {problem === 'refused'
                  ? t`Stillmine can’t use the camera. Allow it in your browser, or choose a picture of the code.`
                  : t`There’s no camera here. Choose a picture of the code instead.`}
              </p>
              <Button onClick={choose}>{t`Choose a picture`}</Button>
              <TextButton onClick={p.onClose}>{t`Go back`}</TextButton>
            </>
          )
        }
      />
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
