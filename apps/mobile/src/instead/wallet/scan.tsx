/** The scanner with the phone's own camera, over the whole screen. Nothing it sees is kept or sent anywhere. */
import { t } from '@lingui/core/macro'
import { Button } from '@stillmine/ui'
import { CameraView, scanFromURLAsync, useCameraPermissions } from 'expo-camera'
import { launchImageLibraryAsync } from 'expo-image-picker'
import { StatusBar } from 'expo-status-bar'
import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { LayoutAnimation, Linking, StyleSheet } from 'react-native'
import { TextButton } from '../../../../../packages/ui/src/wallet/pieces-more.tsx'
import { type Scans, useSeen, Viewfinder } from '../../../../../packages/ui/src/wallet/viewfinder.tsx'
import { arrow } from '../../draw/arrow.ts'
import { Layer } from '../../draw/layers.tsx'
import { isStill } from '../../draw/moves.tsx'

const CODES = { barcodeTypes: ['qr' as const] }
/** The corners closing on a code. */
const CLOSES = { duration: 420, update: { type: 'spring', springDamping: 0.78 } } as const

/** Where a code is on the screen. The camera's picture fills it, so its points are the screen's. */
function placeOf(at: readonly { x: number; y: number }[]): CSSProperties | undefined {
  const [xs, ys] = [at.map((p) => p.x), at.map((p) => p.y)]
  const [left, right, up, down] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const side = Math.max(right - left, down - up) * 1.16
  if (at.length < 3 || !(side > 40)) return undefined
  return {
    '--x': `${(left + right) / 2}px`,
    '--y': `${(up + down) / 2}px`,
    '--side': `${side}px`,
  } as CSSProperties
}

export default function Scan(p: Scans) {
  const [may, ask, look] = useCameraPermissions()
  const [asked, setAsked] = useState(false)
  const [none, setNone] = useState(false)
  const [lit, setLit] = useState(false)
  const seen = useSeen(p)
  const { found, say } = seen
  const first = !!may && !may.granted && !asked

  // The phone asks once. After a no, only its settings can change that.
  useEffect(() => {
    if (first) void ask().finally(() => setAsked(true))
  }, [first, ask])
  useEffect(() => {
    const again = () => document.hidden || void look()
    document.addEventListener('visibilitychange', again)
    return () => document.removeEventListener('visibilitychange', again)
  }, [look])
  const close = useRef(p.onClose)
  close.current = p.onClose
  useEffect(() => arrow.is(() => close.current()), [])

  const choose = async () => {
    const { assets } = await launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 })
    const [picture] = assets ?? []
    if (!picture) return
    const [one] = await scanFromURLAsync(picture.uri, CODES.barcodeTypes).catch(() => [])
    if (one?.data) seen.take(one.data)
    else say(t`There’s no code in that picture.`)
  }
  const refused = asked && !may?.granted
  return (
    <Layer high={1} alone>
      <StatusBar style="light" />
      <section
        className="cm"
        role="dialog"
        aria-modal="true"
        aria-label={t`Scan a code`}
        data-found={!!found || undefined}
        style={found?.at}
      >
        {may?.granted && !none && (
          <CameraView
            accessibilityLabel={t`What your camera sees`}
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={lit}
            // It stands still under the corners.
            active={!found}
            barcodeScannerSettings={CODES}
            onMountError={() => setNone(true)}
            onBarcodeScanned={({ data, cornerPoints }) => {
              if (found || !data) return
              if (!isStill()) LayoutAnimation.configureNext(CLOSES)
              seen.take(data, placeOf(cornerPoints))
            }}
          />
        )}
        <Viewfinder
          of={p}
          seen={seen}
          onChoose={() => void choose()}
          light={may?.granted && !none ? { on: lit, turn: () => setLit(!lit) } : undefined}
          instead={
            (none || refused) && (
              <>
                <p>
                  {refused
                    ? t`Stillmine can’t use the camera. Allow it in your phone’s settings, or choose a picture of the code.`
                    : t`There’s no camera here. Choose a picture of the code instead.`}
                </p>
                {refused && <Button onClick={() => void Linking.openSettings()}>{t`Open settings`}</Button>}
                <TextButton onClick={() => void choose()}>{t`Choose a picture`}</TextButton>
              </>
            )
          }
        />
      </section>
    </Layer>
  )
}
