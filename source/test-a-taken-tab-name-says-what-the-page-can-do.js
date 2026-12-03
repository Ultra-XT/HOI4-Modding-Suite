// ⛔ #a-taken-tab-name-the-page-does-not-draw — + CUSTOM TAB'S REFUSAL SAYS WHAT THE MODDER CAN DO, FOR A TAB THE PAGE DOES NOT DRAW.
//
// + Custom Tab refuses a name whose folder the game's layers already declare (#create-tab-takes-over-a-base-tab), on the page,
// against gui-layout's allFolders, and said: "This mod already has a research tab with the folder … To change that tab's icon, name
// or ledger, select it and use ✎ Edit Tab". Edit Tab changes only a tab on the strip, and the strip draws no tab for a declared
// folder the DLC filter hides (vanilla's armour_folder while No Step Back is on, whose own Armour tab is nsb_armour_folder), for a
// doctrine folder, or for one with no technologies in the mod. So "Armour" was answered with a tab to select that is not there, or
// is another folder's. Now the refusal says why the page draws no tab for it, and asks for another name (or, for a folder the DLC
// filter hides, to turn its DLC on first); a tab on the strip is answered as before. The reason that holds whichever DLCs are
// ticked comes first: a doctrine folder the DLC filter also hides (special_forces_doctrine_folder with its DLCs unticked) is
// answered as a doctrine folder, since ticking DLCs would not bring a tab for it.
//
// Pinned through the real page (public/research.js in headless Chromium, on the installed base game, every request the page's own):
// the folders are DERIVED from what gui-layout answers and what the strip draws, not typed in. The base game is only read; every
// folder written is this test's own mkdtemp sandbox.
"use strict";
const fs = require("fs");
const path = require("path");
const T = require("./testlib-research-tabs.js");

if (!fs.existsSync(path.join(T.GAME, "common", "technology_tags", "00_technology.txt"))) {
  console.log("SKIPPED — the base game is not installed here, so there is no research screen to refuse a tab on");
  process.exit(0);
}
const S = T.sandbox("nova-taken-tab-name-");
const { createApp } = require("./server.js");
const C = T.checks("a taken tab name says what the page can do");

// The name a modder types for `folder`: the page makes `<slug>_folder` of it (research.js, + Custom Tab).
const nameFor = (folder) => folder.replace(/_folder$/, "").split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
const slugOf = (name) => { let s = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, ""); if (/^[0-9]/.test(s)) s = "t" + s; return s; };
const typeable = (folder) => /^[a-z][a-z0-9]*(_[a-z0-9]+)*_folder$/.test(folder) && `${slugOf(nameFor(folder))}_folder` === folder;
const hasDlcGate = (a) => !!a && (!!a.dlcExpr || (a.requireDlc || []).length > 0 || (a.forbidDlc || []).length > 0 || (a.requireAnyDlc || []).length > 0);

async function openPage(ctx, base) {
  const page = await ctx.newPage();
  const errors = [], posts = [];
  page.on("pageerror", (e) => errors.push(String((e && e.message) || e).slice(0, 200)));
  page.on("dialog", (d) => d.dismiss().catch(() => {}));
  page.on("request", (r) => { if (r.method() === "POST" && r.url().startsWith(base)) posts.push(r.url().slice(base.length).split("?")[0]); });
  await page.goto(`${base}/research.html`, { waitUntil: "load" });
  const tabs = () => page.$$eval(".folder-tab", (els) => els.map((e) => e.textContent.trim()));
  const said = () => page.evaluate(() => window.__said.slice());
  const waitFor = async (test, ms = 90000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { if (await test()) return true; await page.waitForTimeout(250); }
    return false;
  };
  const ready = await waitFor(async () => { const t = await tabs(); return t.includes("+ Custom Tab") && t.some((x) => /Engineering/.test(x)); });
  // The folders the strip draws a game tab for: each game tab's element carries data-tab="ftab_<folder>".
  const stripFolders = () => page.$$eval(".folder-tab", (els) => els.map((e) => e.dataset.tab || "").filter((k) => k.startsWith("ftab_")).map((k) => k.slice(5)));
  const createTab = async (name) => {
    const s0 = (await said()).length, p0 = posts.length;
    await page.evaluate(() => { const b = [...document.querySelectorAll(".folder-tab")].find((e) => e.textContent.trim() === "+ Custom Tab"); b.click(); });
    await page.fill("#customTabNameInput", name);
    await page.evaluate(() => document.getElementById("confirmCustomTabBtn").click());
    await waitFor(async () => (await said()).length > s0, 30000);
    await page.evaluate(() => { const m = document.getElementById("customTabModal"); if (m) m.style.display = "none"; });
    return { said: (await said()).slice(s0), posts: posts.slice(p0) };
  };
  return { page, errors, posts, ready, tabs, said, stripFolders, createTab, close: () => page.close() };
}

(async () => {
  let chromium = null;
  try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
  if (!chromium) {
    C.rec("playwright is here to drive the page", false);
    C.finish();
    return;
  }
  const app = await T.startServer(createApp);
  const browser = await chromium.launch();
  try {
    const mod = T.makeMod(S.mods, "Taken Tab Name");
    const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
    await ctx.addInitScript((m) => {
      try {
        localStorage.setItem("activeModPath", m);
        localStorage.setItem("nova_seen_welcome", "1");
        localStorage.setItem("hoi4_help_dismissed", "1");
        localStorage.setItem("nova_startup_backup_warning_seen", "1");
        sessionStorage.setItem("novaBackupWarnShown", "1");
      } catch (_) {}
      window.__said = [];
      window.showNovaInfoModal = (title, body) => { window.__said.push({ title: String(title), body: String(body) }); };
    }, mod);
    await ctx.route("**/api/update-check**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":false}' }));
    const P = await openPage(ctx, app.base);
    C.rec("the research page draws the base game's tabs", P.ready, await P.tabs());

    // What the page refuses on (gui-layout, as the page reads it when it loads) and what its strip draws.
    const gl = (await app.get("/api/research/gui-layout", { modPath: mod })).body;
    const all = gl.allFolders || [], avail = gl.folderAvailability || {};
    const strip = await P.stripFolders();
    const hidden = all.filter((f) => typeable(f) && !strip.includes(f));
    const dlcHidden = hidden.find((f) => hasDlcGate(avail[f]) && !(avail[f] || {}).doctrine);
    const doctrine = hidden.find((f) => (avail[f] || {}).doctrine && !hasDlcGate(avail[f]));
    const drawn = all.find((f) => typeable(f) && strip.includes(f));
    C.rec("the base game declares a folder the DLC filter hides, a doctrine folder, and one the strip draws (derived, not typed)",
      !!dlcHidden && !!doctrine && !!drawn, { dlcHidden, doctrine, drawn, strip });

    const refusedOnPage = (r) => r.posts.length === 0 && r.said.length === 1;
    if (dlcHidden) {
      const r = await P.createTab(nameFor(dlcHidden));
      const body = (r.said[0] || {}).body || "";
      C.rec(`⭐ "${nameFor(dlcHidden)}" (${dlcHidden}, hidden by the DLC filter) is refused on the page, and nothing is sent`, refusedOnPage(r), r);
      C.rec("⭐ …without telling the modder to select a tab that is not on the strip", !/select it and use ✎ Edit Tab/.test(body), body);
      C.rec("…and it says the DLCs ticked under 🎮 DLCs hide that folder, names it, and asks for another name or other DLCs ticked",
        /under 🎮 DLCs hide it/.test(body) && body.includes(dlcHidden) && /another name/.test(body) && /Edit Tab/.test(body), body);
    }
    if (doctrine) {
      const r = await P.createTab(nameFor(doctrine));
      const body = (r.said[0] || {}).body || "";
      C.rec(`⭐ "${nameFor(doctrine)}" (${doctrine}, a doctrine folder) is refused on the page, and nothing is sent`, refusedOnPage(r), r);
      C.rec("⭐ …without telling the modder to select it or to use Edit Tab on it", !/Edit Tab/.test(body), body);
      C.rec("…and it says the folder holds doctrines, names it, and asks for another name", /holds doctrines/.test(body) && body.includes(doctrine) && /another name/.test(body), body);
    }
    if (drawn) {
      const r = await P.createTab(nameFor(drawn));
      const said = r.said[0] || {};
      C.rec(`CONTROL: "${nameFor(drawn)}" (${drawn}, on the strip) is refused as before: "That tab already exists", select it and use ✎ Edit Tab`,
        refusedOnPage(r) && said.title === "That tab already exists" && /select it and use ✎ Edit Tab/.test(said.body || ""), r);
    }
    // A doctrine folder that is DLC-gated too (vanilla's special_forces_doctrine_folder), with every DLC unticked in the page's own
    // 🎮 DLCs list: no DLC set draws a doctrine folder, so the refusal names the doctrine and gives no DLC advice, which would send the
    // modder to tick DLCs for a tab that still would not appear.
    const dlcDoctrine = all.find((f) => typeable(f) && (avail[f] || {}).doctrine && hasDlcGate(avail[f]));
    C.rec("the base game declares a doctrine folder that is DLC-gated too (derived, not typed)", !!dlcDoctrine, { dlcDoctrine });
    if (dlcDoctrine) {
      // Each tick box redraws the list when it changes, so the next one is looked up afresh.
      await P.page.evaluate(() => {
        for (let guard = 0; guard < 100; guard++) {
          const cb = [...document.querySelectorAll("#dlcFilterList input[type=checkbox]")].find((c) => c.checked);
          if (!cb) break;
          cb.click();
        }
      });
      const dlcText = await P.page.$eval("#dlcFilterBtn", (b) => b.textContent).catch(() => "");
      C.rec(`every DLC is unticked in the page's list (its button says "${dlcText}")`, /\(0\/[1-9]/.test(dlcText), dlcText);
      const r = await P.createTab(nameFor(dlcDoctrine));
      const body = (r.said[0] || {}).body || "";
      C.rec(`⭐ "${nameFor(dlcDoctrine)}" (${dlcDoctrine}, a doctrine folder its DLCs hide as well) is refused on the page, and nothing is sent`, refusedOnPage(r), r);
      C.rec("⭐ …naming the doctrine, with no DLC advice and no Edit Tab", /holds doctrines/.test(body) && !/DLCs/.test(body) && !/Edit Tab/.test(body), body);
    }
    C.rec("…with no script error on the page", P.errors.length === 0, P.errors);
    await P.close();
    await ctx.close();
  } catch (err) {
    C.rec("the harness ran to the end", false, err && err.stack ? err.stack.split("\n").slice(0, 6).join(" | ") : String(err));
  } finally {
    try { await browser.close(); } catch (_) {}
    await app.close();
    C.finish();
  }
})();
