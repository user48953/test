// Small DOM and number helpers shared by the app's modules.

export const $ = (sel) => document.querySelector(sel);
export const fmt = new Intl.NumberFormat("en-US");

export function compact(n) {
  const abs = Math.abs(n);
  if (abs >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (abs >= 1e4) return `${Math.round(n / 1e3)}k`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
  return fmt.format(Math.round(n));
}

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") node.className = v;
    else if (k === "html") node.innerHTML = v; // static, trusted markup only (icons)
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) node.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

// A number input with −/+ buttons (steps of 1 and 10 by default).
export function stepper(id, value, { min, max, onSet, steps = [1, 10], label }) {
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

// A labelled number field for amounts you own.
export function numberField(id, label, value, onSet, hint) {
  return el("label", { class: "field", for: id },
    el("span", { class: "field-label" }, label),
    el("input", {
      type: "number", id, class: "num-input wide", min: 0, value: value || "", placeholder: "0", inputmode: "numeric",
      onchange: (e) => onSet(Math.max(0, Math.round(Number(e.target.value)) || 0)),
    }),
    hint ? el("small", { class: "muted" }, hint) : null);
}

// A key figure: label, value, an optional meter (0–1) and a note.
export function kpi(label, value, sub, progress) {
  return el("div", { class: "kpi" },
    el("span", { class: "eyebrow" }, label),
    el("div", { class: "value" }, value),
    progress !== undefined ? el("span", { class: "meter" }, el("i", { style: `width:${Math.round(progress * 100)}%` })) : null,
    el("div", { class: "sub" }, sub));
}

// ---------- folding ----------
// A section's heading can become a button that folds the rest of the section
// away, to save scrolling. What's folded is remembered in this browser: a
// display preference, not part of any account's data.

const FOLD_KEY = "lastz-research-sim:folded:v1";
let foldState = null;

function folds() {
  if (!foldState) {
    try {
      const v = JSON.parse(localStorage.getItem(FOLD_KEY) || "{}");
      foldState = v && typeof v === "object" && !Array.isArray(v) ? v : {};
    } catch {
      foldState = {};
    }
  }
  return foldState;
}

function setFold(key, on) {
  if (folds()[key] === on) return;
  foldState[key] = on;
  try {
    localStorage.setItem(FOLD_KEY, JSON.stringify(foldState));
  } catch {
    // Storage off (private mode): the choice lasts until reload.
  }
}

export const isFolded = (key, byDefault = false) => folds()[key] ?? byDefault;

const appliers = new WeakMap();

// Makes `section` foldable: its first heading (an h2 in a .panel-head, or a
// leading h2/h3) becomes the toggle and everything else goes into a body that
// hides when folded.
export function makeFoldable(section, key, byDefault = false) {
  if (appliers.has(section)) return;
  const head = [...section.children].find((c) => c.classList.contains("panel-head") || /^H[23]$/.test(c.tagName));
  const h = head && (/^H[23]$/.test(head.tagName) ? head : head.querySelector("h2, h3"));
  if (!h) return;
  const body = el("div", { class: "fold-body", id: `fold-${key}` });
  for (const c of [...section.childNodes]) if (c !== head) body.append(c);
  section.append(body);
  const btn = el("button", { type: "button", class: "fold-btn", id: `fold-btn-${key}`, "aria-controls": body.id });
  btn.append(...h.childNodes, el("span", { class: "fold-chev", "aria-hidden": "true" }, "▾"));
  h.append(btn);
  // Fires "foldchange" (detail.folded) so content that can't draw while hidden can redraw.
  const apply = (on, announce = true) => {
    body.hidden = on;
    btn.setAttribute("aria-expanded", String(!on));
    btn.title = on ? "Show this section" : "Fold this section";
    section.classList.toggle("is-folded", on);
    if (announce) section.dispatchEvent(new CustomEvent("foldchange", { detail: { folded: on } }));
  };
  apply(isFolded(key, byDefault), false);
  btn.addEventListener("click", () => {
    const on = !isFolded(key, byDefault);
    setFold(key, on);
    apply(on);
  });
  appliers.set(section, { key, apply });
  section.dataset.fold = key;
}

// Makes every element under `root` with a data-fold-key foldable
// (data-fold-default="folded" starts it folded).
export function foldAll(root) {
  root.querySelectorAll("[data-fold-key]").forEach((s) => makeFoldable(s, s.dataset.foldKey, s.dataset.foldDefault === "folded"));
}

// Folds (or unfolds) every foldable section under `root`.
export function setFoldEvery(root, on) {
  root.querySelectorAll("[data-fold]").forEach((s) => {
    const a = appliers.get(s);
    if (!a) return;
    setFold(a.key, on);
    a.apply(on);
  });
}

// A <details> block whose open state is remembered; closed unless opened before.
export function foldDetails(key, summary, props = {}, ...children) {
  const d = el("details", { ...props, open: !isFolded(key, true) },
    el("summary", {}, summary), ...children);
  d.addEventListener("toggle", () => setFold(key, !d.open));
  return d;
}

// "Collapse all" / "Expand all" buttons for the foldable sections under `root()`.
export function foldButtons(prefix, root) {
  return el("span", { class: "fold-all" },
    el("button", { type: "button", class: "btn", id: `${prefix}-fold-all`, onclick: () => setFoldEvery(root(), true) }, "Collapse all"),
    el("button", { type: "button", class: "btn", id: `${prefix}-unfold-all`, onclick: () => setFoldEvery(root(), false) }, "Expand all"));
}
