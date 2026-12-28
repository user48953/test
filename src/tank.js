// The tank (Mod Vehicle): an engine with no DOM.
//
// Two currencies raise it. Modification Blueprints buy vehicle levels (the
// Upgrade tab) and the blueprint nodes between modifications. Golden Wrenches
// buy the 49 modifications' sub-levels (the Modify tab). A modification and its
// nodes need the vehicle at that modification's level; each modification needs
// the one before it maxed and its own five nodes done. The Modification Rating,
// earned from modifications and nodes, makes upgrades cheaper and gives more
// EXP; so do Mia's Expert Modifier skill and the Advanced Mod License.
//
// Two more parts add power and bonuses: six exterior modules (levels 1-15, troop
// bonuses) and tactical plugins (four per formation: hero ATK or DEF for one
// faction, troop bonuses, and resonance for all heroes when all four are orange).

import { TANK } from "./tank-data.js";

export { TANK };
export const MODS = TANK.mods;
export const MAX_LEVEL = TANK.upgrade.maxLevel;
export const NODES_PER_MOD = 5;
export const FINAL_LEVEL = TANK.finalNodes[0].level;
export const HERO_ATK = "All Heroes' ATK";
export const HERO_DEF = "All Heroes' DEF";
export const EXTERIOR = TANK.exterior;
export const MODULE_MAX = EXTERIOR[0].levels.length;
export const PLUGINS = TANK.plugins;

const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v)) || 0));

export function emptyTank() {
  return {
    level: 0,
    target: null, // vehicle level to plan blueprints for
    subs: MODS.map(() => 0), // sub-levels done per modification
    nodes: MODS.map(() => 0), // blueprint nodes done before each modification
    finalNodes: 0,
    rating: null, // null: from progress; otherwise a rating index chosen by hand
    skill: { level: 0, stars: 0 }, // Mia's Expert Modifier
    license: false,
    stock: { blueprints: 0, wrenches: 0 }, // what the player holds, for "what can I reach"
    // Exterior modules: level, percent of EXP toward the next level (orange levels
    // on), and a target level to plan for (null: max).
    exterior: EXTERIOR.map(() => ({ level: 0, pct: 0, target: null })),
    // Tactical plugins per formation: a faction (index into PLUGINS.factions) and
    // a plugin or null per kind: { grade 2-5, stars, step 0-7, target stars or null }.
    plugins: Array.from({ length: PLUGINS.formations }, () => ({ faction: 0, slots: PLUGINS.kinds.map(() => null) })),
  };
}

export const pluginGrade = (grade) => PLUGINS.grades.find((g) => g.grade === grade);

function cleanPlugin(p) {
  if (!p || typeof p !== "object" || !pluginGrade(p.grade)) return null;
  const max = pluginGrade(p.grade).maxStars;
  const stars = clampInt(p.stars, 0, max);
  return { grade: p.grade, stars, step: stars >= max ? 0 : clampInt(p.step, 0, 7), target: p.target == null ? null : clampInt(p.target, 0, max) };
}

// A saved tank, checked and clamped. Progress that breaks the order (a
// modification with its nodes or the one before unfinished) is kept as saved:
// it's the player's own record of their game.
export function loadTank(saved) {
  const t = emptyTank();
  if (!saved || typeof saved !== "object") return t;
  t.level = clampInt(saved.level, 0, MAX_LEVEL);
  t.target = saved.target == null ? null : clampInt(saved.target, 0, MAX_LEVEL);
  MODS.forEach((m, i) => {
    t.subs[i] = clampInt(saved.subs?.[i], 0, m.subLevels);
    t.nodes[i] = clampInt(saved.nodes?.[i], 0, NODES_PER_MOD);
  });
  t.finalNodes = clampInt(saved.finalNodes, 0, TANK.finalNodes.length);
  t.rating = saved.rating == null ? null : clampInt(saved.rating, 0, TANK.ratings.length - 1);
  t.skill = { level: clampInt(saved.skill?.level, 0, TANK.heroSkill.expByLevel.length), stars: clampInt(saved.skill?.stars, 0, 5) };
  t.license = Boolean(saved.license);
  t.stock = { blueprints: clampInt(saved.stock?.blueprints, 0, 1e12), wrenches: clampInt(saved.stock?.wrenches, 0, 1e9) };
  t.exterior = EXTERIOR.map((_, i) => {
    const m = saved.exterior?.[i] ?? {};
    return { level: clampInt(m.level, 0, MODULE_MAX), pct: clampInt(m.pct, 0, 99), target: m.target == null ? null : clampInt(m.target, 0, MODULE_MAX) };
  });
  t.plugins = t.plugins.map((_, n) => {
    const f = saved.plugins?.[n] ?? {};
    return { faction: clampInt(f.faction, 0, PLUGINS.factions.length - 1), slots: PLUGINS.kinds.map((__, k) => cleanPlugin(f.slots?.[k])) };
  });
  return t;
}

// ---------- blueprint discounts ----------

// Mia's Expert Modifier: extra upgrade EXP %. Level 0: not unlocked.
export function skillExp(level, stars) {
  const s = TANK.heroSkill;
  const lv = clampInt(level, 0, s.expByLevel.length);
  if (!lv) return 0;
  return Math.round((s.expByLevel[lv - 1] + s.expByStars[clampInt(stars, 0, s.expByStars.length - 1)]) * 10) / 10;
}

// Rating EXP from modifications and blueprint nodes.
export function ratingExp(tank) {
  let exp = 0;
  MODS.forEach((m, i) => {
    if (tank.subs[i]) exp += m.rating[tank.subs[i] - 1];
    for (const n of m.nodes.slice(0, nodesDone(tank, i))) exp += n.rating;
  });
  for (const n of TANK.finalNodes.slice(0, tank.finalNodes)) exp += n.rating;
  return exp;
}

// The rating earned: each rank takes `exp` more than the one before.
export function earnedRating(tank) {
  const exp = ratingExp(tank);
  let rank = 0;
  let need = 0;
  while (rank + 1 < TANK.ratings.length && exp >= need + TANK.ratings[rank + 1].exp) {
    need += TANK.ratings[++rank].exp;
  }
  const next = TANK.ratings[rank + 1];
  return { rank, exp, toNext: next ? need + next.exp - exp : 0, progress: next ? (exp - need) / next.exp : 1 };
}

export const ratingIndex = (tank) => tank.rating ?? earnedRating(tank).rank;

// Everything that makes upgrades cheaper.
export function discounts(tank) {
  const rating = TANK.ratings[ratingIndex(tank)];
  const skill = skillExp(tank.skill.level, tank.skill.stars);
  return { rating, discount: rating.discount, skill, expBonus: rating.expBonus + skill, license: tank.license };
}

// Blueprints one upgrade costs at `level`, after the rating's discount.
export function blueprintsPerUpgrade(level, discount = 0) {
  return Math.max(1, Math.floor((1 - discount / 100) * TANK.upgrade.blueprintsPerUpgrade[level]));
}

// Upgrades and blueprints from `from` to `to`, level by level. Each upgrade
// gives EXP (more with the rating, the skill and the license); EXP past a
// level carries into the next. With the license the EXP is its average crit,
// so those numbers are estimates.
export function upgradePlan(from, to, { discount = 0, expBonus = 0, license = false } = {}) {
  const u = TANK.upgrade;
  const rows = [];
  let carry = 0;
  let upgrades = 0;
  let blueprints = 0;
  for (let L = clampInt(from, 0, MAX_LEVEL); L < clampInt(to, 0, MAX_LEVEL); L++) {
    const gain = u.expPerUpgrade[L] * (1 + expBonus / 100) * (license ? TANK.licenseExp : 1);
    const n = Math.max(0, Math.ceil((u.exp[L] - carry) / gain - 1e-9));
    carry += n * gain - u.exp[L];
    const each = blueprintsPerUpgrade(L, discount);
    upgrades += n;
    blueprints += n * each;
    rows.push({ level: L + 1, upgrades: n, each, blueprints: n * each, total: blueprints, upgradesTotal: upgrades, power: u.power[L + 1], heroBonus: u.heroBonus[L + 1] });
  }
  return { rows, upgrades, blueprints };
}

export const planFor = (tank, from = tank.level, to = tank.target ?? MAX_LEVEL) => upgradePlan(from, to, discounts(tank));

// The highest level `budget` blueprints reach from the tank's level.
export function levelWithBlueprints(tank, budget) {
  const { rows } = planFor(tank, tank.level, MAX_LEVEL);
  let reached = tank.level;
  let spent = 0;
  for (const r of rows) {
    if (r.total > budget) break;
    reached = r.level;
    spent = r.total;
  }
  const next = rows.find((r) => r.level === reached + 1);
  return { level: reached, spent, left: budget - spent, nextNeeds: next ? next.total - spent : 0 };
}

// ---------- modifications and nodes ----------

const maxed = (tank, i) => tank.subs[i] >= MODS[i].subLevels;
// A started modification had all its nodes done.
export const nodesDone = (tank, i) => (tank.subs[i] > 0 ? NODES_PER_MOD : tank.nodes[i]);

// Why the next node before modification `i` can't be done, or null.
export function nodeBlocker(tank, i) {
  if (nodesDone(tank, i) >= NODES_PER_MOD) return "done";
  if (i > 0 && !maxed(tank, i - 1)) return `Finish ${MODS[i - 1].name} first`;
  const node = MODS[i].nodes[nodesDone(tank, i)];
  if (tank.level < node.level) return `Vehicle Lv ${node.level}`;
  return null;
}

export function finalNodeBlocker(tank) {
  if (tank.finalNodes >= TANK.finalNodes.length) return "done";
  if (!maxed(tank, MODS.length - 1)) return `Finish ${MODS.at(-1).name} first`;
  if (tank.level < FINAL_LEVEL) return `Vehicle Lv ${FINAL_LEVEL}`;
  return null;
}

// Why modification `i` can't take its next sub-level, or null.
export function modBlocker(tank, i) {
  const m = MODS[i];
  if (maxed(tank, i)) return "maxed";
  if (tank.level < m.level) return `Vehicle Lv ${m.level}`;
  if (i > 0 && !maxed(tank, i - 1)) return `Finish ${MODS[i - 1].name} first`;
  if (nodesDone(tank, i) < NODES_PER_MOD) return `${NODES_PER_MOD - nodesDone(tank, i)} blueprint node${NODES_PER_MOD - nodesDone(tank, i) > 1 ? "s" : ""} first`;
  return null;
}

export const wrenchesLeft = (tank, i) => (MODS[i].subLevels - tank.subs[i]) * MODS[i].wrenches;

// The modification being worked on: the first one not maxed.
export const currentMod = (tank) => {
  const i = MODS.findIndex((m, n) => tank.subs[n] < m.subLevels);
  return i < 0 ? null : i;
};

// Spend `budget` wrenches in order from the current modification. Stops at a
// level, node or wrench gate. Returns the sub-levels each modification would reach.
export function spendWrenches(tank, budget) {
  const subs = [...tank.subs];
  let left = budget;
  let stop = null;
  for (let i = 0; i < MODS.length && !stop; i++) {
    const m = MODS[i];
    if (subs[i] >= m.subLevels) continue;
    if (tank.level < m.level) stop = { mod: i, why: `Vehicle Lv ${m.level}` };
    else if (nodesDone({ ...tank, subs }, i) < NODES_PER_MOD) stop = { mod: i, why: "Blueprint nodes" };
    while (!stop && subs[i] < m.subLevels) {
      if (left < m.wrenches) stop = { mod: i, why: "Wrenches" };
      else {
        left -= m.wrenches;
        subs[i]++;
      }
    }
  }
  return { subs, spent: budget - left, left, stop };
}

// ---------- forms (the vehicle's look) ----------

// The form the vehicle shows with these modifications.
export function formIndex(subs) {
  let form = 0;
  TANK.forms.forEach((f, n) => {
    if (f.mod != null && subs[f.mod] >= f.sub) form = n;
  });
  return form;
}

// Vehicle level and wrenches from zero to each form.
export const FORM_STEPS = TANK.forms.map((f, n) => {
  if (f.mod == null) return { ...f, index: n, level: 0, wrenches: 0 };
  const mods = MODS.slice(0, f.mod + 1);
  return {
    ...f,
    index: n,
    level: MODS[f.mod].level,
    wrenches: mods.reduce((s, m, k) => s + m.wrenches * (k === f.mod ? f.sub : m.subLevels), 0),
    nodeBlueprints: mods.flatMap((m) => m.nodes).reduce((s, x) => s + x.blueprints, 0),
  };
});

// ---------- exterior modules ----------

// The percent of EXP toward the next level that counts: only orange and red
// levels below the top take EXP that way (lower levels merge two equal modules).
export function modulePct(i, m) {
  const L = m.level ? EXTERIOR[i].levels[m.level - 1] : null;
  return L?.perPct && m.level < MODULE_MAX ? clampInt(m.pct, 0, 99) : 0;
}

// A module's look, power and troop bonuses at its level and EXP percent, or null
// when the slot is empty. Each percent adds `perPct` and `pctPower`; the steps at
// 25/50/75% add more (100% is the next level).
export function moduleStats(i, m) {
  const slot = EXTERIOR[i];
  if (!m.level) return null;
  const L = slot.levels[m.level - 1];
  const pct = modulePct(i, m);
  let power = L.power + (L.pctPower ?? 0) * pct;
  const values = L.values.map((v, k) => v + (L.perPct?.[k] ?? 0) * pct);
  L.steps?.at.forEach((at, w) => {
    if (pct < at) return;
    power += L.steps.power[w];
    if (L.steps.effect < values.length) values[L.steps.effect] += L.steps.values[w];
  });
  return {
    color: L.color, image: slot.images[L.color], power, pct,
    effects: values.map((v, k) => ({ ...slot.effects[k], value: Math.round(v * 100) / 100 })),
  };
}

// EXP from the module's level and percent to `target`.
export function moduleExp(i, m, target = m.target ?? MODULE_MAX) {
  const slot = EXTERIOR[i];
  const to = clampInt(target, 0, MODULE_MAX);
  let exp = 0;
  for (let lv = Math.max(1, m.level); lv < to; lv++) exp += slot.levels[lv - 1].exp;
  const have = m.level >= 1 && m.level < to ? Math.ceil((modulePct(i, m) * slot.levels[m.level - 1].exp) / 100) : 0;
  return Math.max(0, exp - have);
}

// The same EXP as modules to feed: how many of Lv 1, Lv 2, ... up to the
// module's own level, until one is enough.
export function moduleFeed(i, m, target = m.target ?? MODULE_MAX) {
  const exp = moduleExp(i, m, target);
  const out = [];
  if (!exp) return out;
  for (let lv = 1; lv <= Math.max(1, Math.min(m.level, target - 1, MODULE_MAX - 1)); lv++) {
    const feed = EXTERIOR[i].levels[lv - 1].feed;
    if (feed <= 0) continue;
    const count = Math.ceil(exp / feed);
    out.push({ level: lv, count });
    if (count <= 1) break;
  }
  return out;
}

function exteriorTotals(tank) {
  const effects = new Map();
  let power = 0;
  EXTERIOR.forEach((_, i) => {
    const st = moduleStats(i, tank.exterior[i]);
    if (!st) return;
    power += st.power;
    st.effects.forEach((e) => addEffect(effects, e));
  });
  return { power, effects: [...effects.values()] };
}

// ---------- tactical plugins ----------

const pluginIndex = (g, p) => Math.min(p.stars * 8 + p.step, g.plugins[0].power.length - 1);

// Plugin `kind`'s power, hero bonus (its faction's heroes, ATK or DEF) and troop
// bonus (orange only), or null for an empty slot.
export function pluginStats(kind, p) {
  if (!p) return null;
  const g = pluginGrade(p.grade);
  const d = g.plugins[kind];
  const n = pluginIndex(g, p);
  return {
    name: d.name, image: d.image, power: d.power[n] ?? 0, hero: d.hero[n] ?? 0, stat: PLUGINS.kinds[kind].stat,
    troop: d.troop ? { label: d.troop.label, unit: d.troop.unit, value: d.troop.values[n] ?? 0 } : null,
  };
}

// The star count to plan for: the chosen target, at least the next star once a step is done.
export function pluginTarget(p) {
  const max = pluginGrade(p.grade).maxStars;
  return Math.min(max, Math.max(p.stars + (p.step > 0 ? 1 : 0), p.target ?? max));
}

// EXP, copies of the same plugin, and materials from the plugin's stars and step to `target` stars.
export function pluginCost(p, target = pluginTarget(p)) {
  const g = pluginGrade(p.grade);
  const end = Math.min(target, g.maxStars) * 8;
  let exp = 0;
  let dupes = 0;
  const materials = {};
  for (let r = p.stars * 8 + p.step; r < end && r < g.costs.length; r++) {
    const [e, d, mat, amount] = g.costs[r];
    exp += e;
    dupes += d;
    if (mat) materials[mat] = (materials[mat] ?? 0) + amount;
  }
  return { exp, dupes, materials };
}

// Resonance needs all four plugins orange; its strength follows the lowest star count.
export function formationResonance(f) {
  if (f.slots.some((p) => !p || p.grade !== 5)) return null;
  return Math.min(...f.slots.map((p) => p.stars));
}
export const resonanceBonus = (stars) => (stars == null ? 0 : PLUGINS.resonance[Math.min(stars, PLUGINS.resonance.length - 1)]);

// Per formation: power, its faction's hero ATK and DEF, troop bonuses and
// resonance. `resonance` adds up every formation's, as wild-hoggs.com does;
// whether the game stacks them is not confirmed.
export function pluginTotals(tank) {
  let power = 0;
  let resonance = 0;
  const formations = tank.plugins.map((f) => {
    let fp = 0;
    const hero = { ATK: 0, DEF: 0 };
    const troops = new Map();
    f.slots.forEach((p, k) => {
      const st = pluginStats(k, p);
      if (!st) return;
      fp += st.power;
      hero[st.stat] += st.hero;
      if (st.troop) addEffect(troops, st.troop);
    });
    const stars = formationResonance(f);
    power += fp;
    resonance += resonanceBonus(stars);
    return { power: fp, hero, troops: [...troops.values()], resonance: stars, resonanceBonus: resonanceBonus(stars), used: f.slots.some(Boolean) };
  });
  return { power, resonance, formations };
}

// ---------- totals ----------

function addEffect(map, { label, value, unit }) {
  const e = map.get(label) || { label, value: 0, unit };
  e.value = Math.round((e.value + value) * 100) / 100;
  map.set(label, e);
}

export function tankTotals(tank) {
  const effects = new Map();
  let modPower = 0;
  let nodePower = 0;
  let wrenchesSpent = 0;
  let nodeBlueprints = 0;
  const hero = { [HERO_ATK]: TANK.upgrade.heroBonus[tank.level], [HERO_DEF]: TANK.upgrade.heroBonus[tank.level] };
  MODS.forEach((m, i) => {
    const sub = tank.subs[i];
    for (const n of m.nodes.slice(0, nodesDone(tank, i))) {
      nodePower += n.power;
      nodeBlueprints += n.blueprints;
      addEffect(effects, n.effect);
    }
    if (!sub) return;
    modPower += m.power[sub - 1];
    wrenchesSpent += sub * m.wrenches;
    hero[m.heroStat] = (hero[m.heroStat] || 0) + m.hero[sub - 1];
    const phase = m.phases.filter((p) => p.sub <= sub).at(-1);
    for (const e of phase?.effects || []) addEffect(effects, e);
  });
  for (const n of TANK.finalNodes.slice(0, tank.finalNodes)) {
    nodePower += n.power;
    nodeBlueprints += n.blueprints;
    addEffect(effects, n.effect);
  }
  const exterior = exteriorTotals(tank);
  for (const e of exterior.effects) addEffect(effects, e);
  const plugins = pluginTotals(tank);
  hero[HERO_ATK] += plugins.resonance;
  hero[HERO_DEF] += plugins.resonance;
  const started = modPower > 0 || nodePower > 0;
  const upgradePower = TANK.upgrade.power[tank.level];
  const power = upgradePower + modPower + nodePower + (started ? TANK.startPower : 0) + exterior.power + plugins.power;
  return {
    power, upgradePower, modPower: modPower + (started ? TANK.startPower : 0), nodePower,
    exteriorPower: exterior.power, pluginPower: plugins.power, resonance: plugins.resonance, plugins,
    hero, effects: [...effects.values()].sort((a, b) => a.label.localeCompare(b.label)),
    wrenchesSpent, wrenchesLeft: TANK.totals.wrenches - wrenchesSpent,
    nodeBlueprints, nodeBlueprintsLeft: TANK.totals.nodeBlueprints - nodeBlueprints,
    form: formIndex(tank.subs),
  };
}
