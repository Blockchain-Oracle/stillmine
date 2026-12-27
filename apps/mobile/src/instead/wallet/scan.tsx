/** Reads a square code with the phone's camera, in the sheet it was asked from. Nothing it sees is kept or sent anywhere. */
import { t } from '@lingui/core/macro'
import { Button } from '@stillmine/ui'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { useEffect, useRef, useState } from 'react'
import { Linking } from 'react-native'
import { Title } from '../../../../../packages/ui/src/wallet/frame.tsx'

const CODES = { barcodeTypes: ['qr' as const] }

export default function Scan({
  code,
  onFound,
  onClose,
}: {
  /** They're after a site's code, and not somebody's address. */
  code?: boolean
  onFound: (text: string) => void
  onClose: () => void
}) {
  const [may, ask, look] = useCameraPermissions()
  const [asked, setAsked] = useState(false)
  const [none, setNone] = useState(false)
  const found = useRef(false)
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

  const refused = asked && !may?.granted
  return (
    <>
      <Title className="sc-title">{t`Scan a code`}</Title>
      {none || refused ? (
        <>
          <p className="sc-say" role="alert">
            {refused
              ? code
                ? t`Stillmine can’t use the camera. Allow it in your phone’s settings, or go back and paste the code.`
                : t`Stillmine can’t use the camera. Allow it in your phone’s settings, or go back and paste the address.`
              : code
                ? t`There’s no camera here. Paste the code instead.`
                : t`There’s no camera here. Paste the address instead.`}
          </p>
          <div className="sc-foot">
            {refused ? (
              <Button onClick={() => void Linking.openSettings()}>{t`Open settings`}</Button>
            ) : (
              <Button onClick={onClose}>{t`Go back`}</Button>
            )}
          </div>
        </>
      ) : (
        <div className="sc-camera" role="img" aria-label={t`What your camera sees`}>
          {may?.granted && (
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              barcodeScannerSettings={CODES}
              onMountError={() => setNone(true)}
              onBarcodeScanned={({ data }) => {
                // It goes on seeing the same code until the page has changed.
                if (found.current || !data) return
                found.current = true
                navigator.vibrate(12)
                onFound(data)
              }}
            />
          )}
        </div>
      )}
    </>
  )
}
