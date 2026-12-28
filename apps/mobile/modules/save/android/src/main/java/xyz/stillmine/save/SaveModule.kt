package xyz.stillmine.save

import android.app.Activity
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import expo.modules.kotlin.activityresult.AppContextActivityResultContract
import expo.modules.kotlin.activityresult.AppContextActivityResultLauncher
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.Serializable
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Android's own page for saving a file, with the name filled in. They choose where, and the app may write that one file
 * and sees no other. Expo has only the page that hands over a whole folder, and that one refuses Downloads.
 */
class SaveModule : Module() {
  private lateinit var page: AppContextActivityResultLauncher<Named, String?>

  override fun definition() = ModuleDefinition {
    Name("StillmineSave")

    RegisterActivityContracts {
      page = registerForActivityResult(SavePage())
    }

    /** False when they went back without saving. */
    AsyncFunction("save") Coroutine { name: String, type: String, text: String ->
      val to = page.launch(Named(name, type))?.let(Uri::parse) ?: return@Coroutine false
      val files = (appContext.reactContext ?: throw Exceptions.ReactContextLost()).contentResolver
      withContext(Dispatchers.IO) {
        try {
          files.openOutputStream(to, "wt")!!.use { it.write(text.toByteArray()) }
        } catch (e: Exception) {
          // The page has made an empty file already. Nobody should take that for their history.
          runCatching { DocumentsContract.deleteDocument(files, to) }
          throw e
        }
      }
      true
    }

    /** A picture and what's said with it, to whatever they talk with. React Native's own page takes only words. */
    AsyncFunction("share") { uri: String, type: String, text: String ->
      val picture = Uri.parse(uri)
      val send = Intent(Intent.ACTION_SEND)
        .setType(type)
        .putExtra(Intent.EXTRA_STREAM, picture)
        .putExtra(Intent.EXTRA_TEXT, text)
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      send.clipData = ClipData.newRawUri(null, picture)
      (appContext.currentActivity ?: throw Exceptions.MissingActivity()).startActivity(Intent.createChooser(send, null))
    }
  }
}

private data class Named(val name: String, val type: String) : Serializable

private class SavePage : AppContextActivityResultContract<Named, String?> {
  override fun createIntent(context: Context, input: Named) =
    Intent(Intent.ACTION_CREATE_DOCUMENT)
      .addCategory(Intent.CATEGORY_OPENABLE)
      .setType(input.type)
      .putExtra(Intent.EXTRA_TITLE, input.name)

  override fun parseResult(input: Named, resultCode: Int, intent: Intent?) =
    intent?.data?.toString().takeIf { resultCode == Activity.RESULT_OK }
}
