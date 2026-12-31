// Builds the tank data (src/tank-data.js) from the wild-hoggs.com tank (Mod
// Vehicle) files saved by scripts/fetch-sources.sh:
//
//   wildhoggs-tank.html          names: modifications, blueprint nodes, ratings, bonuses
//   wildhoggs-tank-mods.js       the 49 modifications: vehicle level, sub-levels, wrenches;
//                                the tactical plugins: power, hero and troop bonuses, costs
//   wildhoggs-tank-tables.js     upgrade EXP and blueprints per level, ratings, power,
//                                hero bonuses, blueprint nodes, the vehicle's forms and
//                                the exterior modules
//
// ztools.co.uk and lastz.gg publish the same 49 modifications; their wrench total
// (70,700) is checked below. Nothing from the sources is executed: the JS files are
// parsed as literals. Plain JS: scripts/build-tank-data.mjs runs it in Node, and
// the app's update check runs it in the page.
//
// `read(file)` returns a saved file's text. `art(file, dest)` is called for each
// picture (art/tank/, art/modules/, art/plugins/) with the app path it is served
// from, and returns that path; the Node build copies the file there.

import { assigned, pageProps, refs } from "./literals.js";

const fail = (msg) => {
  throw new Error(`tank data: ${msg}`);
};

export function buildTankData(read, art) {
  const log = [];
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
  // Exterior modules: six slots of 15 levels each.
  const SLOTS = assigned(tables, refs(tables, ["plaetze"]).plaetze);
  // Tactical plugins: stats per kind and grade, upgrade costs per grade, and the
  // resonance bonus by the lowest star count of a formation's four orange plugins.
  const chip = refs(modsSrc, ["attr", "kosten", "namen", "resonanz"]);
  const CHIP = assigned(modsSrc, chip.attr);
  const CHIP_COST = assigned(modsSrc, chip.kosten);
  const RESONANCE = assigned(modsSrc, chip.resonanz);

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

  const MODULE_COLORS = ["blue", "purple", "orange", "red"];
  const SLOT_KEYS = Object.keys(SLOTS).sort((a, b) => a - b);
  if (SLOT_KEYS.join() !== "1,2,3,4,5,6") fail(`exterior module slots ${SLOT_KEYS}`);
  for (const k of SLOT_KEYS) {
    const s = SLOTS[k];
    if (s.stufen.length !== 15) fail(`module ${k}: ${s.stufen.length} levels, not 15`);
    for (const l of s.stufen) {
      if (!MODULE_COLORS.includes(l.farbe)) fail(`module ${k}: color ${l.farbe}`);
      if (l.werte.length > s.effekte.length) fail(`module ${k}: more values than effects`);
      for (const e of Object.keys(l.gemein ?? {})) if (!s.effekte.includes(Number(e))) fail(`module ${k}: effect ${e} isn't one of its own`);
      if (l.selten && !s.effekte.includes(l.selten.effekt)) fail(`module ${k}: step effect ${l.selten.effekt} isn't one of its own`);
      if (l.selten && !l.gemein) fail(`module ${k}: steps without per-% bonuses`);
    }
  }
  const GRADES = [2, 3, 4, 5];
  const KINDS = [1, 2, 3, 4];
  for (const q of GRADES) {
    for (const k of KINDS) {
      const a = CHIP[`${k}-${q}`] ?? fail(`no plugin ${k}-${q}`);
      if (a.held.length !== a.power.length) fail(`plugin ${k}-${q}: hero bonus and power differ in length`);
      if (a.truppe && a.truppeWerte.length !== a.power.length) fail(`plugin ${k}-${q}: troop bonus and power differ in length`);
    }
    const stars = Math.floor((CHIP[`1-${q}`].power.length - 1) / 8);
    if (CHIP_COST[q].length < stars * 8) fail(`plugin grade ${q}: costs cover ${CHIP_COST[q].length} steps, not ${stars * 8}`);
    for (const [, , mat] of CHIP_COST[q]) if (mat && mat !== 230114 && mat !== 230115) fail(`plugin grade ${q}: unknown material ${mat}`);
  }

  // ---------- output ----------

  const siege = (label) => label.replace("Troop ATK in Siege Attacks", "Troop ATK in Siege Assaults").replace("Troop DEF in Siege Attacks", "Troop DEF in Siege Assaults");
  const effect = (id, value) => ({
    label: siege(t(`tank.eff.${id}`)),
    value,
    unit: KIND[String(id)] === "flat" ? "" : "%",
  });
  // Exterior module and plugin troop effects, named as the page's module tab names them.
  const troopEffect = (id) => ({ label: siege(text[`tank.mod.eff${id}`] ?? t(`tank.eff.${id}`)), unit: KIND[String(id)] === "flat" ? "" : "%" });
  // "EM ShieldⅠ- Blood Rose" → "EM Shield Ⅰ"; the faction is shown on its own.
  const chipName = (fr, q, k) => t(`tank.chip.n${fr * 1e5 + (q - 1) * 1e4 + k * 100}`).replace(/\s*-\s*[^-]+$/, "").replace(/\s*([ⅠⅡⅢⅣ])\s*$/, " $1").trim();
  for (const q of GRADES) for (const k of KINDS) for (const fr of [2, 3]) {
    if (chipName(fr, q, k) !== chipName(1, q, k)) fail(`plugin ${k}-${q} is named differently for faction ${fr}`);
  }
  const pic = (folder, file, dest) => art(`art/${folder}/${file}`, dest);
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
      image: art(`art/tank/${n + 1}.webp`, `assets/tank/form-${n + 1}.webp`),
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
    // Exterior modules: six slots, levels 1-15. Each level's look (color), power and
    // troop bonuses (`values`, in the order of `effects`). `exp` is the EXP to the next
    // level and `feed` the EXP a module of this level gives when fed to another. From
    // the orange levels on, EXP toward the next level adds `perPct` and `pctPower` per
    // percent, and `steps` add more at 25, 50, 75 and 100 percent.
    exterior: SLOT_KEYS.map((key) => {
      const s = SLOTS[key];
      return {
        name: t(`tank.mod.slot${key}`).replace("Lv.{0} ", ""),
        effects: s.effekte.map(troopEffect),
        images: Object.fromEntries(MODULE_COLORS.map((c) => [c, pic("modules", `${s.bild}-${c}.webp`, `assets/tank/modules/${s.bild}-${c}.webp`)])),
        levels: s.stufen.map((l) => ({
          color: l.farbe,
          power: l.power,
          values: l.werte,
          exp: l.pool,
          feed: l.wert,
          ...(l.gemein ? { perPct: s.effekte.map((id) => l.gemein[String(id)] ?? 0), pctPower: l.gemeinPower ?? 0 } : {}),
          ...(l.selten ? { steps: { effect: s.effekte.indexOf(l.selten.effekt), at: l.selten.stufen, values: l.selten.werte, power: l.selten.power } } : {}),
        })),
      };
    }),
    // Tactical plugins: up to four formations, each set to a faction, with four
    // plugin kinds. Kinds 1-2 give the faction's heroes ATK, kinds 3-4 DEF, in that
    // formation only. A plugin's stats are indexed by stars × 8 + step. Orange plugins
    // also give a troop bonus; four orange plugins in a formation give resonance:
    // ATK and DEF for all heroes, by the lowest star count of the four.
    plugins: {
      formations: 4,
      factions: [1, 2, 3].map((fr) => ({ name: t(`tank.chip.camp${fr}`), image: pic("plugins", `camp-${fr}.webp`, `assets/tank/plugins/camp-${fr}.webp`) })),
      kinds: KINDS.map((k) => ({ name: chipName(1, 2, k).replace(/ [ⅠⅡⅢⅣ]$/, ""), stat: k <= 2 ? "ATK" : "DEF" })),
      grades: GRADES.map((q) => ({
        grade: q,
        color: { 2: "green", 3: "blue", 4: "purple", 5: "orange" }[q],
        numeral: { 2: "I", 3: "II", 4: "III", 5: "IV" }[q],
        maxStars: Math.floor((CHIP[`1-${q}`].power.length - 1) / 8),
        // Per step from stars × 8 + step: [EXP, copies of the same plugin, material, amount].
        costs: CHIP_COST[q].map(([exp, dupes, mat, amount]) => [exp, dupes, mat ? (mat === 230115 ? "advanced" : "common") : "", amount]),
        plugins: KINDS.map((k) => {
          const a = CHIP[`${k}-${q}`];
          return {
            name: chipName(1, q, k),
            image: pic("plugins", `${a.bild}.webp`, `assets/tank/plugins/${a.bild}.webp`),
            power: a.power,
            hero: a.held,
            ...(a.truppe ? { troop: { ...troopEffect(a.truppe), values: a.truppeWerte } } : {}),
          };
        }),
      })),
      materials: { common: t("tank.chip.mat4"), advanced: t("tank.chip.mat5") },
      resonance: RESONANCE, // by the lowest star count, 0-10
    },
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
    "// discounts and EXP bonuses, the levels where the vehicle changes form, the",
    "// exterior modules and the tactical plugins.",
    "",
    `export const TANK_SOURCE = ${JSON.stringify({ name: "wild-hoggs.com", url: "https://wild-hoggs.com/tools/tank/" })};`,
    "",
    `export const TANK = ${JSON.stringify(data)};`,
    "",
  ].join("\n");
  log.push(`vehicle levels 0-${LEVELS}, ${data.mods.length} modifications, ${WRENCH_TOTAL} wrenches, ${nodeBlueprints} blueprints in nodes`);
  log.push(`exterior modules: ${data.exterior.map((m) => m.name).join(", ")}; plugins: ${data.plugins.kinds.map((k) => k.name).join(", ")}`);
  log.push(`forms: ${data.forms.map((f) => `${f.name}${f.mod != null ? ` (Lv ${data.mods[f.mod].level} ${data.mods[f.mod].name} ${f.sub})` : ""}`).join(", ")}`);
  return { text: body, TANK_SOURCE: { name: "wild-hoggs.com", url: "https://wild-hoggs.com/tools/tank/" }, TANK: data, log };
}
