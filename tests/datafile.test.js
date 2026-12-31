import { test } from "node:test";
import assert from "node:assert/strict";
import { snapshot, fileText, parseDataFile, describe, restore, DataFileError, PREFIX, FORMAT } from "../src/datafile.js";

// A stand-in for localStorage.
class MemoryStorage {
  #items = new Map();
  get length() { return this.#items.size; }
  key(i) { return [...this.#items.keys()][i] ?? null; }
  getItem(k) { return this.#items.get(k) ?? null; }
  setItem(k, v) { this.#items.set(k, String(v)); }
  removeItem(k) { this.#items.delete(k); }
}

const accounts = (list) => JSON.stringify({ list, active: list[0]?.id });

test("a snapshot holds the app's keys only, and reads back", () => {
  const s = new MemoryStorage();
  s.setItem(`${PREFIX}accounts:v1`, accounts([{ id: "main", name: "Main" }]));
  s.setItem(`${PREFIX}heroes:v1`, '{"mia":{"owned":true}}');
  s.setItem("someone-else", "x");
  const snap = snapshot(s);
  assert.equal(snap.format, FORMAT);
  assert.equal(snap.version, 1);
  assert.deepEqual(Object.keys(snap.data).sort(), [`${PREFIX}accounts:v1`, `${PREFIX}heroes:v1`]);
  assert.deepEqual(parseDataFile(fileText(snap)).data, snap.data);
});

test("files that aren't the app's data are refused with a reason", () => {
  const bad = (text, why) => assert.throws(() => parseDataFile(text), (e) => e instanceof DataFileError && why.test(e.message));
  bad("", /empty/);
  bad("{nope", /isn't JSON/);
  bad(JSON.stringify({ format: "other", data: {} }), /isn't a Last Z Simulator data file/);
  bad(JSON.stringify({ format: FORMAT, version: 2, data: {} }), /newer version/);
  bad(JSON.stringify({ format: FORMAT, version: 1, data: { other: "x" } }), /doesn't save/);
  bad(JSON.stringify({ format: FORMAT, version: 1, data: { [`${PREFIX}a`]: 5 } }), /doesn't save/);
});

test("a file is described before it replaces anything", () => {
  const lock = { v: 2, password: {} };
  const d = describe({ savedAt: "2026-12-31T10:00:00.000Z", data: { [`${PREFIX}accounts:v1`]: accounts([{ id: "main", name: "Main", lock }, { id: "f1", name: "Farm 1" }]) } });
  assert.deepEqual([d.accounts, d.names, d.locked, d.savedAt.toISOString()], [2, ["Main", "Farm 1"], 1, "2026-12-31T10:00:00.000Z"]);
  // An older save without an account list is one account.
  assert.equal(describe({ data: { [`${PREFIX}plan:v1`]: "{}" } }).accounts, 1);
  assert.equal(describe({ data: {} }).accounts, 0);
});

test("restoring replaces the app's keys and leaves others alone", () => {
  const s = new MemoryStorage();
  s.setItem(`${PREFIX}old:v1`, "1");
  s.setItem(`${PREFIX}heroes:v1`, "old");
  s.setItem("someone-else", "kept");
  restore({ data: { [`${PREFIX}heroes:v1`]: "new", [`${PREFIX}tank:v1`]: "t" } }, s);
  assert.equal(s.getItem(`${PREFIX}old:v1`), null);
  assert.equal(s.getItem(`${PREFIX}heroes:v1`), "new");
  assert.equal(s.getItem(`${PREFIX}tank:v1`), "t");
  assert.equal(s.getItem("someone-else"), "kept");
});
