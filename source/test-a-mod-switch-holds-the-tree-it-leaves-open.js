// test-a-mod-switch-holds-the-tree-it-leaves-open.js — ⛔ #a-mod-switch-leaves-the-tree-editable
//
// The Focus Tree page, a mod's own tree open (A's), "Active mod" switched to a mod with no tree (B): loadFirstTreeOfActiveMod has
// nothing to open there, so A's tree stayed on the screen, editable, under B's name. Save wrote A's file, and the writes the page
// keys on "Active mod" went into B, beside a tree of another mod: a focus's DDS import (the picture and its sprite), a spirit's
// "Import into my mod" (B's common/ideas file) and + New Tree (a whole tree and its names in eleven languages). holdTreeOfPreviousMod
// held only a country's view or a tree opened from below. Now any open tree that is not a tree of the mod chosen is held the same way:
// read-only, with the banner saying whose it is and what to do; the DDS import, the spirit import, the flag import and + New Tree are
// refused with those words before they write, an edit is undone, Save writes nothing, and B stays byte-identical.
// Unsaved work is asked about before anything changes, and Cancel keeps the mod and the tree as they were (it left the new mod in
// "Active mod" beside the old tree). The controls: a mod with a tree of its own opens it, editable, and so does going back to A.
// A tree of A still OPENING when "Active mod" changes (its /api/load held on its way by this test) is not opened at all: it landed
// after the hold, lifted it, and opened editable under B, judged against B (+ New Tree asked for a name, Save offered B a names
// file). Changed to a mod with a tree of its own (C), that tree still opens (the server answers one load per 120 ms, and the
// dropped one ended at once: C's was refused as too soon). And a tree its own mod cannot save either (the base game with vanilla
// editing off) keeps that reason when it is held: the words said "Choose the base game again to edit it", which shows it read-only.
// Pinned through index.html (public/app.js) in headless Chromium. Every folder is this test's own mkdtemp sandbox, and the server
// listens on a port the system picks.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-mod-switch-holds-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game"), WS = path.join(SBX, "workshop");
for (const d of [APP, MODS, GAME, WS, path.join(SBX, "hoi4-user"), path.join(SBX, "home"), path.join(SBX, "Documents")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"), HOI4_USER_DIR: path.join(SBX, "hoi4-user"),
  NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS, HOI4_WORKSHOP_ROOT: WS, HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, "utf8"); };
const focus = (id, x, y, extra = "") => `\tfocus = {\n\t\tid = ${id}\n\t\ticon = GFX_goal_generic_army_doctrines\n\t\tx = ${x}\n\t\ty = ${y}\n\t\tcost = 10\n${extra}\t\tcompletion_reward = {\n\t\t\tadd_political_power = 50\n\t\t}\n\t}\n`;
const tree = (id, tag, ids) => `focus_tree = {\n\tid = ${id}\n\tcountry = {\n\t\tfactor = 0\n\t\tmodifier = {\n\t\t\tadd = 10\n\t\t\ttag = ${tag}\n\t\t}\n\t}\n\tdefault = no\n`
  + ids.map((f, i) => focus(f, i * 2, 0)).join("") + "}\n";
// the base game, as little of it as the page needs: two countries, the generic tree + New Tree copies, its names
put(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
put(path.join(GAME, "common/country_tags/00_countries.txt"), 'SWI = "countries/Switzerland.txt"\nPOR = "countries/Portugal.txt"\n');
put(path.join(GAME, "common/national_focus/generic.txt"), "focus_tree = {\n\tid = generic_focus\n\tcountry = {\n\t\tfactor = 1\n\t}\n\tdefault = yes\n" + focus("gen_army", 0, 0) + "}\n");
put(path.join(GAME, "localisation/english/generic_focus_l_english.yml"), '﻿l_english:\n SWI:0 "Switzerland"\n POR:0 "Portugal"\n gen_army:0 "Army"\n');
const mkMod = (folder, name, files) => {
  const dir = path.join(MODS, folder);
  const desc = `version="1.0"\nname="${name}"\nsupported_version="1.*"\n`;
  put(path.join(dir, "descriptor.mod"), desc);
  put(path.join(MODS, folder + ".mod"), desc + `path="${dir.replace(/\\/g, "/")}"\n`);
  for (const [rel, text] of Object.entries(files)) put(path.join(dir, ...rel.split("/")), text);
  return dir;
};
// A: a tree of its own (and a second, the one picked while "Active mod" changes), its names, a spirit of its own. B: nothing at all.
// C: a tree of its own.
const A = mkMod("switch_a", "Switch A", {
  "common/national_focus/a_tree.txt": tree("a_focus", "SWI", ["a_one", "a_two"]),
  "common/national_focus/a_tree2.txt": tree("a_focus2", "POR", ["a2_one", "a2_two", "a2_three"]),
  "localisation/english/switch_a_l_english.yml": '﻿l_english:\n a_one:0 "A One"\n a_two:0 "A Two"\n a_spirit:0 "A Spirit"\n',
  "common/ideas/a_ideas.txt": "ideas = {\n\tcountry = {\n\t\ta_spirit = {\n\t\t\tpicture = generic_morale_bonus\n\t\t\tallowed = { always = yes }\n\t\t\tmodifier = {\n\t\t\t\tpolitical_power_gain = 0.1\n\t\t\t}\n\t\t}\n\t}\n}\n",
});
const B = mkMod("switch_b", "Switch B", {});
const C = mkMod("switch_c", "Switch C", {
  "common/national_focus/c_tree.txt": tree("c_focus", "POR", ["c_one", "c_two"]),
  "localisation/english/switch_c_l_english.yml": '﻿l_english:\n c_one:0 "C One"\n c_two:0 "C Two"\n',
});
const A_TREE = path.join(A, "common/national_focus/a_tree.txt"), C_TREE = path.join(C, "common/national_focus/c_tree.txt");
const A_TREE2 = path.join(A, "common/national_focus/a_tree2.txt");
// what the imports would bring in from outside the mods
const DDS = path.join(SBX, "art", "picked_icon.dds"), FLAG = path.join(SBX, "art", "picked_flag.png");
put(DDS, "a stand-in DDS");
put(FLAG, "a stand-in image");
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
const snap = (dir) => {
  const out = new Map();
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { out.set(path.relative(dir, p) + "/", "dir"); walk(p); } else out.set(path.relative(dir, p), crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex")); } };
  walk(dir); return out;
};
const changes = (a, b) => { const o = []; for (const [k, v] of a) if (!b.has(k)) o.push("-" + k); else if (b.get(k) !== v) o.push("~" + k); for (const k of b.keys()) if (!a.has(k)) o.push("+" + k); return o; };
const same = (a, b) => path.resolve(String(a || "")).toLowerCase() === path.resolve(String(b || "")).toLowerCase();
const HELD_WORDS = /This tree can't be changed here: it is a tree of Switch A, and "Active mod" is now Switch B\. Choose Switch A in "Active mod" again to edit it, or pick a country or a tree of Switch B in the list/;

(async () => {
  let chromium = null;
  try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
  if (!chromium) { rec("playwright is here to drive the page (SKIPPED otherwise — that is not a pass)", false); console.log(`\n${checks - fails.length}/${checks} checks passed`); process.exit(1); }
  const srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
  const base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch();
  const errors = [];
  /**
   * The focus page on mod A with its tree open (or on `mod`, with the tree whose file matches `fileRe` and has `count` focuses; with
   * fileRe null, not waited for); the helpers that drive it. confirmAnswer: what a native confirm is answered. hold: a /api/load whose
   * body matches hold.match waits on its way to the server until hold.gate settles (hold.held says it got there); opts.hold is set
   * before the page starts. opts.remember: the entry the session remembers ({ key, file }), as a tree picked before a reload is.
   */
  async function openOnA(mod = A, fileRe = "a_tree\\.txt$", count = 2, opts = {}) {
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
    await ctx.addInitScript(([m, remember]) => {
      try {
        if (!sessionStorage.getItem("g")) {
          localStorage.setItem("activeModPath", m); localStorage.setItem("nova_seen_welcome", "1"); localStorage.setItem("hoi4_help_dismissed", "1");
          localStorage.setItem("nova_startup_backup_warning_seen", "1"); sessionStorage.setItem("novaBackupWarnShown", "1"); sessionStorage.setItem("g", "1");
          if (remember) {
            sessionStorage.setItem("sessionLoadedFocusFilePath", remember.file);
            sessionStorage.setItem("focusTreeOpenEntry", JSON.stringify({ mod: m, key: remember.key, file: remember.file }));
          }
        }
      } catch (_) {}
    }, [mod, opts.remember || null]);
    const h = { ctx, posts: [], confirms: [], confirmAnswer: true, hold: opts.hold || null };
    await ctx.route("**/*", async (route) => {
      const u = route.request().url();
      if (!u.startsWith(base + "/")) return route.abort();
      if (u.includes("/api/update-check")) return route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":false}' });
      const hold = h.hold;
      if (hold && u.includes("/api/load") && hold.match.test(route.request().postData() || "")) { h.hold = null; hold.held = true; await hold.gate; }
      return route.continue().catch(() => {});
    });
    const page = await ctx.newPage();
    h.page = page;
    page.on("pageerror", (e) => errors.push(String((e && e.message) || e).slice(0, 200)));
    page.on("dialog", (d) => {
      if (d.type() === "confirm") { h.confirms.push(d.message()); (h.confirmAnswer ? d.accept() : d.dismiss()).catch(() => {}); return; }
      errors.push(`a native ${d.type()}: ${d.message().slice(0, 160)}`); d.dismiss().catch(() => {});
    });
    page.on("request", (r) => { if (r.method() === "POST" && r.url().startsWith(base)) h.posts.push(r.url().slice(base.length).split("?")[0]); });
    await page.goto(`${base}/index.html`, { waitUntil: "load" });
    if (fileRe) await page.waitForFunction(([re, n]) => typeof loadedPath !== "undefined" && new RegExp(re, "i").test(String(loadedPath || "")) && !loadInFlight && parsed && parsed.focuses.length === n, [fileRe, count], { timeout: 90000 });
    await page.waitForFunction(() => { const s = document.getElementById("focusModSelector"); return s && s.options.length >= 3; }, null, { timeout: 30000 });
    await page.waitForTimeout(1200);
    h.closeModals = () => page.evaluate(() => { const o = document.getElementById("novaInfoModalOverlay"); if (o) o.remove(); for (const d of document.querySelectorAll("dialog[open]")) d.close(); });
    await h.closeModals();
    h.state = () => page.evaluate(() => {
      const b = document.getElementById("treeViewBanner");
      return { file: loadedPath, held: loadedTreeHeldForModChange, readOnly: loadedTreeReadOnly, dirty, working: localStorage.getItem("activeModPath") || "",
        selector: document.getElementById("focusModSelector").value, banner: b && !b.hidden ? b.textContent.replace(/\s+/g, " ").trim() : "",
        status: document.getElementById("statusText").textContent };
    });
    h.switchTo = async (mod) => {
      const ok = await page.evaluate((want) => {
        const sel = document.getElementById("focusModSelector");
        const o = [...sel.options].find((x) => x.value && pathEquals(x.value, want));
        if (!o) return false;
        sel.value = o.value;
        sel.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      }, mod);
      await page.waitForTimeout(400);
      await page.waitForFunction(() => !loadInFlight, null, { timeout: 60000 });
      await page.waitForTimeout(1500);
      return ok;
    };
    h.pick = (id) => page.evaluate((x) => { selectedIds.clear(); selectedIds.add(x); openSidebarForSelection(); renderFocuses(); }, id);
    h.editCost = async (id, days) => { await h.pick(id); await page.locator("#sb-focus-cost").fill(String(days)); await page.locator("#sb-focus-cost").dispatchEvent("input"); await page.waitForTimeout(600); };
    h.since = (n) => h.posts.slice(n);
    // A's second tree picked in the list, its load held on its way, "Active mod" changed to `mod` meanwhile, then the load let go
    h.race = async (mod) => {
      await page.waitForFunction(() => focusTreeList && focusTreeListIsFor(workingFocusModPath()), null, { timeout: 60000 });
      let release = () => {};
      const hold = { match: /a_tree2\.txt/i, gate: new Promise((r) => { release = r; }), held: false };
      h.hold = hold;
      const key = await page.evaluate(() => {
        const all = [...(focusTreeList.countries || []), ...(focusTreeList.generic || []), ...(focusTreeList.others || [])];
        const e = all.find((x) => x && x.file && /a_tree2\.txt$/i.test(x.file));
        if (!e) return "";
        window.__picked = openFocusTreeEntry(e);
        return e.key;
      });
      for (let i = 0; i < 100 && !hold.held; i++) await page.waitForTimeout(50);
      const switched = await page.evaluate((want) => {
        const sel = document.getElementById("focusModSelector");
        const o = [...sel.options].find((x) => x.value && pathEquals(x.value, want));
        if (!o) return false;
        sel.value = o.value;
        sel.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      }, mod);
      release();
      const opened = await page.evaluate(() => window.__picked);
      await page.waitForFunction(() => !loadInFlight, null, { timeout: 60000 });
      await page.waitForTimeout(1500);
      return { key, held: hold.held, switched, opened };
    };
    return h;
  }
  const WRITES = ["/api/gfx/import-dds", "/api/ideas/import", "/api/flags/import-custom-image", "/api/mod/copy-generic-focus-tree", "/api/save", "/api/localization/upsert", "/api/focus/restore-base-icons"];
  const wrote = (posts) => posts.filter((u) => WRITES.includes(u));
  try {
    console.log("\n1. A's own tree open, \"Active mod\" switched to B, which has no tree");
    const a = await openOnA();
    rec("(the harness) A's tree is open, A the working mod, not held", await a.page.evaluate((f) => pathEquals(loadedPath, f) && !loadedTreeHeldForModChange && !loadedTreeReadOnly, A_TREE));
    const a0 = snap(A), b0 = snap(B);
    rec("(the harness) \"Active mod\" offers B, and it was chosen", await a.switchTo(B));
    let s = await a.state();
    rec("⭐ A's tree is held: still A's file, read-only, B the working mod", same(s.file, A_TREE) && s.held === true && same(s.working, B) && /is a tree of Switch A/.test(s.readOnly), s);
    rec("⭐ …and the banner says whose tree it is and what to do", HELD_WORDS.test(s.banner), s.banner);

    console.log("\n2. the writes the page keys on \"Active mod\", asked for with A's tree held");
    let n = a.posts.length;
    const dds = await a.page.evaluate(async (p) => {
      window.focusEditor = Object.assign(window.focusEditor || {}, { pickGfxDdsFile: async () => p });
      await Promise.race([openDetailsDialog("a_one"), new Promise((r) => setTimeout(r, 15000))]);
      await importFocusDdsForDetails();
      const st = document.getElementById("statusText").textContent;
      if (detailsDialogEl && detailsDialogEl.open) detailsDialogEl.close();
      return st;
    }, DDS);
    await a.page.waitForTimeout(800);
    rec("⭐ a focus's DDS import is refused, in the banner's words, and sends nothing", HELD_WORDS.test(dds) && /Nothing was written\.$/.test(dds) && !a.since(n).includes("/api/gfx/import-dds"), { said: dds, posts: a.since(n) });
    await a.closeModals();

    n = a.posts.length;
    const spirit = await a.page.evaluate(async (root) => {
      await openIdeaPicker("a_one");
      for (let i = 0; i < 100 && !(ideaPickerState && ideaPickerState.items && ideaPickerState.items.length); i++) await new Promise((r) => setTimeout(r, 100));
      if (!ideaPickerState) return { opened: false };
      ideaPickerState.selectedIdeaId = "a_spirit";
      ideaPickerState.selectedSourceRoot = root;
      document.getElementById("ideaPickerImportToggle").checked = true;
      document.getElementById("ideaPickerForm").requestSubmit();
      await new Promise((r) => setTimeout(r, 2000));
      const out = { opened: true, said: document.getElementById("statusText").textContent, pickerOpen: !!ideaPickerState };
      try { closeIdeaPicker(); } catch (_) {}
      return out;
    }, A);
    rec("⭐ a spirit's \"Import into my mod\" is refused, in the banner's words, and sends nothing", spirit.opened && HELD_WORDS.test(spirit.said) && /Nothing was written\.$/.test(spirit.said)
      && !a.since(n).includes("/api/ideas/import"), { spirit, posts: a.since(n) });
    rec("…and its picker closes, so the words are seen", spirit.opened && spirit.pickerOpen === false, spirit);
    await a.closeModals();

    n = a.posts.length;
    const flag = await a.page.evaluate(async (p) => {
      await openEffectListWizard("a_one", { wizardMode: "gfx_flag_stems", label: "Pick country look (gfx/flags)" });
      if (!effectListWizardState) return { opened: false };
      effectListWizardState.importSourcePath = p;
      document.getElementById("effectListWizardImportStemInput").value = "SWI_PICKED";
      document.getElementById("effectListWizardForm").requestSubmit();
      await new Promise((r) => setTimeout(r, 2000));
      const out = { opened: true, said: document.getElementById("statusText").textContent, wizardOpen: !!effectListWizardState };
      try { closeEffectListWizard(); } catch (_) {}
      return out;
    }, FLAG);
    rec("⭐ a flag image imported for set_cosmetic_tag is refused, in the banner's words, and sends nothing", flag.opened && HELD_WORDS.test(flag.said) && /Nothing was written\.$/.test(flag.said)
      && !a.since(n).includes("/api/flags/import-custom-image"), { flag, posts: a.since(n) });
    await a.closeModals();

    n = a.posts.length;
    await a.page.click("#newFocusTreeBtn");
    const prompted = await a.page.waitForSelector("div[role=dialog] input[type=text]", { timeout: 3000 }).then(() => true).catch(() => false);
    if (prompted) await a.page.evaluate(() => { const b = document.querySelector('div[role=dialog] [data-act="cancel"]'); if (b) b.click(); });
    await a.page.waitForTimeout(800);
    s = await a.state();
    rec("⭐ + New Tree asks for no name, says why, and sends nothing", !prompted && /^\+ New Tree makes a tree in Switch B, and the tree on the screen is still the one Switch A has: pick a country or a tree of Switch B in the list first\. Nothing was written\.$/.test(s.status)
      && !a.since(n).includes("/api/mod/copy-generic-focus-tree"), { prompted, status: s.status, posts: a.since(n) });

    n = a.posts.length;
    await a.editCost("a_two", 77);
    s = await a.state();
    rec("⭐ an edit is undone, in the banner's words", s.dirty === false && HELD_WORDS.test(s.status) && /Your edit was undone\.$/.test(s.status), s);
    rec("…and the tree stays A's, held", same(s.file, A_TREE) && s.held === true, s);
    rec("⭐ nothing was written: B is byte-identical, and so is A", changes(b0, snap(B)).length === 0 && changes(a0, snap(A)).length === 0 && wrote(a.posts).length === 0,
      { B: changes(b0, snap(B)), A: changes(a0, snap(A)), writes: wrote(a.posts) });

    console.log("\n3. the control: back to A, its tree opens again, editable");
    await a.switchTo(A);
    s = await a.state();
    rec("A's tree, not held, A the working mod", same(s.file, A_TREE) && s.held === false && !s.readOnly && same(s.working, A) && !s.banner, s);
    await a.ctx.close();

    console.log("\n4. an unsaved edit, \"Active mod\" switched to B and the discard agreed to: Save of the held tree writes nothing");
    const d = await openOnA();
    const d0 = snap(A), e0 = snap(B);
    await d.editCost("a_two", 77);
    rec("(the harness) the edit is unsaved", (await d.state()).dirty === true);
    d.confirmAnswer = true;
    await d.switchTo(B);
    s = await d.state();
    rec("the switch asked about the unsaved work, once", d.confirms.length === 1 && /unsaved changes/i.test(d.confirms[0]), d.confirms);
    rec("…and A's tree is held, its edit unsaved", s.held === true && s.dirty === true && same(s.working, B), s);
    n = d.posts.length;
    await d.page.click("#saveBtn");
    await d.page.waitForTimeout(1500);
    s = await d.state();
    rec("⭐ Save says why, and writes nothing: A and B are byte-identical", HELD_WORDS.test(s.status) && /Nothing was written\.$/.test(s.status) && wrote(d.since(n)).length === 0
      && changes(d0, snap(A)).length === 0 && changes(e0, snap(B)).length === 0, { status: s.status, posts: d.since(n), A: changes(d0, snap(A)), B: changes(e0, snap(B)) });
    await d.ctx.close();

    console.log("\n5. an unsaved edit, \"Active mod\" switched to B and the discard refused: nothing changes");
    const c = await openOnA();
    await c.editCost("a_two", 84);
    c.confirmAnswer = false;
    const c0 = snap(A);
    await c.switchTo(B);
    s = await c.state();
    rec("⭐ Cancel keeps A in \"Active mod\", and its tree open, editable, with the edit", c.confirms.length === 1 && same(s.selector, A) && same(s.working, A) && same(s.file, A_TREE)
      && s.held === false && !s.readOnly && s.dirty === true, s);
    n = c.posts.length;
    await c.page.click("#saveBtn");
    await c.page.waitForTimeout(2500);
    const aText = fs.readFileSync(A_TREE, "utf8");
    rec("…and Save writes the edit into A's tree, as before", c.since(n).includes("/api/save") && /id = a_two[\s\S]*?cost = 12/.test(aText) && JSON.stringify(changes(c0, snap(A)).filter((x) => !/^\+interface/.test(x))) === JSON.stringify(["~" + path.join("common", "national_focus", "a_tree.txt")]),
      { posts: c.since(n), A: changes(c0, snap(A)), status: (await c.state()).status });
    await c.ctx.close();

    console.log("\n6. the control: \"Active mod\" switched to C, which has a tree of its own");
    const t = await openOnA();
    await t.switchTo(C);
    await t.page.waitForFunction((f) => pathEquals(loadedPath, f) && !loadInFlight, C_TREE, { timeout: 60000 }).catch(() => {});
    await t.page.waitForTimeout(800);
    s = await t.state();
    rec("C's tree opens, not held, editable, C the working mod", same(s.file, C_TREE) && s.held === false && !s.readOnly && same(s.working, C) && !s.banner, s);
    const t0 = snap(C);
    await t.editCost("c_two", 91);
    n = t.posts.length;
    await t.page.click("#saveBtn");
    await t.page.waitForTimeout(2500);
    rec("…and an edit there is saved into C's tree", t.since(n).includes("/api/save") && /id = c_two[\s\S]*?cost = 13/.test(fs.readFileSync(C_TREE, "utf8")), { posts: t.since(n), C: changes(t0, snap(C)) });
    await t.ctx.close();

    console.log("\n7. A's second tree still opening when \"Active mod\" changes to B, which has no tree");
    const r = await openOnA();
    const r0 = snap(A), rb0 = snap(B);
    const raced = await r.race(B);
    rec("(the harness) A's second tree was picked, its load held on its way, and \"Active mod\" changed to B meanwhile", !!raced.key && raced.held && raced.switched, raced);
    s = await r.state();
    rec("⭐ the tree picked is not opened: A's first tree stays on the screen, held, with the banner", raced.opened === false && same(s.file, A_TREE) && s.held === true && HELD_WORDS.test(s.banner), { raced, s });
    rec("…and the status says why", /^a_tree2\.txt was not opened: "Active mod" changed to Switch B while it was opening\.$/.test(s.status), s.status);
    n = r.posts.length;
    await r.page.click("#newFocusTreeBtn");
    const prompted7 = await r.page.waitForSelector("div[role=dialog] input[type=text]", { timeout: 3000 }).then(() => true).catch(() => false);
    if (prompted7) await r.page.evaluate(() => { const b = document.querySelector('div[role=dialog] [data-act="cancel"]'); if (b) b.click(); });
    await r.editCost("a_two", 84);
    s = await r.state();
    rec("⭐ …+ New Tree asks for no name, an edit is undone, and nothing is written: A and B are byte-identical", !prompted7 && s.dirty === false && /Your edit was undone\.$/.test(s.status)
      && wrote(r.since(n)).length === 0 && changes(r0, snap(A)).length === 0 && changes(rb0, snap(B)).length === 0,
      { prompted7, status: s.status, posts: r.since(n), A: changes(r0, snap(A)), B: changes(rb0, snap(B)) });
    await r.ctx.close();

    console.log("\n8. A's second tree still opening when \"Active mod\" changes to C, which has a tree");
    const q = await openOnA();
    const raced8 = await q.race(C);
    await q.page.waitForFunction((f) => pathEquals(loadedPath, f) && !loadInFlight, C_TREE, { timeout: 60000 }).catch(() => {});
    await q.page.waitForTimeout(800);
    s = await q.state();
    rec("⭐ the tree picked for A is not opened", raced8.held && raced8.switched && raced8.opened === false, raced8);
    rec("⭐ …and C's tree opens after it, not held, editable, C the working mod (the load C's waited for ended too soon for the server)", same(s.file, C_TREE) && s.held === false && !s.readOnly
      && same(s.working, C) && !s.banner, s);
    await q.ctx.close();

    console.log("\n9. a tree its own mod cannot save either (the base game, vanilla editing off), \"Active mod\" changed to B");
    const v = await openOnA(GAME, "generic\\.txt$", 1);
    await v.page.waitForFunction(() => !!loadedTreeReadOnly, null, { timeout: 30000 }).catch(() => {});
    s = await v.state();
    rec("(the harness) the base game's tree is open, read-only for its own reason", /^base game file \(⚙ Allow editing vanilla game files is off\)$/.test(s.readOnly) && s.held === false, s);
    await v.switchTo(B);
    s = await v.state();
    rec("⭐ held, it keeps that reason, and is promised no edit", s.held === true && !/to edit it/.test(s.banner)
      && /^This tree can't be changed here: base game file \(⚙ Allow editing vanilla game files is off\)\. It is a tree of Hearts of Iron IV \(Vanilla Game Files\), and "Active mod" is now Switch B: pick a country or a tree of Switch B in the list\.$/.test(s.banner), s.banner);
    await v.switchTo(GAME);
    await v.page.waitForFunction(() => !loadInFlight && !!loadedTreeReadOnly && !loadedTreeHeldForModChange, null, { timeout: 30000 }).catch(() => {});
    s = await v.state();
    rec("…as choosing the base game again shows it read-only (the control)", same(s.file, path.join(GAME, "common/national_focus/generic.txt")) && s.held === false && /^base game file/.test(s.readOnly), s);
    await v.ctx.close();

    console.log("\n10. the page starting, the tree it remembers for A still opening when \"Active mod\" changes to B");
    let release10 = () => {};
    const hold10 = { match: /a_tree2\.txt/i, gate: new Promise((r) => { release10 = r; }), held: false };
    const p = await openOnA(A, null, 0, { remember: { key: "country:POR", file: A_TREE2 }, hold: hold10 });
    const p0 = snap(A), pb0 = snap(B);
    for (let i = 0; i < 300 && !hold10.held; i++) await p.page.waitForTimeout(50);
    const switched10 = await p.page.evaluate((want) => {
      const sel = document.getElementById("focusModSelector");
      const o = [...sel.options].find((x) => x.value && pathEquals(x.value, want));
      if (!o) return false;
      sel.value = o.value;
      sel.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }, B);
    release10();
    await p.page.waitForFunction(() => !loadInFlight, null, { timeout: 60000 });
    await p.page.waitForTimeout(2500);
    s = await p.state();
    rec("(the harness) the page asked for the tree it remembers, held on its way, and \"Active mod\" changed to B meanwhile", hold10.held && switched10, { held: hold10.held, switched10 });
    rec("⭐ B stays chosen, and no tree of A opens: the page does not go back to A", same(s.working, B) && same(s.selector, B)
      && !String(s.file || "").toLowerCase().startsWith(path.resolve(A).toLowerCase()), s);
    rec("…and nothing was written: A and B are byte-identical", changes(p0, snap(A)).length === 0 && changes(pb0, snap(B)).length === 0, { A: changes(p0, snap(A)), B: changes(pb0, snap(B)) });
    await p.ctx.close();
    rec("no page error", errors.length === 0, errors);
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
