// #a-shared-tree-dialog-says-what-it-changes #back-to-generic-waits-for-save #a-tree-from-below-offers-a-copy — THE FOCUS PAGE'S
// 🔗 SHARED TREE, "USE YOUR OWN COPY" AND "+ NEW TREE > 🌐 GENERIC TREE", DRIVEN AS A MODDER WOULD ON A MILLENNIUM DAWN ADD-ON.
//
// The owner's case (DESIGN-v2 C3, C4, C5): an add-on over Millennium Dawn, a Steam Workshop download the add-on depends on. Here the
// same shape in a temp folder (testlib-a-country-view-fixture.js, dependencyIn "workshop"), headless Chromium on index.html:
//   1. the 🌐 generic tree is the Workshop's: the banner says why it cannot be saved here and offers "Use your own copy in your mod";
//      the copy is the Workshop file, byte for byte, at the same place in the add-on, and the page edits it
//   2. 🔗 Shared tree on it: Unlink takes the shared tree out of the add-on's copy (every country that uses it)
//   3. Bhutan's view: Link of that shared tree gives Bhutan its own tree, and — the game hides it from Bhutan — asks before it links
//      it THERE; the generic tree stays as it is
//   4. Bhutan's own tree, + New Tree > 🌐 Generic tree, Save: Bhutan starts with the generic tree again, its own tree kept, unused
//   5. Bhutan's own tree again: the same file comes back
// Every game and Workshop file is byte-identical at the end. Run through run-e2e.js.
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { makeCountryViewFixture } = require("./testlib-a-country-view-fixture.js");
const FX = makeCountryViewFixture({ dependencyIn: "workshop" });
const { chromium } = require("playwright");
const { createApp } = require("./server.js");

let checks = 0;
const fails = [];
const ok = (c, m, x) => {
  checks++;
  const why = c || x === undefined ? "" : "   -> " + (typeof x === "string" ? x : JSON.stringify(x)).replace(/\s+/g, " ").slice(0, 900);
  console.log((c ? "  ok   " : "  FAIL ") + m + why);
  if (!c) fails.push(m + why);
};
const hashTree = (dir) => {
  const out = {};
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else out[path.relative(dir, p)] = crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex"); } };
  walk(dir);
  return JSON.stringify(out);
};
const same = (a, b) => !!a && !!b && path.resolve(String(a)).toLowerCase() === path.resolve(String(b)).toLowerCase();
const REL = path.relative(FX.DEP, FX.files.generic).replace(/\\/g, "/");
const MINE = path.join(FX.ADDON, ...REL.split("/"));
const OWN = path.join(FX.ADDON, "common", "national_focus", "BHU_focus.txt");

(async () => {
  console.log("=== FOCUS PAGE: SHARED TREES, YOUR OWN COPY, AND BACK TO THE GENERIC TREE E2E ===");
  const below0 = hashTree(FX.GAME) + hashTree(FX.WORKSHOP);
  const srv = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
  const BASE = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
    await ctx.addInitScript((mod) => {
      try {
        if (!sessionStorage.getItem("sgE2E")) {
          localStorage.setItem("activeModPath", mod);
          localStorage.setItem("nova_seen_welcome", "1");
          localStorage.setItem("hoi4_help_dismissed", "1");
          sessionStorage.setItem("novaBackupWarnShown", "1");
          sessionStorage.setItem("sgE2E", "1");
        }
      } catch (_) {}
    }, FX.ADDON);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e && e.message || e).slice(0, 300)));
    page.on("dialog", (d) => { errors.push("native dialog: " + d.message().slice(0, 200)); d.dismiss().catch(() => {}); });
    const quiet = async (ms = 700) => {
      await page.waitForFunction(() => !loadInFlight && !saveInFlight && !heldRollbackRunning && !copyIntoModInFlight && !focusTreeListFetch && !giveOwnTreeOpening, null, { timeout: 60000 });
      await page.waitForFunction(() => !sharedWaitingForList && (!countryView || countryViewSharedCounts), null, { timeout: 60000 }).catch(() => {});
      await page.waitForTimeout(ms);
    };
    const state = () => page.evaluate(() => {
      const b = document.getElementById("treeViewBanner");
      return { key: loadedTreeEntry && loadedTreeEntry.key, kind: loadedTreeEntry && loadedTreeEntry.kind, countryView: countryView ? countryView.tag : "", file: loadedPath,
        readOnly: loadedTreeReadOnly || "", pending: pendingUnassign ? pendingUnassign.tag : "", status: document.getElementById("statusText").textContent,
        banner: b && !b.hidden ? b.innerText.replace(/\s+/g, " ").trim() : "", info: (document.getElementById("novaInfoModalOverlay") || {}).innerText || "" };
    });
    const pick = async (text, keyPrefix) => {
      const box = page.locator("#countryTreeSelect");
      await box.click();
      await box.fill(text);
      await page.keyboard.press("Enter");
      await page.waitForFunction((k) => !loadInFlight && loadedTreeEntry && String(loadedTreeEntry.key).startsWith(k), keyPrefix, { timeout: 60000 });
      await page.evaluate(() => { try { NovaCombo.close(); } catch (_) {} document.getElementById("countryTreeSelect").blur(); });
      await quiet();
      return state();
    };
    const openShared = async () => {
      await page.click("#sharedFocusToolbarGroup [data-sf-manage]");
      await page.waitForFunction(() => { const o = document.getElementById("sfManagerOverlay"); return !!o && !o.querySelector(".sf-dialog-wait"); }, null, { timeout: 60000 });
      return page.evaluate(() => document.getElementById("sfManagerOverlay").innerText.replace(/\s+/g, " ").trim());
    };
    const confirmReady = async () => {
      await page.waitForFunction(() => document.getElementById("giveOwnTreeDialog").open && !document.getElementById("giveOwnTreeApplyBtn").disabled, null, { timeout: 60000 });
      return page.evaluate(() => document.getElementById("giveOwnTreeDialog").innerText.replace(/\s+/g, " ").trim());
    };

    await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => typeof focusTreeList !== "undefined" && focusTreeList && focusTreeList.countries && !loadInFlight, null, { timeout: 120000 });
    await page.waitForTimeout(800);
    await page.evaluate(() => { for (const d of document.querySelectorAll("dialog[open]")) d.close(); });

    console.log("\n1. the 🌐 generic tree, a Steam Workshop download: your own copy");
    let s = await pick("Generic tree", "generic:");
    ok(same(s.file, FX.files.generic) && /the mod yours depends on/.test(s.readOnly), "it opens from the Workshop, read-only as the mod yours depends on", s);
    ok(s.banner.startsWith("This tree can't be changed here:") && /the mod yours depends on/.test(s.banner) && /Use your own copy in your mod$/.test(s.banner), "the banner says why, and offers your own copy", s.banner);
    const workshopBytes = fs.readFileSync(FX.files.generic);
    await page.click("#treeViewBanner [data-copy-into-mod]");
    await page.waitForFunction((f) => !loadInFlight && !copyIntoModInFlight && loadedPath && loadedPath.replace(/\\/g, "/").toLowerCase() === f, MINE.replace(/\\/g, "/").toLowerCase(), { timeout: 60000 });
    await quiet();
    s = await state();
    ok(fs.existsSync(MINE) && fs.readFileSync(MINE).equals(workshopBytes), "the add-on has the Workshop's file, byte for byte, at the same place", MINE);
    ok(same(s.file, MINE) && !s.readOnly && !s.banner && /is in My Addon now/.test(s.status), "the page edits the add-on's copy", s);

    console.log("\n2. 🔗 Shared tree on the add-on's copy: Unlink");
    let d = await openShared();
    ok(/Linked to the generic tree: offered to the \d+ countries that use it; each shared tree's own conditions decide which of them see it/.test(d) && /SH_hol \(1 focus\) reaches none of them/.test(d), "it says what each shared tree reaches of the countries that use it", d);
    await page.click('#sfManagerOverlay [data-sf-disable="SH_hol"]');
    await quiet();
    s = await state();
    ok(!/shared_focus\s*=\s*SH_hol/.test(fs.readFileSync(MINE, "utf8")) && /^Unlinked SH_hol \(1 focus\) from the generic tree: none of the \d+ countries that use it get it now\./.test(s.status), "Unlink takes it out of the add-on's copy, and says for whom", s.status);
    const mine2 = fs.readFileSync(MINE);

    console.log("\n3. Bhutan's view: Link of a shared tree the game hides from Bhutan");
    await pick("Bhutan (BHU)", "country:BHU");
    d = await openShared();
    ok(/Linked to Bhutan's tree/.test(d) && /first gives Bhutan its own tree, and changes only that one/.test(d), "the dialog speaks of Bhutan's tree", d);
    await page.selectOption("#sfAddSelect", "SH_hol");
    await page.click("#sfManagerOverlay [data-sf-add]");
    let c = await confirmReady();
    ok(c.includes("🔗 Then Nova links SH_hol (1 focus) to Bhutan's own tree, as you asked. The generic tree does not link it, and stays as it is."), "the confirm says where the link goes", c);
    await page.click("#giveOwnTreeApplyBtn");
    await page.waitForSelector("#novaConfirmModalOverlay", { timeout: 60000 });
    const askText = await page.evaluate(() => document.getElementById("novaConfirmModalOverlay").innerText.replace(/\s+/g, " ").trim());
    ok(/^Link this shared tree\? Before SH_hol \(1 focus\) is linked to Bhutan's tree: • The game hides this shared tree for Bhutan/.test(askText), "the game hides it from Bhutan: asked before it is linked", askText);
    await page.click('#novaConfirmModalOverlay [data-act="ok"]');
    await quiet(900);
    s = await state();
    ok(fs.existsSync(OWN) && /^\tshared_focus = SH_hol\r?$/m.test(fs.readFileSync(OWN, "utf8")), "Bhutan's own tree links it", fs.existsSync(OWN) ? "" : "no file");
    ok(fs.readFileSync(MINE).equals(mine2), "the generic tree is as it was", null);
    ok(same(s.file, OWN) && s.kind === "own" && !s.info, "the page is on Bhutan's own tree, with no note repeating what was asked", s);

    console.log("\n4. + New Tree > 🌐 Generic tree, Save");
    await page.click("#newFocusTreeBtn");
    await page.waitForFunction(() => { const g = document.querySelector("[data-ntc-generic]"); return !!g && !g.disabled; }, null, { timeout: 60000 });
    const chooser = await page.evaluate(() => document.getElementById("newTreeChooserDialog").innerText.replace(/\s+/g, " ").trim());
    ok(chooser.includes("🌐 Generic tree Bhutan starts with the generic tree again. Its own tree stays in your mod, unused, and you can give it back later."), "the chooser offers the generic tree again", chooser);
    const ownBefore = fs.readFileSync(OWN);
    await page.click("[data-ntc-generic]");
    await page.waitForFunction(() => !loadInFlight && !!pendingUnassign, null, { timeout: 60000 });
    await quiet();
    s = await state();
    ok(s.pending === "BHU" && same(s.file, MINE) && s.banner.startsWith("Bhutan (BHU) goes back to the generic tree when you Save.") && fs.readFileSync(OWN).equals(ownBefore), "it waits for Save, showing the tree Bhutan will start with; nothing written", s);
    await page.click("#saveBtn");
    await page.waitForFunction(() => !saveInFlight && !loadInFlight && !pendingUnassign && countryView && countryView.tag === "BHU", null, { timeout: 60000 });
    await quiet();
    s = await state();
    const list = await (await fetch(`${BASE}/api/focus/tree-list?modPath=${encodeURIComponent(FX.ADDON)}`)).json();
    ok(list.countries.some((x) => x.tag === "BHU" && x.kind === "generic") && list.others.some((o) => o.treeId === "BHU_focus"), "Save: Bhutan starts with the generic tree, its own tree kept, unused", list.countries.find((x) => x.tag === "BHU"));
    ok(/^Bhutan starts with the generic tree again\. Its own tree, BHU_focus\.txt, stays in your mod, unused/.test(s.status), "…and the page says so", s.status);

    console.log("\n5. Bhutan's own tree again");
    await page.click("#treeViewBanner [data-give-own-tree]");
    c = await confirmReady();
    ok(/Nova gives Bhutan back BHU_focus\.txt/.test(c), "the confirm gives back the same file", c);
    await page.click("#giveOwnTreeApplyBtn");
    await page.waitForFunction(() => !document.getElementById("giveOwnTreeDialog").open && !loadInFlight && loadedTreeEntry && loadedTreeEntry.kind === "own", null, { timeout: 60000 });
    await quiet();
    s = await state();
    ok(same(s.file, OWN) && /\btag\s*=\s*BHU\b/.test(fs.readFileSync(OWN, "utf8")) && fs.readdirSync(path.dirname(OWN)).filter((f) => /^BHU_focus/.test(f)).length === 1, "Bhutan has BHU_focus.txt again, and no second copy", s);

    ok(hashTree(FX.GAME) + hashTree(FX.WORKSHOP) === below0, "every game and Workshop file is byte-identical at the end", null);
    ok(errors.length === 0, "no page error, no native dialog", errors);
  } catch (e) {
    ok(false, "the test ran to its end", String(e && e.message || e).split("\n")[0]);
  } finally {
    try { await browser.close(); } catch (_) {}
    try { srv.closeAllConnections(); } catch (_) {}
    srv.close();
    try { fs.rmSync(FX.ROOT, { recursive: true, force: true }); } catch (_) {}
    console.log(`\n=== focus page shared trees and going back: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
  }
})();
