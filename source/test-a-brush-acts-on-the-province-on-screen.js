// ⛔ #a-brush-acts-on-the-province-on-screen — AFTER AN UNSAVED ✏ Paint shape STROKE, 🧹 Erase AND 🏔 Terrain ACT ON THE PROVINCE THE PIXEL SHOWS.
//
// The page's province grid (pidGrid) is rebuilt by a load, an Undo and the Save's end — not by a Paint shape stroke, which writes the picture
// and the stroke (paintDiff) only. The Erase and Terrain brushes read the grid (provincesUnderDisc), so where a stroke had just painted the
// base game's 6314 (Lithuania) over 9262 (Latvia) the HUD and the inspector said 6314 and the brush acted on 9262: Erase staged a flip of 9262
// and the Save drowned it, with its supply hub, a railway and 11 buildings; Terrain made 9262 desert; 6314 stayed as it was. And a recolour
// (Borders off and on, Colour by) drew the stroke back in 9262's colour while the Save went on to write it.
//
// ⛔ #a-coast-is-asked-of-the-map, the same Save: a Save sends its flips before the painted shapes, so the server judges an erase on the map as
// saved and the game loads the one the stroke leaves. A stroke over the sea in front of a coast and an erase of that coast before the Save made a
// sea nothing joins (the base game's 3205 under 6384: fractioned_naval_region, which HOI4 refuses), passed by both judges. Land whose shore the
// unsaved stroke changes now waits for the stroke's Save.
//
//   0. what the page does: the Save posts the painted shapes after its queue; a stroke rebuilds no grid;
//   1. provincesUnderDisc (lifted) reads a painted pixel off the stroke, every other one off the grid;
//   2. the Erase and Terrain brushes (lifted, on a picture with the page's own buildPidGrid and stampBrushAt) act on the painted province;
//   3. recolorAll (lifted) draws the stroke as painted, before and after an erase of either province;
//   4. the erase of land whose shore the unsaved stroke changes waits for the Save, and is refused as inland once the stroke is saved;
//   5. the server, in the Save's order (the flip, then the painted shapes, the bodies the page sends): what is on disk is what the page showed.
// Binds port 0 only; writes only under its own temp folders. Run: node run-tests.js test-a-brush-acts-on-the-province-on-screen
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const SANDBOX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-brush-on-screen-"));
for (const [k, sub] of [["NOVA_APP_DATA_DIR", "appdata"], ["APPDATA", "appdata"], ["XDG_CONFIG_HOME", "appdata"], ["NOVA_HOME_DIR", "home"],
  ["HOI4_USER_DIR", "hoi4-user"], ["NOVA_DOCUMENTS_DIR", "Documents"], ["HOI4_WORKSHOP_ROOT", "workshop"]]) {
  process.env[k] = path.join(SANDBOX, sub);
  fs.mkdirSync(process.env[k], { recursive: true });
}
const lib = require("./testlib-two-layer-map.js");
const T = require("./testlib-map-page.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700)));
  if (!ok) fails.push(label);
};
const read = (p) => { try { return fs.readFileSync(p, "utf8"); } catch (_) { return null; } };
const rowOf = (csv, id) => (String(csv || "").split(/\r?\n/).find((l) => l.split(";")[0] === String(id)) || "");
const bodyOf = (name) => { const at = T.MASKED.indexOf("\n  " + name); return at < 0 ? "" : T.MASKED.slice(at, T.MASKED.indexOf("\n  }", at)); };

const world = lib.makeWorld("brush-on-screen");
const { createApp } = require("./server.js");
const md = require("./map-data.js");

// A page over a small picture. ROWS: one digit a pixel, the province there. TYPES: id → [type, coastal column, owner].
const colour = (id) => [id * 20, 7, 3];
const keyOf = (id) => { const c = colour(id); return (c[0] << 16) | (c[1] << 8) | c[2]; };
const SRC = ["function buildPidGrid(", "function buildProvNeighbors(", "function moveProvinceLevels(", "function shoresAStrokeCuts(", "function eraseProvinceLocal(",
  "function provincesUnderDisc(", "function eraseAt(", "function beginEraseStroke(", "function commitEraseStroke(", "function stampBrushAt(",
  "function paintTerrainAt(", "function provinceColor(", "function recolorAll("].map((x) => T.lift(x)).join("\n");
const OWNER_COL = { AAA: [200, 10, 10], BBB: [10, 10, 200] };
const SEA_COL = [24, 40, 70];
function page(ROWS, TYPES) {
  const H = ROWS.length, W = ROWS[0].length;
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = colour(+ROWS[y][x]), i = (y * W + x) * 4; data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255; }
  const ids = Object.keys(TYPES).map(Number);
  const queued = [], statuses = [];
  let drawn = null;
  const sb = {
    imgW: W, imgH: H, baseImageData: { data, width: W, height: H }, baseImageDataPristine: { data: new Uint8ClampedArray(data), width: W, height: H },
    pidGrid: null, borderEdges: null, seaAdjacent: null, provNeighborsCache: null,
    colorToProvince: new Map(ids.map((id) => [keyOf(id), id])),
    provinceType: new Map(ids.map((id) => [id, TYPES[id][0]])),
    provinceDef: new Map(ids.map((id) => [id, { id, type: TYPES[id][0], coastal: TYPES[id][1], terrain: TYPES[id][0] === "sea" ? "ocean" : "plains" }])),
    provinceToOwner: Object.fromEntries(ids.filter((id) => TYPES[id][2]).map((id) => [id, TYPES[id][2]])),
    model: { states: [], provinceToState: {} }, stateById: new Map(),
    paintDiff: new Map(), brush: null, brushRadius: 0,
    erasedThisStroke: new Set(), eraseSkippedInland: new Set(), eraseEmptied: new Set(), eraseHeld: new Map(), eraseBaseKept: new Map(), eraseSupplyRail: null,
    pendingWrites: [], queueWrite: (url, body) => { queued.push({ url, body }); sb.pendingWrites.push({ url, body }); }, pushUndo: () => {},
    imgXYAt: (x, y) => ({ x, y }), draw: () => {}, setStatus: (s) => statuses.push(String(s)), setMapDirty: () => {}, statusEl: { style: {} },
    terrainPaintType: "desert", terrainStroke: new Set(), terrainChanged: 0,
    colorMode: "owner", SEA_COL, UNMAPPED_COL: [16, 20, 26], ownerColor: (t) => OWNER_COL[t] || [99, 99, 99],
    computeHeat: () => {}, updateHeatLegend: () => {}, showBorders: false,
    ownerCanvas: { getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), putImageData: (o) => { drawn = o; } }) },
  };
  vm.createContext(sb);
  vm.runInContext(SRC + "\nbuildPidGrid();", sb);
  const px = (x, y) => { const i = (y * W + x) * 4; return drawn ? [drawn.data[i], drawn.data[i + 1], drawn.data[i + 2]] : null; };
  return {
    sb, queued, statuses, W, H,
    /** ✏ Paint shape: the brush picked from province `id`, one stamp per pixel, as paintAt lays them (brush 1). */
    stroke(id, pixels) {
      const c = colour(id);
      sb.brush = { r: c[0], g: c[1], b: c[2], provinceId: id, ownerColor: OWNER_COL[TYPES[id][2]] || SEA_COL };
      const R = sb.brushRadius; sb.brushRadius = 0;
      for (const [x, y] of pixels) sb.stampBrushAt(x, y, { fillRect() {} });
      sb.brushRadius = R;
    },
    /** 🧹 Erase, one click at brush 1: mousedown, mouseup — beginEraseStroke, eraseAt, commitEraseStroke. */
    erase(x, y) { sb.brushRadius = 1; sb.beginEraseStroke(); sb.eraseAt(x, y); sb.commitEraseStroke(); return statuses[statuses.length - 1] || ""; },
    terrain(x, y, t) { sb.brushRadius = 1; sb.terrainPaintType = t; sb.terrainStroke = new Set(); sb.paintTerrainAt(x, y); },
    /** The Save's end, as flushMapSaves leaves the page: the picture saved, the stroke gone, the grid rebuilt from it. */
    saved() { sb.baseImageDataPristine.data.set(sb.baseImageData.data); sb.paintDiff.clear(); sb.buildPidGrid(); },
    recolor() { sb.recolorAll(); }, px,
    flips: () => queued.filter((w) => w.url === "/api/map/flip-province-sea").map((w) => w.body.provinceId),
  };
}
const same = (a, b) => !!a && !!b && a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

(async () => {
  let srv = null;
  try {
    console.log("0. What the page does");
    {
      const save = bodyOf("async function flushMapSaves");
      const flipAt = save.indexOf('fetch("/api/map/flip-provinces-sea"'), paintAt = save.indexOf('fetch("/api/map/paint-provinces"');
      rec("the Save posts the painted shapes after its queue (flip-provinces-sea, then paint-provinces): the server judges an erase on the map as saved",
        flipAt > 0 && paintAt > flipAt, { flipAt, paintAt });
      rec("…and posts the stroke as it holds it: { modPath, diff: Array.from(paintDiff.values()) }", /body: JSON\.stringify\(\{ modPath: modPath\(\), diff: Array\.from\(paintDiff\.values\(\)\) \}\)/.test(save));
      const stamp = bodyOf("function stampBrushAt(");
      rec("a stroke writes the picture and the stroke, and rebuilds no grid (stampBrushAt)", /baseImageData\.data\[d\] = brush\.r/.test(stamp) && /paintDiff\.set\(/.test(stamp) && !/pidGrid|buildPidGrid/.test(stamp), stamp.slice(0, 300));
    }

    // 8×4:  y0  1 1 1 1 1 1 1 1     1 sea · 2 coast (AAA) · 3 coast (BBB) · 5, 4 inland behind them
    //       y1  2 2 2 3 3 3 3 3
    //       y2  2 2 2 3 3 3 3 3
    //       y3  5 5 5 5 4 4 4 4
    const ROWS = ["11111111", "22233333", "22233333", "55554444"];
    const TYPES = { 1: ["sea", false], 2: ["land", true, "AAA"], 3: ["land", true, "BBB"], 4: ["land", false, "BBB"], 5: ["land", false, "AAA"] };

    console.log("\n1. ⭐⭐⭐ provincesUnderDisc reads a painted pixel off the stroke");
    {
      const p = page(ROWS, TYPES);
      rec("THE CONTROL: before any stroke, the pixel (3,2) is 3's", JSON.stringify(p.sb.provincesUnderDisc({ x: 3, y: 2 }, 0)) === "[3]", p.sb.provincesUnderDisc({ x: 3, y: 2 }, 0));
      p.stroke(2, [[3, 2]]);
      rec("the premise: the stroke left the grid as it was (it still says 3 there)", p.sb.pidGrid[2 * 8 + 3] === 3, p.sb.pidGrid[2 * 8 + 3]);
      rec("⭐⭐⭐ the province under the brush at (3,2) is 2, the one the stroke painted there", JSON.stringify(p.sb.provincesUnderDisc({ x: 3, y: 2 }, 0)) === "[2]", p.sb.provincesUnderDisc({ x: 3, y: 2 }, 0));
      const disc = p.sb.provincesUnderDisc({ x: 3, y: 2 }, 1);
      rec("⭐ a disc round it: 2 first (the centre), then every other province under it once", disc[0] === 2 && disc.length === new Set(disc).size && [2, 3, 5].every((id) => disc.includes(id)) && disc.length === 3, disc);
      rec("THE CONTROL: an unpainted pixel is read off the grid as before (3 at (5,1))", JSON.stringify(p.sb.provincesUnderDisc({ x: 5, y: 1 }, 0)) === "[3]", p.sb.provincesUnderDisc({ x: 5, y: 1 }, 0));
    }

    console.log("\n2. ⭐⭐⭐ The Erase and Terrain brushes act on the province the pixel shows");
    {
      const p = page(ROWS, TYPES);
      p.stroke(2, [[3, 2]]);
      const line = p.erase(3, 2);
      rec("⭐⭐⭐ 🧹 Erase on the painted pixel stages the flip of 2, the province shown there — not of 3, the one painted over", JSON.stringify(p.flips()) === "[2]", { flips: p.flips(), line });
      rec("…and says it erased 1 province", /Erased 1 coastal province to sea/.test(line), line);
    }
    {
      const p = page(ROWS, TYPES);
      p.stroke(2, [[3, 2]]);
      p.terrain(3, 2, "desert");
      const t = p.queued.filter((w) => w.url === "/api/map/set-province-terrain").map((w) => w.body);
      rec("⭐⭐⭐ 🏔 Terrain on the painted pixel sets 2's terrain, and leaves 3's", t.length === 1 && t[0].provinceId === 2 && t[0].terrain === "desert", t);
    }
    {
      const p = page(ROWS, TYPES);
      p.stroke(2, [[3, 2]]);
      p.erase(5, 1);
      rec("THE CONTROL: Erase on an unpainted pixel of 3 stages the flip of 3 (the stroke changed no shore of 3)", JSON.stringify(p.flips()) === "[3]", p.flips());
    }

    console.log("\n3. ⭐⭐⭐ A recolour draws the unsaved stroke as painted");
    {
      const p = page(ROWS, TYPES);
      p.stroke(2, [[3, 2]]);
      p.recolor();
      rec("⭐⭐⭐ after the stroke, a recolour draws (3,2) in 2's colour (AAA), not 3's (BBB)", same(p.px(3, 2), OWNER_COL.AAA), p.px(3, 2));
      rec("THE CONTROL: …and the rest of 3 in 3's colour", same(p.px(5, 2), OWNER_COL.BBB), p.px(5, 2));
      p.erase(3, 2);
      rec("⭐⭐ after 2 is erased, (3,2) is drawn as sea, with the rest of 2", same(p.px(3, 2), SEA_COL) && same(p.px(1, 1), SEA_COL), [p.px(3, 2), p.px(1, 1)]);
      rec("…and 3 is still drawn as 3", same(p.px(5, 2), OWNER_COL.BBB), p.px(5, 2));
    }
    {
      const p = page(ROWS, TYPES);
      p.stroke(2, [[3, 2]]);
      p.erase(5, 1);
      rec("⭐⭐ after 3 is erased, the stroke stays 2's land colour — the Save writes 2 there — while the rest of 3 is sea", same(p.px(3, 2), OWNER_COL.AAA) && same(p.px(5, 2), SEA_COL), [p.px(3, 2), p.px(5, 2)]);
    }
    {
      const p = page(ROWS, TYPES);
      p.stroke(2, [[3, 2]]);
      p.sb.buildPidGrid();   // an Undo rebuilds the grid from the picture, the stroke in it
      p.recolor();
      rec("THE CONTROL: once the grid holds the stroke (an Undo), the recolour draws it from the grid, the same colour", same(p.px(3, 2), OWNER_COL.AAA), p.px(3, 2));
    }

    console.log("\n4. ⭐⭐⭐ An erase of land whose shore the unsaved stroke changes waits for the Save");
    {
      // 8×4:  y0  1 1 1 1 1 1 1 1     2's one pixel of shore is (1,1), under the sea at (1,0); 4 is a coast too, 3 beside the sea
      //       y1  4 2 4 3 3 3 3 3
      //       y2  4 2 4 3 3 3 3 3
      //       y3  4 4 4 4 4 4 4 4
      const R2 = ["11111111", "42433333", "42433333", "44444444"];
      const T2 = { 1: ["sea", false], 2: ["land", true, "AAA"], 3: ["land", true, "BBB"], 4: ["land", true, "AAA"] };
      const before = page(R2, T2);
      before.erase(1, 1);
      rec("THE CONTROL: with nothing painted, 2 (beside the sea at (1,0)) is erased", JSON.stringify(before.flips()) === "[2]", before.flips());

      const p = page(R2, T2);
      p.stroke(4, [[1, 0]]);   // the sea in front of 2, painted land
      const line = p.erase(1, 1);
      rec("⭐⭐⭐ after a stroke over the sea in front of 2, its erase before the Save stages nothing", p.flips().length === 0 && p.sb.eraseHeld.has(2), { flips: p.flips(), held: [...p.sb.eraseHeld.keys()] });
      rec("⭐⭐ …and the line says why, and what to do", /Province 2 was not erased: your unsaved ✏ Paint shape stroke changes its shore/.test(line) && /Save, then erase it/.test(line), line);
      p.erase(6, 1);
      rec("THE CONTROL: land whose shore the stroke leaves alone (3) is erased as before", p.flips()[p.flips().length - 1] === 3 && !p.sb.eraseHeld.has(3), p.flips());

      const q = page(R2, T2);
      q.stroke(4, [[1, 0]]);
      q.saved();
      const after = q.erase(1, 1);
      rec("⭐⭐ once the stroke is saved, 2 is refused as inland (#a-coast-is-asked-of-the-map: the grid now has no sea beside it)", q.flips().length === 0 && q.sb.eraseSkippedInland.has(2) && /INLAND/.test(after), { flips: q.flips(), after });

      const r = page(ROWS, TYPES);
      r.stroke(2, [[3, 2]]);
      r.erase(3, 2);
      rec("THE CONTROL: a stroke that reshapes no shore holds nothing (§2's erase on a painted pixel stages its flip)", r.flips().length === 1 && r.sb.eraseHeld.size === 0, { flips: r.flips(), held: [...r.sb.eraseHeld.keys()] });
    }

    console.log("\n5. ⭐⭐ The server, in the Save's order — the flip, then the painted shapes — leaves on disk what the page showed");
    srv = await lib.startServer(createApp);
    const pixelOf = (mod, x, y) => {
      const b = md.readBmp24(fs.readFileSync(path.join(mod, "map", "provinces.bmp")));
      const d = (y * b.width + x) * 3;
      return [b.rgb[d], b.rgb[d + 1], b.rgb[d + 2]];
    };
    {
      // the small game (testlib-two-layer-map): sea 1 across the top · 2 coast (x < 128, y 64–191) · 5 inland under it · 3, 4 to the east
      const mod = world.mod("erase the painted one", {});
      const diff = [];
      for (let y = 200; y <= 202; y++) for (let x = 10; x <= 12; x++) diff.push({ x, y, r: lib.COL[2][0], g: lib.COL[2][1], b: lib.COL[2][2] });
      const f = await srv.post("/api/map/flip-province-sea", { provinceId: 2 }, mod);
      const s = await srv.post("/api/map/paint-provinces", { diff }, mod);
      rec("both writes land (200, 200)", f.status === 200 && s.status === 200 && s.body.ok, [f.status, f.body && f.body.error, s.status, s.body && s.body.error]);
      const def = read(path.join(mod, "map", "definition.csv"));
      rec("⭐⭐ 2, erased on its painted pixels, is sea in definition.csv, and 5, painted over, is still land",
        rowOf(def, 2).split(";")[4] === "sea" && rowOf(def, 5).split(";")[4] === "land", [rowOf(def, 2), rowOf(def, 5)]);
      rec("⭐⭐ …and the painted pixels are 2's in provinces.bmp, so they went to sea with it", JSON.stringify(pixelOf(mod, 11, 201)) === JSON.stringify(lib.COL[2]) && JSON.stringify(pixelOf(mod, 50, 230)) === JSON.stringify(lib.COL[5]),
        [pixelOf(mod, 11, 201), pixelOf(mod, 50, 230)]);
    }
    {
      const mod = world.mod("erase the one painted over", {});
      const diff = [];
      for (let y = 120; y <= 122; y++) for (let x = 120; x <= 127; x++) diff.push({ x, y, r: lib.COL[3][0], g: lib.COL[3][1], b: lib.COL[3][2] });
      const f = await srv.post("/api/map/flip-province-sea", { provinceId: 2 }, mod);
      const s = await srv.post("/api/map/paint-provinces", { diff }, mod);
      rec("both writes land (200, 200)", f.status === 200 && s.status === 200 && s.body.ok, [f.status, f.body && f.body.error, s.status, s.body && s.body.error]);
      const def = read(path.join(mod, "map", "definition.csv"));
      rec("⭐⭐ 2, erased off the stroke, is sea, and 3, whose colour the stroke painted, is land", rowOf(def, 2).split(";")[4] === "sea" && rowOf(def, 3).split(";")[4] === "land", [rowOf(def, 2), rowOf(def, 3)]);
      rec("⭐⭐ …and the painted pixels are 3's land, as the page drew them", JSON.stringify(pixelOf(mod, 124, 121)) === JSON.stringify(lib.COL[3]) && JSON.stringify(pixelOf(mod, 60, 100)) === JSON.stringify(lib.COL[2]),
        [pixelOf(mod, 124, 121), pixelOf(mod, 60, 100)]);
    }
  } catch (e) {
    rec("harness threw: " + (e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : e), false);
  } finally {
    if (srv) srv.close();
    world.cleanup();
    try { fs.rmSync(SANDBOX, { recursive: true, force: true }); } catch (_) { /* this test's own temp */ }
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exit(1); }
  process.exit(0);
})();
