---
title: "Automate App Signing, Privacy Compliance, and Store Releases"
summary: "Configure reproducible EAS/Fastlane signing (App Store Connect & Play App Signing AAB), declare privacy manifests and Data Safety disclosures, enforce store metadata limits, and ship via staged rollouts."
kind: process
impact: standard
tags:
  - mobile
  - release
  - signing
  - app-store
  - google-play
applies_to:
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "Android App Signing Guide"
    url: "https://developer.android.com/studio/publish/app-signing"
  - title: "Apple App Store Review Guidelines"
    url: "https://developer.apple.com/app-store/review/guidelines/"
  - title: "Expo EAS Build Introduction"
    url: "https://docs.expo.dev/build/introduction/"
  - title: "Flutter Android Deployment Guide"
    url: "https://docs.flutter.dev/deployment/android"
---

# Automate App Signing, Privacy Compliance, and Store Releases

## Preconditions

- Confirm Apple Developer account (Team ID, App Store Connect API key) and Google Play Console account (Play App Signing enabled, upload keystore securely stored outside Git).
- Never claim store readiness unless signing credentials, bundle/application IDs, release build configuration (R8/Hermes/Impeller), and privacy disclosures are verified.

## Procedure

1. **Reproducible Signing & Build Pipeline**:
   - **Expo / RN**: Use **EAS Build** (`eas build --platform all --profile production`) and **EAS Submit**, keeping signing keys managed in EAS credentials or encrypted CI secrets. Reserve **EAS Update** (OTA) strictly for JS/asset fixes — never for native module or permission changes.
   - **Flutter / Native**: Automate builds and uploads with **Fastlane** (`match` for iOS certificates/profiles, `supply` for Play Console, `deliver` for App Store Connect). Build **AAB** (`*.aab`) for Google Play (never legacy APK for store distribution) and archive signed `.ipa` with matching `.dSYM` uploads to crash reporting.
2. **Privacy, Permissions & Policy Gates (Top Rejection Causes)**:
   - **iOS**: Include `PrivacyInfo.xcprivacy` declaring Required Reason APIs (e.g., `UserDefaults`, file timestamps, disk space), clear purpose strings (`NSCameraUsageDescription`, etc.), Sign in with Apple whenever third-party social login is offered, and in-app account deletion whenever account creation exists.
   - **Android**: Complete Google Play Data Safety declarations matching actual SDK data collection, target current required `targetSdkVersion`, and provide justification for sensitive permissions (background location, exact alarms, `POST_NOTIFICATIONS`).
3. **Store Metadata & ASO Limits**:
   - **App Store**: Title ≤ 30 chars, Subtitle ≤ 30 chars, Keywords ≤ 100 chars (comma-separated, no spaces, no duplicate title words or competitor names), Promotional Text ≤ 170 chars.
   - **Google Play**: Title ≤ 30 chars, Short Description ≤ 80 chars, Full Description ≤ 4000 chars.
   - Trigger in-app review prompts (`SKStoreReviewController` / `requestReview`, Play In-App Review API) only after positive user milestones — never on cold launch or right after an error.
4. **Staged Rollout & Monitoring**:
   - Ship to internal testers (TestFlight / Play Internal Track) first, then roll out phased production (`1% → 5% → 20% → 100%` on Play; 7-day Phased Release on App Store) while watching crash-free sessions, ANR rate (< 0.47%), and crash rate (< 1.09% Android Vitals bad-behavior thresholds).

## Rollback

Halt the phased rollout immediately in Play Console or App Store Connect if crash/ANR rates spike; ship a hotfix build with incremented version code/build number (stores do not allow binary downgrade) or roll back an OTA JS update via `eas update` if the regression is JS-only.

## Exit Gate

Signed AAB and IPA build cleanly in CI, symbol files (`dSYM` / `mapping.txt`) are archived in crash monitoring, privacy manifests and review notes (including demo credentials if gated behind login) are complete, and smoke tests pass on physical iOS and Android devices.
