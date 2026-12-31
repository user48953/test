// Node helpers for the data builds: the literal readers (src/sources/literals.js)
// and copying the sites' images into the app.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { SourceError } from "../src/sources/literals.js";

export { SourceError, literalAt, assigned, refs, pageProps } from "../src/sources/literals.js";

const fail = (msg) => {
  throw new SourceError(msg);
};

// Copies a saved image into the app (`dest` is relative to `root`) after checking
// it is a WebP file, and returns `dest`: the path the page loads it from.
export function copyWebp(file, root, dest) {
  const buf = readFileSync(file);
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WEBP") fail(`${file} is not a WebP image`);
  mkdirSync(dirname(join(root, dest)), { recursive: true });
  writeFileSync(join(root, dest), buf);
  return dest;
}
