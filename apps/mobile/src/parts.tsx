import { tokens } from '@stillmine/tokens'
import type { ReactNode } from 'react'
import { ActivityIndicator, Text as Plain, Pressable, View } from 'react-native'
import Svg, { Circle, Defs, RadialGradient, Rect, Stop } from 'react-native-svg'
import { useCSSVariable } from 'uniwind'

const SIZES = {
  total: 'text-title font-semibold',
  amount: 'text-title font-medium',
  title: 'text-button font-semibold',
  body: 'text-body font-medium',
  plain: 'text-body font-normal',
  button: 'text-button font-semibold',
  small: 'text-small font-medium',
}
const TONES = {
  ink: 'text-ink',
  muted: 'text-soft',
  faint: 'text-soft',
  bad: 'text-ask-ink',
  'on-ink': 'text-page',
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

/** A coin that stays still, with the light on behind it. The same drawing as the web's and every icon. */
export const Mark = ({ size = 28 }: { size?: number }) => (
  <Svg viewBox="0 0 64 64" width={size} height={size} accessibilityElementsHidden>
    <Defs>
      <RadialGradient id="light" r="0.75">
        <Stop offset="0" stopColor={tokens.both['lamp-core']} />
        <Stop offset="0.6" stopColor={tokens.both.lamp} />
        <Stop offset="1" stopColor={tokens.both['lamp-edge']} />
      </RadialGradient>
    </Defs>
    <Rect width={64} height={64} rx={15} fill="url(#light)" />
    <Circle cx={32} cy={32} r={16} fill={tokens.both.money} />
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
      className={`h-12 flex-row items-center justify-center gap-2 rounded-full px-5 active:opacity-70 ${quiet ? 'bg-fill' : 'bg-ink'} ${off ? 'opacity-50' : ''}`}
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
  <View accessibilityElementsHidden className={`animate-pulse bg-fill ${className}`} />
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
