package com.connectcall

import android.app.Activity
import android.app.Application
import android.content.Context
import android.os.Bundle
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.oney.WebRTCModule.WebRTCModuleOptions

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          add(PedometerPackage())
          add(LocationPackage())
          add(AppUpdatePackage())
          add(AttachmentPackage())
          add(CallBridgePackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    // Android 10+ allows screen sharing only while this foreground service runs
    WebRTCModuleOptions.getInstance().enableMediaProjectionService = true

    registerActivityLifecycleCallbacks(object : ActivityLifecycleCallbacks {
      override fun onActivityStarted(activity: Activity) {
        if (activity !is IncomingCallActivity) {
          CallForegroundTracker.activeActivitiesCount += 1
        }
      }

      override fun onActivityStopped(activity: Activity) {
        if (activity !is IncomingCallActivity) {
          CallForegroundTracker.activeActivitiesCount =
            (CallForegroundTracker.activeActivitiesCount - 1).coerceAtLeast(0)
        }
      }

      override fun onActivityCreated(a: Activity, s: Bundle?) {}
      override fun onActivityResumed(a: Activity) {}
      override fun onActivityPaused(a: Activity) {}
      override fun onActivitySaveInstanceState(a: Activity, outState: Bundle) {}
      override fun onActivityDestroyed(a: Activity) {}
    })

    val savedUid = getSharedPreferences(CallListenerService.PREFS_NAME, Context.MODE_PRIVATE)
      .getString(CallListenerService.KEY_UID, null)
    if (!savedUid.isNullOrBlank()) {
      CallListenerService.startForUser(this, savedUid)
    }

    loadReactNative(this)
  }
}
