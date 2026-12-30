---
title: "Enforce Hardware-Backed Mobile Secrets, Auth, and OWASP MASVS"
summary: "Store tokens exclusively in iOS Keychain or Android Keystore-backed storage, use OAuth2 PKCE with biometric gates and device attestation, and never embed API secrets in binaries."
kind: reference
impact: critical
tags:
  - mobile
  - security
  - authentication
  - keychain
  - owasp-masvs
applies_to:
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "OWASP Mobile Application Security Verification Standard (MASVS)"
    url: "https://mas.owasp.org/MASVS/"
  - title: "Apple Keychain Services Documentation"
    url: "https://developer.apple.com/documentation/security/keychain-services"
  - title: "Android Security Best Practices"
    url: "https://developer.android.com/privacy-and-security/security-best-practices"
  - title: "React Native Security Guide"
    url: "https://reactnative.dev/docs/security"
---

# Enforce Hardware-Backed Mobile Secrets, Auth, and OWASP MASVS

## Guidance

Mobile binaries are distributed directly to untrusted devices and can be decompiled (`apktool`, `jadx`, `Hopper`) in minutes. Security must assume the client binary is public and protect user credentials with OS hardware-backed primitives.

### Secure Credential Storage (Mandatory)

- **ALWAYS store tokens and secrets in OS secure enclaves/keystores**:
  - **iOS**: Keychain Services (`kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly` for background refresh tokens, or `kSecAttrAccessibleWhenUnlockedThisDeviceOnly` for high-security secrets).
  - **Android**: Android Keystore-backed encryption (Tink / `EncryptedSharedPreferences` or encrypted DataStore). Disable unencrypted cloud backup (`android:allowBackup="false"` or explicit `dataExtractionRules`) for sensitive files.
  - **Cross-platform**: `expo-secure-store` / `react-native-keychain` (RN); `flutter_secure_storage` (Flutter).
- **NEVER store JWTs, refresh tokens, session IDs, or PII** in `AsyncStorage`, `UserDefaults`, plaintext `SharedPreferences`, `MMKV` (unencrypted), or SQLite without encryption.

### Authentication & Biometrics

- **OAuth 2.0 + PKCE via system browser**: Always use `ASWebAuthenticationSession` (iOS) or Chrome Custom Tabs (Android) — never embedded `WKWebView`/`WebView` for third-party OAuth (blocked by Google/Apple and breaks SSO/passkeys).
- **Short-lived access tokens + rotating refresh tokens**: Use single-flight refresh locking so concurrent `401` responses trigger one refresh call instead of invalidating the session.
- **Passkeys & Biometrics**: Prefer Credential Manager (Android) / AuthenticationServices (iOS) for passkeys; gate sensitive operations with cryptographic Keychain/Keystore biometric binding (`LAContext` / `BiometricPrompt` + `CryptoObject`), not a bypassable boolean `if (bioOk)`.

### Binary, Network & Backend Hardening

- **Zero static secrets in app bundles**: Never ship private API keys, signing secrets, or service-account credentials inside JS bundles, `Info.plist`, `BuildConfig`, or Dart code. Proxy privileged APIs through your backend.
- **Enforce HTTPS/TLS**: Keep iOS App Transport Security (ATS) enabled and Android `usesCleartextTraffic="false"` in release builds. If adopting TLS certificate pinning for high-risk apps (fintech/health), pin intermediate/SPKI backup hashes and plan rotation before expiry to prevent bricking installed versions.
- **Device attestation & abuse controls**: Use Apple App Attest and Google Play Integrity API for high-value endpoints alongside server-side rate limiting. Never log tokens, passwords, or PII to `Logcat`, `OSLog`, or crash reporters.
