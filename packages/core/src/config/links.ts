/** Where our own things are. On their own, so a page that only links to them doesn't load the wallet's settings. */

/** The wallet on the web, at an address of its own. */
export const WALLET = 'https://wallet.stillmine.xyz'
/**
 * What links for somebody else begin with: to let a new device in, to pay, to be paid. Our phone app opens these itself,
 * and our website sends everybody else on to the wallet.
 */
export const WEB = 'https://stillmine.xyz/app'
export const DOCS = 'https://docs.stillmine.xyz'
/** All of it, for whoever wants to read it or run it without us. */
export const SOURCE = 'https://github.com/Blockchain-Oracle/stillmine'
/** Where we post what's new. */
export const X = 'https://x.com/StillmineWallet'
/** Our one-minute video: where YouTube shows it, and its player for a page of ours, the only thing we let into a frame. */
export const VIDEO = {
  page: 'https://youtu.be/7dgOCnrXOuU',
  plays: 'https://www.youtube-nocookie.com/embed/7dgOCnrXOuU',
}
/** The newest of every app, made from that by GitHub. The link to a file never changes. */
export const RELEASES = `${SOURCE}/releases/latest`
export const ANDROID = `${RELEASES}/download/stillmine.apk`
/** The public record, where anybody reads an address or a payment without us. */
export const EXPLORER = {
  mainnet: 'https://stellar.expert/explorer/public',
  testnet: 'https://stellar.expert/explorer/testnet',
}
