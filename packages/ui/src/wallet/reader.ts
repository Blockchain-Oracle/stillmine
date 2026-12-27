/** Finds a code in what a camera sees, or in a picture. All of it happens on this device. */

export interface Seen {
  text: string
  /** Its corners, in the pixels of what it was read from. */
  at: readonly { x: number; y: number }[]
}
type From = HTMLVideoElement | ImageBitmap

/** Chrome has its own reader, on some systems. */
interface Detector {
  detect(from: From): Promise<{ rawValue: string; cornerPoints: { x: number; y: number }[] }[]>
}
declare const BarcodeDetector:
  | { new (p: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> }
  | undefined

/** Pixels across. A long code needs about as many as this, and a phone still reads it in a moment. */
const ACROSS = 960
/** Milliseconds it may look at one picture. */
const LONGEST = 60

async function itsOwn() {
  if (typeof BarcodeDetector === 'undefined') return undefined
  if (!(await BarcodeDetector.getSupportedFormats()).includes('qr_code')) return undefined
  const own = new BarcodeDetector({ formats: ['qr_code'] })
  return async (from: From): Promise<Seen | undefined> => {
    const [one] = await own.detect(from)
    return one?.rawValue ? { text: one.rawValue, at: one.cornerPoints } : undefined
  }
}

async function ours() {
  const { default: decode } = await import('qr/decode.js')
  const canvas = document.createElement('canvas')
  const c = canvas.getContext('2d', { willReadFrequently: true })
  return (from: From, middle: boolean): Seen | undefined => {
    const [w, h] = 'videoWidth' in from ? [from.videoWidth, from.videoHeight] : [from.width, from.height]
    if (!c || !w || !h) return undefined
    // The frame on the screen is in the middle. Only that much of it, and every square of the code has more pixels.
    const [wide, high] = middle ? [Math.min(w, h), Math.min(w, h)] : [w, h]
    const [x, y] = [(w - wide) / 2, (h - high) / 2]
    const by = Math.min(1, ACROSS / Math.max(wide, high))
    canvas.width = Math.round(wide * by)
    canvas.height = Math.round(high * by)
    c.drawImage(from, x, y, wide, high, 0, 0, canvas.width, canvas.height)
    let at: Seen['at'] = []
    try {
      const text = decode(c.getImageData(0, 0, canvas.width, canvas.height), {
        timeLimit: LONGEST,
        pointsOnDetect: (points) => {
          at = points.bounds.map((p) => ({ x: x + p.x / by, y: y + p.y / by }))
        },
      })
      return { text, at }
    } catch {
      // No code in this one.
      return undefined
    }
  }
}

/** Looks once each time it's called: at the middle, then at all of it. */
export async function reader(): Promise<(video: HTMLVideoElement) => Promise<Seen | undefined>> {
  const own = await itsOwn()
  if (own) return own
  const read = await ours()
  let middle = false
  return async (video) => {
    middle = !middle
    return read(video, middle)
  }
}

/** A photo of a code, or a picture somebody sent. */
export async function readPicture(file: Blob): Promise<Seen | undefined> {
  const picture = await createImageBitmap(file)
  try {
    const own = await itsOwn()
    const seen = await own?.(picture).catch(() => undefined)
    if (seen) return seen
    const read = await ours()
    return read(picture, false) ?? read(picture, true)
  } finally {
    picture.close()
  }
}
