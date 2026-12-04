import test from "node:test";
import assert from "node:assert/strict";
import { deleteFavorite, deleteUserFavorites, listFavorites, renameFavorite, saveFavorite } from "../src/services/favoritesRepository.js";
import { getCurrentUser, sendPasswordResetDemo, signInWithEmail, signInWithGoogleDemo, signOut } from "../src/services/mockAuthService.js";

class MemoryStorage {
  #values = new Map();
  getItem(key) { return this.#values.get(key) ?? null; }
  setItem(key, value) { this.#values.set(key, String(value)); }
  removeItem(key) { this.#values.delete(key); }
}

test.beforeEach(() => {
  globalThis.localStorage = new MemoryStorage();
  globalThis.sessionStorage = new MemoryStorage();
});

test("favorites are scoped to the signed-in demo uid and can be renamed or removed", () => {
  const query = { origin: "台北", destination: "高雄", returnTrip: null };
  const saved = saveFavorite("person-a", { name: "返鄉路線", query });
  assert.equal(listFavorites("person-a").length, 1);
  assert.equal(listFavorites("person-b").length, 0);
  assert.equal(renameFavorite("person-a", saved.id, "週末返家"), true);
  assert.equal(listFavorites("person-a")[0].name, "週末返家");
  assert.equal(deleteFavorite("person-a", saved.id), true);
  assert.equal(listFavorites("person-a").length, 0);
});

test("deleting account favorites removes only that user's saved routes", () => {
  saveFavorite("person-a", { name: "A", query: { origin: "台北", destination: "高雄" } });
  saveFavorite("person-b", { name: "B", query: { origin: "台中", destination: "台南" } });
  deleteUserFavorites("person-a");
  assert.equal(listFavorites("person-a").length, 0);
  assert.equal(listFavorites("person-b").length, 1);
});

test("mock email and Google sign-in create sessions without retaining passwords", async () => {
  const result = await signInWithEmail("Student@Example.com", "secret123");
  assert.equal(result.user.email, "student@example.com");
  assert.equal(getCurrentUser().uid, result.user.uid);
  assert.ok(!JSON.stringify(globalThis.sessionStorage.getItem("trip-planner-demo-session")).includes("secret123"));
  signOut();
  assert.equal(getCurrentUser(), null);
  const googleUser = await signInWithGoogleDemo();
  assert.equal(googleUser.provider, "google");
});

test("mock auth rejects invalid credentials and clearly marks password reset as simulated", async () => {
  await assert.rejects(signInWithEmail("not-an-email", "secret123"), /有效的電子郵件/);
  await assert.rejects(signInWithEmail("student@example.com", "123"), /至少需要 6/);
  const reset = await sendPasswordResetDemo("student@example.com");
  assert.equal(reset.simulated, true);
  assert.equal(reset.email, "student@example.com");
});

