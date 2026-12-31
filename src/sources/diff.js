// What changed between the app's built-in game data and a fresh build from the
// community sites: research trees, the tank, heroes, equipment and outfits.
// Plain JS, shared by the app's update check and `npm run check-updates`.
//
// Lists of items (trees, research, heroes, modifications, outfits…) are matched
// by their id, key, name or label, so an added or removed item shows up as one
// change rather than shifting everything after it. Lists of numbers (a cost or
// power per level, say) are compared value by value and reported as one change
// with the first few differences.

const ITEM_KEYS = ["id", "key", "name", "label", "grade"];
const SKIP = new Set(["image", "thumb", "redImage", "images", "art"]); // picture paths, not stats

const LABELS = {
  cost: "cost", power: "power", effects: "bonuses", values: "values", maxLevel: "max level", parents: "links",
  parentLevels: "link levels", lab: "Laboratory level", time: "timer (minutes)", tier: "row", atkFactor: "ATK factor",
  defFactor: "DEF factor", skills: "skills", curve: "power curve", outfits: "outfits", weapon: "exclusive weapon",
  stats: "stats", levelStats: "stats by level", starStats: "stats by stars", exp: "EXP", costs: "costs",
  medals: "medals", books: "skill books", awaken: "awakening", weaponShards: "weapon shards", mods: "modifications",
  nodes: "research", wrenches: "wrenches", blueprintsPerUpgrade: "blueprints per upgrade", expPerUpgrade: "EXP per upgrade",
  heroBonus: "hero bonus", exterior: "exterior modules", plugins: "tactical plugins", levels: "levels", ratings: "ratings",
  enhance: "enhance", promote: "promotion", forge: "forge", items: "items", estCost: "estimated levels",
};

const label = (k) => LABELS[k] ?? k;
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const itemKey = (list) => ITEM_KEYS.find((k) => list.length && list.every((x) => isObj(x) && (typeof x[k] === "string" || typeof x[k] === "number"))
  && new Set(list.map((x) => x[k])).size === list.length);
const nameOf = (x) => String(x.name ?? x.label ?? x.key ?? x.id ?? x.grade);
const short = (v) => {
  if (v === undefined) return "—";
  const s = typeof v === "number" ? v.toLocaleString("en-US", { maximumFractionDigits: 4 }) : JSON.stringify(v);
  return s.length > 60 ? `${s.slice(0, 57)}…` : s;
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Every difference under `path`, pushed onto `out` as {path: [...], kind, from, to, detail}.
// `ctx.levelKeys`: number lists under these keys run one value per level ("Lv 3").
// `ctx.node`: the research being compared ({a, b}), so changes to estimated (≈)
// values can be told from changes to published ones.
function walk(a, b, path, out, ctx) {
  if (same(a, b)) return;
  if (Array.isArray(a) && Array.isArray(b)) {
    // Matched by the same key on both sides (or on the one side that isn't empty).
    const [ka, kb] = [itemKey(a), itemKey(b)];
    const key = (ka && kb ? ka === kb && ka : ka || kb) || null;
    if (key) {
      const before = new Map(a.map((x) => [x[key], x]));
      const after = new Map(b.map((x) => [x[key], x]));
      for (const [k, x] of before) if (!after.has(k)) out.push({ path: [...path, nameOf(x)], kind: "removed" });
      for (const [k, x] of after) {
        if (!before.has(k)) out.push({ path: [...path, nameOf(x)], kind: "added" });
        else walk(before.get(k), x, [...path, nameOf(x)], out, ctx);
      }
      return;
    }
    if ([...a, ...b].every((v) => !isObj(v) && !Array.isArray(v))) {
      const diffs = [];
      for (let i = 0; i < Math.max(a.length, b.length); i++) if (!same(a[i], b[i])) diffs.push(i);
      const at = (i) => (ctx.perLevel ? `Lv ${i + 1}` : `#${i + 1}`);
      const sample = diffs.slice(0, 3).map((i) => `${at(i)}: ${short(a[i])} → ${short(b[i])}`).join("; ");
      out.push({
        path, kind: "changed", estimate: isEstimate(ctx, path, diffs),
        detail: `${a.length === b.length ? "" : `${a.length} → ${b.length} values; `}${diffs.length} of ${Math.max(a.length, b.length)} differ (${sample}${diffs.length > 3 ? "; …" : ""})`,
      });
      return;
    }
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (i >= a.length) out.push({ path: [...path, `#${i + 1}`], kind: "added" });
      else if (i >= b.length) out.push({ path: [...path, `#${i + 1}`], kind: "removed" });
      else walk(a[i], b[i], [...path, `#${i + 1}`], out, ctx);
    }
    return;
  }
  if (isObj(a) && isObj(b)) {
    const node = "maxLevel" in a && "cost" in a ? { a, b } : ctx.node;
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (SKIP.has(k)) continue;
      const at = [...path, label(k)];
      if (FLAGS[k] && node) {
        // A research's "estimated" marker came or went: its numbers are now published, or now estimated.
        if (a[k] && !b[k]) out.push({ path, kind: "published", what: FLAGS[k] });
        else if (!a[k] && b[k]) out.push({ path, kind: "estimated", what: FLAGS[k] });
        continue;
      }
      if (k === "estCost" && node) continue; // shows in the cost changes themselves
      if (k === "notes") {
        out.push({ path: at, kind: "note" });
        continue;
      }
      if (!(k in b)) out.push({ path: at, kind: "removed", from: a[k] });
      else if (!(k in a)) out.push({ path: at, kind: "added", to: b[k] });
      else walk(a[k], b[k], at, out, { ...ctx, node, perLevel: ctx.perLevel || ctx.levelKeys.has(k) });
    }
    return;
  }
  out.push({ path, kind: "changed", from: a, to: b, estimate: isEstimate(ctx, path, null) });
}

const FLAGS = { estPower: "power", estLinks: "links", estLab: "Laboratory level" };

// True when every value that changed was an estimate (≈) before and still is.
function isEstimate({ node }, path, diffs) {
  if (!node) return false;
  const last = path.at(-1);
  if (last === label("power")) return Boolean(node.a.estPower && node.b.estPower);
  if (path.includes(label("cost")) && diffs) {
    const est = (n) => new Set(n.estCost ?? []);
    const [ea, eb] = [est(node.a), est(node.b)];
    return diffs.length > 0 && diffs.every((i) => ea.has(i + 1) && eb.has(i + 1));
  }
  return false;
}

// The areas a report is grouped by, each with the part of the data it covers.
// `before` and `after` are {TREES, TANK, HERO_DATA, EQUIPMENT}. Each area lists
// its `changes` (to published numbers, items added or removed), and counts the
// `estimates` (≈ values recalculated, which move whenever any source changes)
// and `notes` (the app's notes on a tree) that changed, with where.
export function diffGameData(before, after) {
  // A research's costs, power, bonus values and timers run one per level.
  const perLevel = new Set(["cost", "power", "values", "time"]);
  const none = new Set();
  const areas = [
    { id: "research", name: "Research", a: before.TREES, b: after.TREES, levels: perLevel },
    { id: "tank", name: "Tank", a: before.TANK, b: after.TANK },
    {
      id: "heroes", name: "Heroes",
      a: { ...before.HERO_DATA, heroes: before.HERO_DATA?.heroes?.map(({ outfits, ...h }) => h) },
      b: { ...after.HERO_DATA, heroes: after.HERO_DATA?.heroes?.map(({ outfits, ...h }) => h) },
    },
    { id: "outfits", name: "Outfits", a: outfitsOf(before.HERO_DATA), b: outfitsOf(after.HERO_DATA) },
    { id: "equipment", name: "Equipment", a: before.EQUIPMENT, b: after.EQUIPMENT },
  ];
  return areas.map(({ id, name, a, b, levels = none }) => {
    const all = [];
    walk(a, b, [], all, { levelKeys: levels, perLevel: false, node: null });
    const where = (list) => [...new Set(list.map((c) => c.path[0]))];
    const estimates = all.filter((c) => c.estimate);
    const notes = all.filter((c) => c.kind === "note");
    const changes = all.filter((c) => !c.estimate && c.kind !== "note").map((c) => ({ ...c, text: describe(c) }));
    return { id, name, changes, estimates: { count: estimates.length, where: where(estimates) }, notes: { count: notes.length, where: where(notes) } };
  });
}

// Every outfit, labelled with its hero.
function outfitsOf(data) {
  return (data?.heroes ?? []).flatMap((h) => (h.outfits ?? []).map((o) => ({ ...o, name: `${h.name}: ${o.name}` })));
}

function describe(c) {
  const where = c.path.join(" › ") || "everything";
  if (c.kind === "added") return `New: ${where}${c.to !== undefined ? ` (${short(c.to)})` : ""}`;
  if (c.kind === "removed") return `Removed: ${where}`;
  if (c.kind === "published") return `${where}: ${c.what} now published (the app estimated it)`;
  if (c.kind === "estimated") return `${where}: ${c.what} no longer published; the app will estimate it`;
  if (c.detail) return `${where}: ${c.detail}`;
  return `${where}: ${short(c.from)} → ${short(c.to)}`;
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (xs) => (xs.length <= 3 ? xs.join(", ") : `${xs.slice(0, 3).join(", ")} and ${xs.length - 3} more`);

// One line on the estimates and notes that moved, or null.
export function sideNote(area) {
  const bits = [];
  if (area.estimates.count) bits.push(`${plural(area.estimates.count, "estimated (≈) value list")} recalculated (${list(area.estimates.where)})`);
  if (area.notes.count) bits.push(`notes updated for ${list(area.notes.where)}`);
  return bits.length ? `Also: ${bits.join("; ")}.` : null;
}

export const changeCount = (areas) => areas.reduce((s, a) => s + a.changes.length, 0);

// A plain-text report, as `npm run check-updates` prints it.
export function reportText(areas, max = 40) {
  const lines = [];
  for (const a of areas) {
    const note = sideNote(a);
    if (!a.changes.length && !note) continue;
    lines.push(`${a.name}: ${plural(a.changes.length, "change")}`);
    lines.push(...a.changes.slice(0, max).map((c) => `  - ${c.text}`));
    if (a.changes.length > max) lines.push(`  … and ${a.changes.length - max} more`);
    if (note) lines.push(`  ${note}`);
  }
  return lines.length ? lines.join("\n") : "No changes: the app's game data matches the sources.";
}
