#!/usr/bin/env node
// Builds src/tank-data.js from the wild-hoggs.com tank (Mod Vehicle) files saved
// by scripts/fetch-sources.sh:
//
//   wildhoggs-tank.html          names: modifications, blueprint nodes, ratings, bonuses
//   wildhoggs-tank-mods.js       the 49 modifications: vehicle level, sub-levels, wrenches
//   wildhoggs-tank-tables.js     upgrade EXP and blueprints per level, ratings, power,
//                                hero bonuses, blueprint nodes and the vehicle's forms
//   art/tank/1-5.webp            the game's picture of each form, copied to assets/tank/
//
// ztools.co.uk and lastz.gg publish the same 49 modifications; their wrench total
// (70,700) is checked below. Nothing from the sources is executed: the JS files are
// parsed as literals.
//
// Usage: node scripts/build-tank-data.mjs [raw-folder]

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { assigned, copyWebp, pageProps, refs } from "./source-literals.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RAW = process.argv[2] || join(ROOT, "sources/raw");
const OUT = join(ROOT, "src/tank-data.js");
const read = (file) => readFileSync(join(RAW, file), "utf8");

const fail = (msg) => {
  throw new Error(`tank data: ${msg}`);
};

// ---------- the sources ----------

const html = read("wildhoggs-tank.html");
const text = pageProps(html, "ModFahrzeug").translationData;
const formNames = pageProps(html, "PanzerTeilen").panzer.formen;
const t = (key) => text[key] ?? fail(`no text for ${key}`);

const modsSrc = read("wildhoggs-tank-mods.js");
const modRefs = refs(modsSrc, ["maxLevel", "totalWrenches", "milestones", "modifications"]);
const MODS = assigned(modsSrc, modRefs.modifications);
const WRENCH_TOTAL = assigned(modsSrc, modRefs.totalWrenches);

const tables = read("wildhoggs-tank-tables.js");
const parts = refs(tables, ["mods", "held", "klein", "formen", "boni", "effektArt"]);
const up = refs(tables, ["bonus", "ep", "epKlick", "plan", "power", "raenge", "bewertung"]);
const POWER = assigned(tables, parts.mods); // per modification: power at each sub-level
const HERO = assigned(tables, parts.held); // per modification: hero bonus at each sub-level
const NODES = assigned(tables, parts.klein); // blueprint nodes
const FORMS = assigned(tables, parts.formen); // the vehicle's forms
const BONI = assigned(tables, parts.boni); // per modification: hero stat and troop bonuses
const KIND = assigned(tables, parts.effektArt); // "pct" or "flat" per effect
const BONUS = assigned(tables, up.bonus);
const EXP = assigned(tables, up.ep);
const EXP_PER = assigned(tables, up.epKlick);
const BLUEPRINTS = assigned(tables, up.plan);
const UP_POWER = assigned(tables, up.power);
const RATINGS = assigned(tables, up.raenge);
const RATING_EXP = assigned(tables, up.bewertung);

// Mia's Expert Modifier skill: EXP % by skill level, plus a bonus by her stars.
const skill = /([\w$]+)=\[([\d.,]+)\],[\w$]+=\1\.length,([\w$]+)=\[([\d.,]+)\];function/.exec(tables) || fail("skill table not found");
const SKILL_EXP = skill[2].split(",").map(Number);
const SKILL_STARS = skill[4].split(",").map(Number);
// The Advanced Mod License: upgrades can crit, about this much EXP on average.
const license = /var [\w$]+=(1\.\d+);function [\w$]+\(e,r,f,s=!1,t=0\)/.exec(tables) || fail("license factor not found");
const LICENSE = Number(license[1]);

// ---------- checks ----------

if (MODS.length !== 49) fail(`expected 49 modifications, got ${MODS.length}`);
if (WRENCH_TOTAL !== 70700) fail(`wrench total ${WRENCH_TOTAL}, ztools.co.uk and lastz.gg say 70,700`);
const wrenchSum = MODS.reduce((s, m) => s + m.wrenchesPerSub * m.subLevels, 0);
if (wrenchSum !== WRENCH_TOTAL) fail(`modifications add up to ${wrenchSum} wrenches, not ${WRENCH_TOTAL}`);
MODS.forEach((m, n) => {
  for (const [name, table] of [["power", POWER], ["hero bonus", HERO], ["rating", RATING_EXP]]) {
    if (table[n]?.length !== m.subLevels) fail(`${m.nameKey}: ${name} has ${table[n]?.length} sub-levels, not ${m.subLevels}`);
  }
  if ((NODES.liste[n] || []).length !== 5) fail(`${m.nameKey}: expected 5 blueprint nodes`);
});
const LEVELS = EXP.length - 1;
for (const [name, table] of [["bonus", BONUS], ["power", UP_POWER], ["EXP per upgrade", EXP_PER], ["blueprints", BLUEPRINTS]]) {
  if (table.length < LEVELS) fail(`upgrade ${name} covers ${table.length} levels, not ${LEVELS}`);
}
if (FORMS.length !== formNames.length) fail("form names don't match the forms");

// ---------- output ----------

const effect = (id, value) => ({
  label: t(`tank.eff.${id}`).replace("Troop ATK in Siege Attacks", "Troop ATK in Siege Assaults").replace("Troop DEF in Siege Attacks", "Troop DEF in Siege Assaults"),
  value,
  unit: KIND[String(id)] === "flat" ? "" : "%",
});
const node = ([id, value, blueprints, power, rating, part, , level]) => ({
  part: t(`tank.small.${part}`), level, blueprints, power, rating, effect: effect(id, value),
});

const data = {
  // The Upgrade tab: Modification Blueprints raise the vehicle's level.
  upgrade: {
    maxLevel: LEVELS,
    exp: EXP.slice(0, LEVELS), // EXP from level L to L+1
    expPerUpgrade: EXP_PER.slice(0, LEVELS), // EXP one upgrade gives at level L
    blueprintsPerUpgrade: BLUEPRINTS.slice(0, LEVELS), // before the rating's discount
    power: UP_POWER.slice(0, LEVELS + 1), // total at each level
    heroBonus: BONUS.slice(0, LEVELS + 1).map((b) => b / 2), // All Heroes' ATK and DEF at each level
  },
  // Modification Rating: discounts and EXP bonuses on upgrades, earned from
  // modifications and blueprint nodes. `exp` is what the rank takes from the one before.
  ratings: RATINGS.map((r, n) => ({ name: t(`tank.fz.rank${n + 1}`), discount: r.kosten, expBonus: r.ep, exp: r.bis })),
  heroSkill: { hero: "Mia", skill: "Expert Modifier", expByLevel: SKILL_EXP, expByStars: SKILL_STARS },
  licenseExp: LICENSE,
  // The vehicle's look changes when the modification at `mod` reaches `sub`.
  // Each form's picture: the game's vehicle art as wild-hoggs.com serves it.
  forms: FORMS.map((f, n) => ({
    name: formNames[n],
    mod: f.knoten ?? null,
    sub: f.sub ?? 0,
    image: copyWebp(join(RAW, "art/tank", `${n + 1}.webp`), ROOT, `assets/tank/form-${n + 1}.webp`),
  })),
  mods: MODS.map((m, n) => ({
    name: t(m.nameKey),
    key: m.nameKey.replace("tank.mod.", ""),
    level: m.level, // vehicle level it needs
    subLevels: m.subLevels,
    wrenches: m.wrenchesPerSub, // per sub-level
    power: POWER[n], // total at each sub-level
    heroStat: t(`tank.eff.${BONI[n].held}`), // All Heroes' ATK or DEF
    hero: HERO[n], // total at each sub-level
    rating: RATING_EXP[n], // rating EXP, total at each sub-level
    phases: BONI[n].phasen.map((p) => ({ sub: p.sub, effects: p.eff.map(([id, v]) => effect(id, v)) })),
    form: FORMS.findIndex((f) => f.knoten === n),
    nodes: NODES.liste[n].map(node), // blueprint nodes done before it starts
  })),
  // Blueprint nodes after the last modification.
  finalNodes: NODES.danachListe.map(node),
  startPower: NODES.start.power,
  totals: { wrenches: WRENCH_TOTAL },
};
const nodeBlueprints = [...data.mods.flatMap((m) => m.nodes), ...data.finalNodes].reduce((s, x) => s + x.blueprints, 0);
const expected = NODES.plaene.reduce((a, b) => a + b, 0) + NODES.danach.plaene;
if (nodeBlueprints !== expected) fail(`blueprint nodes add up to ${nodeBlueprints}, not ${expected}`);
data.totals.nodeBlueprints = nodeBlueprints;

const body = [
  "// Generated by scripts/build-tank-data.mjs. Do not edit by hand.",
  "//",
  "// The tank (Mod Vehicle) from wild-hoggs.com: vehicle levels bought with",
  "// Modification Blueprints, the 49 modifications bought with Golden Wrenches,",
  "// the blueprint nodes between them, the Modification Rating's blueprint",
  "// discounts and EXP bonuses, and the levels where the vehicle changes form.",
  "",
  `export const TANK_SOURCE = ${JSON.stringify({ name: "wild-hoggs.com", url: "https://wild-hoggs.com/tools/tank/" })};`,
  "",
  `export const TANK = ${JSON.stringify(data)};`,
  "",
].join("\n");
writeFileSync(OUT, body);
console.log(`vehicle levels 0-${LEVELS}, ${data.mods.length} modifications, ${WRENCH_TOTAL} wrenches, ${nodeBlueprints} blueprints in nodes`);
console.log(`forms: ${data.forms.map((f) => `${f.name}${f.mod != null ? ` (Lv ${data.mods[f.mod].level} ${data.mods[f.mod].name} ${f.sub})` : ""}`).join(", ")}`);
console.log(`wrote ${OUT}`);
