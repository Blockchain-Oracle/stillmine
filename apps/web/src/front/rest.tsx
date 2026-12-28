/** Below the phone. Nobody sees it first, so it's fetched after what they do. */
import { End } from './end.tsx'
import { Questions } from './questions.tsx'
import { Runs } from './runs.tsx'
import { Why } from './why.tsx'

export default function Rest() {
  return (
    <>
      <Why />
      <Runs />
      <Questions />
      <End />
    </>
  )
}
