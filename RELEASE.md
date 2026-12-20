# Release Shadow the Cat 4.0.8 on GitHub

The Android package is `com.gamefun.shadow`, version name `4.0.8`, version code `14`, minimum Android 8.0/API 26, target API 36. Keep the same package ID and existing signing key so existing users can upgrade without uninstalling or losing data.

## Local APK

1. Build with `./scripts/build.ps1 -Release`.
2. Install `release/Shadow-the-Cat-v4.0.8.apk` on a physical Android device and follow [the device checklist](#device-checklist).
3. Push the reviewed source to `laggy-boy/GameFun`. All generated tools, build outputs, and private signing files are excluded by `.gitignore`.
4. Create a GitHub release tagged `v4.0.8`, title it **Shadow the Cat 4.0.8**, and attach `Shadow-the-Cat-v4.0.8.apk` and `Shadow-the-Cat-v4.0.8.apk.sha256`. Use `RELEASE_NOTES.md` as the release description.

The APK is signed with a locally generated, dedicated release key, not Android’s debug key. **Privately back up `.signing/gamefun-release.jks` and `signing.properties` together.** The password is generated randomly and stored in that ignored properties file. Losing the key prevents compatible updates. Do not upload either file, or a zip of this entire working folder, to GitHub.

For future releases, increase `versionCode` and `versionName` in `app/build.gradle`, update artifact names and tag filters, and sign with the same key. Build scripts derive artifact names from package.json. Keep package.json and the Android version name synchronized.

## Optional GitHub Actions release

Configure these repository Actions secrets before running the signed release workflow:

- `ANDROID_KEYSTORE_BASE64`: Base64 encoding of the private `.jks` file.
- `ANDROID_STORE_PASSWORD`: `storePassword` from `signing.properties`.
- `ANDROID_KEY_ALIAS`: `gamefun` for the generated key.
- `ANDROID_KEY_PASSWORD`: `keyPassword` from `signing.properties`.

The included `release.yml` is started explicitly from GitHub Actions using Run workflow, with tag v4.0.8. It runs tests, builds and verifies a signed APK, and publishes the release. It does not rerun on a tag created while publishing a locally built release. For local publication, scripts/github-release.ps1 -Publish uploads the signed APK, source archive, and checksums using Git Credential Manager. It refuses to overwrite an existing release or publish uncommitted/unpushed changes.

For an existing key, create an ignored `signing.properties`:

```properties
storeFile=.signing/gamefun-release.jks
storePassword=YOUR_PRIVATE_PASSWORD
keyAlias=gamefun
keyPassword=YOUR_PRIVATE_PASSWORD
```

CI can instead provide `GAMEFUN_KEYSTORE` (absolute key path), `GAMEFUN_STORE_PASSWORD`, `GAMEFUN_KEY_ALIAS`, and `GAMEFUN_KEY_PASSWORD`. Unsigned release builds without signing configuration are development artifacts; do not distribute them.

## Device checklist

- Seek while playing and paused. Resume, switch tracks and check the displayed times and notification.
- Edit a budget price, mark it as done, restart and check the purchase and balance in History. Verify that removing a different item leaves savings untouched.
- Switch between Page and Text during narration. Check the highlight at different zoom levels and after a page turn.
- In an open PDF, test Ask Shadow against a local model. Check the current page, a multi-page summary, cancellation, follow-ups and history isolation across two PDFs and regular chat.
- Check Utilities on a small screen. Open Budget and return via Back. Test calculator percentages, division by zero and clearing on exit.
- Add installed apps to App Launcher. Check icons, opening apps, returning via Recents, reordering, removing and restoring shortcuts after restarting.
- Connect directly in Ask Shadow, switch models, close and reopen a PDF and confirm the regular Chat model stays unchanged.
- Test PDF opening, zoom, history and removal, and reopen after restarting. Check Read aloud with an installed voice, including highlighting and automatic page turns.
- Install the signed APK; verify all four tabs, food purchases, tasks, Snake touch controls, Guess the Number, Rock Paper Scissors, AFK, and Lucky slots.
- On a fresh install and an upgrade from the old automatic localhost setting, confirm the local server field is empty. Empty Connect must show a prompt without making a request. Type an address, reopen, and confirm it is retained. Clear it, reopen, and confirm it stays empty.
- In Budget, set a goal, add and subtract decimal amounts, add/remove items, and confirm totals, persistence, and independence from shop points. Test invalid amounts, insufficient savings, reopening, and a long internal list.
- While chat is visible, confirm hunger/tax stay paused while disconnected, loading models, waiting for a reply, and typing. Leave chat to resume; background the app and verify elapsed time counts on return.
- Test both arcade pages and all eleven activities on a small phone. Verify Fishing early/late/winning reels, one fixed Cylinder roll and look after reopening, and no duplicated collection.
- Play or abandon Quick Draw, reopen, and verify its one-hour cooldown. Confirm the current hunger countdown survives upgrading and future increases use eight hours; test the one-hour grace rescue.
- Connect Chat with Shadow to a local Ollama server. Test model loading, sending, errors, cancellation, backgrounding, and returning to a fresh chat. Games must remain usable without a server.
- Play/pause/stop a song and verify Home’s track label; tap the label to open Music.
- Confirm the launcher, header, settings, and music notification say Shadow the Cat.
- Complete all four tutorial steps, exercise Back and Skip, reopen, and replay the guide from settings. Upgrades must preserve existing progress.
- In settings, verify the arrow points to the care-reminder switch. Toggle it and reopen to confirm persistence.
- Play Quick Draw: tap early, wait and win, let Shadow win, then background during WAIT and FIRE. Verify no duplicate or cancelled rewards, saved best reaction, and keyboard Space in preview.
- Confirm Home has no task placeholder or completed count when empty. Add a task, return Home, complete it, and check that the row disappears.
- In Snake, verify Up is above Left/Down/Right and test all four arrows by touch. Reversing directly into the snake remains disallowed by the normal game rules.
- Start Snake, leave via Home, reopen, and resume the same paused board.
- Start AFK, close the app, return after two minutes, and verify earnings. Test the two-hour tax boundary and hunger transitions.
- Add local music, lock the phone, check playback and notification controls. Disconnect headphones and verify audio pauses. Test another app requesting audio focus.
- Hide the currently playing track and verify playback stops. Check Previous/Next skip hidden files, rescan, reopen, unhide, and verify the actual file remains on storage.
- Start AFK and verify app navigation stays on AFK until End AFK session. Press Android Home, reopen, and confirm the active session is restored; then end it and switch screens normally.
- Switch Android’s 12/24-hour clock setting and verify Home follows the actual local clock. Confirm Home has no AFK rewards card and Shadow uses its original terminal poses.
- Scan a library with more than 50 MP3s, including an SD card if present; search for and play a track near the end. Repeat the scan and check for duplicates.
- Choose a folder with MP3s nested several levels deep. Reopen the app and rescan. Deny audio permission and verify folder scanning and individual import still work.
- Install the signed 4.0.8 over earlier releases without uninstalling and verify the pet, food, tasks, points, Snake board, and existing music imports remain.
- Grant care notifications, leave the app, and check a reminder. Deny permission and verify the rest of the app still works.
- Rotate, try a small screen and increased font size, reboot, and reopen. Confirm progress is retained.
- Test a future signed upgrade with an increased version code. Never substitute a new signing key for an existing release.

The browser and build tests cannot replace background/audio checks on your physical Android device. See `VALIDATION.md` for checks actually completed in this workspace.

Android behavior references: [foreground service types](https://developer.android.com/develop/background-work/services/fgs/service-types), [inexact alarms](https://developer.android.com/develop/background-work/services/alarms), and [AGP compatibility](https://developer.android.com/build/releases/agp-8-13-0-release-notes).
