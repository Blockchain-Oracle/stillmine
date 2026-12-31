import './setup.ts'
import { followTheme } from '@stillmine/ui'
import { registerRootComponent } from 'expo'
import { App } from './app.tsx'
import { going } from './draw/moves.tsx'
import { present } from './draw/present.ts'

// For `look/phone.mjs`, which presses a button by its name.
if (__DEV__) Object.assign(globalThis, { present, going })
followTheme()
registerRootComponent(App)
