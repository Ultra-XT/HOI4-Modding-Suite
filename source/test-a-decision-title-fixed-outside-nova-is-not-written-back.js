// ⛔ #a-decision-title-fixed-outside-nova-is-not-written-back — THE DECISIONS PAGE NEVER WRITES BACK A TITLE THE MODDER DID NOT CHANGE.
//
// The Decisions list read the mod's own titles through a per-mod cache that only Nova's own localisation writes refreshed: no file
// fingerprint, no time limit, and Settings > Clear display cache did not clear it. So a title the modder corrected in the .yml with
// another editor stayed old in the list (after 40 s, after a reload, after Clear display cache), the form loaded the old title, and
// a Save that changed only the cost posted it, compared it with the corrected line on disk and wrote it back: `vgt_dec_one:0
// "Typo fixed by hand"` became "Old Title" again, under "Successfully saved". 1.0.7 did the same.
//
// Now the cache is kept only while the mod's English files are the ones it read (size, time, Nova's own write count), Clear display
// cache clears it, and the page sends the title it loaded (`loadedName`): a Save whose title box still says what it loaded leaves the
// title alone wherever the key already has text, so even a page left open across an outside edit cannot undo it.
//
// The saves are the Decisions page's own (Playwright); the reads are the requests the pages send.
// Binds port 0, so it claims none. Every folder Nova writes to is this test's own mkdtemp sandbox.
// Run: node run-tests.js a-decision-title-fixed-outside-nova-is-not-written-back
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-dec-title-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game");
for (const d of [APP, MODS, GAME, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "workshop")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"), HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const { createApp } = require("./server.js");
{
  const realLog = console.log;
  console.log = (...a) => { if (typeof a[0] === "string" && a[0].startsWith("[API REQUEST]")) return; realLog(...a); };
}

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label);
};
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, "utf8"); };
const read = (file) => fs.readFileSync(file, "utf8");
const crlf = (lines) => lines.join("\r\n") + "\r\n";
const BOM = "﻿";
const YML = (one) => BOM + crlf(["l_english:", ` vgt_dec_one:0 "${one}"`, " vgt_dec_two:0 \"Second Title\""]);

const DESC = (name) => `version="1.0"\nname="${name}"\nsupported_version="1.*"\n`;
function mkMod(folder) {
  const dir = path.join(MODS, folder);
  put(path.join(dir, "descriptor.mod"), DESC(folder));
  put(path.join(MODS, folder + ".mod"), DESC(folder) + `path="${dir.replace(/\\/g, "/")}"\n`);
  put(path.join(dir, "common", "decisions", "vgt_decisions.txt"), crlf([
    "vgt_cat = {",
    ...["vgt_dec_one", "vgt_dec_two", "vgt_dec_three"].flatMap((id) => [
      `\t${id} = {`,
      "\t\tcost = 50",
      "\t\tcomplete_effect = {",
      "\t\t\tadd_political_power = 1",
      "\t\t}",
      "\t}",
    ]),
    "}",
  ]));
  put(path.join(dir, "common", "decisions", "categories", "vgt_cat.txt"), crlf(["vgt_cat = {", "\ticon = GFX_decision_category_generic", "}"]));
  put(path.join(dir, "localisation", "english", "vgt_decisions_l_english.yml"), YML("Old Title"));
  return dir;
}
const ymlOf = (mod) => path.join(mod, "localisation", "english", "vgt_decisions_l_english.yml");
const costOf = (mod, id) => {
  const t = read(path.join(mod, "common", "decisions", "vgt_decisions.txt"));
  const m = new RegExp(`\\b${id}\\s*=\\s*\\{[^]*?\\bcost\\s*=\\s*(\\d+)`).exec(t);
  return m ? m[1] : null;
};

function serve(app) {
  return new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve({ base: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((r) => { try { s.closeAllConnections(); } catch (_) {} s.close(r); }) }));
  });
}

// The Decisions page: open it on the mod, click the decision, run `between` (an outside edit), fill the boxes, Save.
async function pageSave(browser, base, mod, id, edits, between) {
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
  await ctx.addInitScript((m) => {
    try {
      localStorage.setItem("activeModPath", m);
      localStorage.setItem("nova_seen_welcome", "1");
      localStorage.setItem("hoi4_help_dismissed", "1");
      localStorage.setItem("nova_startup_backup_warning_seen", "1");
      sessionStorage.setItem("novaBackupWarnShown", "1");
      sessionStorage.setItem("novaMapDevWarnShown", "1");
    } catch (_) {}
  }, mod);
  await ctx.route("**/api/update-check**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":false}' }));
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String((e && e.message) || e).slice(0, 200)));
  page.on("dialog", (d) => d.dismiss().catch(() => {}));
  const inflight = new Set();
  const posts = [];
  page.on("request", (r) => {
    if (!r.url().startsWith(base) || /\/api\/mod\/warm-sprites|\/api\/sprites\?/.test(r.url())) return;
    inflight.add(r);
    if (r.method() === "POST") { const p = { path: r.url().slice(base.length).split("?")[0], body: r.postData(), status: null, answer: null }; posts.push(p); r.__p = p; }
  });
  page.on("response", async (resp) => {
    const r = resp.request();
    if (r.__p) { r.__p.status = resp.status(); try { r.__p.answer = await resp.json(); } catch (_) { r.__p.answer = null; } }
  });
  const done = (r) => inflight.delete(r);
  page.on("requestfinished", done);
  page.on("requestfailed", done);
  const settle = async (quietMs = 600, maxMs = 25000) => {
    const t0 = Date.now();
    let quietSince = Date.now();
    while (Date.now() - t0 < maxMs) {
      await page.waitForTimeout(100);
      if (inflight.size) quietSince = Date.now();
      else if (Date.now() - quietSince >= quietMs) return true;
    }
    return false;
  };
  try {
    await page.goto(`${base}/decisions.html`, { waitUntil: "load" });
    await settle();
    await page.waitForSelector("#decisionsListSearch", { timeout: 30000 });
    await page.fill("#decisionsListSearch", id);
    await page.dispatchEvent("#decisionsListSearch", "input");
    await settle();
    const clickCard = (v) => {
      const cards = [...document.querySelectorAll(".decision-item")];
      // A titled decision's card names its id in `.f`; an untitled one is the id alone.
      const hit = cards.find((c) => ((c.querySelector(".f") || {}).textContent || "").trim() === v) || cards.find((c) => (c.textContent || "").trim() === v);
      if (!hit) return cards.map((c) => (c.textContent || "").trim().slice(0, 40));
      let el = hit.parentElement;
      while (el) { if (el.style && el.style.display === "none") el.style.display = "block"; el = el.parentElement; }
      hit.click();
      return true;
    };
    let clicked = await page.evaluate(clickCard, id);
    if (clicked !== true) { await page.waitForTimeout(1500); clicked = await page.evaluate(clickCard, id); }
    if (clicked !== true) return { status: null, answer: null, errors, note: `no card for ${id}: ${JSON.stringify(clicked).slice(0, 300)}` };
    await page.waitForFunction((v) => document.getElementById("decisionId").value === v, id, { timeout: 20000 });
    await settle();
    const shownName = await page.inputValue("#decisionName");
    if (between) await between();
    for (const [sel, value] of edits) {
      await page.fill(sel, value);
      await page.dispatchEvent(sel, "input");
    }
    await settle(300);
    const before = posts.length;
    await page.evaluate(() => document.getElementById("saveDecisionBtn").click());
    const t0 = Date.now();
    const sent = () => posts.slice(before).find((p) => p.path === "/api/decisions/save" && p.status !== null);
    while (!sent() && Date.now() - t0 < 60000) await page.waitForTimeout(100);
    await settle();
    const s = sent();
    let body = null; try { body = s ? JSON.parse(s.body) : null; } catch (_) { body = null; }
    return { status: s ? s.status : null, answer: s ? s.answer : null, body, shownName, errors };
  } finally {
    await ctx.close();
  }
}

(async () => {
  const live = await serve(createApp());
  const base = live.base;
  const listName = async (mod, id) => {
    const r = await fetch(`${base}/api/decisions/list?modPath=${encodeURIComponent(mod)}`); // decisions.js sends exactly this
    let j = null; try { j = await r.json(); } catch (_) { j = null; }
    const d = ((j && j.categories) || []).flatMap((c) => c.decisions || []).find((x) => x.id === id);
    return d ? d.name : null;
  };
  let browser = null;
  try {
    console.log("\n[1] the list sees a title changed outside Nova");
    {
      const mod = mkMod("dec-list");
      rec("the list names vgt_dec_one \"Old Title\"", (await listName(mod, "vgt_dec_one")) === "Old Title");
      put(ymlOf(mod), YML("Typo fixed by hand"));
      rec("⭐ after the .yml is changed outside Nova, the list names it \"Typo fixed by hand\"", (await listName(mod, "vgt_dec_one")) === "Typo fixed by hand", await listName(mod, "vgt_dec_one"));
    }

    console.log("\n[2] Settings > Clear display cache clears the list's titles");
    {
      const mod = mkMod("dec-clear");
      // A change no fingerprint can see: the same size, and the same modified time (a whole second, so it can be put back exactly).
      put(ymlOf(mod), YML("Fixed Title A"));
      fs.utimesSync(ymlOf(mod), 1700000000, 1700000000);
      rec("the list names vgt_dec_one \"Fixed Title A\"", (await listName(mod, "vgt_dec_one")) === "Fixed Title A");
      put(ymlOf(mod), YML("Fixed Title B"));
      fs.utimesSync(ymlOf(mod), 1700000000, 1700000000);
      rec("(a change of the same size and time is not seen by the list's own check)", (await listName(mod, "vgt_dec_one")) === "Fixed Title A", await listName(mod, "vgt_dec_one"));
      const r = await fetch(`${base}/api/cache/clear`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }); // home.js sends this
      rec("Clear display cache answers ok", r.status === 200);
      rec("⭐ …and the list then names it \"Fixed Title B\"", (await listName(mod, "vgt_dec_one")) === "Fixed Title B", await listName(mod, "vgt_dec_one"));
    }

    let chromium = null;
    try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
    if (!chromium) { rec("playwright is here to drive the Decisions page (NOT RUN otherwise — that is not a pass)", false); return; }
    browser = await chromium.launch();

    console.log("\n[3] the page is open on a decision when its title is fixed outside Nova; the modder changes only the cost and saves");
    {
      const mod = mkMod("dec-open");
      const r = await pageSave(browser, base, mod, "vgt_dec_one", [["#decisionCost", "70"]], async () => { put(ymlOf(mod), YML("Typo fixed by hand")); });
      rec("the form showed \"Old Title\", sent it as loaded, and the save answered ok",
        r.shownName === "Old Title" && r.status === 200 && !!(r.answer && (r.answer.ok || r.answer.success)) && !!(r.body && r.body.loadedName === "Old Title"),
        { shownName: r.shownName, status: r.status, answer: r.answer, loadedName: r.body && r.body.loadedName, note: r.note, errors: r.errors });
      rec("the cost was saved", costOf(mod, "vgt_dec_one") === "70", costOf(mod, "vgt_dec_one"));
      rec("⭐ …and the title fixed outside Nova is still there, the file byte for byte as the modder left it", read(ymlOf(mod)) === YML("Typo fixed by hand"), read(ymlOf(mod)));
      rec("…and no other localisation file was written", fs.readdirSync(path.join(mod, "localisation", "english")).join(",") === "vgt_decisions_l_english.yml", fs.readdirSync(path.join(mod, "localisation", "english")));
    }

    console.log("\n[4] CONTROL: a title the modder does change is written, where it stands");
    {
      const mod = mkMod("dec-edit");
      const r = await pageSave(browser, base, mod, "vgt_dec_one", [["#decisionName", "A New Title"]]);
      rec("the save answered ok", r.status === 200 && !!(r.answer && (r.answer.ok || r.answer.success)), { status: r.status, answer: r.answer, note: r.note });
      rec("the .yml line says \"A New Title\", in place", read(ymlOf(mod)) === YML("A New Title"), read(ymlOf(mod)));
    }

    console.log("\n[5] CONTROL: a decision with no title anywhere still gets the one its form showed (as before)");
    {
      const mod = mkMod("dec-none");
      const r = await pageSave(browser, base, mod, "vgt_dec_three", [["#decisionCost", "60"]]);
      rec("the save answered ok", r.status === 200 && !!(r.answer && (r.answer.ok || r.answer.success)), { status: r.status, answer: r.answer, note: r.note });
      const all = fs.readdirSync(path.join(mod, "localisation", "english")).map((f) => read(path.join(mod, "localisation", "english", f))).join("\n");
      rec("vgt_dec_three has a title line, the one the form showed", new RegExp(`vgt_dec_three:0 "${String(r.shownName || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`).test(all) && !!r.shownName, { shown: r.shownName, all });
    }
  } catch (e) {
    rec("HARNESS", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    await live.close();
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp */ }
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exit(1); }
  if (checks < 14) { console.log(`only ${checks} checks ran — expected at least 14`); process.exit(1); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
