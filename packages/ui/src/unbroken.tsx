/** Most pages are fetched when they're needed. If one can't be, or breaks, something says so: never a white screen. */
import { Component, type ReactNode } from 'react'

interface Props {
  /** Where they are. Somewhere else, it's tried afresh. */
  at?: string
  instead: ReactNode
  children: ReactNode
}
/** Only a class can do this in React. */
export class Unbroken extends Component<Props, { broken?: boolean }> {
  override state: { broken?: boolean } = {}
  static getDerivedStateFromError = () => ({ broken: true })
  override componentDidUpdate(was: Props) {
    if (this.state.broken && was.at !== this.props.at) this.setState({ broken: false })
  }
  override render = () => (this.state.broken ? this.props.instead : this.props.children)
}
