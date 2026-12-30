---
title: "Implement Push Notifications, Universal Links, and App Links"
summary: "Configure APNs/FCM with Android Notification Channels, data vs notification payload discipline, verified HTTPS Universal Links (AASA) and App Links (assetlinks.json), and device CLI testing."
kind: reference
impact: standard
tags:
  - mobile
  - push-notifications
  - deep-linking
  - universal-links
  - app-links
applies_to:
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "Apple Supporting Associated Domains (Universal Links)"
    url: "https://developer.apple.com/documentation/xcode/supporting-associated-domains"
  - title: "Android App Links Verification Guide"
    url: "https://developer.android.com/training/app-links"
  - title: "Apple UserNotifications Framework"
    url: "https://developer.apple.com/documentation/usernotifications"
  - title: "Android Notification Channels Guide"
    url: "https://developer.android.com/develop/ui/views/notifications/channels"
---

# Implement Push Notifications, Universal Links, and App Links

## Guidance

### Verified HTTPS Deep Links (Day-One Architecture)

Prefer verified HTTPS links over custom URL schemes (`myapp://`), which lack domain ownership verification, cannot fall back to web when uninstalled, and can be hijacked by another app.

- **iOS Universal Links**:
  1. Host `https://<domain>/.well-known/apple-app-site-association` (valid JSON, `Content-Type: application/json`, **no `.json` extension**, HTTPS 200 with zero redirects).
  2. Add `applinks:<domain>` to Associated Domains entitlements (remember Apple's CDN caches AASA updates; use `?mode=developer` during local testing).
- **Android App Links**:
  1. Host `https://<domain>/.well-known/assetlinks.json` containing the exact release (and Play App Signing!) SHA-256 certificate fingerprints + `package_name`.
  2. Declare `android:autoVerify="true"` on the `<intent-filter>` in `AndroidManifest.xml`.
- **Routing & auth handoff**: Always validate/sanitize deep-link parameters (treat URLs as untrusted input), preserve pending deep-link targets across login walls, and test all three states: cold start (killed), warm resume (background), and foreground.
- **CLI verification**:
  - iOS Simulator: `xcrun simctl openurl booted "https://example.com/item/42"`
  - Android Emulator: `adb shell am start -W -a android.intent.action.VIEW -d "https://example.com/item/42"` and `adb shell pm get-app-links <package>`

### Push Notifications (APNs & FCM)

- **Permission priming**: Never request notification permission on first launch before explaining value; Android 13+ (`POST_NOTIFICATIONS`) and iOS allow only one system prompt before users must dig into Settings.
- **Android Notification Channels (mandatory API 26+)**: Create semantic channels (`messages`, `orders`, `promotions`) at startup with appropriate importance so users can mute marketing without disabling critical alerts.
- **Payload discipline**: Understand `notification` payloads (OS renders when backgrounded, bypasses app handler until tapped) vs `data`-only payloads (invokes background handler for custom localization/decryption; on iOS requires `content-available: 1` and `apns-push-type: background`, subject to OS throttling).
- **Grouping & token lifecycle**: Set `threadIdentifier` (iOS) / `setGroup` + summary notification (Android) to avoid spamming the lock screen. Upload rotated push tokens on launch and **delete/unbind tokens on logout** so the next user on a shared device never receives private notifications.
