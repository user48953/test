// The Tank tab: vehicle level (blueprints), modifications (wrenches), the
// blueprint discounts, and how the vehicle's look changes by level.

import { el, fmt, compact } from "./dom.js";
import {
  TANK, MODS, MAX_LEVEL, NODES_PER_MOD, FINAL_LEVEL, FORM_STEPS, HERO_ATK, HERO_DEF, emptyTank, earnedRating, discounts,
  upgradePlan, planFor, levelWithBlueprints, nodeBlocker, finalNodeBlocker, modBlocker, nodesDone, wrenchesLeft, currentMod,
  spendWrenches, tankTotals,
} from "./tank.js";

// ---------- the vehicle, drawn ----------
// Simple side views, one per form (not the game's art). Body in ink, weapon in accent.

const WHEELS = (xs, y, r) => xs.map((x) => `<circle cx="${x}" cy="${y}" r="${r}"/><circle class="hub" cx="${x}" cy="${y}" r="${r * 0.4}"/>`).join("");
const TRACKS = '<rect x="14" y="36" width="92" height="14" rx="7"/>' + WHEELS([24, 40, 56, 72, 88, 98], 43, 4.2);
const FORM_ART = [
  // Conqueror: an open jeep with a roll bar and a small launcher.
  `<path d="M14 32h88l-4-10H72l-8-8H44l-6 8H20z"/><path class="frame" d="M46 14v-6h18v6" fill="none" stroke-width="3"/>${WHEELS([32, 86], 38, 8)}<rect class="gun" x="74" y="8" width="22" height="6" rx="2" transform="rotate(-12 74 11)"/>`,
  // Cheetah: a six-wheeled armored car with a small turret.
  `<path d="M12 34h96l-6-14H82l-4-6H26l-8 6H12z"/><rect x="42" y="6" width="26" height="10" rx="3"/><rect class="gun" x="66" y="8" width="26" height="4" rx="2"/>${WHEELS([26, 48, 90], 38, 7)}`,
  // Hercules: a tracked tank with a long gun.
  `${TRACKS}<path d="M10 36h100l-8-12H20z"/><path d="M36 24l6-10h30l6 10z"/><rect class="gun" x="74" y="15" width="40" height="5" rx="2"/>`,
  // Destroyer: a tracked carrier with a raised missile pod.
  `${TRACKS}<path d="M10 36h100l-8-12H20z"/><g transform="rotate(-24 60 22)"><rect class="gun" x="38" y="8" width="46" height="16" rx="3"/><circle class="hub" cx="78" cy="12" r="2.5"/><circle class="hub" cx="78" cy="20" r="2.5"/><circle class="hub" cx="70" cy="12" r="2.5"/><circle class="hub" cx="70" cy="20" r="2.5"/></g>`,
  // Destroyer-EX: a tracked carrier with a laser emitter on a mast.
  `${TRACKS}<path d="M10 36h100l-8-12H20z"/><rect x="52" y="12" width="6" height="14"/><path class="gun" d="M42 12l13-10 13 10-13 6z"/><path class="beam" d="M68 8h40M66 4h30" fill="none" stroke-width="2" stroke-linecap="round"/>`,
];

export function vehicleArt(form, cls = "veh") {
  return el("span", { class: cls, html: `<svg viewBox="0 0 120 56" aria-hidden="true">${FORM_ART[form]}</svg>` });
}

// What each modification does, in short. The game's own text is longer.
const MOD_NOTES = {
  elite_weapon: "Upgrades the main weapon.",
  elite_tire: "Upgrades the tires.",
  elite_trunk: "Upgrades the trunk.",
  ultimate_upgrade: "The last trunk upgrade.",
  extra_grenades: "The skill fires two grenade launchers.",
  grenade_launcher_upgrade: "Bigger, deadlier grenade blasts.",
  heavy_grenades: "A heavy launcher: faster fire, more ammo.",
  grenade_launcher_transformation: "A reworked launcher for more grenade damage.",
  cheetah_armored_vehicle: "New look: the jeep becomes an armored car firing magnetic storm rounds.",
  disturbance_magnetic_storm: "Storm rounds burst on hit for area damage.",
  magnetic_storm_shield: "The skill shields your troops (damage reduction) for a moment.",
  plasma_chain: "The skill also sets off chain lightning.",
  ultimate_magnetic_storm: "More damage from storm rounds and chain lightning.",
  hercules: "New look: an armored tank whose shells knock enemies back.",
  war_frenzy: "A short boost to your troops' damage and damage reduction.",
  thermo_bomb: "Shells leave a burning zone that keeps hurting.",
  rapid_reload: "Shorter shell cooldown and a longer burn.",
  inferno_furnace: "More shell and fire damage over a wider area.",
  destroyer: "New look: a missile carrier that fires wide missile volleys.",
  apocalypse_vision: "Each volley boosts your troops' damage and damage reduction.",
  bio_virus: "Missiles leave a toxic cloud that stacks damage.",
  preemptive_strike: "Shorter missile cooldown and more missile damage.",
  shield_boost: "A stronger boost after each volley.",
  destroyer_ex: "New look: a laser carrier that also strikes once as each battle starts.",
  phase_amp: "Laser hits boost your troops' damage and damage reduction.",
  light_rift_split: "Laser hits splash nearby enemies.",
  rapid_rushfire: "Shorter laser cooldown and more laser damage.",
  phase_ascend: "A stronger laser boost.",
};
const WEAPONS = ["Grenade launcher", "Magnetic storm rounds", "Knock-back shells", "Missile volleys", "Laser beams"];

// Modifications grouped by the form they lead to: the last one in each group changes the look.
const GROUPS = (() => {
  const ends = TANK.forms.filter((f) => f.mod != null).map((f) => f.mod);
  const groups = [];
  let start = 0;
  for (const end of [...ends, MODS.length - 1]) {
    if (end < start) continue;
    groups.push({ from: start, to: end, form: Math.min(groups.length + 1, TANK.forms.length - 1), last: end === MODS.length - 1 && !ends.includes(end) });
    start = end + 1;
  }
  return groups;
})();

// ---------- view state (not saved) ----------

const ui = { open: null, confirmReset: false, confirmTimer: null, message: "" };

// ---------- small controls ----------

const signed = (n, unit) => `+${fmt.format(n)}${unit}`;
const effectText = (e) => `${e.label} ${signed(e.value, e.unit)}`;
const BP = "blueprints";

function stepper(id, value, { min, max, onSet, steps = [1, 10], label }) {
  const btn = (d) => el("button", {
    type: "button", class: "step", id: `${id}-${d > 0 ? "p" : "m"}${Math.abs(d)}`,
    disabled: d < 0 ? value <= min : value >= max, "aria-label": `${label} ${d > 0 ? "+" : ""}${d}`,
    onclick: () => onSet(Math.max(min, Math.min(max, value + d))),
  }, d > 0 ? `+${d}` : `−${-d}`);
  return el("div", { class: "stepper-row", role: "group", "aria-label": label },
    ...[...steps].reverse().map((s) => btn(-s)),
    el("input", {
      type: "number", id, class: "num-input", min, max, value, inputmode: "numeric", "aria-label": label,
      onchange: (e) => onSet(Math.max(min, Math.min(max, Math.round(Number(e.target.value)) || 0))),
    }),
    ...steps.map((s) => btn(s)));
}

function numberField(id, label, value, onSet, hint) {
  return el("label", { class: "field", for: id },
    el("span", { class: "field-label" }, label),
    el("input", {
      type: "number", id, class: "num-input wide", min: 0, value: value || "", placeholder: "0", inputmode: "numeric",
      onchange: (e) => onSet(Math.max(0, Math.round(Number(e.target.value)) || 0)),
    }),
    hint ? el("small", { class: "muted" }, hint) : null);
}

// ---------- the view ----------

// `tank` is the saved state; `change(fn)` mutates it, saves and redraws.
export function renderTank(root, tank, change) {
  const focusId = document.activeElement?.id;
  const totals = tankTotals(tank);
  const d = discounts(tank);
  const earned = earnedRating(tank);
  root.replaceChildren(
    summaryPanel(tank, totals, earned, change),
    formsPanel(tank, totals),
    upgradePanel(tank, d, earned, change),
    modifyPanel(tank, change),
    bonusPanel(totals),
  );
  if (focusId) document.getElementById(focusId)?.focus();
}

function summaryPanel(tank, totals, earned, change) {
  const form = TANK.forms[totals.form];
  const next = FORM_STEPS[totals.form + 1];
  const rating = TANK.ratings[earned.rank];
  const highest = MODS.reduce((lv, m, i) => (tank.subs[i] || tank.nodes[i] ? Math.max(lv, m.level) : lv), tank.finalNodes ? FINAL_LEVEL : 0);
  const reset = () => {
    if (!ui.confirmReset) {
      ui.confirmReset = true;
      clearTimeout(ui.confirmTimer);
      ui.confirmTimer = setTimeout(() => change(() => (ui.confirmReset = false)), 4000);
      return change(() => {});
    }
    ui.confirmReset = false;
    change((t) => {
      const keep = { skill: t.skill, license: t.license, rating: t.rating, stock: t.stock };
      Object.assign(t, emptyTank(), keep);
      ui.message = "Tank reset to level 0. Your discounts and stock are kept.";
    });
  };
  return el("section", { class: "panel tank-top" },
    el("div", { class: "tank-hero" },
      vehicleArt(totals.form, "veh veh-big"),
      el("div", {},
        el("div", { class: "eyebrow" }, "Your vehicle"),
        el("h2", { class: "tank-name" }, form.name),
        el("p", { class: "muted" }, next
          ? `Next look: ${next.name}, at vehicle Lv ${next.level} once ${MODS[next.mod].name === next.name ? "its modification" : MODS[next.mod].name} is finished.`
          : "Final form."))),
    el("div", { class: "tank-level" },
      el("span", { class: "eyebrow" }, "Vehicle level"),
      stepper("tank-level", tank.level, { min: 0, max: MAX_LEVEL, label: "Vehicle level", onSet: (v) => change((t) => (t.level = v)) }),
      highest > tank.level ? el("p", { class: "warn-note" }, `Your modifications need at least Lv ${highest}.`) : null),
    el("div", { class: "kpis tank-kpis" },
      kpi("Vehicle power", compact(totals.power), `${compact(totals.upgradePower)} level · ${compact(totals.modPower)} mods · ${compact(totals.nodePower)} nodes`),
      kpi(HERO_ATK, signed(totals.hero[HERO_ATK], ""), "each hero"),
      kpi(HERO_DEF, signed(totals.hero[HERO_DEF], ""), "each hero"),
      kpi("Modification Rating", rating.name, earned.toNext ? `${fmt.format(earned.toNext)} rating EXP to the next` : "Top rating", earned.progress),
      kpi("Wrenches", `${fmt.format(totals.wrenchesSpent)} spent`, `${fmt.format(totals.wrenchesLeft)} to finish`),
      kpi("Node blueprints", `${compact(totals.nodeBlueprints)} spent`, `${compact(totals.nodeBlueprintsLeft)} to finish`)),
    el("div", { class: "tank-actions" },
      el("button", {
        type: "button", class: "btn", id: "tank-max",
        onclick: () => change((t) => {
          t.level = MAX_LEVEL;
          t.subs = MODS.map((m) => m.subLevels);
          t.nodes = MODS.map(() => NODES_PER_MOD);
          t.finalNodes = TANK.finalNodes.length;
          ui.message = "Everything maxed: vehicle Lv 350 and all 49 modifications.";
        }),
      }, "Max everything"),
      el("button", { type: "button", class: `btn${ui.confirmReset ? " danger" : ""}`, id: "tank-reset", onclick: reset },
        ui.confirmReset ? "Click again to reset" : "Reset tank"),
      ui.message ? el("p", { class: "plan-message", role: "status" }, ui.message) : null));
}

function kpi(label, value, sub, progress) {
  return el("div", { class: "kpi" },
    el("span", { class: "eyebrow" }, label),
    el("div", { class: "value" }, value),
    progress !== undefined ? el("span", { class: "meter" }, el("i", { style: `width:${Math.round(progress * 100)}%` })) : null,
    el("div", { class: "sub" }, sub));
}

// How the vehicle looks at each stage, and what it takes to get there.
function formsPanel(tank, totals) {
  return el("section", { class: "panel" },
    el("div", { class: "panel-head" },
      el("h2", {}, "How it changes"),
      el("p", { class: "panel-sub" }, "The vehicle takes a new form when its milestone modification is finished. Wrenches and blueprints are totals from zero.")),
    el("ol", { class: "forms" }, ...FORM_STEPS.map((f, n) => {
      const state = n < totals.form ? "done" : n === totals.form ? "now" : n === totals.form + 1 ? "next" : "later";
      return el("li", { class: `form-card is-${state}` },
        vehicleArt(n),
        el("div", { class: "form-name" }, f.name),
        el("div", { class: "eyebrow" }, n === 0 ? "Starting form" : `Vehicle Lv ${f.level}`),
        el("div", { class: "form-weapon" }, WEAPONS[n]),
        n ? el("small", { class: "muted" }, `${fmt.format(f.wrenches)} wrenches · ${compact(f.nodeBlueprints)} node ${BP}`) : el("small", { class: "muted" }, "No cost"),
        el("span", { class: `chip ${state === "done" || state === "now" ? "done" : state === "next" ? "active" : "locked"}` },
          state === "now" ? "Current" : state === "done" ? "Done" : state === "next" ? "Next" : "Later"));
    })));
}

// ---------- upgrade: blueprints ----------

function upgradePanel(tank, d, earned, change) {
  const target = tank.target ?? MAX_LEVEL;
  const to = Math.max(target, tank.level);
  const plan = planFor(tank, tank.level, to);
  const plain = upgradePlan(tank.level, to);
  const noLicense = upgradePlan(tank.level, to, { ...d, license: false });
  const reach = levelWithBlueprints(tank, tank.stock.blueprints);
  const est = tank.license ? "≈ " : "";
  const ratingSelect = el("select", {
    id: "tank-rating",
    onchange: (e) => change((t) => (t.rating = e.target.value === "auto" ? null : Number(e.target.value))),
  },
  el("option", { value: "auto" }, `From your progress: ${TANK.ratings[earned.rank].name}`),
  ...TANK.ratings.map((r, n) => el("option", { value: n }, `${n + 1}. ${r.name}${r.discount ? ` · −${r.discount}% ${BP}` : ""}${r.expBonus ? ` · +${r.expBonus}% EXP` : ""}`)));
  ratingSelect.value = tank.rating == null ? "auto" : String(tank.rating);
  const skillLevel = el("select", { id: "tank-skill-level", onchange: (e) => change((t) => (t.skill.level = Number(e.target.value))) },
    ...Array.from({ length: TANK.heroSkill.expByLevel.length + 1 }, (_, n) => el("option", { value: n }, n ? `Skill Lv ${n}` : "Not unlocked")));
  skillLevel.value = String(tank.skill.level);
  const skillStars = el("select", { id: "tank-skill-stars", onchange: (e) => change((t) => (t.skill.stars = Number(e.target.value))) },
    ...[0, 1, 2, 3, 4, 5].map((n) => el("option", { value: n }, `${n}★`)));
  skillStars.value = String(tank.skill.stars);

  return el("section", { class: "panel" },
    el("div", { class: "panel-head" },
      el("h2", {}, "Upgrade with blueprints"),
      el("p", { class: "panel-sub" }, "Each upgrade spends Modification Blueprints for EXP; enough EXP raises the vehicle a level. Spare EXP carries over.")),
    el("div", { class: "tank-grid" },
      el("div", { class: "tank-box" },
        el("h3", {}, "Blueprint discounts"),
        el("label", { class: "field", for: "tank-rating" }, el("span", { class: "field-label" }, "Modification Rating"), ratingSelect,
          el("small", { class: "muted" }, "Earned from modifications and blueprint nodes. Pick one by hand if your game shows another.")),
        el("div", { class: "field" }, el("span", { class: "field-label" }, `${TANK.heroSkill.hero}'s ${TANK.heroSkill.skill} skill`),
          el("div", { class: "field-row" }, skillLevel, skillStars),
          el("small", { class: "muted" }, `+${d.skill}% upgrade EXP. Her stars add to it.`)),
        el("label", { class: "check", for: "tank-license" },
          el("input", { type: "checkbox", id: "tank-license", checked: tank.license, onchange: (e) => change((t) => (t.license = e.target.checked)) }),
          el("span", {}, "Advanced Mod License"),
          el("small", { class: "muted" }, `Upgrades can crit for 2–10× EXP: about ${TANK.licenseExp.toFixed(2)}× on average, so totals with it are estimates (≈).`)),
        el("p", { class: "tank-sum" }, `Upgrades cost `, el("b", {}, d.discount ? `−${d.discount}% ${BP}` : `full price`),
          ` and give `, el("b", {}, `+${Math.round(d.expBonus * 10) / 10}% EXP`), tank.license ? ", with the license's crits" : "", ".")),
      el("div", { class: "tank-box" },
        el("h3", {}, "Cost to a level"),
        el("span", { class: "field-label" }, "Target vehicle level"),
        stepper("tank-target", target, { min: 0, max: MAX_LEVEL, label: "Target vehicle level", onSet: (v) => change((t) => (t.target = v)) }),
        to > tank.level
          ? el("div", { class: "tank-result" },
            el("div", {}, el("span", { class: "eyebrow" }, `Lv ${tank.level} → ${to}`), el("b", { class: "big num" }, `${est}${fmt.format(plan.blueprints)}`), ` ${BP}`),
            el("div", { class: "muted" }, `${est}${fmt.format(plan.upgrades)} upgrades`),
            plain.blueprints > plan.blueprints ? el("div", { class: "good-note" }, `Saves ${est}${fmt.format(plain.blueprints - plan.blueprints)} against no discounts (${fmt.format(plain.blueprints)}).`) : null,
            tank.license && noLicense.blueprints > plan.blueprints ? el("div", { class: "muted" }, `The license saves about ${fmt.format(noLicense.blueprints - plan.blueprints)}.`) : null)
          : el("p", { class: "muted" }, "Pick a target above your vehicle level."),
        numberField("tank-stock-bp", "Blueprints you have", tank.stock.blueprints, (v) => change((t) => (t.stock.blueprints = v))),
        tank.stock.blueprints
          ? el("p", { class: "tank-sum" }, "They take the vehicle to ", el("b", {}, `${est}Lv ${reach.level}`),
            reach.level < MAX_LEVEL ? `, with ${fmt.format(reach.left)} left; the next level needs ${est}${fmt.format(reach.nextNeeds)} more.` : ".")
          : null)),
    to > tank.level ? levelTable(plan, est) : null);
}

function levelTable(plan, est) {
  return el("details", { class: "tank-table" },
    el("summary", {}, `Level by level (${plan.rows.length} levels)`),
    el("div", { class: "table-scroll" },
      el("table", { class: "log" },
        el("thead", {}, el("tr", {},
          el("th", { class: "num" }, "Lv"), el("th", { class: "num" }, "Upgrades"), el("th", { class: "num" }, "Each"),
          el("th", { class: "num" }, "Blueprints"), el("th", { class: "num" }, "Running total"), el("th", { class: "num" }, "Power"),
          el("th", { class: "num" }, "Hero ATK/DEF"))),
        el("tbody", {}, ...plan.rows.map((r) => el("tr", {},
          el("td", { class: "num" }, r.level), el("td", { class: "num" }, `${est}${r.upgrades}`), el("td", { class: "num" }, fmt.format(r.each)),
          el("td", { class: "num" }, `${est}${fmt.format(r.blueprints)}`), el("td", { class: "num" }, `${est}${fmt.format(r.total)}`),
          el("td", { class: "num" }, compact(r.power)), el("td", { class: "num" }, `+${fmt.format(r.heroBonus)}`)))))));
}

// ---------- modify: wrenches ----------

function modifyPanel(tank, change) {
  const cur = currentMod(tank);
  const spend = spendWrenches(tank, tank.stock.wrenches);
  const openGroup = ui.open ?? GROUPS.findIndex((g) => cur != null && cur >= g.from && cur <= g.to);
  return el("section", { class: "panel" },
    el("div", { class: "panel-head" },
      el("h2", {}, "Modify with wrenches"),
      el("p", { class: "panel-sub" }, `Each modification needs the vehicle at its level, the one before it finished, and its ${NODES_PER_MOD} blueprint nodes. Its sub-levels cost Golden Wrenches.`)),
    el("div", { class: "tank-grid" },
      numberField("tank-stock-wr", "Wrenches you have", tank.stock.wrenches, (v) => change((t) => (t.stock.wrenches = v))),
      tank.stock.wrenches ? wrenchReach(tank, spend) : null),
    el("div", { class: "mod-groups" }, ...GROUPS.map((g, gi) => modGroup(tank, g, gi, gi === openGroup, change))),
    finalNodesRow(tank, change));
}

function wrenchReach(tank, spend) {
  const changed = MODS.map((m, i) => [m, i]).filter(([, i]) => spend.subs[i] !== tank.subs[i]);
  const last = changed.at(-1);
  return el("p", { class: "tank-sum" },
    changed.length
      ? [`They take you to `, el("b", {}, `${last[0].name} ${spend.subs[last[1]]}/${last[0].subLevels}`), ` (${fmt.format(spend.spent)} spent, ${fmt.format(spend.left)} left).`]
      : "Nothing to spend them on right now.",
    spend.stop ? ` Then: ${spend.stop.why === "Wrenches" ? `${MODS[spend.stop.mod].name} needs ${fmt.format(MODS[spend.stop.mod].wrenches)} per sub-level` : `${MODS[spend.stop.mod].name} needs ${spend.stop.why}`}.` : "");
}

function modGroup(tank, g, gi, open, change) {
  const mods = MODS.slice(g.from, g.to + 1);
  const done = mods.filter((m, k) => tank.subs[g.from + k] >= m.subLevels).length;
  const left = mods.reduce((s, m, k) => s + wrenchesLeft(tank, g.from + k), 0);
  const title = g.last ? `${TANK.forms[TANK.forms.length - 1].name} upgrades` : `Toward ${TANK.forms[g.form].name}`;
  const bodyId = `mod-group-${gi}`;
  return el("div", { class: `mod-group${open ? " is-open" : ""}` },
    el("h3", { class: "tree-h" },
      el("button", {
        type: "button", class: "mod-toggle", id: `mod-toggle-${gi}`, "aria-expanded": String(open), "aria-controls": bodyId,
        onclick: () => change(() => (ui.open = open ? -1 : gi)),
      },
      vehicleArt(g.form, "veh veh-small"),
      el("span", { class: "mod-group-title" },
        el("span", { class: "tree-name" }, title),
        el("small", { class: "muted" }, `Lv ${mods[0].level}–${mods.at(-1).level} · ${done}/${mods.length} done · ${fmt.format(left)} wrenches to go`)),
      el("span", { class: "tree-chev", html: '<span class="ico"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>' }))),
    open ? el("ol", { class: "mod-list", id: bodyId, start: g.from + 1 }, ...mods.map((m, k) => modRow(tank, g.from + k, change))) : null);
}

function modRow(tank, i, change) {
  const m = MODS[i];
  const sub = tank.subs[i];
  const nd = nodesDone(tank, i);
  const why = modBlocker(tank, i);
  const nodeWhy = nodeBlocker(tank, i);
  const nextStarted = i + 1 < MODS.length && (tank.subs[i + 1] > 0 || tank.nodes[i + 1] > 0);
  const downWhy = sub === 0 ? null : nextStarted && sub === m.subLevels ? `${MODS[i + 1].name} is started` : null;
  const phase = m.phases.filter((p) => p.sub <= Math.max(sub, 0)).at(-1);
  const maxPhase = m.phases.at(-1);
  const state = sub >= m.subLevels ? "maxed" : why ? "locked" : "ready";
  const finishBefore = i > 0 && !(MODS.slice(0, i).every((x, k) => tank.subs[k] >= x.subLevels) && nd >= NODES_PER_MOD);
  return el("li", { class: `mod-row is-${state}${m.form >= 0 ? " is-form" : ""}` },
    el("div", { class: "mod-head" },
      el("div", {},
        el("div", { class: "mod-name" }, m.name, m.form >= 0 ? el("span", { class: "chip active" }, "New look") : null),
        el("div", { class: "muted" }, `Vehicle Lv ${m.level} · ${fmt.format(m.wrenches)} wrenches per sub-level · ${MOD_NOTES[m.key] || ""}`)),
      el("span", { class: "mod-lvl num" }, `${sub}/${m.subLevels}`)),
    el("span", { class: "meter" }, el("i", { style: `width:${(sub / m.subLevels) * 100}%` })),
    el("div", { class: "mod-controls" },
      el("div", { class: "mod-ctl" },
        el("span", { class: "eyebrow" }, "Blueprint nodes"),
        el("div", { class: "pips", "aria-label": `${nd} of ${NODES_PER_MOD} blueprint nodes done` }, ...Array.from({ length: NODES_PER_MOD }, (_, k) => el("i", { class: k < nd ? "on" : "" }))),
        el("button", { type: "button", class: "step", id: `node-m-${i}`, "aria-label": `Undo a blueprint node of ${m.name}`, disabled: nd === 0 || sub > 0, title: sub > 0 ? "The modification is started" : "", onclick: () => change((t) => (t.nodes[i] = nd - 1)) }, "−"),
        el("button", { type: "button", class: "step", id: `node-p-${i}`, "aria-label": `Do the next blueprint node of ${m.name}`, disabled: Boolean(nodeWhy), title: nodeWhy && nodeWhy !== "done" ? nodeWhy : "", onclick: () => change((t) => (t.nodes[i] = nd + 1)) }, "+"),
        nd < NODES_PER_MOD ? el("small", { class: "muted" }, `next: ${m.nodes[nd].part}, ${fmt.format(m.nodes[nd].blueprints)} ${BP}`) : null),
      el("div", { class: "mod-ctl" },
        el("span", { class: "eyebrow" }, "Sub-levels"),
        el("button", { type: "button", class: "step", id: `mod-m-${i}`, "aria-label": `Remove a sub-level of ${m.name}`, disabled: sub === 0 || Boolean(downWhy), title: downWhy || "", onclick: () => change((t) => (t.subs[i] = sub - 1)) }, "−"),
        el("button", { type: "button", class: "step", id: `mod-p-${i}`, "aria-label": `Add a sub-level of ${m.name}`, disabled: Boolean(why), title: why && why !== "maxed" ? why : "", onclick: () => change((t) => (t.subs[i] = sub + 1)) }, "+"),
        el("small", { class: "muted" }, sub < m.subLevels ? `${fmt.format(wrenchesLeft(tank, i))} wrenches to max` : "Maxed")),
      finishBefore && tank.level >= m.level
        ? el("button", {
          type: "button", class: "btn small", id: `mod-upto-${i}`,
          onclick: () => change((t) => {
            for (let k = 0; k < i; k++) {
              t.subs[k] = MODS[k].subLevels;
              t.nodes[k] = NODES_PER_MOD;
            }
            t.nodes[i] = NODES_PER_MOD;
            ui.message = `Marked everything before ${m.name} as done, and its blueprint nodes.`;
          }),
        }, "Mark all before as done")
        : null),
    why && why !== "maxed" && sub < m.subLevels ? el("p", { class: "n-why" }, `Needs ${why}`) : null,
    el("details", { class: "mod-more" },
      el("summary", {}, "Bonuses and nodes"),
      el("div", { class: "mod-bonus" },
        el("div", {}, el("span", { class: "eyebrow" }, "At max"), ` ${m.heroStat} +${fmt.format(m.hero.at(-1))} · `,
          maxPhase.effects.map(effectText).join(" · "), ` · ${compact(m.power.at(-1))} power · ${fmt.format(m.rating.at(-1))} rating EXP`),
        sub ? el("div", {}, el("span", { class: "eyebrow" }, "Now"), ` ${m.heroStat} +${fmt.format(m.hero[sub - 1])}`, phase ? ` · ${phase.effects.map(effectText).join(" · ")}` : "") : null,
        el("div", {}, el("span", { class: "eyebrow" }, "Troop bonuses by sub-level"), " ", m.phases.map((p) => `${p.sub}: ${p.effects.map(effectText).join(", ")}`).join(" · "))),
      el("ol", { class: "node-list" }, ...m.nodes.map((n, k) => el("li", { class: k < nd ? "on" : "" },
        `${n.part} · ${fmt.format(n.blueprints)} ${BP} · ${effectText(n.effect)} · ${compact(n.power)} power`)))));
}

function finalNodesRow(tank, change) {
  const why = finalNodeBlocker(tank);
  const n = tank.finalNodes;
  const total = TANK.finalNodes.reduce((s, x) => s + x.blueprints, 0);
  return el("div", { class: "mod-row final-nodes" },
    el("div", { class: "mod-head" },
      el("div", {},
        el("div", { class: "mod-name" }, "Last blueprint nodes"),
        el("div", { class: "muted" }, `After ${MODS.at(-1).name}, vehicle Lv ${FINAL_LEVEL}: ${TANK.finalNodes.length} nodes, ${fmt.format(total)} ${BP}.`)),
      el("span", { class: "mod-lvl num" }, `${n}/${TANK.finalNodes.length}`)),
    el("div", { class: "mod-controls" },
      el("div", { class: "mod-ctl" },
        el("div", { class: "pips" }, ...TANK.finalNodes.map((_, k) => el("i", { class: k < n ? "on" : "" }))),
        el("button", { type: "button", class: "step", id: "final-m", "aria-label": "Undo a last blueprint node", disabled: n === 0, onclick: () => change((t) => (t.finalNodes = n - 1)) }, "−"),
        el("button", { type: "button", class: "step", id: "final-p", "aria-label": "Do the next last blueprint node", disabled: Boolean(why), title: why && why !== "done" ? why : "", onclick: () => change((t) => (t.finalNodes = n + 1)) }, "+"),
        why && why !== "done" ? el("small", { class: "muted" }, `Needs: ${why}`) : null)));
}

// ---------- bonuses ----------

function bonusPanel(totals) {
  return el("section", { class: "panel" },
    el("div", { class: "panel-head" },
      el("h2", {}, "Tank bonuses"),
      el("p", { class: "panel-sub" }, "Everything your vehicle level, modifications and blueprint nodes give now.")),
    el("div", { class: "bonuses" },
      el("span", { class: "bonus" }, `${HERO_ATK} +${fmt.format(totals.hero[HERO_ATK])}`),
      el("span", { class: "bonus" }, `${HERO_DEF} +${fmt.format(totals.hero[HERO_DEF])}`),
      ...totals.effects.map((e) => el("span", { class: "bonus" }, effectText(e))),
      totals.effects.length ? null : el("span", { class: "muted" }, "No troop bonuses yet.")));
}
