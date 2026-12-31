/** The dots of a picture. The phone draws it once out of sight, and what it drew is read. */
import { createElement } from 'react'
import { Image as SvgImage, SvgXml } from 'react-native-svg'
import { pictured } from '../../draw/canvas.tsx'
import { dotsOf } from '../../draw/png.ts'

export async function pixelsOf(picture: string, side: number): Promise<ArrayLike<number>> {
  const all = { width: side, height: side }
  const here = /^data:image\/svg\+xml([^,]*),(.*)$/s.exec(picture)
  // One that's written out here says itself what it is, and a phone can't ask about it.
  const kind = here
    ? 'svg'
    : picture.startsWith('data:')
      ? ''
      : (await fetch(picture, { method: 'HEAD' })).headers.get('content-type')
  const drawing = here
    ? /;base64/.test(here[1] ?? '')
      ? atob(here[2] ?? '')
      : decodeURIComponent(here[2] ?? '')
    : kind?.includes('svg') && (await fetch(picture).then((r) => r.text()))
  const png = await pictured(side, side, (_, ready) => {
    if (!drawing) return createElement(SvgImage, { ...all, href: { uri: picture }, onLoad: ready })
    setTimeout(ready)
    return createElement(SvgXml, { ...all, xml: drawing })
  })
  return dotsOf(png)
}
