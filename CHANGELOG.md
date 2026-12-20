# Shadow the Cat 4.0.8

- **Utilities** brings Budget, Calculator and App Launcher together on Home, with Shadow overlooking the purple mountain valley. Your savings, shopping list and transaction history are still in Budget.
- **Calculator** handles everyday arithmetic, percentages, decimals and negative numbers. It keeps no calculation history.
- **App Launcher** lets you pick your favorite installed apps. Tap the pencil to edit shortcuts, drag to rearrange them or use the arrows. Removing a shortcut leaves the app installed.
- **Ask Shadow** can now connect to Ollama directly from an open PDF. Expand **Ollama**, enter your local server address and tap **Connect**. Choose a model for PDFs without changing your Chat model.

# Shadow the Cat 4.0.7

- **Budget** puts your PHP goal and savings balance at the top. Tap **Edit** beside an item to change its price, mark it as done, or remove it. **Mark as done** deducts the current price once. **Remove** leaves savings untouched.
- **Budget history** shows your last 1,000 deposits, withdrawals and purchases on this device, with the time and balance after each transaction.
- **Music** has a draggable playback slider with elapsed time and track length. You can jump to a new position while playing or paused.
- **Read aloud** highlights the same word or passage in the original PDF and Text views. The highlight follows zoom and page changes.
- **Ask Shadow** is available inside an open PDF. Get a summary, key points, a page summary, a simpler explanation, a study guide or a practice quiz. You can also ask your own questions. Each PDF has its own conversation, separate from Chat with Shadow.

# Shadow the Cat 4.0.6

- **PDF reader** — Open a PDF from Home, zoom in on original pages and images, or switch to Text for a readable layout. PDF history remembers your page. Removing a saved copy leaves your original file alone.
- **Read aloud** — Pause, resume, stop, and adjust speed. In Text view, a purple highlight follows the current word or passage and scrolls with you. Narration continues to the next page automatically and stops at the end.
- **Purple theme** — Shadow keeps the original terminal animation against a new mountain sky. Buttons and menus animate when opened, with support for reduced motion.
- **Snake and chat** — Larger direction buttons make Snake easier to control. Chat hides the hunger and tax indicators while both timers stay paused on that screen.

# Shadow the Cat 4.0.5

- Shadow keeps the original five-line terminal animation against a purple mountain sky.
- The new purple theme covers Home, dialogs, games, music, and the Android launcher icon. Home uses larger controls on tall phones and a compact layout on smaller screens.
- Buttons respond to taps, and opening screens and dialogs fade in. The app respects reduced motion for these effects. Snake’s direction buttons stay in place while opening.

# Shadow the Cat 4.0.4

- Add the PHP Budget app: savings goal, balance, missing amount, add/subtract savings, and a to-buy list with prices, totals, and removal.
- Save budgets locally across app restarts, using exact centavos and keeping them independent of shop points.
- Pause hunger and tax while AI chat is visible, including model/reply waits. Resume both on leaving or backgrounding.
- Add Budget to the compact Home menu, chat timer indicators, and regression checks for new calculations, storage, and timer behavior.

# Shadow the Cat 4.0.3

- Consolidate the previous 4.0.3 and 4.0.4 releases into the current 4.0.3 release. Android version code 9 permits upgrades from either previous build.
- Start the local server address empty; clear the prior automatic localhost setting, retain owner-entered addresses, and reject empty connection requests.
- Include eight-hour hunger, the persistent Quick Draw cooldown, Home music titles, five new arcade activities, and local Ollama chat.
- Preserve existing progress, music imports, cooldowns, and unfinished Cylinder rounds.

# Shadow the Cat 4.0.2

- Rename the app to Shadow the Cat while keeping the Android upgrade identity.
- Add a first-run tutorial with skip, back/next, and replay from settings.
- Point an arrow at the care reminder switch.
- Add Quick Draw from the supplied C++ rules, with touch/Space controls, tiered rewards, saved best reaction, and cancellation of interrupted duels.
- Expand engine/UI regressions for onboarding, upgrade preservation, reaction boundaries, held touches, cancellation, and compact layouts.

# GameFun 4.0.1

- Home shows task text only when a pending task exists. Removed its completed-task count and empty task placeholder.
- Fixed Snake’s controls to match the reference: Up above Left, Down, Right, with square buttons and correct direction mapping.
- Added regressions for task-row visibility, arrow layout at small and normal phone sizes, and movement from all four touch controls.

# GameFun 4.0.0

- Restored Shadow’s original animated terminal text design within the existing compact mobile layout.
- Added per-track Hide and Unhide controls with a Hidden view. Files remain on storage; hidden choices persist across rescans and app restarts. Playback and notification controls skip hidden tracks.
- AFK now stays on its dedicated screen until End AFK session. Active sessions return to AFK when reopened; Android Home/app switching and background earnings continue to work.
- The Home clock follows the device’s local clock and 12/24-hour preference.
- Removed the AFK rewards card from Home. Timers, inventory, tasks, and the centered menu remain.
- Added UI and native catalog regressions for terminal animation, hidden music, AFK navigation, device clock formatting, and all-hidden libraries.

# GameFun 3.0.0

- Fixed sleep/wake resetting the hunger countdown and removing food bonuses. Only waking from an active 150-hunger grace period grants a new feeding hour, matching the updated C++ rules.
- Fixed the roulette point exploit: jackpots add twice the bet instead of doubling the whole balance. Invalid bets and unsafe payouts are rejected.
- Rebuilt Home as a compact control panel with system time, tax countdown, hunger and next-hunger time, AFK status, tasks, food counts, and cooldowns visible together.
- Removed the “A little play, a little progress” section and placed Feed, Sleep, Shop, Arcade, Tasks, and Music in a centered menu.
- Reworked every screen for a minimal layout. Main controls fit on small screens; long task and music lists scroll inside their panels.
- Added regressions for sleep/tax deadlines, repeated tiny jackpots, overflow limits, live tax updates, and layouts as small as 320×480.

# GameFun 2.0.0

- Removed the 50-track music limit; added device MP3 scanning, recursive folder scanning, full-library search, and browsing for large libraries.
- Added Guess the Number (20/10/5 point rewards) and first-to-five Rock Paper Scissors (50 points for a match win), using the supplied C++ rules.
- Removed Memory and migrated its saved page safely to the arcade while retaining the rest of the user's progress.
- Kept the same Android package and signing key for in-place upgrades. New version code: 2.
- Added native catalog checks for 10,000 tracks and regression tests for the new games and v1 migration.
- Replaced obsolete GitHub Android setup and made remote signed publishing an explicit workflow dispatch.

# GameFun 1.0.0

Shadow’s little world, now on Android.

- A modern mobile home for Shadow the Cat, with an animated pet and touch-friendly controls.
- Feed Shadow, stock the pantry, and help your little companion rest.
- Snake, Memory, AFK lounge, and points-only Lucky slots.
- A simple task list to celebrate your everyday wins.
- Import your music and keep listening with the screen off.
- Automatic local saves, offline progress, and optional care reminders.
- Fully offline. No ads, accounts, or in-app purchases.

Requires Android 8.0 or newer. Progress is stored on your device. Points reset every two hours under the original game’s tax rule; purchased food, tasks, and records stay safe.
