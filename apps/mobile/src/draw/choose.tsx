/** The phone's own list to pick from. */
import { t } from '@lingui/core/macro'
import { useSyncExternalStore } from 'react'
// biome-ignore lint/correctness/useReactNativePlatformComponents: only asked for on an iPhone, further down
import { ActionSheetIOS, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native'
import { lettersOf } from './node.tsx'
import { useHere } from './page.tsx'

interface One {
  id: string
  name: string
}
interface Asked {
  name: string
  all: One[]
  now: string
  done: (id?: string) => void
}
let asked: Asked | undefined
const watching = new Set<() => void>()
const set = (a: Asked | undefined) => {
  asked = a
  for (const f of watching) f()
}

/** `done` hears what was picked, or nothing. */
export function choose(name: string, all: One[], now: string, done: (id?: string) => void) {
  if (Platform.OS !== 'ios') return set({ name, all, now, done })
  const options = [...all.map((o) => (o.id === now ? `✓ ${o.name}` : o.name)), t`Close`]
  ActionSheetIOS.showActionSheetWithOptions({ title: name, options, cancelButtonIndex: all.length }, (i) =>
    done(all[i]?.id),
  )
}

/** Android has no list of its own that an app can open, so it's drawn here, over everything. */
export function Chooser() {
  const a = useSyncExternalStore(
    (f) => {
      watching.add(f)
      return () => watching.delete(f)
    },
    () => asked,
  )
  const { letters, box, vars } = useHere().node.drawn
  if (!a) return null
  const end = (id?: string) => {
    set(undefined)
    a.done(id)
  }
  return (
    <Modal transparent animationType="fade" statusBarTranslucent onRequestClose={() => end()}>
      <Pressable
        accessible={false}
        onPress={() => end()}
        style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,.45)' }}
      >
        <View
          style={{
            maxHeight: '80%',
            borderRadius: 28,
            overflow: 'hidden',
            backgroundColor: box.backgroundColor as string,
          }}
        >
          <ScrollView contentContainerStyle={{ paddingVertical: 12 }}>
            {a.all.map((o) => (
              <Pressable
                key={o.id}
                role="radio"
                aria-checked={o.id === a.now}
                onPress={() => end(o.id)}
                style={({ pressed }) => ({
                  ...{ minHeight: 52, justifyContent: 'center', paddingHorizontal: 24 },
                  backgroundColor: pressed ? vars['--color-fill'] : 'transparent',
                })}
              >
                <Text style={lettersOf({ ...letters, weight: o.id === a.now ? 600 : 500 })}>{o.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Pressable>
    </Modal>
  )
}
