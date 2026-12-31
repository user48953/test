// Heroes: stats, power and upgrade costs by level, stars, skills and exclusive
// weapon; hero equipment (enhance, promote, forge); and formation suggestions.
// The numbers come from src/hero-data.js; the formulas follow the wild-hoggs.com
// hero and equipment planners.

import { HERO_DATA, EQUIPMENT } from "./hero-data.js";

export { HERO_DATA, EQUIPMENT };
export const HEROES = HERO_DATA.heroes;
export const HERO_BY_ID = Object.fromEntries(HEROES.map((h) => [h.id, h]));
export const FACTIONS = HERO_DATA.factions;
export const FACTION_IDS = ["blood-rose", "wings-of-dawn", "guard-of-order"];
export const MAX_LEVEL = HERO_DATA.maxLevel; // 175
export const STAR_STEPS = 25; // 5 stars, 5 steps each
export const AWAKEN_STEPS = 51; // 25, then the awakening (26), then 5 more stars of 5 steps
export const WEAPON_MAX = 25;
export const WEAPON_STAR_STEP = 10; // the exclusive weapon unlocks at 2 stars
export const SLOTS = 4;
export const FORMATIONS = 3;
export const FRONT = 2; // a formation is 2 heroes in front, 3 behind
export const FORMATION_SIZE = 5;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v)) || 0));
const sum = (list, from, to) => {
  let s = 0;
  for (let i = Math.max(0, from); i < to; i++) s += list[i] ?? 0;
  return s;
};

// Who beats whom (lastz.gg formation guide): each faction's troops counter one other.
// Each hero of a formation's own faction adds 5% to its score when the planner
// compares teams (one guide reports about +5% troop ATK and DEF per matching hero).
export const FACTION_SCORE = 0.05;

export const COUNTERS = { "wings-of-dawn": "blood-rose", "blood-rose": "guard-of-order", "guard-of-order": "wings-of-dawn" };
export const counteredBy = (f) => FACTION_IDS.find((x) => COUNTERS[x] === f);

// ---------- one hero's progress ----------

export const maxStars = (hero) => (hero.awaken ? AWAKEN_STEPS : STAR_STEPS);
export const skillMax = (hero, n) => hero.skills[n]?.max ?? 30;
export const bookColor = (hero) => (hero.grade === "B" ? "Blue" : hero.grade === "A" ? "Purple" : "Orange");

// Stars as the game shows them: 0–25 steps are five stars of five steps each,
// then (awakening heroes only) step 26 awakens and 27–51 are five more stars.
export function starLabel(st) {
  if (st > STAR_STEPS) {
    const a = st - 26;
    return `5★ · awakened ${Math.floor(a / 5)}★${a % 5 ? ` (${a % 5}/5)` : ""}`;
  }
  return `${Math.floor(st / 5)}★${st % 5 ? ` (${st % 5}/5)` : ""}`;
}

// The highest skill level the stars allow: 1 at 0★, 5 per star up to 20 at 4★,
// 30 at 5★, then one more per awakening step up to 55.
export function skillCap(st) {
  if (st > STAR_STEPS) return 30 + Math.max(0, st - 26);
  const n = Math.floor(st / 5);
  return n >= 5 ? 30 : n === 0 ? 1 : n * 5;
}

// Stars needed for a skill level (the reverse of skillCap).
export function starsForSkill(level) {
  if (level <= 1) return 0;
  if (level <= 20) return Math.ceil(level / 5) * 5;
  if (level <= 30) return 25;
  return 26 + (level - 30);
}

export const hqForLevel = (lv) => Math.ceil(lv / 5);

export function emptyProgress() {
  return { lv: 1, st: 0, sk: [1, 1, 1], wp: 0 };
}

export function cleanProgress(hero, p) {
  const st = clamp(p?.st, 0, maxStars(hero));
  const cap = skillCap(st);
  const lv = clamp(p?.lv, 1, MAX_LEVEL);
  return {
    lv,
    st,
    sk: [0, 1, 2].map((n) => Math.min(clamp(p?.sk?.[n] ?? 1, 1, skillMax(hero, n)), Math.max(1, cap))),
    wp: hero.weapon && st >= WEAPON_STAR_STEP ? clamp(p?.wp, 0, WEAPON_MAX) : 0,
  };
}

export function maxProgress(hero) {
  return { lv: MAX_LEVEL, st: maxStars(hero), sk: [0, 1, 2].map((n) => skillMax(hero, n)), wp: hero.weapon ? WEAPON_MAX : 0 };
}

// The ATK and power the outfits in `owned` (ids) add to a hero.
export function outfitTotals(hero, owned = []) {
  const have = hero.outfits.filter((o) => owned.includes(o.id));
  return { atk: have.reduce((s, o) => s + o.atk, 0), power: have.reduce((s, o) => s + o.power, 0), count: have.length };
}

// ATK, DEF and troop capacity from level, stars and exclusive weapon (plus the
// flat ATK/DEF of worn equipment and the ATK of owned outfits, when given).
export function heroStats(hero, p, gear = { atk: 0, def: 0 }, outfitAtk = 0) {
  const q = hero.quality - 1;
  const lv = clamp(p.lv, 1, MAX_LEVEL) - 1;
  const st = clamp(p.st, 0, AWAKEN_STEPS);
  const L = HERO_DATA.levelStats;
  const S = HERO_DATA.starStats;
  const w = hero.weapon ? hero.weapon.stats[Math.min(p.wp, hero.weapon.stats.length - 1)] : [0, 0];
  return {
    atk: Math.round(L.atk[q][lv] * hero.atkFactor + S.atk[q][st] + w[0]) + Math.round(gear.atk || 0) + outfitAtk,
    def: Math.round(L.def[q][lv] * hero.defFactor + S.def[q][st] + w[1]) + Math.round(gear.def || 0),
    troops: L.troops[q][lv] + S.troops[q][st],
  };
}

// Hero power as the game adds it up: level, stars, skills (with the exclusive
// talent), weapon, equipment and outfits. Buildings, research, the tank and Hall
// of Honor add more in the game; they aren't counted here.
export function heroPower(hero, p, gearPower = 0, outfitPower = 0) {
  const { atkDef, troops, skillCurves } = HERO_DATA.power;
  const q = hero.quality - 1;
  const lv = clamp(p.lv, 1, MAX_LEVEL) - 1;
  const st = clamp(p.st, 0, AWAKEN_STEPS);
  const L = HERO_DATA.levelStats;
  const S = HERO_DATA.starStats;
  const level = (L.atk[q][lv] + L.def[q][lv]) * atkDef + L.troops[q][lv] * troops;
  const stars = (S.atk[q][st] + S.def[q][st]) * atkDef + S.troops[q][st] * troops;
  const step = st + 1;
  let skills = 0;
  hero.skills.forEach((s, n) => {
    if (p.lv < s.level) return;
    const curve = byStep(skillCurves[s.curve], step);
    skills += curve[Math.max(1, Math.min(p.sk[n] ?? 1, curve.length)) - 1] ?? 0;
  });
  const pa = hero.passive;
  if (pa.power.length && p.lv >= pa.level && step >= pa.step) skills += byStep(pa.power, step);
  const weapon = hero.weapon ? hero.weapon.power[Math.min(p.wp, hero.weapon.power.length - 1)] ?? 0 : 0;
  const equipment = Math.round(gearPower);
  const outfits = outfitPower;
  return { level, stars, skills, weapon, equipment, outfits, total: level + stars + skills + weapon + equipment + outfits };
}

// The last [fromStep, value] entry that applies at this star step.
function byStep(list, step) {
  let out = list[0]?.[1];
  for (const [from, v] of list) if (step >= from) out = v;
  return out;
}

// What it takes to go from `a` to `b` (missing parts of `b` count as `a`).
export function heroCost(hero, a, b, { recruited = true } = {}) {
  const C = HERO_DATA.costs;
  const stA = Math.min(a.st, STAR_STEPS);
  const stB = Math.min(Math.max(b.st, a.st), STAR_STEPS);
  const skills = [0, 1, 2].map((n) => sum(C.books, (a.sk[n] ?? 1) - 1, Math.max(a.sk[n] ?? 1, b.sk[n] ?? 1) - 1));
  return {
    exp: sum(HERO_DATA.exp, a.lv, Math.max(a.lv, b.lv)),
    hq: hqForLevel(Math.max(a.lv, b.lv)),
    medals: sum(C.medals, stA, stB) + (recruited ? 0 : C.recruitMedals),
    awaken: hero.awaken ? sum(C.awaken, Math.max(0, a.st - STAR_STEPS), Math.max(0, Math.max(a.st, b.st) - STAR_STEPS)) : 0,
    books: skills.reduce((x, y) => x + y, 0),
    booksBySkill: skills,
    weaponShards: hero.weapon ? sum(C.weaponShards, a.wp, Math.max(a.wp, b.wp)) : 0,
  };
}

// Why a goal can't be reached as set, if it can't.
export function goalNotes(hero, goal) {
  const notes = [];
  const cap = skillCap(goal.st);
  goal.sk.forEach((lv, n) => {
    if (lv > cap) notes.push(`${hero.skills[n]?.name ?? `Skill ${n + 1}`} Lv ${lv} needs ${starLabel(starsForSkill(lv))}.`);
    if (lv > 1 && goal.lv < (hero.skills[n]?.level ?? 1)) notes.push(`${hero.skills[n].name} unlocks at hero Lv ${hero.skills[n].level}.`);
  });
  if (goal.wp > 0 && goal.st < WEAPON_STAR_STEP) notes.push("The exclusive weapon unlocks at 2★.");
  return notes;
}

// ---------- equipment ----------

const ITEM_BY_ID = Object.fromEntries(EQUIPMENT.items.map((i) => [i.id, i]));
export const itemFor = (slot, quality) => EQUIPMENT.items.find((i) => i.slot === slot && i.quality === quality) || null;
export const PROMOTE_STEPS = EQUIPMENT.promote.steps.length; // 30: 5 stars × 6 steps
export const FORGE_STEPS = EQUIPMENT.forge.steps.length; // 6, the last is MAX (red)
export const ORANGE = 5;

export function emptyPiece() {
  return { q: 0, lv: 0, pr: 0, my: 0 }; // q 0 = nothing worn
}

// The highest enhance level right now: blue 20, purple 30, orange 50 plus 5 per
// promotion star plus 25 at MAX forge.
export function pieceCap(piece) {
  const e = EQUIPMENT.enhance[piece.q];
  if (!e) return 0;
  if (piece.q !== ORANGE) return e.max;
  return e.max + (EQUIPMENT.promote.extraLevels[piece.pr] ?? 0) + (piece.my >= FORGE_STEPS ? EQUIPMENT.forge.extraLevels : 0);
}

export function pieceMaxCap(q) {
  const e = EQUIPMENT.enhance[q];
  if (!e) return 0;
  return q === ORANGE ? e.max + EQUIPMENT.promote.extraLevels.at(-1) + EQUIPMENT.forge.extraLevels : e.max;
}

// What a piece's level, promotion and forge can be set to, given the other two:
// promoting needs Lv 20, and each forge step needs a level and promotion stars.
// Levels and steps already reached can't drop below what the later ones needed.
export function pieceLimits(piece) {
  const steps = EQUIPMENT.forge.steps;
  const done = steps.slice(0, piece.my);
  const lvMin = Math.max(piece.pr > 0 ? EQUIPMENT.promote.fromLevel : 0, ...done.map((s) => s.level));
  const prMin = Math.max(0, ...done.map((s) => s.promoteSteps));
  let myMax = piece.my;
  while (myMax < FORGE_STEPS && piece.lv >= steps[myMax].level && piece.pr >= steps[myMax].promoteSteps) myMax++;
  return {
    lvMin: Math.min(lvMin, pieceCap(piece)),
    lvMax: pieceCap(piece),
    prMin,
    prMax: piece.q !== ORANGE ? 0 : piece.lv >= EQUIPMENT.promote.fromLevel ? PROMOTE_STEPS : piece.pr,
    myMin: 0,
    myMax: piece.q !== ORANGE ? 0 : myMax,
  };
}

export function cleanPiece(slot, p) {
  const q = [2, 3, 4, 5].includes(p?.q) ? p.q : 0;
  if (!q) return emptyPiece();
  const piece = { q, lv: 0, pr: q === ORANGE ? clamp(p.pr, 0, PROMOTE_STEPS) : 0, my: q === ORANGE ? clamp(p.my, 0, FORGE_STEPS) : 0 };
  // Raise level and promotion to what the forge and promotion steps needed.
  const need = pieceLimits({ ...piece, lv: 0 });
  piece.pr = Math.max(piece.pr, need.prMin);
  piece.lv = clamp(Math.max(p.lv, pieceLimits(piece).lvMin), 0, pieceCap(piece));
  return piece;
}

export const pieceName = (slot, piece) => itemFor(slot, piece.q)?.name ?? "Empty";
export const pieceQuality = (piece) => (piece.q === ORANGE && piece.my >= FORGE_STEPS ? 6 : piece.q);

// Stats (effect id → value) and power of a worn piece.
export function pieceStats(slot, piece) {
  if (!piece.q) return { effects: [], power: 0, atk: 0, def: 0 };
  const table = EQUIPMENT.stats[`${piece.q}${slot}`];
  const row = table.values[Math.min(piece.lv, table.values.length - 1)];
  const boost = 1 + (piece.my > 0 ? EQUIPMENT.forge.boost[piece.my - 1] / 100 : 0);
  const out = new Map();
  table.effects.forEach((e, n) => out.set(e, row[n] * boost));
  let power = table.power[Math.min(piece.lv, table.power.length - 1)] * boost;
  if (piece.q === ORANGE && piece.pr > 0) {
    const promo = EQUIPMENT.promote.stats[slot];
    const v = promo.values[piece.pr - 1];
    promo.effects.forEach((e, n) => out.set(e, (out.get(e) ?? 0) + v[n]));
    power += promo.power[piece.pr - 1];
  }
  const effects = [...out].map(([id, v]) => ({ id, name: EQUIPMENT.effects[id]?.name ?? String(id), pct: !!EQUIPMENT.effects[id]?.pct, value: +v.toFixed(2) }));
  const flat = (name) => Math.round(effects.find((e) => e.name === name && !e.pct)?.value ?? 0);
  return { effects, power: Math.round(power), atk: flat("Hero ATK"), def: flat("Hero DEF") };
}

// Everything a hero's four pieces add.
export function gearTotals(pieces) {
  const effects = new Map();
  let power = 0;
  let atk = 0;
  let def = 0;
  pieces.forEach((piece, i) => {
    const s = pieceStats(i + 1, piece);
    power += s.power;
    atk += s.atk;
    def += s.def;
    for (const e of s.effects) {
      const key = `${e.name}|${e.pct}`;
      effects.set(key, { name: e.name, pct: e.pct, value: (effects.get(key)?.value ?? 0) + e.value });
    }
  });
  return { power, atk, def, effects: [...effects.values()].map((e) => ({ ...e, value: +e.value.toFixed(2) })) };
}

// Materials to take a piece from `a` to `b` (same quality): enhancement alloy,
// promotion (power cores, zent, spare orange pieces) and forging.
export function pieceCost(a, b) {
  const out = { alloy: 0, cores: 0, zent: 0, spares: 0, stones: 0, pulse: 0, electricity: 0 };
  if (!a.q || a.q !== b.q) return out;
  const e = EQUIPMENT.enhance[a.q];
  if (e) out.alloy = sum(e.alloy, a.lv, Math.max(a.lv, b.lv));
  if (a.q === ORANGE) {
    for (const s of EQUIPMENT.promote.steps.slice(a.pr, Math.max(a.pr, b.pr))) {
      out.cores += s.cores;
      out.zent += s.zent;
      out.spares += s.spares;
    }
    for (const s of EQUIPMENT.forge.steps.slice(a.my, Math.max(a.my, b.my))) {
      out.stones += s.stones;
      out.pulse += s.pulse;
      out.electricity += s.electricity;
    }
  }
  return out;
}

// The best the piece can become at its quality.
export function maxPiece(piece) {
  if (!piece.q) return piece;
  if (piece.q !== ORANGE) return { ...piece, lv: pieceMaxCap(piece.q) };
  return { q: ORANGE, lv: pieceMaxCap(ORANGE), pr: PROMOTE_STEPS, my: FORGE_STEPS };
}

// What blocks the next promotion or forge step, if anything.
export function promoteBlocker(piece) {
  if (piece.q !== ORANGE) return "Only orange pieces can be promoted";
  if (piece.pr >= PROMOTE_STEPS) return "maxed";
  if (piece.lv < EQUIPMENT.promote.fromLevel) return `Enhance to Lv ${EQUIPMENT.promote.fromLevel} first`;
  return null;
}

export function forgeBlocker(piece) {
  if (piece.q !== ORANGE) return "Only orange pieces can be forged";
  const step = EQUIPMENT.forge.steps[piece.my];
  if (!step) return "maxed";
  const stars = step.promoteSteps / 6;
  if (piece.lv < step.level || piece.pr < step.promoteSteps) return `Needs Lv ${step.level} and ${stars}★ promotion`;
  return null;
}

// ---------- the saved roster ----------

// Saved state: per hero `{owned, now, goal, gear: [4 pieces], outfits: [ids]}`, formations
// as hero ids (null for an empty slot), front row first, `bag`: spare pieces
// nobody wears, `{id, slot, q, lv, pr, my}`, and `withGear`: whether formation
// suggestions count the equipment each hero wears now.
export function emptyRoster() {
  return { heroes: {}, formations: Array.from({ length: FORMATIONS }, () => Array(FORMATION_SIZE).fill(null)), bag: [], withGear: false };
}

export function heroEntry(roster, id) {
  return roster.heroes[id] || null;
}

export function loadRoster(saved) {
  const out = emptyRoster();
  if (!saved || typeof saved !== "object") return out;
  for (const hero of HEROES) {
    const s = saved.heroes?.[hero.id];
    if (!s) continue;
    const now = cleanProgress(hero, s.now);
    const goal = cleanProgress(hero, s.goal ?? s.now);
    out.heroes[hero.id] = {
      owned: !!s.owned,
      now,
      goal: { lv: Math.max(now.lv, goal.lv), st: Math.max(now.st, goal.st), sk: goal.sk.map((v, n) => Math.max(v, now.sk[n])), wp: Math.max(now.wp, goal.wp) },
      gear: Array.from({ length: SLOTS }, (_, i) => cleanPiece(i + 1, s.gear?.[i])),
      outfits: hero.outfits.map((o) => o.id).filter((id) => Array.isArray(s.outfits) && s.outfits.includes(id)),
    };
  }
  out.bag = cleanBag(saved.bag);
  out.withGear = saved.withGear === true;
  const seen = new Set();
  (saved.formations || []).slice(0, FORMATIONS).forEach((f, n) => {
    out.formations[n] = Array.from({ length: FORMATION_SIZE }, (_, i) => {
      const id = Array.isArray(f) ? f[i] : null;
      if (!HERO_BY_ID[id] || seen.has(id) || !out.heroes[id]?.owned) return null;
      seen.add(id);
      return id;
    });
  });
  return out;
}

export function ensureEntry(roster, id) {
  if (!roster.heroes[id]) {
    roster.heroes[id] = { owned: false, now: emptyProgress(), goal: emptyProgress(), gear: Array.from({ length: SLOTS }, emptyPiece), outfits: [] };
  }
  return roster.heroes[id];
}

// A hero's current numbers, with equipment and outfits.
export function heroNow(roster, id) {
  const hero = HERO_BY_ID[id];
  const entry = roster.heroes[id];
  const now = entry?.now ?? emptyProgress();
  const gear = gearTotals(entry?.gear ?? []);
  const outfits = outfitTotals(hero, entry?.outfits);
  return { hero, now, gear, outfits, stats: heroStats(hero, now, gear, outfits.atk), power: heroPower(hero, now, gear.power, outfits.power) };
}

// ---------- formations ----------

// Which faction a lineup leans on, and how many of its heroes are in it.
export function lineupFaction(ids) {
  const count = Object.fromEntries(FACTION_IDS.map((f) => [f, 0]));
  for (const id of ids) if (id) count[HERO_BY_ID[id].faction]++;
  const main = FACTION_IDS.reduce((a, b) => (count[b] > count[a] ? b : a));
  return { main: count[main] ? main : null, count };
}

// Placement checks for one formation (ids: front row first).
export function lineupNotes(roster, ids) {
  const notes = [];
  const heroes = ids.map((id) => (id ? HERO_BY_ID[id] : null));
  const filled = heroes.filter(Boolean);
  if (!filled.length) return notes;
  if (filled.length < FORMATION_SIZE) notes.push({ kind: "warn", text: `${FORMATION_SIZE - filled.length} empty slot${filled.length === 4 ? "" : "s"}.` });
  const { main, count } = lineupFaction(ids);
  if (main && count[main] < filled.length) {
    notes.push({ kind: "info", text: `${count[main]} of ${filled.length} heroes are ${FACTIONS[main].name}. More from one faction means a bigger faction bonus.` });
  } else if (main && filled.length === FORMATION_SIZE) {
    notes.push({ kind: "good", text: `All five are ${FACTIONS[main].name}: the full faction bonus.` });
  }
  if (main) notes.push({ kind: "info", text: `Send ${FACTIONS[main].troop} troops with this formation.` });
  heroes.forEach((h, i) => {
    if (!h) return;
    const front = i < FRONT;
    if (front && h.role !== "defense") notes.push({ kind: "warn", text: `${h.name} (${h.role}) is in the front row; defense heroes hold it better.` });
    if (!front && h.role === "defense" && heroes.slice(0, FRONT).some((x) => x && x.role !== "defense")) {
      notes.push({ kind: "warn", text: `${h.name} (defense) is in the back while a non-defense hero is in front: swap them.` });
    }
  });
  return notes;
}

// Picks a five-hero team and places it: two defense heroes for the front row and
// three attack or support heroes for the back, strongest (by power) first, from
// `own` before `others`. Gaps are filled by power; the front row then takes the
// sturdiest (highest DEF) heroes, defense heroes first.
function pickTeam(own, others) {
  const byPower = (a, b) => b.power - a.power || a.id.localeCompare(b.id);
  const isDef = (x) => x.hero.role === "defense";
  const team = [...own.filter(isDef).sort(byPower).slice(0, FRONT), ...own.filter((x) => !isDef(x)).sort(byPower).slice(0, FORMATION_SIZE - FRONT)];
  for (const x of [...own.sort(byPower), ...others.sort(byPower)]) {
    if (team.length >= FORMATION_SIZE) break;
    if (!team.includes(x)) team.push(x);
  }
  const sturdy = (a, b) => isDef(b) - isDef(a) || b.def - a.def || byPower(a, b);
  const front = [...team].sort(sturdy).slice(0, FRONT);
  const back = team.filter((x) => !front.includes(x)).sort(byPower);
  const ids = [...front, ...back].map((x) => x.id);
  while (ids.length < FORMATION_SIZE) ids.push(null);
  return { ids, members: team, power: team.reduce((s, x) => s + x.power, 0) };
}

const candidate = (hero, progress, gear, outfits = { atk: 0, power: 0 }) => {
  const stats = heroStats(hero, progress, gear, outfits.atk);
  return { id: hero.id, hero, power: heroPower(hero, progress, gear?.power ?? 0, outfits.power).total, gear: gear?.power ?? 0, def: stats.def };
};

// Owned heroes as the formation planner ranks them. Power (and the DEF that
// picks the front row) counts level, stars, skills, weapon and outfits. By
// default it leaves out equipment, which can move from hero to hero: gearPlan
// hands it out after the heroes are placed. With `roster.withGear` it adds the
// equipment each hero wears now.
function rankPool(roster) {
  return HEROES.filter((h) => roster.heroes[h.id]?.owned).map((h) => {
    const e = roster.heroes[h.id];
    return candidate(h, e.now, roster.withGear ? gearTotals(e.gear) : undefined, outfitTotals(h, e.outfits));
  });
}

// Suggests formations from owned heroes, one formation at a time: for each
// faction, pick its best team (see pickTeam, topped up from other factions if it
// has fewer than five), then keep the faction whose team scores highest. Each
// same-faction hero adds 5% to the score, so a full faction team beats a slightly
// stronger mixed one. Heroes are used once, ranked as rankPool ranks them.
export function suggestFormations(roster, count = FORMATIONS) {
  const pool = rankPool(roster);
  const used = new Set();
  const out = [];
  for (let f = 0; f < count; f++) {
    const left = pool.filter((x) => !used.has(x.id));
    let best = null;
    for (const faction of FACTION_IDS) {
      const own = left.filter((x) => x.hero.faction === faction);
      const team = pickTeam(own, left.filter((x) => x.hero.faction !== faction));
      const same = team.members.filter((x) => x.hero.faction === faction).length;
      const score = team.power * (1 + FACTION_SCORE * same);
      if (team.members.length && (!best || score > best.score)) best = { ...team, score };
    }
    if (!best) {
      out.push(Array(FORMATION_SIZE).fill(null));
      continue;
    }
    best.members.forEach((x) => used.add(x.id));
    out.push(best.ids);
  }
  return out;
}

// Why each formation looks the way it does, for the formations as they stand
// (suggested or placed by hand). For formation n, the heroes left are the owned
// heroes not in formations 1..n-1. `options` is each faction's best team from
// them, scored the way suggestFormations scores it (rankPool's power, +5% per
// hero of the faction), best first; `pick` is the planner's choice. Each placed
// hero gets a reason code and its rank among the heroes left of its faction and
// group (defense, or attack and support), by power; `gear` is the part of that
// power from equipment (0 unless withGear). `bench` lists owned heroes in no
// formation, with why.
const groupOf = (hero) => (hero.role === "defense" ? "defense" : "other");

export function explainFormations(roster) {
  const cand = new Map(rankPool(roster).map((x) => [x.id, x]));
  const byPower = (a, b) => b.power - a.power || a.id.localeCompare(b.id);
  const used = new Set();
  const formations = roster.formations.map((ids, n) => {
    const left = [...cand.values()].filter((x) => !used.has(x.id));
    const options = FACTION_IDS.map((faction) => {
      const own = left.filter((x) => x.hero.faction === faction);
      const team = pickTeam(own, left.filter((x) => x.hero.faction !== faction));
      const same = team.members.filter((x) => x.hero.faction === faction).length;
      return { faction, ids: team.ids, power: team.power, same, score: Math.round(team.power * (1 + FACTION_SCORE * same)), left: own.length };
    }).filter((o) => o.power > 0).sort((a, b) => b.score - a.score);
    const filled = ids.filter((id) => id && cand.has(id));
    const { main, count } = lineupFaction(filled);
    const power = filled.reduce((sum, id) => sum + cand.get(id).power, 0);
    const same = main ? count[main] : 0;
    const mainLeft = (group) => left.filter((x) => x.hero.faction === main && (!group || groupOf(x.hero) === group));
    const heroes = ids.map((id, i) => {
      const x = id && cand.get(id);
      if (!x) return null;
      const group = groupOf(x.hero);
      const peers = left.filter((y) => y.hero.faction === x.hero.faction && groupOf(y.hero) === group).sort(byPower);
      const front = i < FRONT;
      let reason;
      if (main && x.hero.faction !== main) reason = mainLeft().length > same ? "off-faction" : "top-up";
      else if (front) reason = group === "defense" ? "front-defense" : "front-fill";
      else reason = group === "defense" ? "back-defense" : "back-attack";
      const rank = 1 + peers.filter((y) => y.power > x.power).length;
      const tied = peers.filter((y) => y.power === x.power).length > 1;
      return { id, row: front ? "front" : "back", group, power: x.power, gear: x.gear, def: x.def, rank, tied, of: peers.length, reason };
    });
    const pick = options[0] ?? null;
    const out = {
      n,
      options,
      pick,
      matches: !!pick && pick.ids.map((id) => id ?? "").join() === ids.map((id) => id ?? "").join(),
      current: { faction: main, power, same, score: Math.round(power * (1 + FACTION_SCORE * same)) },
      mainLeft: main ? { all: mainLeft().length, defense: mainLeft("defense").length, other: mainLeft("other").length } : null,
      // Heroes of the main faction still free when this formation was filled, not placed in it.
      spare: main ? mainLeft().filter((x) => !filled.includes(x.id)).sort(byPower).map((x) => x.id) : [],
      heroes,
    };
    filled.forEach((id) => used.add(id));
    return out;
  });
  const mains = formations.map((f) => f.current.faction);
  const bench = [...cand.values()].filter((x) => !used.has(x.id)).sort(byPower).map((x) => {
    const n = mains.indexOf(x.hero.faction);
    if (n < 0) return { id: x.id, power: x.power, gear: x.gear, reason: "faction" };
    const group = groupOf(x.hero);
    const f = roster.formations[n].filter(Boolean);
    const stronger = f.filter((id) => groupOf(HERO_BY_ID[id]) === group && cand.get(id).power >= x.power).length;
    const reason = f.length < FORMATION_SIZE ? "room" : stronger ? "outranked" : "weaker-pick";
    return { id: x.id, power: x.power, gear: x.gear, reason, n, group, stronger };
  });
  return { formations, bench, withGear: !!roster.withGear };
}

// The strongest five of each faction with every hero fully upgraded (no
// equipment): a reference for which heroes to build and where they stand.
export function idealLineups() {
  return FACTION_IDS.map((faction) => {
    const own = HEROES.filter((h) => h.faction === faction).map((h) => candidate(h, maxProgress(h)));
    const team = pickTeam(own, []);
    return { faction, ids: team.ids, power: team.power };
  });
}

// ---------- equipment inventory ----------

export const BAG_MAX = 200; // spare pieces you can add by hand
const BAG_KEEP = 1000; // the most a saved bag keeps (applying a plan can add to it)
export const ATK_SLOTS = [1, 2]; // Firearms and Helmet lean to ATK; Armor and Combat Boots to DEF

const bagPiece = ({ q, lv, pr, my }) => ({ q, lv, pr, my });

function cleanBag(saved) {
  if (!Array.isArray(saved)) return [];
  const ids = new Set();
  const out = [];
  for (const p of saved.slice(0, BAG_KEEP)) {
    const slot = Number(p?.slot);
    if (!Number.isInteger(slot) || slot < 1 || slot > SLOTS) continue;
    const piece = cleanPiece(slot, p);
    if (!piece.q) continue;
    let id = Number.isInteger(p.id) && p.id > 0 && !ids.has(p.id) ? p.id : 0;
    out.push({ id, slot, ...piece });
    if (id) ids.add(id);
  }
  let next = Math.max(0, ...ids) + 1;
  for (const p of out) if (!p.id) p.id = next++;
  return out;
}

const nextBagId = (roster) => Math.max(0, ...roster.bag.map((p) => p.id)) + 1;

// Every piece you have: worn by an owned hero (key `h-<hero>-<slot>`) or spare
// in the bag (key `b-<id>`), with its stats and power.
export function inventory(roster) {
  const out = [];
  for (const h of HEROES) {
    const e = roster.heroes[h.id];
    if (!e?.owned) continue;
    e.gear.forEach((p, i) => {
      if (p.q) out.push({ key: `h-${h.id}-${i + 1}`, slot: i + 1, piece: p, wearer: h.id });
    });
  }
  for (const p of roster.bag ?? []) out.push({ key: `b-${p.id}`, slot: p.slot, piece: bagPiece(p), wearer: null });
  return out.map((x) => ({ ...x, stats: pieceStats(x.slot, x.piece) }));
}

export function inventoryTotals(roster) {
  const all = inventory(roster);
  const worn = all.filter((x) => x.wearer).length;
  return { count: all.length, worn, spare: all.length - worn, power: all.reduce((s, x) => s + x.stats.power, 0) };
}

// Adds a spare piece; returns its key, or null when the bag is full.
export function addSpare(roster, slot, piece) {
  roster.bag ??= [];
  if (roster.bag.length >= BAG_MAX) return null;
  const clean = cleanPiece(slot, piece);
  if (!clean.q) return null;
  const id = nextBagId(roster);
  roster.bag.push({ id, slot, ...clean });
  return `b-${id}`;
}

// Finds a piece by key: where it lives, so it can be changed or moved.
function locate(roster, key) {
  const m = /^h-(.+)-([1-4])$/.exec(key);
  if (m) {
    const e = roster.heroes[m[1]];
    const slot = Number(m[2]);
    return e?.gear[slot - 1]?.q ? { slot, wearer: m[1], piece: e.gear[slot - 1] } : null;
  }
  const b = /^b-(\d+)$/.exec(key);
  const i = b ? (roster.bag ?? []).findIndex((p) => p.id === Number(b[1])) : -1;
  return i >= 0 ? { slot: roster.bag[i].slot, wearer: null, index: i, piece: bagPiece(roster.bag[i]) } : null;
}

// Changes a piece's quality, level, promotion or forge, wherever it is.
export function setInventoryPiece(roster, key, patch) {
  const at = locate(roster, key);
  if (!at) return;
  const piece = cleanPiece(at.slot, { ...at.piece, ...patch });
  if (at.wearer) roster.heroes[at.wearer].gear[at.slot - 1] = piece;
  else if (piece.q) Object.assign(roster.bag[at.index], piece);
  else roster.bag.splice(at.index, 1);
}

export function removeSpare(roster, key) {
  const at = locate(roster, key);
  if (at && !at.wearer) roster.bag.splice(at.index, 1);
}

// Puts a piece on an owned hero (whose piece in that slot goes to the bag), or in
// the bag when `heroId` is null. Returns the piece's new key.
export function wearPiece(roster, key, heroId) {
  const at = locate(roster, key);
  if (!at || at.wearer === heroId) return key;
  if (heroId && !roster.heroes[heroId]?.owned) return key;
  if (at.wearer) roster.heroes[at.wearer].gear[at.slot - 1] = emptyPiece();
  else roster.bag.splice(at.index, 1);
  if (!heroId) {
    const id = nextBagId(roster);
    roster.bag.push({ id, slot: at.slot, ...at.piece });
    return `b-${id}`;
  }
  const old = roster.heroes[heroId].gear[at.slot - 1];
  if (old.q) roster.bag.push({ id: nextBagId(roster), slot: at.slot, ...old });
  roster.heroes[heroId].gear[at.slot - 1] = { ...at.piece };
  return `h-${heroId}-${at.slot}`;
}

// ---------- the equipment plan ----------

// Who should wear what in your formations. Every piece you have (worn or spare)
// is ranked by power, slot by slot. Formation 1 takes the best pieces, then 2,
// then 3 (the first formation attacks and defends first). Inside a formation,
// Firearms and Helmets (mostly ATK) go to attack heroes first, then support,
// then defense; Armor and Combat Boots (mostly DEF) to defense heroes first, then
// support, then attack. Ties go to the hero with the higher ATK (or DEF) of
// their own. Between equal pieces, a hero keeps the one already worn, and spares
// are used before pieces other heroes wear. Heroes outside the formations keep
// whatever nobody in a formation needs.
const ROLE_RANK = { atk: { attack: 0, support: 1, defense: 2 }, def: { defense: 0, support: 1, attack: 2 } };

export function gearPlan(roster) {
  const pieces = inventory(roster);
  const formations = roster.formations.map((f) => f.filter((id) => id && roster.heroes[id]?.owned));
  const placed = new Set(formations.flat());
  const taken = new Set();
  const assigned = new Map(formations.flat().map((id) => [id, Array(SLOTS).fill(null)]));
  // Prefer, among equal pieces: the hero's own, a spare, one off a hero outside the formations, then the rest.
  const moveCost = (x, id) => (x.wearer === id ? 0 : !x.wearer ? 1 : !placed.has(x.wearer) ? 2 : 3);
  // A piece's rank in its slot by power (1 = your best; equal pieces share a rank).
  const rank = (x) => 1 + pieces.filter((y) => y.slot === x.slot && y.stats.power > x.stats.power).length;
  const total = (slot) => pieces.filter((x) => x.slot === slot).length;
  const why = formations.map(() => []);
  formations.forEach((ids, n) => {
    if (!ids.length) return;
    const own = (id) => heroStats(HERO_BY_ID[id], roster.heroes[id].now);
    for (let slot = 1; slot <= SLOTS; slot++) {
      const kind = ATK_SLOTS.includes(slot) ? "atk" : "def";
      const order = [...ids].sort((a, b) => ROLE_RANK[kind][HERO_BY_ID[a].role] - ROLE_RANK[kind][HERO_BY_ID[b].role]
        || own(b)[kind] - own(a)[kind] || a.localeCompare(b));
      const inThis = (x) => (x.wearer && ids.includes(x.wearer) ? 0 : !x.wearer ? 1 : !placed.has(x.wearer) ? 2 : 3);
      const free = pieces.filter((x) => x.slot === slot && !taken.has(x.key));
      const pool = free
        .sort((a, b) => b.stats.power - a.stats.power || inThis(a) - inThis(b) || a.key.localeCompare(b.key))
        .slice(0, ids.length);
      why[n].push({ slot, kind, order: order.map((id) => ({ id, own: own(id)[kind] })), total: total(slot), left: free.length, offered: pool.length });
      for (const id of order) {
        if (!pool.length) break;
        const top = pool[0].stats.power;
        let best = 0;
        pool.forEach((x, i) => {
          if (x.stats.power === top && moveCost(x, id) < moveCost(pool[best], id)) best = i;
        });
        const [x] = pool.splice(best, 1);
        taken.add(x.key);
        assigned.get(id)[slot - 1] = x;
      }
    }
  });
  let changes = 0;
  const dest = new Map();
  for (const [id, slots] of assigned) for (const x of slots) if (x) dest.set(x.key, id);
  const off = []; // pieces taken off formation heroes that nobody in a formation gets
  for (const x of pieces) if (x.wearer && placed.has(x.wearer) && !taken.has(x.key)) off.push(x);
  const plan = formations.map((ids, n) => {
    const heroes = ids.map((id) => {
      const hero = HERO_BY_ID[id];
      const e = roster.heroes[id];
      const slots = assigned.get(id).map((x, i) => {
        const had = e.gear[i];
        if (!x) {
          if (had.q) changes++;
          return null;
        }
        const move = x.wearer === id ? "keep" : x.wearer ? "hero" : "bag";
        if (move !== "keep") changes++;
        return { key: x.key, slot: x.slot, piece: x.piece, power: x.stats.power, effects: x.stats.effects, rank: rank(x), of: total(x.slot), from: x.wearer, move };
      });
      // Where each piece the hero wears now goes, if it leaves: another hero's id, or "bag".
      const away = e.gear.map((p, i) => {
        const to = p.q ? dest.get(`h-${id}-${i + 1}`) ?? "bag" : id;
        return to === id ? null : to;
      });
      const before = heroNow(roster, id);
      const gear = gearTotals(slots.map((x) => (x ? x.piece : emptyPiece())));
      const stats = heroStats(hero, e.now, gear, before.outfits.atk);
      const power = heroPower(hero, e.now, gear.power, before.outfits.power).total;
      return { id, slots, away, before: { atk: before.stats.atk, def: before.stats.def, power: before.power.total }, after: { atk: stats.atk, def: stats.def, power } };
    });
    return {
      n,
      heroes,
      slots: why[n],
      before: heroes.reduce((s, h) => s + h.before.power, 0),
      after: heroes.reduce((s, h) => s + h.after.power, 0),
    };
  });
  return { formations: plan, changes, off: off.map((x) => ({ key: x.key, slot: x.slot, piece: x.piece, power: x.stats.power, from: x.wearer })) };
}

// Carries out a plan: formation heroes wear what it gives them; pieces they took
// off, and spares nobody gets, end up in the bag; heroes outside the formations
// lose only the pieces the plan hands to someone else.
export function applyGearPlan(roster, plan = gearPlan(roster)) {
  const given = new Map();
  for (const f of plan.formations) for (const h of f.heroes) given.set(h.id, h.slots);
  const used = new Set([...given.values()].flat().filter(Boolean).map((x) => x.key));
  const bagIds = new Set();
  const bag = [];
  for (const x of inventory(roster)) {
    if (used.has(x.key)) continue;
    if (x.wearer && !given.has(x.wearer)) continue; // stays on a hero outside the formations
    const m = /^b-(\d+)$/.exec(x.key);
    const id = m ? Number(m[1]) : 0;
    if (id) bagIds.add(id);
    bag.push({ id, slot: x.slot, ...x.piece });
  }
  let next = Math.max(0, ...bagIds) + 1;
  for (const p of bag) if (!p.id) p.id = next++;
  for (const h of HEROES) {
    const e = roster.heroes[h.id];
    if (!e?.owned) continue;
    if (given.has(h.id)) e.gear = given.get(h.id).map((x) => (x ? { ...x.piece } : emptyPiece()));
    else e.gear = e.gear.map((p, i) => (used.has(`h-${h.id}-${i + 1}`) ? emptyPiece() : p));
  }
  roster.bag = bag;
}

// ---------- totals ----------

export function rosterTotals(roster) {
  const owned = HEROES.filter((h) => roster.heroes[h.id]?.owned);
  const cost = { exp: 0, medals: 0, awaken: 0, books: { Orange: 0, Purple: 0, Blue: 0 }, weaponShards: 0, hq: 0 };
  const gear = { alloy: 0, cores: 0, zent: 0, spares: 0, stones: 0, pulse: 0, electricity: 0 };
  let power = 0;
  for (const h of owned) {
    const e = roster.heroes[h.id];
    const c = heroCost(h, e.now, e.goal);
    cost.exp += c.exp;
    cost.medals += c.medals;
    cost.awaken += c.awaken;
    cost.books[bookColor(h)] += c.books;
    cost.weaponShards += c.weaponShards;
    cost.hq = Math.max(cost.hq, c.exp ? c.hq : 0);
    power += heroNow(roster, h.id).power.total;
    e.gear.forEach((p) => {
      const g = pieceCost(p, maxPiece(p));
      for (const k of Object.keys(gear)) gear[k] += g[k];
    });
  }
  return { owned: owned.length, power, cost, gear };
}
