/**
 * The one reader. Asks each network for its newest block about twice a second while anything is waiting, and tells
 * everyone who waits. However many payments run, that's one question, plus one per payment per block.
 */

import type { rpc } from '@stellar/stellar-sdk'
import type { Stellar } from '@stillmine/core/chain'

export type Outcome = Extract<rpc.Api.GetTransactionResponse, { status: 'SUCCESS' | 'FAILED' }> | 'dead'

const PACE = 450
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

export class Blocks {
  private newest = 0
  private readAt = 0
  private waiting = new Map<string, { dies: number; done: (o: Outcome) => void }>()
  private turning = false
  private readonly stellar: Stellar
  constructor(stellar: Stellar) {
    this.stellar = stellar
  }

  /** What became of a transaction. "dead": its time ran out, so those bytes can never land. */
  settled(hash: string, dies: number): Promise<Outcome> {
    return new Promise((done) => {
      this.waiting.set(hash, { dies, done })
      void this.turn()
    })
  }

  /** The newest block, never more than a few seconds old. */
  async now(): Promise<number> {
    if (Date.now() - this.readAt > 4_000)
      this.saw((await this.stellar.ask((s) => s.getLatestLedger())).sequence)
    return this.newest
  }

  private saw(block: number) {
    this.newest = Math.max(this.newest, block)
    this.readAt = Date.now()
  }

  /**
   * Called with every new block for as long as `wanted` says so. It answers how far it read: what it didn't read comes
   * again. `last`: where it was before our server started over.
   */
  each(wanted: () => boolean, block: (from: number, to: number) => Promise<number>, last = 0) {
    this.listener = { wanted, block }
    this.told = last
  }
  private listener?: { wanted: () => boolean; block: (from: number, to: number) => Promise<number> }
  private told = 0
  /** Call it when someone starts listening. */
  wake = () => void this.turn()

  private async turn() {
    if (this.turning) return
    this.turning = true
    let seen = 0
    let telling = false
    while (this.waiting.size || this.listener?.wanted()) {
      try {
        const { sequence } = await this.stellar.ask((s) => s.getLatestLedger())
        this.saw(sequence)
        if (this.listener?.wanted() && sequence > this.told && !telling) {
          telling = true
          // Beside the payments, never before them: how many people are looking mustn't make anyone's payment wait.
          void this.listener
            .block(this.told ? this.told + 1 : sequence, sequence)
            .then((read) => {
              this.told = read
            })
            .catch(() => undefined)
            .finally(() => {
              telling = false
            })
        }
        if (sequence > seen) {
          const all = [...this.waiting].map(([hash, w]) => this.look(hash, w, sequence))
          // Only move on when everyone was answered by a server that has this block.
          if ((await Promise.all(all)).every(Boolean)) seen = sequence
        }
      } catch {
        // No answer is not news. Ask again.
      }
      await wait(this.waiting.size ? PACE : 2 * PACE)
    }
    this.turning = false
    // Nobody listens anymore, so whoever comes next starts at the newest.
    this.told = 0
  }

  private async look(hash: string, w: { dies: number; done: (o: Outcome) => void }, block: number) {
    const found = await this.stellar.ask((s) => s.getTransaction(hash))
    if (found.status !== 'NOT_FOUND') this.finish(hash, w, found)
    else if (Number(found.latestLedgerCloseTime) > w.dies) this.finish(hash, w, 'dead')
    return found.latestLedger >= block
  }

  private finish(hash: string, w: { done: (o: Outcome) => void }, o: Outcome) {
    this.waiting.delete(hash)
    w.done(o)
  }
}
