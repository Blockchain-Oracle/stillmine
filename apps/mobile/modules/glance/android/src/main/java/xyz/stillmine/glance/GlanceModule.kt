package xyz.stillmine.glance

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * The widget is drawn while the app is closed. What it may know is left for it here: which coins, in which language and
 * money. Never an address or a balance.
 */
class GlanceModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("StillmineGlance")

    Function("share") { says: String ->
      appContext.reactContext?.takeIf { kept(it).getString("says", null) != says }?.let {
        kept(it).edit().putString("says", says).apply()
        Asks.now(it)
      }
      Unit
    }

    // The home screen is what they see next.
    OnActivityEntersBackground {
      appContext.reactContext?.let(Asks::now)
    }
  }
}
