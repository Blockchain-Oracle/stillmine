/** Two phones held together, by the phone itself. What each kind of phone can do is in `modules/tap`. */
import type { Touch, Touched } from '@stillmine/ui/wallet'
import { requireOptionalNativeModule } from 'expo'
import { Linking, Platform } from 'react-native'

interface Taps {
  can(): { gives: boolean; takes: boolean; tags: boolean; on: boolean }
  start(gives: string | null, ink: number, asked: boolean): void
  stop(done: boolean): void
  /** iPhone only. Two Android phones have said who's who before they touch. */
  give?(link: string): void
  wants?(): void
  /** iPhone only. */
  read(says: string): void
  /** Android only: where NFC is switched on. */
  settings(): void
  addListener(name: 'onTap', told: (what: Touched) => void): { remove(): void }
}
const taps = requireOptionalNativeModule<Taps>('StillmineTap')

export const phoneTouch: Touch | undefined = taps
  ? {
      can() {
        const { gives, takes, tags, on } = taps.can()
        return gives || takes || tags
          ? {
              ...{ by: Platform.OS === 'ios' ? 'tops' : 'backs', gives, tags, on },
              // Every iPhone this app runs on has it. An iPad doesn't. Android has said so itself: it's how they meet.
              nfc: Platform.OS !== 'ios' || !Platform.isPad,
            }
          : undefined
      },
      start({ gives, ink, asked }, tell) {
        const told = taps.addListener('onTap', tell)
        taps.start(gives ?? null, ink, asked)
        return {
          end(done) {
            told.remove()
            taps.stop(done)
          },
          give: (link) => taps.give?.(link),
          wants: () => taps.wants?.(),
        }
      },
      read: (says) => taps.read(says),
      settings: (app) => (app || Platform.OS === 'ios' ? void Linking.openSettings() : taps.settings()),
    }
  : undefined
