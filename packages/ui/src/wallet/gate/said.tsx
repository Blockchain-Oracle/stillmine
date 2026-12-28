/** Words that change while the page stays: the old ones go as the new ones come, in room that fits the longest of them. */
import { unbroken } from '../../unbroken.ts'
import { Title } from '../frame.tsx'

export interface Words {
  id: string
  title: string
  says: string
}
export const Said = ({ all, now }: { all: Words[]; now: number }) => (
  <div className="said">
    {all.map(({ id, title, says }, i) => (
      <div key={id} data-now={i === now || undefined} aria-hidden={i !== now}>
        {i === now ? (
          <Title className="gt-title">{unbroken(title)}</Title>
        ) : (
          <p className="gt-title">{unbroken(title)}</p>
        )}
        <p className="gt-say">{says}</p>
      </div>
    ))}
  </div>
)
