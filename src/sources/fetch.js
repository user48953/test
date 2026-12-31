// Downloads the community sites' pages and scripts that the data builders read:
// the same files as scripts/fetch-sources.sh, without the pictures. Plain JS:
// `get(url)` does the fetching (the desktop app's proxy in the page, Node's
// fetch in `npm run check-updates`) and returns the text, or throws.
//
// The sites' scripts have hashed names that change with every release of the
// site, so each one is found in the page or script that loads it.

export const SOURCE_HOSTS = ["lastz.fandom.com", "ztools.co.uk", "wild-hoggs.com", "gamides.com", "lastz.gg"];

const WILDHOGGS_TREES = ["elite_troops", "rapid_growth"];
const GAMIDES_TREES = ["hero_training", "military_strategies", "alliance_recognition", "siege_to_seize", "peace_shield",
  "fully_armed_alliance", "field", "army_building", "unit_special_training"];
const LASTZGG_CALCS = ["ShooterTrainingCalculator", "AssaulterTrainingCalculator", "RiderTrainingCalculator", "T10Calculator"];

export class FetchError extends Error {}

// `onProgress(done, total, name)` is called as files arrive. Resolves to a Map of
// file name -> text, named as fetch-sources.sh names them.
export async function fetchSources(get, onProgress = () => {}) {
  const files = new Map();
  let done = 0;
  // fandom + ztools, the wild-hoggs trees and their script, 4 tank files, 7 hero list and
  // planner files, the gamides trees, and lastz.gg's page, bundle and calculators. The
  // hero pages are added once the list is known.
  let total = 2 + WILDHOGGS_TREES.length + 1 + 4 + 7 + GAMIDES_TREES.length + 2 + LASTZGG_CALCS.length;
  const fetchFile = async (name, url) => {
    let text;
    try {
      text = await get(url);
    } catch (e) {
      throw new FetchError(`${name}: couldn't download ${url} (${e?.message || e})`);
    }
    if (typeof text !== "string" || !text.length) throw new FetchError(`${name}: ${url} came back empty`);
    files.set(name, text);
    onProgress(++done, total, name);
    return text;
  };
  // A script name found in `text`, or a clear error when the site has changed.
  const find = (text, re, what) => {
    const m = re.exec(text);
    if (!m) throw new FetchError(`couldn't find ${what}: the site may have changed`);
    return m[1] ?? m[0];
  };
  const inTurn = async (jobs, limit = 6) => {
    const queue = [...jobs];
    await Promise.all(Array.from({ length: Math.min(limit, queue.length) }, async () => {
      while (queue.length) await queue.shift()();
    }));
  };

  const groups = [
    // lastz.fandom.com: the MediaWiki API (the page itself sits behind a bot check).
    () => fetchFile("fandom-technologies.json", "https://lastz.fandom.com/api.php?action=parse&page=Technologies&format=json&prop=wikitext"),
    // ztools.co.uk: every badge tree is embedded in the page as JSON.
    () => fetchFile("ztools-research.html", "https://ztools.co.uk/tools/research/"),
    // wild-hoggs.com: Elite Troops and Rapid Growth, and the calculator script with the effect names.
    async () => {
      for (const t of WILDHOGGS_TREES) await fetchFile(`wildhoggs-${t}.html`, `https://wild-hoggs.com/tools/research/${t}/`);
      const calc = find(files.get("wildhoggs-elite_troops.html"), /\/_astro\/ResearchCategoryCalculator\.[\w-]+\.js/, "the research calculator script");
      await fetchFile("wildhoggs-calculator.js", `https://wild-hoggs.com${calc}`);
    },
    // wild-hoggs.com: the tank page, its calculator, and the modification and table scripts it imports.
    async () => {
      const html = await fetchFile("wildhoggs-tank.html", "https://wild-hoggs.com/tools/tank/");
      const calc = await fetchFile("wildhoggs-tank-calculator.js", `https://wild-hoggs.com${find(html, /\/_astro\/ModFahrzeug\.[\w-]+\.js/, "the tank calculator script")}`);
      await fetchFile("wildhoggs-tank-mods.js", `https://wild-hoggs.com/_astro/${find(calc, /tank-modifications\.[\w-]+\.js/, "the modification script")}`);
      await fetchFile("wildhoggs-tank-tables.js", `https://wild-hoggs.com/_astro/${find(calc, /\.\/(module\.[\w-]+\.js)/, "the tank tables script")}`);
    },
    // wild-hoggs.com: the hero list, every hero's page, and the planner scripts.
    async () => {
      const list = await fetchFile("wildhoggs-heroes.html", "https://wild-hoggs.com/heroes/");
      const heroes = [...new Set([...list.matchAll(/href="\/heroes\/([a-z_]+)\/"/g)].map((m) => m[1]))].sort();
      if (heroes.length < 30) throw new FetchError(`only ${heroes.length} heroes on the hero list: the site may have changed`);
      total += heroes.length;
      await inTurn(heroes.map((h) => () => fetchFile(`wildhoggs-hero-${h}.html`, `https://wild-hoggs.com/heroes/${h}/`)));
      const page = heroes.map((h) => files.get(`wildhoggs-hero-${h}.html`)).find((t) => /\/_astro\/HeroDetail\.[\w-]+\.js/.test(t)) ?? "";
      const detail = await fetchFile("wildhoggs-hero-detail.js", `https://wild-hoggs.com${find(page, /\/_astro\/HeroDetail\.[\w-]+\.js/, "the hero page script")}`);
      const planner = await fetchFile("wildhoggs-hero-planner.js", `https://wild-hoggs.com/_astro/${find(detail, /HeroPlanner\.[\w-]+\.js/, "the hero planner script")}`);
      await inTurn([
        () => fetchFile("wildhoggs-hero-account.js", `https://wild-hoggs.com/_astro/${find(planner, /heroKonto\.[\w-]+\.js/, "the hero power script")}`),
        () => fetchFile("wildhoggs-hero-exp.js", `https://wild-hoggs.com/_astro/${find(planner, /hero-exp-table\.[\w-]+\.js/, "the hero EXP table")}`),
        () => fetchFile("wildhoggs-equipment.js", `https://wild-hoggs.com/_astro/${find(planner, /equipment\.[\w-]+\.js/, "the equipment script")}`),
        () => fetchFile("wildhoggs-equipment.html", "https://wild-hoggs.com/equipment/"),
      ]);
    },
    // gamides.com: one page per badge tree.
    () => inTurn(GAMIDES_TREES.map((t) => () => fetchFile(`gamides-${t}.html`, `https://gamides.com/research/${t}/`))),
    // lastz.gg: calculator data lives in hashed chunks, named in the main bundle.
    async () => {
      const page = await fetchFile("lastzgg-page.html", "https://lastz.gg/basics/technologies");
      const main = await fetchFile("lastzgg-index.js", `https://lastz.gg${find(page, /\/assets\/index-[\w-]+\.js/, "lastz.gg's main script")}`);
      for (const c of LASTZGG_CALCS) {
        await fetchFile(`lastzgg-${c}.js`, `https://lastz.gg/assets/${find(main, new RegExp(`${c}-[\\w-]+\\.js`), `lastz.gg's ${c} script`)}`);
      }
    },
  ];
  await Promise.all(groups.map((g) => g()));
  return files;
}
