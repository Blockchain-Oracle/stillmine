package xyz.stillmine.through

import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Path
import android.os.Handler
import android.os.Looper
import android.view.MotionEvent
import android.view.PixelCopy
import android.view.View
import android.view.ViewGroup
import android.view.animation.PathInterpolator
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlin.math.hypot
import kotlin.math.max

/**
 * A round goes on without its page. So the page becomes the plus, which shows it from then on, and comes out of it again.
 * The page that leaves is held as a picture over the one that comes, and the phone cuts it to a circle.
 */
class ThroughModule : Module() {
  private var held: Held? = null

  override fun definition() = ModuleDefinition {
    Name("StillmineThrough")

    /** From here on they see the page as it is now, whatever changes behind it. */
    AsyncFunction("hold") { promise: Promise ->
      drop()
      val window = appContext.currentActivity?.window
      val page = window?.decorView as? ViewGroup
      if (page == null || page.width == 0 || page.height == 0) return@AsyncFunction promise.resolve(false)
      val picture = Bitmap.createBitmap(page.width, page.height, Bitmap.Config.ARGB_8888)
      PixelCopy.request(window, picture, { said ->
        if (said == PixelCopy.SUCCESS) {
          held = Held(page.context, picture).also { page.addView(it, page.width, page.height) }
        }
        promise.resolve(said == PixelCopy.SUCCESS)
      }, Handler(Looper.getMainLooper()))
    }.runOnQueue(Queues.MAIN)

    /** `out`: the next page comes out of that place. Otherwise the held one goes into it. `small` is what's left of it. */
    AsyncFunction("go") { x: Double, y: Double, small: Double, out: Boolean ->
      val all = held ?: return@AsyncFunction
      val points = all.resources.displayMetrics.density
      all.go((x * points).toFloat(), (y * points).toFloat(), (small * points).toFloat(), out) {
        // Another one may be held by now.
        if (held === all) held = null
        (all.parent as? ViewGroup)?.removeView(all)
      }
    }.runOnQueue(Queues.MAIN)

    /** There's no plus on the page that came: the held one is just gone. */
    AsyncFunction("drop") { drop() }.runOnQueue(Queues.MAIN)
  }

  private fun drop() {
    held?.let { (it.parent as? ViewGroup)?.removeView(it) }
    held = null
  }
}

@SuppressLint("ViewConstructor")
private class Held(context: Context, private val picture: Bitmap) : View(context) {
  private val circle = Path()
  private var out = false
  private var cut = false

  fun go(x: Float, y: Float, small: Float, out: Boolean, over: () -> Unit) {
    this.out = out
    cut = true
    val far = hypot(max(x, width - x), max(y, height - y))
    val (from, to) = if (out) small to far else far to small
    ValueAnimator.ofFloat(from, to).apply {
      duration = if (out) 460 else 420
      interpolator = if (out) PathInterpolator(0.4f, 0f, 0.1f, 1f) else PathInterpolator(0.5f, 0f, 0.2f, 1f)
      addUpdateListener {
        circle.rewind()
        circle.addCircle(x, y, it.animatedValue as Float, Path.Direction.CW)
        invalidate()
      }
      addListener(object : AnimatorListenerAdapter() {
        override fun onAnimationEnd(animation: Animator) = over()
      })
      start()
    }
  }

  override fun onDraw(canvas: Canvas) {
    if (cut) if (out) canvas.clipOutPath(circle) else canvas.clipPath(circle)
    canvas.drawBitmap(picture, 0f, 0f, null)
  }

  /** What's behind it isn't what they see, so nothing there can be pressed. */
  @SuppressLint("ClickableViewAccessibility")
  override fun onTouchEvent(event: MotionEvent) = true
}
