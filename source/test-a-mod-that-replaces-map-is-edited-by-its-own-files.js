// #a-replaced-map-folder-is-edited-by-its-own-files — EVERY MAP TOOL READS A MOD WHOSE OWN DESCRIPTOR SAYS replace_path="map" BY ITS
// OWN MAP FILES ALONE, AS MAP ERRORS AND AUTO-FIX ALREADY DO.
//
// THE DEFECT (RPM-C, the 1.0.8 triage; 1.0.7's Known issue "a few of the manual map tools … may still read the base game's map files
// beneath it"). B6-17 (739d373d) held every reader the validate and auto-fix routes reach to layersBelow, which hears the mod's own
// line, and left "27 calls in tools that only a click of their own runs" asking baseRootsFor, which hears only a dependency's. Seven of
// them were the paint stroke's (test-a-mod-that-replaces-map-is-painted-by-its-own-files.js). Of the rest, measured at 8cb806bb on a mod
// with the line: the Terrain brush's one-write run (set-province-terrains) wrote the base game's hidden definition.csv into a mod that
// had none, while its one-province twin refused; 🗑 Delete map retyped a copy of it into the mod; 🌍 Generate land took its definition
// rows from it, and grew its coast around the start and stop points of the base game's hidden adjacencies.csv; and the erase guard's
// coast test, a railway's curves, the adjacency check and the land count read past the line the same way.
//
// HOW THIS HOLDS IT. 1-3 drive the tools through their routes with the bodies the page sends, each on a mod WITH the line and on its twin
// WITHOUT it — the control, where the base game's files load, so what the click takes from them is right, and proves it reaches the
// reader. 4 derives, from the source with comments masked, every function EVERY server.js route reaches, and holds that none asks
// baseRootsFor for map/ but the two named questions that may see past the line (as section 4 of
// test-a-mod-that-replaces-map-is-judged-by-its-own-files.js holds it for the validate and auto-fix routes): what the line hides
// (mapLayersTheModHides) and the world the map was drawn over (worldBeneathRoots).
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

const W = lib.makeWorld("replmap-tools");   // HOI4_ROOT, HOI4_MODS_ROOT and NOVA_HOME_DIR in its own temp folder
for (const [k, sub] of [["HOI4_USER_DIR", "hoi4-user"], ["NOVA_DOCUMENTS_DIR", "Documents"], ["HOI4_WORKSHOP_ROOT", "workshop"]]) {
  process.env[k] = path.join(W.ROOT, sub);
  fs.mkdirSync(process.env[k], { recursive: true });
}
// The base game's map/ gains an adjacencies.csv beside the testlib's provinces.bmp, definition.csv and buildings.txt.
lib.write(W.GAME, { "map/adjacencies.csv": "From;To;Type;Through;start_x;start_y;stop_x;stop_y;adjacency_rule_name;Comment\r\n2;3;sea;1;-1;-1;-1;-1;;Base Strait\r\n-1;-1;;-1;-1;-1;-1;-1;;\r\n" });
const { createApp } = require("./server.js");
const { maskJsComments, maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");

const GAME_MAP = path.join(W.GAME, "map");
const BMP = lib.bmp24(256, 256, (x, y) => lib.COL[lib.provAt(x, y)]);
const STATE = lib.st(1, "2 3 4 5");
const descriptor = (name, lines) => `name="${name}"\nsupported_version="1.*"\n${lines.map((l) => `replace_path="${l}"\n`).join("")}`;
/** The same files twice: WITH replace_path="map" (and history/states), and WITHOUT it (history/states only). */
const twins = (name, files) => ({
  withLine: W.mod(name + " (replaces map)", { "descriptor.mod": descriptor(name + " (replaces map)", ["map", "history/states"]), ...files }),
  without: W.mod(name + " (keeps map)", { "descriptor.mod": descriptor(name + " (keeps map)", ["history/states"]), ...files }),
});

/** Every file directly in the base game's map/ that `fn` opens for reading, in-process, with the stack that opened it, less the model's
 *  own layer cache (getRootLayer -> readRootLayer keeps one parsed layer per root; effectiveLayers decides what of it loads). */
async function hiddenReads(fn) {
  const seen = [];
  const isHidden = (p) => { try { return path.dirname(path.resolve(String(p))).toLowerCase() === path.resolve(GAME_MAP).toLowerCase(); } catch (_) { return false; } };
  const note = (p) => { if (typeof p === "string" && isHidden(p)) { const stack = String(new Error().stack); if (!/\breadRootLayer\b/.test(stack)) seen.push({ file: path.basename(p), stack }); } };
  const orig = { readFileSync: fs.readFileSync, openSync: fs.openSync, createReadStream: fs.createReadStream };
  fs.readFileSync = function (p, ...a) { note(p); return orig.readFileSync.call(this, p, ...a); };
  fs.openSync = function (p, ...a) { note(p); return orig.openSync.call(this, p, ...a); };
  fs.createReadStream = function (p, ...a) { note(p); return orig.createReadStream.call(this, p, ...a); };
  try { return { value: await fn(), reads: seen }; }
  finally { Object.assign(fs, orig); }
}
const by = (reads, file, fnName) => reads.filter((r) => r.file === file && new RegExp("\\b" + fnName + "\\b").test(r.stack));
const csvRows = (t) => String(t).split(/\r?\n/).filter((l) => /^\d+;/.test(l));

let S = null;
(async () => {
  try {
    S = await lib.startServer(createApp);

    console.log("=== 1. 🌍 Generate land on a mod with its own provinces.bmp and definition.csv, and no adjacencies.csv ===");
    {
      const { withLine, without } = twins("Grows land", { "map/provinces.bmp": BMP, "map/definition.csv": lib.DEF(), "history/states/1-All.txt": STATE });
      // the body public/map.js sends (its Generate land dialog)
      const body = { count: 1, seed: 1, ownerMode: "none", owner: "", replacesExistingWorld: true };
      const { value: r, reads } = await hiddenReads(() => S.post("/api/map/generate-land", body, withLine));
      rec("WITH the line: the click answered ok", r.status === 200 && !!r.body && r.body.ok === true, { status: r.status, error: r.body && r.body.error });
      const frozen = by(reads, "adjacencies.csv", "coastFreezeMask");
      rec("⭐⭐⭐ …and its coast was not grown round the points of the base game's hidden adjacencies.csv (coastFreezeMask never opened it)", frozen.length === 0,
        frozen.map((x) => x.stack.split("\n").slice(2, 5).map((l) => l.trim()).join(" < ")));
      const { value: r2, reads: reads2 } = await hiddenReads(() => S.post("/api/map/generate-land", body, without));
      rec("THE CONTROL, WITHOUT the line: the click answered ok", r2.status === 200 && !!r2.body && r2.body.ok === true, { status: r2.status, error: r2.body && r2.body.error });
      rec("⭐⭐ …and it does read the base game's adjacencies.csv there, which loads (the fixture reaches coastFreezeMask)", by(reads2, "adjacencies.csv", "coastFreezeMask").length > 0,
        [...new Set(reads2.map((x) => x.file))]);
    }

    console.log("\n=== 2. the Terrain brush's one-write run on a mod with no definition.csv of its own ===");
    {
      const { withLine, without } = twins("Paints terrain", { "map/provinces.bmp": BMP, "history/states/1-All.txt": STATE });
      // a run of two brush writes, as the page's Save sends them together (flushMapSaves: { modPath, changes: [{ provinceId, terrain }] })
      const body = { changes: [{ provinceId: 4, terrain: "forest" }, { provinceId: 5, terrain: "hills" }] };
      const before = lib.tree(withLine);
      // the brush's one-province write (its body as the page queues it), which already asked layersBelow (setProvinceDefinition)
      const one = await S.post("/api/map/set-province-terrain", { provinceId: 4, terrain: "forest" }, withLine);
      rec("WITH the line: the one-province write is refused, for no definition.csv loads", one.status === 400 && /definition\.csv not found/.test(String((one.body && one.body.error) || "")), { status: one.status, error: one.body && one.body.error });
      const r = await S.post("/api/map/set-province-terrains", body, withLine);
      rec("⭐⭐⭐ …and the run of two is refused the same way",
        r.status === 400 && !!r.body && r.body.ok === false && /definition\.csv not found/.test(String(r.body.error || "")), { status: r.status, error: r.body && r.body.error });
      rec("⭐⭐⭐ …and neither wrote anything: no copy of the base game's hidden definition.csv", lib.written(before, lib.tree(withLine)).length === 0 && !fs.existsSync(path.join(withLine, "map", "definition.csv")),
        lib.written(before, lib.tree(withLine)));
      const r2 = await S.post("/api/map/set-province-terrains", body, without);
      const def = path.join(without, "map", "definition.csv");
      const rows = fs.existsSync(def) ? csvRows(fs.readFileSync(def, "utf8")) : [];
      rec("THE CONTROL, WITHOUT the line: the run writes the base game's definition.csv, which loads, into the mod with the two rows changed",
        r2.status === 200 && !!r2.body && r2.body.ok === true && rows.length === csvRows(lib.DEF()).length && /^4;.*;forest;/.test(rows.find((l) => l.startsWith("4;")) || ""),
        { status: r2.status, error: r2.body && r2.body.error, row4: rows.find((l) => l.startsWith("4;")) });
    }

    console.log("\n=== 3. 🗑 Delete map on a mod with no definition.csv of its own ===");
    {
      const { withLine, without } = twins("Deletes its map", { "map/provinces.bmp": BMP, "history/states/1-All.txt": STATE });
      const r = await S.post("/api/map/blank-to-sea", {}, withLine);   // the page queues { } and its Save adds modPath
      rec("WITH the line: the blank answered ok", r.status === 200 && !!r.body && r.body.ok === true, { status: r.status, error: r.body && r.body.error });
      rec("⭐⭐⭐ …and retyped no copy of the base game's hidden definition.csv into the mod", !fs.existsSync(path.join(withLine, "map", "definition.csv")) && !(r.body && r.body.flippedProvinces > 0),
        { flippedProvinces: r.body && r.body.flippedProvinces, wrote: fs.existsSync(path.join(withLine, "map", "definition.csv")) });
      const r2 = await S.post("/api/map/blank-to-sea", {}, without);
      const def = path.join(without, "map", "definition.csv");
      const land = fs.existsSync(def) ? csvRows(fs.readFileSync(def, "utf8")).filter((l) => !l.startsWith("0;") && l.split(";")[4] === "land") : null;
      rec("THE CONTROL, WITHOUT the line: the blank retypes the base game's definition.csv, which loads, into the mod: no land row left",
        r2.status === 200 && !!r2.body && r2.body.ok === true && r2.body.flippedProvinces === 4 && Array.isArray(land) && land.length === 0,
        { status: r2.status, error: r2.body && r2.body.error, flippedProvinces: r2.body && r2.body.flippedProvinces, land });
    }

    console.log("\n=== 4. derived from the source, comments masked: every route's map-data calls ===");
    const SRC = fs.readFileSync(path.join(__dirname, "map-data.js"), "utf8");
    const CODE = maskJsComments(SRC), LIT = maskJsLiterals(SRC);
    // every top-level function, its body, and every top-level function its body names (an over-approximation of what it calls)
    const fns = new Map();
    const declRe = /^(?:async\s+)?function\s*\*?\s*([A-Za-z0-9_$]+)\s*\(|^const\s+([A-Za-z0-9_$]+)\s*=\s*(?:async\s+)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z0-9_$]+\s*=>)/gm;
    let m;
    while ((m = declRe.exec(LIT)) !== null) { const b = jsBodyAt(LIT, m.index); const n = m[1] || m[2]; if (b && !fns.has(n)) fns.set(n, { open: b[0], close: b[1] }); }
    const nameRe = new RegExp("\\b(" + [...fns.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/\$/g, "\\$")).join("|") + ")\\b", "g");
    const callsCache = new Map();
    const calls = (n) => {
      if (callsCache.has(n)) return callsCache.get(n);
      const f = fns.get(n), out = new Set(), body = LIT.slice(f.open, f.close + 1);
      let k; nameRe.lastIndex = 0;
      while ((k = nameRe.exec(body)) !== null) if (k[1] !== n) out.add(k[1]);
      callsCache.set(n, out);
      return out;
    };
    // EVERY route server.js declares, its handler, and the server.js functions it names (transitively): the mapData.<name>(…) calls
    // they make are the roots. Comments and literals masked for the bodies; the route's own string read off the comment-masked text.
    const SERVER = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
    const SCODE = maskJsComments(SERVER), SLIT = maskJsLiterals(SERVER);
    const serverFns = new Map();
    const serverDeclRe = /^[ \t]*(?:async\s+)?function\s+([A-Za-z0-9_$]+)\s*\(/gm;
    let sd;
    while ((sd = serverDeclRe.exec(SLIT)) !== null) { const b = jsBodyAt(SLIT, sd.index); if (b && !serverFns.has(sd[1])) serverFns.set(sd[1], b); }
    const routes = [], noBody = [];
    const routeRe = /\bapp\.(get|post|put|delete|patch|all)\(\s*"([^"]+)"/g;
    let rm;
    while ((rm = routeRe.exec(SCODE)) !== null) { const b = jsBodyAt(SLIT, rm.index); if (b) routes.push({ route: rm[1] + " " + rm[2], body: b }); else noBody.push(rm[1] + " " + rm[2]); }
    const roots = new Set(), seenServer = new Set(), serverBodies = [];
    for (const r of routes) {
      const todo = [r.body];
      while (todo.length) {
        const b = todo.shift(), body = SLIT.slice(b[0], b[1] + 1);
        serverBodies.push(b);
        for (const x of body.matchAll(/\bmapData\.([A-Za-z0-9_$]+)\s*\(/g)) roots.add(x[1]);
        for (const x of body.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\(/g)) if (serverFns.has(x[1]) && !seenServer.has(x[1])) { seenServer.add(x[1]); todo.push(serverFns.get(x[1])); }
      }
    }
    const mapRoutes = routes.filter((r) => / \/api\/map\//.test(r.route));
    rec(`every route declared has a handler body to follow (${routes.length} routes, ${mapRoutes.length} under /api/map/)`, noBody.length === 0 && mapRoutes.length >= 40 && routes.length >= 200, { noBody, map: mapRoutes.length, all: routes.length });
    // the page's own map endpoints are among them (public/*.js and the world builder, which drives them as the page does)
    const pageText = fs.readdirSync(path.join(__dirname, "public")).filter((f) => f.endsWith(".js")).map((f) => fs.readFileSync(path.join(__dirname, "public", f), "utf8")).join("\n")
      + fs.readFileSync(path.join(__dirname, "world-run.js"), "utf8");
    const declared = new Set(mapRoutes.map((r) => r.route.split(" ")[1].toLowerCase()));
    const pageEndpoints = [...new Set([...pageText.matchAll(/["'`](\/api\/map\/[A-Za-z0-9_\-\/]+)/g)].map((x) => x[1].replace(/\/+$/, "").toLowerCase()))];
    const undeclared = pageEndpoints.filter((u) => !declared.has(u));
    rec(`…and every /api/map/ endpoint the pages call is one of them (${pageEndpoints.length})`, pageEndpoints.length >= 40 && undeclared.length === 0, undeclared);
    const reach = new Set(), queue = [];
    for (const r of roots) if (fns.has(r) && !reach.has(r)) { reach.add(r); queue.push(r); }
    while (queue.length) for (const c of calls(queue.shift())) if (!reach.has(c)) { reach.add(c); queue.push(c); }
    rec(`…and the routes reach ${reach.size} functions of map-data.js, among them every tool's writer`,
      reach.size > 300 && ["applyProvinceDiff", "setProvinceTerrains", "generateLand", "blankMapToSea", "writeAdjacency", "rebuildStrategicRegions"].every((n) => reach.has(n)), reach.size);
    /** baseRootsFor calls in `code` that ask for map/ — or for no folder, which honours no replace_path at all. */
    const askForMap = (code) => {
      const out = [];
      const re = /\bbaseRootsFor\(/g;
      let s;
      while ((s = re.exec(code)) !== null) {
        if (/function\s+$/.test(code.slice(Math.max(0, s.index - 12), s.index))) continue;
        let d = 0, j = s.index + "baseRootsFor".length, cur = "";
        const args = [];
        for (; j < code.length; j++) {
          const c = code[j];
          if (c === "(" || c === "[" || c === "{") { d++; if (d === 1) continue; }
          else if (c === ")" || c === "]" || c === "}") { d--; if (d === 0) { args.push(cur.trim()); break; } }
          else if (c === "," && d === 1) { args.push(cur.trim()); cur = ""; continue; }
          cur += c;
        }
        if (args.length === 2 || (args.length === 3 && args[2] === '"map"')) out.push(code.slice(s.index, j + 1));
      }
      return out;
    };
    // THE TWO NAMED QUESTIONS that may still see past the mod's own line, each a choice somebody made in the source.
    const HIDES = "mapLayersTheModHides", BENEATH = "worldBeneathRoots";
    const asking = [...reach].filter((n) => n !== HIDES && n !== BENEATH).map((n) => { const f = fns.get(n); return { fn: n, asks: askForMap(CODE.slice(f.open, f.close + 1)) }; }).filter((x) => x.asks.length);
    rec("⭐⭐⭐ no function of map-data.js any route reaches asks baseRootsFor for map/ — each asks layersBelow, which hears the mod's own line, or one of the two named questions",
      asking.length === 0, asking.map((x) => `${x.fn}: ${x.asks.join(" ; ")}`));
    const serverAsking = [...new Set(serverBodies.flatMap((b) => askForMap(SCODE.slice(b[0], b[1] + 1))))];
    rec("⭐⭐ …nor does any route's own code in server.js", serverAsking.length === 0, serverAsking);
    // …and their staleness checks: each exists, is reached, and asks what it is named for.
    const bodyCode = (n) => { const f = fns.get(n); return f ? CODE.slice(f.open, f.close + 1) : ""; };
    const callers = (n) => [...reach].filter((c) => c !== n && calls(c).has(n));
    rec(`the exemption is live: ${HIDES} exists, asks baseRootsFor for map/ exactly once, is reached, and answers nothing unless the mod's own descriptor says replace_path="map"`,
      askForMap(bodyCode(HIDES)).length === 1 && reach.has(HIDES) && /readReplacePaths\(\s*modRoot\s*\)\.has\(\s*"map"\s*\)/.test(bodyCode(HIDES)), { exists: fns.has(HIDES), asks: askForMap(bodyCode(HIDES)) });
    rec(`the exemption is live: ${BENEATH} exists, is exactly baseRootsFor's answer for map/, and is reached (${callers(BENEATH).length} callers)`,
      /^\{\s*return\s+baseRootsFor\(\s*dependencyRoots\s*,\s*gameRoot\s*,\s*"map"\s*\);\s*\}$/.test(bodyCode(BENEATH)) && callers(BENEATH).length > 0, { body: bodyCode(BENEATH), callers: callers(BENEATH) });
    const lb = bodyCode("layersBelow");
    rec("…and layersBelow is what it says: [] when the mod's own descriptor replaces the folder, else exactly baseRootsFor's answer",
      /readReplacePaths\(\s*modRoot\s*\)\.has\(/.test(lb) && /return\s+\[\]/.test(lb) && /return\s+baseRootsFor\(\s*dependencyRoots\s*,\s*gameRoot\s*,\s*relPath\s*\)/.test(lb), lb);
    // The cut's adjacency carry compares with the world beneath (worldBeneathRoots) AND carries rows into the mod: the rows it carries
    // are what LOADS, the mod's own file else the layer below's only where layersBelow has it, as Auto-fix's retype takes its own
    // (fixAdjacenciesForProvinceTypes). Under the line no click reaches it today (planGeneratedProvinceSplit skips: "no layer below
    // to size the provinces by"), so it is pinned here rather than driven.
    const loadsGate = (n) => /\bloadsBelow\s*=\s*layersBelow\(\s*modRoot\s*,\s*gameRoot\s*,\s*dependencyRoots\s*,\s*"map"\s*\)\.some\(/.test(bodyCode(n));
    const carrySrc = /\bsrc\s*=\s*ownAdj\s*\?\s*modAdj\s*:\s*loadsBelow\s*\?\s*belowAdj\s*:\s*""/.test(bodyCode("writeGeneratedProvinceSplit"));
    rec("⭐⭐ the cut's adjacency carry takes its rows only from what loads beneath the mod (layersBelow), as Auto-fix's retype does",
      reach.has("writeGeneratedProvinceSplit") && loadsGate("writeGeneratedProvinceSplit") && carrySrc && loadsGate("fixAdjacenciesForProvinceTypes"),
      { reached: reach.has("writeGeneratedProvinceSplit"), gate: loadsGate("writeGeneratedProvinceSplit"), src: carrySrc, autoFix: loadsGate("fixAdjacenciesForProvinceTypes") });
  } catch (e) {
    rec("the run finished without throwing", false, e && (e.stack || e.message || String(e)));
  } finally {
    if (S) S.close();
    W.cleanup();
  }
  console.log(`\n=== a mod that replaces map/ is edited by its own files: ${checks} checks, ${fails.length} failed ===`);
  for (const f of fails) console.log("   FAILED: " + f);
  process.exit(fails.length ? 1 : 0);
})();
