declare module '*.svg' {
  const url: string
  export default url
}
declare module '*.png' {
  const url: string
  export default url
}
/** One language's sentences, as every builder of ours hands them over. */
declare module '*.po' {
  import type { Messages } from '@lingui/core'
  export const messages: Messages
}
declare module '*.css'
declare module '*.webp' {
  const url: string
  export default url
}
