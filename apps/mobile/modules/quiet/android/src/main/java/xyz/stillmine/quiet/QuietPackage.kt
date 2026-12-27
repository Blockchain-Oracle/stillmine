package xyz.stillmine.quiet

import android.app.Activity
import android.content.Context
import android.os.Build
import android.os.Bundle
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener

/**
 * The list of open apps shows none of somebody's money. A picture of a page can still be taken, because people share
 * their code that way. Older phones than Android 13 can't tell the two apart, so there it stays as it is.
 */
class QuietPackage : Package {
  override fun createReactActivityLifecycleListeners(context: Context): List<ReactActivityLifecycleListener> =
    listOf(object : ReactActivityLifecycleListener {
      override fun onCreate(activity: Activity, savedInstanceState: Bundle?) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) activity.setRecentsScreenshotEnabled(false)
      }
    })
}
