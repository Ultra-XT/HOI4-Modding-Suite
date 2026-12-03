// #a-type-change-to-water-is-judged-by-the-row-that-loads — POST /api/map/set-province-terrain DECIDES WHETHER A CHANGE TO WATER IS A
// LAND→WATER CHANGE BY THE definition.csv ROW THAT LOADS: THE MOD'S OWN, ELSE THE LAYER BELOW'S (THE LAST-DECLARED DEPENDENCY FIRST,
// NONE UNDER THE MOD'S OWN replace_path="map"), AS ITS WRITER setProvinceDefinition AND THE MODEL READ IT.
//
// THE DEFECT (RPM-F, the 1.0.8 triage). A land→water change is handed to flipProvinceToSea: its guard refuses an inland province (an
// isolated sea, which HOI4 loads and then divides by zero over), and its cleanups take the province out of its state, its land region
// and its buildings. Whether the province WAS land came from a hand-rolled read of [...dependencies, the base game] in DECLARED order,
// with no replace_path: the FIRST-declared dependency won, where the game, the model and the writer let the LAST-declared win. Measured
// at 8cb806bb: an add-on over Dep A (province 2 is sea, declared first) and Dep B (province 2 is land, declared last). The model said
// land; the route read sea, did not delegate, and wrote "2;200;0;0;sea;false;ocean;1" straight into the add-on's definition.csv, with
// province 2 still in its state. Under the mod's own replace_path="map" with no definition.csv of its own, it read the base game's
// hidden file. The route now reads the mod's own row, else the first one in mapData.layersBelow(…, "map"), the list setProvinceDefinition
// takes the row it rewrites from.
//
// HOW THIS HOLDS IT. 1: the two-dependency add-on is delegated, and province 2 leaves its state. 2: the controls: over Dep B alone it is
// delegated (land there) and over Dep A alone it is not (sea there), so the route reads a dependency's row at all. 3: under the mod's
// own line with no definition.csv of its own, the route opens no base game's definition.csv itself; the twin without the line does
// (the control that the hook sees the route's own read).
"use strict";

require("./testlib-own-app-data.js");   // before safe-write.js loads: this process keeps its app data to itself
const fs = require("fs");
const path = require("path");
const lib = require("./testlib-two-layer-map.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600)));
  if (!ok) fails.push(label);
};

const W = lib.makeWorld("type-to-water");   // HOI4_ROOT, HOI4_MODS_ROOT and NOVA_HOME_DIR in its own temp folder
for (const [k, sub] of [["HOI4_USER_DIR", "hoi4-user"], ["NOVA_DOCUMENTS_DIR", "Documents"], ["HOI4_WORKSHOP_ROOT", "workshop"]]) {
  process.env[k] = path.join(W.ROOT, sub);
  fs.mkdirSync(process.env[k], { recursive: true });
}
const { createApp } = require("./server.js");

const GAME_DEF = path.join(W.GAME, "map", "definition.csv");
// Dep A says province 2 is sea; Dep B ships the base game's rows, where it is coastal land beside sea 1.
W.mod("Dep A", { "map/definition.csv": lib.DEF({ 2: "2;200;0;0;sea;false;ocean;0" }) });
W.mod("Dep B", { "map/definition.csv": lib.DEF() });
// Each add-on ships state 2 (provinces 2 and 5), so where province 2 is listed can be read off the add-on's own file.
const STATE2 = { "history/states/2-B.txt": lib.st(2, "2 5") };
const addOn = (name, deps) => W.mod(name, STATE2, deps);
// The body the Map page's inspector queues for a Type change (public/map.js saveProvinceTerrain), which flushMapSaves posts with modPath.
const toSea = { provinceId: 2, terrain: "ocean", type: "sea", coastal: false };
const provincesOfState2 = (mod) => { try { const m = /provinces\s*=\s*\{([^}]*)\}/.exec(fs.readFileSync(path.join(mod, "history", "states", "2-B.txt"), "utf8")); return m ? m[1].trim().split(/\s+/).map(Number) : null; } catch (_) { return null; } };
const typeInModel = async (mod) => { const m = await fetch(`${S.base}/api/map/model?modPath=${encodeURIComponent(mod)}`).then((r) => r.json()); const p = ((m && m.provinces) || []).find((q) => q.id === 2); return p ? p.type : null; };
const answer = (r) => ({ status: r.status, ok: r.body && r.body.ok, delegatedTo: r.body && r.body.delegatedTo, error: r.body && r.body.error, line: r.body && r.body.line });

/** Every read of the base game's definition.csv that `fn` makes whose nearest caller outside this file is server.js: the route's own. */
async function routeReadsOfTheBaseDefinition(fn) {
  const seen = [];
  const me = path.basename(__filename);
  const note = (p) => {
    if (typeof p !== "string") return;
    let hit = false; try { hit = path.resolve(p).toLowerCase() === path.resolve(GAME_DEF).toLowerCase(); } catch (_) { hit = false; }
    if (!hit) return;
    const caller = String(new Error().stack).split("\n").slice(1).map((l) => l.trim()).find((l) => !l.includes(me)) || "";
    if (/[\\/]server\.js:\d+/.test(caller)) seen.push(caller);
  };
  const orig = { readFileSync: fs.readFileSync, openSync: fs.openSync, createReadStream: fs.createReadStream };
  fs.readFileSync = function (p, ...a) { note(p); return orig.readFileSync.call(this, p, ...a); };
  fs.openSync = function (p, ...a) { note(p); return orig.openSync.call(this, p, ...a); };
  fs.createReadStream = function (p, ...a) { note(p); return orig.createReadStream.call(this, p, ...a); };
  try { return { value: await fn(), reads: seen }; }
  finally { Object.assign(fs, orig); }
}

let S = null;
(async () => {
  try {
    S = await lib.startServer(createApp);

    console.log("=== 1. an add-on over Dep A (province 2 is sea, declared first) and Dep B (province 2 is land, declared last) ===");
    {
      const mod = addOn("Over A then B", ["Dep A", "Dep B"]);
      rec("the fixture: the model says province 2 is land there, as the last-declared dependency says", (await typeInModel(mod)) === "land", await typeInModel(mod));
      const r = await S.post("/api/map/set-province-terrain", toSea, mod);
      rec("⭐⭐⭐ the change to sea is handed to the guarded flip, as land→water", r.status === 200 && r.body && r.body.ok === true && r.body.delegatedTo === "flip-province-sea", answer(r));
      rec("⭐⭐⭐ …so province 2 left its state, which keeps province 5", JSON.stringify(provincesOfState2(mod)) === "[5]", provincesOfState2(mod));
    }

    console.log("\n=== 2. THE CONTROLS: one dependency each ===");
    {
      const overB = addOn("Over B", ["Dep B"]);
      const rb = await S.post("/api/map/set-province-terrain", toSea, overB);
      rec("over Dep B alone, where province 2 is land: delegated, and it left its state", rb.status === 200 && rb.body && rb.body.delegatedTo === "flip-province-sea" && JSON.stringify(provincesOfState2(overB)) === "[5]",
        { ...answer(rb), state2: provincesOfState2(overB) });
      const overA = addOn("Over A", ["Dep A"]);
      rec("the fixture: over Dep A alone the model says province 2 is sea", (await typeInModel(overA)) === "sea", await typeInModel(overA));
      const ra = await S.post("/api/map/set-province-terrain", toSea, overA);
      rec("⭐⭐ over Dep A alone, where province 2 is already sea, it is not handed to the flip (the route reads a dependency's row)", !(ra.body && ra.body.delegatedTo), answer(ra));
    }

    console.log("\n=== 3. a mod whose own replace_path=\"map\" hides the base game's definition.csv, and which ships none ===");
    {
      const descriptor = (name, lines) => `name="${name}"\nsupported_version="1.*"\n${lines.map((l) => `replace_path="${l}"\n`).join("")}`;
      const files = { "map/provinces.bmp": lib.bmp24(256, 256, (x, y) => lib.COL[lib.provAt(x, y)]), "history/states/1-All.txt": lib.st(1, "2 3 4 5") };
      const withLine = W.mod("No definition (replaces map)", { "descriptor.mod": descriptor("No definition (replaces map)", ["map", "history/states"]), ...files });
      const without = W.mod("No definition (keeps map)", { "descriptor.mod": descriptor("No definition (keeps map)", ["history/states"]), ...files });
      const before = lib.tree(withLine);
      const { value: r, reads } = await routeReadsOfTheBaseDefinition(() => S.post("/api/map/set-province-terrain", toSea, withLine));
      rec("⭐⭐ WITH the line: the change is refused, for no definition.csv loads", r.status === 400 && /definition\.csv not found/.test(String((r.body && r.body.error) || "")), answer(r));
      rec("⭐⭐⭐ …and the route itself opened no base game's definition.csv to judge it by", reads.length === 0, reads);
      // judged by the hidden row it was land, and the flip took it out of its state and region while its own row write was refused
      rec("⭐⭐ …and nothing was written: no half-done flip", lib.written(before, lib.tree(withLine)).length === 0, lib.written(before, lib.tree(withLine)));
      const { value: r2, reads: reads2 } = await routeReadsOfTheBaseDefinition(() => S.post("/api/map/set-province-terrain", toSea, without));
      rec("THE CONTROL, WITHOUT the line: the route reads the base game's definition.csv, which loads, and hands the change to the flip",
        reads2.length > 0 && r2.status === 200 && r2.body && r2.body.delegatedTo === "flip-province-sea", { ...answer(r2), reads: reads2.length });
    }
  } catch (e) {
    rec("the run finished without throwing", false, e && (e.stack || e.message || String(e)));
  } finally {
    if (S) S.close();
    W.cleanup();
  }
  console.log(`\n=== a type change to water is judged by the row that loads: ${checks} checks, ${fails.length} failed ===`);
  for (const f of fails) console.log("   FAILED: " + f);
  process.exit(fails.length ? 1 : 0);
})();
