import type { ReactNode } from 'react'
import { ActivityIndicator, Text as Plain, Pressable, View } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import { useCSSVariable } from 'uniwind'

const SIZES = {
  total: 'text-total font-semibold',
  amount: 'text-amount font-medium',
  title: 'text-title font-semibold',
  body: 'text-body font-medium',
  plain: 'text-body font-normal',
  button: 'text-button font-semibold',
  small: 'text-small font-medium',
}
const TONES = {
  ink: 'text-ink',
  muted: 'text-muted',
  faint: 'text-faint',
  bad: 'text-bad',
  'on-ink': 'text-on-ink',
}

interface TextProps {
  size?: keyof typeof SIZES
  tone?: keyof typeof TONES
  center?: boolean
  lines?: number
  mono?: boolean
  children: ReactNode
}

/** Every word in the app. Sizes and colours come only from the approved ones. */
export const Text = ({ size = 'body', tone = 'ink', center, lines, mono, children }: TextProps) => (
  <Plain
    {...(lines && { numberOfLines: lines })}
    className={`${mono ? 'font-mono android:font-mono-android' : 'font-sans'} tabular-nums ${SIZES[size]} ${TONES[tone]} ${center ? 'text-center' : ''}`}
  >
    {children}
  </Plain>
)

export const Mark = ({ size = 28 }: { size?: number }) => (
  <Svg viewBox="0 0 32 32" width={size} height={size} accessibilityElementsHidden>
    <Circle cx={16} cy={16} r={16} fill="#30a46c" />
    <Path
      fill="#fff"
      d="M16 8.2a4.7 4.7 0 0 0-2.5 8.7l-1.2 5.7c-.1.7.4 1.3 1 1.3h5.4c.7 0 1.2-.6 1-1.3l-1.2-5.7A4.7 4.7 0 0 0 16 8.2Z"
    />
  </Svg>
)

interface ButtonProps {
  quiet?: boolean
  busy?: boolean
  disabled?: boolean
  onPress: () => void
  children: string
}

/** The same pill as the website's, taller for a thumb. */
export function Button({ quiet, busy, disabled, onPress, children }: ButtonProps) {
  const ink = useCSSVariable(quiet ? '--color-ink' : '--color-on-ink') as string
  const off = disabled || busy
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={!!off}
      onPress={onPress}
      className={`h-12 flex-row items-center justify-center gap-2 rounded-full px-5 active:opacity-70 ${quiet ? 'bg-strong' : 'bg-ink'} ${off ? 'opacity-50' : ''}`}
    >
      {busy && <ActivityIndicator size="small" color={ink} />}
      <Text size="button" tone={quiet ? 'ink' : 'on-ink'}>
        {children}
      </Text>
    </Pressable>
  )
}

/** A block in the exact size of what's coming. */
export const Block = ({ className }: { className: string }) => (
  <View accessibilityElementsHidden className={`animate-pulse bg-card ${className}`} />
)

export const Row = ({ title, note, end }: { title: ReactNode; note?: string | undefined; end?: string }) => (
  <View className="min-h-14 flex-row items-center justify-between gap-3">
    <View className="shrink">
      <Text lines={1}>{title}</Text>
      {note && (
        <Text size="small" tone="muted" lines={1}>
          {note}
        </Text>
      )}
    </View>
    {end && <Text>{end}</Text>}
  </View>
)
