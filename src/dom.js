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
