# Task Quest: phone app

Task Quest as a real installable app: its own icon, full screen, works offline, no Claude account needed. Data lives in **Firebase** (free), the app is hosted on **GitHub Pages** (free). You, Mike and Dina sign in with Google and share the same live lists.

## What's in this folder

| File | What it is |
|---|---|
| `index.html` | The app (the same Task Quest, unchanged features) |
| `firebase-adapter.js` | Connects the app to Firebase, plus the Google sign-in screen |
| `firebase-config.js` | **You paste your Firebase settings here** (step 2) |
| `firestore.rules` | Who's allowed in: **add Mike's email here** (step 3) |
| `manifest.webmanifest`, `sw.js`, `icons/` | What makes it installable and work offline |
| `import.html` | One-time page to move your current data in (step 6) |
| `data-export.json` | Your current data. **Private: never upload it to GitHub** (it's in `.gitignore`) |

## Setup (about 20 minutes, once)

**1. Create the Firebase project**
1. Go to console.firebase.google.com → **Add project** → name it `task-quest` (Google Analytics: off) → Create.
2. **Build → Firestore Database → Create database** → production mode → pick a location near you (e.g. `europe-west`).
3. **Build → Authentication → Get started → Google** → Enable → choose your support email → Save.

**2. Connect the app to Firebase**
1. In the project's **Project settings** (gear icon) → **Your apps** → the **</>** (Web) button → nickname `Task Quest` → Register (no Hosting needed).
2. Copy the `firebaseConfig` values into `firebase-config.js`, replacing each `PASTE-HERE`.

**3. Lock it to your team**
1. Open `firestore.rules`, the team emails are already filled in (va@, dina@, mike@route38.co.il).
2. In Firebase: **Firestore Database → Rules** → paste the whole file → **Publish**.

**4. Put it on GitHub Pages**
1. On github.com → **New repository** → name `task-quest` → **Private** is fine for the code (Pages on private repos needs a paid GitHub plan; otherwise make it Public: the code holds no data and no passwords) → Create.
2. **Add file → Upload files** → drag everything in this folder **except `data-export.json`** → Commit.
3. **Settings → Pages** → Source: **Deploy from a branch** → Branch: `main`, folder `/ (root)` → Save. After a minute your app is at `https://YOUR-USERNAME.github.io/task-quest/`.

**5. Allow that address to sign in**
Firebase → **Authentication → Settings → Authorized domains** → **Add domain** → `YOUR-USERNAME.github.io`.

**6. Move your data in (once)**
1. Open `https://YOUR-USERNAME.github.io/task-quest/import.html`.
2. Sign in with Google, choose `data-export.json` from your computer, press **Import**. You should see: tasks 79, questions 7, shira 10, rewards 4, wins 6, tips 1.
3. Open the app and check your tasks are there. Then delete `import.html` from GitHub if you like.

## Installing on a phone

Open `https://YOUR-USERNAME.github.io/task-quest/` and sign in with Google, then:
- **iPhone (Safari):** Share → **Add to Home Screen** → Add.
- **Android (Chrome):** ⋮ → **Install app** (or Add to Home screen).

It opens full screen with the Task Quest rocket icon, and keeps working offline (changes sync when back online).

## Switching over
Use both versions side by side for a day or two. When the new app has everything, stop using the claude.ai one so changes don't go to two places. Anything added in the old app after the export won't move automatically; ask Claude for a fresh `data-export.json` and import again (it's safe to repeat).

## Not included yet
- **Push notifications when the app is closed** (reminders, tips, "Remind Mike"): these need Firebase Cloud Functions (Blaze plan, usually still free at this size). Good next step, best done in Claude Code with `PROJECT-BRIEF.md`.
- **Google Play Store listing:** later, by wrapping this same app.

## Updating the app later
Edit files and upload them to the same GitHub repo; phones pick up the new version the next time the app is opened with a connection.
