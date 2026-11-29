# Release GameFun 1.0.0 on GitHub

The Android package is `com.gamefun.shadow`, version name `1.0.0`, version code `1`, minimum Android 8.0/API 26, target API 36. The application ID is your app’s permanent update identity. Change it before your first public release if you want to use your own reverse-domain name.

## Local APK

1. Build with `./scripts/build.ps1 -Release`.
2. Install `release/GameFun-v1.0.0.apk` on a physical Android device and follow [the device checklist](#device-checklist).
3. Create a GitHub repository and push the source files. All generated tools, build outputs, and private signing files are excluded by `.gitignore`.
4. Create a GitHub release tagged `v1.0.0`, title it **GameFun 1.0.0**, and attach `GameFun-v1.0.0.apk` and `GameFun-v1.0.0.apk.sha256`. Use `CHANGELOG.md` as the release description.

The APK is signed with a locally generated, dedicated release key, not Android’s debug key. **Privately back up `.signing/gamefun-release.jks` and `signing.properties` together.** The password is generated randomly and stored in that ignored properties file. Losing the key prevents compatible updates. Do not upload either file, or a zip of this entire working folder, to GitHub.

For future releases, increase `versionCode` and `versionName` in `app/build.gradle`, update artifact names and tag filters, and sign with the same key. The workflow intentionally only publishes `v1.0.0` until you update it for the next version.

## Automatic tagged release

Configure these repository Actions secrets before pushing the tag:

- `ANDROID_KEYSTORE_BASE64`: Base64 encoding of the private `.jks` file.
- `ANDROID_STORE_PASSWORD`: `storePassword` from `signing.properties`.
- `ANDROID_KEY_ALIAS`: `gamefun` for the generated key.
- `ANDROID_KEY_PASSWORD`: `keyPassword` from `signing.properties`.

The included `release.yml` runs tests, builds and verifies a signed APK, and publishes it when tag `v1.0.0` is pushed. No repository or GitHub release has been created by the local build. If you use the manual release method, you can omit signing secrets and attach the local APK yourself; the automatic workflow needs the secrets to succeed.

For an existing key, create an ignored `signing.properties`:

```properties
storeFile=.signing/gamefun-release.jks
storePassword=YOUR_PRIVATE_PASSWORD
keyAlias=gamefun
keyPassword=YOUR_PRIVATE_PASSWORD
```

CI can instead provide `GAMEFUN_KEYSTORE` (absolute key path), `GAMEFUN_STORE_PASSWORD`, `GAMEFUN_KEY_ALIAS`, and `GAMEFUN_KEY_PASSWORD`. Unsigned release builds without signing configuration are development artifacts; do not distribute them.

## Device checklist

- Install the signed APK; verify all four tabs, food purchases, tasks, Snake touch controls, Memory, AFK, and Lucky slots.
- Start Snake, leave via Home, reopen, and resume the same paused board.
- Start AFK, close the app, return after two minutes, and verify earnings. Test the two-hour tax boundary and hunger transitions.
- Add local music, lock the phone, check playback and notification controls. Disconnect headphones and verify audio pauses. Test another app requesting audio focus.
- Grant care notifications, leave the app, and check a reminder. Deny permission and verify the rest of the app still works.
- Rotate, try a small screen and increased font size, reboot, and reopen. Confirm progress is retained.
- Test a future signed upgrade with an increased version code. Never substitute a new signing key for an existing release.

The browser and build tests cannot replace background/audio checks on your physical Android device. See `VALIDATION.md` for checks actually completed in this workspace.

Android behavior references: [foreground service types](https://developer.android.com/develop/background-work/services/fgs/service-types), [inexact alarms](https://developer.android.com/develop/background-work/services/alarms), and [AGP compatibility](https://developer.android.com/build/releases/agp-8-13-0-release-notes).
