// ⛔ #a-new-tree-names-its-country — "+ NEW TREE", THEN THE COUNTRY THAT USES IT: THE ONE THING THE DIALOG ASKS, AND SAVE REFUSED IT.
//
// + New Tree (and the empty mod's "Copy Generic Tree") copies the generic tree into the working mod as `country = { factor = 0 }`, a
// tree no country picks until one is named, then opens "Which Country Uses This Tree" for the modder to name it, the status saying
// "Now pick which country uses it." The dialog read that 0 as a custom selection weight: it ticked "Set a custom selection weight",
// which sits inside the collapsed Advanced section, so a country typed and saved ended on "Selection weight must be at least 1 — a
// tree that scores 0 is never picked by any country", with the box that caused it out of sight. Found driving it on Millennium Dawn
// under an add-on, 2026-11-29; release-1.0.8 has it too. A weight Save refuses is no choice to keep: below 1 the dialog offers the
// default. Found with it, in the same steps:
//   - the dialog named no country ("NEP's tree", nothing beside the tag): it read `name`, and the country catalogue sends `displayName`;
//   - what Save did was on the screen only while the tree reloaded: the reload's "Loaded N focuses." took its place;
//   - the copy's focuses carry new ids, whose names the copy writes, and the page kept the names it had asked for before the copy
//     existed: every focus of the new tree showed its raw id until the page was reloaded.
// Headless Chromium drives index.html over testlib-a-country-view-fixture.js (an add-on over a local mod); nothing is written outside
// the fixture's temp folder. Without playwright or its Chromium it says SKIPPED.
"use strict";
let chromium;
try { ({ chromium } = require("playwright")); } catch (_) {
  console.log("⚠ SKIPPED — playwright is not installed here: no page was driven, so a new tree's owner dialog was not checked");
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
const sha = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const NAME = "nepal_new_focus";
const NEW = path.join(FX.ADDON, "common", "national_focus", `${NAME}.txt`);
// the default the dialog promises, in its own words: "(off = 100 for a country tree, 2 for a shared one — both safe)"
const HINT = /off = (\d+) for a country tree/.exec(fs.readFileSync(path.join(__dirname, "public", "index.html"), "utf8"));
const W = HINT ? HINT[1] : "";
// the generic tree's names, which a copy of it gives its focuses
const LOC = fs.readFileSync(path.join(FX.DEP, "localisation", "english", "modern_day_focus_l_english.yml"), "utf8");
const GENERIC_NAMES = new Map([...LOC.matchAll(/^ ([A-Za-z0-9_]+):0 "([^"]*)"/gm)].map((m) => [m[1], m[2]]));

(async () => {
  let srv = null, browser = null;
  try {
    rec("(the harness) the dialog says what weight it saves for a country tree when none is chosen", /^\d+$/.test(W) && Number(W) >= 1, W);
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    try { browser = await chromium.launch(); } catch (e) {
      console.log("⚠ SKIPPED — playwright's Chromium would not start here: no page was driven, so a new tree's owner dialog was not checked (" + String(e && e.message || e).split("\n")[0] + ")");
      return;
    }
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
    await ctx.addInitScript((mod) => {
      try {
        if (!sessionStorage.getItem("ntGuard")) {
          localStorage.setItem("activeModPath", mod);
          localStorage.setItem("nova_seen_welcome", "1");
          localStorage.setItem("hoi4_help_dismissed", "1");
          sessionStorage.setItem("novaBackupWarnShown", "1");
          sessionStorage.setItem("ntGuard", "1");
        }
      } catch (_) {}
    }, FX.ADDON);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e && e.message || e).slice(0, 300)));
    page.on("dialog", (d) => { errors.push("a native dialog: " + d.message().slice(0, 200)); d.dismiss().catch(() => {}); });
    /** What the list offers for a search, as its panel shows it; the box is given back its label. */
    const rows = (text) => page.evaluate(async (q) => {
      const box = document.getElementById("countryTreeSelect");
      box.focus(); box.value = q; box.dispatchEvent(new Event("input", { bubbles: true }));
      await new Promise((r) => setTimeout(r, 300));
      const out = [...document.querySelectorAll(".nova-combo .nc-opt")].slice(0, 6).map((b) => b.innerText.replace(/\s+/g, " ").trim());
      NovaCombo.close(); box.blur();
      syncCountryTreeSelectToLoaded({ force: true });
      return out;
    }, text);
    /** A copy was just made and its owner dialog opened: what the page shows of it. */
    const copyShown = async () => {
      await page.waitForFunction(() => document.getElementById("treeOwnerDialog").open, null, { timeout: 60000 });
      await page.waitForFunction(() => !focusTreeListFetch, null, { timeout: 60000 }).catch(() => {});
      const s = await page.evaluate(() => {
        const r = (focusTreeListRows || []).find((x) => x.entry && x.entry.file && loadedPath && pathEquals(x.entry.file, loadedPath));
        return {
          info: document.getElementById("treeOwnerTreeInfo").textContent,
          custom: document.getElementById("treeOwnerWeightCustom").checked,
          weight: document.getElementById("treeOwnerWeight").value,
          weightDisabled: document.getElementById("treeOwnerWeight").disabled,
          mode: (document.querySelector('input[name="treeOwnerMode"]:checked') || {}).value,
          file: loadedPath, status: document.getElementById("statusText").textContent,
          row: r ? `${r.label} ${r.hint}` : "",
          shown: (parsed ? parsed.focuses : []).map((f) => [f.id, f.displayName]),
        };
      });
      s.copied = s.shown.map(([id, dn]) => ({ id, dn, old: [...GENERIC_NAMES.keys()].find((k) => id.endsWith(`_${k}`)) })).filter((x) => x.old);
      s.text = s.file && fs.existsSync(s.file) ? fs.readFileSync(s.file, "utf8") : "";
      s.fileName = path.basename(String(s.file || ""));
      return s;
    };
    const checkCopy = (s, how) => {
      rec(`(the harness) ${how} wrote a tree into the add-on and opened it, as one no country picks yet: country = { factor = 0 }`,
        !!s.text && same(path.dirname(s.file), path.join(FX.ADDON, "common", "national_focus")) && /country\s*=\s*\{\s*factor\s*=\s*0\s*\}/.test(s.text), { file: s.file, head: s.text.slice(0, 300) });
      rec("(the harness) …a copy of the generic tree, whose focuses have names to show", s.copied.length >= 3, { shown: s.shown, names: [...GENERIC_NAMES.keys()] });
      rec("its focuses show their names at once, not their new ids", s.copied.every((x) => x.dn === GENERIC_NAMES.get(x.old)), s.copied);
      rec("the list has it at once, as a tree no country starts with", s.row.startsWith(`${s.fileName.replace(/\.txt$/, "")} (${s.fileName}) `) && /no country starts with it/.test(s.row), s.row);
      rec("its owner dialog opened to name the country, the status asking for it", /^Editing tree: /.test(s.info) && /pick which country uses (it|this tree)/i.test(s.status), { info: s.info, status: s.status });
      rec(`…offering the default weight: "Set a custom selection weight" unticked, the weight ${W} and not editable, for the country's own tree`,
        !s.custom && s.weight === W && s.weightDisabled && s.mode === "override", s);
    };
    const below0 = Object.fromEntries(Object.entries(FX.files).map(([k, p]) => [k, sha(p)]));

    await page.goto(base + "/index.html", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => typeof focusTreeList !== "undefined" && focusTreeList && focusTreeList.countries && !loadInFlight, null, { timeout: 120000 });
    await page.waitForTimeout(1200);
    await page.evaluate(() => { for (const d of document.querySelectorAll("dialog[open]")) d.close(); });

    console.log("\n1. the empty add-on's \"Copy Generic Tree\"");
    const starter = await page.$("#emptyFocusCreateStarterBtn");
    rec("(the harness) the add-on has no tree of its own, and the page offers \"Copy Generic Tree\"", !!starter, null);
    if (starter) {
      await starter.click();
      checkCopy(await copyShown(), "\"Copy Generic Tree\"");
      await page.click("#treeOwnerCancelBtn");
      await page.waitForFunction(() => !document.getElementById("treeOwnerDialog").open, null, { timeout: 10000 });
    }

    console.log("\n2. + New Tree");
    await page.click("#newFocusTreeBtn");
    await page.waitForSelector("div[role=dialog] input[type=text]", { timeout: 15000 });
    await page.fill("div[role=dialog] input[type=text]", NAME);
    await page.click('[data-act="ok"]');
    const s = await copyShown();
    rec(`(the harness) + New Tree named the file ${NAME}.txt`, same(s.file, NEW), { file: s.file, wanted: NEW });
    checkCopy(s, "+ New Tree");

    console.log("\n3. Nepal (NEP), saved as the dialog stands");
    // at a modder's pace: the page loads the tree it saves again, and the server refuses a second load inside its minimum interval
    // (FILE_IO_MIN_INTERVAL_MS) after the one + New Tree made, which no hand is fast enough to meet
    await page.waitForTimeout(400);
    await page.locator("#treeOwnerTag").click();
    await page.keyboard.type("NEP", { delay: 60 });
    const named = await page.evaluate(() => document.getElementById("treeOwnerCountryName").textContent.trim());
    rec(`the dialog names the country typed: "${FX.TAGS.NEP}" beside NEP`, named === FX.TAGS.NEP, named);
    await page.click("#treeOwnerApplyBtn");
    await page.waitForFunction(() => {
      const st = document.getElementById("treeOwnerStatus").textContent;
      return !document.getElementById("treeOwnerDialog").open || (st && st !== "Saving…");
    }, null, { timeout: 30000 }).catch(() => {});
    const refused = await page.evaluate(() => (document.getElementById("treeOwnerDialog").open ? document.getElementById("treeOwnerStatus").textContent || "(still open)" : ""));
    rec("Save is not refused: the dialog closes", !refused, refused);
    if (refused) return; // nothing was written: what follows would only fail for the same reason
    await page.waitForFunction(() => !loadInFlight && !focusTreeListFetch && loadedTreeEntry && loadedTreeEntry.key === "country:NEP", null, { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(800);
    const after = await page.evaluate(() => ({
      status: document.getElementById("statusText").textContent,
      key: loadedTreeEntry && loadedTreeEntry.key, box: document.getElementById("countryTreeSelect").value, file: loadedPath,
      countryView: countryView ? countryView.tag : "", readOnly: loadedTreeReadOnly || "", dirty,
      working: localStorage.getItem("activeModPath") || "", selector: (document.getElementById("focusModSelector") || {}).value || "",
    }));
    const text1 = fs.existsSync(NEW) ? fs.readFileSync(NEW, "utf8") : "";
    rec(`the file names Nepal at weight ${W}: country = { factor = 0 modifier = { add = ${W} tag = NEP } }`,
      new RegExp(`country\\s*=\\s*\\{\\s*factor\\s*=\\s*0\\s*modifier\\s*=\\s*\\{\\s*add\\s*=\\s*${W}\\s*tag\\s*=\\s*NEP\\s*\\}\\s*\\}`).test(text1), text1.slice(0, 400));
    rec(`once the tree is back, the status says what Save did: Nepal (NEP)'s tree at weight ${W}`, after.status === `This tree is now Nepal (NEP)'s tree at weight ${W}.`, after.status);
    rec("the box shows the open tree as Nepal's, a tree of the add-on it can edit", after.key === "country:NEP" && after.box === "Nepal (NEP)" && !after.countryView && !after.readOnly && !after.dirty && same(after.file, NEW), after);
    const r = await rows("Nepal");
    rec("the list: Nepal (NEP) has its own tree now, the new one, in your mod", new RegExp(`^Nepal \\(NEP\\) own tree · ${NAME}`).test(r[0] || "") && /your mod/.test(r[0] || ""), r);
    rec("\"Active mod\" is still the add-on", same(after.working, FX.ADDON) && same(after.selector, FX.ADDON), { working: after.working, selector: after.selector });
    const changedBelow = Object.entries(FX.files).filter(([k, p]) => sha(p) !== below0[k]).map(([k]) => k);
    rec("the mod the add-on depends on is untouched", changedBelow.length === 0, changedBelow);
    rec("no page error, no native dialog", errors.length === 0, errors);
  } catch (e) {
    rec("the test ran to its end", false, e && e.stack);
  } finally {
    try { if (browser) await browser.close(); } catch (_) {}
    if (srv) { try { srv.closeAllConnections(); } catch (_) {} srv.close(); }
    try { fs.rmSync(FX.ROOT, { recursive: true, force: true }); } catch (_) {}
    console.log(`\n=== a new tree takes its country at the default weight: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
  }
})();
