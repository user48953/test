// Readers for the community sites' saved pages and scripts. Nothing is
// executed: JS files are parsed as literals and page props are decoded as JSON.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export class SourceError extends Error {}

const fail = (msg) => {
  throw new SourceError(msg);
};

// ---------- a JS literal reader ----------

// Reads the literal (array, object, number, string, JSON.parse('...')) that
// starts at `pos` in `src`. Identifiers other than true/false aren't values.
export function literalAt(src, pos) {
  let i = pos;
  const ws = () => {
    while (/\s/.test(src[i])) i++;
  };
  const str = () => {
    const q = src[i++];
    let out = "";
    while (src[i] !== q) {
      if (src[i] === "\\") {
        const c = src[i + 1];
        out += c === "n" ? "\n" : c === "t" ? "\t" : c === "u" ? String.fromCharCode(parseInt(src.slice(i + 2, i + 6), 16)) : c;
        i += c === "u" ? 6 : 2;
      } else out += src[i++];
    }
    i++;
    return out;
  };
  const value = () => {
    ws();
    const c = src[i];
    if (src.startsWith("JSON.parse(", i)) {
      i += "JSON.parse(".length;
      ws();
      const text = str();
      ws();
      if (src[i++] !== ")") fail("JSON.parse( not closed");
      return JSON.parse(text);
    }
    if (c === "[") {
      i++;
      const out = [];
      for (ws(); src[i] !== "]"; ws()) {
        out.push(value());
        ws();
        if (src[i] === ",") i++;
      }
      i++;
      return out;
    }
    if (c === "{") {
      i++;
      const out = {};
      for (ws(); src[i] !== "}"; ws()) {
        let key;
        if (src[i] === '"' || src[i] === "'") key = str();
        else {
          const m = /^[\w$.]+/.exec(src.slice(i, i + 64));
          if (!m) fail(`bad key at ${i}`);
          key = m[0];
          i += key.length;
        }
        ws();
        if (src[i++] !== ":") fail(`expected ':' at ${i}`);
        out[/^\d+(\.\d+)?(e\d+)?$/.test(key) ? String(Number(key)) : key] = value();
        ws();
        if (src[i] === ",") i++;
      }
      i++;
      return out;
    }
    if (c === '"' || c === "'") return str();
    if (c === "!") {
      i++;
      return !value();
    }
    const num = /^-?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/.exec(src.slice(i, i + 32));
    if (num) {
      i += num[0].length;
      return Number(num[0]);
    }
    if (src.startsWith("true", i)) return (i += 4), true;
    if (src.startsWith("false", i)) return (i += 5), false;
    fail(`unexpected ${JSON.stringify(src.slice(i, i + 20))} at ${i}`);
  };
  return value();
}

// The literal assigned to `name` (as in `name=[...]`).
export function assigned(src, name) {
  const re = new RegExp(`(?<![\\w$.])${name.replace(/\$/g, "\\$")}=(?=[\\[{"'\\d.!]|JSON\\.parse)`, "g");
  const m = re.exec(src);
  if (!m) fail(`${name} not found`);
  return literalAt(src, m.index + m[0].length);
}

// Variable names behind an object of references, e.g. `{mods:U,held:I,...}`.
export function refs(src, keys) {
  const re = new RegExp(`\\{${keys.map((k) => `${k}:([\\w$]+)`).join(",")}`);
  const m = re.exec(src);
  if (!m) fail(`{${keys.join(",")}} not found`);
  return Object.fromEntries(keys.map((k, n) => [k, m[n + 1]]));
}

// The page's component props: [0, value] plain, [1, [...]] arrays.
export function pageProps(html, component) {
  const m = new RegExp(`<astro-island[^>]*component-url="[^"]*${component}[^"]*"[^>]*props="([^"]*)"`).exec(html);
  if (!m) fail(`${component} props not found`);
  const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const dec = (v) => {
    if (Array.isArray(v) && v.length === 2 && Number.isInteger(v[0])) {
      if (v[0] === 1) return v[1].map(dec);
      return v[1] && typeof v[1] === "object" && !Array.isArray(v[1])
        ? Object.fromEntries(Object.entries(v[1]).map(([k, x]) => [k, dec(x)]))
        : v[1];
    }
    return v;
  };
  const props = JSON.parse(unescape(m[1]));
  return Object.fromEntries(Object.entries(props).map(([k, v]) => [k, dec(v)]));
}

// Copies a saved image into the app (`dest` is relative to `root`) after checking
// it is a WebP file, and returns `dest`: the path the page loads it from.
export function copyWebp(file, root, dest) {
  const buf = readFileSync(file);
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WEBP") fail(`${file} is not a WebP image`);
  mkdirSync(dirname(join(root, dest)), { recursive: true });
  writeFileSync(join(root, dest), buf);
  return dest;
}
