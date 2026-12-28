#!/bin/sh
# Downloads the research, tank and hero sources into sources/raw/ (or the folder given as
# the first argument). Run `npm run build-data` afterwards to rebuild
# src/research-data.js, src/tank-data.js and src/hero-data.js from them.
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

# wild-hoggs.com: heroes and equipment. The hero list page embeds every hero as
# props; each hero page adds its skill list (names, unlocks, max levels). The
# hero planner script holds the level, star and weapon stat tables, and the
# equipment planner page names the script with the equipment tables.
get wildhoggs-heroes.html "https://wild-hoggs.com/heroes/"
heroes=$(grep -o 'href="/heroes/[a-z_]*/"' "$OUT/wildhoggs-heroes.html" | sed 's|href="/heroes/||; s|/"||' | sort -u)
for h in $heroes; do
  get "wildhoggs-hero-$h.html" "https://wild-hoggs.com/heroes/$h/"
done
detail=$(grep -o '/_astro/HeroDetail\.[A-Za-z0-9_-]*\.js' "$OUT/wildhoggs-hero-mia.html" | head -n 1)
get wildhoggs-hero-detail.js "https://wild-hoggs.com$detail"
planner=$(grep -o 'HeroPlanner\.[A-Za-z0-9_-]*\.js' "$OUT/wildhoggs-hero-detail.js" | head -n 1)
get wildhoggs-hero-planner.js "https://wild-hoggs.com/_astro/$planner"
konto=$(grep -o 'heroKonto\.[A-Za-z0-9_-]*\.js' "$OUT/wildhoggs-hero-planner.js" | head -n 1)
get wildhoggs-hero-account.js "https://wild-hoggs.com/_astro/$konto"
exptable=$(grep -o 'hero-exp-table\.[A-Za-z0-9_-]*\.js' "$OUT/wildhoggs-hero-planner.js" | head -n 1)
get wildhoggs-hero-exp.js "https://wild-hoggs.com/_astro/$exptable"
equip=$(grep -o 'equipment\.[A-Za-z0-9_-]*\.js' "$OUT/wildhoggs-hero-planner.js" | head -n 1)
get wildhoggs-equipment.js "https://wild-hoggs.com/_astro/$equip"
get wildhoggs-equipment.html "https://wild-hoggs.com/equipment/"

# wild-hoggs.com also serves the game's art: each form of the tank, each hero's
# portrait (280 and 160 pixels wide) and each equipment piece's icon (07 is the
# red look an orange piece takes at MAX forge).
mkdir -p "$OUT/art/tank" "$OUT/art/heroes" "$OUT/art/equipment"
for f in 1 2 3 4 5; do
  get "art/tank/$f.webp" "https://wild-hoggs.com/images/garage/vehicles/$f.webp"
done
for h in $heroes; do
  get "art/heroes/$h.webp" "https://wild-hoggs.com/images/heroes/w280/$h.webp"
  get "art/heroes/$h-small.webp" "https://wild-hoggs.com/images/heroes/w160/$h.webp"
done
for part in arms hat vest shoe; do
  for q in 02 03 04 05 07; do
    get "art/equipment/c_equip_item_$part$q.webp" "https://wild-hoggs.com/images/equipment/c_equip_item_$part$q.webp"
  done
done
# The tank's exterior modules (each slot's look in its four colors), its tactical
# plugins (four kinds in four grades), the plugins' faction badges, and the
# hero outfits the hero account script lists.
mkdir -p "$OUT/art/modules" "$OUT/art/plugins" "$OUT/art/outfits"
for m in 01 02 03 04 05 06; do
  for c in blue purple orange red; do
    get "art/modules/$m-$c.webp" "https://wild-hoggs.com/images/garage/modules/$m-$c.webp"
  done
done
for g in lv lan zi jin; do
  for k in kaichang jingong ganrao fangyu; do
    get "art/plugins/${g}_$k.webp" "https://wild-hoggs.com/images/garage/plugins/${g}_$k.webp"
  done
done
for c in 1 2 3; do
  get "art/plugins/camp-$c.webp" "https://wild-hoggs.com/images/garage/chip/camp-$c.webp"
done
for o in $(grep -o 'skins:\[[^]]*\]' "$OUT/wildhoggs-hero-account.js" | grep -o 'id:[0-9]*' | sed 's/id://' | sort -u); do
  get "art/outfits/$o.webp" "https://wild-hoggs.com/images/heroes/outfits/$o.webp"
done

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
