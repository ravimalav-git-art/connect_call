package com.connectcall

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import kotlin.math.sqrt

class PedometerModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext), SensorEventListener {

  private var sensorManager: SensorManager? = null
  private var activeSensor: Sensor? = null
  private var isListening = false
  private var usingAccelerometerFallback = false

  // Step counter baseline
  private var lastStepCounterValue = -1f

  // Accelerometer step detection state
  private var lastMagnitude = 9.81
  private var lastStepTimeMs = 0L
  private var wasAboveThreshold = false

  override fun getName(): String = "PedometerModule"

  @ReactMethod
  fun isHardwareAvailable(promise: Promise) {
    val sm = reactContext.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
    val detector = sm?.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR)
    val counter = sm?.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)
    val accel = sm?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
    val result = Arguments.createMap().apply {
      putBoolean("hasStepDetector", detector != null)
      putBoolean("hasStepCounter", counter != null)
      putBoolean("hasAccelerometer", accel != null)
    }
    promise.resolve(result)
  }

  @ReactMethod
  fun startTracking(promise: Promise) {
    try {
      if (isListening) {
        promise.resolve(true)
        return
      }
      val sm = reactContext.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
      sensorManager = sm
      if (sm == null) {
        promise.resolve(false)
        return
      }

      val detector = sm.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR)
      val counter = sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)
      val accel = sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)

      when {
        detector != null -> {
          activeSensor = detector
          usingAccelerometerFallback = false
          sm.registerListener(this, detector, SensorManager.SENSOR_DELAY_UI)
        }
        counter != null -> {
          activeSensor = counter
          usingAccelerometerFallback = false
          lastStepCounterValue = -1f
          sm.registerListener(this, counter, SensorManager.SENSOR_DELAY_UI)
        }
        accel != null -> {
          activeSensor = accel
          usingAccelerometerFallback = true
          sm.registerListener(this, accel, SensorManager.SENSOR_DELAY_GAME)
        }
        else -> {
          promise.resolve(false)
          return
        }
      }

      isListening = true
      promise.resolve(true)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun stopTracking(promise: Promise) {
    try {
      sensorManager?.unregisterListener(this)
      isListening = false
      activeSensor = null
      lastStepCounterValue = -1f
      promise.resolve(true)
    } catch (e: Exception) {
      promise.resolve(false)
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

  override fun onSensorChanged(event: SensorEvent?) {
    if (event == null) return
    when (event.sensor.type) {
      Sensor.TYPE_STEP_DETECTOR -> {
        val count = event.values.firstOrNull()?.toInt() ?: 1
        if (count > 0) emitSteps(count)
      }
      Sensor.TYPE_STEP_COUNTER -> {
        val total = event.values.firstOrNull() ?: return
        if (lastStepCounterValue < 0f) {
          lastStepCounterValue = total
          return
        }
        val delta = (total - lastStepCounterValue).toInt()
        lastStepCounterValue = total
        if (delta in 1..500) {
          emitSteps(delta)
        }
      }
      Sensor.TYPE_ACCELEROMETER -> {
        if (!usingAccelerometerFallback) return
        val x = event.values[0].toDouble()
        val y = event.values[1].toDouble()
        val z = event.values[2].toDouble()
        val mag = sqrt(x * x + y * y + z * z)
        val delta = mag - lastMagnitude
        lastMagnitude = mag
        val now = System.currentTimeMillis()
        if (mag > 11.4 && delta > 1.35 && !wasAboveThreshold && (now - lastStepTimeMs) > 290) {
          wasAboveThreshold = true
          lastStepTimeMs = now
          emitSteps(1)
        } else if (mag < 10.2) {
          wasAboveThreshold = false
        }
      }
    }
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {
    // No-op
  }

  private fun emitSteps(delta: Int) {
    if (!reactContext.hasActiveReactInstance()) return
    val map = Arguments.createMap().apply {
      putInt("delta", delta)
      putDouble("timestamp", System.currentTimeMillis().toDouble())
    }
    reactContext
      .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit("onStepDetected", map)
  }
}
