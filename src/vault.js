// Password encryption for game accounts. Pure Web Crypto: runs in the
// browser and under `node --test`.
//
// A password-protected account's data is encrypted before it is saved
// anywhere (this browser, a data file, a claude.ai account): AES-256-GCM with
// a random data key. The account's lock stores that key twice, each copy
// encrypted (wrapped) with a key derived by PBKDF2 (SHA-256) from a secret:
// once from the password and, if the player sets one, once from the answer
// to a secret question. Neither the password nor the answer is stored; the
// question is, in plain text, so it can be asked. Either secret unlocks the
// data; without both, it can't be read or recovered. Answers are compared
// with letter case, spacing and accents normalized (see `normalizeAnswer`).
//
// Older locks (version 1) derive the data key from the password itself and
// keep a known value encrypted with it to tell a right password from a wrong
// one. They still open; setting a password or a question again moves the
// account to version 2.

export const KDF_ITERATIONS = 310_000;
const CHECK = "lastz-research-sim";

export function toB64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromB64(s) {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const SECRET_SALT = 16;
const MAX_QUESTION = 200;

async function deriveKey(password, salt, iterations) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export const isSealed = (value) => Boolean(value && value.enc === 1 && typeof value.iv === "string" && typeof value.ct === "string");

// Encrypt any JSON value.
export async function seal(key, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(value)));
  return { enc: 1, iv: toB64(iv), ct: toB64(new Uint8Array(ct)) };
}

// Decrypt what `seal` produced. Rejects for the wrong key or altered data.
export async function unseal(key, sealed) {
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(sealed.iv) }, key, fromB64(sealed.ct));
  return JSON.parse(new TextDecoder().decode(plain));
}

// "  My  First Pet " and "my first pet" are the same answer.
export const normalizeAnswer = (answer) => String(answer ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

// A key that wraps and unwraps the data key, from a password or an answer.
async function wrappingKey(secret, salt, iterations) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["wrapKey", "unwrapKey"],
  );
}

// The data key, encrypted with a key derived from `secret`.
async function wrapFor(dataKey, secret, iterations) {
  const salt = crypto.getRandomValues(new Uint8Array(SECRET_SALT));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const kek = await wrappingKey(secret, salt, iterations);
  const ct = await crypto.subtle.wrapKey("raw", dataKey, kek, { name: "AES-GCM", iv });
  return { salt: toB64(salt), iterations, iv: toB64(iv), ct: toB64(new Uint8Array(ct)) };
}

// The data key from `wrapped`, or null when `secret` is wrong.
async function unwrapWith(wrapped, secret) {
  try {
    const kek = await wrappingKey(secret, fromB64(wrapped.salt), wrapped.iterations);
    return await crypto.subtle.unwrapKey("raw", fromB64(wrapped.ct), kek, { name: "AES-GCM", iv: fromB64(wrapped.iv) },
      { name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  } catch {
    return null;
  }
}

// A new lock for `password`, and the data key it opens. Pass `key` (a data key
// from a version 2 lock) to keep it, so data saved with it stays readable.
// `recovery` is {question, answer} for a new secret question, or {keep} with
// the old lock's question, which still holds the same data key.
export async function makeLock(password, { key, recovery, iterations = KDF_ITERATIONS } = {}) {
  const dataKey = key?.extractable ? key : await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const lock = { v: 2, password: await wrapFor(dataKey, password, iterations) };
  if (recovery?.question && recovery.answer) {
    lock.recovery = { question: String(recovery.question).trim().slice(0, MAX_QUESTION), ...(await wrapFor(dataKey, normalizeAnswer(recovery.answer), iterations)) };
  } else if (recovery?.keep && dataKey === key) {
    lock.recovery = recovery.keep;
  }
  return { key: dataKey, lock };
}

// The data key if `password` opens `lock`, else null.
export async function openLock(lock, password) {
  if (lock?.v === 2) return unwrapWith(lock.password, password);
  const key = await deriveKey(password, fromB64(lock.salt), lock.iterations);
  try {
    return (await unseal(key, lock.check)) === CHECK ? key : null;
  } catch {
    return null;
  }
}

// The data key if `answer` answers the lock's secret question, else null.
export async function openRecovery(lock, answer) {
  return lock?.v === 2 && lock.recovery ? unwrapWith(lock.recovery, normalizeAnswer(answer)) : null;
}

export const recoveryQuestion = (lock) => (lock?.v === 2 && lock.recovery ? lock.recovery.question : null);

const isWrapped = (w) => Boolean(w && typeof w.salt === "string" && Number.isInteger(w.iterations) && w.iterations > 0
  && typeof w.iv === "string" && typeof w.ct === "string");

export function isLock(lock) {
  if (lock?.v === 2) {
    return isWrapped(lock.password) && (lock.recovery === undefined
      || (isWrapped(lock.recovery) && typeof lock.recovery.question === "string" && lock.recovery.question.length > 0 && lock.recovery.question.length <= MAX_QUESTION));
  }
  return Boolean(lock && typeof lock.salt === "string" && Number.isInteger(lock.iterations) && lock.iterations > 0 && isSealed(lock.check));
}
