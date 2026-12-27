/** Every `<div>` in the wallet's screens becomes one of ours. Babel sends the shared screens here: see `babel.config.js`. */
import type { ElementType } from 'react'
import * as react from 'react/jsx-runtime'
import { of, Together } from './element.tsx'
import { isWord } from './node.tsx'

type Make = (type: ElementType, props: unknown, key?: string) => unknown
const [one, many] = [react.jsx as Make, react.jsxs as Make]
export const { Fragment } = react
/** Words can stand loose in a browser's page. On a phone they can't, and a part of ours may be nothing else. */
const isLoose = (props: unknown) => {
  const { children } = props as { children?: unknown }
  return Array.isArray(children) ? children.some(isWord) : isWord(children as string)
}
const ours = (type: ElementType, props: unknown) =>
  typeof type === 'string' ? of(type) : type === Fragment && isLoose(props) ? Together : type
export const jsx: Make = (type, props, key) => one(ours(type, props), props, key)
export const jsxs: Make = (type, props, key) => many(ours(type, props), props, key)
