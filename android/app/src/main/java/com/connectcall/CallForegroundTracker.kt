package com.connectcall

import android.content.Context
import android.media.AudioAttributes
import android.media.Ringtone
import android.media.RingtoneManager
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager

object CallForegroundTracker {
  @Volatile
  var activeActivitiesCount: Int = 0

  val isUiForeground: Boolean
    get() = activeActivitiesCount > 0

  @Volatile
  var activeCallId: String? = null

  private var ringtone: Ringtone? = null
  private var vibrator: Vibrator? = null

  @Synchronized
  fun startRingAndVibrate(context: Context, callId: String) {
    stopRingAndVibrate()
    activeCallId = callId
    try {
      val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
        ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
      if (uri != null) {
        val rt = RingtoneManager.getRingtone(context.applicationContext, uri)
        if (rt != null) {
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            rt.isLooping = true
          }
          rt.audioAttributes = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()
          rt.play()
          ringtone = rt
        }
      }
    } catch (_: Exception) {
      // Ignore ringtone errors on silent/restricted devices
    }

    try {
      val vib = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val vm = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
        vm?.defaultVibrator
      } else {
        @Suppress("DEPRECATION")
        context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
      }
      if (vib != null && vib.hasVibrator()) {
        val pattern = longArrayOf(0, 600, 500, 600, 500)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          vib.vibrate(VibrationEffect.createWaveform(pattern, 0))
        } else {
          @Suppress("DEPRECATION")
          vib.vibrate(pattern, 0)
        }
        vibrator = vib
      }
    } catch (_: Exception) {
      // Ignore vibrator errors
    }
  }

  @Synchronized
  fun stopRingAndVibrate() {
    activeCallId = null
    try {
      ringtone?.stop()
    } catch (_: Exception) {
    }
    ringtone = null
    try {
      vibrator?.cancel()
    } catch (_: Exception) {
    }
    vibrator = null
  }
}
