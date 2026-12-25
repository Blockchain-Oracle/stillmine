/** Putting money in. On the test network it's free, so this is where it's asked for. */

import { t } from '@lingui/core/macro'
import { toUnits } from '@stillmine/core/money'
import { locale, ltr } from '@stillmine/core/say'
import { WHY } from '@stillmine/core/words'
import { useEffect, useRef, useState } from 'react'
import { Redirect, useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { Button } from '../parts.tsx'
import { useAroundWallet, useHome, useNews, useSaved } from './bindings.tsx'
import { Title } from './frame.tsx'
import { offline, TextButton, Wrong } from './pieces.tsx'
import { Own } from './protection/own.tsx'

export function AddPage() {
  const { place } = useSaved()
  const [, go] = useLocation()
  const news = useNews()
  const [came, setCame] = useState(false)
  // Home says what came, and from whom.
  useEffect(() => {
    if (news || came) go('/')
  }, [news, came, go])
  if (!place.friendbot) return <Redirect to="/receive" replace />
  return (
    <Own step="add" onBack={() => go('/')}>
      <Title className="sc-title">{t`Add money`}</Title>
      <p className="sc-say">{t`This wallet is on Stellar’s test network, so its money is free and worth nothing.`}</p>
      <div className="sc-foot">
        <TestMoney onCame={() => setCame(true)} />
        <TextButton onClick={() => go('/receive', { state: '/add' })}>{t`From another wallet`}</TextButton>
      </div>
    </Own>
  )
}

/** It stays busy until the money lands: that's what was asked for, not a promise of it. */
export function TestMoney({ onCame }: { onCame?: () => void }) {
  const { data, refetch } = useHome()
  const { server } = useAroundWallet()
  const { place, owner } = useSaved()
  const { online } = useAround()
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [problem, setProblem] = useState<string>()
  const held = data && toUnits(data.coins.find((c) => c.id === 'native')?.amount ?? '0')
  const had = useRef<bigint>(undefined)
  // The balance knows before the history does.
  const rose = busy && held !== undefined && had.current !== undefined && held > had.current
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when it rises
  useEffect(() => {
    if (rose) onCame?.()
  }, [rose])
  // It's on Stellar by now. The live line has usually said so, but nobody should wait on a line that's silent.
  useEffect(() => {
    if (!sent) return
    // One that still waits for the history is dropped: only the balance matters here, and that comes first.
    const look = () => void refetch()
    look()
    const id = setInterval(look, 3_000)
    return () => clearInterval(id)
  }, [sent, refetch])
  const ask = async () => {
    had.current = held
    setBusy(true)
    setProblem(undefined)
    const a = await server.testMoney(place.id, owner).catch(() => undefined)
    if (a?.ok) return setSent(true)
    setBusy(false)
    setProblem(
      a?.reason.code === 'limit'
        ? t`You’ve had today’s test money. Send some here from another wallet.`
        : a
          ? t`${WHY[a.reason.code]}. Try again in a minute.`
          : t`Couldn’t reach our server. Try again.`,
    )
  }
  return (
    <>
      <Wrong>{online ? problem : offline()}</Wrong>
      <Button busy={busy} disabled={!online || held === undefined} onClick={ask}>
        {busy
          ? t`On its way`
          : t`Get ${ltr(`${new Intl.NumberFormat(locale()).format(10_000)} XLM`)} to test with`}
      </Button>
    </>
  )
}
