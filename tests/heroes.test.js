import { test } from "node:test";
import assert from "node:assert/strict";
import {
  HERO_DATA, EQUIPMENT, HEROES, HERO_BY_ID, FACTIONS, MAX_LEVEL, COUNTERS, counteredBy, skillCap, starsForSkill, starLabel,
  cleanProgress, maxProgress, heroStats, heroPower, heroCost, hqForLevel, itemFor, pieceCap, pieceMaxCap, cleanPiece,
  pieceStats, pieceCost, maxPiece, promoteBlocker, forgeBlocker, gearTotals, pieceLimits, emptyRoster, ensureEntry, loadRoster,
  suggestFormations, idealLineups, lineupNotes, lineupFaction, rosterTotals, bookColor, outfitTotals, heroNow,
  BAG_MAX, inventory, inventoryTotals, addSpare, setInventoryPiece, removeSpare, wearPiece, gearPlan, applyGearPlan,
  explainFormations, FACTION_SCORE,
} from "../src/heroes.js";

const total = (list) => list.reduce((a, b) => a + b, 0);

test("hero data: 36 heroes in three factions, each matched to a troop type", () => {
  assert.equal(HEROES.length, 36);
  assert.deepEqual(
    Object.fromEntries(Object.entries(FACTIONS).map(([k, f]) => [k, f.troop])),
    { "blood-rose": "Assaulter", "wings-of-dawn": "Shooter", "guard-of-order": "Rider" },
  );
  assert.equal(MAX_LEVEL, 175);
  assert.equal(HERO_DATA.exp.length, 175);
  for (const h of HEROES) {
    assert.equal(h.skills.length, 3, h.id);
    assert.ok([1, 2, 3].includes(h.quality), h.id);
    assert.ok(["attack", "defense", "support"].includes(h.role), h.id);
  }
  // Mia, the tank's Expert Modifier hero, is a Guard of Order (Rider) defense hero.
  assert.equal(HERO_BY_ID.mia.faction, "guard-of-order");
  assert.equal(HERO_BY_ID.mia.skills[2].name, "Expert Modifier");
});

test("upgrade cost tables: medals, awakening, skill books, weapon shards", () => {
  const C = HERO_DATA.costs;
  assert.equal(total(C.medals), 975); // 0★ to 5★
  assert.equal(total(C.awaken), 500); // awakening, then 5 awakened stars
  assert.equal(total(C.weaponShards), 590); // weapon Lv 0 to 25
  assert.equal(C.books.length, 54); // skill Lv 1 to 55
  assert.equal(total(C.books.slice(0, 29)), 9900); // skill Lv 1 to 30
});

test("stars, skill caps and labels", () => {
  assert.deepEqual([0, 4, 5, 10, 20, 24, 25, 26, 27, 51].map(skillCap), [1, 1, 5, 10, 20, 20, 30, 30, 31, 55]);
  assert.deepEqual([1, 2, 5, 6, 20, 21, 30, 31, 55].map(starsForSkill), [0, 5, 5, 10, 20, 25, 25, 27, 51]);
  for (let lv = 1; lv <= 55; lv++) assert.ok(skillCap(starsForSkill(lv)) >= lv, `skill ${lv}`);
  assert.equal(starLabel(0), "0★");
  assert.equal(starLabel(7), "1★ (2/5)");
  assert.equal(starLabel(25), "5★");
  assert.equal(starLabel(26), "5★ · awakened 0★");
  assert.equal(starLabel(51), "5★ · awakened 5★");
  assert.equal(hqForLevel(1), 1);
  assert.equal(hqForLevel(175), 35);
});

test("stats: level and star tables times the hero's ATK/DEF factors, plus the weapon", () => {
  const alma = HERO_BY_ID.alma; // orange, ATK ×0.7, DEF ×1.3, has a weapon
  const start = heroStats(alma, { lv: 1, st: 0, sk: [1, 1, 1], wp: 0 });
  assert.deepEqual(start, { atk: Math.round(262 * 0.7), def: Math.round(262 * 1.3), troops: 3 });
  const L = HERO_DATA.levelStats;
  const S = HERO_DATA.starStats;
  const top = heroStats(alma, { lv: 175, st: 25, sk: [30, 30, 30], wp: 25 });
  assert.equal(top.atk, Math.round(L.atk[0][174] * 0.7 + S.atk[0][25] + alma.weapon.stats[25][0]));
  assert.equal(top.troops, L.troops[0][174] + S.troops[0][25]);
  // Equipment ATK/DEF is added on top.
  assert.equal(heroStats(alma, { lv: 1, st: 0, sk: [1, 1, 1], wp: 0 }, { atk: 100, def: 50 }).atk, start.atk + 100);
});

test("power: level, stars, skills (after unlocking), talent, weapon and equipment", () => {
  const mia = HERO_BY_ID.mia;
  const p1 = heroPower(mia, { lv: 1, st: 0, sk: [1, 1, 1], wp: 0 });
  assert.equal(p1.level, (262 + 262) * 25 + 3 * 250);
  assert.equal(p1.stars, 0);
  assert.equal(p1.skills, HERO_DATA.power.skillCurves[mia.skills[0].curve][0][1][0]); // only the first skill is unlocked
  const p50 = heroPower(mia, { lv: 50, st: 20, sk: [20, 20, 20], wp: 0 }, 1234.4);
  assert.ok(p50.skills > p1.skills);
  assert.equal(p50.equipment, 1234);
  // At 4★ (star step 20, the 21st) each skill reads its curve for that step at
  // Lv 20, and the exclusive talent (from Lv 50 and 4★) adds its own power.
  const curveAt = (list, step) => list.filter(([from]) => step >= from).at(-1)[1];
  const curves = HERO_DATA.power.skillCurves;
  const skillsAt4 = mia.skills.reduce((s, sk) => s + curveAt(curves[sk.curve], 21)[19], 0);
  assert.equal(p50.skills, skillsAt4 + mia.passive.power[0][1]);
  const below = heroPower(mia, { lv: 49, st: 20, sk: [20, 20, 20], wp: 0 });
  assert.equal(below.skills, skillsAt4); // Lv 49: no talent yet
  assert.equal(p50.total, p50.level + p50.stars + p50.skills + p50.weapon + p50.equipment);
});

test("costs between two states", () => {
  const mia = HERO_BY_ID.mia;
  const a = { lv: 1, st: 0, sk: [1, 1, 1], wp: 0 };
  const b = maxProgress(mia);
  const c = heroCost(mia, a, b);
  assert.equal(c.exp, total(HERO_DATA.exp.slice(1)));
  assert.equal(c.medals, 975);
  assert.equal(c.awaken, 0); // Mia has no awakening
  assert.equal(c.books, 3 * 9900);
  assert.equal(c.weaponShards, 0); // nor an exclusive weapon
  assert.equal(c.hq, 35);
  assert.equal(heroCost(mia, a, a, { recruited: false }).medals, 10);
  const evelyn = HERO_BY_ID.evelyn; // awakens, skills to 55, has a weapon
  const e = heroCost(evelyn, a, maxProgress(evelyn));
  assert.equal(e.awaken, 500);
  assert.equal(e.books, 3 * total(HERO_DATA.costs.books));
  assert.equal(e.weaponShards, 590);
  assert.equal(bookColor(mia), "Orange");
  assert.equal(bookColor(HERO_BY_ID.ava), "Purple");
  assert.equal(bookColor(HERO_BY_ID.athena), "Blue");
});

test("progress is clamped to what the stars allow", () => {
  const mia = HERO_BY_ID.mia;
  assert.deepEqual(cleanProgress(mia, { lv: 999, st: 40, sk: [99, 0, 7], wp: 9 }), { lv: 175, st: 25, sk: [30, 1, 7], wp: 0 });
  assert.deepEqual(cleanProgress(mia, { lv: 10, st: 6, sk: [20, 20, 20] }), { lv: 10, st: 6, sk: [5, 5, 5], wp: 0 });
  const alma = HERO_BY_ID.alma;
  assert.equal(cleanProgress(alma, { st: 9, wp: 5 }).wp, 0); // weapon needs 2★
  assert.equal(cleanProgress(alma, { st: 10, wp: 5 }).wp, 5);
});

test("equipment: caps, stats, promotion and forging", () => {
  assert.equal(itemFor(1, 5).name, "D5-Submachine Gun");
  assert.equal(pieceCap({ q: 3, lv: 0, pr: 0, my: 0 }), 20);
  assert.equal(pieceCap({ q: 4, lv: 0, pr: 0, my: 0 }), 30);
  assert.equal(pieceCap({ q: 5, lv: 0, pr: 0, my: 0 }), 50);
  assert.equal(pieceCap({ q: 5, lv: 0, pr: 30, my: 0 }), 75);
  assert.equal(pieceCap({ q: 5, lv: 0, pr: 30, my: 6 }), 100);
  assert.equal(pieceMaxCap(5), 100);
  assert.equal(pieceCap({ q: 2, lv: 0, pr: 0, my: 0 }), 0); // green can't be enhanced
  assert.deepEqual(cleanPiece(1, { q: 5, lv: 80, pr: 6, my: 0 }), { q: 5, lv: 55, pr: 6, my: 0 });
  // A forged piece had the level and promotion each step needed.
  assert.deepEqual(cleanPiece(1, { q: 5, lv: 0, pr: 0, my: 4 }), { q: 5, lv: 50, pr: 12, my: 4 });
  assert.deepEqual(cleanPiece(1, { q: 5, lv: 3, pr: 2, my: 0 }), { q: 5, lv: 20, pr: 2, my: 0 });
  assert.deepEqual(pieceLimits({ q: 5, lv: 19, pr: 0, my: 0 }), { lvMin: 0, lvMax: 50, prMin: 0, prMax: 0, myMin: 0, myMax: 0 });
  assert.deepEqual(pieceLimits({ q: 5, lv: 50, pr: 12, my: 0 }), { lvMin: 20, lvMax: 60, prMin: 0, prMax: 30, myMin: 0, myMax: 4 });
  assert.deepEqual(pieceLimits({ q: 5, lv: 60, pr: 18, my: 6 }), { lvMin: 60, lvMax: 90, prMin: 18, prMax: 30, myMin: 0, myMax: 6 });
  assert.deepEqual(cleanPiece(1, { q: 4, lv: 80, pr: 6, my: 3 }), { q: 4, lv: 30, pr: 0, my: 0 });

  const gun = pieceStats(1, { q: 5, lv: 0, pr: 0, my: 0 });
  assert.equal(gun.atk, 1698);
  assert.deepEqual(gun.effects.map((e) => [e.name, e.pct, e.value]), [["Hero ATK", false, 1698], ["Hero ATK", true, 2]]);
  // MAX forge triples the base stats (+200%); promotion adds its own ATK and troop damage.
  const red = pieceStats(1, { q: 5, lv: 0, pr: 0, my: 6 });
  assert.equal(red.atk, 1698 * 3);
  const promoted = pieceStats(1, { q: 5, lv: 0, pr: 1, my: 0 });
  assert.equal(promoted.atk, 1698 + EQUIPMENT.promote.stats[1].values[0][0]);
  assert.ok(promoted.effects.some((e) => e.name === "Troop DMG" && e.pct));

  assert.equal(promoteBlocker({ q: 5, lv: 19, pr: 0, my: 0 }), "Enhance to Lv 20 first");
  assert.equal(promoteBlocker({ q: 5, lv: 20, pr: 0, my: 0 }), null);
  assert.equal(forgeBlocker({ q: 5, lv: 20, pr: 5, my: 0 }), "Needs Lv 20 and 1★ promotion");
  assert.equal(forgeBlocker({ q: 5, lv: 20, pr: 6, my: 0 }), null);
  assert.equal(forgeBlocker({ q: 4, lv: 30, pr: 0, my: 0 }), "Only orange pieces can be forged");

  const full = pieceCost({ q: 5, lv: 0, pr: 0, my: 0 }, maxPiece({ q: 5, lv: 0, pr: 0, my: 0 }));
  assert.equal(full.alloy, total(EQUIPMENT.enhance[5].alloy));
  assert.equal(full.cores, total(EQUIPMENT.promote.steps.map((s) => s.cores)));
  assert.equal(full.spares, 10);
  assert.equal(full.stones, 980);
  assert.equal(full.pulse, 50);

  const g = gearTotals([{ q: 5, lv: 0, pr: 0, my: 0 }, { q: 0, lv: 0, pr: 0, my: 0 }, { q: 3, lv: 0, pr: 0, my: 0 }, { q: 0, lv: 0, pr: 0, my: 0 }]);
  assert.equal(g.atk, 1698);
  assert.equal(g.def, 482);
});

test("formations: one faction where possible, defense heroes in front", () => {
  const roster = emptyRoster();
  const own = (id, lv = 50, st = 20) => {
    const e = ensureEntry(roster, id);
    e.owned = true;
    e.now = cleanProgress(HERO_BY_ID[id], { lv, st, sk: [10, 10, 10] });
  };
  // Six Blood Rose heroes, two of them defense (Bella, Katrina), and two strong others.
  ["bella", "katrina", "licia", "yu_chan", "selena", "sophia"].forEach((id) => own(id));
  own("mia", 60, 25);
  own("laura", 60, 25);
  const [first, second] = suggestFormations(roster);
  assert.equal(first.length, 5);
  assert.ok(first.every((id) => HERO_BY_ID[id].faction === "blood-rose"));
  assert.ok(first.slice(0, 2).every((id) => HERO_BY_ID[id].role === "defense"));
  assert.equal(lineupFaction(first).count["blood-rose"], 5);
  assert.ok(lineupNotes(roster, first).some((n) => n.kind === "good"));
  // The leftovers make the second formation; nobody is used twice.
  assert.equal(new Set([...first, ...second].filter(Boolean)).size, first.length + second.filter(Boolean).length);
  assert.equal(second.filter(Boolean).length, 3);
  const swapped = [first[2], first[1], first[0], first[3], first[4]];
  assert.ok(lineupNotes(roster, swapped).some((n) => n.kind === "warn" && /front row/.test(n.text)));
  assert.equal(COUNTERS["wings-of-dawn"], "blood-rose");
  assert.equal(counteredBy("blood-rose"), "wings-of-dawn");
});

test("reference lineups: per faction, two defense heroes in front", () => {
  const lineups = idealLineups();
  assert.deepEqual(lineups.map((l) => l.faction), ["blood-rose", "wings-of-dawn", "guard-of-order"]);
  for (const l of lineups) {
    assert.equal(new Set(l.ids).size, 5);
    assert.ok(l.ids.every((id) => HERO_BY_ID[id].faction === l.faction));
    assert.ok(l.ids.slice(0, 2).every((id) => HERO_BY_ID[id].role === "defense"), l.faction);
    assert.ok(l.ids.slice(2).every((id) => HERO_BY_ID[id].role !== "defense"), l.faction);
  }
});

test("saved rosters are cleaned on load", () => {
  const loaded = loadRoster({
    heroes: {
      mia: { owned: true, now: { lv: 40, st: 12, sk: [9, 9, 9], wp: 0 }, goal: { lv: 30, st: 25, sk: [30, 2, 30] }, gear: [{ q: 5, lv: 200 }, { q: 9 }] },
      ghost: { owned: true },
      laura: { owned: false },
    },
    formations: [["mia", "mia", "laura", "ghost", null]],
  });
  assert.deepEqual(Object.keys(loaded.heroes).sort(), ["laura", "mia"]);
  const mia = loaded.heroes.mia;
  assert.deepEqual(mia.now, { lv: 40, st: 12, sk: [9, 9, 9], wp: 0 });
  assert.deepEqual(mia.goal, { lv: 40, st: 25, sk: [30, 9, 30], wp: 0 }); // never below now
  assert.deepEqual(mia.gear[0], { q: 5, lv: 50, pr: 0, my: 0 });
  assert.deepEqual(mia.gear[1], { q: 0, lv: 0, pr: 0, my: 0 });
  assert.deepEqual(loaded.formations[0], ["mia", null, null, null, null]); // no repeats, unowned or unknown heroes
  assert.equal(loaded.formations.length, 3);
  const t = rosterTotals(loaded);
  assert.equal(t.owned, 1);
  assert.ok(t.cost.medals > 0 && t.cost.books.Orange > 0);
  assert.ok(t.gear.alloy > 0);
  assert.deepEqual(loadRoster(null), emptyRoster());
});

test("every hero portrait and equipment icon is a WebP file in assets/", async () => {
  const { readFileSync } = await import("node:fs");
  const isWebp = (path) => {
    const buf = readFileSync(new URL(`../${path}`, import.meta.url));
    return buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP";
  };
  for (const h of HEROES) {
    assert.equal(h.image, `assets/heroes/${h.id}.webp`);
    assert.ok(isWebp(h.image) && isWebp(h.thumb), h.id);
  }
  for (const item of EQUIPMENT.items) {
    assert.ok(isWebp(item.image), item.name);
    if (item.quality === 5) assert.ok(isWebp(item.redImage), item.name);
  }
});

// ---------- outfits ----------

test("24 outfits across 14 heroes; each adds hero ATK of its power ÷ 25", () => {
  const all = HEROES.flatMap((h) => h.outfits);
  assert.equal(all.length, 24);
  assert.equal(HEROES.filter((h) => h.outfits.length).length, 14);
  for (const o of all) assert.equal(o.atk * 25, o.power, o.name);
  assert.deepEqual(HERO_BY_ID.katrina.outfits.map((o) => [o.name, o.atk, o.power]), [["Electro Diva", 300, 7500]]);
  assert.equal(HERO_BY_ID.laura.outfits.find((o) => o.name === "Rebel").atk, 1000);
});

test("owned outfits add to a hero's ATK and power", () => {
  const laura = HERO_BY_ID.laura;
  const p = cleanProgress(laura, { lv: 50, st: 10 });
  const owned = [laura.outfits[0].id, laura.outfits[1].id];
  const t = outfitTotals(laura, owned);
  assert.deepEqual(t, { atk: 1500, power: 37500, count: 2 });
  assert.equal(heroStats(laura, p, undefined, t.atk).atk, heroStats(laura, p).atk + 1500);
  const pw = heroPower(laura, p, 0, t.power);
  assert.equal(pw.outfits, 37500);
  assert.equal(pw.total, heroPower(laura, p).total + 37500);
  const r = emptyRoster();
  const e = ensureEntry(r, "laura");
  e.owned = true;
  e.now = p;
  e.outfits = owned;
  assert.equal(heroNow(r, "laura").power.total, pw.total);
  assert.equal(heroNow(r, "laura").stats.atk, heroStats(laura, p).atk + 1500);
});

test("saved outfits keep only the hero's own; older saves have none", () => {
  const katrina = HERO_BY_ID.katrina.outfits[0].id;
  const r = loadRoster({ heroes: { katrina: { owned: true, outfits: [katrina, 999, katrina] }, mia: { owned: true } } });
  assert.deepEqual(r.heroes.katrina.outfits, [katrina]);
  assert.deepEqual(r.heroes.mia.outfits, []);
});

test("every outfit picture is a WebP file in assets/", async () => {
  const { readFileSync } = await import("node:fs");
  for (const o of HEROES.flatMap((h) => h.outfits)) {
    assert.equal(o.image, `assets/outfits/${o.id}.webp`);
    const buf = readFileSync(new URL(`../${o.image}`, import.meta.url));
    assert.equal(buf.toString("ascii", 8, 12), "WEBP", o.name);
  }
});

// ---------- equipment inventory and plan ----------

const ownHero = (r, id, lv = 60, st = 20) => {
  const e = ensureEntry(r, id);
  e.owned = true;
  e.now = cleanProgress(HERO_BY_ID[id], { lv, st, sk: [10, 10, 10] });
  return e;
};
const pieceKey = (x) => `${x.slot}:${x.piece.q}/${x.piece.lv}/${x.piece.pr}/${x.piece.my}`;
const pieceBag = (r) => inventory(r).map(pieceKey).sort();

test("inventory: worn pieces of owned heroes plus spares, each with its stats", () => {
  const r = emptyRoster();
  ownHero(r, "mia").gear[0] = { q: 5, lv: 50, pr: 12, my: 3 };
  ensureEntry(r, "bella").gear[2] = { q: 4, lv: 30, pr: 0, my: 0 }; // not owned: not listed
  const key = addSpare(r, 3, { q: 5, lv: 40, pr: 6, my: 1 });
  assert.equal(key, "b-1");
  assert.equal(addSpare(r, 2, { q: 0 }), null, "an empty piece isn't added");
  const all = inventory(r);
  assert.deepEqual(all.map((x) => [x.key, x.wearer]), [["h-mia-1", "mia"], ["b-1", null]]);
  assert.deepEqual(all[0].stats, pieceStats(1, { q: 5, lv: 50, pr: 12, my: 3 }));
  assert.ok(all[0].stats.atk > 0 && all[1].stats.def > 0);
  assert.deepEqual(inventoryTotals(r), { count: 2, worn: 1, spare: 1, power: all[0].stats.power + all[1].stats.power });
  // Editing goes to wherever the piece is; a spare set to nothing is removed.
  setInventoryPiece(r, "h-mia-1", { lv: 55 });
  assert.equal(r.heroes.mia.gear[0].lv, 55);
  setInventoryPiece(r, "b-1", { lv: 999 });
  assert.equal(r.bag[0].lv, 55, "capped at 50, +5 for its one promotion star");
  setInventoryPiece(r, "b-1", { q: 0 });
  assert.equal(r.bag.length, 0);
  addSpare(r, 4, { q: 3, lv: 5 });
  removeSpare(r, inventory(r).find((x) => !x.wearer).key);
  assert.equal(r.bag.length, 0);
  removeSpare(r, "h-mia-1"); // worn pieces aren't removed this way
  assert.equal(r.heroes.mia.gear[0].q, 5);
  // The bag has a limit for pieces added by hand.
  for (let i = 0; i < BAG_MAX; i++) addSpare(r, 1, { q: 2 });
  assert.equal(r.bag.length, BAG_MAX);
  assert.equal(addSpare(r, 1, { q: 2 }), null);
});

test("inventory: moving pieces between heroes and the bag", () => {
  const r = emptyRoster();
  ownHero(r, "mia").gear[0] = { q: 5, lv: 50, pr: 0, my: 0 };
  ownHero(r, "laura").gear[0] = { q: 3, lv: 20, pr: 0, my: 0 };
  ensureEntry(r, "bella");
  const before = pieceBag(r);
  // Mia's gun to Laura: Laura's own gun goes to the bag.
  assert.equal(wearPiece(r, "h-mia-1", "laura"), "h-laura-1");
  assert.equal(r.heroes.laura.gear[0].q, 5);
  assert.equal(r.heroes.mia.gear[0].q, 0);
  assert.deepEqual(r.bag.map((p) => [p.slot, p.q]), [[1, 3]]);
  // From the bag back onto Mia, then Laura's gun into the bag.
  assert.equal(wearPiece(r, `b-${r.bag[0].id}`, "mia"), "h-mia-1");
  assert.equal(r.bag.length, 0);
  const k = wearPiece(r, "h-laura-1", null);
  assert.match(k, /^b-\d+$/);
  assert.equal(r.heroes.laura.gear[0].q, 0);
  assert.equal(wearPiece(r, k, "bella"), k, "only owned heroes wear pieces");
  assert.deepEqual(pieceBag(r), before, "nothing lost or copied");
});

test("equipment plan: the best pieces to formation 1, guns to attackers, armor to defenders", () => {
  const r = emptyRoster();
  ["bella", "katrina", "licia", "yu_chan", "selena", "sophia"].forEach((id) => ownHero(r, id));
  ownHero(r, "mia");
  r.heroes.mia.gear[0] = { q: 5, lv: 50, pr: 12, my: 3 }; // best gun, on a hero in formation 2
  r.heroes.bella.gear[2] = { q: 4, lv: 30, pr: 0, my: 0 };
  r.heroes.sophia.gear[3] = { q: 4, lv: 10, pr: 0, my: 0 }; // boots on someone outside the formations
  addSpare(r, 3, { q: 5, lv: 40, pr: 6, my: 1 }); // the best armor
  addSpare(r, 1, { q: 4, lv: 20 });
  r.formations = [["bella", "katrina", "licia", "yu_chan", "selena"], ["mia", null, null, null, null], [null, null, null, null, null]];
  const before = pieceBag(r);
  const plan = gearPlan(r);
  const slot = (f, id, s) => plan.formations[f].heroes.find((h) => h.id === id).slots[s - 1];
  const role = (id) => HERO_BY_ID[id].role;
  // The orange gun leaves formation 2 for an attack hero in formation 1.
  const gun = plan.formations[0].heroes.find((h) => h.slots[0]?.piece.q === 5);
  assert.equal(role(gun.id), "attack");
  assert.equal(gun.slots[0].move, "hero");
  assert.equal(gun.slots[0].from, "mia");
  assert.equal(slot(1, "mia", 1), null);
  assert.equal(plan.formations[1].heroes[0].away[0], gun.id, "Mia's gun is shown going to its new wearer");
  assert.deepEqual(plan.formations[0].heroes.find((h) => h.id === "bella").away, [null, null, slot(0, "bella", 3).move === "keep" ? null : "katrina", null]);
  // The second gun (purple, a spare) also goes to an attack hero.
  const gun2 = plan.formations[0].heroes.find((h) => h.slots[0]?.piece.q === 4);
  assert.equal(role(gun2.id), "attack");
  assert.equal(gun2.slots[0].move, "bag");
  // Armor: orange and purple both to the two defense heroes.
  const armor = plan.formations[0].heroes.filter((h) => h.slots[2]).map((h) => h.id).sort();
  assert.deepEqual(armor, ["bella", "katrina"]);
  // Boots come off Sophia (outside the formations) for a defense hero.
  const boots = plan.formations[0].heroes.find((h) => h.slots[3]);
  assert.equal(role(boots.id), "defense");
  assert.equal(boots.slots[3].from, "sophia");
  // Formation power: the same pieces, moved; formation 1 gains what formation 2 loses and more.
  assert.ok(plan.formations[0].after > plan.formations[0].before);
  assert.ok(plan.formations[1].after < plan.formations[1].before);
  // Gun to Licia's side, spare gun, two armor moves, boots, and Mia's gun taken off.
  assert.equal(plan.changes, 6);
  assert.deepEqual(plan.off, []);
  // Each hero's numbers after the plan match its new gear.
  for (const h of plan.formations[0].heroes) {
    const gear = gearTotals(h.slots.map((x) => x?.piece ?? { q: 0, lv: 0, pr: 0, my: 0 }));
    assert.equal(h.after.atk, heroStats(HERO_BY_ID[h.id], r.heroes[h.id].now, gear).atk);
  }
  applyGearPlan(r, plan);
  assert.deepEqual(pieceBag(r), before, "applying moves pieces, never adds or drops one");
  assert.equal(r.heroes.mia.gear[0].q, 0);
  assert.equal(r.heroes.sophia.gear[3].q, 0);
  assert.equal(r.bag.length, 0);
  assert.equal(gearPlan(r).changes, 0, "a plan applied twice changes nothing");
});

test("equipment plan: equal pieces stay put; pieces nobody needs go to the bag", () => {
  const r = emptyRoster();
  ["bella", "katrina", "licia"].forEach((id) => ownHero(r, id));
  r.heroes.katrina.gear[2] = { q: 4, lv: 30, pr: 0, my: 0 };
  addSpare(r, 3, { q: 4, lv: 30 }); // the same armor as Katrina's
  r.formations = [["bella", "katrina", "licia", null, null], [null, null, null, null, null], [null, null, null, null, null]];
  let plan = gearPlan(r);
  const armor = (id) => plan.formations[0].heroes.find((h) => h.id === id).slots[2];
  assert.equal(armor("katrina").move, "keep");
  assert.equal(armor("bella").move, "bag");
  assert.equal(armor("licia"), null);
  assert.equal(plan.changes, 1);
  // Licia holds a purple helmet; two orange spares come in, so Licia's goes to the bag.
  r.heroes.licia.gear[1] = { q: 4, lv: 30, pr: 0, my: 0 };
  r.formations[0] = ["licia", null, null, null, null];
  addSpare(r, 2, { q: 5, lv: 10 });
  plan = gearPlan(r);
  assert.equal(plan.formations[0].heroes[0].slots[1].piece.q, 5);
  assert.deepEqual(plan.off.map((x) => [x.from, x.slot, x.piece.q]), [["licia", 2, 4]]);
  applyGearPlan(r, plan);
  assert.ok(r.bag.some((p) => p.slot === 2 && p.q === 4));
  assert.equal(new Set(r.bag.map((p) => p.id)).size, r.bag.length, "bag ids stay unique");
});

test("formation suggestions rank heroes without their movable equipment", () => {
  const r = emptyRoster();
  ["bella", "katrina", "licia", "yu_chan", "selena"].forEach((id) => ownHero(r, id, 60, 20));
  ownHero(r, "sophia", 10, 0);
  // Heavy gear on the weak hero doesn't put it in the formation.
  r.heroes.sophia.gear = [1, 2, 3, 4].map(() => ({ q: 5, lv: 50, pr: 30, my: 6 }));
  const [first] = suggestFormations(r);
  assert.ok(!first.includes("sophia"));
  assert.equal(r.withGear, false, "off by default");
});

test("with equipment counted, a well-equipped hero can win a place", () => {
  const r = emptyRoster();
  ["bella", "katrina", "licia", "yu_chan", "selena"].forEach((id) => ownHero(r, id, 60, 20));
  ownHero(r, "sophia", 10, 0);
  r.heroes.sophia.gear = [1, 2, 3, 4].map(() => ({ q: 5, lv: 50, pr: 30, my: 6 }));
  r.withGear = true;
  const [first] = suggestFormations(r);
  // Sophia (attack) now outranks Selena, the weakest Blood Rose attacker, and leads the back row.
  assert.deepEqual(first, ["bella", "katrina", "sophia", "licia", "yu_chan"]);
  r.formations = [first, Array(5).fill(null), Array(5).fill(null)];
  const ex = explainFormations(r);
  assert.equal(ex.withGear, true);
  const sophia = ex.formations[0].heroes[2];
  const gear = gearTotals(r.heroes.sophia.gear).power;
  assert.equal(sophia.gear, gear);
  assert.equal(sophia.power, heroNow(r, "sophia").power.total, "ranked by hero + equipment, as worn");
  assert.deepEqual([sophia.rank, sophia.of], [1, 4]);
  assert.deepEqual(ex.bench.map((b) => [b.id, b.reason, b.gear]), [["selena", "outranked", 0]]);
  // Off again: the same lineup is now a hand-made one, and Sophia's power drops to her own.
  r.withGear = false;
  const off = explainFormations(r);
  assert.equal(off.formations[0].matches, false);
  assert.equal(off.formations[0].heroes[2].gear, 0);
  assert.equal(off.formations[0].heroes[2].power, heroNow(r, "sophia").power.total - gear);
});

test("saved bags are cleaned on load", () => {
  const r = loadRoster({
    heroes: {},
    bag: [
      { id: 3, slot: 1, q: 5, lv: 500, pr: 0, my: 0 },
      { id: 3, slot: 2, q: 4, lv: 5 },
      { slot: 9, q: 4 },
      { id: 7, slot: 3, q: 0 },
      { slot: 4, q: 3, lv: 1 },
      "junk",
    ],
  });
  assert.deepEqual(r.bag.map((p) => [p.slot, p.q, p.lv]), [[1, 5, 50], [2, 4, 5], [4, 3, 1]]);
  assert.equal(new Set(r.bag.map((p) => p.id)).size, 3);
  assert.equal(r.bag[0].id, 3);
  assert.deepEqual(loadRoster({ heroes: {} }).bag, []);
  assert.deepEqual(emptyRoster().bag, []);
});

test("the count-equipment setting is saved; older or odd saves leave it off", () => {
  assert.equal(loadRoster({ heroes: {}, withGear: true }).withGear, true);
  assert.equal(loadRoster({ heroes: {} }).withGear, false);
  assert.equal(loadRoster({ heroes: {}, withGear: "yes" }).withGear, false);
  assert.equal(emptyRoster().withGear, false);
});

// ---------- explanations ----------

test("formation explanations: faction scores, each hero's reason and rank, and the bench", () => {
  const r = emptyRoster();
  ["bella", "katrina", "licia", "yu_chan", "selena", "sophia"].forEach((id) => ownHero(r, id, 60, 20));
  ownHero(r, "sophia", 40, 10); // the weakest Blood Rose attacker
  r.formations = suggestFormations(r, 1).concat([Array(5).fill(null), Array(5).fill(null)]);
  let ex = explainFormations(r);
  const [f] = ex.formations;
  assert.equal(f.matches, true);
  assert.equal(f.pick.faction, "blood-rose");
  assert.equal(f.current.faction, "blood-rose");
  assert.equal(f.current.same, 5);
  assert.equal(f.current.score, Math.round(f.current.power * (1 + 5 * FACTION_SCORE)));
  // Options are sorted best first and the pick is the first.
  assert.ok(f.options.every((o, i) => i === 0 || o.score <= f.options[i - 1].score));
  assert.deepEqual(f.heroes.map((h) => h.reason), ["front-defense", "front-defense", "back-attack", "back-attack", "back-attack"]);
  assert.deepEqual(f.heroes.map((h) => h.row), ["front", "front", "back", "back", "back"]);
  // Bella and Katrina are equal: both tied for strongest of the two defense heroes.
  assert.ok(f.heroes.slice(0, 2).every((h) => h.rank === 1 && h.tied && h.of === 2));
  assert.ok(f.heroes.slice(2).every((h) => h.of === 4 && h.rank <= 3));
  assert.deepEqual(f.spare, ["sophia"]);
  // Sophia sits out: three stronger Blood Rose attackers hold the back row.
  assert.deepEqual(ex.bench.map((b) => [b.id, b.reason, b.n, b.stronger]), [["sophia", "outranked", 0, 3]]);
  // Swap a Blood Rose attacker for an outside hero by hand: it reads as off-faction, and the pick differs.
  ownHero(r, "mia", 60, 20);
  r.formations[0][4] = "mia";
  ex = explainFormations(r);
  assert.equal(ex.formations[0].matches, false);
  assert.equal(ex.formations[0].heroes[4].reason, "off-faction");
  assert.equal(ex.formations[0].current.same, 4);
  // Empty formations explain nothing; a hero whose faction leads no formation says so.
  assert.deepEqual(ex.formations[1].heroes, Array(5).fill(null));
  const benched = Object.fromEntries(ex.bench.map((b) => [b.id, b.reason]));
  assert.equal(benched.sophia, "outranked");
});

test("formation explanations: top-ups and fills when a faction runs short", () => {
  const r = emptyRoster();
  ownHero(r, "laura", 60, 25); // Wings of Dawn, defense
  ownHero(r, "alma", 30, 5); // Wings of Dawn, defense
  ownHero(r, "mia", 60, 25); // Guard of Order, defense
  ownHero(r, "sophia", 60, 20); // Blood Rose, attack
  r.formations = suggestFormations(r);
  const [f] = explainFormations(r).formations;
  const by = Object.fromEntries(f.heroes.filter(Boolean).map((h) => [h.id, h.reason]));
  assert.equal(f.current.faction, "wings-of-dawn");
  assert.equal(by.laura, "front-defense");
  assert.equal(by.mia, "top-up");
  assert.equal(by.sophia, "top-up");
  assert.equal(by.alma, "back-defense");
  assert.deepEqual(f.mainLeft, { all: 2, defense: 2, other: 0 });
});

test("equipment plan explanations: hero order per slot and piece ranks", () => {
  const r = emptyRoster();
  ["bella", "katrina", "licia", "yu_chan", "selena"].forEach((id) => ownHero(r, id));
  addSpare(r, 1, { q: 5, lv: 50 });
  addSpare(r, 1, { q: 4, lv: 20 });
  addSpare(r, 1, { q: 3, lv: 5 });
  r.formations = [["bella", "katrina", "licia", "yu_chan", "selena"], Array(5).fill(null), Array(5).fill(null)];
  const plan = gearPlan(r);
  const [guns, , armor] = plan.formations[0].slots;
  assert.equal(guns.kind, "atk");
  assert.deepEqual(guns.order.slice(0, 3).map((o) => HERO_BY_ID[o.id].role), ["attack", "attack", "attack"]);
  assert.deepEqual(guns.order.slice(3).map((o) => HERO_BY_ID[o.id].role), ["defense", "defense"]);
  assert.ok(guns.order.every((o, i) => i === 0 || HERO_BY_ID[o.id].role !== HERO_BY_ID[guns.order[i - 1].id].role || o.own <= guns.order[i - 1].own));
  assert.deepEqual([guns.total, guns.left, guns.offered], [3, 3, 3]);
  assert.equal(armor.kind, "def");
  assert.equal(HERO_BY_ID[armor.order[0].id].role, "defense");
  assert.deepEqual([armor.total, armor.left, armor.offered], [0, 0, 0]);
  // The first hero in gun order gets your best gun, the second the next.
  const gunOf = (id) => plan.formations[0].heroes.find((h) => h.id === id).slots[0];
  assert.equal(gunOf(guns.order[0].id).rank, 1);
  assert.equal(gunOf(guns.order[1].id).rank, 2);
  assert.equal(gunOf(guns.order[2].id).rank, 3);
  assert.equal(gunOf(guns.order[0].id).of, 3);
  assert.ok(gunOf(guns.order[0].id).effects.some((e) => e.name === "Hero ATK"));
});
