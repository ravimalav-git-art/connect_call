# ConnectCall ProGuard / R8 Rules

# React Native WebRTC
-keep class org.webrtc.** { *; }
-dontwarn org.webrtc.**
-keep class com.oney.WebRTCModule.** { *; }

# React Native CallKeep
-keep class io.wazo.callkeep.** { *; }
-dontwarn io.wazo.callkeep.**

# Notifee
-keep class app.notifee.core.** { *; }
-keep class io.invertase.notifee.** { *; }

# React Native Firebase
-keep class io.invertase.firebase.** { *; }
-dontwarn io.invertase.firebase.**

# React Native Reanimated & Worklets
-keep class com.swmansion.reanimated.** { *; }
-keep class com.swmansion.worklets.** { *; }
-keep class com.facebook.react.turbomodule.** { *; }

# InCallManager
-keep class com.zxcpoiu.incallmanager.** { *; }
