import type { ReactNode } from 'react'

/**
 * The pictures of how it works, in the wallet's own colours by day and by night. Each is drawn twice: lying down, and
 * standing up for a phone. An address is lit when nobody but its owner can move what's in it, as it is in the wallet.
 */

const W = 138
const H = 64

function Box(p: {
  x: number
  y: number
  w?: number
  h?: number
  name: string
  says: string
  is?: 'lit' | 'grey'
}) {
  const { x, y, w = W, h = H, is } = p
  const middle = x + w / 2
  return (
    <g className={is}>
      <rect x={x} y={y} width={w} height={h} rx={16} />
      <text x={middle} y={y + h / 2 - 5} className="name">
        {p.name}
      </text>
      <text x={middle} y={y + h / 2 + 14}>
        {p.says}
      </text>
    </g>
  )
}

/** Things that belong together, with whose they are. */
const Around = ({ x, y, w, h, name }: { x: number; y: number; w: number; h: number; name: string }) => (
  <g className="around">
    <rect x={x} y={y} width={w} height={h} rx={26} />
    <text x={x + 18} y={y + 26}>
      {name}
    </text>
  </g>
)

const Way = ({ d }: { d: string }) => <path d={d} className="way" />

/** A way that's shut: the line stops at a cross. */
const Shut = ({ d, x, y }: { d: string; x: number; y: number }) => (
  <g className="shut">
    <path d={d} />
    <path d={`M${x - 5} ${y - 5}l10 10m0 -10l-10 10`} />
  </g>
)

const Say = ({ x, y, at, children }: { x: number; y: number; at?: 'start'; children: string }) => (
  <text x={x} y={y} className="say" textAnchor={at}>
    {children}
  </text>
)

function Sheet({
  w,
  h,
  name,
  children,
}: {
  w: number
  h: number
  name: 'lies' | 'stands'
  children: ReactNode
}) {
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={name} aria-hidden="true">
      {/* Named per sheet: a browser takes neither from one that isn't shown. */}
      <defs>
        <marker
          id={`point-${name}`}
          viewBox="0 0 8 8"
          refX="7"
          refY="4"
          markerWidth="8"
          markerHeight="8"
          orient="auto"
        >
          <path d="M1 1l6 3l-6 3" className="point" />
        </marker>
        <radialGradient id={`lit-${name}`} cx=".5" cy=".45" r=".8">
          <stop stopColor="var(--color-lamp-core)" />
          <stop offset=".6" stopColor="var(--color-lamp)" />
          <stop offset="1" stopColor="var(--color-lamp-edge)" />
        </radialGradient>
      </defs>
      {children}
    </svg>
  )
}

const system = (
  <>
    <Sheet w={902} h={318} name="lies">
      <Around x={1} y={1} w={170} h={226} name="Your device" />
      <Box x={17} y={44} name="Passkey" says="face or finger" />
      <Way d="M86 108v36" />
      <Box x={17} y={146} name="Your key" says="made, used, wiped" />
      <Way d="M155 178h95" />
      <Say x={211} y={168}>
        approval
      </Say>
      <Box x={252} y={146} name="Our server" says="pays the fee" />
      <Way d="M390 178h58" />
      <Around x={432} y={1} w={332} h={226} name="Stellar" />
      <Box x={450} y={146} name="Your guard" says="checks it" />
      <Way d="M588 178h20" />
      <Box x={610} y={146} name="Your address" says="same as before" is="lit" />
      <Box x={610} y={36} name="Your old key" says="counts for nothing" is="grey" />
      <Shut d="M679 100v14" x={679} y={123} />
      <Way d="M748 178h42" />
      <Box x={792} y={146} w={109} name="Anyone" says="you pay" />
      <Way d="M598 227v44q0 14 -14 14H100q-14 0 -14 -14v-42" />
      <Say x={342} y={306}>
        What really happened. Your device asks Stellar, not us.
      </Say>
    </Sheet>
    <Sheet w={340} h={598} name="stands">
      <Around x={1} y={1} w={338} h={122} name="Your device" />
      <Box x={17} y={42} name="Passkey" says="face or finger" />
      <Way d="M155 74h28" />
      <Box x={185} y={42} name="Your key" says="made, used, wiped" />
      <Way d="M254 106v52" />
      <Say x={214} y={146}>
        approval
      </Say>
      <Box x={185} y={160} name="Our server" says="pays the fee" />
      <Way d="M254 224v62" />
      <Around x={1} y={246} w={338} h={248} name="Stellar" />
      <Box x={185} y={288} name="Your guard" says="checks it" />
      <Way d="M254 352v50" />
      <Box x={185} y={404} name="Your address" says="same as before" is="lit" />
      <Box x={17} y={404} name="Your old key" says="counts for nothing" is="grey" />
      <Shut d="M155 436h8" x={171} y={436} />
      <Way d="M254 468v62" />
      <Box x={185} y={532} name="Anyone" says="you pay" />
      <Way d="M86 246v-121" />
      <Say x={98} y={186} at="start">
        what really
      </Say>
      <Say x={98} y={202} at="start">
        happened
      </Say>
    </Sheet>
  </>
)

const before = (x: number, y: number, w: number) => (
  <g transform={`translate(${x} ${y})`}>
    <Around x={1} y={1} w={w} h={136} name="Before" />
    <Box x={20} y={48} name="Your old key" says="can do everything" />
    <Way d={`M158 80h${w - 178 - W}`} />
    <Box x={w - 18 - W} y={48} name="Your address" says="public to all" is="grey" />
  </g>
)

const change = (
  <>
    <Sheet w={872} h={234} name="lies">
      {before(0, 0, 354)}
      <Way d="M358 69h22" />
      <Around x={385} y={1} w={486} h={232} name="After" />
      <Box x={403} y={48} name="Your new key" says="quantum-safe" />
      <Way d="M541 80h17" />
      <Box x={560} y={48} name="Your guard" says="checks it" />
      <Way d="M698 80h15" />
      <Box x={715} y={48} name="Your address" says="same as before" is="lit" />
      <Shut d="M784 152v-14" x={784} y={128} />
      <Box x={715} y={152} name="Your old key" says="counts for nothing" is="grey" />
      <Box x={403} y={152} w={295} name="Agreed to ahead" says="4 renewals, 2 ways in for changes" />
    </Sheet>
    <Sheet w={340} h={520} name="stands">
      {before(0, 0, 338)}
      <Way d="M170 141v20" />
      <Around x={1} y={166} w={338} h={352} name="After" />
      <Box x={101} y={196} name="Your new key" says="quantum-safe" />
      <Way d="M170 260v14" />
      <Box x={101} y={276} name="Your guard" says="checks it" />
      <Way d="M170 340q0 12 60 12q24 0 24 6" />
      <Box x={185} y={360} name="Your address" says="same as before" is="lit" />
      <Box x={17} y={360} name="Your old key" says="counts for nothing" is="grey" />
      <Shut d="M155 392h8" x={171} y={392} />
      <Box x={17} y={438} w={306} name="Agreed to ahead" says="4 renewals, 2 ways in for changes" />
    </Sheet>
  </>
)

/** Days, from the wallet's own numbers: each lasts 173.6, and a new one starts every 160. */
const LASTS = 173.6
const EVERY = 160
const ends = Math.round(4 * EVERY + LASTS)
function time(w: number, name: 'lies' | 'stands') {
  const across = (days: number) => (days / (ends + 1)) * w
  const row = 34
  return (
    <Sheet w={w} h={5 * row + 40} name={name}>
      {[0, 1, 2, 3, 4].map((n) => (
        <g key={n} className={n ? 'turn' : 'turn first'}>
          <rect x={across(n * EVERY)} y={n * row} width={across(LASTS)} height={24} rx={12} />
          {name === 'lies' && (
            <text x={across(n * EVERY + LASTS / 2)} y={n * row + 16}>
              {n ? `Renewal ${n}` : 'The switch'}
            </text>
          )}
        </g>
      ))}
      <path d={`M0 ${5 * row + 8}H${w}`} />
      <Say x={0} y={5 * row + 30} at="start">
        Today
      </Say>
      {name === 'lies' && (
        <Say x={across(EVERY)} y={5 * row + 30}>
          160 days
        </Say>
      )}
      <text x={w} y={5 * row + 30} className="say" textAnchor="end">
        {ends} days
      </text>
    </Sheet>
  )
}

const DRAWN = {
  system,
  change,
  renewals: (
    <>
      {time(872, 'lies')}
      {time(340, 'stands')}
    </>
  ),
}

/** `alt` says all of it in words, for whoever can't see it and for the files that AI tools read. */
export const Drawing = ({ of, alt }: { of: keyof typeof DRAWN; alt: string }) => (
  <figure className="not-prose drawing my-9" role="img" aria-label={alt}>
    {DRAWN[of]}
  </figure>
)
