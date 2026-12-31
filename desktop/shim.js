// Desktop mode of Last Z Simulator. The desktop app (desktop/main.go) serves
// this script ahead of the app's own, in its window or the browser, and puts
// the data file's contents in window.__LASTZ_BOOT__. Here the page's localStorage is replaced by one kept
// in memory: the app reads and writes it as usual, and every change to the
// app's keys is sent to the desktop app, which writes the data file. Nothing
// is saved in the browser.
//
// Only the latest page the desktop app served saves: if the app is opened in a
// second tab, the first one stops saving and says so.
(() => {
  "use strict";
  const boot = window.__LASTZ_BOOT__;
  try { delete window.__LASTZ_BOOT__; } catch { /* not deletable: harmless */ }
  if (!boot || typeof boot.session !== "string") return;

  const PREFIX = "lastz-research-sim:"; // the app's saved keys (src/datafile.js)
  const MAX_CHARS = 20 * 1024 * 1024;
  const HEADERS = { "Content-Type": "application/json", "X-LastZ": "1" };

  const items = new Map(Object.entries(boot.data || {}).filter(([k, v]) => typeof v === "string"));
  let pending = new Map(); // key -> new value, or null when removed
  let sending = null; // the request in flight, if any
  let retry = null;
  let stopped = false;
  let offline = false; // the desktop app didn't answer last time

  const size = () => { let n = 0; for (const [k, v] of items) n += k.length + v.length; return n; };

  // ---------- the storage the app sees ----------
  const store = {
    get length() { return items.size; },
    key(i) { return [...items.keys()][i] ?? null; },
    getItem(key) { key = String(key); return items.has(key) ? items.get(key) : null; },
    setItem(key, value) {
      key = String(key);
      value = String(value);
      if (items.get(key) === value) return;
      if (size() - (items.get(key)?.length ?? -key.length) + value.length > MAX_CHARS) {
        throw new DOMException("The data file is full.", "QuotaExceededError");
      }
      items.set(key, value);
      changed(key, value);
    },
    removeItem(key) {
      key = String(key);
      if (!items.delete(key)) return;
      changed(key, null);
    },
    clear() { for (const key of [...items.keys()]) this.removeItem(key); },
  };

  function changed(key, value) {
    if (!key.startsWith(PREFIX)) return; // other keys last for this visit only
    pending.set(key, value);
    pump();
  }

  // ---------- sending changes to the desktop app ----------
  function body(batch) {
    const set = {};
    const remove = [];
    for (const [k, v] of batch) v === null ? remove.push(k) : (set[k] = v);
    return JSON.stringify({ session: boot.session, set, remove });
  }

  function pump() {
    if (sending || stopped || retry || !pending.size) return;
    const batch = pending;
    pending = new Map();
    sending = send(batch).finally(() => { sending = null; pump(); });
  }

  // Resolves once the batch is saved, refused or put back for a retry.
  async function send(batch) {
    let res;
    try {
      res = await fetch("/__data", { method: "POST", headers: HEADERS, body: body(batch) });
    } catch {
      offline = true;
      return later(batch, "Can't reach the desktop app, so changes aren't saved right now. Is the Last Z Simulator window still open? If you closed it, start LastZSimulator.exe again: changes made here are saved once it's back.");
    }
    const wasOffline = offline;
    offline = false;
    if (res.ok) return say(null);
    const why = await res.json().then((j) => j.error).catch(() => "") || `error ${res.status}`;
    if (res.status === 409) {
      stopped = true;
      return say(`Last Z Simulator was opened again in another tab or window, and that one saves your data now. Changes made in this tab ${wasOffline ? "while the desktop app was closed weren't saved, and new ones won't be" : "aren't saved"}: close it, or reload it to carry on here.`, true);
    }
    if (res.status === 400 || res.status === 413) return say(`The desktop app refused a change: ${why}`, true);
    return later(batch, `The desktop app couldn't save: ${why}. Trying again…`);
  }

  // Puts a batch back (newer changes win) and tries again shortly.
  function later(batch, message) {
    for (const [k, v] of batch) if (!pending.has(k)) pending.set(k, v);
    say(message);
    retry = setTimeout(() => { retry = null; pump(); }, 1500);
  }

  // Waits until every change is saved, for up to `ms`; true if all were.
  async function flush(ms = 10000) {
    const end = Date.now() + ms;
    while (!stopped && (sending || pending.size) && Date.now() < end) {
      if (retry) { clearTimeout(retry); retry = null; }
      pump();
      await (sending || new Promise((r) => setTimeout(r, 200)));
    }
    return !sending && !pending.size;
  }

  // Last-moment changes when the tab closes (small ones fit a keepalive request),
  // and a warning when some couldn't be saved.
  addEventListener("pagehide", () => {
    if (!pending.size || stopped) return;
    fetch("/__data", { method: "POST", headers: HEADERS, body: body(pending), keepalive: true }).catch(() => {});
  });
  addEventListener("beforeunload", (e) => {
    if (!stopped && (pending.size || retry)) e.preventDefault();
  });

  // ---------- a notice at the top of the page ----------
  // `sticky` notices stay until closed; others go once changes save again.
  let notice = null;
  function say(text, sticky = false) {
    if (!text) {
      if (notice && !notice.dataset.sticky) { notice.remove(); notice = null; }
      return;
    }
    const show = () => {
      if (!notice) {
        notice = document.createElement("div");
        notice.id = "desktop-notice";
        notice.setAttribute("role", "status");
        notice.style.cssText = "position:fixed;z-index:9999;left:50%;top:8px;transform:translateX(-50%);width:max-content;max-width:min(640px,calc(100% - 16px));display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border-radius:4px;background:#3b2a12;color:#fff;font:14px/1.4 system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.3)";
        const close = document.createElement("button");
        close.type = "button";
        close.textContent = "×";
        close.setAttribute("aria-label", "Close this notice");
        close.style.cssText = "flex:none;border:0;background:none;color:inherit;font-size:20px;line-height:1;cursor:pointer";
        close.onclick = () => { notice.remove(); notice = null; };
        notice.append(document.createElement("span"), close);
        document.body.append(notice);
      }
      notice.dataset.sticky = sticky ? "1" : "";
      notice.firstChild.textContent = text;
    };
    document.body ? show() : addEventListener("DOMContentLoaded", show, { once: true });
  }

  // ---------- downloads for the update check ----------
  async function get(url) {
    const res = await fetch(`/__fetch?url=${encodeURIComponent(url)}`, { headers: { "X-LastZ": "1" } });
    const text = await res.text();
    if (!res.ok) throw new Error(text || `error ${res.status}`);
    return text;
  }

  // Game data rebuilt by the update check, used in place of the data the app came with.
  async function post(path, data) {
    const res = await fetch(path, { method: data === undefined ? "DELETE" : "POST", headers: HEADERS, body: data === undefined ? undefined : JSON.stringify(data) });
    const reply = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(reply.error || `error ${res.status}`);
    return reply;
  }

  // ---------- install ----------
  let ok = false;
  try {
    Object.defineProperty(window, "localStorage", { configurable: true, enumerable: true, get: () => store });
    ok = window.localStorage === store;
  } catch { /* checked below */ }
  if (!ok) {
    say("This browser doesn't let the desktop app save your data, so changes won't be kept. Open the address shown in the Last Z Simulator window in Edge, Chrome or Firefox.", true);
    return;
  }

  window.LASTZ_DESKTOP = Object.freeze({
    fileName: boot.fileName,
    path: boot.path,
    version: boot.version,
    window: Boolean(boot.window), // in the app's own window, not a browser
    updatedData: boot.updatedData || null, // when game data from an update check is in use
    flush,
    get,
    applyUpdate: (files) => post("/__update", { files }),
    removeUpdate: () => post("/__update"),
  });
  if (boot.notice) say(boot.notice, true);

  // In the app's own window, links to other sites (the sources, say) open in the
  // default browser, so the window never leaves the app.
  if (boot.window) {
    const outside = (e) => {
      const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!a || (e.type === "auxclick" && e.button !== 1)) return;
      let url;
      try { url = new URL(a.href, location.href); } catch { return; }
      if (url.origin === location.origin || !/^https?:$/.test(url.protocol)) return;
      e.preventDefault();
      fetch("/__open", { method: "POST", headers: HEADERS, body: JSON.stringify({ url: url.href }) }).catch(() => {});
    };
    addEventListener("click", outside, true);
    addEventListener("auxclick", outside, true);
  }
})();
