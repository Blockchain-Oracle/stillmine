/** Most pages are fetched when they're needed. If one can't be, or breaks, something says so: never a white screen. */
import { Component, type ReactNode } from 'react'

interface Props {
  /** Where they are. Somewhere else, it's tried afresh. */
  at?: string
  instead: ReactNode
  children: ReactNode
}
const KEY = 'stillmine-again'
/** Only a class can do this in React. */
export class Unbroken extends Component<Props, { broken?: boolean }> {
  override state: { broken?: boolean } = {}
  static getDerivedStateFromError = () => ({ broken: true })
  /** A new version takes the old one's files away, and a page left open asks for them. So it starts again, by itself, once. */
  override componentDidCatch() {
    const tries = globalThis.sessionStorage
    if (!tries || !navigator.onLine || Date.now() - Number(tries.getItem(KEY)) < 60_000) return
    tries.setItem(KEY, `${Date.now()}`)
    location.reload()
  }
  override componentDidUpdate(was: Props) {
    if (this.state.broken && was.at !== this.props.at) this.setState({ broken: false })
  }
  override render = () => (this.state.broken ? this.props.instead : this.props.children)
}
