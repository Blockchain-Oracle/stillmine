/**
 * The one drawer, drawn by the phone. It comes up from the edge, follows the finger that pulls it down, stands on the
 * keyboard, and grows or shrinks when something else is in it. One with a field on top, which is search, is a page of its
 * own and only rises a little. What it's given is the same as on the website.
 */
import { t } from '@lingui/core/macro'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Animated, Easing, LayoutAnimation, PanResponder, StyleSheet, View } from 'react-native'
import { Close } from '../../../../../packages/ui/src/icons/bold-more.tsx'
import { ArrowLeft } from '../../../../../packages/ui/src/icons.tsx'
import type { Sheet as OnTheWeb, Shown } from '../../../../../packages/ui/src/wallet/sheet.tsx'
import { arrow } from '../../draw/arrow.ts'
import { useInk } from '../../draw/ink.ts'
import { Layer } from '../../draw/layers.tsx'
import { isStill } from '../../draw/moves.tsx'
import { ClockOn } from '../../draw/top.tsx'

export type { Shown }

/** Milliseconds it takes to go. */
const LEAVES = 260
/** Pulled this far, or a little and fast, it goes. In points, and points a millisecond. */
const [FAR, SOME, FAST] = [110, 24, 0.6]
/** Out of sight, however tall it is. */
const BELOW = 1_000
/** A page with a field rises this far, in this many milliseconds. */
const [RISES, SHOWS] = [14, 240]
/** How dark the page behind it is. */
const DIMS = { light: 0.18, none: 0 }
const COMES = { stiffness: 260, damping: 30, mass: 1, useNativeDriver: true }
const GROWS = { duration: 420, update: { type: 'spring', springDamping: 0.86 } } as const

export function Sheet({ of, stays, onClose }: Parameters<typeof OnTheWeb>[0]) {
  const { ink } = useInk()
  const [there, setThere] = useState(!!of)
  // What it had stays in it while it goes.
  const last = useRef(of)
  const view = useRef(of?.view)
  if (of) {
    // Said before it's laid out again, so it moves from the one height to the other.
    if (view.current !== of.view && last.current && there && !isStill()) LayoutAnimation.configureNext(GROWS)
    view.current = of.view
    last.current = of
  }
  const now = last.current
  const open = !!of
  /** How far down it is. */
  const [down] = useState(() => new Animated.Value(BELOW, { useNativeDriver: true }))
  const [tall, setTall] = useState(0)
  const high = useRef(BELOW)
  const shown = useRef(false)

  useEffect(() => {
    if (open) {
      setThere(true)
      return
    }
    shown.current = false
    const gone = () => setThere(false)
    if (isStill()) return gone()
    const run = Animated.timing(down, {
      ...{ toValue: high.current, duration: high.current === RISES ? 160 : LEAVES },
      easing: Easing.bezier(0.5, 0, 0.9, 0.6),
      useNativeDriver: true,
    })
    run.start(({ finished }) => finished && gone())
    return () => run.stop()
  }, [open, down])
  // It starts just out of sight, once it's known how tall that is.
  const comes = (h: number) => {
    high.current = now?.field ? RISES : h + 40
    setTall(now?.field ? RISES : h)
    if (shown.current || !open) return
    shown.current = true
    if (isStill()) return down.setValue(0)
    down.setValue(high.current)
    if (now?.field) {
      const how = { toValue: 0, duration: SHOWS, easing: Easing.bezier(0.2, 0.7, 0.2, 1) }
      return Animated.timing(down, { ...how, useNativeDriver: true }).start()
    }
    Animated.spring(down, { ...COMES, toValue: 0 }).start()
  }

  const shut = () => !stays && onClose()
  const does = useRef({ shut, stays })
  does.current = { shut, stays }
  const back = useRef<() => void>(undefined)
  back.current = now?.onBack ?? shut
  useEffect(() => (open ? arrow.is(() => back.current?.()) : undefined), [open])
  const pull = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, { dx, dy }) => dy > 6 && dy > Math.abs(dx),
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, { dy }) => down.setValue(dy > 0 && !does.current.stays ? dy : dy / 6),
        onPanResponderRelease: (_, { dy, vy }) => {
          if (!does.current.stays && (dy > FAR || (dy > SOME && vy > FAST))) does.current.shut()
          else Animated.spring(down, { ...COMES, toValue: 0 }).start()
        },
        onPanResponderTerminate: () => Animated.spring(down, { ...COMES, toValue: 0 }).start(),
      }),
    [down],
  )
  if (!(open || there) || !now) return null
  const dims = down.interpolate({
    ...{ inputRange: [0, Math.max(1, tall)], outputRange: [1, 0], extrapolate: 'clamp' as const },
  })
  if (now.field)
    return (
      <Layer alone>
        <ClockOn page={ink('--color-page')} />
        <section className="sh" role="dialog" aria-modal="true" aria-label={now.name} data-field>
          <Animated.View
            onLayout={(e) => comes(e.nativeEvent.layout.height)}
            style={[StyleSheet.absoluteFill, { opacity: dims, transform: [{ translateY: down }] }]}
          >
            <div className="sh-box">
              <div className="sh-in">
                <header className="sh-top">
                  {now.field}
                  <button type="button" className="sh-cancel" onClick={shut}>
                    {t`Cancel`}
                  </button>
                </header>
                <div key={now.view} className="sh-view">
                  {now.children}
                </div>
              </div>
            </div>
          </Animated.View>
        </section>
      </Layer>
    )
  return (
    <Layer alone>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: `rgba(10,10,8,${now.dim ? DIMS[now.dim] : 0.42})`, opacity: dims },
        ]}
      />
      <section className="sh" role="dialog" aria-modal="true" aria-label={now.name} data-dim={now.dim}>
        <button type="button" className="sh-away" aria-label={t`Close`} disabled={stays} onClick={shut} />
        <Animated.View
          pointerEvents="box-none"
          style={[StyleSheet.absoluteFill, { transform: [{ translateY: down }] }]}
        >
          <div className="sh-box">
            <View onLayout={(e) => comes(e.nativeEvent.layout.height)}>
              <div className="sh-in">
                <View {...pull.panHandlers}>
                  <header className="sh-top">
                    {now.onBack && (
                      <button type="button" className="sh-round" aria-label={t`Back`} onClick={now.onBack}>
                        <ArrowLeft size={22} />
                      </button>
                    )}
                    {now.plain || now.head ? <div className="sh-gap">{now.head}</div> : <h2>{now.name}</h2>}
                    {now.also && (
                      <button
                        type="button"
                        className="sh-round"
                        aria-label={now.also.name}
                        onClick={now.also.onPress}
                      >
                        {now.also.mark}
                      </button>
                    )}
                    <button
                      type="button"
                      className="sh-round"
                      aria-label={t`Close`}
                      disabled={stays}
                      onClick={shut}
                    >
                      <Close size={18} />
                    </button>
                  </header>
                </View>
                <div key={now.view} className="sh-view">
                  {now.children}
                </div>
              </div>
            </View>
          </div>
        </Animated.View>
      </section>
    </Layer>
  )
}
