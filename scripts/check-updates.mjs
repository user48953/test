#!/usr/bin/env node
// Checks the community sites for game data that changed since the app's data was
// built: downloads the sources (src/sources/fetch.js), rebuilds the research,
// tank, hero and equipment data from them in memory (src/sources/*.js, the same
// code as `npm run build-data`), and prints what differs from src/*-data.js.
// Nothing is written; `npm run fetch-sources && npm run build-data` applies the
// changes.
//
// Usage: node scripts/check-updates.mjs [--all]   (--all lists every change)

import { fetchSources } from "../src/sources/fetch.js";
import { buildResearchData } from "../src/sources/research.js";
import { buildTankData } from "../src/sources/tank.js";
import { buildHeroData } from "../src/sources/heroes.js";
import { diffGameData, reportText } from "../src/sources/diff.js";
import { TREES } from "../src/research-data.js";
import { TANK } from "../src/tank-data.js";
import { HERO_DATA, EQUIPMENT } from "../src/hero-data.js";

const UA = "Mozilla/5.0 (X11; Linux x86_64) last-z-simulator data build";

async function get(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(60_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

const files = await fetchSources(get, (done, total) => process.stderr.write(`\rdownloading ${done}/${total}`));
process.stderr.write("\n");
const read = (name) => files.get(name) ?? (() => { throw new Error(`${name} wasn't downloaded`); })();
const art = (file, dest) => dest;
const fresh = {
  TREES: buildResearchData(read, art).TREES,
  TANK: buildTankData(read, art).TANK,
  ...(({ HERO_DATA: h, EQUIPMENT: e }) => ({ HERO_DATA: h, EQUIPMENT: e }))(buildHeroData(read, art)),
};
console.log(reportText(diffGameData({ TREES, TANK, HERO_DATA, EQUIPMENT }, fresh), process.argv.includes("--all") ? Infinity : 40));
