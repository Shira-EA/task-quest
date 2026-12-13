// Firebase web app settings for Task Quest (project: task-quest-test).
// `self` so the same file works in the page and in sw.js (which shows reminders when the app is closed).
self.FIREBASE_CONFIG = {
  apiKey: "AIzaSyBXA23PtoO7H5lPBLr0-YsyN4DKamMbEeU",
  authDomain: "task-quest-test.firebaseapp.com",
  projectId: "task-quest-test",
  storageBucket: "task-quest-test.firebasestorage.app",
  messagingSenderId: "296066446007",
  appId: "1:296066446007:web:52e8b921cefa0ddffdd332"
};
// Web push key (Firebase console → Project settings → Cloud Messaging → Web Push certificates). Public by design.
// Empty = reminders can be written but don't pop up yet.
self.FIREBASE_VAPID_KEY = "BAa7HSv-CGTwqBmLqv6npP37S5nwjo4ndSFCGlCv25FSXlllyaGr41hTMnQlEDSCvkuROA-ptIBrTvpcr8yomPw";
