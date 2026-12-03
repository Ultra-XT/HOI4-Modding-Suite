// ⛔ #a-gone-mod-folder-called-healthy — A CHECK OF A MOD FOLDER THAT IS NOT THERE SAYS SO; IT IS NEVER A CLEAN BILL OF HEALTH.
//
// Mod Health keeps the mod the modder selected, and when its folder is no longer where it was (renamed or moved in Explorer, or
// removed) the selector shows it as "<name> (not detected)" and the page scans the stored path anyway. Each of the three reads it
// makes answered as if a mod were there: GET /api/mod/index gave 0 problems, so the ring said "Healthy … every reference resolves";
// GET /api/map/validate checked the layers below the mod and nothing of it, so the "Will it crash?" card said "Good to launch";
// GET /api/modhealth/loc-check said "scanned 0, no problems". Home's progress strip, served from the copy cached while the folder
// was there, kept showing its counts. The write side has refused a folder that is not there for a long time; the read side did
// not, and a modder told "Healthy" about a folder that is gone has been told something false at the moment it matters.
//
// What this pins, through the requests the pages send (public/home.js: GET /api/mod/index?modPath=…; public/modhealth.js:
// GET /api/mod/index?fresh=1&modPath=…; public/modhealth-crashcheck.js: GET /api/map/validate, /api/modversion and
// /api/modhealth/loc-check, each ?modPath=…), on a sandboxed server with a game folder of its own (a stub hoi4.exe):
//   · each of the three refuses a folder the request names and that is not there, with ONE message that names the folder and says
//     nothing was checked — Home's cached copy included;
//   · the REAL crash card, run over the server's real answers, says the folder is gone and never "Good to launch";
//   · THE CONTROLS: the same folder while it is there, and at the place it was moved to, is checked as before (its own nameless
//     idea and its own BOM-less localisation file are found); a request that names no folder is answered as before;
//   · ⭐⭐⭐ 📋 Copy report, on the REAL page (public/modhealth.js and public/modhealth-crashcheck.js in one sandbox, as
//     modhealth.html loads them): it said "Errors: 0 … ✓ Content scan: no problems found … ✓ No map or version problems found."
//     for the gone folder while the page said it could not scan it, and after another mod had been scanned it listed THAT mod's
//     problems under the gone one's name. It now says the scan failed and why, and that the map was not checked and why; while
//     a scan or the card's check of a mod just switched to is still running it says so, and carries nothing of the other mod; and
//     an answer to a scan that a switch has replaced is neither drawn nor reported. THE CONTROL: the other mod's own report.
//   · ⭐⭐⭐ the same for the CARD: a slow check of a mod switched away from (its map check, the slowest of the three, builds the
//     whole map, the game's included) used to answer after the gone folder's instant refusal and draw its own verdict over it, so
//     the card read "Good to launch" under "<name> (not detected)" and the report said that check "has not finished" until
//     Re-check. A check a newer one has replaced now draws nothing, publishes nothing and asks the server nothing more, at
//     whichever of its four waits it was replaced in (section 5). THE CONTROL: that mod's own card does say "Good to launch".
//   · ⭐⭐⭐ and for the card's 🔧 Fix duplicate states (section 6): a fix whose mod is switched away from while the fix, or its
//     re-check, is out still says what it did — under the card on screen, led by the name of the mod it wrote, and not wiped by the
//     newer check's card. THE CONTROL: with no switch the note is under the mod's own card as it always was.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");

// The sandbox, before server.js loads: it reads these as it loads. Every write this test makes stays inside SBX.
const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-gonemod-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game");
for (const d of [APP, MODS, GAME, path.join(SBX, "workshop"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "home")]) fs.mkdirSync(d, { recursive: true });
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "not really an exe");   // a game folder of the test's own, with nothing else in it
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"),
  HOI4_MODS_ROOT: MODS, HOI4_ROOT: GAME,
  HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"),   // the page lists the mods: never this machine's Workshop downloads
  NOVA_TEST_GAME_DETECTION: "off",   // never this machine's own copy of the game
  GEMINI_API_KEY: "",
});
const { createApp } = require("./server.js");
const labels = require("./public/map-rule-labels.js");
const CRASHCHECK = fs.readFileSync(path.join(__dirname, "public", "modhealth-crashcheck.js"), "utf8");
const MODHEALTH = fs.readFileSync(path.join(__dirname, "public", "modhealth.js"), "utf8");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 500)));
  if (!ok) fails.push(label);
};

const W = (root, rel, body) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body); return p; };
/**
 * A mod with something for each check to find while it is there: a nameless idea (the index) and a .yml with no BOM (loc-check).
 * `clean`: nothing for any check to find (no idea, and the .yml carries its BOM), so its own card says "Good to launch".
 */
const mkMod = (name, { clean = false } = {}) => {
  const root = path.join(MODS, name);
  W(root, "descriptor.mod", `version="1.0"\nname="${name}"\nsupported_version="1.20.*"\n`);
  W(MODS, name + ".mod", `version="1.0"\nname="${name}"\nsupported_version="1.20.*"\npath="${root.replace(/\\/g, "/")}"\n`);
  if (!clean) W(root, "common/ideas/gone.txt", "ideas = {\n\tcountry = {\n\t\t" + name + "_idea = {\n\t\t\tallowed = { always = no }\n\t\t\tmodifier = { stability_factor = 0.05 }\n\t\t}\n\t}\n}\n");
  W(root, "localisation/english/" + name + "_l_english.yml", (clean ? "\ufeff" : "") + "l_english:\n " + name + "_other_key:0 \"Other\"\n");
  return root;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const unesc = (s) => String(s).replace(/&quot;/g, "\"").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** The REAL "Will it crash?" panel, run with the modder's stored path and every fetch answered by the server under test. */
async function renderCard(BASE, mp) {
  const panel = { innerHTML: "", insertAdjacentHTML(_w, h) { this.innerHTML += h; } };
  const els = { mhCrashCheck: panel };
  const el = (id) => (els[id] = els[id] || { style: {}, value: "", disabled: false, textContent: "", innerHTML: "", addEventListener() {} });
  let runFn = null;
  const asked = [];
  const sandbox = {
    console, JSON, encodeURIComponent, Number, String, Array, Math, Date, Object,
    window: { NovaMapRuleLabels: labels },
    localStorage: { getItem: (k) => (k === "activeModPath" ? mp : null) },   // modhealth-crashcheck.js modPath(): the selector is empty here
    document: { readyState: "complete", addEventListener() {}, getElementById: (id) => (id === "mhCrashCheck" ? panel : el(id)) },
    setTimeout: (fn) => { runFn = fn; return 0; },
    fetch: (url, opts) => { asked.push(String(url)); return fetch(BASE + url, opts); },
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(CRASHCHECK, sandbox);
  if (typeof runFn === "function") await runFn();
  const m = /font-weight:600; color:([^;"]*);">([^<]*)</.exec(panel.innerHTML) || [];
  return { head: unesc(m[2] || ""), color: m[1] || "", asked, html: panel.innerHTML };
}

/**
 * The REAL Mod Health page: public/modhealth.js and public/modhealth-crashcheck.js in ONE sandbox, in modhealth.html's order, over a
 * minimal DOM, with the modder's stored path, every fetch answered by the server under test. Timers are held until the test runs
 * them (the crash card starts on one), and a request a `hold` matches waits, unsent, until the test releases it.
 */
function openPage(BASE, storedPath) {
  const els = new Map();
  const ready = [];
  const timers = [];
  const pending = new Set();
  const holds = [];
  const asked = [];   // every request the page made, in order (a held one when it was made, not when it was let go)
  let clip = null;
  const track = (p) => { pending.add(p); p.then(() => pending.delete(p), () => pending.delete(p)); return p; };
  const settle = async () => {
    for (let quiet = 0; quiet < 3;) {
      if (pending.size) { quiet = 0; await Promise.allSettled([...pending]); }
      else { quiet++; await new Promise((r) => setImmediate(r)); }
    }
  };
  const mkEl = (id, tag) => {
    const listeners = {};
    let html = "";
    return {
      id, tagName: String(tag || "div").toUpperCase(), className: "", style: {}, dataset: {}, disabled: false, value: "", selected: false, listeners,
      get innerHTML() { return html; }, set innerHTML(v) { html = String(v); },
      get textContent() { return unesc(html.replace(/<[^>]*>/g, "")); }, set textContent(v) { html = esc(v); },
      get text() { return this.textContent; },
      addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
      insertAdjacentHTML(where, h) { html = where === "afterbegin" ? h + html : html + h; },
      querySelector() { return null; }, querySelectorAll() { return []; }, closest() { return null; },
      appendChild(c) { return c; }, insertBefore(c) { return c; }, remove() {}, select() {},
      classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    };
  };
  // The Active Mod <select>: its options, which one is selected, and its value, as a browser keeps them.
  const mkSelect = (id) => {
    const el = mkEl(id, "select");
    const opts = [];
    let index = -1;
    Object.defineProperty(el, "options", { get: () => opts });
    Object.defineProperty(el, "selectedIndex", { get: () => index, set: (i) => { index = i; } });
    Object.defineProperty(el, "value", { get: () => (opts[index] ? opts[index].value : ""), set: (v) => { index = opts.findIndex((o) => o.value === v); } });
    Object.defineProperty(el, "innerHTML", { get: () => "", set: () => { opts.length = 0; index = -1; } });
    Object.defineProperty(el, "firstChild", { get: () => opts[0] || null });
    el.appendChild = (o) => { opts.push(o); if (o.selected) index = opts.length - 1; else if (index < 0) index = 0; return o; };
    el.insertBefore = (o) => { opts.unshift(o); if (index >= 0) index += 1; return o; };
    return el;
  };
  const document = {
    readyState: "loading",
    getElementById: (id) => { if (!els.has(id)) els.set(id, id === "modSelector" ? mkSelect(id) : mkEl(id)); return els.get(id); },
    createElement: (tag) => mkEl("", tag),
    querySelectorAll: () => [], querySelector: () => null,
    addEventListener: (type, fn) => { if (type === "DOMContentLoaded") ready.push(fn); },
    body: mkEl("body"), execCommand: () => true,
  };
  const store = new Map([["activeModPath", storedPath]]);
  const sandbox = {
    console,
    window: { NovaMapRuleLabels: labels },
    document,
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } },
    navigator: { clipboard: { writeText: async (t) => { clip = String(t); } } },
    confirm: () => true, alert: () => {},
    setTimeout: (fn) => { timers.push(fn); return timers.length; }, clearTimeout: () => {},
    fetch: (url, opts) => {
      const u = String(url);
      asked.push(u);
      const send = () => fetch(BASE + u, opts).then(async (r) => { const body = await r.json(); return { ok: r.ok, status: r.status, json: async () => body }; });
      const held = holds.find((h) => !h.url && h.match(u));
      if (held) {
        held.url = u;   // kept out of `pending` while held, or settle() would wait for it forever
        return new Promise((resolve, reject) => { held.release = async () => { track(send()).then(resolve, reject); await settle(); }; });
      }
      return track(send());
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(MODHEALTH, sandbox, { filename: "public/modhealth.js" });
  vm.runInContext(CRASHCHECK, sandbox, { filename: "public/modhealth-crashcheck.js" });
  const $ = (id) => document.getElementById(id);
  const fire = async (id, type) => { for (const f of $(id).listeners[type] || []) await f({ target: { closest: () => null } }); await settle(); };
  return {
    // A click on a button the card on screen drew, not waited for. Each draw wires its buttons again and this minimal DOM keeps one
    // element per id, so only the NEWEST listener is that card's — a browser gives each draw a new button.
    press(id) { const ls = $(id).listeners.click || []; return ls.length ? Promise.resolve(ls[ls.length - 1]({ target: { closest: () => null } })) : Promise.resolve(); },
    panelHtml: () => $("mhCrashCheck").innerHTML,
    settle,
    // DOMContentLoaded: each listener is called in turn, as the browser dispatches it, without waiting for the async one.
    async load() { await Promise.all(ready.map((f) => f())); await settle(); },
    async runTimers() { await settle(); for (const f of timers.splice(0)) f(); await settle(); },
    hold(match) { const h = { match, url: null, release: null }; holds.push(h); return h; },
    optionValue: (text) => { const o = $("modSelector").options.find((x) => x.text === text); return o ? o.value : null; },
    selectedText: () => { const s = $("modSelector"); const o = s.options[s.selectedIndex]; return o ? o.text : ""; },
    async switchTo(value) { $("modSelector").value = value; await fire("modSelector", "change"); },
    async copyReport() { clip = null; await fire("copyReportBtn", "click"); return clip; },
    content: () => $("content").textContent,
    // The "Will it crash?" card's heading and colour, read the way renderCard reads them.
    card: () => { const m = /font-weight:600; color:([^;"]*);">([^<]*)</.exec($("mhCrashCheck").innerHTML) || []; return { head: unesc(m[2] || ""), color: m[1] || "" }; },
    asked: () => asked.slice(),
  };
}

(async () => {
  const server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
  const BASE = "http://127.0.0.1:" + server.address().port;
  const get = async (url) => { const r = await fetch(BASE + url); return { s: r.status, b: await r.json().catch(() => ({})) }; };
  const q = (p) => encodeURIComponent(p);
  try {
    const P = mkMod("gone_mod");
    const MOVED = P + "_renamed";

    console.log("\n1. THE CONTROL: while the folder is there, every check runs and finds what is in it");
    const home0 = await get("/api/mod/index?modPath=" + q(P));                 // public/home.js loadModProgress — also warms the cache
    rec("THE CONTROL: Home's request answers the mod's counts", home0.s === 200 && !home0.b.error && !!home0.b.counts, home0);
    const idx0 = await get("/api/mod/index?fresh=1&modPath=" + q(P));         // public/modhealth.js scan()
    const nameless0 = (idx0.b.problems || []).some((p) => p.rule === "missing_localization" && p.entityId === "gone_mod_idea");
    rec("THE CONTROL: Mod Health's scan finds the mod's nameless idea", idx0.s === 200 && nameless0, idx0.b.counts || idx0.b);
    const val0 = await get("/api/map/validate?modPath=" + q(P));
    rec("THE CONTROL: the map check runs", val0.s === 200 && val0.b.ok === true, val0.b);
    const loc0 = await get("/api/modhealth/loc-check?modPath=" + q(P));
    const nobom0 = (loc0.b.problems || []).some((p) => p.issue === "no_bom" && /gone_mod_l_english\.yml$/.test(String(p.file)));
    rec("THE CONTROL: the localisation check runs and finds the file with no BOM", loc0.s === 200 && loc0.b.ok === true && loc0.b.scanned >= 1 && nobom0, loc0.b);
    const card0 = await renderCard(BASE, P);
    rec("THE CONTROL: the crash card asked the three routes, with the stored path",
      ["/api/map/validate?modPath=", "/api/modversion?modPath=", "/api/modhealth/loc-check?modPath="].every((u) => card0.asked.includes(u + q(P))), card0.asked);
    rec("THE CONTROL: …and gives a verdict on a map it read", !!card0.head && !/couldn.t read the map/.test(card0.head) && !/no longer there/.test(card0.head), card0.head);

    console.log("\n2. ⭐⭐⭐ the folder is renamed in Explorer; the page still holds the old path");
    fs.renameSync(P, MOVED);
    rec("THE CONTROL: the stored path is gone, the folder is at its new place", !fs.existsSync(P) && fs.existsSync(path.join(MOVED, "descriptor.mod")));

    const home1 = await get("/api/mod/index?modPath=" + q(P));
    const said = String(home1.b.error || "");
    rec("⭐⭐⭐ Home's request is refused, its cached copy not handed back", home1.s === 400 && !home1.b.counts && /no longer there/.test(said), home1);
    rec("…with a message that names the folder", said.includes(P), said);
    rec("…and says nothing was checked", /Nothing was checked/.test(said), said);

    const idx1 = await get("/api/mod/index?fresh=1&modPath=" + q(P));
    rec("⭐⭐⭐ Mod Health's scan is refused: no 0-problem answer for the ring to call Healthy",
      idx1.s === 400 && !Array.isArray(idx1.b.problems) && !idx1.b.counts && String(idx1.b.error || "") === said, idx1);

    const val1 = await get("/api/map/validate?modPath=" + q(P));
    rec("⭐⭐⭐ the map check is refused, not run on the layers below", val1.s === 400 && val1.b.ok === false && !Array.isArray(val1.b.problems), val1);
    rec("…with the same message", String(val1.b.error || "") === said, val1.b.error);

    const loc1 = await get("/api/modhealth/loc-check?modPath=" + q(P));
    rec("⭐⭐ the localisation check is refused, not \"scanned 0, no problems\"", loc1.s === 400 && loc1.b.ok === false && !Array.isArray(loc1.b.problems), loc1);
    rec("…with the same message", String(loc1.b.error || "") === said, loc1.b.error);

    const card1 = await renderCard(BASE, P);
    rec("⭐⭐⭐ the crash card does not say Good to launch", !/Good to launch/.test(card1.head) && !/^✅/.test(card1.head), card1.head);
    rec("⭐⭐ …it says the folder is no longer there, and names it", /no longer there/.test(card1.head) && card1.head.includes(P), card1.head);
    rec("…in the card's grey \"could not read\" colour, not a verdict's", card1.color === "#8b949e", [card1.color, card1.head]);
    rec("…and no check wrote anything back where the folder was", !fs.existsSync(P));

    console.log("\n3. THE CONTROLS: the folder at its new place, and a request that names no folder");
    const idx2 = await get("/api/mod/index?fresh=1&modPath=" + q(MOVED));
    rec("the moved folder is scanned, and its nameless idea found",
      idx2.s === 200 && (idx2.b.problems || []).some((p) => p.rule === "missing_localization" && p.entityId === "gone_mod_idea"), idx2.b.counts || idx2.b);
    const val2 = await get("/api/map/validate?modPath=" + q(MOVED));
    rec("…its map is checked", val2.s === 200 && val2.b.ok === true, val2.b);
    const loc2 = await get("/api/modhealth/loc-check?modPath=" + q(MOVED));
    rec("…and its localisation", loc2.s === 200 && loc2.b.ok === true && (loc2.b.problems || []).some((p) => p.issue === "no_bom"), loc2.b);
    const card2 = await renderCard(BASE, MOVED);
    rec("…and the crash card reads it", !!card2.head && !/couldn.t read the map/.test(card2.head), card2.head);
    const locNone = await get("/api/modhealth/loc-check");
    rec("a localisation check that names no folder is answered as before", locNone.s === 200 && locNone.b.ok === true && !/no longer there/.test(JSON.stringify(locNone.b)), locNone.b);
    const valNone = await get("/api/map/validate");
    rec("a map check that names no folder is not refused as gone", !/no longer there/.test(JSON.stringify(valNone.b)), valNone.b);

    console.log("\n4. ⭐⭐⭐ 📋 Copy report, on the real page, with the gone folder stored and another mod in the list");
    mkMod("other_mod");
    mkMod("clean_mod", { clean: true });
    const page = openPage(BASE, P);
    await page.load();
    rec("THE CONTROL: the page keeps the stored mod as \"(not detected)\" and says it could not scan it",
      page.selectedText() === "gone_mod (not detected)" && page.content() === "Could not scan mod: " + said, [page.selectedText(), page.content()]);
    let report = await page.copyReport();
    rec("⭐⭐⭐ the report says it could not scan the mod, and why, under the mod's own name",
      typeof report === "string" && report.includes("\nMod: gone_mod (not detected)\n") && report.includes("\nMod Health could not scan this mod: " + said), report);
    rec("⭐⭐⭐ …and gives it no clean bill of health: no counts, no \"no problems found\"",
      !/no problems found/i.test(report) && !/Errors: \d/.test(report) && !/Contents: /.test(report), report);
    await page.runTimers();   // the "Will it crash?" card runs 700 ms after the page opens
    report = await page.copyReport();
    rec("⭐⭐⭐ once the card has run, the map section says the map was not checked, and why",
      report.includes("\n=== MAP & VERSION (Will it crash?) ===\nMap not checked: " + said), report);
    rec("⭐⭐⭐ …and never \"No map or version problems found\"", !/No map or version problems found/.test(report), report);

    console.log("\n   THE CONTROL: switched to the other mod, the report is that mod's");
    const OTHER = page.optionValue("other_mod");
    rec("THE CONTROL: the list offers the other mod", !!OTHER, OTHER);
    await page.switchTo(OTHER);
    await page.runTimers();   // the card runs again 50 ms after a switch
    report = await page.copyReport();
    rec("THE CONTROL: it names the other mod and lists its counts and its nameless idea",
      report.includes("\nMod: other_mod\n") && /\nErrors: \d+ {4}Warnings: [1-9]/.test(report) && report.includes("other_mod_idea") && !/could not scan/.test(report), report);
    rec("THE CONTROL: …and its map section is the card's check of that mod: its BOM-less file",
      /=== MAP & VERSION \(Will it crash\?\) ===[\s\S]*other_mod_l_english\.yml/.test(report) && !/Map not checked|has not finished/.test(report), report);

    console.log("\n   ⭐⭐⭐ then back to the gone one, while its scan and the card's check of it are still running");
    const goneScan = page.hold((u) => u.startsWith("/api/mod/index") && u.includes(q(P)));
    await page.switchTo(P);
    rec("THE CONTROL: the switch's scan is out, and held", !!goneScan.url && typeof goneScan.release === "function", goneScan.url);
    report = await page.copyReport();
    rec("⭐⭐⭐ while it runs, the report says the scan has not finished, under the gone mod's name",
      report.includes("\nMod: gone_mod (not detected)\n") && report.includes("has not finished scanning this mod"), report);
    rec("⭐⭐⭐ …and carries none of the other mod's figures or problems",
      !report.includes("other_mod_idea") && !/Errors: \d/.test(report) && !/no problems found/i.test(report), report);
    rec("⭐⭐⭐ …nor the card's check of the other mod: it says the check has not finished for this mod",
      /=== MAP & VERSION \(Will it crash\?\) ===\n\(The “Will it crash\?” check has not finished for this mod\./.test(report) && !report.includes("other_mod_l_english"), report);
    await goneScan.release();
    report = await page.copyReport();
    rec("⭐⭐⭐ the scan answers: the report says it could not scan the mod, with none of the other mod's problems",
      report.includes("\nMod Health could not scan this mod: " + said) && !report.includes("other_mod_idea") && !/Errors: \d/.test(report), report);
    await page.runTimers();
    report = await page.copyReport();
    rec("⭐⭐ …and once the card has run, that the map was not checked, and why",
      report.includes("\nMap not checked: " + said) && !report.includes("other_mod_l_english") && !/No map or version problems found/.test(report), report);

    console.log("\n   ⭐⭐⭐ the other mod's scan answers only after a switch back to the gone one");
    const lateScan = page.hold((u) => u.startsWith("/api/mod/index") && u.includes(q(OTHER)));
    await page.switchTo(OTHER);
    rec("THE CONTROL: the other mod's scan is out, and held", !!lateScan.url, lateScan.url);
    await page.switchTo(P);
    rec("THE CONTROL: the gone mod's scan has answered: the page says it could not scan it", page.content() === "Could not scan mod: " + said, page.content());
    await lateScan.release();
    rec("⭐⭐⭐ the late answer is not drawn under the gone mod's name", page.content() === "Could not scan mod: " + said, page.content().slice(0, 300));
    report = await page.copyReport();
    rec("⭐⭐⭐ …nor reported: the report still says it could not scan the gone mod",
      report.includes("\nMod: gone_mod (not detected)\n") && report.includes("\nMod Health could not scan this mod: " + said) && !report.includes("other_mod_idea"), report);
    await page.runTimers();

    console.log("\n   ⭐⭐⭐ the card's check of a mod switched away from answers only after the gone one's has");
    const CLEAN = page.optionValue("clean_mod");
    rec("THE CONTROL: the list offers a mod with nothing wrong in it", !!CLEAN, CLEAN);
    const lateCheck = page.hold((u) => u.startsWith("/api/map/validate") && u.includes(q(CLEAN)));
    await page.switchTo(CLEAN);
    await page.runTimers();   // the card's check of the clean mod starts; its map check is held
    rec("THE CONTROL: the card's map check of the clean mod is out, and held", !!lateCheck.url && typeof lateCheck.release === "function", lateCheck.url);
    await page.switchTo(P);
    await page.runTimers();   // the card's check of the gone folder runs, and is refused at once
    rec("THE CONTROL: the card's check of the gone folder has answered: it says the folder is no longer there",
      /couldn.t read the map/.test(page.card().head) && page.card().head.includes(said), page.card());
    await lateCheck.release();
    const late = page.card();
    rec("⭐⭐⭐ the late answer is not drawn: the card on the gone folder never says Good to launch",
      page.selectedText() === "gone_mod (not detected)" && !/Good to launch/.test(late.head) && !/^✅/.test(late.head), [page.selectedText(), late]);
    rec("⭐⭐⭐ …it still says the folder is no longer there, in the grey \"could not read\" colour",
      /couldn.t read the map/.test(late.head) && late.head.includes(said) && late.color === "#8b949e", late);
    report = await page.copyReport();
    rec("⭐⭐⭐ …nor published: the report says the map was not checked, and why, not that the check has not finished",
      report.includes("\n=== MAP & VERSION (Will it crash?) ===\nMap not checked: " + said) && !/has not finished/.test(report) && !report.includes("clean_mod"), report);
    await page.switchTo(CLEAN);
    await page.runTimers();
    rec("THE CONTROL: the clean mod's own card says Good to launch: what the late answer would have drawn",
      /Good to launch/.test(page.card().head), page.card());

    // Each of the card's four waits, in turn: the check of the gone folder (the page's first) waits there while the modder switches
    // to the clean mod, whose check runs and draws; then it is let go. Whichever wait it was replaced in, it draws nothing, publishes
    // nothing and asks the server nothing more.
    console.log("\n5. ⭐⭐ at each of the card's four waits, a check a newer one has replaced draws, publishes and asks nothing once let go");
    for (const wait of ["/api/root", "/api/map/validate", "/api/modversion", "/api/modhealth/loc-check"]) {
      const pg = openPage(BASE, P);
      await pg.load();
      const held = pg.hold((u) => u.startsWith(wait) && (wait === "/api/root" || u.includes(q(P))));
      await pg.runTimers();   // the card's first check, of the gone folder, waits here
      rec(`[${wait}] THE CONTROL: the card's check of the gone folder is waiting on it`, !!held.url && typeof held.release === "function", held.url);
      await pg.switchTo(CLEAN);
      await pg.runTimers();   // the newer check, of the clean mod, runs and answers
      const drawn = pg.card();
      rec(`[${wait}] THE CONTROL: the newer check, of the clean mod, has drawn its verdict`, /Good to launch/.test(drawn.head), drawn);
      const before = pg.asked().length;
      await held.release();
      const now = pg.card();
      rec(`[${wait}] ⭐⭐ the replaced check draws nothing over it`, now.head === drawn.head && now.color === drawn.color, now);
      const more = pg.asked().slice(before).filter((u) => u.includes(q(P)));
      rec(`[${wait}] ⭐⭐ …and asks the server nothing more about the gone folder`, more.length === 0, more);
      const rep = await pg.copyReport();
      rec(`[${wait}] ⭐⭐ …and publishes nothing: the report's map section is the clean mod's own`,
        rep.includes("\nMod: clean_mod\n") && rep.includes("\n=== MAP & VERSION (Will it crash?) ===\n✓ No map or version problems found.") && !/Map not checked|has not finished/.test(rep), rep);
    }

    // ⛔ #a-fix-note-for-the-mod-switched-away-from — the card's "🔧 Fix duplicate states" posts the fix for the mod the card is about,
    // re-checks, and adds its note (what it removed, and where the copy went). A modder who switched mod while the fix was out was
    // shown the other mod's verdict with that note under it, as if the other mod had been written; switched during the re-check, the
    // note went under the newer check's "checking…" card and was wiped when it drew. The mod the fix ran on WAS written, and backed up.
    // THE BACK-OUT, run on this fix: the card as it was fails 3 checks of this section, (a)'s two and (b)'s one; the note led by the
    // mod's name but added at once, not held for the newest card, fails (b)'s.
    console.log("\n6. ⭐⭐⭐ a fix whose mod is switched away from while it runs says which mod it wrote");
    {
      const st = (id, provs) => `state = {\n\tid = ${id}\n\tname = "STATE_${id}"\n\tprovinces = { ${provs} }\n\thistory = { owner = AAA }\n}\n`;
      // a stray duplicate the fix removes: 2-restored.txt declares state 2 again, holding only province 3, which the mod's own
      // state 3 owns outside the duplicate set (fixDuplicateStateFiles reads the mod's own history/states and nothing below it)
      const mkDupMod = (name) => {
        const root = mkMod(name, { clean: true });
        W(root, "history/states/2-B.txt", st(2, "2 5"));
        W(root, "history/states/3-C.txt", st(3, "3"));
        W(root, "history/states/2-restored.txt", st(2, "3"));
        return root;
      };
      const until = async (f, ms = 30000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) return false; await new Promise((r) => setTimeout(r, 10)); } return true; };
      const tree = (d) => { const out = {}; const walk = (x) => { for (const e of fs.readdirSync(x, { withFileTypes: true })) { const p = path.join(x, e.name); if (e.isDirectory()) walk(p); else out[path.relative(d, p)] = fs.readFileSync(p).toString("base64"); } }; walk(d); return JSON.stringify(out); };
      const text = (h) => unesc(String(h).replace(/<[^>]*>/g, ""));
      const CLEAN_TREE = tree(CLEAN);

      console.log("   (a) the switch lands while the fix is out");
      const A = mkDupMod("dup_mod_a");
      const pa = openPage(BASE, A);
      await pa.load();
      await pa.runTimers();   // the card's check of the mod with the duplicate
      rec("THE CONTROL: the card reports the duplicate state id and offers 🔧 Fix duplicate states",
        /id="mhFixDup"/.test(pa.panelHtml()) && /State id 2 is defined in 2 files/.test(text(pa.panelHtml())), pa.card());
      const fixA = pa.hold((u) => u.startsWith("/api/map/fix-duplicate-states"));
      const clickA = pa.press("mhFixDup");
      rec("THE CONTROL: the click posted the fix, and it is held", !!fixA.url && typeof fixA.release === "function", fixA.url);
      await pa.switchTo(CLEAN);
      await pa.runTimers();   // the clean mod's check runs and draws
      rec("THE CONTROL: the card now shows the clean mod's verdict", /Good to launch/.test(pa.card().head), pa.card());
      await fixA.release();
      await clickA;
      await pa.settle();
      const ha = text(pa.panelHtml());
      rec("THE CONTROL: the fix ran on the mod it was clicked for: its stray duplicate is gone, the clean mod is untouched",
        !fs.existsSync(path.join(A, "history", "states", "2-restored.txt")) && fs.existsSync(path.join(A, "history", "states", "2-B.txt")) && tree(CLEAN) === CLEAN_TREE);
      rec("THE CONTROL: the card still shows the clean mod's verdict", /Good to launch/.test(pa.card().head) && pa.selectedText() === "clean_mod", [pa.selectedText(), pa.card()]);
      rec("⭐⭐⭐ the fix's note is there, led by the name of the mod it wrote", ha.includes("On dup_mod_a, which you switched away from: Removed 1 stray duplicate block(s)."), ha.slice(-400));
      rec("⭐⭐ …with where the copy went", /On dup_mod_a, which you switched away from:[\s\S]*saved first/.test(ha) && /auto_fixes/.test(ha), ha.slice(-400));

      console.log("   (b) the switch lands while the fix's re-check is out");
      const B = mkDupMod("dup_mod_b");
      const pb = openPage(BASE, B);
      await pb.load();
      await pb.runTimers();
      rec("THE CONTROL: the second mod's card offers the fix too", /id="mhFixDup"/.test(pb.panelHtml()), pb.card());
      const recheckB = pb.hold((u) => u.startsWith("/api/map/validate") && u.includes(q(B)));
      const clickB = pb.press("mhFixDup");
      rec("THE CONTROL: the fix answered and its re-check is out, and held", await until(() => !!recheckB.url), recheckB.url);
      await pb.switchTo(CLEAN);
      const checkClean = pb.hold((u) => u.startsWith("/api/map/validate") && u.includes(q(CLEAN)));
      await pb.runTimers();   // the clean mod's check starts; its map check is held, so its card says "checking…"
      rec("THE CONTROL: the clean mod's check is out, and held", !!checkClean.url && /checking/.test(pb.card().head), [checkClean.url, pb.card()]);
      await recheckB.release();   // the replaced re-check draws nothing; the fix adds its note
      await clickB;
      await checkClean.release();   // the clean mod's check draws its card
      await pb.settle();
      const hb = text(pb.panelHtml());
      rec("THE CONTROL: the card shows the clean mod's verdict", /Good to launch/.test(pb.card().head), pb.card());
      rec("⭐⭐⭐ the fix's note was not wiped by that card: it is under it, led by the name of the mod it wrote",
        hb.includes("On dup_mod_b, which you switched away from: Removed 1 stray duplicate block(s)."), hb.slice(-400));
      rec("THE CONTROL: the fix ran on that mod", !fs.existsSync(path.join(B, "history", "states", "2-restored.txt")) && tree(CLEAN) === CLEAN_TREE);

      console.log("   THE CONTROL: with no switch, the note is under the mod's own card, as it always was");
      const C = mkDupMod("dup_mod_c");
      const pc = openPage(BASE, C);
      await pc.load();
      await pc.runTimers();
      await pc.press("mhFixDup");
      await pc.settle();
      const hc = text(pc.panelHtml());
      rec("THE CONTROL: the note is there, with no other mod's name before it",
        hc.includes("Removed 1 stray duplicate block(s).") && !/which you switched away from/.test(hc) && pc.selectedText() === "dup_mod_c", hc.slice(-300));
      rec("THE CONTROL: …under the mod's own re-checked card, which no longer reports the duplicate", !/State id 2 is defined in 2 files/.test(hc), pc.card());

      // (bug pass 5, a follow-up) A HELD NOTE IS WORDED WHEN IT IS DRAWN. Its lead was decided when the fix answered, and the card it lands
      // under only when the newest check draws: switched away and back before that, the note under the mod's own card, with that mod
      // selected, said "which you switched away from" (c); made while its mod was selected and drawn after a switch, it went under the
      // other mod's card with no name (d). THE BACK-OUT: the lead decided when the note is made fails (c)'s and (d)'s ⭐ checks.
      console.log("   (c) switched away and back while the fix's re-check is out: the note under the mod's own card has no lead");
      const D = mkDupMod("dup_mod_d");
      const pd = openPage(BASE, D);
      await pd.load();
      await pd.runTimers();
      const recheckD = pd.hold((u) => u.startsWith("/api/map/validate") && u.includes(q(D)));
      const clickD = pd.press("mhFixDup");
      rec("THE CONTROL: the fix answered and its re-check is out, and held", await until(() => !!recheckD.url), recheckD.url);
      await pd.switchTo(CLEAN);
      const checkCleanD = pd.hold((u) => u.startsWith("/api/map/validate") && u.includes(q(CLEAN)));
      await pd.runTimers();
      rec("THE CONTROL: the clean mod's check is out, and held", !!checkCleanD.url, checkCleanD.url);
      await recheckD.release();   // the replaced re-check draws nothing; the fix makes its note while the clean mod is selected
      await clickD;
      await pd.switchTo(D);
      await pd.runTimers();       // the fixed mod's own check runs and draws its card
      await checkCleanD.release();
      await pd.settle();
      const hd = text(pd.panelHtml());
      rec("THE CONTROL: the fixed mod is selected again and its own re-checked card is on screen, without the duplicate",
        pd.selectedText() === "dup_mod_d" && !/State id 2 is defined in 2 files/.test(hd) && !/checking/.test(pd.card().head), [pd.selectedText(), pd.card()]);
      rec("⭐⭐ the note is under it, with no 'which you switched away from': that mod is the one selected",
        hd.includes("Removed 1 stray duplicate block(s).") && !/which you switched away from/.test(hd), hd.slice(-400));

      console.log("   (d) made while its mod is selected, drawn after a switch: the note under the other mod's card is led by its mod's name");
      const E = mkDupMod("dup_mod_e");
      const pe = openPage(BASE, E);
      await pe.load();
      await pe.runTimers();
      const recheckE = pe.hold((u) => u.startsWith("/api/map/validate") && u.includes(q(E)));
      const clickE = pe.press("mhFixDup");
      rec("THE CONTROL: the fix answered and its re-check is out, and held", await until(() => !!recheckE.url), recheckE.url);
      await pe.switchTo(CLEAN);
      const checkCleanE = pe.hold((u) => u.startsWith("/api/map/validate") && u.includes(q(CLEAN)));
      await pe.runTimers();
      await pe.switchTo(E);
      const recheckE2 = pe.hold((u) => u.startsWith("/api/map/validate") && u.includes(q(E)));
      await pe.runTimers();       // the fixed mod's newest check is out, and held: the note will wait for it
      rec("THE CONTROL: the newest check, of the fixed mod, is out and held", !!checkCleanE.url && !!recheckE2.url, [checkCleanE.url, recheckE2.url]);
      await recheckE.release();   // the fix makes its note while its own mod is selected; a newer check has not drawn, so it is held
      await clickE;
      await pe.switchTo(CLEAN);
      await pe.runTimers();       // the clean mod's check runs and draws its card; the held note goes under it
      await recheckE2.release();
      await checkCleanE.release();
      await pe.settle();
      const he = text(pe.panelHtml());
      rec("THE CONTROL: the clean mod is selected and its card says Good to launch", pe.selectedText() === "clean_mod" && /Good to launch/.test(pe.card().head), [pe.selectedText(), pe.card()]);
      rec("⭐⭐ the note under that card is led by the name of the mod it wrote",
        he.includes("On dup_mod_e, which you switched away from: Removed 1 stray duplicate block(s)."), he.slice(-400));
      rec("THE CONTROL: the fix ran on that mod, and the clean mod is untouched", !fs.existsSync(path.join(E, "history", "states", "2-restored.txt")) && tree(CLEAN) === CLEAN_TREE);
    }
  } catch (e) {
    console.error(e);
    fails.push("threw: " + e.message);
  } finally {
    try { server.closeAllConnections(); } catch (_) { /* older node */ }
    server.close();
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp: left to the OS */ }
  }
  if (fails.length) fails.forEach((f) => console.log("   FAILED: " + f));
  console.log("\n" + (fails.length ? "FAILED " + fails.length + "/" + checks : "PASSED " + checks + "/" + checks));
  process.exitCode = fails.length || checks < 70 ? 1 : 0;
})();
