/** Reads the dots back out of a small PNG that the phone has drawn itself. RFC 1951 for what's packed, and the PNG standard. */

const LONG = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195,
  227, 258,
]
const FAR = [
  ...[
    1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073,
    4097,
  ],
  ...[6145, 8193, 12_289, 16_385, 24_577],
]
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]
/** How many have each length, and what they stand for, shortest first. */
type Tree = { many: number[]; what: number[] }
function tree(lengths: readonly number[]): Tree {
  const many = Array<number>(16).fill(0)
  for (const l of lengths) if (l) many[l] = (many[l] ?? 0) + 1
  const what = lengths
    .map((l, i) => [l, i] as const)
    .filter(([l]) => l)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .map(([, i]) => i)
  return { many, what }
}
const fixed: [Tree, Tree] = [
  tree(Array.from({ length: 288 }, (_, i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8))),
  tree(Array<number>(30).fill(5)),
]

function unpacked(from: Uint8Array): number[] {
  const out: number[] = []
  // Two bytes say how it was packed.
  let at = 16
  const bits = (n: number) => {
    let is = 0
    for (let i = 0; i < n; i++, at++) is |= (((from[at >> 3] ?? 0) >> (at & 7)) & 1) << i
    return is
  }
  const next = ({ many, what }: Tree) => {
    let [code, first, index] = [0, 0, 0]
    for (let l = 1; l < 16; l++) {
      code |= bits(1)
      const n = many[l] ?? 0
      if (code - first < n) return what[index + code - first] ?? 0
      index += n
      first = (first + n) << 1
      code <<= 1
    }
    throw new Error('Not a picture')
  }
  for (let over = false; !over; ) {
    over = !!bits(1)
    const kind = bits(2)
    if (!kind) {
      at = (at + 7) & ~7
      const n = bits(16)
      bits(16)
      for (let i = 0; i < n; i++) out.push(bits(8))
      continue
    }
    let [letters, back] = fixed
    if (kind === 2) {
      const [a, b, c] = [bits(5) + 257, bits(5) + 1, bits(4) + 4]
      const small = Array<number>(19).fill(0)
      for (let i = 0; i < c; i++) small[ORDER[i] ?? 0] = bits(3)
      const by = tree(small)
      const all: number[] = []
      while (all.length < a + b) {
        const s = next(by)
        if (s < 16) all.push(s)
        else {
          const last = s === 16 ? (all.at(-1) ?? 0) : 0
          for (let n = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); n > 0; n--)
            all.push(last)
        }
      }
      letters = tree(all.slice(0, a))
      back = tree(all.slice(a, a + b))
    }
    for (let s = next(letters); s !== 256; s = next(letters)) {
      if (s < 256) {
        out.push(s)
        continue
      }
      const l = s - 257
      const long = (LONG[l] ?? 0) + (l < 8 || l === 28 ? 0 : bits((l - 4) >> 2))
      const f = next(back)
      const far = (FAR[f] ?? 0) + (f < 4 ? 0 : bits((f - 2) >> 1))
      for (let i = 0; i < long; i++) out.push(out[out.length - far] ?? 0)
    }
  }
  return out
}

/** Red, green, blue and how solid, for every dot. */
export function dotsOf(base64: string): number[] {
  const png = Uint8Array.from(atob(base64.replace(/\s/g, '')), (c) => c.charCodeAt(0))
  const see = new DataView(png.buffer)
  let [wide, deep, each] = [0, 8, 4]
  const packed: number[] = []
  for (let at = 8; at < png.length; ) {
    const n = see.getUint32(at)
    const kind = String.fromCharCode(...png.subarray(at + 4, at + 8))
    if (kind === 'IHDR') {
      wide = see.getUint32(at + 8)
      deep = png[at + 16] ?? 8
      each = png[at + 17] === 2 ? 3 : 4
    } else if (kind === 'IDAT') for (const b of png.subarray(at + 8, at + 8 + n)) packed.push(b)
    at += n + 12
  }
  const raw = unpacked(Uint8Array.from(packed))
  const step = (each * deep) / 8
  const row = wide * step
  const lines: number[][] = []
  // Every line is written as how it differs from what's beside it or over it.
  for (let y = 0; (y + 1) * (row + 1) <= raw.length; y++) {
    const from = y * (row + 1)
    const over = lines[y - 1] ?? []
    const line: number[] = []
    for (let x = 0; x < row; x++) {
      const [a, b, c] = [line[x - step] ?? 0, over[x] ?? 0, x < step ? 0 : (over[x - step] ?? 0)]
      const [pa, pb, pc] = [Math.abs(b - c), Math.abs(a - c), Math.abs(a + b - 2 * c)]
      const near = pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      line.push(((raw[from + 1 + x] ?? 0) + ([0, a, b, (a + b) >> 1, near][raw[from] ?? 0] ?? 0)) & 255)
    }
    lines.push(line)
  }
  const wideOf = deep / 8
  return lines.flatMap((line) =>
    Array.from({ length: wide }, (_, x) =>
      Array.from({ length: 4 }, (_, i) => (i < each ? (line[x * step + i * wideOf] ?? 0) : 255)),
    ).flat(),
  )
}
