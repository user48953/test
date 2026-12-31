// The data file: everything the app saves (game accounts and their settings,
// plans, games, tanks and heroes, plus display choices), as one JSON file.
// The desktop app keeps it next to its .exe; in a browser it can be saved to a
// file the player picks, and opened again.
//
// An account with a password is stored as the app stores it: encrypted with
// that password (src/vault.js), so the file can't be read without it either.
// Accounts without a password are stored as plain JSON.

export const PREFIX = "lastz-research-sim:"; // every key the app saves starts with this
export const FORMAT = "last-z-simulator-data";
export const FILE_NAME = "LastZSimulator-data.json";
const MAX_BYTES = 25 * 1024 * 1024;

// All of the app's saved keys, from `storage` (localStorage).
export function snapshot(storage = globalThis.localStorage) {
  const data = {};
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith(PREFIX)) data[key] = storage.getItem(key);
  }
  return { format: FORMAT, version: 1, savedAt: new Date().toISOString(), data };
}

export const fileText = (snap) => JSON.stringify(snap, null, 1);

export class DataFileError extends Error {}

// A data file's contents, checked: throws a DataFileError saying what's wrong.
export function parseDataFile(text) {
  if (typeof text !== "string" || !text.trim()) throw new DataFileError("The file is empty.");
  if (text.length > MAX_BYTES) throw new DataFileError("The file is too big to be a Last Z Simulator data file.");
  let snap;
  try {
    snap = JSON.parse(text);
  } catch {
    throw new DataFileError("The file isn't a Last Z Simulator data file (it isn't JSON).");
  }
  if (snap?.format !== FORMAT || typeof snap.data !== "object" || !snap.data || Array.isArray(snap.data)) {
    throw new DataFileError("The file isn't a Last Z Simulator data file.");
  }
  if (snap.version > 1) throw new DataFileError("The file was saved by a newer version of Last Z Simulator.");
  const data = {};
  for (const [key, value] of Object.entries(snap.data)) {
    if (!key.startsWith(PREFIX) || typeof value !== "string") throw new DataFileError("The file has entries Last Z Simulator doesn't save.");
    data[key] = value;
  }
  return { ...snap, data };
}

// What a data file holds, to say before replacing anything: account names and
// how many have a password.
export function describe(snap) {
  let list = [];
  try {
    list = JSON.parse(snap.data[`${PREFIX}accounts:v1`] ?? "null")?.list ?? [];
  } catch {
    /* no account list: an older save, one account */
  }
  const names = list.map((a) => String(a?.name ?? "Account"));
  return {
    accounts: names.length || (Object.keys(snap.data).length ? 1 : 0),
    names,
    locked: list.filter((a) => a?.lock).length,
    savedAt: snap.savedAt ? new Date(snap.savedAt) : null,
  };
}

// Replace the app's saved keys in `storage` with the file's.
export function restore(snap, storage = globalThis.localStorage) {
  const old = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith(PREFIX)) old.push(key);
  }
  for (const key of old) storage.removeItem(key);
  for (const [key, value] of Object.entries(snap.data)) storage.setItem(key, value);
}

// ---------- a linked file (browsers with the File System Access API) ----------
// The player picks a file once; after that every save also writes it. The
// file's handle is kept in IndexedDB so the link survives a reload, but the
// browser asks again for permission on each visit (a click on "Keep saving").

export const canLinkFile = () => typeof globalThis.showSaveFilePicker === "function" && (() => {
  try {
    return window.top === window; // pickers are blocked inside another site's frame
  } catch {
    return false;
  }
})();

const DB = "lastz-simulator";
const STORE = "handles";

function idb(mode, fn) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      try {
        const tx = open.result.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(req?.result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      } catch (e) {
        reject(e); // e.g. a handle this browser can't store
      }
    };
  });
}

export const loadLinkedHandle = () => idb("readonly", (s) => s.get("datafile")).catch(() => null);
export const saveLinkedHandle = (handle) => idb("readwrite", (s) => (handle ? s.put(handle, "datafile") : s.delete("datafile")));

export async function writeHandle(handle, text) {
  const out = await handle.createWritable();
  await out.write(text);
  await out.close();
}
