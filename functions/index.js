// Task Quest reminders (Firebase Cloud Functions, 2nd gen; needs the Blaze plan).
// Shira or Dina writes a reminder in the app (⏰ Remind). "Send now" goes out at once; scheduled ones within a minute of their time.
// It pops up on Mike's phone from the app, so one tap opens the task with a reply box. Phones can swallow a web app's pop-ups
// (his did on Dec 22 and 27, 2026), so his phone reports each one it shows (shownAt, see sw.js). Without that report within
// 20 seconds, the reminder goes to Google Chat instead, in the task-discussion space he was already in, with a link to the task.
// It mentions everyone there, so it notifies. One or the other, never both: he dislikes doubles.
// One that gets here more than 15 minutes late (stuck on a device whose network blocked it, say) never goes to Mike: Shira and
// Dina are told instead. The app doesn't let reminders wait on a device any more, but an old copy of it could.
// Shira and Dina see every reminder and reply in their own space (Mike isn't in it); his reply also pops up on the sender's phone.
// Each space has an incoming webhook link, kept as a secret: CHAT_TASKS (the one with Mike) and CHAT_WEBHOOK (Shira and Dina's).
// To change one: firebase functions:secrets:set NAME, then redeploy.
// Never put those links in the repo: anyone with one can post there.
//   reminders/{id}: { text, taskId, taskTitle (the task it's about, optional), to, by, at (ms, null = now), createdAt,
//                     sentAt (null until sent), delivered (phones Google accepted the pop-up for), shownAt (his phone
//                     showed it, or he opened it), chat (it went to his Chat instead), late (too late, so not
//                     sent to him), reply, repliedAt }
//   devices/{token}: { email, updatedAt }  one per phone or computer that allowed notifications
// Deploy: firebase deploy --only functions   (from the repo root; project in .firebaserc)
const { onDocumentCreated, onDocumentUpdated } = require("firebase-functions/v2/firestore");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { setGlobalOptions } = require("firebase-functions/v2");
const { defineSecret } = require("firebase-functions/params");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getMessaging } = require("firebase-admin/messaging");

setGlobalOptions({ region: "europe-west1", maxInstances: 2 }); // the database is in eur3, served from europe-west1
initializeApp();
const db = getFirestore();
const CHAT_TASKS = defineSecret("CHAT_TASKS"), CHAT_WEBHOOK = defineSecret("CHAT_WEBHOOK");
const APP = "https://shira-ea.github.io/task-quest/";
const NAMES = { va: "Shira", dina: "Dina", mike: "Mike" }; // by the part of the email before the @
const WAIT_S = 20; // seconds Mike's phone gets to show a reminder before it goes to Chat
const LATE_MS = 15 * 60e3; // a reminder later than this is no longer sent to Mike
const DEAD_TOKEN = ["messaging/registration-token-not-registered", "messaging/invalid-registration-token"];
const who = email => { const id = (email || "someone").toLowerCase().split("@")[0]; return NAMES[id] || id; };
const remText = d => d.taskTitle ? "📌 " + d.taskTitle + (d.text ? " — " + d.text : "") : d.text;
const fmtWhen = ms => new Date(ms).toLocaleString("en-US", { timeZone: "Asia/Jerusalem", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const clip = s => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > 240 ? s.slice(0, 239) + "…" : s; };

// Pop a notification up on every phone/computer of `email`. Returns how many Google accepted it for.
async function notify(email, { title, body, tag, link, data, ttl = 86400 }) {
  const devices = await db.collection("devices").where("email", "==", (email || "").toLowerCase()).get();
  const tokens = devices.docs.map(x => x.id);
  if (!tokens.length) { console.log("notify", who(email), "- no devices on file (notifications not turned on)"); return 0; }
  const res = await getMessaging().sendEachForMulticast({ tokens, data, webpush: {
    headers: { Urgency: "high", TTL: String(ttl) }, // reach a locked phone promptly; drop it after ttl seconds (a day)
    notification: { title, body: clip(body), icon: APP + "icon-192.png", tag },
    fcmOptions: { link }
  } });
  console.log("notify", who(email), "- devices:", tokens.length, "reached:", res.successCount, res.responses.filter(r => r.error).map(r => r.error.code).join(", "));
  // Forget phones that uninstalled the app or turned notifications off.
  await Promise.all(res.responses.map((r, i) => r.error && DEAD_TOKEN.includes(r.error.code) ? db.doc("devices/" + tokens[i]).delete() : null));
  return res.successCount;
}

// A transaction marks the reminder sent before anything goes out, so it can never be sent twice.
async function sendReminder(ref) {
  const d = await db.runTransaction(async tx => {
    const s = await tx.get(ref);
    if (!s.exists || s.data().sentAt) return null; // cancelled, or already sent
    const now = Date.now(), due = s.data().at || s.data().createdAt, late = now - due > LATE_MS;
    tx.update(ref, { sentAt: now, ...(late ? { late } : {}) });
    return { ...s.data(), late, due };
  });
  if (!d) return;
  if (d.late) return postToChat(CHAT_WEBHOOK, "⚠️ *Not sent to Mike: this reminder from " + who(d.by) + " got here too late*\n" + clip(remText(d)) + "\nIt was meant for " + fmtWhen(d.due) + ". Send it again if he still needs it.");
  const text = remText(d), link = APP + "#r=" + ref.id + (d.taskId ? "&task=" + d.taskId : ""); // opens the app with a reply box (and at the task)
  const delivered = await notify(d.to, { title: "⏰ Reminder from " + who(d.by), body: text, tag: "remind-" + ref.id, link, data: { rid: ref.id, taskId: d.taskId || "" }, ttl: WAIT_S })
    .catch(e => { console.error("pop-up failed", e); return 0; }); // then Chat takes over
  const shown = delivered > 0 && await shownSoon(ref);
  const chat = !shown && await postToChat(CHAT_TASKS, "<users/all> ⏰ *Reminder from " + who(d.by) + "*\n" + text + "\n<" + link + "|" + (d.taskId ? "Open the task" : "Open in Task Quest") + ">");
  await ref.update({ delivered, chat });
  await postToChat(CHAT_WEBHOOK, "⏰ *" + who(d.by) + " reminded Mike*\n" + clip(text) + "\n" + (shown ? "✅ It popped up on his phone." : chat ? "💬 His phone didn’t show it, so it went to the task chat." : "⚠️ It didn’t get through. Please tell him yourself."));
}

// Did his phone report showing it? It normally does within a few seconds.
async function shownSoon(ref) {
  for (let s = 0; s < WAIT_S; s += 2) {
    await new Promise(r => setTimeout(r, 2000));
    if ((await ref.get().catch(() => null))?.data()?.shownAt) return true;
  }
  return false;
}

// Post in one of the two spaces; if Chat hiccups, once more after 3 seconds.
async function postToChat(space, text, again = true) {
  const res = await fetch(space.value(), { method: "POST", headers: { "Content-Type": "application/json; charset=UTF-8" }, body: JSON.stringify({ text }) }).catch(e => ({ status: e.message }));
  if (res.ok) return true;
  console.error("Chat post failed", res.status);
  if (!again) return false;
  await new Promise(r => setTimeout(r, 3000));
  return postToChat(space, text, false);
}

exports.onReminder = onDocumentCreated({ document: "reminders/{id}", secrets: [CHAT_TASKS, CHAT_WEBHOOK] }, async e => {
  const at = e.data.data().at;
  if (!at || at <= Date.now() + 30e3) await sendReminder(e.data.ref);
});

exports.dueReminders = onSchedule({ schedule: "every 1 minutes", secrets: [CHAT_TASKS, CHAT_WEBHOOK] }, async () => {
  const waiting = await db.collection("reminders").where("sentAt", "==", null).get(), now = Date.now();
  await Promise.all(waiting.docs.filter(d => (d.data().at || 0) <= now).map(d => sendReminder(d.ref)));
});

// Mike replied (the app sets reply + repliedAt): tell whoever sent the reminder, and show it in Shira and Dina's space.
exports.onReply = onDocumentUpdated({ document: "reminders/{id}", secrets: [CHAT_WEBHOOK] }, async e => {
  const before = e.data.before.data(), d = e.data.after.data();
  if (!d.repliedAt || d.repliedAt === before.repliedAt) return; // not a new reply
  await notify(d.by, { title: "💬 " + who(d.to) + " replied", body: d.reply + " (re: " + remText(d) + ")", tag: "reply-" + e.params.id, link: APP, data: {} });
  await postToChat(CHAT_WEBHOOK, "💬 *" + who(d.to) + " replied* to " + who(d.by) + "’s reminder “" + clip(remText(d)) + "”\n" + clip(d.reply));
});
