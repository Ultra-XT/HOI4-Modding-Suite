# Nova Modding Suite

### ⚠️ Nova is discontinued: 1.0.8 is its last release.

There will be no further updates and no bug support. Nova stays open source under the MIT licence, so anyone may fix it or carry it on. The [Discord](https://discord.gg/Z6P23hjEsM) stays open, but it is no longer supported.

**A visual editor for Hearts of Iron IV mods.** Focus trees, research, events, decisions, national spirits, characters, country setups, a full military maker and a map editor — without hand-writing Paradox script.

Nova reads the game the way HOI4 does (base game → dependencies → your mod), and by default it writes **only to the mod you pick**. Vanilla is opened read-only.

> Not affiliated with or endorsed by Paradox Interactive. Hearts of Iron IV is a trademark of Paradox Interactive.

---

![The focus tree editor, showing Millennium Dawn's American tree](docs/screenshots/focus-tree.png)
*Focus tree editor — Millennium Dawn's USA tree, 776 focuses, with the tree navigator open.*

![The research tree, showing Millennium Dawn's armour technologies](docs/screenshots/research-tree.png)
*Research tree — drawn from your mod's own `.gui` geometry, sprites and fonts, so it matches what the game will show.*

![The division designer, showing an American infantry brigade](docs/screenshots/military.png)
*Military — the division designer on the game's own regiment grid, with live stats.*

![The map editor, showing the world map coloured by country](docs/screenshots/map-editor.png)
*Map editor — a new mod over the base game's world. Most edits wait for 💾 Save changes; the page lists the buttons that write straight away.*

---

## What's inside

| Tool | What it does |
|------|--------------|
| **Country Setup** | Create a country or edit an existing one — ideology, ruling party, popularities, spirits, capital (picked on the map) and starting tech. Its army and equipment open in Military. |
| **Focus Tree** | Drag-and-drop designer with a deep effect/trigger engine, shared and continuous focuses, a simulator, and a plain-English preview of what each focus does. |
| **Research Tree** | Custom tabs, techs and equipment, drawn with your mod's real tree geometry. Year labels, section labels, folder backgrounds, undo/redo, and a minimap. |
| **Events** | Options, triggers, MTTH and typed fire dates, `after`, timeouts — previewed in the game's real event windows (newspaper, report, military leader, operative). |
| **Decisions** | Categories and missions with costs, timers, cooldowns, targets and the full advanced field set. |
| **National Spirits** | Country ideas with modifiers, equipment bonuses, research bonuses and AI hints. |
| **Characters** | Country leaders, advisors, generals and admirals — traits, portraits, and a visual portrait browser. |
| **Military** | Division templates on the game's own designer grid; the arsenal of every country's equipment; modular variants; custom modules and upgrades; manufacturers (MIOs) and designer companies; starting stockpiles, fleets and air forces; and orders of battle you can place on the map. |
| **Map Editor** | Borders, state ownership, capitals, cores, population, buildings, resources, victory points, new states, province moves and painting, strategic regions, terrain, rivers, railways and supply hubs, adjacencies and new countries, with a country card for any country you select. **Map Errors** checks the map for what the game refuses to load or has crashed on, and **🔧 Auto-fix all** repairs many of those problems. **Generate a world** builds a whole new world for a mod from one button: a starting point to edit, not a finished map. |
| **Mod Health** | Validation with a score, grouped issues, deep links into the right maker, and some auto-fixes. |

**Genesis** turns scripted content into plain English throughout, so you can read a focus, spirit or decision back as a sentence instead of a wall of tokens.

Some makers also offer optional **✨ AI** features, which use Google Gemini. They work only once you paste your own API key into Home → ⚙ Settings.

## About saving

Nova writes to your mod folder, so it is worth being clear about what it does and does not do.

- Every write, apart from Nova's own `editor_*.json` settings files, goes through one path that **backs the file up first** — into Nova's own data folder, not inside your mod — writes to a temp file, then swaps it in, so an interrupted save cannot leave a half-written file. It retries if antivirus is holding the file open. The backups are in `%APPDATA%\NovaModdingSuite\backups`, named by date and file; a map Save too long for that store keeps its first copies under `.nova\map_saves` in your Windows user folder instead. Nova does not restore them for you: copy one back by hand. Nova's backup store keeps only the newest copies, so they are no substitute for your own.
- After a map Save, it **checks the map for the problems the game refuses to load or has crashed on**. It does not undo the Save: if it finds one, a popup you cannot just close asks you to fix it (🔧 Auto-fix all in Map Errors, or 🛟 Restore baseline if you saved one) or to type *save* to keep the map as it is. For each of those problems, the popup says whether the game refuses to load it, has crashed on it, or has never been tried with it. It warns about the rest.
- **In the map editor**, most edits wait for 💾 Save changes, and the page lists the buttons that write straight away, such as Generate a world and 🔧 Auto-fix all. Back up your mod and its `.mod` file before you start, and build on a map that already loads in the game: Auto-fix all repairs many problems, but it may not be able to fix a map that is already broken.
- A Steam Workshop download you pick can be edited like any mod, but Steam puts the author's files back whenever the author updates it, and deletes the folder if you unsubscribe: keep a copy of what you change.
- It will not write into vanilla unless you choose to: **Allow editing vanilla game files** (Home → ⚙ Settings → Advanced) lets Nova edit the base game's files. It is off by default and switches off again each time Nova starts. In the Focus Tree, a tree that comes from a mod you depend on opens read-only, with **Use your own copy in your mod** to edit it in yours.

None of that is a guarantee. **Keep your own backups of anything you care about** — the app says the same thing each time it starts, and the Map editor says it again the first time you open it each launch. If something does go wrong, the in-app diagnostics bundle the game's logs and the newest crash dump into one report.

---

## Download

Grab the latest `.exe` from the [Releases](https://github.com/Ultra-XT/HOI4-Modding-Suite/releases) page and run it. It is portable — no installer.

Nova checks the releases page on startup and tells you when a newer version is out, but 1.0.8 is the last release, so there will be none.

> The build isn't code-signed, so Windows SmartScreen will likely show *"Windows protected your PC."* Choose **More info → Run anyway**.

**Requirements:** Windows (x64) and Hearts of Iron IV installed — Nova reads the game's assets and localisation from your existing copy. Nova 1.0.8 is made for Hearts of Iron IV 1.20. It finds the game in any Steam library, and the Game folder setting on Home shows which copy it uses and lets you choose another.

---

## Bugs and feedback

**Nova is discontinued, so bugs are no longer fixed and reports are no longer answered.** The [Discord](https://discord.gg/Z6P23hjEsM) stays open, but it is not supported. The code is in the [`source`](https://github.com/Ultra-XT/HOI4-Modding-Suite/tree/main/source) folder of this repository, under the MIT licence, for anyone who wants to fix something themselves. Inside the app, the Discord button, Report a bug and HOI4 Diagnostics still talk of reporting bugs: those reports are no longer answered either.

If you ask someone else for help, these three things help more than anything else: **which mod you were editing**, **what you were doing when it went wrong**, and **the report Nova builds for you** (Home → ⚙ Settings → Report a bug → Build report). For a game crash, **HOI4 Diagnostics → Collect HOI4 logs + crash report** in the same Settings gathers the game's logs and its newest crash dump.

## Source code

Nova is open source. The [`source`](https://github.com/Ultra-XT/HOI4-Modding-Suite/tree/main/source) folder of this repository holds the code of the current release. A full clone is large, because each release commit carries its `.exe`; `git clone --depth 1 https://github.com/Ultra-XT/HOI4-Modding-Suite` or **Code → Download ZIP** gets just the current files. To run it, install [Node.js](https://nodejs.org/) 20 or newer and Hearts of Iron IV, then:

```
cd source
npm install
npm run desktop
```

`npm run build` makes the portable `.exe`, and `npm test` runs the unit tests (about half an hour). `node run-e2e.js` runs the end-to-end tests, which drive the real app (install their browser first with `npx playwright install chromium`). It gives them a scratch mods folder and checks afterwards that your real Paradox mod folder was left unchanged.

## Licence

**MIT.** See [LICENSE](LICENSE). From 1.0.7 on, Nova is open source: you may use, copy, change and share it, and publish your own version of it, as long as the licence and its copyright notice go with it. Anything *you* build with Nova is yours; the licence covers Nova itself, not your mods.

Releases before 1.0.7 keep the licence they were released with. The parts of Nova made by others (Electron, FFmpeg, libvips and the rest) keep their own licences; see THIRD-PARTY-NOTICES.txt, attached to [each release](https://github.com/Ultra-XT/HOI4-Modding-Suite/releases) from 1.0.7 on, where their source code is offered too.

HEARTS OF IRON and PARADOX INTERACTIVE are trademarks and/or registered trademarks of Paradox Interactive AB. Nova is an independent tool, not affiliated with or endorsed by Paradox Interactive. Hearts of Iron IV's game files and artwork belong to Paradox Interactive and are not licensed by Nova's licence.
