# GameFun · Shadow the Cat

A small virtual pet, a little arcade, and a companion for your everyday tasks. Android version **1.0.0**, based on the supplied Windows console program `gamefun.cpp`.

- Animated Shadow with hunger, feeding, sleep, and a fresh start when your pet passes away.
- Kibble, Tuna, and Fancy feast with the original prices, hunger reductions, cooldowns, and food time bonuses.
- Touch-controlled Snake, a new Memory game, offline AFK earnings, and points-only Lucky slots.
- A ten-item task list with completion tracking.
- Local music import, volume controls, track looping, background playback, and media notification controls.
- Progress saves on the device. Hunger, cooldowns, tax, and AFK earnings catch up after the app is closed or the Android process is killed. Snake resumes paused with its board intact.
- Optional care notifications, restored after a reboot. No account, ads, analytics, servers, or Internet permission.

## Install

Use `release/GameFun-v1.0.0.apk` (the signed release APK). Android 8.0 or newer with an up-to-date Android System WebView is required. Enable installation from your browser or file manager when Android prompts you. Keep the same app signing key for all future versions so users can update without uninstalling.

## Build on Windows

From PowerShell in this folder:

```powershell
.\scripts\bootstrap.ps1
.\scripts\create-release-key.ps1  # once only; keep these files private
.\scripts\build.ps1 -Release
```

The bootstrap script downloads a local JDK 17, Gradle 8.13, and the Android SDK to the ignored `.tools/` directory, and accepts the SDK licenses for that environment. The release build runs Android lint, writes the APK and a SHA-256 checksum into `release/`, and signs using your local release key. For development: `./scripts/build.ps1`.

Alternatively, open this folder in Android Studio, use JDK 17, install SDK 36 and Build Tools 35.0.0, and use the Gradle wrapper. AGP is pinned to 8.13.2. A release build needs `signing.properties` or the environment variables documented in [RELEASE.md](RELEASE.md).

## Preview and tests

```powershell
npm ci
npm test
npm run check
npm run preview
```

Open `http://127.0.0.1:4173` for a browser preview. Music and notifications require the Android build. The app itself bundles every UI asset and works without a network connection.

For browser interaction tests, install Chromium once with `npx playwright install chromium`, then run `npm run test:ui`. To use an installed browser, set `GAMEFUN_BROWSER` to the browser executable path. The test suite checks task persistence, food purchases and feeding, game rewards, escaping task text, background catch-up, and small-screen layout.

Create a source-only archive suitable for GitHub with `./scripts/package-source.ps1`. It uses an explicit allowlist to exclude private keys and local tools.

## Original rules and mobile behavior

Hunger increases by 50 per hour, to 150. Reaching 150 while awake ends the pet’s life; sleeping grants 24 additional hours once hunger reaches 150. Resetting the pet keeps inventory, tasks, and records. Waking resets the next hunger countdown to one hour, as in the source.

AFK mode pays 10 points per complete minute and keeps its partial minute. Every two hours, tax clears points; earnings from before the last tax are discarded. Unspent food survives. Snake pays 10 points per apple. Lucky slots uses three numbers from 1 to 3; matching all three doubles the entire point balance, otherwise the bet is lost. There is no real money or redemption.

As in the console menus, hunger pauses while the arcade, shop, feeding, or music screen is visible, except when AFK is on. Hunger always catches up while the app is in the background. Premium food only extends the next hunger interval. Food cannot be wasted when Shadow is already full. Tasks remain usable while Shadow sleeps.

The Android version replaces the Windows console/COM APIs with an offline, bundled WebView interface and native Android lifecycle, storage, file-picker, media service, and reminder components. No Windows binaries or external website are wrapped. The original reference is preserved under `reference/`.

Android may delay care notifications in battery-saving modes. Force-stop stops reminders and playback until the app is reopened; timestamp-based progress still catches up. Clearing data or uninstalling removes progress. A permanently running pet service is unnecessary: saved timestamps keep simulation consistent without a polling loop in the background.

See [RELEASE.md](RELEASE.md) for GitHub release and signing instructions, and [CHANGELOG.md](CHANGELOG.md) for version 1.0.0 release notes.
