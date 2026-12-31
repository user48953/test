// The update check. It downloads the community sites' pages, rebuilds the
// game data from them with the same code as `npm run build-data`
// (src/sources/), and lists what changed against the data the app uses now.
// A browser page can't read other sites, so the downloading goes through the
// desktop app (desktop/main.go). There the player can then switch to the new
// data, and back to the data the app came with.

import { $, el } from "./dom.js";
import { BUILT, TREES } from "./research-data.js";
import { TANK } from "./tank-data.js";
import { HERO_DATA, EQUIPMENT } from "./hero-data.js";

const DESKTOP = window.LASTZ_DESKTOP ?? null;
const SHOWN = 200; // changes listed per area; the rest are counted
let fresh = null; // the rebuilt data files, once a check has run

const plural = (n, one, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const day = (iso) => new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });

function say(text) {
  $("#updates-message").textContent = text;
}

function render() {
  const using = DESKTOP?.updatedData;
  $("#updates-open").textContent = using ? "Game data: updated" : "Check for game data updates";
  $("#updates-intro").textContent = `Research, tank, hero, outfit and equipment numbers come from Last Z community sites (as of ${BUILT}${using ? `, from the update check of ${day(using)}` : ""}). The check downloads their pages now, rebuilds the numbers the same way and lists what changed. ${DESKTOP
    ? "Nothing changes in the app unless you choose to use the new numbers."
    : "It runs in the desktop app (LastZSimulator.exe): a page in a browser isn't allowed to read other sites. With the app's source code, “npm run check-updates” runs it too."}`;
  $("#updates-check").hidden = !DESKTOP;
  $("#updates-check").classList.toggle("primary", !fresh);
  $("#updates-check").textContent = $("#updates-report").childElementCount ? "Check again" : "Check now";
  $("#updates-undo").hidden = !using;
  $("#updates-apply").hidden = !fresh;
}

async function check() {
  const button = $("#updates-check");
  const bar = $("#updates-progress");
  button.disabled = true;
  fresh = null;
  $("#updates-apply").hidden = true;
  $("#updates-report").replaceChildren();
  bar.hidden = false;
  bar.value = 0;
  say("Downloading the sites' pages…");
  try {
    const [{ fetchSources }, research, tank, heroes, diff] = await Promise.all([
      import("./sources/fetch.js"), import("./sources/research.js"), import("./sources/tank.js"),
      import("./sources/heroes.js"), import("./sources/diff.js")]);
    const files = await fetchSources(DESKTOP.get, (done, total) => {
      bar.value = done / total;
      say(`Downloading the sites' pages: ${done} of ${total}…`);
    });
    say("Rebuilding the numbers…");
    await new Promise((r) => setTimeout(r, 30)); // let that show
    const read = (name) => {
      if (!files.has(name)) throw new Error(`${name} wasn't downloaded`);
      return files.get(name);
    };
    const pictures = new Set();
    const art = (file, dest) => (pictures.add(dest), dest);
    const r = research.buildResearchData(read, art);
    const t = tank.buildTankData(read, art);
    const h = heroes.buildHeroData(read, art);
    const areas = diff.diffGameData({ TREES, TANK, HERO_DATA, EQUIPMENT }, { TREES: r.TREES, TANK: t.TANK, HERO_DATA: h.HERO_DATA, EQUIPMENT: h.EQUIPMENT });
    // Pictures of new items aren't in this version of the app.
    const missing = (await Promise.all([...pictures].map((p) => fetch(p, { method: "HEAD" }).then((res) => (res.ok ? null : p), () => p)))).filter(Boolean);
    const total = diff.changeCount(areas);
    const anything = total > 0 || areas.some((a) => diff.sideNote(a));
    showReport(areas, diff.sideNote, missing);
    if (anything) fresh = { "src/research-data.js": r.text, "src/tank-data.js": t.text, "src/hero-data.js": h.text };
    say(total
      ? `${plural(total, "change")} to published numbers since the numbers the app uses now.`
      : anything ? "No published numbers changed; only the app's estimates and notes did (below)." : "No changes: the app's numbers match the sites.");
  } catch (e) {
    say(`The check couldn't finish: ${e?.message || e}. Check your internet connection and try again; if it keeps failing, a site may have changed and the app needs an update.`);
  } finally {
    button.disabled = false;
    bar.hidden = true;
    render();
  }
}

function showReport(areas, sideNote, missing) {
  const blocks = areas.map((a) => {
    const note = sideNote(a);
    if (!a.changes.length) {
      return el("p", { class: "upd-area" }, el("strong", {}, a.name), ": no changes", note ? el("span", { class: "muted" }, ` · ${note}`) : null);
    }
    return el("details", { class: "upd-area", open: a.changes.length <= 15 ? "" : null },
      el("summary", {}, el("strong", {}, a.name), `: ${plural(a.changes.length, "change")}`),
      el("ul", {}, a.changes.slice(0, SHOWN).map((c) => el("li", {}, c.text))),
      a.changes.length > SHOWN ? el("p", { class: "muted" }, `… and ${plural(a.changes.length - SHOWN, "more change")}.`) : null,
      note ? el("p", { class: "muted" }, note) : null);
  });
  if (missing.length) {
    blocks.push(el("p", { class: "muted" }, `${plural(missing.length, "new picture")} (${missing.slice(0, 3).map((p) => p.split("/").pop()).join(", ")}${missing.length > 3 ? "…" : ""}) ${missing.length === 1 ? "isn't" : "aren't"} in this version of the app, so ${missing.length === 1 ? "it shows" : "they show"} blank until a new version.`));
  }
  $("#updates-report").replaceChildren(...blocks);
}

async function apply() {
  if (!fresh) return;
  $("#updates-apply").disabled = true;
  try {
    await DESKTOP.applyUpdate(fresh);
    await DESKTOP.flush();
    location.reload();
  } catch (e) {
    say(`The new numbers couldn't be saved: ${e?.message || e}`);
    $("#updates-apply").disabled = false;
  }
}

async function undo() {
  try {
    await DESKTOP.removeUpdate();
    await DESKTOP.flush();
    location.reload();
  } catch (e) {
    say(`Couldn't go back: ${e?.message || e}`);
  }
}

export function wireUpdates() {
  const dialog = $("#updates");
  $("#updates-open").addEventListener("click", () => {
    render();
    dialog.showModal();
  });
  $("#updates-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  $("#updates-check").addEventListener("click", check);
  $("#updates-apply").addEventListener("click", apply);
  $("#updates-undo").addEventListener("click", undo);
  render();
}
