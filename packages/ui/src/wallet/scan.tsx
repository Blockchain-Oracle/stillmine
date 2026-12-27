/** Reads a square code with the camera, in the sheet it was asked from. Nothing it sees is kept or sent anywhere. */
import { t } from '@lingui/core/macro'
import { useEffect, useRef, useState } from 'react'
import { Button } from '../parts.tsx'
import { Title } from './frame.tsx'

/** Chrome has its own reader, on some systems. */
type Reader = (video: HTMLVideoElement) => Promise<string | undefined>
interface Detector {
  detect(from: HTMLVideoElement): Promise<{ rawValue: string }[]>
}
declare const BarcodeDetector:
  | { new (p: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> }
  | undefined

const EVERY = 150
/** Big enough to read an address, small enough to be quick. */
const WIDE = 640

async function reader(): Promise<Reader> {
  if (
    typeof BarcodeDetector !== 'undefined' &&
    (await BarcodeDetector.getSupportedFormats()).includes('qr_code')
  ) {
    const own = new BarcodeDetector({ formats: ['qr_code'] })
    return async (video) => (await own.detect(video))[0]?.rawValue
  }
  const { default: decode } = await import('qr/decode.js')
  const canvas = document.createElement('canvas')
  const c = canvas.getContext('2d', { willReadFrequently: true })
  return async (video) => {
    if (!c || !video.videoWidth) return undefined
    canvas.width = WIDE
    canvas.height = Math.round((video.videoHeight / video.videoWidth) * WIDE)
    c.drawImage(video, 0, 0, canvas.width, canvas.height)
    try {
      return decode(c.getImageData(0, 0, canvas.width, canvas.height))
    } catch {
      // No code in this picture.
      return undefined
    }
  }
}

export default function Scan({
  code,
  named,
  onFound,
  onClose,
}: {
  /** They're after a site's code, and not somebody's address. */
  code?: boolean
  /** The drawer it's in already says what it is. */
  named?: boolean
  onFound: (text: string) => void
  onClose: () => void
}) {
  const video = useRef<HTMLVideoElement>(null)
  /** They said no to the camera, or there isn't one. */
  const [problem, setProblem] = useState<'refused' | 'none'>()
  const found = useRef(onFound)
  found.current = onFound

  useEffect(() => {
    let over = false
    let stream: MediaStream | undefined
    let timer: ReturnType<typeof setTimeout>
    const start = async () => {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      const el = video.current
      if (over || !el) return stop()
      el.srcObject = stream
      await el.play()
      const read = await reader()
      const look = async () => {
        const text = await read(el).catch(() => undefined)
        if (over) return
        if (text) {
          navigator.vibrate?.(12)
          return found.current(text)
        }
        timer = setTimeout(look, EVERY)
      }
      void look()
    }
    const stop = () => {
      for (const t of stream?.getTracks() ?? []) t.stop()
    }
    start().catch((e: Error) => {
      if (over) return
      setProblem(e.name === 'NotAllowedError' ? 'refused' : 'none')
    })
    return () => {
      over = true
      clearTimeout(timer)
      stop()
    }
  }, [])

  return (
    <>
      {!named && <Title className="sc-title">{t`Scan a code`}</Title>}
      {problem ? (
        <>
          <p className="sc-say" role="alert">
            {problem === 'refused'
              ? code
                ? t`Stillmine can’t use the camera. Allow it in your browser, or paste the code.`
                : t`Stillmine can’t use the camera. Allow it in your browser, or paste the address.`
              : code
                ? t`There’s no camera here. Paste the code instead.`
                : t`There’s no camera here. Paste the address instead.`}
          </p>
          <div className="sc-foot">
            <Button onClick={onClose}>{t`Go back`}</Button>
          </div>
        </>
      ) : (
        <video ref={video} className="sc-camera" playsInline muted aria-label={t`What your camera sees`} />
      )}
    </>
  )
}
