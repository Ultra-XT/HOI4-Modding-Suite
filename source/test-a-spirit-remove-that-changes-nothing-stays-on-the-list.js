// #gated-spirit-remove-is-a-silent-no-op — A REMOVE THAT CHANGED NOTHING LEFT THE SPIRIT OFF THE LIST AND SAID "SAVED".
//
// Country Setup lists every spirit a country's history grants before its first dated block, also the ones inside a
// conditional block (`if = { limit = { has_dlc = … } add_ideas = { … } }`; the base game's Sweden has five) or in a
// second top-level add_ideas. Its ✕ Remove cannot take those out: /api/history/set-startup answers
// { ok: true, unchanged: true } with a refWarning saying where the line is, and writes nothing. Save Details read only
// `noop` and `error`, so it advanced its baseline over the spirit (the list read "4 spirits" while the file still
// granted five, until the country was opened again) and said "Country details saved successfully!". When the same
// Save changed a technology, that dialog arrived after the write-note surface had put up the server's note, and
// replaced it (a dialog closes whatever dialog is open), so "saved successfully" was all the modder read.
//
// Now a spirit whose Remove wrote nothing — `unchanged`, or `noop` (the mod has no history file of its own for the
// country) — goes back on the list where it was, and Save Details leaves "saved successfully" unsaid. The page does
// not show the refWarning itself: loading-overlay.js is the one place that shows it.
//
// Pinned by running the page's own functions (cut out of public/country-setup.js) in a vm against the real server, on
// a Sweden-shaped fixture, an Italy-shaped one (a second top-level add_ideas), a country the mod does not own, and,
// where the base game is installed, a copy of its Sweden (read-only, copied into the test's own mod). A real Remove of
// a top-level spirit still writes and still says "saved successfully". Back-out controls are variants of the page's
// source made in memory: without the put-back, and without the message rule.
//
// Binds port 0 (the OS picks it), so it claims none. Its app data (testlib-own-app-data.js, loaded first), home, game
// user folder, Documents, mods folder, an empty Workshop and a stand-in game folder are temp folders of its own.
"use strict";
require("./testlib-own-app-data.js"); // FIRST: before anything of Nova's decides where its app data is
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");

const GAME = "D:/SteamLibrary/steamapps/common/Hearts of Iron IV";
const GAME_SWE = path.join(GAME, "history", "countries", "SWE - Sweden.txt");
const HAVE_SWE = fs.existsSync(path.join(GAME, "hoi4.exe")) && fs.existsSync(GAME_SWE);
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-keptspirit-"));
// Without the game, a folder holding a stand-in hoi4.exe (what marks a game folder) so HOI4_ROOT is honoured, and
// NOVA_TEST_GAME_DETECTION keeps the server from looking for a game anywhere else on the machine. The installed game
// is only ever read.
const STAND_IN = path.join(ROOT, "game");
Object.assign(process.env, {
  NOVA_HOME_DIR: path.join(ROOT, "home"), HOI4_USER_DIR: path.join(ROOT, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(ROOT, "Documents"),
  HOI4_MODS_ROOT: path.join(ROOT, "mods"), HOI4_WORKSHOP_ROOT: path.join(ROOT, "workshop"),
  HOI4_ROOT: HAVE_SWE ? GAME : STAND_IN, NOVA_TEST_GAME_DETECTION: "off",
});
for (const d of ["home", "hoi4-user", "Documents", "mods", "workshop", "game"]) fs.mkdirSync(path.join(ROOT, d), { recursive: true });
fs.writeFileSync(path.join(STAND_IN, "hoi4.exe"), "a stand-in, not the game");
// Without the game: a country only the stand-in has a history file for, so a mod's Remove of its spirit is declined.
fs.mkdirSync(path.join(STAND_IN, "history", "countries"), { recursive: true });
fs.writeFileSync(path.join(STAND_IN, "history", "countries", "NOO - Noown.txt"), "capital = 1\nadd_ideas = {\n\tnoo_spirit\n}\n", "utf8");
const { createApp } = require("./server.js");
const { maskJsComments, maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700)));
  if (!ok) fails.push(label);
};

function mkMod(name, files) {
  const dir = path.join(ROOT, "mods", name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "descriptor.mod"), `name="${name}"\nsupported_version="1.20.*"\n`, "utf8");
  for (const [rel, body] of Object.entries(files || {})) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    if (Buffer.isBuffer(body)) fs.writeFileSync(path.join(dir, rel), body); else fs.writeFileSync(path.join(dir, rel), body, "utf8");
  }
  return dir;
}
const IDEAS = "ideas = {\n\tcountry = {\n" + ["swe_plain", "swe_gated", "swe_gated_two", "ita_first", "ita_second", "noo_spirit"].map((id) => `\t\t${id} = { }\n`).join("") + "\t}\n}\n";
// Sweden's shape: a top-level block, then a DLC gate with spirits of its own (CRLF, as the base game's files often are).
const SWE_TEXT = [
  "capital = 1",
  "add_ideas = {",
  "\tswe_plain",
  "}",
  "if = {",
  "\tlimit = { has_dlc = \"Arms Against Tyranny\" }",
  "\tadd_ideas = {",
  "\t\tswe_gated",
  "\t\tswe_gated_two",
  "\t}",
  "}",
  "1939.1.1 = {",
  "\tadd_political_power = 10",
  "}",
  "",
].join("\r\n");
// Italy's shape: a second top-level add_ideas, which the writer does not edit.
const ITA_TEXT = "capital = 1\nadd_ideas = {\n\tita_first\n}\nset_research_slots = 3\nadd_ideas = {\n\tita_second\n}\n";

// ── The page's own functions, run in a vm with a stub DOM ─────────────────────────────────────────────────
// Each is cut out of public/country-setup.js where the CODE declares it (not a comment or a string), at its own closing
// brace, counted in text whose comments and literals are blanked (testlib-strip-comments.js jsBodyAt).
const CS_RAW = fs.readFileSync(path.join(__dirname, "public", "country-setup.js"), "utf8").replace(/\r\n/g, "\n");
function pageParts(src) {
  const lits = maskJsLiterals(src), code = maskJsComments(src);
  const fn = (name) => {
    const m = new RegExp("(?:async\\s+)?function\\s+" + name + "\\s*\\(").exec(lits);
    const body = m && jsBodyAt(lits, m.index);
    return body ? code.slice(m.index, body[1] + 1) : "";
  };
  const constant = (name) => {
    const m = new RegExp("\\bconst\\s+" + name + "\\s*=").exec(lits);
    if (!m) return "";
    for (let i = m.index, depth = 0; i < lits.length; i++) {
      const c = lits[i];
      if (c === "(" || c === "{" || c === "[") depth++;
      else if (c === ")" || c === "}" || c === "]") depth--;
      else if (c === ";" && depth === 0) return code.slice(m.index, i + 1);
    }
    return "";
  };
  return { fn, constant };
}
// statPercentToSend: what saveCountryDetails sends for the Stability and War support boxes (#a-rounded-stat-box-is-not-an-edit).
const PAGE_FNS = ["stripLoc", "escapeAttr", "spiritIconHtml", "loadCountrySpirits", "renderSpirits", "renderSpiritsElsewhere",
  "addSpirit", "setSpiritStatus", "removeSpirit", "flushStagedStartup", "statPercentToSend", "saveCountryDetails"];
function pageScript(src) {
  const { fn, constant } = pageParts(src);
  const fns = PAGE_FNS.map((n) => [n, fn(n)]);
  const consts = ["SPIRIT_SHIELD", "spiritsChanged"].map((n) => [n, constant(n)]);
  const missing = [...fns, ...consts].filter(([, t]) => !t).map(([n]) => n);
  return {
    missing,
    text: [
      "\"use strict\";",
      // countryLoadGen: the page's generation for a country's loads (#a-mod-switch-carries-the-open-item-into-the-next-mod), which
      // loadCountrySpirits reads; nothing here picks another country, so it stays where the page starts it.
      "let currentSpirits = [], savedSpirits = [], spiritsElsewhere = [], spiritsMaybe = [], currentTechs = [], savedTechs = [], locMap = {}, picMap = {}, countryLoadGen = 0;",
      ...consts.map(([, t]) => t),
      ...fns.map(([, t]) => t),
      "globalThis.__page = { loadCountrySpirits, removeSpirit, flushStagedStartup, saveCountryDetails,",
      "  stageTechChange() { savedTechs = ['tech_a']; currentTechs = []; },",
      "  get current() { return currentSpirits; }, get saved() { return savedSpirits; } };",
    ].join("\n"),
  };
}
function makeEl() {
  const el = { className: "", textContent: "", value: "", disabled: false, style: { cssText: "" }, children: [], dataset: {}, _html: "" };
  Object.defineProperty(el, "innerHTML", { get() { return el._html; }, set(v) { el._html = String(v); el.children = []; } });
  el.appendChild = (c) => { el.children.push(c); return c; };
  el.querySelectorAll = (sel) => sel !== ".cs-spirit-remove" ? [] : el.children.flatMap((ch) =>
    [...String(ch._html || "").matchAll(/<button class="cs-spirit-remove" data-id="([^"]*)"/g)].map((m) => ({ dataset: { id: m[1] }, addEventListener() {} })));
  return el;
}
// `srv` stands in for nothing: every request goes to the real server, except the details write, which answers as the
// server does for a save with no notes (this test is about the spirits, and must not write the country's details).
function openPage(src, tag, mod, srv) {
  const sent = [];
  const alerts = [];
  let cleaned = 0;
  const list = makeEl();
  const field = () => Object.assign(makeEl(), { value: "" });
  const ctx = {
    console, URLSearchParams,
    document: { createElement: () => makeEl(), getElementById: () => null },
    spiritsList: list, spiritCountEl: makeEl(), filePath: makeEl(), fileStatus: makeEl(), fileBar: { style: {} }, addInput: { value: "" },
    csResearchSlots: field(), csStability: field(), csWarSupport: field(), csConvoys: field(), csRulingParty: field(),
    csElectionsAllowed: field(), csLastElection: field(), csElectionFrequency: field(), saveDetailsBtn: makeEl(),
    popularityInputs: () => [], loadCountryDetails: async () => {},
    getActiveModPath: () => mod, selectedTag: tag,
    nbAlert: (m, t) => alerts.push(String(t || "") + " | " + String(m)), csMarkDirty: () => {}, csMarkClean: () => { cleaned++; },
    saveCountryTechs: async () => true,
    fetch: async (url, opts) => {
      const u = String(url);
      if (!u.startsWith("/api/history/country-spirits")) sent.push(opts && opts.body ? JSON.parse(opts.body) : { url: u });
      if (u === "/api/history/save-country-details") return { ok: true, status: 200, json: async () => ({ ok: true }) };
      return fetch(srv.base + u, opts);
    },
  };
  vm.createContext(ctx);
  const script = pageScript(src);
  vm.runInContext(script.text, ctx);
  const rows = () => list.children.filter((c) => /cs-spirit-row/.test(c.className));
  const idOf = (r) => (/<div class="cs-spirit-id">([^<]*)<\/div>/.exec(r._html) || [])[1];
  return {
    page: ctx.__page, sent, alerts, cleaned: () => cleaned, missing: script.missing,
    shownIds: () => rows().map(idOf), count: () => ctx.spiritCountEl.textContent,
  };
}
function listen(make) {
  return new Promise((resolve, reject) => {
    const s = make().listen(0, "127.0.0.1", () => resolve({
      base: `http://127.0.0.1:${s.address().port}`,
      stop: () => { try { s.closeAllConnections(); } catch (_) {} s.close(); },
    }));
    s.on("error", reject);
  });
}

const SAID_SAVED = (P) => P.alerts.some((a) => /Country details saved successfully!/.test(a));
// The page's source as it is, and two back-out variants of it, each anchored so a missing anchor fails loudly.
const PUT_BACK = /\n    if \(keptBack\.length\) \{\n[\s\S]*?\n      renderSpirits\(\);\n    \}\n/;
const MESSAGE_RULE = "} else if (allWritten && !putBack.length) {";
const VARIANTS = {
  fix: CS_RAW,
  noPutBack: CS_RAW.replace(PUT_BACK, "\n"),
  noMessageRule: CS_RAW.split(MESSAGE_RULE).join("} else if (allWritten) {"),
};

// One Save of one country: load its list, take `remove` off it, maybe stage a technology change too, and Save Details.
async function oneSave(srv, variant, tag, mod, file, remove, withTech) {
  const fp = file ? path.join(mod, "history", "countries", file) : "";
  const before = fp ? fs.readFileSync(fp) : null;
  const P = openPage(VARIANTS[variant], tag, mod, srv);
  await P.page.loadCountrySpirits(tag);
  const listed = [...P.page.current];
  for (const id of remove) P.page.removeSpirit(id);
  if (withTech) P.page.stageTechChange();
  await P.page.saveCountryDetails();
  // The write-note surface's 60 ms beat is not modelled here; nothing below waits on it.
  return {
    P, listed,
    removals: P.sent.filter((b) => b && b.itemType === "spirit" && b.active === false).map((b) => b.itemId),
    unchangedFile: fp ? Buffer.compare(fs.readFileSync(fp), before) === 0 : true,
    after: fp ? fs.readFileSync(fp, "utf8") : "",
  };
}

(async () => {
  let srv = null;
  try {
    srv = await listen(createApp);
    const P0 = openPage(VARIANTS.fix, "SWE", "", srv);
    rec("every page function this drives was found in public/country-setup.js", P0.missing.length === 0, P0.missing);
    rec("the back-out variant without the put-back differs from the page (its anchor was found)", VARIANTS.noPutBack !== VARIANTS.fix, String(PUT_BACK));
    rec("the back-out variant without the message rule differs from the page (its anchor was found)", VARIANTS.noMessageRule !== VARIANTS.fix, MESSAGE_RULE);

    const fresh = (name, text, file) => mkMod(name, { "common/ideas/nua.txt": IDEAS, ...(text ? { [`history/countries/${file}`]: text } : {}) });
    let n = 0;
    const swe = () => fresh("swe" + (++n), SWE_TEXT, "SWE - Sweden.txt");

    console.log("\n[1] Sweden's shape: Remove a spirit inside the DLC gate, and Save Details");
    {
      const r = await oneSave(srv, "fix", "SWE", swe(), "SWE - Sweden.txt", ["swe_gated"], false);
      rec("the page lists the gated spirit with a Remove (the case this is about)", r.listed.includes("swe_gated"), r.listed);
      rec("the Remove went to the server", r.removals.length === 1 && r.removals[0] === "swe_gated", r.P.sent);
      rec("…which wrote nothing: the file is byte-identical", r.unchangedFile, r.after);
      rec("⭐ the spirit is back on the list the page edits", r.P.page.current.includes("swe_gated"), r.P.page.current);
      rec("…in the baseline the next Save diffs against", r.P.page.saved.includes("swe_gated"), r.P.page.saved);
      rec("…in its place, so the list reads as it did", JSON.stringify(r.P.page.current) === JSON.stringify(r.listed), { listed: r.listed, now: r.P.page.current });
      rec("…and on screen", r.P.shownIds().includes("swe_gated"), r.P.shownIds());
      rec("…and counted", /^3 spirits/.test(r.P.count()), r.P.count());
      rec("⭐ \"Country details saved successfully!\" is not said", !SAID_SAVED(r.P), r.P.alerts);
      rec("…and the page does not show the server's note itself (loading-overlay.js does)", !r.P.alerts.some((a) => /still granted|nothing was removed/i.test(a)), r.P.alerts);
      rec("…and nothing is left staged, so the page goes clean", r.P.cleaned() === 1, r.P.cleaned());
    }

    console.log("\n[2] the same Remove with a technology change in the same Save (the case the note was lost in)");
    {
      const r = await oneSave(srv, "fix", "SWE", swe(), "SWE - Sweden.txt", ["swe_gated"], true);
      rec("the file is byte-identical", r.unchangedFile, r.after);
      rec("⭐ the spirit is back on the list", r.P.page.current.includes("swe_gated") && r.P.shownIds().includes("swe_gated"), r.P.page.current);
      rec("⭐ \"Country details saved successfully!\" is not said, so it cannot close the note", !SAID_SAVED(r.P), r.P.alerts);
    }

    console.log("\n[3] Italy's shape: a spirit in a second top-level add_ideas");
    {
      const mod = fresh("ita", ITA_TEXT, "ITA - Italy.txt");
      const r = await oneSave(srv, "fix", "ITA", mod, "ITA - Italy.txt", ["ita_second"], false);
      rec("the page lists it with a Remove", r.listed.includes("ita_second"), r.listed);
      rec("…the Remove wrote nothing", r.removals.length === 1 && r.unchangedFile, { sent: r.P.sent, after: r.after });
      rec("⭐ …so it is back on the list, and \"saved successfully\" is not said", r.P.page.current.includes("ita_second") && !SAID_SAVED(r.P), { now: r.P.page.current, alerts: r.P.alerts });
    }

    console.log("\n[4] a country the mod has no history file for: the Remove is declined (noop)");
    {
      const mod = fresh("noown", "", "");
      // The game's own country: Sweden when the base game is installed, else the stand-in's.
      const [tag, spirit] = HAVE_SWE ? ["SWE", ""] : ["NOO", "noo_spirit"];
      const peek = openPage(VARIANTS.fix, tag, mod, srv);
      await peek.page.loadCountrySpirits(tag);
      const target = spirit || peek.page.current[0] || "";
      const r = await oneSave(srv, "fix", tag, mod, "", [target], true);
      rec(`the page lists the game's spirit (${tag}: ${target})`, !!target && r.listed.includes(target), r.listed);
      rec("the page says why, as before", r.P.alerts.some((a) => /Spirit not removed/.test(a)), r.P.alerts);
      rec("⭐ the spirit is back on the list", r.P.page.current.includes(target), r.P.page.current);
      rec("⭐ …and \"saved successfully\" does not close that note, even with a technology saved beside it", !SAID_SAVED(r.P), r.P.alerts);
      rec("…and the mod was given no history file", !fs.existsSync(path.join(mod, "history", "countries")), null);
    }

    console.log("\n[5] a real Remove still removes, and still says so");
    {
      const mod = swe();
      const r = await oneSave(srv, "fix", "SWE", mod, "SWE - Sweden.txt", ["swe_plain"], false);
      rec("the file changed", !r.unchangedFile, null);
      rec("…the spirit's line is gone from its block, and the gate is as it was", !/\tswe_plain\r\n/.test(r.after) && r.after.includes("\t\tswe_gated\r\n\t\tswe_gated_two\r\n"), r.after);
      rec("…it is off the list", !r.P.page.current.includes("swe_plain") && !r.P.page.saved.includes("swe_plain"), r.P.page.current);
      rec("…and \"Country details saved successfully!\" is said", SAID_SAVED(r.P), r.P.alerts);
      // Both at once: the real one goes, the gated one comes back, and the Save does not claim a plain success.
      const r2 = await oneSave(srv, "fix", "SWE", swe(), "SWE - Sweden.txt", ["swe_plain", "swe_gated"], false);
      rec("removing a top-level and a gated spirit together: the first goes, the second comes back",
        !r2.P.page.current.includes("swe_plain") && r2.P.page.current.includes("swe_gated") && !r2.unchangedFile, r2.P.page.current);
      rec("…and \"saved successfully\" is not said", !SAID_SAVED(r2.P), r2.P.alerts);
    }

    console.log("\n[6] the base game's own Sweden");
    if (!HAVE_SWE) console.log("  SKIP — the base game is not installed at " + GAME + ", so its Sweden was not tried");
    else {
      const mod = fresh("realswe", fs.readFileSync(GAME_SWE), "SWE - Sweden.txt");
      const r = await oneSave(srv, "fix", "SWE", mod, "SWE - Sweden.txt", ["neutrality_idea"], true);
      rec("the page lists neutrality_idea (granted inside a has_dlc gate) with a Remove", r.listed.includes("neutrality_idea"), r.listed);
      rec("…its Remove writes nothing", r.removals.includes("neutrality_idea") && r.unchangedFile, r.P.sent);
      rec("⭐ …it is back on the list, and \"saved successfully\" is not said", r.P.page.current.includes("neutrality_idea") && !SAID_SAVED(r.P), { now: r.P.page.current, alerts: r.P.alerts });
    }

    console.log("\n[back-out] without the put-back, the spirit drops off the list again");
    {
      const r = await oneSave(srv, "noPutBack", "SWE", swe(), "SWE - Sweden.txt", ["swe_gated"], false);
      rec("BACK-OUT: the file is still byte-identical (the control is the page, not the server)", r.unchangedFile, null);
      rec("BACK-OUT: …and the spirit is off the list although the file still grants it (the check above bites)", !r.P.page.current.includes("swe_gated") && !r.P.shownIds().includes("swe_gated"), r.P.page.current);
    }
    console.log("\n[back-out] without the message rule, \"saved successfully\" is said over the Remove that did nothing");
    {
      const r = await oneSave(srv, "noMessageRule", "SWE", swe(), "SWE - Sweden.txt", ["swe_gated"], true);
      rec("BACK-OUT: the spirit is still put back (only the message rule is out)", r.P.page.current.includes("swe_gated"), r.P.page.current);
      rec("BACK-OUT: …and \"Country details saved successfully!\" is said (the check above bites)", SAID_SAVED(r.P), r.P.alerts);
    }
  } catch (e) {
    rec("HARNESS", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    if (srv) srv.stop();
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  // The failures first and the count last, so the tail a runner shows always carries the count.
  if (fails.length) { console.log(""); fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
  console.log(`\n=== a spirit remove that changes nothing stays on the list: ${checks} checks, ${fails.length} failed ===`);
})();
