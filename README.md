# Shadow the Cat

Previously GameFun. A virtual pet, a little arcade, and a companion for your everyday tasks. Android version **4.0.8**, based on the supplied Windows console program in `reference/gamefun.cpp`.

- Shadow’s original five-line terminal design, animated through happy, normal, hungry, sleeping, and resting poses, against a purple mountain sky.
- Purple controls respond to taps. Screens and dialogs animate as they open. Reduced motion turns off these effects.
- A compact Home with a centered menu for Chat, Utilities and PDF reading, live device clock, tax and hunger timers, food inventory/cooldowns, and tasks. Main controls fit without page scrolling; long lists scroll inside their panels.
- Kibble, Tuna, and Fancy feast with the original prices, hunger reductions, cooldowns, and time bonuses.
- Snake, Guess the Number, first-to-five Rock Paper Scissors, offline AFK earnings, points-only Roulette, Quick Draw reaction duels, Coin Flip, Cylinder Roulette, Fishing, Word of the Day, and Tarot. The eleven activities use two compact arcade pages.
- A ten-item task list with completion tracking.
- Budget: a PHP savings goal, balance, missing amount, and an editable shopping list with exact totals and transaction history. Saved locally across restarts and kept separate from shop points.
- Home displays the next task only while one exists, with no completed count or empty placeholder. Snake uses Up above Left/Down/Right; every arrow maps to its displayed direction.
- Device MP3 scanning, recursive scans of selected folders, file imports with no 50-track cap, and search across your entire music library.
- Hide/unhide music files without changing or deleting them. Hidden choices persist across restarts and scans; playback skips hidden tracks. Volume controls, looping, background playback, and media notification controls.
- Local progress that catches up after the app is closed or Android kills its process. Snake resumes paused; Guess the Number and RPS retain their rounds. Quick Draw cancels interrupted duels and keeps your best winning reaction.
- A four-step first-run tutorial with Back, Next, Skip, and replay from settings. Care reminders have a visible arrow pointing at their switch.
- A Home music label showing the playing or paused track. Tap it to open the player.
- Optional local Ollama chat: choose your computer’s local server, refresh installed models, and talk with Shadow. The app adds network permission for this feature; the pet and arcade still work offline. No account, ads, or analytics.

## Install or upgrade

Install `release/Shadow-the-Cat-v4.0.8.apk`, the signed release APK. Android 8.0 or newer with an updated Android System WebView is required. Version 4.0.8 uses the same package (`com.gamefun.shadow`) and release key as earlier releases: install over the existing app **without uninstalling** to keep progress and imported music. Memory has been removed; an old save on that screen opens the arcade.

## PDF reader

Select **PDF → Open PDF** on Home. The reader renders original pages and pictures with [PDF.js 5.4.624](https://github.com/mozilla/pdf.js/releases/tag/v5.4.624), bundled with its [license](app/src/main/assets/pdfjs/LICENSE). Use **Page** or **Text**, the zoom controls and the arrows to navigate. The limit is 64 MB per document. Password-protected PDFs require an unlocked copy. Text extraction depends on the PDF's layout and embedded text. Scanned pages remain viewable without OCR.

The reader keeps local copies in IndexedDB, grouped by file contents. **PDF history** returns to your list and each item remembers the last page you opened. Choose **Remove**, then **Confirm** to remove the stored copy. The original is untouched. Clearing app data or uninstalling deletes saved copies.

**Read aloud** uses your device's speech engine and continues across pages. Page and Text views highlight the current word when the voice supplies timing, or the current passage otherwise. Narration pauses when you leave the app and ends on a page without selectable text or at the end of the document. Use an installed offline voice for offline playback. Word placement depends on how the PDF encodes its text.

### Ask Shadow

Open a PDF, tap **Ask Shadow** and expand **Ollama**. Enter your local server address, tap **Connect** and choose a chat-capable model. The reader can start with saved Chat settings and remember its own server and model. **Saved** means the configuration is available. Tap **Connect** to refresh the model list. Choose a tool or select **Ask a question** and type your question. Tap **Ask** to send your request and extracted text to the selected Ollama server. **Current page** uses the visible page. Other tools read the document in sections when necessary and skip pages without selectable text. Check answers against the source, especially when a PDF has complex layouts.

The app keeps up to 12 exchanges for each saved PDF on this device. Follow-up questions include excerpts from recent exchanges about that PDF. **Clear history** removes the conversation. Removing the stored PDF also removes its conversation. Regular chat stays separate.

## Chat with Shadow

The local server address starts empty. Type your own address before choosing Connect; an empty field sends no request. Upgrading clears the previous automatically filled localhost address. Addresses you enter yourself stay saved on your device.

Install Ollama and download a chat-capable local model on your computer. Connect the phone and computer to the same local network. In the app, open **Chat with Shadow**, enter the computer’s private IP and Ollama port (for example, `http://192.168.1.10:11434`), then choose **Connect** and select a model. Ollama must listen on that local address and the computer’s firewall must allow the phone to reach the port. A phone’s `127.0.0.1` refers to that phone, not the computer; the Android emulator can use `10.0.2.2` to reach its host.

The app uses [Ollama’s model-list API](https://docs.ollama.com/api/tags) and [chat API](https://docs.ollama.com/api/chat). See [Ollama’s local-network setup](https://docs.ollama.com/faq#how-can-i-expose-ollama-on-my-network) for server binding. The APK contains the client, not an embedded model. Use a downloaded local model for offline inference; your configured server controls model execution.

While the chat screen is visible, hunger and tax countdowns pause, including during model loading and replies. Leaving chat resumes them; background time still counts. Food cooldowns and Quick Draw cooldowns continue normally. Any tax already due is processed before the chat pause begins.

Only loopback and private IPv4 addresses are accepted. Connections are made natively, never through a remotely navigable WebView. Requests are cancellable, have a 2 MB response limit and a two-minute timeout, and redirects are blocked. The WebView’s `connect-src 'none'` policy stays in place. Chat messages go to the server you explicitly select. Regular chat history clears when you leave. Chat and Ask Shadow can remember separate addresses and models. Shadow’s AI can return text and cannot modify points, tasks, files, or pet state.

## Music discovery

Drag the position slider between elapsed time and track length to seek while playing or paused. The volume slider controls loudness independently.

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

## Utilities

Open **Utilities** from Home. The pencil beside App Launcher opens shortcut editing directly.

- **Calculator** works offline and processes operations in the order entered. Use **AC** to clear. Leaving the calculator discards the calculation.
- **App Launcher** starts empty. Use **Add app** to search for apps available to launch on this Android profile. Tap the ones you want, then **Done**. Tap a shortcut to switch apps. Use **Edit** to drag shortcuts, move them with arrows or remove them. Your selection and its order stay on this device. Removing a shortcut never uninstalls the app.

### Budget

Open **Utilities → Budget** from Home to set a PHP goal, add savings, subtract savings, and maintain a to-buy list. The Missing amount is the goal minus savings, floored at zero. Choose **Edit** next to an item. **Edit value** changes its price. **Mark as done** subtracts the price from savings and removes the item if you have enough saved. **Remove** deletes just the item. **History** shows up to 1,000 deposits, withdrawals and purchases with dates, times and resulting balances. The to-buy total is independent of your savings goal and game shop points.

Amounts allow up to two decimal places, entered without commas, and are stored as integer centavos to avoid rounding drift. Individual amounts, the goal, and the savings balance are limited to PHP 1,000,000,000; savings cannot go negative. The list supports 100 items, with names up to 120 characters, and scrolls within its own panel. Budget state saves on this device and is not part of the Ollama chat history. Hunger pauses while Budget is visible; the tax countdown continues and never resets your budget.

## Game rules

On upgrade, the current hunger countdown is preserved. Subsequent hunger increases and new lives use the eight-hour interval. Waking from an active 150-hunger grace period still gives exactly one rescue hour.


Hunger increases by 50 every 8 hours, to 150. Reaching 150 while awake ends the pet’s life. Sleeping grants 24 additional hours after hunger reaches 150. A fresh start retains food, tasks, and records. Ordinary sleep/wake preserves the running hunger countdown and premium-food bonus. Only waking from an active 150-hunger sleep grace period grants a new one-hour feeding window; an expired grace period cannot be bypassed.

AFK pays 10 points per complete minute and retains partial minutes. Starting AFK keeps you on its dedicated screen until you choose End AFK session; the app restores that screen if a session is active when reopened. Android Home and app switching remain available, and background earnings still catch up. AFK rewards are displayed only in AFK, not on Home. Every two hours, tax clears points; pre-tax AFK earnings are discarded. Purchased food survives. Snake pays 10 points per apple. Guess the Number chooses 1–5 and awards 20/10/5 points for success on attempt 1/2/3. Rock Paper Scissors awards 50 points for winning a first-to-five match; draws do not change scores. Roulette adds twice the bet for three matching numbers from 1–3; otherwise only the bet is lost. The maximum bet is bounded by the available balance and safe payout range, so a tiny bet cannot multiply the entire balance. No real money or redemption is involved.

Quick Draw uses the supplied C++ rules: wait 2–5 seconds for FIRE!, then tap Draw (or press Space) before Shadow’s randomly chosen 350–3000 ms window, in 50 ms steps. Tapping early or tying/losing to Shadow awards nothing. Winning reactions up to 1000/1500/2000 ms earn 100/50/25 points; slower wins earn 10. Each duel pays once. Every played or abandoned duel starts a one-hour cooldown, retained across reopening; merely visiting the game does not start it. Leaving the screen, opening settings, or backgrounding cancels the current duel. The fastest winning reaction is saved.

The tutorial appears if it has not already been completed or skipped; it can be replayed at any time. Complete it, skip it, or close it; replay it anytime from App info and settings. Existing pets, food, tasks, and music remain intact. The launcher and interface say Shadow the Cat; the Android package stays the same for compatible updates.

Cylinder Roulette fixes one loaded chamber for the round and permits one look. Quitting with the loaded chamber next pays 100 points, two pulls away pays 50, and farther away pays 0. A loaded pull loses the round. The round and used look survive reopening. Fishing waits 2.5–6 seconds for BITE! and requires a reel strictly before 1.5 seconds; catches pay 10/25/50 points with the source’s 65/25/10 distribution. Early or late reels pay nothing. Coin Flip returns Yes/No; Word of the Day follows the local calendar through the supplied 31-word list; Tarot draws from 22 cards with upright/reversed reflection prompts. These last three activities do not alter points.

Hunger pauses in the visible tutorial, arcade, shop, feeding, music, and Budget screens unless AFK is enabled. Background time always counts. Premium food extends only the next hunger interval. Food cannot be wasted when Shadow is already full. Tasks remain usable during sleep.

Android can delay care notifications. Force-stop stops reminders and playback until the app reopens; saved timestamps still recover simulation progress. Uninstalling or clearing app data removes saved progress. Pet simulation needs no continuously polling background service.

The app bundles its offline interface and uses native Android storage, lifecycle, file pickers, media service, and reminders. See [RELEASE.md](RELEASE.md), [RELEASE_NOTES.md](RELEASE_NOTES.md), and [VALIDATION.md](VALIDATION.md) for release instructions and completed checks.
