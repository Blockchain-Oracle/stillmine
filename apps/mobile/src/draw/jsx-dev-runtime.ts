import type { ElementType } from 'react'
import * as react from 'react/jsx-dev-runtime'
import { of } from './element.tsx'

type Make = (type: ElementType, props: unknown, key: string | undefined, ...rest: unknown[]) => unknown
const make = (react as unknown as { jsxDEV: Make }).jsxDEV
export const { Fragment } = react
export const jsxDEV: Make = (type, props, key, ...rest) =>
  make(typeof type === 'string' ? of(type) : type, props, key, ...rest)
