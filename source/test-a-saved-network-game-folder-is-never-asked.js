// ⛔ #a-network-game-folder-freezes-nova — A GAME FOLDER CHOICE SAVED BEFORE IT BECAME A NETWORK FOLDER IS NEVER ASKED OF THE SHARE.
//
// The Game folder setting refuses a network folder by its address (test-a-network-game-folder-is-refused-without-touching-it.js),
// because a share that does not answer holds the first stat of it for about 21 s, in the process that also runs Nova's window
// (review S-S4, measured). But a choice SAVED in an earlier session was read back as it was saved and used: a drive letter that
// `net use` has mapped to a share since, or a game-folder.json edited by hand to name \\server\share. And the folder in use is
// asked on every /api request (createApp settles it before any handler, resolveHoi4GameRoot → hasGameExe(the choice)), and Home
// asks again every 30 s — so every one of them waited on the share (1.0.8 triage, c2).
//
// Here the choice saved in this process's own app data names \\192.0.2.3\games\Hearts of Iron IV before server.js loads.
// 192.0.2.3 is TEST-NET-1 (RFC 5737), never routed, and nothing is sent to it in any case: every fs call that names it is
// recorded and answered "not there" without reaching the file system, so the back-out (the check taken out) fails on the record,
// not on a 21 s wait. Detection finds a fixture Steam folder (NOVA_TEST_GAME_DETECTION=steam=<it>).
//   1. ⭐⭐⭐ loading server.js, Home's GET and three more /api requests ask nothing of the share;
//   2. ⭐⭐ Home says why the saved choice is not used, and Nova uses the game it finds itself;
//   3. Home's Clear forgets the saved choice, and the reason goes with it;
//   4. the drive-letter half: a saved Z:\… is set aside when `net use` maps Z: to a share, and used when it does not.
"use strict";
// ⛔ #a-test-that-chooses-a-game-keeps-it-to-itself — FIRST, before any of Nova's modules: this file's own server is told about the
// Game folder (a saved choice, then Clear), which must never reach the run's one app-data folder.
require("./testlib-own-app-data.js");
// #a-bare-test-run-writes-into-the-real-app-data — FIRST: run bare, server.js's app data is a sandbox.
require("./safe-write.js");
const fs = require("fs");
const os = require("os");
const path = require("path");

let pass = 0, fail = 0;
const ok = (c, m, x) => {
  if (c) { pass++; console.log("  ok   " + m); }
  else { fail++; console.log("  FAIL " + m + (x !== undefined ? "   -> " + JSON.stringify(x).slice(0, 700) : "")); }
};
const same = (a, b) => !!a && !!b && path.resolve(String(a)).toLowerCase() === path.resolve(String(b)).toLowerCase();

const SHARE = "\\\\192.0.2.3\\games\\Hearts of Iron IV";
// ── The record: every fs call that names the share, answered "not there" without touching anything. Installed before server.js
// loads, so its load is seen too (server.js, mod-index.js and map-data.js call fs.<name> on the module object, at call time).
const touches = [];
const namesShare = (p) => { try { return String(p && p.href !== undefined ? p.href : p).includes("192.0.2.3"); } catch (_) { return false; } };
const notThere = (p) => Object.assign(new Error(`ENOENT: no such file or directory, '${p}'`), { code: "ENOENT", errno: -4058, syscall: "stat", path: String(p) });
const wrap = (obj, name, how) => {
  const orig = obj && obj[name];
  if (typeof orig !== "function") return;
  const spy = function (p, ...rest) {
    if (!namesShare(p)) return orig.call(this, p, ...rest);
    touches.push(`${name} ${p}`);
    if (how === "false") return false;
    if (how === "callback") { const cb = rest.reverse().find((a) => typeof a === "function"); if (cb) process.nextTick(cb, notThere(p)); return undefined; }
    if (how === "promise") return Promise.reject(notThere(p));
    throw notThere(p);
  };
  for (const k of Object.keys(orig)) spy[k] = orig[k];
  obj[name] = spy;
};
wrap(fs.realpathSync, "native", "throw");
for (const n of ["statSync", "lstatSync", "accessSync", "readdirSync", "readFileSync", "openSync", "opendirSync", "realpathSync"]) wrap(fs, n, "throw");
wrap(fs, "existsSync", "false");
wrap(fs.realpath, "native", "callback");
for (const n of ["stat", "lstat", "access", "readdir", "readFile", "open", "opendir", "realpath"]) wrap(fs, n, "callback");
for (const n of ["stat", "lstat", "access", "readdir", "readFile", "open", "opendir", "realpath"]) wrap(fs.promises, n, "promise");

const T = fs.mkdtempSync(path.join(os.tmpdir(), "nova-saved-network-folder-"));
const write = (p, text) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p; };
const STEAM = path.join(T, "Steam");
const GAME_S = path.join(STEAM, "steamapps", "common", "Hearts of Iron IV");
write(path.join(GAME_S, "hoi4.exe"), "MZ");
write(path.join(GAME_S, "launcher-settings.json"), JSON.stringify({ gameId: "hoi4", rawVersion: "1.20.0.0", version: "v1.20.0.0" }));
write(path.join(STEAM, "steamapps", "appmanifest_394360.acf"), '"AppState"\n{\n\t"appid"\t\t"394360"\n\t"installdir"\t\t"Hearts of Iron IV"\n}\n');
delete process.env.HOI4_ROOT;
delete process.env.HOI4_WORKSHOP_ROOT;
process.env.NOVA_TEST_GAME_DETECTION = `steam=${STEAM}`;
// The earlier session's choice, saved as setGameFolderChoice saves one, then made a network folder (here: written so by hand).
const SW = require("./safe-write.js");
const CHOICE_FILE = write(path.join(SW.NOVA_APP_DATA_DIR, "game-folder.json"), JSON.stringify({ path: SHARE, at: Date.now() }));
const S = require("./server.js");

let server = null;
(async () => {
  try {
    const app = S.createApp();
    server = await new Promise((res, rej) => { const s = app.listen(0, "127.0.0.1", () => res(s)); s.once("error", rej); });
    const base = `http://127.0.0.1:${server.address().port}`;
    const get = (u) => fetch(base + u).then(async (r) => ({ status: r.status, d: await r.json().catch(() => ({})) }));

    console.log("\n1. ⭐⭐⭐ nothing is asked of the share: not while server.js loads, not on Home's GET, not on any other /api request");
    const home = await get("/api/settings/game-folder");   // home.js's load()
    for (const u of ["/api/root", "/api/about", "/api/mods/list"]) {
      const r = await get(u);
      ok(r.status === 200, `(${u} answers)`, r.status);
    }
    const again = await get("/api/settings/game-folder");
    ok(touches.length === 0, "⭐⭐⭐ not one fs call named the share", touches.slice(0, 8));
    // CONTROL: the record is live — a stat of the share is caught, and answered "not there" without reaching the network.
    const seen = touches.length;
    const probe = fs.existsSync(SHARE + "\\hoi4.exe");
    ok(probe === false && touches.length === seen + 1 && /^existsSync /.test(touches[seen] || ""), "CONTROL: the record catches a call that names the share", touches.slice(seen));
    touches.length = 0;

    console.log("\n2. ⭐⭐ Home says why the saved choice is not used, and Nova uses the game it finds itself");
    const d = home.d;
    ok(home.status === 200 && d.found === true && same(d.path, GAME_S) && d.source === "steam", "Nova uses the game detection finds", { found: d.found, path: d.path, source: d.source });
    ok(/The folder you chose, .*192\.0\.2\.3.*, is a network folder, so Nova does not use it/.test(String(d.choiceProblem || "")) && /own drives/.test(String(d.choiceProblem || "")),
      "⭐⭐ …and Home's line says the folder chosen is a network folder Nova does not use, and what to do", d.choiceProblem);
    ok(d.choice === SHARE, "…and names it as the choice, so Home offers Clear", d.choice);
    ok(again.d.choiceProblem === d.choiceProblem, "(the same on Home's next look)", again.d.choiceProblem);
    ok(JSON.parse(fs.readFileSync(CHOICE_FILE, "utf8")).path === SHARE, "(the saved file is left as it was: nothing was decided for the modder)", fs.readFileSync(CHOICE_FILE, "utf8"));

    console.log("\n3. Home's Clear forgets the saved choice, and the reason goes with it");
    const clear = await fetch(base + "/api/settings/game-folder", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: "" }) })
      .then(async (r) => ({ status: r.status, d: await r.json() }));
    ok(clear.status === 200 && clear.d.choice === "" && clear.d.choiceProblem === "" && same(clear.d.path, GAME_S), "Clear: no choice, no reason, the same game", clear.d);
    ok(JSON.parse(fs.readFileSync(CHOICE_FILE, "utf8")).path === "", "…and the saved file no longer names the share", fs.readFileSync(CHOICE_FILE, "utf8"));
    ok(touches.length === 0, "⭐ …and still nothing was asked of the share", touches);

    console.log("\n4. the drive-letter half: Z:\\… is set aside when `net use` maps Z: to a share, and used when it does not");
    ok(typeof S.savedGameFolderChoiceProblem === "function", "savedGameFolderChoiceProblem is exported", typeof S.savedGameFolderChoiceProblem);
    if (typeof S.savedGameFolderChoiceProblem === "function") {
      const mapped = S.savedGameFolderChoiceProblem("Z:\\Games\\Hearts of Iron IV", () => new Map([["Z", "\\\\nas\\games"]]));
      ok(/is on Z:, a network drive \(\\\\nas\\games\), so Nova does not use it/.test(mapped), "⭐⭐ Z: mapped to \\\\nas\\games: set aside, naming the share", mapped);
      let asked = 0;
      const local = S.savedGameFolderChoiceProblem("Z:\\Games\\Hearts of Iron IV", () => { asked++; return new Map(); });
      ok(local === "" && asked === 1, "CONTROL: the same letter, not mapped: used (and `net use` was asked once)", { local, asked });
      let askedUnc = 0;
      const unc = S.savedGameFolderChoiceProblem("\\\\nas\\games\\HOI4", () => { askedUnc++; return new Map(); });
      ok(/is a network folder/.test(unc) && askedUnc === 0, "⭐ a \\\\server\\share address is told by its address: `net use` is not asked", { unc, askedUnc });
      const long = S.savedGameFolderChoiceProblem("\\\\?\\C:\\Games\\Hearts of Iron IV", () => new Map());
      ok(long === "", "…and \\\\?\\C:\\… is a local folder, spelled long", long);
      ok(S.savedGameFolderChoiceProblem("", () => { throw new Error("asked"); }) === "", "…and no choice asks nothing");
    }
  } catch (e) {
    fail++;
    console.log("  FAIL threw: " + (e && e.stack || e));
  } finally {
    try { if (server) server.close(); } catch (_) {}
    await new Promise((r) => setTimeout(r, 200));
    try { fs.rmSync(T, { recursive: true, force: true, maxRetries: 3 }); } catch (_) {}
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
