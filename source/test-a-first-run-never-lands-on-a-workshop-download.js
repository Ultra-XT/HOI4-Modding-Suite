// ⛔ #first-run-lands-on-a-workshop-download — A FIRST RUN NEVER LANDS IN A STEAM WORKSHOP DOWNLOAD.
//
// The mod list puts the Steam Workshop's downloads first, and Home's first run (nothing remembered yet) took the first row that
// was not the base game. So a new user who had subscribed to anything started out in somebody else's download, which they had not
// chosen to edit, under a badge reading "Modded Workspace", with the "Create a New Mod" card left unlit. The Characters page chose
// its default the same way.
//
// Here headless Chromium opens the pages with nothing remembered (a fresh browser profile each time), against this test's own
// server, over a sandbox of its own: a Steam library holding the game and two Workshop downloads, and a mods folder.
//   1. no game found, only downloads: nothing is chosen ("No mod chosen", the card lit) and no download is remembered;
//   2. the game found, only downloads: the base game's files are chosen (read-only, the card lit), on Home and on Characters;
//   3. the modder's own mod as well: that mod is chosen, "Modded Workspace", the card unlit, on Home and on Characters;
//   4. a download picked by hand is called "Workshop download", never "Modded Workspace", and the card follows each pick: lit
//      for the base game, unlit for a download and for the modder's own mod, which are both the modder's to edit;
// and /api/mods/list marks the downloads (isWorkshop) and nothing else, and the write gate refuses none of them: a download the
// modder picks is theirs to edit (#a-workshop-download-is-the-users-to-edit, the owner, 2026-12-03).
// Every folder is in this test's mkdtemp sandbox; the server listens on a port the system picks.
"use strict";
// FIRST: this test's server is told about the game folder (test-a-test-that-chooses-a-game-keeps-it-to-itself.js).
require("./testlib-own-app-data.js");
const fs = require("fs");
const os = require("os");
const path = require("path");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-firstrun-ws-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), USER = path.join(SBX, "hoi4-user");
const STEAM = path.join(SBX, "steam", "steamapps");
const GAME = path.join(STEAM, "common", "Hearts of Iron IV");
const WS = path.join(STEAM, "workshop", "content", "394360");
for (const d of [APP, MODS, USER, GAME, WS, path.join(SBX, "home"), path.join(SBX, "Documents")]) fs.mkdirSync(d, { recursive: true });
// Phase 1 is a machine where no game was found: the game comes from the Game folder setting, in phase 2.
delete process.env.HOI4_ROOT;
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: USER, NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"),
  HOI4_MODS_ROOT: MODS, HOI4_WORKSHOP_ROOT: WS, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, "utf8"); };
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "MZ");
const DOWNLOADS = [["1111111111", "Workshop Overhaul"], ["2222222222", "Workshop Flags"]].map(([id, name]) => {
  const d = path.join(WS, id);
  put(path.join(d, "descriptor.mod"), `version="1.0"\nname="${name}"\nsupported_version="1.*"\nremote_file_id="${id}"\n`);
  return d;
});
const OWN = path.join(MODS, "my_own_mod");   // made in phase 3

const { createApp, assertModWritablePath } = require("./server.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700)));
  if (!ok) fails.push(label);
};
const real = (p) => { try { return fs.realpathSync.native(p); } catch (_) { return path.resolve(p); } };
const same = (a, b) => !!a && !!b && real(String(a)).toLowerCase() === real(String(b)).toLowerCase();
const isDownload = (p) => DOWNLOADS.some((d) => same(d, p));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let server = null, browser = null, BASEURL = "";

/** A page opened with nothing remembered: a fresh browser profile, so localStorage is empty, as on a first run. */
async function open(page_) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
  await ctx.addInitScript(() => { try { sessionStorage.setItem("novaBackupWarnShown", "1"); } catch (_) {} });
  await ctx.route("**/api/update-check", (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":false}' }));
  const page = await ctx.newPage();
  const errors = [];
  const indexAsked = [];
  page.on("pageerror", (e) => errors.push(String((e && e.message) || e).slice(0, 160)));
  page.on("dialog", (d) => d.dismiss().catch(() => {}));
  page.on("request", (r) => { const m = /\/api\/mod\/index\?(.*)$/.exec(r.url()); if (m) indexAsked.push(new URLSearchParams(m[1]).get("modPath") || ""); });
  await page.goto(BASEURL + "/" + page_, { waitUntil: "load" });
  return { ctx, page, errors, indexAsked };
}

/** Home, once its mod list has been read: the path line no longer says "--". */
async function openHome() {
  const h = await open("home.html");
  await h.page.waitForFunction(() => {
    const t = ((document.getElementById("modPathText") || {}).textContent || "").trim();
    return /^Active path: /.test(t) && t !== "Active path: --";
  }, null, { timeout: 20000 }).catch(() => {});
  return h;
}
const homeState = (page) => page.evaluate(() => {
  const sel = document.getElementById("homeModSelector");
  return {
    value: sel.value,
    options: [...sel.options].map((o) => o.textContent),
    badge: (document.getElementById("modStatusBadge").textContent || "").trim(),
    lit: document.getElementById("newModHero").classList.contains("is-firstrun"),
    stored: localStorage.getItem("activeModPath"),
    pathText: (document.getElementById("modPathText").textContent || "").trim(),
  };
});
/** Wait until the page has asked for the progress of `p` (Home asks right after it settles on a mod, and lights the card in the
 *  same step), then a little longer. */
async function settledOn(h, p) {
  for (let i = 0; i < 60 && !h.indexAsked.some((x) => same(x, p)); i++) await sleep(100);
  await sleep(300);
  return h.indexAsked.some((x) => same(x, p));
}
/** Pick a row of Home's mod list by hand, as the modder does. */
async function pick(h, p) {
  await h.page.evaluate((v) => {
    const sel = document.getElementById("homeModSelector");
    const o = [...sel.options].find((x) => x.value === v);
    if (o) { sel.value = o.value; sel.dispatchEvent(new Event("change")); }
  }, p);
  await sleep(500);
}
/** The Characters page with nothing remembered: the mod it chose for itself. */
async function charactersChoice() {
  const c = await open("characters.html");
  await c.page.waitForFunction(() => !!localStorage.getItem("activeModPath"), null, { timeout: 20000 }).catch(() => {});
  const stored = await c.page.evaluate(() => localStorage.getItem("activeModPath") || "");
  const errors = c.errors.slice();
  await c.ctx.close();
  return { stored, errors };
}
const listRows = async () => {
  const r = await fetch(BASEURL + "/api/mods/list");
  return (await r.json()).mods || [];
};

(async () => {
  try {
    let chromium = null;
    try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
    if (!chromium) { rec("playwright is here to drive the pages (without it nothing below ran, which is not a pass)", false); process.exitCode = 1; return; }
    server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
    BASEURL = "http://127.0.0.1:" + server.address().port;
    browser = await chromium.launch();

    // ── 1. no game found, nothing of the modder's own: only the downloads ──────────────────────────────────────────────────
    console.log("\n1. no game found, and only Workshop downloads");
    let rows = await listRows();
    rec("(the list holds the two downloads and nothing else)", rows.length === 2 && rows.every((m) => isDownload(m.path)), rows);
    let h = await openHome();
    let s = await homeState(h.page);
    rec("⭐ nothing is chosen: no download becomes the workspace", s.value === "" && !isDownload(s.value), s);
    rec("…and no download is remembered for the other pages", !s.stored && !isDownload(s.stored), s);
    rec('…the badge says "No mod chosen", never "Modded Workspace"', s.badge === "No mod chosen", s);
    rec('…the list says so in its first row ("-- Choose a mod --")', s.options[0] === "-- Choose a mod --", s.options);
    rec('…the path line says "none"', s.pathText === "Active path: none", s.pathText);
    rec('…and the "Create a New Mod" card is lit', s.lit === true, s);
    rec("(no script error on Home)", h.errors.length === 0, h.errors);
    await h.ctx.close();

    // ── 2. the game found (the Game folder setting, as Home sends it), still only downloads ─────────────────────────────────
    console.log("\n2. the game found, and only Workshop downloads");
    const set = await fetch(BASEURL + "/api/settings/game-folder", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: GAME }),
    }).then((r) => r.json()).catch((e) => ({ error: String(e) }));
    rec("(the game folder setting took the sandbox's game)", !!set.ok && set.found === true && same(set.path, GAME), set);
    rows = await listRows();
    const vanilla = rows.find((m) => m.isVanilla) || {};
    rec("(the list now starts with the base game's files, then the downloads)", same(vanilla.path, GAME) && rows.length === 3, rows);
    h = await openHome();
    const askedGame = await settledOn(h, vanilla.path);
    s = await homeState(h.page);
    rec("⭐ the base game's files are chosen, not the download listed first", same(s.value, GAME), s);
    rec("…and remembered", same(s.stored, GAME), s);
    rec('…the badge says "Vanilla (Read-Only)"', s.badge === "Vanilla (Read-Only)", s);
    rec('…the "Create a New Mod" card is lit', s.lit === true, s);
    rec("…and the progress strip asked about the base game", askedGame, h.indexAsked);
    rec("(no script error on Home)", h.errors.length === 0, h.errors);
    await h.ctx.close();
    let ch = await charactersChoice();
    rec("⭐ the Characters page, with nothing remembered, chooses the base game's files too", same(ch.stored, GAME), ch);

    // ── 3. the modder's own mod as well ────────────────────────────────────────────────────────────────────────────────────
    console.log("\n3. the modder's own mod, beside the downloads");
    put(path.join(OWN, "descriptor.mod"), 'version="1.0"\nname="My Own Mod"\nsupported_version="1.*"\n');
    put(path.join(MODS, "my_own_mod.mod"), `version="1.0"\nname="My Own Mod"\nsupported_version="1.*"\npath="${OWN.replace(/\\/g, "/")}"\n`);
    await sleep(1700);   // the mod list remembers its folders for 1.5 s
    rows = await listRows();
    const order = rows.map((m) => (m.isVanilla ? "game" : isDownload(m.path) ? "download" : same(m.path, OWN) ? "own" : "?"));
    rec("(the list: the game, the downloads, then the modder's own mod)", order.join(",") === "game,download,download,own", { order, rows });
    const marked = rows.filter((m) => m.isWorkshop === true);
    rec("⭐ /api/mods/list marks the two downloads as Workshop rows", marked.length === 2 && marked.every((m) => isDownload(m.path)), rows);
    rec("…and nothing else: not the modder's own mod, not the base game", rows.filter((m) => !isDownload(m.path)).every((m) => m.isWorkshop === undefined), rows);
    // ⛔ #a-workshop-download-is-the-users-to-edit — the flag names the downloads, and the write gate refuses none of the rows.
    const gate = rows.filter((m) => !m.isVanilla).map((m) => {
      let refused = "";
      try { assertModWritablePath(path.join(m.path, "common", "ideas", "x.txt")); } catch (e) { refused = String((e && e.message) || e); }
      return { name: m.name, isWorkshop: m.isWorkshop === true, refusedAsDownload: /Steam Workshop download/.test(refused), refused: refused.slice(0, 120) };
    });
    rec("…and the write gate refuses none of the three: a download the modder picks is theirs to edit", gate.length === 3 && gate.filter((g) => g.isWorkshop).length === 2 && gate.every((g) => !g.refused), gate);
    h = await openHome();
    const askedOwn = await settledOn(h, OWN);
    s = await homeState(h.page);
    rec("⭐ the modder's own mod is chosen, not the download listed before it", same(s.value, OWN), s);
    rec("…and remembered", same(s.stored, OWN), s);
    rec('…the badge says "Modded Workspace"', s.badge === "Modded Workspace", s);
    rec("…the progress strip asked about that mod", askedOwn, h.indexAsked);
    rec('…and the "Create a New Mod" card is unlit', s.lit === false, s);
    ch = await charactersChoice();
    rec("⭐ the Characters page, with nothing remembered, chooses the modder's own mod too", same(ch.stored, OWN), ch);
    rec("(no script error on Characters)", ch.errors.length === 0, ch.errors);

    // ── 4. a download picked by hand ─────────────────────────────────────────────────────────────────────────────────────────
    console.log("\n4. a download picked by hand, then the modder's own mod, then the base game");
    await pick(h, rows.find((m) => isDownload(m.path)).path);
    s = await homeState(h.page);
    rec("(the download is the workspace now)", isDownload(s.value) && isDownload(s.stored), s);
    rec('⭐ the badge calls it "Workshop download", never "Modded Workspace"', s.badge === "Workshop download", s);
    rec('…and the "Create a New Mod" card stays unlit: the download is the modder\'s to edit', s.lit === false, s);
    await pick(h, OWN);
    s = await homeState(h.page);
    rec('back to the modder\'s own mod: "Modded Workspace", and the card stays out', same(s.value, OWN) && s.badge === "Modded Workspace" && s.lit === false, s);
    await pick(h, vanilla.path);
    s = await homeState(h.page);
    rec('the base game\'s files: "Vanilla (Read-Only)", and the card lights', same(s.value, GAME) && s.badge === "Vanilla (Read-Only)" && s.lit === true, s);
    rec("(no script error on Home)", h.errors.length === 0, h.errors);
    await h.ctx.close();

    console.log(`\n=== a first run never lands on a Workshop download: ${checks - fails.length}/${checks} ===`);
    if (fails.length) { fails.forEach((f) => console.log("   FAILED: " + f)); process.exitCode = 1; }
    if (checks < 30) { console.log(`   only ${checks} checks ran`); process.exitCode = 1; }
  } catch (e) {
    console.error("HARNESS ERROR", e && e.stack ? e.stack.split("\n").slice(0, 8).join("\n") : e);
    process.exitCode = 1;
  } finally {
    try { if (browser) await browser.close(); } catch (_) {}
    try { if (server) { server.closeAllConnections(); server.close(); } } catch (_) {}
    try { fs.rmSync(SBX, { recursive: true, force: true }); } catch (_) {}
  }
})();
