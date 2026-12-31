# Last Z Simulator

A companion app for Last Z: Survival Shooter. The **Research Lab** simulates how an
account works through the Laboratory research trees: choose every upgrade
yourself from level 0, or let the **Auto plan** choose for you. Two more tabs plan
the tank (Mod Vehicle) and your heroes: stats, equipment and formations.

It runs in a browser, on the published claude.ai page, or as a portable Windows
app (`LastZSimulator.exe`, see [Desktop app](#desktop-app-windows)) with a window
of its own, which keeps your data in a file next to it and can check the
community sites for game data updates.

The trees are built from five community sources (see [Where the data comes
from](#where-the-data-comes-from)): 17 trees, 322 research, 2,710 levels, with
their real names, links, level counts, costs, bonuses and power.

**Research Lab** (the first tab) has two rule sets:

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
  Destroyer (Lv 145) and Destroyer-EX (Lv 195), each with its own weapon. Each
  form is shown with the game's vehicle art.
- **Exterior modules**: six slots (Tactical Radar, Hybrid Armor, Hubcap, Nitro
  Booster, Solar Cell, Mounted Cannon), each Lv 1–15 (blue, then purple from Lv 4,
  orange from Lv 8, red from Lv 13), with three troop bonuses each. Set each
  module's level (and, from Lv 8 to 14, how far its EXP bar is, which adds bonus
  steps at 25/50/75/100%) and a target to see the power and bonuses now, the EXP
  still needed (1,180,975 from Lv 1 to 15) and how many spare modules of a given
  level would cover it if fed in.
- **Tactical plugins**: four formations, each set to one faction (Blood Rose, Wings
  of Dawn or Guard of Order) with four plugins: EM Shield and Fire Amplifier raise
  that faction's heroes' ATK in that formation, Electro Pulse and Capacitor Armor
  their DEF. Pick each plugin's grade (green Ⅰ, blue Ⅱ, purple Ⅲ, orange Ultra Ⅳ),
  stars (up to 5★, or 10★ for orange) and step, and a target to see the EXP,
  duplicate plugins and Common/Advanced Tactical Plugin Material it costs. Orange
  plugins also give a troop bonus, and four orange plugins in one formation add a
  resonance bonus to All Heroes' ATK and DEF (+20 to +400 by the lowest star
  count). The app adds resonance up across formations, as wild-hoggs.com does;
  whether the game stacks it that way isn't confirmed.
- **Bonuses**: vehicle power, All Heroes' ATK and DEF, and every troop bonus your
  level, modifications, nodes and modules give.

**Heroes** (its own tab): all 36 heroes, their gear, outfits and your formations.

- **Roster**: each hero's grade, faction and troop type (Blood Rose leads
  Assaulters, Wings of Dawn Shooters, Guard of Order Riders), role, skills and
  exclusive weapon. Filter by faction or role, or search by hero or skill name.
  Each hero is shown with the game's portrait, and each gear piece with its icon
  (an orange piece turns red at MAX forge).
- **Now and goal**: tick the heroes you have, then set where each one is now and
  where you want it: level (1–175), stars (five stars of five steps; heroes that
  awaken go on to five awakened stars), the three skills (capped by stars: Lv 5 per
  star up to 20 at 4★, 30 at 5★, up to 55 when awakened) and the exclusive weapon
  (Lv 0–25, from 2★).
- **Stats and power**: ATK, DEF, troop capacity and hero power now and at the goal,
  with power split into level, stars, skills (and the exclusive talent), weapon and
  equipment and outfits. The game adds more power from buildings, research, the
  tank and Hall of Honor; those aren't counted.
- **Outfits**: the 24 outfits that 14 heroes have, each shown with the game's art.
  Tick the ones you own; each adds its power to the hero and ATK equal to its power
  ÷ 25, and formation suggestions count them.
- **Costs**: hero EXP (and the HQ level the goal level needs: hero Lv ÷ 5, rounded
  up), the hero's own medals (975 from 0★ to 5★, plus 10 to recruit), awakening
  badges (500), skill books by color (9,900 per skill to Lv 30) and weapon shards
  (590 to Lv 25). The top of the tab adds them up for every hero you own.
- **Equipment**: four slots per hero (Firearms, Helmet, Armor, Combat Boots). Pick a
  quality and set the enhance level (blue to 20, purple to 30, orange to 50); orange
  pieces also promote (from Lv 20, five stars of six steps, +5 levels per star) and
  forge (six steps that raise base stats up to +200%; MAX turns the piece red and
  adds 25 levels, so up to Lv 100). Each piece shows its stats, power, the next
  level's alloy and everything to max. Promotion and forging follow the game's
  order: a step that needs a level or promotion first stays locked until then.
- **Formations**: three formations, two heroes in front and three behind.
  **Suggest from my heroes** fills them: for each formation it tries each faction's
  best team (two defense heroes in front, three attack or support behind, by power;
  topped up from other factions if needed), counts each same-faction hero as 5%
  extra and keeps the best; each hero is used once. By default power leaves out
  equipment, since pieces can move between heroes and the equipment plan hands
  them out afterwards. Tick **Count the equipment each hero wears** to rank by
  each hero's power plus the equipment they wear now (and the front row by DEF
  with it); ticking or unticking re-suggests the formations, says how many places
  changed, and offers **Undo** (as do Suggest and Clear). The setting is saved
  with the account. Each formation shows its main
  faction, the troops to send, what they beat and lose to, and warnings (attack
  heroes in front, empty slots, mixed factions). A reference table lists each
  faction's strongest five with every hero fully upgraded. **Why this lineup**
  (under each formation) shows the planner's working: each faction's best team
  from the heroes left, its power, how many of its heroes share the faction and
  its score (power × 1.05 per matching hero; with equipment counted, each hero's
  power is split into hero and equipment parts), which one won and, when a team
  with more raw power lost, why; then a line per hero on why it stands where it
  does (defense heroes hold the front, attackers deal damage from the back, its
  rank among its faction's heroes left, or why a hero from another faction
  fills a gap), and for a hand-made lineup what the planner would pick instead.
  **Heroes not in a formation** says why each benched hero sits out.
- **Equipment inventory**: every equipment piece you have in one list: what your
  owned heroes wear and the spares in your bag (add up to 200 by slot and
  quality). Each piece shows its upgrades, stats and power; open one to set its
  level, promotion and forge, move it to another hero (that hero's piece goes to
  the bag) or remove a spare. Filter by slot. Each hero's Equipment section can
  also wear a spare or take a piece off.
- **Equipment plan**: who should wear which piece in your formations. Every piece,
  worn or spare, is ranked by power, slot by slot; formation 1 takes the best five
  of each slot, then formation 2, then 3. Inside a formation, Firearms and Helmets
  (mostly ATK) go to attack heroes first, Armor and Combat Boots (mostly DEF) to
  defense heroes first; ties go to the hero with the higher ATK or DEF of their
  own, a hero keeps an equal piece it already wears, and spares are used before
  taking a piece off another hero. The plan shows each hero's pieces (kept, from
  spares or from whom, and where the old one goes), ATK, DEF and power before and
  after, and each formation's power. **Why each piece goes where** walks through
  each slot: how many pieces reach the formation, the order heroes are served in
  (with their own ATK or DEF), which piece each hero gets (its rank among yours,
  power, where it comes from and what it adds) and where displaced pieces go.
  **Apply this plan** carries it out (pieces
  taken off go to the bag), and **Undo** puts everything back. These are the
  app's rules of thumb built on the community advice that attack heroes take the
  gun first and defense heroes the armor; percentage bonuses are shown but not
  added into ATK and DEF.
- **Placement guide**: the rules of thumb behind the suggestions. The row layout,
  troop matching and counters (Shooters beat Assaulters, Assaulters beat Riders,
  Riders beat Shooters) come from community guides, not the game's own text; the
  faction bonus size (about +5% troop ATK and DEF per matching hero, +10% troop
  capacity at five) is one guide's report and is worth checking on the formation
  screen in the game.

**Folding sections**: every section's heading in the Research Lab, Auto plan,
Tank and Heroes tabs folds it away (click again to show it), and so do the parts
of an open hero (skills, stats, costs, outfits, equipment). The Tank and Heroes
tabs also have **Collapse all** and **Expand all**. What you fold stays folded in
this browser; the placement guide and the "why" explanations start folded.

**Game accounts**: keep a separate setup for each of your Last Z accounts (a main
and farm accounts, say). Pick one from **Game account** at the top of the page, or
use **Manage accounts** to create, rename, open or delete one (up to 20). Each
account has its own settings, free plan, real-time game, tank and heroes; a new one starts from
zero with default settings. Switching saves the account you're leaving first.

**Account passwords**: in **Manage accounts** you can give the open account a
password (at least 6 characters), change it, remove it, or lock the account again.
A password encrypts that account's settings, plan, game, tank and heroes before
they're saved anywhere: in the browser, in a data file or in a claude.ai account.
The data is encrypted with a random key (AES-256-GCM), and that key is stored
encrypted with a key derived from the password (PBKDF2-SHA-256, 310,000 rounds;
see `src/vault.js`). Without the password nobody can open the data, including
anyone else using your browser, your computer or your data file. Account names
stay readable. The password itself is never stored.

**Secret question**: with the password you can set a secret question and answer
(and later change or remove them). If you forget the password, **Forgot the
password?** on the unlock screen asks the question; the right answer opens the
data and lets you choose a new password. The answer isn't stored either: it's a
second key to the same data, so capitals, accents and extra spaces don't matter,
and anyone who knows or guesses the answer can open the account. Pick an answer
others can't look up. Without a question, a forgotten password can't be
recovered. An unlocked account stays unlocked until you reload or lock it; a
locked one shows an **Unlock** button and saves nothing until unlocked.

**Saving**: your settings, your free plan, your real-time game, your tank and your
heroes save as you go: in the browser and, under **Manage accounts → Your data**:

- **Save to a file…** keeps everything in a data file you pick
  (`LastZSimulator-data.json` by default). In Edge and Chrome the file stays linked
  and every change is saved to it (after a reload the browser asks again: click
  **Keep saving to the file**); elsewhere the file is downloaded, so save again
  after changes. **Open a data file…** replaces what's saved with a file's
  contents, after saying what it holds.
- In the **desktop app**, everything is saved to the data file next to the program
  automatically, and nothing is kept in the browser.
- On the published claude.ai page, **Also save to my claude.ai account** (off by
  default) keeps a copy in your own records for the page, which nobody else can read
  (not even the page's owner) and which follow your claude.ai sign-in to other
  devices. People you share the page with need Contributor access to save there.

Accounts with a password stay encrypted in the data file and in claude.ai with that
password (and open with its secret question); accounts without one are saved as
plain text, readable by anyone who has the file. Long games are stored compactly (a
fully researched game is about 128 KB).

**Game data updates**: **Check for game data updates** (at the top of the page)
downloads the community sites' pages, rebuilds the numbers the same way the build
does and lists what changed against the numbers the app uses: research, tank,
heroes, outfits and equipment, with each change by item and level. It runs in the
desktop app (a page in a browser can't read other sites); there you can then **Use
the new numbers**, and later **Go back to the app's own numbers**. Developers can
run the same check with `npm run check-updates`.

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

## Desktop app (Windows)

`LastZSimulator.exe` is the whole app in one program for 32-bit (x86) Windows,
which also runs on 64-bit Windows 10 and 11. Nothing to install:

1. Extract `LastZSimulator-windows-x86.zip` (not straight from the .zip) to a
   folder that isn't protected by Windows, such as Documents (not Program Files).
2. Double-click `LastZSimulator.exe`. The app opens in a window of its own, with
   its icon in the taskbar; close the window to quit. Starting it again while it's
   open brings the window to the front. Links to the community sites open in your
   web browser.
3. Everything you enter is saved to `LastZSimulator-data.json` in the same folder,
   after every change. Each start also keeps the previous state in
   `LastZSimulator-data.backup.json`. Copy the folder to keep or move your data;
   the browser version can open the same file (**Open a data file…**).

The window is Microsoft Edge WebView2, which comes with Windows 11 and up-to-date
Windows 10. Where it's missing, the app opens in the default browser instead,
with a console window that links to WebView2's free installer and that you close
to quit; `LastZSimulator.exe -browser` does the same on purpose. The window keeps
a web cache (no game data) in `%LOCALAPPDATA%\Last Z Simulator`.

Windows may warn that the program is from an unknown publisher, because it isn't
code-signed: choose **More info → Run anyway** if you trust where you got it. Work
or school computers may block programs that IT hasn't approved; check with them
first. Inside, the program serves the app only to this computer (127.0.0.1), only
answers pages it served itself, and only downloads from the five community sites
the update check reads. If the folder can't be written to, the data file goes to
your user settings folder (`%APPDATA%\Last Z Simulator`). If the app is also open
in a browser tab, the one opened last saves and the other says so.

Game data from the update check is kept in `LastZSimulator-updates` next to the
data file; delete that folder (or use the update check's button) to go back to the
numbers the program came with. A newer version of the program ignores it.

### Build it

Needs [Go](https://go.dev/dl/) 1.22 or later, Node.js, and the internet the first
time (for Go's modules):

```sh
npm run build-exe       # tests and builds dist/LastZSimulator.exe and dist/LastZSimulator-windows-x86.zip
node scripts/build-exe.mjs --host   # also builds dist/lastz-simulator for this computer (browser only)
```

The script copies the app into `desktop/web/`, where the Go program embeds it,
writes the icon (the game's app icon with rounded corners), manifest (sharp on
high-DPI screens) and version details (`desktop/cmd/mkres`), runs the Go tests
and cross-compiles for `windows/386` as a windowed program. The zip holds the program, `desktop/README.txt` and the
licenses of what it includes: Go, the WebView2 library
([jchv/go-webview2](https://github.com/jchv/go-webview2), MIT) with Microsoft's
WebView2 loader (BSD), and Go's Windows package (BSD). The app window is
Windows-only; elsewhere the program opens the app in the browser.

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
limits, time skips, speedups, saving) behaves correctly. The tank and hero tests
check their totals (70,700 wrenches; 975 medals to 5★), stat and power formulas,
costs, equipment caps and steps, exterior module EXP and bonuses, tactical plugin
stats, costs and resonance, outfit ATK and power, the equipment inventory (adding,
moving and editing pieces without losing or copying any), the equipment plan
(best pieces to formation 1, guns to attackers, armor to defenders, equal pieces
staying put), the explanations behind formations and the plan (faction scores,
each hero's reason and rank, the bench, the order heroes are served per slot),
formation suggestions with and without equipment counted, and that
saved data is cleaned on load. The vault tests check passwords and secret
questions (wrong ones refused, the answer never stored, older saves still
opening); the data file tests check saving, reading back, refusing other files and
restoring; the update check tests check how changes are found and reported. The
desktop app's tests (`cd desktop && go test`, run by `npm run build-exe`) check the
data file (saving, the backup, an unreadable file kept aside), that only the last
page opened saves, that other sites and addresses are refused, and the update
check's downloads and game data, bringing the app forward when it's started
again, opening only web links in the browser, and the icon and resources.

## Where the data comes from

| Source | Used for |
|---|---|
| [lastz.fandom.com](https://lastz.fandom.com/wiki/Technologies) | New Home, Shelter Building and HQ Management (which the wiki calls Shelter Manager): research, links, Laboratory levels, Electricity and Zents costs, bonuses, power |
| [ztools.co.uk](https://ztools.co.uk/tools/research/) | The badge trees: research, links, badge cost per level, bonuses, power, and each tree's unlock rule; the game's Laboratory card art for every tree (`assets/trees/`) |
| [lastz.gg](https://lastz.gg/basics/technologies) | Shooter, Assaulter and Rider Training (exact costs, bonuses and power per level); a level-by-level check of Unit Special Training |
| [gamides.com](https://gamides.com/research/) | Tree descriptions, and badge totals to cross-check ztools.co.uk |
| [wild-hoggs.com](https://wild-hoggs.com/tools/research/) | Elite Troops and Rapid Growth, which the other sites don't list: research, links and the level each link needs, Laboratory levels, Electricity and Zents costs, bonuses, power and the game's research timers |
| [wild-hoggs.com heroes](https://wild-hoggs.com/heroes/) and [equipment](https://wild-hoggs.com/equipment/) | The 36 heroes: grade, faction, troop type, role, skill names and unlock levels, exclusive weapon and awakening; ATK, DEF and troop capacity by level and stars, each hero's ATK/DEF factors and weapon stats; hero EXP per level; medal, awakening, skill book and weapon shard costs; the power formula; equipment names, stats per level, enhance, promotion and forge costs; outfit names and power; the game's hero portraits (`assets/heroes/`), equipment icons (`assets/equipment/`) and outfit art (`assets/outfits/`). Only numbers, names and the game's art are used: skill descriptions and the site's text aren't copied |
| [lastz.gg formation guide](https://lastz.gg/basics/formation) and [packsify.com formation guide](https://www.packsify.com/blogs/last-z-survival-shooter-formation-squad-guide) | Formation rules of thumb: which faction leads which troops and the counters (lastz.gg); two heroes in front and three behind, and the reported faction bonus (packsify.com). Rewritten in our own words |
| [wild-hoggs.com tank](https://wild-hoggs.com/tools/tank/) | The tank: upgrade EXP and blueprints per level, ratings and their discounts, Mia's skill, the license's average crit, the 49 modifications with their wrenches, power, hero and troop bonuses, the blueprint nodes, and the levels where the vehicle changes form; the exterior modules' bonuses, power and EXP per level; the tactical plugins' stats, costs, troop bonuses and resonance; and the game's art for each form, module and plugin (`assets/tank/`). The 70,700-wrench total matches [ztools.co.uk](https://ztools.co.uk/tools/tank-modifications/) and [lastz.gg](https://lastz.gg/calculators/tank-modifications) |

Where the sources disagree, the one with level-by-level numbers wins, and the tree
card says what the other one claims. (Since the December 2026 data, ztools.co.uk's
level-by-level badge costs add up to 0.4–1.4% more than gamides.com's totals for
eight badge trees, and 18.6% more for Army Building; lastz.gg matches
ztools.co.uk level by level for Unit Special Training. ztools.co.uk's numbers are
used.) Each tree card lists its sources and any
notes; each research's detail view names its source.

The sources leave some numbers out. These are estimated and marked ≈ in the app:

- **Costs** for levels a source skips (Shelter Building lists only level 1; HQ
  Management lists a few levels). In Last Z a
  research's cost grows level by level along the same curve for every research with
  the same number of levels (for 10 levels: ×1, 1.2, 1.4, 1.7, 2.0, 2.5, 3.1, 3.9,
  4.9, 6.0). The curves are learned from every fully published badge research and
  scaled from the levels that are published.
- **HQ Management's links**: fandom lists its research but not how they connect.
  Rows follow the power each research gives, and each row needs the row before it.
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
npm run build-data      # parses them into src/research-data.js, src/tank-data.js and src/hero-data.js, and copies the tree, tank, module, plugin, hero, equipment and outfit art
```

The build parses the pages and the sites' JavaScript data as plain data (nothing
from them is executed), merges them, fills the gaps above and checks every node
before writing. `npm test` then checks the result. The parsing lives in
`src/sources/`, which the app's update check uses too.

```sh
npm run check-updates   # downloads the sources and lists what changed, without changing anything (--all lists every change)
```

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
| `assets/tank/` | The game's art for each vehicle form, copied from wild-hoggs.com by the build |
| `assets/tank/modules/` | The game's exterior module icons (each slot in blue, purple, orange and red), copied from wild-hoggs.com by the build |
| `assets/tank/plugins/` | The game's tactical plugin icons and faction badges, copied from wild-hoggs.com by the build |
| `assets/heroes/` | The game's hero portraits (large and small), copied from wild-hoggs.com by the build |
| `assets/equipment/` | The game's equipment icons, copied from wild-hoggs.com by the build |
| `assets/outfits/` | The game's hero outfit art, copied from wild-hoggs.com by the build |
| `src/data.js` | Timer estimate and default settings |
| `src/sim.js` | Engine: the `Lab` game state and the `simulate()` auto plan (no DOM) |
| `src/vault.js` | Account password and secret question encryption (Web Crypto) |
| `src/datafile.js` | The data file: saving, reading and checking it, and a linked file in the browser |
| `src/updates.js` | The update check's dialog |
| `src/sources/` | Reading the sites' pages into game data (`research.js`, `tank.js`, `heroes.js`, `literals.js`), downloading them (`fetch.js`) and listing changes (`diff.js`); shared by the build scripts and the update check |
| `desktop/` | The desktop app (Go): `main.go` starts it, `window_windows.go` opens its window, `server.go` serves the app, saves and downloads, `store.go` keeps the data file, `shim.js` connects the page to it, `cmd/mkres` writes the Windows resources, with the game's app icon (`cmd/mkres/icon.png`, from its App Store listing), `README.txt` goes in the zip |
| `src/tank-data.js` | The tank, generated from wild-hoggs.com (don't edit by hand) |
| `src/tank.js` | Tank engine: blueprint costs with discounts, modification order, forms, exterior modules, tactical plugins, totals (no DOM) |
| `src/tank-ui.js` | The Tank tab |
| `src/hero-data.js` | Heroes and equipment, generated from wild-hoggs.com (don't edit by hand) |
| `src/heroes.js` | Hero engine: stats, power, costs, equipment, outfits, formation suggestions, equipment inventory and plan (no DOM) |
| `src/heroes-ui.js` | The Heroes tab |
| `src/dom.js` | DOM and number helpers shared by the UI modules, and the foldable sections |
| `src/app.js` | UI: settings, free planning, real-time play, auto plan, chart, tree map, research details, tabs, accounts and saving |
| `scripts/fetch-sources.sh` | Downloads the sources into `sources/raw/` |
| `scripts/build-research-data.mjs` | Builds `src/research-data.js` from them |
| `scripts/build-tank-data.mjs` | Builds `src/tank-data.js` from them |
| `scripts/build-hero-data.mjs` | Builds `src/hero-data.js` from them |
| `scripts/source-literals.mjs` | Copies art for the build scripts, and re-exports the plain-data readers from `src/sources/literals.js` |
| `scripts/check-updates.mjs` | Lists what changed on the sites since the app's data (`npm run check-updates`) |
| `scripts/build-exe.mjs` | Builds the desktop app (`npm run build-exe`) |
| `tests/sim.test.js` | Data and simulator tests (`node --test`) |
| `tests/tank.test.js` | Tank data and engine tests |
| `tests/heroes.test.js` | Hero data, stats, costs, equipment and formation tests |
| `tests/vault.test.js` | Password and secret question tests |
| `tests/datafile.test.js` | Data file tests |
| `tests/diff.test.js` | Update check change-report tests |
