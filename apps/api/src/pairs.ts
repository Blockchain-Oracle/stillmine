/** Where a new device leaves its code for the one that lets it in. Kept in memory, for a quarter of an hour. */
import type { PairedCode } from '@stillmine/core/change'
import { TIME } from '@stillmine/core/config'

/** One code is about 12 kB. */
const MOST = 2_000
const EACH = 20
/** More for the wider places a visitor is at, which neighbours share. */
const WIDER = 2

export class Pairs {
  private readonly all = new Map<string, { code: PairedCode; by: string[]; until: number }>()

  at(place: string): PairedCode | undefined {
    const p = this.all.get(place)
    return p && p.until > Date.now() ? p.code : undefined
  }

  /** The first one stays, so nobody can push in later. Leaving the same one twice is fine. */
  leave(place: string, code: PairedCode, by: string[]): boolean | 'full' {
    const now = Date.now()
    for (const [k, p] of this.all) if (p.until <= now) this.all.delete(k)
    const there = this.at(place)
    if (there) return there.mark === code.mark
    const from = (b: string) => [...this.all.values()].filter((p) => p.by.includes(b)).length
    if (this.all.size >= MOST || by.some((b, i) => from(b) >= EACH * WIDER ** i)) return 'full'
    this.all.set(place, { code, by, until: now + TIME.pairing })
    return true
  }
}
