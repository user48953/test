// The Tank tab: vehicle level (blueprints), modifications (wrenches), the
// blueprint discounts, how the vehicle's look changes by level, the exterior
// modules and the tactical plugins.

import { el, fmt, compact, stepper, numberField, kpi, foldAll, foldButtons } from "./dom.js";
import {
  TANK, MODS, MAX_LEVEL, NODES_PER_MOD, FINAL_LEVEL, FORM_STEPS, HERO_ATK, HERO_DEF, emptyTank, earnedRating, discounts,
  upgradePlan, planFor, levelWithBlueprints, nodeBlocker, finalNodeBlocker, modBlocker, nodesDone, wrenchesLeft, currentMod,
  spendWrenches, tankTotals, EXTERIOR, MODULE_MAX, PLUGINS, pluginGrade, modulePct, moduleStats, moduleExp, moduleFeed,
  pluginStats, pluginTarget, pluginCost,
} from "./tank.js";

// ---------- the vehicle ----------
// Each form's picture is the game's vehicle art (as wild-hoggs.com serves it).

export function vehicleArt(form, cls = "veh") {
  const f = TANK.forms[form];
  return el("span", { class: cls },
    el("img", { src: f.image, alt: f.name, loading: "lazy", decoding: "async" }));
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

const ui = { open: null, confirmReset: false, confirmTimer: null, message: "", formation: 0 };

// ---------- small controls ----------

const signed = (n, unit) => `+${fmt.format(n)}${unit}`;
const effectText = (e) => `${e.label} ${signed(e.value, e.unit)}`;
const BP = "blueprints";
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
const ROMAN = ["I", "II", "III", "IV"];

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
    exteriorPanel(tank, totals, change),
    pluginsPanel(tank, totals, change),
    bonusPanel(totals),
  );
  foldAll(root);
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
      ui.message = "Tank reset: level 0, no modifications, modules or plugins. Your discounts and stock are kept.";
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
      kpi("Vehicle power", compact(totals.power), `${compact(totals.upgradePower)} level · ${compact(totals.modPower + totals.nodePower)} mods & nodes · ${compact(totals.exteriorPower)} modules · ${compact(totals.pluginPower)} plugins`),
      kpi(HERO_ATK, signed(totals.hero[HERO_ATK], ""), totals.resonance ? `each hero, with +${fmt.format(totals.resonance)} plugin resonance` : "each hero"),
      kpi(HERO_DEF, signed(totals.hero[HERO_DEF], ""), totals.resonance ? `each hero, with +${fmt.format(totals.resonance)} plugin resonance` : "each hero"),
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
          t.exterior = EXTERIOR.map(() => ({ level: MODULE_MAX, pct: 0, target: null }));
          const top = pluginGrade(5);
          t.plugins.forEach((f) => (f.slots = PLUGINS.kinds.map(() => ({ grade: top.grade, stars: top.maxStars, step: 0, target: null }))));
          ui.message = `Everything maxed: vehicle Lv ${MAX_LEVEL}, all ${MODS.length} modifications, every module at Lv ${MODULE_MAX} and every plugin orange at ${top.maxStars}★.`;
        }),
      }, "Max everything"),
      el("button", { type: "button", class: `btn${ui.confirmReset ? " danger" : ""}`, id: "tank-reset", onclick: reset },
        ui.confirmReset ? "Click again to reset" : "Reset tank"),
      foldButtons("tank", () => document.getElementById("tank-root")),
      ui.message ? el("p", { class: "plan-message", role: "status" }, ui.message) : null));
}

// How the vehicle looks at each stage, and what it takes to get there.
function formsPanel(tank, totals) {
  return el("section", { class: "panel", "data-fold-key": "tank-forms" },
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

  return el("section", { class: "panel", "data-fold-key": "tank-upgrade" },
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
  return el("section", { class: "panel", "data-fold-key": "tank-modify" },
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

// ---------- exterior modules ----------

function exteriorPanel(tank, totals, change) {
  const left = EXTERIOR.reduce((sum, _, i) => sum + moduleExp(i, tank.exterior[i], Math.max(tank.exterior[i].target ?? MODULE_MAX, tank.exterior[i].level)), 0);
  return el("section", { class: "panel", "data-fold-key": "tank-exterior" },
    el("div", { class: "panel-head" },
      el("h2", {}, "Exterior modules"),
      el("p", { class: "panel-sub" }, `Six module slots, Lv 1–${MODULE_MAX}. Up to Lv 7 you merge two equal modules; from Lv 8 you feed modules of the same slot, and that EXP adds bonuses before the next level. Modules give power and troop bonuses, no hero bonus.`)),
    el("div", { class: "module-grid" }, ...EXTERIOR.map((_, i) => moduleCard(tank, i, change))),
    el("p", { class: "tank-sum" }, `All six: `, el("b", {}, `${compact(totals.exteriorPower)} power`),
      left ? `, ${fmt.format(left)} EXP to their targets.` : ", all at their targets."));
}

function moduleCard(tank, i, change) {
  const slot = EXTERIOR[i];
  const m = tank.exterior[i];
  const st = moduleStats(i, m);
  const L = m.level ? slot.levels[m.level - 1] : null;
  const pctOn = Boolean(L?.perPct) && m.level < MODULE_MAX;
  const target = Math.max(m.target ?? MODULE_MAX, m.level);
  const exp = moduleExp(i, m, target);
  const feed = moduleFeed(i, m, target);
  const set = (fn) => change((t) => fn(t.exterior[i]));
  return el("article", { class: `part-card q-${st?.color ?? "none"}` },
    el("div", { class: "part-head" },
      el("span", { class: `part-icon${st ? "" : " is-empty"}` },
        el("img", { src: st ? st.image : slot.images.blue, alt: "", loading: "lazy", decoding: "async", width: 96, height: 96 })),
      el("div", { class: "part-title" },
        el("div", { class: "mod-name" }, slot.name),
        el("div", { class: "muted" }, st ? `Lv ${m.level} · ${cap(st.color)} · ${compact(st.power)} power` : "Not built"))),
    el("div", { class: "part-ctl" },
      el("span", { class: "eyebrow" }, "Level"),
      stepper(`ext-lv-${i}`, m.level, { min: 0, max: MODULE_MAX, steps: [1], label: `${slot.name} level`, onSet: (v) => set((x) => { x.level = v; x.pct = 0; }) })),
    pctOn
      ? el("div", { class: "part-ctl" },
        el("span", { class: "eyebrow" }, "EXP toward next level"),
        stepper(`ext-pct-${i}`, modulePct(i, m), { min: 0, max: 99, steps: [1, 10], label: `${slot.name} EXP percent`, onSet: (v) => set((x) => (x.pct = v)) }),
        el("small", { class: "muted" }, `% of ${fmt.format(L.exp)} EXP. Extra ${slot.effects[L.steps.effect].label} at ${L.steps.at.filter((a) => a < 100).join(", ")}%.`))
      : null,
    st ? el("ul", { class: "part-bonus" }, ...st.effects.map((e) => el("li", {}, effectText(e)))) : null,
    el("div", { class: "part-ctl" },
      el("span", { class: "eyebrow" }, "Target level"),
      stepper(`ext-tg-${i}`, target, { min: m.level, max: MODULE_MAX, steps: [1], label: `${slot.name} target level`, onSet: (v) => set((x) => (x.target = v)) })),
    exp
      ? el("p", { class: "part-need" }, el("b", {}, `${fmt.format(exp)} EXP`), ` to Lv ${target}`,
        feed.length ? el("small", { class: "muted" }, `Or feed one of: ${feed.slice(-3).map((f) => `${fmt.format(f.count)} × Lv ${f.level}`).join(" · ")}`) : null)
      : el("p", { class: "part-need muted" }, m.level >= MODULE_MAX ? "Maxed" : "At target"));
}

// ---------- tactical plugins ----------

function pluginsPanel(tank, totals, change) {
  const n = Math.min(ui.formation, tank.plugins.length - 1);
  const f = tank.plugins[n];
  const ft = totals.plugins.formations[n];
  const faction = PLUGINS.factions[f.faction];
  const cost = { exp: 0, dupes: 0, materials: {} };
  for (const p of f.slots) {
    if (!p) continue;
    const c = pluginCost(p);
    cost.exp += c.exp;
    cost.dupes += c.dupes;
    for (const [k, v] of Object.entries(c.materials)) cost.materials[k] = (cost.materials[k] ?? 0) + v;
  }
  const mats = Object.entries(cost.materials).map(([k, v]) => `${fmt.format(v)} × ${PLUGINS.materials[k]}`);
  return el("section", { class: "panel", "data-fold-key": "tank-plugins" },
    el("div", { class: "panel-head" },
      el("h2", {}, "Tactical plugins"),
      el("p", { class: "panel-sub" }, "Each formation takes four plugins for one faction. A plugin gives that faction's heroes ATK or DEF in its own formation; orange plugins add a troop bonus. Four orange plugins unlock resonance: ATK and DEF for all heroes, by the lowest star count.")),
    el("div", { class: "plugin-bar" },
      el("div", { class: "seg", role: "group", "aria-label": "Formation" },
        ...tank.plugins.map((x, k) => el("button", {
          type: "button", id: `plug-f-${k}`, "aria-pressed": String(k === n),
          onclick: () => change(() => (ui.formation = k)),
        }, `Formation ${ROMAN[k]}`, totals.plugins.formations[k].used ? el("small", { class: "muted" }, ` · ${compact(totals.plugins.formations[k].power)}`) : null))),
      el("div", { class: "seg", role: "group", "aria-label": `Formation ${ROMAN[n]} faction` },
        ...PLUGINS.factions.map((fa, k) => el("button", {
          type: "button", id: `plug-fa-${k}`, class: "faction-btn", "aria-pressed": String(f.faction === k),
          onclick: () => change((t) => (t.plugins[n].faction = k)),
        }, el("img", { src: fa.image, alt: "", width: 22, height: 22 }), fa.name)))),
    el("div", { class: "module-grid" }, ...PLUGINS.kinds.map((_, k) => pluginCard(tank, n, k, faction, change))),
    el("div", { class: "tank-box plugin-sum" },
      el("h3", {}, `Formation ${ROMAN[n]} · ${faction.name}`),
      el("div", { class: "bonuses" },
        el("span", { class: "bonus" }, `${compact(ft.power)} power`),
        el("span", { class: "bonus" }, `${faction.name} heroes' ATK +${fmt.format(ft.hero.ATK)}`),
        el("span", { class: "bonus" }, `${faction.name} heroes' DEF +${fmt.format(ft.hero.DEF)}`),
        ...ft.troops.map((e) => el("span", { class: "bonus" }, effectText(e)))),
      ft.resonance == null
        ? el("p", { class: "tank-sum" }, el("b", {}, "Resonance: "), "off. It needs all four plugins orange.")
        : el("p", { class: "tank-sum" }, el("b", {}, `Resonance ${ft.resonance}★: `), `all heroes' ATK and DEF +${fmt.format(ft.resonanceBonus)}.`),
      cost.exp || cost.dupes || mats.length
        ? el("p", { class: "tank-sum" }, el("b", {}, "To the targets: "), [`${fmt.format(cost.exp)} EXP`, cost.dupes ? `${fmt.format(cost.dupes)} copies of the same plugins` : null, ...mats].filter(Boolean).join(" · "), ".")
        : null,
      el("p", { class: "muted small-note" }, `Hero bonuses count for this formation's heroes only. Resonance from all four formations is added up in the tank totals, as wild-hoggs.com does; whether the game stacks them is not confirmed.`)));
}

function pluginCard(tank, n, k, faction, change) {
  const kind = PLUGINS.kinds[k];
  const p = tank.plugins[n].slots[k];
  const g = p ? pluginGrade(p.grade) : null;
  const st = pluginStats(k, p);
  const id = `plug-${n}-${k}`;
  const set = (fn) => change((t) => fn(t.plugins[n].slots));
  const grade = el("select", {
    id: `${id}-grade`, "aria-label": `${kind.name} grade`,
    onchange: (e) => set((slots) => {
      const v = Number(e.target.value);
      slots[k] = v ? { grade: v, stars: 0, step: 0, target: null } : null;
    }),
  },
  el("option", { value: 0 }, "No plugin"),
  ...PLUGINS.grades.map((x) => el("option", { value: x.grade }, `${x.numeral} · ${cap(x.color)}${x.maxStars ? ` (up to ${x.maxStars}★)` : ""}`)));
  grade.value = String(p?.grade ?? 0);
  const target = p ? pluginTarget(p) : 0;
  const cost = p ? pluginCost(p, target) : null;
  const mats = cost ? Object.entries(cost.materials).map(([m, v]) => `${fmt.format(v)} × ${PLUGINS.materials[m]}`) : [];
  return el("article", { class: `part-card q-${g?.color ?? "none"}` },
    el("div", { class: "part-head" },
      el("span", { class: `part-icon${p ? "" : " is-empty"}` },
        p ? el("img", { src: st.image, alt: "", loading: "lazy", decoding: "async", width: 96, height: 96 }) : "+"),
      el("div", { class: "part-title" },
        el("div", { class: "mod-name" }, p ? st.name : kind.name),
        el("div", { class: "muted" }, p ? `${cap(g.color)}${g.maxStars ? ` · ${p.stars}★${p.stars >= g.maxStars ? " max" : p.step ? ` + ${p.step}/8` : ""}` : ""} · ${compact(st.power)} power` : `Gives ${kind.stat}`))),
    el("label", { class: "hfield", for: `${id}-grade` }, el("span", { class: "eyebrow" }, "Grade"), grade),
    p && g.maxStars
      ? [
        el("div", { class: "part-ctl" },
          el("span", { class: "eyebrow" }, "Stars"),
          stepper(`${id}-stars`, p.stars, { min: 0, max: g.maxStars, steps: [1], label: `${st.name} stars`, onSet: (v) => set((slots) => { slots[k].stars = v; if (v >= g.maxStars) slots[k].step = 0; }) })),
        p.stars < g.maxStars
          ? el("div", { class: "part-ctl" },
            el("span", { class: "eyebrow" }, `Step toward ${p.stars + 1}★`),
            stepper(`${id}-step`, p.step, { min: 0, max: 7, steps: [1], label: `${st.name} step`, onSet: (v) => set((slots) => (slots[k].step = v)) }))
          : null,
      ]
      : null,
    st ? el("ul", { class: "part-bonus" },
      el("li", {}, `${faction.name} heroes' ${st.stat} +${fmt.format(st.hero)}`),
      st.troop ? el("li", {}, effectText(st.troop)) : null) : null,
    p && g.maxStars
      ? el("div", { class: "part-ctl" },
        el("span", { class: "eyebrow" }, "Target stars"),
        stepper(`${id}-target`, target, { min: Math.min(g.maxStars, p.stars + (p.step > 0 ? 1 : 0)), max: g.maxStars, steps: [1], label: `${st.name} target stars`, onSet: (v) => set((slots) => (slots[k].target = v)) }))
      : null,
    cost && (cost.exp || cost.dupes || mats.length)
      ? el("p", { class: "part-need" }, el("b", {}, `${fmt.format(cost.exp)} EXP`), ` to ${target}★`,
        el("small", { class: "muted" }, [cost.dupes ? `${fmt.format(cost.dupes)} copies of this plugin` : null, ...mats].filter(Boolean).join(" · ") || null))
      : p ? el("p", { class: "part-need muted" }, g.maxStars ? (p.stars >= g.maxStars ? "Maxed" : "At target") : "Green plugins don't take stars.") : null);
}

// ---------- bonuses ----------

function bonusPanel(totals) {
  return el("section", { class: "panel", "data-fold-key": "tank-bonus" },
    el("div", { class: "panel-head" },
      el("h2", {}, "Tank bonuses"),
      el("p", { class: "panel-sub" }, "Everything your vehicle level, modifications, blueprint nodes and exterior modules give now, plus plugin resonance. Each plugin's own hero and troop bonuses are under its formation above.")),
    el("div", { class: "bonuses" },
      el("span", { class: "bonus" }, `${HERO_ATK} +${fmt.format(totals.hero[HERO_ATK])}`),
      el("span", { class: "bonus" }, `${HERO_DEF} +${fmt.format(totals.hero[HERO_DEF])}`),
      ...totals.effects.map((e) => el("span", { class: "bonus" }, effectText(e))),
      totals.effects.length ? null : el("span", { class: "muted" }, "No troop bonuses yet.")));
}
