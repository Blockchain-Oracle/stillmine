'use client'
import { useEffect, useState } from 'react'

/** Five minutes: a round starts on every one of these marks of the clock, for everybody. */
const ROUND = 300

/** What's left of the round of Up or Down that runs right now. It needs nothing but the phone's own clock. */
export function Clock() {
  const [left, setLeft] = useState<number>()
  useEffect(() => {
    const tick = () => setLeft(ROUND - (Math.floor(Date.now() / 1000) % ROUND))
    tick()
    const every = setInterval(tick, 1000)
    return () => clearInterval(every)
  }, [])
  return (
    <svg aria-hidden="true" className="clock" viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="45" pathLength="1" />
      <circle
        cx="50"
        cy="50"
        r="45"
        pathLength="1"
        style={{ strokeDashoffset: 1 - (left ?? ROUND) / ROUND }}
      />
      <text x="50" y="60.5">
        {left && `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}
      </text>
    </svg>
  )
}
