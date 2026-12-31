// Builds the hero and equipment data (src/hero-data.js) from the wild-hoggs.com
// files saved by scripts/fetch-sources.sh:
//
//   wildhoggs-heroes.html        every hero: grade, faction, role, title
//   wildhoggs-hero-<id>.html     one per hero: troop type, skill names and unlocks,
//                                exclusive weapon, awakening and outfit names
//   wildhoggs-hero-planner.js    ATK, DEF and troop capacity by level and stars,
//                                per-hero factors and weapon stats, upgrade costs
//   wildhoggs-hero-account.js    power: skill curves, passives, weapon power, outfits
//   wildhoggs-hero-exp.js        EXP per hero level
//   wildhoggs-equipment.js       equipment stats per level, enhance, promote, forge
//   wildhoggs-equipment.html     equipment, slot, quality and material names
//
// Only numbers, short names (heroes, skills, items, materials, outfits) and the game's
// pictures are kept: no skill descriptions or site text. Nothing from the sources
// is executed. Plain JS: scripts/build-hero-data.mjs runs it in Node, and the
// app's update check runs it in the page.
//
// `read(file)` returns a saved file's text. `art(file, dest)` is called for each
// picture (art/heroes/, art/equipment/, art/outfits/) with the app path it is
// served from, and returns that path; the Node build copies the file there.

import { assigned, literalAt, pageProps, refs } from "./literals.js";

const fail = (msg) => {
  throw new Error(`hero data: ${msg}`);
};

export function buildHeroData(read, art) {
  const log = [];
  // ---------- heroes ----------

  const grid = pageProps(read("wildhoggs-heroes.html"), "HeroGrid");
  const LIST = grid.heroes;
  if (LIST.length < 30) fail(`only ${LIST.length} heroes on the list page`);

  const planner = read("wildhoggs-hero-planner.js");
  const statRefs = refs(planner, ["stufen", "sterne", "helden"]);
  const BY_LEVEL = assigned(planner, statRefs.stufen); // {atk, def, army}[quality][level-1]
  const BY_STARS = assigned(planner, statRefs.sterne); // {atk, def, troop}[quality][stars]
  const FACTORS = assigned(planner, statRefs.helden); // per hero: quality, ATK/DEF factors, weapon

  // The upgrade cost tables are written with a helper that repeats each value five
  // times: `C=a=>a.flatMap(n=>[n,n,n,n,n]),T1=C([...]),z1=[10,...C([...])],...`.
  const costs = /([\w$]+)=[\w$]+=>[\w$]+\.flatMap\(([\w$]+)=>\[\2,\2,\2,\2,\2\]\),([^;]+);/.exec(planner) || fail("cost tables not found");
  const five = costs[1];
  const expand = (text) =>
    text
      .replace(new RegExp(`${five.replace(/\$/g, "\\$")}\\(\\[([^\\]]*)\\]\\)`, "g"), (_, list) =>
        `[${list.split(",").flatMap((n) => [n, n, n, n, n]).join(",")}]`
      )
      .replace(/\.\.\.\[([^\]]*)\]/g, "$1");
  // Once the helper calls are expanded this reads `T1=[...],z1=[...],...`.
  const costList = expand(costs[3]);
  const costVars = [];
  for (const m of costList.matchAll(/(?:^|\],)([\w$]+)=\[/g)) {
    const start = m.index + m[0].length - 1;
    costVars.push([m[1], literalAt(costList, start)]);
  }
  // The four tables come in this order: medals per star step, awakening items per
  // step, skill books per skill level, weapon shards per weapon level. The function
  // bodies confirm the middle two (awakening starts at 25 stars, books at level 1).
  if (costVars.length !== 4) fail(`expected 4 cost tables, found ${costVars.length}`);
  const [[medalVar, MEDALS], [awakenVar, AWAKEN], [bookVar, BOOKS], [weaponVar, WEAPON_SHARDS]] = costVars;
  if (!new RegExp(`return [\\w$]+\\(${awakenVar.replace(/\$/g, "\\$")},Math\\.max\\(0,a-25\\)`).test(planner)) fail("awakening table moved");
  if (!new RegExp(`return [\\w$]+\\(${bookVar.replace(/\$/g, "\\$")},a-1,n-1\\)`).test(planner)) fail("skill book table moved");
  void medalVar;
  void weaponVar;
  if (MEDALS.length !== 25 || AWAKEN.length !== 26 || WEAPON_SHARDS.length !== 25) fail("star, awakening or weapon table length changed");
  if (BOOKS.length !== 54) fail(`skill books cover ${BOOKS.length} levels, not 54`);

  const expSrc = read("wildhoggs-hero-exp.js");
  const expVar = /var ([\w$]+)=\[/.exec(expSrc) || fail("EXP table not found");
  const EXP = assigned(expSrc, expVar[1]);
  const MAX_LEVEL = EXP.length;
  for (const q of [0, 1, 2]) {
    for (const k of ["atk", "def", "army"]) if (BY_LEVEL[k][q].length !== MAX_LEVEL) fail(`level ${k} table isn't ${MAX_LEVEL} long`);
    for (const k of ["atk", "def", "troop"]) if (BY_STARS[k][q].length !== 52) fail(`star ${k} table isn't 52 long`);
  }

  const account = read("wildhoggs-hero-account.js");
  const powerRefs = refs(account, ["k1", "k6", "skillMuster", "helden"]);
  const POWER_ATKDEF = Number(powerRefs.k1);
  const POWER_TROOP = Number(powerRefs.k6);
  if (!(POWER_ATKDEF > 0 && POWER_TROOP > 0)) fail("power factors not found");
  const SKILL_CURVES = assigned(account, powerRefs.skillMuster);
  const POWER = assigned(account, powerRefs.helden);

  const FACTION_ORDER = ["blood-rose", "wings-of-dawn", "guard-of-order"];
  const factions = {};
  const heroes = LIST.map((h) => {
    const page = pageProps(read(`wildhoggs-hero-${h.id}.html`), "HeroDetail");
    const text = page.text;
    const f = FACTORS[h.id] || fail(`${h.id}: no stat factors`);
    const p = POWER[h.id] || fail(`${h.id}: no power data`);
    if (!FACTION_ORDER.includes(h.faction)) fail(`${h.id}: unknown faction ${h.faction}`);
    const known = factions[h.faction];
    if (known && (known.name !== text.faction || known.troop !== text.troop)) fail(`${h.id}: faction ${text.faction}/${text.troop} differs`);
    factions[h.faction] = { name: text.faction, troop: text.troop };

    const skills = (text.skills || []).map((s) => ({
      name: s.name,
      type: s.type,
      level: s.unlockLevel,
      stars: s.unlockStars,
      max: s.type !== "exclusive" && text.awaken && s.lv.length >= 55 ? 55 : s.maxLevel,
    }));
    const main = skills.filter((s) => s.type !== "exclusive").slice(0, 3);
    if (main.length && main.length !== 3) fail(`${h.id}: ${main.length} upgradable skills`);
    if (p.sk.length !== 3 || p.skFrei.length !== 3) fail(`${h.id}: skill power data isn't for 3 skills`);
    const weapon = f.wp ? { name: text.weapon || "Exclusive weapon", stats: f.wp, power: p.waffe || fail(`${h.id}: no weapon power`) } : null;
    if (weapon && weapon.stats.length !== weapon.power.length) fail(`${h.id}: weapon stats and power differ in length`);
    if (!!weapon !== !!grid.texts[h.id]?.waffe) fail(`${h.id}: weapon flag differs between pages`);
    // Outfits: each adds power, and hero ATK of power ÷ the ATK/DEF power factor.
    const outfitNames = new Map(text.skins ?? []);
    const outfits = (p.skins ?? []).map((o) => {
      const atk = o.p / POWER_ATKDEF;
      if (!Number.isInteger(atk)) fail(`${h.id}: outfit ${o.id} power ${o.p} isn't a whole ATK`);
      return {
        id: o.id,
        name: outfitNames.get(o.id) ?? fail(`${h.id}: no name for outfit ${o.id}`),
        power: o.p,
        atk,
        ...(o.ab != null ? { fromStep: o.ab } : {}), // comes with the hero's stars instead of being bought
        image: art(`art/outfits/${o.id}.webp`, `assets/outfits/${o.id}.webp`),
      };
    });
    if (outfitNames.size !== outfits.length) fail(`${h.id}: ${outfitNames.size} outfit names for ${outfits.length} outfits`);

    return {
      id: h.id,
      name: h.name,
      title: text.title,
      grade: h.rarity,
      quality: f.r,
      faction: h.faction,
      role: h.role,
      global: !!h.globalPassive,
      atkFactor: f.fa,
      defFactor: f.fd,
      skills: main.map((s, n) => {
        if (s.level !== p.skFrei[n]) fail(`${h.id}: ${s.name} unlocks at ${s.level} on its page, ${p.skFrei[n]} in the power data`);
        return { ...s, curve: p.sk[n] };
      }),
      talent: (({ name, level, stars } = {}) => (name ? { name, level, stars } : null))(skills.find((s) => s.type === "exclusive")),
      passive: { level: p.passivAb[0], step: p.passivAb[1], power: p.passiv },
      weapon,
      awaken: text.awaken ? { name: text.awaken, season: text.awakenAt?.[0] ?? null, day: text.awakenAt?.[1] ?? null } : null,
      outfits,
      image: art(`art/heroes/${h.id}.webp`, `assets/heroes/${h.id}.webp`),
      thumb: art(`art/heroes/${h.id}-small.webp`, `assets/heroes/${h.id}-small.webp`),
    };
  });
  if (Object.keys(factions).length !== 3) fail("expected 3 factions");

  // ---------- equipment ----------

  const equipPage = pageProps(read("wildhoggs-equipment.html"), "EquipmentPlanner").texte;
  const equipSrc = read("wildhoggs-equipment.js");
  const eq = refs(equipSrc, ["teile", "werte", "verstaerken", "befoerderung", "mythisch", "herstellen"]);
  const ITEMS = assigned(equipSrc, eq.teile);
  const STATS = assigned(equipSrc, eq.werte);
  const ENHANCE = assigned(equipSrc, eq.verstaerken);
  const PROMOTE = assigned(equipSrc, eq.befoerderung);
  const FORGE = assigned(equipSrc, eq.mythisch);
  const CRAFT = assigned(equipSrc, eq.herstellen);

  // Icons: the game's art per piece; "07" is the red look of a MAX-forged orange piece.
  const icon = (name) => art(`art/equipment/${name}.webp`, `assets/equipment/${name}.webp`);
  const items = ITEMS.map((it) => ({
    id: it.id,
    slot: it.slot,
    quality: it.q,
    name: equipPage.teile[it.id] || fail(`no name for item ${it.id}`),
    image: icon(it.icon),
    ...(it.q === 5 ? { redImage: icon(it.icon.replace(/0\d$/, "07")) } : {}),
  }));
  for (const it of items) if (!STATS[`${it.quality}${it.slot}`]) fail(`no stats for ${it.name}`);
  const stats = Object.fromEntries(Object.entries(STATS).map(([k, v]) => [k, { effects: v.e, values: v.v, power: v.p }]));
  for (const [q, e] of Object.entries(ENHANCE)) {
    const levels = stats[`${q}1`].values.length - 1;
    if (e.kosten.length !== levels) fail(`quality ${q}: ${e.kosten.length} enhance costs for ${levels} levels`);
  }
  if (PROMOTE.schritte.length !== 30 || PROMOTE.levelUp.length !== 31) fail("promotion isn't 30 steps");
  const totalCap = ENHANCE[5].max + PROMOTE.levelUp.at(-1) + FORGE.maxPlus;
  if (totalCap !== stats["51"].values.length - 1) fail(`orange cap ${totalCap} doesn't match its stat table`);

  const effects = Object.fromEntries(Object.entries(equipPage.wirkung).map(([id, w]) => [id, { name: w.name, pct: !!w.prozent }]));

  const equipment = {
    slots: equipPage.slots,
    qualities: equipPage.q,
    materials: {
      alloy: equipPage.stoffe.legierung,
      cores: equipPage.stoffe.kern,
      zent: equipPage.stoffe.zent,
      stones: equipPage.stoffe.stein,
      pulse: equipPage.stoffe.puls,
      electricity: equipPage.stoffe.strom,
    },
    effects,
    items,
    stats,
    enhance: Object.fromEntries(Object.entries(ENHANCE).map(([q, e]) => [q, { max: e.max, alloy: e.kosten }])),
    promote: {
      fromLevel: PROMOTE.ab,
      steps: PROMOTE.schritte.map((s) => ({ cores: s.kern, zent: s.zent, spares: s.teile })),
      extraLevels: PROMOTE.levelUp,
      stats: Object.fromEntries(Object.entries(PROMOTE.werte).map(([slot, w]) => [slot, { effects: w.e, values: w.v, power: w.p }])),
    },
    forge: {
      steps: FORGE.schritte.map((s) => ({ stones: s.stein, pulse: s.puls, electricity: s.strom, level: s.stufe, promoteSteps: s.schritt })),
      boost: FORGE.zuschlag,
      extraLevels: FORGE.maxPlus,
    },
    craft: Object.fromEntries(Object.entries(CRAFT).map(([q, c]) => [q, { cores: c.kern, zent: c.zent, seconds: c.zeit, factory: c.fabrik }])),
  };

  // ---------- output ----------

  const HERO_DATA = {
    maxLevel: MAX_LEVEL,
    exp: EXP,
    levelStats: { atk: BY_LEVEL.atk, def: BY_LEVEL.def, troops: BY_LEVEL.army },
    starStats: { atk: BY_STARS.atk, def: BY_STARS.def, troops: BY_STARS.troop },
    costs: { medals: MEDALS, recruitMedals: 10, awaken: AWAKEN, books: BOOKS, weaponShards: WEAPON_SHARDS },
    power: { atkDef: POWER_ATKDEF, troops: POWER_TROOP, skillCurves: SKILL_CURVES },
    factions,
    heroes,
  };

  const source = {
    site: "wild-hoggs.com",
    pages: ["https://wild-hoggs.com/heroes/", "https://wild-hoggs.com/equipment/"],
    note: "Numbers, short names and the game's hero, outfit and equipment art; skill descriptions and site text are not copied.",
  };

  const json = (v) => JSON.stringify(v);
  const text =
    `// Generated by scripts/build-hero-data.mjs from wild-hoggs.com. Do not edit.\n` +
    `export const HERO_SOURCE = ${JSON.stringify(source, null, 2)};\n\n` +
    `export const HERO_DATA = ${json(HERO_DATA)};\n\n` +
    `export const EQUIPMENT = ${json(equipment)};\n`;

  const medals = MEDALS.reduce((a, b) => a + b, 0);
  log.push(`${heroes.length} heroes, levels 1-${MAX_LEVEL}, ${medals} medals to 5 stars, ${items.length} equipment pieces`);
  log.push(`factions: ${FACTION_ORDER.map((f) => `${factions[f].name} (${factions[f].troop})`).join(", ")}`);
  return { text, HERO_SOURCE: source, HERO_DATA, EQUIPMENT: equipment, log };
}
