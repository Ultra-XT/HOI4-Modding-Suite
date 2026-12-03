// ⛔ #country-view-is-read-only — IN COUNTRY VIEW, EVERY TOOLBAR ACTION AND SAVE LEAVE THE TREE IT SHOWS BYTE-IDENTICAL.
//
// Bhutan starts with Millennium Dawn's generic tree, and so do 265 other countries. The focus page shows that tree AS BHUTAN SEES IT
// (DESIGN-v2 C2), and an edit there must never reach the file: it opens "Give Bhutan its own tree?", and Cancel puts the view back
// as it was opened. A write into that file would change the tree of every country that starts with it, in a mod the modder does
// not own. The page holds it at its choke points (app.js): markDirty, saveFileWithOptions, the owner dialog, a 🔗 shared tree's
// Link / Unlink, autosave. And on a tree this page cannot save at all (here: a mod yours depends on), an edit is undone at once and
// a write says "Nothing was written."
//
// Here the dependency is a LOCAL mod beside the add-on (testlib-a-country-view-fixture.js, dependencyIn "mods"): a folder a write
// that got past the page WOULD reach, since /api/save edits the file that is open. Headless Chromium drives index.html with the add-on
// as the working mod, and after EVERY action this holds:
//   - every file of the fixture (the game, the dependency, the add-on) has the bytes AND the modification time it had before; no
//     file was added or removed (a <tree>.focus_editor_temp included); no backup was made (this test's own app data: the
//     run's is shared by every file of a run)
//   - the page is still Bhutan's country view, its tree as it was opened, nothing unsaved
// The actions: every button (and the switch) in the toolbar of index.html — DERIVED from the markup, never listed — and the ones
// the page adds to it (🔗 Shared tree — its dialog's Link and Unlink — and the banner's ✂ button); the dialogs the edit buttons open,
// submitted; a sidebar edit; Save by
// its button and by Ctrl+S with an edit that skipped the choke point (a direct write to the tree: the page's second line of
// defence); autosave's tick; the sidebar's icon Upload and the details' Import DDS, which write a picture and its sprite BEFORE
// any edit is held (no file chooser opens, and a file handed over anyway is refused). Then the 🌐 generic tree and Germany's own
// tree, read-only here: an edit undone, Save, the icon Upload, Import DDS and a 🔗 Unlink write nothing, and say so; their 🔗 dialog
// says why from the start, its Link and Unlink disabled.
// Without playwright or its Chromium it says SKIPPED.
"use strict";
let chromium;
try { ({ chromium } = require("playwright")); } catch (_) {
  console.log("⚠ SKIPPED — playwright is not installed here: no page was driven, so no country view was checked");
  process.exit(0);
}
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { makeCountryViewFixture } = require("./testlib-a-country-view-fixture.js");
const FX = makeCountryViewFixture({ dependencyIn: "mods" });
// This test's own app data (inside its temp folder), BEFORE server.js decides where backups go: a backup made by another file of
// the same run must not read as one made here.
const APPDATA = path.join(FX.ROOT, "appdata");
fs.mkdirSync(APPDATA, { recursive: true });
process.env.APPDATA = APPDATA;
process.env.XDG_CONFIG_HOME = APPDATA;
const { createApp } = require("./server.js");
const { BACKUP_DIR } = require("./safe-write.js");
// an icon a modder might upload, and a .dds the details' Import DDS might be handed: in this test's app data, outside what the
// snapshot compares
const PNG = path.join(APPDATA, "icon.png");
fs.writeFileSync(PNG, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"));
const DDS = path.join(APPDATA, "icon.dds");
fs.writeFileSync(DDS, Buffer.concat([Buffer.from("DDS "), Buffer.alloc(124)]));

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  const why = ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900);
  console.log((ok ? "  ok   " : "  FAIL ") + label + why);
  // the runner shows a failing file's last lines: each failure is repeated there WITH what was seen
  if (!ok) fails.push(label + why);
};

// The toolbar's controls, from the markup: every <button> and checkbox inside <section class="toolbar"> (comments out first).
const INDEX = fs.readFileSync(path.join(__dirname, "public", "index.html"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
const TOOLBAR_HTML = (INDEX.match(/<section class="toolbar">([\s\S]*?)<\/section>/) || [])[1] || "";
const TOOLBAR = [...TOOLBAR_HTML.matchAll(/<(button|input)\b[^>]*>/g)]
  .filter((m) => m[1] === "button" || /\btype="checkbox"/.test(m[0]))
  .map((m) => (m[0].match(/\bid="([^"]+)"/) || [])[1]).filter(Boolean);

/** Every file under the fixture but its app data: bytes and modification time. */
function snapshot() {
  const out = new Map();
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (p === APPDATA) continue;
      if (e.isDirectory()) walk(p);
      else out.set(path.relative(FX.ROOT, p), crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex") + "@" + fs.statSync(p).mtimeMs);
    }
  };
  walk(FX.ROOT);
  return out;
}
function changesBetween(a, b) {
  const out = [];
  for (const [k, v] of a) if (!b.has(k)) out.push("removed " + k); else if (b.get(k) !== v) out.push((b.get(k).split("@")[0] === v.split("@")[0] ? "rewritten (same bytes) " : "changed ") + k);
  for (const k of b.keys()) if (!a.has(k)) out.push("added " + k);
  return out;
}
const backups = () => { try { return fs.readdirSync(BACKUP_DIR, { recursive: true }).map(String).sort(); } catch (_) { return []; } };

(async () => {
  let srv = null, browser = null;
  try {
    rec("(the harness) this test's backups go into its own app data", path.resolve(BACKUP_DIR).startsWith(path.resolve(APPDATA)), BACKUP_DIR);
    rec("(the harness) the toolbar's controls are read from index.html", TOOLBAR.length >= 8 && TOOLBAR.includes("saveBtn") && TOOLBAR.includes("treeOwnerBtn"), TOOLBAR);
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    try { browser = await chromium.launch(); } catch (e) {
      console.log("⚠ SKIPPED — playwright's Chromium would not start here: no page was driven, so no country view was checked (" + String(e && e.message || e).split("\n")[0] + ")");
      return;
    }
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
    await ctx.addInitScript((mod) => {
      try {
        if (!sessionStorage.getItem("cvGuard")) {
          localStorage.setItem("activeModPath", mod);
          localStorage.setItem("nova_seen_welcome", "1");
          localStorage.setItem("hoi4_help_dismissed", "1");
          sessionStorage.setItem("novaBackupWarnShown", "1");
          sessionStorage.setItem("cvGuard", "1");
        }
      } catch (_) {}
    }, FX.ADDON);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e && e.message || e).slice(0, 300)));
    const nativeDialogs = [];
    page.on("dialog", (d) => { nativeDialogs.push(d.message().slice(0, 200)); d.dismiss().catch(() => {}); });
    const inFlight = new Set();
    let lastNet = Date.now();
    page.on("request", (r) => { inFlight.add(r); lastNet = Date.now(); });
    const done = (r) => { inFlight.delete(r); lastNet = Date.now(); };
    page.on("requestfinished", done); page.on("requestfailed", done);
    const settle = async (quietMs = 700, maxMs = 60000) => {
      const t0 = Date.now();
      for (;;) {
        // two frames first: a draw the page has queued (a selection, a roll-back) runs on the next one, and refills the sidebar
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))).catch(() => {});
        const busy = await page.evaluate(() => !!(loadInFlight || saveInFlight || heldRollbackRunning || giveOwnTreeOpening || renderFocusQueued)).catch(() => false);
        if (!busy && inFlight.size === 0 && Date.now() - lastNet >= quietMs) return true;
        if (Date.now() - t0 > maxMs) return false;
        await page.waitForTimeout(100);
      }
    };
    const pick = async (text) => {
      const box = page.locator("#countryTreeSelect");
      await box.click();
      await box.fill(text);
      await page.keyboard.press("Enter");
      await page.waitForFunction((t) => !loadInFlight && loadedTreeEntry && document.getElementById("countryTreeSelect").value.includes(t), text, { timeout: 60000 });
      await page.evaluate(() => document.getElementById("countryTreeSelect").blur());
      await page.waitForFunction(() => !sharedWaitingForList && (!countryView || countryViewSharedCounts), null, { timeout: 60000 }).catch(() => {});
      await settle();
    };
    const view = () => page.evaluate(() => ({
      key: loadedTreeEntry && loadedTreeEntry.key, countryView: countryView ? countryView.tag : "", readOnly: loadedTreeReadOnly || "",
      dirty, file: loadedPath, status: document.getElementById("statusText").textContent,
      tree: JSON.stringify(((parsed && parsed.focuses) || []).map((f) => [f.id, f.cost, f.x, f.y, (localizationMap || {})[f.id] || ""])),
      confirm: document.getElementById("giveOwnTreeDialog").open,
      owner: document.getElementById("treeOwnerDialog").open,
    }));
    const selectFocus = (id) => page.evaluate((fid) => { selectedIds.clear(); selectedIds.add(fid); openSidebarForSelection(); renderFocuses(); syncFocusEditRow(); }, id);
    /** Close what an action opened (but the confirm): the page's own dialogs, a prompt, the 🔗 manager. Returns what was open. */
    const closeLeftovers = () => page.evaluate(() => {
      const open = [];
      for (const d of document.querySelectorAll("dialog[open]")) { if (d.id === "giveOwnTreeDialog") continue; open.push("#" + d.id); try { d.close(); } catch (_) {} }
      for (const b of document.querySelectorAll('[data-act="cancel"]')) { open.push("a prompt"); b.click(); }
      for (const id of ["novaCustomPromptOverlay", "sfManagerOverlay"]) {
        const el = document.getElementById(id);
        if (!el) continue;
        open.push("#" + id);
        const c = [...el.querySelectorAll("button")].find((x) => /cancel|close|✕|×/i.test(x.textContent || "") || x.hasAttribute("data-sf-x"));
        if (c) c.click(); else el.remove();
      }
      return open;
    });
    const confirmIsOpen = () => page.evaluate(() => document.getElementById("giveOwnTreeDialog").open);
    /** The confirm is open: wait for its preview, then Cancel, and wait for the view to be put back. */
    const cancelConfirm = async () => {
      await page.waitForFunction(() => !document.getElementById("giveOwnTreeApplyBtn").disabled || /cannot|could not/i.test(document.getElementById("giveOwnTreeBody").textContent), null, { timeout: 60000 }).catch(() => {});
      await page.click("#giveOwnTreeCancelBtn");
      await page.waitForFunction(() => !document.getElementById("giveOwnTreeDialog").open, null, { timeout: 20000 }).catch(() => {});
      await settle();
    };

    await page.goto(base + "/index.html", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => typeof focusTreeList !== "undefined" && focusTreeList && focusTreeList.countries && !loadInFlight, null, { timeout: 120000 });
    await settle(1200);
    await closeLeftovers();

    console.log("\n1. Bhutan (BHU), in country view");
    await pick("Bhutan (BHU)");
    const opened = await view();
    rec("Bhutan opens in country view, on the generic tree in the dependency", opened.countryView === "BHU" && path.resolve(opened.file || "") === path.resolve(FX.files.generic), opened);
    const disk0 = snapshot();
    const backups0 = backups();
    rec("(the harness) the snapshot sees the generic file", [...disk0.keys()].some((k) => path.resolve(FX.ROOT, k) === path.resolve(FX.files.generic)), [...disk0.keys()].slice(0, 6));
    const runtimeTag = await page.evaluate(() => {
      // what the page adds to the toolbar: the 🔗 shared-tree controls, and the banner's ✂ button
      // (by the data- attribute each carries: the page draws these bars again after a load or a roll-back)
      const ids = [];
      document.querySelectorAll("#sharedFocusToolbarGroup button, #treeViewBanner button").forEach((b) => {
        const attr = [...b.attributes].map((a) => a.name).find((n) => n.startsWith("data-"));
        const box = b.closest("#sharedFocusToolbarGroup, #treeViewBanner");
        if (attr && box) ids.push({ sel: `#${box.id} [${attr}]`, text: b.textContent.trim() });
      });
      return ids;
    });
    rec("(the harness) the page added its 🔗 and ✂ buttons", runtimeTag.some((b) => /Shared tree/.test(b.text)) && runtimeTag.some((b) => /Give Bhutan its own tree/.test(b.text)), runtimeTag);

    /** One action in country view, then the rule: nothing on disk, no backup, Bhutan's view as it was opened. */
    const holds = async (label, act, expect = {}) => {
      await selectFocus("gen_b");
      await settle(); // a selection draws the tree again when its icons arrive, and that refills the focus id box
      const outcome = await act();
      await page.waitForTimeout(250);
      await settle();
      let sawConfirm = !!(outcome && outcome.sawConfirm);
      let sawOwner = !!(outcome && outcome.sawOwner) || (await page.evaluate(() => document.getElementById("treeOwnerDialog").open));
      // a dialog the edit buttons open is submitted: the edit is what is held
      const submitted = await page.evaluate(() => {
        const d = document.querySelector("#createFocusDialog[open], #deleteFocusDialog[open]");
        if (!d) return "";
        for (const inp of d.querySelectorAll("input[required]")) if (!inp.value) inp.value = inp.type === "number" ? "9" : "cv_guard_added";
        const b = d.querySelector('button[type="submit"]');
        if (b) b.click();
        return "#" + d.id;
      });
      if (submitted) { await page.waitForTimeout(250); await settle(); }
      if (await confirmIsOpen()) { sawConfirm = true; await cancelConfirm(); }
      const leftovers = await closeLeftovers();
      if (await confirmIsOpen()) { sawConfirm = true; await cancelConfirm(); }
      await settle();
      const v = await view();
      const changed = changesBetween(disk0, snapshot());
      const madeBackups = backups().filter((b) => !backups0.includes(b));
      const what = [outcome && outcome.note, submitted && `submitted ${submitted}`, sawConfirm && "the confirm opened", leftovers.length && `closed ${leftovers.join(", ")}`].filter(Boolean).join("; ") || "nothing opened";
      rec(`${label}: nothing written (${what})`, changed.length === 0 && madeBackups.length === 0, { changed, madeBackups });
      if (expect.skipped) {
        // the page never knew of an edit that skipped its choke point, so its Cancel has nothing to put back: the test does it
        await page.evaluate(async () => { await rollBackHeldEdit(); });
        await settle();
      } else {
        rec(`${label}: …Bhutan's view, as it was opened`, v.countryView === "BHU" && v.tree === opened.tree && v.dirty === false && v.key === opened.key,
          { countryView: v.countryView, dirty: v.dirty, same: v.tree === opened.tree, key: v.key, status: v.status });
      }
      if (expect.confirm) rec(`${label}: …it opened "Give Bhutan its own tree?"`, sawConfirm, { what, status: v.status });
      if (expect.noOwnerDialog) rec(`${label}: …and not the owner dialog, which writes the tree's header`, !sawOwner, { sawOwner });
      return { sawConfirm, v };
    };
    const clickEl = async (sel) => {
      const disabled = await page.evaluate((s) => { const el = document.querySelector(s); return !el ? "missing" : el.disabled ? "disabled" : ""; }, sel);
      if (disabled) return { note: disabled };
      try { await page.click(sel, { timeout: 3000 }); } catch (e) {
        await page.evaluate((s) => document.querySelector(s).click(), sel);
        return { note: `clicked by script (${String(e && e.message || e).split("\n").find((l) => /intercepts|not visible|outside/.test(l)) || "the pointer could not reach it"})` };
      }
      return { note: "" };
    };

    console.log("\n2. every control of the toolbar (from index.html), in country view");
    const EDITS = new Set(["addFocusBtn", "deleteFocusBtn", "applyFocusIdBtn"]);
    for (const id of TOOLBAR) {
      const sel = "#" + id;
      const isSwitch = await page.evaluate((s) => { const el = document.querySelector(s); return !!el && el.type === "checkbox"; }, sel);
      if (isSwitch) {
        // the autosave switch: on, a tick with the tree marked unsaved, off again
        await holds(`#${id} (switched on, and a tick)`, async () => {
          await page.evaluate((s) => { const el = document.querySelector(s); if (!el.checked) el.click(); }, sel);
          await page.evaluate(async () => { dirty = true; try { await runAutosaveTick(); } finally { dirty = false; } });
          await page.evaluate((s) => { const el = document.querySelector(s); if (el.checked) el.click(); }, sel);
          return { note: "autosave ran its tick" };
        });
        continue;
      }
      await holds(`#${id}`, async () => {
        let typed = "";
        if (id === "applyFocusIdBtn") {
          await page.locator("#focusIdInput").fill("gen_b_renamed");
          typed = await page.evaluate(() => `typed ${document.getElementById("focusIdInput").value} for ${[...selectedIds].join()}`);
        }
        const r = await clickEl(sel);
        return typed ? { note: [typed, r.note].filter(Boolean).join(", ") } : r;
      }, { confirm: EDITS.has(id) || id === "treeOwnerBtn", noOwnerDialog: id === "treeOwnerBtn" });
    }

    console.log("\n3. what the page adds to the toolbar: the 🔗 shared-tree controls and the banner's ✂ button");
    for (const b of runtimeTag) {
      if (/Shared tree/.test(b.text)) {
        // 🔗 Shared tree opens its dialog (C3): its Link and its Unlink each open "Give Bhutan its own tree?", and write nothing
        for (const [what, sel] of [["Link", "[data-sf-add]"], ["Unlink", "[data-sf-disable]"]]) {
          await holds(`"${b.text}", then ${what} in its dialog`, async () => {
            const r = await clickEl(b.sel);
            await page.waitForFunction(() => { const o = document.getElementById("sfManagerOverlay"); return !!o && !o.querySelector(".sf-dialog-wait"); }, null, { timeout: 30000 }).catch(() => {});
            const hit = await page.evaluate((s) => { const x = document.querySelector("#sfManagerOverlay " + s); if (!x) return "missing"; if (x.disabled) return "disabled"; x.click(); return ""; }, sel);
            return { note: [r.note, hit && `its ${what} button was ${hit}`].filter(Boolean).join(", ") };
          }, { confirm: true });
        }
        continue;
      }
      await holds(`"${b.text}"`, () => clickEl(b.sel), { confirm: /Give Bhutan/.test(b.text) });
    }

    console.log("\n4. an edit in the sidebar, and Save");
    await holds("the cost of a focus, edited in the sidebar", async () => {
      await page.locator("#sb-focus-cost").fill("77");
      await page.locator("#sb-focus-cost").dispatchEvent("input");
      return { note: "" };
    }, { confirm: true });
    // the icon Upload and Import DDS write a picture and its sprite before the icon edit that is held: the confirm instead
    await holds("the sidebar's icon Upload", async () => {
      const chooser = page.waitForEvent("filechooser", { timeout: 1500 }).then(() => true, () => false);
      const r = await clickEl("#uploadFocusIconBtn");
      const opened = await chooser;
      rec("the sidebar's icon Upload: …opens no file chooser", !opened, { opened, note: r.note });
      return r;
    }, { confirm: true });
    await holds("an icon handed to the sidebar's Upload anyway", async () => {
      await page.setInputFiles("#focusIconUploadInput", PNG);
      return { note: "" };
    }, { confirm: true });
    await holds("Import DDS of the focus's details (its file picker stubbed)", async () => {
      const picks = await page.evaluate(async ({ dds, fid }) => {
        window.__ddsPicks = 0;
        window.focusEditor = { pickGfxDdsFile: async () => { window.__ddsPicks++; return dds; } };
        try { detailsDialogEl.dataset.focusId = fid; await importFocusDdsForDetails(); } finally { delete window.focusEditor; }
        return window.__ddsPicks;
      }, { dds: DDS, fid: "gen_b" });
      rec("Import DDS: …its file picker never opened", picks === 0, { picks });
      return { note: "" };
    }, { confirm: true });
    // An edit that skipped markDirty (the tree changed in place, marked unsaved): Save must still write nothing.
    const skipped = () => page.evaluate(() => { const f = parsed.focuses.find((x) => x.id === "gen_b"); f.cost = 41; dirty = true; refreshPrimaryButtons(); });
    await holds("the Save button, with an edit that skipped the choke point", async () => { await skipped(); return clickEl("#saveBtn"); }, { confirm: true, skipped: true });
    // the suite's navigation offers "Save" when the modder leaves the page with unsaved work (window.__focusEditorSaveBeforeExit)
    await holds("Save on leaving the page, with an edit that skipped the choke point", async () => {
      await skipped();
      await page.evaluate(async () => { await window.__focusEditorSaveBeforeExit(); });
      return { note: "" };
    }, { confirm: true, skipped: true });
    await holds("an autosave snapshot, asked for directly", async () => {
      await skipped();
      await page.evaluate(async () => { await saveFileWithOptions({ fromAuto: true, snapshot: true }); });
      // the edit that skipped the choke point is not the page's to keep: put it back as the confirm's Cancel would
      await page.evaluate(async () => { await rollBackHeldEdit(); });
      return { note: "" };
    });
    await holds("Link and Disable of a 🔗 shared tree, asked for directly", async () => {
      await page.evaluate(async () => { await cfSaveSharedConnection("SH_flag", false); });
      await page.waitForTimeout(250);
      await settle();
      let saw = false;
      if (await confirmIsOpen()) { saw = true; await cancelConfirm(); }
      await page.evaluate(async () => { await cfSaveSharedConnection("GCC_root", true); });
      return { note: "", sawConfirm: saw };
    }, { confirm: true });
    rec("no page error in country view", errors.length === 0, errors);

    console.log("\n5. trees this page cannot save: the 🌐 generic tree and Germany's own tree (both in the mod the add-on depends on)");
    const readOnlyTree = async (text, label) => {
      await pick(text);
      const v0 = await view();
      rec(`${label}: read-only, saying why`, !v0.countryView && /Modern Day/.test(v0.readOnly) && /depends on/.test(v0.readOnly), v0);
      const first = await page.evaluate(() => parsed.focuses[0].id);
      await selectFocus(first);
      await page.locator("#sb-focus-cost").fill("66");
      await page.locator("#sb-focus-cost").dispatchEvent("input");
      await page.waitForTimeout(300);
      await settle();
      const v1 = await view();
      rec(`${label}: an edit is undone at once`, v1.tree === v0.tree && v1.dirty === false && /can't be changed here/.test(v1.status) && /undone/.test(v1.status), { same: v1.tree === v0.tree, dirty: v1.dirty, status: v1.status });
      await page.evaluate(() => { const f = parsed.focuses[0]; f.cost = 41; dirty = true; refreshPrimaryButtons(); });
      await page.evaluate(async () => { await saveFileWithOptions({}); });
      await settle();
      const v2 = await view();
      rec(`${label}: Save writes nothing, and says so`, /Nothing was written/.test(v2.status) && !v2.confirm, v2.status);
      await page.evaluate(async () => { await rollBackHeldEdit(); });
      await settle();
      // the sidebar's icon Upload, an icon handed to it anyway, and the details' Import DDS
      await selectFocus(first);
      await settle();
      await page.evaluate(() => setStatus(""));
      const chooser = page.waitForEvent("filechooser", { timeout: 1500 }).then(() => true, () => false);
      await clickEl("#uploadFocusIconBtn");
      const chose = await chooser;
      const vu = await view();
      rec(`${label}: the icon Upload opens no file chooser, and says nothing was written`, !chose && /Nothing was written/.test(vu.status), { chose, status: vu.status });
      await page.evaluate(() => setStatus(""));
      await page.setInputFiles("#focusIconUploadInput", PNG);
      await settle();
      const vf = await view();
      rec(`${label}: …an icon handed to it anyway is not uploaded, and it says so`, /Nothing was written/.test(vf.status), vf.status);
      await page.evaluate(() => setStatus(""));
      const picks = await page.evaluate(async ({ dds, fid }) => {
        window.__ddsPicks = 0;
        window.focusEditor = { pickGfxDdsFile: async () => { window.__ddsPicks++; return dds; } };
        try { detailsDialogEl.dataset.focusId = fid; await importFocusDdsForDetails(); } finally { delete window.focusEditor; }
        return window.__ddsPicks;
      }, { dds: DDS, fid: first });
      await settle();
      const vd = await view();
      rec(`${label}: Import DDS opens no file picker, and says nothing was written`, picks === 0 && /Nothing was written/.test(vd.status), { picks, status: vd.status });
      // its 🔗 shared trees, through the manager the toolbar opens when it has one
      const manager = await page.evaluate(() => { const m = document.querySelector("#sharedFocusToolbarGroup [data-sf-manage]"); if (m) m.click(); return !!m; });
      let held = null;
      if (manager) {
        // C3: the dialog says why from the start, and offers nothing that would write: its Link and Unlink are disabled
        await page.waitForFunction(() => { const o = document.getElementById("sfManagerOverlay"); return !!o && !o.querySelector(".sf-dialog-wait"); }, null, { timeout: 30000 }).catch(() => {});
        held = await page.evaluate(() => {
          const o = document.getElementById("sfManagerOverlay");
          if (!o) return { open: false };
          const buttons = [...o.querySelectorAll("[data-sf-disable], [data-sf-add]")];
          for (const b of buttons) b.click();   // a click on a disabled button: nothing
          return { open: true, why: ((o.querySelector("[data-sf-held]") || {}).textContent || "").trim(), buttons: buttons.length, enabled: buttons.filter((b) => !b.disabled).length };
        });
        await settle();
        rec(`${label}: its 🔗 dialog says why it cannot link or unlink here, its Link and Unlink disabled`, held.open && held.buttons > 0 && held.enabled === 0 && /can't be changed here/.test(held.why) && /Linking and unlinking would change that file/.test(held.why), held);
        await closeLeftovers();
      }
      await page.evaluate(async () => { await cfSaveSharedConnection("SH_flag", false); });
      await settle();
      const v4 = await view();
      rec(`${label}: a 🔗 Unlink asked for directly writes nothing, and says so`, /Nothing was written/.test(v4.status), v4.status);
      await page.evaluate(() => document.getElementById("treeOwnerBtn").click());
      await settle();
      const v5 = await view();
      rec(`${label}: the owner button writes nothing, and says so`, !v5.owner && /Nothing was written/.test(v5.status), { owner: v5.owner, status: v5.status });
      await closeLeftovers();
      const changed = changesBetween(disk0, snapshot());
      const madeBackups = backups().filter((b) => !backups0.includes(b));
      rec(`${label}: nothing on disk changed, no backup`, changed.length === 0 && madeBackups.length === 0, { changed, madeBackups });
      return { manager, held };
    };
    const g = await readOnlyTree("Generic tree", "🌐 the generic tree");
    rec("(the harness) the 🌐 generic tree's toolbar offered its 🔗 dialog, with shared trees in it", g.manager && !!g.held && g.held.buttons > 0, g);
    await readOnlyTree("Germany (GER)", "Germany's own tree");
    rec("no page error on the read-only trees", errors.length === 0, errors);
    rec("no native browser dialog was raised", nativeDialogs.length === 0, nativeDialogs);
  } catch (e) {
    rec("the test ran to its end", false, e && e.stack);
  } finally {
    try { if (browser) await browser.close(); } catch (_) {}
    if (srv) { try { srv.closeAllConnections(); } catch (_) {} srv.close(); }
    try { fs.rmSync(FX.ROOT, { recursive: true, force: true }); } catch (_) {}
    console.log(`\n=== country view writes nothing into the tree it shows: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
  }
})();
