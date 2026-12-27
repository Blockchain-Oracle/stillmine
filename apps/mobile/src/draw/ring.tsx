/** Something's being waited for: a faint ring with a quarter of it dark, going round. */
import { Circle, Svg } from 'react-native-svg'
import { Moves } from './moves.tsx'
import type { Drawn } from './style.ts'

const THICK = 2
export function Ring({ d, size }: { d: Drawn; size: number }) {
  const r = (size - THICK) / 2
  const round = 2 * Math.PI * r
  const at = { cx: size / 2, cy: size / 2, r, fill: 'none', stroke: d.letters.color, strokeWidth: THICK }
  return (
    <Moves how={d.moves} style={{ width: size, height: size, flexShrink: 0 }}>
      <Svg width={size} height={size}>
        <Circle {...at} strokeOpacity={0.25} />
        <Circle
          {...at}
          strokeDasharray={[round / 4, round]}
          transform={`rotate(-135 ${size / 2} ${size / 2})`}
        />
      </Svg>
    </Moves>
  )
}
