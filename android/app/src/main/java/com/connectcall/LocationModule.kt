package com.connectcall

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.util.concurrent.atomic.AtomicBoolean

class LocationModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "LocationModule"

  @ReactMethod
  fun isLocationEnabled(promise: Promise) {
    try {
      val lm = reactContext.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
      if (lm == null) {
        promise.resolve(false)
        return
      }
      promise.resolve(LocationManagerCompat.isLocationEnabled(lm))
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun getCurrentLocation(promise: Promise) {
    val fineGranted = ContextCompat.checkSelfPermission(
      reactContext,
      Manifest.permission.ACCESS_FINE_LOCATION,
    ) == PackageManager.PERMISSION_GRANTED
    val coarseGranted = ContextCompat.checkSelfPermission(
      reactContext,
      Manifest.permission.ACCESS_COARSE_LOCATION,
    ) == PackageManager.PERMISSION_GRANTED

    if (!fineGranted && !coarseGranted) {
      promise.reject("PERMISSION_DENIED", "Location permission is not granted")
      return
    }

    val lm = reactContext.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
    if (lm == null) {
      promise.reject("NO_LOCATION_MANAGER", "Location service unavailable")
      return
    }

    if (!LocationManagerCompat.isLocationEnabled(lm)) {
      promise.reject("LOCATION_DISABLED", "Please turn on device Location")
      return
    }

    val providers = mutableListOf(
      LocationManager.GPS_PROVIDER,
      LocationManager.NETWORK_PROVIDER,
      LocationManager.PASSIVE_PROVIDER,
    )
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      providers.add(0, LocationManager.FUSED_PROVIDER)
    }

    var bestLast: Location? = null
    for (p in providers) {
      try {
        if (!lm.isProviderEnabled(p) && p != LocationManager.PASSIVE_PROVIDER) continue
        val loc = lm.getLastKnownLocation(p) ?: continue
        if (bestLast == null || loc.time > bestLast.time) {
          bestLast = loc
        }
      } catch (_: SecurityException) {
        // Ignore
      }
    }

    // Return recent (< 10 min) fix immediately
    if (bestLast != null && (System.currentTimeMillis() - bestLast.time) < 600_000L) {
      promise.resolve(locationToMap(bestLast))
      return
    }

    val settled = AtomicBoolean(false)
    val mainHandler = Handler(Looper.getMainLooper())
    var activeListener: LocationListener? = null

    val cleanup = {
      activeListener?.let { l ->
        try {
          lm.removeUpdates(l)
        } catch (_: Exception) {
          // Ignore
        }
      }
      activeListener = null
    }

    val listener = object : LocationListener {
      override fun onLocationChanged(location: Location) {
        if (settled.compareAndSet(false, true)) {
          mainHandler.removeCallbacksAndMessages(null)
          cleanup()
          promise.resolve(locationToMap(location))
        }
      }

      override fun onProviderEnabled(provider: String) {}
      override fun onProviderDisabled(provider: String) {}
    }
    activeListener = listener

    mainHandler.post {
      var requested = false
      val activeProviders = mutableListOf(LocationManager.NETWORK_PROVIDER, LocationManager.GPS_PROVIDER)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        activeProviders.add(0, LocationManager.FUSED_PROVIDER)
      }
      for (p in activeProviders) {
        try {
          if (lm.isProviderEnabled(p)) {
            lm.requestLocationUpdates(p, 0L, 0f, listener, Looper.getMainLooper())
            requested = true
          }
        } catch (_: Exception) {
          // Try next provider
        }
      }

      if (!requested) {
        if (bestLast != null && settled.compareAndSet(false, true)) {
          promise.resolve(locationToMap(bestLast))
        } else if (settled.compareAndSet(false, true)) {
          promise.reject("NO_PROVIDER", "No active GPS/Network location provider found")
        }
        return@post
      }

      mainHandler.postDelayed({
        if (settled.compareAndSet(false, true)) {
          cleanup()
          if (bestLast != null) {
            promise.resolve(locationToMap(bestLast))
          } else {
            promise.reject("TIMEOUT", "Location fix timed out; try outdoors or keep GPS on")
          }
        }
      }, 7000L)
    }
  }

  private fun locationToMap(loc: Location) = Arguments.createMap().apply {
    putDouble("latitude", loc.latitude)
    putDouble("longitude", loc.longitude)
    putDouble("accuracy", loc.accuracy.toDouble())
    putString("provider", loc.provider ?: "gps")
  }
}
