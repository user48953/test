import { test } from "node:test";
import assert from "node:assert/strict";
import {
  TANK, MODS, MAX_LEVEL, FORM_STEPS, emptyTank, loadTank, skillExp, earnedRating, discounts, blueprintsPerUpgrade,
  upgradePlan, levelWithBlueprints, nodeBlocker, finalNodeBlocker, modBlocker, spendWrenches, formIndex, tankTotals,
  HERO_ATK, HERO_DEF, EXTERIOR, MODULE_MAX, PLUGINS, moduleStats, moduleExp, moduleFeed, pluginStats, pluginCost, pluginTarget,
  formationResonance, resonanceBonus, pluginTotals,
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

// ---------- exterior modules ----------

test("six exterior modules of 15 levels, in blue, purple, orange and red", () => {
  assert.equal(EXTERIOR.length, 6);
  assert.equal(MODULE_MAX, 15);
  assert.deepEqual(EXTERIOR.map((m) => m.name), ["Tactical Radar", "Hybrid Armor", "Hubcap", "Nitro Booster", "Solar Cell", "Mounted Cannon"]);
  for (const m of EXTERIOR) {
    assert.deepEqual([...new Set(m.levels.map((l) => l.color))], ["blue", "purple", "orange", "red"], m.name);
    assert.equal(m.levels[14].power, 1950000, m.name);
  }
});

test("a module's EXP toward the next level adds bonuses per percent and at 25/50/75%", () => {
  // Tactical Radar Lv 8 at 50%: 225,000 + 1,200 × 50 + 6,000 (25%) + 6,000 (50%) power;
  // siege DEF 20 + 0.2 × 50, troop DEF 20 + 0.1 × 50, troop HP 1.5 + 0.2 + 0.2.
  const st = moduleStats(0, { level: 8, pct: 50 });
  assert.equal(st.color, "orange");
  assert.equal(st.power, 297000);
  assert.deepEqual(st.effects.map((e) => e.value), [30, 25, 1.9]);
  // Below Lv 8 the percent doesn't count (modules merge instead).
  assert.equal(moduleStats(0, { level: 5, pct: 50 }).power, EXTERIOR[0].levels[4].power);
  assert.equal(moduleStats(0, { level: 0, pct: 0 }), null);
});

test("module EXP to a target subtracts the EXP already in", () => {
  const pools = EXTERIOR[0].levels.slice(7, 14).reduce((s, l) => s + l.exp, 0);
  assert.equal(moduleExp(0, { level: 8, pct: 0 }, 15), pools);
  assert.equal(moduleExp(0, { level: 8, pct: 50 }, 15), pools - Math.ceil(0.5 * EXTERIOR[0].levels[7].exp));
  assert.equal(moduleExp(0, { level: 15, pct: 0 }, 15), 0);
  // Lv 1 to 2 takes 10 EXP: two Lv 1 modules of 5 EXP each.
  assert.equal(moduleExp(0, { level: 1, pct: 0 }, 2), 10);
  assert.deepEqual(moduleFeed(0, { level: 1, pct: 0 }, 2), [{ level: 1, count: 2 }]);
});

// ---------- tactical plugins ----------

test("plugins: four kinds in four grades; green has no stars, orange has ten", () => {
  assert.deepEqual(PLUGINS.kinds.map((k) => `${k.name} ${k.stat}`), ["EM Shield ATK", "Fire Amplifier ATK", "Electro Pulse DEF", "Capacitor Armor DEF"]);
  assert.deepEqual(PLUGINS.grades.map((g) => [g.color, g.maxStars]), [["green", 0], ["blue", 5], ["purple", 5], ["orange", 10]]);
  assert.deepEqual(PLUGINS.factions.map((f) => f.name), ["Blood Rose", "Wings of Dawn", "Guard of Order"]);
  assert.equal(PLUGINS.formations, 4);
});

test("plugin stats follow stars × 8 + step; only orange gives troop bonuses", () => {
  const green = pluginStats(0, { grade: 2, stars: 0, step: 0 });
  assert.equal(green.power, 54000);
  assert.equal(green.hero, 180);
  assert.equal(green.troop, null);
  const top = pluginStats(1, { grade: 5, stars: 10, step: 0 });
  assert.equal(top.power, 1654000);
  assert.equal(top.hero, 3612);
  assert.equal(top.stat, "ATK");
  assert.deepEqual(top.troop, { label: "Troop ATK", unit: "%", value: 90 });
  const g = PLUGINS.grades[3].plugins[0];
  assert.equal(pluginStats(0, { grade: 5, stars: 3, step: 2 }).power, g.power[3 * 8 + 2]);
});

test("plugin costs add the steps from the plugin's place to the target", () => {
  const blue = PLUGINS.grades[1];
  const all = blue.costs.slice(0, 40).reduce((s, c) => s + c[0], 0);
  assert.equal(pluginCost({ grade: 3, stars: 0, step: 0, target: null }).exp, all);
  assert.equal(pluginCost({ grade: 3, stars: 5, step: 0, target: null }).exp, 0);
  const one = pluginCost({ grade: 3, stars: 0, step: 0 }, 1);
  assert.equal(one.exp, blue.costs.slice(0, 8).reduce((s, c) => s + c[0], 0));
  assert.equal(one.dupes, blue.costs.slice(0, 8).reduce((s, c) => s + c[1], 0));
  // A step started counts toward the next star at least.
  assert.equal(pluginTarget({ grade: 5, stars: 2, step: 3, target: 1 }), 3);
});

test("resonance needs four orange plugins and follows the lowest star count", () => {
  const f = { faction: 0, slots: [4, 6, 4, 10].map((stars) => ({ grade: 5, stars, step: 0, target: null })) };
  assert.equal(formationResonance(f), 4);
  assert.equal(resonanceBonus(4), 100);
  assert.equal(resonanceBonus(10), 400);
  f.slots[2] = { grade: 4, stars: 5, step: 0, target: null };
  assert.equal(formationResonance(f), null);
  assert.equal(resonanceBonus(null), 0);
});

test("modules and plugins add to the tank's power, and resonance to every hero", () => {
  const t = emptyTank();
  const base = tankTotals(t);
  t.exterior[0] = { level: 8, pct: 50, target: null };
  t.plugins[0].slots = PLUGINS.kinds.map(() => ({ grade: 5, stars: 4, step: 0, target: null }));
  const tot = tankTotals(t);
  const plug = pluginTotals(t);
  assert.equal(tot.exteriorPower, 297000);
  assert.equal(tot.pluginPower, plug.power);
  assert.equal(tot.power, base.power + 297000 + plug.power);
  assert.equal(tot.hero[HERO_ATK], base.hero[HERO_ATK] + 100);
  assert.equal(tot.hero[HERO_DEF], base.hero[HERO_DEF] + 100);
  assert.ok(tot.effects.some((e) => e.label === "Troop DEF in Siege Assaults" && e.value === 30));
  assert.equal(plug.formations[0].hero.ATK, 2 * pluginStats(0, t.plugins[0].slots[0]).hero);
});

test("saved modules and plugins are checked; older saves get empty ones", () => {
  const old = loadTank({ level: 10 });
  assert.deepEqual(old.exterior, emptyTank().exterior);
  assert.deepEqual(old.plugins, emptyTank().plugins);
  const t = loadTank({
    exterior: [{ level: 99, pct: 150, target: 3 }],
    plugins: [{ faction: 7, slots: [{ grade: 5, stars: 40, step: 5 }, { grade: 9 }, "x", { grade: 3, stars: 2, step: 12, target: 1 }] }],
  });
  assert.deepEqual(t.exterior[0], { level: 15, pct: 99, target: 3 });
  assert.equal(t.plugins[0].faction, 2);
  assert.deepEqual(t.plugins[0].slots, [{ grade: 5, stars: 10, step: 0, target: null }, null, null, { grade: 3, stars: 2, step: 7, target: 1 }]);
});

test("every module, plugin and faction picture is a WebP file in assets/", async () => {
  const { readFileSync } = await import("node:fs");
  const files = [
    ...EXTERIOR.flatMap((m) => Object.values(m.images)),
    ...PLUGINS.grades.flatMap((g) => g.plugins.map((p) => p.image)),
    ...PLUGINS.factions.map((f) => f.image),
  ];
  assert.equal(new Set(files).size, 24 + 16 + 3);
  for (const f of files) {
    const buf = readFileSync(new URL(`../${f}`, import.meta.url));
    assert.equal(buf.toString("ascii", 8, 12), "WEBP", f);
  }
});
