/** What's typed, switched, moved along or chosen from a few. */
import { type ReactNode, use, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Platform,
  Pressable,
  TextInput,
  type TextInputInstance,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native'
import { Bar } from './bar.tsx'
import { choose } from './choose.tsx'
import { isThere, makeDom } from './dom.ts'
import { event, Form, give, handle, inTurn, Label } from './hand.ts'
import { BIGGER, dotted, Extra, flat, lettersOf, Placed, useNode } from './node.tsx'
import { Here, Room, typing } from './page.tsx'
import { isPresent } from './present.ts'
import { sheet } from './sheet.ts'
import { draw, isAtEnd, type Props } from './style.ts'

type Told = (e: object) => void
export function Field({ tag, props }: { tag: string; props: Props }) {
  if (tag === 'select') return <Choice props={props} />
  if (props.type === 'checkbox') return <Toggle props={props} />
  if (props.type === 'range') return <Along props={props} />
  return <Typed tag={tag} props={props} />
}

/** The room it keeps under it. */
const UNDER = 24
/** How tall a line is beside its letters. */
const LINE = 1.3
const PLACEHOLDER: ReadonlySet<string> = new Set(['placeholder'])
function Typed({ tag, props }: { tag: string; props: Props }) {
  const node = useNode(tag, props, [])
  const screen = use(Room)
  const form = use(Form)
  const label = use(Label)
  const box = useRef<TextInputInstance>(null)
  const many = tag === 'textarea'
  const value = `${props.value ?? ''}`
  const { drawn: d } = node
  const hidden = props.type === 'password' || d.letters.dots
  const at = useRef({ start: value.length, end: value.length })
  const here = () =>
    handle({
      focus: () => box.current?.focus(),
      blur: () => box.current?.blur(),
      select: () => box.current?.setSelection(0, value.length),
    })
  const told = (name: string, more?: object) =>
    (props[name] as Told | undefined)?.(
      event({
        currentTarget: { ...here(), value, form: { requestSubmit: () => form?.send() } },
        target: { value },
        ...more,
      }),
    )
  const { ref } = props
  const now = useRef(node)
  now.current = node
  const [dom] = useState(() =>
    makeDom({ node: () => now.current, view: () => box.current, put: () => undefined, does: here() }),
  )
  useLayoutEffect(() => isThere(now.current, dom), [dom])
  useLayoutEffect(() => {
    if (!ref) return
    give(ref, dom)
    return () => give(ref, null)
  }, [ref, dom])
  useLayoutEffect(() => {
    if (label) label.press = () => box.current?.focus()
  }, [label])
  // The keyboard comes a moment later, and by then the page has asked who's being typed in.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only as it comes on screen
  useLayoutEffect(() => {
    if (props.autoFocus) typing(node)
    return () => typing(undefined)
  }, [])
  const faint = useMemo(() => draw({ ...node, is: PLACEHOLDER }, screen), [node, screen])
  useEffect(() => {
    if (!__DEV__) return
    return isPresent({
      node: () => node,
      view: () => box.current,
      type: (text) => [typing(node), told('onFocus'), say(text)],
      leave: () => [typing(undefined), told('onBlur')],
    })
  })
  const say = (text: string) => {
    const e = { target: { value: text }, currentTarget: { ...here(), value: text } }
    ;(props.onChange as Told | undefined)?.(event({ ...e, nativeEvent: {} }))
  }
  const type = (text: string) => {
    let next = text
    if (hidden && many) {
      // It shows dots, so what was typed is put back between what was there.
      const { start, end } = at.current
      const more = text.length - (value.length - (end - start))
      const from = Math.max(0, more < 0 ? start + more : start)
      next = value.slice(0, from) + (more > 0 ? text.slice(start, start + more) : '') + value.slice(end)
    }
    say(next)
  }
  // A phone brings a field into sight as it's pressed. One that goes to another place while it's typed in stayed behind
  // the button at the bottom.
  const { tall = 0 } = use(Bar) ?? {}
  const seen = () => {
    if (!box.current?.isFocused()) return
    const page = sheet.around(node)
    const behind = page && box.current.getBoundingClientRect().bottom + UNDER - (page.end - tall)
    if (behind && behind > 0) page.scrollBy(behind)
  }
  const says = (props['aria-label'] as string) ?? label?.says
  // While it's empty, an iPhone reads the grey words in it too. The same words would be said twice.
  const named = Platform.OS === 'ios' && !value && says === props.placeholder ? undefined : says
  const field = (
    <TextInput
      ref={box}
      onLayout={seen}
      value={hidden && many ? dotted(value) : value}
      onChangeText={type}
      onSelectionChange={(e) => {
        at.current = e.nativeEvent.selection
      }}
      multiline={many}
      lineBreakModeIOS={many ? undefined : 'tail'}
      scrollEnabled={many}
      submitBehavior={many ? 'submit' : 'blurAndSubmit'}
      onSubmitEditing={() => {
        const e = event({
          key: 'Enter',
          currentTarget: { ...here(), form: { requestSubmit: () => form?.send() } },
        })
        ;(props.onKeyDown as Told | undefined)?.(e)
        if (!e.stopped && !many) form?.send()
      }}
      onFocus={() => {
        typing(node)
        window.dispatchEvent(new Event('keydown'))
        told('onFocus')
      }}
      onBlur={() => {
        typing(undefined)
        told('onBlur')
      }}
      placeholder={props.placeholder as string}
      placeholderTextColor={faint.letters.color}
      secureTextEntry={hidden && !many}
      autoFocus={!!props.autoFocus}
      editable={!props.disabled}
      readOnly={!!props.readOnly}
      maxLength={props.maxLength as number}
      inputMode={props.inputMode as 'text'}
      enterKeyHint={props.enterKeyHint as 'done'}
      autoCapitalize={(props.autoCapitalize as 'none') ?? (props.spellCheck === false ? 'none' : 'sentences')}
      autoCorrect={props.spellCheck !== false && props.autoCorrect !== 'off'}
      spellCheck={props.spellCheck !== false}
      autoComplete="off"
      textContentType="none"
      importantForAutofill="no"
      aria-label={named}
      maxFontSizeMultiplier={BIGGER}
      cursorColor={d.letters.color}
      selectionHandleColor={d.letters.color}
      selectionColor={Platform.OS === 'ios' ? d.letters.color : undefined}
      underlineColorAndroid="transparent"
      style={[
        lettersOf(d.letters),
        // Unlike words, a field isn't turned around by the phone.
        d.letters.way === 'rtl' && { textAlign: isAtEnd(d.letters) ? 'left' : 'right' },
        // The phone puts a field's words in the middle of its line by itself. Android sometimes measures what's typed as
        // nothing at all, and a field that isn't tall any more loses its keyboard: so it's never less than one line.
        !many && { lineHeight: undefined, minHeight: Math.ceil(d.letters.size * LINE) },
        { padding: 0, paddingTop: 0, paddingBottom: 0, flexShrink: 1 },
        d.box as TextStyle,
        { overflow: 'visible' },
      ]}
    />
  )
  // Over a copy of what's in it, which says how tall it is.
  return d.over ? <Placed node={node}>{field}</Placed> : field
}

/** On or off. The words beside it are pressed as much as it is. */
function Toggle({ props }: { props: Props }) {
  const node = useNode('input', props, [])
  const label = use(Label)
  const inside = useMemo(() => ({ node, inWords: false }), [node])
  const turn = () => (props.onChange as Told | undefined)?.(event({ target: { checked: !props.checked } }))
  const now = useRef(turn)
  useLayoutEffect(() => {
    now.current = turn
    if (label) label.press = turn
  })
  return (
    <Pressable
      role="switch"
      aria-checked={!!props.checked}
      aria-label={(props['aria-label'] as string) ?? label?.says}
      onPress={() => inTurn(() => now.current())}
      style={node.drawn.box as ViewStyle}
    >
      <Here value={inside}>
        <Extra tag="::before" />
      </Here>
    </Pressable>
  )
}

/** Moved along with a finger, such as the days of a chart. Up and down still scrolls the page. */
function Along({ props }: { props: Props }) {
  const node = useNode('input', props, [])
  const wide = useRef(1)
  const from = useRef({ x: 0, y: 0 })
  const [least, most] = [Number(props.min ?? 0), Number(props.max ?? 100)]
  const to = (n: number) => {
    const value = `${Math.round(Math.min(most, Math.max(least, n)))}`
    ;(props.onChange as Told | undefined)?.(event({ target: { value } }))
  }
  const by = (x: number) => to(least + (x / wide.current) * (most - least))
  const over = () => (props.onBlur as Told | undefined)?.(event())
  return (
    <View
      accessible
      role="slider"
      aria-label={props['aria-label'] as string}
      aria-valuetext={props['aria-valuetext'] as string}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) =>
        to(Number(props.value) + (e.nativeEvent.actionName === 'increment' ? 1 : -1))
      }
      style={[node.drawn.box as ViewStyle, { opacity: 1, backgroundColor: 'transparent' }]}
      onLayout={(e) => {
        wide.current = e.nativeEvent.layout.width || 1
      }}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={(e) => {
        from.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }
        by(e.nativeEvent.locationX)
      }}
      onResponderMove={(e) => by(e.nativeEvent.locationX)}
      onResponderTerminationRequest={(e) =>
        Math.abs(e.nativeEvent.pageY - from.current.y) > Math.abs(e.nativeEvent.pageX - from.current.x)
      }
      onResponderRelease={over}
      onResponderTerminate={over}
    />
  )
}

/** One of a few, from the phone's own list. The row it lies over says what's chosen. */
function Choice({ props }: { props: Props }) {
  const node = useNode('select', props, [])
  const all = flat(props.children as ReactNode).flatMap((c) => {
    const o = (c as { props?: Props }).props
    return o ? [{ id: `${o.value}`, name: `${o.children}` }] : []
  })
  const [open, setOpen] = useState(false)
  const pick = (id: string) => (props.onChange as Told | undefined)?.(event({ target: { value: id } }))
  return (
    <Pressable
      role="button"
      aria-label={props['aria-label'] as string}
      aria-valuetext={all.find((o) => o.id === props.value)?.name}
      aria-expanded={open}
      onPress={() => {
        setOpen(true)
        choose(props['aria-label'] as string, all, props.value as string, (id) => {
          setOpen(false)
          if (id !== undefined && id !== props.value) pick(id)
        })
      }}
      style={[node.drawn.box as ViewStyle, { opacity: 1, height: '100%' }]}
    />
  )
}
