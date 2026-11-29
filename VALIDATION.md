# GameFun 2.0.0 validation

## Completed locally

- **18 game-engine tests:** original pet/AFK/tax/food/Snake rules, v1 save migration, Guess the Number rewards/hints/input handling, all RPS combinations, drawn/lost matches, and prevention of duplicate rewards after restoring completed games.
- **13 Playwright UI tests:** navigation at widths 320/390/600, tasks and escaped text, purchases/feeding, new-game persistence and rewards, Memory removal with retained possessions, Snake/background recovery, AFK catch-up, sleep/reset/back behavior, slots, and both new games at 320 pixels wide.
- **Large-library UI:** a mocked native bridge supplies 6,000 tracks. The test scrolls to, searches for, and plays track 6,000, checks its actual playback index, and exercises the Scan device action.
- **11 native Java catalog checks:** 10,000 tracks retained, selecting beyond track 50, duplicate scans, equivalent-file keys, uncapped imports, selection after sorting, stale scanned-entry replacement, manual-import preservation, and MP3 detection.
- JavaScript syntax checks passed.
- Signed Android release build and release lint passed with zero errors. Informational warnings remain for the pinned build toolchain and the deliberately enabled, restricted local WebView.
- Android APK signature verified, and the signing certificate compared with the version 1.0.0 APK to ensure upgrade identity is unchanged.
- APK manifest checked for package `com.gamefun.shadow`, version name `2.0.0`, version code `2`, minimum SDK 26, and target SDK 36.
- APK/source archive SHA-256 checksums generated and verified. Public source archive checked for required source files and exclusion of signing files, private keys, caches, and build outputs.
- Browser screenshots of Home, Arcade, Guess the Number, RPS, and Music rendered for visual inspection.

## Physical-device checks still required

No Android device or emulator is attached. The MediaStore query, recursive DocumentsProvider traversal, Android audio/storage permission prompts, persisted grants after reboot, real screen-off playback, notification delivery, and actual installation over version 1.0.0 have **not** been exercised on Android here. The native catalog tests verify playlist logic; the browser tests use a mocked bridge and cannot prove Android provider or process-manager behavior. Follow the device checklist in `RELEASE.md` before relying on those OS integrations.

## Signing identity

The existing version 1 release key is reused. Its public certificate SHA-256 fingerprint is:

```text
07cc9a38305c19b48fb6e2a8b2f6a08df13fbdfbfea7361f923be1073ab40622
```

The local `.signing/` directory and `signing.properties` must remain private and backed up for future updates.
