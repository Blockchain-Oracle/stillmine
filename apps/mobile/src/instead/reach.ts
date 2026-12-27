/** An app may ask any place on the web by itself, so nothing has to stand in between. */
import type { Reach } from '@stillmine/core/reach'

export const throughFrame: Reach = (url, init) => fetch(url, init)
