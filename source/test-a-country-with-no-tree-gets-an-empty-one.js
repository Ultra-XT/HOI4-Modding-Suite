// ⛔ #a-country-with-no-tree-gets-an-empty-one #only-copied-names-is-no-names-file — DESIGN-v2 C6 ON THE FOCUS PAGE, IN USE.
//
// A mod whose replace_path hides every tree below it, and that ships only Germany's: every other country starts with NO focus tree.
// The list says so (kind "none"); picking one used to say only that, and leave the modder nowhere. Now it offers [+ New Tree]: an
// EMPTY tree for that country (POST /api/mod/add-focus-tree, then /api/focus/tree-properties gives it to the country), which opens
// at once — and is not taken for "no tree" by the card that offers to start one. And the mod has no names file of its own (only one
// of names Nova copied for a tree, which new names never go into): a new focus's name had nowhere to go, and Save said to "add
// localisation/english manually". Save now offers to create the mod's own file, and says where. Also: the owner dialog's country
// list offers no dynamic tag (D01…, a slot the game fills during play: no tree's owner is one).
// Headless Chromium on index.html over testlib-a-country-view-fixture.js plus that mod. Every write is byte-checked. Without
// playwright or its Chromium it says SKIPPED.
"use strict";
let chromium;
try { ({ chromium } = require("playwright")); } catch (_) {
  console.log("⚠ SKIPPED — playwright is not installed here: no page was driven, so a country with no tree was not checked");
  process.exit(0);
}
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { makeCountryViewFixture } = require("./testlib-a-country-view-fixture.js");
const FX = makeCountryViewFixture({ dependencyIn: "mods" });
// Lonely: replaces every tree below it, ships Germany's, and has only a file of names Nova copied
const LONELY = path.join(FX.MODS, "lonely");
const w = (rel, text) => { const p = path.join(LONELY, ...rel.split("/")); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); };
w("descriptor.mod", `name="Lonely"\nsupported_version="1.*"\nreplace_path="common/national_focus"\n`);
w("common/national_focus/germany_only.txt", "focus_tree = {\r\n\tid = lonely_german_focus\r\n\tcountry = { factor = 0 modifier = { add = 10 tag = GER } }\r\n\tdefault = no\r\n\tfocus = {\r\n\t\tid = lonely_ger_a\r\n\t\tx = 0\r\n\t\ty = 0\r\n\t\tcost = 10\r\n\t}\r\n}\r\n");
w("localisation/english/lonely_german_focus_l_english.yml", "﻿l_english:\r\n# Nova: names for common/national_focus/germany_only.txt\r\n lonely_ger_a:0 \"Lonely Army\"\r\n");
fs.writeFileSync(path.join(FX.MODS, "lonely.mod"), `name="Lonely"\npath="${LONELY.replace(/\\/g, "/")}"\nsupported_version="1.*"\nreplace_path="common/national_focus"\n`);
const APPDATA = path.join(FX.ROOT, "appdata");
fs.mkdirSync(APPDATA, { recursive: true });
process.env.APPDATA = APPDATA;
process.env.XDG_CONFIG_HOME = APPDATA;
const { createApp } = require("./server.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  const why = ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).replace(/\s+/g, " ").slice(0, 900);
  console.log((ok ? "  ok   " : "  FAIL ") + label + why);
  if (!ok) fails.push(label + why);
};
const same = (a, b) => !!a && !!b && path.resolve(String(a)).toLowerCase() === path.resolve(String(b)).toLowerCase();
function snapshot() {
  const out = new Map();
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (p === APPDATA) continue; if (e.isDirectory()) walk(p); else out.set(path.relative(FX.ROOT, p), crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex") + "@" + fs.statSync(p).mtimeMs); } };
  walk(FX.ROOT);
  return out;
}
const changesBetween = (a, b) => { const o = []; for (const [k, v] of a) if (!b.has(k)) o.push("removed " + k); else if (b.get(k) !== v) o.push("changed " + k); for (const k of b.keys()) if (!a.has(k)) o.push("added " + k); return o.sort(); };
const rel = (p) => path.relative(FX.ROOT, p);
const NEPF = path.join(LONELY, "common", "national_focus", "NEP_focus.txt");

(async () => {
  let srv = null, browser = null;
  try {
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const getJson = async (u, q) => (await fetch(`${base}${u}?${new URLSearchParams(q)}`)).json();
    try { browser = await chromium.launch(); } catch (e) {
      console.log("⚠ SKIPPED — playwright's Chromium would not start here: no page was driven, so a country with no tree was not checked (" + String(e && e.message || e).split("\n")[0] + ")");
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
    }, LONELY);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e && e.message || e).slice(0, 300)));
    page.on("dialog", (d) => { errors.push("a native dialog: " + d.message().slice(0, 200)); d.dismiss().catch(() => {}); });
    const posts = [];
    const inFlight = new Set();
    let lastNet = Date.now();
    page.on("request", (r) => {
      inFlight.add(r);
      lastNet = Date.now();
      if (r.method() !== "POST") return;
      const p = r.url().split("?")[0].replace(base, "");
      if (/^\/api\/(load|icons\/batch|focus\/restore-base-icons)$/.test(p)) return;
      let body = {};
      try { body = JSON.parse(r.postData() || "{}"); } catch (_) {}
      posts.push({ p, body });
    });
    const fin = (r) => { inFlight.delete(r); lastNet = Date.now(); };
    page.on("requestfinished", fin);
    page.on("requestfailed", fin);
    const settle = async (quietMs = 600, maxMs = 60000) => {
      const t0 = Date.now();
      for (;;) {
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))).catch(() => {});
        const busy = await page.evaluate(() => !!(loadInFlight || saveInFlight || heldRollbackRunning || renderFocusQueued || focusTreeListFetch)).catch(() => false);
        if (!busy && inFlight.size === 0 && Date.now() - lastNet >= quietMs) return true;
        if (Date.now() - t0 > maxMs) return false;
        await page.waitForTimeout(100);
      }
    };
    const view = () => page.evaluate(() => ({
      key: loadedTreeEntry && loadedTreeEntry.key, kind: loadedTreeEntry && loadedTreeEntry.kind, file: loadedPath, dirty,
      focuses: parsed ? parsed.focuses.length : -1, status: document.getElementById("statusText").textContent,
      card: (() => { const o = document.getElementById("emptyTreeOverlay"); return o ? o.innerText.replace(/\s+/g, " ").trim() : ""; })(),
    }));
    const confirmText = () => page.evaluate(() => { const o = document.getElementById("novaConfirmModalOverlay"); return o ? o.innerText.replace(/\s+/g, " ").trim() : ""; });
    const typePick = async (text) => {
      const box = page.locator("#countryTreeSelect");
      await box.click();
      await box.fill(text);
      await page.keyboard.press("Enter");
      await page.evaluate(() => { try { NovaCombo.close(); } catch (_) {} document.getElementById("countryTreeSelect").blur(); });
    };

    await page.goto(base + "/index.html", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => typeof focusTreeList !== "undefined" && focusTreeList && focusTreeList.countries && !loadInFlight, null, { timeout: 120000 });
    await settle(1200);
    await page.evaluate(() => { for (const d of document.querySelectorAll("dialog[open]")) d.close(); });
    const list = await getJson("/api/focus/tree-list", { modPath: LONELY });
    const nep = list.countries.find((c) => c.tag === "NEP");
    rec("(the harness) in Lonely, Nepal starts with no focus tree", nep && nep.kind === "none" && !nep.file, nep);

    console.log("\n1. the owner dialog's countries");
    await typePick("Germany (GER)");
    await page.waitForFunction(() => !loadInFlight && loadedTreeEntry && loadedTreeEntry.key === "country:GER", null, { timeout: 60000 });
    await settle();
    await page.click("#treeOwnerBtn");
    await page.waitForFunction(() => document.getElementById("treeOwnerDialog").open, null, { timeout: 20000 });
    await settle();
    const offered = await page.evaluate(() => [...document.querySelectorAll("#treeOwnerCountryList option")].map((o) => ({ tag: o.value, label: o.label })));
    const catalog = await getJson("/api/countries/catalog", { modPath: LONELY });
    const catTags = (Array.isArray(catalog) ? catalog : catalog.items || []).map((it) => String(it.tag || it.id || "").toUpperCase());
    const listTags = new Set(list.countries.map((c) => c.tag));
    const dynamic = catTags.filter((t) => !listTags.has(t));
    rec("(the harness) the catalogue has a tag the list leaves out (a dynamic one)", dynamic.length > 0, { catTags, list: [...listTags] });
    rec("the owner dialog offers no tag the list leaves out", offered.length > 0 && !offered.some((o) => dynamic.includes(o.tag)), { offered: offered.map((o) => o.tag), dynamic });
    rec("…and every country of the list, by its name", list.countries.every((c) => offered.some((o) => o.tag === c.tag && o.label === `${c.tag} — ${c.name}`)), offered);
    await page.evaluate(() => document.getElementById("treeOwnerDialog").close());
    await settle();

    console.log("\n2. Nepal, which starts with no tree");
    let disk = snapshot();
    let p0 = posts.length;
    await typePick("Nepal (NEP)");
    await page.waitForSelector("#novaConfirmModalOverlay", { timeout: 20000 });
    const offer = await confirmText();
    rec("picked: \"Nepal (NEP) has no focus tree\", why, and what + New Tree makes, where", offer.startsWith("Nepal (NEP) has no focus tree")
      && offer.includes("In the game Nepal starts with no focus tree: no tree's rule picks it, and there is no generic tree to fall back to.")
      && offer.includes("Nova can add an empty tree for Nepal to Lonely (NEP_focus.txt) and give it to Nepal.") && /\+ New Tree$/.test(offer), offer);
    await page.click('#novaConfirmModalOverlay [data-act="cancel"]');
    await settle();
    let v = await view();
    rec("Cancel: nothing written, and it says so", changesBetween(disk, snapshot()).length === 0 && posts.length === p0 && v.status === "Nothing was written: Nepal (NEP) still starts with no focus tree.", { status: v.status, changed: changesBetween(disk, snapshot()) });
    await typePick("Nepal (NEP)");
    await page.waitForSelector("#novaConfirmModalOverlay", { timeout: 20000 });
    await page.click('#novaConfirmModalOverlay [data-act="ok"]');
    await page.waitForFunction(() => !loadInFlight && loadedTreeEntry && loadedTreeEntry.key === "country:NEP", null, { timeout: 60000 });
    await settle(1000);
    v = await view();
    let changed = changesBetween(disk, snapshot());
    rec("+ New Tree: Lonely gets NEP_focus.txt, and nothing else changes", changed.length === 1 && changed[0] === "added " + rel(NEPF), changed);
    const text = fs.existsSync(NEPF) ? fs.readFileSync(NEPF, "utf8") : "";
    rec("…an EMPTY tree: its id, no focus", /^\s*focus_tree\s*=\s*\{/.test(text) && /\bid\s*=\s*NEP_focus\b/.test(text) && !/\bfocus\s*=\s*\{/.test(text), text);
    rec("…that names Nepal: in the list, Nepal starts with it now", (await getJson("/api/focus/tree-list", { modPath: LONELY })).countries.some((c) => c.tag === "NEP" && c.kind === "own" && same(c.file, NEPF)), text);
    rec("…made, then given to Nepal", posts.slice(p0).map((x) => x.p).join() === "/api/mod/add-focus-tree,/api/focus/tree-properties" && posts[p0].body.fileName === "NEP_focus" && posts[p0 + 1].body.tag === "NEP", posts.slice(p0));
    rec("…open on the page, empty, saying so", same(v.file, NEPF) && v.key === "country:NEP" && v.kind === "own" && v.focuses === 0 && v.status === "Nepal (NEP) has its own tree now: NEP_focus.txt in Lonely, empty. Add its first focus with Add Focus.", v);
    rec("…and not taken for \"no tree\" by the card that offers to start one", !v.card, v.card);
    const panelOpen = await page.evaluate(() => !!document.querySelector(".nova-combo"));
    rec("…nor covered by the tree list, which the confirm's focus going back to the box opened again", !panelOpen, { panelOpen });

    console.log("\n3. its first focus, named, and Save: the mod has no names file of its own");
    const st = await getJson("/api/localization/status", { modPath: LONELY });
    rec("(the harness) Lonely's only names file is one Nova copied", st.files.length > 0 && st.files.every((f) => (st.novaNamesFiles || []).some((n) => same(n, f))) && !!st.suggestedCreatePath, st);
    const made = path.resolve(st.suggestedCreatePath);
    const madeRel = path.relative(LONELY, made).replace(/\\/g, "/");
    await page.click("#addFocusBtn");
    await page.waitForFunction(() => document.getElementById("createFocusDialog").open, null, { timeout: 20000 });
    await page.fill("#createFocusIdInput", "NEP_first_focus");
    await page.fill("#createFocusNameInput", "Nepal First");
    await page.click("#createFocusApplyBtn");
    await settle();
    disk = snapshot();
    p0 = posts.length;
    await page.click("#saveBtn");
    await page.waitForSelector("#novaConfirmModalOverlay", { timeout: 30000 });
    const ask1 = await confirmText();
    rec("Save asks: Lonely has no names file of its own, the one it has holds copied names, and where Nova would create one",
      ask1.startsWith("A names file for your mod") && ask1.includes("Lonely has no names file of its own for new focus names: the ones it has hold the names Nova copied for a country's own tree, and new names do not go there.")
      && ask1.includes(`Nova can create ${madeRel} in Lonely for them.`) && /Create it$/.test(ask1), ask1);
    await page.click('#novaConfirmModalOverlay [data-act="cancel"]');
    await settle(1000);
    v = await view();
    changed = changesBetween(disk, snapshot());
    rec("Cancel: nothing is saved (the names would have nowhere to go), and the page says so, and how to save", changed.length === 0 && !fs.existsSync(made) && v.dirty === true
      && v.status === "Nothing was saved: the new focus names have no names file of Lonely's to go into. Save again to have Nova create one.", { changed, status: v.status, dirty: v.dirty });
    disk = snapshot();
    await page.click("#saveBtn");
    await page.waitForSelector("#novaConfirmModalOverlay", { timeout: 30000 });
    await page.click('#novaConfirmModalOverlay [data-act="ok"]');
    await page.waitForFunction(() => !saveInFlight && !dirty, null, { timeout: 60000 });
    await settle(1000);
    v = await view();
    changed = changesBetween(disk, snapshot());
    rec("Create it: the names file is made where it said, and holds the new name", fs.existsSync(made) && /NEP_first_focus:0 "Nepal First"/.test(fs.readFileSync(made, "utf8")), fs.existsSync(made) ? fs.readFileSync(made, "utf8") : "missing");
    rec("…the copied names file untouched: what changed is that file and the tree, which holds the new focus", changed.length === 2 && changed.includes("added " + rel(made)) && changed.includes("changed " + rel(NEPF))
      && /\bid\s*=\s*NEP_first_focus\b/.test(fs.readFileSync(NEPF, "utf8")), changed);
    rec("…asked of the server by the page's own request", posts.slice(p0).some((x) => x.p === "/api/localization/create" && same(x.body.path, made)), posts.slice(p0).map((x) => x.p));
    rec("no page error, no native dialog", errors.length === 0, errors);
  } catch (e) {
    let seen = "";
    try {
      seen = await browser.contexts()[0].pages()[0].evaluate(() => ["novaInfoModalOverlay", "novaConfirmModalOverlay"]
        .map((id) => { const o = document.getElementById(id); return o ? `#${id}: ${o.innerText}` : ""; }).filter(Boolean)
        .concat(`status: ${document.getElementById("statusText").textContent}`).join(" | "));
    } catch (_) {}
    const lines = String(e && e.message || e).split("\n");
    const blocked = (lines.find((l) => /intercepts|not enabled|not visible/.test(l)) || "").trim();
    rec("the test ran to its end", false, `${lines[0]}${blocked ? ` (${blocked})` : ""} — after ${checks} checks; the page: ${seen}`);
  } finally {
    try { if (browser) await browser.close(); } catch (_) {}
    if (srv) { try { srv.closeAllConnections(); } catch (_) {} srv.close(); }
    try { fs.rmSync(FX.ROOT, { recursive: true, force: true }); } catch (_) {}
    console.log(`\n=== a country with no tree gets an empty one: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
  }
})();
