package com.connectcall

import android.app.Activity
import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat
import org.json.JSONObject

class IncomingCallActivity : Activity() {

  private var callId: String = ""
  private var callerId: String = ""
  private var payloadJson: String = ""

  private val closeReceiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      finish()
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      setShowWhenLocked(true)
      setTurnScreenOn(true)
      val km = getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
      km?.requestDismissKeyguard(this, null)
    } else {
      @Suppress("DEPRECATION")
      window.addFlags(
        WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
          WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
          WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD or
          WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
      )
    }

    callId = intent.getStringExtra(CallListenerService.EXTRA_CALL_ID) ?: ""
    callerId = intent.getStringExtra(CallListenerService.EXTRA_CALLER_ID) ?: ""
    payloadJson = intent.getStringExtra(CallListenerService.EXTRA_PAYLOAD_JSON) ?: "{}"

    val data = try {
      JSONObject(payloadJson)
    } catch (_: Exception) {
      JSONObject()
    }
    val callerName = data.optString("callerName", "Incoming Call")
    val callerPhone = data.optString("callerPhone", "")
    val callType = data.optString("callType", "audio")

    val filter = IntentFilter(CallListenerService.ACTION_CLOSE_UI)
    ContextCompat.registerReceiver(
      this,
      closeReceiver,
      filter,
      ContextCompat.RECEIVER_NOT_EXPORTED,
    )

    setContentView(buildUi(callerName, callerPhone, callType))
  }

  override fun onDestroy() {
    super.onDestroy()
    try {
      unregisterReceiver(closeReceiver)
    } catch (_: Exception) {
    }
  }

  private fun dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()

  private fun buildUi(callerName: String, callerPhone: String, callType: String): LinearLayout {
    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setBackgroundColor(Color.parseColor("#060B10"))
      gravity = Gravity.CENTER_HORIZONTAL
      setPadding(dp(24), dp(64), dp(24), dp(52))
    }

    val badge = TextView(this).apply {
      text = if (callType == "video") "NEXORA VIDEO CALL" else "NEXORA VOICE CALL"
      setTextColor(Color.parseColor("#00E5A3"))
      textSize = 12f
      typeface = Typeface.DEFAULT_BOLD
      setPadding(dp(18), dp(8), dp(18), dp(8))
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#1A00A884"))
        cornerRadius = dp(999).toFloat()
        setStroke(dp(1), Color.parseColor("#4D00E5A3"))
      }
    }
    root.addView(badge)

    val centerWrap = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      layoutParams = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        0,
        1f,
      )
    }

    val initial = callerName.trim().firstOrNull()?.uppercaseChar()?.toString() ?: "N"
    val avatar = TextView(this).apply {
      text = initial
      setTextColor(Color.WHITE)
      textSize = 46f
      typeface = Typeface.DEFAULT_BOLD
      gravity = Gravity.CENTER
      val size = dp(132)
      layoutParams = LinearLayout.LayoutParams(size, size)
      background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(Color.parseColor("#00A884"))
        setStroke(dp(3), Color.parseColor("#38BDF8"))
      }
    }
    centerWrap.addView(avatar)

    val nameTv = TextView(this).apply {
      text = callerName
      setTextColor(Color.WHITE)
      textSize = 28f
      typeface = Typeface.DEFAULT_BOLD
      gravity = Gravity.CENTER
      setPadding(0, dp(22), 0, dp(6))
    }
    centerWrap.addView(nameTv)

    if (callerPhone.isNotBlank()) {
      val phoneTv = TextView(this).apply {
        text = callerPhone
        setTextColor(Color.parseColor("#94A3B8"))
        textSize = 16f
        gravity = Gravity.CENTER
      }
      centerWrap.addView(phoneTv)
    }

    val ringTv = TextView(this).apply {
      text = "Ringing..."
      setTextColor(Color.parseColor("#00E5A3"))
      textSize = 14f
      setPadding(0, dp(10), 0, 0)
    }
    centerWrap.addView(ringTv)
    root.addView(centerWrap)

    val actions = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER
      layoutParams = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT,
      )
    }

    val btnSize = dp(76)
    val declineBtn = FrameLayout(this).apply {
      layoutParams = LinearLayout.LayoutParams(btnSize, btnSize).apply {
        marginEnd = dp(44)
      }
      background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(Color.parseColor("#F43F5E"))
      }
      addView(
        TextView(this@IncomingCallActivity).apply {
          text = "Decline"
          setTextColor(Color.WHITE)
          textSize = 13f
          typeface = Typeface.DEFAULT_BOLD
          gravity = Gravity.CENTER
        },
      )
      setOnClickListener {
        CallListenerService.rejectIncomingCall(this@IncomingCallActivity, callId, callerId)
        finish()
      }
    }

    val acceptBtn = FrameLayout(this).apply {
      layoutParams = LinearLayout.LayoutParams(btnSize, btnSize).apply {
        marginStart = dp(44)
      }
      background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(Color.parseColor("#25D366"))
      }
      addView(
        TextView(this@IncomingCallActivity).apply {
          text = "Accept"
          setTextColor(Color.WHITE)
          textSize = 13f
          typeface = Typeface.DEFAULT_BOLD
          gravity = Gravity.CENTER
        },
      )
      setOnClickListener {
        CallForegroundTracker.stopRingAndVibrate()
        CallListenerService.cancelIncomingNotification(this@IncomingCallActivity)
        getSharedPreferences(CallListenerService.PREFS_NAME, Context.MODE_PRIVATE)
          .edit()
          .remove(CallListenerService.KEY_PENDING_JSON)
          .apply()

        val launch = Intent(this@IncomingCallActivity, MainActivity::class.java).apply {
          flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
          putExtra(CallListenerService.EXTRA_ACTION, "accept")
          putExtra(CallListenerService.EXTRA_PAYLOAD_JSON, payloadJson)
        }
        startActivity(launch)
        finish()
      }
    }

    actions.addView(declineBtn)
    actions.addView(acceptBtn)
    root.addView(actions)
    return root
  }
}
