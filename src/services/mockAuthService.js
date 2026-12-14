import { getFirebaseUser, signOutFirebase } from "./firebaseAuthService.js";

const SESSION_KEY = "trip-planner-demo-session";

function readSession() {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
  } catch {
    return null;
  }
}

function saveSession(user) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(user));
  return user;
}

function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function getCurrentUser() {
  return getFirebaseUser() || readSession();
}

export async function signInWithEmail(email, password, createAccount = false) {
  await new Promise((resolve) => globalThis.setTimeout(resolve, 320));
  const cleanedEmail = normalizeEmail(email);
  if (!validateEmail(cleanedEmail)) throw new Error("請輸入有效的電子郵件地址。");
  if (password.length < 6) throw new Error("密碼至少需要 6 個字元。");
  const user = {
    uid: `demo-email-${encodeURIComponent(cleanedEmail)}`,
    email: cleanedEmail,
    displayName: cleanedEmail.split("@")[0],
    provider: "email",
  };
  saveSession(user);
  return { user, created: createAccount };
}

export async function signInWithGoogleDemo() {
  await new Promise((resolve) => globalThis.setTimeout(resolve, 260));
  return saveSession({
    uid: "demo-google-user",
    email: "traveller@example.test",
    displayName: "示範旅人",
    provider: "demo",
  });
}

export async function sendPasswordResetDemo(email) {
  await new Promise((resolve) => globalThis.setTimeout(resolve, 220));
  const cleanedEmail = normalizeEmail(email);
  if (!validateEmail(cleanedEmail)) throw new Error("請先輸入有效的電子郵件地址。");
  return { email: cleanedEmail, simulated: true };
}

export async function signOut() {
  await signOutFirebase();
  sessionStorage.removeItem(SESSION_KEY);
}

