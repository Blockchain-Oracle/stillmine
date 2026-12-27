/** The way between pages, as on the web. Only a link is drawn by us, and not by the browser. */
import type { ComponentProps, ReactNode } from 'react'
import { useLocation } from 'wouter'
import { of } from '../draw/element.tsx'

export * from 'wouter'

const A = of('a')
interface Props extends Omit<ComponentProps<'a'>, 'href'> {
  href: string
  replace?: boolean
  state?: unknown
  children?: ReactNode
}
export function Link({ href, replace, state, onClick, ...rest }: Props) {
  const [, go] = useLocation()
  const press = (e: { stopped: boolean }) => {
    ;(onClick as unknown as ((e: object) => void) | undefined)?.(e)
    if (!e.stopped) go(href, { replace: !!replace, state })
  }
  return <A {...rest} onClick={press} />
}
