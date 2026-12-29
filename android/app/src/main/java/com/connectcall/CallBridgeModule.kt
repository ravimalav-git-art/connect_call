package com.connectcall

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import org.json.JSONObject

class CallBridgeModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "CallBridgeModule"

  @ReactMethod
  fun setActiveUser(uid: String?) {
    if (uid.isNullOrBlank()) {
      CallListenerService.stopForLogout(reactContext)
    } else {
      CallListenerService.startForUser(reactContext, uid)
    }
  }

  @ReactMethod
  fun stopIncomingAlert() {
    CallForegroundTracker.stopRingAndVibrate()
    CallListenerService.cancelIncomingNotification(reactContext)
    reactContext.sendBroadcast(
      Intent(CallListenerService.ACTION_CLOSE_UI).setPackage(reactContext.packageName),
    )
  }

  @ReactMethod
  fun consumePendingCallAction(promise: Promise) {
    try {
      val activity = reactContext.currentActivity
      val launchIntent = activity?.intent
      val action = launchIntent?.getStringExtra(CallListenerService.EXTRA_ACTION)
      val payloadJson = launchIntent?.getStringExtra(CallListenerService.EXTRA_PAYLOAD_JSON)

      if (!action.isNullOrBlank() && !payloadJson.isNullOrBlank()) {
        launchIntent.removeExtra(CallListenerService.EXTRA_ACTION)
        launchIntent.removeExtra(CallListenerService.EXTRA_PAYLOAD_JSON)
        CallForegroundTracker.stopRingAndVibrate()
        CallListenerService.cancelIncomingNotification(reactContext)
        val wrapped = JSONObject().apply {
          put("action", action)
          put("receivedAt", System.currentTimeMillis())
          put("payload", JSONObject(payloadJson))
        }.toString()
        promise.resolve(wrapped)
        return
      }

      val prefs = reactContext.getSharedPreferences(
        CallListenerService.PREFS_NAME,
        Context.MODE_PRIVATE,
      )
      val pending = prefs.getString(CallListenerService.KEY_PENDING_JSON, null)
      if (!pending.isNullOrBlank()) {
        prefs.edit().remove(CallListenerService.KEY_PENDING_JSON).apply()
        CallForegroundTracker.stopRingAndVibrate()
        CallListenerService.cancelIncomingNotification(reactContext)
        promise.resolve(pending)
        return
      }

      promise.resolve(null)
    } catch (_: Exception) {
      promise.resolve(null)
    }
  }

  @ReactMethod
  fun canUseFullScreenIntent(promise: Promise) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      val nm = reactContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      promise.resolve(nm?.canUseFullScreenIntent() ?: true)
    } else {
      promise.resolve(true)
    }
  }

  @ReactMethod
  fun openFullScreenIntentSettings() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      try {
        reactContext.startActivity(
          Intent(
            Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
            Uri.parse("package:${reactContext.packageName}"),
          ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        )
      } catch (_: Exception) {
      }
    }
  }

  @ReactMethod
  fun isBatteryOptimized(promise: Promise) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      val pm = reactContext.getSystemService(Context.POWER_SERVICE) as? PowerManager
      promise.resolve(!(pm?.isIgnoringBatteryOptimizations(reactContext.packageName) ?: true))
    } else {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun requestIgnoreBatteryOptimizations() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      try {
        val intent = Intent(
          Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
          Uri.parse("package:${reactContext.packageName}"),
        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        reactContext.startActivity(intent)
      } catch (_: Exception) {
      }
    }
  }
}

class CallBridgePackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(CallBridgeModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
