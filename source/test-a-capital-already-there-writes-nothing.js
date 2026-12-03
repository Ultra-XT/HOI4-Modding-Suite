// ⛔ #a-capital-already-there-writes-nothing — SET CAPITAL ON THE STATE THAT ALREADY IS THE CAPITAL CHANGES NOTHING, AND WRITES NOTHING.
//
// 🏛 Set capital wrote whatever it was asked. On an add-on over Millennium Dawn, Set capital on the USA's own capital (1182) copied MD's
// whole 49 KB `USA - USA.txt` into the add-on, byte for byte: a mod's history/countries file replaces the same-named one beneath it
// wholesale, so from then on that copy hid every update MD makes to the USA's history. On a mod over the base game it copied
// `GER - Germany.txt` in and dropped the comment on its capital line (`capital = 64 # Berlin/Brandeburg` became `capital = 64`), and on a
// mod that already shipped the file it rewrote it, comment lost, a backup taken. The modder had asked for nothing to change.
//
// Now setCountryCapital answers { changed: false, unchanged: true } and writes nothing — no file, no folder, no backup — when the start's
// undated capital line already names the state and no start set_capital needs pointing at it; and the page's 🏛 Set capital says the
// state already is the capital and queues nothing.
//   1. a hand-made base game and dependency: the base game's file, a dependency's, the mod's own copy — nothing changes on disk;
//   2. controls: another state is written as before (copied in, the stale comment dropped); a start set_capital naming another state is
//      still pointed, and the capital line it leaves keeps its comment;
//   3. the page: the click on the capital queues nothing; on another state, or with a start set_capital elsewhere, it queues as before;
//   4. the real files, read-only, when installed: the base game's GER, Millennium Dawn's USA and Road to 56's GER, each set to the capital
//      its own file names (read off the file, never typed), write nothing into a fresh mod.
// Binds no port. Run: node run-tests.js test-a-capital-already-there-writes-nothing
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), vm = require("vm");
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-capital-already-there-"));
process.env.NOVA_APP_DATA_DIR = path.join(ROOT, "appdata"); process.env.APPDATA = process.env.NOVA_APP_DATA_DIR; process.env.XDG_CONFIG_HOME = process.env.NOVA_APP_DATA_DIR;
process.env.NOVA_HOME_DIR = path.join(ROOT, "home");
fs.mkdirSync(process.env.NOVA_APP_DATA_DIR, { recursive: true }); fs.mkdirSync(process.env.NOVA_HOME_DIR, { recursive: true });
const md = require("./map-data.js");
const { lift } = require("./testlib-map-page.js");

let pass = 0;
const fails = [];
const ok = (n, c, x) => {
  if (c) { console.log("  ok  " + n); pass++; return; }
  fails.push(n); console.log("  FAIL " + n + (x !== undefined ? "\n       -> " + JSON.stringify(x).slice(0, 600) : ""));
};
const mk = (root, rel, body) => { const p = path.join(root, ...rel.split("/")); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body); };
// every file under a folder, with its bytes: what "nothing was written" is measured against
const tree = (dir) => {
  const out = new Map();
  const walk = (d) => { let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; } for (const e of es) { const p = path.join(d, e.name); if (e.isDirectory()) { out.set(path.relative(dir, p) + "/", ""); walk(p); } else out.set(path.relative(dir, p), fs.readFileSync(p).toString("base64")); } };
  walk(dir);
  return out;
};
const same = (a, b) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);
const APPDATA = process.env.NOVA_APP_DATA_DIR;
const state = (id, owner) => `state = {\n\tid = ${id}\n\tname = "S${id}"\n\tmanpower = 1000\n\tstate_category = town\n\tprovinces = { ${id} }\n\thistory = { owner = ${owner} }\n}\n`;

const GAME = path.join(ROOT, "game"), DEP = path.join(ROOT, "dep");
mk(GAME, "map/definition.csv", "0;0;0;0;land;false;unknown;0\n64;10;0;0;land;false;plains;1\n65;20;0;0;land;false;plains;1\n1182;30;0;0;land;false;plains;1\n1183;40;0;0;land;false;plains;1\n");
for (const [id, o] of [[64, "GER"], [65, "GER"], [1182, "USA"], [1183, "USA"]]) mk(GAME, `history/states/${id}-S${id}.txt`, state(id, o));
const GER_TEXT = "\uFEFFcapital = 64 # Berlin/Brandeburg\nset_research_slots = 3\n";
mk(GAME, "history/countries/GER - Germany.txt", GER_TEXT);
mk(DEP, "descriptor.mod", 'name="dep"\n');
const USA_TEXT = "capital = 1182\nset_research_slots = 4\n";
mk(DEP, "history/countries/USA - USA.txt", USA_TEXT);
const newMod = (name) => { const m = path.join(ROOT, name); mk(m, "descriptor.mod", `name="${name}"\n`); return m; };

try {
  console.log("=== 1. the capital the start already names: nothing is written ===");
  {
    const MOD = newMod("mod1");
    const before = tree(MOD), backups = tree(APPDATA);
    const r = md.setCountryCapital({ modRoot: MOD, gameRoot: GAME, dependencyRoots: [DEP], tag: "GER", stateId: 64 });
    ok("the base game's GER on its own capital answers unchanged, and nothing changed", r && r.changed === false && r.unchanged === true && r.file === "GER - Germany.txt" && !r.error && !r.materialisedFrom, r);
    ok("…the mod is byte-identical: no copy of the country's history, not even a history/countries folder", same(before, tree(MOD)), [...tree(MOD).keys()]);
    const d = md.setCountryCapital({ modRoot: MOD, gameRoot: GAME, dependencyRoots: [DEP], tag: "USA", stateId: 1182 });
    ok("a dependency's USA on its own capital answers unchanged too", d && d.changed === false && d.unchanged === true && d.file === "USA - USA.txt", d);
    ok("…and the add-on is still byte-identical", same(before, tree(MOD)), [...tree(MOD).keys()]);
    ok("…and no backup was taken: Nova's app data is as it was", same(backups, tree(APPDATA)), [...tree(APPDATA).keys()].filter((k) => !backups.has(k)));
  }
  {
    const MOD = newMod("mod2");
    mk(MOD, "history/countries/GER - Germany.txt", GER_TEXT);   // the mod ships the file itself
    const before = tree(MOD), backups = tree(APPDATA);
    const r = md.setCountryCapital({ modRoot: MOD, gameRoot: GAME, dependencyRoots: [DEP], tag: "GER", stateId: 64 });
    ok("the mod's own GER file on its own capital answers unchanged", r && r.changed === false && r.unchanged === true, r);
    ok("…the file is as written, its comment on the capital line with it, and nothing else in the mod moved", same(before, tree(MOD))
      && fs.readFileSync(path.join(MOD, "history", "countries", "GER - Germany.txt"), "utf8") === GER_TEXT);
    ok("…and no backup was taken", same(backups, tree(APPDATA)), [...tree(APPDATA).keys()].filter((k) => !backups.has(k)));
  }

  console.log("=== 2. controls: what changes something still writes ===");
  {
    const MOD = newMod("mod3");
    const r = md.setCountryCapital({ modRoot: MOD, gameRoot: GAME, dependencyRoots: [DEP], tag: "GER", stateId: 65 });
    const text = fs.readFileSync(path.join(MOD, "history", "countries", "GER - Germany.txt"), "utf8");
    ok("THE CONTROL: another state is written as before — copied in from the base game, and the answer says so", r && r.changed === true && !r.unchanged && r.materialisedFrom && r.materialisedFrom.layer === "base game", r);
    ok("…its line names the new state, and the comment that named Berlin goes with the old id", text === "\uFEFFcapital = 65\nset_research_slots = 3\n", text);
    const back = md.setCountryCapital({ modRoot: MOD, gameRoot: GAME, dependencyRoots: [DEP], tag: "GER", stateId: 65 });
    ok("…and clicked again on the capital it now has, the mod's own copy is left alone", back && back.changed === false && back.unchanged === true
      && fs.readFileSync(path.join(MOD, "history", "countries", "GER - Germany.txt"), "utf8") === text, back);
  }
  {
    const MOD = newMod("mod4");
    const withSet = "capital = 64 # Berlin/Brandeburg\nset_capital = { state = 65 }\nset_research_slots = 3\n";
    mk(MOD, "history/countries/GER - Germany.txt", withSet);
    const r = md.setCountryCapital({ modRoot: MOD, gameRoot: GAME, dependencyRoots: [DEP], tag: "GER", stateId: 64 });
    const text = fs.readFileSync(path.join(MOD, "history", "countries", "GER - Germany.txt"), "utf8");
    ok("THE CONTROL: the line names the state but a start set_capital names another, so that one is pointed here and written", r && r.changed === true && r.setCapitalPointed && r.setCapitalPointed.from.includes(65), r);
    ok("…and the capital line it did not need to change keeps its comment", text === "capital = 64 # Berlin/Brandeburg\nset_capital = { state = 64 }\nset_research_slots = 3\n", text);
  }

  console.log("=== 3. the page: 🏛 Set capital on the capital queues nothing ===");
  {
    const SRC = lift("function setCapitalAt(");
    const run = (capitals, capitalSets, pixel) => {
      const queued = [], said = [], undo = [];
      const sb = {
        model: { provinceToState: { 64: 64, 65: 65 }, capitals: Object.assign({}, capitals), capitalSets, startDate: "1936.1.1.12" },
        colorToProvince: new Map([[1, 64], [2, 65]]), stateById: new Map([[64, { id: 64, owner: "GER", name: "Brandenburg" }], [65, { id: 65, owner: "GER", name: "Saxony" }]]),
        provinceToOwner: { 64: "GER", 65: "GER" }, imgPixelAt: () => pixel, setStatus: (t) => said.push(t), pushUndo: (l) => undo.push(l),
        queueWrite: (url, body) => queued.push({ url, body }), setMapDirty() {}, showInfo() {}, draw() {}, selected: null,
      };
      vm.createContext(sb);
      vm.runInContext(SRC + "\nglobalThis.__f = setCapitalAt;", sb);
      sb.__f(0, 0);
      return { queued, said, undo, capitals: sb.model.capitals };
    };
    const a = run({ GER: 64 }, {}, 1);
    ok("a click on the state that is GER's capital queues no write and takes no Undo step", a.queued.length === 0 && a.undo.length === 0, a);
    ok("…and says it already is the capital", /Brandenburg is already GER's capital: nothing to change/.test(a.said.join("\n")), a.said);
    const b = run({ GER: 64 }, {}, 2);
    ok("THE CONTROL: a click on another of GER's states queues the write, as before", b.queued.length === 1 && b.queued[0].url === "/api/map/set-capital" && b.queued[0].body.stateId === 65 && b.capitals.GER === 65, b);
    const c = run({ GER: 64 }, { GER: { sets: [{ id: 65, date: null, when: [] }] } }, 1);
    ok("THE CONTROL: on the capital, with a start set_capital of GER's naming another state, the write is queued — it points that one here", c.queued.length === 1 && c.queued[0].body.stateId === 64, c);
    const d = run({ GER: 64 }, { GER: { sets: [{ id: 65, date: "1939.1.1", when: [] }] } }, 1);
    ok("…but a set_capital in a later bookmark's block is not the start's, and the click on the capital queues nothing", d.queued.length === 0, d);
    const e = run({ GER: 64 }, { GER: { sets: [{ id: 65, date: "1936.1.1.13", when: [] }] } }, 1);
    ok("…and one on the start's own day at a later hour IS the start's, as the server judges it (the day, not the hour): queued", e.queued.length === 1 && e.queued[0].body.stateId === 64, e);
    const srvDay = /function setCapitalAtStart\(date, startDate\) \{[\s\S]*?for \(let i = 0; i < (\d); i\+\+\)/.exec(require("fs").readFileSync(require("path").join(__dirname, "map-data.js"), "utf8"));
    ok("THE CONTROL: the server's setCapitalAtStart still compares the day only (3 parts), which is what the page mirrors", !!srvDay && srvDay[1] === "3", srvDay && srvDay[0].slice(-60));
  }

  console.log("=== 4. the real files, read-only: each country set to the capital its own file names writes nothing ===");
  {
    const STEAM_GAME = "D:/SteamLibrary/steamapps/common/Hearts of Iron IV";
    const WS = "D:/SteamLibrary/steamapps/workshop/content/394360";
    const cases = [
      { name: "the base game's GER", gameRoot: STEAM_GAME, deps: [], tag: "GER", from: STEAM_GAME },
      { name: "Millennium Dawn's USA", gameRoot: STEAM_GAME, deps: [path.join(WS, "2777392649")], tag: "USA", from: path.join(WS, "2777392649") },
      { name: "Road to 56's GER", gameRoot: STEAM_GAME, deps: [path.join(WS, "820260968")], tag: "GER", from: path.join(WS, "820260968") },
    ];
    let ran = 0;
    for (const k of cases) {
      const dir = path.join(k.from, "history", "countries");
      const file = fs.existsSync(dir) ? fs.readdirSync(dir).find((f) => new RegExp(`^${k.tag}\\b`, "i").test(f)) : null;
      if (!file || !fs.existsSync(path.join(STEAM_GAME, "map", "definition.csv"))) { console.log(`  SKIP ${k.name}: not installed`); continue; }
      // the capital the file's own undated line names, read the way the writer reads it: comments out, every { … } blanked
      let undated = fs.readFileSync(path.join(dir, file), "utf8").replace(/#[^\n\r]*/g, "");
      for (let i = 0; i < 12; i++) { const next = undated.replace(/\{[^{}]*\}/g, (m) => m.replace(/[^\n]/g, " ")); if (next === undated) break; undated = next; }
      const line = /(?:^|[^A-Za-z0-9_])capital[ \t]*=[ \t]*(\d+)/.exec(undated);
      if (!line) { console.log(`  SKIP ${k.name}: its file names no undated capital`); continue; }
      const MOD = newMod("real-" + ran);
      const before = tree(MOD), backups = tree(APPDATA);
      const r = md.setCountryCapital({ modRoot: MOD, gameRoot: k.gameRoot, dependencyRoots: k.deps, tag: k.tag, stateId: parseInt(line[1], 10) });
      ok(`${k.name}, set to ${line[1]}, its own capital: unchanged, the mod byte-identical, no backup`, r && r.unchanged === true && same(before, tree(MOD)) && same(backups, tree(APPDATA)), r);
      ran++;
    }
    console.log(`  (${ran} of ${cases.length} real files measured)`);
  }
} finally {
  try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) { /* this test's own temp fixture */ }
}
console.log(`\ntest-a-capital-already-there-writes-nothing: ${pass} passed, ${fails.length} failed${fails.length ? ":\n  - " + fails.join("\n  - ") : ""}`);
process.exit(fails.length ? 1 : 0);
