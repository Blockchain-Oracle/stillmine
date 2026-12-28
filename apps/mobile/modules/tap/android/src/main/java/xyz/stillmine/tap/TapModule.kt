package xyz.stillmine.tap

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.nfc.NfcAdapter
import android.nfc.Tag
import android.nfc.cardemulation.CardEmulation
import android.nfc.tech.IsoDep
import android.os.Bundle
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.IOException

/** Milliseconds between two looks at whether the other phone is still there. Quicker ones cut off slow phones. */
private const val STILL_THERE = 1_000
/** And how long it may take to answer once. */
private const val ANSWERS_IN = 1_000

private fun service(context: Context) = ComponentName(context, TapService::class.java)
private fun cards(context: Context) =
  NfcAdapter.getDefaultAdapter(context)?.let { runCatching { CardEmulation.getInstance(it) }.getOrNull() }

/** From here on a touch finds nothing again. */
internal fun hide(context: Context) {
  runCatching { cards(context)?.removeAidsForService(service(context), CardEmulation.CATEGORY_OTHER) }
}

/**
 * Two phones held together. Whoever gets paid is a tag with a link on it, and whoever pays reads it. Both run only
 * between `start` and `stop`, and only while the app is in front.
 */
class TapModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
  private val adapter: NfcAdapter?
    get() = NfcAdapter.getDefaultAdapter(context)
  /** What they're doing on the page. It waits while the app isn't in front. */
  private var doing: (Activity) -> Unit = {}
  private var isDoing = false

  override fun definition() = ModuleDefinition {
    Name("StillmineTap")

    Events("onTap")

    // What an app that was closed in the middle of it may have left behind.
    OnCreate { appContext.reactContext?.let(::hide) }

    Function("can") {
      val has = context.packageManager
      mapOf(
        "gives" to (adapter != null && has.hasSystemFeature(PackageManager.FEATURE_NFC_HOST_CARD_EMULATION)),
        "takes" to (adapter != null),
        "tags" to false,
        "on" to (adapter?.isEnabled == true),
      )
    }

    /** `gives`: the link that whoever pays is after. Without one, this is the phone that pays. */
    AsyncFunction("start") { gives: String?, _: Int, _: Boolean ->
      end()
      isDoing = true
      doing = if (gives == null) ::look else { activity -> show(activity, gives) }
      appContext.currentActivity?.let(doing)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("stop") { _: Boolean -> end() }.runOnQueue(Queues.MAIN)

    Function("settings") {
      (appContext.currentActivity ?: throw Exceptions.MissingActivity())
        .startActivity(Intent(Settings.ACTION_NFC_SETTINGS))
    }

    OnActivityEntersForeground { if (isDoing) appContext.currentActivity?.let(doing) }
    OnActivityEntersBackground { appContext.currentActivity?.let(::rest) }
    OnDestroy { end() }
  }

  private fun end() {
    isDoing = false
    doing = {}
    appContext.currentActivity?.let(::rest) ?: run {
      TapService.file = null
      appContext.reactContext?.let(::hide)
    }
  }

  /** Neither a tag nor a reader any more. */
  private fun rest(activity: Activity) {
    TapService.file = null
    runCatching { cards(activity)?.unsetPreferredService(activity) }
    hide(activity)
    runCatching { adapter?.disableReaderMode(activity) }
  }

  private fun show(activity: Activity, link: String) {
    TapService.file = TapFile(link) { sendEvent("onTap", mapOf("is" to "given")) }
    val cards = cards(activity) ?: return
    cards.registerAidsForService(service(activity), CardEmulation.CATEGORY_OTHER, listOf(LIVE))
    // Whatever else is on this phone, the page in front is the one that answers.
    runCatching { cards.setPreferredService(activity, service(activity)) }
  }

  private fun look(activity: Activity) {
    // Android's own sound would come for every card and tag that's near. Ours is felt, and only when two phones meet.
    val quiet = NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK or NfcAdapter.FLAG_READER_NO_PLATFORM_SOUNDS
    val flags = NfcAdapter.FLAG_READER_NFC_A or NfcAdapter.FLAG_READER_NFC_B or quiet
    val extras = Bundle().apply { putInt(NfcAdapter.EXTRA_READER_PRESENCE_CHECK_DELAY, STILL_THERE) }
    runCatching { adapter?.enableReaderMode(activity, ::read, flags, extras) }
  }

  private fun read(tag: Tag) {
    val link =
      try {
        IsoDep.get(tag)?.use {
          it.connect()
          it.timeout = ANSWERS_IN
          linkFrom(it::transceive)
        }
      } catch (_: IOException) {
        // Pulled away too soon. They hold them together again.
        return
      } catch (_: SecurityException) {
        // The same, as newer Androids say it: this one isn't there any more, or another came in its place.
        return
      }
    sendEvent("onTap", if (link == null) mapOf("is" to "wrong") else mapOf("is" to "got", "text" to link))
  }
}
