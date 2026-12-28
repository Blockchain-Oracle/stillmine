/**
 * The logos of the wallets people already have, kept in our own files: one of these is never a letter because a server was
 * slow or a link was old. Every other wallet's comes from itself, or through our server.
 */
import albedo from '../logos/wallets/albedo.png'
import bitget from '../logos/wallets/bitget.png'
import brave from '../logos/wallets/brave.png'
import coinbase from '../logos/wallets/coinbase.png'
import hana from '../logos/wallets/hana.png'
import klever from '../logos/wallets/klever.png'
import lobstr from '../logos/wallets/lobstr.png'
import metamask from '../logos/wallets/metamask.png'
import okx from '../logos/wallets/okx.png'
import onekey from '../logos/wallets/onekey.png'
import phantom from '../logos/wallets/phantom.png'
import rabby from '../logos/wallets/rabby.png'
import rabet from '../logos/wallets/rabet.png'
import rainbow from '../logos/wallets/rainbow.png'
import solflare from '../logos/wallets/solflare.png'
import trust from '../logos/wallets/trust.png'
import varial from '../logos/wallets/varial.png'
import xbull from '../logos/wallets/xbull.png'

const KNOWN: Record<string, string> = {
  ...{ albedo, bitget, brave, coinbase, hana, klever, lobstr, metamask, okx, onekey, phantom, rabby, rabet },
  ...{ rainbow, solflare, trust, varial, xbull },
}
/** By the name it goes by: `Rabby Wallet` and `rabby` are the same one. */
export const knownLogo = (name: string): string | undefined =>
  KNOWN[
    name
      .toLowerCase()
      .replace(/\b(wallet|app|web3)\b/g, '')
      .replace(/[^a-z0-9]/g, '')
  ]
