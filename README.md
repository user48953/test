# Last Z Research Simulator

A browser app that simulates how a Last Z: Survival Shooter account works through
the Laboratory research trees. Start from zero and choose every upgrade yourself,
or let the auto plan choose for you.

The trees are built from five community sources (see [Where the data comes
from](#where-the-data-comes-from)): 17 trees, 322 research, 2,710 levels, with
their real names, links, level counts, costs, bonuses and power.

**Start from zero** (the first tab) has two rule sets:

- **Free planning** (default): everything starts at level 0. Tap **+** on any
  research to upgrade it instantly, or **Max tree** to take every research in a
  tree to its top level in one click (it raises the Laboratory to what the tree
  needs, and waits until any tree it depends on is far enough along). Once a tree
  is finished, the button becomes **Reset tree** (click twice) and sets it back to
  level 0, unless a tree you've started needs it. Raise or lower your Laboratory
  level, and remove levels from a research's detail view. Prerequisites and Laboratory
  requirements still apply, so a removal that would break something you built
  is blocked with the reason. The page keeps a running total of resources
  spent, research time, power and every bonus you've earned.
- **Real time**: a timed game. Tap **+** to start research, pay its resources,
  then skip time ahead and spend speedups (details below).

**Tank** (its own tab): plan the Mod Vehicle.

- **Vehicle level** (0–350) is bought with Modification Blueprints. Pick a target
  level to see the upgrades and blueprints it takes, level by level, or enter the
  blueprints you have to see the level they reach. Each upgrade gives EXP; spare
  EXP carries into the next level.
- **Blueprint discounts**: your Modification Rating (earned from modifications and
  blueprint nodes, or picked by hand) takes 10–50% off each upgrade and adds up to
  +170% EXP; Mia's Expert Modifier skill adds 5–30% EXP by skill level and stars;
  the Advanced Mod License lets upgrades crit (about 1.5× EXP on average, so totals
  with it are marked ≈ as estimates).
- **Modifications**: 49 of them from vehicle Lv 0 to 240, 70,700 Golden Wrenches in
  all. Each needs the vehicle at its level, the one before it finished and its 5
  blueprint nodes (Weapon, Bumper, Tire and Trunk Modifications, paid in
  blueprints). Enter the wrenches you have to see how far they go and what stops
  them. **Mark all before as done** fills in your progress quickly.
- **How it changes**: the vehicle takes a new form when its milestone modification
  is finished: Conqueror, then Cheetah Armored Vehicle (Lv 45), Hercules (Lv 95),
  Destroyer (Lv 145) and Destroyer-EX (Lv 195), each with its own weapon. The
  drawings are simple sketches of each form, not the game's art.
- **Bonuses**: vehicle power, All Heroes' ATK and DEF, and every troop bonus your
  level, modifications and nodes give.

**Game accounts**: keep a separate setup for each of your Last Z accounts (a main
and farm accounts, say). Pick one from **Game account** at the top of the page, or
use **Manage accounts** to create, rename, open or delete one (up to 20). Each
account has its own settings, free plan, real-time game and tank; a new one starts from
zero with default settings. Switching saves the account you're leaving first.

**Account passwords**: in **Manage accounts** you can give the open account a
password (at least 6 characters), change it, remove it, or lock the account again.
A password encrypts that account's settings, plan and game in your browser before
they're saved anywhere (AES-256-GCM, key derived from the password with PBKDF2,
310,000 rounds; see `src/vault.js`). Without the password nobody can open them,
including anyone else using your browser or your claude.ai sign-in. Account names
stay readable. The password is never stored, so if you forget it, that account's
data can't be recovered. An unlocked account stays unlocked until you reload or
lock it; a locked one shows an **Unlock** button and saves nothing until unlocked.

**Saving**: your settings, your free plan and your real-time game save as you go.
On the published claude.ai page, signed in, they save to your own records for the
page, which nobody else can read (not even the page's owner) and which follow you
to any device, along with your list of game accounts; the header says "Saved to
your claude.ai account". Anywhere else (or signed
out) they save in the browser only. People you share the page with need
Contributor access to save their own; Viewers and Commenters save in their
browser only. Long games are stored compactly (a fully researched game is about
128 KB of the 256 KB each record allows).

Research trees start collapsed to one line each: art, progress, and where the tree
stands (finished, how many research are ready, or what it needs). Tap a tree to
open it full width; the trees you leave open stay open.

**Auto plan** runs the whole schedule at once and shows:

- research power over time, with a marker for each tree you complete
- the day each tree finishes, or what blocks it (Laboratory level, an unfinished tree, prerequisites)
- a day-by-day replay of every node in every tree, with stock on hand
- a log of every research level finished, with its timer
- how much queue time is wasted waiting for resources or for unlocks

**Real time** gives you a Laboratory on day 1. You pick each research, skip time
ahead (1 hour, 8 hours, 1 day, or to the next finish), and decide when to spend
speedups. Nodes are marked Ready, Researching, Short on resources, Locked or
Maxed, and your power is compared with the auto plan at the same day.

**Resources needed**: every research card shows the Electricity, Zents or Research
Badges its next level costs, and each tree shows what's left to finish it. In Real
time, amounts you can't afford yet are underlined. Amounts marked ≈ are estimates
(see below).

**Research details**: tap any research in either mode to see its bonuses now and at
the next level, the requirements for the next level, the resources for the next
level next to what you have (and how much you're short), the total for all
remaining levels, a table of every level with its total bonus, cost per resource,
power, timer, what it unlocks and when it finished, and which source the numbers
came from.

No build step and no dependencies.

## Run it

ES modules don't load from `file://`, so serve the folder:

```sh
python3 -m http.server 8000   # then open http://localhost:8000
# or
npm start
```

## Test

```sh
npm test
```

The tests check the data against the sources (New Home's first research, badge
totals per tree, tree requirements, which numbers are flagged as estimates), that
every research level was unlocked and affordable when it started, that resources
never go negative, that the run is deterministic, that a long run completes every
tree after the trees it needs, and that manual play (starting research, queue
limits, time skips, speedups, saving) behaves correctly.

## Where the data comes from

| Source | Used for |
|---|---|
| [lastz.fandom.com](https://lastz.fandom.com/wiki/Technologies) | New Home, Shelter Building and HQ Management (which the wiki calls Shelter Manager): research, links, Laboratory levels, Electricity and Zents costs, bonuses, power |
| [ztools.co.uk](https://ztools.co.uk/tools/research/) | The badge trees: research, links, badge cost per level, bonuses, power, and each tree's unlock rule; the game's Laboratory card art for every tree (`assets/trees/`) |
| [lastz.gg](https://lastz.gg/basics/technologies) | Shooter, Assaulter and Rider Training (exact costs, bonuses and power per level); a level-by-level check of Unit Special Training |
| [gamides.com](https://gamides.com/research/) | Tree descriptions, and badge totals to cross-check ztools.co.uk |
| [wild-hoggs.com](https://wild-hoggs.com/tools/research/) | Elite Troops and Rapid Growth, which the other sites don't list: research, links and the level each link needs, Laboratory levels, Electricity and Zents costs, bonuses, power and the game's research timers |
| [wild-hoggs.com tank](https://wild-hoggs.com/tools/tank/) | The tank: upgrade EXP and blueprints per level, ratings and their discounts, Mia's skill, the license's average crit, the 49 modifications with their wrenches, power, hero and troop bonuses, the blueprint nodes, and the levels where the vehicle changes form. The 70,700-wrench total matches [ztools.co.uk](https://ztools.co.uk/tools/tank-modifications/) and [lastz.gg](https://lastz.gg/calculators/tank-modifications) |

Where the sources disagree, the one with level-by-level numbers wins, and the tree
card says what the other one claims. Each tree card lists its sources and any
notes; each research's detail view names its source.

The sources leave some numbers out. These are estimated and marked ≈ in the app:

- **Costs** for levels a source skips (Shelter Building lists only level 1; HQ
  Management lists a few levels; Army Building is missing 10 levels). In Last Z a
  research's cost grows level by level along the same curve for every research with
  the same number of levels (for 10 levels: ×1, 1.2, 1.4, 1.7, 2.0, 2.5, 3.1, 3.9,
  4.9, 6.0). The curves are learned from every fully published badge research and
  scaled from the levels that are published.
- **HQ Management's links**: fandom lists its research but not how they connect.
  Rows follow the power each research gives, and each row needs the row before it.
- **Power** for Field and Army Building, from each level's badge cost (fitted on the
  1,655 badge levels whose power is published, about ±16%). Their bonus names come
  from the same research in other badge trees; the amounts aren't published.
- **Laboratory levels** for Assaulter and Rider Training research follow Shooter
  Training, which lastz.gg lays out the same way.
- **Research timers** for every tree except Elite Troops and Rapid Growth (whose
  timers wild-hoggs.com publishes). A level's timer is 0.08 minutes per point of
  power it adds (`TIMER` in `src/data.js`). Against the timers wild-hoggs.com
  publishes, that runs about a third as long (median), so these are likely short.

Military Strategies needs Elite Troops finished, and Rapid Growth needs HQ
Management finished and Laboratory Lv 22. "Join an Alliance" and "HQ Lv 24" are
treated as met.

### Rebuild the data

```sh
npm run fetch-sources   # downloads the sources into sources/raw/
npm run build-data      # parses them into src/research-data.js and src/tank-data.js, and copies the tree art
```

The build parses the pages and the sites' JavaScript data as plain data (nothing
from them is executed), merges them, fills the gaps above and checks every node
before writing. `npm test` then checks the result.

## How the simulation works

- **Trees and research** come from `src/research-data.js`. A research's next level
  needs every research it links from at the level the game asks for, its Laboratory
  level, and its tree's unlock rule. wild-hoggs.com gives those levels for Elite
  Troops and Rapid Growth (usually level 1: Quick Assembly opens once Fire Up is at
  level 1); in the other trees each link must be maxed (the rule ztools.co.uk's tree
  view uses). A tree's unlock rule is a Laboratory level
  and other trees researched to a percentage of their levels (for example, Alliance
  Recognition needs Laboratory Lv 10 and New Home at 50%).
- **Costs** are per level: Electricity and Zents for New Home, Shelter Building, HQ
  Management, Elite Troops and Rapid Growth; Research Badges for the badge trees.
- **Research speed** is your base bonus plus every Research Speed bonus researched so
  far (Advanced Mathematics and Parallel Work). A timer is
  `base time / (1 + speed%)`, then alliance helps and daily speedups shorten it.
- **Power** is the power each level adds, as published.
- **Choosing research**: when a queue is free, the simulator starts the best
  affordable, unlocked research by your chosen rule: your tree order, shortest timer,
  or rotating between trees.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page layout and styles |
| `src/research-data.js` | The research trees, generated from the five sources (don't edit by hand) |
| `assets/trees/` | Each tree's in-game Laboratory card art, copied from ztools.co.uk by the build |
| `src/data.js` | Timer estimate and default settings |
| `src/sim.js` | Engine: the `Lab` game state and the `simulate()` auto plan (no DOM) |
| `src/vault.js` | Account password encryption (Web Crypto) |
| `src/tank-data.js` | The tank, generated from wild-hoggs.com (don't edit by hand) |
| `src/tank.js` | Tank engine: blueprint costs with discounts, modification order, forms, totals (no DOM) |
| `src/tank-ui.js` | The Tank tab |
| `src/dom.js` | DOM and number helpers shared by the UI modules |
| `src/app.js` | UI: settings, free planning, real-time play, auto plan, chart, tree map, research details, tabs, accounts and saving |
| `scripts/fetch-sources.sh` | Downloads the sources into `sources/raw/` |
| `scripts/build-research-data.mjs` | Builds `src/research-data.js` from them |
| `scripts/build-tank-data.mjs` | Builds `src/tank-data.js` from them |
| `tests/sim.test.js` | Data and simulator tests (`node --test`) |
| `tests/tank.test.js` | Tank data and engine tests |
| `tests/vault.test.js` | Encryption tests |
