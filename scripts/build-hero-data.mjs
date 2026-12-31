#!/usr/bin/env node
// Builds src/hero-data.js from the wild-hoggs.com hero and equipment files saved
// by scripts/fetch-sources.sh:
//
//   wildhoggs-heroes.html        every hero: grade, faction, role, title
//   wildhoggs-hero-<id>.html     one per hero: troop type, skill names and unlocks,
//                                exclusive weapon, awakening and outfit names
//   wildhoggs-hero-planner.js    ATK, DEF and troop capacity by level and stars,
//                                per-hero factors and weapon stats, upgrade costs
//   wildhoggs-hero-account.js    power: skill curves, passives, weapon power, outfits
//   wildhoggs-hero-exp.js        EXP per hero level
//   wildhoggs-equipment.js       equipment stats per level, enhance, promote, forge
//   wildhoggs-equipment.html     equipment, slot, quality and material names
//   art/heroes/, art/equipment/, the game's hero portraits, equipment icons and outfit
//   art/outfits/                 pictures, copied to assets/heroes/, assets/equipment/
//                                and assets/outfits/
//
// Only numbers, short names (heroes, skills, items, materials, outfits) and the game's
// pictures are kept: no skill descriptions or site text. Nothing from the sources
// is executed. The parsing lives in src/sources/heroes.js (shared with the app's
// update check); this script reads the files, copies the art and writes the result.
//
// Usage: node scripts/build-hero-data.mjs [raw-folder]

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { copyWebp } from "./source-literals.mjs";
import { buildHeroData } from "../src/sources/heroes.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RAW = process.argv[2] || join(ROOT, "sources/raw");
const OUT = join(ROOT, "src/hero-data.js");
const read = (file) => readFileSync(join(RAW, file), "utf8");
const art = (file, dest) => copyWebp(join(RAW, file), ROOT, dest);

const { text, log } = buildHeroData(read, art);
writeFileSync(OUT, text);
for (const line of log) console.log(line);
console.log(`wrote ${OUT}`);
