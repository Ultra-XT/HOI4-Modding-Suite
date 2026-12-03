// test-a-cost-only-focus-save-asks-for-no-names-file.js — ⛔ #a-focus-save-restates-inherited-text (the page's half)
//
// A mod with a copy of a base-game focus tree: its focuses are named by the base game. Changing only a focus's cost in the sidebar
// queued the focus's name AND description for the names file (applySidebarLiveChanges queued both on any change in the sidebar), so in
// a mod with no names file Save stopped to ask "A names file for your mod — … has no names file of its own for new focus names", and
// declining saved nothing, the cost included. In a mod with a names file the base game's text went to the server for it to leave
// alone (#a-focus-save-restates-inherited-text keeps that check). The details dialog did the same on an icon change. Now the page
// queues a name and a description only when their text differs from what the boxes showed (or when that focus's are queued already, so
// they follow the boxes); a changed name is still queued, asks for a names file where there is none, and is written where there is one,
// without the description the base game gives (the controls).
// What the boxes "showed" is, after a Save, the text that Save wrote: the sidebar is not refilled by a Save, and its record of the text
// stayed the text from before, so a name renamed, saved, and then typed back to what it first said matched it, was never queued, and
// the next Save said "Saved" and left the new name in the names file (case 5; its description the same).
// Pinned through index.html (public/app.js) in headless Chromium, on two mods: one with no names file, one with its own. Every folder is
// this test's own mkdtemp sandbox, and the server listens on a port the system picks.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-cost-only-save-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game"), WS = path.join(SBX, "workshop");
for (const d of [APP, MODS, GAME, WS, path.join(SBX, "hoi4-user"), path.join(SBX, "home"), path.join(SBX, "Documents")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"), HOI4_USER_DIR: path.join(SBX, "hoi4-user"),
  NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS, HOI4_WORKSHOP_ROOT: WS, HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, "utf8"); };
const TREE = "focus_tree = {\n\tid = base_tree\n\tcountry = {\n\t\tfactor = 0\n\t\tmodifier = { add = 10 tag = AAA }\n\t}\n\tdefault = no\n"
  + "\tfocus = {\n\t\tid = base_a\n\t\ticon = GFX_goal_generic_army_doctrines\n\t\tx = 0\n\t\ty = 0\n\t\tcost = 10\n\t}\n"
  + "\tfocus = {\n\t\tid = base_b\n\t\ticon = GFX_goal_generic_army_doctrines\n\t\tx = 2\n\t\ty = 0\n\t\tcost = 10\n\t}\n}\n";
put(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
put(path.join(GAME, "common/country_tags/00_countries.txt"), 'AAA = "countries/AAA.txt"\n');
put(path.join(GAME, "common/national_focus/base_tree.txt"), TREE);
put(path.join(GAME, "localisation/english/base_focus_l_english.yml"), '﻿l_english:\n AAA:0 "Aland"\n base_a:0 "Base A"\n base_a_desc:0 "The base game\'s A."\n base_b:0 "Base B"\n base_b_desc:0 "The base game\'s B."\n');
const mod = (folder, name, files) => {
  const dir = path.join(MODS, folder);
  const desc = `version="1.0"\nname="${name}"\nsupported_version="1.*"\n`;
  put(path.join(dir, "descriptor.mod"), desc);
  put(path.join(MODS, `${folder}.mod`), desc + `path="${dir.replace(/\\/g, "/")}"\n`);
  for (const [rel, text] of Object.entries(files)) put(path.join(dir, ...rel.split("/")), text);
  return dir;
};
// the mod's copy of the base game's tree, and no names file of its own
const MOD = mod("inherit_mod", "Inherit Mod", { "common/national_focus/base_tree.txt": TREE });
// the same copy, in a mod with a names file of its own that names none of these focuses
const NAMES_REL = "localisation/english/named_mod_l_english.yml";
const NAMED = mod("named_mod", "Named Mod", { "common/national_focus/base_tree.txt": TREE, [NAMES_REL]: '﻿l_english:\n named_other:0 "Something else"\n' });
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
const TREE_CHANGED = JSON.stringify(["~" + path.join("common", "national_focus", "base_tree.txt")]);

(async () => {
  let chromium = null;
  try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
  if (!chromium) { rec("playwright is here to drive the page (SKIPPED otherwise — that is not a pass)", false); console.log(`\n${checks - fails.length}/${checks} checks passed`); process.exit(1); }
  const srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
  const base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch();
  const errors = [];
  /** The focus page on `modDir`, with its copy of the base tree open; the helpers that drive it. */
  async function openOn(modDir) {
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
    await ctx.addInitScript((m) => {
      try {
        if (!sessionStorage.getItem("g")) {
          localStorage.setItem("activeModPath", m); localStorage.setItem("nova_seen_welcome", "1"); localStorage.setItem("hoi4_help_dismissed", "1");
          localStorage.setItem("nova_startup_backup_warning_seen", "1"); sessionStorage.setItem("novaBackupWarnShown", "1"); sessionStorage.setItem("g", "1");
        }
      } catch (_) {}
    }, modDir);
    await ctx.route("**/*", (route) => {
      const u = route.request().url();
      if (!u.startsWith(base + "/")) return route.abort();
      if (u.includes("/api/update-check")) return route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":false}' });
      return route.continue().catch(() => {});
    });
    const page = await ctx.newPage();
    const posts = [];
    page.on("pageerror", (e) => errors.push(String((e && e.message) || e).slice(0, 200)));
    page.on("dialog", (d) => { errors.push("a native dialog: " + d.message().slice(0, 160)); d.dismiss().catch(() => {}); });
    page.on("request", (r) => { if (r.method() === "POST" && r.url().startsWith(base)) posts.push({ url: r.url().slice(base.length).split("?")[0], body: r.postData() || "" }); });
    await page.goto(`${base}/index.html`, { waitUntil: "load" });
    await page.waitForFunction(() => typeof loadedPath !== "undefined" && /base_tree\.txt$/i.test(String(loadedPath || "")) && !loadInFlight
      && parsed && parsed.focuses && parsed.focuses.length === 2, null, { timeout: 90000 });
    await page.waitForTimeout(1500);
    const h = {
      ctx, page, posts,
      urls: () => posts.map((p) => p.url),
      closeModals: () => page.evaluate(() => { const o = document.getElementById("novaInfoModalOverlay"); if (o) o.remove(); for (const d of document.querySelectorAll("dialog[open]")) d.close(); }),
      pick: (id) => page.evaluate((x) => { selectedIds.clear(); selectedIds.add(x); openSidebarForSelection(); renderFocuses(); }, id),
      sidebar: () => page.evaluate(() => ({ name: document.getElementById("sb-focus-name").value, desc: document.getElementById("sb-focus-desc").value, cost: document.getElementById("sb-focus-cost").value })),
      queued: () => page.evaluate(() => JSON.stringify([...pendingLocalizationEdits.entries()])),
      typeInto: async (sel, text) => { await page.locator(sel).fill(text); await page.locator(sel).dispatchEvent("input"); await page.waitForTimeout(300); },
      asked: () => page.evaluate(() => { const o = document.getElementById("novaConfirmModalOverlay"); return o ? o.textContent.replace(/\s+/g, " ").slice(0, 300) : ""; }),
      // a question Save asked, answered Cancel (so a check that fails leaves the page usable for the next one)
      cancelAsk: async () => {
        await page.evaluate(() => { const o = document.getElementById("novaConfirmModalOverlay"); if (o) { const b = [...o.querySelectorAll("button")].find((x) => /cancel/i.test(x.textContent)) || o.querySelector('[data-act="cancel"]'); if (b) b.click(); else o.remove(); } });
        await page.waitForTimeout(800);
      },
      status: () => page.evaluate(() => document.getElementById("statusText").textContent),
      save: async () => { posts.length = 0; await page.click("#saveBtn"); await page.waitForTimeout(2500); },
      // the details dialog, as its Apply button runs it: opened on `id`, the boxes given `set`, applied
      details: (id, set) => page.evaluate(async ([x, s]) => {
        // it waits on the offer of a names file where the mod has none: never past 15 s, so a wrong turn fails rather than hangs
        await Promise.race([openDetailsDialog(x), new Promise((r) => setTimeout(r, 15000))]);
        const opened = !!(detailsDialogEl && detailsDialogEl.open);
        const shown = { name: detailsNameInputEl.value, desc: detailsDescInputEl.value, icon: detailsIconKeyInputEl.value };
        if (s.icon !== undefined) detailsIconKeyInputEl.value = s.icon;
        if (s.name !== undefined) detailsNameInputEl.value = s.name;
        if (opened) await applyDetailsDialog();
        return { opened, shown };
      }, [id, set]),
    };
    await h.closeModals();
    return h;
  }
  try {
    console.log("\n1. a mod with no names file: a cost changed in the sidebar, and nothing else");
    const a = await openOn(MOD);
    rec("(the harness) the mod's copy of the base game's tree is open, in the mod", await a.page.evaluate((m) => pathEquals(loadedPath, m), path.join(MOD, "common/national_focus/base_tree.txt")));
    await a.pick("base_a");
    const shown = await a.sidebar();
    rec("(the harness) the sidebar shows the base game's name and description", shown.name === "Base A" && shown.desc === "The base game's A.", shown);
    let m0 = snap(MOD);
    await a.typeInto("#sb-focus-cost", String(Number(shown.cost) + 7));
    rec("⭐ no name or description is queued for the names file", await a.queued() === "[]", await a.queued());
    await a.save();
    const a1 = await a.asked();
    rec("⭐ Save asks for no names file", !/names file/i.test(a1), a1);
    if (a1) await a.cancelAsk();
    rec("…and saves the tree: its file in the mod, and nothing else (no localisation folder)", a.urls().includes("/api/save") && !a.urls().includes("/api/localization/upsert")
      && JSON.stringify(changes(m0, snap(MOD))) === TREE_CHANGED, { posts: a.urls(), changes: changes(m0, snap(MOD)), status: await a.status() });
    { const t = fs.readFileSync(path.join(MOD, "common/national_focus/base_tree.txt"), "utf8"); rec("…the cost written", /id = base_a[\s\S]*?cost = 11/.test(t), { tree: t.slice(0, 300) }); }

    console.log("\n2. the control, in the same mod: a name changed in the sidebar");
    await a.closeModals();
    await a.pick("base_a");
    await a.typeInto("#sb-focus-name", "My Own A");
    rec("the changed name is queued, with the description as it was shown", await a.queued() === JSON.stringify([["base_a", { name: "My Own A", desc: "The base game's A." }]]), await a.queued());
    m0 = snap(MOD);
    await a.save();
    const a2 = await a.asked();
    rec("…and Save asks for a names file for it, as before", /names file/i.test(a2), a2);
    await a.cancelAsk();
    rec("(declined: nothing written)", changes(m0, snap(MOD)).length === 0, changes(m0, snap(MOD)));
    await a.ctx.close();

    console.log("\n3. a mod with a names file of its own: an icon changed in the details dialog, and nothing else");
    const b = await openOn(NAMED);
    const namesBefore = fs.readFileSync(path.join(NAMED, NAMES_REL));
    const d3 = await b.details("base_b", { icon: "GFX_goal_generic_construct_civ_factory" });
    rec("(the harness) the details dialog opened on the base game's text", d3.opened && d3.shown.name === "Base B" && d3.shown.desc === "The base game's B.", d3);
    rec("⭐ no name or description is queued", await b.queued() === "[]", await b.queued());
    m0 = snap(NAMED);
    await b.save();
    rec("⭐ Save sends no names, and writes only the tree: the mod's names file is byte-identical", !b.urls().includes("/api/localization/upsert")
      && JSON.stringify(changes(m0, snap(NAMED))) === TREE_CHANGED && Buffer.compare(namesBefore, fs.readFileSync(path.join(NAMED, NAMES_REL))) === 0,
      { posts: b.urls(), changes: changes(m0, snap(NAMED)), asked: await b.asked(), status: await b.status() });
    rec("…the icon written", /id = base_b[\s\S]*?icon = GFX_goal_generic_construct_civ_factory/.test(fs.readFileSync(path.join(NAMED, "common/national_focus/base_tree.txt"), "utf8")));

    console.log("\n4. the control, in the same mod: a name changed in the details dialog");
    await b.closeModals();
    await b.details("base_b", { name: "My Own B" });
    rec("the changed name is queued, with the description as it was shown", await b.queued() === JSON.stringify([["base_b", { name: "My Own B", desc: "The base game's B." }]]), await b.queued());
    await b.save();
    const names = fs.readFileSync(path.join(NAMED, NAMES_REL), "utf8");
    rec("…and Save writes the name into the mod's names file, and not the description the base game gives (left to it)",
      b.urls().includes("/api/localization/upsert") && /^ base_b:0 "My Own B"$/m.test(names) && !/base_b_desc/.test(names) && /named_other:0 "Something else"/.test(names), { posts: b.urls(), names });

    console.log("\n5. a name changed in the sidebar and saved, then typed back to what it said before, and saved again (then its description)");
    await b.closeModals();
    await b.pick("base_a");
    const namesOf = () => fs.readFileSync(path.join(NAMED, NAMES_REL), "utf8");
    await b.typeInto("#sb-focus-name", "Named A");
    await b.save();
    rec("(the harness) the new name is written", /^ base_a:0 "Named A"$/m.test(namesOf()), { posts: b.urls(), names: namesOf() });
    await b.typeInto("#sb-focus-name", "Base A");
    rec("⭐ the name typed back to what the box first said is queued (the box was not refilled by the Save)", await b.queued() === JSON.stringify([["base_a", { name: "Base A", desc: "The base game's A." }]]), await b.queued());
    await b.save();
    rec("⭐ …and Save writes it: the names file says what the box says", b.urls().includes("/api/localization/upsert") && /^ base_a:0 "Base A"$/m.test(namesOf()) && !/Named A/.test(namesOf()),
      { posts: b.urls(), names: namesOf(), status: await b.status() });
    await b.typeInto("#sb-focus-desc", "My own A.");
    await b.save();
    rec("(the harness) the new description is written", /^ base_a_desc:0 "My own A\."$/m.test(namesOf()), { posts: b.urls(), names: namesOf() });
    await b.typeInto("#sb-focus-desc", "The base game's A.");
    rec("⭐ the description typed back is queued", await b.queued() === JSON.stringify([["base_a", { name: "Base A", desc: "The base game's A." }]]), await b.queued());
    await b.save();
    rec("⭐ …and Save writes it", b.urls().includes("/api/localization/upsert") && /^ base_a_desc:0 "The base game's A\."$/m.test(namesOf()) && !/My own A/.test(namesOf()),
      { posts: b.urls(), names: namesOf(), status: await b.status() });
    await b.ctx.close();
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
