/** What changes and what doesn't, one line for each. The picture above says the rest. */
import type { ReactNode } from 'react'
import type { Icon } from '../../icons.tsx'

export const Facts = ({ children }: { children: ReactNode }) => <dl className="gt-facts">{children}</dl>
export const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <div>
    <dt>{name}</dt>
    <dd>{children}</dd>
  </div>
)

/** Something they have to do or know first. */
export const Todo = ({
  Icon,
  title,
  text,
  all,
}: {
  Icon: Icon
  title: string
  text?: string | undefined
  all: string[]
}) => (
  <li>
    <span className="gt-mark" aria-hidden="true">
      <Icon size={20} />
    </span>
    <div>
      <h2>{title}</h2>
      {text && <p>{text}</p>}
      {!!all.length && (
        <ul>
          {all.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      )}
    </div>
  </li>
)
