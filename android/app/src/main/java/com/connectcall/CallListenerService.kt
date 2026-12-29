package com.connectcall

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log
import androidx.core.app.NotificationCompat
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okio.ByteString
import okio.ByteString.Companion.toByteString
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit

class CallListenerService : Service() {

  companion object {
    const val PREFS_NAME = "nexora_call_prefs"
    const val KEY_UID = "active_uid"
    const val KEY_PENDING_JSON = "pending_call_json"
    const val ACTION_REJECT = "com.connectcall.ACTION_REJECT_CALL"
    const val ACTION_CLOSE_UI = "com.connectcall.CLOSE_INCOMING_CALL"
    const val EXTRA_CALL_ID = "call_id"
    const val EXTRA_CALLER_ID = "caller_id"
    const val EXTRA_ACTION = "nexora_call_action"
    const val EXTRA_PAYLOAD_JSON = "nexora_call_payload"

    private const val BG_CHANNEL_ID = "nexora_call_service"
    private const val INCOMING_CHANNEL_ID = "connectcall_incoming_calls"
    private const val BG_NOTIFICATION_ID = 7001
    private const val CALL_NOTIFICATION_ID = 7002
    private const val TOPIC_PREFIX = "connectcall_app_v2"
    private val BROKERS = listOf(
      "wss://broker.emqx.io:8084/mqtt",
      "wss://broker.hivemq.com:8884/mqtt",
    )

    @Volatile
    private var instance: CallListenerService? = null

    fun startForUser(context: Context, uid: String) {
      context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        .edit()
        .putString(KEY_UID, uid)
        .apply()
      val intent = Intent(context, CallListenerService::class.java)
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          context.startForegroundService(intent)
        } else {
          context.startService(intent)
        }
      } catch (_: Exception) {
        // Android 12+ background restriction if triggered outside exempt context
      }
    }

    fun stopForLogout(context: Context) {
      context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        .edit()
        .remove(KEY_UID)
        .remove(KEY_PENDING_JSON)
        .apply()
      context.stopService(Intent(context, CallListenerService::class.java))
    }

    fun rejectIncomingCall(context: Context, callId: String, callerId: String) {
      CallForegroundTracker.stopRingAndVibrate()
      cancelIncomingNotification(context)
      context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        .edit()
        .remove(KEY_PENDING_JSON)
        .apply()
      context.sendBroadcast(Intent(ACTION_CLOSE_UI).setPackage(context.packageName))

      val myUid = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        .getString(KEY_UID, null) ?: return
      if (callerId.isBlank()) return
      instance?.publishInbox(
        callerId,
        "call_status",
        JSONObject().apply {
          put("callId", callId)
          put("uid", myUid)
          put("status", "rejected")
        },
      )
    }

    fun cancelIncomingNotification(context: Context) {
      val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      nm?.cancel(CALL_NOTIFICATION_ID)
    }
  }

  private val httpClient = OkHttpClient.Builder()
    .readTimeout(0, TimeUnit.MILLISECONDS)
    .pingInterval(20, TimeUnit.SECONDS)
    .build()

  private var scheduler: ScheduledExecutorService? = null
  private var pingTask: ScheduledFuture<*>? = null
  private var reconnectTask: ScheduledFuture<*>? = null
  private var ws: WebSocket? = null
  private var currentUid: String? = null
  private var brokerIndex = 0
  private var packetSeq = 1
  private var isConnacked = false
  private val rxStream = ByteArrayOutputStream()
  private val rxLock = Any()

  override fun onCreate() {
    super.onCreate()
    instance = this
    scheduler = Executors.newSingleThreadScheduledExecutor()
    ensureChannels()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val uid = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).getString(KEY_UID, null)
    if (uid.isNullOrBlank()) {
      stopSelf()
      return START_NOT_STICKY
    }

    val fgNotification = buildServiceNotification()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(
        BG_NOTIFICATION_ID,
        fgNotification,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC,
      )
    } else {
      startForeground(BG_NOTIFICATION_ID, fgNotification)
    }

    if (currentUid != uid || ws == null) {
      currentUid = uid
      Log.i("CallListener", "Service active for uid=$uid")
      reconnectNow()
    }
    return START_STICKY
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    super.onTaskRemoved(rootIntent)
    val uid = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).getString(KEY_UID, null)
    if (!uid.isNullOrBlank()) {
      Log.i("CallListener", "Task removed; scheduling background restart for $uid")
      val restartIntent = Intent(applicationContext, CallListenerService::class.java)
      val flags = PendingIntent.FLAG_ONE_SHOT or PendingIntent.FLAG_IMMUTABLE
      val pi = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        PendingIntent.getForegroundService(applicationContext, 91, restartIntent, flags)
      } else {
        PendingIntent.getService(applicationContext, 91, restartIntent, flags)
      }
      val am = getSystemService(Context.ALARM_SERVICE) as? AlarmManager
      am?.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + 1200L, pi)
    }
  }

  override fun onDestroy() {
    super.onDestroy()
    if (instance === this) {
      instance = null
    }
    closeSocket()
    scheduler?.shutdownNow()
    scheduler = null
  }

  override fun onBind(intent: Intent?): IBinder? = null

  private fun ensureChannels() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return

    if (nm.getNotificationChannel(BG_CHANNEL_ID) == null) {
      val bgChannel = NotificationChannel(
        BG_CHANNEL_ID,
        "NEXORA Background Calls",
        NotificationManager.IMPORTANCE_MIN,
      ).apply {
        description = "Keeps incoming call detection active even when NEXORA is closed"
        setShowBadge(false)
      }
      nm.createNotificationChannel(bgChannel)
    }

    if (nm.getNotificationChannel(INCOMING_CHANNEL_ID) == null) {
      val callChannel = NotificationChannel(
        INCOMING_CHANNEL_ID,
        "Incoming Calls",
        NotificationManager.IMPORTANCE_HIGH,
      ).apply {
        description = "Full-screen incoming audio and video call alerts"
        lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        setBypassDnd(true)
      }
      nm.createNotificationChannel(callChannel)
    }
  }

  private fun buildServiceNotification(): Notification {
    val openIntent = Intent(this, MainActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
    }
    val pi = PendingIntent.getActivity(
      this,
      10,
      openIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    return NotificationCompat.Builder(this, BG_CHANNEL_ID)
      .setSmallIcon(R.mipmap.ic_launcher)
      .setContentTitle("NEXORA Ready")
      .setContentText("Waiting for incoming calls")
      .setPriority(NotificationCompat.PRIORITY_MIN)
      .setSilent(true)
      .setOngoing(true)
      .setContentIntent(pi)
      .build()
  }

  private fun closeSocket() {
    isConnacked = false
    pingTask?.cancel(false)
    pingTask = null
    reconnectTask?.cancel(false)
    reconnectTask = null
    try {
      ws?.close(1000, "reset")
    } catch (_: Exception) {
    }
    ws = null
  }

  private fun reconnectNow() {
    closeSocket()
    val uid = currentUid ?: return
    val url = BROKERS[brokerIndex % BROKERS.size]
    val req = Request.Builder()
      .url(url)
      .header("Sec-WebSocket-Protocol", "mqtt")
      .build()

    ws = httpClient.newWebSocket(
      req,
      object : WebSocketListener() {
        override fun onOpen(webSocket: WebSocket, response: Response) {
          if (ws !== webSocket) return
          Log.i("CallListener", "WebSocket connected to $url")
          val cid = "cc_bg_${UUID.randomUUID().toString().take(8)}"
          webSocket.send(buildConnectPacket(cid).toByteString())
        }

        override fun onMessage(webSocket: WebSocket, bytes: ByteString) {
          if (ws !== webSocket) return
          synchronized(rxLock) {
            rxStream.write(bytes.toByteArray())
            parseBufferedPackets(webSocket, uid)
          }
        }

        override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
          if (ws !== webSocket) return
          isConnacked = false
          pingTask?.cancel(false)
          brokerIndex = (brokerIndex + 1) % BROKERS.size
          scheduleReconnect()
        }

        override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
          if (ws !== webSocket) return
          isConnacked = false
          pingTask?.cancel(false)
          scheduleReconnect()
        }
      },
    )
  }

  private fun scheduleReconnect() {
    val exec = scheduler ?: return
    if (exec.isShutdown) return
    reconnectTask?.cancel(false)
    reconnectTask = exec.schedule({ reconnectNow() }, 3, TimeUnit.SECONDS)
  }

  private fun parseBufferedPackets(socket: WebSocket, uid: String) {
    var data = rxStream.toByteArray()
    var cursor = 0
    while (data.size - cursor >= 2) {
      var multiplier = 1
      var remLen = 0
      var idx = cursor + 1
      var completeHeader = false
      while (idx < data.size && idx <= cursor + 4) {
        val digit = data[idx].toInt() and 0xFF
        remLen += (digit and 0x7F) * multiplier
        multiplier *= 128
        idx += 1
        if ((digit and 0x80) == 0) {
          completeHeader = true
          break
        }
      }
      if (!completeHeader || data.size - idx < remLen) {
        break
      }
      val headerByte = data[cursor].toInt() and 0xFF
      val body = data.copyOfRange(idx, idx + remLen)
      cursor = idx + remLen
      handlePacket(socket, uid, headerByte, body)
    }
    if (cursor > 0) {
      rxStream.reset()
      if (cursor < data.size) {
        rxStream.write(data, cursor, data.size - cursor)
      }
    }
  }

  private fun handlePacket(socket: WebSocket, uid: String, headerByte: Int, body: ByteArray) {
    val type = headerByte ushr 4
      if (type == 2) {
      if (body.size >= 2 && body[1].toInt() == 0) {
        isConnacked = true
        Log.i("CallListener", "MQTT CONNACK OK, subscribing inbox/$uid")
        packetSeq = (packetSeq + 1) and 0xFFFF
        if (packetSeq == 0) packetSeq = 1
        socket.send(buildSubscribePacket(packetSeq, "$TOPIC_PREFIX/inbox/$uid").toByteString())
        pingTask?.cancel(false)
        pingTask = scheduler?.scheduleAtFixedRate(
          {
            try {
              ws?.send(byteArrayOf(0xC0.toByte(), 0x00).toByteString())
            } catch (_: Exception) {
            }
          },
          24,
          24,
          TimeUnit.SECONDS,
        )
      }
      return
    }

    if (type == 3 && body.size >= 2) {
      val topicLen = ((body[0].toInt() and 0xFF) shl 8) or (body[1].toInt() and 0xFF)
      var offset = 2 + topicLen
      val qos = (headerByte ushr 1) and 0x03
      if (qos > 0) offset += 2
      if (offset > body.size) return
      val jsonText = String(body, offset, body.size - offset, Charsets.UTF_8)
      handleInboxMessage(jsonText)
    }
  }

  private fun handleInboxMessage(rawJson: String) {
    try {
      val root = JSONObject(rawJson)
      val event = root.optString("event")
      val data = root.optJSONObject("data") ?: return

      if (event == "incoming_call") {
        // When UI is already visible in foreground, JS CallContext handles it directly
        if (CallForegroundTracker.isUiForeground) {
          return
        }
        val callId = data.optString("callId")
        if (callId.isBlank()) return
        val payloadJson = data.toString()
        triggerNativeIncomingCall(callId, payloadJson, data)
      } else if (event == "call_status") {
        val status = data.optString("status")
        val callId = data.optString("callId")
        if (
          status in listOf("cancelled", "missed", "ended", "rejected", "busy", "failed") &&
          (CallForegroundTracker.activeCallId == null || CallForegroundTracker.activeCallId == callId)
        ) {
          CallForegroundTracker.stopRingAndVibrate()
          cancelIncomingNotification(this)
          getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .remove(KEY_PENDING_JSON)
            .apply()
          sendBroadcast(Intent(ACTION_CLOSE_UI).setPackage(packageName))
        }
      }
    } catch (_: Exception) {
      // Ignore malformed JSON
    }
  }

  private fun triggerNativeIncomingCall(callId: String, payloadJson: String, data: JSONObject) {
    val callerId = data.optString("callerId")
    val callerName = data.optString("callerName", "Unknown Caller")
    val callerPhone = data.optString("callerPhone", "")
    val callType = data.optString("callType", "audio")

    val pendingWrapper = JSONObject().apply {
      put("action", "incoming")
      put("receivedAt", System.currentTimeMillis())
      put("payload", data)
    }.toString()

    getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putString(KEY_PENDING_JSON, pendingWrapper)
      .apply()

    wakeScreenBriefly()
    CallForegroundTracker.startRingAndVibrate(this, callId)

    val fullIntent = Intent(this, IncomingCallActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or
        Intent.FLAG_ACTIVITY_SINGLE_TOP or
        Intent.FLAG_ACTIVITY_NO_USER_ACTION
      putExtra(EXTRA_CALL_ID, callId)
      putExtra(EXTRA_CALLER_ID, callerId)
      putExtra(EXTRA_PAYLOAD_JSON, payloadJson)
    }

    val fullScreenPi = PendingIntent.getActivity(
      this,
      20,
      fullIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    val acceptIntent = Intent(this, MainActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
      putExtra(EXTRA_ACTION, "accept")
      putExtra(EXTRA_PAYLOAD_JSON, payloadJson)
    }
    val acceptPi = PendingIntent.getActivity(
      this,
      21,
      acceptIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    val declineIntent = Intent(this, CallActionReceiver::class.java).apply {
      action = ACTION_REJECT
      putExtra(EXTRA_CALL_ID, callId)
      putExtra(EXTRA_CALLER_ID, callerId)
    }
    val declinePi = PendingIntent.getBroadcast(
      this,
      22,
      declineIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    val callTypeLabel = if (callType == "video") "Incoming Video Call" else "Incoming Audio Call"
    val notification = NotificationCompat.Builder(this, INCOMING_CHANNEL_ID)
      .setSmallIcon(R.mipmap.ic_launcher)
      .setContentTitle(callerName)
      .setContentText(if (callerPhone.isNotBlank()) "$callTypeLabel • $callerPhone" else callTypeLabel)
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setOngoing(true)
      .setAutoCancel(false)
      .setContentIntent(fullScreenPi)
      .setFullScreenIntent(fullScreenPi, true)
      .addAction(0, "Decline", declinePi)
      .addAction(0, "Accept", acceptPi)
      .build()

    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
    nm?.notify(CALL_NOTIFICATION_ID, notification)

    try {
      startActivity(fullIntent)
    } catch (_: Exception) {
      // Android 10+ background restrictions rely on FullScreenIntent above
    }
  }

  private fun wakeScreenBriefly() {
    try {
      val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
      @Suppress("DEPRECATION")
      val wl = pm.newWakeLock(
        PowerManager.SCREEN_BRIGHT_WAKE_LOCK or
          PowerManager.ACQUIRE_CAUSES_WAKEUP or
          PowerManager.ON_AFTER_RELEASE,
        "nexora:incoming_call_wake",
      )
      wl.acquire(10_000L)
    } catch (_: Exception) {
      // Ignore if wake permission blocked
    }
  }

  fun publishInbox(toUid: String, event: String, data: JSONObject) {
    val socket = ws ?: return
    if (!isConnacked) return
    val body = JSONObject().apply {
      put("event", event)
      put("data", data)
    }.toString()
    try {
      socket.send(buildPublishPacket("$TOPIC_PREFIX/inbox/$toUid", body).toByteString())
    } catch (_: Exception) {
    }
  }

  private fun encodeMqttString(str: String): ByteArray {
    val bytes = str.toByteArray(Charsets.UTF_8)
    val out = ByteArray(2 + bytes.size)
    out[0] = ((bytes.size ushr 8) and 0xFF).toByte()
    out[1] = (bytes.size and 0xFF).toByte()
    System.arraycopy(bytes, 0, out, 2, bytes.size)
    return out
  }

  private fun buildPacket(header: Int, payload: ByteArray): ByteArray {
    val rem = ByteArrayOutputStream()
    var n = payload.size
    do {
      var d = n % 128
      n /= 128
      if (n > 0) d = d or 0x80
      rem.write(d)
    } while (n > 0)
    val remBytes = rem.toByteArray()
    val full = ByteArray(1 + remBytes.size + payload.size)
    full[0] = header.toByte()
    System.arraycopy(remBytes, 0, full, 1, remBytes.size)
    System.arraycopy(payload, 0, full, 1 + remBytes.size, payload.size)
    return full
  }

  private fun buildConnectPacket(clientId: String): ByteArray {
    val vh = byteArrayOf(0, 4, 77, 81, 84, 84, 4, 0x02, 0, 30)
    val cid = encodeMqttString(clientId)
    val payload = ByteArray(vh.size + cid.size)
    System.arraycopy(vh, 0, payload, 0, vh.size)
    System.arraycopy(cid, 0, payload, vh.size, cid.size)
    return buildPacket(0x10, payload)
  }

  private fun buildSubscribePacket(packetId: Int, topic: String): ByteArray {
    val topicBytes = encodeMqttString(topic)
    val payload = ByteArray(2 + topicBytes.size + 1)
    payload[0] = ((packetId ushr 8) and 0xFF).toByte()
    payload[1] = (packetId and 0xFF).toByte()
    System.arraycopy(topicBytes, 0, payload, 2, topicBytes.size)
    payload[payload.size - 1] = 0
    return buildPacket(0x82, payload)
  }

  private fun buildPublishPacket(topic: String, text: String): ByteArray {
    val tBytes = encodeMqttString(topic)
    val mBytes = text.toByteArray(Charsets.UTF_8)
    val payload = ByteArray(tBytes.size + mBytes.size)
    System.arraycopy(tBytes, 0, payload, 0, tBytes.size)
    System.arraycopy(mBytes, 0, payload, tBytes.size, mBytes.size)
    return buildPacket(0x30, payload)
  }
}
