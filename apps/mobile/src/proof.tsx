import { API } from '@stillmine/core/config'
import {
  checkPasskey,
  deviceWords,
  type PasskeyCheck,
  passkeyWords,
  reportCheck,
} from '@stillmine/core/keys/check'
import { useEffect, useState } from 'react'
import { Platform, View } from 'react-native'
import { Button, Row, Text } from './parts'
import { phonePasskeys } from './passkeys'

const SURFACE = `${Platform.OS === 'ios' ? 'iPhone' : 'Android'} ${Platform.Version}`
const api = process.env.EXPO_PUBLIC_API ?? API

export function Proof() {
  const [busy, setBusy] = useState<PasskeyCheck['did']>()
  const [done, setDone] = useState<PasskeyCheck[]>([])
  const [problem, setProblem] = useState<string>()
  const [device, setDevice] = useState('')
  // After the first paint: the maths holds the screen while it runs.
  useEffect(() => {
    const id = setTimeout(() => setDevice(deviceWords()), 300)
    return () => clearTimeout(id)
  }, [])

  async function run(did: PasskeyCheck['did']) {
    setBusy(did)
    setProblem(undefined)
    try {
      const result = await checkPasskey(SURFACE, did, phonePasskeys)
      setDone((all) => [result, ...all])
      await reportCheck(api, result).catch(() =>
        setProblem('Worked here, but the result couldn’t be sent to us.'),
      )
    } catch (e) {
      setProblem(passkeyWords(e))
    } finally {
      setBusy(undefined)
    }
  }

  return (
    <View className="gap-4">
      <View className="gap-1">
        <Text size="title">One passkey, one key</Text>
        <Text size="plain" tone="muted">
          Make a passkey on one device, then read it on the others. The letters should match.
        </Text>
        <Text size="plain" tone="muted">
          {device}
        </Text>
      </View>
      <View className="flex-row gap-2">
        <View className="flex-1">
          <Button busy={busy === 'made'} disabled={!!busy} onPress={() => run('made')}>
            Make one
          </Button>
        </View>
        <View className="flex-1">
          <Button quiet busy={busy === 'read'} disabled={!!busy} onPress={() => run('read')}>
            Read one
          </Button>
        </View>
      </View>
      {problem && (
        <View accessibilityRole="alert" className="rounded-card bg-bad-bg p-4">
          <Text tone="bad">{problem}</Text>
        </View>
      )}
      {done.map((r) => (
        <Row
          key={r.at}
          title={r.signing}
          note={`${r.did === 'made' ? 'Made' : 'Read'} · ${r.surface} · passkey ${r.passkey}`}
          end={`${r.ms} ms`}
        />
      ))}
    </View>
  )
}
