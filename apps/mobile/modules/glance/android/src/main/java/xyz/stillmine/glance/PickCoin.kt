package xyz.stillmine.glance

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.content.res.Configuration
import android.graphics.ColorMatrixColorFilter
import android.graphics.Outline
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.view.WindowInsetsController
import android.widget.ArrayAdapter
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ListView
import android.widget.TextView
import androidx.core.content.res.ResourcesCompat

/** Which of the coins they watch this widget is about. Without a press here it's the first one. */
class PickCoin : Activity() {
  private val dp get() = resources.displayMetrics.density
  private fun words(size: Float, name: String) = TextView(this).apply {
    setTextSize(TypedValue.COMPLEX_UNIT_SP, size)
    setTextColor(getColor(R.color.glance_ink))
    val id = resources.getIdentifier(name, "font", packageName)
    if (id != 0) typeface = runCatching { ResourcesCompat.getFont(context, id) }.getOrNull()
    maxLines = 1
  }

  override fun onCreate(saved: Bundle?) {
    super.onCreate(saved)
    val id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
    val done = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
    // Gone back without a press, the widget is there all the same.
    setResult(RESULT_OK, done)
    if (id == AppWidgetManager.INVALID_APPWIDGET_ID) return finish()
    val says = Says(this)
    val now = picked(this, id) ?: says.stars.firstOrNull()?.id
    val side = (20 * dp).toInt()
    val page = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      layoutDirection = if (says.right) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
      setBackgroundColor(getColor(R.color.glance_page))
      fitsSystemWindows = true
    }
    page.addView(words(24f, "geist_600semi_bold").apply {
      text = says.pick ?: getString(R.string.glance_pick)
      textAlignment = View.TEXT_ALIGNMENT_VIEW_START
      setPadding(side, side, side, (10 * dp).toInt())
    })
    val list = ListView(this).apply {
      divider = null
      adapter = object : ArrayAdapter<Says.Star>(context, 0, says.stars) {
        override fun getView(at: Int, old: View?, all: ViewGroup): View {
          val star = getItem(at)!!
          val size = (32 * dp).toInt()
          return LinearLayout(context).apply {
            gravity = Gravity.CENTER_VERTICAL
            minimumHeight = (56 * dp).toInt()
            setPadding(side, 0, side, 0)
            addView(ImageView(context).apply {
              says.logo(context, star.id)?.let(::setImageBitmap)
              // Stellar's is black, and on a dark page it's the white one.
              if (star.id == "native" && isDark) colorFilter = turned
              clipToOutline = true
              outlineProvider = round
            }, LinearLayout.LayoutParams(size, size).apply { marginEnd = (12 * dp).toInt() })
            addView(
              words(17f, "geist_500medium").apply { text = star.name ?: star.id },
              LinearLayout.LayoutParams(0, -2, 1f),
            )
            isActivated = star.id == now
            if (star.id == now) addView(ImageView(context).apply {
              setImageResource(R.drawable.glance_tick)
              contentDescription = getString(R.string.glance_now)
            })
          }
        }
      }
      setOnItemClickListener { _, _, at, _ ->
        kept(context).edit().putString("coin $id", says.stars[at].id).apply()
        OneCoin().show(context, id)
        Asks.now(context)
        finish()
      }
    }
    page.addView(list, LinearLayout.LayoutParams(-1, 0, 1f))
    setContentView(page)
    if (!isDark && android.os.Build.VERSION.SDK_INT >= 30) {
      val dark = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
      window.insetsController?.setSystemBarsAppearance(dark, dark)
    }
  }
  private val round = object : ViewOutlineProvider() {
    override fun getOutline(view: View, outline: Outline) = outline.setOval(0, 0, view.width, view.height)
  }
  private val turned = ColorMatrixColorFilter(
    floatArrayOf(-1f, 0f, 0f, 0f, 255f, 0f, -1f, 0f, 0f, 255f, 0f, 0f, -1f, 0f, 255f, 0f, 0f, 0f, 1f, 0f),
  )
  private val isDark
    get() = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
}
