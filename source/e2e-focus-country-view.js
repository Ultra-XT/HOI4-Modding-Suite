// #generic-tree-list #country-view — THE FOCUS PAGE, DRIVEN AS A MODDER WOULD: FIND A COUNTRY, SEE ITS TREE AS IT DOES, GIVE IT ITS OWN.
//
// The owner's case (DESIGN-v2 C1, C2, C6): an add-on over Millennium Dawn, where Bhutan and 265 other countries start with MD's
// generic tree, and MD is a Steam Workshop download the add-on depends on, which the focus page only reads. Here the same shape in a temp folder
// (testlib-a-country-view-fixture.js), and headless Chromium on index.html with the add-on as the working mod:
//   1. the list: the 🌐 generic tree first, every country by name, each saying what tree it gets and whose file that is
//   2. Bhutan (BHU): country view — the banner says it uses the generic tree and how many of its shared trees reach it; the one
//      that may is drawn faded, the two that cannot are hidden and counted in the toolbar
//   3. an edit opens "Give Bhutan its own tree?" with its ONE primary button focused; Cancel writes nothing and takes the edit back
//   4. the edit again, and the button: BHU_focus.txt is in the ADD-ON (not the Workshop folder), the page is on it, the list says
//      Bhutan has its own tree, the working mod is still the add-on, and the copy links no shared tree nobody ticked
//   5. Belgium (BEL): its own shared tree drawn whole, the flag one faded, the Dutch one hidden
//   6. Qatar (QAT): the same tree as the United Arab Emirates; its confirm keeps the shared tree a focus of its own needs
//   7. index.html?tag= (the map's country card links with it): GER opens Germany's own tree, read-only, the working mod still the
//      add-on; NEP opens Nepal's country view, and a reload brings it back
// Every game and dependency file is byte-identical at the end. Run through run-e2e.js.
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
  const why = c || x === undefined ? "" : "   -> " + (typeof x === "string" ? x : JSON.stringify(x)).slice(0, 900);
  console.log((c ? "  ok   " : "  FAIL ") + m + why);
  if (!c) fails.push(m + why);
};
const hashTree = (dir) => {
  const out = {};
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else out[path.relative(dir, p)] = crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex"); } };
  walk(dir);
  return JSON.stringify(out);
};

(async () => {
  console.log("=== FOCUS PAGE: COUNTRY LIST AND COUNTRY VIEW E2E ===");
  const below0 = hashTree(FX.GAME) + hashTree(FX.WORKSHOP);
  const srv = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
  const BASE = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
    await ctx.addInitScript((mod) => {
      try {
        if (!sessionStorage.getItem("cvE2E")) {
          localStorage.setItem("activeModPath", mod);
          localStorage.setItem("nova_seen_welcome", "1");
          localStorage.setItem("hoi4_help_dismissed", "1");
          sessionStorage.setItem("novaBackupWarnShown", "1");
          sessionStorage.setItem("cvE2E", "1");
        }
      } catch (_) {}
    }, FX.ADDON);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e && e.message || e).slice(0, 300)));
    page.on("dialog", (d) => { errors.push("native dialog: " + d.message().slice(0, 200)); d.dismiss().catch(() => {}); });
    const frames = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const ready = async () => {
      await page.waitForFunction(() => typeof focusTreeList !== "undefined" && focusTreeList && focusTreeList.countries && !loadInFlight, null, { timeout: 120000 });
      await page.waitForTimeout(800);
      await page.evaluate(() => { for (const d of document.querySelectorAll("dialog[open]")) d.close(); });
    };
    const shared = async () => {
      await page.waitForFunction(() => !sharedWaitingForList && (!countryView || countryViewSharedCounts), null, { timeout: 60000 }).catch(() => {});
      await page.waitForTimeout(400);
      await frames();
    };
    const pick = async (text) => {
      const box = page.locator("#countryTreeSelect");
      await box.click();
      await box.fill(text);
      await page.keyboard.press("Enter");
      await page.waitForFunction((t) => !loadInFlight && loadedTreeEntry && document.getElementById("countryTreeSelect").value.includes(t), text, { timeout: 60000 });
      await page.evaluate(() => document.getElementById("countryTreeSelect").blur());
      await shared();
    };
    const state = () => page.evaluate(() => ({
      key: loadedTreeEntry && loadedTreeEntry.key, kind: loadedTreeEntry && loadedTreeEntry.kind, file: loadedPath,
      countryView: countryView ? countryView.tag : "", box: document.getElementById("countryTreeSelect").value,
      banner: document.getElementById("treeViewBanner").hidden ? "" : document.getElementById("treeViewBanner").innerText.replace(/\s+/g, " ").trim(),
      note: ((document.querySelector("#sharedFocusToolbarGroup [data-sf-note]") || {}).textContent || "").trim(),
      status: document.getElementById("statusText").textContent.trim(),
      working: localStorage.getItem("activeModPath"), selector: (document.getElementById("focusModSelector") || {}).value || "",
      shared: [...document.querySelectorAll(".node--shared")].map((n) => (n.dataset.focusId || n.dataset.sharedId || "") + (n.classList.contains("node--shared-maybe") ? "~" : "")),
      dirty,
    }));
    const isAddon = (st) => path.resolve(st.working || ".") === path.resolve(FX.ADDON) && path.resolve(st.selector || ".") === path.resolve(FX.ADDON);
    const editCost = async (value) => {
      await page.evaluate(() => { selectedIds.clear(); selectedIds.add("gen_b"); openSidebarForSelection(); renderFocuses(); });
      await frames();
      await page.locator("#sb-focus-cost").fill(String(value));
      await page.locator("#sb-focus-cost").dispatchEvent("input");
    };
    const confirmReady = async () => {
      await page.waitForFunction(() => document.getElementById("giveOwnTreeDialog").open, null, { timeout: 20000 });
      await page.waitForFunction(() => !document.getElementById("giveOwnTreeApplyBtn").disabled, null, { timeout: 60000 });
      return page.evaluate(() => ({
        text: document.getElementById("giveOwnTreeDialog").innerText.replace(/\s+/g, " ").trim(),
        focused: document.activeElement && document.activeElement.id,
        primaries: document.querySelectorAll("#giveOwnTreeDialog .give-own-tree-primary").length,
        boxes: [...document.querySelectorAll("#giveOwnTreeBody input[data-keep-root]")].map((i) => i.getAttribute("data-keep-root") + (i.checked ? "+" : "-")),
      }));
    };

    await page.goto(BASE + "/index.html", { waitUntil: "domcontentloaded" });
    await ready();

    console.log("\n1. the list");
    await page.locator("#countryTreeSelect").click();
    await page.locator("#countryTreeSelect").fill("");
    await page.waitForTimeout(300);
    const top = await page.evaluate(() => [...document.querySelectorAll(".nova-combo--trees .nc-opt, .nova-combo .nc-opt")].slice(0, 3).map((b) => b.innerText.replace(/\s+/g, " ").trim()));
    ok(/^🌐 Generic tree — generic_focus \(00_generic\.txt\)/.test(top[0] || ""), "the first row is the 🌐 generic tree, naming its file", top);
    await page.locator("#countryTreeSelect").fill("bhu");
    await page.waitForFunction(() => /Bhutan/.test((document.querySelector(".nova-combo .nc-opt") || {}).innerText || ""), null, { timeout: 10000 }).catch(() => {});
    const bhuRows = await page.evaluate(() => [...document.querySelectorAll(".nova-combo .nc-opt")].map((b) => b.innerText.replace(/\s+/g, " ").trim()));
    ok(bhuRows.length >= 1 && /^Bhutan \(BHU\)/.test(bhuRows[0]) && /generic tree · generic_focus · Modern Day/.test(bhuRows[0]), "typing \"bhu\" offers Bhutan (BHU), on the generic tree, from Modern Day", bhuRows);
    await page.keyboard.press("Escape");
    await page.evaluate(() => document.getElementById("countryTreeSelect").blur());

    console.log("\n2. Bhutan (BHU) in country view");
    await pick("Bhutan (BHU)");
    let s = await state();
    ok(s.countryView === "BHU" && path.resolve(s.file || "") === path.resolve(FX.files.generic), "Bhutan opens in country view, on the generic tree in the Workshop folder", s);
    ok(/^Bhutan \(BHU\) uses the generic tree \(generic_focus in 00_generic\.txt, used by \d+ countries\)\. You are seeing it as Bhutan does: 0 of its 3 shared trees reach Bhutan, and 1 more may: that depends on the game\./.test(s.banner),
      "the banner: it uses the generic tree, and what reaches it", s.banner);
    ok(/✂ Give Bhutan its own tree/.test(s.banner), "…with the button that gives it its own", s.banner);
    ok(s.note === "2 shared trees hidden: their conditions leave Bhutan out · 1 shown faded: whether Bhutan gets it depends on the game", "the toolbar counts the hidden ones and the faded one", s.note);
    ok(s.shared.length > 0 && s.shared.every((x) => x.endsWith("~")), "only the shared tree that may reach Bhutan is drawn, faded", s.shared);
    ok(isAddon(s), "the working mod is still the add-on", { working: s.working, selector: s.selector });

    console.log("\n3. an edit opens the confirm; Cancel writes nothing and takes the edit back");
    const generic0 = fs.readFileSync(FX.files.generic);
    const cost0 = await page.evaluate(() => parsed.focuses.find((f) => f.id === "gen_b").cost);
    await editCost(77);
    let c = await confirmReady();
    ok(/Give Bhutan \(BHU\) its own tree\?/.test(c.text) && /Nova adds BHU_focus\.txt \(in common\/national_focus\) to My Addon: a copy of generic_focus that only Bhutan uses/.test(c.text),
      "the confirm: one sentence naming the file and the mod", c.text);
    ok(c.primaries === 1 && c.focused === "giveOwnTreeApplyBtn", "…ONE primary button, and it has the focus", c);
    ok(c.boxes.join() === "SH_flag-", "…the shared tree that may reach Bhutan is offered, unticked", c.boxes);
    await page.click("#giveOwnTreeCancelBtn");
    await page.waitForFunction(() => !document.getElementById("giveOwnTreeDialog").open && !heldRollbackRunning, null, { timeout: 20000 });
    await page.waitForTimeout(500);
    s = await state();
    const cost1 = await page.evaluate(() => parsed.focuses.find((f) => f.id === "gen_b").cost);
    ok(fs.readFileSync(FX.files.generic).equals(generic0), "Cancel: the generic file is byte-identical", null);
    ok(cost1 === cost0 && s.dirty === false && /Nothing was written: Bhutan still has the generic tree\. Your edit was undone\./.test(s.status), "…the edit is gone, and the page says so", { cost0, cost1, status: s.status });

    console.log("\n4. the edit again, and \"Give Bhutan its own tree\"");
    await editCost(78);
    c = await confirmReady();
    await page.click("#giveOwnTreeApplyBtn");
    await page.waitForFunction(() => !document.getElementById("giveOwnTreeDialog").open && !loadInFlight && loadedTreeEntry && loadedTreeEntry.kind === "own", null, { timeout: 60000 });
    await shared();
    s = await state();
    const own = path.join(FX.ADDON, "common", "national_focus", "BHU_focus.txt");
    ok(fs.existsSync(own), "BHU_focus.txt is in the add-on", own);
    ok(!fs.existsSync(path.join(FX.DEP, "common", "national_focus", "BHU_focus.txt")), "…and not in the Workshop folder", null);
    ok(path.resolve(s.file || "") === path.resolve(own) && !s.countryView && s.key === "country:BHU", "the page is on Bhutan's own tree", s);
    ok(s.status === "Bhutan now has its own tree in BHU_focus.txt. Make your change again here.", "…and says what happened, and what to do", s.status);
    ok(/^Bhutan \(BHU\)$/.test(s.box), "the box still reads Bhutan (BHU)", s.box);
    const text = fs.existsSync(own) ? fs.readFileSync(own, "utf8") : "";
    ok(/\btag\s*=\s*BHU\b/.test(text) && !/^\s*shared_focus\s*=/m.test(text), "the copy is for Bhutan, and links no shared tree nobody ticked", text.slice(0, 400));
    ok(fs.readFileSync(FX.files.generic).equals(generic0), "the generic file is still byte-identical", null);
    ok(isAddon(s), "the working mod is still the add-on", { working: s.working, selector: s.selector });
    await page.locator("#countryTreeSelect").click();
    await page.locator("#countryTreeSelect").fill("Bhutan");
    await page.waitForFunction(() => /Bhutan/.test((document.querySelector(".nova-combo .nc-opt") || {}).innerText || ""), null, { timeout: 10000 }).catch(() => {});
    const row = await page.evaluate(() => [...document.querySelectorAll(".nova-combo .nc-opt")].map((b) => b.innerText.replace(/\s+/g, " ").trim())[0] || "");
    ok(/^Bhutan \(BHU\) own tree · \S+ · BHU_focus\.txt · ★ your mod$/.test(row), "the list says Bhutan has its own tree, in your mod", row);
    await page.keyboard.press("Escape");
    await page.evaluate(() => document.getElementById("countryTreeSelect").blur());

    console.log("\n5. Belgium (BEL)");
    await pick("Belgium (BEL)");
    s = await state();
    ok(s.countryView === "BEL" && /1 of its 3 shared trees reaches Belgium, and 1 more may/.test(s.banner), "Belgium: 1 of its 3 shared trees reaches it, 1 more may", s.banner);
    ok(["SH_bel", "SH_bel_child"].every((id) => s.shared.includes(id)) && s.shared.some((x) => x.endsWith("~")), "…its own shared tree drawn whole, the flag one faded", s.shared);
    ok(s.note === "1 shared tree hidden: its conditions leave Belgium out · 1 shown faded: whether Belgium gets it depends on the game", "…the Dutch one hidden, and counted", s.note);

    console.log("\n6. Qatar (QAT), on a tree it has with another country");
    await pick("Qatar (QAT)");
    s = await state();
    ok(s.countryView === "QAT" && /^Qatar \(QAT\) has the same tree as 1 other country \(United Arab Emirates \(UAE\); gulf_focus in gulf\.txt\)\. You are seeing it as Qatar does: its one shared tree reaches Qatar\./.test(s.banner),
      "the banner names the other country, the tree and what reaches Qatar", s.banner);
    ok(!/\bshared\b/i.test(s.banner.replace(/\bshared trees?\b/gi, "")), "…and never calls the tree both countries start with \"shared\"", s.banner);
    await page.click("#treeViewBanner [data-give-own-tree]");
    c = await confirmReady();
    // (innerText carries the heading's CSS capitals: "STAYS LINKED"). #a-kept-tree-reads-by-its-name — by its name, which the page
    // has from the dependency's names file ("Gulf Council"), as a choice reads
    ok(/Stays linked “Gulf Council” \(GCC_root\) stays linked: 1 of Qatar's focuses needs focuses from it\./i.test(c.text) && !c.boxes.some((b) => b.startsWith("GCC_root")),
      "the confirm keeps the shared tree a focus of Qatar's needs, by its name, with its note, and does not offer it as a choice", c);
    ok(/so the other countries with gulf_focus keep it as it is/.test(c.text), "…and says the other country keeps the tree", c.text);
    await page.click("#giveOwnTreeCancelBtn");
    await page.waitForTimeout(500);

    console.log("\n7. index.html?tag= (the map's country card links with it)");
    await page.goto(BASE + "/index.html?tag=GER", { waitUntil: "domcontentloaded" });
    await ready();
    await shared();
    s = await state();
    const ro = await page.evaluate(() => loadedTreeReadOnly || "");
    ok(s.key === "country:GER" && path.resolve(s.file || "") === path.resolve(FX.files.germany) && !s.countryView && /the mod yours depends on/.test(ro),
      "?tag=GER opens Germany's own tree, read-only: it is Modern Day's, the mod yours depends on", { s, ro });
    ok(isAddon(s), "…and the working mod is still the add-on, not the mod the tree is in", { working: s.working, selector: s.selector });
    await page.goto(BASE + "/index.html?tag=NEP", { waitUntil: "domcontentloaded" });
    await ready();
    await shared();
    s = await state();
    ok(s.countryView === "NEP" && s.box === "Nepal (NEP)" && /^Nepal \(NEP\) uses the generic tree/.test(s.banner), "?tag=NEP opens Nepal in country view", s);
    ok(!/[?&]tag=/.test(page.url()), "…and the address loses ?tag= once it is used", page.url());
    await page.reload({ waitUntil: "domcontentloaded" });
    await ready();
    await shared();
    s = await state();
    ok(s.countryView === "NEP" && s.box === "Nepal (NEP)", "a reload brings Nepal's country view back", s);

    ok(hashTree(FX.GAME) + hashTree(FX.WORKSHOP) === below0, "every game and Workshop file is byte-identical at the end", null);
    ok(errors.length === 0, "no page error, no native dialog", errors);
  } catch (e) {
    ok(false, "the test ran to its end", e && e.stack);
  } finally {
    try { await browser.close(); } catch (_) {}
    try { srv.closeAllConnections(); } catch (_) {}
    srv.close();
    try { fs.rmSync(FX.ROOT, { recursive: true, force: true }); } catch (_) {}
    console.log(`\n=== focus page country view: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
  }
})();
