import { SidebarTrigger } from 'fumadocs-ui/layouts/notebook/slots/sidebar'
import Link from 'next/link'
import type { CSSProperties } from 'react'
import { drawn, ring, shapeOf } from '../../../packages/ui/src/wallet/shape.ts'
import { Alive } from './alive'
import { Clock } from './clock'
import { CANDLES, graph, placeOf, SHOWN, THREADS, thread } from './moves'

/** The parts that are an icon, from the wallet's own set: Phosphor, bold (MIT, github.com/phosphor-icons/core). */
const small = [
  [
    'Prices',
    '/use/market',
    'M244,56v64a12,12,0,0,1-24,0V85l-75.51,75.52a12,12,0,0,1-17,0L96,129,32.49,192.49a12,12,0,0,1-17-17l72-72a12,12,0,0,1,17,0L136,135l67-67H168a12,12,0,0,1,0-24h64A12,12,0,0,1,244,56Z',
  ],
  [
    'Swap',
    '/use/swap-and-earn#swap',
    'M216.49,184.49l-32,32a12,12,0,0,1-17-17L179,188H48a12,12,0,0,1,0-24H179l-11.52-11.51a12,12,0,0,1,17-17l32,32A12,12,0,0,1,216.49,184.49Zm-145-64a12,12,0,0,0,17-17L77,92H208a12,12,0,0,0,0-24H77L88.49,56.49a12,12,0,0,0-17-17l-32,32a12,12,0,0,0,0,17Z',
  ],
  [
    'Earn',
    '/use/swap-and-earn#earn',
    'M255.62,51.65a12,12,0,0,0-11.27-11.27c-53.27-3.13-96.2,13.36-114.84,44.14-12.14,20-12.56,44.17-1.46,67.3a75.14,75.14,0,0,0-12.28,23l-12.66-12.66c7.19-16.77,6.43-34.11-2.4-48.69C86.73,90.36,54.89,78,15.55,80.27A12,12,0,0,0,4.28,91.55C2,130.89,14.36,162.73,37.45,176.71a49.76,49.76,0,0,0,26,7.27,57.54,57.54,0,0,0,22.7-4.87L112,205v23a12,12,0,0,0,24,0V198.51a51.63,51.63,0,0,1,9.49-29.95,76.82,76.82,0,0,0,32.1,7.39,64.91,64.91,0,0,0,33.89-9.46C242.25,147.85,258.76,104.92,255.62,51.65ZM49.88,156.18c-13.19-8-21.18-27.46-21.83-52.13,24.67.65,44.14,8.64,52.13,21.83a26,26,0,0,1,3.63,17L72.48,131.51a12,12,0,0,0-17,17l11.34,11.34A26.27,26.27,0,0,1,49.88,156.18ZM199.05,146c-10.66,6.45-23,7.67-35.81,3.76l37.25-37.24a12,12,0,0,0-17-17l-37.25,37.24C142.37,120,143.59,107.61,150,97c12.7-21,42.65-33,81.32-33H232C232.14,103,220.14,133.18,199.05,146Z',
  ],
  [
    'Safety',
    '/use/safety',
    'M208,36H48A20,20,0,0,0,28,56v56c0,54.29,26.32,87.22,48.4,105.29,23.71,19.39,47.44,26,48.44,26.29a12.1,12.1,0,0,0,6.32,0c1-.28,24.73-6.9,48.44-26.29,22.08-18.07,48.4-51,48.4-105.29V56A20,20,0,0,0,208,36Zm-4,76c0,35.71-13.09,64.69-38.91,86.15A126.28,126.28,0,0,1,128,219.38a126.14,126.14,0,0,1-37.09-21.23C65.09,176.69,52,147.71,52,112V60H204ZM79.51,144.49a12,12,0,1,1,17-17L112,143l47.51-47.52a12,12,0,0,1,17,17l-56,56a12,12,0,0,1-17,0Z',
  ],
] as const

/** Who traded: how far along the hour, how much over or under the line, and the colour of their seal. */
const trades = [
  [11, 40, 'apricot'],
  [30, -48, 'teal'],
  [49, 72, 'indigo'],
  [69, -72, 'sky'],
  [88, 54, 'apricot'],
] as const

/** Somebody's seal, woven the way the wallet does it. */
const Seal = ({ of, ink, lines = 1.6 }: { of: string; ink: string; lines?: number }) => (
  <i className="seal" data-face={ink}>
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <path d={drawn(of, lines > 2, false)} strokeWidth={lines} />
    </svg>
  </i>
)

/** The docs' first page on a phone, laid out like the one screen everybody knows there: widgets, icons and a dock. */
export const Phone = () => (
  <Alive>
    <h1 className="sr-only">Stillmine docs</h1>
    <Link href="/use/long-or-short" className="wide">
      <b>Long or short</b>
      <span>Up to 10×</span>
      <svg className="candles" viewBox="0 0 320 100" preserveAspectRatio="none" aria-hidden="true">
        <g style={{ transform: graph(placeOf(SHOWN - 1)) }}>
          {CANDLES.map(([open, high, low, close], i) => (
            <g
              key={`${open} ${high} ${low} ${close}`}
              data-up={close <= open || undefined}
              style={{ '--i': i } as CSSProperties}
            >
              <path d={`M${i * 10 + 5} ${high}V${low}`} />
              <rect
                x={i * 10 + 1.8}
                width={6.4}
                y={Math.min(open, close)}
                height={Math.max(12, Math.abs(open - close))}
              />
            </g>
          ))}
        </g>
      </svg>
    </Link>
    <Link href="/use/up-or-down">
      <b>Up or Down</b>
      <span>In five minutes</span>
      <i className="turn">
        <svg aria-hidden="true" viewBox="0 0 24 60">
          <path d="M12 22V6M5 13L12 6L19 13" />
          <path d="M12 38V54M5 47L12 54L19 47" />
        </svg>
        <Clock />
      </i>
    </Link>
    <Link href="/use/social">
      <b>Social</b>
      <span>Copy a trade</span>
      <i className="trades">
        {trades.map(([at, by, ink], i) => (
          <i
            key={at}
            data-sold={by < 0 || undefined}
            style={{ '--at': `${at}%`, '--by': `${Math.abs(by) / 2}%`, '--i': i } as CSSProperties}
          >
            <Seal of={`trade ${at}`} ink={ink} lines={2.6} />
            {/* You. */}
            {ink === 'indigo' && (
              <i className="copied">
                <Seal of="you" ink="yellow" lines={2.6} />
              </i>
            )}
          </i>
        ))}
      </i>
    </Link>
    <Link href="/how/old-key">
      <b>Quantum-safe</b>
      <span>Same address</span>
      <i className="big">
        <i className="seal" data-face="yellow">
          <svg aria-hidden="true" viewBox="0 0 100 100">
            {[false, true].map((inside) => (
              <path key={`${inside}`} d={ring(shapeOf('Stillmine'), inside, 7, true).join('')} />
            ))}
          </svg>
        </i>
      </i>
    </Link>
    <Link href="/use/pay">
      <b>Pay and get paid</b>
      <span>Or send a link</span>
      <i className="pay">
        <svg aria-hidden="true" viewBox="0 0 100 60" preserveAspectRatio="none">
          {Array.from({ length: THREADS }, (_, line) => thread(line)).map((d) => (
            <path key={d} d={d} />
          ))}
        </svg>
        <i className="road">
          <i className="coin" />
        </i>
        <Seal of="you" ink="yellow" lines={2.2} />
        <Seal of="a friend" ink="sky" lines={2.2} />
        <em className="got">+5</em>
      </i>
    </Link>
    <nav aria-label="More">
      {small.map(([name, page, d]) => (
        <Link key={name} href={page}>
          <i>
            <svg viewBox="0 0 256 256" aria-hidden="true">
              <path d={d} />
            </svg>
          </i>
          {name}
        </Link>
      ))}
    </nav>
    <div className="dock">
      <Link href="/use/start">
        Make a wallet
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <g>
            {ring({ waves: 9, deep: 0.09, lean: 0.8 }, false, 6).map((d) => (
              <path key={d.slice(0, 12)} d={d} />
            ))}
          </g>
          <path className="arrow" d="M36 50H64M53 39L64 50L53 61" />
        </svg>
      </Link>
      <SidebarTrigger>All pages</SidebarTrigger>
    </div>
  </Alive>
)
