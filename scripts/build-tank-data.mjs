#!/usr/bin/env node
// Builds src/tank-data.js from the wild-hoggs.com tank (Mod Vehicle) files saved
// by scripts/fetch-sources.sh:
//
//   wildhoggs-tank.html          names: modifications, blueprint nodes, ratings, bonuses
//   wildhoggs-tank-mods.js       the 49 modifications: vehicle level, sub-levels, wrenches;
//                                the tactical plugins: power, hero and troop bonuses, costs
//   wildhoggs-tank-tables.js     upgrade EXP and blueprints per level, ratings, power,
//                                hero bonuses, blueprint nodes, the vehicle's forms and
//                                the exterior modules
//   art/tank/1-5.webp            the game's picture of each form, copied to assets/tank/
//   art/modules, art/plugins     the game's pictures of each exterior module (in each of
//                                its colors), each tactical plugin and each faction badge
//
// ztools.co.uk and lastz.gg publish the same 49 modifications; their wrench total
// (70,700) is checked below. Nothing from the sources is executed: the JS files are
// parsed as literals. The parsing lives in src/sources/tank.js (shared with the
// app's update check); this script reads the files, copies the art and writes the result.
//
// Usage: node scripts/build-tank-data.mjs [raw-folder]

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { copyWebp } from "./source-literals.mjs";
import { buildTankData } from "../src/sources/tank.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RAW = process.argv[2] || join(ROOT, "sources/raw");
const OUT = join(ROOT, "src/tank-data.js");
const read = (file) => readFileSync(join(RAW, file), "utf8");
const art = (file, dest) => copyWebp(join(RAW, file), ROOT, dest);

const { text, log } = buildTankData(read, art);
writeFileSync(OUT, text);
for (const line of log) console.log(line);
console.log(`wrote ${OUT}`);
