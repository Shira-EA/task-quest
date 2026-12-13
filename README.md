# Task Quest

Mike's tasks as a space mission: an installable web app with its own icon, works offline, no Claude account needed.

- **App:** https://shira-ea.github.io/task-quest/
- **Data and sign-in:** Firebase project `task-quest-test` (Firestore + Google sign-in)
- **Who can get in:** va@, dina@ and mike@route38.co.il (see `firestore.rules`)

## Installing on a phone or computer

Open the app link and sign in with Google, then:
- **iPhone (Safari):** Share → **Add to Home Screen** → Add.
- **Android (Chrome):** ⋮ → **Install app**.
- **Computer (Chrome or Edge):** the install icon at the right end of the address bar.

Everything syncs between devices and people within seconds, and keeps working offline.

## Making changes

Changes are made with **Claude Code** (claude.ai/code) connected to this repository. `CLAUDE.md` tells Claude everything about the app. Claude makes the change and opens a pull request; once it's merged into `main`, GitHub Pages publishes it in 1–2 minutes, and open apps update by themselves the next time they come back on screen.

## Files

| File | What it is |
|---|---|
| `index.html` | The whole app |
| `firebase-adapter.js` | Google sign-in screen and the connection to Firebase |
| `firebase-config.js` | Firebase web settings (public by design; data is protected by the rules) |
| `firestore.rules` | Who's allowed in. Changing the file here doesn't change Firebase: paste it into Firebase console → Firestore → Rules → Publish |
| `manifest.webmanifest`, `sw.js`, `*.png` | Installable app, offline support, icons |
| `import.html` | Moves data in from a `data-export.json` file, with a preview of what will change |
| `CLAUDE.md` | Instructions for Claude Code |

**Never upload `data-export.json` or other files with real tasks**: this repository is public. `.gitignore` keeps them out.

## Backups

At the bottom of the app, **💾 Download a backup** saves everything (tasks, questions, For Shira, rewards, tips) to a file on your computer. Keep it somewhere safe. To restore it, use the import page below with that file.

## Moving data in again

1. Get a fresh `data-export.json` (ask Claude in the chat where the claude.ai version lives).
2. Open https://shira-ea.github.io/task-quest/import.html, sign in, pick the file, press **Check what will change**.
3. It lists anything that's in the app but not in the file. Choose **remove** if the file is the newer copy, or **keep** if those were added in the app.
