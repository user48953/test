// The Heroes tab: each hero's level, stars, skills and exclusive weapon (now and
// goal), the stats and costs in between, their four equipment pieces, formation
// suggestions, an inventory of every equipment piece (worn and spare) and a plan
// for who should wear what. Portraits and equipment icons are the game's art, as
// wild-hoggs.com serves it.

import { el, fmt, compact, stepper, kpi, foldAll, foldButtons, foldDetails } from "./dom.js";
import {
  HEROES, HERO_BY_ID, FACTIONS, FACTION_IDS, MAX_LEVEL, WEAPON_MAX, WEAPON_STAR_STEP, SLOTS, FORMATIONS, FRONT, FORMATION_SIZE,
  EQUIPMENT, ORANGE, FORGE_STEPS, COUNTERS, counteredBy, maxStars, skillMax, skillCap, starLabel, bookColor,
  itemFor, hqForLevel, cleanProgress, maxProgress, heroStats, heroPower, heroCost, ensureEntry, heroNow, gearTotals, pieceStats, outfitTotals,
  pieceCost, pieceLimits, pieceCap, pieceMaxCap, cleanPiece, maxPiece, pieceName, pieceQuality, promoteBlocker, forgeBlocker,
  emptyRoster, suggestFormations, idealLineups, lineupNotes, lineupFaction, rosterTotals,
  BAG_MAX, inventory, inventoryTotals, addSpare, setInventoryPiece, removeSpare, wearPiece, gearPlan, applyGearPlan,
  explainFormations, FACTION_SCORE,
} from "./heroes.js";

const ui = {
  open: null,
  filter: { faction: "", role: "", owned: false, q: "" },
  confirmReset: false,
  confirmTimer: null,
  message: "",
  invSlot: 0, // 0 = every slot
  invOpen: null, // key of the piece being edited
  addSlot: 1,
  addQ: ORANGE,
  invMessage: "",
  planMessage: "",
  undo: null, // { before, after } snapshots of gear and bag around the last applied plan
  formMessage: "",
  formAt: "", // the formations the message is about; it hides once they change
  formUndo: null, // { before, after } snapshots of the formations and the equipment setting
};

const ROLE = { attack: "Attack", defense: "Defense", support: "Support" };
const SKILL_TYPE = { normal: "Normal attack", active: "Active", global: "Global" };
const QUALITY_CLASS = { 1: "q-orange", 2: "q-purple", 3: "q-blue" };
const PIECE_CLASS = { 2: "q-green", 3: "q-blue", 4: "q-purple", 5: "q-orange", 6: "q-red" };

// A hero's portrait (the game's art) on a faction-tinted card, ringed in the
// grade's color. The name sits next to it, so the image itself is decorative.
function portrait(hero, cls = "") {
  return el("span", { class: `hp f-${hero.faction} ${QUALITY_CLASS[hero.quality]} ${cls}`.trim() },
    el("img", { src: hero.thumb, alt: "", loading: "lazy", decoding: "async", width: 160, height: 240 }));
}

const placement = (hero) => (hero.role === "defense" ? "Front row" : "Back row");
const troopOf = (hero) => FACTIONS[hero.faction].troop;

// ---------- the view ----------

// `roster` is the saved state; `change(fn)` mutates it, saves and redraws.
export function renderHeroes(root, roster, change) {
  const active = document.activeElement;
  const focusId = active?.id;
  const caret = active && "selectionStart" in active && active.type === "search" ? active.selectionStart : null;
  const totals = rosterTotals(roster);
  root.replaceChildren(
    summaryPanel(roster, totals, change),
    rosterPanel(roster, change),
    formationPanel(roster, change),
    inventoryPanel(roster, change),
    planPanel(roster, change),
    guidePanel(),
  );
  foldAll(root);
  if (focusId) {
    const next = document.getElementById(focusId);
    next?.focus();
    if (caret !== null && next?.setSelectionRange) next.setSelectionRange(caret, caret);
  }
}

function summaryPanel(roster, t, change) {
  const inv = inventoryTotals(roster);
  const books = ["Orange", "Purple", "Blue"].filter((c) => t.cost.books[c]).map((c) => `${compact(t.cost.books[c])} ${c.toLowerCase()}`);
  const gearBits = [
    t.gear.cores && `${compact(t.gear.cores)} ${EQUIPMENT.materials.cores}`,
    t.gear.stones && `${compact(t.gear.stones)} ${EQUIPMENT.materials.stones}`,
    t.gear.spares && `${t.gear.spares} spare orange pieces`,
  ].filter(Boolean);
  const reset = () => {
    if (!ui.confirmReset) {
      ui.confirmReset = true;
      clearTimeout(ui.confirmTimer);
      ui.confirmTimer = setTimeout(() => change(() => (ui.confirmReset = false)), 4000);
      return change(() => {});
    }
    ui.confirmReset = false;
    change((r) => {
      Object.assign(r, emptyRoster());
      ui.message = "Heroes cleared.";
      ui.undo = null;
      ui.invOpen = null;
    });
  };
  return el("section", { class: "panel hero-top" },
    el("div", {},
      el("div", { class: "eyebrow" }, "Your heroes"),
      el("h2", { class: "tank-name" }, "Heroes"),
      el("p", { class: "muted hero-lede" }, "Tick the heroes you have, enter where they are now and where you want them, and see the stats, power and materials in between. Then let the planner place them in formations and hand out your equipment.")),
    el("div", { class: "kpis tank-kpis" },
      kpi("Heroes owned", `${t.owned} / ${HEROES.length}`, t.owned ? "with goals below" : "none ticked yet"),
      kpi("Hero power", compact(t.power), "level, stars, skills, weapon and gear"),
      kpi("EXP to goals", compact(t.cost.exp), t.cost.hq ? `goal levels need HQ ${t.cost.hq}` : "no level goals"),
      kpi("Hero medals", fmt.format(t.cost.medals), "each hero's own medals, to goal stars"),
      kpi("Skill books", books.length ? books.join(" · ") : "0", "to goal skill levels"),
      kpi("Weapon shards", fmt.format(t.cost.weaponShards), t.cost.awaken ? `+ ${fmt.format(t.cost.awaken)} awakening badges` : "exclusive weapons, to goal"),
      kpi("Equipment", `${inv.count} pieces`, inv.count ? `${inv.worn} worn · ${inv.spare} spare · ${compact(inv.power)} power` : "set gear on heroes or add spares"),
      kpi("Gear to max", `${compact(t.gear.alloy)} alloy`, gearBits.length ? gearBits.join(" · ") : "every worn piece, fully upgraded")),
    el("div", { class: "tank-actions" },
      el("button", {
        type: "button", class: "btn", id: "heroes-goal-max", disabled: !t.owned,
        onclick: () => change((r) => {
          for (const h of HEROES) if (r.heroes[h.id]?.owned) r.heroes[h.id].goal = maxProgress(h);
          ui.message = "Every owned hero's goal is now fully upgraded.";
        }),
      }, "Max every goal"),
      el("button", { type: "button", class: `btn${ui.confirmReset ? " danger" : ""}`, id: "heroes-reset", onclick: reset },
        ui.confirmReset ? "Click again to clear" : "Clear heroes"),
      foldButtons("heroes", () => document.getElementById("heroes-root")),
      ui.message ? el("p", { class: "plan-message", role: "status" }, ui.message) : null));
}

// ---------- the roster ----------

function rosterPanel(roster, change) {
  const f = ui.filter;
  const q = f.q.trim().toLowerCase();
  const shown = HEROES
    .filter((h) => (!f.faction || h.faction === f.faction) && (!f.role || h.role === f.role) && (!f.owned || roster.heroes[h.id]?.owned))
    .filter((h) => !q || h.name.toLowerCase().includes(q) || h.title.toLowerCase().includes(q) || h.skills.some((s) => s.name.toLowerCase().includes(q)))
    .sort((a, b) => a.quality - b.quality || b.grade.localeCompare(a.grade) || a.name.localeCompare(b.name));
  const select = (id, label, value, options, onSet) => el("label", { class: "hfield", for: id },
    el("span", { class: "field-label" }, label),
    el("select", { id, onchange: (e) => onSet(e.target.value) },
      ...options.map(([v, text]) => el("option", { value: v, selected: v === value }, text))));
  const setFilter = (patch) => change(() => Object.assign(ui.filter, patch));
  return el("section", { class: "panel", "data-fold-key": "heroes-roster" },
    el("div", { class: "panel-head" },
      el("h2", {}, "Roster"),
      el("p", { class: "panel-sub" }, `${shown.length} of ${HEROES.length} heroes · open one to plan it`)),
    el("div", { class: "hero-filters" },
      select("hero-f-faction", "Faction", f.faction, [["", "All factions"], ...FACTION_IDS.map((id) => [id, `${FACTIONS[id].name} (${FACTIONS[id].troop})`])], (v) => setFilter({ faction: v })),
      select("hero-f-role", "Role", f.role, [["", "All roles"], ...Object.entries(ROLE)], (v) => setFilter({ role: v })),
      el("label", { class: "hfield", for: "hero-f-q" },
        el("span", { class: "field-label" }, "Search"),
        el("input", { type: "search", id: "hero-f-q", class: "num-input wide hero-search", value: f.q, placeholder: "Hero or skill", oninput: (e) => setFilter({ q: e.target.value }) })),
      el("label", { class: "check hero-owned-filter", for: "hero-f-owned" },
        el("input", { type: "checkbox", id: "hero-f-owned", checked: f.owned, onchange: (e) => setFilter({ owned: e.target.checked }) }),
        "Owned only")),
    shown.length
      ? el("ul", { class: "hero-list" }, ...shown.map((h) => heroRow(roster, h, change)))
      : el("p", { class: "muted" }, "No hero matches these filters."));
}

function heroRow(roster, hero, change) {
  const entry = roster.heroes[hero.id];
  const owned = !!entry?.owned;
  const open = ui.open === hero.id;
  const now = owned ? heroNow(roster, hero.id) : null;
  return el("li", { class: `hero-row${open ? " is-open" : ""}${owned ? " is-owned" : ""}` },
    el("button", {
      type: "button", class: "hero-toggle", id: `hero-toggle-${hero.id}`, "aria-expanded": String(open),
      onclick: () => change(() => (ui.open = open ? null : hero.id)),
    },
      portrait(hero),
      el("span", { class: "hero-name" },
        el("b", {}, hero.name), el("small", { class: "muted" }, hero.title),
        el("span", { class: "hero-chips" },
          el("span", { class: `chip grade ${QUALITY_CLASS[hero.quality]}` }, hero.grade),
          el("span", { class: `chip f-${hero.faction}` }, troopOf(hero)),
          el("span", { class: "chip resources" }, ROLE[hero.role]),
          hero.weapon ? el("span", { class: "chip resources" }, "Weapon") : null,
          hero.awaken ? el("span", { class: "chip resources" }, "Awakens") : null)),
      el("span", { class: "hero-now" }, owned
        ? [el("b", {}, `Lv ${entry.now.lv} · ${starLabel(entry.now.st)}`), el("small", { class: "muted" }, `${compact(now.power.total)} power`)]
        : el("small", { class: "muted" }, "Not owned")),
      el("span", { class: "tree-chev", "aria-hidden": "true" }, "▾")),
    open ? heroDetail(roster, hero, change) : null);
}

function heroDetail(roster, hero, change) {
  const entry = roster.heroes[hero.id];
  const owned = !!entry?.owned;
  const nowP = entry?.now ?? cleanProgress(hero, {});
  const goalP = entry?.goal ?? nowP;
  const gear = gearTotals(entry?.gear ?? []);
  const outfits = outfitTotals(hero, entry?.outfits);
  const set = (which, patch) => change((r) => {
    const e = ensureEntry(r, hero.id);
    e[which] = cleanProgress(hero, { ...e[which], ...patch, sk: patch.sk ?? e[which].sk });
    // The goal never sits below where the hero is now.
    const n = e.now;
    const g = e.goal;
    e.goal = cleanProgress(hero, { lv: Math.max(n.lv, g.lv), st: Math.max(n.st, g.st), sk: g.sk.map((v, i) => Math.max(v, n.sk[i])), wp: Math.max(n.wp, g.wp) });
  });
  return el("div", { class: "hero-detail" },
    el("div", { class: "hero-detail-top" },
      el("figure", { class: `hero-figure f-${hero.faction} ${QUALITY_CLASS[hero.quality]}` },
        el("img", { src: hero.image, alt: `${hero.name}, ${hero.title}`, loading: "lazy", decoding: "async", width: 280, height: 420 })),
      el("div", { class: "hero-detail-info" },
      el("label", { class: "check", for: `hero-own-${hero.id}` },
        el("input", {
          type: "checkbox", id: `hero-own-${hero.id}`, checked: owned,
          onchange: (e) => change((r) => {
            ensureEntry(r, hero.id).owned = e.target.checked;
            if (!e.target.checked) r.formations = r.formations.map((f) => f.map((id) => (id === hero.id ? null : id)));
          }),
        }),
        "I have this hero",
        el("small", { class: "muted" }, owned ? "Counted in totals and formations." : `Recruiting takes 10 of ${hero.name}'s medals.`)),
      el("p", { class: "hero-place" },
        el("span", { class: "chip active" }, placement(hero)),
        ` ${ROLE[hero.role]} hero · lead ${troopOf(hero)} troops (${FACTIONS[hero.faction].name})`),
      skillList(hero))),
    el("div", { class: "tank-grid" },
      progressBox(hero, "now", "Now", nowP, set),
      progressBox(hero, "goal", "Goal", goalP, set, change)),
    statsTable(hero, nowP, goalP, gear, outfits),
    costBox(hero, nowP, goalP, owned),
    outfitSection(roster, hero, change),
    gearSection(roster, hero, change));
}

function progressBox(hero, which, title, p, set, change) {
  const id = (k) => `h-${hero.id}-${which}-${k}`;
  const cap = skillCap(p.st);
  const box = el("div", { class: "tank-box" },
    el("h3", {}, title),
    el("div", { class: "hfield" },
      el("span", { class: "field-label" }, `Level · needs HQ ${hqForLevel(p.lv)}`),
      stepper(id("lv"), p.lv, { min: 1, max: MAX_LEVEL, label: `${title} level`, onSet: (v) => set(which, { lv: v }) })),
    el("div", { class: "hfield" },
      el("span", { class: "field-label" }, `Stars · ${starLabel(p.st)} · step ${p.st} of ${maxStars(hero)}`),
      stepper(id("st"), p.st, { min: 0, max: maxStars(hero), steps: [1, 5], label: `${title} star steps`, onSet: (v) => set(which, { st: v }) })),
    ...hero.skills.map((s, n) => {
      const max = Math.max(1, Math.min(skillMax(hero, n), cap));
      const locked = p.lv < s.level;
      return el("div", { class: "hfield" },
        el("span", { class: "field-label" }, `${s.name} · Lv ${p.sk[n]}`),
        stepper(id(`sk${n}`), p.sk[n], {
          min: 1, max, steps: [1, 5], label: `${title} ${s.name} level`,
          onSet: (v) => set(which, { sk: p.sk.map((x, i) => (i === n ? v : x)) }),
        }),
        locked ? el("small", { class: "warn-note" }, `Unlocks at hero Lv ${s.level}.`)
          : max < skillMax(hero, n) ? el("small", { class: "muted" }, `${starLabel(p.st)} allows Lv ${cap}; more stars raise it.`) : null);
    }),
    hero.weapon ? el("div", { class: "hfield" },
      el("span", { class: "field-label" }, `${hero.weapon.name} · Lv ${p.wp}`),
      stepper(id("wp"), p.wp, { min: 0, max: p.st >= WEAPON_STAR_STEP ? WEAPON_MAX : 0, steps: [1, 5], label: `${title} weapon level`, onSet: (v) => set(which, { wp: v }) }),
      p.st < WEAPON_STAR_STEP ? el("small", { class: "muted" }, "Unlocks at 2★.") : null) : null);
  if (which === "goal") {
    box.append(el("div", { class: "hero-actions" },
      el("button", { type: "button", class: "btn", id: id("max"), onclick: () => set("goal", maxProgress(hero)) }, "Goal: fully upgraded"),
      el("button", {
        type: "button", class: "btn", id: id("reset"),
        onclick: () => change((r) => {
          const e = ensureEntry(r, hero.id);
          e.goal = { ...e.now, sk: [...e.now.sk] };
        }),
      }, "Goal = now")));
  }
  return box;
}

function statsTable(hero, nowP, goalP, gear, outfits) {
  const a = heroStats(hero, nowP, gear, outfits.atk);
  const b = heroStats(hero, goalP, gear, outfits.atk);
  const pa = heroPower(hero, nowP, gear.power, outfits.power);
  const pb = heroPower(hero, goalP, gear.power, outfits.power);
  const row = (label, x, y) => el("tr", {},
    el("th", { scope: "row" }, label),
    el("td", { class: "num" }, fmt.format(x)),
    el("td", { class: "num" }, fmt.format(y)),
    el("td", { class: `num ${y > x ? "good-note" : "muted"}` }, y > x ? `+${fmt.format(y - x)}` : "–"));
  return el("div", { class: "hero-stats", "data-fold-key": "hero-stats" },
    el("h3", {}, "Stats"),
    el("div", { class: "table-scroll" },
      el("table", { class: "data" },
        el("thead", {}, el("tr", {}, el("th", {}, ""), el("th", { class: "num" }, "Now"), el("th", { class: "num" }, "Goal"), el("th", { class: "num" }, "Gain"))),
        el("tbody", {},
          row("ATK", a.atk, b.atk),
          row("DEF", a.def, b.def),
          row("Troop capacity", a.troops, b.troops),
          row("Power", pa.total, pb.total),
          row("· from level", pa.level, pb.level),
          row("· from stars", pa.stars, pb.stars),
          row("· from skills", pa.skills, pb.skills),
          hero.weapon ? row("· from weapon", pa.weapon, pb.weapon) : null,
          row("· from equipment", pa.equipment, pb.equipment),
          hero.outfits.length ? row("· from outfits", pa.outfits, pb.outfits) : null))),
    el("p", { class: "muted small-note" }, `ATK and DEF include the equipment's flat bonuses${hero.outfits.length ? " and the ATK of owned outfits" : ""}. In the game, buildings, research, the tank and Hall of Honor add more power.`));
}

// ---------- outfits ----------

function outfitSection(roster, hero, change) {
  if (!hero.outfits.length) return null;
  const owned = roster.heroes[hero.id]?.outfits ?? [];
  const t = outfitTotals(hero, owned);
  const toggle = (o, on) => change((r) => {
    const e = ensureEntry(r, hero.id);
    const have = (e.outfits ?? []).filter((x) => x !== o.id);
    e.outfits = on ? [...have, o.id] : have;
  });
  return el("div", { class: "hero-outfits", "data-fold-key": "hero-outfits" },
    el("h3", {}, "Outfits"),
    el("p", { class: "muted small-note" }, "Each outfit you own adds hero ATK and power, as wild-hoggs.com counts them.",
      t.count ? ` You own ${t.count} of ${hero.outfits.length}: ATK +${fmt.format(t.atk)}, power +${fmt.format(t.power)}.` : ""),
    el("div", { class: "outfit-grid" }, ...hero.outfits.map((o) => {
      const id = `outfit-${hero.id}-${o.id}`;
      const have = owned.includes(o.id);
      return el("label", { class: `outfit-card${have ? " is-owned" : ""}`, for: id },
        el("img", { src: o.image, alt: "", loading: "lazy", decoding: "async", width: 240, height: 320 }),
        el("span", { class: "outfit-name" }, o.name),
        el("span", { class: "muted" }, `ATK +${fmt.format(o.atk)} · power +${fmt.format(o.power)}`),
        el("span", { class: "outfit-own" },
          el("input", { type: "checkbox", id, checked: have, onchange: (e) => toggle(o, e.target.checked) }),
          have ? "Owned" : "Not owned"));
    })));
}

function costBox(hero, nowP, goalP, owned) {
  const c = heroCost(hero, nowP, goalP, { recruited: owned });
  const color = bookColor(hero);
  const items = [
    ["EXP", c.exp ? `${fmt.format(c.exp)} (hero Lv ${goalP.lv} needs HQ ${c.hq})` : "0"],
    [`${hero.name}'s medals`, fmt.format(c.medals) + (owned ? "" : " (includes recruiting)")],
    hero.awaken ? [hero.awaken.name, fmt.format(c.awaken)] : null,
    [`${color} skill books`, c.books ? `${fmt.format(c.books)} (${c.booksBySkill.map((b, n) => `${hero.skills[n].name} ${fmt.format(b)}`).join(", ")})` : "0"],
    hero.weapon ? [`${hero.weapon.name} shards`, fmt.format(c.weaponShards)] : null,
  ].filter(Boolean);
  return el("div", { class: "hero-cost", "data-fold-key": "hero-cost" },
    el("h3", {}, "Now → goal costs"),
    el("dl", { class: "cost-list" }, ...items.flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, v)])),
    hero.awaken?.season ? el("p", { class: "muted small-note" }, `Awakening opens in Season ${hero.awaken.season}, day ${hero.awaken.day}, after 5★.`) : null);
}

function skillList(hero) {
  return el("div", { class: "hero-skills", "data-fold-key": "hero-skills" },
    el("h3", {}, "Skills"),
    el("ul", {},
      ...hero.skills.map((s) => el("li", {},
        el("b", {}, s.name), ` · ${SKILL_TYPE[s.type] ?? s.type} · from hero Lv ${s.level} · max Lv ${s.max}`)),
      hero.talent ? el("li", {}, el("b", {}, hero.talent.name), ` · exclusive talent · from hero Lv ${hero.talent.level} and ${hero.talent.stars}★`) : null));
}

// ---------- equipment ----------

function gearSection(roster, hero, change) {
  const entry = roster.heroes[hero.id];
  const owned = !!entry?.owned;
  const pieces = entry?.gear ?? Array.from({ length: SLOTS }, () => ({ q: 0, lv: 0, pr: 0, my: 0 }));
  const totals = gearTotals(pieces);
  const spares = owned ? inventory(roster).filter((x) => !x.wearer) : [];
  return el("div", { class: "hero-gear", "data-fold-key": "hero-gear" },
    el("h3", {}, "Equipment"),
    el("p", { class: "muted small-note" }, hero.role === "defense"
      ? "Defense heroes usually upgrade armor first, attack heroes their gun."
      : "Attack heroes usually upgrade their gun first, defense heroes their armor.",
      owned ? " Pieces you take off go to your spares (Equipment inventory, below the formations)." : ""),
    el("div", { class: "gear-grid" }, ...pieces.map((p, i) => {
      const slot = i + 1;
      const prefix = `g-${hero.id}-${slot}`;
      const setPiece = (patch) => change((r) => {
        const e = ensureEntry(r, hero.id);
        e.gear[i] = cleanPiece(slot, { ...e.gear[i], ...patch });
      });
      const mine = spares.filter((x) => x.slot === slot).sort((a, b) => b.stats.power - a.stats.power);
      const extra = owned ? [
        mine.length ? el("label", { class: "hfield", for: `${prefix}-spare` },
          el("span", { class: "field-label" }, `Wear a spare (${mine.length})`),
          el("select", {
            id: `${prefix}-spare`,
            onchange: (e) => e.target.value && change((r) => {
              wearPiece(r, e.target.value, hero.id);
              ui.undo = null;
            }),
          },
            el("option", { value: "", selected: true }, p.q ? "Swap for a spare…" : "Pick a spare…"),
            ...mine.map((x) => el("option", { value: x.key }, `${pieceName(slot, x.piece)} · ${pieceLabel(x.piece)} · ${compact(x.stats.power)} power`)))) : null,
        p.q ? el("button", {
          type: "button", class: "btn", id: `${prefix}-off`,
          onclick: () => change((r) => {
            wearPiece(r, `h-${hero.id}-${slot}`, null);
            ui.undo = null;
          }),
        }, "Take off (keep as spare)") : null,
      ] : [];
      return pieceCard({ prefix, slot, piece: p, setPiece, emptyLabel: "Nothing worn", extra });
    })),
    totals.effects.length
      ? el("p", { class: "small-note" }, el("b", {}, "All four: "), totals.effects.map(effectText).join(" · "), ` · ${compact(totals.power)} power`)
      : null);
}

const effectText = (e) => `${e.name} +${e.pct ? `${e.value}%` : fmt.format(Math.round(e.value))}`;

// "Lv 50 · 2★ 3/6 · forge 4/6": a piece's upgrades in one line.
function pieceLabel(piece) {
  if (!piece.q) return "–";
  const bits = [`Lv ${piece.lv}`];
  if (piece.q === ORANGE && piece.pr) bits.push(`${Math.floor(piece.pr / 6)}★${piece.pr % 6 ? ` ${piece.pr % 6}/6` : ""}`);
  if (piece.q === ORANGE && piece.my) bits.push(`forge ${piece.my >= FORGE_STEPS ? "MAX" : `${piece.my}/${FORGE_STEPS}`}`);
  return bits.join(" · ");
}

function pieceIcon(slot, piece, size = 128) {
  const q = pieceQuality(piece);
  const item = piece.q ? itemFor(slot, piece.q) : null;
  return el("span", { class: `gear-icon ${piece.q ? PIECE_CLASS[q] : ""}`.trim(), "aria-hidden": "true" },
    item ? el("img", { src: q === 6 ? item.redImage : item.image, alt: "", loading: "lazy", decoding: "async", width: size, height: size }) : "+");
}

// One piece's card: quality, enhance level, promotion and forge, with its stats
// and what's left to max. `prefix` names the controls; `setPiece(patch)` saves.
function pieceCard({ prefix, slot, piece, setPiece, emptyLabel = null, extra = [] }) {
  const id = (k) => `${prefix}-${k}`;
  const name = EQUIPMENT.slots[slot - 1];
  const lim = pieceLimits(piece);
  const s = pieceStats(slot, piece);
  const next = piece.q && piece.lv < pieceCap(piece) ? pieceCost(piece, { ...piece, lv: piece.lv + 1 }) : null;
  const toMax = pieceCost(piece, maxPiece(piece));
  const costBits = [
    toMax.alloy && `${compact(toMax.alloy)} alloy`,
    toMax.cores && `${compact(toMax.cores)} ${EQUIPMENT.materials.cores}`,
    toMax.zent && `${compact(toMax.zent)} ${EQUIPMENT.materials.zent}`,
    toMax.spares && `${toMax.spares} spare orange pieces`,
    toMax.stones && `${compact(toMax.stones)} ${EQUIPMENT.materials.stones}`,
    toMax.pulse && `${compact(toMax.pulse)} ${EQUIPMENT.materials.pulse}`,
    toMax.electricity && `${compact(toMax.electricity)} ${EQUIPMENT.materials.electricity}`,
  ].filter(Boolean);
  const q = pieceQuality(piece);
  const blockP = promoteBlocker(piece);
  const blockF = forgeBlocker(piece);
  return el("div", { class: `gear-slot ${piece.q ? PIECE_CLASS[q] : "is-empty"}` },
    el("div", { class: "gear-head" },
      pieceIcon(slot, piece),
      el("span", { class: "gear-title" },
        el("b", {}, name),
        el("span", { class: "gear-name" }, piece.q ? `${pieceName(slot, piece)} · ${EQUIPMENT.qualities[q]}` : "Empty"))),
    el("label", { class: "hfield", for: id("q") },
      el("span", { class: "field-label" }, "Quality"),
      el("select", { id: id("q"), onchange: (e) => setPiece({ q: Number(e.target.value), lv: 0, pr: 0, my: 0 }) },
        emptyLabel ? el("option", { value: 0, selected: !piece.q }, emptyLabel) : null,
        ...[2, 3, 4, 5].map((v) => el("option", { value: v, selected: piece.q === v }, `${EQUIPMENT.qualities[v]}${v === ORANGE ? " (red after MAX forge)" : ""}`)))),
    piece.q && pieceMaxCap(piece.q) ? el("div", { class: "hfield" },
      el("span", { class: "field-label" }, `Enhance Lv ${piece.lv} · cap ${pieceCap(piece)}${pieceCap(piece) < pieceMaxCap(piece.q) ? ` (up to ${pieceMaxCap(piece.q)})` : ""}`),
      stepper(id("lv"), piece.lv, { min: lim.lvMin, max: lim.lvMax, label: `${name} enhance level`, onSet: (v) => setPiece({ lv: v }) })) : null,
    piece.q === ORANGE ? el("div", { class: "hfield" },
      el("span", { class: "field-label" }, `Promotion ${Math.floor(piece.pr / 6)}★${piece.pr % 6 ? ` (${piece.pr % 6}/6)` : ""}`),
      stepper(id("pr"), piece.pr, { min: lim.prMin, max: lim.prMax, steps: [1, 6], label: `${name} promotion steps`, onSet: (v) => setPiece({ pr: v }) }),
      blockP && blockP !== "maxed" ? el("small", { class: "muted" }, `${blockP}.`) : null) : null,
    piece.q === ORANGE ? el("div", { class: "hfield" },
      el("span", { class: "field-label" }, `Forge ${piece.my >= FORGE_STEPS ? "MAX" : `${piece.my}/${FORGE_STEPS}`}${piece.my ? ` · base stats +${EQUIPMENT.forge.boost[piece.my - 1]}%` : ""}`),
      stepper(id("my"), piece.my, { min: 0, max: lim.myMax, steps: [1], label: `${name} forge steps`, onSet: (v) => setPiece({ my: v }) }),
      blockF && blockF !== "maxed" ? el("small", { class: "muted" }, `Next forge step: ${blockF}.`) : null) : null,
    piece.q ? el("p", { class: "small-note" }, s.effects.map(effectText).join(" · "), ` · ${compact(s.power)} power`) : null,
    next ? el("p", { class: "small-note muted" }, `Next level: ${fmt.format(next.alloy)} alloy.`) : null,
    costBits.length ? el("p", { class: "small-note muted" }, `To max: ${costBits.join(", ")}.`) : null,
    ...extra);
}

// ---------- equipment inventory ----------

function inventoryPanel(roster, change) {
  const all = inventory(roster).sort((a, b) => a.slot - b.slot || b.stats.power - a.stats.power || a.key.localeCompare(b.key));
  const t = inventoryTotals(roster);
  const shown = ui.invSlot ? all.filter((x) => x.slot === ui.invSlot) : all;
  const owned = HEROES.filter((h) => roster.heroes[h.id]?.owned);
  const edit = (fn) => change((r) => {
    fn(r);
    ui.invMessage = "";
  });
  const filters = [[0, "All"], ...EQUIPMENT.slots.map((name, i) => [i + 1, name])];
  const count = (slot) => (slot ? all.filter((x) => x.slot === slot).length : all.length);
  return el("section", { class: "panel", id: "inventory", "data-fold-key": "heroes-inventory" },
    el("div", { class: "panel-head" },
      el("h2", {}, "Equipment inventory"),
      el("p", { class: "panel-sub" }, t.count ? `${t.count} pieces · ${t.worn} worn · ${t.spare} spare · ${compact(t.power)} power` : "No pieces yet")),
    el("p", { class: "muted small-note inv-lede" },
      "Every equipment piece you have: what your owned heroes wear and the spares in your bag. Any hero can wear any piece in its slot. Add spares here, open a piece to set its level, promotion and forge, or move it to another hero. The plan below uses all of them."),
    el("div", { class: "inv-bar" },
      el("div", { class: "seg", role: "group", "aria-label": "Show slot" },
        ...filters.map(([slot, name]) => el("button", {
          type: "button", id: `inv-filter-${slot}`, "aria-pressed": String(ui.invSlot === slot),
          onclick: () => change(() => (ui.invSlot = slot)),
        }, `${name} (${count(slot)})`))),
      el("div", { class: "inv-add" },
        el("label", { class: "hfield", for: "inv-add-slot" },
          el("span", { class: "field-label" }, "Slot"),
          el("select", { id: "inv-add-slot", onchange: (e) => change(() => (ui.addSlot = Number(e.target.value))) },
            ...EQUIPMENT.slots.map((name, i) => el("option", { value: i + 1, selected: ui.addSlot === i + 1 }, name)))),
        el("label", { class: "hfield", for: "inv-add-q" },
          el("span", { class: "field-label" }, "Quality"),
          el("select", { id: "inv-add-q", onchange: (e) => change(() => (ui.addQ = Number(e.target.value))) },
            ...[2, 3, 4, 5].map((v) => el("option", { value: v, selected: ui.addQ === v }, EQUIPMENT.qualities[v])))),
        el("button", {
          type: "button", class: "btn primary", id: "inv-add", disabled: roster.bag.length >= BAG_MAX,
          onclick: () => change((r) => {
            const key = addSpare(r, ui.addSlot, { q: ui.addQ, lv: 0 });
            ui.invOpen = key;
            ui.invSlot = ui.invSlot && ui.invSlot !== ui.addSlot ? 0 : ui.invSlot;
            ui.invMessage = key ? `Added a spare ${pieceName(ui.addSlot, { q: ui.addQ })} at Lv 0. Set its level below.` : `Your bag is full (${BAG_MAX} spares).`;
            ui.undo = null;
          }),
        }, "Add spare"))),
    ui.invMessage ? el("p", { class: "plan-message", role: "status" }, ui.invMessage) : null,
    shown.length
      ? el("div", { class: "table-scroll inv-scroll" },
        el("table", { class: "data inv-table" },
          el("thead", {}, el("tr", {},
            el("th", {}, "Piece"), el("th", {}, "Upgrades"), el("th", {}, "Stats"), el("th", { class: "num" }, "Power"),
            el("th", {}, "Worn by"), el("th", {}, el("span", { class: "sr" }, "Actions")))),
          el("tbody", {}, ...shown.flatMap((x) => inventoryRow(x, owned, roster, edit)))))
      : el("p", { class: "muted" }, all.length
        ? "No pieces in this slot."
        : owned.length ? "Set your heroes' equipment in the roster, or add spare pieces above." : "Tick the heroes you own in the roster, set their equipment, or add spare pieces above."));
}

function inventoryRow(x, owned, roster, edit) {
  const open = ui.invOpen === x.key;
  const q = pieceQuality(x.piece);
  const wearSelect = el("select", {
    id: `inv-wear-${x.key}`, "aria-label": `Who wears this ${EQUIPMENT.slots[x.slot - 1]}`,
    onchange: (e) => edit((r) => {
      const k = wearPiece(r, x.key, e.target.value || null);
      if (ui.invOpen === x.key) ui.invOpen = k;
      ui.undo = null;
    }),
  },
    el("option", { value: "", selected: !x.wearer }, "Spare (in the bag)"),
    ...owned.map((h) => {
      const has = roster.heroes[h.id].gear[x.slot - 1];
      return el("option", { value: h.id, selected: x.wearer === h.id },
        `${h.name}${has.q && x.wearer !== h.id ? ` (swap with Lv ${has.lv})` : ""}`);
    }));
  const rows = [el("tr", { class: `inv-row ${PIECE_CLASS[q]}${open ? " is-open" : ""}` },
    el("td", { class: "inv-what" },
      el("span", { class: "inv-piece" },
        pieceIcon(x.slot, x.piece, 64),
        el("span", { class: "gear-title" },
          el("b", {}, pieceName(x.slot, x.piece)),
          el("span", { class: "gear-name" }, `${EQUIPMENT.slots[x.slot - 1]} · ${EQUIPMENT.qualities[q]}`)))),
    el("td", { class: "inv-lv" }, pieceLabel(x.piece)),
    el("td", { class: "inv-stats" }, x.stats.effects.map(effectText).join(" · ")),
    el("td", { class: "num inv-power" }, `${compact(x.stats.power)}`, el("span", { class: "inv-unit" }, " power")),
    el("td", { class: "inv-wear" }, wearSelect),
    el("td", { class: "inv-act" },
      el("button", {
        type: "button", class: "btn", id: `inv-edit-${x.key}`, "aria-expanded": String(open),
        onclick: () => edit(() => (ui.invOpen = open ? null : x.key)),
      }, open ? "Close" : "Edit"),
      x.wearer ? null : el("button", {
        type: "button", class: "btn", id: `inv-del-${x.key}`,
        onclick: () => edit((r) => {
          removeSpare(r, x.key);
          if (open) ui.invOpen = null;
          ui.undo = null;
        }),
      }, "Remove")))];
  if (open) {
    rows.push(el("tr", { class: "inv-editor" },
      el("td", { colspan: 6 },
        pieceCard({
          prefix: `inv-${x.key}`, slot: x.slot, piece: x.piece,
          setPiece: (patch) => edit((r) => {
            setInventoryPiece(r, x.key, patch);
            ui.undo = null;
          }),
        }))));
  }
  return rows;
}

// ---------- equipment plan ----------

const gearSnapshot = (roster) => JSON.stringify({ gear: Object.fromEntries(Object.entries(roster.heroes).map(([id, e]) => [id, e.gear])), bag: roster.bag });

function planPanel(roster, change) {
  const plan = gearPlan(roster);
  const active = plan.formations.filter((f) => f.heroes.length);
  const inv = inventoryTotals(roster);
  const canUndo = ui.undo && ui.undo.after === gearSnapshot(roster);
  const head = el("div", { class: "panel-head" },
    el("h2", {}, "Equipment plan"),
    el("p", { class: "panel-sub" }, "Who should wear which piece, for your formations"));
  const rules = el("details", { class: "plan-rules" },
    el("summary", {}, "How the plan decides"),
    el("ul", { class: "guide-list" },
      el("li", {}, el("b", {}, "Strongest pieces first:"), " every piece you have, worn or spare, is ranked by its power, slot by slot. Formation 1 takes the best five of each slot, then formation 2, then 3: the first formation attacks and defends first."),
      el("li", {}, el("b", {}, "Guns and helmets to attackers:"), " Firearms and Helmets give mostly ATK (and promotion adds troop damage), so they go to attack heroes first, then support, then defense."),
      el("li", {}, el("b", {}, "Armor and boots to defenders:"), " Armor and Combat Boots give mostly DEF (and promotion adds troop HP), so they go to defense heroes, who hold the front row, first; then support, then attack."),
      el("li", {}, el("b", {}, "Ties:"), " between heroes of the same role, the one with the higher ATK (or DEF) of their own gets the better piece. Between equal pieces, a hero keeps the one already worn, and spares are used before taking a piece off another hero."),
      el("li", {}, el("b", {}, "Everyone else:"), " heroes outside the formations keep whatever the formations don't need.")),
    el("p", { class: "muted small-note" }, "These are the app's rules of thumb, built on the community advice that attack heroes take the gun first and defense heroes the armor. Power and stats are wild-hoggs.com's numbers. The ATK and DEF columns count the pieces' flat ATK and DEF; percentage bonuses are listed in the inventory but not added in."));
  if (!active.length) {
    return el("section", { class: "panel", id: "gear-plan", "data-fold-key": "heroes-plan" }, head,
      el("p", { class: "muted" }, "Place heroes in the formations above, or let the planner do it, and this shows which equipment each of them should wear."),
      el("div", { class: "tank-actions" },
        el("button", {
          type: "button", class: "btn primary", id: "plan-suggest", disabled: !HEROES.some((h) => roster.heroes[h.id]?.owned),
          onclick: () => change((r) => suggestInto(r, formSnapshot(r), "Formations suggested.")),
        }, "Suggest formations")),
      rules);
  }
  const apply = () => change((r) => {
    const before = gearSnapshot(r);
    const n = plan.changes;
    applyGearPlan(r, plan);
    ui.undo = { before, after: gearSnapshot(r) };
    ui.planMessage = `Plan applied: ${n} change${n === 1 ? "" : "s"}. Pieces taken off went to your spares.`;
  });
  const undo = () => change((r) => {
    const s = JSON.parse(ui.undo.before);
    for (const [id, gear] of Object.entries(s.gear)) if (r.heroes[id]) r.heroes[id].gear = gear;
    r.bag = s.bag;
    ui.undo = null;
    ui.planMessage = "Plan undone: everyone wears what they wore before.";
  });
  return el("section", { class: "panel", id: "gear-plan", "data-fold-key": "heroes-plan" }, head,
    el("p", { class: "muted small-note" }, inv.count
      ? `Planned from your ${inv.count} pieces (${inv.worn} worn, ${inv.spare} spare).`
      : "You have no equipment yet: set it on your heroes or add spares in the inventory above."),
    el("div", { class: "tank-actions" },
      el("button", { type: "button", class: "btn primary", id: "plan-apply", disabled: !plan.changes, onclick: apply },
        plan.changes ? `Apply this plan (${plan.changes} change${plan.changes === 1 ? "" : "s"})` : "Everyone already wears the best fit"),
      canUndo ? el("button", { type: "button", class: "btn", id: "plan-undo", onclick: undo }, "Undo") : null,
      ui.planMessage ? el("p", { class: "plan-message", role: "status" }, ui.planMessage) : null),
    el("div", { class: "plan-grid" }, ...active.map((f) => planCard(f, plan))),
    plan.off.length ? el("p", { class: "small-note" }, el("b", {}, "Taken off and kept as spares: "),
      plan.off.map((x) => `${HERO_BY_ID[x.from].name}'s ${pieceName(x.slot, x.piece)} (${pieceLabel(x.piece)})`).join(", "), ".") : null,
    rules);
}

const arrow = (a, b) => (a === b ? fmt.format(a) : `${fmt.format(a)} → ${fmt.format(b)}`);

function planCard(f, plan) {
  const cell = (h, x, i) => {
    const label = EQUIPMENT.slots[i];
    const to = h.away[i];
    const gone = to ? el("small", { class: "muted" }, `${x ? "old one" : "its piece"} → ${to === "bag" ? "spares" : HERO_BY_ID[to].name}`) : null;
    if (!x) return el("td", { class: "plan-cell muted", "data-label": label }, el("span", { class: "gear-title" }, el("span", {}, "–"), gone));
    const where = x.move === "keep" ? el("small", { class: "muted" }, "keep")
      : el("small", { class: "good-note" }, x.move === "bag" ? "from spares" : `from ${HERO_BY_ID[x.from].name}`);
    return el("td", { class: `plan-cell${x.move === "keep" ? "" : " is-move"}`, "data-label": label },
      el("span", { class: "plan-piece" },
        pieceIcon(i + 1, x.piece, 64),
        el("span", { class: "gear-title" },
          el("span", {}, pieceLabel(x.piece)),
          where,
          gone)));
  };
  const diff = f.after - f.before;
  return el("div", { class: "tank-box plan-card" },
    el("div", { class: "gear-head" },
      el("h3", {}, `Formation ${f.n + 1}`),
      el("span", { class: `small-note ${diff > 0 ? "good-note" : diff < 0 ? "warn-note" : "muted"}` },
        `${compact(f.before)} → ${compact(f.after)} power${diff ? ` (${diff > 0 ? "+" : "−"}${compact(Math.abs(diff))})` : ""}`)),
    el("div", { class: "table-scroll" },
      el("table", { class: "data plan-table" },
        el("thead", {}, el("tr", {},
          el("th", {}, "Hero"), ...EQUIPMENT.slots.map((s) => el("th", {}, s)),
          el("th", { class: "num" }, "ATK"), el("th", { class: "num" }, "DEF"), el("th", { class: "num" }, "Power"))),
        el("tbody", {}, ...f.heroes.map((h) => {
          const hero = HERO_BY_ID[h.id];
          return el("tr", {},
            el("th", { scope: "row" },
              el("span", { class: "plan-hero" }, portrait(hero, "hp-small"),
                el("span", { class: "gear-title" }, el("b", {}, hero.name), el("small", { class: "muted" }, ROLE[hero.role])))),
            ...h.slots.map((x, i) => cell(h, x, i)),
            el("td", { class: "num", "data-label": "ATK" }, arrow(h.before.atk, h.after.atk)),
            el("td", { class: "num", "data-label": "DEF" }, arrow(h.before.def, h.after.def)),
            el("td", { class: "num", "data-label": "Power" }, h.before.power === h.after.power ? compact(h.after.power) : `${compact(h.before.power)} → ${compact(h.after.power)}`));
        })))),
    planWhy(f, plan));
}

// ---------- why: equipment ----------

function planWhy(f, plan) {
  const inForm = new Map(plan.formations.flatMap((g) => g.heroes.map((h) => [h.id, g.n])));
  const dest = (to) => (to === "bag" ? "your spares" : `${nameOf(to)}${inForm.get(to) !== f.n ? ` (formation ${inForm.get(to) + 1})` : ""}`);
  const source = (x) => (x.move === "keep" ? "already wearing it" : x.move === "bag" ? "from your spares"
    : `taken from ${nameOf(x.from)}${inForm.has(x.from) ? (inForm.get(x.from) !== f.n ? ` (formation ${inForm.get(x.from) + 1})` : "") : " (not in a formation)"}`);
  const items = f.slots.map((s) => {
    const name = EQUIPMENT.slots[s.slot - 1];
    const stat = s.kind === "atk" ? "ATK" : "DEF";
    const rule = s.kind === "atk"
      ? "mostly ATK (promotion adds troop damage), so attack heroes come first, then support, then defense"
      : "mostly DEF (promotion adds troop HP), so defense heroes come first, then support, then attack";
    let supply;
    if (!s.total) supply = `You have no ${name} yet: add spares in the inventory.`;
    else if (!s.left) supply = `All ${plural(s.total, "piece")} went to earlier formations.`;
    else if (s.offered === s.left) {
      supply = f.n
        ? `${s.left === 1 ? "The one" : `All ${s.left}`} left after earlier formations ${s.left === 1 ? "comes" : "come"} here.`
        : `${s.left === 1 ? "Your only one comes" : `All ${s.left} of yours come`} here.`;
    } else {
      supply = `The best ${s.offered} of the ${s.left} ${f.n ? "left after earlier formations" : "you have"} come here; the other ${s.left - s.offered} stay for later formations or spares.`;
    }
    const rows = s.order.map((o) => {
      const h = f.heroes.find((x) => x.id === o.id);
      return { id: o.id, own: o.own, x: h.slots[s.slot - 1], away: h.away[s.slot - 1] };
    });
    const without = rows.filter((r) => !r.x);
    return el("li", {},
      el("b", {}, name), `: ${rule}; between heroes of the same role, the higher own ${stat} goes first. ${supply}`,
      s.offered ? el("div", { class: "why-order" }, el("span", { class: "muted" }, "Order: "),
        rows.map((r) => `${nameOf(r.id)} (${ROLE[HERO_BY_ID[r.id].role].toLowerCase()}, ${stat} ${fmt.format(r.own)})`).join(" › ")) : null,
      el("ul", {},
        ...rows.filter((r) => r.x).map((r) => el("li", {},
          el("b", {}, nameOf(r.id)), ` gets ${pieceName(s.slot, r.x.piece)} ${pieceLabel(r.x.piece)}: `,
          `${r.x.rank === 1 ? `your best ${name}` : `your ${ord(r.x.rank)} best of ${r.x.of}`}, ${compact(r.x.power)} power, ${source(r.x)}. `,
          r.away ? `Their old one goes to ${dest(r.away)}. ` : "",
          el("span", { class: "muted" }, `Adds ${r.x.effects.map(effectText).join(" · ")}.`))),
        without.length && s.total ? el("li", { class: "muted" },
          `${listNames(without.map((r) => r.id))}: no ${name} left for ${without.length === 1 ? "this hero" : "them"}`,
          without.some((r) => r.away) ? ` (${without.filter((r) => r.away).map((r) => `${nameOf(r.id)}'s goes to ${dest(r.away)}`).join("; ")})` : "", ".") : null));
  });
  const gains = f.heroes.filter((h) => h.after.power !== h.before.power)
    .sort((a, b) => Math.abs(b.after.power - b.before.power) - Math.abs(a.after.power - a.before.power))
    .map((h) => `${nameOf(h.id)} ${h.after.power > h.before.power ? "+" : "−"}${compact(Math.abs(h.after.power - h.before.power))}`);
  return foldDetails(`why-plan-${f.n}`, "Why each piece goes where", { class: "why", id: `why-plan-${f.n}` },
    gains.length ? el("p", { class: "small-note" }, el("b", {}, "Power changes: "), gains.join(" · "), ".") : null,
    el("ul", { class: "why-list why-slots" }, ...items));
}

// ---------- formations ----------

const formSnapshot = (roster) => JSON.stringify({ formations: roster.formations, withGear: roster.withGear });

// Runs the planner into the formations, says how many places changed and keeps
// `before` (a formSnapshot) for Undo.
function suggestInto(r, before, lead) {
  const old = JSON.parse(before);
  const was = old.formations.flat();
  r.formations = suggestFormations(r);
  const changed = r.formations.flat().filter((id, i) => id !== was[i]).length;
  ui.formUndo = changed || old.withGear !== r.withGear ? { before, after: formSnapshot(r) } : null;
  ui.formMessage = `${lead} ${changed ? `${changed} of ${FORMATIONS * FORMATION_SIZE} places changed.` : "The lineups stay the same."}`;
  ui.formAt = formSnapshot(r);
}

function formationPanel(roster, change) {
  const owned = HEROES.filter((h) => roster.heroes[h.id]?.owned);
  const used = new Map();
  roster.formations.forEach((f, n) => f.forEach((id) => id && used.set(id, n)));
  const ex = explainFormations(roster);
  const canUndo = ui.formUndo && ui.formUndo.after === formSnapshot(roster);
  const undo = () => change((r) => {
    const s = JSON.parse(ui.formUndo.before);
    const setting = s.withGear !== r.withGear;
    r.formations = s.formations;
    r.withGear = s.withGear;
    ui.formUndo = null;
    ui.formMessage = `Undone: the formations${setting ? " and the equipment setting" : ""} are back as they were.`;
    ui.formAt = formSnapshot(r);
  });
  return el("section", { class: "panel", "data-fold-key": "heroes-formations" },
    el("div", { class: "panel-head" },
      el("h2", {}, "Formations"),
      el("p", { class: "panel-sub" }, "Two heroes in front, three behind. Each hero can stand in one formation.")),
    el("label", { class: "check form-gear", for: "form-gear" },
      el("input", {
        type: "checkbox", id: "form-gear", checked: roster.withGear, disabled: !owned.length,
        onchange: (e) => change((r) => {
          const before = formSnapshot(r);
          r.withGear = e.target.checked;
          suggestInto(r, before, r.withGear
            ? "Counting equipment: formations re-suggested from each hero's power plus the equipment they wear."
            : "Not counting equipment: formations re-suggested from hero power alone.");
        }),
      }),
      el("span", {}, "Count the equipment each hero wears"),
      el("small", { class: "muted" }, roster.withGear
        ? "On: heroes are ranked by their own power plus the equipment they wear now, so a well-equipped hero can win a place over a stronger one with poor gear. Changing this re-suggests the formations."
        : "Off: heroes are ranked without equipment, since pieces can move between heroes, and the equipment plan below hands the pieces out. Turn it on to rank by hero + equipment as worn now; the formations are re-suggested.")),
    el("div", { class: "tank-actions" },
      el("button", {
        type: "button", class: "btn primary", id: "form-suggest", disabled: !owned.length,
        onclick: () => change((r) => suggestInto(r, formSnapshot(r), "Formations suggested.")),
      }, "Suggest from my heroes"),
      el("button", {
        type: "button", class: "btn", id: "form-clear", disabled: !used.size,
        onclick: () => change((r) => {
          ui.formUndo = { before: formSnapshot(r) };
          r.formations = Array.from({ length: FORMATIONS }, () => Array(FORMATION_SIZE).fill(null));
          ui.formUndo.after = ui.formAt = formSnapshot(r);
          ui.formMessage = "Formations cleared.";
        }),
      }, "Clear formations"),
      canUndo ? el("button", { type: "button", class: "btn", id: "form-undo", onclick: undo }, "Undo") : null,
      ui.formMessage && ui.formAt === formSnapshot(roster) ? el("p", { class: "plan-message", role: "status", id: "form-message" }, ui.formMessage) : null,
      owned.length ? null : el("p", { class: "muted small-note" }, "Tick the heroes you own in the roster to fill formations.")),
    el("div", { class: "form-grid" }, ...roster.formations.map((ids, n) => formationCard(roster, ids, n, owned, used, change, ex.formations[n], ex.withGear))),
    benchWhy(ex),
    referenceLineups());
}

function formationCard(roster, ids, n, owned, used, change, why, withGear) {
  const { main, count } = lineupFaction(ids);
  const notes = lineupNotes(roster, ids);
  const power = ids.filter(Boolean).reduce((s, id) => s + heroNow(roster, id).power.total, 0);
  const slot = (i) => {
    const id = `form-${n}-${i}`;
    const current = ids[i];
    return el("label", { class: "form-slot", for: id },
      el("span", { class: "field-label" }, i < FRONT ? `Front ${i + 1}` : `Back ${i - FRONT + 1}`),
      el("span", { class: "form-pick" },
        current ? portrait(HERO_BY_ID[current], "hp-small") : el("span", { class: "hp hp-small hp-empty", "aria-hidden": "true" }, "+"),
        el("select", {
          id,
          onchange: (e) => change((r) => {
            const v = e.target.value || null;
            r.formations = r.formations.map((f) => f.map((x) => (x === v ? null : x)));
            r.formations[n][i] = v;
          }),
        },
          el("option", { value: "", selected: !current }, "Empty"),
          ...owned.map((h) => el("option", { value: h.id, selected: h.id === current },
            `${h.name} · ${ROLE[h.role]} · ${troopOf(h)}${used.has(h.id) && h.id !== current ? ` (in formation ${used.get(h.id) + 1})` : ""}`)))));
  };
  return el("div", { class: "tank-box form-card-hero" },
    el("div", { class: "gear-head" },
      el("h3", {}, `Formation ${n + 1}`),
      main ? el("span", { class: `chip f-${main}` }, `${count[main]}× ${FACTIONS[main].name}`) : null),
    el("div", { class: "form-row" }, ...[0, 1].map(slot)),
    el("div", { class: "form-row" }, ...[2, 3, 4].map(slot)),
    power ? el("p", { class: "small-note" }, `${compact(power)} hero power, equipment included`) : null,
    main ? el("p", { class: "small-note" },
      `${FACTIONS[main].troop} troops beat ${FACTIONS[COUNTERS[main]].troop}s and lose to ${FACTIONS[counteredBy(main)].troop}s.`) : null,
    notes.length ? el("ul", { class: "form-notes" }, ...notes.map((x) => el("li", { class: x.kind === "warn" ? "warn-note" : x.kind === "good" ? "good-note" : "muted" }, x.text))) : null,
    formationWhy(why, withGear));
}

// ---------- why: formations ----------

const ord = (n) => {
  const v = n % 100;
  return `${n}${["th", "st", "nd", "rd"][(v - 20) % 10] || ["th", "st", "nd", "rd"][v] || "th"}`;
};
const nameOf = (id) => HERO_BY_ID[id].name;
const listNames = (ids) => (ids.length < 3 ? ids.map(nameOf).join(" and ") : `${ids.slice(0, -1).map(nameOf).join(", ")} and ${nameOf(ids.at(-1))}`);
const groupText = (group) => (group === "defense" ? "defense heroes" : "attack and support heroes");
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// "The strongest of 4 Blood Rose defense heroes left.", "Tied for 2nd strongest of…",
// "The only Blood Rose defense hero left."
function rankLine(h, one, many) {
  if (h.of === 1) return `The only ${one} left.`;
  const r = h.rank === 1 ? (h.tied ? "Tied for strongest" : "The strongest") : `${h.tied ? "Tied for" : "The"} ${ord(h.rank)} strongest`;
  return `${r} of ${h.of} ${many} left.`;
}

function heroWhy(f, h, i) {
  const hero = HERO_BY_ID[h.id];
  const main = f.current.faction;
  const F = FACTIONS[main].name;
  const own = FACTIONS[hero.faction].name;
  const left = f.mainLeft;
  let text;
  switch (h.reason) {
    case "front-defense":
      text = `a defense hero, and defense heroes hold the front row, where enemies strike first. ${rankLine(h, `${own} defense hero`, `${own} defense heroes`)}`;
      break;
    case "front-fill":
      text = `${F} had ${left.defense ? `only ${plural(left.defense, "defense hero", "defense heroes")}` : "no defense heroes"} left, so the sturdiest of the rest (DEF ${fmt.format(h.def)}${h.gear ? ", equipment included" : ""}) holds this front spot. A defense hero would hold it better.`;
      break;
    case "back-attack":
      text = `${ROLE[hero.role].toLowerCase()} heroes ${hero.role === "support" ? "back the team up" : "deal the damage"} from the back row. ${rankLine(h, `${own} attack or support hero`, `${own} attack and support heroes`)}`;
      break;
    case "back-defense":
      text = `a defense hero in the back: ${F} had ${left.other ? `only ${plural(left.other, "attack or support hero", "attack and support heroes")}` : "no attack or support heroes"} left, so its next strongest hero takes the spot.`;
      break;
    case "top-up":
      text = `from ${own}: ${F} had only ${plural(left.all, "hero")} left, so the strongest hero from another faction fills the slot. It doesn't count toward the ${F} bonus.`;
      break;
    default: // off-faction
      text = `from ${own}, placed by hand: ${listNames(f.spare.slice(0, 3))}${f.spare.length > 3 ? " and others" : ""} from ${F} ${f.spare.length === 1 ? "is" : "are"} still free, and would add to the faction bonus.`;
  }
  const where = i < FRONT ? `Front ${i + 1}` : `Back ${i - FRONT + 1}`;
  return el("li", {}, el("b", {}, `${where} · ${hero.name}`), ` (${ROLE[hero.role]}, ${powerText(h)}): `, text);
}

// "1.2M power" or "1.2M power: 800k hero + 400k equipment".
const powerText = (h) => `${compact(h.power)} power${h.gear ? `: ${compact(h.power - h.gear)} hero + ${compact(h.gear)} equipment` : ""}`;

function formationWhy(f, withGear) {
  if (!f || !f.heroes.some(Boolean) || !f.current.faction) return null;
  const main = f.current.faction;
  const F = FACTIONS[main].name;
  const pick = f.pick;
  const bonus = (same) => (1 + FACTION_SCORE * same).toFixed(2);
  // A team with more raw power that lost on the faction bonus, if any.
  const stronger = pick && f.options.find((o) => o.faction !== pick.faction && o.power > pick.power);
  const ties = pick ? f.options.filter((o) => o.score === pick.score).length : 0;
  const placed = f.heroes.filter(Boolean).length;
  const mixed = f.current.same <= 1 && placed > 1;
  const intro = mixed
    ? `A mixed team: no faction has enough heroes left (${f.n ? "after earlier formations" : "among yours"}) for a team of its own, so the planner takes the strongest heroes left, defense heroes in front.${ties > 1 ? ` The faction teams all score the same, so the faction shown is just the first in the planner's order.` : ""}`
    : `Built around ${F}. For each faction the planner builds its best team from the heroes left (${f.n ? "those not in earlier formations" : "all your heroes"}) and scores it: power ${withGear ? "with the equipment each hero wears" : "without equipment"} × (1 + ${FACTION_SCORE * 100}% per hero of that faction). ${F} scores highest${ties > 1 ? ` (tied; the planner keeps the first in its order)` : ""}.`;
  return foldDetails(`why-form-${f.n}`, "Why this lineup", { class: "why", id: `why-form-${f.n}` },
    el("p", { class: "small-note" },
      f.matches ? intro : `This lineup was changed by hand. It leans on ${F} (${f.current.same} of ${placed}). Here is how the planner scores the options from the heroes left:`,
      stronger && f.matches && !mixed ? ` ${FACTIONS[stronger.faction].name}'s best team has more raw power (${compact(stronger.power)} vs ${compact(pick.power)}), but only ${stronger.same} of its heroes ${stronger.same === 1 ? "is" : "are"} ${FACTIONS[stronger.faction].name}, so the faction bonus puts ${F} ahead.` : ""),
    el("ul", { class: "why-scores" }, ...f.options.map((o) => el("li", { class: pick && o.faction === pick.faction ? "is-pick" : "" },
      el("b", {}, FACTIONS[o.faction].name),
      `: ${compact(o.power)} × ${bonus(o.same)} (${o.same} of 5 from ${FACTIONS[o.faction].name}) = ${compact(o.score)}`,
      pick && o.faction === pick.faction ? " · the planner's pick" : ""))),
    !f.matches ? el("p", { class: "small-note" }, `This lineup: ${compact(f.current.power)} × ${bonus(f.current.same)} = ${compact(f.current.score)}.`,
      pick ? ` The planner would put ${listNames(pick.ids.slice(0, FRONT).filter(Boolean))} in front and ${listNames(pick.ids.slice(FRONT).filter(Boolean))} behind.` : "") : null,
    el("ul", { class: "why-list" }, ...f.heroes.map((h, i) => (h ? heroWhy(f, h, i) : null))),
    el("p", { class: "muted small-note" }, withGear
      ? "Power here counts the equipment each hero wears now, and outfits. The equipment plan below may move pieces; after applying it, suggest again to re-check. The 5% per hero is one guide's estimate of the faction bonus."
      : "Power here leaves out equipment, which can move between heroes (see the equipment plan); outfits count. Tick “Count the equipment each hero wears” to rank with it. The 5% per hero is one guide's estimate of the faction bonus."));
}

// Owned heroes in no formation, and why.
function benchWhy(ex) {
  if (!ex.bench.length || !ex.formations.some((f) => f.heroes.some(Boolean))) return null;
  const line = (b) => {
    const hero = HERO_BY_ID[b.id];
    const F = FACTIONS[hero.faction].name;
    let text;
    if (b.reason === "outranked") text = `Formation ${b.n + 1} is built around ${F} and already has ${b.stronger} stronger ${F} ${groupText(b.group)}.`;
    else if (b.reason === "room") text = `Formation ${b.n + 1} (${F}) has an empty slot: Suggest from my heroes would fill it.`;
    else if (b.reason === "weaker-pick") text = `Formation ${b.n + 1} (${F}) was set by hand and leaves out this stronger hero; Suggest from my heroes would reconsider.`;
    else text = `No formation is built around ${F}: the other factions' teams scored higher, and alone in another faction's team this hero adds no faction bonus.`;
    return el("li", {}, el("b", {}, hero.name), ` (${F}, ${ROLE[hero.role]}, ${powerText(b)}): `, text);
  };
  return foldDetails("why-bench", `Heroes not in a formation (${ex.bench.length})`, { class: "why", id: "why-bench" },
    el("ul", { class: "why-list" }, ...ex.bench.map(line)));
}

function referenceLineups() {
  return el("details", { class: "tank-table" },
    el("summary", {}, "Best five per faction, with every hero fully upgraded"),
    el("p", { class: "muted small-note" }, "For each faction: the two strongest defense heroes in front and the three strongest attack or support heroes behind, by power at full upgrades (no equipment). A guide to who is worth building, not a rule."),
    el("div", { class: "table-scroll" },
      el("table", { class: "data" },
        el("thead", {}, el("tr", {}, el("th", {}, "Faction"), el("th", {}, "Front row"), el("th", {}, "Back row"))),
        el("tbody", {}, ...idealLineups().map((l) => el("tr", {},
          el("th", { scope: "row" }, `${FACTIONS[l.faction].name} (${FACTIONS[l.faction].troop})`),
          el("td", {}, l.ids.slice(0, FRONT).map((id) => HERO_BY_ID[id].name).join(", ")),
          el("td", {}, l.ids.slice(FRONT).map((id) => HERO_BY_ID[id].name).join(", "))))))));
}

function guidePanel() {
  const item = (title, text) => el("li", {}, el("b", {}, title), ` ${text}`);
  return el("section", { class: "panel", "data-fold-key": "heroes-guide", "data-fold-default": "folded" },
    el("div", { class: "panel-head" },
      el("h2", {}, "Placement guide"),
      el("p", { class: "panel-sub" }, "Rules of thumb from community guides. Check them on the formation screen in the game.")),
    el("ul", { class: "guide-list" },
      item("Front row (2):", "defense heroes. Enemies reach them first, so they need DEF and troop HP more than damage."),
      item("Back row (3):", "attack and support heroes. They deal the damage while the front holds."),
      item("One faction, one troop type:", "each faction leads one troop type: Blood Rose with Assaulters, Wings of Dawn with Shooters, Guard of Order with Riders. Heroes and troops that match get the faction bonus; a mismatch gets nothing."),
      item("Stack the faction:", "the bonus grows with each hero from the same faction, and all five from one faction gives the most. One guide reports +5% troop ATK and DEF per matching hero and +10% troop capacity at five; the game's formation screen shows the real figure."),
      item("Counters:", "Shooters beat Assaulters, Assaulters beat Riders, Riders beat Shooters. Scout first and send the formation that counters the enemy's."),
      item("First formation:", "your strongest heroes and best troops; it attacks and defends first. Keep gathering heroes in their own formation for resource runs."),
      item("Gear:", "attack heroes take the gun first, defense heroes the armor. The equipment plan applies this to the pieces you have.")),
    el("p", { class: "muted small-note" },
      "Sources: hero stats, costs and equipment from wild-hoggs.com; troop types and counters from lastz.gg's formation guide; row layout and the faction bonus figures from packsify.com's formation guide."));
}
