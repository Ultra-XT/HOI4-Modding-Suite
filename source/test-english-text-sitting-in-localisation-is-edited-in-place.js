// ⛔ #english-text-sitting-in-localisation-is-read — A MOD'S ENGLISH FILE DIRECTLY IN localisation/ IS READ, AND EDITED WHERE IT IS.
//
// The game reads a .yml anywhere under localisation/ and takes the language from the file name. Nova's English collectors
// (collectEnglishLocalizationYmlFilesUnderMod and its async twin, which findModLocalizationEntry, the Spirit save's lookup and
// the Decisions list read through) walked localisation/ itself only while there was no localisation/english/ folder. And the
// event save and the decision loc writer CREATED that folder at the top of every save, before looking anything up, even when
// they then wrote nothing. On a copy of Easybuff (Workshop 2976702549: nine languages, English in localisation/Easybuf_l_english.yml):
// an edit of Easybuff.43's title on the Events page answered ok, left the mod's own line as it was and wrote the new title into a
// new localisation/english/custom_events_l_english.yml, so the key was defined twice with different text (Mod Health: "HOI4 has
// no defined winner"). After that, or after a Save that changed nothing (which left the empty folder behind), every maker read
// the mod as having no English at all: the Events list lost its titles, the Spirit maker showed `more_org` for
// "Max Organization", the Decisions list showed no names, and their saves wrote second copies too.
//
// Now the two writers make localisation/english/ only when they write their own file into it, and both collectors also take
// the *_l_english.yml files directly in localisation/ and localization/ (not their sub-folders, which the language folders
// already cover) when localisation/english/ exists. getEnglishLocalizationDirCandidates is left alone: one of its callers walks
// every folder it names with no language filter.
//
// The saves are the pages' own (Playwright); the reads are the requests the pages send.
// Binds port 0, so it claims none. Every folder Nova writes to is this test's own mkdtemp sandbox.
// Run: node run-tests.js english-text-sitting-in-localisation-is-edited-in-place
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-loc-direct-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game");
for (const d of [APP, MODS, GAME, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "workshop")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"), HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const server = require("./server.js");
const { createApp } = server;
{
  const realLog = console.log;
  console.log = (...a) => { if (typeof a[0] === "string" && a[0].startsWith("[API REQUEST]")) return; realLog(...a); };
}

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label + (detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 400)));
};
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, "utf8"); };
const read = (file) => fs.readFileSync(file, "utf8");
const crlf = (lines) => lines.join("\r\n") + "\r\n";
const BOM = "﻿";

// Easybuff's layout: English and French directly in localisation/, CRLF, a BOM.
const EN = BOM + crlf([
  "l_english:",
  " ezb.1.t:0 \"Europeanism\"",
  " ezb.1.d:0 \"A union of nations.\"",
  " ezb.1.a:0 \"Onward\"",
  " ezb_idea:0 \"Max Organization\"",
  " ezb_idea_desc:0 \"Organisation never drops.\"",
  " ezb_dec:0 \"Open Cheat Menu\"",
  " ezb_cat:0 \"Cheats\"",
]);
const FR = BOM + crlf([
  "l_french:",
  " ezb.1.t:0 \"Européisme\"",
  " ezb_idea:0 \"Organisation max\"",
  " ezb_dec:0 \"Menu de triche\"",
]);
const FILES = {
  "events/ezb.txt": crlf([
    "add_namespace = ezb",
    "",
    "country_event = {",
    "\tid = ezb.1",
    "\ttitle = ezb.1.t",
    "\tdesc = ezb.1.d",
    "",
    "\tis_triggered_only = yes",
    "",
    "\toption = {",
    "\t\tname = ezb.1.a",
    "\t}",
    "}",
  ]),
  "common/ideas/ezb.txt": crlf([
    "ideas = {",
    "\tcountry = {",
    "\t\tezb_idea = {",
    "\t\t\tmodifier = {",
    "\t\t\t\tarmy_org_factor = 0.5",
    "\t\t\t}",
    "\t\t}",
    "\t}",
    "}",
  ]),
  "common/decisions/ezb.txt": crlf([
    "ezb_cat = {",
    "\tezb_dec = {",
    "\t\tcost = 10",
    "",
    "\t\tcomplete_effect = {",
    "\t\t\tadd_political_power = 1",
    "\t\t}",
    "\t}",
    "}",
  ]),
  "common/decisions/categories/ezb_cat.txt": crlf(["ezb_cat = {", "\ticon = GFX_decision_category_generic", "}"]),
  "localisation/ezb_l_english.yml": EN,
  "localisation/ezb_l_french.yml": FR,
};
const DESC = (name) => `version="1.0"\nname="${name}"\nsupported_version="1.*"\n`;
function mkMod(folder, extra = {}) {
  const dir = path.join(MODS, folder);
  put(path.join(dir, "descriptor.mod"), DESC(folder));
  put(path.join(MODS, folder + ".mod"), DESC(folder) + `path="${dir.replace(/\\/g, "/")}"\n`);
  for (const [rel, text] of Object.entries({ ...FILES, ...extra })) put(path.join(dir, ...rel.split("/")), text);
  return dir;
}
// The whole mod: every file's hash, and every folder.
function tree(dir) {
  const out = {};
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name), rel = path.relative(dir, p).split(path.sep).join("/");
      if (e.isDirectory()) { out[rel + "/"] = "dir"; walk(p); } else out[rel] = crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex");
    }
  };
  walk(dir);
  return out;
}
const diff = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]).sort();

function serve(app) {
  return new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve({ base: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((r) => { try { s.closeAllConnections(); } catch (_) {} s.close(r); }) }));
  });
}

const PAGES = {
  events: { html: "events.html", search: "#eventsListSearch", card: ".event-item-card", cardId: ".event-card-id", save: "#saveEventBtn", post: "/api/events/save",
    loaded: (v) => `${document.getElementById("eventNamespace").value}.${document.getElementById("eventId").value}` === v },
  decisions: { html: "decisions.html", search: "#decisionsListSearch", card: ".decision-item", cardId: ".f", save: "#saveDecisionBtn", post: "/api/decisions/save",
    loaded: (v) => document.getElementById("decisionId").value === v },
};
// Open the page on the mod, click the item, fill the boxes given (none for a Save that changes nothing), Save.
async function pageSave(browser, base, mod, kind, id, edits) {
  const P = PAGES[kind];
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
  await ctx.addInitScript((m) => {
    try {
      localStorage.setItem("activeModPath", m);
      localStorage.setItem("nova_seen_welcome", "1");
      localStorage.setItem("hoi4_help_dismissed", "1");
      localStorage.setItem("nova_startup_backup_warning_seen", "1");
      sessionStorage.setItem("novaBackupWarnShown", "1");
      sessionStorage.setItem("novaMapDevWarnShown", "1");
    } catch (_) {}
  }, mod);
  await ctx.route("**/api/update-check**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":false}' }));
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String((e && e.message) || e).slice(0, 200)));
  page.on("dialog", (d) => d.dismiss().catch(() => {}));
  const inflight = new Set();
  const posts = [];
  page.on("request", (r) => {
    if (!r.url().startsWith(base) || /\/api\/mod\/warm-sprites|\/api\/sprites\?/.test(r.url())) return;
    inflight.add(r);
    if (r.method() === "POST") { const p = { path: r.url().slice(base.length).split("?")[0], body: r.postData(), status: null, answer: null }; posts.push(p); r.__p = p; }
  });
  page.on("response", async (resp) => {
    const r = resp.request();
    if (r.__p) { r.__p.status = resp.status(); try { r.__p.answer = await resp.json(); } catch (_) { r.__p.answer = null; } }
  });
  const done = (r) => inflight.delete(r);
  page.on("requestfinished", done);
  page.on("requestfailed", done);
  const settle = async (quietMs = 600, maxMs = 25000) => {
    const t0 = Date.now();
    let quietSince = Date.now();
    while (Date.now() - t0 < maxMs) {
      await page.waitForTimeout(100);
      if (inflight.size) quietSince = Date.now();
      else if (Date.now() - quietSince >= quietMs) return true;
    }
    return false;
  };
  try {
    await page.goto(`${base}/${P.html}`, { waitUntil: "load" });
    await settle();
    await page.waitForSelector(P.search, { timeout: 30000 });
    await page.fill(P.search, id);
    await page.dispatchEvent(P.search, "input");
    await settle();
    const clickCard = (args) => {
      const [sel, idSel, v] = args;
      const cards = [...document.querySelectorAll(sel)];
      const hit = cards.find((c) => ((idSel ? (c.querySelector(idSel) || {}).textContent : c.textContent) || "").trim() === v);
      if (!hit) return cards.map((c) => (c.textContent || "").trim().slice(0, 40));
      let el = hit.parentElement;
      while (el) { if (el.style && el.style.display === "none") el.style.display = "block"; el = el.parentElement; }
      hit.click();
      return true;
    };
    let clicked = await page.evaluate(clickCard, [P.card, P.cardId, id]);
    if (clicked !== true) { await page.waitForTimeout(1500); clicked = await page.evaluate(clickCard, [P.card, P.cardId, id]); }
    if (clicked !== true) return { status: null, answer: null, errors, note: `no card for ${id}: ${JSON.stringify(clicked).slice(0, 300)}` };
    await page.waitForFunction(P.loaded, id, { timeout: 20000 });
    await settle();
    const shown = {};
    for (const [sel, value] of edits) {
      shown[sel] = await page.inputValue(sel);
      await page.fill(sel, value);
      await page.dispatchEvent(sel, "input");
    }
    await settle(300);
    const before = posts.length;
    await page.evaluate((s) => document.querySelector(s).click(), P.save);
    const t0 = Date.now();
    const sent = () => posts.slice(before).find((p) => p.path === P.post && p.status !== null);
    while (!sent() && Date.now() - t0 < 60000) await page.waitForTimeout(100);
    await settle();
    const s = sent();
    let body = null; try { body = s ? JSON.parse(s.body) : null; } catch (_) { body = null; }
    return { status: s ? s.status : null, answer: s ? s.answer : null, body, shown, errors };
  } finally {
    await ctx.close();
  }
}

(async () => {
  const live = await serve(createApp());
  const base = live.base;
  const getJson = async (p) => { const r = await fetch(base + p); try { return await r.json(); } catch (_) { return null; } };
  let browser = null;
  try {
    console.log("\n[0] the collectors take an English file sitting directly in localisation/");
    const exported = typeof server.collectEnglishLocalizationYmlFilesUnderMod === "function" && typeof server.collectEnglishLocalizationYmlFilesUnderModAsync === "function";
    rec("server.js exports both collectors for this test", exported);
    if (exported) {
      const both = mkMod("ezb-collect", { "localisation/english/other_l_english.yml": BOM + crlf(["l_english:", " other_key:0 \"Other\""]) });
      const rel = (root, files) => files.map((f) => path.relative(root, f).split(path.sep).join("/")).sort();
      const want = JSON.stringify(["localisation/english/other_l_english.yml", "localisation/ezb_l_english.yml"]);
      const sync = rel(both, server.collectEnglishLocalizationYmlFilesUnderMod(both));
      rec("⭐ with localisation/english/ there too, the sync collector takes both English files and no French one", JSON.stringify(sync) === want, sync);
      const asy = rel(both, await server.collectEnglishLocalizationYmlFilesUnderModAsync(both));
      rec("⭐ …and so does the async one (the start-up warm)", JSON.stringify(asy) === want, asy);
      const lone = mkMod("ezb-collect-alone");
      const one = rel(lone, server.collectEnglishLocalizationYmlFilesUnderMod(lone));
      rec("…and without it, the file is taken once (as before)", JSON.stringify(one) === JSON.stringify(["localisation/ezb_l_english.yml"]), one);
    }

    let chromium = null;
    try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
    if (!chromium) { rec("playwright is here to drive the pages (NOT RUN otherwise — that is not a pass)", false); return; }
    browser = await chromium.launch();

    console.log("\n[1] an Events Save that changes nothing, on a mod with no localisation/english/");
    {
      const mod = mkMod("ezb-noedit");
      const t0 = tree(mod);
      const r = await pageSave(browser, base, mod, "events", "ezb.1", []);
      rec("the page saved ezb.1 and the save answered ok", r.status === 200 && !!(r.answer && (r.answer.ok || r.answer.success)), { status: r.status, answer: r.answer, note: r.note, errors: r.errors });
      const d = diff(t0, tree(mod));
      rec("⭐ the mod is exactly as it was: no localisation/english/ folder, no file touched", d.length === 0, d.map((k) => [k, fs.existsSync(path.join(mod, k)) && !k.endsWith("/") ? JSON.stringify(read(path.join(mod, k))).slice(0, 700) : ""]));
    }

    console.log("\n[2] a Decisions Save that changes nothing, on a mod with no localisation/english/");
    {
      const mod = mkMod("ezb-dec-noedit");
      const t0 = tree(mod);
      const r = await pageSave(browser, base, mod, "decisions", "ezb_dec", []);
      rec("the page saved ezb_dec and the save answered ok", r.status === 200 && !!(r.answer && (r.answer.ok || r.answer.success)), { status: r.status, answer: r.answer, note: r.note, errors: r.errors });
      const d = diff(t0, tree(mod));
      rec("⭐ the mod is exactly as it was: no localisation/english/ folder, no file touched", d.length === 0, d.map((k) => [k, fs.existsSync(path.join(mod, k)) && !k.endsWith("/") ? JSON.stringify(read(path.join(mod, k))).slice(0, 700) : ""]));
    }

    console.log("\n[3] an Events title edit, on a mod with no localisation/english/");
    {
      const mod = mkMod("ezb-edit");
      const t0 = tree(mod);
      const r = await pageSave(browser, base, mod, "events", "ezb.1", [["#eventTitle", "Europeanism (edited)"]]);
      rec("the box showed the mod's own title, and the save answered ok", r.shown && r.shown["#eventTitle"] === "Europeanism" && r.status === 200, { shown: r.shown, status: r.status, answer: r.answer, note: r.note });
      const d = diff(t0, tree(mod));
      rec("⭐ only localisation/ezb_l_english.yml changed (and the event file, if at all)", d.every((k) => k === "localisation/ezb_l_english.yml" || k === "events/ezb.txt") && d.includes("localisation/ezb_l_english.yml"), d);
      const want = EN.replace(" ezb.1.t:0 \"Europeanism\"", " ezb.1.t:0 \"Europeanism (edited)\"");
      rec("⭐ …and in it only the title's text changed, where it stands", read(path.join(mod, "localisation", "ezb_l_english.yml")) === want);
    }

    console.log("\n[4] a mod with localisation/english/ AND its English directly in localisation/: every maker reads it");
    {
      const mod = mkMod("ezb-both", { "localisation/english/other_l_english.yml": BOM + crlf(["l_english:", " other_key:0 \"Other\""]) });
      const enc = encodeURIComponent(mod);
      const ev = await getJson(`/api/events/list?modPath=${enc}`);
      const e1 = ((ev && ev.events) || []).find((e) => e.fullId === "ezb.1");
      rec("⭐ the Events list titles ezb.1 \"Europeanism\"", !!e1 && e1.title === "Europeanism", e1 || ev);
      const dl = await getJson(`/api/decisions/list?modPath=${enc}`);
      const dec = ((dl && dl.categories) || []).flatMap((c) => c.decisions || []).find((x) => x.id === "ezb_dec");
      rec("⭐ the Decisions list names ezb_dec \"Open Cheat Menu\"", !!dec && dec.name === "Open Cheat Menu", dec || dl);
      const cat = await getJson(`/api/ideas/catalog?includeVanilla=0&includeWorkshop=0&includeActiveMod=1&includeModsRoot=0&sourcePath=${enc}&modPath=${enc}`);
      const item = ((cat && cat.items) || []).find((i) => i.ideaId === "ezb_idea");
      let payload = null;
      if (item) {
        const defFile = item.definitionFile || path.basename(String(item.file || ""));
        payload = await getJson(`/api/ideas/edit-payload?ideaId=${item.ideaId}&definitionFile=${encodeURIComponent(defFile)}&sourceRoot=${encodeURIComponent(item.sourceRoot || mod)}&modPath=${enc}`);
      }
      rec("⭐ the Spirit maker names ezb_idea \"Max Organization\"", !!payload && payload.localizedName === "Max Organization", { item: !!item, payload: payload && { localizedName: payload.localizedName, error: payload.error } });

      const t0 = tree(mod);
      const r = await pageSave(browser, base, mod, "events", "ezb.1", [["#eventTitle", "Europeanism (edited)"]]);
      rec("the box showed the mod's own title, and the save answered ok", r.shown && r.shown["#eventTitle"] === "Europeanism" && r.status === 200, { shown: r.shown, status: r.status, answer: r.answer, note: r.note });
      const d = diff(t0, tree(mod));
      rec("⭐ the title is edited in localisation/ezb_l_english.yml and no second copy is written anywhere",
        d.every((k) => k === "localisation/ezb_l_english.yml" || k === "events/ezb.txt") && d.includes("localisation/ezb_l_english.yml")
        && read(path.join(mod, "localisation", "ezb_l_english.yml")) === EN.replace(" ezb.1.t:0 \"Europeanism\"", " ezb.1.t:0 \"Europeanism (edited)\""), d);
    }
  } catch (e) {
    rec("HARNESS", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    await live.close();
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp */ }
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exit(1); }
  if (checks < 16) { console.log(`only ${checks} checks ran — expected at least 16`); process.exit(1); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
