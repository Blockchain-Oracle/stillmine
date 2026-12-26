/** Asks a public node of another network. They all speak the same way, whatever the network. */
import { TIME } from '../config/index.ts'

/** Their node answered, and it said no. */
export class NodeSaid extends Error {
  override name = 'NodeSaid'
  readonly code: number
  constructor(code: number, message: string) {
    super(message)
    this.code = code
  }
}

/** One after another: any of them can be busy, or gone. */
export async function ask<T>(
  nodes: readonly string[],
  method: string,
  params: unknown[],
  signal?: AbortSignal,
): Promise<T> {
  let last: unknown
  for (const node of nodes) {
    try {
      const late = AbortSignal.timeout(TIME.request)
      const r = await fetch(node, {
        ...{ method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer' },
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        signal: signal ? AbortSignal.any([signal, late]) : late,
      })
      const said = (await r.json()) as { result?: T; error?: { code: number; message: string } }
      if (said.error) throw new NodeSaid(said.error.code, said.error.message)
      if (said.result === undefined) throw new Error(`${r.status}`)
      return said.result
    } catch (e) {
      signal?.throwIfAborted()
      last = e
    }
  }
  throw last
}
