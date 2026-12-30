// Firebase in place of the claude.ai runtime: the app asks for claude.use("db") and claude.use("downloads"),
// and gets the same small API, backed by Firestore (shared, live, works offline) and normal downloads.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signOut }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc,
  onSnapshot, addDoc, getDoc, setDoc, updateDoc, deleteDoc, runTransaction, waitForPendingWrites,
  getDocFromServer, disableNetwork, enableNetwork } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getMessaging, getToken, onMessage, isSupported } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js";

const app = initializeApp(window.FIREBASE_CONFIG);
const auth = getAuth(app);
const LONG = "tq.longPoll"; // set by sync.test() on a device whose network cuts live connections: short requests instead
const fs = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  ...(localStorage.getItem(LONG) ? { experimentalForceLongPolling: true } : {}) });

// Changes are kept on the device until the server has them, which can take hours on a network that blocks Firebase.
// sync.watch(cb) gets true when something has waited 10 seconds, and false once everything is saved. It looks only
// after a change and once on opening (for changes left from last time), so it costs nothing while idle.
let onUnsaved = null, checking = false, changed = false;
async function checkSaved() {
  if (!onUnsaved || checking) { changed = true; return; }
  checking = true;
  const late = setTimeout(() => onUnsaved(true), 10e3);
  do { changed = false; await waitForPendingWrites(fs).catch(() => {}); } while (changed);
  clearTimeout(late); checking = false; onUnsaved(false);
}
// "Test & fix": finds what is blocked and tries to get through. It reconnects first; if ordinary requests work but the
// live connection doesn't, it switches this device to short requests (LONG), which needs a reload and a second test.
const within = (ms, p) => Promise.race([p.then(() => true, () => false), new Promise(r => setTimeout(r, ms, false))]);
const getsThrough = async () => (await Promise.all([
  within(9e3, getDocFromServer(doc(fs, "access", "check")).catch(e => { if (e.code !== "permission-denied") throw e; })), // a "no" is an answer too
  within(9e3, waitForPendingWrites(fs))])).every(Boolean);
async function testConnection() {
  const data = "https://firestore.googleapis.com/v1/projects/" + app.options.projectId + "/databases/(default)/documents/access/check";
  let [internet, database, signIn, live] = await Promise.all([
    within(9e3, fetch("./manifest.webmanifest", { method: "HEAD", cache: "no-store" })), // HEAD: sw.js can't answer it from its cache
    within(9e3, fetch(data, { cache: "no-store" }).then(r => r.json())), // signed out on purpose: any answer from Google will do
    within(9e3, auth.currentUser ? auth.currentUser.getIdToken(true) : Promise.reject()),
    getsThrough()]);
  const short = !!localStorage.getItem(LONG);
  let fixed = live && short, reopen = false;
  if (!live && database) {
    await disableNetwork(fs); await enableNetwork(fs);
    live = fixed = await getsThrough();
    if (!live && short) localStorage.removeItem(LONG); // didn't help: back to normal
    else if (!live && signIn) { localStorage.setItem(LONG, "1"); reopen = true; }
  }
  return { internet, database, signIn, live, fixed, reopen, short };
}
const sync = { watch(cb) { onUnsaved = cb; checkSaved(); }, test: testConnection };
// Straight to the server or not at all: fails when it can't be reached, and keeps nothing on the device to go out later
// (transactions are never queued). Its own time limit, because behind a filter's block page Firebase can wait forever.
const nowOrNever = work => { let over = false; return Promise.race([
  runTransaction(fs, async tx => { await work(tx); if (over) throw Error("too late"); }, { maxAttempts: 2 }),
  new Promise((_, no) => setTimeout(() => { over = true; no(Error("no answer")); }, 12e3))]); };
const saving = write => { checkSaved(); return write; };

const snapOf = s => ({ docs: s.docs.map(d => ({ id: d.id, data: () => d.data() })) });
const db = {
  collection(name) {
    const col = collection(fs, ...name.split("/"));
    return {
      onSnapshot: (cb, err) => onSnapshot(col, s => cb(snapOf(s)), err),
      add: data => saving(addDoc(col, data)),
      doc(id) {
        const ref = doc(col, id);
        return {
          get: async () => { const s = await getDoc(ref); return { exists: s.exists(), data: () => s.data() }; },
          set: data => saving(setDoc(ref, data)),
          update: patch => saving(updateDoc(ref, patch)),
          delete: () => saving(deleteDoc(ref)),
          // Creating the same id again does nothing, so trying again can't double it.
          createNow: data => nowOrNever(async tx => { if (!(await tx.get(ref)).exists()) tx.set(ref, data); }),
          deleteNow: () => nowOrNever(async tx => { await tx.get(ref); tx.delete(ref); })
        };
      }
    };
  }
};
const downloads = {
  async save({ filename, data }) {
    const url = URL.createObjectURL(data), a = document.createElement("a");
    a.href = url; a.download = filename; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60e3);
  }
};

// Reminders on this phone or computer (Firebase Cloud Messaging; see functions/index.js for the sending side).
// enable() asks permission if needed and records this device under the signed-in email in `devices`.
let me = "";
const push = {
  async supported() { return !!self.FIREBASE_VAPID_KEY && "Notification" in window && "serviceWorker" in navigator && await isSupported().catch(() => false); },
  state: () => "Notification" in window ? Notification.permission : "unsupported",
  async enable() {
    if (await Notification.requestPermission() !== "granted") return false;
    const token = await getToken(getMessaging(app), { vapidKey: self.FIREBASE_VAPID_KEY, serviceWorkerRegistration: await navigator.serviceWorker.ready });
    if (!token) return false;
    const key = "tq.push", last = JSON.parse(localStorage.getItem(key) || "{}");
    if (last.token !== token || last.email !== me || !last.confirms || Date.now() - (last.at || 0) > 7 * 864e5) { // write only when it changed, or weekly
      await setDoc(doc(fs, "devices", token), { email: me, updatedAt: Date.now(), confirms: true }); // confirms: this version's sw.js reports each reminder it shows
      localStorage.setItem(key, JSON.stringify({ token, email: me, at: Date.now(), confirms: true }));
    }
    return true;
  },
  // While the app is open, a reminder arrives here as well as in the phone's notifications.
  onForeground(cb) { push.supported().then(ok => ok && onMessage(getMessaging(app), p => cb({ ...(p.notification || {}), taskId: (p.data || {}).taskId, rid: (p.data || {}).rid }))); }
};

// Sign-in screen: shown until someone on the allowlist signs in with Google. While Firebase is still checking for a
// saved sign-in (every open, and longer right after an update), it only says "Opening…": no button that looks like a logout.
const gate = document.createElement("div");
gate.id = "gate";
gate.innerHTML = `<div class="gate-card"><img src="icon-192.png" alt="" width="96" height="96">
  <h1>Task Quest</h1><p id="gateMsg">Opening your tasks…</p>
  <button id="gateIn" hidden>Sign in with Google</button><button id="gateOut" class="link" hidden>Use a different account</button></div>`;
const css = document.createElement("style");
css.textContent = `#gate{position:fixed;inset:0;z-index:300;display:grid;place-items:center;padding:24px;background:var(--bg,#eef4fb)}
#gate[hidden]{display:none}.gate-card{max-width:340px;text-align:center}.gate-card h1{margin:8px 0 6px}
.gate-card p{color:var(--muted,#5a6573);margin:0 0 18px}.gate-card button{height:44px;padding:0 18px;font-size:16px}
.gate-card .link{display:block;margin:12px auto 0}.gate-card button[hidden]{display:none}`;
document.head.append(css); document.body.append(gate);
const msg = t => { document.getElementById("gateMsg").textContent = t; };
let ready = false;
document.getElementById("gateIn").onclick = async () => {
  const provider = new GoogleAuthProvider(); provider.setCustomParameters({ prompt: "select_account" });
  try { await signInWithPopup(auth, provider); }
  catch (e) { if (e && /popup/.test(e.code || "")) await signInWithRedirect(auth, provider); else msg("Sign-in didn’t finish. Please try again."); }
};
document.getElementById("gateOut").onclick = () => signOut(auth);
onAuthStateChanged(auth, async user => {
  const out = document.getElementById("gateOut");
  document.getElementById("gateIn").hidden = !!user; // the button only appears when nobody is signed in
  if (!user) { gate.hidden = false; out.hidden = true; msg("Sign in with your Google account to open your tasks."); return; }
  try { await getDoc(doc(fs, "access", "check")); } // the security rules only let listed emails read
  catch (e) {
    if (e && e.code === "permission-denied") { gate.hidden = false; out.hidden = false; msg(user.email + " doesn’t have access to Task Quest. Ask Shira to add it."); return; }
  }
  gate.hidden = true;
  me = user.email.toLowerCase();
  if (!ready) { ready = true; window.__resolveFb({ db, downloads, push, me, sync }); }
});
