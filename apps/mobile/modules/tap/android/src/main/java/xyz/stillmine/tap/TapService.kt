package xyz.stillmine.tap

import android.nfc.cardemulation.HostApduService
import android.os.Bundle

/** What this phone is to a reader while they're on the page for it, and nothing at all otherwise. */
class TapService : HostApduService() {
  override fun processCommandApdu(asks: ByteArray, extras: Bundle?): ByteArray {
    val now = file
    if (now == null) {
      // Android closed the app before it could clean up. That happens here, and nobody notices.
      hide(this)
      return NOT_FOUND
    }
    return now.answer(asks)
  }

  override fun onDeactivated(reason: Int) {
    file?.left()
  }

  internal companion object {
    /** The link that's given to whoever touches this phone. */
    @Volatile var file: TapFile? = null
  }
}
