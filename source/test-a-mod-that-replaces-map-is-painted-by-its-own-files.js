// #a-replaced-map-folder-is-painted-by-its-own-files — A PAINT STROKE ON A MOD WHOSE OWN DESCRIPTOR SAYS replace_path="map" READS, AND
// WRITES, ONLY WHAT LOADS UNDER THAT LINE.
//
// THE DEFECT (RPM-B, the 1.0.8 triage). HOI4 reads no file of a layer below from map/ when the mod itself declares replace_path="map"
// (B6-17). POST /api/map/paint-provinces did: seven lookups on its path (applyProvinceDiff, levelPaintedPixels, paintedCoastPixels,
// paintDrownedBuildingRows) asked baseRootsFor, which hears only a DEPENDENCY's line. Measured at 8cb806bb with the page's own body on a
// total conversion that ships provinces.bmp, definition.csv and one state: a 21x21 land-to-sea stroke copied the base game's
// heightmap.bmp into the mod (99.3% byte-identical to it; only the 441 sunk bytes differ), which also took heightmap.bmp off Map
// Errors' replaced_map_files_missing; and the answer warned "Your stroke left 2 building positions in map/buildings.txt standing on
// water (e.g. a air_base of state 2)": rows of the base game's hidden buildings.txt, keyed to a state the mod does not have, which
// Auto-fix rightly never touches. The fix already existed next door: the erase path's writeProvinceHeightmap and
// buildingsTxtPlacementScan ask layersBelow, which hears the mod's own line too.
//
// HOW THIS HOLDS IT. Three pairs of mods over one base game, each pair the same files WITH the line and WITHOUT it. Without it the
// base game's files load, so what the stroke takes from them there is right, and it proves the fixture reaches each reader:
//   1. the mod ships provinces.bmp and definition.csv, and the base game a same-size heightmap and its buildings.txt: with the line
//      the stroke opens no file of the base game's map/, copies no heightmap in, and warns about no building row of the base game's;
//   2. the mod ships provinces.bmp and no definition.csv: with the line no lookup on the stroke's path reads the base game's;
//   3. the mod ships definition.csv and no provinces.bmp: with the line the stroke has no bitmap to paint on, and makes none.
// Each pair runs WITH first and WITHOUT after it. None of these lookups keeps what it read, so a read cannot hide behind a cache.
"use strict";

require("./testlib-own-app-data.js");   // before safe-write.js loads: this process keeps its app data to itself
const fs = require("fs");
const path = require("path");
const lib = require("./testlib-two-layer-map.js");
const { bmp8 } = require("./testlib-river-world.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600)));
  if (!ok) fails.push(label);
};

const W = lib.makeWorld("replmap-paint");   // HOI4_ROOT, HOI4_MODS_ROOT and NOVA_HOME_DIR in its own temp folder
for (const [k, sub] of [["HOI4_USER_DIR", "hoi4-user"], ["NOVA_DOCUMENTS_DIR", "Documents"], ["HOI4_WORKSHOP_ROOT", "workshop"]]) {
  process.env[k] = path.join(W.ROOT, sub);
  fs.mkdirSync(process.env[k], { recursive: true });
}
// The base game's map/ gains a heightmap of the SAME size as provinces.bmp (8-bit grey; sea 80, land 120), so the stroke's leveller can
// take it, and keeps the testlib's buildings.txt: row "2;air_base;64.00;9.50;95.00" stands at pixel (64, 161), in land province 2.
const GREY = Array.from({ length: 256 }, (_, i) => ({ r: i, g: i, b: i }));
const heights = new Uint8Array(256 * 256);
for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) heights[y * 256 + x] = lib.provAt(x, y) === 1 ? 80 : 120;
lib.write(W.GAME, { "map/heightmap.bmp": bmp8(256, 256, heights, GREY) });
const { createApp } = require("./server.js");

const GAME_MAP = path.join(W.GAME, "map");
const BMP = lib.bmp24(256, 256, (x, y) => lib.COL[lib.provAt(x, y)]);
const STATE = lib.st(1, "2 3 4 5");
const descriptor = (name, lines) => `name="${name}"\nsupported_version="1.*"\n${lines.map((l) => `replace_path="${l}"\n`).join("")}`;
/** The same files twice: WITH replace_path="map" (and history/states), and WITHOUT it (history/states only). */
const twins = (name, files) => ({
  withLine: W.mod(name + " (replaces map)", { "descriptor.mod": descriptor(name + " (replaces map)", ["map", "history/states"]), ...files }),
  without: W.mod(name + " (keeps map)", { "descriptor.mod": descriptor(name + " (keeps map)", ["history/states"]), ...files }),
});
// The stroke: x 54..74, y 150..170 of land province 2 painted with sea province 1's colour — the body public/map.js sends.
const diff = [];
for (let y = 150; y <= 170; y++) for (let x = 54; x <= 74; x++) diff.push({ x, y, r: 0, g: 0, b: 200 });
const paint = (mod) => hiddenReads(() => S.post("/api/map/paint-provinces", { diff }, mod));

/** Every file directly in the base game's map/ that `fn` opens for reading, in-process, with the stack that opened it, less the model's
 *  own layer cache (getRootLayer -> readRootLayer keeps one parsed layer per root, whatever any descriptor says; effectiveLayers decides
 *  what of it loads). */
async function hiddenReads(fn) {
  const seen = [];
  const isHidden = (p) => { try { return path.dirname(path.resolve(String(p))).toLowerCase() === path.resolve(GAME_MAP).toLowerCase(); } catch (_) { return false; } };
  const note = (p) => {
    if (typeof p !== "string" || !isHidden(p)) return;
    const stack = String(new Error().stack);
    if (/\breadRootLayer\b/.test(stack)) return;
    seen.push({ file: path.basename(p), at: stack.split("\n").slice(2).map((l) => l.trim()).filter((l) => /map-data\.js|server\.js/.test(l)).slice(0, 3).join(" < ") });
  };
  const orig = { readFileSync: fs.readFileSync, openSync: fs.openSync, createReadStream: fs.createReadStream };
  fs.readFileSync = function (p, ...a) { note(p); return orig.readFileSync.call(this, p, ...a); };
  fs.openSync = function (p, ...a) { note(p); return orig.openSync.call(this, p, ...a); };
  fs.createReadStream = function (p, ...a) { note(p); return orig.createReadStream.call(this, p, ...a); };
  try { return { value: await fn(), reads: seen }; }
  finally { Object.assign(fs, orig); }
}
const filesOf = (reads) => [...new Set(reads.map((r) => r.file))].sort();
const rowOf = (v, rule) => ((v && v.problems) || []).find((p) => p.rule === rule) || null;
const missingOf = (v) => { const r = rowOf(v, "replaced_map_files_missing"); return r ? (r.items || []).map((i) => i.file).sort() : []; };
const DROWNED = /building positions? in map\/buildings\.txt standing on water/;
const drownedWarning = (body) => ((body && body.warnings) || []).find((w) => DROWNED.test(String(w))) || "";
/** The files directly in map/ that a click wrote into `mod` and that the base game's map/ ships too: a copy of a file the line hides
 *  is exactly that, and the mod's own provinces.bmp, which the stroke edits, is left out. */
const hiddenCopies = (mod, before) => lib.written(before, lib.tree(mod))
  .filter((k) => /^map\/[^/]+$/.test(k) && k !== "map/provinces.bmp" && fs.existsSync(path.join(mod, k)) && fs.existsSync(path.join(W.GAME, k)));

let S = null;
(async () => {
  try {
    S = await lib.startServer(createApp);

    console.log("=== 1. the mod ships provinces.bmp and definition.csv; the base game a heightmap and buildings.txt ===");
    {
      const { withLine, without } = twins("Paints its map", { "map/provinces.bmp": BMP, "map/definition.csv": lib.DEF(), "history/states/1-All.txt": STATE });
      const missingBefore = missingOf(await S.validate(withLine));
      rec(`the fixture: with the line, Map Errors names the heightmap and buildings.txt the mod lacks (${missingBefore.join(", ")})`,
        missingBefore.includes("map/heightmap.bmp") && missingBefore.includes("map/buildings.txt"), missingBefore);

      const before = lib.tree(withLine);
      const { value: r, reads } = await paint(withLine);
      const b = r.body || {};
      rec("WITH the line: the stroke answered ok", r.status === 200 && b.ok === true, { status: r.status, error: b.error });
      rec("⭐⭐⭐ …and opened no file directly in the base game's map/", reads.length === 0, reads.map((x) => `${x.file} <- ${x.at}`));
      rec("⭐⭐⭐ …so the leveller says there is no heightmap.bmp, as the erase path's does, and levels nothing",
        !!b.heightmap && b.heightmap.changed === false && /no heightmap\.bmp/.test(String(b.heightmap.reason || "")), b.heightmap);
      rec("⭐⭐⭐ …and no map/heightmap.bmp was made in the mod", !fs.existsSync(path.join(withLine, "map", "heightmap.bmp")), lib.written(before, lib.tree(withLine)));
      rec("⭐⭐ …nor any other map/ file the line hides", hiddenCopies(withLine, before).length === 0, hiddenCopies(withLine, before));
      rec("⭐⭐⭐ …and no building row of the base game's hidden buildings.txt is said to be standing on water", !drownedWarning(b), drownedWarning(b));
      rec("…while the stroke itself was written into the mod's own provinces.bmp", b.applied === diff.length && lib.written(before, lib.tree(withLine)).includes("map/provinces.bmp"), { applied: b.applied });
      const missingAfter = missingOf(await S.validate(withLine));
      rec("⭐⭐ …and Map Errors still names the heightmap and buildings.txt the line hides", missingAfter.includes("map/heightmap.bmp") && missingAfter.includes("map/buildings.txt"), missingAfter);

      const { value: r2, reads: reads2 } = await paint(without);
      const b2 = r2.body || {};
      rec("THE CONTROL, WITHOUT the line: the stroke answered ok", r2.status === 200 && b2.ok === true, { status: r2.status, error: b2.error });
      rec("⭐⭐ …it read the base game's heightmap.bmp and buildings.txt, which load beneath it (the fixture reaches both readers)",
        filesOf(reads2).includes("heightmap.bmp") && filesOf(reads2).includes("buildings.txt"), filesOf(reads2));
      rec("⭐⭐ …levelled the stroke on a copy of the base game's heightmap", !!b2.heightmap && b2.heightmap.changed === true && b2.heightmap.materialized === true
        && fs.existsSync(path.join(without, "map", "heightmap.bmp")), b2.heightmap && { changed: b2.heightmap.changed, materialized: b2.heightmap.materialized, reason: b2.heightmap.reason });
      rec("⭐⭐ …and said which of the base game's building rows it left on water", /\(e\.g\. a air_base of state 2\)/.test(drownedWarning(b2)), b2.warnings);
    }

    console.log("\n=== 2. the mod ships provinces.bmp and no definition.csv ===");
    {
      const { withLine, without } = twins("Has no definition", { "map/provinces.bmp": BMP, "history/states/1-All.txt": STATE });
      const { value: r, reads } = await paint(withLine);
      const defReads = reads.filter((x) => x.file === "definition.csv");
      rec("WITH the line: the stroke is painted on the mod's own provinces.bmp", r.status === 200 && !!r.body && r.body.ok === true, { status: r.status, error: r.body && r.body.error });
      rec("⭐⭐⭐ …and no lookup on its path read the base game's hidden definition.csv", defReads.length === 0, defReads.map((x) => x.at));
      rec("⭐⭐ …nor opened any other file directly in the base game's map/", reads.length === 0, reads.map((x) => `${x.file} <- ${x.at}`));
      const { reads: reads2 } = await paint(without);
      const defReads2 = reads2.filter((x) => x.file === "definition.csv");
      rec("THE CONTROL, WITHOUT the line: the stroke's lookups read the base game's definition.csv, which loads (the fixture reaches them)",
        defReads2.length >= 3, defReads2.map((x) => x.at));
    }

    console.log("\n=== 3. the mod ships definition.csv and no provinces.bmp ===");
    {
      const { withLine, without } = twins("Has no bitmap", { "map/definition.csv": lib.DEF(), "history/states/1-All.txt": STATE });
      const before = lib.tree(withLine);
      const { value: r, reads } = await paint(withLine);
      const b = r.body || {};
      rec("⭐⭐⭐ WITH the line: the stroke is refused, for there is no provinces.bmp that loads to paint on", r.status === 400 && b.ok === false && /provinces\.bmp not found/.test(String(b.error || "")), { status: r.status, error: b.error });
      rec("⭐⭐⭐ …and it wrote nothing: no copy of the base game's provinces.bmp", lib.written(before, lib.tree(withLine)).length === 0 && !fs.existsSync(path.join(withLine, "map", "provinces.bmp")), lib.written(before, lib.tree(withLine)));
      rec("⭐⭐ …and opened no file directly in the base game's map/", reads.length === 0, reads.map((x) => `${x.file} <- ${x.at}`));
      const { value: r2 } = await paint(without);
      const b2 = r2.body || {};
      rec("THE CONTROL, WITHOUT the line: the stroke is painted on the base game's provinces.bmp, which loads, and says it made the mod a copy",
        r2.status === 200 && b2.ok === true && b2.createdProvincesBmp === true && path.resolve(String(b2.provincesBmpFrom || "")) === path.resolve(GAME_MAP, "provinces.bmp")
        && fs.existsSync(path.join(without, "map", "provinces.bmp")), { status: r2.status, error: b2.error, createdProvincesBmp: b2.createdProvincesBmp, from: b2.provincesBmpFrom });
    }
  } catch (e) {
    rec("the run finished without throwing", false, e && (e.stack || e.message || String(e)));
  } finally {
    if (S) S.close();
    W.cleanup();
  }
  console.log(`\n=== a mod that replaces map/ is painted by its own files: ${checks} checks, ${fails.length} failed ===`);
  for (const f of fails) console.log("   FAILED: " + f);
  process.exit(fails.length ? 1 : 0);
})();
