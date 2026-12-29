package com.connectcall

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class CallActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action == CallListenerService.ACTION_REJECT) {
      val callId = intent.getStringExtra(CallListenerService.EXTRA_CALL_ID) ?: ""
      val callerId = intent.getStringExtra(CallListenerService.EXTRA_CALLER_ID) ?: ""
      CallListenerService.rejectIncomingCall(context, callId, callerId)
    }
  }
}

class CallBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val action = intent.action
    if (action == Intent.ACTION_BOOT_COMPLETED || action == Intent.ACTION_MY_PACKAGE_REPLACED) {
      val uid = context.getSharedPreferences(CallListenerService.PREFS_NAME, Context.MODE_PRIVATE)
        .getString(CallListenerService.KEY_UID, null)
      if (!uid.isNullOrBlank()) {
        CallListenerService.startForUser(context, uid)
      }
    }
  }
}
