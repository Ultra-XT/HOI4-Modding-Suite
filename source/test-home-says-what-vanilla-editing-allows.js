// test-home-says-what-vanilla-editing-allows.js — ⛔ #home-says-read-only-while-vanilla-editing-is-on
//
// With ⚙ "Allow editing vanilla game files" on and the base game's own files selected, Home said "⚠ Vanilla editing is ON — Nova can
// write into your real game files" in one line, and beside it the badge "Vanilla (Read-Only)" and the progress line "Viewing vanilla
// game files (read-only)", while every page's Save wrote into those files (#a-label-never-says-read-only-while-save-writes). Now the
// badge and the progress line follow the same allow-vanilla-edits answer that line reads: when the page opens, and when the switch on
// the page is turned. With the switch off they say what they always said (the control).
// Pinned through public/home.js in headless Chromium, over a stand-in game folder. Every folder is this test's own mkdtemp sandbox,
// and the server listens on a port the system picks.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-home-vanilla-editing-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game"), WS = path.join(SBX, "workshop");
for (const d of [APP, MODS, GAME, WS, path.join(SBX, "hoi4-user"), path.join(SBX, "home"), path.join(SBX, "Documents")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"), HOI4_USER_DIR: path.join(SBX, "hoi4-user"),
  NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS, HOI4_WORKSHOP_ROOT: WS, HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
{ const log = console.log; console.log = (...a) => { if (typeof a[0] === "string" && a[0].startsWith("[API REQUEST]")) return; log(...a); }; }
const { createApp } = require("./server.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  const said = ok || detail === undefined ? "" : (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700);
  console.log((ok ? "  ok   " : "  FAIL ") + label + (said ? "   " + said : ""));
  if (!ok) fails.push(label + (said ? "   -> " + said.slice(0, 400) : ""));
};

(async () => {
  let chromium = null;
  try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
  if (!chromium) { rec("playwright is here to drive the page (SKIPPED otherwise — that is not a pass)", false); console.log(`\n${checks - fails.length}/${checks} checks passed`); process.exit(1); }
  const srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
  const base = `http://127.0.0.1:${srv.address().port}`;
  const setSwitch = async (allowed) => {
    const d = await (await fetch(base + "/api/settings/allow-vanilla-edits", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ allowed }) })).json();
    return !!d && d.allowed === allowed;
  };
  const browser = await chromium.launch();
  try {
    const mods = await (await fetch(base + "/api/mods/list")).json();
    const game = (mods.mods || []).find((m) => m.isVanilla === true);
    rec("(the harness) the mod list offers the stand-in game as the base game's files", !!game && path.resolve(game.path) === path.resolve(GAME), (mods.mods || []).map((m) => [m.name, m.isVanilla]));
    const gameRoot = game ? game.path : GAME;
    const open = async () => {
      const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
      await ctx.addInitScript((m) => {
        try {
          localStorage.setItem("activeModPath", m); localStorage.setItem("nova_seen_welcome", "1"); localStorage.setItem("hoi4_help_dismissed", "1");
          localStorage.setItem("nova_startup_backup_warning_seen", "1"); sessionStorage.setItem("novaBackupWarnShown", "1");
        } catch (_) {}
      }, gameRoot);
      await ctx.route("**/*", (route) => {
        const u = route.request().url();
        if (!u.startsWith(base + "/")) return route.abort();
        if (u.includes("/api/update-check")) return route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":false}' });
        return route.continue().catch(() => {});
      });
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(String((e && e.message) || e).slice(0, 200)));
      page.on("dialog", (d) => d.accept().catch(() => {}));   // Home's confirm for turning the switch on: yes
      await page.goto(`${base}/home.html`, { waitUntil: "load" });
      await page.waitForFunction(() => { const h = document.getElementById("modProgressHealth"); const s = document.getElementById("vanillaEditStatus");
        return h && h.textContent.trim() && s && s.textContent.trim(); }, null, { timeout: 60000 });
      await page.waitForTimeout(500);
      return { ctx, page, errors };
    };
    const look = (page) => page.evaluate(() => ({
      badge: (document.getElementById("modStatusBadge").textContent || "").trim(),
      health: (document.getElementById("modProgressHealth").textContent || "").trim(),
      line: (document.getElementById("vanillaEditStatus").textContent || "").trim(),
      toggle: document.getElementById("allowVanillaEditsToggle").checked,
      lit: document.getElementById("newModHero") ? document.getElementById("newModHero").classList.contains("is-firstrun") : null,
    }));
    const READ_ONLY = { badge: "Vanilla (Read-Only)", health: "Viewing vanilla game files (read-only) — switch to your mod to track progress." };
    const ON = { badge: "Vanilla (Editing ON)", health: "Viewing the base game's own files, and vanilla editing is ON: what you save is written into them. Switch to your mod to track progress." };

    console.log("\n1. the switch off (the control)");
    rec("(the switch is off)", await setSwitch(false));
    let h = await open();
    let s = await look(h.page);
    rec("the badge and the progress line say read-only, as they always did", s.badge === READ_ONLY.badge && s.health === READ_ONLY.health && /Vanilla editing is off/.test(s.line) && !s.toggle, s);

    console.log("\n2. the switch on when Home opens");
    rec("(the switch is on)", await setSwitch(true));
    await h.ctx.close();
    h = await open();
    s = await look(h.page);
    rec("⭐ beside \"⚠ Vanilla editing is ON\", the badge no longer says read-only", /Vanilla editing is ON/.test(s.line) && s.toggle && s.badge === ON.badge, s);
    rec("⭐ …nor does the progress line", s.health === ON.health && !/read-only/i.test(s.health), s);
    rec("…and the \"Create a New Mod\" card is lit as it is on the base game's files", s.lit === true, s);

    console.log("\n3. the switch turned on the page");
    await h.page.evaluate(() => document.getElementById("allowVanillaEditsToggle").click()); // it sits in ⚙ Settings → Advanced, folded
    await h.page.waitForFunction(() => /Vanilla editing is off/.test(document.getElementById("vanillaEditStatus").textContent), null, { timeout: 20000 }).catch(() => {});
    s = await look(h.page);
    rec("turned off: read-only again, without a reload", !s.toggle && s.badge === READ_ONLY.badge && s.health === READ_ONLY.health, s);
    await h.page.evaluate(() => document.getElementById("allowVanillaEditsToggle").click()); // it sits in ⚙ Settings → Advanced, folded
    await h.page.waitForFunction(() => /Vanilla editing is ON/.test(document.getElementById("vanillaEditStatus").textContent), null, { timeout: 20000 }).catch(() => {});
    s = await look(h.page);
    rec("⭐ turned on (Home's confirm answered yes): the badge and the progress line say so at once", s.toggle && s.badge === ON.badge && s.health === ON.health, s);
    rec("no page error", h.errors.length === 0, h.errors);
    await h.ctx.close();
  } catch (e) {
    rec("the test ran to its end", false, String((e && e.stack) || e).split("\n").slice(0, 4).join(" | "));
  } finally {
    try { await setSwitch(false); } catch (_) {}
    try { await browser.close(); } catch (_) {}
    try { srv.closeAllConnections(); } catch (_) {}
    srv.close();
    try { fs.rmSync(SBX, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
