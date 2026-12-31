import { test } from "node:test";
import assert from "node:assert/strict";
import { diffGameData, reportText, sideNote, changeCount } from "../src/sources/diff.js";

// Small made-up game data in the shape the builders produce.
const tree = ({ alpha = {}, beta = {}, notes = ["a"] } = {}) => ({
  id: "t1", name: "Tree One", notes,
  nodes: [
    { id: "n1", name: "Alpha", maxLevel: 3, cost: { badges: [100, 200, 300] }, power: [10, 20, 30], ...alpha },
    { id: "n2", name: "Beta", maxLevel: 1, cost: { badges: [50] }, power: [5], estPower: true, ...beta },
  ],
});
const heroes = (outfit = {}) => ({ heroes: [{ id: "mia", name: "Mia", atk: 100, image: "a.webp", outfits: [{ id: "o1", name: "Night", atk: 5, ...outfit }] }] });
const base = () => ({ TREES: [tree()], TANK: { forms: [{ id: "f1", name: "Form", level: 1 }] }, HERO_DATA: heroes(), EQUIPMENT: { pieces: [{ id: "e1", name: "Gun", atk: 1 }] } });
const area = (areas, id) => areas.find((a) => a.id === id);
const texts = (areas, id) => area(areas, id).changes.map((c) => c.text);

test("the same data has no changes", () => {
  const areas = diffGameData(base(), base());
  assert.deepEqual(areas.map((a) => a.id), ["research", "tank", "heroes", "outfits", "equipment"]);
  assert.equal(changeCount(areas), 0);
  assert.ok(areas.every((a) => sideNote(a) === null));
  assert.match(reportText(areas), /^No changes/);
});

test("published numbers that change are listed by level", () => {
  const after = { ...base(), TREES: [tree({ alpha: { cost: { badges: [100, 250, 310] } } })] };
  assert.deepEqual(texts(diffGameData(base(), after), "research"), ["Tree One › research › Alpha › cost › badges: 2 of 3 differ (Lv 2: 200 → 250; Lv 3: 300 → 310)"]);
});

test("estimates that are recalculated are counted, not listed", () => {
  const before = { ...base(), TREES: [tree({ alpha: { estCost: [3] } })] };
  const after = { ...base(), TREES: [tree({ alpha: { estCost: [3], cost: { badges: [100, 200, 333] } } })] };
  const research = area(diffGameData(before, after), "research");
  assert.equal(research.changes.length, 0);
  assert.deepEqual(research.estimates, { count: 1, where: ["Tree One"] });
  assert.match(sideNote(research), /1 estimated \(≈\) value list recalculated \(Tree One\)/);
});

test("an estimate that becomes published says so", () => {
  const { estPower, ...published } = tree().nodes[1];
  const after = { ...base(), TREES: [{ ...tree(), nodes: [tree().nodes[0], { ...published, power: [6] }] }] };
  assert.deepEqual(texts(diffGameData(base(), after), "research"), [
    "Tree One › research › Beta › power: 1 of 1 differ (Lv 1: 5 → 6)",
    "Tree One › research › Beta: power now published (the app estimated it)",
  ]);
  // A marker set to false counts as gone too.
  const off = { ...base(), TREES: [tree({ beta: { estPower: false } })] };
  assert.deepEqual(texts(diffGameData(base(), off), "research"), ["Tree One › research › Beta: power now published (the app estimated it)"]);
});

test("items added or removed are named, even when a list empties", () => {
  const after = { ...base(), TANK: { forms: [] }, EQUIPMENT: { pieces: [{ id: "e1", name: "Gun", atk: 1 }, { id: "e2", name: "Helmet", def: 2 }] } };
  const areas = diffGameData(base(), after);
  assert.deepEqual(texts(areas, "tank"), ["Removed: forms › Form"]);
  assert.deepEqual(texts(areas, "equipment"), ["New: pieces › Helmet"]);
});

test("outfits are reported apart from heroes, with the hero's name; pictures and notes aren't changes", () => {
  const after = { ...base(), TREES: [tree({ notes: ["b"] })], HERO_DATA: { heroes: [{ ...heroes({ atk: 6 }).heroes[0], image: "b.webp" }] } };
  const areas = diffGameData(base(), after);
  assert.deepEqual(texts(areas, "outfits"), ["Mia: Night › atk: 5 → 6"]);
  assert.deepEqual(texts(areas, "heroes"), []);
  assert.equal(changeCount(areas), 1);
  assert.match(sideNote(area(areas, "research")), /notes updated for Tree One/);
  assert.match(reportText(areas), /Outfits: 1 change\n {2}- Mia: Night › atk: 5 → 6/);
});
