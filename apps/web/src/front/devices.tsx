/** The three places the wallet lives in, drawn round real pictures of it. */
import type { ReactNode } from 'react'
import { Pic, type Pics } from './pic.tsx'

interface Shows {
  of: Pics
  /** The same screen of a wallet whose old key still works. */
  before?: Pics
  now?: boolean
  /** It stands before the other two. */
  front?: boolean
}
const Screen = ({ of, before, now }: Shows) => (
  <>
    <Pic of={of} now={now} />
    {before && <Pic of={before} className="before" />}
  </>
)

const Mark = () => <img src="/mark.png" alt="" />
export const Browser = (p: Shows) => (
  <div className="t-win" data-front={p.front}>
    <div className="t-top">
      <i />
      <i />
      <i />
      <span className="t-tab">
        <Mark />
        Stillmine
      </span>
      <span className="t-ext">
        <Mark />
      </span>
    </div>
    <Screen {...p} />
  </div>
)
export const Popup = (p: Shows) => (
  <div className="t-pop" data-front={p.front}>
    <Screen {...p} />
  </div>
)

/** The bar a phone has on top. Pictures from a real phone have their own. */
const Bar = () => (
  <div className="t-bar" dir="ltr">
    <span>9:41</span>
    <i />
    <span>
      <svg viewBox="0 0 26 12" aria-hidden="true">
        <rect x=".5" y=".5" width="21" height="11" rx="3.4" fill="none" stroke="currentColor" opacity=".45" />
        <rect x="2" y="2" width="18" height="8" rx="2" fill="currentColor" />
        <path d="M23 4v4c1-.3 1.6-1.1 1.6-2S24 4.3 23 4z" fill="currentColor" opacity=".5" />
      </svg>
    </span>
  </div>
)
export const Phone = ({ children, ...p }: Partial<Shows> & { children?: ReactNode }) => (
  <div className="t-phone" data-front={p.front}>
    {p.of && (
      <>
        <Screen {...p} of={p.of} />
        <Bar />
      </>
    )}
    {children}
  </div>
)
