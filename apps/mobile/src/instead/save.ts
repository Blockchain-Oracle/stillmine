/** Puts a file where they choose: the iPhone's own sheet has "Save to Files", and Android has a page for just that. */
import { requireNativeModule } from 'expo'
import { File, Paths } from 'expo-file-system'
import { Platform, Share } from 'react-native'

interface Saves {
  /** False when they went back without saving. */
  save(name: string, type: string, text: string): Promise<boolean>
}
export async function saveFile(name: string, text: string, type: string): Promise<boolean> {
  if (Platform.OS === 'android') return requireNativeModule<Saves>('StillmineSave').save(name, type, text)
  const file = new File(Paths.cache, name)
  file.create({ overwrite: true })
  file.write(text)
  try {
    const { action } = await Share.share({ url: file.uri })
    return action !== Share.dismissedAction
  } finally {
    // It can hold a year of somebody's payments, so no copy of it stays behind.
    file.delete()
  }
}
