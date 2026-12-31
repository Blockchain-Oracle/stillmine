/**
 * Drives the app in a simulator from one command, for whoever works on it: a page opened at once, buttons pressed by
 * their name, a picture at the end. Several steps in one go, each with the time it took.
 *   node look/phone.mjs [ios|android] <step> [<step>…]
 *
 *   reload            loads the changed code, and waits until the page is there (after a new constant or a new style)
 *   go=/earn          opens a page, wherever the app is now
 *   tap=Borrow        waits for a button that's called this, brings it into sight, and presses it
 *   slide=Slide to    pulls the slide that's called this to its end. On Testnet this pays
 *   type=10           into the field that's open
 *   face              the face or the finger it asks for
 *   back              the edge swipe, or Android's back
 *   wait=You owe      until these words are there. `wait=Done|Try again`: either. `gone=…`: until they aren't
 *   shot=<file>       a picture, 400 wide, once the page has come to rest. Several are also laid side by side
 *   film=<file>       films the step after it, and lays its last two seconds side by side (`FAST=1`: more of them)
 *   names             everything that can be pressed now
 *   busy=2            how much of so many seconds its code was running, and what ran the longest
 *   why=3             what was drawn again in so many seconds, and whose own change it was
 *   js=<code>         runs it in the app and says what comes back
 *
 * Needs `npx expo start --dev-client --port 8081` and the app open. The iPhone is pressed with `idb`, Android with `adb`.
 */
import { execFile, spawn } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as rest } from 'node:timers/promises'
import { promisify } from 'node:util'

const run = promisify(execFile)
const steps = process.argv.slice(2)
const android = steps[0] === 'android'
if (android || steps[0] === 'ios') steps.shift()
const PHONE = process.env.PHONE ?? (android ? 'emulator-5570' : 'C4839C71-1019-4ED4-BC66-0D7616219D4D')
const METRO = 'http://127.0.0.1:8081'
/** How long a button or a word may take. A payment is waited for longer: `WAIT=60`. */
/** `FAST=1`: a film of twenty pictures a second, and only the ones where something moved. */
const FAST = !!process.env.FAST
const WAIT = Number(process.env.WAIT ?? 10) * 1000
const SDK = process.env.ANDROID_HOME ?? '/opt/homebrew/share/android-commandlinetools'
const ADB = existsSync(join(SDK, 'platform-tools/adb')) ? join(SDK, 'platform-tools/adb') : 'adb'
const adb = (...all) => run(ADB, ['-s', PHONE, ...all])
const sim = (...all) => run('xcrun', ['simctl', ...all])
const fail = (why) => {
  throw new Error(why)
}

/* ---- The running app, through its bundler ---- */

// The same that the bundler uses, so there's nothing to install.
const from = ['expo/package.json', '@expo/cli'].reduce(
  (at, name) => createRequire(at).resolve(name),
  import.meta.url,
)
const WebSocket = createRequire(from)('ws')
let socket
let asked = 0
const answers = new Map()
const wrong = []
async function connect() {
  const all = await (await fetch(`${METRO}/json/list`)).json().catch(() => [])
  const name = android ? /sdk_|emulator|Android/i : /iPhone|iPad/i
  const app = all.findLast((p) => name.test(p.deviceName ?? p.title)) ?? fail('The app isn’t open there')
  socket = new WebSocket(app.webSocketDebuggerUrl, { origin: METRO, headers: { 'user-agent': 'phone' } })
  const began = Date.now()
  socket.on('message', (raw) => {
    const m = JSON.parse(raw)
    answers.get(m.id)?.(m)
    answers.delete(m.id)
    const { type, args = [], timestamp = 0 } = m.method === 'Runtime.consoleAPICalled' ? m.params : {}
    if (type === 'error' && timestamp >= began)
      wrong.push(args.map((a) => a.value ?? a.description).join(' '))
  })
  await new Promise((is, no) => socket.once('open', is).once('error', no))
  void ask('Runtime.enable')
}
const ask = (method, params = {}) =>
  new Promise((is) => {
    answers.set(++asked, is)
    socket.send(JSON.stringify({ id: asked, method, params }))
    setTimeout(() => is(undefined), 4000).unref()
  })
async function js(expression) {
  const is = await ask('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  const { result, exceptionDetails: bad } = is?.result ?? {}
  if (bad) fail(bad.exception?.description ?? bad.text)
  return result?.value
}

/** In the app: what can be pressed, by its name, and where it is. What came last lies on top. */
const FIND = `(() => {
  const clean = (s) => s.replace(/[\\u200e\\u200f\\u2066-\\u2069]/g, '').replace(/\\s+/g, ' ').trim()
  const all = [...present].map((w) => [w, w.view()]).filter(([, v]) => v)
  const page = all[0]?.[1].ownerDocument.documentElement
  const { width = 0, height = 0 } = page?.getBoundingClientRect() ?? {}
  return {
    width, height, says: clean(page?.textContent ?? ''),
    all: all.map(([w, v]) => {
      const { x, y, width, height } = v.getBoundingClientRect()
      let stuck = false
      for (let n = w.node(); n; n = n.up) stuck ||= !!n.drawn?.stuck || n.tag === 'nav' || n.tag === 'dialog'
      const name = clean(String(w.node().props['aria-label'] ?? v.textContent ?? ''))
      const { disabled } = w.node().props
      return { name, x, y, width, height, stuck, off: !!disabled }
    }).filter((b) => b.width && b.height),
  }
})()`
const seen = async () => (await js(FIND)) ?? { all: [], says: '', width: 0, height: 0 }
async function until(what, is) {
  for (const end = Date.now() + WAIT; Date.now() < end; await rest(150)) {
    const got = await is()
    if (got) return got
  }
  return fail(`${what}: not there after ${WAIT / 1000} s`)
}
/** A button's lines are read as one word, so spaces and commas don't count. */
const bare = (s) => s.replace(/[\s,]+/g, '').toLowerCase()
const named = (all, name) => {
  const is = bare(name)
  return (
    all.findLast((b) => bare(b.name) === is) ??
    all.findLast((b) => bare(b.name).startsWith(is)) ??
    all.findLast((b) => bare(b.name).includes(is))
  )
}
const listed = (all) => [...new Set(all.map((b) => b.name).filter(Boolean))].join(' | ')
/** In sight and standing still, so the press lands on it. */
async function still(name) {
  let was
  let pulls = 0
  return until(name, async () => {
    const { all, height, width } = await seen()
    const b = named(all, name)
    // A button that can't be pressed yet is waited for, as a person would.
    if (!b || b.off) return
    const [x, y] = [b.x + b.width / 2, b.y + b.height / 2]
    // The bar at the bottom lies over it, or the tray that grew out of it.
    const over =
      !b.stuck && all.some((o) => o.stuck && x > o.x && x < o.x + o.width && y > o.y && y < o.y + o.height)
    if ((over || y < 60 || y > height - 12) && pulls < 8) {
      pulls++
      const by = Math.max(-300, Math.min(300, height / 2 - y))
      await pull(width / 2, height / 2 - by / 2, width / 2, height / 2 + by / 2, 0.25)
      return
    }
    // Something on its way isn't where it says it is, and not at once after it has arrived either.
    if (await js('globalThis.going?.size')) {
      was = undefined
      return
    }
    const same = was && Math.abs(was.y - b.y) < 1 && Math.abs(was.x - b.x) < 1
    was = b
    return same ? { ...b, screen: width } : undefined
  })
}

/* ---- The phone itself ---- */

let dots
/** Android counts in its own dots. */
const inDots = async (all) => {
  if (!dots) {
    const { stdout } = await adb('shell', 'wm', 'size')
    dots = Number(/(\d+)x/.exec(stdout)?.[1]) / (await seen()).width
  }
  return all.map((n) => `${Math.round(n * dots)}`)
}
const press = async (x, y) =>
  android
    ? adb('shell', 'input', 'tap', ...(await inDots([x, y])))
    : run('idb', ['ui', 'tap', '--udid', PHONE, `${Math.round(x)}`, `${Math.round(y)}`])
async function pull(x, y, toX, toY, seconds) {
  const at = [x, y, toX, toY]
  if (android) return adb('shell', 'input', 'swipe', ...(await inDots(at)), `${seconds * 1000}`)
  const all = [
    'ui',
    'swipe',
    '--udid',
    PHONE,
    '--duration',
    `${seconds}`,
    ...at.map((n) => `${Math.round(n)}`),
  ]
  return run('idb', all)
}
const pictures = []
/** How many times React has changed something, counted from the first time this is asked. */
const COUNT = `(() => {
  const hook = __REACT_DEVTOOLS_GLOBAL_HOOK__
  if (!hook.changes) {
    const was = hook.onCommitFiberRoot
    hook.changes = 1
    hook.onCommitFiberRoot = (...all) => (hook.changes++, was?.apply(hook, all))
  }
  return hook.changes
})()`
/** Until nothing has changed for as long as our movements last. Some pages count the seconds, so not for ever. */
async function settled() {
  const began = Date.now()
  let [last, since] = [0, began]
  while (Date.now() - began < 3000 && Date.now() - since < 420) {
    const now = await js(COUNT)
    if (now !== last) [last, since] = [now, Date.now()]
    await rest(50)
  }
}
async function shot(file) {
  await settled()
  if (android) {
    const { stdout } = await run(ADB, ['-s', PHONE, 'exec-out', 'screencap', '-p'], {
      encoding: 'buffer',
      maxBuffer: 5e7,
    })
    await (await import('node:fs/promises')).writeFile(file, stdout)
  } else await sim('io', PHONE, 'screenshot', file)
  await run('sips', ['--resampleWidth', '400', file])
  pictures.push(file)
}
async function film(file, then) {
  const raw = join(tmpdir(), `phone-${process.pid}.mp4`)
  const there = '/sdcard/phone.mp4'
  const camera = android
    ? spawn(ADB, ['-s', PHONE, 'shell', 'screenrecord', '--time-limit', '30', there], { stdio: 'ignore' })
    : spawn('xcrun', ['simctl', 'io', PHONE, 'recordVideo', '--codec', 'h264', '--force', raw], {
        stdio: 'ignore',
      })
  const ended = new Promise((is) => camera.once('exit', is))
  await rest(1200)
  await then()
  await rest(1500)
  if (android) await adb('shell', 'pkill', '-INT', 'screenrecord')
  else camera.kill('SIGINT')
  await ended
  if (android) await adb('pull', there, raw)
  const { stdout } = await run('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'csv=p=0',
    raw,
  ])
  const start = Math.max(0, Number(stdout) - 2.2)
  const only = FAST ? 'mpdecimate=hi=64*48:lo=64*20:frac=0.02,' : ''
  const how = `fps=${FAST ? 20 : 8},${only}scale=240:-1,tile=8x${FAST ? 4 : 2}`
  await run('ffmpeg', ['-v', 'error', '-y', '-ss', `${start}`, '-i', raw, '-vf', how, '-frames:v', '1', file])
  rmSync(raw, { force: true })
}

/* ---- The steps ---- */

const does = {
  async reload() {
    await js('globalThis.before = true')
    await ask('Page.reload')
    // Not one that's still the page before.
    await until('The page', async () =>
      js('!globalThis.before && !!globalThis.present?.size').catch(() => undefined),
    )
  },
  go: (path) =>
    js(`history.pushState(null, '', ${JSON.stringify(path)}); dispatchEvent({ type: 'popstate' }); 0`),
  async tap(name) {
    const b = await still(name)
    await press(b.x + b.width / 2, b.y + b.height / 2)
  },
  async slide(name) {
    // Its knob. In Arabic it starts on the right.
    const { x, y, width, height, screen } = await still(name)
    const [at, down] = [x + width / 2, y + height / 2]
    await pull(at, down, at < screen / 2 ? screen - 8 : 8, down, 0.7)
  },
  type: (text) =>
    android ? adb('shell', 'input', 'text', text) : run('idb', ['ui', 'text', '--udid', PHONE, text]),
  face: () =>
    android
      ? adb('emu', 'finger', 'touch', '1')
      : sim('spawn', PHONE, 'notifyutil', '-p', 'com.apple.BiometricKit_Sim.pearl.match'),
  async back() {
    if (android) return adb('shell', 'input', 'keyevent', '4')
    const { height } = await seen()
    return pull(8, height / 2, 300, height / 2, 0.25)
  },
  wait: (words) =>
    until(words, async () => {
      const says = bare((await seen()).says)
      return words.split('|').find((w) => says.includes(bare(w)))
    }),
  gone: (words) => until(`Without ${words}`, async () => !bare((await seen()).says).includes(bare(words))),
  shot,
  async busy(seconds) {
    await ask('Profiler.enable')
    await ask('Profiler.start')
    await rest((Number(seconds) || 2) * 1000)
    const { profile } = (await ask('Profiler.stop'))?.result ?? {}
    if (!profile) return 'It gave no answer'
    const { nodes, samples = [], timeDeltas = [] } = profile
    const by = new Map(nodes.map((n) => [n.id, { ...n, all: 0 }]))
    for (const n of nodes) for (const c of n.children ?? []) by.get(c).up = by.get(n.id)
    const took = new Map()
    let [ran, full] = [0, 0]
    samples.forEach((id, i) => {
      // The first two are counted from long before it began.
      const spent = i > 1 ? (timeDeltas[i] ?? 0) : 0
      full += spent
      const names = new Set()
      for (let n = by.get(id); n; n = n.up) {
        const { functionName: is } = n.callFrame
        if (is && !/^[([]/.test(is)) names.add(is)
      }
      if (names.size) ran += spent
      for (const name of names) took.set(name, (took.get(name) ?? 0) + spent)
    })
    const most = [...took].sort((a, b) => b[1] - a[1]).map(([n, t]) => `${(t / 1000).toFixed(0)} ms ${n}`)
    const drawn = most.filter((m) => /ms [A-Z]/.test(m)).slice(0, 24)
    const other = most.filter((m) => !/ms [A-Z]/.test(m)).slice(0, 30)
    const all = Math.round((ran / full) * 100)
    return `${all}% of the time\n    Drawn: ${drawn.join(', ')}\n    Ran: ${other.join(', ')}`
  },
  // Follows each change React makes, down to the components whose own state or context was another one.
  async why(seconds) {
    await js(`(() => {
      const hook = __REACT_DEVTOOLS_GLOBAL_HOOK__
      const was = hook.onCommitFiberRoot
      const all = (globalThis.__why = { times: 0, drawn: 0, by: {}, over: () => (hook.onCommitFiberRoot = was) })
      const nameOf = (f) => f && (f.type?.displayName || f.type?.name || f.type?.type?.name || f.type?.render?.name)
      const place = (f) => {
        const up = []
        for (let p = f; p && up.length < 4; p = p.return) {
          const is = nameOf(p)
          if (is && is !== 'Element' && !up.includes(is)) up.push(is)
        }
        return up.join(' < ')
      }
      const short = (v) => (typeof v === 'object' && v ? (Array.isArray(v) ? '[' + v.length + ']' : '{…}') : String(v).slice(0, 24))
      const told = (a, b) => {
        if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return typeof b === 'number' ? 'a number' : short(b)
        const not = Object.keys(b).filter((k) => a[k] !== b[k])
        const key = b.data && typeof b.data === 'object' && !Array.isArray(b.data) ? ' of {' + Object.keys(b.data).slice(0, 6) + '}' : ''
        return (not.slice(0, 5).join(', ') || 'the same, made anew') + key
      }
      const own = (f) => {
        const [a, b] = [f.alternate.memoizedState, f.memoizedState]
        if (typeof f.type !== 'function' && typeof f.type !== 'object') return
        for (let x = a, y = b, i = 0; x && y && typeof y === 'object' && 'next' in y; x = x.next, y = y.next, i++)
          if (y.queue && x.memoizedState !== y.memoizedState) return 'state: ' + told(x.memoizedState, y.memoizedState)
        for (let c = f.dependencies?.firstContext, i = 0; c; c = c.next, i++) {
          let d = f.alternate.dependencies?.firstContext
          for (let k = 0; k < i && d; k++) d = d.next
          if (d && d.memoizedValue !== c.memoizedValue) return 'context ' + (c.context.displayName ?? i)
        }
      }
      const walk = (f) => {
        for (; f; f = f.sibling) {
          const old = f.alternate
          if (!old) continue
          if (nameOf(f) && f.flags & 1) {
            all.drawn++
            const why = own(f)
            if (why) all.by[place(f) + ' (' + why + ')'] = (all.by[place(f) + ' (' + why + ')'] ?? 0) + 1
          }
          if (f.child !== old.child) walk(f.child)
        }
      }
      hook.onCommitFiberRoot = (id, root, ...more) => {
        all.times++
        walk(root.current.child)
        return was?.call(hook, id, root, ...more)
      }
    })()`)
    await rest((Number(seconds) || 3) * 1000)
    const { times, drawn, by } = await js('(__why.over(), { ...__why, over: 0 })')
    const most = Object.entries(by).sort((a, b) => b[1] - a[1])
    return `${times} changes, ${drawn} components drawn again\n${most
      .slice(0, 25)
      .map(([who, n]) => `    ${n} × ${who}`)
      .join('\n')}`
  },
  names: async () => listed((await seen()).all),
  js,
}

const only = (file) => (file.startsWith('~') ? file.replace('~', homedir()) : file)
try {
  await connect()
  for (let i = 0; i < steps.length; i++) {
    const began = performance.now()
    const cut = (s) => (s.includes('=') ? [s.slice(0, s.indexOf('=')), s.slice(s.indexOf('=') + 1)] : [s])
    const one = ([what, how = '']) =>
      (does[what] ?? fail(`No such step: ${what}`))(what === 'shot' ? only(how) : how)
    const [what, how = ''] = cut(steps[i])
    const next = steps[i + 1]
    const said =
      what === 'film' ? await film(only(how), () => one(cut(steps[++i] ?? 'names'))) : await one([what, how])
    const tells = ['js', 'names', 'busy', 'why', 'wait'].includes(what)
      ? `  ${typeof said === 'string' ? said : JSON.stringify(said)}`
      : ''
    const label = what === 'film' ? `${steps[i - 1]} (${next})` : steps[i]
    console.log(`${(performance.now() - began).toFixed(0).padStart(6)} ms  ${label.slice(0, 80)}${tells}`)
  }
} catch (e) {
  console.log(`STOPPED: ${e.message}`)
  // Where it stands now, beside the pictures before it.
  if (pictures.length) await shot(join(pictures.at(-1), '..', 'stopped.png')).catch(() => undefined)
  const on = await seen().catch(() => undefined)
  if (on) console.log(`On screen: ${listed(on.all)}`)
  process.exitCode = 1
}
if (pictures.length > 1) {
  const all = join(pictures.at(-1), '..', 'all.png')
  rmSync(all, { force: true })
  // It warns of a font it doesn't need, and writes the picture all the same.
  await run('magick', [...pictures, '+append', all]).catch(() => undefined)
  if (existsSync(all)) console.log(`        side by side: ${all}`)
}
for (const w of new Set(wrong)) console.log(`The app said: ${w.slice(0, 400)}`)
socket?.close()
