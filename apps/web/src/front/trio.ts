/**
 * One wallet in three places. Everything here is a share of how wide the group is, so it can be any size. The picture in
 * the browser is 1040 x 720, in the extension 360 x 600, and on the phone 390 x 884.
 */
export type Name = 'win' | 'pop' | 'phone'
/** Where something stands, and how wide it is. */
export interface At {
  x: number
  y: number
  w: number
}
export const NAMES = ['win', 'pop', 'phone'] as const
/** How high each is for how wide it is. */
export const HIGH: Record<Name, number> = { win: 0.7376, pop: 5 / 3, phone: 884 / 390 }
/** Inside the lock: the extension hangs open from the browser, and the phone leans in front. */
export const TOGETHER: Record<Name, At> = {
  win: { x: 0.03, y: 0, w: 0.97 },
  pop: { x: 0.747, y: 0.05, w: 0.235 },
  phone: { x: 0, y: 0.2228, w: 0.235 },
}
/** When the lock lets go, on a computer. */
export const APART: Record<Name, At> = {
  win: { x: 0.25, y: -0.17, w: 0.72 },
  pop: { x: 0.77, y: 0.47, w: 0.24 },
  phone: { x: -0.1, y: 0.29, w: 0.235 },
}
/** How high all three are together. */
export const GROUP = 0.7555
