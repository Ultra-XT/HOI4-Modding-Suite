// ⛔ #a-research-save-that-changed-nothing-writes-nothing — …ON THE REAL FILES: THE BASE GAME, MILLENNIUM DAWN, RISE OF NATIONS.
//
// test-a-research-save-that-changed-nothing-writes-nothing.js holds each shape on a made-up mod. This one asks the same of the
// installed corpus, where those shapes were found: copies of the base game's technologies and equipment, one with Germany as
// the country viewed; a Millennium Dawn add-on that owns only MD's infantry.txt; a copy of MD's technologies and equipment;
// and a copy of Rise of Nations'. Every mod is a COPY in this test's mkdtemp sandbox — the game folder and the Workshop are
// only read — and the page is the real research.html, on this test's own server, sending its own requests.
//
// What a save that changed nothing did to these files before:
//   • fighter1 — x_plane_airframes.txt lost fighter_equipment_1's air_attack, and fighter_equipment_0 (its parent's weapon,
//     in the same batch) was rebuilt, its two naval_strike lines folded into one. With Germany viewed, the mod also gained
//     `fighter1:0 "Messerschmitt Bf 109"` — Germany's name for the weapon, now every country's name for the tech;
//   • iw_small_airframe and basic_small_airframe — seven of the eight airframes they unlock were dropped from
//     enable_equipments, and the CAS, naval-bomber and suicide tiers the engine GENERATES were appended as thin blocks;
//   • rocket_engines — `rocket_interceptor_equipment_1:0 "Rocket Engines"`, the tech's name over the weapon's;
//   • AST_war_carriers_tech — in no folder, it was given `air_doctrine_folder`, the select's first;
//   • concentrated_industry — `concentrated_industry_desc:0 "Focusing our industrial production…"`, the base game's text
//     without the two line breaks it ends with, which the page's description box trims;
//   • Millennium Dawn — gen_5_medium's `x = @row2` (-6.5) became `x = -6`; SAM's archetype-less equipment was given
//     `archetype = infantry_equipment`; the add-on forked MD_infantry_equipment.txt to rewrite one weapon in it;
//   • Rise of Nations — improved_bomber's early_tac_bomber_equipment_2 lost `air_attack = 4`, gained `year = 1918`, and its
//     switched-off `# build_cost_ic = 36` came back as a live cost.
// And one box edited must change that box's line only: fighter1's cost, gen_5_medium's cost, and the bomber's reliability,
// which it does not declare, so that edit adds the one line — as a cost typed for gwtank_chassis' light_tank_chassis_0 does,
// whose soft, hard and air attack the catalogue reads out of its module multiplier. And MD's one-line `GNSS1 = { archetype =
// Missile }` edited in three saves one after another: a typed box goes onto that line, and the third save dropped the second's
// reliability, because the catalogue saw only the first statement of a line as the block's own.
//
// The technology blocks the save rewrites are a LATER item (#research-save-rebuilds-tech-blocks): their layout may change, and
// what differs is printed, but every statement in them must still be there, and everything outside them is held
// byte-identical, as is every other file. On Millennium Dawn, which replaces common/technologies, the rewrite also gives
// early_fighter paths to the base game's fighter1, CAS1 and naval_bomber1, which MD does not load: printed, not failed
// (#research-save-paths-ignore-replace-path, LATER as well).
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const GAME_REAL = "D:/SteamLibrary/steamapps/common/Hearts of Iron IV";
const WS_REAL = "D:/SteamLibrary/steamapps/workshop/content/394360";
const MD_REAL = path.join(WS_REAL, "2777392649");
const RON_REAL = path.join(WS_REAL, "2026448968");
const haveGame = fs.existsSync(path.join(GAME_REAL, "common", "technologies", "air_techs.txt"));
const haveMd = fs.existsSync(path.join(MD_REAL, "common", "technologies", "BBA_aircraft.txt"));
const haveRon = fs.existsSync(path.join(RON_REAL, "common", "technologies", "air_techs.txt"));
if (!haveGame) {
  console.log("SKIPPED — the base game is not installed here, so there is no corpus to save");
  process.exit(0);
}

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-research-noedit-corpus-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), USER = path.join(SBX, "hoi4-user");
for (const d of [APP, MODS, USER, path.join(SBX, "home"), path.join(SBX, "Documents")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: USER, NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"),
  HOI4_MODS_ROOT: MODS, HOI4_WORKSHOP_ROOT: WS_REAL, HOI4_ROOT: GAME_REAL, GEMINI_API_KEY: "",
});
const { createApp } = require("./server.js");
const L = require("./testlib-research-save.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700)));
  // the detail is printed again at the end, because a runner shows only the tail of a failing file's output
  if (!ok) fails.push(label + (detail === undefined ? "" : "   " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
};
const C = L.makeChecks(rec);

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name), b = path.join(to, e.name);
    if (e.isDirectory()) copyDir(a, b);
    else if (e.isFile()) fs.writeFileSync(b, fs.readFileSync(a));
  }
}
function makeMod(name, { from, subs = [], files = [], dependency = "" }) {
  const dir = path.join(MODS, name);
  const deps = dependency ? `dependencies={\n\t"${dependency}"\n}\n` : "";
  const desc = `version="1.0"\nname="${name}"\nsupported_version="1.*"\n${deps}`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "descriptor.mod"), desc);
  fs.writeFileSync(path.join(MODS, name + ".mod"), desc + `path="${dir.split(path.sep).join("/")}"\n`);
  for (const s of subs) copyDir(path.join(from, ...s.split("/")), path.join(dir, ...s.split("/")));
  for (const f of files) {
    const to = path.join(dir, ...f.split("/"));
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, fs.readFileSync(path.join(from, ...f.split("/"))));
  }
  return dir;
}
const nameOf = (dir) => ((/^\s*name\s*=\s*"([^"]+)"/m.exec(fs.readFileSync(path.join(dir, "descriptor.mod"), "utf8")) || [])[1] || "");
const MD_NAME = haveMd ? nameOf(MD_REAL) : "";
const RON_NAME = haveRon ? nameOf(RON_REAL) : "";

(async () => {
  let server = null, browser = null;
  try {
    let chromium = null;
    try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
    if (!chromium) { rec("playwright is here to drive the page (without it nothing below ran — that is not a pass)", false); process.exitCode = 1; return; }
    server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
    const BASEURL = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch();

    const mods = {
      van: makeMod("noedit_van", { from: GAME_REAL, subs: ["common/technologies", "common/units"] }),
      vanger: makeMod("noedit_van_ger", { from: GAME_REAL, subs: ["common/technologies", "common/units"], files: ["history/countries/GER - Germany.txt"] }),
    };
    if (haveMd && MD_NAME) {
      mods.mdadd = makeMod("noedit_md_addon", { from: MD_REAL, files: ["common/technologies/infantry.txt"], dependency: MD_NAME });
      mods.mdcopy = makeMod("noedit_md_copy", { from: MD_REAL, subs: ["common/technologies", "common/units"], dependency: MD_NAME });
    } else {
      console.log("SKIPPED — Millennium Dawn is not installed here: its three cases did not run");
    }
    if (haveRon && RON_NAME) {
      mods.roncopy = makeMod("noedit_ron_copy", { from: RON_REAL, subs: ["common/technologies", "common/units"], dependency: RON_NAME });
    } else {
      console.log("SKIPPED — Rise of Nations is not installed here: its two cases did not run");
    }
    const pristine = {};
    for (const [k, dir] of Object.entries(mods)) pristine[k] = L.snapshot(dir);

    // Each case starts from the pristine copy: whatever the last save wrote is taken back first — except where saves follow one
    // another on purpose (runOn).
    const run = async (label, mod, techId, opts = {}) => {
      L.restore(mods[mod], pristine[mod], SBX);
      return runOn(label, mod, techId, opts);
    };
    const runOn = async (label, mod, techId, opts = {}) => {
      const before = L.snapshot(mods[mod]);
      const r = await L.saveOnce(browser, BASEURL, mods[mod], techId, opts);
      const after = L.snapshot(mods[mod]);
      const d = L.diffSnap(before, after);
      rec(`${label}: the save answered ok`, r.status === 200 && r.body && r.body.ok !== false, { status: r.status, body: r.body });
      rec(`${label}: the page raised no error and no dialog`, r.errors.length === 0, r.errors);
      return { before, after, d, r };
    };
    const noEdit = async (label, mod, techId, fileName, want, opts = {}) => {
      const out = await run(label, mod, techId, opts);
      C.onlyLater(label, out);
      C.holdTechFile(label, out, fileName, want);
      return out;
    };
    // One box typed into (the cost, +1 over what the page showed): one line of one equipment file changes, the number in it.
    const costEdit = async (label, mod, techId) => {
      L.restore(mods[mod], pristine[mod], SBX);
      const peek = await L.saveOnce(browser, BASEURL, mods[mod], techId, { noSave: true });
      const was = String(peek.shown.equipCost || "").trim();
      if (!/^[0-9]+(\.[0-9]+)?$/.test(was)) { rec(`${label}: the page shows a cost to edit`, false, peek.shown); return; }
      const now = String(Number(was) + 1);
      const out = await run(label, mod, techId, { edits: [{ id: "equipCost", value: now }] });
      const isLater = C.later(out.r.request);
      const touched = [...out.d.changed, ...out.d.added, ...out.d.removed].filter((rel) => !isLater(rel));
      rec(`${label}: one equipment file changed, and nothing else`, touched.length === 1 && out.d.changed.includes(touched[0])
        && /^common\/units\/equipment\//.test(touched[0]), touched);
      if (touched.length !== 1 || !out.before[touched[0]]) return;
      const cost = (n) => (line) => new RegExp(`^\\s*build_cost_ic\\s*=\\s*${n.replace(".", "\\.")}(\\s|#|$)`).test(line.replace(/\r$/, ""));
      C.oneLineChanged(label, out, touched[0], cost(was), cost(now), `build_cost_ic ${was} -> ${now}`);
    };
    // One box typed into where the equipment declares nothing: one line of one equipment file is ADDED, and nothing else moves.
    const boxAdded = async (label, mod, techId, boxId, value, rel, wantLine) => {
      const out = await run(label, mod, techId, { edits: [{ id: boxId, value }] });
      const isLater = C.later(out.r.request);
      const touched = [...out.d.changed, ...out.d.added, ...out.d.removed].filter((f) => !isLater(f));
      rec(`${label}: ${rel} changed, and nothing else`, touched.length === 1 && touched[0] === rel && out.d.changed.includes(rel), touched);
      if (!out.before[rel] || !out.after[rel]) return out;
      const B = out.before[rel].toString("utf8").split("\n"), A = out.after[rel].toString("utf8").split("\n");
      let i = 0;
      while (i < B.length && B[i] === A[i]) i++;
      const added = A[i] === undefined ? "" : A[i].replace(/\r$/, "");
      rec(`${label}: ${rel} gained exactly one line, ${JSON.stringify(wantLine)}, and every other line is where it was`,
        A.length === B.length + 1 && added.trim() === wantLine && B.slice(i).join("\n") === A.slice(i + 1).join("\n"),
        { at: i, added, lines: [B.length, A.length] });
      return out;
    };

    await noEdit("fighter1", "van", "fighter1", "air_techs.txt", { fighter1: {} });
    await noEdit("iw_small_airframe", "van", "iw_small_airframe", "bba_air_techs.txt", { iw_small_airframe: {} });
    await noEdit("basic_small_airframe", "van", "basic_small_airframe", "bba_air_techs.txt", { basic_small_airframe: {} });
    await noEdit("rocket_engines", "van", "rocket_engines", "electronic_mechanical_engineering.txt", { rocket_engines: {} });
    await noEdit("infantry_weapons1", "van", "infantry_weapons1", "infantry.txt", { infantry_weapons1: {} });
    // The base game's light_tank_chassis_0 keeps its soft, hard and air attack inside `module_add_stats_multiplier = { … }`,
    // and the catalogue reads those three as the chassis' own. Sent back untouched they are still the catalogue's, so nothing
    // may be written — written, they came back as three new top-level stats, -0.05 each, on every chassis this tech unlocks.
    await noEdit("gwtank_chassis", "van", "gwtank_chassis", "NSB_armor.txt", { gwtank_chassis: {} });
    // …and a cost typed for that chassis, which declares none of its own (it inherits its archetype's 2): that one line is
    // added, and not the three stats the multiplier holds as well (#an-unedited-nested-stat-is-not-the-equipments-own).
    await boxAdded("gwtank_chassis cost typed", "van", "gwtank_chassis", "equipCost", "5", "common/units/equipment/tank_chassis.txt", "build_cost_ic = 5");
    // concentrated_industry's description ends with two line breaks, which the page's box drops: sent back so, it is not an
    // edit (#research-save-trims-what-it-shows). It also writes `XOR = {`, which the rewrite spells `xor` (LATER, the same key).
    await noEdit("concentrated_industry", "van", "concentrated_industry", "industry.txt", { concentrated_industry: {} });
    const ast = await noEdit("AST_war_carriers_tech", "van", "AST_war_carriers_tech", "support.txt", { AST_war_carriers_tech: {} });
    rec("AST_war_carriers_tech: the page said it is in no folder", ast.r.shown.folder === "", ast.r.shown.folder);
    await costEdit("fighter1 cost edited", "van", "fighter1");
    const ger = await noEdit("fighter1 viewed as Germany", "vanger", "fighter1", "air_techs.txt", { fighter1: {} }, { country: "GER" });
    rec("fighter1 viewed as Germany: the page did view Germany", ger.r.request && ger.r.request.countryTag === "GER", ger.r.request && ger.r.request.countryTag);
    if (mods.mdadd) {
      await noEdit("MD add-on infantry_weapons_3", "mdadd", "infantry_weapons_3", "infantry.txt", { infantry_weapons_3: {} });
      const gen5 = await noEdit("MD gen_5_medium", "mdcopy", "gen_5_medium", "BBA_aircraft.txt", { gen_5_medium: { position: "x = @row2" } });
      rec("MD gen_5_medium: the page showed the half column as -6.5", gen5.r.shown.techX === "-6.5", gen5.r.shown.techX);
      await noEdit("MD SAM", "mdcopy", "SAM", "missile_defense.txt", { SAM: {} });
      // early_fighter leads to MD's own fighters; the save adds paths to the base game's, which MD does not load (LATER, printed).
      await noEdit("MD early_fighter", "mdcopy", "early_fighter", "fixed_wing.txt", { early_fighter: { position: "x = @row3" } });
      await costEdit("MD gen_5_medium cost edited", "mdcopy", "gen_5_medium");
      // GNSS1 unlocks `GNSS1 = { archetype = Missile }`, one of the 58 one-line blocks MD's techs unlock first. Three boxes typed
      // in three saves one after another: each goes onto that line, and each save keeps what the saves before it wrote — the
      // third dropped the second's reliability (#a-stat-that-shares-its-line-is-the-equipments-own).
      {
        const rel = "common/units/equipment/MD_missiles.txt";
        L.restore(mods.mdcopy, pristine.mdcopy, SBX);
        const isSat = (l) => /^\tGNSS1 = \{.*\}\r?$/.test(l);
        let want = ["archetype = Missile"];
        const steps = [["equipCost", "100", "build_cost_ic = 100"], ["equipReliability", "0.9", "reliability = 0.9"],
          ["equipSoftAttack", "5", "soft_attack = 5"]];
        for (const [i, [box, value, said]] of steps.entries()) {
          const label = `MD GNSS1 save ${i + 1} (${box} ${value})`;
          const out = await runOn(label, "mdcopy", "GNSS1", { edits: [{ id: box, value }] });
          want = [...want.filter((s) => s.split(" ")[0] !== said.split(" ")[0]), said];
          C.oneLineChanged(label, out, rel, isSat, isSat, "the GNSS1 line");
          const a = out.after[rel] ? out.after[rel].toString("utf8") : "";
          const r = L.blockRange(a, "GNSS1");
          const says = r ? L.statementsOf(a.slice(r.start, r.end)) : [];
          rec(`${label}: GNSS1 says ${want.join(", ")}, and nothing else`, JSON.stringify([...says].sort()) === JSON.stringify([...want].sort()),
            a.split("\n").find((l) => l.startsWith("\tGNSS1 =")));
          const isLater = C.later(out.r.request);
          const other = [...out.d.changed, ...out.d.added, ...out.d.removed].filter((f) => !isLater(f) && f !== rel);
          rec(`${label}: no other file but the tech's own was written`, other.length === 0, other);
        }
      }
    }
    if (mods.roncopy) {
      // Rise of Nations switched early_tac_bomber_equipment_2's cost off (`# build_cost_ic = 36`), and the bomber declares
      // no year and no reliability. Nothing edited: nothing written, and the page shows no cost. One box typed into — the
      // reliability, which the block does not declare — adds that one line, and the switched-off cost stays switched off.
      const ib = await noEdit("RoN improved_bomber", "roncopy", "improved_bomber", "air_techs.txt", { improved_bomber: {} });
      rec("RoN improved_bomber: a cost that is commented out is shown as no cost, not as 36", ib.r.shown.equipCost === "", ib.r.shown);
      const rel = "common/units/equipment/x_plane_airframes.txt";
      const ed = await boxAdded("RoN improved_bomber reliability typed", "roncopy", "improved_bomber", "equipReliability", "0.8", rel, "reliability = 0.8");
      const t = ed.after[rel] ? ed.after[rel].toString("utf8") : "";
      const r = L.blockRange(t, "early_tac_bomber_equipment_2");
      const block = r ? t.slice(r.start, r.end) : "";
      rec("RoN improved_bomber reliability typed: the bomber still has no live build_cost_ic, and keeps `# build_cost_ic = 36`",
        !!block && !/build_cost_ic/.test(L.maskPdx(block)) && block.includes("# build_cost_ic = 36"), block.slice(-400));
    }
  } catch (e) {
    rec("the run finished", false, String(e && e.stack || e));
  } finally {
    try { if (browser) await browser.close(); } catch (_) {}
    try { if (server) { server.closeAllConnections(); server.close(); } } catch (_) {}
    try { fs.rmSync(SBX, { recursive: true, force: true }); } catch (_) {}
    if (fails.length) { fails.forEach((f) => console.log("   FAILED: " + f)); process.exitCode = 1; }
    const want = 40 + (haveMd ? 20 : 0) + (haveRon ? 10 : 0);
    if (checks < want) { console.log(`   only ${checks} checks ran, expected at least ${want}`); process.exitCode = 1; }
    console.log(`test-a-research-save-that-changed-nothing-writes-nothing-corpus: ${checks - fails.length}/${checks} passed`);
  }
})();
