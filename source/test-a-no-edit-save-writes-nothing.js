// ⛔ #a-no-edit-save-writes-nothing — A SAVE THAT CHANGES NOTHING WRITES NOTHING, ON THE EVENT, DECISION AND SPIRIT PAGES.
//
// Opening an event, a decision or a national spirit and pressing Save with no edit rewrote its file and kept a backup of
// it, every time. Nova keeps only its newest backups, so each such Save pushed an older backup of real work out of the
// pool. The first Save of a block the author wrote still normalises its layout (an ai_chance merge, an added
// `allowed = { always = yes }`, tabs for spaces): that is by design and stays. But every Save after it produces the same
// bytes again, and /api/events/save, /api/decisions/save and /api/ideas/upsert-definition wrote them anyway. They now keep
// the text they read and write only text that differs from it, compared in the file's own line endings, as Save Details
// and the character writer do. Two localisation writers on the same Saves did the same to the mod's .yml: the event
// Save's sweep for orphaned keys (removeEventLocalizationLines) rewrote every file holding one of the event's keys though
// it took none out, and a spirit whose name the mod defines had both its lines rewritten (writeLocKeyInPlace), the same
// text back, two backups a Save. Those write only a change now too.
//
// Pinned here, through the real pages (public/events.js, decisions.js, ideas.js in headless Chromium), so every body is
// the page's own:
//   1. for each page, a no-edit Save, then the page opened afresh and a second no-edit Save: the second leaves the file
//      byte-identical with its modified time unmoved, and adds no backup; an LF file and two CRLF files. The mod's own
//      .yml, which names all three, is not touched by either Save;
//   2. CONTROL: the page's own body with one field changed is written, with a backup: the guard does not swallow an edit;
//   3. BACK-OUT: server.js compiled in memory without the five guards rewrites the file on the second no-edit Save and
//      keeps a backup of it, and rewrites the .yml on the event and spirit Saves (the checks above bite).
// Every folder is this test's own mkdtemp sandbox (a stand-in game, the app data, the mods root), and every request goes to
// this test's own server, on a port the system picks. Without playwright the page half cannot run, and the test fails
// rather than pass on nothing.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const Module = require("module");

// Every folder Nova reads or writes is this test's own, set BEFORE server.js loads, which reads them as it loads.
const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-noedit-save-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), USER = path.join(SBX, "hoi4-user");
const GAME = path.join(SBX, "game"), WS = path.join(SBX, "workshop");
for (const d of [APP, MODS, USER, GAME, WS, path.join(SBX, "home"), path.join(SBX, "Documents")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: USER, NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"),
  HOI4_MODS_ROOT: MODS, HOI4_WORKSHOP_ROOT: WS, HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const { createApp } = require("./server.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700)));
  if (!ok) fails.push(label);
};
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, "utf8"); };
const fwd = (p) => p.replace(/\\/g, "/");
const crlf = (lines) => lines.join("\r\n") + "\r\n";
const lf = (lines) => lines.join("\n") + "\n";

// ── The fixture: one event (LF, laid out with spaces), one decision (CRLF) and one spirit with no `allowed` (CRLF). The
// first Save of each normalises it; the second must not write. Their names are localised, so no .yml is written either.
const ITEMS = {
  event: { id: "noedit.1", rel: "events/noedit_events.txt" },
  decision: { id: "noedit_decision", rel: "common/decisions/noedit_category.txt" },
  spirit: { id: "noedit_spirit", rel: "common/ideas/noedit_ideas.txt" },
};
function mkMod(folder) {
  const dir = path.join(MODS, folder);
  const desc = `version="1.0"\nname="No Edit ${folder}"\nsupported_version="1.*"\n`;
  put(path.join(dir, "descriptor.mod"), desc);
  put(path.join(MODS, folder + ".mod"), desc + `path="${fwd(dir)}"\n`);
  put(path.join(dir, ITEMS.event.rel), lf([
    "add_namespace = noedit",
    "",
    "country_event = {",
    "    id = noedit.1",
    "    title = noedit.1.t",
    "    desc = noedit.1.d",
    "    picture = GFX_report_event_generic_read_write",
    "    is_triggered_only = yes",
    "    option = {",
    "        name = noedit.1.a",
    "        add_political_power = 10",
    "    }",
    "}",
  ]));
  put(path.join(dir, ITEMS.decision.rel), crlf([
    "noedit_category = {",
    "\tnoedit_decision = {",
    "\t\ticon = generic_decision",
    "\t\tcost = 50",
    "\t\tavailable = {",
    "\t\t\thas_war = no",
    "\t\t}",
    "\t\tcomplete_effect = {",
    "\t\t\tadd_political_power = 10",
    "\t\t}",
    "\t}",
    "}",
  ]));
  put(path.join(dir, "common/decisions/categories/noedit_categories.txt"), crlf([
    "noedit_category = {",
    "\ticon = generic_decision",
    "}",
  ]));
  put(path.join(dir, ITEMS.spirit.rel), crlf([
    "ideas = {",
    "\tcountry = {",
    "\t\tnoedit_spirit = {",
    "\t\t\tpicture = generic_infantry_bonus",
    "\t\t\tmodifier = {",
    "\t\t\t\tstability_factor = 0.1",
    "\t\t\t}",
    "\t\t}",
    "\t}",
    "}",
  ]));
  put(path.join(dir, "localisation/english/noedit_l_english.yml"), "﻿l_english:\n" + [
    ' noedit.1.t:0 "An Unedited Event"',
    ' noedit.1.d:0 "Nothing about this changes."',
    ' noedit.1.a:0 "Fine"',
    ' noedit_category:0 "Unedited Decisions"',
    ' noedit_decision:0 "An Unedited Decision"',
    ' noedit_decision_desc:0 "Nothing about this changes either."',
    ' noedit_spirit:0 "An Unedited Spirit"',
    ' noedit_spirit_desc:0 "Nor this."',
  ].join("\n") + "\n");
  return dir;
}

const walk = (d, out = []) => { let e = []; try { e = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return out; } for (const x of e) { const p = path.join(d, x.name); if (x.isDirectory()) walk(p, out); else out.push(p); } return out; };
const backups = () => walk(APP).filter((p) => /[\\/]backups[\\/]/i.test(p)).map((p) => path.basename(p)).sort();
const sha = (b) => crypto.createHash("sha1").update(b).digest("hex");
const state = (file) => { const b = fs.readFileSync(file); return { sha: sha(b), mtimeMs: fs.statSync(file).mtimeMs, bytes: b.length, crlf: b.includes(Buffer.from("\r\n")) }; };

function serve(app) {
  return new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve({ base: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((r) => { try { s.closeAllConnections(); } catch (_) {} s.close(r); }) }));
  });
}
// server.js compiled in memory with `pairs` applied, in the file's own line endings (its requires resolve from here).
function controlApp(pairs) {
  const file = path.join(__dirname, "server.js");
  const raw = fs.readFileSync(file, "utf8");
  const wasCrlf = raw.includes("\r\n");
  let out = wasCrlf ? raw.replace(/\r\n/g, "\n") : raw;
  for (const [from, to] of pairs) {
    if (out.split(from).length !== 2) return { error: "anchor not found exactly once: " + from.slice(0, 120) };
    out = out.replace(from, () => to);
  }
  const m = new Module(file, module);
  m.filename = file;
  m.paths = Module._nodeModulePaths(__dirname);
  try { m._compile(wasCrlf ? out.replace(/\n/g, "\r\n") : out, file); } catch (e) { return { error: String(e && e.message) }; }
  return { createApp: m.exports.createApp };
}
// The five writes as they were: unconditional.
const OLD_WRITES = [
  ["      if (eventTextOnDisk === null || matchExistingLineEndings(eventPath, fileContent) !== eventTextOnDisk) {", "      if (true) {"],
  ["      if (decisionTextOnDisk === null || matchExistingLineEndings(decisionPath, fileContent) !== decisionTextOnDisk) {", "      if (true) {"],
  ["  if (!fs.existsSync(abs) || matchExistingLineEndings(abs, finalRebuilt) !== existing) {", "  if (true) {"],
  // removeEventLocalizationLines' own guard (it now compares the text it built, #a-loc-remover-gave-a-translation-an-english-header)
  ["      if (cleaned === body) continue;\n", ""],
  ["    if (matchExistingLineEndings(absPath, `\\uFEFF${txt.replace(/^\\uFEFF/, \"\")}`) === onDisk) return;\n", ""],
];
const LOC = "localisation/english/noedit_l_english.yml";

// ── The pages ───────────────────────────────────────────────────────────────────────────────────────────────────────
const PAGES = {
  event: {
    html: "events.html", save: "/api/events/save", btn: "saveEventBtn",
    async open(page, id) {
      await page.waitForFunction(() => document.getElementById("eventsListSearch") && document.querySelector("#eventsList .category-container"), null, { timeout: 30000 });
      await page.fill("#eventsListSearch", id);
      await page.waitForFunction((v) => [...document.querySelectorAll(".event-item-card .event-card-id")].some((e) => e.textContent.trim() === v), id, { timeout: 15000 });
      await page.evaluate((v) => { const c = [...document.querySelectorAll(".event-item-card")].find((e) => (e.querySelector(".event-card-id") || {}).textContent.trim() === v); if (c) c.click(); }, id);
      await page.waitForFunction((v) => `${document.getElementById("eventNamespace").value}.${document.getElementById("eventId").value}` === v, id, { timeout: 15000 });
    },
    idle: () => document.getElementById("saveEventBtn").textContent.trim() === "Save Event" && !document.getElementById("saveEventBtn").disabled,
    // An edit the event file holds: a timeout.
    edit: (b) => Object.assign({}, b, { timeoutDays: 5 }),
  },
  decision: {
    html: "decisions.html", save: "/api/decisions/save", btn: "saveDecisionBtn",
    async open(page, id) {
      await page.waitForFunction(() => document.getElementById("decisionsListSearch") && document.querySelector(".decision-item, #decisionsList .category-container, #decisionsList"), null, { timeout: 30000 });
      await page.fill("#decisionsListSearch", id.toLowerCase());
      const pick = (v) => [...document.querySelectorAll(".decision-item")].find((x) => ((x.querySelector(".f") || x).textContent || "").trim() === v);
      await page.waitForFunction(`(${pick.toString()})(${JSON.stringify(id)})`, null, { timeout: 15000 });
      await page.evaluate(`(${pick.toString()})(${JSON.stringify(id)}).click()`);
      await page.waitForFunction((v) => document.getElementById("decisionId").value === v, id, { timeout: 15000 });
    },
    idle: () => !/Saving/.test(document.getElementById("saveDecisionBtn").textContent) && !document.getElementById("saveDecisionBtn").disabled,
    edit: (b) => Object.assign({}, b, { cost: 75 }),
  },
  spirit: {
    html: "ideas.html", save: "/api/ideas/upsert-definition", btn: "saveIdeaBtn",
    async open(page, id) {
      await page.waitForFunction(() => document.getElementById("ideasListSearch"), null, { timeout: 30000 });
      await page.fill("#ideasListSearch", id.toLowerCase());
      await page.waitForFunction((v) => [...document.querySelectorAll(".decision-item")].some((x) => x.textContent.trim() === v), id, { timeout: 15000 });
      await page.evaluate((v) => { const c = [...document.querySelectorAll(".decision-item")].find((x) => x.textContent.trim() === v); if (c) c.click(); }, id);
      await page.waitForFunction((v) => /^Loaded /.test(document.getElementById("aiStatus").textContent) && document.getElementById("ideaId").value === v, id, { timeout: 30000 });
    },
    idle: () => !/Saving/.test(document.getElementById("saveIdeaBtn").textContent) && !document.getElementById("saveIdeaBtn").disabled,
    edit: (b) => Object.assign({}, b, { removalCost: "25" }),
  },
};

// Open `kind`'s page on `base` with `mod` active, open the item, wait for the page to go quiet, press Save, and wait for the
// answer and the quiet after it. Returns the body the page sent and the answer.
async function saveOnce(browser, base, mod, kind) {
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
    // The sprite warmers run in the background for as long as they like; the page does not wait for them, nor does this.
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
  const settle = async (quietMs = 500, maxMs = 20000) => {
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
    await P.open(page, ITEMS[kind].id);
    await settle();
    const before = posts.length;
    await page.evaluate((id) => document.getElementById(id).click(), P.btn);
    const t0 = Date.now();
    const sent = () => posts.slice(before).find((p) => p.path === P.save && p.status !== null);
    while (!sent() && Date.now() - t0 < 60000) await page.waitForTimeout(100);
    await page.waitForFunction(P.idle, null, { timeout: 60000 }).catch(() => {});
    await settle();
    const s = sent();
    return { body: s ? JSON.parse(s.body) : null, status: s ? s.status : null, answer: s ? s.answer : null, posted: posts.slice(before).map((p) => p.path), errors };
  } finally {
    await ctx.close();
  }
}

// Two no-edit Saves of each item on `base`, then (with `edit`) the page's own body with one field changed, posted as the page posts it.
async function run(browser, base, label, { edit }) {
  const mod = mkMod(label);
  const out = {};
  const locFile = path.join(mod, ...LOC.split("/"));
  for (const kind of Object.keys(PAGES)) {
    const file = path.join(mod, ...ITEMS[kind].rel.split("/"));
    const s0 = state(file);
    const l0 = state(locFile);
    const first = await saveOnce(browser, base, mod, kind);
    const s1 = state(file);
    const b1 = backups();
    const second = await saveOnce(browser, base, mod, kind);
    const s2 = state(file);
    const b2 = backups();
    const o = { first, second, s0, s1, s2, l0, l2: state(locFile), newBackups: b2.filter((b) => !b1.includes(b)) };
    if (edit && second.body) {
      const b3 = backups();
      const r = await fetch(base + PAGES[kind].save, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(PAGES[kind].edit(second.body)) });
      o.edit = { status: r.status, answer: await r.json().catch(() => null), s3: state(file), newBackups: backups().filter((b) => !b3.includes(b)) };
    }
    out[kind] = o;
  }
  return out;
}

(async () => {
  let chromium = null;
  try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
  if (!chromium) {
    rec("playwright is here to drive the pages (SKIPPED otherwise — that is not a pass)", false);
    console.log(`\n${checks - fails.length}/${checks} checks passed`);
    process.exit(1);
  }
  const live = await serve(createApp());
  const ctl = controlApp(OLD_WRITES);
  if (ctl.error) rec("the back-out control compiles", false, ctl.error);
  const old = ctl.error ? null : await serve(ctl.createApp());
  const browser = await chromium.launch();
  try {
    console.log("\n[1] two no-edit Saves on each page, then an edit");
    const fixed = await run(browser, live.base, "fixed", { edit: true });
    for (const [kind, o] of Object.entries(fixed)) {
      const eol = o.s0.crlf ? "CRLF" : "LF";
      rec(`${kind} (${eol}): the page sent its Save twice and both answered ok`,
        o.first.status === 200 && o.second.status === 200 && !!(o.first.answer && o.first.answer.ok) && !!(o.second.answer && o.second.answer.ok),
        { first: [o.first.status, o.first.answer], second: [o.second.status, o.second.answer], errors: [...o.first.errors, ...o.second.errors] });
      rec(`${kind}: …with the same body both times (nothing was edited)`, JSON.stringify(o.first.body) === JSON.stringify(o.second.body),
        { first: o.first.body, second: o.second.body });
      rec(`${kind}: ⭐ the second no-edit Save leaves the file byte-identical, its modified time unmoved`,
        o.s2.sha === o.s1.sha && o.s2.mtimeMs === o.s1.mtimeMs, { s1: o.s1, s2: o.s2 });
      rec(`${kind}: ⭐ …and keeps no backup`, o.newBackups.length === 0, o.newBackups);
      rec(`${kind}: …and the file is still ${eol} only`, o.s2.crlf === o.s0.crlf);
      rec(`${kind}: ⭐ neither Save touched the mod's .yml that names it`, o.l2.sha === o.l0.sha && o.l2.mtimeMs === o.l0.mtimeMs, { l0: o.l0, l2: o.l2 });
      if (o.s1.sha !== o.s0.sha) console.log(`  (${kind}: the first Save normalised the author's layout, ${o.s0.bytes} -> ${o.s1.bytes} bytes, as designed)`);
      rec(`${kind}: CONTROL: the page's own body with one field changed is written`, !!o.edit && o.edit.status === 200 && o.edit.s3.sha !== o.s2.sha, o.edit);
      rec(`${kind}: CONTROL: …with a backup`, !!o.edit && o.edit.newBackups.length >= 1, o.edit && o.edit.newBackups);
    }

    console.log("\n[2] back-out: the writes as they were, unconditional");
    if (old) {
      const before = await run(browser, old.base, "backout", { edit: false });
      for (const [kind, o] of Object.entries(before)) {
        rec(`BACK-OUT ${kind}: the second no-edit Save rewrites the file and keeps a backup (the checks above bite)`,
          o.second.status === 200 && o.s2.sha === o.s1.sha && o.s2.mtimeMs !== o.s1.mtimeMs && o.newBackups.length >= 1,
          { s1: o.s1, s2: o.s2, newBackups: o.newBackups, second: [o.second.status, o.second.answer] });
        if (kind !== "decision") {
          rec(`BACK-OUT ${kind}: …and rewrites the .yml (the localisation checks bite)`, o.l2.mtimeMs !== o.l0.mtimeMs, { l0: o.l0, l2: o.l2 });
        }
      }
    }
  } catch (e) {
    rec("HARNESS", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    await browser.close().catch(() => {});
    await live.close();
    if (old) await old.close();
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp */ }
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exit(1); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
