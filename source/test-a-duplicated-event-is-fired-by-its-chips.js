// ⛔ #a-duplicated-event-is-fired-by-its-chips / #a-duplicated-conditional-event-keeps-its-text — A COPY IS SAVED WITH THE
// COUNTRIES AND THE TEXT THE PAGE SHOWS FOR IT.
//
// A Save now sends only the owners that changed (#a-history-event-firing-is-the-authors, #a-spirit-save-grants-only-what-
// changed), and it diffed them against the owners read for the item that was OPEN. ⧉ Duplicate on the Events page keeps the
// chips, and the page said "Saving will fire this event for 1 country"; but against the original's owners there was nothing
// to add, so no country fired the copy, and reopening it said "No countries yet". ✨ AI generate keeps the chips the same way
// on the Events, Spirits and Decisions pages. Every chip used to be sent on every Save, so these were wired; they are again.
// And an event whose title or description is conditional now opens with that box empty (#a-conditional-title-box-stays-
// empty): its Duplicate was saved with `title = <copy>.t` and no localisation, so the game showed the key, while the page said
// it had generated the localisation. The copy now gets the text the preview showed, the branch HOI4 falls back to.
//
// Pinned through the real pages (public/events.js, ideas.js, decisions.js and owner-bridge.js in headless Chromium), so every
// request is the page's own:
//   1. Events: Duplicate an event a country fires, Save: the copy is posted for that country at the same date, the country's
//      history gains one line for it and keeps the original's, and the copy reopens with the country's chip;
//   2. Events: Duplicate an event whose title and description are conditional: the boxes hold the text the preview showed,
//      and Save writes it as the copy's localisation;
//   3. Events, Spirits, Decisions: AI generate over an item a country has, Save: the new id is posted for that country;
//   4. CONTROL: a rename, and a Save with no edit, still post nothing on each page (the diff stays);
//   5. BACK-OUT: the pages served with the fix taken out (public/events.js and owner-bridge.js patched in memory) post nothing
//      for the copy or the generated item, and leave the conditional copy's boxes empty (the checks above bite).
// Every folder is this test's own mkdtemp sandbox (a stand-in game, the app data, the mods root), and every request goes to
// this test's own server, on a port the system picks. Without playwright the pages cannot run, and the test fails rather than
// pass on nothing.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

// Every folder Nova reads or writes is this test's own, set BEFORE server.js loads, which reads them as it loads.
const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-dup-chips-"));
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
  const said = ok || detail === undefined ? "" : (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900);
  console.log((ok ? "  ok   " : "  FAIL ") + label + (said ? "   " + said : ""));
  // The runner shows a failing file's last lines only, so the summary carries the detail too.
  if (!ok) fails.push(label + (said ? "   -> " + said.slice(0, 400) : ""));
};
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, "utf8"); };
const fwd = (p) => p.replace(/\\/g, "/");
const crlf = (lines) => lines.join("\r\n") + "\r\n";
const lf = (lines) => lines.join("\n") + "\n";

// ── The fixture: Alpha fires dupev.1 three days in, has DUP_spirit in its first add_ideas and starts with DUP_decision
// active (its history CRLF, as a checked-out file is); dupev.5 has a conditional title and description.
const HIST = "history/countries/AAA - Alpha.txt";
function mkMod(folder) {
  const dir = path.join(MODS, folder);
  const desc = `version="1.0"\nname="Duplicate ${folder}"\nsupported_version="1.*"\n`;
  put(path.join(dir, "descriptor.mod"), desc);
  put(path.join(MODS, folder + ".mod"), desc + `path="${fwd(dir)}"\n`);
  put(path.join(dir, "events/dupev.txt"), lf([
    "add_namespace = dupev",
    "",
    "country_event = {",
    "\tid = dupev.1",
    "\ttitle = dupev.1.t",
    "\tdesc = dupev.1.d",
    "\tis_triggered_only = yes",
    "\toption = {",
    "\t\tname = dupev.1.a",
    "\t}",
    "}",
    "",
    "news_event = {",
    "\tid = dupev.5",
    "\ttitle = {",
    "\t\ttext = dupev.5.t",
    "\t\ttrigger = { has_global_flag = dupev_flag }",
    "\t}",
    "\ttitle = {",
    "\t\ttext = dupev.5.t.2",
    "\t}",
    "\tdesc = {",
    "\t\ttext = dupev.5.desc",
    "\t\ttrigger = { has_global_flag = dupev_flag }",
    "\t}",
    "\tdesc = {",
    "\t\ttext = dupev.5.desc.2",
    "\t}",
    "\tis_triggered_only = yes",
    "\toption = {",
    "\t\tname = dupev.5.a",
    "\t}",
    "}",
  ]));
  put(path.join(dir, HIST), crlf([
    "capital = 1",
    "add_ideas = { DUP_spirit }",
    "country_event = { id = dupev.1 days = 3 }",
    "activate_decision = DUP_decision",
  ]));
  put(path.join(dir, "common/ideas/dup_ideas.txt"), crlf([
    "ideas = {", "\tcountry = {", "\t\tDUP_spirit = {", "\t\t\tmodifier = {", "\t\t\t\tstability_factor = 0.01", "\t\t\t}", "\t\t}", "\t}", "}",
  ]));
  put(path.join(dir, "common/decisions/categories/dup_categories.txt"), crlf(["DUP_category = {", "\ticon = generic_decision", "}"]));
  put(path.join(dir, "common/decisions/dup_decisions.txt"), crlf([
    "DUP_category = {", "\tDUP_decision = {", "\t\ticon = generic_decision", "\t\tcost = 10",
    "\t\tcomplete_effect = {", "\t\t\tadd_political_power = 1", "\t\t}", "\t}", "}",
  ]));
  put(path.join(dir, "localisation/english/dup_l_english.yml"), "﻿l_english:\n" + [
    ' dupev.1.t:0 "A Fired Event"', ' dupev.1.d:0 "Alpha fires this."', ' dupev.1.a:0 "Fine"',
    ' dupev.5.t:0 "The Continuation War"', ' dupev.5.t.2:0 "The Winter War Again"',
    ' dupev.5.desc:0 "What the first branch says."', ' dupev.5.desc.2:0 "What the second branch says."', ' dupev.5.a:0 "First"',
    ' DUP_spirit:0 "A Spirit"', ' DUP_category:0 "Duplicate Decisions"', ' DUP_decision:0 "A Decision"',
  ].join("\n") + "\n");
  return dir;
}
const hist = (mod) => fs.readFileSync(path.join(mod, ...HIST.split("/")), "utf8");
// Every localisation line the mod holds, from every .yml (the save picks the file a new event's keys go to).
function locLines(mod) {
  const out = [];
  const walk = (d) => { let e = []; try { e = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; } for (const x of e) { const p = path.join(d, x.name); if (x.isDirectory()) walk(p); else if (/\.yml$/i.test(x.name)) out.push(...fs.readFileSync(p, "utf8").split(/\r?\n/)); } };
  walk(path.join(mod, "localisation"));
  return out;
}
const locOf = (mod, key) => { const l = locLines(mod).find((x) => x.trim().startsWith(key + ":")); return l ? (/"(.*)"\s*$/.exec(l) || [])[1] : undefined; };

// What each page's AI generator answers, as /api/ai/logic sends it back (the parser reads `script`).
const AI = {
  "events.html": { namespace: "dupev", id: "40", type: "country_event", title: "A Generated Event", description: "Generated text.",
    picture: "GFX_report_event_001", triggeredOnly: "yes", options: [{ name: "dupev.40.a", title: "OK", script: "" }] },
  "ideas.html": { id: "DUP_generated", name: "A Generated Spirit", description: "", allowed: "always = yes", modifiers: "stability_factor = 0.02" },
  "decisions.html": { category: "DUP_category", id: "DUP_generated_decision", name: "A Generated Decision", cost: "50", days: "365",
    fireOnce: "yes", available: "", modifier: "", effect: "add_political_power = 1" },
};

// ── The pages, and the fix taken out of them for the back-out ───────────────────────────────────────────────────────
const EVENTS_SRC = fs.readFileSync(path.join(__dirname, "public", "events.js"), "utf8");
const BRIDGE_SRC = fs.readFileSync(path.join(__dirname, "public", "owner-bridge.js"), "utf8");
const EV_BASELINE = "if (loadedOwnersFor !== fullId && !(renamedFrom && loadedOwnersFor === renamedFrom)) {";
const EV_FILL = "if (box && !box.value.trim() && cond && cond.text) box.value = unescapeLocForEdit(cond.text);";
const BR_BASELINE = "if (loadedFor !== itemId && !(renamedFrom && loadedFor === renamedFrom)) loaded = new Set();";
function patch(src, pairs) {
  let out = src;
  for (const [from, to] of pairs) {
    if (out.split(from).length !== 2) return null;
    out = out.replace(from, () => to);
  }
  return out;
}
const OLD_EVENTS = patch(EVENTS_SRC, [[EV_BASELINE, "if (false) {"], [EV_FILL, 'if (false) box.value = "";']]);
const OLD_BRIDGE = patch(BRIDGE_SRC, [[BR_BASELINE, "if (false) loaded = new Set();"]]);
const BACKOUT = { "events.js": OLD_EVENTS, "owner-bridge.js": OLD_BRIDGE };

function serve(app) {
  return new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve({ base: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((r) => { try { s.closeAllConnections(); } catch (_) {} s.close(r); }) }));
  });
}

// One page, with `mod` active, every POST recorded, every message the page gives recorded instead of drawn, the AI answer
// above, and (for the back-out) page scripts swapped for the patched ones.
async function session(browser, base, mod, html, swap) {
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
    window.__said = [];
    window.nbAlert = (msg) => { window.__said.push(String(msg)); };
  }, mod);
  await ctx.route("**/api/update-check**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":false}' }));
  await ctx.route("**/api/ai/logic", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ script: JSON.stringify(AI[html]) }) }));
  for (const [file, body] of Object.entries(swap || {})) {
    await ctx.route(new RegExp("/" + file.replace(/\./g, "\\.") + "(\\?|$)"), (r) => r.fulfill({ status: 200, contentType: "application/javascript; charset=utf-8", body }));
  }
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
  await page.goto(`${base}/${html}`, { waitUntil: "load" });
  await settle();
  const S = { page, posts, errors, settle, close: () => ctx.close() };
  // Press a button, wait for `savePath` to be answered and the page to go quiet; the POSTs it made, bodies parsed.
  S.press = async (btnId, savePath, idle) => {
    const before = posts.length;
    await page.evaluate((id) => document.getElementById(id).click(), btnId);
    const t0 = Date.now();
    while (!posts.slice(before).some((p) => p.path === savePath && p.status !== null) && Date.now() - t0 < 60000) await page.waitForTimeout(100);
    await page.waitForFunction(idle, null, { timeout: 60000 }).catch(() => {});
    await settle();
    return posts.slice(before).map((p) => ({ path: p.path, status: p.status, answer: p.answer, body: (() => { try { return JSON.parse(p.body); } catch (_) { return null; } })() }));
  };
  S.said = () => page.evaluate(() => window.__said.slice());
  S.val = (id) => page.evaluate((x) => (document.getElementById(x) || {}).value, id);
  S.setVal = (id, v) => page.evaluate(([x, w]) => { const el = document.getElementById(x); el.value = w; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]);
  S.text = (sel) => page.evaluate((s) => { const el = document.querySelector(s); return el ? el.textContent : ""; }, sel);
  S.generate = async (promptId, btnId) => {
    await S.setVal(promptId, "anything");
    await page.evaluate((id) => document.getElementById(id).click(), btnId);
    await page.waitForFunction(() => /successfully parsed|parsed and loaded/i.test(document.getElementById("aiStatus").textContent), null, { timeout: 30000 });
    await settle();
  };
  return S;
}
const startups = (sent) => sent.filter((p) => /^\/api\/history\/set-startup/.test(p.path)).map((p) => `${p.path.replace("/api/history/", "")} ${p.body.tag || "ALL"} ${p.body.itemId} ${p.body.active}${p.body.itemType === "event" ? ` ${p.body.eventDays || 0}/${p.body.eventHours || 0}` : ""}`);

// ── Each page's open and idle, as test-a-no-edit-save-writes-nothing.js drives them ─────────────────────────────────
const EV = {
  html: "events.html", save: "/api/events/save", btn: "saveEventBtn",
  async open(S, id) {
    await S.page.waitForFunction(() => document.getElementById("eventsListSearch") && document.querySelector("#eventsList .category-container"), null, { timeout: 30000 });
    await S.page.fill("#eventsListSearch", id);
    await S.page.waitForFunction((v) => [...document.querySelectorAll(".event-item-card .event-card-id")].some((e) => e.textContent.trim() === v), id, { timeout: 15000 });
    await S.page.evaluate((v) => { const c = [...document.querySelectorAll(".event-item-card")].find((e) => (e.querySelector(".event-card-id") || {}).textContent.trim() === v); if (c) c.click(); }, id);
    await S.page.waitForFunction((v) => `${document.getElementById("eventNamespace").value}.${document.getElementById("eventId").value}` === v, id, { timeout: 15000 });
    await S.settle();
  },
  idle: () => document.getElementById("saveEventBtn").textContent.trim() === "Save Event" && !document.getElementById("saveEventBtn").disabled,
  fullId: (S) => S.page.evaluate(() => `${document.getElementById("eventNamespace").value}.${document.getElementById("eventId").value}`),
  chips: (S) => S.text("#eventOwnerChips"),
};
const SP = {
  html: "ideas.html", save: "/api/ideas/upsert-definition", btn: "saveIdeaBtn", idBox: "ideaId",
  async open(S, id) {
    await S.page.waitForFunction(() => document.getElementById("ideasListSearch"), null, { timeout: 30000 });
    await S.page.fill("#ideasListSearch", id.toLowerCase());
    await S.page.waitForFunction((v) => [...document.querySelectorAll(".decision-item")].some((x) => x.textContent.trim() === v), id, { timeout: 15000 });
    await S.page.evaluate((v) => { const c = [...document.querySelectorAll(".decision-item")].find((x) => x.textContent.trim() === v); if (c) c.click(); }, id);
    await S.page.waitForFunction((v) => /^Loaded /.test(document.getElementById("aiStatus").textContent) && document.getElementById("ideaId").value === v, id, { timeout: 30000 });
    await S.settle();
  },
  idle: () => !/Saving/.test(document.getElementById("saveIdeaBtn").textContent) && !document.getElementById("saveIdeaBtn").disabled,
  chips: (S) => S.text("#ideaOwnerBridge .ob-chips"),
  ai: ["aiIdeaPrompt", "generateAiIdeaBtn"], item: "DUP_spirit", generated: "DUP_generated", renamed: "DUP_spirit_renamed",
};
const DE = {
  html: "decisions.html", save: "/api/decisions/save", btn: "saveDecisionBtn", idBox: "decisionId",
  async open(S, id) {
    await S.page.waitForFunction(() => document.getElementById("decisionsListSearch") && document.querySelector(".decision-item, #decisionsList .category-container, #decisionsList"), null, { timeout: 30000 });
    await S.page.fill("#decisionsListSearch", id.toLowerCase());
    const pick = (v) => [...document.querySelectorAll(".decision-item")].find((x) => ((x.querySelector(".f") || x).textContent || "").trim() === v);
    await S.page.waitForFunction(`(${pick.toString()})(${JSON.stringify(id)})`, null, { timeout: 15000 });
    await S.page.evaluate(`(${pick.toString()})(${JSON.stringify(id)}).click()`);
    await S.page.waitForFunction((v) => document.getElementById("decisionId").value === v, id, { timeout: 15000 });
    await S.settle();
  },
  idle: () => !/Saving/.test(document.getElementById("saveDecisionBtn").textContent) && !document.getElementById("saveDecisionBtn").disabled,
  chips: (S) => S.text("#decisionOwnerBridge .ob-chips"),
  ai: ["aiDecisionPrompt", "generateAiDecisionBtn"], item: "DUP_decision", generated: "DUP_generated_decision", renamed: "DUP_decision_renamed",
};

// ⧉ Duplicate on the Events page, then Save. Returns what the page showed and sent, and the history after it.
async function duplicateEvent(browser, base, mod, id, swap) {
  const S = await session(browser, base, mod, EV.html, swap);
  const o = {};
  try {
    await EV.open(S, id);
    Object.assign(o, { chips0: await EV.chips(S), title0: await S.val("eventTitle"), desc0: await S.val("eventDescription"), hist0: hist(mod) });
    await S.page.evaluate(() => document.getElementById("duplicateEventBtn").click());
    await S.page.waitForFunction(() => window.__said.some((m) => /^Copy ready as/.test(m)), null, { timeout: 30000 });
    o.copy = await EV.fullId(S);
    o.status = await S.text("#eventBridgeStatus");
    o.title1 = await S.val("eventTitle");
    o.desc1 = await S.val("eventDescription");
    o.sent = await S.press(EV.btn, EV.save, EV.idle);
    o.saved = o.sent.find((p) => p.path === EV.save) || {};
    o.startups = startups(o.sent);
    o.said = (await S.said()).filter((m) => !/^Copy ready as/.test(m));
    o.hist1 = hist(mod);
    o.errors = S.errors;
  } finally { await S.close(); }
  // The copy opened afresh, as the modder would find it next time (the list's search still holds the original's id, so the
  // page's own reselect after the Save does not reach it).
  const R = await session(browser, base, mod, EV.html, swap);
  try {
    await EV.open(R, o.copy);
    o.reopened = await EV.fullId(R);
    o.chips1 = await EV.chips(R);
  } finally { await R.close(); }
  return o;
}
// ✨ AI generate over `P.item` (or dupev.1 on the Events page), then Save.
async function generateOver(browser, base, mod, P, swap) {
  const S = await session(browser, base, mod, P.html, swap);
  try {
    await P.open(S, P === EV ? "dupev.1" : P.item);
    const o = { chips0: await P.chips(S), hist0: hist(mod) };
    await S.generate(...(P === EV ? ["aiEventPrompt", "generateAiEventBtn"] : P.ai));
    // The id the page made of the generator's answer (the Spirits and Decisions pages lower-case it).
    o.newId = P === EV ? await EV.fullId(S) : await S.val(P.idBox);
    o.chips1 = await P.chips(S);
    o.sent = await S.press(P.btn, P.save, P.idle);
    o.saved = o.sent.find((p) => p.path === P.save) || {};
    o.startups = startups(o.sent);
    o.hist1 = hist(mod);
    o.errors = S.errors;
    return o;
  } finally { await S.close(); }
}
// Open `id`, optionally type a new id over it, Save.
async function saveAs(browser, base, mod, P, id, newId) {
  const S = await session(browser, base, mod, P.html);
  try {
    await P.open(S, id);
    const o = { chips0: await P.chips(S), hist0: hist(mod) };
    if (newId) await S.setVal(P === EV ? "eventId" : P.idBox, newId);
    o.sent = await S.press(P.btn, P.save, P.idle);
    o.saved = o.sent.find((p) => p.path === P.save) || {};
    o.startups = startups(o.sent);
    o.hist1 = hist(mod);
    o.errors = S.errors;
    return o;
  } finally { await S.close(); }
}

(async () => {
  let chromium = null;
  try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
  if (!chromium) {
    rec("playwright is here to drive the pages (SKIPPED otherwise — that is not a pass)", false);
    console.log(`\n${checks - fails.length}/${checks} checks passed`);
    process.exit(1);
  }
  rec("the back-out patches apply to public/events.js and owner-bridge.js, each anchor once", !!OLD_EVENTS && !!OLD_BRIDGE,
    { events: !!OLD_EVENTS, bridge: !!OLD_BRIDGE });
  const live = await serve(createApp());
  const browser = await chromium.launch();
  try {
    const mod = mkMod("fixed");
    console.log("\n[1] Events: ⧉ Duplicate an event Alpha fires, then Save");
    {
      const o = await duplicateEvent(browser, live.base, mod, "dupev.1");
      rec("dupev.1 opens with Alpha's chip", /AAA/.test(o.chips0), o.chips0);
      rec("the copy has a new id, and the page says Save will fire it for one country", /^dupev\.\d+$/.test(o.copy) && o.copy !== "dupev.1" && /fire this event for 1 country/.test(o.status), { copy: o.copy, status: o.status });
      rec("the copy saved", o.saved.status === 200 && !!(o.saved.answer && o.saved.answer.ok) && !(o.saved.body || {}).previousEventId, [o.saved.status, o.saved.answer]);
      rec("⭐ Save posts the copy for Alpha, three days in, and nothing else", JSON.stringify(o.startups) === JSON.stringify([`set-startup AAA ${o.copy} true 3/0`]), o.startups);
      rec("⭐ Alpha's history fires the copy too: one line added at the end, the original's line as it was",
        o.hist1 === o.hist0 + `country_event = { id = ${o.copy} days = 3 }\r\n`, JSON.stringify(o.hist1));
      rec("…and the copy reopens with Alpha's chip", o.reopened === o.copy && /AAA/.test(o.chips1), { reopened: o.reopened, chips: o.chips1 });
      rec("…with no script error on the page", o.errors.length === 0, o.errors);
    }

    console.log("\n[2] Events: ⧉ Duplicate an event whose title and description are conditional, then Save");
    {
      const o = await duplicateEvent(browser, live.base, mod, "dupev.5");
      rec("dupev.5 opens with its Title and Description boxes empty (#a-conditional-title-box-stays-empty)", o.title0 === "" && o.desc0 === "", { title: o.title0, desc: o.desc0 });
      rec("⭐ its copy holds the text the preview showed, the branch HOI4 falls back to, `(copy)` on the title",
        o.title1 === "The Winter War Again (copy)" && o.desc1 === "What the second branch says.", { title: o.title1, desc: o.desc1 });
      rec("the copy saved, with nothing it did not write", o.saved.status === 200 && !!(o.saved.answer && o.saved.answer.ok) && !((o.saved.answer || {}).textNotSaved || []).length, o.saved.answer);
      rec("⭐ …and that text is the copy's localisation", locOf(mod, `${o.copy}.t`) === "The Winter War Again (copy)" && locOf(mod, `${o.copy}.d`) === "What the second branch says.",
        { t: locOf(mod, `${o.copy}.t`), d: locOf(mod, `${o.copy}.d`) });
      const evText = fs.readFileSync(path.join(mod, "events", "dupev.txt"), "utf8");
      const at = evText.indexOf(`id = ${o.copy}\n`);
      const block = at === -1 ? "" : evText.slice(at, evText.indexOf("\n}", at));
      rec("…which the copy's own title and desc lines point at", block.includes(`title = ${o.copy}.t\n`) && block.includes(`desc = ${o.copy}.d\n`), block);
      rec("…so the page's claim that it generated the localisation is true", o.said.some((m) => /generated English localizations/.test(m)), o.said);
      rec("CONTROL: the original keeps all four of its blocks", ["text = dupev.5.t\n", "text = dupev.5.t.2\n", "text = dupev.5.desc\n", "text = dupev.5.desc.2\n"].every((s) => evText.includes(s)), evText);
      rec("CONTROL: the copy of an event no country fires posts no country", o.startups.length === 0, o.startups);
    }

    console.log("\n[3] AI generate over an item Alpha has, then Save");
    for (const [P, label] of [[EV, "Events"], [SP, "Spirits"], [DE, "Decisions"]]) {
      const o = await generateOver(browser, live.base, mod, P);
      const want = `set-startup AAA ${o.newId} true${P === EV ? " 3/0" : ""}`;
      rec(`${label}: the open item has Alpha's chip, and the generated one (${o.newId}) keeps it`, /AAA/.test(o.chips0) && /AAA/.test(o.chips1) && !!o.newId, { before: o.chips0, after: o.chips1, id: o.newId });
      rec(`${label}: the generated item saved as a new one`, o.saved.status === 200 && !(o.saved.answer || {}).error, [o.saved.status, o.saved.answer]);
      rec(`${label}: ⭐ Save posts it for Alpha${P === EV ? ", three days in," : ""} and nothing else`, JSON.stringify(o.startups) === JSON.stringify([want]), o.startups);
      rec(`${label}: …and Alpha's history now has it`, o.hist1.includes(o.newId) && !o.hist0.includes(o.newId), JSON.stringify(o.hist1));
      rec(`${label}: …with no script error on the page`, o.errors.length === 0, o.errors);
    }

    console.log("\n[4] CONTROL: a rename, and a Save with no edit, still post nothing");
    const reEsc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    for (const [P, label, from, to] of [[EV, "Events", "dupev.1", "50"], [SP, "Spirits", SP.item, SP.renamed], [DE, "Decisions", DE.item, DE.renamed]]) {
      const r = await saveAs(browser, live.base, mod, P, from, to);
      // The ids as the page sent them.
      const b = r.saved.body || {};
      const newId = P === EV ? `${b.namespace}.${b.id}` : P === SP ? b.ideaId : b.id;
      const sentFrom = P === EV ? b.previousEventId : P === SP ? b.previousIdeaId : b.previousId;
      rec(`${label}: renaming ${from} to ${newId} is sent and saved as a rename`, r.saved.status === 200 && !(r.saved.answer || {}).error
        && sentFrom === from && !!newId && newId !== from && /AAA/.test(r.chips0), [r.saved.status, r.saved.answer, sentFrom, newId, r.chips0]);
      rec(`${label}: ⭐ …and posts no country: the save re-points Alpha's line itself`, r.startups.length === 0, r.startups);
      const token = new RegExp(`\\b${reEsc(from)}(?![\\w.])`);
      rec(`${label}: …Alpha's history names ${newId} where it named ${from}`, !token.test(r.hist1) && r.hist1.includes(newId)
        && (P === SP || r.hist1 === r.hist0.replace(token, () => newId)), JSON.stringify(r.hist1));
      const n = await saveAs(browser, live.base, mod, P, newId);
      rec(`${label}: a Save of ${newId} with no edit posts nothing and leaves Alpha's history as it was`, n.saved.status === 200 && n.startups.length === 0 && n.hist1 === n.hist0, { startups: n.startups, same: n.hist1 === n.hist0 });
    }

    console.log("\n[5] BACK-OUT: the pages with the fix taken out");
    if (!OLD_EVENTS || !OLD_BRIDGE) rec("BACK-OUT: could not run, the fix is not where this test takes it out (see the first check)", false);
    else {
      const bo = mkMod("backout");
      const d = await duplicateEvent(browser, live.base, bo, "dupev.1", BACKOUT);
      rec("BACK-OUT: the Duplicate of dupev.1 still says Save will fire it for one country…", /fire this event for 1 country/.test(d.status), d.status);
      rec("BACK-OUT: …and posts nothing, so no country fires the copy (the checks above bite)", d.startups.length === 0 && d.hist1 === d.hist0 && !/AAA/.test(d.chips1), { startups: d.startups, chips: d.chips1 });
      const c = await duplicateEvent(browser, live.base, bo, "dupev.5", BACKOUT);
      rec("BACK-OUT: the conditional copy's boxes stay empty, and it is saved with no localisation for its title or description (the checks above bite)",
        c.title1 === "" && c.desc1 === "" && locOf(bo, `${c.copy}.t`) === undefined && locOf(bo, `${c.copy}.d`) === undefined, { title: c.title1, desc: c.desc1, t: locOf(bo, `${c.copy}.t`) });
      rec("BACK-OUT: …while the page still says it generated the localisation", c.said.some((m) => /generated English localizations/.test(m)), c.said);
      for (const [P, label] of [[EV, "Events"], [SP, "Spirits"], [DE, "Decisions"]]) {
        const g = await generateOver(browser, live.base, bo, P, BACKOUT);
        rec(`BACK-OUT ${label}: the generated item keeps Alpha's chip and posts nothing (the checks above bite)`, /AAA/.test(g.chips1) && g.startups.length === 0, { chips: g.chips1, startups: g.startups });
      }
    }
  } catch (e) {
    rec("HARNESS", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    await browser.close().catch(() => {});
    await live.close();
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp */ }
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exit(1); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
