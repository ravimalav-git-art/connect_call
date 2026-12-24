/**
 * @format
 */

import 'react-native-gesture-handler';
import { AppRegistry } from 'react-native';
import App from './App';
import { name as appName } from './app.json';
import {
  clearPendingCallAction,
  dismissIncomingCallAlert,
  displayIncomingCallAlert,
  parseIncomingCallFromMessage,
  registerBackgroundCallHandlers,
} from './src/services/notificationService';
import { loadSavedUserSession, updateCallStatusServer } from './src/services/localServerService';

// Optional background FCM handler when Firebase google-services.json is configured
try {
  const messagingModule = require('@react-native-firebase/messaging');
  if (messagingModule?.getMessaging && messagingModule?.setBackgroundMessageHandler) {
    messagingModule.setBackgroundMessageHandler(
      messagingModule.getMessaging(),
      async (remoteMessage: any) => {
        const data = remoteMessage?.data;
        if (!data) {
          return;
        }
        if (data.type === 'INCOMING_CALL') {
          const payload = parseIncomingCallFromMessage(remoteMessage);
          if (payload) {
            await displayIncomingCallAlert(payload, true);
          }
        } else if (
          (data.type === 'CALL_CANCELLED' || data.type === 'CALL_ENDED') &&
          data.callId
        ) {
          const callId = String(data.callId);
          await clearPendingCallAction();
          await dismissIncomingCallAlert(callId);
        }
      },
    );
  }
} catch {
  // Firebase default app not configured; local WebSocket signaling handles calls
}

registerBackgroundCallHandlers(async (callId, status) => {
  try {
    const saved = await loadSavedUserSession();
    if (saved) {
      await updateCallStatusServer({
        callId,
        uid: saved.uid,
        status: status === 'rejected' ? 'rejected' : 'ended',
      });
    }
  } catch {
    // Best-effort status sync
  }
});

AppRegistry.registerComponent(appName, () => App);
