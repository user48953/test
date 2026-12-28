#!/bin/sh
# Downloads the research and tank sources into sources/raw/ (or the folder given as
# the first argument). Run `npm run build-data` afterwards to rebuild
# src/research-data.js from them.
set -eu

OUT="${1:-sources/raw}"
mkdir -p "$OUT"
UA="Mozilla/5.0 (X11; Linux x86_64) last-z-research-sim data build"

get() {
  curl -fsSL --retry 3 --max-time 60 -A "$UA" -o "$OUT/$1" "$2"
  echo "fetched $1"
}

# lastz.fandom.com: the page sits behind a bot check, the MediaWiki API doesn't.
get fandom-technologies.json "https://lastz.fandom.com/api.php?action=parse&page=Technologies&format=json&prop=wikitext"

# ztools.co.uk: every badge tree is embedded in the page as JSON.
get ztools-research.html "https://ztools.co.uk/tools/research/"

# ztools.co.uk also serves the game's artwork for each Laboratory tree.
mkdir -p "$OUT/art"
for t in new-home shelter-building hq-management hero-training alliance-recognition fully-armed-alliance \
  military-strategies siege-to-seize peace-shield field army-building shooter-training assaulter-training \
  rider-training unit-special-training elite-troops rapid-growth; do
  get "art/$t.webp" "https://ztools.co.uk/icons/research/$t.webp"
done

# wild-hoggs.com: Elite Troops and Rapid Growth, which the other sites don't
# list. Each calculator page embeds its tree as component props; effect names
# live in the calculator's script, named on the page.
for t in elite_troops rapid_growth; do
  get "wildhoggs-$t.html" "https://wild-hoggs.com/tools/research/$t/"
done
calc=$(grep -o '/_astro/ResearchCategoryCalculator\.[A-Za-z0-9_-]*\.js' "$OUT/wildhoggs-elite_troops.html" | head -n 1)
get wildhoggs-calculator.js "https://wild-hoggs.com$calc"

# wild-hoggs.com: the tank (Mod Vehicle). The page names the calculator's script,
# which imports the modification list and the upgrade, rating and node tables.
get wildhoggs-tank.html "https://wild-hoggs.com/tools/tank/"
tank=$(grep -o '/_astro/ModFahrzeug\.[A-Za-z0-9_-]*\.js' "$OUT/wildhoggs-tank.html" | head -n 1)
get wildhoggs-tank-calculator.js "https://wild-hoggs.com$tank"
mods=$(grep -o 'tank-modifications\.[A-Za-z0-9_-]*\.js' "$OUT/wildhoggs-tank-calculator.js" | head -n 1)
get wildhoggs-tank-mods.js "https://wild-hoggs.com/_astro/$mods"
tables=$(grep -o '\./module\.[A-Za-z0-9_-]*\.js' "$OUT/wildhoggs-tank-calculator.js" | head -n 1)
get wildhoggs-tank-tables.js "https://wild-hoggs.com/_astro/${tables#./}"

# gamides.com: one page per badge tree.
for t in hero_training military_strategies alliance_recognition siege_to_seize peace_shield \
  fully_armed_alliance field army_building unit_special_training; do
  get "gamides-$t.html" "https://gamides.com/research/$t/"
done

# lastz.gg: calculator data lives in hashed JS chunks, named in the main bundle.
get lastzgg-page.html "https://lastz.gg/basics/technologies"
main=$(grep -o '/assets/index-[A-Za-z0-9_-]*\.js' "$OUT/lastzgg-page.html" | head -n 1)
get lastzgg-index.js "https://lastz.gg$main"
for c in ShooterTrainingCalculator AssaulterTrainingCalculator RiderTrainingCalculator T10Calculator; do
  chunk=$(grep -o "$c-[A-Za-z0-9_-]*\.js" "$OUT/lastzgg-index.js" | head -n 1)
  get "lastzgg-$c.js" "https://lastz.gg/assets/$chunk"
done
