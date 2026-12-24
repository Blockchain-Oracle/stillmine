import { type NetworkId, TIME } from '@stillmine/core/config'
import { showAmount } from '@stillmine/core/money'
import { accountView } from '@stillmine/core/read/view'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useAccount } from './data'
import { Block, Button, Row, Text } from './parts'

function useNow() {
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), TIME.block)
    return () => clearInterval(id)
  }, [])
  return now
}

export function Balance({ network, address }: { network: NetworkId; address: string }) {
  const q = useAccount(network, address)
  const view = accountView(q, useNow())

  if (view.kind === 'loading')
    return (
      <View accessibilityLabel="Loading" className="items-center py-1">
        <Block className="h-8 w-36 rounded-chip" />
      </View>
    )

  if (view.kind === 'missing')
    return (
      <View className="items-center gap-1 py-10">
        <Text size="title">{view.title}</Text>
        <Text size="plain" tone="muted" center>
          {view.text}
        </Text>
        {view.retry && (
          <View className="mt-3">
            <Button quiet busy={q.isFetching} onPress={() => q.refetch()}>
              Try again
            </Button>
          </View>
        )}
      </View>
    )

  const [xlm, ...others] = view.account.coins
  const amount = showAmount(xlm?.amount ?? '0')
  return (
    <View>
      <Text size={amount.length > 18 ? 'title' : amount.length > 12 ? 'amount' : 'balance'} center lines={1}>
        {`${amount} XLM`}
      </Text>
      {view.notes.map((n) => (
        <Text key={n} size="small" tone="muted" center>
          {n}
        </Text>
      ))}
      <View className="mt-6">
        {others.map((c) => (
          <Row
            key={c.id}
            title={c.code}
            note={c.issuer && `${c.issuer.slice(0, 4)}…${c.issuer.slice(-4)}`}
            end={showAmount(c.amount)}
          />
        ))}
      </View>
    </View>
  )
}
