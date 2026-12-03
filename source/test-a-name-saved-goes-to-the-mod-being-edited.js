// ⛔ #a-name-goes-to-the-mod-being-edited ⛔ #a-save-says-why-its-names-were-not-written — A NAME TYPED INTO A TREE IS SAVED INTO
// THE MOD THE FOCUS PAGE EDITS, WHICHEVER MOD THE SERVER HAD LAST; AND A SAVE WHOSE NAMES ARE REFUSED SAYS WHY.
//
// Save writes the tree, then the names (POST /api/localization/upsert). That request named no mod, so the server judged the names
// file by its OWN active mod — which a launch sets, and which no tree the focus page opens moves any more (every list pick, the
// reopen after "Give … its own tree", the reopen after "Active mod" changes all load with keepRoot). So once "Active mod" was
// changed on the focus page, a name typed into a tree of the mod being edited was refused on every Save: "Localization file must be
// inside mod/localisation/english…", written nowhere. And the refusal was never seen: the next line, markDirty(true), wrote
// "Loaded 4 focuses (unsaved)" over it in the same moment.
//
// Headless Chromium drives index.html over testlib-a-country-view-fixture.js with the dependency a LOCAL mod ("Modern Day"), so that
// "Active mod" offers both mods and Nova may write into either:
//   1. the server starts on the add-on, as a launch leaves it (persistActiveMod), and the page opens on the add-on;
//   2. Nepal is opened, then "Active mod" on the focus page becomes Modern Day (Nepal reopens for it with keepRoot, so the server
//      keeps the add-on); Nepal, on Modern Day's generic tree, is given its own tree there;
//   3. a name typed into Nepal's own tree and saved: the request names Modern Day, the server writes it, and the name is in Modern
//      Day's names file for that tree — nothing of the add-on changes, and the page is saved, saying nothing went wrong;
//   4. a name write the server refuses: the page says the server's reason, and stays unsaved.
// Nothing is written outside the fixture's temp folder. Without playwright or its Chromium it says SKIPPED.
"use strict";
let chromium;
try { ({ chromium } = require("playwright")); } catch (_) {
  console.log("⚠ SKIPPED — playwright is not installed here: no page was driven, so no name was saved");
  process.exit(0);
}
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { makeCountryViewFixture } = require("./testlib-a-country-view-fixture.js");
const FX = makeCountryViewFixture({ dependencyIn: "mods" });
// this test's own app data (inside its temp folder), before server.js decides where backups and caches go
const APPDATA = path.join(FX.ROOT, "appdata");
fs.mkdirSync(APPDATA, { recursive: true });
process.env.APPDATA = APPDATA;
process.env.XDG_CONFIG_HOME = APPDATA;
const { createApp } = require("./server.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  const why = ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900);
  console.log((ok ? "  ok   " : "  FAIL ") + label + why);
  if (!ok) fails.push(label + why);
};
const same = (a, b) => !!a && !!b && path.resolve(String(a)).toLowerCase() === path.resolve(String(b)).toLowerCase();
const OWN = path.join(FX.DEP, "common", "national_focus", "NEP_focus.txt");
const NAME = "Army Effort of the Kingdom";

/** Every file under a folder: bytes and modification time. */
function snapshot(dir) {
  const out = new Map();
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out.set(path.relative(dir, p), crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex") + "@" + fs.statSync(p).mtimeMs);
    }
  };
  walk(dir);
  return out;
}
const changesBetween = (a, b) => {
  const out = [];
  for (const [k, v] of a) if (!b.has(k)) out.push("removed " + k); else if (b.get(k) !== v) out.push("changed " + k);
  for (const k of b.keys()) if (!a.has(k)) out.push("added " + k);
  return out;
};
/** Every names file of a mod that sets `key`, with the text it gives it. */
function namesOf(mod, key) {
  const out = [];
  const dir = path.join(mod, "localisation", "english");
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => /\.yml$/i.test(f)); } catch (_) { files = []; }
  for (const f of files) {
    const m = new RegExp(`^[ \\t]*${key}:\\d*[ \\t]*"([^"\\n]*)"`, "m").exec(fs.readFileSync(path.join(dir, f), "utf8"));
    if (m) out.push({ file: f, text: m[1] });
  }
  return out;
}

(async () => {
  let srv = null, browser = null;
  try {
    const app = createApp();
    // 1. the server's own active mod is the add-on, as a launch leaves it (main.js: captureActiveModForNextLaunch → persistActiveMod)
    app.locals.persistActiveMod(FX.ADDON);
    srv = await new Promise((resolve, reject) => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    try { browser = await chromium.launch(); } catch (e) {
      console.log("⚠ SKIPPED — playwright's Chromium would not start here: no page was driven, so no name was saved (" + String(e && e.message || e).split("\n")[0] + ")");
      return;
    }
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
    await ctx.addInitScript((mod) => {
      try {
        if (!sessionStorage.getItem("nmGuard")) {
          localStorage.setItem("activeModPath", mod);
          localStorage.setItem("nova_seen_welcome", "1");
          localStorage.setItem("hoi4_help_dismissed", "1");
          sessionStorage.setItem("novaBackupWarnShown", "1");
          sessionStorage.setItem("nmGuard", "1");
        }
      } catch (_) {}
    }, FX.ADDON);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e && e.message || e).slice(0, 300)));
    page.on("dialog", (d) => { errors.push("a native dialog: " + d.message().slice(0, 200)); d.dismiss().catch(() => {}); });
    // every name write the page asks for, and what the server answered
    const upserts = [];
    const inFlight = new Set();
    let lastNet = Date.now();
    page.on("request", (r) => { inFlight.add(r); lastNet = Date.now(); });
    page.on("response", async (res) => {
      const r = res.request();
      if (r.method() !== "POST" || !/\/api\/localization\/upsert$/.test(r.url().split("?")[0])) return;
      let body = {};
      try { body = JSON.parse(r.postData() || "{}"); } catch (_) { body = { unreadable: true }; }
      upserts.push({ body, status: res.status(), answer: await res.json().catch(() => null) });
    });
    const done = (r) => { inFlight.delete(r); lastNet = Date.now(); };
    page.on("requestfinished", done);
    page.on("requestfailed", done);
    const settle = async (quietMs = 700, maxMs = 60000) => {
      const t0 = Date.now();
      for (;;) {
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))).catch(() => {});
        const busy = await page.evaluate(() => !!(loadInFlight || saveInFlight || heldRollbackRunning || giveOwnTreeOpening || renderFocusQueued || focusTreeListFetch)).catch(() => false);
        if (!busy && inFlight.size === 0 && Date.now() - lastNet >= quietMs) return true;
        if (Date.now() - t0 > maxMs) return false;
        await page.waitForTimeout(100);
      }
    };
    const view = () => page.evaluate(() => ({
      key: loadedTreeEntry && loadedTreeEntry.key, kind: loadedTreeEntry && loadedTreeEntry.kind, countryView: countryView ? countryView.tag : "",
      file: loadedPath, dirty, status: document.getElementById("statusText").textContent,
      working: localStorage.getItem("activeModPath") || "", root: String(editorActiveRootPath || ""),
      sidebar: document.body.classList.contains("sidebar-open") ? (document.getElementById("sidebar-focus-id") || {}).textContent : "",
    }));
    const pick = async (text, keyPrefix) => {
      const box = page.locator("#countryTreeSelect");
      await box.click();
      await box.fill(text);
      await page.keyboard.press("Enter");
      await page.waitForFunction((k) => !loadInFlight && loadedTreeEntry && String(loadedTreeEntry.key).startsWith(k), keyPrefix, { timeout: 60000 });
      await page.evaluate(() => { try { NovaCombo.close(); } catch (_) {} document.getElementById("countryTreeSelect").blur(); });
      await page.waitForFunction(() => !sharedWaitingForList && (!countryView || countryViewSharedCounts), null, { timeout: 60000 }).catch(() => {});
      await settle();
      return view();
    };
    const rename = async (name) => {
      await page.locator("#sb-focus-name").fill(name);
      await page.locator("#sb-focus-name").dispatchEvent("input");
      await settle();
    };
    const save = async () => {
      await page.click("#saveBtn");
      await page.waitForFunction(() => !saveInFlight && !loadInFlight, null, { timeout: 60000 });
      await settle(1000);
      return view();
    };

    await page.goto(base + "/index.html", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => typeof focusTreeList !== "undefined" && focusTreeList && focusTreeList.countries && !loadInFlight, null, { timeout: 120000 });
    await settle(1200);
    await page.evaluate(() => { for (const d of document.querySelectorAll("dialog[open]")) d.close(); });

    console.log("\n2. Nepal, then \"Active mod\" becomes Modern Day, and Nepal is given its own tree there");
    // Nepal first, as the owner's flow goes: the switch then opens Nepal again for the mod chosen, with keepRoot. (Switched with no
    // tree open, the page opens the new mod's first tree without it, and the server takes that mod as its own.)
    let v = await pick("Nepal (NEP)", "country:NEP");
    rec("(the harness) Nepal opens in country view on the add-on", v.countryView === "NEP" && same(v.working, FX.ADDON), v);
    const switched = await page.evaluate((want) => {
      const flat = (s) => String(s || "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
      const sel = document.getElementById("focusModSelector");
      const o = [...sel.options].find((x) => x.value && flat(x.value) === want);
      if (!o) return false;
      sel.value = o.value;
      sel.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }, String(FX.DEP).replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase());
    rec("(the harness) \"Active mod\" offers Modern Day, and it was chosen", switched, null);
    await page.waitForFunction(() => !loadInFlight && countryView && countryView.tag === "NEP" && !loadedTreeHeldForModChange, null, { timeout: 60000 });
    await page.waitForFunction(() => !sharedWaitingForList && (!countryView || countryViewSharedCounts), null, { timeout: 60000 }).catch(() => {});
    await settle();
    v = await view();
    rec("Nepal opens again in country view, Modern Day the mod the page edits", v.countryView === "NEP" && same(v.working, FX.DEP) && same(v.root, FX.DEP), v);
    // the request the page sent before this fix — no mod named — is refused: the server's own active mod is still the add-on
    const bare = await page.evaluate(async (p) => {
      const r = await fetch("/api/localization/upsert", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: p, entries: { nm_probe_key: { name: "x" } } }) });
      return { status: r.status, body: await r.json().catch(() => null) };
    }, path.join(FX.DEP, "localisation", "english", "modern_day_focus_l_english.yml"));
    rec("(the harness) the server's own active mod is still the add-on: a name write into Modern Day that names no mod is refused", bare.status === 400 && /must be inside/i.test(String(bare.body && bare.body.error)), bare);
    await page.evaluate(() => { selectedIds.clear(); selectedIds.add("gen_b"); openSidebarForSelection(); renderFocuses(); });
    await settle();
    await page.locator("#sb-focus-cost").fill("55");
    await page.locator("#sb-focus-cost").dispatchEvent("input");
    await page.waitForFunction(() => document.getElementById("giveOwnTreeDialog").open, null, { timeout: 20000 });
    await page.waitForFunction(() => !document.getElementById("giveOwnTreeApplyBtn").disabled, null, { timeout: 60000 });
    await page.click("#giveOwnTreeApplyBtn");
    await page.waitForFunction(() => !document.getElementById("giveOwnTreeDialog").open && !loadInFlight && loadedTreeEntry && loadedTreeEntry.kind === "own", null, { timeout: 60000 });
    await page.waitForFunction(() => !sharedWaitingForList, null, { timeout: 60000 }).catch(() => {});
    await settle();
    v = await view();
    rec("NEP_focus.txt is written into Modern Day, and the page is on it, on NEP_gen_b", fs.existsSync(OWN) && same(v.file, OWN) && v.key === "country:NEP" && v.sidebar === "NEP_gen_b" && !v.dirty, v);

    console.log("\n3. a name typed into Nepal's own tree, saved");
    const addon0 = snapshot(FX.ADDON);
    const was = namesOf(FX.DEP, "NEP_gen_b");
    const u0 = upserts.length;
    await rename(NAME);
    v = await save();
    const sent = upserts.slice(u0);
    rec("Save sent the name once, naming the mod the page edits (Modern Day)", sent.length === 1 && same(sent[0].body.modPath, FX.DEP), sent.map((s) => s.body));
    rec("…and the server wrote it", sent.length === 1 && sent[0].status === 200 && sent[0].answer && sent[0].answer.ok === true, sent.map((s) => [s.status, s.answer]));
    const now = namesOf(FX.DEP, "NEP_gen_b");
    rec("the name is in Modern Day's names file for Nepal's tree, in place, once", now.length === 1 && now[0].text === NAME && was.length === 1 && now[0].file === was[0].file, { was, now });
    rec("…nothing of the add-on changed", changesBetween(addon0, snapshot(FX.ADDON)).length === 0, changesBetween(addon0, snapshot(FX.ADDON)));
    rec("…and the page is saved, saying nothing went wrong", !v.dirty && !/fail|refus|unsaved/i.test(v.status), v);

    console.log("\n4. a name write the server refuses");
    await page.route("**/api/localization/upsert", (route) => route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ error: "the test refuses this name" }) }));
    await rename(NAME + " II");
    v = await save();
    await page.unroute("**/api/localization/upsert");
    rec("the page says the server's reason, and that the tree itself was saved", /the test refuses this name/.test(v.status) && /saved/i.test(v.status), v.status);
    rec("…and stays unsaved, so the next Save writes the name", v.dirty === true, v);
    rec("no page error, and no native dialog", errors.length === 0, errors);
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    try { if (browser) await browser.close(); } catch (_) {}
    try { if (srv) { srv.closeAllConnections(); srv.close(); } } catch (_) {}
    try { fs.rmSync(FX.ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
