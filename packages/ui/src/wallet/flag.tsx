/** The logo of a currency or a language: a round flag. Always beside its name, never in place of it. */
import type { Currency } from '@stillmine/core/prefs'
import type { Language } from '@stillmine/core/say'
import aed from '../logos/flags/ae.svg'
import ars from '../logos/flags/ar.svg'
import aud from '../logos/flags/au.svg'
import brl from '../logos/flags/br.svg'
import cad from '../logos/flags/ca.svg'
import chf from '../logos/flags/ch.svg'
import cny from '../logos/flags/cn.svg'
import eur from '../logos/flags/eu.svg'
import gbp from '../logos/flags/gb.svg'
import ghs from '../logos/flags/gh.svg'
import idr from '../logos/flags/id.svg'
import inr from '../logos/flags/in.svg'
import jpy from '../logos/flags/jp.svg'
import kes from '../logos/flags/ke.svg'
import mxn from '../logos/flags/mx.svg'
import ngn from '../logos/flags/ng.svg'
import php from '../logos/flags/ph.svg'
import { SPOKEN } from '../logos/flags/spoken.ts'
import lira from '../logos/flags/tr.svg'
import usd from '../logos/flags/us.svg'
import zar from '../logos/flags/za.svg'

const FLAGS: Record<Currency, string> = {
  ...{ USD: usd, EUR: eur, GBP: gbp, NGN: ngn, KES: kes },
  ...{ GHS: ghs, ZAR: zar, INR: inr, BRL: brl, MXN: mxn },
  ...{ ARS: ars, PHP: php, IDR: idr, TRY: lira, JPY: jpy },
  ...{ CNY: cny, CAD: cad, AUD: aud, CHF: chf, AED: aed },
}
const LOGOS = { ...FLAGS, ...SPOKEN }
export const Flag = ({ of, size = 42 }: { of: Currency | Language; size?: number }) => (
  <span className="wl-logo wl-flag" style={{ width: size, height: size }}>
    <img src={LOGOS[of]} alt="" />
  </span>
)
