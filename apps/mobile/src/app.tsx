import './global.css'
import type { NetworkId } from '@stillmine/core/config'
import { StatusBar } from 'expo-status-bar'
import { useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { Balance } from './balance'
import { DataProvider } from './data'
import { Mark, Text } from './parts'
import { Proof } from './proof'
import { Trial } from './trial'

/** An account we locked while testing: its old key has no say left. The same one the website opens with. */
const LOCKED = 'GDOLK63EHVEXVAY6TWZ7EHCEVORMTZ5WHCCACSCMX3MJVXBDVFUAZH72'

export const App = () => (
  <SafeAreaProvider>
    <DataProvider>
      <Check />
    </DataProvider>
  </SafeAreaProvider>
)

function Check() {
  const [network, setNetwork] = useState<NetworkId>('testnet')
  return (
    <View className="flex-1 bg-page">
      <StatusBar style="auto" />
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerClassName="gap-8 p-6">
          <Mark />
          <View className="gap-4">
            <View accessibilityRole="tablist" className="flex-row gap-4">
              {(['testnet', 'mainnet'] as const).map((n) => (
                <Pressable
                  key={n}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: n === network }}
                  hitSlop={12}
                  onPress={() => setNetwork(n)}
                >
                  <Text size="title" tone={n === network ? 'ink' : 'faint'}>
                    {n === 'testnet' ? 'Testnet' : 'Mainnet'}
                  </Text>
                </Pressable>
              ))}
            </View>
            <View className="gap-1 rounded-chip bg-tile p-3">
              <Text size="small" mono lines={1}>
                {LOCKED}
              </Text>
            </View>
            <Balance key={network} network={network} address={LOCKED} />
          </View>
          <Proof />
          {network === 'testnet' && <Trial to={LOCKED} />}
        </ScrollView>
      </SafeAreaView>
    </View>
  )
}
