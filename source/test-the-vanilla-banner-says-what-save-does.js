// ⛔ #a-label-never-says-read-only-while-save-writes — WITH "ALLOW EDITING VANILLA GAME FILES" ON, NO PAGE CALLS THE GAME READ-ONLY.
//
// Every maker shows a banner while the base game's own files are selected: "You are viewing Vanilla Game Files (read-only). To save
// changes, select or create a mod first." It said that whether or not ⚙ Settings → Advanced → "Allow editing vanilla game files" was
// on, and with it on the same pages' Save buttons were enabled and wrote into the game's own files, which every mod and every
// playthrough loads (the triage's National Spirits save posted mode "edit" into the game's GER.txt). The Map's Save turns the
// switch on for the whole session from its own prompt, so a modder who said yes there was told "read-only" everywhere else.
//
// Now the banner says, while the switch is on, that what is saved there goes into the game's own files, and when the switch goes
// back to off. Research's Save Changes still refuses the base game, so its banner says which of its buttons do write: the ones that
// save at once. Research and the Military page never asked the server about the switch; they ask now.
//
// What this pins, through the real pages in headless Chromium, with the stand-in game selected as the Vanilla entry the mod list
// gives, on this test's own server:
//   · the switch OFF (the control): all seven pages show the read-only text, and the five that lock their Save lock it;
//   · the switch ON: none of the seven says read-only; each says vanilla editing is ON and that saving writes into the game's own
//     files; the five Save buttons are enabled (unchanged, and why the text matters); Research's says Save Changes still refuses;
//   · the Map's prompt that turns the switch on says it applies on every page (its source, comments stripped);
//   · no banner, nor Home's confirm for the switch, nor the Map's prompt, offers Steam's "Verify integrity of game files" as the
//     undo for what is saved: it restores the files the game ships with and leaves a file Nova adds (custom_ideas.txt, the
//     base game's default for a new spirit), which then loads in every playthrough. Each says so;
//   · BACK-OUT: loading-overlay.js served without the shared banner: the ON pages say read-only again (the checks bite); and the
//     old "puts them back" words, in the banner and in Home's and the Map's text, fail the checks above.
// Every folder is this test's own mkdtemp sandbox, and every request goes to this test's own server, on a port the system picks.
// Without playwright the pages cannot run, and the test fails rather than pass on nothing.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-vanilla-banner-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), USER = path.join(SBX, "hoi4-user");
const GAME = path.join(SBX, "game"), WS = path.join(SBX, "workshop");
for (const d of [APP, MODS, USER, GAME, WS, path.join(SBX, "home"), path.join(SBX, "Documents")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: USER, NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"),
  HOI4_MODS_ROOT: MODS, HOI4_WORKSHOP_ROOT: WS, HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
// A mod as well, so each selector has something besides the base game.
{
  const dir = path.join(MODS, "vb_mod");
  const desc = 'version="1.0"\nname="Banner Mod"\nsupported_version="1.*"\n';
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "descriptor.mod"), desc);
  fs.writeFileSync(path.join(MODS, "vb_mod.mod"), desc + `path="${dir.replace(/\\/g, "/")}"\n`);
}
{ const log = console.log; console.log = (...a) => { if (typeof a[0] === "string" && a[0].startsWith("[API REQUEST]")) return; log(...a); }; }
const { createApp } = require("./server.js");
const { stripJsComments } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  const said = ok || detail === undefined ? "" : (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700);
  console.log((ok ? "  ok   " : "  FAIL ") + label + (said ? "   " + said : ""));
  if (!ok) fails.push(label + (said ? "   -> " + said.slice(0, 300) : ""));
};

// The pages that show the banner, each with its mod selector and the Save button its banner speaks for. `locks`: the page locks
// that button while the switch is off (setWriteControlsLocked); Research and the Military page do not, and their server refuses.
const PAGES = [
  { page: "ideas.html", sel: "headerModSelector", save: "saveIdeaBtn", locks: true },
  { page: "characters.html", sel: "headerModSelector", save: "saveCharBtn", locks: true },
  { page: "events.html", sel: "headerModSelector", save: "saveEventBtn", locks: true },
  { page: "decisions.html", sel: "headerModSelector", save: "saveDecisionBtn", locks: true },
  { page: "country-setup.html", sel: "headerModSelector", save: "csSaveDetailsBtn", locks: true },
  { page: "research.html", sel: "headerModSelector", save: "saveAllBtn", locks: false, research: true },
  { page: "army.html", sel: "armyModSelector", save: "spSaveBtn", locks: false },
];
const OVERLAY = fs.readFileSync(path.join(__dirname, "public", "loading-overlay.js"), "utf8");
const ANCHOR = "window.novaVanillaBanner = window.novaVanillaBanner || function";
// The back-out: the shared banner taken out, so each page falls back to showing its own read-only text.
const OVERLAY_WITHOUT = OVERLAY.split(ANCHOR).length === 2 ? OVERLAY.replace(ANCHOR, () => "window.__novaVanillaBannerBackedOut = function") : null;
// `from` replaced once, or null when it is missing or appears more than once.
const once = (src, from, to) => (src.split(from).length === 2 ? src.replace(from, () => to) : null);
const onceAll = (src, pairs) => pairs.reduce((s, [a, b]) => (s === null ? null : once(s, a, b)), src);
// What Steam's "Verify integrity of game files" does, said truthfully: it restores the files the game ships with, and a file Nova
// adds stays. `text` is the banner, the confirm or the prompt, read as a modder reads it.
const verifyIsTold = (text) => !/puts them back|are undone by Steam|Undo any time with/i.test(text)
  && /restores the files the game ships with/.test(text) && /a file Nova adds there stays until you delete it/.test(text);
// The words this replaced, for the back-out: the banner's "puts them back", Home's "are undone by", the Map's "Undo any time with".
const OVERLAY_OLD_WORDS = onceAll(OVERLAY, [
  ["Steam's “Verify integrity of game files” restores the files the game\"", "Steam's “Verify integrity of game files” puts them back.\""],
  ["\" ships with; a file Nova adds there stays until you delete it. Vanilla editing resets to OFF the next time Nova starts.\"", "\" It resets to OFF the next time Nova starts.\""],
]);
const HOME_SRC = stripJsComments(fs.readFileSync(path.join(__dirname, "public", "home.js"), "utf8"));
const MAP_SRC = stripJsComments(fs.readFileSync(path.join(__dirname, "public", "map.js"), "utf8"));
const HOME_OLD = once(HOME_SRC, "Changes to vanilla files can affect every save. Steam's 'Verify integrity of game files' restores the files the game ships with, but a file Nova adds there stays until you delete it.",
  "Changes to vanilla files can affect every save and are undone by Steam's 'Verify integrity of game files'.");
const MAP_OLD = once(MAP_SRC, "• Steam → HOI4 → Verify integrity of game files restores the files the game ships with; a file Nova adds there stays until you delete it.",
  "• Undo any time with Steam → HOI4 → Verify integrity of game files.");
// Home's confirm for the switch, and the Map's prompt that turns it on, out of their (comment-stripped) sources.
const between = (src, from, to) => { const a = src.indexOf(from); const b = a === -1 ? -1 : src.indexOf(to, a); return a === -1 || b === -1 ? "" : src.slice(a, b); };
const homeConfirm = (src) => between(src, "Allow editing the real Hearts of Iron IV game files?", "Turn it on?");
const mapPrompt = (src) => between(src, "Vanilla editing is currently OFF", "Turn on vanilla editing and save?");

function serve(app) {
  return new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve({ base: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((r) => { try { s.closeAllConnections(); } catch (_) {} s.close(r); }) }));
  });
}

// One page with the base game selected: what its banner says, and whether its Save is enabled. `expectOn`: the switch is on and
// the page has the shared banner, so wait for its words rather than for a fixed time (the Military page asks about the switch
// after it has drawn the banner, so its words land a moment later).
async function bannerOf(browser, base, gameRoot, p, swap, expectOn) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await ctx.addInitScript((m) => {
    try {
      localStorage.setItem("activeModPath", m);
      localStorage.setItem("nova_seen_welcome", "1");
      localStorage.setItem("hoi4_help_dismissed", "1");
      localStorage.setItem("nova_startup_backup_warning_seen", "1");
      sessionStorage.setItem("novaBackupWarnShown", "1");
      sessionStorage.setItem("novaMapDevWarnShown", "1");
    } catch (_) {}
  }, gameRoot);
  await ctx.route("**/*", async (route) => {
    const u = route.request().url();
    if (!u.startsWith(base + "/")) return route.abort();
    if (u.includes("/api/update-check")) return route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":false}' });
    if (swap && u.split("?")[0].endsWith("/loading-overlay.js")) return route.fulfill({ status: 200, contentType: "application/javascript; charset=utf-8", body: swap });
    return route.continue().catch(() => {});
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String((e && e.message) || e).slice(0, 200)));
  page.on("dialog", (d) => d.dismiss().catch(() => {}));
  try {
    await page.goto(`${base}/${p.page}`, { waitUntil: "load" });
    // The selector lists the base game and has it selected, and the banner is up.
    await page.waitForFunction((x) => {
      const s = document.getElementById(x.sel);
      const o = s && s.options[s.selectedIndex];
      const b = document.getElementById("vanillaBanner");
      return !!(o && o.dataset.vanilla === "1" && b && getComputedStyle(b).display !== "none");
    }, p, { timeout: 60000 });
    // The banner and the lock are set in one call, after the page has asked about the switch; give a second call time to land.
    if (expectOn) {
      await page.waitForFunction(() => /Vanilla editing is ON/.test((document.getElementById("vanillaBanner") || {}).textContent || ""), null, { timeout: 15000 }).catch(() => {});
    } else {
      await page.waitForTimeout(600);
    }
    return await page.evaluate((x) => {
      const b = document.getElementById("vanillaBanner");
      const btn = document.getElementById(x.save);
      return { text: b.textContent.replace(/\s+/g, " ").trim(), saveEnabled: !!btn && !btn.disabled, errors: [] };
    }, p).then((o) => Object.assign(o, { errors }));
  } finally { await ctx.close(); }
}

(async () => {
  let chromium = null;
  try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
  if (!chromium) {
    rec("playwright is here to drive the pages (SKIPPED otherwise — that is not a pass)", false);
    console.log(`\n${checks - fails.length}/${checks} checks passed`);
    process.exit(1);
  }
  rec("the back-out patch applies: loading-overlay.js defines the shared banner once", !!OVERLAY_WITHOUT);
  const live = await serve(createApp());
  const browser = await chromium.launch();
  const setSwitch = async (allowed) => {
    // home.js's toggle: POST /api/settings/allow-vanilla-edits { allowed }
    const r = await fetch(live.base + "/api/settings/allow-vanilla-edits", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ allowed }) });
    return (await r.json()).allowed === allowed;
  };
  try {
    const mods = await (await fetch(live.base + "/api/mods/list")).json();
    const game = (mods.mods || []).find((m) => m.isVanilla === true);
    rec("the mod list offers the stand-in game as the Vanilla entry", !!game && path.resolve(game.path) === path.resolve(GAME), (mods.mods || []).map((m) => [m.name, m.isVanilla]));
    const gameRoot = game ? game.path : GAME;

    console.log("\n-- the switch OFF (the control): read-only, and the five pages lock Save --");
    rec("the switch is off", await setSwitch(false));
    for (const p of PAGES) {
      const o = await bannerOf(browser, live.base, gameRoot, p);
      rec(`${p.page}: the banner says read-only`, /read-only/.test(o.text) && !/Vanilla editing is ON/.test(o.text), o.text);
      if (p.locks) rec(`${p.page}: …and Save is locked`, !o.saveEnabled, o);
      rec(`${p.page}: …with no script error on the page`, o.errors.length === 0, o.errors);
    }

    console.log("\n-- the switch ON: no page says read-only --");
    rec("the switch is on", await setSwitch(true));
    for (const p of PAGES) {
      const o = await bannerOf(browser, live.base, gameRoot, p, null, true);
      rec(`⭐ ${p.page}: the banner no longer says read-only`, !/read-only/i.test(o.text), o.text);
      rec(`⭐ ${p.page}: …it says vanilla editing is ON and saving writes into the game's own files, which every mod loads`,
        /Vanilla editing is ON/.test(o.text) && /written into (the game's own files|them)/.test(o.text) && /every mod and every playthrough/.test(o.text), o.text);
      rec(`${p.page}: …and when it goes back to OFF`, /resets to OFF the next time Nova starts/.test(o.text), o.text);
      rec(`⭐ ${p.page}: …and it does not offer Verify integrity as the undo: it restores the game's own files, and a file Nova adds stays`, verifyIsTold(o.text), o.text);
      if (p.research) rec(`⭐ ${p.page}: …and that Save Changes still refuses the game, while what saves at once does not`, /Save Changes still refuses/.test(o.text) && /saves at once/.test(o.text), o.text);
      if (p.locks) rec(`${p.page}: …while Save is enabled (why the words matter)`, o.saveEnabled, o);
      rec(`${p.page}: …with no script error on the page`, o.errors.length === 0, o.errors);
    }

    console.log("\n-- the Map's prompt that turns the switch on, and Home's confirm for it --");
    {
      const prompt = mapPrompt(MAP_SRC);
      rec("⭐ the Map's prompt says the switch applies on every page, not only the map", !!prompt && /every page/.test(prompt), prompt.slice(0, 400));
      rec("⭐ …and does not offer Verify integrity as the undo", !!prompt && verifyIsTold(prompt), prompt.slice(0, 600));
      const confirm = homeConfirm(HOME_SRC);
      rec("⭐ Home's confirm for the switch does not offer it as the undo either", !!confirm && verifyIsTold(confirm), confirm.slice(0, 600));
    }

    console.log("\n-- BACK-OUT: loading-overlay.js without the shared banner, and the old Verify words --");
    if (!OVERLAY_WITHOUT) rec("BACK-OUT: could not run, the shared banner is not where this test takes it out", false);
    else {
      for (const p of [PAGES[0], PAGES[5], PAGES[6]]) {
        const o = await bannerOf(browser, live.base, gameRoot, p, OVERLAY_WITHOUT);
        rec(`BACK-OUT ${p.page}: with the switch ON the banner says read-only again (the checks above bite)`, /read-only/.test(o.text) && !/Vanilla editing is ON/.test(o.text), o.text);
      }
    }
    if (!OVERLAY_OLD_WORDS || !HOME_OLD || !MAP_OLD) rec("BACK-OUT: could not run, the Verify words are not where this test puts the old ones back", false, { overlay: !!OVERLAY_OLD_WORDS, home: !!HOME_OLD, map: !!MAP_OLD });
    else {
      const o = await bannerOf(browser, live.base, gameRoot, PAGES[0], OVERLAY_OLD_WORDS, true);
      rec(`BACK-OUT ${PAGES[0].page}: the banner's old "puts them back" fails the Verify check above`, /Vanilla editing is ON/.test(o.text) && !verifyIsTold(o.text), o.text);
      rec("BACK-OUT Home's old confirm and the Map's old prompt fail it too", !!homeConfirm(HOME_OLD) && !verifyIsTold(homeConfirm(HOME_OLD))
        && !!mapPrompt(MAP_OLD) && !verifyIsTold(mapPrompt(MAP_OLD)), { home: homeConfirm(HOME_OLD).slice(0, 300), map: mapPrompt(MAP_OLD).slice(0, 300) });
    }
  } catch (e) {
    rec("HARNESS", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    try { await setSwitch(false); } catch (_) { /* the server is this test's own */ }
    await browser.close().catch(() => {});
    await live.close();
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp */ }
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) {
    console.log("FAILED:\n  " + fails.join("\n  "));
    // The runner shows a failing file's last lines only: every failed check by name, on one line, so none is cut off.
    console.log(`FAILED (${fails.length}): ` + fails.map((f) => f.split("   -> ")[0].trim()).join(" | "));
    process.exit(1);
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
