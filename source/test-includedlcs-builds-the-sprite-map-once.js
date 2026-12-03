// ⛔ #includeDlcs-builds-the-same-map — A PICTURE LOOKUP AFTER THE PICKER READS NO .gfx FILE AGAIN.
//
// The sprite-map builders take an includeDlcs flag, and nothing that builds the map reads it: it reaches
// resolveTexturefilePath, which never looks at it, and every other use was a cache key or a fingerprint. So the
// includeDlcs=true map was the false map built a second time, cold, under a key of its own. The pages ask for both:
// the National spirits page lists its pictures with /api/ideas/sprites (false), then shows each with
// /api/ideas/sprite-url (true), and Events, Decisions, Characters (portraits) and /api/mod/warm-sprites do the same, as
// did the startup warm's last atlas step. Measured 2026-11-28 on the base game and nine installed mods: the second
// build cost as much as the first (on an add-on over six mods, 30 s of a 160,779-sprite dependency map, again), and
// all 22 true/false pairs of static, mod and dependency maps held the same sprites, in the same order, with the same
// files and names. Every builder now answers both from the includeDlcs=false map: its keys, fingerprints and files.
//
// This stands the server up in this process on a fixture (a game with a DLC and an integrated DLC, an add-on over a
// base mod, a second mod), asks what the pages ask, with the fields they send (public/ideas.js, events.js,
// characters.js: modPath, and key), counts the .gfx files each request reads, and holds it to:
//   0. the premise, read from server.js: the parse never reads includeDlcs, it only passes it on. If that ever
//      changes, the two maps can differ and this normalisation must go;
//   1. the picker's list (includeDlcs=false) reads each .gfx file once;
//   2. ⭐ the picture lookup after it (includeDlcs=true) reads none, and answers from the same map;
//   3. the portrait picker (true) reads none; the dependency map is one object for both flags;
//   4. ⭐ one cache file per map, under the includeDlcs=false names caches already on disk carry;
//   5. ⭐ the other order: a lookup first, then the list, reads each .gfx file once in all.
// BACK-OUT: with the four `includeDlcs = false;` lines taken out, 2, 3's dependency check, 4 and 5 fail.
//
// Binds port 0 (the OS picks it), so it claims none. Every folder server.js writes into — its app data and icon cache,
// home, the game's user folder, Documents, the mods folder, the Workshop — is this test's own temp folder, set before
// server.js loads; the game is the fixture's, by HOI4_ROOT, and none is looked for.
// Run: node test-includedlcs-builds-the-sprite-map-once.js
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const crypto = require("crypto");
const { maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-dlc-sprite-map-"));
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

// ── the fixture
const put = (p, text = "DDS ") => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p; };
const sprite = (name, texture) => `\tspriteType = {\n\t\tname = "${name}"\n\t\ttexturefile = "${texture}"\n\t}\n`;
const GFX_FILES = [];
const gfxFile = (p, list) => { GFX_FILES.push(put(p, "spriteTypes = {\n" + list.map(([n, t]) => sprite(n, t)).join("") + "}\n")); };
put(path.join(GAME, "hoi4.exe"), "not really the game");
const DLC = path.join(GAME, "dlc", "dlc001_fixture"), IDLC = path.join(GAME, "integrated_dlc", "i001_fixture");
const BASE = path.join(MODS, "fixture_base"), MOD = path.join(MODS, "fixture_addon"), MOD2 = path.join(MODS, "fixture_other");
const idea = (root, name) => put(path.join(root, "gfx", "interface", "ideas", name + ".dds"));
const want = {
  game: idea(GAME, "fixture_game"), dlc: idea(DLC, "fixture_dlc"), idlc: idea(IDLC, "fixture_idlc"),
  base: idea(BASE, "fixture_base"), mod: idea(MOD, "fixture_mod"), mod2: idea(MOD2, "fixture_mod2"),
  leader: put(path.join(GAME, "gfx", "leaders", "fixture_leader.dds")),
};
gfxFile(path.join(GAME, "interface", "fixture_game.gfx"), [
  ["GFX_idea_fixture_game", "gfx/interface/ideas/fixture_game.dds"], ["GFX_portrait_fixture_leader", "gfx/leaders/fixture_leader.dds"]]);
gfxFile(path.join(DLC, "interface", "fixture_dlc.gfx"), [["GFX_idea_fixture_dlc", "gfx/interface/ideas/fixture_dlc.dds"]]);
gfxFile(path.join(IDLC, "interface", "fixture_idlc.gfx"), [["GFX_idea_fixture_idlc", "gfx/interface/ideas/fixture_idlc.dds"]]);
put(path.join(BASE, "descriptor.mod"), 'name="Fixture Base"\nsupported_version="1.*"\n');
gfxFile(path.join(BASE, "interface", "fixture_base.gfx"), [["GFX_idea_fixture_base", "gfx/interface/ideas/fixture_base.dds"]]);
put(path.join(MOD, "descriptor.mod"), 'name="Fixture Add-on"\nsupported_version="1.*"\ndependencies = {\n\t"Fixture Base"\n}\n');
gfxFile(path.join(MOD, "interface", "fixture_mod.gfx"), [["GFX_idea_fixture_mod", "gfx/interface/ideas/fixture_mod.dds"]]);
const FIRST_FILES = GFX_FILES.length; // the game's three, the base mod's, the add-on's
put(path.join(MOD2, "descriptor.mod"), 'name="Fixture Other"\nsupported_version="1.*"\n');
gfxFile(path.join(MOD2, "interface", "fixture_mod2.gfx"), [["GFX_idea_fixture_mod2", "gfx/interface/ideas/fixture_mod2.dds"]]);

// ── count the .gfx files read (parseSpriteMapFromFile reads each through fs.readFileSync on the module object)
let gfxReads = [];
let counting = false;
const realReadFile = fs.readFileSync;
fs.readFileSync = function countedReadFile(p, ...rest) {
  if (counting && typeof p === "string" && /\.gfx$/i.test(p)) gfxReads.push(p);
  return realReadFile.call(this, p, ...rest);
};

const S = require("./server.js");
const norm = (p) => path.resolve(String(p || "")).toLowerCase();
const sha1 = (s) => crypto.createHash("sha1").update(s).digest("hex");

function get(port, p) {
  return new Promise((resolve) => {
    http.get({ host: "127.0.0.1", port, path: p }, (res) => {
      const b = [];
      res.on("data", (c) => b.push(c));
      res.on("end", () => { let json = null; try { json = JSON.parse(Buffer.concat(b).toString("utf8")); } catch (_) { /* reported below */ } resolve({ status: res.statusCode, json }); });
    }).on("error", (e) => resolve({ status: 0, json: { error: String(e.message) } }));
  });
}
// ask, and count the .gfx files read while it was answered
async function ask(port, p) {
  gfxReads = [];
  counting = true;
  const r = await get(port, p);
  counting = false;
  return Object.assign(r, { reads: gfxReads.slice() });
}
const pictureOf = (r) => { try { return new URLSearchParams(String(r.json.url).split("?")[1] || "").get("path") || ""; } catch (_) { return ""; } };
const keys = (r) => ((r.json && r.json.sprites) || []).map((s) => s.key);

(async () => {
  let h = null;
  try {
    console.log("0. the premise: the parse never reads includeDlcs, it only passes it on");
    {
      const code = maskJsLiterals(realReadFile(path.join(__dirname, "server.js"), "utf8"));
      const body = (name) => { const at = code.indexOf(`function ${name}(`); const b = at === -1 ? null : jsBodyAt(code, at); return b ? code.slice(b[0] + 1, b[1]) : null; };
      const resolveBody = body("resolveTexturefilePath"), parseBody = body("parseSpriteMapFromFile");
      rec("(both functions are found)", resolveBody !== null && parseBody !== null, { resolve: resolveBody !== null, parse: parseBody !== null });
      const uses = (b) => (String(b || "").match(/\bincludeDlcs\b/g) || []).length;
      rec("⭐ resolveTexturefilePath never reads includeDlcs", resolveBody !== null && uses(resolveBody) === 0, uses(resolveBody));
      rec("⭐ parseSpriteMapFromFile's one use of it hands it to resolveTexturefilePath", parseBody !== null && uses(parseBody) === 1
        && /resolveTexturefilePath\([^;]*\bincludeDlcs\b/.test(parseBody), uses(parseBody));
    }

    rec("THE CONTROL: the game this process reads is the fixture's", norm(S.resolveHoi4GameRoot()) === norm(GAME), S.resolveHoi4GameRoot());
    rec("THE CONTROL: the icon cache is this test's own", norm(S.ICON_CACHE_DIR).startsWith(norm(ROOT) + path.sep), S.ICON_CACHE_DIR);
    rec("THE CONTROL: the add-on's base mod is found", JSON.stringify(S.resolveDependencyRootsForAssets(MOD).map(norm)) === JSON.stringify([norm(BASE)]),
      S.resolveDependencyRootsForAssets(MOD));
    h = await S.startServer({ port: 0, allowPortFallback: true, deferWarm: true });
    const port = h.port;
    S.setActiveRoot(MOD);
    const q = encodeURIComponent(MOD);

    console.log("\n1. the National spirits list (includeDlcs=false), cold");
    const list = await ask(port, `/api/ideas/sprites?modPath=${q}`);
    const listed = keys(list).map((k) => k.toLowerCase());
    rec("it answers, with the pictures of the add-on, its base mod, the game, its DLC and its integrated DLC",
      list.status === 200 && ["mod", "base", "game", "dlc", "idlc"].every((w) => listed.includes(`gfx_idea_fixture_${w}`)), { status: list.status, listed });
    rec(`it reads each of the ${FIRST_FILES} .gfx files once`, list.reads.length === FIRST_FILES && new Set(list.reads.map(norm)).size === FIRST_FILES, list.reads);

    console.log("\n2. ⭐ the picture lookup after it (includeDlcs=true)");
    const look = await ask(port, `/api/ideas/sprite-url?key=${encodeURIComponent("GFX_idea_fixture_dlc")}&modPath=${q}`);
    rec("it answers with the DLC's picture", look.status === 200 && norm(pictureOf(look)) === norm(want.dlc), look.json);
    rec("⭐⭐⭐ …and reads no .gfx file: it is the map the list built", look.reads.length === 0, look.reads);
    const lookBase = await ask(port, `/api/ideas/sprite-url?key=${encodeURIComponent("GFX_idea_fixture_base")}&modPath=${q}`);
    rec("a base-mod picture too, reading nothing", lookBase.status === 200 && norm(pictureOf(lookBase)) === norm(want.base) && lookBase.reads.length === 0, { json: lookBase.json, reads: lookBase.reads });

    console.log("\n3. the portrait picker (includeDlcs=true) and the dependency map");
    const portraits = await ask(port, `/api/sprites?type=portrait&modPath=${q}`);
    rec("the portrait picker lists the game's portrait and reads no .gfx file",
      portraits.status === 200 && keys(portraits).some((k) => k.toLowerCase() === "gfx_portrait_fixture_leader") && portraits.reads.length === 0,
      { status: portraits.status, keys: keys(portraits), reads: portraits.reads });
    counting = true; gfxReads = [];
    const depTrue = S.getDependencySpriteMap([BASE], true), depFalse = S.getDependencySpriteMap([BASE], false);
    counting = false;
    rec("⭐ the dependency map is one object for both flags, and reading it again reads nothing", depTrue === depFalse && gfxReads.length === 0,
      { same: depTrue === depFalse, reads: gfxReads });

    console.log("\n4. ⭐ one cache file per map, under the names caches already on disk carry");
    const staticRoots = S.getAssetRoots(MOD).filter((r) => r !== MOD);
    const wantFiles = [
      `spritemap_static_${sha1(`false|${staticRoots.join("|")}`)}.json`,
      `spritemap_mod_${sha1(`${MOD}|false`)}.json`,
      `spritemap_dep_${sha1(`false|${BASE}`)}.json`,
    ].sort();
    let have = [];
    try { have = fs.readdirSync(S.ICON_CACHE_DIR).filter((n) => /^spritemap_/.test(n)).sort(); } catch (e) { have = [String(e.code)]; }
    rec("⭐⭐ the cache holds the includeDlcs=false static, mod and dependency maps, and nothing else", JSON.stringify(have) === JSON.stringify(wantFiles), { have, want: wantFiles });

    console.log("\n5. ⭐ the other order: a picture lookup first, then the list");
    S.setActiveRoot(MOD2);
    const q2 = encodeURIComponent(MOD2);
    const look2 = await ask(port, `/api/ideas/sprite-url?key=${encodeURIComponent("GFX_idea_fixture_mod2")}&modPath=${q2}`);
    rec("the lookup answers with the mod's picture, reading its one .gfx file (the game's map is built already)",
      look2.status === 200 && norm(pictureOf(look2)) === norm(want.mod2) && look2.reads.length === 1, { json: look2.json, reads: look2.reads });
    const list2 = await ask(port, `/api/ideas/sprites?modPath=${q2}`);
    rec("⭐⭐ the list after it reads no .gfx file", list2.status === 200 && keys(list2).some((k) => k.toLowerCase() === "gfx_idea_fixture_mod2") && list2.reads.length === 0,
      { status: list2.status, reads: list2.reads });
  } catch (e) {
    rec("HARNESS ERROR", false, String((e && e.stack) || e));
  } finally {
    counting = false;
    if (h) { try { await h.close(); } catch (_) { /* closing */ } }
    fs.readFileSync = realReadFile;
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) { /* a temp fixture of this test's own */ }
  }
  console.log(`\n=== includeDlcs builds the sprite map once: ${checks} checks, ${fails.length} failed ===`);
  if (fails.length) console.log("FAILED: " + fails.join(" | "));
  process.exit(fails.length ? 1 : 0);
})();
