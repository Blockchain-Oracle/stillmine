import './setup.ts'
import { followTheme } from '@stillmine/ui'
import { registerRootComponent } from 'expo'
import { App } from './app.tsx'

followTheme()
registerRootComponent(App)
