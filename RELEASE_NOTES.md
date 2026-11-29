# GameFun 3.0.0

A compact home for Shadow, with corrected timers and roulette rewards.

- **Sleep timer fixed:** ordinary sleep/wake keeps the existing hunger countdown and any food bonus. Repeated toggling cannot reset the timer. Waking from an active 150-hunger sleep grace period gives one hour to feed, matching the updated C++ code.
- **Roulette point exploit fixed:** a jackpot adds **2× the bet**, rather than doubling the entire point balance. A one-point win adds two points. Losses subtract only the bet, and safe bet limits prevent payout overflow.
- **All key status on Home:** system time, tax countdown, hunger, next-hunger or sleep-grace time, AFK rewards, task status, food counts, and food cooldowns.
- **Minimal centered menu:** Feed, Sleep, Shop, Arcade, Tasks, and Music. Removed the “A little play, a little progress” section and oversized promotional cards.
- **Compact screens:** Home and main app controls fit without page scrolling, including a 320×480 phone viewport. Long task and music collections remain browsable inside their own list panels.
- Keeps all five minigames, unlimited music scanning and search, background progress, and existing local saves.

Install **GameFun-v3.0.0.apk** over version 1.0.0 or 2.0.0 **without uninstalling** to retain progress and music imports. The app uses the same package and signing identity. Requires Android 8.0 or newer with an updated Android System WebView.

Verified with 24 game-engine tests, 17 mobile UI tests, 11 native music catalog checks, Android release lint, and APK signing checks. Real-device installation, background playback, and Android permission behavior still need a phone check.
