// ⛔ #a-game-copy-not-in-use-is-still-the-game — EVERY COPY OF THE GAME IS THE GAME'S, NOT ONLY THE ONE NOVA READS FROM.
//
// The write guards compared their target with resolveHoi4GameRoot() alone: checkActiveRootNotGameRoot, which about 100 write
// routes ask of their mod folder, and assertPathNotInGameRoot, which every safeModWrite asks of its file. So the copy in use was
// protected and every other copy was an ordinary folder. Measured by the 1.0.8 triage (LOW 7), on fixtures: with the Steam game
// in use, a spirit granted with modPath = the Steam game answered 400 "Cannot write directly to the vanilla Hearts of Iron IV
// directory"; after the modder chose another copy on Home (home.js's own POST), the same request answered 200 ok, and the Steam
// game's own history/countries/GER - Germany.txt gained `add_ideas = { probe_spirit }` — a file every mod, and vanilla play,
// loads. A maker whose mod list still holds the old "Vanilla" entry sends exactly that request.
//
// Every game is a fixture in one temp folder: a Steam folder whose library holds the game (S), found by detection through
// NOVA_TEST_GAME_DETECTION=steam=<that folder>; a pinned copy (P), chosen in an earlier session (its choice saved before
// server.js loads); and a copy no part of Nova is told of (X). The mods are in a mods folder of the test's own, and the server
// listens on a free port.
//   1. ⭐⭐ the earlier session's choice is in use and Steam's game was never served here: both guards still refuse Steam's;
//   2. control: with Steam's game in use, a write aimed at it is refused, as it always was;
//   3. ⭐⭐⭐ the triage's own steps: the modder chooses P on Home, then the same request aims at Steam's game: refused, and its
//      Germany is byte for byte as it was; the path-based guard, and safeModWrite through it, refuse a file inside it;
//   4. ⭐⭐ X, a copy Nova was never told of (hoi4.exe, no descriptor.mod), is refused too: the program is the marker;
//   5. no false refusal: the real mod still writes, and so does a mod that holds a hoi4.exe AND its descriptor.mod;
//   6. the map page's flag says vanilla for each folder the guards refuse, and not for the mod;
//   7. ⭐⭐ "Let Nova find it" (the choice cleared): P, served earlier in this process, is still refused;
//   8. ⭐⭐⭐ the path-based guard reads the program too (review of 3fe2b63d): the focus editor writes the path it loaded, so with X
//      the session's mod (as main.js makes the remembered one) its own load and save rewrote X's germany.txt and answered ok, while
//      the guard of the ~100 routes refused X. Now refused, its autosave snapshot too, and safeModWrite. No false refusal: a tree
//      still saves in the real mod, in the mod that holds an exe, and in a mod kept inside X (the walk stops at the first
//      descriptor.mod, as 1.0.7 did); a loose folder inside X, which the path guard refuses, is vanilla to the map page too.
"use strict";
// ⛔ #a-test-that-chooses-a-game-keeps-it-to-itself — FIRST, before any of Nova's modules: this file's own server is told about the
// Game folder, and a choice saved in the run's one app-data folder would stand in front of every other test's HOI4_ROOT. Its app
// data is its own (testlib-own-app-data.js; test-a-test-that-chooses-a-game-keeps-it-to-itself.js holds every such file to this).
require("./testlib-own-app-data.js");
// #a-bare-test-run-writes-into-the-real-app-data — FIRST: run bare, server.js's app data is a sandbox.
require("./safe-write.js");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

let pass = 0, fail = 0;
const failedChecks = [];   // named again at the end: the runner shows only a failing file's last lines
const ok = (c, m, x) => {
  if (c) { pass++; console.log("  ok   " + m); }
  else { fail++; failedChecks.push(m); console.log("  FAIL " + m + (x !== undefined ? "   -> " + JSON.stringify(x).slice(0, 700) : "")); }
};
const same = (a, b) => !!a && !!b && path.resolve(String(a)).toLowerCase() === path.resolve(String(b)).toLowerCase();
const sha = (p) => { try { return crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex"); } catch (_) { return null; } };
const throws = (fn) => { try { fn(); return ""; } catch (e) { return String((e && e.message) || e); } };

const T = fs.mkdtempSync(path.join(os.tmpdir(), "nova-game-copy-not-in-use-"));
const write = (p, text) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p; };
const GER = "capital = 1\nset_technology = {\n\tinfantry_weapons = 1\n}\n";
const CSV = ["0;0;0;0;land;false;unknown;0", "1;1;1;1;land;false;plains;1", "2;2;2;2;land;false;plains;1", "3;3;3;3;sea;false;ocean;0"].join("\n") + "\n";
/** A base game of the test's own: the program, its version, Germany's history (tagged with which copy it is) and a tiny map. */
const makeGame = (dir, tag) => {
  write(path.join(dir, "hoi4.exe"), "MZ");
  write(path.join(dir, "launcher-settings.json"), JSON.stringify({ gameId: "hoi4", rawVersion: "1.20.0.0", version: "v1.20.0.0" }));
  write(path.join(dir, "history", "countries", "GER - Germany.txt"), `# ${tag}\n` + GER);
  write(path.join(dir, "common", "country_tags", "00_countries.txt"), 'GER = "countries/Germany.txt"\n');
  write(path.join(dir, "common", "countries", "Germany.txt"), "graphical_culture = western_european_gfx\ncolor = { 1 2 3 }\n");
  write(path.join(dir, "map", "definition.csv"), CSV);
  write(path.join(dir, "history", "states", "1-Base.txt"), 'state = { id = 1 name = "STATE_1" provinces = { 1 2 } history = { owner = GER } }\n');
  return dir;
};
const STEAM = path.join(T, "Steam");
const GAME_S = makeGame(path.join(STEAM, "steamapps", "common", "Hearts of Iron IV"), "steam");
write(path.join(STEAM, "steamapps", "appmanifest_394360.acf"), '"AppState"\n{\n\t"appid"\t\t"394360"\n\t"installdir"\t\t"Hearts of Iron IV"\n}\n');
const GAME_P = makeGame(path.join(T, "Pinned", "HOI4 copy"), "pinned");
// Not chosen, not HOI4_ROOT, not in the fixture Steam's library: the copy a page could remember from a session long gone.
const GAME_X = makeGame(path.join(T, "Old", "HOI4 1.12"), "never told");
// A mod kept inside Steam's game folder: the path-based guard has always refused it while that copy is in use.
const INSIDER = path.join(GAME_S, "mod", "insider");
write(path.join(INSIDER, "descriptor.mod"), 'version="1.0"\nname="Insider"\nsupported_version="1.20.*"\n');
const MODS = path.join(T, "mods");
const MOD = path.join(MODS, "real_mod");
write(path.join(MOD, "descriptor.mod"), 'version="1.0"\nname="Real Mod"\nsupported_version="1.20.*"\n');
// A mod that holds a copy of the program (a total conversion started from a copy of the whole game) keeps its descriptor.mod.
const MOD_EXE = path.join(MODS, "mod_with_an_exe");
write(path.join(MOD_EXE, "descriptor.mod"), 'version="1.0"\nname="Mod With An Exe"\nsupported_version="1.20.*"\n');
write(path.join(MOD_EXE, "hoi4.exe"), "MZ");
write(path.join(MOD_EXE, "history", "countries", "GER - Germany.txt"), "# the mod's own\n" + GER);
// The focus editor's trees (section 8): in X, in the real mod, in the mod that holds an exe, and in a mod kept inside X; and a
// loose folder inside X, with no descriptor.mod, which is X's own.
const FOCUS = "focus_tree = {\n\tid = ger_focus\n\tcountry = { factor = 0 modifier = { add = 10 tag = GER } }\n\tfocus = {\n\t\tid = GER_a\n\t\tx = 1\n\t\ty = 0\n\t\tcost = 10\n\t}\n}\n";
const treeIn = (dir) => write(path.join(dir, "common", "national_focus", "germany.txt"), FOCUS);
const TREE_X = treeIn(GAME_X);
const TREE_MOD = treeIn(MOD);
const TREE_MOD_EXE = treeIn(MOD_EXE);
const KEPT_IN_X = path.join(GAME_X, "mod", "kept");
write(path.join(KEPT_IN_X, "descriptor.mod"), 'version="1.0"\nname="Kept In X"\nsupported_version="1.20.*"\n');
const TREE_KEPT = treeIn(KEPT_IN_X);
const LOOSE_IN_X = path.join(GAME_X, "mod", "loose");
fs.mkdirSync(LOOSE_IN_X, { recursive: true });
for (const d of ["home", "hoi4-user", "Documents"]) fs.mkdirSync(path.join(T, d), { recursive: true });
Object.assign(process.env, {
  NOVA_HOME_DIR: path.join(T, "home"), HOI4_USER_DIR: path.join(T, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(T, "Documents"),
  HOI4_MODS_ROOT: MODS, NOVA_TEST_GAME_DETECTION: `steam=${STEAM}`,
});
delete process.env.HOI4_ROOT;
delete process.env.HOI4_WORKSHOP_ROOT;
// The earlier session's choice of P, as setGameFolderChoice saves it (the real spelling), in this process's own app data.
const SW = require("./safe-write.js");
write(path.join(SW.NOVA_APP_DATA_DIR, "game-folder.json"), JSON.stringify({ path: fs.realpathSync.native(GAME_P), at: Date.now() }));
const S = require("./server.js");

let server = null;
(async () => {
  try {
    const app = S.createApp();
    server = await new Promise((res, rej) => { const s = app.listen(0, "127.0.0.1", () => res(s)); s.once("error", rej); });
    const base = `http://127.0.0.1:${server.address().port}`;
    const send = async (method, url, body) => {
      const init = body === undefined ? { method } : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
      const r = await fetch(base + url, init);
      let d = null;
      try { d = await r.json(); } catch (_) { d = null; }
      return { status: r.status, d: d || {} };
    };
    const gerOf = (dir) => path.join(dir, "history", "countries", "GER - Germany.txt");
    // owner-bridge.js's own request, which spirits, decisions and characters are written through: { tag, itemId, itemType, active,
    // modPath }. Each grants a spirit of its own, so a request that gets through always changes the folder's Germany.
    let granted = 0;
    const grant = async (modPath) => {
      const was = sha(gerOf(modPath));
      const r = await send("POST", "/api/history/set-startup", { tag: "GER", itemId: `probe_spirit_${++granted}`, itemType: "spirit", active: true, modPath });
      return Object.assign(r, { untouched: sha(gerOf(modPath)) === was });
    };
    const choose = (p) => send("POST", "/api/settings/game-folder", { path: p });   // home.js's body ("" is its Clear)
    const refusedAsTheGame = (r) => r.status === 400 && /vanilla Hearts of Iron IV directory/.test(String(r.d.error || "")) && r.untouched;
    const before = { S: sha(gerOf(GAME_S)), P: sha(gerOf(GAME_P)), X: sha(gerOf(GAME_X)) };
    const guardSays = (dir) => throws(() => S.checkActiveRootNotGameRoot(dir));
    const pathGuardSays = (file) => throws(() => S.assertPathNotInGameRoot(file));
    const probeFile = path.join(GAME_S, "common", "nova_should_never_write_here.txt");

    console.log("\n1. ⭐⭐ an earlier session chose the pinned copy: Steam's game was never served here, and is still the game");
    let rep = (await send("GET", "/api/settings/game-folder")).d;
    ok(rep.found === true && same(rep.path, GAME_P) && rep.source === "choice", "(the saved choice, the pinned copy, is in use)", { path: rep.path, source: rep.source });
    const list = (await send("GET", "/api/mods/list")).d;
    const vanillaRows = (list.mods || []).filter((m) => m.isVanilla).map((m) => m.path);
    ok(vanillaRows.length === 1 && same(vanillaRows[0], GAME_P),
      "(the mod list's Vanilla entry names the pinned copy: a page that kept the old entry holds Steam's path)", vanillaRows);
    const s1 = await grant(GAME_S);
    ok(refusedAsTheGame(s1), "⭐⭐ a spirit granted with modPath = Steam's game is refused, and its Germany is as it was", s1);
    ok(/vanilla/.test(pathGuardSays(gerOf(GAME_S))), "⭐⭐ …and the path-based guard refuses its Germany: detection's record of Steam is protected", pathGuardSays(gerOf(GAME_S)));

    console.log("\n2. control: with Steam's game in use, a write aimed at it is refused");
    const clear1 = await choose("");
    ok(clear1.status === 200 && same(clear1.d.path, GAME_S) && clear1.d.source === "steam", "(the choice cleared: detection's Steam game is in use)", clear1.d);
    const s2 = await grant(GAME_S);
    ok(refusedAsTheGame(s2), "CONTROL: a spirit granted into the copy in use is refused, as it always was", s2);

    console.log("\n3. ⭐⭐⭐ the triage's own steps: choose the pinned copy on Home, then aim the same request at Steam's game");
    const setP = await choose(GAME_P);
    ok(setP.status === 200 && same(setP.d.path, GAME_P) && setP.d.source === "choice", "the modder chooses the pinned copy", setP.d);
    const s3 = await grant(GAME_S);
    ok(s3.status === 400 && /vanilla Hearts of Iron IV directory/.test(String(s3.d.error || "")),
      "⭐⭐⭐ the request is refused: Steam's game is not a mod because another copy is in use", s3);
    ok(s3.untouched, "⭐⭐⭐ …and Steam's Germany is byte for byte as it was", fs.readFileSync(gerOf(GAME_S), "utf8"));
    ok(/vanilla/.test(guardSays(GAME_S)), "⭐⭐ checkActiveRootNotGameRoot refuses Steam's game, for the ~100 routes that ask it", guardSays(GAME_S));
    ok(/vanilla/.test(pathGuardSays(gerOf(GAME_S))), "⭐⭐ assertPathNotInGameRoot refuses a file inside it", pathGuardSays(gerOf(GAME_S)));
    const w = throws(() => SW.safeModWrite(probeFile, "no", "a-game-copy-not-in-use"));
    ok(/vanilla Hearts of Iron IV directory/.test(w) && !fs.existsSync(probeFile), "⭐⭐ …so safeModWrite writes nothing into it", { error: w, created: fs.existsSync(probeFile) });
    const p3 = await grant(GAME_P);
    ok(refusedAsTheGame(p3), "CONTROL: …and the copy in use is refused as before", p3);
    const kept = S.gameFoldersToProtect();
    ok(kept.some((g) => same(g, GAME_S)) && kept.some((g) => same(g, GAME_P)), "(both copies are among the folders the guards protect)", kept);

    console.log("\n4. ⭐⭐ a copy Nova was never told of is refused too: hoi4.exe is the marker, never a list");
    ok(!S.gameFoldersToProtect().some((g) => same(g, GAME_X)), "(that copy is in no list: not chosen, not HOI4_ROOT, not Steam's)", S.gameFoldersToProtect());
    const x4 = await grant(GAME_X);
    ok(refusedAsTheGame(x4), "⭐⭐ a spirit granted into it is refused, and its Germany is as it was", x4);

    console.log("\n5. no false refusal: the mods still write");
    const m5 = await grant(MOD);
    ok(m5.status === 200 && m5.d.ok === true && !m5.untouched, "the real mod still takes the spirit", m5);
    ok(fs.existsSync(gerOf(MOD)) && /probe_spirit_\d+/.test(fs.readFileSync(gerOf(MOD), "utf8")), "…into its own Germany (copied from the copy in use)", fs.existsSync(gerOf(MOD)));
    ok(guardSays(MOD) === "" && pathGuardSays(gerOf(MOD)) === "", "…and neither guard refuses the real mod", [guardSays(MOD), pathGuardSays(gerOf(MOD))]);
    const e5 = await grant(MOD_EXE);
    ok(e5.status === 200 && e5.d.ok === true && !e5.untouched && /probe_spirit_\d+/.test(fs.readFileSync(gerOf(MOD_EXE), "utf8")),
      "⭐ a mod that holds a hoi4.exe AND its descriptor.mod still writes", e5);

    console.log("\n6. the map page's flag says vanilla wherever the guards refuse (#the-map-page-guessed-at-vanilla-from-a-substring)");
    const flag = async (dir) => { const r = await send("GET", "/api/map/model?modPath=" + encodeURIComponent(dir)); return r.d.ok === true ? r.d.isVanilla : `answered ${r.status} ${r.d.error || ""}`; };
    ok((await flag(MOD)) === false, "the real mod: not vanilla", await flag(MOD));
    ok((await flag(GAME_P)) === true, "CONTROL: the copy in use: vanilla, as before", await flag(GAME_P));
    ok((await flag(GAME_S)) === true, "⭐⭐ Steam's game, not in use: vanilla, so the page asks before it saves there", await flag(GAME_S));
    ok((await flag(GAME_X)) === true, "⭐ the copy Nova was never told of: vanilla", await flag(GAME_X));
    ok((await flag(INSIDER)) === true && /vanilla/.test(pathGuardSays(path.join(INSIDER, "history", "states", "2-New.txt"))),
      "⭐ a mod kept inside Steam's game folder: vanilla, and the path-based guard refuses its files, as it does in the copy in use", [await flag(INSIDER), pathGuardSays(path.join(INSIDER, "history", "states", "2-New.txt"))]);

    console.log("\n7. ⭐⭐ \"Let Nova find it\": the pinned copy, served earlier in this process, is still the game");
    const clear2 = await choose("");
    ok(clear2.status === 200 && same(clear2.d.path, GAME_S), "(the choice cleared: Steam's game is in use again)", clear2.d);
    const p7 = await grant(GAME_P);
    ok(refusedAsTheGame(p7), "⭐⭐ a spirit granted into the pinned copy is refused, and its Germany is as it was", p7);
    ok(/vanilla/.test(pathGuardSays(gerOf(GAME_P))), "⭐⭐ …and the path-based guard refuses a file inside it", pathGuardSays(gerOf(GAME_P)));

    console.log("\n8. ⭐⭐⭐ the path-based guard reads the program too: the focus editor writes the path it loaded");
    const breathe = () => new Promise((r) => setTimeout(r, 200));   // /api/load and /api/save each take one request per 120 ms
    let saves = 0;
    // app.js's own bodies: loadFile sends { path }; saveFileWithOptions sends { path, content, baseFingerprint, createBackup,
    // backupReason, snapshot }, the fingerprint being the loaded text's, and an autosave snapshot createBackup false, snapshot true.
    const focusSave = async (file, snapshot = false) => {
      await breathe();
      const load = await send("POST", "/api/load", { path: file });
      const was = sha(file);
      await breathe();
      const r = await send("POST", "/api/save", {
        path: file, content: FOCUS.replace("cost = 10", `cost = ${20 + ++saves}`),
        baseFingerprint: S.novaFileFingerprint(String(load.d.content || "")),
        createBackup: !snapshot, backupReason: snapshot ? "autosave" : "manual-save", snapshot,
      });
      return Object.assign(r, { loaded: load.status, untouched: sha(file) === was,
        snapshotLeft: fs.existsSync(path.join(path.dirname(file), "germany.focus_editor_temp")) });
    };
    ok(!S.gameFoldersToProtect().some((g) => same(g, GAME_X)), "(X is still in no list)", S.gameFoldersToProtect());
    app.locals.persistActiveMod(GAME_X);   // main.js's captureActiveModForNextLaunch: the page's remembered activeModPath
    const f8 = await focusSave(TREE_X);
    ok(f8.loaded === 200, "(the focus editor opens X's tree: reading the game's trees is ordinary)", f8.loaded);
    ok(f8.status === 400 && /vanilla Hearts of Iron IV directory/.test(String(f8.d.error || "")) && f8.untouched,
      "⭐⭐⭐ its Save is refused, and X's germany.txt is byte for byte as it was", f8);
    const a8 = await focusSave(TREE_X, true);
    ok(a8.status === 400 && !a8.snapshotLeft, "⭐⭐ …and so is its autosave: no snapshot is left in X", a8);
    ok(/vanilla/.test(pathGuardSays(TREE_X)), "⭐⭐ assertPathNotInGameRoot refuses X's file: the program is the marker here too", pathGuardSays(TREE_X));
    const xProbe = path.join(GAME_X, "common", "nova_should_never_write_here.txt");
    const w8 = throws(() => SW.safeModWrite(xProbe, "no", "a-game-copy-not-in-use"));
    ok(/vanilla Hearts of Iron IV directory/.test(w8) && !fs.existsSync(xProbe), "⭐⭐ …so safeModWrite writes nothing into X", { error: w8, created: fs.existsSync(xProbe) });
    app.locals.persistActiveMod(KEPT_IN_X);   // the modder picks the mod kept inside X
    const k8 = await focusSave(TREE_KEPT);
    ok(k8.status === 200 && k8.d.ok === true && !k8.untouched,
      "⭐ no false refusal: a tree still saves in a mod kept inside X: the walk stops at its descriptor.mod, as 1.0.7 did", k8);
    const m8 = await focusSave(TREE_MOD);
    ok(m8.status === 200 && m8.d.ok === true && !m8.untouched, "…and in the real mod", m8);
    const e8 = await focusSave(TREE_MOD_EXE);
    ok(e8.status === 200 && e8.d.ok === true && !e8.untouched, "⭐ …and in the mod that holds a hoi4.exe AND its descriptor.mod", e8);
    const looseFile = path.join(LOOSE_IN_X, "common", "national_focus", "loose.txt");
    const loose8 = [pathGuardSays(looseFile), await flag(LOOSE_IN_X), await flag(KEPT_IN_X)];
    ok(/vanilla/.test(loose8[0]) && loose8[1] === true && loose8[2] === false,
      "⭐ a loose folder inside X is X's own to the path guard and to the map page's flag; the mod kept beside it is neither", loose8);

    const after ={ S: sha(gerOf(GAME_S)), P: sha(gerOf(GAME_P)), X: sha(gerOf(GAME_X)) };
    ok(JSON.stringify(after) === JSON.stringify(before), "⭐⭐⭐ after every request, no copy of the game has one byte of its Germany changed", { before, after });
    const allow = (await send("GET", "/api/settings/allow-vanilla-edits")).d;
    ok(allow.allowed === false, "(the vanilla-write switch was never turned on for any of this)", allow);
  } catch (e) {
    fail++;
    console.log("  FAIL threw: " + (e && e.stack || e));
  } finally {
    try { if (server) server.close(); } catch (_) {}
    await new Promise((r) => setTimeout(r, 200));
    // Temp fixtures only — never a mod directory (⛔ CLAUDE.md #1).
    try { fs.rmSync(T, { recursive: true, force: true, maxRetries: 3 }); } catch (_) {}
    for (const m of failedChecks) console.log("  failed: " + m.slice(0, 140));
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
