// ⛔ #a-coast-is-asked-of-the-map — ERASE ASKS THE MAP WHETHER A PROVINCE IS ON THE COAST, WHATEVER definition.csv's COLUMN SAYS.
//
// Only land that borders the sea may become sea: an inland province turned to water is a sea no ship can reach, and the map then has a
// naval region cut in two (fractioned_naval_region, which HOI4 refuses to load). Both guards — the page's eraseProvinceLocal and the
// server's flipProvinceToSea — asked the map only when definition.csv's `coastal` column said false, and took a `true` at its word. That
// column is set when the file is written and nothing in Nova updates it when the map changes: a ✏ Paint shape stroke over the three sea
// pixels that were the base game's 3205's only coast (x2750–2752 y449), saved, left 3205 `coastal = true` with no sea beside it (Map Errors
// already said so: coastal_province_has_no_sea). 🧹 Erase on 3205 then said "Erased 1 coastal province to sea", and the Save made a sea
// nothing joins: the gate said "HOI4 refuses to load this map", the drowned land took a railway and 13 buildings with it, and Undo was gone.
// HOI4 itself plays the bitmap's answer ("Bitmap adjacency result will be prefered", map.cpp:1963).
//
// Now both ask the map for every land province:
//   1. the server, through the endpoints the page's Save calls (flip-province-sea { provinceId }, and flip-provinces-sea { provinceIds }
//      for a stroke): a province whose column says coastal but whose pixels touch no sea is refused with isolatedWater, and nothing is
//      written; a real coast, and the land behind a coast the same stroke erased, still go; a province whose only sea is across the
//      east–west seam goes, since the game's neighbour list joins the seam; with no provinces.bmp at all, the column decides, as before;
//   2. the page, eraseProvinceLocal lifted out of public/map.js with the page's own buildPidGrid and buildProvNeighbors over a small
//      picture: the same answers, province by province, as the server's walk (landProvincesTouchingSea) over the same picture;
//   3. the installed maps, read-only: on the base game and each installed Workshop map with its own provinces.bmp, every land province
//      whose column says coastal touches the sea on the bitmap — so the guard refuses nothing a correct coast allows today.
// Binds port 0 only; writes only under its own temp folders. Run: node run-tests.js test-a-coast-is-asked-of-the-map
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const SANDBOX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-coast-asked-"));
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

// the small game: sea 1 across the top · land 2 (coast, left) · 5 (inland, under 2) · 3 (coast, right) · 4 (inland, under 3)
const world = lib.makeWorld("coast-asked");
const { createApp } = require("./server.js");
const md = require("./map-data.js");

// the seam's picture (a mod that ships its own map): sea 1 in the east-most 16 columns, land 6 in the west-most 16 (its only sea is across
// the seam), land 2 above and 3 below between them
const SEAM_COL = { ...lib.COL, 6: [10, 10, 10] };
const seamAt = (x, y) => (x >= 240 ? 1 : x < 16 ? 6 : y < 128 ? 2 : 3);
const SEAM_DEF = (coastal6) => lib.DEF() + `6;10;10;10;land;${coastal6 ? "true" : "false"};plains;1\r\n`;

(async () => {
  let srv = null;
  try {
    console.log("0. What the page sends");
    {
      rec("an erase: queueWrite('/api/map/flip-province-sea', { provinceId: pid })", /queueWrite\("\/api\/map\/flip-province-sea", \{ provinceId: pid \}\)/.test(T.MASKED));
      rec("a stroke of them in the Save: POST /api/map/flip-provinces-sea { modPath, provinceIds }", /fetch\("\/api\/map\/flip-provinces-sea", \{ method: "POST", headers: saveHeaders,\s*body: JSON\.stringify\(\{ modPath: modPath\(\), provinceIds: /.test(T.MASKED));
    }
    srv = await lib.startServer(createApp);
    const flip = (mod, provinceId) => srv.post("/api/map/flip-province-sea", { provinceId }, mod);
    const stroke = (mod, provinceIds) => srv.post("/api/map/flip-provinces-sea", { provinceIds }, mod);

    console.log("\n1. ⭐⭐⭐ The server asks the map, whatever the column says");
    {
      // 5 touches 2 and 4 only — land — and its column says coastal: what a paint over its only sea pixels leaves behind
      const mod = world.mod("stale true", { "map/definition.csv": lib.DEF({ 5: "5;0;200;200;land;true;plains;1" }) });
      const t0 = lib.tree(mod);
      const r = await flip(mod, 5);
      rec("⭐⭐⭐ a province whose column says coastal but whose pixels touch no sea is refused: 400, isolatedWater", r.status === 400 && r.body.isolatedWater === true && /isn't coastal/.test(r.body.error || ""), r);
      rec("⭐⭐ …and nothing is written", JSON.stringify(lib.written(t0, lib.tree(mod))) === "[]", lib.written(t0, lib.tree(mod)));
      const s = await stroke(mod, [5]);
      rec("⭐⭐ the stroke endpoint refuses it the same way, and writes nothing", s.body.results && s.body.results[0] && s.body.results[0].ok === false && s.body.results[0].isolatedWater === true
        && JSON.stringify(lib.written(t0, lib.tree(mod))) === "[]", s.body);
    }
    {
      const mod = world.mod("real coast", {});
      const r = await flip(mod, 2);
      rec("THE CONTROL: a real coast (2, beside sea 1) still goes to sea", r.status === 200 && r.body.ok && r.body.changed && /^2;[^;]*;[^;]*;[^;]*;sea;/.test(rowOf(read(path.join(mod, "map", "definition.csv")), 2)), r.body);
    }
    {
      const mod = world.mod("one ring deeper", {});
      const s = await stroke(mod, [3, 4]);
      rec("THE CONTROL: the land behind a coast the same stroke erases (4, column false, behind 3) still goes — the brush cuts more than one province deep",
        s.status === 200 && (s.body.results || []).length === 2 && s.body.results.every((x) => x.ok && x.changed), s.body.results);
    }
    {
      const mod = world.mod("seam, column false", { "map/provinces.bmp": lib.bmp24(256, 256, (x, y) => SEAM_COL[seamAt(x, y)]), "map/definition.csv": SEAM_DEF(false) });
      const r = await flip(mod, 6);
      rec("⭐⭐ a province whose only sea is across the east–west seam goes to sea (the game's neighbour list joins the seam)", r.status === 200 && r.body.ok && r.body.changed, r.body);
    }
    {
      const mod = world.mod("seam, column true", { "map/provinces.bmp": lib.bmp24(256, 256, (x, y) => SEAM_COL[seamAt(x, y)]), "map/definition.csv": SEAM_DEF(true) });
      const r = await flip(mod, 6);
      rec("…and so it does with its column saying coastal, as it always did", r.status === 200 && r.body.ok && r.body.changed, r.body);
    }
    {
      // no provinces.bmp anywhere: the map cannot be asked, so the column decides (test-map-flip-sea.js's world)
      const NOBMP = fs.mkdtempSync(path.join(os.tmpdir(), "nova-coast-asked-nobmp-"));
      try {
        lib.write(NOBMP, { "game/map/definition.csv": "0;0;0;0;land;false;unknown;0\r\n1;0;0;200;sea;false;ocean;0\r\n2;200;0;0;land;true;plains;1\r\n3;0;200;0;land;false;plains;1\r\n",
          "game/history/states/1-A.txt": "state = {\n\tid = 1\n\tname = \"STATE_1\"\n\tmanpower = 1000\n\tprovinces = { 2 3 }\n\thistory = { owner = AAA }\n}\n", "mod/descriptor.mod": 'name="nobmp"\n' });
        const a = md.flipProvinceToSea({ modRoot: path.join(NOBMP, "mod"), gameRoot: path.join(NOBMP, "game"), dependencyRoots: [], provinceId: 2 });
        const b = md.flipProvinceToSea({ modRoot: path.join(NOBMP, "mod"), gameRoot: path.join(NOBMP, "game"), dependencyRoots: [], provinceId: 3 });
        rec("THE CONTROL: with no provinces.bmp to ask, the column decides as before — `true` goes, `false` is refused", a.changed && a.type === "sea" && !b.changed && b.isolatedWater === true, [a.type, b.error]);
      } finally { try { fs.rmSync(NOBMP, { recursive: true, force: true }); } catch (_) { /* this test's own temp */ } }
    }

    console.log("\n2. ⭐⭐⭐ The page asks the same map, and answers as the server's walk does, province by province");
    {
      // 8×4:   x: 0 1 2 3 4 5 6 7
      //   y0     4 3 3 3 2 2 1 1      1 sea · 2 coast · 3 says coastal, touches only land · 4 touches sea only across the seam
      //   y1     4 3 3 3 2 2 1 1      5 says inland, touches sea · 7 and 8 have no pixel at all (a stand-in page's provinces)
      //   y2     4 3 3 3 5 5 5 1
      //   y3     4 4 3 3 5 5 5 1
      const ROWS = ["43332211", "43332211", "43335551", "44335551"];
      const W = 8, H = 4, colour = (id) => [id * 20, 7, 3];
      const DEF = { 1: ["sea", false], 2: ["land", true], 3: ["land", true], 4: ["land", false], 5: ["land", false], 7: ["land", true], 8: ["land", false] };
      const SRC = ["function buildPidGrid(", "function buildProvNeighbors(", "function moveProvinceLevels(", "function eraseProvinceLocal("].map((x) => T.lift(x)).join("\n");
      const page = () => {
        const data = new Uint8ClampedArray(W * H * 4);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = colour(+ROWS[y][x]), i = (y * W + x) * 4; data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255; }
        const queued = [];
        const sb = {
          imgW: W, imgH: H, baseImageData: { data, width: W, height: H }, pidGrid: null, borderEdges: null, seaAdjacent: null, provNeighborsCache: null,
          colorToProvince: new Map(Object.keys(DEF).map((id) => { const c = colour(+id); return [(c[0] << 16) | (c[1] << 8) | c[2], +id]; })),
          provinceType: new Map(Object.entries(DEF).map(([id, [t]]) => [+id, t])),
          provinceDef: new Map(Object.entries(DEF).map(([id, [t, c]]) => [+id, { id: +id, type: t, coastal: c, terrain: t === "sea" ? "ocean" : "plains" }])),
          erasedThisStroke: new Set(), eraseSkippedInland: new Set(), eraseEmptied: new Set(), eraseHeld: new Map(), eraseBaseKept: new Map(), eraseSupplyRail: null,
          model: { states: [], provinceToState: {} }, provinceToOwner: {}, stateById: new Map(), pendingWrites: [],
          queueWrite: (url, body) => queued.push({ url, body }), pushUndo: () => {},
        };
        vm.createContext(sb);
        vm.runInContext(SRC + "\nbuildPidGrid();\nglobalThis.__erase = eraseProvinceLocal;", sb);
        return { erase: (pid) => sb.__erase(pid), sb, queued };
      };
      const verdicts = {};
      for (const id of [2, 3, 4, 5, 7, 8]) { const p = page(); verdicts[id] = { ok: p.erase(id), skipped: p.sb.eraseSkippedInland.has(id), queued: p.queued.length }; }
      rec("⭐⭐⭐ a province whose column says coastal but which touches no sea on the map (3) is refused, as inland, and nothing is queued", verdicts[3].ok === false && verdicts[3].skipped && verdicts[3].queued === 0, verdicts[3]);
      rec("THE CONTROL: a real coast (2) goes, and its flip is queued", verdicts[2].ok === true && verdicts[2].queued === 1, verdicts[2]);
      rec("THE CONTROL: land the map puts on the sea whatever its column says (5, column false) goes, as before", verdicts[5].ok === true, verdicts[5]);
      rec("⭐⭐ land whose only sea is across the east–west seam (4) goes — the page asks the seam as the server's walk does", verdicts[4].ok === true, verdicts[4]);
      rec("a province the map holds no pixel of is judged by its column (7 true goes, 8 false is refused): the stand-in pages tests run the brush on",
        verdicts[7].ok === true && verdicts[8].ok === false && verdicts[8].skipped, [verdicts[7], verdicts[8]]);
      // …and the server's walk over the very same picture answers the same for every land province that has pixels
      const PIC = fs.mkdtempSync(path.join(os.tmpdir(), "nova-coast-asked-pic-"));
      try {
        lib.write(PIC, { "map/provinces.bmp": lib.bmp24(W, H, (x, y) => colour(+ROWS[y][x])) });
        const provinces = Object.entries(DEF).map(([id, [t, c]]) => { const [r, g, b] = colour(+id); return { id: +id, r, g, b, type: t, coastal: c }; });
        const set = md.landProvincesTouchingSea({ modRoot: PIC, gameRoot: "", dependencyRoots: [], model: { provinces } });
        const disagree = [2, 3, 4, 5].filter((id) => !!(set && set.has(id)) !== verdicts[id].ok);
        rec("⭐⭐⭐ the page and the server's walk (landProvincesTouchingSea, the set the flip asks) agree on every land province of the picture", !!set && disagree.length === 0, { disagree, set: set ? [...set] : null });
      } finally { try { fs.rmSync(PIC, { recursive: true, force: true }); } catch (_) { /* this test's own temp */ } }
    }

    console.log("\n3. ⭐⭐⭐ The installed maps, read-only: nothing a correct coast allows today is refused");
    {
      const STEAM = "D:/SteamLibrary/steamapps";
      const GAME = path.join(STEAM, "common", "Hearts of Iron IV"), WS = path.join(STEAM, "workshop", "content", "394360");
      const maps = [];
      const hasMap = (r) => fs.existsSync(path.join(r, "map", "definition.csv")) && fs.existsSync(path.join(r, "map", "provinces.bmp"));
      if (hasMap(GAME)) maps.push({ name: "the base game", root: GAME });
      let ws = []; try { ws = fs.readdirSync(WS).sort(); } catch (_) { ws = []; }
      for (const id of ws) { const r = path.join(WS, id); if (hasMap(r)) maps.push({ name: (/^\s*name\s*=\s*"([^"]*)"/m.exec(read(path.join(r, "descriptor.mod")) || "") || [])[1] || id, root: r }); }
      if (!maps.length) console.log("  SKIP the installed maps: no Hearts of Iron IV install or Workshop map with its own provinces.bmp at " + STEAM);
      let measured = 0;
      for (const M of maps) {
        const provinces = md.parseDefinitionCsv(read(path.join(M.root, "map", "definition.csv")) || "");
        const set = md.landProvincesTouchingSea({ modRoot: M.root, gameRoot: "", dependencyRoots: [], model: { provinces } });
        if (!set) { console.log(`  SKIP ${M.name}: its provinces.bmp could not be read`); continue; }
        const coastalLand = provinces.filter((p) => p.type === "land" && p.coastal);
        const refusedNow = coastalLand.filter((p) => !set.has(p.id)).map((p) => p.id);
        const columnFalseOnTheSea = provinces.filter((p) => p.type === "land" && !p.coastal && set.has(p.id)).length;
        measured++;
        rec(`⭐⭐⭐ ${M.name}: all ${coastalLand.length.toLocaleString()} land provinces whose column says coastal touch the sea on its bitmap (${columnFalseOnTheSea} whose column says inland do too)`,
          coastalLand.length > 0 && refusedNow.length === 0, refusedNow.slice(0, 20));
      }
      console.log(`  ..   (${measured} installed map(s) measured)`);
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
