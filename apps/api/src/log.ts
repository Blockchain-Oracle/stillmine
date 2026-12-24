/** One line per event. Never an approval, a secret or a whole address. */
export const log = (at: string, what: Record<string, unknown> = {}) =>
  console.log(JSON.stringify({ at, time: new Date().toISOString(), ...what }))
