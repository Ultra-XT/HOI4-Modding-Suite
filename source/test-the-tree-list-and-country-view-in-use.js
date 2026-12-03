// ⛔ #generic-tree-list #country-view — THE FOCUS PAGE'S TREE LIST AND COUNTRY VIEW, USED THE WAY A MODDER USES THEM.
//
// DESIGN-v2 C1 and C2, and what driving them by hand found on 2026-11-29 (Millennium Dawn under an add-on, in a sandbox):
//   1. THE LIST'S PANEL opens over the toolbar's second row, and it was drawn UNDER it (the toolbar is z-index 1000000, the panel
//      9999): its first rows — the 🌐 generic tree, the only match of a search — could be neither seen nor clicked. A press on a focus
//      left it open (the canvas cancels that pointerdown, so no mousedown ever came). And a country typed and Entered before the
//      box's own reopen timer had run brought the whole list back over the choice just made.
//   2. WHAT THE LIST OPENS: every tree with keepRoot, so the working mod ("Active mod") never moves because a tree was looked at; and
//      every tree that has a country asks /api/focus/shared with tag= (the branches THAT country gets), while the 🌐 generic tree
//      asks nothing (it draws no shared branch).
//   3. AFTER "GIVE BHUTAN ITS OWN TREE" the page opens the copy ON the focus being changed, by the name the copy gives it: the sidebar
//      had stayed on the generic tree's focus, still showing the very edit the copy did not take, beside "Make your change again
//      here". And a tree opened without the focus the sidebar shows closes the sidebar.
//   4. "ACTIVE MOD" CHANGED UNDER A COUNTRY VIEW: the view is the tree as the mod before has it, so it is held at once, and the same
//      country opens again for the mod chosen, whose confirm names THAT mod. It used to stay a country view of the old mod while
//      "Give … its own tree" asked the new mod for its preview.
//   5. A PICKED TREE OPENS AT ITS START: the canvas kept the scroll of the tree before, and Qatar picked after Belgium's Benelux branch
//      (or the 🌐 generic tree after Qatar) opened over empty grid.
//   6. THE LIST'S PANEL at the app's own window size cut the hint of 404 of Millennium Dawn's 405 rows (its tree, its file, its mod,
//      read-only): it is as wide as it asks, moved left to stay in the window, and a long hint wraps.
//   7. THE "LOADING…" VEIL, which covers the page while a request is slow, says what is being read (the list, a country's shared trees)
//      instead of hiding the page's own words for that wait.
// Headless Chromium drives index.html over testlib-a-country-view-fixture.js, the dependency a LOCAL mod so that "Active mod" offers
// both mods. Nothing is written outside the fixture's temp folder. Without playwright or its Chromium it says SKIPPED.
"use strict";
let chromium;
try { ({ chromium } = require("playwright")); } catch (_) {
  console.log("⚠ SKIPPED — playwright is not installed here: no page was driven, so neither the tree list nor a country view was checked");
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
  // the runner shows a failing file's last lines: each failure is repeated there WITH what was seen
  if (!ok) fails.push(label + why);
};
const same = (a, b) => !!a && !!b && path.resolve(String(a)).toLowerCase() === path.resolve(String(b)).toLowerCase();
const OWN = path.join(FX.ADDON, "common", "national_focus", "BHU_focus.txt");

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
  for (const [k, v] of a) if (!b.has(k)) out.push("removed " + k); else if (b.get(k) !== v) out.push("changed " + k);
  for (const k of b.keys()) if (!a.has(k)) out.push("added " + k);
  return out;
}

(async () => {
  let srv = null, browser = null;
  try {
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    try { browser = await chromium.launch(); } catch (e) {
      console.log("⚠ SKIPPED — playwright's Chromium would not start here: no page was driven, so neither the tree list nor a country view was checked (" + String(e && e.message || e).split("\n")[0] + ")");
      return;
    }
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
    await ctx.addInitScript((mod) => {
      try {
        if (!sessionStorage.getItem("tlGuard")) {
          localStorage.setItem("activeModPath", mod);
          localStorage.setItem("nova_seen_welcome", "1");
          localStorage.setItem("hoi4_help_dismissed", "1");
          sessionStorage.setItem("novaBackupWarnShown", "1");
          sessionStorage.setItem("tlGuard", "1");
        }
      } catch (_) {}
    }, FX.ADDON);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e && e.message || e).slice(0, 300)));
    page.on("dialog", (d) => { errors.push("a native dialog: " + d.message().slice(0, 200)); d.dismiss().catch(() => {}); });
    // what the page asks the server: every POST /api/load (a tree it opens) and every GET /api/focus/shared (the branches it draws)
    const loads = [], asks = [];
    const inFlight = new Set();
    let lastNet = Date.now();
    page.on("request", (r) => {
      inFlight.add(r);
      lastNet = Date.now();
      const [p, q] = r.url().split("?");
      if (r.method() === "POST" && /\/api\/load$/.test(p)) {
        let body = {};
        try { body = JSON.parse(r.postData() || "{}"); } catch (_) { body = { unreadable: String(r.postData()).slice(0, 200) }; }
        loads.push(body);
      }
      if (r.method() === "GET" && /\/api\/focus\/shared$/.test(p)) asks.push(Object.fromEntries(new URLSearchParams(q || "")));
    });
    const done = (r) => { inFlight.delete(r); lastNet = Date.now(); };
    page.on("requestfinished", done);
    page.on("requestfailed", done);
    const settle = async (quietMs = 700, maxMs = 60000) => {
      const t0 = Date.now();
      for (;;) {
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))).catch(() => {});
        const busy = await page.evaluate(() => !!(loadInFlight || saveInFlight || heldRollbackRunning || giveOwnTreeOpening || renderFocusQueued)).catch(() => false);
        if (!busy && inFlight.size === 0 && Date.now() - lastNet >= quietMs) return true;
        if (Date.now() - t0 > maxMs) return false;
        await page.waitForTimeout(100);
      }
    };
    const view = () => page.evaluate(() => ({
      key: loadedTreeEntry && loadedTreeEntry.key, kind: loadedTreeEntry && loadedTreeEntry.kind, countryView: countryView ? countryView.tag : "",
      readOnly: loadedTreeReadOnly || "", file: loadedPath, dirty, status: document.getElementById("statusText").textContent,
      working: localStorage.getItem("activeModPath") || "", selector: (document.getElementById("focusModSelector") || {}).value || "",
      root: String(editorActiveRootPath || ""), selected: [...selectedIds],
      sidebar: document.body.classList.contains("sidebar-open") ? (document.getElementById("sidebar-focus-id") || {}).textContent : "",
      days: (document.getElementById("sb-focus-cost") || {}).value,
    }));
    /** Pick an entry of the list as a modder does (click, type, Enter); returns what the page asked the server meanwhile. */
    const pick = async (text, keyPrefix) => {
      const a0 = asks.length, l0 = loads.length;
      const box = page.locator("#countryTreeSelect");
      await box.click();
      await box.fill(text);
      await page.keyboard.press("Enter");
      await page.waitForFunction((k) => !loadInFlight && loadedTreeEntry && String(loadedTreeEntry.key).startsWith(k), keyPrefix, { timeout: 60000 });
      await page.evaluate(() => document.getElementById("countryTreeSelect").blur());
      await page.waitForFunction(() => !sharedWaitingForList && (!countryView || countryViewSharedCounts), null, { timeout: 60000 }).catch(() => {});
      await settle();
      return { asks: asks.slice(a0), loads: loads.slice(l0), v: await view() };
    };
    const selectFocus = async (id) => {
      await page.evaluate((fid) => { selectedIds.clear(); selectedIds.add(fid); openSidebarForSelection(); renderFocuses(); }, id);
      await settle();
    };
    const editDays = async (days) => {
      await page.locator("#sb-focus-cost").fill(String(days));
      await page.locator("#sb-focus-cost").dispatchEvent("input");
      await page.waitForFunction(() => document.getElementById("giveOwnTreeDialog").open, null, { timeout: 20000 });
      await page.waitForFunction(() => !document.getElementById("giveOwnTreeApplyBtn").disabled || /cannot/i.test(document.getElementById("giveOwnTreeBody").textContent), null, { timeout: 60000 });
      return page.evaluate(() => document.getElementById("giveOwnTreeDialog").innerText.replace(/\s+/g, " ").trim());
    };
    const stillTheAddon = (v) => same(v.working, FX.ADDON) && same(v.selector, FX.ADDON);
    const asksFor = (xs, tag) => xs.length > 0 && xs.every((q) => q.tag === tag);

    await page.goto(base + "/index.html", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => typeof focusTreeList !== "undefined" && focusTreeList && focusTreeList.countries && !loadInFlight, null, { timeout: 120000 });
    await settle(1200);
    await page.evaluate(() => { for (const d of document.querySelectorAll("dialog[open]")) d.close(); });

    console.log("\n1. Bhutan (BHU), from the list");
    let p = await pick("Bhutan (BHU)", "country:BHU");
    rec("Bhutan opens in country view, on the generic tree of the mod the add-on depends on", p.v.countryView === "BHU" && same(p.v.file, FX.files.generic), p.v);
    rec("…asking for the shared trees BHUTAN gets (tag=BHU)", asksFor(p.asks, "BHU"), p.asks);
    rec("…and \"Active mod\" is still the add-on", stillTheAddon(p.v), { working: p.v.working, selector: p.v.selector });

    console.log("\n2. the list's panel");
    await page.click("#countryTreeSelect");
    await page.waitForSelector(".nova-combo .nc-opt", { timeout: 10000 });
    const top = await page.evaluate(() => {
      const first = document.querySelector(".nova-combo .nc-opt");
      const r = first.getBoundingClientRect();
      const t = document.querySelector("section.toolbar").getBoundingClientRect();
      const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { row: first.textContent.trim().slice(0, 80), overToolbar: r.top < t.bottom && r.bottom > t.top, onTop: !!at && first.contains(at),
        at: at ? `${at.tagName.toLowerCase()}#${at.id}.${String(at.className).slice(0, 60)}` : "" };
    });
    rec("(the harness) the panel's first row lies over the toolbar", top.overToolbar, top);
    rec("the panel's first row is drawn over the toolbar: a click there reaches the row", top.onTop, top);
    await page.keyboard.press("Escape");
    await page.evaluate(() => document.getElementById("countryTreeSelect").blur());

    // a press on a focus of the canvas, the list open
    await page.click("#countryTreeSelect");
    await page.waitForSelector(".nova-combo .nc-opt", { timeout: 10000 });
    const at = await page.evaluate(() => {
      window.__mousedowns = 0;
      if (!window.__countingMousedowns) { window.__countingMousedowns = true; document.addEventListener("mousedown", () => { window.__mousedowns++; }, true); }
      // a focus the panel does not cover
      for (const n of document.querySelectorAll(".node[data-focus-id]:not(.node--shared)")) {
        const r = n.getBoundingClientRect();
        const x = r.left + r.width / 2, y = r.top + r.height * 0.7;
        const hit = document.elementFromPoint(x, y);
        if (hit && n.contains(hit)) return { x, y, id: n.dataset.focusId };
      }
      return null;
    });
    rec("(the harness) a focus of the canvas lies outside the panel", !!at, at);
    if (at) {
      await page.mouse.move(at.x, at.y);
      await page.mouse.down();
      await page.mouse.up();
      await page.waitForTimeout(200);
      const after = await page.evaluate(() => ({ panel: !!document.querySelector(".nova-combo"), mousedowns: window.__mousedowns }));
      rec("(the harness) the canvas cancelled that press: no mousedown reached the page", after.mousedowns === 0, after);
      rec(`a press on a focus of the canvas (${at.id}) closes the list`, !after.panel, after);
    }
    await page.evaluate(() => { NovaCombo.close(); document.getElementById("countryTreeSelect").blur(); });
    await settle();
    // The same press while the box's own reopen timer still waits: what a busy page does, since it runs input before timers (seen
    // here, one run in three: the list came back over the focus just pressed). The box pressed (its timer starts), the focus opens
    // the panel, a focus of the canvas pressed before the timer has run.
    const race = await page.evaluate(async (fid) => {
      const box = document.getElementById("countryTreeSelect");
      box.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      box.focus();
      const opened = !!document.querySelector(".nova-combo");
      const node = document.querySelector(`.node[data-focus-id="${fid}"]`);
      const ev = { bubbles: true, cancelable: true, button: 0, buttons: 1, pointerType: "mouse", isPrimary: true };
      node.dispatchEvent(new PointerEvent("pointerdown", ev));
      node.dispatchEvent(new PointerEvent("pointerup", Object.assign({}, ev, { buttons: 0 })));
      await new Promise((r) => setTimeout(r, 150));
      return { opened, panel: !!document.querySelector(".nova-combo"), focused: document.activeElement === box };
    }, at ? at.id : "gen_a");
    rec("(the harness) the box's press opened the panel, and the box kept the focus", race.opened && race.focused, race);
    rec("a focus pressed before the box's reopen timer has run: the list stays closed", !race.panel, race);
    await page.evaluate(() => { NovaCombo.close(); document.getElementById("countryTreeSelect").blur(); });
    await settle();

    // a country typed and Entered before the box's own reopen timer has run
    let a0 = asks.length;
    const stray = await page.evaluate(async () => {
      const box = document.getElementById("countryTreeSelect");
      box.focus();                                                          // the panel opens
      NovaCombo.close();                                                    // …and is dismissed: the box keeps the focus
      box.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));    // a press on the box: it reopens on the next turn
      box.value = "Belgium (BEL)";
      box.dispatchEvent(new Event("input", { bubbles: true }));
      box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));   // picked before that turn comes
      await new Promise((r) => setTimeout(r, 150));
      return { panel: !!document.querySelector(".nova-combo"), box: box.value };
    });
    rec("a country picked before the box's reopen timer ran leaves no list open over the choice", !stray.panel && stray.box === "Belgium (BEL)", stray);
    await page.waitForFunction(() => !loadInFlight && loadedTreeEntry && loadedTreeEntry.key === "country:BEL", null, { timeout: 60000 });
    await page.evaluate(() => { NovaCombo.close(); document.getElementById("countryTreeSelect").blur(); });
    await page.waitForFunction(() => !sharedWaitingForList && (!countryView || countryViewSharedCounts), null, { timeout: 60000 }).catch(() => {});
    await settle();
    rec("…and Belgium opens, asking for the shared trees Belgium gets (tag=BEL)", (await view()).countryView === "BEL" && asksFor(asks.slice(a0), "BEL"), asks.slice(a0));

    console.log("\n3. Bhutan: an edit, and \"Give Bhutan its own tree\"");
    p = await pick("Bhutan (BHU)", "country:BHU");
    await selectFocus("gen_b");
    const before = await view();
    rec("(the harness) the sidebar shows gen_b of the generic tree", before.sidebar === "gen_b" && /^\d+$/.test(String(before.days)), before);
    await editDays(77);
    const l0 = loads.length;
    a0 = asks.length;
    await page.click("#giveOwnTreeApplyBtn");
    await page.waitForFunction(() => !document.getElementById("giveOwnTreeDialog").open && !loadInFlight && loadedTreeEntry && loadedTreeEntry.kind === "own", null, { timeout: 60000 });
    await page.waitForFunction(() => !sharedWaitingForList, null, { timeout: 60000 }).catch(() => {});
    await settle();
    const own = await view();
    rec("BHU_focus.txt is written into the add-on, and the page is on it", fs.existsSync(OWN) && same(own.file, OWN) && own.key === "country:BHU" && !own.countryView, own);
    rec("…on the focus being changed, by the name the copy gives it (BHU_gen_b), its days the copy's and not the edit the copy did not take",
      own.selected.join() === "BHU_gen_b" && own.sidebar === "BHU_gen_b" && own.days === before.days && own.days !== "77", { selected: own.selected, sidebar: own.sidebar, days: own.days, before: before.days });
    rec("…saying what happened, and what to do", own.status === "Bhutan now has its own tree in BHU_focus.txt. Make your change again here.", own.status);
    rec("…opened with keepRoot, \"Active mod\" still the add-on", loads.slice(l0).length > 0 && loads.slice(l0).every((b) => b.keepRoot === true && same(b.path, OWN)) && stillTheAddon(own), { loads: loads.slice(l0), working: own.working });
    rec("…asking for the shared trees Bhutan gets (tag=BHU)", asksFor(asks.slice(a0), "BHU"), asks.slice(a0));

    console.log("\n4. the other trees of the list");
    p = await pick("Belgium (BEL)", "country:BEL");
    rec("Belgium (the generic tree, which has no BHU_gen_b): the sidebar that showed BHU_gen_b is closed", p.v.countryView === "BEL" && !p.v.sidebar && p.v.selected.length === 0, { sidebar: p.v.sidebar, selected: p.v.selected });
    // #a-picked-tree-opens-at-its-start — the canvas kept the scroll of the tree picked before: on Millennium Dawn, Qatar picked after
    // Belgium's Benelux branch opened over empty grid. A smaller window, so that this fixture's small trees scroll at all.
    await page.setViewportSize({ width: 1000, height: 620 });
    await settle();
    const away = await page.evaluate(() => { const sc = canvasScrollEl; sc.scrollLeft = sc.scrollWidth; sc.scrollTop = sc.scrollHeight; return { left: Math.round(sc.scrollLeft), top: Math.round(sc.scrollTop) }; });
    rec("(the harness) Belgium's view is scrolled to its far corner", away.left > 0 || away.top > 0, away);
    p = await pick("Qatar (QAT)", "country:QAT");
    rec("Qatar (a tree two countries start with) asks for the shared trees Qatar gets (tag=QAT)", p.v.countryView === "QAT" && asksFor(p.asks, "QAT"), { v: p.v.countryView, asks: p.asks });
    const atStart = await page.evaluate(() => {
      const sc = canvasScrollEl, box = sc.getBoundingClientRect();
      const inView = [...document.querySelectorAll(".node:not(.node--shared)")].filter((n) => { const b = n.getBoundingClientRect(); return b.width > 0 && b.right > box.left && b.left < box.right && b.bottom > box.top && b.top < box.bottom; }).length;
      return { left: Math.round(sc.scrollLeft), top: Math.round(sc.scrollTop), inView, canScroll: sc.scrollHeight > sc.clientHeight || sc.scrollWidth > sc.clientWidth };
    });
    rec("(the harness) Qatar's tree is larger than the canvas, so a kept scroll would show", atStart.canScroll, atStart);
    rec("Qatar opens at its start, as a first open does, its focuses in view", atStart.left === 0 && atStart.top === 0 && atStart.inView > 0, atStart);
    await page.setViewportSize({ width: 1600, height: 1000 });
    await settle();
    p = await pick("Germany (GER)", "country:GER");
    rec("Germany (its own tree) asks for the shared trees Germany gets (tag=GER)", p.v.kind === "own" && asksFor(p.asks, "GER"), { kind: p.v.kind, asks: p.asks });
    p = await pick("Generic tree", "generic:");
    rec("the 🌐 generic tree asks for no shared tree (it draws none)", !p.v.countryView && p.asks.length === 0, p.asks);
    rec("…and through all of them \"Active mod\" stayed the add-on", stillTheAddon(p.v), { working: p.v.working, selector: p.v.selector });

    console.log("\n5. \"Active mod\" changed with Nepal's country view on the screen");
    p = await pick("Nepal (NEP)", "country:NEP");
    rec("Nepal opens in country view, the add-on the working mod", p.v.countryView === "NEP" && stillTheAddon(p.v), p.v);
    const disk0 = snapshot();
    const l1 = loads.length;
    const atOnce = await page.evaluate((want) => {
      const flat = (s) => String(s || "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
      const sel = document.getElementById("focusModSelector");
      const o = [...sel.options].find((x) => x.value && flat(x.value) === want);
      if (!o) return { found: false, options: [...sel.options].map((x) => x.value) };
      sel.value = o.value;
      sel.dispatchEvent(new Event("change", { bubbles: true }));
      // the page, the moment "Active mod" has changed: before anything the change starts has come back
      const out = { found: true, countryView: countryView ? countryView.tag : "", readOnly: loadedTreeReadOnly || "", file: loadedPath, root: String(editorActiveRootPath || "") };
      // a write asked for now (Save, the owner dialog, a 🔗 link) must not open a confirm for the mod just chosen
      out.writeHeld = focusTreeWriteIsHeld("save");
      out.confirm = document.getElementById("giveOwnTreeDialog").open || !!giveOwnTreeState || giveOwnTreeOpening;
      out.status = document.getElementById("statusText").textContent;
      return out;
    }, String(FX.DEP).replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase());
    rec("(the harness) \"Active mod\" offers the mod the add-on depends on", atOnce.found, atOnce);
    rec("the moment it changes, Nepal's view is held: no longer a country view, read-only, saying why", atOnce.countryView === "" && /"Active mod" has changed/.test(atOnce.readOnly) && same(atOnce.file, FX.files.generic), atOnce);
    rec("…a write asked for then is held, and opens no confirm for the mod just chosen", atOnce.writeHeld === true && atOnce.confirm === false && /Nothing was written/.test(atOnce.status), atOnce);
    rec("…and the page already edits the mod chosen (editorActiveRootPath), before any tree of it opens", same(atOnce.root, FX.DEP), atOnce.root);
    await page.waitForFunction(() => !loadInFlight && countryView && countryView.tag === "NEP" && !loadedTreeHeldForModChange, null, { timeout: 60000 });
    await page.waitForFunction(() => !sharedWaitingForList && (!countryView || countryViewSharedCounts), null, { timeout: 60000 }).catch(() => {});
    await settle();
    const re = await view();
    rec("then Nepal opens again, for the mod chosen", re.countryView === "NEP" && same(re.file, FX.files.generic) && same(re.working, FX.DEP) && same(re.selector, FX.DEP) && !re.readOnly, re);
    rec("…with keepRoot, and the page edits the mod chosen", loads.slice(l1).length > 0 && loads.slice(l1).every((b) => b.keepRoot === true) && same(re.root, FX.DEP), { loads: loads.slice(l1), root: re.root });
    await selectFocus("gen_b");
    const confirmText = await editDays(55);
    rec("an edit there opens the confirm for the mod chosen: Nepal's own tree would go into Modern Day", /Nova adds NEP_focus\.txt \(in common\/national_focus\) to Modern Day: a copy of generic_focus that only Nepal uses/.test(confirmText) && !/My Addon/.test(confirmText), confirmText);
    await page.click("#giveOwnTreeCancelBtn");
    await page.waitForFunction(() => !document.getElementById("giveOwnTreeDialog").open && !heldRollbackRunning, null, { timeout: 20000 });
    await settle();
    const changed = changesBetween(disk0, snapshot());
    rec("Cancel: nothing written anywhere", changed.length === 0, changed);

    rec("every tree the page opened, it opened with keepRoot", loads.length >= 9 && loads.every((b) => b.keepRoot === true), loads.map((b) => [path.basename(String(b.path || "")), b.keepRoot]));

    // #focus-mod-selector-goes-stale — Load (a file from disk, not the list) is the one way a tree of ANOTHER mod becomes the working
    // mod's: the page and the server adopt that mod. "Active mod" went on naming the one before, and so did the list and + New Tree.
    console.log("\n6. Load, from disk, a tree another mod owns (Bhutan's, in the add-on, while Modern Day is \"Active mod\")");
    const l2 = loads.length;
    await page.click("#loadBtn");
    await page.waitForSelector("#novaCustomPromptOverlay textarea", { timeout: 10000 });
    await page.fill("#novaCustomPromptOverlay textarea", OWN);
    await page.locator("#novaCustomPromptOverlay button", { hasText: "Confirm" }).click();
    await page.waitForFunction(() => !loadInFlight && !focusTreeListFetch && loadedTreeEntry && loadedTreeEntry.key === "country:BHU", null, { timeout: 60000 }).catch(() => {});
    await settle();
    const ld = await view();
    const listFor = await page.evaluate(() => String(focusTreeListFor || ""));
    rec("(the harness) Load opened Bhutan's own tree, from the add-on, without keepRoot", same(ld.file, OWN) && loads.slice(l2).length === 1 && loads[l2].keepRoot !== true, { file: ld.file, loads: loads.slice(l2) });
    rec("\"Active mod\" names the add-on it came from, as the page and the server now do", stillTheAddon(ld) && same(ld.root, FX.ADDON), { working: ld.working, selector: ld.selector, root: ld.root });
    rec("…and the list is the add-on's: the tree is Bhutan's own, which it can edit", same(listFor, FX.ADDON) && ld.key === "country:BHU" && ld.kind === "own" && !ld.countryView && !ld.readOnly, { listFor, key: ld.key, kind: ld.kind, readOnly: ld.readOnly });

    // #a-wide-panel-moves-left — at the app's own window size (main.js: 1440×920) the box sits right of the middle of the toolbar, and
    // its panel, squeezed to the room on its right, cut the hint of 404 of Millennium Dawn's 405 rows: what tree, whose file, read-only.
    console.log("\n7. the list's panel at the app's own window size, with Millennium Dawn's name for the mod below");
    await page.setViewportSize({ width: 1440, height: 920 });
    await settle();
    // this fixture's names are short; the owner's case is "Millennium Dawn: A Modern Day Mod" (its descriptor's name), and the two rows
    // whose LABEL was cut on it (measured): the South-Eastern Ukrainian Autonomous Republic on ukr_provisional_republic_focus, and the
    // tree no country starts with event_horizon_generic_focus (06_event_horizon_generic.txt)
    await page.evaluate(() => {
      const L = JSON.parse(JSON.stringify(focusTreeList));
      for (const e of [...L.countries, ...L.generic, ...L.others]) if (e.sourceName) e.sourceName = "Millennium Dawn: A Modern Day Mod";
      const group = L.countries.find((c) => c.kind === "group") || L.countries[0];
      Object.assign(group, { name: "South-Eastern Ukrainian Autonomous Republic", treeId: "ukr_provisional_republic_focus" });
      if (L.others[0]) Object.assign(L.others[0], { treeId: "event_horizon_generic_focus", fileName: "06_event_horizon_generic.txt" });
      focusTreeListRows = FTP.rowsOf(L);
    });
    await page.locator("#countryTreeSelect").click();
    await page.waitForSelector(".nova-combo .nc-opt", { timeout: 10000 });
    const panel = await page.evaluate(() => {
      const p = document.querySelector(".nova-combo"), r = p.getBoundingClientRect(), b = document.getElementById("countryTreeSelect").getBoundingClientRect();
      let rows = 0, cutLabel = 0, cutHint = 0;
      for (const o of p.querySelectorAll(".nc-opt")) {
        rows++;
        const v = o.querySelector(".nc-v"), t = o.querySelector(".nc-t");
        if (v && (v.scrollWidth > v.clientWidth + 1 || v.scrollHeight > v.clientHeight + 1)) cutLabel++;
        if (t && (t.scrollWidth > t.clientWidth + 1 || t.scrollHeight > t.clientHeight + 1)) cutHint++;
      }
      return { rows, want: focusTreeListRows.length, cutLabel, cutHint, left: Math.round(r.left), width: Math.round(r.width), right: Math.round(r.right), boxLeft: Math.round(b.left), win: window.innerWidth };
    });
    rec("(the harness) the panel lists every row, and the room right of the box is less than 760px", panel.rows === panel.want && panel.win - panel.boxLeft - 8 < 760, panel);
    rec("the panel is as wide as the list asks (760px), moved left to stay inside the window", panel.width >= 760 && panel.left >= 0 && panel.right <= panel.win, panel);
    rec("no row's label or hint is cut: each says its tree, its file, its mod and whether it can be saved here", panel.cutLabel === 0 && panel.cutHint === 0, panel);
    await page.keyboard.press("Escape");
    await page.evaluate(() => { focusTreeListRows = FTP.rowsOf(focusTreeList); document.getElementById("countryTreeSelect").blur(); });
    await page.setViewportSize({ width: 1600, height: 1000 });
    await settle();

    // #the-veil-says-what-is-read — the app's "Loading…" veil covers the page while a request is slow, and with it the words the page
    // gives that wait. Millennium Dawn's list takes about two seconds cold, and the first shared trees a country gets about three.
    console.log("\n8. when the list or a country's shared trees are slow, the \"Loading…\" veil says what is being read");
    await page.addInitScript(() => {
      window.__veilSeen = [];
      setInterval(() => {
        const o = document.getElementById("nova-loading-overlay");
        if (!o || getComputedStyle(o).display === "none") return;
        const s = String((o.querySelector(".nlo-sub") || {}).textContent || "");
        if (!window.__veilSeen.includes(s)) window.__veilSeen.push(s);
      }, 40);
    });
    const slow = (ms) => async (route) => { await new Promise((r) => setTimeout(r, ms)); await route.continue().catch(() => {}); };
    await page.route("**/api/focus/tree-list**", slow(1800));
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => typeof focusTreeList !== "undefined" && focusTreeList && focusTreeList.countries && !loadInFlight, null, { timeout: 60000 });
    await page.unroute("**/api/focus/tree-list**");
    await settle();
    const seenList = await page.evaluate(() => window.__veilSeen.slice());
    rec("the list read slowly: the veil says \"Reading the countries of …\"", seenList.some((s) => /^Reading the countries of .+…$/.test(s)), seenList);
    await page.evaluate(() => { for (const d of document.querySelectorAll("dialog[open]")) d.close(); window.__veilSeen = []; });
    await page.route("**/api/focus/shared?**", slow(1800));
    p = await pick("Belgium (BEL)", "country:BEL");
    await page.unroute("**/api/focus/shared?**");
    const seenShared = await page.evaluate(() => window.__veilSeen.slice());
    rec("Belgium's shared trees judged slowly: the veil says \"Reading which shared trees reach Belgium…\"", p.v.countryView === "BEL" && seenShared.includes("Reading which shared trees reach Belgium…"), { seenShared, v: p.v.countryView });
    rec("no page error, no native dialog", errors.length === 0, errors);
  } catch (e) {
    rec("the test ran to its end", false, e && e.stack);
  } finally {
    try { if (browser) await browser.close(); } catch (_) {}
    if (srv) { try { srv.closeAllConnections(); } catch (_) {} srv.close(); }
    try { fs.rmSync(FX.ROOT, { recursive: true, force: true }); } catch (_) {}
    console.log(`\n=== the tree list and the country view, in use: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
  }
})();
