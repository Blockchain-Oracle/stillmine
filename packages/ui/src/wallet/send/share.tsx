/** Something of theirs as a picture: into whatever they talk with on a phone, and as a file on a computer. */
import { t } from '@lingui/core/macro'
import { useEffect, useRef, useState } from 'react'
import { Button } from '../../parts.tsx'
import { recordOf, TextButton } from '../pieces-more.tsx'
import type { Drawn } from './picture.ts'

export const inHand = () => matchMedia('(pointer: coarse)').matches

/** Another picture needs another `key`. */
export function Share({
  name,
  text,
  draw,
  plain,
}: {
  /** The file's. */
  name: string
  /** What goes along with it. */
  text: string
  draw: () => Promise<Blob>
  /** Another button is the one to press. */
  plain?: boolean
}) {
  const [file, setFile] = useState<File>()
  const [is, setIs] = useState<'busy' | 'saved' | 'failed'>()
  const drawing = useRef(draw)
  drawing.current = draw
  const make = async () => new File([await drawing.current()], `${name}.png`, { type: 'image/png' })
  // Ready before it's asked for: a browser only opens its own menu straight after a press.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once
  useEffect(() => {
    let here = true
    const soon = setTimeout(() => {
      void make()
        .then((f) => here && setFile(f))
        .catch(() => undefined)
    }, 1_200)
    return () => {
      here = false
      clearTimeout(soon)
    }
  }, [])
  const press = async () => {
    setIs('busy')
    try {
      const f = file ?? (await make())
      if (inHand() && navigator.canShare?.({ files: [f] })) {
        await navigator.share({ files: [f], text })
        return setIs(undefined)
      }
      const at = URL.createObjectURL(f)
      const a = document.createElement('a')
      Object.assign(a, { href: at, download: f.name })
      a.click()
      setTimeout(() => URL.revokeObjectURL(at), 10_000)
      setIs('saved')
    } catch (e) {
      // Closing the menu isn't a mistake, so it says nothing.
      setIs((e as Error).name === 'AbortError' ? undefined : 'failed')
    }
  }
  const says =
    is === 'saved'
      ? t`Saved`
      : is === 'failed'
        ? t`Couldn’t make it`
        : !inHand()
          ? t`Save picture`
          : plain
            ? t`Share as a picture`
            : t`Share`
  return plain ? (
    <TextButton busy={is === 'busy'} onClick={() => void press()}>
      {says}
    </TextButton>
  ) : (
    <Button quiet busy={is === 'busy'} onClick={() => void press()}>
      {says}
    </Button>
  )
}

export const ShareReceipt = ({ of, said }: { of: Drawn; said: string }) => (
  <Share
    key={of.hash}
    name="stillmine-receipt"
    text={`${said}\n${recordOf(of.network, of.hash)}`}
    draw={async () => (await import('./picture.ts')).pictureOf(of)}
  />
)
