/** Something of theirs as a picture, into whatever they talk with. */
import { t } from '@lingui/core/macro'
import { requireNativeModule } from 'expo'
import { File, Paths } from 'expo-file-system'
import { useState } from 'react'
import { Platform, Share as Sheet } from 'react-native'
import { Button } from '../../../../../../packages/ui/src/parts.tsx'
import { recordOf, TextButton } from '../../../../../../packages/ui/src/wallet/pieces-more.tsx'
import { type Drawn, pictureOf } from '../../../../../../packages/ui/src/wallet/send/picture.ts'

interface Shares {
  share(uri: string, type: string, text: string): Promise<void>
}
export const inHand = () => true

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
  /** What our canvas gives, which is the picture itself as text. */
  draw: () => Promise<unknown>
  /** Another button is the one to press. */
  plain?: boolean
}) {
  const [is, setIs] = useState<'busy' | 'failed'>()
  const press = async () => {
    setIs('busy')
    try {
      const { png } = (await draw()) as { png: string }
      const file = new File(Paths.cache, `${name}.png`)
      file.create({ overwrite: true })
      file.write(Uint8Array.from(atob(png.replace(/\s/g, '')), (c) => c.charCodeAt(0)))
      if (Platform.OS === 'android')
        await requireNativeModule<Shares>('StillmineSave').share(file.contentUri, 'image/png', text)
      else await Sheet.share({ url: file.uri, message: text })
      setIs(undefined)
    } catch {
      setIs('failed')
    }
  }
  const says = is === 'failed' ? t`Couldn’t make it` : plain ? t`Share as a picture` : t`Share`
  const all = { busy: is === 'busy', onClick: () => void press(), children: says }
  return plain ? <TextButton {...all} /> : <Button quiet {...all} />
}

export const ShareReceipt = ({ of, said }: { of: Drawn; said: string }) => (
  <Share
    key={of.hash}
    name="stillmine-receipt"
    text={`${said}\n${recordOf(of.network, of.hash)}`}
    draw={() => pictureOf(of)}
  />
)
