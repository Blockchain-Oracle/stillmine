/**
 * Whose wallet 24 backup words open, asked of Stellar the way a new device asks. Prints its address, or null. The walks
 * hand it the words they read off the page. Test network only.
 */
import { sealingKey, signingKey } from '../src/keys/derive.ts'
import { secretIn } from '../src/keys/words.ts'
import { find } from '../src/make/index.ts'
import { stellar } from './kit.ts'

const secret = secretIn(process.argv[2] ?? '')
if (!secret) throw new Error('Not 24 words')
const found = await find(stellar, { signing: signingKey(secret), sealing: sealingKey(secret) })
console.log(JSON.stringify(found?.done ? found.owner : null))
