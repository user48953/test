import { test } from "node:test";
import assert from "node:assert/strict";
import { makeLock, openLock, openRecovery, recoveryQuestion, normalizeAnswer, seal, unseal, isSealed, isLock, toB64, fromB64 } from "../src/vault.js";

// Few iterations keep the tests fast; the app uses KDF_ITERATIONS.
const FAST = { iterations: 1000 };

test("the right password opens a lock, a wrong one doesn't", async () => {
  const { lock } = await makeLock("correct horse", FAST);
  assert.ok(isLock(lock));
  assert.ok(await openLock(lock, "correct horse"));
  assert.equal(await openLock(lock, "Correct horse"), null);
  assert.equal(await openLock(lock, ""), null);
});

test("sealed data round-trips and hides its contents", async () => {
  const { key, lock } = await makeLock("pw123456", FAST);
  const value = { levels: { "newHome.stacking-technique": 1 }, labLevel: 3, note: "ünïcödé" };
  const sealed = await seal(key, value);
  assert.ok(isSealed(sealed));
  assert.ok(!JSON.stringify(sealed).includes("stacking"));
  assert.deepEqual(await unseal(key, sealed), value);
  // A key from the same password opens it again; another password's key doesn't.
  assert.deepEqual(await unseal(await openLock(lock, "pw123456"), sealed), value);
  const other = await makeLock("different", FAST);
  await assert.rejects(unseal(other.key, sealed));
});

test("tampered data is rejected", async () => {
  const { key } = await makeLock("pw123456", FAST);
  const sealed = await seal(key, { a: 1 });
  const bytes = fromB64(sealed.ct);
  bytes[0] ^= 1;
  await assert.rejects(unseal(key, { ...sealed, ct: toB64(bytes) }));
});

test("each save uses a fresh IV", async () => {
  const { key } = await makeLock("pw123456", FAST);
  const a = await seal(key, { x: 1 });
  const b = await seal(key, { x: 1 });
  assert.notEqual(a.iv, b.iv);
  assert.notEqual(a.ct, b.ct);
});

test("large saves encode without blowing the stack", async () => {
  const { key } = await makeLock("pw123456", FAST);
  const big = { events: Array.from({ length: 5000 }, (_, i) => ["newHome.wind-power", 1, i, i, 1.5]) };
  assert.deepEqual(await unseal(key, await seal(key, big)), big);
});

test("a secret question's answer opens the same data as the password", async () => {
  const { key, lock } = await makeLock("pw123456", { ...FAST, recovery: { question: "First pet?", answer: "  Mr. Whiskers " } });
  assert.ok(isLock(lock));
  assert.equal(recoveryQuestion(lock), "First pet?");
  assert.ok(!JSON.stringify(lock).toLowerCase().includes("whiskers"), "the answer isn't stored");
  const sealed = await seal(key, { secret: 42 });
  for (const answer of ["mr. whiskers", "MR.  WHISKERS", "Mr. Whiskers"]) {
    assert.deepEqual(await unseal(await openRecovery(lock, answer), sealed), { secret: 42 }, answer);
  }
  assert.equal(await openRecovery(lock, "whiskers"), null);
  assert.equal(await openRecovery(lock, "pw123456"), null, "the password isn't the answer");
  assert.equal(normalizeAnswer(" Zoë  Café "), "zoe cafe");
  // Without a question there is nothing to answer.
  const plain = await makeLock("pw123456", FAST);
  assert.equal(recoveryQuestion(plain.lock), null);
  assert.equal(await openRecovery(plain.lock, "anything"), null);
});

test("a new password can keep the data key and the secret question", async () => {
  const first = await makeLock("old password", { ...FAST, recovery: { question: "Town?", answer: "Springfield" } });
  const sealed = await seal(first.key, { kept: true });
  // After recovering with the answer, the player sets a new password.
  const recovered = await openRecovery(first.lock, "springfield");
  const next = await makeLock("new password", { ...FAST, key: recovered, recovery: { keep: first.lock.recovery } });
  assert.equal(await openLock(next.lock, "old password"), null);
  assert.deepEqual(await unseal(await openLock(next.lock, "new password"), sealed), { kept: true });
  assert.deepEqual(await unseal(await openRecovery(next.lock, "Springfield"), sealed), { kept: true });
  // A fresh key drops a kept question: it would open the old key, not the new one.
  const fresh = await makeLock("new password", { ...FAST, recovery: { keep: first.lock.recovery } });
  assert.equal(recoveryQuestion(fresh.lock), null);
});

test("older locks (key from the password) still open", async () => {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode("legacy pw"), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 1000 }, base,
    { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const lock = { salt: toB64(salt), iterations: 1000, check: await seal(key, "lastz-research-sim") };
  assert.ok(isLock(lock));
  const sealed = await seal(key, { old: 1 });
  assert.deepEqual(await unseal(await openLock(lock, "legacy pw"), sealed), { old: 1 });
  assert.equal(await openLock(lock, "wrong"), null);
  assert.equal(recoveryQuestion(lock), null);
});

test("lock shapes are checked", async () => {
  const { lock } = await makeLock("pw123456", { ...FAST, recovery: { question: "Q?", answer: "a" } });
  assert.ok(isLock(lock));
  assert.ok(!isLock({ ...lock, password: { ...lock.password, iv: 5 } }));
  assert.ok(!isLock({ ...lock, recovery: { ...lock.recovery, question: "" } }));
  assert.ok(!isLock({ ...lock, recovery: { ...lock.recovery, question: "x".repeat(201) } }));
  assert.ok(!isLock(null));
  assert.ok(!isLock({ v: 2 }));
});
