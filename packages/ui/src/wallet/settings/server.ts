/** Reading Stellar from a server of their own. It's asked first whether it answers, and for which network. */
import { t } from '@lingui/core/macro'
import { checkServers, type ServerProblem } from '@stillmine/core/reach'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useAroundWallet, useSaved, useWallet } from '../bindings.tsx'

const SERVER: Record<ServerProblem, string> = {
  get 'not-a-link'() {
    return t`That isn’t a link. It starts with https.`
  },
  get 'no-answer'() {
    return t`No answer from there.`
  },
  get 'other-network'() {
    return t`That server is on another network.`
  },
  get 'not-the-same'() {
    return t`Those two are on different networks.`
  },
}

export function useOwnServer(done: () => void) {
  const { wallet } = useAroundWallet()
  const { prefs } = useWallet()
  const { network, place } = useSaved()
  const client = useQueryClient()
  const [typed, setTyped] = useState({ horizon: '', rpc: '' })
  const [is, setIs] = useState<ServerProblem | 'busy'>()
  const use = async (servers?: typeof typed) => {
    await wallet.prefer((p) => ({ servers: { ...p.servers, [network]: servers } }))
    setIs(undefined)
    // Everything is read again from there. Nobody has to wait for that.
    void client.invalidateQueries({ queryKey: [network] })
  }
  return {
    typed,
    /** The one that's used now. */
    own: prefs.servers?.[network],
    type: (name: keyof typeof typed, value: string) => {
      setIs(undefined)
      setTyped({ ...typed, [name]: value })
    },
    check: async () => {
      setIs('busy')
      const found = await checkServers(typed)
      if (typeof found === 'string') return setIs(found)
      if (found.network !== network) return setIs('other-network')
      await use(found.servers)
      done()
    },
    ours: () => use(),
    busy: is === 'busy',
    problem:
      is && is !== 'busy'
        ? [SERVER[is], is === 'other-network' && place.friendbot && t`Use a Testnet one.`]
            .filter(Boolean)
            .join(' ')
        : undefined,
  }
}
