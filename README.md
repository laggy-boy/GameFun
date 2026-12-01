# Shadow the Cat

Previously GameFun. A virtual pet, a little arcade, and a companion for your everyday tasks. Android version **4.0.2**, based on the supplied Windows console program in `reference/gamefun.cpp`.

- Shadow’s original five-line terminal design, animated through happy, normal, hungry, sleeping, and resting poses, within the same compact mobile layout.
- A compact Home with a centered six-button menu, live device clock, tax and hunger timers, food inventory/cooldowns, and tasks. Main controls fit without page scrolling; long lists scroll inside their panels.
- Kibble, Tuna, and Fancy feast with the original prices, hunger reductions, cooldowns, and time bonuses.
- Snake, Guess the Number, first-to-five Rock Paper Scissors, offline AFK earnings, points-only Roulette, and Quick Draw reaction duels.
- A ten-item task list with completion tracking.
- Home displays the next task only while one exists, with no completed count or empty placeholder. Snake uses Up above Left/Down/Right; every arrow maps to its displayed direction.
- Device MP3 scanning, recursive scans of selected folders, file imports with no 50-track cap, and search across your entire music library.
- Hide/unhide music files without changing or deleting them. Hidden choices persist across restarts and scans; playback skips hidden tracks. Volume controls, looping, background playback, and media notification controls.
- Local progress that catches up after the app is closed or Android kills its process. Snake resumes paused; Guess the Number and RPS retain their rounds. Quick Draw cancels interrupted duels and keeps your best winning reaction.
- A four-step first-run tutorial with Back, Next, Skip, and replay from settings. Care reminders have a visible arrow pointing at their switch.
- Optional care notifications. No account, ads, analytics, servers, or Internet permission.

## Install or upgrade

Install `release/Shadow-the-Cat-v4.0.2.apk`, the signed release APK. Android 8.0 or newer with an updated Android System WebView is required. Version 4.0.2 uses the same package (`com.gamefun.shadow`) and release key as earlier releases: install over the existing app **without uninstalling** to keep progress and imported music. Memory has been removed; an old save on that screen opens the arcade.

## Music discovery

Use **Scan device** to list all MP3s available in Android’s shared media library, including accessible SD-card volumes. The first scan requests audio access (`READ_MEDIA_AUDIO` on Android 13+, storage-read permission on older Android versions). There is no `IS_MUSIC` filter, so recordings and other MP3 audio are included too.

For music the media index misses, use **Folder** and choose its location. The app scans that folder and its subfolders and remembers the grant for future scans. **＋ Files** imports individual audio files. None of these paths imposes a track count limit. Repeated scans deduplicate files and update scanned entries while preserving manual imports. Search covers the full library, and the scrollable list displays any track without rendering thousands of rows at once.

Use **Hide** beside a track to exclude it from the visible library and playback. **Hidden** opens the hidden collection, where **Unhide** restores tracks. This changes only Shadow the Cat’s local library preferences; the source audio files are never deleted, renamed, or changed. Hiding the current track stops it and selects another visible track for future playback. If every track is hidden, unhide one to play again.

Home’s clock uses Android’s current local time and 12/24-hour preference. Browser preview falls back to the browser’s locale clock format.

Android prevents access to other apps’ private files and protected system directories. Folder selection can also be restricted at storage roots and certain Android directories. Missing files can be selected individually when Android permits it. Scanning runs off the main UI thread. Playback continues with the screen off; unplugging headphones pauses it.

## Build on Windows

From PowerShell in the project folder:

```powershell
.\scripts\bootstrap.ps1
# Only on a fresh project with no existing signing identity:
.\scripts\create-release-key.ps1
.\scripts\build.ps1 -Release
.\scripts\package-source.ps1
.\scripts\verify-release.ps1
```

**Keep using the existing key for updates.** Back up `.signing/` and `signing.properties` privately. They are ignored by Git and excluded from source archives. Never upload them.

Bootstrap downloads a local JDK 17, Gradle 8.13, and Android SDK to `.tools/` and accepts the SDK licenses for that environment. The release build runs Android lint and writes a signed APK plus SHA-256 checksum into `release/`. For development, use `./scripts/build.ps1`.

Alternatively, open the project in Android Studio with JDK 17, SDK 36, and Build Tools 35.0.0. AGP is pinned to 8.13.2. Release signing accepts the local properties file or CI environment variables described in `RELEASE.md`.

## Preview and tests

```powershell
npm ci
npm test
npm run check
npm run test:native
npx playwright install chromium
npm run test:ui
npm run preview
```

The browser preview is at `http://127.0.0.1:4173`. Native music scanning, permissions, and background audio require Android. To use an installed browser for Playwright, set `GAMEFUN_BROWSER` to its executable path. Native catalog tests need JDK 17; the test script finds the local bootstrap JDK automatically.

## Game rules

Hunger increases by 50 per hour, to 150. Reaching 150 while awake ends the pet’s life. Sleeping grants 24 additional hours after hunger reaches 150. A fresh start retains food, tasks, and records. Ordinary sleep/wake preserves the running hunger countdown and premium-food bonus. Only waking from an active 150-hunger sleep grace period grants a new one-hour feeding window; an expired grace period cannot be bypassed.

AFK pays 10 points per complete minute and retains partial minutes. Starting AFK keeps you on its dedicated screen until you choose End AFK session; the app restores that screen if a session is active when reopened. Android Home and app switching remain available, and background earnings still catch up. AFK rewards are displayed only in AFK, not on Home. Every two hours, tax clears points; pre-tax AFK earnings are discarded. Purchased food survives. Snake pays 10 points per apple. Guess the Number chooses 1–5 and awards 20/10/5 points for success on attempt 1/2/3. Rock Paper Scissors awards 50 points for winning a first-to-five match; draws do not change scores. Roulette adds twice the bet for three matching numbers from 1–3; otherwise only the bet is lost. The maximum bet is bounded by the available balance and safe payout range, so a tiny bet cannot multiply the entire balance. No real money or redemption is involved.

Quick Draw uses the supplied C++ rules: wait 2–5 seconds for FIRE!, then tap Draw (or press Space) before Shadow’s randomly chosen 350–3000 ms window, in 50 ms steps. Tapping early or tying/losing to Shadow awards nothing. Winning reactions up to 1000/1500/2000 ms earn 100/50/25 points; slower wins earn 10. Each duel pays once. Leaving the screen, opening settings, or backgrounding cancels the current duel. The fastest winning reaction is saved.

The tutorial appears once after installing or updating to this version. Complete it, skip it, or close it; replay it anytime from App info and settings. Existing pets, food, tasks, and music remain intact. The launcher and interface now say Shadow the Cat; the Android package stays the same for compatible updates.

Hunger pauses in the visible tutorial, arcade, shop, feeding, and music screens unless AFK is enabled. Background time always counts. Premium food extends only the next hunger interval. Food cannot be wasted when Shadow is already full. Tasks remain usable during sleep.

Android can delay care notifications. Force-stop stops reminders and playback until the app reopens; saved timestamps still recover simulation progress. Uninstalling or clearing app data removes saved progress. Pet simulation needs no continuously polling background service.

The app bundles its offline interface and uses native Android storage, lifecycle, file pickers, media service, and reminders. See [RELEASE.md](RELEASE.md), [RELEASE_NOTES.md](RELEASE_NOTES.md), and [VALIDATION.md](VALIDATION.md) for release instructions and completed checks.
