# Task Quest

> There is also an older copy of Task Quest inside claude.ai (an artifact) that Shira sometimes keeps using and changing in a Claude chat. It has its **own separate data**: nothing syncs between it and this app. This repository is the phone/computer app. If Shira asks for a feature "like the claude.ai version", ask her to describe it or paste the relevant part.

A gamified task app for **Mike** (the boss). **Shira** (`va@route38.co.il`), Mike's executive assistant, runs it: she adds and organizes his tasks and asks for changes. **Dina** (`dina@route38.co.il`) reminds Mike about tasks during the day and night. Mike is `mike@route38.co.il`. All three share one set of data: one task list, one XP bar, one set of rewards. It's all Mike's progress, whoever ticks a task.

- **Live app:** https://shira-ea.github.io/task-quest/
- **Repo:** `Shira-EA/task-quest` (public). GitHub Pages serves the `main` branch from the repo root.
- **Data, sign-in:** Firebase project `task-quest-test` (Firestore + Google sign-in).

## Working with Shira

- Shira is **not a developer**. Write to her in plain language: what changed, what she'll see, what (if anything) she has to do. No jargon. **Never show her code** and never ask her to review or confirm code. Short numbered steps when she has to click something.
- **When she says to do something, do it.** Ask only when you're genuinely unsure what she wants.
- She often writes quickly with typos; read for intent. If her keyboard was on Hebrew by mistake, the text looks like Hebrew gibberish: map the keys back to English.
- **Ask before** anything that changes what Mike sees in a big way, how notifications behave, or that deletes data. For small fixes and things she asked for directly, just do them.
- She cares about the app staying **tidy** ("must not explode into a messy monster"). Prefer simple, focused changes. Suggest options with a recommendation when something is open-ended.
- When she rejects a change ("no, remove it"), remove it **cleanly** (code and CSS, no leftovers) and say so.

## How a change goes live

Shira wants changes to go live without extra steps.

1. Make the change, test it (see Testing), commit, and get it onto `main`: push to `main` directly, or open a pull request and merge it yourself.
2. If you can't merge it yourself, give her the pull request link and tell her it's one click: **Merge pull request → Confirm merge**.
3. GitHub Pages publishes `main` in 1–2 minutes. Open apps pick it up by themselves: whenever someone comes back to the app, and every 5 minutes while it's on screen, it checks for a new `sw.js`, and when one takes over the page reloads (waiting while someone is typing: a text box whose text differs from its `defaultValue`, so prefill saved texts with `defaultValue`). No closing or signing in again. This only works if `CACHE` in `sw.js` changes, so always bump it.

"Deploy", "go live", "implement", "push it" and "do it" all mean: put it on `main`.

On every release, **bump `CACHE` in `sw.js`** (e.g. `taskquest-v2` → `taskquest-v3`) so phones drop old cached files. If you add a new file the app needs offline, add it to `SHELL` in `sw.js`.

## Files

| File | What it is |
|---|---|
| `index.html` | The whole app: HTML, CSS, JS, pixel art, PDF printout. One file, vanilla JS, no build step. |
| `firebase-adapter.js` | ES module. Signs in with Google (sign-in screen = `#gate`), checks access, then provides `db`, `downloads`, `push` (reminder notifications) and `me` (signed-in email) to the app. |
| `firebase-config.js` | Firebase web config. **The API key in it is public by design** (it only identifies the project; data is protected by Firestore rules). GitHub's secret-scanning alert on it was closed as a false positive. Don't move it to secrets or rotate it. |
| `functions/` | Cloud Functions (Blaze) that send reminders: `onReminder` (sends "now" ones at once), `dueReminders` (every minute, sends scheduled ones that are due) and `onReply` (Mike's reply → the sender's phone + Chat). Region europe-west1. Deploy with `firebase deploy --only functions` (project in `.firebaserc`). |
| `game.js` | **Space Break**, the astronaut game. Loaded only when it opens. Gets the pixel art from `index.html`; never touches tasks, XP or rewards. |
| `firestore.rules` | Access rules: only the three emails above can read or write anything. |
| `sw.js`, `manifest.webmanifest`, `*.png` | Installable app + offline. Icons live at the **repo root** (not in an `icons/` folder: Shira's browser upload couldn't make folders). |
| `import.html` | Data import page: reads a `data-export.json` from the user's computer, shows what will be added, updated, and what's only in the app, then writes (optionally removing the app-only items). Keep it. |
| `README.md` | Setup guide for humans. |

**Never commit `data-export.json`** or any other file with real tasks: the repo is public. Keep `data-export.json` in `.gitignore`.

## Architecture

The app was first built as a claude.ai artifact, which gave it a small runtime API. That API is now provided by Firebase, so the app code barely changed:

- `index.html` sets `window.claude = { use: name => ... }`, which waits for sign-in and then returns `fb.db` or `fb.downloads` from `firebase-adapter.js`.
- `await claude.use("db")` → `db.collection(name)` → `{ onSnapshot(cb, err), add(data), doc(id) → { get(), set(data), update(patch), delete() } }`. Snapshots are `{ docs: [{ id, data() }] }`. Collection names may contain `/` (path segments).
- `await claude.use("downloads")` → `{ save({ filename, data: Blob }) }`: a normal browser download (used by the PDF printout).
- Firestore runs with persistent offline cache (`persistentLocalCache`), so the app works offline and syncs later.
- jsPDF 2.5.1 and Inter are loaded from CDNs; `sw.js` caches them for offline use.

Keep new features on this same small API, so the app stays portable.

### Data (Firestore collections; keep names and fields)

- `tasks`: `title`, `done`, `doneAt`, `createdAt`, `cat` (`"calls"` = Meetings & Calls, `"focus"` = Focus Work), `master` (true = Master list, else TFT), `order` (TFT position, lower = higher up), `morder` (Master position, higher = higher up), `parentId` (follow-up of another task), `trashedAt`, `movedAt`, `keptAt`, `shiraAt` (handed to Shira: hidden from Mike's lists). Old fields `note` / `details` may exist on a few docs; ignore them.
- `questions` (Ask Mike): `text`, `createdAt`, `notes: [{ text, at }]`, `taskId` (question about a task), `trashedAt`, `withTask`.
- `shira` (For Shira): `text`, `createdAt`, `notes`, `doneAt`, `trashedAt`, `fromTaskId`.
- `rewards`: `text`, `createdAt` (reward ideas).
- `wins`: id `level-N`; `level`, `text`, `wonAt`, `claimedAt`.
- `tips`: `text`, `label`, `target: { taskId?, btn?, sel? }`, `createdAt`, `seenAt`.
- `reminders`: `text` (message, may be empty when about a task), `taskId`, `taskTitle` (the task it's about, optional), `to` (email), `by` (email), `at` (ms; null = send now), `createdAt`, `sentAt` (null until sent; set in a transaction so nothing sends twice), `delivered` (phones Google accepted the pop-up for), `shownAt` (his phone showed it, or he opened it), `chat` (it went to his Chat instead), `late` (got to the server 15+ minutes late, so never sent to Mike), `reply`, `repliedAt` (Mike's latest reply). Sent ones are cleaned up after `KEEP_DAYS`.
- `devices`: id = push token; `email`, `updatedAt`, `confirms` (its app version reports `shownAt`). One per phone/computer that allowed notifications.
- **XP, levels, streaks, combos and ranks are derived from `tasks`.** Nothing else stores them. Keep it that way.

**Backups:** the project is on the Blaze plan, and Firestore makes a daily backup kept 14 weeks (set up 2026-12-13 with `firebase firestore:backups:schedules:create --recurrence DAILY --retention 14w`). See them with `firebase firestore:backups:list --project task-quest-test`; a restore goes into a new database (`firebase firestore:databases:restore`). Ask Shira before any restore. The in-app "💾 Download a backup" is a second, manual copy.

You have no direct access to the live data. For a data fix, either tell Shira exactly what to do in the app, or write a small one-off page like `import.html` that she opens and signs in to.

### Access rules

`firestore.rules` allows only `va@`, `dina@` and `mike@route38.co.il`. Editing the file in the repo does **not** change Firebase: Shira must paste it into **Firebase console → Databases & Storage → Firestore → Rules → Publish**. Give her the full rules text to paste. The sign-in domain `shira-ea.github.io` is already authorized in Firebase Authentication.

## Features to preserve (don't break these)

- **Tabs:** TFT (tasks for today), Master list, Rewards, Ask Mike, For Shira. On phones they show short names (TFT, Master, Rewards, Ask, Shira) and must fit on one row.
- **Tasks:** two categories per list; follow-ups nested under a task; reorder by dragging the ⋮⋮ dots or tapping ▲ / ▼ beside them (one step within the section; greyed out at the ends; follow-ups move with their task); new tasks, and tasks sent to a list, go on **top** (`topRank`); when a task is done its open follow-ups take its place in the list (`arrange` in `completeTask`), and a finished follow-up's own follow-ups stay under the main task (`holder`); inside a task, follow-ups are in the order they were added; click a title to edit in place; "more ▾" on long tasks; trash with restore (kept `KEEP_DAYS` = 21 days); Completed list; 7-day prompt to send old TFT tasks to the Master list; on the Master list a task's age turns red after 30 days. The three number boxes sit **below** the tasks, so tasks show first on phones.
- **Corner icons on each task:** `→S` (send to Shira), `❓` (add an Ask Mike question about it, shows a count badge), 🗑️. Shira and Dina also get a small `⏰` stacked under the 🗑️ (remind Mike about this task; shows how many are coming up). Keep it stacked: a 4th icon side by side squeezed titles on phones. They are bold line icons from `ICONS` in full-strength text color (users found the faded emoji too hard to see): do not fade or shrink them. Shira wants them all alike and obviously clickable without a mouse: each sits in the same white outlined box as the other buttons (▲ ⋮⋮ ▼ share one box), dark at rest, blue + light tint on hover (computers) or while pressed (phones); only the 🗑️ turns red, as a warning. On phones the area that reacts to a tap is bigger than the icon (`::after`), without reaching the next button.
- **Undo:** Done, trash, deleting a note or a reward idea, → Master and →S act at once and show a 5-second Undo (`toast`). Anything new that removes something needs one too. The only exception is a Done that levels up (the celebration fills the screen; Completed has Reopen).
- **Enter** in the "Add a task" box adds the task to the section used last (Focus Work the first time).
- **Duplicate check** when adding a task or For Shira item (similar wording → "Go to it / Add anyway / Cancel").
- **Links in any text** (tasks, questions, For Shira, notes) become short tappable labels ("📧 Gmail email", "📄 Google Doc"…). `email: subject words` / `email from: name` become Gmail search links.
- **Ask Mike:** questions grouped by task, editable (click the text), notes, `→ Task`, own trash; a "new question" notice at the top of TFT and a red count on the Ask tab.
- **For Shira:** one list, editable, notes, Done, ↩ To Mike; **💡 Tips for Mike** button lives only in this tab (pick a spot → write a tip → blue bubble points at it until someone taps "Got it").
- **Gamification:** 10 XP per task, combos, streaks, record day; fuel gauge (sticky only on TFT) showing e.g. "Lv 4 · Astronaut · Fuel 36/50"; ranks Rookie → Cadet → Astronaut → Explorer → Pioneer → Commander with upgrading pixel ships; level-up = 3-2-1 blast-off where the background astronauts show "?" then "!" and leap for the rocket only after liftoff (grab / bonk / sail past), then confetti, then a promotion card on a new rank, then the light-blue pixel reward card. Astronauts stay gone until the reward card is answered. "Reward waiting" shows only on the Rewards tab.
- **Background crew:** working on floating rocks beside the list on wide screens; peeking from the screen edges on phones. Tapping one makes it react (on phones it steps out in front of the cards). Redraws ~12×/second to save battery.
- **Space Break** (`game.js`, hooks at the end of `index.html`): after 3 quiet minutes with the app on screen a **still** invitation appears (title and buttons only, no instructions: Shira finds it self-explanatory; Play / Back to tasks / Not today = off on that device until tomorrow); tapping the rocket at the top opens it any time. It never offers itself over a pop-up, tip, celebration, open or half-typed box, or unsent changes; typing closes it. It pauses for reminders, level-ups and when the app is hidden; an app update waits until it's closed. Best score is per device (`tq.spaceBreak`). Nothing animates until Play, to save battery. The blaster fires by itself; every click, tap or Space fires one extra white shot with a flash (Shira: something should happen on a click). Balance: the astronaut's hit area is exactly as wide as the blaster reaches (no blind spot), and rocks drift and increasingly aim at the player (straight-falling rocks made standing still unbeatable). A typical round is 30–45 seconds. To make people want another round: the best score shows while playing ("Only 3 away from your best!" at the end), gifts come at random times (gold = triple blaster, blue = a shield that takes three hits: each turns another third of its ring red, then it's gone; whatever touches the ring counts), and every 50 points brings a cheer and a new sky. Shira chose not to have a shared scoreboard.
- **Printout (PDF):** TFT / Master list / Both / Ask Mike / For Shira, with low-ink outline astronauts. Header reads "Task Quest · Tue, Dec 8, 2026" (date right beside the title). A follow-up whose original task isn't printed with it names that task: "Draft LTD document (follow-up to: Open LTD company, done)".
- **General:** clicking outside an open inline box closes it (saving title edits); Escape closes pop-ups; keyboard focus rings; dark mode; reduced-motion respected; cursor goes to the add box on computers (not phones).
- **Reminders:** **The app's pop-up first** (one tap opens the task), and if his phone doesn't report showing it within 20 seconds, **Google Chat instead** (his phone swallowed some, Dec 2026): `functions/index.js` posts it, mentioning everyone, in the task-discussion space he was already in (he didn't want another chat; webhook secret `CHAT_TASKS`), with a link to the task. Never both: he dislikes doubles. Shira and Dina's space says which way each one went. "⏰ Remind" in the header (Shira and Dina only, hidden for Mike): free-text message first, then an optional "🔗 Link to a task", Send now / Schedule (the date and time appear only after tapping Schedule), and Coming up (Cancel). Shira wants it clean: no list of past reminders. Tapping a reminder opens the app (`#r=REMINDER&task=TASK`) at its task, with a reply box (also shown if it arrives while the app is open; if the app was already open in the background, the tap arrives as a "notification-clicked" message from the service worker instead of the link, handled the same way). Mike's reply pops up on the sender's phone (`onReply`); the Remind box offers "🔔 Get Mike's replies on this device" (phone or computer) until that device allows notifications. Shira and Dina also see every reminder and reply in their own space, which Mike isn't in. Webhook link in the `CHAT_WEBHOOK` Functions secret; never commit it. When a pop-up is used, `sw.js` shows it itself, also while the app is open, a second one opens on top of the first, and if the reminder can't be loaded the app shows the notification's own words. Mike gets a "🔔 Turn on reminders" pop-up that covers the app until reminders are on (Shira asked for it; blocked → steps to allow in settings, closes by itself once allowed; on an iPhone browser: Add to Home Screen steps; never shown where push cannot work, so it cannot lock him out; iPhone push needs iOS 16.4+ and the Home Screen app). Push needs `FIREBASE_VAPID_KEY` in `firebase-config.js`; empty = off. No polling on phones.
- **Reminders never wait on a device** (Shira, Dec 30 2026: one stuck behind NetFree went out the next day): sending and cancelling use `createNow` / `deleteNow` in `firebase-adapter.js` (Firestore transactions, which are never queued offline). The box stays open and says "Not sent" if the server can't be reached. As a safety net, `functions/index.js` never sends Mike a reminder that is 15+ minutes late; it tells Shira and Dina in their space. Don't use `add()` for reminders.
- **"Not sent yet" warning** (`#unsaved`; Shira and Dina only): a red bar when a change has waited 10+ seconds to reach the server (`sync.watch` in `firebase-adapter.js`). Firestore keeps offline changes to tasks on the device and sends them once it reconnects. To debug a late reminder, compare its `createdAt` with the Firestore document's own `createTime`. Its "Test & fix" button (also "🔧 Test connection" at the bottom) runs `sync.test`: checks internet, sign-in, Firestore and the live connection, reconnects, and if only live connections are cut switches that device to long polling (`tq.longPoll` in localStorage) after a reopen. If it is still blocked it names the address to allow, with "Copy for Claude": Shira may paste that report.
- **Backup:** "💾 Download a backup" at the bottom saves all collections as `task-quest-backup-DATE.json` in the format `import.html` reads, so a backup can be restored there.

## Style

- Look and feel: light blue (`--bg #eef4fb`), blue accent `#1971c2`, orange action color (Done) `#cc4a06` (both dark enough to read white text on; text on accent is `--on-accent`), Inter font, chunky pixel art for the space theme. Colors are CSS variables with dark-mode overrides; use them. Every button has a hover (filled ones darken, light ones turn blue on a tint); a new kind of button needs one too.
- Pixel art uses the `pix()` helper with row strings and the `PAL` palette. Keep new art in that style; never draw known characters or brands.
- Rank names stay neutral (no Star Wars or other trademarked names).
- Respect `prefers-reduced-motion` for any new animation.

## Testing before you open a PR

- Check `index.html`'s inline scripts parse (e.g. extract them and run `node --check`).
- Test in a browser at phone widths (320, 360, 390 px) and desktop. A handy way: serve the folder (`python3 -m http.server`) and swap `firebase-adapter.js` for a small in-memory stub that calls `window.__resolveFb({ db, downloads })` with the same API, so you can click through without signing in. Never commit the stub.
- Look for: buttons spilling out of task cards on narrow phones, horizontal scrolling, console errors.

## Ideas Shira has discussed (not built yet)

- **Reminders, more:** repeating reminders; a link to Mike's "Intuit" (unclear: QuickBooks or his calendar; ask Shira).
- **Google Calendar:** meetings into tasks, tasks onto the calendar (built in a separate template; would need Google sign-in scopes here).
- **Google Play listing** later (wrap with a TWA or Capacitor).
- A separate **test copy** (second repo + second Firebase project) if Shira wants to try changes before they reach Mike.
