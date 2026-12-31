/**
 * Where a message to this browser goes, and the two halves it's locked with. The browser makes all of it.
 *
 * `key`: ours. Missing: only what's there already. `quiet`: a message may come and not be shown. Chrome lets an
 * extension have that, and only when its background asks.
 */
export async function takes(from: PushManager | undefined, key?: string, quiet = false) {
  let to = await from?.getSubscription()
  if (from && key) {
    const ours = bytesOf(key)
    // Made for another key than ours is now, nothing would arrive.
    if (to && !isSame(new Uint8Array(to.options.applicationServerKey ?? new ArrayBuffer(0)), ours)) {
      await to.unsubscribe()
      to = undefined
    }
    to ??= await from.subscribe({ userVisibleOnly: !quiet, applicationServerKey: ours })
  }
  const { endpoint, keys } = to?.toJSON() ?? {}
  return endpoint && keys?.p256dh && keys.auth ? [endpoint, keys.p256dh, keys.auth].join(' ') : undefined
}
const isSame = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i])
const bytesOf = (text: string) =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
