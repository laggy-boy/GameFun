# Shadow the Cat 4.0.8 validation

## Completed locally

- **45 game-engine tests:** original pet/AFK/tax/food/Snake rules, v1 save migration, Guess the Number rewards/hints/input handling, all RPS combinations, drawn/lost matches, and prevention of duplicate rewards after restoring completed games.
- **59 Playwright UI tests:** navigation at widths 320/390/600, tasks and escaped text, purchases/feeding, new-game persistence and rewards, Memory removal with retained possessions, Snake/background recovery, AFK catch-up, sleep/reset/back behavior, slots, and both new games at 320 pixels wide.
- **Large-library UI:** a mocked native bridge supplies 6,000 tracks. The test scrolls to, searches for, and plays track 6,000, checks its actual playback index, and exercises the Scan device action.
- **21 native Java catalog checks:** 10,000 tracks retained, selecting beyond track 50, duplicate scans, equivalent-file keys, uncapped imports, selection after sorting, stale scanned-entry replacement, manual-import preservation, and MP3 detection, hidden-track skipping in both directions, wraparound, all-hidden handling, and preservation of hidden identity after rescans/provider normalization.
- Existing engine checks cover every Quick Draw reward tier, random limits and waiting delays, strict tie/loss boundaries, input before a rendered cue, repeated shots, cancellation, score overflow protection, and saved best/tutorial migration.
- Existing UI checks cover tutorial forward/back/completion/skip/replay and Android Back, preserved upgrade possessions, four tutorial steps at 320×480, the reminder arrow and saved switch, early held touches, a real touch win, timeout, background cancellation, best-reaction persistence, renamed branding, and Quick Draw layout at maximum balance.
- Existing engine checks cover eight-hour hunger and upgrade preservation, persistent Quick Draw cooldowns, fixed Cylinder rolls and one-use looks, collection distance and duplicate prevention, Fishing timing/reward boundaries, Coin Flip/Tarot outcomes, and daily-word leap-day/calendar behavior.
- Existing UI checks cover both arcade pages, every screen at 320×480, yes/no flips, persisted Cylinder rounds and single collection, Fishing early touches/wins/cancellation, daily-word rollover, Tarot orientation, safe chat/model text rendering, model/error/empty-list/cancellation flows, saved server selection, and Home music labels.
- **30 local Ollama transport checks:** private/loopback endpoint validation, real loopback HTTP model/chat requests, UTF-8 payloads, status handling, blocked redirects, bounded responses, cancellation, and request timeout.
- Existing server-setting checks verify blank initial server state, clearing of the previous automatic localhost address, preservation of owner-entered addresses (including intentionally typed localhost), no request for an empty connection attempt, retained game points, and persistence after clearing the field.
- New budget engine tests cover exact centavo parsing, fractional input rejection, bounds and overdrafts, list totals/removal, saved-data migration/sanitization, and independence from game points, tax, and pet revival.
- New budget UI checks cover PHP calculations and persistence, safe item names, invalid entries, prevention of stale closed-form submissions, maximum amounts, 100-item internal scrolling, and the nine-button Home layout.
- Chat timer checks cover paused hunger/tax while visible or awaiting models, normal cooldown progress, tax due before entry, leaving chat, background catch-up, sleep grace, and clock rollback.
- Utilities checks cover calculator operations, percentages, errors, clearing on exit, and Back navigation. A simulated Android catalog exercises shortcut selection, ordering, launching and removal. The PDF connection test checks setup from a blank address, remembered settings and a separate model from regular Chat.
- Purchase tests cover edited prices, insufficient savings, duplicate submission and the 1,000-entry history limit. Playback tests exercise the position slider with a simulated music service.
- Reader tests compare the highlighted word's bounds with the source page at two zoom levels. Ask Shadow tests check page scope, conversation persistence and isolation, cancellation, and combining sections of a nine-page document using simulated replies.
- PDF tests generate sample documents, check history, removal and resume after reload, and verify word and passage highlighting, scrolling, rate changes, cancellation and automatic page turns with simulated voice callbacks.
- The Home landscape loads locally. Page and dialog transitions and press feedback follow the reduced-motion preference.
- JavaScript syntax checks passed.
- Patch regressions verify that Home hides its task row when empty and removes completion counts, Snake’s square arrows occupy the reference positions at 320×480 and 390×844, and tapping each arrow actually moves the head in that direction.
- New UI checks cover original terminal-frame animation, removal of AFK rewards from Home, the device clock bridge in 12- and 24-hour formats, AFK navigation staying locked until End, restored AFK sessions, automatic unlock after pet death, hide/unhide with rescan/reopen, and recovery from an all-hidden library.
- Sleep regressions verify retained hunger/tax deadlines and food bonuses, repeated toggles, active-grace wake behavior, and expired-grace handling. Roulette regressions verify linear bet-sized rewards, invalid input rejection, overflow limits, and post-tax balance checks.
- Layout tests verify Home at 320×480, 320×568, 360×592, 390×760, and 640×360, plus every app screen at 320×480. Task/music panels retain internal scrolling without moving the page controls. Fake-clock tests verify the live main-screen clock and tax rollover.
- Signed Android release build and release lint passed with zero errors. Informational warnings remain for the pinned build toolchain and the deliberately enabled, restricted local WebView.
- Android APK signature verified, and the signing certificate compared with the version 1.0.0 APK to ensure upgrade identity is unchanged.
- APK manifest checked for package `com.gamefun.shadow`, display name `Shadow the Cat`, version name `4.0.8`, version code `14`, minimum SDK 26, and target SDK 36.
- APK/source archive SHA-256 checksums generated and verified. Public source archive checked for required source files and exclusion of signing files, private keys, caches, and build outputs.
- Browser screenshots of Home, Arcade, Guess the Number, RPS, Music, Tutorial, and Quick Draw rendered for visual inspection.

## Physical-device checks still required

Physical-device checks have not been run for this release. Installed app discovery, icon rendering and switching to other apps need testing on Android. Test the Android document picker, persistence across restarts, installed voice output and word timing on a phone. The MediaStore query, recursive DocumentsProvider traversal, Android audio/storage permission prompts, persisted grants after reboot, real screen-off playback, notification delivery, and actual installation over earlier releases have **not** been exercised on Android here. The native catalog tests verify playlist logic; the browser tests use a mocked bridge and cannot prove Android provider or process-manager behavior. Follow the device checklist in `RELEASE.md` before relying on those OS integrations.

The Android clock preference formatter, persisted hidden-track preferences, and service stopping/skipping behavior also need a physical-device check. Their Java code compiles and passes lint; UI tests use a simulated native bridge.

The Ollama HTTP layer is tested against a controlled local HTTP server, and both AI interfaces use a mocked native bridge. A real Android-to-computer Ollama session, Android LAN/firewall behavior, and model inference have not been exercised on a physical device here. The APK contains no embedded model.

## Signing identity

The existing version 1 release key is reused. Its public certificate SHA-256 fingerprint is:

```text
07cc9a38305c19b48fb6e2a8b2f6a08df13fbdfbfea7361f923be1073ab40622
```

The local `.signing/` directory and `signing.properties` must remain private and backed up for future updates.
