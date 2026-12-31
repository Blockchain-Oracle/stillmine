package xyz.stillmine.glance

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.text.TextPaint
import android.text.TextUtils
import android.text.format.DateFormat
import androidx.core.content.res.ResourcesCompat
import androidx.core.graphics.PathParser
import androidx.core.graphics.withClip
import androidx.core.graphics.withSave
import java.text.SimpleDateFormat
import java.util.Date
import kotlin.math.min

/**
 * One widget, drawn as our screens are. What has a colour of its own goes on `colours`. Everything else is drawn without
 * one, on a sheet for each of our colours, and `layout/glance.xml` gives it the one for light or dark.
 */
internal class Drawing(
  private val context: Context,
  private val says: Says,
  private val w: Float,
  private val h: Float,
) {
  private val dp = context.resources.displayMetrics.density
  /** It grows with the size of text they chose, up to what a row still holds. */
  private val type = min(context.resources.configuration.fontScale, 1.15f)
  private val sheets = mutableMapOf<Int, Pair<Bitmap, Canvas>>()
  private val all = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)

  /** Every sheet that has something on it, by the place in the layout it belongs to. */
  val drawn: Map<Int, Bitmap> get() = sheets.mapValues { it.value.first }

  private fun on(sheet: Int): Canvas = sheets.getOrPut(sheet) {
    val kind = if (sheet == R.id.glance_colours) Bitmap.Config.ARGB_8888 else Bitmap.Config.ALPHA_8
    val paper = Bitmap.createBitmap((w * dp).toInt().coerceAtLeast(1), (h * dp).toInt().coerceAtLeast(1), kind)
    paper to Canvas(paper).apply { scale(dp, dp) }
  }.second

  private fun face(bold: Boolean): Typeface {
    val name = if (bold) "geist_600semi_bold" else "geist_500medium"
    val id = context.resources.getIdentifier(name, "font", context.packageName)
    return (if (id == 0) null else runCatching { ResourcesCompat.getFont(context, id) }.getOrNull())
      ?: Typeface.create(Typeface.SANS_SERIF, if (bold) 600 else 500, false)
  }
  private val faces = mapOf(true to face(true), false to face(false))

  /** `x` counts from the side their language starts at. `end`: it ends there. Told how wide it is. */
  private fun text(
    sheet: Int, says: String, x: Float, y: Float, size: Float,
    bold: Boolean = false, end: Boolean = false, room: Float = w, shrinks: Boolean = false, near: Float = 0f,
  ): Float {
    val pen = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
      typeface = faces[bold]
      textSize = size * type
      letterSpacing = near / size
      fontFeatureSettings = "tnum"
      textLocale = this@Drawing.says.locale
    }
    val wide = pen.measureText(says)
    if (shrinks && wide > room) pen.textSize *= room / wide
    val fits = if (shrinks) says else TextUtils.ellipsize(says, pen, room, TextUtils.TruncateAt.END).toString()
    val long = pen.measureText(fits)
    val left = if (this.says.right != end) w - x - long else x
    on(sheet).drawText(fits, left, y, pen)
    return long
  }

  private fun logo(of: Prices.Coin, x: Float, y: Float, size: Float) {
    val left = if (says.right) w - x - size else x
    val box = RectF(left, y, left + size, y + size)
    val round = Path().apply { addOval(box, Path.Direction.CW) }
    val image = says.logo(context, of.id)
    if (image == null) {
      on(R.id.glance_colours).drawPath(round, Paint(all).apply { color = 0x33888888 })
    } else if (of.id == "native") {
      // Stellar's is black with a white sign in it. As a sheet of ink with the sign left out, it's the white one in the dark.
      val dark = ColorMatrixColorFilter(
        ColorMatrix(floatArrayOf(0f, 0f, 0f, 0f, 0f, 0f, 0f, 0f, 0f, 0f, 0f, 0f, 0f, 0f, 0f, -.33f, -.33f, -.34f, 1f, 0f)),
      )
      on(R.id.glance_ink).withClip(round) { drawBitmap(image, null, box, Paint(all).apply { colorFilter = dark }) }
    } else {
      on(R.id.glance_colours).withClip(round) { drawBitmap(image, null, box, all) }
    }
  }

  /** A line our server drew, stretched from its own size to the room there is. Time runs from left to right for everybody. */
  private fun line(sheet: Int, d: String?, from: Pair<Float, Float>, box: RectF, wide: Float, colour: Int = Color.BLACK) {
    val path = runCatching { PathParser.createPathFromPathData(d.orEmpty()) }.getOrNull() ?: return
    path.transform(Matrix().apply { setRectToRect(RectF(0f, 0f, from.first, from.second), box, Matrix.ScaleToFit.FILL) })
    val pen = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.STROKE
      strokeWidth = wide
      strokeCap = Paint.Cap.ROUND
      strokeJoin = Paint.Join.ROUND
      color = colour
    }
    on(sheet).withSave { drawPath(path, pen) }
  }
  private fun tint(of: Prices.Coin) = runCatching { Color.parseColor(of.tint) }.getOrDefault(Color.GRAY)
  private fun change(of: Prices.Coin) = if (of.up) R.id.glance_up else R.id.glance_down

  /** When these prices were. Grey once that's an hour ago. */
  private fun clock(at: Long, y: Float, size: Float, side: Float): Float {
    val shape = DateFormat.getBestDateTimePattern(says.locale, if (DateFormat.is24HourFormat(context)) "Hm" else "hma")
    val old = System.currentTimeMillis() - at > OLD
    val time = SimpleDateFormat(shape, says.locale).format(Date(at))
    return text(if (old) R.id.glance_faint else R.id.glance_soft, time, side, y, size, end = true)
  }

  fun one(of: Prices.Coin, at: Long) {
    val day = RectF(0f, h * 0.6f, w, h)
    for (t in of.under) {
      val pale = Color.argb((t.pale * 255).toInt(), Color.red(tint(of)), Color.green(tint(of)), Color.blue(tint(of)))
      line(R.id.glance_colours, t.d, 164f to 66f, day, 1f, pale)
    }
    line(R.id.glance_ink, of.line, 164f to 66f, day, 2.2f)
    logo(of, 16f, 14f, 24f)
    val time = clock(at, 30.5f, 12f, 16f)
    text(R.id.glance_ink, of.code, 47f, 31f, 14f, bold = true, room = w - 47 - 16 - time - 4)
    text(R.id.glance_ink, of.price, 15f, 69f, 27f, bold = true, room = w - 31, shrinks = true, near = -0.9f)
    of.change?.let { text(change(of), it, 16f, 86f, 13f) }
  }

  fun rows(prices: Prices, most: Int) {
    val each = (h - TOP - FOOT) / most
    for ((i, of) in prices.coins.take(most).withIndex()) {
      val mid = TOP + each * (i + 0.5f)
      logo(of, 16f, mid - 14, 28f)
      val price = text(R.id.glance_ink, of.price, 16f, mid - 1.5f, 15f, end = true, room = 100f, shrinks = true)
      of.change?.let { text(change(of), it, 16f, mid + 13, 12f, end = true) }
      // On a narrow one the name comes first.
      val spark = w >= 280
      val ends = 16 + maxOf(price, 76f) + 12
      if (spark) {
        val left = if (says.right) ends else w - ends - 76
        line(R.id.glance_colours, of.row, 76f to 30f, RectF(left, mid - 15, left + 76, mid + 15), 1.8f, tint(of))
      }
      text(R.id.glance_ink, of.name, 54f, mid + 5, 15f, room = w - 54 - ends - if (spark) 84 else 0, near = -0.15f)
    }
    clock(prices.at, h - 11, 11f, 16f)
  }

  fun nothing() {
    text(R.id.glance_ink, says.none, 16f, h / 2 - 3, 15f, bold = true, room = w - 32)
    val pen = TextPaint().apply { typeface = faces[false]; textSize = 14 * type }
    val lines = mutableListOf("")
    for (word in says.later.split(' ')) {
      val with = "${lines.last()} $word".trim()
      if (pen.measureText(with) <= w - 32) lines[lines.lastIndex] = with else lines += word
    }
    lines.forEachIndexed { i, l -> text(R.id.glance_soft, l, 16f, h / 2 + 15 + i * 19, 14f, room = w - 32) }
  }

  companion object {
    const val TOP = 10f
    const val FOOT = 23f
    private const val OLD = 60 * 60 * 1000L
  }
}
