/** The wallet on a phone: the same pages as on the web, drawn by the phone itself. */
import { drawSentences } from '@stillmine/ui'
import * as Splash from 'expo-splash-screen'
import { Suspense, useEffect, useSyncExternalStore } from 'react'
import { BackHandler } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { pages, theRoot } from './browser/window.ts'
import { arrow } from './draw/arrow.ts'
import { Chooser } from './draw/choose.tsx'
import { Edge } from './draw/edge.tsx'
import { Sentence } from './draw/element.tsx'
import { Page } from './draw/page.tsx'
import { Start } from './start.tsx'

drawSentences(Sentence)
void Splash.preventAutoHideAsync()

/** Where the arrow on this page leads, or else the page before it, if there is one in the app. */
const back = () => {
  if (arrow.now) {
    arrow.now()
    return true
  }
  if (!pages.deep) return false
  history.back()
  return true
}

export function App() {
  const { theme, dir } = useSyncExternalStore(theRoot.watch, theRoot.get)
  useEffect(() => {
    const pressed = BackHandler.addEventListener('hardwareBackPress', back)
    return () => pressed.remove()
  }, [])
  return (
    <SafeAreaProvider>
      <Page dark={theme === 'dark'} right={dir === 'rtl'}>
        <Edge right={dir === 'rtl'} back={back}>
          <Suspense>
            <Start />
            <Ready />
          </Suspense>
        </Edge>
        <Chooser />
      </Page>
    </SafeAreaProvider>
  )
}
/** The picture the phone shows while the app starts stays until there's something under it. */
function Ready() {
  useEffect(() => void Splash.hideAsync(), [])
  return null
}
