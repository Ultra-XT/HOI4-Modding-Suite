// ⛔ #the-sprite-map-asked-for-its-roots-per-texture — A SPRITE PARSE ASKS WHERE TO LOOK ONCE PER .gfx FILE, NOT ONCE PER TEXTURE.
//
// parseSpriteMapFromFile resolved every texture with resolveTexturefilePath, which called getAssetRoots(null) for EACH ONE:
// hoi4.exe looked for twice, and the game's dlc\ and integrated_dlc\ folders checked and listed again, before the texture's
// own candidates were even tried. Measured 2026-11-27 on the base game: one cold build of the sprite map made 217,625
// existsSync, 62,544 readdirSync and 31,094 statSync and took 11 to 15 s, with the event loop held up to 2.6 s at a time;
// after a switch to Millennium Dawn it was held 22.1 s of 22.4 s. The server runs in Electron's main process, so the window
// froze with it. Nothing else runs while that synchronous parse does, so the answer cannot change between two of its
// textures: asked once per file, the same build made 464 readdirSync and took about 3 s, and wrote byte-identical caches.
//
// This builds sprite maps from a fixture game (hoi4.exe, two DLC folders and an integrated one), an active mod and a
// dependency, through the real exported getDependencySpriteMap, counts the listings of the game's DLC folders, and holds it to:
//   1. every texture resolves exactly where it did: the .gfx file's own mod first, then the active mod, the game, each DLC
//      folder (dlc\ before integrated_dlc\), then beside the .gfx; .dds is tried on a name with no extension; a texture that
//      is nowhere is left out; nothing else comes in;
//   2. ⭐ where to look is asked ONCE PER FILE, however many textures the file has;
//   3. CONTROLS (no stale store): a DLC folder that appears between two builds is seen by the second, and one that appears
//      between two FILES of one build is seen by the second file.
// BACK-OUT: with the four lines of the fix reverted, the roots are asked once per TEXTURE (134 times for the 134 textures
// here, the DLC folders listed 268 times), and only the count in 2 fails.
//
// Binds no port and starts no server. Every folder server.js writes into — its app data and icon cache, home, the game's user
// folder, Documents, the mods folder, the Workshop — is this test's own temp folder, set before server.js loads, and no
// game install is looked for: the game is the fixture's, by HOI4_ROOT.   Run: node test-the-sprite-map-asks-for-its-roots-once-per-file.js
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-sprite-roots-"));
const APP = path.join(ROOT, "appdata");
const GAME = path.join(ROOT, "game");
const MODS = path.join(ROOT, "mods");
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(ROOT, "home"),
  HOI4_USER_DIR: path.join(ROOT, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(ROOT, "Documents"),
  HOI4_MODS_ROOT: MODS, HOI4_WORKSHOP_ROOT: path.join(ROOT, "workshop"),
  NOVA_TEST_GAME_DETECTION: "off", HOI4_ROOT: GAME,
});
for (const d of ["appdata", "home", "hoi4-user", "Documents", "mods", "workshop"]) fs.mkdirSync(path.join(ROOT, d), { recursive: true });

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700)));
  if (!ok) fails.push(label);
};

// ── the fixture: a game with hoi4.exe and three DLC folders, an active mod, a dependency whose interface\ is parsed
const put = (p, text = "DDS ") => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p; };
put(path.join(GAME, "hoi4.exe"), "not really the game");
const DLC_A = path.join(GAME, "dlc", "dlc001_a"), DLC_B = path.join(GAME, "dlc", "dlc002_b"), IDLC = path.join(GAME, "integrated_dlc", "i001");
for (const d of [DLC_A, DLC_B, IDLC]) fs.mkdirSync(d, { recursive: true });
const MOD = path.join(MODS, "fixture_mod"), DEP = path.join(MODS, "fixture_dep");
const DEP_LATE = path.join(MODS, "fixture_dep_late"), DEP_MID = path.join(MODS, "fixture_dep_mid");
const tex = (name) => "gfx/interface/fixture/" + name;           // a texturefile, as a .gfx writes it
const at = (root, name) => path.join(root, ...tex(name).split("/")); // …and where it is under one root

const N = 120; // textures of the dependency's own; the DLC folders must be listed once for the file, not N times
const sprites = [];
const expected = {};
for (let k = 0; k < N; k++) {
  sprites.push({ name: `GFX_fixture_own_${k}`, texture: tex(`own_${k}.dds`) });
  expected[`gfx_fixture_own_${k}`] = put(at(DEP, `own_${k}.dds`));
}
// [sprite, texturefile, the file it must resolve to (null: none), the other copies it must NOT resolve to]
const special = [
  ["GFX_fixture_in_mod", tex("in_mod.dds"), put(at(MOD, "in_mod.dds"))],
  ["GFX_fixture_in_game", tex("in_game.dds"), put(at(GAME, "in_game.dds"))],
  ["GFX_fixture_in_dlc", tex("in_dlc.dds"), put(at(DLC_B, "in_dlc.dds"))],
  ["GFX_fixture_in_integrated_dlc", tex("in_idlc.dds"), put(at(IDLC, "in_idlc.dds"))],
  ["GFX_fixture_no_ext", tex("no_ext"), put(at(DEP, "no_ext.dds"))],
  ["GFX_fixture_ext_pair", tex("ext_pair"), put(at(DEP, "ext_pair.dds")), [put(at(DEP, "ext_pair.tga"))]],
  ["GFX_fixture_beside", "beside.dds", put(path.join(DEP, "interface", "beside.dds"))],
  ["GFX_fixture_missing", tex("missing.dds"), null],
  // the order of the roots, each against the one after it
  ["GFX_fixture_own_over_mod", tex("own_over_mod.dds"), put(at(DEP, "own_over_mod.dds")), [put(at(MOD, "own_over_mod.dds"))]],
  ["GFX_fixture_mod_over_game", tex("mod_over_game.dds"), put(at(MOD, "mod_over_game.dds")), [put(at(GAME, "mod_over_game.dds"))]],
  ["GFX_fixture_game_over_dlc", tex("game_over_dlc.dds"), put(at(GAME, "game_over_dlc.dds")), [put(at(DLC_A, "game_over_dlc.dds"))]],
  ["GFX_fixture_dlc_over_integrated", tex("dlc_over_idlc.dds"), put(at(DLC_B, "dlc_over_idlc.dds")), [put(at(IDLC, "dlc_over_idlc.dds"))]],
  ["GFX_fixture_root_over_beside", "root_over_beside.dds", put(path.join(GAME, "root_over_beside.dds")), [put(path.join(DEP, "interface", "root_over_beside.dds"))]],
];
for (const [name, t, where] of special) { sprites.push({ name, texture: t }); if (where) expected[name.toLowerCase()] = where; }
const gfx = (list) => "spriteTypes = {\n" + list.map((s) => `\tspriteType = {\n\t\tname = "${s.name}"\n\t\ttexturefile = "${s.texture}"\n\t}\n`).join("") + "}\n";
put(path.join(DEP, "interface", "fixture_big.gfx"), gfx(sprites));
put(path.join(DEP, "interface", "fixture_small.gfx"), gfx([{ name: "GFX_fixture_small", texture: tex("own_0.dds") }]));
expected.gfx_fixture_small = at(DEP, "own_0.dds");
const TEXTURES = sprites.length + 1;

// ── count every listing of the game's two DLC parent folders (server.js calls fs.readdirSync through the module object)
const norm = (p) => path.resolve(String(p || "")).toLowerCase();
const DLC_PARENTS = new Set([norm(path.join(GAME, "dlc")), norm(path.join(GAME, "integrated_dlc"))]);
let dlcListings = 0;
const realReaddir = fs.readdirSync;
fs.readdirSync = function countedReaddir(p, ...rest) { if (DLC_PARENTS.has(norm(p))) dlcListings++; return realReaddir.call(this, p, ...rest); };
// …and let a test make a folder appear at the moment a given .gfx file is read
const realReadFile = fs.readFileSync;
let onGfxRead = null;
fs.readFileSync = function hookedReadFile(p, ...rest) {
  if (onGfxRead && typeof p === "string" && /\.gfx$/i.test(p)) { try { onGfxRead(p); } catch (_) { /* the hook is the test's */ } }
  return realReadFile.call(this, p, ...rest);
};

const S = require("./server.js");

(async () => {
  try {
    rec("THE CONTROL: the game this process reads is the fixture's", norm(S.resolveHoi4GameRoot()) === norm(GAME), S.resolveHoi4GameRoot());
    rec("THE CONTROL: the icon cache is this test's own", norm(S.ICON_CACHE_DIR).startsWith(norm(ROOT) + path.sep), S.ICON_CACHE_DIR);
    S.setActiveRoot(MOD);
    dlcListings = 0;
    const roots = S.getAssetRoots(null);
    const perLookup = dlcListings;
    rec("THE CONTROL: where to look is the active mod, the game, then its DLC folders, dlc\\ before integrated_dlc\\",
      JSON.stringify(roots.slice(0, 2).map(norm)) === JSON.stringify([MOD, GAME].map(norm))
        && roots.length === 5 && roots.slice(2, 4).map(norm).sort().join("|") === [DLC_A, DLC_B].map(norm).sort().join("|") && norm(roots[4]) === norm(IDLC),
      roots);
    rec("THE CONTROL: one lookup lists the 2 DLC folders once each, and the counter sees it", perLookup === 2, perLookup);

    S._depSpriteMapCache.clear();
    dlcListings = 0;
    const map = S.getDependencySpriteMap([DEP], false) || {};
    const listed = dlcListings;

    console.log("\n1. every texture resolves where it did");
    const wrong = Object.keys(expected).filter((k) => norm(map[k]) !== norm(expected[k]));
    rec(`⭐⭐ all ${Object.keys(expected).length} sprites resolve to the expected file (own mod, active mod, game, DLC, integrated DLC, .dds added, beside the .gfx)`,
      wrong.length === 0, wrong.slice(0, 5).map((k) => `${k}: ${map[k]} (want ${expected[k]})`));
    const shadowed = special.filter((s) => s[3] && s[3].some((other) => norm(map[s[0].toLowerCase()]) === norm(other))).map((s) => s[0]);
    rec("⭐ where a texture is in two places, the earlier root wins (own mod > active mod > game > DLC > integrated DLC; any root > beside the .gfx; .dds > .tga)",
      shadowed.length === 0, shadowed);
    rec("⭐ a texture that is nowhere is left out", !Object.prototype.hasOwnProperty.call(map, "gfx_fixture_missing"), map.gfx_fixture_missing);
    rec("…and nothing else came in", Object.keys(map).length === Object.keys(expected).length, Object.keys(map).length);
    rec("…and every path is absolute", Object.values(map).every((v) => path.isAbsolute(String(v))), Object.values(map).find((v) => !path.isAbsolute(String(v))));

    console.log("\n2. where to look is asked once per .gfx file");
    const lookups = perLookup ? listed / perLookup : NaN;
    rec(`⭐⭐⭐ ${TEXTURES} textures in 2 files asked where to look ${lookups} times (the DLC folders listed ${listed} times): once per file`,
      lookups === 2, { listed, lookups });

    console.log("\n3. CONTROLS: no stale store");
    put(path.join(DEP_LATE, "interface", "late.gfx"), gfx([{ name: "GFX_fixture_late_dlc", texture: tex("late.dds") }]));
    const late = put(at(path.join(GAME, "dlc", "dlc003_late"), "late.dds"));
    S._depSpriteMapCache.clear();
    const map2 = S.getDependencySpriteMap([DEP_LATE], false) || {};
    rec("⭐ a DLC folder that appeared after the first build is seen by the next", norm(map2.gfx_fixture_late_dlc) === norm(late), map2);

    put(path.join(DEP_MID, "interface", "a_first.gfx"), gfx([{ name: "GFX_fixture_mid_first", texture: tex("mid_first.dds") }]));
    put(at(DEP_MID, "mid_first.dds"));
    put(path.join(DEP_MID, "interface", "b_second.gfx"), gfx([{ name: "GFX_fixture_mid_second", texture: tex("mid_second.dds") }]));
    const midDir = path.join(GAME, "dlc", "dlc004_mid");
    let madeAt = "";
    onGfxRead = (p) => { if (/b_second\.gfx$/i.test(p) && !madeAt) { put(at(midDir, "mid_second.dds")); madeAt = p; } };
    S._depSpriteMapCache.clear();
    const map3 = S.getDependencySpriteMap([DEP_MID], false) || {};
    onGfxRead = null;
    rec("(the folder was made as the second file was read, after the first was parsed)", !!madeAt && norm(map3.gfx_fixture_mid_first) === norm(at(DEP_MID, "mid_first.dds")), { madeAt, map3 });
    rec("⭐ a DLC folder that appeared between two FILES of one build is seen by the second file", norm(map3.gfx_fixture_mid_second) === norm(at(midDir, "mid_second.dds")), map3);
  } catch (e) {
    rec("HARNESS ERROR", false, String((e && e.stack) || e));
  } finally {
    fs.readdirSync = realReaddir;
    fs.readFileSync = realReadFile;
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) { /* a temp fixture of this test's own */ }
  }
  console.log(`\n=== the sprite map asks for its roots once per file: ${checks} checks, ${fails.length} failed ===`);
  if (fails.length) console.log("FAILED: " + fails.join(" | "));
  process.exit(fails.length ? 1 : 0);
})();
