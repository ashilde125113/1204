import { firebaseConfig } from "../firebaseConfig.js";

const configured = Boolean(
  firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("YOUR_")
  && firebaseConfig.authDomain && !firebaseConfig.authDomain.startsWith("YOUR_")
  && firebaseConfig.projectId && !firebaseConfig.projectId.startsWith("YOUR_")
  && firebaseConfig.appId && !firebaseConfig.appId.startsWith("YOUR_"),
);
let authPromise;
let currentUser = null;

async function getAuthInstance() {
  if (!configured) return null;
  if (!authPromise) authPromise = Promise.all([
    import("https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js"),
    import("https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js"),
  ]).then(([appSdk, authSdk]) => {
    const app = appSdk.getApps().length ? appSdk.getApps()[0] : appSdk.initializeApp(firebaseConfig);
    return { auth: authSdk.getAuth(app), sdk: authSdk };
  });
  return authPromise;
}

function toAppUser(user) {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email || "",
    displayName: user.displayName || user.email || "Google 使用者",
    photoURL: user.photoURL || "",
    provider: "firebase-google",
  };
}

export function isFirebaseConfigured() {
  return configured;
}

export function getFirebaseUser() {
  return currentUser;
}

export function observeFirebaseAuth(callback) {
  let active = true;
  let unsubscribe = () => {};
  if (!configured) {
    callback(null);
    return () => {};
  }
  getAuthInstance().then(({ auth, sdk }) => {
    if (active) unsubscribe = sdk.onAuthStateChanged(auth, (user) => {
      currentUser = toAppUser(user);
      callback(currentUser);
    });
  }).catch(() => callback(null));
  return () => { active = false; unsubscribe(); };
}

export async function signInWithGoogle() {
  const instance = await getAuthInstance();
  if (!instance) throw new Error("請先在 src/firebaseConfig.js 填入 Firebase 網頁應用程式設定。");
  const result = await instance.sdk.signInWithPopup(instance.auth, new instance.sdk.GoogleAuthProvider());
  currentUser = toAppUser(result.user);
  return currentUser;
}

export async function signOutFirebase() {
  if (currentUser) {
    const instance = await getAuthInstance();
    if (instance) await instance.sdk.signOut(instance.auth);
  }
  currentUser = null;
}
