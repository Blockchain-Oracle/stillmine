/** Everything after the story. It's fetched once that stands there. */
import { useEffect } from 'react'
import { Dare } from './dare.tsx'
import { End } from './end.tsx'
import { Key } from './key.tsx'
import { Places } from './places.tsx'
import { Questions } from './questions.tsx'
import { Rail } from './rail.tsx'
import { Only, Usual } from './road.tsx'
import { Tap } from './tap.tsx'

export default function Rest() {
  // A link can lead to one of these, and the browser looked for it before it was there.
  useEffect(() => {
    if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView()
  }, [])
  return (
    <>
      <Only />
      <Key />
      <Usual />
      <Tap />
      <Rail />
      <Places />
      <Dare />
      <Questions />
      <End />
    </>
  )
}
