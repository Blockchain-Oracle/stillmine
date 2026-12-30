package xyz.stillmine.glance

import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import kotlin.concurrent.thread

private val ROWS = listOf(
  R.id.glance_row_1, R.id.glance_row_2, R.id.glance_row_3, R.id.glance_row_4, R.id.glance_row_5, R.id.glance_row_6,
)
private val SHEETS = listOf(
  R.id.glance_colours, R.id.glance_ink, R.id.glance_soft, R.id.glance_faint, R.id.glance_up, R.id.glance_down,
)

/** Which coin the widget with this number shows, if they picked one. */
internal fun picked(context: Context, id: Int) = kept(context).getString("coin $id", null)

/** Draws one widget with the prices we have, and says which coins it shows. */
internal abstract class Glance : AppWidgetProvider() {
  abstract fun coins(context: Context, says: Says, id: Int): List<String>
  /** So many as rows. 0: it's one coin. */
  abstract fun rows(size: Pair<Float, Float>): Int

  /** Android tells both ways round at once: upright it's as narrow and as high as it gets. */
  fun size(context: Context, id: Int): Pair<Float, Float> {
    val has = AppWidgetManager.getInstance(context).getAppWidgetOptions(id)
    val lies = context.resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE
    val w = has.getInt(if (lies) AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH else AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH)
    val h = has.getInt(if (lies) AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT else AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT)
    return (if (w > 0) w.toFloat() else 160f) to (if (h > 0) h.toFloat() else 160f)
  }

  fun show(context: Context, id: Int) {
    val says = Says(context)
    val size = size(context, id)
    val rows = rows(size)
    val prices = says.last(context, coins(context, says, id), rows)?.takeIf { it.coins.isNotEmpty() }
    val on = Drawing(context, says, size.first, size.second)
    when {
      prices == null -> on.nothing()
      rows == 0 -> on.one(prices.coins.first(), prices.at)
      else -> on.rows(prices, rows)
    }
    val drawn = on.drawn
    val views = RemoteViews(context.packageName, R.layout.glance)
    for (sheet in SHEETS) views.setImageViewBitmap(sheet, drawn[sheet])
    for ((i, row) in ROWS.withIndex()) {
      // Before there are prices, a press opens the app.
      val coin = prices?.coins?.getOrNull(i)
      val shown = i == 0 || coin != null && i < rows
      views.setViewVisibility(row, if (shown) View.VISIBLE else View.GONE)
      if (!shown) continue
      views.setContentDescription(row, coin?.let { listOfNotNull(it.name, it.price, it.change).joinToString() } ?: says.none)
      val to = if (coin == null) "stillmine://" else "stillmine://coin/${Uri.encode(coin.id)}"
      val open = Intent(Intent.ACTION_VIEW, Uri.parse(to)).setPackage(context.packageName)
      views.setOnClickPendingIntent(row, PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE))
    }
    AppWidgetManager.getInstance(context).updateAppWidget(id, views)
  }

  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    for (id in ids) show(context, id)
    Asks.now(context)
  }
  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, has: Bundle) {
    show(context, id)
    // A larger one shows more coins than we asked for.
    Asks.now(context)
  }
  override fun onDeleted(context: Context, ids: IntArray) {
    kept(context).edit().apply { for (id in ids) remove("coin $id") }.apply()
  }
  override fun onDisabled(context: Context) = Asks.stopIfNobodyLooks(context)
}

/** One coin, with its whole day. */
internal class OneCoin : Glance() {
  override fun coins(context: Context, says: Says, id: Int) =
    listOf(picked(context, id) ?: says.stars.firstOrNull()?.id ?: "BTC")
  override fun rows(size: Pair<Float, Float>) = 0
}

/** The ones they watch, as many as fit. */
internal class Coins : Glance() {
  override fun coins(context: Context, says: Says, id: Int) = says.stars.take(ROWS.size).map { it.id }
  override fun rows(size: Pair<Float, Float>) =
    ((size.second - Drawing.TOP - Drawing.FOOT) / 42).toInt().coerceIn(1, ROWS.size)
}

/**
 * Asks for new prices while the app is closed: at once, and then every quarter of an hour while there's a widget on the
 * home screen and a connection. Android decides when exactly.
 */
class Asks : JobService() {
  override fun onStartJob(job: JobParameters): Boolean {
    thread {
      val ok = runCatching {
        eachOf(this) { glance, id ->
          val says = Says(this)
          says.ask(this, glance.coins(this, says, id), glance.rows(glance.size(this, id))).also { glance.show(this, id) }
        }.all { it }
      }.getOrDefault(false)
      jobFinished(job, !ok && job.jobId == NOW)
    }
    return true
  }
  override fun onStopJob(job: JobParameters) = job.jobId == NOW

  companion object {
    private const val NOW = 7101
    private const val LATER = 7102
    private const val QUARTER = 15 * 60 * 1000L

    private fun <T> eachOf(context: Context, act: (Glance, Int) -> T): List<T> {
      val manager = AppWidgetManager.getInstance(context)
      return listOf(OneCoin(), Coins()).flatMap { glance ->
        manager.getAppWidgetIds(ComponentName(context, glance.javaClass)).map { act(glance, it) }
      }
    }
    private fun nobodyLooks(context: Context) = eachOf(context) { _, _ -> }.isEmpty()
    private fun job(context: Context, id: Int) =
      JobInfo.Builder(id, ComponentName(context, Asks::class.java)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)

    fun now(context: Context) {
      if (nobodyLooks(context)) return
      val jobs = context.getSystemService(JobScheduler::class.java)
      jobs.schedule(job(context, NOW).build())
      if (jobs.getPendingJob(LATER) == null)
        jobs.schedule(job(context, LATER).setPeriodic(QUARTER).setPersisted(true).build())
    }
    fun stopIfNobodyLooks(context: Context) {
      if (nobodyLooks(context)) context.getSystemService(JobScheduler::class.java).cancel(LATER)
    }
  }
}
