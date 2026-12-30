package xyz.stillmine.glance

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import org.json.JSONArray
import org.json.JSONObject

internal fun kept(context: Context) = context.getSharedPreferences("glance", Context.MODE_PRIVATE)

/** What the app left for us. Until it was opened once, this is what a wallet starts with. */
internal class Says(context: Context) {
  class Star(val id: String, val name: String?)

  private val said = JSONObject(kept(context).getString("says", null) ?: "{}")
  private val server: String = said.optString("server", "https://api.stillmine.xyz")
  private val money: String = said.optString("money", "USD")
  private val language: String = said.optString("locale", "en-US")
  val locale: Locale = Locale.forLanguageTag(language)
  val right = said.optBoolean("right")
  val none: String = said.optString("none", "No prices yet")
  /** Over the list of coins to pick from. Missing: the phone's own language says it. */
  val pick: String? = said.said("pick")
  val later: String = said.optString("later", "They come when you’re back online.")
  val stars: List<Star> =
    said.optJSONArray("stars")?.each { Star(it.getString("id"), it.said("name")) }
      ?: listOf(Star("BTC", "Bitcoin"), Star("native", "Lumens"), Star("ETH", "Ether"))

  /** `rows`: so many of them. Where they watch fewer, our server adds the best known ones. */
  private fun address(ids: List<String>, rows: Int) =
    Uri.parse("$server/market/glance").buildUpon()
      .appendQueryParameter("coins", ids.joinToString(","))
      .appendQueryParameter("rows", "$rows")
      .appendQueryParameter("money", money)
      .appendQueryParameter("locale", language)
      .build()

  /** The last prices we had of these. Nothing: we never had any. */
  fun last(context: Context, ids: List<String>, rows: Int): Prices? =
    kept(context).getString("kept ${address(ids, rows).query}", null)?.let {
      runCatching { Prices(JSONObject(it), this) }.getOrNull()
    }

  /** Asks our server for new ones, and for the logos we don't have yet. False when there was no answer. */
  fun ask(context: Context, ids: List<String>, rows: Int): Boolean {
    val at = address(ids, rows)
    val said = runCatching { String(read(at.toString())) }.getOrNull() ?: return false
    val prices = runCatching { Prices(JSONObject(said), this) }.getOrNull() ?: return false
    // Asked for in many ways by now, so only the newest stay.
    val all = kept(context).all.keys.filter { it.startsWith("kept ") }
    kept(context).edit().apply { if (all.size > 12) all.forEach(::remove) }.putString("kept ${at.query}", said).apply()
    for (coin in prices.coins) logo(context, coin.id, true)
    return true
  }

  /** Fetched once and kept: it never changes. */
  fun logo(context: Context, id: String, fetch: Boolean = false): Bitmap? {
    val name = Uri.encode(id)
    val file = File(File(context.cacheDir, "glance").apply { mkdirs() }, "$name.png")
    if (!file.exists() && fetch) runCatching { file.writeBytes(read("$server/market/logo/$name")) }
    return if (file.exists()) BitmapFactory.decodeFile(file.path) else null
  }

  private fun read(address: String): ByteArray {
    val line = URL(address).openConnection() as HttpURLConnection
    line.connectTimeout = 10_000
    line.readTimeout = 10_000
    try {
      if (line.responseCode != 200) throw java.io.IOException("${line.responseCode}")
      return line.inputStream.use { it.readBytes() }
    } finally {
      line.disconnect()
    }
  }
}

/** Our server's answer to `/market/glance`. */
internal class Prices(said: JSONObject, says: Says) {
  class Thread(val d: String, val pale: Float)
  class Coin(it: JSONObject, says: Says) {
    val id: String = it.getString("id")
    /** Their language's word for it, where the app has one. */
    val name: String = says.stars.find { star -> star.id == id }?.name ?: it.getString("name")
    val code: String = it.getString("code")
    val tint: String = it.getString("tint")
    val price: String = it.getString("price")
    val change = it.said("change")
    val up = it.optBoolean("up", true)
    val row = it.said("row")
    val line = it.said("line")
    val under = it.optJSONArray("under")?.each { t -> Thread(t.getString("d"), t.getDouble("pale").toFloat()) }.orEmpty()
  }

  val at: Long = said.getLong("at")
  val coins = said.getJSONArray("coins").each { Coin(it, says) }
}

private fun JSONObject.said(name: String) = if (has(name)) getString(name) else null
private fun <T> JSONArray.each(of: (JSONObject) -> T) = List(length()) { of(getJSONObject(it)) }
