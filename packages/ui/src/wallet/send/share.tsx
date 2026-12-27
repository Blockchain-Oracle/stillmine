/** The receipt as a picture: into whatever they talk with on a phone, and as a file on a computer. */
import { t } from '@lingui/core/macro'
import { useEffect, useState } from 'react'
import { Button } from '../../parts.tsx'
import { recordOf } from '../pieces.tsx'
import type { Drawn } from './picture.ts'

const inHand = () => matchMedia('(pointer: coarse)').matches

export function Share({ of, said }: { of: Drawn; said: string }) {
  const [file, setFile] = useState<File>()
  const [is, setIs] = useState<'busy' | 'saved' | 'failed'>()
  const record = recordOf(of.network, of.hash)
  // Ready before it's asked for: a browser only opens its own menu straight after a press.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each payment
  useEffect(() => {
    let here = true
    const soon = setTimeout(() => {
      void draw()
        .then((f) => here && setFile(f))
        .catch(() => undefined)
    }, 1_200)
    return () => {
      here = false
      clearTimeout(soon)
    }
  }, [of.hash])
  const draw = async () => {
    const { pictureOf } = await import('./picture.ts')
    return new File([await pictureOf(of)], 'stillmine-receipt.png', { type: 'image/png' })
  }
  const press = async () => {
    setIs('busy')
    try {
      const f = file ?? (await draw())
      if (inHand() && navigator.canShare?.({ files: [f] })) {
        await navigator.share({ files: [f], text: `${said}\n${record}` })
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
  return (
    <Button quiet busy={is === 'busy'} onClick={() => void press()}>
      {is === 'saved'
        ? t`Saved`
        : is === 'failed'
          ? t`Couldn’t make it`
          : inHand()
            ? t`Share`
            : t`Save picture`}
    </Button>
  )
}
