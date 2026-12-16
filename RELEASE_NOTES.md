# Shadow the Cat 4.0.3

- **Five new arcade activities:** Coin Flip, Cylinder Roulette, Fishing, Word of the Day, and Tarot Reading. Eleven activities are reachable through two compact arcade pages.
- **Eight-hour hunger cycle:** hunger now rises by 50 every 8 hours. Existing countdowns are retained on upgrade; subsequent increases and new lives use the new interval. Waking from the active sleep grace period still grants one rescue hour.
- **Quick Draw cooldown:** every played or abandoned duel has a persistent one-hour cooldown. Merely opening the game does not use it.
- **Home music label:** see the playing or paused song without opening Music; tap its title to open the player.
- **Chat with Shadow:** optional local Ollama chat with server address entry, installed-model selection, conversation history for the current visit, errors, and cancellation. Use your computer’s private LAN address while on the same network. The APK does not bundle an AI model; Ollama and a model must already run on your chosen server.
- Cylinder rounds retain their loaded chamber and used look after reopening. Fishing rejects early/late reels and pays each catch once. Chat replies are displayed as text and cannot alter game state.

Install **Shadow-the-Cat-v4.0.3.apk** over the existing installation **without uninstalling** to retain progress and imported music. Package identity and signing key are unchanged. The app now requests network permission for optional local AI; the pet and arcade remain usable offline.

Verified with 36 game-engine tests, 40 mobile UI tests, 21 native music checks, 30 local Ollama transport checks, Android build/lint, and APK identity/signature/checksum verification. Real-device installation, notifications, and Android-to-Ollama inference still need a phone check.
