// Task Quest reminders (Firebase Cloud Functions, 2nd gen; needs the Blaze plan).
// Shira or Dina writes a reminder in the app (⏰ Remind), and it pops up on the phone of the person it's for,
// even when the app is closed. "Send now" goes out at once; scheduled ones within a minute of their time.
// Reminders for Mike are also logged in Shira and Dina's Google Chat space (Mike isn't in it) (an incoming webhook; its link is the CHAT_WEBHOOK secret,
// set with: firebase functions:secrets:set CHAT_WEBHOOK). Never put that link in the repo: anyone with it can post there.
//   reminders/{id}: { text, taskId, taskTitle (the task it's about, optional), to, by, at (ms, null = now), createdAt, sentAt (null until sent), delivered (phones reached), chat (posted to Chat) }
//   devices/{token}: { email, updatedAt }  one per phone or computer that allowed notifications
// Deploy: firebase deploy --only functions   (from the repo root; project in .firebaserc)
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { setGlobalOptions } = require("firebase-functions/v2");
const { defineSecret } = require("firebase-functions/params");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getMessaging } = require("firebase-admin/messaging");

setGlobalOptions({ region: "europe-west1", maxInstances: 2 }); // the database is in eur3, served from europe-west1
initializeApp();
const db = getFirestore();
const CHAT_WEBHOOK = defineSecret("CHAT_WEBHOOK");
const APP = "https://shira-ea.github.io/task-quest/";
const NAMES = { va: "Shira", dina: "Dina", mike: "Mike" }; // by the part of the email before the @
const DEAD_TOKEN = ["messaging/registration-token-not-registered", "messaging/invalid-registration-token"];
const who = email => { const id = (email || "someone").toLowerCase().split("@")[0]; return NAMES[id] || id; };
const remText = d => d.taskTitle ? "📌 " + d.taskTitle + (d.text ? " — " + d.text : "") : d.text;
const clip = s => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > 240 ? s.slice(0, 239) + "…" : s; };

// A transaction marks the reminder sent before anything goes out, so it can never be sent twice.
async function sendReminder(ref) {
  const d = await db.runTransaction(async tx => {
    const s = await tx.get(ref);
    if (!s.exists || s.data().sentAt) return null; // cancelled, or already sent
    tx.update(ref, { sentAt: Date.now() });
    return s.data();
  });
  if (!d) return;
  const devices = await db.collection("devices").where("email", "==", (d.to || "").toLowerCase()).get();
  const tokens = devices.docs.map(x => x.id);
  let delivered = 0;
  if (tokens.length) {
    const link = APP + (d.taskId ? "#task=" + d.taskId : ""); // tapping it opens the app at the task
    const res = await getMessaging().sendEachForMulticast({ tokens, data: { taskId: d.taskId || "" }, webpush: {
      headers: { Urgency: "high", TTL: "86400" }, // reach a locked phone promptly; drop it after a day
      notification: { title: "⏰ Reminder from " + who(d.by), body: clip(remText(d)), icon: APP + "icon-192.png", tag: "remind-" + ref.id },
      fcmOptions: { link }
    } });
    delivered = res.successCount;
    // Forget phones that uninstalled the app or turned notifications off.
    await Promise.all(res.responses.map((r, i) => r.error && DEAD_TOKEN.includes(r.error.code) ? db.doc("devices/" + tokens[i]).delete() : null));
  }
  await ref.update({ delivered, chat: who(d.to) === "Mike" && await postToChat("⏰ *" + who(d.by) + " reminded Mike*\n" + clip(remText(d))) });
}

// Log it in Shira and Dina's Google Chat space. A Chat problem never stops the phone notification.
async function postToChat(text) {
  const url = CHAT_WEBHOOK.value();
  if (!url) return false;
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json; charset=UTF-8" }, body: JSON.stringify({ text }) });
    if (!res.ok) console.error("Chat post failed", res.status, await res.text());
    return res.ok;
  } catch (e) { console.error("Chat post failed", e); return false; }
}

exports.onReminder = onDocumentCreated({ document: "reminders/{id}", secrets: [CHAT_WEBHOOK] }, async e => {
  const at = e.data.data().at;
  if (!at || at <= Date.now() + 30e3) await sendReminder(e.data.ref);
});

exports.dueReminders = onSchedule({ schedule: "every 1 minutes", secrets: [CHAT_WEBHOOK] }, async () => {
  const waiting = await db.collection("reminders").where("sentAt", "==", null).get(), now = Date.now();
  await Promise.all(waiting.docs.filter(d => (d.data().at || 0) <= now).map(d => sendReminder(d.ref)));
});
