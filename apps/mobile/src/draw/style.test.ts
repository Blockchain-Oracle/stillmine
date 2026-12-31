/** The shared look, read the way a phone needs it. What's checked here once came out wrong on a real screen. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { evenly, startsOf, widths } from './even.ts'
import { draw, drawsAs, isAtEnd, type Node, type Props, split } from './style.ts'

const PHONE = { w: 402, h: 874, top: 62, bottom: 34 }
function stands(tag: string, props: Props, up?: Node, screen = PHONE): Node {
  const n = {
    ...{ tag, props, up, kids: [], cls: split(props.className) },
    ...{ is: new Set<string>(), found: new Set<number>() },
  } as unknown as Node
  n.drawn = draw(n, screen)
  return n
}
const page = (theme = 'light', dir = 'ltr') =>
  stands('div', { className: 'sc' }, stands('body', {}, stands('html', { 'data-theme': theme, dir })))

test('the same rules give both sets of colours', () => {
  const [light, dark] = (['light', 'dark'] as const).map((t) => page(t).drawn.letters.color)
  assert.match(`${light}`, /^rgba\(/)
  assert.notEqual(light, dark)
})

test('a wrapper without a box of its own leaves its row to what’s in it', () => {
  const row = stands('div', { className: 'sc-row' }, page())
  const inside = stands('span', { className: 'contents' }, row)
  assert.equal(inside.drawn.box.display, 'contents')
  assert.equal(inside.drawn.lay.row, true)
  // A phone's boxes don't give way by themselves. Beside something else in a row they have to.
  assert.equal(stands('span', { className: 'sc-end' }, inside).drawn.box.flexShrink, 1)
})

test('an address keeps its own way inside a page that’s read from the right', () => {
  const p = stands('p', { className: 'sc-say' }, page('light', 'rtl'))
  assert.equal(p.drawn.letters.way, 'rtl')
  assert.equal(stands('span', { dir: 'ltr' }, p).drawn.letters.way, 'ltr')
  assert.equal(stands('bdi', { dir: 'auto', children: 'Ana' }, p).drawn.letters.way, 'ltr')
  assert.equal(stands('bdi', { dir: 'auto', children: 'آنا' }, p).drawn.letters.way, 'rtl')
  // The number keys are never turned round.
  assert.equal(stands('div', { className: 'sc-keys' }, page('light', 'rtl')).drawn.letters.way, 'ltr')
})

test('where a line starts follows the way it’s read', () => {
  const { letters } = page().drawn
  assert.equal(isAtEnd({ ...letters, align: 'right', way: 'ltr' }), true)
  assert.equal(isAtEnd({ ...letters, align: 'right', way: 'rtl' }), false)
  assert.equal(isAtEnd({ ...letters, align: 'left', way: 'rtl' }), true)
})

test('lines come out about as long as each other, and an amount stays with its coin', () => {
  const letters = { ...page().drawn.letters, size: 40, weight: 600, even: 'all' as const }
  const wide = (text: string) => widths(text, letters) as number[]
  const text = 'Start with your face or finger'
  const room = 340
  const to = evenly(wide(text), letters, room)
  assert.ok(to && to < room)
  // One line has nothing to even, and neither has a script the typeface doesn't have.
  assert.equal(evenly(wide('Start'), letters, room), undefined)
  assert.equal(widths('ابدأ بوجهك', letters), undefined)
  assert.equal(wide('5\u00a0XLM').length, wide('XLM').length)
})

test('what the phone keeps for itself isn’t room', () => {
  const key = (screen: typeof PHONE) => {
    const work = stands('div', { className: 'sc-work' }, page())
    return stands('button', {}, stands('div', { className: 'sc-keys' }, work, screen), screen).drawn.box
      .height
  }
  assert.equal(key({ w: 375, h: 700, top: 50, bottom: 34 }), key({ w: 375, h: 616, top: 0, bottom: 0 }))
})

test('what’s written into an element is known before any of it is drawn', () => {
  const tag = (is: string, props: Props) => ({ type: { tag: is }, props })
  const ours = (props: Props) => ({ type: () => null, props })
  const sheet = (...held: unknown[]) => {
    const field = tag('div', { className: 'sc-field', children: ['', [tag('div', { children: held })]] })
    const main = stands('main', { className: 'sc', children: [field] }, stands('div', { className: 'wl' }))
    return stands('div', { className: 'sc-sheet' }, main).drawn.box.flexGrow
  }
  assert.equal(sheet(tag('span', { className: 'sc-above' })), 1)
  assert.equal(sheet(false, tag('span', { className: 'sc-chip' })), 0)
  // What stands in a part of ours is only there if that part draws it.
  assert.equal(sheet(ours({ children: tag('span', { className: 'sc-above' }) })), 0)
})

test('a page that makes room for our header has it before the header is drawn', () => {
  const header = { ours: true }
  const room = () => {
    const children = [{ type: header, props: { children: [] } }]
    const main = stands('main', { className: 'sc hm', children }, stands('div', { className: 'wl' }))
    return Number(stands('div', { className: 'sc-field' }, main).drawn.box.paddingTop)
  }
  const without = room()
  drawsAs(header, 'header', 'sc-top wl-top')
  assert.ok(room() > without)
})

test('a sentence on its own line stays there while the lines are evened', () => {
  const letters = { ...page().drawn.letters, size: 34, weight: 640, even: 'all' as const }
  const text = 'Keep your Stellar address.\nMake it quantum-safe.'
  assert.deepEqual(startsOf(text), [4])
  assert.deepEqual(startsOf('One line'), [])
  assert.deepEqual(startsOf('One\nor two\nand three'), [1, 3])
  const words = widths(text, letters) as number[]
  const [space = 0, ...all] = words
  const first = all.slice(0, 4).reduce((sum, w) => sum + w, 3 * space)
  // Room for the first sentence as it stands, and not for a word more.
  const to = evenly(words, letters, first * 1.2, startsOf(text)) as number
  assert.ok(to >= first && to < first * 1.05)
  // Where the first sentence takes two lines, all three stay, instead of two that the break would make four.
  const small = evenly(words, letters, first * 0.8, startsOf(text)) as number
  assert.ok(small <= first * 0.8 && small > first * 0.5)
})
