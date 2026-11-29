# GameFun 2.0.0

More music. More ways to play with Shadow.

- **Unlimited music library:** removed the 50-track limit from file imports, scanning, browsing, and playback.
- **Scan your device for MP3s**, including accessible shared storage and SD cards. Android will ask for audio access the first time.
- **Scan a folder and its subfolders** for MP3s that the device media index misses. Selected folders are remembered for future scans.
- **Search your entire collection**, with the total track count and smooth browsing for large libraries. Rescanning removes stale scanned entries and deduplicates files while preserving manually imported tracks.
- **Guess the Number:** guess Shadow’s number from 1 to 5 in three tries, with higher/lower hints. Earn 20, 10, or 5 points on your first, second, or third guess.
- **Rock Paper Scissors:** play Shadow in a first-to-five match. Win the match for 50 points.
- **Removed Memory**, as requested. Snake, AFK lounge, and Lucky slots remain.
- **Upgrade without losing progress:** existing pets, food, points, tasks, Snake progress, and music imports are kept. New games also save when you leave.
- Updated GitHub build setup to avoid the obsolete Android SDK `tools` package.

Install `GameFun-v2.0.0.apk` over version 1.0.0 without uninstalling. Requires Android 8.0 or newer with an updated Android System WebView.

Music access follows Android storage permissions. Private files inside other apps and protected system locations cannot be scanned; use **Scan a folder** or **Add files** for missing accessible music. No Internet permission, ads, or accounts are added.

Verified locally with 18 game-engine tests, 13 mobile UI tests, 11 native catalog checks including 10,000 tracks, Android release lint, and APK signing verification. Physical-device music scanning, audio playback, permission prompts, and upgrade installation still need a phone check.
