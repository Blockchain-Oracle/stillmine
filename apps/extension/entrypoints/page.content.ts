/** Tells a Stellar site that Stillmine is here (SEP-60), and takes its five questions (SEP-43). It runs as part of the page. */
import { defineContentScript } from 'wxt/utils/define-content-script'
import { version } from '../package.json'
import mark from '../src/mark.svg?raw'
import { type Answer, type Answered, type Call, no, type Options } from '../src/sites/talk.ts'

export default defineContentScript({
  matches: ['https://*/*', 'http://localhost/*', 'http://127.0.0.1/*'],
  runAt: 'document_start',
  world: 'MAIN',
  main() {
    const open = new Map<string, (is: Answer) => void>()
    window.addEventListener('message', ({ source, data }: MessageEvent<Answered>) => {
      if (source !== window || data?.stillmine !== 'answer') return
      const done = open.get(data.id)
      if (typeof done !== 'function') return
      open.delete(data.id)
      done(data.is)
    })
    const ask = (call: Call, text?: unknown, more?: unknown) =>
      new Promise<Answer>((done) => {
        if (text !== undefined && typeof text !== 'string') return done(no('asked', `${call} takes text.`))
        const { networkPassphrase: n, address: a, submit } = (more ?? {}) as Options
        const options = {
          ...(typeof n === 'string' && { networkPassphrase: n }),
          ...(typeof a === 'string' && { address: a }),
          ...(submit === true && { submit }),
        }
        const id = crypto.randomUUID()
        open.set(id, done)
        window.postMessage({ stillmine: 'ask', id, call, text, options }, '/')
      })

    const provider = Object.freeze({
      getAddress: () => ask('getAddress'),
      signTransaction: (xdr: string, more?: Options) => ask('signTransaction', xdr, more),
      signAuthEntry: (entry: string, more?: Options) => ask('signAuthEntry', entry, more),
      signMessage: (text: string, more?: Options) => ask('signMessage', text, more),
      getNetwork: () => ask('getNetwork'),
    })
    const info = Object.freeze({
      uuid: crypto.randomUUID(),
      name: 'Stillmine',
      icon: `data:image/svg+xml,${encodeURIComponent(mark)}`,
      rdns: 'xyz.stillmine',
      version,
    })
    const detail = Object.freeze({ info, provider })
    const here = () => window.dispatchEvent(new CustomEvent('sep0060:announceProvider', { detail }))
    window.addEventListener('sep0060:requestProvider', here)
    here()
  },
})
