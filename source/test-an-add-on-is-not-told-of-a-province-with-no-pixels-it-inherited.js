// An add-on is not told of a province with no pixels that it inherited — while a province its own paint or its own rows leave
// without pixels is still reported, and still stops Save. #a-province-the-layer-below-left-without-pixels
//
// THE DEFECT (bug pass 3, map-regions-checks F1, on c10c4afc). province_no_pixels — in the curated FATAL set, so the Map editor's
// Save gate stops for it — was pushed for every definition.csv row whose colour provinces.bmp never paints, with no question of
// whose rows and whose bitmap those were. Its neighbours both ask: province_too_small is reported only when the mod ships
// provinces.bmp, less what the layer below already has; province_color_not_defined only when the mod ships either file.
// Novum Vexillum ships one such row, 13582 ("13582;142;187;162;lake;false;mountain;6", a stateless lake listed in its region
// 219-Central Asia; 0 pixels of that colour in its provinces.bmp, measured by both skeptics with their own BMP readers), and
// launches. A sub-mod of NV with NO map files of its own (a descriptor declaring dependencies={ "Novum Vexillum" } and nothing
// else) was told on Mod Health's card "Save stops for this map … Fix before launch", and every Save in the Map editor opened the
// type-"save" gate; Auto-fix writes nothing on an add-on, so it could never be cleared, and the hint said to repaint or delete
// the row — which on an add-on means copying NV's 34 MB provinces.bmp or its definition.csv in and overriding NV's map for good.
// An add-on holding NV's definition.csv verbatim (what one Terrain click leaves) got the same.
//
// WHAT COUNTS AS THE ADD-ON'S: the reading province_color_not_defined has. A mod that ships neither map/provinces.bmp nor
// map/definition.csv cannot have emptied a province. One that ships either is told the provinces with no pixels LESS the ones
// the layer below already has with no pixels (baseProvincesWithoutPixels: the rows of the definition.csv it would load without
// its own, whose colour the provinces.bmp it would load the same way never paints). The FATAL set is unchanged.
//
// The requests are the page's: GET /api/map/validate?modPath (modhealth-crashcheck.js and the Map editor's Save gate both send
// exactly that). The Save gate is the REAL mapCrashGate lifted out of public/map.js by testlib-two-layer-map.js's saveGate.
//
// THE BACK-OUT, run on this fix: without the gate and the subtraction, 9 checks fail — sections 2, 3 and 4 (the bare add-on, the
// verbatim definition.csv and the verbatim pair are each told 6, and Save stops), 5 and 6 (each told 6 beside its own), and 7's
// control. Without the subtraction alone, 6 fail: sections 3, 4, 5 and 6. Without the gate alone the answers stand — a map-less
// add-on's files ARE the layer below's, so the subtraction clears them too — and section 7 fails (2 reads): the gate is what keeps
// that add-on from decoding the layer below's provinces.bmp a second time.
//
// Measured on the real maps (scratchpad bp6/work-map-checks, f1-before.json / f1-after.json, the page's GET on a sandboxed
// server): an add-on over Novum Vexillum with no map files, one with NV's definition.csv verbatim, and one with both of NV's files
// verbatim went from province_no_pixels [13582] to nothing, and nothing else changed in their answers; one with NV's provinces.bmp
// with province 5999 painted over entirely by 5313 went from [5999, 13582] to [5999]. NV itself and a local copy of NV's map over
// the base game keep [13582]; Millennium Dawn, an add-on over it, one holding MD's definition.csv and a mod holding the base
// game's are unchanged (no such province).
"use strict";

const fs = require("fs");
const path = require("path");
const lib = require("./testlib-two-layer-map.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label);
};

// The sandbox, before server.js loads: every app-data, user and Workshop folder it may read or write is inside the world's own
// temp root, which world.cleanup() removes.
const world = lib.makeWorld("nopx-inherited");
for (const [k, sub] of [["APPDATA", "appdata"], ["XDG_CONFIG_HOME", "appdata"], ["NOVA_APP_DATA_DIR", "appdata"], ["HOI4_USER_DIR", "hoi4-user"],
  ["NOVA_DOCUMENTS_DIR", "Documents"], ["HOI4_WORKSHOP_ROOT", "workshop"]]) {
  process.env[k] = path.join(world.ROOT, sub);
  fs.mkdirSync(process.env[k], { recursive: true });
}
const { createApp } = require("./server.js");
const md = require("./map-data.js");
const labels = require("./public/map-rule-labels.js");

const RULE = "province_no_pixels";
const told = (v) => ((v && v.problems) || []).filter((p) => p.rule === RULE);
const ids = (v) => told(v).reduce((a, p) => a.concat((p.provinces || []).map(Number)), []).sort((a, b) => a - b);
/** The Save gate handed only this rule's problems of a response: does it, by itself, stop Save? */
const aloneGate = (v) => lib.saveGate({ ok: true, errors: told(v).length, warnings: 0, problems: told(v) });

// The dependency: the game's map with one more row, 6, a lake whose colour the game's provinces.bmp never paints — Novum
// Vexillum's 13582 in small. It ships definition.csv and nothing of the bitmap, and lists 6 in a region as NV lists 13582.
const LAKE = "6;90;105;211;lake;false;lakes;0";
const DEP_NAME = "nopx dep with an empty lake";
const DEP_DEF = lib.DEF() + LAKE + "\r\n";
const dep = world.mod(DEP_NAME, {
  "map/definition.csv": DEP_DEF,
  "map/strategicregions/2-Land.txt": lib.region(2, "2 3 4 5 6"),
});
const GAME_BMP = fs.readFileSync(path.join(world.GAME, "map", "provinces.bmp"));

(async () => {
  let srv = null;
  try {
    console.log("0. The rule, and the fixture");
    {
      rec("province_no_pixels is a rule Save stops for (the FATAL set is unchanged)", labels.isFatalRule(RULE) === true);
      const painted = new Set();
      for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) painted.add(lib.COL[lib.provAt(x, y)].join(","));
      rec("THE CONTROL: the game's provinces.bmp paints every province of the game and not the lake's colour", painted.size === 5 && !painted.has("90,105,211"), [...painted]);
    }

    srv = await lib.startServer(createApp);
    const depTree0 = lib.tree(dep);

    console.log("\n1. CONTROL: the dependency opened as itself is told its own lake");
    {
      const v = await srv.validate(dep);
      rec("the dependency is told province 6 has no pixels", JSON.stringify(ids(v)) === "[6]", told(v));
      const g = await aloneGate(v);
      rec("…and that, by itself, stops its Save", g.crashes === 1 && g.armed, g.status);
    }

    console.log("\n2. ⭐⭐⭐ An add-on with no map files of its own");
    {
      const addon = world.mod("nopx addon bare", {}, [DEP_NAME]);
      const v = await srv.validate(addon);
      rec("THE CONTROL: the map check answered", v && v.ok === true, v && v.error);
      rec("⭐⭐⭐ the add-on is not told of the dependency's lake", told(v).length === 0, told(v));
      const g = await lib.saveGate(v);
      rec("⭐⭐⭐ …and Save is not stopped", g.crashes === 0 && !g.armed, { crashes: g.crashes, status: g.status, rules: lib.rulesIn(v) });
    }

    console.log("\n3. ⭐⭐⭐ An add-on holding the dependency's definition.csv verbatim (what one Terrain click leaves)");
    {
      const addon = world.mod("nopx addon verbatim def", { "map/definition.csv": DEP_DEF }, [DEP_NAME]);
      const v = await srv.validate(addon);
      rec("⭐⭐⭐ the add-on is not told of the dependency's lake", told(v).length === 0, told(v));
      const g = await aloneGate(v);
      rec("…and nothing of it stops Save", g.crashes === 0 && !g.armed, g.status);
    }

    console.log("\n4. ⭐⭐ An add-on holding both files of the pair verbatim");
    {
      const addon = world.mod("nopx addon verbatim pair", { "map/definition.csv": DEP_DEF, "map/provinces.bmp": GAME_BMP }, [DEP_NAME]);
      const v = await srv.validate(addon);
      rec("⭐⭐⭐ the add-on is not told of the dependency's lake", told(v).length === 0, told(v));
    }

    console.log("\n5. ⭐⭐⭐ An add-on that owns provinces.bmp and paints province 4 over entirely");
    {
      const painted = lib.bmp24(256, 256, (x, y) => { const p = lib.provAt(x, y); return lib.COL[p === 4 ? 3 : p]; });
      const addon = world.mod("nopx addon paints 4 away", { "map/provinces.bmp": painted }, [DEP_NAME]);
      const v = await srv.validate(addon);
      rec("⭐⭐⭐ the add-on is told province 4, which its own paint emptied — and not the dependency's 6", JSON.stringify(ids(v)) === "[4]", told(v));
      const g = await aloneGate(v);
      rec("⭐⭐⭐ …and that stops Save", g.crashes === 1 && g.armed, g.status);
      rec("…in words that name the province", told(v).length === 1 && /\(4\)/.test(told(v)[0].message) && /^1 province\(s\)/.test(told(v)[0].message), told(v)[0] && told(v)[0].message);
    }

    console.log("\n6. ⭐⭐ An add-on that owns definition.csv and adds a row it never paints");
    {
      const addon = world.mod("nopx addon adds 7", { "map/definition.csv": DEP_DEF + "7;11;22;33;land;false;plains;1\r\n" }, [DEP_NAME]);
      const v = await srv.validate(addon);
      rec("⭐⭐⭐ the add-on is told its own row 7 — and not the dependency's 6", JSON.stringify(ids(v)) === "[7]", told(v));
      const g = await aloneGate(v);
      rec("…and that stops Save", g.crashes === 1 && g.armed, g.status);
    }

    console.log("\n7. ⭐ What the gate saves: a map-less add-on reads the layer below's provinces.bmp once, for its own pixel pass");
    {
      const addon = world.mod("nopx addon bare cost", {}, [DEP_NAME]);
      const gameBmp = path.resolve(world.GAME, "map", "provinces.bmp").toLowerCase();
      const real = fs.readFileSync;
      let reads = 0;
      md.clearMapLayerCache();   // a cold process: nothing the sections above asked is remembered
      fs.readFileSync = function (p, ...rest) { if (typeof p === "string" && path.resolve(p).toLowerCase() === gameBmp) reads++; return real.call(fs, p, ...rest); };
      let probs = [];
      try { probs = md.validateMapFiles({ modRoot: addon, gameRoot: world.GAME, dependencyRoots: [dep] }); } finally { fs.readFileSync = real; }
      rec("THE CONTROL: the check ran its pixel pass and told nothing of the lake", reads >= 1 && !probs.some((p) => p.rule === RULE), { reads, rules: probs.map((p) => p.rule) });
      rec("⭐ …reading the bitmap below once, not a second time to subtract the layer below from itself", reads === 1, { reads });
    }

    console.log("\n8. The dependency was never written to");
    rec("the dependency is byte-identical", lib.written(depTree0, lib.tree(dep)).length === 0, lib.written(depTree0, lib.tree(dep)));
  } catch (e) {
    rec("harness threw: " + (e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : e), false);
  } finally {
    if (srv) srv.close();
    world.cleanup();
    console.log(`\n=== an add-on is not told of a province with no pixels it inherited: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((f) => console.log("   FAILED: " + f)); process.exitCode = 1; }
    if (checks < 18) { console.log("   too few checks ran"); process.exitCode = 1; }
  }
})();
