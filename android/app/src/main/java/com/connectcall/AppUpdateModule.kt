package com.connectcall

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import androidx.core.content.pm.PackageInfoCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.concurrent.thread

/** Own subclass so the manifest entry never clashes with a FileProvider from another library. */
class UpdateFileProvider : FileProvider()

/** Downloads a newer ConnectCall APK and hands it to the Android package installer. */
class AppUpdateModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private val downloading = AtomicBoolean(false)

  private val updatesDir: File
    get() = File(reactContext.cacheDir, "updates")

  private val apkFile: File
    get() = File(updatesDir, "ConnectCall.apk")

  override fun getName(): String = "AppUpdateModule"

  @ReactMethod
  fun getAppInfo(promise: Promise) {
    promise.resolve(
      Arguments.createMap().apply {
        putInt("versionCode", BuildConfig.VERSION_CODE)
        putString("versionName", BuildConfig.VERSION_NAME)
        putString("updateRepo", BuildConfig.UPDATE_REPO)
        putBoolean("testLogin", BuildConfig.TEST_LOGIN)
      },
    )
  }

  @ReactMethod
  fun canInstall(promise: Promise) {
    promise.resolve(
      Build.VERSION.SDK_INT < Build.VERSION_CODES.O ||
        reactContext.packageManager.canRequestPackageInstalls(),
    )
  }

  @ReactMethod
  fun openInstallSettings(promise: Promise) {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        reactContext.startActivity(
          Intent(
            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
            Uri.parse("package:${reactContext.packageName}"),
          ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        )
      }
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("SETTINGS_FAILED", "Could not open install settings", e)
    }
  }

  @ReactMethod
  fun download(url: String, promise: Promise) {
    if (!url.startsWith("https://")) {
      promise.reject("BAD_URL", "Update URL must use HTTPS")
      return
    }
    if (!downloading.compareAndSet(false, true)) {
      promise.reject("BUSY", "An update is already downloading")
      return
    }
    thread(name = "connectcall-update") {
      try {
        downloadApk(url)
        verifyApk()
        promise.resolve(null)
      } catch (e: Exception) {
        apkFile.delete()
        promise.reject("DOWNLOAD_FAILED", e.message ?: "Update download failed", e)
      } finally {
        downloading.set(false)
      }
    }
  }

  @ReactMethod
  fun install(promise: Promise) {
    try {
      val uri = FileProvider.getUriForFile(
        reactContext,
        "${reactContext.packageName}.updates",
        apkFile,
      )
      reactContext.startActivity(
        Intent(Intent.ACTION_VIEW)
          .setDataAndType(uri, "application/vnd.android.package-archive")
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION),
      )
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("INSTALL_FAILED", "Could not open the installer", e)
    }
  }

  @ReactMethod
  fun addListener(eventName: String) {
    // Required for NativeEventEmitter compatibility
  }

  @ReactMethod
  fun removeListeners(count: Int) {
    // Required for NativeEventEmitter compatibility
  }

  private fun downloadApk(url: String) {
    updatesDir.mkdirs()
    val connection = URL(url).openConnection() as HttpURLConnection
    connection.connectTimeout = 20_000
    connection.readTimeout = 30_000
    try {
      if (connection.responseCode != HttpURLConnection.HTTP_OK) {
        throw IOException("Download failed (HTTP ${connection.responseCode})")
      }
      val total = connection.contentLengthLong
      var received = 0L
      var lastPercent = -1
      connection.inputStream.use { input ->
        apkFile.outputStream().use { output ->
          val buffer = ByteArray(64 * 1024)
          while (true) {
            val count = input.read(buffer)
            if (count < 0) break
            output.write(buffer, 0, count)
            received += count
            if (total > 0) {
              val percent = (received * 100 / total).toInt()
              if (percent != lastPercent) {
                lastPercent = percent
                emitProgress(percent)
              }
            }
          }
        }
      }
      if (total > 0 && received != total) {
        throw IOException("Download was interrupted")
      }
    } finally {
      connection.disconnect()
    }
  }

  /** The installer itself also refuses an APK that is signed with a different key. */
  private fun verifyApk() {
    val info = reactContext.packageManager.getPackageArchiveInfo(apkFile.path, 0)
      ?: throw IOException("Downloaded file is not a valid APK")
    if (info.packageName != reactContext.packageName) {
      throw IOException("Downloaded APK belongs to a different app")
    }
    if (PackageInfoCompat.getLongVersionCode(info) <= BuildConfig.VERSION_CODE) {
      throw IOException("Downloaded APK is not newer than this app")
    }
  }

  private fun emitProgress(percent: Int) {
    if (!reactContext.hasActiveReactInstance()) return
    reactContext
      .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit("onUpdateProgress", percent)
  }
}
