# ConnectCall

Production-ready React Native (TypeScript) Android application for real-time one-to-one audio and video calling powered by **Firebase** (Phone Auth, Cloud Firestore, FCM, Cloud Functions, Storage), **WebRTC**, **React Native CallKeep**, **Notifee**, and **Reanimated**.

---

## Project Structure

```text
ConnectCall/
├── android/                        # Android Gradle, Manifest, CallKeep, MainActivity, ProGuard
├── firebase/
│   ├── firebase.json               # Firebase CLI config (Firestore, Storage, Functions)
│   ├── firestore.rules             # Strict participant & ownership security rules
│   ├── firestore.indexes.json      # Firestore query indexes
│   ├── storage.rules               # Profile avatar upload rules
│   └── functions/                  # Cloud Functions v2 (initiateCall, updateCallStatus, getIceServers)
├── src/
│   ├── components/                 # Avatar, PulseRing, UserCard, CallHistoryRow
│   ├── config/env.ts               # Client runtime config (STUN/TURN, region, timeouts)
│   ├── context/                    # AuthContext (Auth + presence), CallContext (WebRTC + FCM + CallKeep)
│   ├── navigation/                 # RootNavigator & navigationRef
│   ├── screens/                    # All 13 app screens
│   ├── services/                   # firebaseService, webrtcService, notificationService, permissionsService
│   ├── theme/                      # Dark + green WhatsApp-inspired theme tokens
│   ├── types/                      # Strict TypeScript models and navigation param lists
│   └── utils/                      # E.164 phone normalization, formatting, timers
├── firebase.json                   # @react-native-firebase Android messaging config
├── .env.example                    # Environment variable template
└── index.js                        # Background/killed-state FCM & Notifee call handlers
```

---

## Prerequisites

1. **Node.js** `>= 22.11.0` (LTS recommended)
2. **Java JDK 17** (`JAVA_HOME` configured and `java` on `PATH`)
3. **Android Studio / Android SDK** (`ANDROID_HOME` configured, Platform SDK 35–37, Build-Tools, NDK, and `adb` on `PATH`)
4. **Firebase CLI**: `npm install -g firebase-tools`
5. **Two Android Devices** (recommended for testing real audio/video & Phone Auth OTP)

---

## Step-by-Step Setup Instructions

### 1. Install Dependencies

```powershell
npm.cmd install --legacy-peer-deps
cd firebase\functions
npm.cmd install
npm.cmd run build
cd ..\..
```

### 2. Create & Configure Firebase Project

1. Open the [Firebase Console](https://console.firebase.google.com/) and create a project (upgrade to the **Blaze** plan to deploy Cloud Functions).
2. Enable **Authentication → Sign-in method → Phone**.
   - Optional for local QA: add test phone numbers + OTP codes under **Phone numbers for testing**.
3. Enable **Cloud Firestore** and **Firebase Storage**.
4. Register an Android app with package name `com.connectcall`:
   - Add your debug & release **SHA-1** and **SHA-256** fingerprints (required for Firebase Phone Auth).
   - Get SHA fingerprints:
     ```powershell
     cd android
     .\gradlew signingReport
     ```
   - Download `google-services.json` and place it at:
     `android/app/google-services.json`

### 3. Configure TURN Server & Deploy Backend

For reliable WebRTC calls across mobile carrier NATs and firewalls:
1. Provision a TURN server (e.g., `coturn`, Metered.ca, or Cloudflare Calls/Twilio).
2. Copy `firebase/functions/.env.example` to `firebase/functions/.env` and set `TURN_SERVER_URL`, `TURN_USERNAME`, and `TURN_CREDENTIAL`.
3. Deploy Firestore rules, indexes, Storage rules, and Cloud Functions:
   ```powershell
   firebase login
   firebase use --add
   firebase deploy --config firebase/firebase.json
   ```

### 4. Generate Release Keystore & Configure Signing

1. Create a release upload keystore inside `android/app/`:
   ```powershell
   keytool -genkeypair -v -storetype PKCS12 -keystore android/app/connectcall-release.keystore -alias connectcall -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Add the following to `android/gradle.properties` (or `~/.gradle/gradle.properties` — **never commit passwords**):
   ```properties
   CONNECTCALL_UPLOAD_STORE_FILE=connectcall-release.keystore
   CONNECTCALL_UPLOAD_STORE_PASSWORD=YOUR_STORE_PASSWORD
   CONNECTCALL_UPLOAD_KEY_ALIAS=connectcall
   CONNECTCALL_UPLOAD_KEY_PASSWORD=YOUR_KEY_PASSWORD
   ```

### 5. Build Release APK

```powershell
cd android
.\gradlew assembleRelease
```

The signed release APK will be output at:
`android/app/build/outputs/apk/release/app-release.apk`

Install on two connected Android devices:
```powershell
adb -s <DEVICE_1_SERIAL> install -r android/app/build/outputs/apk/release/app-release.apk
adb -s <DEVICE_2_SERIAL> install -r android/app/build/outputs/apk/release/app-release.apk
```

### 6. Testing End-to-End Calling Between Two Devices

1. Register **User A** and **User B** using two different phone numbers via OTP verification and complete their profiles.
2. On **User A**, open **Search Users** (`+` icon), search User B's mobile number, and tap **Add Contact**.
3. Place an **Audio Call** and verify:
   - Incoming call notification & full-screen alert appear on **User B** (test both foreground and background/screen-locked states).
   - Accept / Decline / Mute / Speaker / Call Timer / End Call work cleanly.
   - Call history updates for both users in **Recent Calls**.
4. Place a **Video Call** and verify:
   - Two-way video + audio stream renders, PiP local preview works, front/back camera switching works, camera on/off works, and ending the call cleans up streams and updates history.
