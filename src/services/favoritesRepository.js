const STORAGE_PREFIX = "trip-planner-demo-favorites:";

function storageKey(uid) {
  return `${STORAGE_PREFIX}${uid}`;
}

function readAll(uid) {
  if (!uid) return [];
  try {
    const value = JSON.parse(localStorage.getItem(storageKey(uid)) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function writeAll(uid, favorites) {
  if (!uid) throw new Error("請先登入再保存常用路線。");
  localStorage.setItem(storageKey(uid), JSON.stringify(favorites));
}

export function listFavorites(uid) {
  return readAll(uid).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function saveFavorite(uid, favorite) {
  const current = readAll(uid);
  const now = new Date().toISOString();
  const existingIndex = current.findIndex((item) => item.id === favorite.id);
  const nextFavorite = {
    ...favorite,
    id: favorite.id || `favorite-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: existingIndex >= 0 ? current[existingIndex].createdAt : now,
    updatedAt: now,
  };
  if (existingIndex >= 0) current[existingIndex] = nextFavorite;
  else current.push(nextFavorite);
  writeAll(uid, current);
  return nextFavorite;
}

export function renameFavorite(uid, id, name) {
  const current = readAll(uid);
  const target = current.find((item) => item.id === id);
  if (!target) return false;
  target.name = name.trim();
  target.updatedAt = new Date().toISOString();
  writeAll(uid, current);
  return true;
}

export function deleteFavorite(uid, id) {
  const current = readAll(uid);
  const filtered = current.filter((item) => item.id !== id);
  writeAll(uid, filtered);
  return current.length !== filtered.length;
}

export function deleteUserFavorites(uid) {
  if (uid) localStorage.removeItem(storageKey(uid));
}

