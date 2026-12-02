// Firebase in place of the claude.ai runtime: the app asks for claude.use("db") and claude.use("downloads"),
// and gets the same small API, backed by Firestore (shared, live, works offline) and normal downloads.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signOut }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc,
  onSnapshot, addDoc, getDoc, setDoc, updateDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const app = initializeApp(window.FIREBASE_CONFIG);
const auth = getAuth(app);
const fs = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });

const snapOf = s => ({ docs: s.docs.map(d => ({ id: d.id, data: () => d.data() })) });
const db = {
  collection(name) {
    const col = collection(fs, ...name.split("/"));
    return {
      onSnapshot: (cb, err) => onSnapshot(col, s => cb(snapOf(s)), err),
      add: data => addDoc(col, data),
      doc(id) {
        const ref = doc(col, id);
        return {
          get: async () => { const s = await getDoc(ref); return { exists: s.exists(), data: () => s.data() }; },
          set: data => setDoc(ref, data),
          update: patch => updateDoc(ref, patch),
          delete: () => deleteDoc(ref)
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

// Sign-in screen: shown until someone on the allowlist signs in with Google.
const gate = document.createElement("div");
gate.id = "gate";
gate.innerHTML = `<div class="gate-card"><img src="icons/icon-192.png" alt="" width="96" height="96">
  <h1>Task Quest</h1><p id="gateMsg">Sign in with your Google account to open your tasks.</p>
  <button id="gateIn">Sign in with Google</button><button id="gateOut" class="link" hidden>Use a different account</button></div>`;
const css = document.createElement("style");
css.textContent = `#gate{position:fixed;inset:0;z-index:300;display:grid;place-items:center;padding:24px;background:var(--bg,#eef4fb)}
#gate[hidden]{display:none}.gate-card{max-width:340px;text-align:center}.gate-card h1{margin:8px 0 6px}
.gate-card p{color:var(--muted,#5a6573);margin:0 0 18px}.gate-card button{height:44px;padding:0 18px;font-size:16px}
.gate-card .link{display:block;margin:12px auto 0}`;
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
  if (!user) { gate.hidden = false; out.hidden = true; msg("Sign in with your Google account to open your tasks."); return; }
  try { await getDoc(doc(fs, "access", "check")); } // the security rules only let listed emails read
  catch (e) {
    if (e && e.code === "permission-denied") { gate.hidden = false; out.hidden = false; msg(user.email + " doesn’t have access to Task Quest. Ask Shira to add it."); return; }
  }
  gate.hidden = true;
  if (!ready) { ready = true; window.__resolveFb({ db, downloads }); }
});
