/**
 * Bayo's whole way in, on the finished website, with the biggest Stellar wallet's real extension and its real windows.
 * His words are only ever typed into that extension, the way he did it long ago. Test network only.
 *
 *   EXT=<folder of the built extension> TOOLS=<folder with browser.mjs> OUT=<folder> node prove/connect.ts
 * Needs the site on 5180 and our server on 8787.
 */
import { mkdirSync } from 'node:fs'
import { generateMnemonic } from '@scure/bip39'
import { wordlist } from '@scure/bip39/wordlists/english.js'
import { Account, Asset, Keypair, Operation, TransactionBuilder } from '@stellar/stellar-sdk'
import { secretsOf } from '../src/bring/keys.ts'
import { asOwner, block, carry, leaseEnd, readAccount, send } from '../src/chain/index.ts'
import { address, i128, u32 } from '../src/chain/value.ts'
import { PAPERS } from '../src/config/index.ts'
import { fund, log, must, net, ONE, stellar, XLM } from './kit.ts'

const { EXT, TOOLS, OUT = '/tmp/connect' } = process.env
const { open, sleep } = await import(`${TOOLS}/browser.mjs`)
mkdirSync(OUT, { recursive: true })

const words = generateMnemonic(wordlist, 128)
const [secret] = await secretsOf(words, 1)
const [key, friend] = await Promise.all([
  fund(Keypair.fromRawEd25519Seed(secret as Uint8Array<ArrayBuffer>)),
  fund(),
])
const owner = key.publicKey()
const number = async () => (await readAccount(stellar, owner)).sequence
const classic = async (...operations: Parameters<TransactionBuilder['addOperation']>[0][]) => {
  const t = new TransactionBuilder(new Account(owner, String(await number())), {
    fee: '1000',
    networkPassphrase: net.passphrase,
  })
  for (const o of operations) t.addOperation(o)
  const built = t.setTimeout(60).build()
  built.sign(key)
  return send(stellar, built)
}
const dollars = new Asset('USDC', 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5')
await classic(
  Operation.changeTrust({ asset: dollars }),
  Operation.manageSellOffer({
    selling: Asset.native(),
    buying: dollars,
    amount: '100',
    price: '9',
    offerId: '0',
  }),
)
const lets = {
  contract: XLM,
  function: 'approve',
  args: [
    address(owner),
    address(friend.publicKey()),
    i128(5n * ONE),
    u32(leaseEnd(await block(stellar)) - 1_000),
  ],
  inside: [],
}
await send(stellar, await carry(stellar, key, (await number()) + 1n, lets, [asOwner(lets)]))
log('BAYO', `has used his address for a while: an old offer, and an old permission. ${owner}`)

const b = await open(EXT)
let n = 0
const known = new Set<string>()
try {
  await sleep(1200)
  for (const p of await b.pages()) known.add(p.targetId)
  const w = await b.tab(`chrome-extension://${b.ext}/index.html`)
  known.add(w.targetId)
  const id = (x: string) => `document.querySelector('[data-testid="${x}"]')`
  const tap = async (x: string) => {
    await w.until(`!!${id(x)}`)
    await w.js(`${id(x)}.click()`)
  }
  await w.press('Import wallet')
  await w.until(`!!document.querySelector('#new-password-input')`)
  await w.fill('#new-password-input', 'My-password123')
  await w.fill('#confirm-password-input', 'My-password123')
  await w.js(`document.querySelector('#termsOfUse-input').click()`)
  await sleep(300)
  await w.press('Confirm')
  await w.until(`!!document.querySelector('#MnemonicPhrase-12')`)
  for (const [i, word] of words.split(' ').entries()) await w.fill(`#MnemonicPhrase-${i + 1}`, word)
  await sleep(200)
  await w.press('Import')
  await w.see('all set', 30000)
  await w.send('Page.navigate', { url: `chrome-extension://${b.ext}/index.html#/` })
  await sleep(500)
  await w.send('Page.reload')
  const toTestnet = async () => {
    await tap('account-chip')
    await tap('account-sheet-settings')
    await tap('settings-network-link')
    await w.until(`!!${id('network-settings-select')}`)
    await w.js(
      `(()=>{const e=${id('network-settings-select')};const s=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;const o=[...e.options].find(o=>/Test/.test(o.text));s.call(e,o.value);e.dispatchEvent(new Event('change',{bubbles:true}))})()`,
    )
    await sleep(1500)
  }

  const page = await b.tab('about:blank')
  known.add(page.targetId)
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 1200,
    height: 820,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await page.send('Page.enable')
  await page.send('WebAuthn.enable')
  await page.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      ...{ protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true },
      ...{ hasUserVerification: true, hasPrf: true, isUserVerified: true, automaticPresenceSimulation: true },
    },
  })
  await page.send('Page.navigate', { url: 'http://localhost:5180/app' })
  const shot = async (name: string) => page.shot(`${OUT}/${String(++n).padStart(2, '0')}-${name}.png`)
  /** What the wallet's own window says, and one button in it. */
  const inTheirs = async (name: string, buttons: string[]) => {
    const win = await b.popup(known)
    await win.until(`document.body?.innerText.length>40`)
    await sleep(1300)
    await win.shot(`${OUT}/${String(++n).padStart(2, '0')}-theirs-${name}.png`)
    for (let i = 0; i < 30; i++) {
      for (const y of buttons)
        if (
          await win
            .js(
              `(()=>{const b=[...document.querySelectorAll('button')].find(b=>!b.disabled&&b.innerText.trim()===${JSON.stringify(y)});b?.click();return !!b})()`,
            )
            .catch(() => true)
        )
          return
      await sleep(200)
    }
    throw new Error(`${name}: none of ${buttons.join(', ')} in: ${await win.words()}`)
  }
  const YES = ['Connect', 'Confirm', 'Sign', 'Approve', 'Continue', 'Confirm anyway', 'Connect anyway']
  const NO = ['Cancel', 'Reject', 'Decline']
  /** The number itself, on every frame from here on. */
  const still = async () =>
    page.js(
      `(()=>{window.at=new Set();const f=()=>{const e=document.querySelector('.sc-money'),r=e?.getBoundingClientRect();if(r)at.add([r.x,r.y,r.width].map(v=>v.toFixed(1))+' '+e.innerText.replace(/\\s+/g,''));requestAnimationFrame(f)};f()})()`,
    )

  await page.press('Connect my wallet')
  await page.see('Varial')
  await sleep(700)
  await shot('connect')
  await page.press('Varial')
  await inTheirs('connect-on-the-wrong-network', YES)
  await page.see('is on another network')
  await shot('wrong-network')
  log('SITE', 'says it’s on another network, and nothing is connected')
  await toTestnet()
  await page.press('Varial')
  // It already said yes to this site, so it may not ask again.
  await Promise.race([
    page.see('Your old key is on', 25000),
    inTheirs('connect', YES).then(() => page.see('Your old key is on', 25000)),
  ])
  await page.see('Stellar Lumens')
  await sleep(1200)
  await shot('looking')
  const before = await readAccount(stellar, owner)
  must('looking changed nothing', before.oldKey === 1)
  log('BAYO', 'sees his own money, and nothing has changed')

  await still()
  await page.js(`document.querySelector('.sc-need').click()`)
  await page.see('Turn your old key off?', 40000)
  await sleep(600)
  await shot('six-facts')
  const promised = Number(
    (await page.js(`document.body.innerText.match(/will ask you (\\d+) time/)[1]`)) as string,
  )
  log('SITE', `says his wallet will ask ${promised} times`)
  for (let i = 0; i < 8; i++) {
    if (await page.js(`[...document.querySelectorAll('button')].some(b=>b.innerText.trim()==='Turn it off')`))
      break
    await page.press('See the rest').catch(() => undefined)
    await sleep(500)
  }
  await shot('all-of-it')
  await page.press('Turn it off')
  await page.see('Check your new passkey')
  await shot('new-key')
  const began = Date.now()
  await page.press('Check my passkey')

  let asked = 0
  let refused = false
  for (;;) {
    await page.until(
      `/Open Varial|Same address\\. New key|stopped|halfway|not sure/.test(document.body.innerText)`,
      90000,
    )
    const says = (await page.words()) as string
    if (!says.includes('Open Varial')) break
    const title = (await page.js(`document.querySelector('h1.sc-title').innerText`)) as string
    await sleep(400)
    await shot(`asks-${title.slice(0, 18).replace(/\W+/g, '-')}`)
    await page.press('Open Varial')
    if (!refused) {
      refused = true
      await inTheirs('refused', NO)
      await page.see('You said no in Varial')
      await shot('refused')
      log('BAYO', 'says no the first time, and is told nothing changed')
      await page.press('Open Varial')
    }
    asked++
    await inTheirs(title.slice(0, 18).replace(/\W+/g, '-'), YES)
    log('BAYO', `yes ${asked}: ${title}`)
    await page.until(
      `!document.querySelector('h1.sc-title')||document.querySelector('h1.sc-title').innerText!==${JSON.stringify(title)}||!/Say yes in/.test(document.body.innerText)`,
      60000,
    )
    await sleep(300)
  }
  await page.see('Same address. New key.', 5000)
  log('SITE', `done, ${((Date.now() - began) / 1000).toFixed(0)}s after the new key`)
  await sleep(1900)
  await shot('light')
  must(`it asked as often as it said (${asked} of ${promised})`, asked === promised)
  const places = [...((await page.js(`[...at]`)) as string[])]
  log('SITE', `where the money stood, on every frame: ${JSON.stringify(places)}`)

  const after = await readAccount(stellar, owner)
  must('his old key is at zero', after.oldKey === 0)
  must(
    'the renewals and ways back are there',
    after.signers.filter((s) => s.kind === 'approved').length === PAPERS,
  )
  const kept = (await page.js(
    `(async()=>{const d=await new Promise(r=>{const q=indexedDB.open('stillmine-wallet');q.onsuccess=()=>r(q.result)});return JSON.stringify(await new Promise(r=>{const q=d.transaction('kept').objectStore('kept').get('wallet');q.onsuccess=()=>r(q.result)}),(k,v)=>typeof v==='bigint'?String(v):v)})()`,
  )) as string
  must('nothing of his words is on our page', !words.split(' ').some((x) => kept.includes(`"${x}"`)))
  must('and nothing half made is left', !JSON.parse(kept).making && !JSON.parse(kept).looking)
  await page.press('Open my wallet')
  await sleep(2500)
  await shot('home')
} catch (e) {
  console.log('STOPPED', (e as Error).message.slice(0, 900))
  for (const t of await b.pages()) console.log('  open:', t.url.slice(0, 120))
  process.exitCode = 1
} finally {
  await b.quit()
}
process.exit()
