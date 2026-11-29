# GameFun 1.0.0 validation

Completed on 29 November 2026:

- `npm test`: 12 game-engine tests passed, covering offline hunger/death, sleeping grace, AFK/tax ordering and partial minutes, food cooldowns/bonuses, menu timer pauses, clock rollback, casino payouts, Snake rules and save recovery.
- `npm run check`: both application JavaScript files passed Node syntax checks.
- `npm run test:ui`: 9 Playwright interaction tests passed in installed Microsoft Edge with a mobile viewport. Screen widths 320, 390 and 600 pixels were checked for horizontal overflow. Tests cover navigation, tasks and text escaping, shopping/feeding, Memory rewards, paused Snake recovery, AFK after a process restart, sleep/reset, the Android back-navigation JavaScript contract, and Lucky slots.
- Home and Arcade browser screenshots were rendered and visually inspected. Screenshots are development previews, not Android device captures.
- `scripts/build.ps1 -Release`: Android release APK compiled and Android release lint passed with zero errors. Lint retains informational warnings for the pinned toolchain and deliberately enabled JavaScript in the bundled, restricted WebView.
- Android `apksigner verify --verbose --print-certs`: release APK signature verified using APK signature scheme v2, with the dedicated 4096-bit RSA GameFun release key.
- Android `aapt dump badging`: package `com.gamefun.shadow`, version name `1.0.0`, version code `1`, minimum SDK `26`, target SDK `36`.
- Release APK checksum generated, and source archive checked to exclude signing keys, passwords, local tools, caches, and build outputs.

No physical Android device or emulator was connected. Installation, OS background lifecycle, file-picker grants, audio focus, screen-off music playback, reminder delivery, and a signed app upgrade have **not** been exercised on an Android device. Follow the checklist in `RELEASE.md` before publishing broadly. Browser tests simulate lifecycle calls and persisted restarts; they do not exercise Android’s process manager or notification subsystem.

## Signing identity

Certificate SHA-256 fingerprint:

```text
07cc9a38305c19b48fb6e2a8b2f6a08df13fbdfbfea7361f923be1073ab40622
```

This is a public certificate fingerprint, not the private signing key. Privately retain the local `.signing/` directory and `signing.properties` for future updates.
