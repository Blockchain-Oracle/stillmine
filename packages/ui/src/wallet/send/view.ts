/** What's open in the drawer over a page. It's kept with the page's own history, so Back closes it and stays there. */
import { useLocation } from 'wouter'
import { useHistoryState } from 'wouter/use-browser-location'

export function useView<V extends string>(at: string) {
  const [, go] = useLocation()
  const is = useHistoryState<{ view?: V; pushed?: true } | string | null>()
  const now = is && typeof is === 'object' ? is : undefined
  return {
    view: now?.view,
    open: (view: V) => go(at, { state: { view, pushed: true }, replace: !!now?.view }),
    close: () => {
      if (now?.pushed) window.history.back()
      else if (now?.view) go(at, { replace: true })
    },
  }
}
