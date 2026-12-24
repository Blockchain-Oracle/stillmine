import { useState } from 'react'
import { View } from 'react-native'
import { Button, Text } from './parts'

/** One real testnet payment, made and sent by the phone itself. */
export function Trial({ to }: { to: string }) {
  const [busy, setBusy] = useState(false)
  const [words, setWords] = useState('')

  async function run() {
    setBusy(true)
    setWords('')
    try {
      // Stellar's library is large, so it loads when it's first needed.
      const { trialPayment } = await import('@stillmine/core/chain/trial')
      const { hash, ms } = await trialPayment(to)
      console.log('trial', hash, ms)
      setWords(`Stellar confirmed it in ${(ms / 1000).toFixed(1)} s. ${hash.slice(0, 8)}…${hash.slice(-8)}`)
    } catch (e) {
      console.log('trial failed', e)
      setWords(`That didn’t work. (${e instanceof Error ? e.message : e})`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <View className="gap-4">
      <View className="gap-1">
        <Text size="title">Send from this phone</Text>
        <Text size="plain" tone="muted">
          Pays 0.1 testnet XLM to the address above, from a new account made for this one payment.
        </Text>
      </View>
      <Button quiet busy={busy} onPress={run}>
        Send a test payment
      </Button>
      {words !== '' && <Text size="plain">{words}</Text>}
    </View>
  )
}
