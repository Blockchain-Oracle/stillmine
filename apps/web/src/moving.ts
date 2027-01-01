/** The first visit to the wallet's own address, before the wallet may start. Its own file, since nobody needs it again. */
import { brings } from '@stillmine/ui/brought'

/**
 * The code of the wallet's first page is fetched meanwhile and not started: it picks up links and writes down choices as
 * soon as it runs. The build writes the names of its files into the page, `ahead` in vite.config.ts.
 */
function fetches() {
  const files = document.querySelector<HTMLMetaElement>('meta[name=stillmine-ahead]')?.content
  for (const href of files?.split(' ') ?? [])
    document.head.append(Object.assign(document.createElement('link'), { rel: 'modulepreload', href }))
}

/** What this browser kept for the wallet at the old address comes first. Then the page begins again with that. */
export async function moving() {
  fetches()
  if (!(await brings())) return
  location.reload()
  await new Promise(() => undefined)
}
