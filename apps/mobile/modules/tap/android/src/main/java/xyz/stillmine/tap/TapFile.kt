package xyz.stillmine.tap

import java.io.ByteArrayOutputStream

/**
 * The address the phone that's paid answers to, and only while its page is open: F0, our name, 01. No other app asks for
 * it, and no phone does by itself, so a touch does nothing to a phone that doesn't have ours open.
 */
internal const val LIVE = "F05354494C4C4D494E4501"

/** What a reader hears when it asks for something that isn't there. */
internal val NOT_FOUND = byteArrayOf(0x6A, 0x82.toByte())
private val OKAY = byteArrayOf(0x90.toByte(), 0x00)
private val REFUSED = byteArrayOf(0x6D, 0x00)
private val BAD_PLACE = byteArrayOf(0x6B, 0x00)
private const val SELECT = 0xA4.toByte()
private const val READ = 0xB0.toByte()

/** The link's own length stands before it, in two bytes. */
private const val LARGEST = 4_096
/** As much as every phone's reader takes at once. */
private const val PIECE = 250

/** A link that's read in pieces, once our address was asked for. `onRead`: all of it has gone across. */
internal class TapFile(link: String, private val onRead: () -> Unit) {
  private val file = link.toByteArray().let { byteArrayOf((it.size shr 8).toByte(), it.size.toByte()) + it }
  private var on = false

  init {
    require(file.size <= LARGEST + 2)
  }

  @Synchronized
  fun answer(asks: ByteArray): ByteArray {
    if (asks.size < 4 || asks[0] != 0x00.toByte()) return REFUSED
    return when (asks[1]) {
      SELECT -> select(asks)
      READ -> read(asks)
      else -> REFUSED
    }
  }

  @Synchronized
  fun left() {
    on = false
  }

  private fun select(asks: ByteArray): ByteArray {
    val long = if (asks.size > 4) asks[4].toInt() and 0xFF else 0
    on = asks.size >= 5 + long && asks.copyOfRange(5, 5 + long).contentEquals(bytes(LIVE))
    return if (on) OKAY else NOT_FOUND
  }

  private fun read(asks: ByteArray): ByteArray {
    if (!on) return NOT_FOUND
    val from = ((asks[2].toInt() and 0xFF) shl 8) or (asks[3].toInt() and 0xFF)
    if (from >= file.size) return BAD_PLACE
    // Nothing named, or 0, is as much as fits.
    val most = (if (asks.size > 4) asks[4].toInt() and 0xFF else 0).let { if (it == 0) 256 else it }
    val to = minOf(from + most, file.size)
    if (to == file.size) onRead()
    return file.copyOfRange(from, to) + OKAY
  }
}

/** The other side of it: the link on the phone that's touched. Nothing, when it isn't one of ours with its page open. */
internal fun linkFrom(ask: (ByteArray) -> ByteArray): String? {
  val name = bytes(LIVE)
  if (!isOkay(ask(byteArrayOf(0x00, SELECT, 0x04, 0x00, name.size.toByte()) + name + 0x00))) return null
  val got = ByteArrayOutputStream()
  var size = 2
  while (got.size() < size) {
    val at = got.size()
    val said = ask(byteArrayOf(0x00, READ, (at shr 8).toByte(), at.toByte(), PIECE.toByte()))
    if (!isOkay(said) || said.size == 2) return null
    got.write(said, 0, said.size - 2)
    val has = got.toByteArray()
    if (has.size < 2) continue
    size = 2 + (((has[0].toInt() and 0xFF) shl 8) or (has[1].toInt() and 0xFF))
    if (size > LARGEST + 2) return null
  }
  return String(got.toByteArray(), 2, size - 2)
}

private fun isOkay(said: ByteArray) = said.size >= 2 && said.copyOfRange(said.size - 2, said.size).contentEquals(OKAY)
private fun bytes(hex: String) = hex.chunked(2).map { it.toInt(16).toByte() }.toByteArray()
