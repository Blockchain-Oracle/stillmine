/** What the app opens with. */
import { withWords } from '@stillmine/ui'
import { lazy } from 'react'

export const Start = lazy(withWords(() => import('./wallet.tsx')))
