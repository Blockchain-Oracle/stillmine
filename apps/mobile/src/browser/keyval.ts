/** What a browser keeps in its own database, kept in the phone's. The same few words as the library the web uses. */
import Storage from 'expo-sqlite/kv-store'

export interface Store {
  name: string
  queue: Promise<unknown>
}
export const createStore = (db: string, store: string): Store => ({
  name: `${db}/${store}/`,
  queue: Promise.resolve(),
})

/** Whole numbers too long for plain text, and bytes, are written down as what they are. */
const write = (_: string, v: unknown) =>
  typeof v === 'bigint'
    ? { $: 'n', v: `${v}` }
    : v instanceof Uint8Array
      ? { $: 'b', v: Array.from(v, (n) => n.toString(16).padStart(2, '0')).join('') }
      : v
const back = (_: string, v: { $?: string; v?: string } | null) =>
  v?.$ === 'n' && v.v
    ? BigInt(v.v)
    : v?.$ === 'b'
      ? Uint8Array.from(v.v?.match(/../g) ?? [], (h) => Number.parseInt(h, 16))
      : v
const from = <T>(t: string | null): T | undefined => (t === null ? undefined : (JSON.parse(t, back) as T))

export const get = async <T>(key: string, s: Store) => from<T>(await Storage.getItem(s.name + key))
export const set = async (key: string, v: unknown, s: Store) =>
  v === undefined ? del(key, s) : Storage.setItem(s.name + key, JSON.stringify(v, write))
export const del = async (key: string, s: Store) => {
  await Storage.removeItem(s.name + key)
}
export async function values<T>(s: Store): Promise<T[]> {
  const mine = (await Storage.getAllKeys()).filter((k) => k.startsWith(s.name))
  const all = await Promise.all(mine.map((k) => Storage.getItem(k)))
  return all.flatMap((t) => from<T>(t) ?? [])
}
/** One at a time, or two that read the same thing would each write over what the other did. */
export function update<T>(key: string, f: (was: T | undefined) => T, s: Store): Promise<void> {
  const work = async () => set(key, f(await get<T>(key, s)), s)
  const mine = s.queue.then(work, work)
  s.queue = mine.catch(() => undefined)
  return mine
}
