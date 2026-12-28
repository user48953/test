import { test } from "node:test";
import assert from "node:assert/strict";
import {
  TANK, MODS, MAX_LEVEL, FORM_STEPS, emptyTank, loadTank, skillExp, earnedRating, discounts, blueprintsPerUpgrade,
  upgradePlan, levelWithBlueprints, nodeBlocker, finalNodeBlocker, modBlocker, spendWrenches, formIndex, tankTotals,
  HERO_ATK, HERO_DEF,
} from "../src/tank.js";

const maxedTank = () => {
  const t = emptyTank();
  t.level = MAX_LEVEL;
  t.subs = MODS.map((m) => m.subLevels);
  t.nodes = MODS.map(() => 5);
  t.finalNodes = TANK.finalNodes.length;
  return t;
};

test("tank data matches the sources", () => {
  assert.equal(MODS.length, 49);
  assert.equal(MODS.reduce((s, m) => s + m.wrenches * m.subLevels, 0), 70_700); // wild-hoggs, ztools, lastz.gg
  assert.equal(MAX_LEVEL, 350);
  assert.deepEqual(MODS.slice(0, 3).map((m) => [m.name, m.level, m.subLevels, m.wrenches]), [
    ["Elite Weapon Modification", 0, 5, 1], ["Extra Grenades", 5, 5, 1], ["Elite Tire Modification", 10, 5, 1],
  ]);
  assert.deepEqual(MODS.at(-1).level, 240);
  for (const m of MODS) assert.equal(m.nodes.length, 5, m.name);
});

test("the vehicle changes form at its four milestone modifications", () => {
  assert.deepEqual(FORM_STEPS.map((f) => [f.name, f.level]), [
    ["Conqueror", 0], ["Cheetah Armored Vehicle", 45], ["Hercules", 95], ["Destroyer", 145], ["Destroyer-EX", 195],
  ]);
  // Wrenches from zero to each form, as lastz.gg and wild-hoggs total them.
  assert.deepEqual(FORM_STEPS.slice(1).map((f) => f.wrenches), [150, 1730, 10440, 35300]);
  const subs = MODS.map(() => 0);
  assert.equal(formIndex(subs), 0);
  subs[9] = 4;
  assert.equal(formIndex(subs), 0, "the Cheetah needs its modification finished");
  subs[9] = 5;
  assert.equal(formIndex(subs), 1);
});

test("upgrades carry spare EXP into the next level", () => {
  // Level 0 -> 1 takes 300 EXP at 100 per upgrade, 15 blueprints each.
  assert.deepEqual(upgradePlan(0, 1).rows[0], { level: 1, upgrades: 3, each: 15, blueprints: 45, total: 45, upgradesTotal: 3, power: 1240, heroBonus: 2 });
  // +20% EXP: 120 per upgrade, 3 upgrades leave 60 over, so the next level needs 2.
  const plan = upgradePlan(0, 2, { expBonus: 20 });
  assert.deepEqual(plan.rows.map((r) => r.upgrades), [3, 2]);
  assert.equal(plan.blueprints, 3 * 15 + 2 * 16);
});

test("the rating's discount, the skill and the license cut blueprints", () => {
  assert.equal(blueprintsPerUpgrade(0, 0), 15);
  assert.equal(blueprintsPerUpgrade(0, 10), 13);
  assert.equal(blueprintsPerUpgrade(0, 50), 7);
  assert.equal(skillExp(0, 5), 0, "not unlocked");
  assert.equal(skillExp(1, 0), 5);
  assert.equal(skillExp(30, 5), 30);
  const plain = upgradePlan(0, 100).blueprints;
  const rated = upgradePlan(0, 100, { discount: 25, expBonus: 70 }).blueprints;
  const licensed = upgradePlan(0, 100, { discount: 25, expBonus: 70, license: true }).blueprints;
  assert.ok(rated < plain * 0.5, `${rated} vs ${plain}`);
  assert.ok(licensed < rated);
});

test("the rating comes from modifications and nodes", () => {
  const t = emptyTank();
  assert.equal(earnedRating(t).rank, 0);
  t.nodes[0] = 5; // 5 nodes, 10 rating EXP each
  t.subs[0] = 5; // 60 more
  assert.equal(earnedRating(t).exp, 110);
  assert.equal(earnedRating(t).toNext, 270);
  const max = maxedTank();
  assert.equal(earnedRating(max).rank, TANK.ratings.length - 1);
  assert.equal(discounts(max).discount, 50);
  max.rating = 2; // chosen by hand
  assert.equal(discounts(max).rating.name, "Veteran Modifier");
});

test("modifications wait for the vehicle level, their nodes and the one before", () => {
  const t = emptyTank();
  assert.equal(modBlocker(t, 0), "5 blueprint nodes first");
  assert.equal(nodeBlocker(t, 0), null);
  t.nodes[0] = 5;
  assert.equal(modBlocker(t, 0), null);
  assert.equal(nodeBlocker(t, 1), "Finish Elite Weapon Modification first");
  t.subs[0] = 5;
  assert.equal(nodeBlocker(t, 1), "Vehicle Lv 5");
  t.level = 5;
  assert.equal(nodeBlocker(t, 1), null);
  assert.equal(modBlocker(t, 9), "Vehicle Lv 45");
  assert.equal(finalNodeBlocker(t), "Finish Special Trunk Modification first");
  assert.equal(finalNodeBlocker(maxedTank()), "done");
});

test("spending wrenches stops at the next gate", () => {
  const t = emptyTank();
  t.nodes[0] = 5;
  const r = spendWrenches(t, 100);
  assert.equal(r.subs[0], 5);
  assert.equal(r.spent, 5);
  assert.deepEqual(r.stop, { mod: 1, why: "Vehicle Lv 5" });
  t.level = MAX_LEVEL;
  t.nodes = MODS.map(() => 5);
  const all = spendWrenches(t, 1e9);
  assert.equal(all.spent, 70_700);
  assert.equal(all.stop, null);
  assert.deepEqual(spendWrenches(t, 152).stop, { mod: 10, why: "Wrenches" });
});

test("levels reachable with a blueprint budget", () => {
  const t = emptyTank();
  const r = levelWithBlueprints(t, 100);
  assert.equal(r.level, 2); // 45 + 3 x 16 = 93
  assert.equal(r.spent, 93);
  assert.ok(r.nextNeeds > 7);
});

test("a maxed tank has every bonus and nothing left to spend", () => {
  const totals = tankTotals(maxedTank());
  assert.equal(totals.wrenchesLeft, 0);
  assert.equal(totals.nodeBlueprintsLeft, 0);
  assert.equal(totals.form, 4);
  assert.ok(totals.hero[HERO_ATK] > TANK.upgrade.heroBonus[MAX_LEVEL]);
  assert.ok(totals.hero[HERO_DEF] > TANK.upgrade.heroBonus[MAX_LEVEL]);
  assert.ok(totals.effects.some((e) => e.label === "Troop DMG" && e.value > 0));
  const empty = tankTotals(emptyTank());
  assert.equal(empty.power, 0);
  assert.equal(empty.wrenchesLeft, 70_700);
});

test("saved tanks load clamped", () => {
  const t = loadTank({ level: 9999, subs: [99, -3], nodes: [7], finalNodes: 50, rating: 42, skill: { level: 99, stars: 9 }, license: 1 });
  assert.equal(t.level, MAX_LEVEL);
  assert.deepEqual(t.subs.slice(0, 2), [5, 0]);
  assert.equal(t.nodes[0], 5);
  assert.equal(t.finalNodes, 5);
  assert.equal(t.rating, TANK.ratings.length - 1);
  assert.deepEqual(t.skill, { level: 30, stars: 5 });
  assert.equal(t.license, true);
  assert.deepEqual(loadTank(null), emptyTank());
});

test("every form's picture is a WebP file in assets/", async () => {
  const { readFileSync } = await import("node:fs");
  TANK.forms.forEach((f, n) => {
    assert.equal(f.image, `assets/tank/form-${n + 1}.webp`);
    const buf = readFileSync(new URL(`../${f.image}`, import.meta.url));
    assert.equal(buf.toString("ascii", 8, 12), "WEBP", f.name);
  });
});
