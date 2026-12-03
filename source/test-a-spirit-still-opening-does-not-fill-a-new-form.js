// test-a-spirit-still-opening-does-not-fill-a-new-form.js — ⛔ #a-late-fill-lands-on-a-new-form
//
// Opening a national spirit waits on two answers from the server. ⧉ Duplicate and + New made a new form while those were still on
// their way, and took no load number of their own (ideaLoadGen), so the spirit's fill landed on the new form when its answer came:
//   • + New: the blank showed the spirit's name and modifiers and "Loaded … !", until the draft selected itself 50 ms later;
//   • ⧉ Duplicate: the copy (id "<spirit>_copy") got the original's name back, without "(copy)", "Loaded <spirit> from …!", and was
//     marked saved, so leaving the page lost it without a word. A copy made before the fill came holds only placeholders
//     ("Loading..." in Modifiers), so a spirit still opening is not copied: Duplicate says so and copies nothing.
// Pinned through public/ideas.js in headless Chromium, the spirit's second answer (/api/ideas/entry-block) held until the new form is
// made. Every folder is this test's own mkdtemp sandbox, and the server listens on a port the system picks.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-late-spirit-fill-"));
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
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, "utf8"); };
const MOD = path.join(MODS, "late_fill");
{
  const desc = 'version="1.0"\nname="Late Fill"\nsupported_version="1.*"\n';
  put(path.join(MOD, "descriptor.mod"), desc);
  put(path.join(MODS, "late_fill.mod"), desc + `path="${MOD.replace(/\\/g, "/")}"\n`);
  put(path.join(MOD, "common/ideas/late_ideas.txt"), "ideas = {\n\tcountry = {\n\t\tLATE_spirit = {\n\t\t\tpicture = generic_morale_bonus\n\t\t\tmodifier = {\n\t\t\t\tstability_factor = 0.05\n\t\t\t}\n\t\t}\n\t}\n}\n");
  put(path.join(MOD, "localisation/english/late_fill_l_english.yml"), '﻿l_english:\n LATE_spirit:0 "Own Spirit"\n LATE_spirit_desc:0 "Its own description."\n');
}

(async () => {
  let chromium = null;
  try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
  if (!chromium) { rec("playwright is here to drive the page (SKIPPED otherwise — that is not a pass)", false); console.log(`\n${checks - fails.length}/${checks} checks passed`); process.exit(1); }
  const srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
  const base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
    await ctx.addInitScript((m) => {
      try {
        localStorage.setItem("activeModPath", m); localStorage.setItem("nova_seen_welcome", "1"); localStorage.setItem("hoi4_help_dismissed", "1");
        localStorage.setItem("nova_startup_backup_warning_seen", "1"); sessionStorage.setItem("novaBackupWarnShown", "1");
      } catch (_) {}
      window.__said = [];
      window.nbAlert = (msg) => { window.__said.push(String(msg)); };
    }, MOD);
    // the spirit's block, held while `hold` is set, until release()
    let hold = false, held = 0, release = () => {};
    await ctx.route("**/*", async (route) => {
      const u = route.request().url();
      if (!u.startsWith(base + "/")) return route.abort();
      if (u.includes("/api/update-check")) return route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":false}' });
      if (hold && u.includes("/api/ideas/entry-block")) { held++; await new Promise((r) => { const prev = release; release = () => { prev(); r(); }; }); }
      return route.continue().catch(() => {});
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String((e && e.message) || e).slice(0, 200)));
    page.on("dialog", (d) => d.dismiss().catch(() => {}));
    await page.goto(`${base}/ideas.html`, { waitUntil: "load" });
    await page.waitForFunction(() => [...document.querySelectorAll(".decision-item")].some((x) => x.textContent.trim() === "LATE_spirit")
      || [...document.querySelectorAll(".category-title")].some((t) => /late_ideas\.txt/.test(t.textContent)), null, { timeout: 60000 });
    const form = () => page.evaluate(() => ({ id: document.getElementById("ideaId").value, name: document.getElementById("ideaName").value,
      modifiers: document.getElementById("ideaModifiers").value, status: document.getElementById("aiStatus").textContent }));
    // every line the status shows from now on
    await page.evaluate(() => { window.__statuses = []; new MutationObserver(() => window.__statuses.push(document.getElementById("aiStatus").textContent)).observe(document.getElementById("aiStatus"), { childList: true, characterData: true, subtree: true }); });
    const openSpirit = async () => {
      await page.evaluate(() => {
        const t = [...document.querySelectorAll(".category-title")].find((x) => /late_ideas\.txt/.test(x.textContent));
        if (t && !t.classList.contains("expanded") && ![...document.querySelectorAll(".decision-item")].some((x) => x.textContent.trim() === "LATE_spirit")) t.click();
      });
      await page.waitForFunction(() => [...document.querySelectorAll(".decision-item")].some((x) => x.textContent.trim() === "LATE_spirit"), null, { timeout: 30000 });
      await page.evaluate(() => [...document.querySelectorAll(".decision-item")].find((x) => x.textContent.trim() === "LATE_spirit").click());
    };
    const waitHeld = async (n) => { for (let i = 0; i < 300 && held < n; i++) await page.waitForTimeout(50); return held >= n; };
    const loaded = () => page.waitForFunction(() => /Loaded LATE_spirit/.test(document.getElementById("aiStatus").textContent), null, { timeout: 30000 }).then(() => true).catch(() => false);

    console.log("\n[1] ⧉ Duplicate while the spirit is still opening");
    hold = true;
    await openSpirit();
    rec("(the harness) the spirit's block is held", await waitHeld(1), held);
    await page.evaluate(() => { window.__said.length = 0; window.__statuses.length = 0; });
    await page.click("#duplicateIdeaBtn");
    const d1 = await form();
    const said1 = await page.evaluate(() => window.__said.slice());
    rec("⭐ nothing is copied: the form still holds the spirit being opened", d1.id === "LATE_spirit" && !/_copy/.test(d1.id) && !/\(copy\)/.test(d1.name), d1);
    rec("…and Duplicate says why", said1.length === 1 && /LATE_spirit is still loading\. Duplicate it once it has loaded: nothing was copied\./.test(said1[0]), said1);
    hold = false; release();
    rec("the spirit then opens as before", await loaded(), await form());
    const d2 = await form();
    rec("…with its own name and modifiers", d2.name === "Own Spirit" && /stability_factor = 0\.05/.test(d2.modifiers), d2);
    await page.click("#duplicateIdeaBtn");
    await page.waitForTimeout(800);
    const d3 = await form();
    rec("⧉ Duplicate of the spirit once it has opened: the copy, with its modifiers", d3.id === "LATE_spirit_copy" && d3.name === "Own Spirit (copy)" && /stability_factor = 0\.05/.test(d3.modifiers), d3);

    console.log("\n[2] + New while the spirit is still opening");
    held = 0; hold = true;
    await openSpirit();
    // a discard question for the half-opened form is answered yes, as a modder starting anew would
    await page.waitForTimeout(200);
    await page.evaluate(() => { const o = document.getElementById("novaConfirmModalOverlay"); if (o) o.querySelector('[data-act="ok"]').click(); });
    rec("(the harness) the spirit's block is held again", await waitHeld(1), held);
    // the draft selects itself 50 ms after + New, which takes a load number too and hid the fill behind it: that timer waits 3 s here,
    // so what the fill does to the new form is seen
    await page.evaluate(() => {
      window.__statuses.length = 0;
      const st = window.setTimeout;
      window.setTimeout = (fn, ms, ...rest) => st(fn, ms === 50 ? 3000 : ms, ...rest);
      document.getElementById("newIdeaBtn").click();
      const o = document.getElementById("novaConfirmModalOverlay"); if (o) o.querySelector('[data-act="ok"]').click();
    });
    const n0 = await form();
    rec("(the harness) + New made its blank", /^new_spirit_\d+$/.test(n0.id) && n0.name === "New National Spirit", n0);
    hold = false; release();
    await page.waitForTimeout(1500);
    const n1 = await form();
    const statuses = await page.evaluate(() => window.__statuses.slice());
    rec("⭐ the spirit's fill does not land on the new blank", n1.id === n0.id && n1.name === "New National Spirit" && n1.modifiers === "political_power_gain = 0.05" && !/stability_factor/.test(n1.modifiers), n1);
    rec("…nor does \"Loaded LATE_spirit …!\" show over it", !statuses.some((s) => /Loaded LATE_spirit/.test(s)) && !/Loaded LATE_spirit/.test(n1.status), statuses);
    rec("no page error", errors.length === 0, errors);
    await ctx.close();
  } catch (e) {
    rec("the test ran to its end", false, String((e && e.stack) || e).split("\n").slice(0, 4).join(" | "));
  } finally {
    try { await browser.close(); } catch (_) {}
    try { srv.closeAllConnections(); } catch (_) {}
    srv.close();
    try { fs.rmSync(SBX, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
