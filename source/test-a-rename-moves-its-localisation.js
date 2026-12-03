// ⛔ #a-rename-moves-its-localisation — RENAMING AN EVENT, DECISION, SPIRIT OR CHARACTER MOVES ITS LOCALISATION, IN EVERY LANGUAGE.
//
// Each of those renames took the old id's keys out of every .yml in the mod (removeEventLocalizationLines,
// removeExactKeyLocalizationLines, the spirit delete's strip) and then wrote the new id's text in English only, into a new
// custom_*_l_english.yml. On copies of Millennium Dawn: renaming the decision BOT_hire_extra_security took its name and
// description out of all ten MD_focus_BOT files, and the new English file said `<new>_desc:0 ""` (the Decisions page has no
// description box, so the description was simply gone); renaming nepal.1 took nepal.1.t and .d out of all ten languages; the
// spirit NEP_National_Unity_Campaign went the same way. In game every other language then showed the raw key. The company
// rename already MOVES its keys (moveModLocKey, #mio-rename-rebuilds-the-company); these four now do the same, before the
// English write, so that write finds the moved line unchanged and writes nothing.
//
// A key something else still names is COPIED instead (the old line stays and the new one goes right below it): for an event,
// a key another event or the renamed block itself still points at (eventLocKeysStillReferenced); for a decision, a spirit or a
// character, every key while the old id is still defined in the mod.
//
// Pinned through the pages themselves (Playwright), on a fixture in two languages (English CRLF, French LF with no line break
// at its end): each .yml must come back as the test's own model of the move says, byte for byte — the key renamed where it
// stands, with its indent, version digit, text and comment; a copy right below the line it copies; the header, the BOM, every
// other line and every line ending as they were — and no new .yml anywhere in the mod.
//
// …and only once the item itself is written. The spirit rename moved its keys BEFORE writing the spirit, so a rename the
// save then refused (a stray `{` typed into a box: "Refusing to save: the spirit script is not brace-balanced") left every
// language's lines under an id nothing defines, and kept a backup of each file. The events, decisions and characters renames
// already moved theirs after their own write; the spirit's now does too, between its write and its English text. Pinned by
// [6]: that refused rename leaves every file of the mod byte-identical and takes no backup; [7] and [8] hold the event and
// decision renames to the same rule.
// Binds port 0, so it claims none. Every folder Nova writes to is this test's own mkdtemp sandbox.
// Run: node run-tests.js a-rename-moves-its-localisation
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-rename-moves-loc-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game");
for (const d of [APP, MODS, GAME, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "workshop")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"), HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const { createApp } = require("./server.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label);
};
const BOM = "﻿";
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, "utf8"); };
const read = (file) => fs.readFileSync(file, "utf8");
const lf = (lines) => lines.join("\n") + "\n";
const crlf = (lines) => lines.join("\r\n") + "\r\n";
const walk = (d, out = []) => { let e = []; try { e = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return out; } for (const x of e) { const p = path.join(d, x.name); if (x.isDirectory()) walk(p, out); else out.push(p); } return out; };
const ymls = (mod) => walk(path.join(mod, "localisation")).filter((p) => /\.yml$/i.test(p)).map((p) => path.relative(mod, p).replace(/\\/g, "/")).sort();
// Every backup Nova has kept in this sandbox's app-data folder (safeModWrite files one before each write it makes).
const backups = () => walk(APP).filter((p) => /[\\/]backups[\\/]/i.test(p)).map((p) => path.relative(APP, p).replace(/\\/g, "/")).sort();

// ── The test's own model of a rename, written apart from Nova's: each line keyed exactly `from` gets `to` in place of its key
// (a move), or keeps its line with a copy keyed `to` right below it (a copy). Every other byte stays.
function renamed(text, moves) {
  const eol = text.indexOf("\r\n") !== -1 ? "\r\n" : "\n";
  const out = [];
  for (const line of text.split(/(?<=\n)/)) {
    const bom = line.startsWith(BOM) ? BOM : "";
    const body = line.slice(bom.length);
    const m = /^([ \t]*)([^\s:#"]+)(:[\s\S]*)$/.exec(body);
    const mv = m && moves.find((x) => x.from === m[2]);
    if (!mv) { out.push(line); continue; }
    const moved = `${bom}${m[1]}${mv.to}${m[3]}`;
    if (!mv.copy) { out.push(moved); continue; }
    if (/\n$/.test(line)) { out.push(line); out.push(`${m[1]}${mv.to}${m[3]}`); }
    else { out.push(line + eol); out.push(`${m[1]}${mv.to}${m[3]}`); }
  }
  return out.join("");
}
const loneCr = (t) => (t.match(/\r(?!\n)/g) || []).length;
const lfOnly = (t) => (t.match(/(^|[^\r])\n/g) || []).length;

// ── The fixture: one mod per page, so each rename is judged on files nothing else touched ──────────────────────────────────
const DESC = (name) => `version="1.0"\nname="${name}"\nsupported_version="1.*"\n`;
function mkMod(folder, files) {
  const dir = path.join(MODS, folder);
  put(path.join(dir, "descriptor.mod"), DESC(folder));
  put(path.join(MODS, folder + ".mod"), DESC(folder) + `path="${dir.replace(/\\/g, "/")}"\n`);
  for (const [rel, text] of Object.entries(files)) put(path.join(dir, ...rel.split("/")), text);
  return dir;
}
// Events: mvev.2 shows mvev.1's description, and mvev.1's first option logs its own key, so of the four keys the rename
// moves .t and .b, and copies .d (another event names it) and .a (the renamed block's own log line still names it).
const EVENT_FILES = {
  "events/mv_events.txt": lf([
    "add_namespace = mvev",
    "",
    "country_event = {",
    "\tid = mvev.1",
    "\ttitle = mvev.1.t",
    "\tdesc = mvev.1.d",
    "\tis_triggered_only = yes",
    "\toption = {",
    "\t\tname = mvev.1.a",
    "\t\tlog = \"[GetDateText]: [Root.GetName]: event mvev.1.a executed\"",
    "\t\tadd_political_power = 10",
    "\t}",
    "\toption = {",
    "\t\tname = mvev.1.b",
    "\t\tadd_political_power = 20",
    "\t}",
    "}",
    "",
    "country_event = {",
    "\tid = mvev.2",
    "\ttitle = mvev.2.t",
    "\tdesc = mvev.1.d",
    "\tis_triggered_only = yes",
    "\toption = {",
    "\t\tname = mvev.2.a",
    "\t}",
    "}",
  ]),
  "localisation/english/mv_events_l_english.yml": BOM + crlf([
    "l_english:",
    " # The mvev events",
    " mvev.1.t:0 \"First\"",
    " mvev.1.d:1 \"It happens.\" # mvev.2 shows it too",
    " mvev.1.a: \"Fine\"",
    "\tmvev.1.b:0 \"No\"",
    "",
    " mvev.2.t:0 \"Second\"",
    " mvev.2.a:0 \"Ok\"",
  ]),
  "localisation/french/mv_events_l_french.yml": BOM + [
    "l_french:",
    " mvev.2.t:0 \"Deuxième\"",
    " mvev.1.t:0 \"Premier\"",
    " mvev.1.d:0 \"Ça arrive.\"",
    " mvev.1.b:0 \"Non\"",
    " mvev.2.a:0 \"D'accord\"",
    " mvev.1.a:0 \"Bien\"",
  ].join("\n"),
};
const EVENT_MOVES = [
  { from: "mvev.1.t", to: "mvev.40.t" },
  { from: "mvev.1.d", to: "mvev.40.d", copy: true },
  { from: "mvev.1.a", to: "mvev.40.a", copy: true },
  { from: "mvev.1.b", to: "mvev.40.b" },
];
const DECISION_FILES = (dupe) => Object.assign({
  "common/decisions/mv_decisions.txt": lf([
    "mv_cat = {",
    "\tmv_dec_one = {",
    "\t\tcost = 50",
    "\t\tcomplete_effect = {",
    "\t\t\tadd_political_power = 1",
    "\t\t}",
    "\t}",
    "}",
  ]),
  "common/decisions/categories/mv_categories.txt": lf(["mv_cat = {", "}", "mv_cat_two = {", "}"]),
  "localisation/english/mv_decisions_l_english.yml": BOM + crlf([
    "l_english:",
    " mv_cat:0 \"MV\"",
    " mv_dec_one:0 \"Hire Security\" # the title",
    " mv_dec_one_desc:0 \"Stand up a permanent detail.\"",
  ]),
  "localisation/french/mv_decisions_l_french.yml": BOM + lf([
    "l_french:",
    " mv_dec_one_desc:0 \"Mettre en place une garde.\"",
    " mv_cat:0 \"MV\"",
    "",
    " mv_dec_one:2 \"Embaucher la sécurité\"",
  ]),
}, dupe ? {
  // The same id in a second category: renaming the first leaves it defined, so its keys are copied, not moved.
  "common/decisions/mv_other_decisions.txt": lf([
    "mv_cat_two = {",
    "\tmv_dec_one = {",
    "\t\tcost = 25",
    "\t\tcomplete_effect = {",
    "\t\t\tadd_political_power = 2",
    "\t\t}",
    "\t}",
    "}",
  ]),
} : {});
const DECISION_MOVES = (copy) => [
  { from: "mv_dec_one", to: "mv_dec_renamed", copy },
  { from: "mv_dec_one_desc", to: "mv_dec_renamed_desc", copy },
];
const SPIRIT_FILES = {
  "common/ideas/mv_ideas.txt": lf([
    "ideas = {",
    "\tcountry = {",
    "\t\tMV_unity = {",
    "\t\t\tpicture = generic_morale_bonus",
    "\t\t\tmodifier = {",
    "\t\t\t\tstability_factor = 0.05",
    "\t\t\t}",
    "\t\t}",
    "\t}",
    "}",
  ]),
  "localisation/english/mv_ideas_l_english.yml": BOM + crlf([
    "l_english:",
    " MV_unity:0 \"National Unity\"",
    " MV_unity_desc:0 \"We stand together.\"",
  ]),
  "localisation/french/mv_ideas_l_french.yml": BOM + lf([
    "l_french:",
    " MV_unity_desc:0 \"Nous sommes unis.\"",
    " MV_unity:0 \"Unité nationale\"",
  ]),
};
const SPIRIT_MOVES = [
  { from: "MV_unity", to: "MV_unity_drive" },
  { from: "MV_unity_desc", to: "MV_unity_drive_desc" },
];
const CHARACTER_FILES = {
  "common/characters/MVC.txt": lf([
    "characters = {",
    "\tMVC_john = {",
    "\t\tname = MVC_john",
    "\t\tcorps_commander = {",
    "\t\t\tskill = 3",
    "\t\t\tattack_skill = 3",
    "\t\t\tdefense_skill = 3",
    "\t\t\tplanning_skill = 2",
    "\t\t\tlogistics_skill = 2",
    "\t\t}",
    "\t}",
    "}",
  ]),
  "localisation/english/mv_characters_l_english.yml": BOM + crlf([
    "l_english:",
    " MVC_john:0 \"John Example\"",
  ]),
  "localisation/french/mv_characters_l_french.yml": BOM + lf([
    "l_french:",
    " MVC_john:0 \"Jean Exemple\"",
  ]),
};
const CHARACTER_MOVES = [{ from: "MVC_john", to: "MVC_johnny" }];

function serve(app) {
  return new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve({ base: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((r) => { try { s.closeAllConnections(); } catch (_) {} s.close(r); }) }));
  });
}

// ── One page, one rename, as the modder does it: open the page on the mod, find the item, click it, type the new id, Save ──
const PAGES = {
  events: { html: "events.html", search: "#eventsListSearch", card: ".event-item-card", cardId: ".event-card-id", save: "#saveEventBtn", post: "/api/events/save",
    loaded: (v) => `${document.getElementById("eventNamespace").value}.${document.getElementById("eventId").value}` === v },
  decisions: { html: "decisions.html", search: "#decisionsListSearch", card: ".decision-item", cardId: ".f", input: "#decisionId", save: "#saveDecisionBtn", post: "/api/decisions/save",
    loaded: (v) => document.getElementById("decisionId").value === v },
  ideas: { html: "ideas.html", search: "#ideasListSearch", card: ".decision-item", cardId: null, input: "#ideaId", save: "#saveIdeaBtn", post: "/api/ideas/upsert-definition",
    loaded: (v) => document.getElementById("ideaId").value === v },
  characters: { html: "characters.html", search: "#charsListSearch", card: ".ch-card", cardId: ".f", input: "#chToken", save: "#saveCharBtn", post: "/api/characters/save",
    loaded: (v) => document.getElementById("chToken").value === v },
};
// `prep(page)`, when given, runs after the new id is typed and before Save: what else the modder typed into the form.
async function pageRename(browser, base, mod, kind, fromId, typeId, prep) {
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
    await page.fill(P.search, fromId);
    await page.dispatchEvent(P.search, "input");
    await settle();
    // A card whose id reads `fromId`; folders open on a click of their title when the search did not open them.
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
    let clicked = await page.evaluate(clickCard, [P.card, P.cardId, fromId]);
    if (clicked !== true) {
      await page.waitForTimeout(1500);
      clicked = await page.evaluate(clickCard, [P.card, P.cardId, fromId]);
    }
    if (clicked !== true) return { status: null, answer: null, errors, note: `no card for ${fromId}: ${JSON.stringify(clicked).slice(0, 300)}` };
    await page.waitForFunction(P.loaded, fromId, { timeout: 20000 });
    await settle();
    if (kind === "events") await page.fill("#eventId", typeId);
    else await page.fill(P.input, typeId);
    await page.dispatchEvent(kind === "events" ? "#eventId" : P.input, "input");
    await settle(300);
    if (prep) { await prep(page); await settle(300); }
    const before = posts.length;
    await page.evaluate((s) => document.querySelector(s).click(), P.save);
    const t0 = Date.now();
    const sent = () => posts.slice(before).find((p) => p.path === P.post && p.status !== null);
    while (!sent() && Date.now() - t0 < 60000) await page.waitForTimeout(100);
    await settle();
    const s = sent();
    let body = null; try { body = s ? JSON.parse(s.body) : null; } catch (_) { body = null; }
    return { status: s ? s.status : null, answer: s ? s.answer : null, body, errors };
  } finally {
    await ctx.close();
  }
}

// Every .yml of the mod judged against the model: `expect` maps a file to the moves it should see; every other .yml stays
// byte-identical, and no .yml appears or goes.
function judgeLoc(label, mod, before, movesByFile) {
  const after = ymls(mod);
  rec(`${label}: no localisation file was added or removed`, JSON.stringify(after) === JSON.stringify(Object.keys(before).sort()), { before: Object.keys(before), after });
  for (const [rel, text] of Object.entries(before)) {
    const abs = path.join(mod, ...rel.split("/"));
    if (!fs.existsSync(abs)) continue;
    const got = read(abs);
    const want = movesByFile[rel] ? renamed(text, movesByFile[rel]) : text;
    rec(`${label}: ${rel} is ${movesByFile[rel] ? "the original with only the keys moved or copied" : "unchanged"}`, got === want,
      { want: want.slice(0, 500), got: got.slice(0, 500) });
    const crlfFile = text.indexOf("\r\n") !== -1;
    if (crlfFile) rec(`${label}: …${path.basename(rel)} keeps CRLF on every line`, loneCr(got) === 0 && lfOnly(got) === 0, { loneCr: loneCr(got), lfOnly: lfOnly(got) });
  }
}
const snapshotLoc = (mod) => Object.fromEntries(ymls(mod).map((rel) => [rel, read(path.join(mod, ...rel.split("/")))]));

(async () => {
  const live = await serve(createApp());
  const base = live.base;
  let browser = null;
  try {
    let chromium = null;
    try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
    if (!chromium) { rec("playwright is here to drive the pages (NOT RUN otherwise — that is not a pass)", false); return; }
    browser = await chromium.launch();

    console.log("\n[0] the test's own model");
    {
      const t = " a:0 \"x\" # c\r\n b:1 \"y\"\r\n";
      rec("a move renames the key in place, a copy adds the line right below", renamed(t, [{ from: "a", to: "A" }, { from: "b", to: "B", copy: true }]) === " A:0 \"x\" # c\r\n b:1 \"y\"\r\n B:1 \"y\"\r\n");
      rec("…and a copy of a last line with no line break gets the file's own before it", renamed(" a:0 \"x\"\n b:0 \"y\"", [{ from: "b", to: "B", copy: true }]) === " a:0 \"x\"\n b:0 \"y\"\n B:0 \"y\"");
    }

    console.log("\n[1] Events: rename mvev.1 to mvev.40");
    {
      const mod = mkMod("mv-events", EVENT_FILES);
      const before = snapshotLoc(mod);
      const r = await pageRename(browser, base, mod, "events", "mvev.1", "40");
      rec("the page saved the rename and the save answered ok", r.status === 200 && !!(r.answer && r.answer.ok) && r.answer.renamedFrom === "mvev.1", { status: r.status, answer: r.answer, note: r.note, errors: r.errors });
      rec("…it was sent as the rename of mvev.1", !!(r.body && r.body.previousEventId === "mvev.1" && r.body.id === "40"), r.body && { previousEventId: r.body.previousEventId, id: r.body.id });
      const ev = read(path.join(mod, "events", "mv_events.txt"));
      rec("…the event file defines mvev.40 and mvev.2 and no mvev.1", /\bid = mvev\.40\b/.test(ev) && /\bid = mvev\.2\b/.test(ev) && !/\bid = mvev\.1\b/.test(ev), ev);
      rec("…and the renamed event names its own keys: mvev.40.t, .d, .a and .b", ["t", "d", "a", "b"].every((s) => new RegExp(`\\bmvev\\.40\\.${s}\\b`).test(ev)), ev);
      judgeLoc("events", mod, before, {
        "localisation/english/mv_events_l_english.yml": EVENT_MOVES,
        "localisation/french/mv_events_l_french.yml": EVENT_MOVES,
      });
    }

    console.log("\n[2] Decisions: rename mv_dec_one to mv_dec_renamed");
    {
      const mod = mkMod("mv-decisions", DECISION_FILES(false));
      const before = snapshotLoc(mod);
      const r = await pageRename(browser, base, mod, "decisions", "mv_dec_one", "mv_dec_renamed");
      rec("the page saved the rename and the save answered ok", r.status === 200 && !!(r.answer && r.answer.ok) && !!r.answer.renamedFrom, { status: r.status, answer: r.answer, note: r.note, errors: r.errors });
      rec("…it was sent as the rename of mv_dec_one", !!(r.body && r.body.previousId === "mv_dec_one" && r.body.id === "mv_dec_renamed"), r.body && { previousId: r.body.previousId, id: r.body.id });
      const dec = read(path.join(mod, "common", "decisions", "mv_decisions.txt"));
      rec("…the decision file defines mv_dec_renamed and not mv_dec_one", /\bmv_dec_renamed\s*=\s*\{/.test(dec) && !/\bmv_dec_one\s*=\s*\{/.test(dec), dec);
      judgeLoc("decisions", mod, before, {
        "localisation/english/mv_decisions_l_english.yml": DECISION_MOVES(false),
        "localisation/french/mv_decisions_l_french.yml": DECISION_MOVES(false),
      });
    }

    console.log("\n[3] Decisions: rename the mv_dec_one of one category while another category still defines it");
    {
      const mod = mkMod("mv-decisions-dupe", DECISION_FILES(true));
      const before = snapshotLoc(mod);
      const r = await pageRename(browser, base, mod, "decisions", "mv_dec_one", "mv_dec_renamed");
      rec("the page saved the rename and the save answered ok", r.status === 200 && !!(r.answer && r.answer.ok), { status: r.status, answer: r.answer, note: r.note, errors: r.errors });
      const both = read(path.join(mod, "common", "decisions", "mv_decisions.txt")) + read(path.join(mod, "common", "decisions", "mv_other_decisions.txt"));
      const n = (id) => (both.match(new RegExp(`\\b${id}\\s*=\\s*\\{`, "g")) || []).length;
      rec("…one category now defines mv_dec_renamed and the other still defines mv_dec_one", n("mv_dec_one") === 1 && n("mv_dec_renamed") === 1, both);
      judgeLoc("decisions (old id still defined)", mod, before, {
        "localisation/english/mv_decisions_l_english.yml": DECISION_MOVES(true),
        "localisation/french/mv_decisions_l_french.yml": DECISION_MOVES(true),
      });
    }

    console.log("\n[4] Spirits: rename MV_unity to MV_unity_drive");
    {
      const mod = mkMod("mv-spirits", SPIRIT_FILES);
      const before = snapshotLoc(mod);
      const r = await pageRename(browser, base, mod, "ideas", "MV_unity", "MV_unity_drive");
      rec("the page saved the rename and the save answered ok", r.status === 200 && !!(r.answer && r.answer.ok), { status: r.status, answer: r.answer, note: r.note, errors: r.errors });
      rec("…it was sent as the rename of MV_unity", !!(r.body && r.body.previousIdeaId === "MV_unity" && r.body.ideaId === "MV_unity_drive"), r.body && { previousIdeaId: r.body.previousIdeaId, ideaId: r.body.ideaId });
      const ideas = read(path.join(mod, "common", "ideas", "mv_ideas.txt"));
      rec("…the ideas file defines MV_unity_drive and not MV_unity", /\bMV_unity_drive\s*=\s*\{/.test(ideas) && !/\bMV_unity\s*=\s*\{/.test(ideas), ideas);
      judgeLoc("spirits", mod, before, {
        "localisation/english/mv_ideas_l_english.yml": SPIRIT_MOVES,
        "localisation/french/mv_ideas_l_french.yml": SPIRIT_MOVES,
      });
    }

    console.log("\n[5] Characters: rename MVC_john to MVC_johnny");
    {
      const mod = mkMod("mv-characters", CHARACTER_FILES);
      const before = snapshotLoc(mod);
      const r = await pageRename(browser, base, mod, "characters", "MVC_john", "MVC_johnny");
      rec("the page saved the rename and the save answered ok", r.status === 200 && !!(r.answer && r.answer.ok), { status: r.status, answer: r.answer, note: r.note, errors: r.errors });
      rec("…it was sent as the rename of MVC_john", !!(r.body && r.body.previousToken === "MVC_john" && r.body.token === "MVC_johnny"), r.body && { previousToken: r.body.previousToken, token: r.body.token });
      const ch = read(path.join(mod, "common", "characters", "MVC.txt"));
      rec("…the character file defines MVC_johnny, named by its own key, and not MVC_john", /\bMVC_johnny\s*=\s*\{/.test(ch) && /\bname = MVC_johnny\b/.test(ch) && !/\bMVC_john\s*=\s*\{/.test(ch), ch);
      judgeLoc("characters", mod, before, {
        "localisation/english/mv_characters_l_english.yml": CHARACTER_MOVES,
        "localisation/french/mv_characters_l_french.yml": CHARACTER_MOVES,
      });
    }

    // A save the server REFUSES must leave the mod as it was. The spirit rename moved its keys before writing the spirit, so a
    // rename the brace guard then refused (one stray `{` typed into a box) answered "Save failed" and still left every
    // language's lines under the new id, which nothing defines: on a copy of Millennium Dawn's NEP_National_Unity_Campaign all
    // ten MD_nepal_events files were rewritten, the spirit showed raw keys everywhere, and a backup was kept of each file. The
    // event and decision renames move theirs after their own write and are held to the same rule ([7], [8]); the Characters
    // page has no box whose stray brace the save refuses.
    const refusedRename = async (n, label, folder, files, kind, fromId, typeId, box, sentAsRename) => {
      console.log(`\n[${n}] ${label}: a rename the save refuses (a stray \`{\` typed into ${box}) moves nothing`);
      const mod = mkMod(folder, files);
      const tree = (d) => Object.fromEntries(walk(d).map((p) => [path.relative(d, p).replace(/\\/g, "/"), fs.readFileSync(p).toString("base64")]));
      const before = tree(mod);
      const backups0 = backups();
      const r = await pageRename(browser, base, mod, kind, fromId, typeId, async (page) => {
        // A box inside a closed section (the Events page's "⚙ Advanced") is opened as the modder opens it: a click on its summary.
        await page.evaluate((s) => {
          for (let el = document.querySelector(s); el; el = el.parentElement) {
            if (el.tagName === "DETAILS" && !el.open) { const sum = el.querySelector(":scope > summary"); if (sum) sum.click(); }
          }
        }, box);
        const cur = await page.evaluate((s) => document.querySelector(s).value, box);
        await page.fill(box, `${cur}\nif = { limit = { always = yes }`);
        await page.dispatchEvent(box, "input");
      });
      rec(`${label}: the save refused it as not brace-balanced (400)`, r.status === 400 && !!r.answer && r.answer.ok !== true && /brace-balanced/i.test(String(r.answer.error)),
        { status: r.status, answer: r.answer, note: r.note, errors: r.errors });
      rec(`${label}: …it was sent as the rename of ${fromId}, with the stray brace in it`, !!r.body && sentAsRename(r.body) && JSON.stringify(r.body).includes("always = yes }"),
        r.body && JSON.stringify(r.body).slice(0, 600));
      const after = tree(mod);
      rec(`${label}: …no file of the mod was added or removed`, JSON.stringify(Object.keys(after).sort()) === JSON.stringify(Object.keys(before).sort()), { before: Object.keys(before), after: Object.keys(after) });
      for (const rel of Object.keys(before).sort()) {
        rec(`${label}: …${rel} is byte-identical`, after[rel] === before[rel],
          after[rel] === undefined ? "gone" : Buffer.from(after[rel], "base64").toString("utf8").slice(0, 400));
      }
      const fresh = backups().filter((b) => !backups0.includes(b));
      rec(`${label}: …and no backup was taken`, fresh.length === 0, fresh);
    };
    await refusedRename(6, "spirits (refused)", "mv-spirits-refused", SPIRIT_FILES, "ideas", "MV_unity", "MV_unity_drive", "#ideaModifiers",
      (b) => b.previousIdeaId === "MV_unity" && b.ideaId === "MV_unity_drive");
    await refusedRename(7, "events (refused)", "mv-events-refused", EVENT_FILES, "events", "mvev.1", "40", "#eventImmediate",
      (b) => b.previousEventId === "mvev.1" && b.id === "40");
    await refusedRename(8, "decisions (refused)", "mv-decisions-refused", DECISION_FILES(false), "decisions", "mv_dec_one", "mv_dec_renamed", "#decisionEffect",
      (b) => b.previousId === "mv_dec_one" && b.id === "mv_dec_renamed");
  } catch (e) {
    rec("HARNESS", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    await live.close();
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp */ }
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  const MIN = 62;
  if (checks < MIN) { console.log(`only ${checks} checks ran — expected at least ${MIN}`); process.exit(1); }
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exit(1); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
