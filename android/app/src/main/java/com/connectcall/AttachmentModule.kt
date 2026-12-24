package com.connectcall

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.ContactsContract
import android.provider.OpenableColumns
import android.util.Base64
import androidx.core.content.FileProvider
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File
import java.io.IOException
import java.io.RandomAccessFile
import java.util.concurrent.Executors

/** Picks, stores and opens chat attachments. Each one is a file named after its message id. */
class AttachmentModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private val executor = Executors.newSingleThreadExecutor()
  private var pickPromise: Promise? = null
  private var pickFileId: String? = null
  private var pickMaxBytes = 0L

  private val dir: File
    get() = File(reactContext.filesDir, "attachments").apply { mkdirs() }

  init {
    reactContext.addActivityEventListener(
      object : BaseActivityEventListener() {
        override fun onActivityResult(
          activity: Activity,
          requestCode: Int,
          resultCode: Int,
          data: Intent?,
        ) {
          if (requestCode != PICK_FILE && requestCode != PICK_CONTACT) return
          val promise = pickPromise ?: return
          pickPromise = null
          val uri = data?.data
          if (resultCode != Activity.RESULT_OK || uri == null) {
            promise.resolve(null)
            return
          }
          run(promise) {
            if (requestCode == PICK_FILE) copyIn(pickFileId!!, uri, pickMaxBytes)
            else readContact(uri)
          }
        }
      },
    )
  }

  override fun getName(): String = "AttachmentModule"

  @ReactMethod
  fun pickFile(id: String, maxBytes: Double, promise: Promise) {
    pickFileId = id
    pickMaxBytes = maxBytes.toLong()
    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT)
      .addCategory(Intent.CATEGORY_OPENABLE)
      .setType("*/*")
    startPicker(intent, PICK_FILE, promise)
  }

  /** The system contact picker gives access to the chosen contact only; no permission needed. */
  @ReactMethod
  fun pickContact(promise: Promise) {
    val intent = Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI)
    startPicker(intent, PICK_CONTACT, promise)
  }

  @ReactMethod
  fun importFile(id: String, uri: String, maxBytes: Double, promise: Promise) =
    run(promise) { copyIn(id, Uri.parse(uri), maxBytes.toLong()) }

  /** Path of a complete attachment, or null if it is not on this phone yet. */
  @ReactMethod
  fun getPath(id: String, promise: Promise) =
    run(promise) { fileFor(id).takeIf { it.exists() }?.path }

  @ReactMethod
  fun readChunk(id: String, index: Int, chunkSize: Int, promise: Promise) = run(promise) {
    RandomAccessFile(fileFor(id), "r").use { file ->
      val start = index.toLong() * chunkSize
      if (index < 0 || start >= file.length()) throw IOException("Chunk out of range")
      val bytes = ByteArray(minOf(chunkSize.toLong(), file.length() - start).toInt())
      file.seek(start)
      file.readFully(bytes)
      Base64.encodeToString(bytes, Base64.NO_WRAP)
    }
  }

  @ReactMethod
  fun writeChunk(id: String, index: Int, chunkSize: Int, data: String, promise: Promise) =
    run(promise) {
      val bytes = Base64.decode(data, Base64.NO_WRAP)
      if (index < 0 || bytes.size > chunkSize) throw IOException("Invalid chunk")
      RandomAccessFile(partFor(id), "rw").use { file ->
        file.seek(index.toLong() * chunkSize)
        file.write(bytes)
      }
      null
    }

  /** Call after all chunks are written. */
  @ReactMethod
  fun finishDownload(id: String, size: Double, promise: Promise) = run(promise) {
    val part = partFor(id)
    val file = fileFor(id)
    if (part.length() != size.toLong() || !part.renameTo(file)) {
      part.delete()
      throw IOException("Attachment is incomplete")
    }
    file.path
  }

  @ReactMethod
  fun open(id: String, name: String, mime: String, promise: Promise) = run(promise) {
    val uri = FileProvider.getUriForFile(
      reactContext,
      "${reactContext.packageName}.updates",
      fileFor(id),
      name,
    )
    reactContext.startActivity(
      Intent(Intent.ACTION_VIEW)
        .setDataAndType(uri, mime)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION),
    )
    null
  }

  private fun startPicker(intent: Intent, requestCode: Int, promise: Promise) {
    val activity = reactContext.currentActivity
    if (activity == null) {
      promise.reject("NO_ACTIVITY", "App is not in the foreground")
      return
    }
    pickPromise?.resolve(null)
    pickPromise = promise
    try {
      activity.startActivityForResult(intent, requestCode)
    } catch (e: Exception) {
      pickPromise = null
      promise.reject("NO_PICKER", "No app found to choose from", e)
    }
  }

  private fun run(promise: Promise, block: () -> Any?) {
    executor.execute {
      try {
        promise.resolve(block())
      } catch (e: Exception) {
        promise.reject("ATTACHMENT_ERROR", e.message ?: "Attachment error", e)
      }
    }
  }

  // Ids also arrive from other phones, so they must never be able to form a path
  private fun checkedId(id: String): String {
    require(ID_PATTERN.matches(id)) { "Invalid attachment id" }
    return id
  }

  private fun fileFor(id: String) = File(dir, checkedId(id))

  private fun partFor(id: String) = File(dir, checkedId(id) + ".part")

  private fun copyIn(id: String, uri: Uri, maxBytes: Long): Any {
    val resolver = reactContext.contentResolver
    var name = uri.lastPathSegment ?: "file"
    if (uri.scheme == "content") {
      resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
        if (it.moveToFirst()) name = it.getString(0) ?: name
      }
    }
    val part = partFor(id)
    var size = 0L
    try {
      val input = resolver.openInputStream(uri) ?: throw IOException("Could not read the file")
      input.use {
        part.outputStream().use { output ->
          val buffer = ByteArray(64 * 1024)
          while (true) {
            val count = it.read(buffer)
            if (count < 0) break
            size += count
            if (size > maxBytes) {
              throw IOException("File is too big. The limit is ${maxBytes / (1024 * 1024)} MB.")
            }
            output.write(buffer, 0, count)
          }
        }
      }
      if (size == 0L) throw IOException("The file is empty")
      if (!part.renameTo(fileFor(id))) throw IOException("Could not save the file")
    } catch (e: Exception) {
      part.delete()
      throw e
    }
    return Arguments.createMap().apply {
      putString("name", name)
      putDouble("size", size.toDouble())
      putString("mime", resolver.getType(uri) ?: "application/octet-stream")
    }
  }

  private fun readContact(uri: Uri): Any {
    val columns = arrayOf(
      ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
      ContactsContract.CommonDataKinds.Phone.NUMBER,
    )
    reactContext.contentResolver.query(uri, columns, null, null, null)?.use {
      if (it.moveToFirst()) {
        val number = it.getString(1) ?: ""
        return Arguments.createMap().apply {
          putString("name", it.getString(0) ?: number)
          putString("phone", number)
        }
      }
    }
    throw IOException("Could not read the contact")
  }

  private companion object {
    const val PICK_FILE = 47101
    const val PICK_CONTACT = 47102
    val ID_PATTERN = Regex("[A-Za-z0-9_-]{1,80}")
  }
}
