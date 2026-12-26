/** Sites in the same browser have a number of their own kind, so nobody asks our server about them. */
export const NEAR = 'near-'
export const isNear = (site: string) => site.startsWith(NEAR)
