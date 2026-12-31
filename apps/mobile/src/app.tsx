/** The wallet on a phone: the same pages as on the web, drawn by the phone itself. */
import { drawSentences } from '@stillmine/ui'
import * as Splash from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { Suspense, useEffect, useSyncExternalStore } from 'react'
import { BackHandler } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { pages, theRoot } from './browser/window.ts'
import { arrow } from './draw/arrow.ts'
import { Chooser } from './draw/choose.tsx'
import { Edge } from './draw/edge.tsx'
import { Sentence } from './draw/element.tsx'
import { Page } from './draw/page.tsx'
import { Opening } from './opening.tsx'
import { Start } from './start.tsx'

drawSentences(Sentence)
void Splash.preventAutoHideAsync()

/** Where the arrow on this page leads, or else the page before it, if there is one in the app. */
const back = () => {
  if (arrow.now) {
    arrow.now()
    return true
  }
  // Every tab goes back to Home, whatever was open before it. Home is where it ends.
  if (TAB.test(location.pathname)) {
    pages.afresh()
    return true
  }
  if (location.pathname === '/' || !pages.deep) return false
  history.back()
  return true
}
const TAB = /^\/(swap|earn|activity|social(\/(board|following))?)$/

const can = () => !!arrow.now || (location.pathname !== '/' && (pages.deep || TAB.test(location.pathname)))

export function App() {
  const { theme, dir } = useSyncExternalStore(theRoot.watch, theRoot.get)
  useEffect(() => {
    const pressed = BackHandler.addEventListener('hardwareBackPress', back)
    return () => pressed.remove()
  }, [])
  return (
    <SafeAreaProvider>
      {/* For whatever has nothing to say about it. By itself Android writes the clock in white. */}
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      <Page dark={theme === 'dark'} right={dir === 'rtl'}>
        <Edge right={dir === 'rtl'} dark={theme === 'dark'} {...{ can, back }}>
          <Suspense>
            <Start />
          </Suspense>
        </Edge>
        <Chooser />
        <Opening dark={theme === 'dark'} />
      </Page>
    </SafeAreaProvider>
  )
}
