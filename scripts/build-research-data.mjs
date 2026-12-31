#!/usr/bin/env node
// Builds src/research-data.js from the research sources saved by
// scripts/fetch-sources.sh:
//
//   lastz.fandom.com  New Home, Shelter Building and HQ Management (Electricity + Zents)
//   ztools.co.uk      the badge trees: links, per-level badge costs, bonuses, power, unlock rules
//   lastz.gg          exact Shooter, Assaulter and Rider Training data; checks Unit Special Training
//   gamides.com       tree descriptions; badge totals to cross-check ztools
//   wild-hoggs.com    Elite Troops and Rapid Growth, which the others don't list: every
//                     level's costs, power, bonuses and timer, and each link's required level
//
// Where a source leaves a number out, it is estimated from the numbers that are
// published, and the estimate is flagged in the output so the app can say so.
// Nothing from the sources is executed: JS chunks are parsed as literals. The
// parsing lives in src/sources/research.js (shared with the app's update check);
// this script reads the files, copies the art and writes the result.
//
// Usage: node scripts/build-research-data.mjs [raw-folder]

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { copyWebp } from "./source-literals.mjs";
import { buildResearchData } from "../src/sources/research.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RAW = process.argv[2] || join(ROOT, "sources/raw");
const OUT = join(ROOT, "src/research-data.js");
const read = (file) => readFileSync(join(RAW, file), "utf8");
const art = (file, dest) => copyWebp(join(RAW, file), ROOT, dest);

const { text, log } = buildResearchData(read, art);
writeFileSync(OUT, text);
for (const line of log) console.log(line);
console.log(`wrote ${OUT}`);
