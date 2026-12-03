// ⛔ #remove-tech-copies-the-base-file — A RESEARCH CLICK THAT CHANGES NOTHING COPIES NOTHING INTO THE MOD, AND SAYS SO.
//
// Research's "Start a country with this tech researched" posts /api/technologies/set-country-tech. Its writer,
// writeCountryTechnologies, starts with ensureCountryHistoryFileInMod, which copies the country's inherited history file into
// the mod BEFORE it works out that nothing changes. Measured at 8cb806bb (triage 1.0.8, a2) on a mod holding only its
// descriptor: Remove of a tech Germany does not have — the button was on screen for every tech (#a-hidden-button-is-hidden) —
// answered 200 {ok:true}, the mod gained history/countries/GER - Germany.txt byte-identical to the game's, and the page said
// '✓ Removed "fighter2" from GER.'. That copy is a full override: from then on it hides every change the base game or a base
// mod makes to Germany's history. The same no-change copy came from Add of a tech the file already grants, from either click
// on a tech it grants only in a dated or DLC-gated block (which the writer will not touch), and a remove for a tag with no
// history at all minted one. /api/history/set-startup has long answered a remove from a country the mod does not own with
// noop; this caller never adopted it. And on the page, Characters' Remove said "✓ Removed from TAG" over set-startup's own
// noop and unchanged answers.
//
// Held here, on a fixture base game of the test's own (found through NOVA_TEST_GAME_DETECTION, nothing of this machine's):
//   1. every no-change click on a country the mod does not own answers ok + noop (with the writer's own note where it has one)
//      and leaves the mod without a history file — sending exactly what research.js's setGranted sends. That note no longer ends
//      "Edit the history file directly": nothing was copied, so the only file there is the base game's (review of 1.0.8);
//   2. CONTROL: the clicks that do change something still copy the file and edit it (remove a top-level tech, add a new one);
//   3. in the mod's own file a remove of a tech it does not grant says noop and writes nothing, and the rest is as before;
//   4. the page: research.js's bridge (lifted out and run on a stub DOM) says "nothing to remove" / "nothing to add" for noop;
//      characters.js's setRecruit says "Nothing was removed" for noop and unchanged, each with its own reason. They are two facts
//      (review 2 of 1.0.8): on noop the mod has no file of its own and the history it inherits still recruits the character, which
//      is why Remove was offered at all; "GER's history in your mod does not recruit this character" said the opposite. Run against
//      this test's own server too, where the game's Germany recruits one;
//   5. and since Remove now really hides until a check says the country has the tech (#a-hidden-button-is-hidden), the bridge
//      checks when the country list fills and when the sidebar shows another tech, lets the newest check win, and does not let
//      a check overwrite a click's answer;
//   6. an add-on whose base mod holds Germany's history under ANOTHER name, so HOI4 loads the game's Germany as well: an Add of
//      what only the game's file grants copied the base mod's file into the add-on whole and said "dated or DLC-gated block"
//      (the review's probe, which predates 1.0.8). It is a noop now, naming the game's file. CONTROLS: where the game's file
//      does not load — history/countries replaced, or the base mod's file named as the game's — the same Add is a real write.
//      And a tech that file grants only in a dated or DLC-gated block is not "already there" (review 2 of 1.0.8): at the 1936
//      start, or without that DLC, the country lacks it, so the note says where it is granted and that Nova won't add it.
// No fixed port (listen(0)); every file is in this test's own mkdtemp folder.
"use strict";
// ⛔ #a-test-that-chooses-a-game-keeps-it-to-itself — FIRST: this file's server is handed a game of its own, so its app data is
// its own too (the disk caches it writes are keyed by that fixture game).
require("./testlib-own-app-data.js");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const T = fs.mkdtempSync(path.join(os.tmpdir(), "nova-tech-noop-"));
for (const [k, sub] of [["NOVA_HOME_DIR", "home"], ["HOI4_USER_DIR", "hoi4-user"], ["NOVA_DOCUMENTS_DIR", "Documents"], ["HOI4_MODS_ROOT", "mods"]]) {
  process.env[k] = path.join(T, sub);
  fs.mkdirSync(process.env[k], { recursive: true });
}
// #a-bare-test-run-writes-into-the-real-app-data — the rest of the sandbox, decided as safe-write.js loads.
require("./safe-write.js");
const { maskJsLiterals, stripJsComments, jsBodyAt } = require("./testlib-strip-comments.js");

const fails = [];
let checks = 0;
function rec(label, cond, detail) {
  checks++;
  if (cond) console.log("  ok   " + label);
  else {
    fails.push(label);
    console.log("  FAIL " + label + (detail === undefined ? "" : "  -> " + String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600)));
  }
}
const write = (p, text) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p; };
const sha = (p) => { try { return crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex"); } catch (_) { return null; } };

// ── the base game: Steam's library as detection reads it, with one country history in vanilla's own shape (BOM, CRLF, a
// commented top-level block, a DLC gate in the head, a dated block) and the technologies it names.
const STEAM = path.join(T, "Steam");
const GAME = path.join(STEAM, "steamapps", "common", "Hearts of Iron IV");
write(path.join(GAME, "hoi4.exe"), "MZ");
write(path.join(GAME, "launcher-settings.json"), JSON.stringify({ gameId: "hoi4", rawVersion: "v1.19.4.1", version: "v1.19.4.1" }));
write(path.join(STEAM, "steamapps", "appmanifest_394360.acf"), '"AppState"\n{\n\t"appid"\t\t"394360"\n\t"installdir"\t\t"Hearts of Iron IV"\n}\n');
fs.mkdirSync(path.join(STEAM, "steamapps", "workshop", "content", "394360"), { recursive: true });
const TECHS = ["infantry_weapons", "tech_support", "dlc_tech", "gw_artillery", "fighter2"];
write(path.join(GAME, "common", "technologies", "fixture.txt"), "technologies = {\n" + TECHS.map((id, i) =>
  `\t${id} = {\n\t\tresearch_cost = 1\n\t\tstart_year = 1936\n\t\tfolder = { name = infantry_folder position = { x = ${i} y = 0 } }\n\t}\n`).join("") + "}\n");
write(path.join(GAME, "common", "country_tags", "00_countries.txt"), 'GER = "countries/Germany.txt"\n');
write(path.join(GAME, "common", "countries", "Germany.txt"), "graphical_culture = western_european_gfx\ncolor = { 1 2 3 }\n");
const GER_NAME = "GER - Germany.txt";
// …and it recruits one character, for Characters' Remove (4.).
const GAME_GER = write(path.join(GAME, "history", "countries", GER_NAME), "\uFEFF" + [
  "capital = 64", "", "# Starting tech", "set_technology = {", "\tinfantry_weapons = 1", "\ttech_support = 1", "}", "",
  "if = {", '\tlimit = { has_dlc = "La Resistance" }', "\tset_technology = { dlc_tech = 1 }", "}", "",
  "recruit_character = GER_probe", "",
  "1939.1.1 = {", "\tset_technology = {", "\t\tgw_artillery = 1", "\t}", "}", "",
].join("\r\n"));
const GAME_GER_SHA = sha(GAME_GER);

let n = 0;
/** A fresh mod for each click, holding only its descriptor (or, with `ownGer`, a copy of the game's Germany). */
function makeMod(ownGer) {
  const dir = path.join(process.env.HOI4_MODS_ROOT, `case${++n}`);
  write(path.join(dir, "descriptor.mod"), `version="1.0"\nname="Case ${n}"\nsupported_version="1.19.*"\n`);
  if (ownGer) {
    fs.mkdirSync(path.join(dir, "history", "countries"), { recursive: true });
    fs.copyFileSync(GAME_GER, path.join(dir, "history", "countries", GER_NAME));
  }
  return dir;
}
const historyFiles = (mod) => { try { return fs.readdirSync(path.join(mod, "history", "countries")); } catch (_) { return []; } };

// ── four base mods for the add-on cases (6.), each holding Germany's history: a top-level tech_support and gw_artillery in a
// 1939.1.1 block. "Base Reich" names it "GER - Reich.txt", so HOI4 loads the game's "GER - Germany.txt" beside it; "Base Alone"
// does too but replaces history/countries, so the game's does not load; "Base Same" names it as the game does, replacing it.
// "Base Lean" is Base Reich with no dated block, so the game's 1939.1.1 is the only place gw_artillery is granted.
const toPosix = (p) => p.split(path.sep).join("/");
const REICH_NAME = "GER - Reich.txt";
const BASE_GER_TEXT = ["capital = 64", "", "set_technology = {", "\ttech_support = 1", "}", "", "1939.1.1 = {", "\tset_technology = {", "\t\tgw_artillery = 1", "\t}", "}", ""].join("\n");
function makeBase(folder, name, fileName, extra = "", text = BASE_GER_TEXT) {
  const dir = path.join(process.env.HOI4_MODS_ROOT, folder);
  write(path.join(dir, "descriptor.mod"), `version="1.0"\nname="${name}"\n${extra}supported_version="1.19.*"\n`);
  write(path.join(process.env.HOI4_MODS_ROOT, `${folder}.mod`), `version="1.0"\nname="${name}"\npath="${toPosix(dir)}"\n${extra}supported_version="1.19.*"\n`);
  return write(path.join(dir, "history", "countries", fileName), text);
}
const BASE_FILES = [
  makeBase("base_reich", "Base Reich", REICH_NAME),
  makeBase("base_alone", "Base Alone", REICH_NAME, 'replace_path="history/countries"\n'),
  makeBase("base_same", "Base Same", GER_NAME),
  makeBase("base_lean", "Base Lean", REICH_NAME, "", ["capital = 64", "", "set_technology = {", "\ttech_support = 1", "}", ""].join("\n")),
];
const BASE_SHAS = BASE_FILES.map(sha).join();
/** A fresh add-on of `baseName`, holding only its descriptor (or, with `ownCopyOf`, its own copy of that file). */
function makeAddon(baseName, ownCopyOf) {
  const dir = path.join(process.env.HOI4_MODS_ROOT, `case${++n}`);
  write(path.join(dir, "descriptor.mod"), `version="1.0"\nname="Case ${n}"\ndependencies={\n\t"${baseName}"\n}\nsupported_version="1.19.*"\n`);
  if (ownCopyOf) {
    fs.mkdirSync(path.join(dir, "history", "countries"), { recursive: true });
    fs.copyFileSync(ownCopyOf, path.join(dir, "history", "countries", path.basename(ownCopyOf)));
  }
  return dir;
}

delete process.env.HOI4_ROOT;
process.env.NOVA_TEST_GAME_DETECTION = `steam=${STEAM}`;
// …and the fixture library's own Workshop folder, named outright rather than left to be found beside the game.
process.env.HOI4_WORKSHOP_ROOT = path.join(STEAM, "steamapps", "workshop", "content", "394360");
const { createApp } = require("./server.js");

// ── the page's code, lifted out of public/*.js as it ships and run on a stub DOM ────────────────────────────────────────────
function lift(file, name) {
  const src = fs.readFileSync(path.join(__dirname, "public", file), "utf8");
  const bare = maskJsLiterals(src);
  const hits = [...bare.matchAll(new RegExp(`\\bfunction\\s+${name}\\s*\\(`, "g"))];
  if (hits.length !== 1) throw new Error(`${file}: ${hits.length} definitions of ${name}()`);
  const body = jsBodyAt(bare, hits[0].index);
  if (!body) throw new Error(`${file}: no body for ${name}()`);
  return src.slice(hits[0].index, body[1] + 1);
}
function stubEl(id, init) {
  const on = {};
  return Object.assign({
    id, value: "", textContent: "", checked: false, disabled: false, title: "", style: { display: "", color: "" },
    options: [], classList: { contains: () => false, add() {}, remove() {}, toggle() {} },
    addEventListener(type, fn) { (on[type] = on[type] || []).push(fn); },
    fire(type) { for (const fn of on[type] || []) fn({ type, target: this, preventDefault() {} }); },
  }, init || {});
}
const tick = async (k = 6) => { for (let i = 0; i < k; i++) await new Promise((r) => setImmediate(r)); };
/** fetch for the stub page: answers by route, each answer released when the test says so (or at once). */
function stubFetch(answer) {
  const calls = [];
  const fn = (url, opts) => {
    const call = { url: String(url), body: opts && opts.body ? JSON.parse(opts.body) : null };
    calls.push(call);
    return new Promise((resolve) => {
      const send = (json, status = 200) => resolve({ ok: status < 400, status, json: async () => json });
      const a = answer(call);
      if (a && typeof a.then === "function") a.then((j) => send(j)); else send(a);
    });
  };
  fn.calls = calls;
  return fn;
}
const deferred = () => { let resolve; const p = new Promise((r) => { resolve = r; }); p.resolve = resolve; return p; };
/** For the page run against the real server: wait until `cond` holds, or give up after `ms`. */
const until = async (cond, ms = 10000) => { const end = Date.now() + ms; while (!cond() && Date.now() < end) await new Promise((r) => setTimeout(r, 10)); return cond(); };

/** research.js initTechCountryBridge, as it ships, on a stub DOM. GER has the techs in "has"; a status answer for a tech in "held"
 *  waits until the test releases it; set-country-tech answers whatever "post" says. */
function researchBridge(has) {
  const code = lift("research.js", "initTechCountryBridge");
  const els = {
    techCountrySelect: stubEl("techCountrySelect"), techGrantBtn: stubEl("techGrantBtn"),
    techRevokeBtn: stubEl("techRevokeBtn", { style: { display: "none", color: "" } }), // research.html ships it hidden
    techGrantStatus: stubEl("techGrantStatus"), techId: stubEl("techId", { value: "t1" }), countryTechResearched: stubEl("countryTechResearched"),
  };
  const b = { els, held: new Map(), post: { ok: true, techs: [] }, alerts: [], researched: new Set(["t1"]), sidebarHook: null };
  b.fetch = stubFetch((call) => {
    if (/country-tech-status/.test(call.url)) {
      const t = new URL("http://x" + call.url).searchParams.get("techId");
      const a = { active: !!has.get(t) };
      return b.held.has(t) ? b.held.get(t).then(() => a) : a;
    }
    if (/set-country-tech/.test(call.url)) return b.post;
    return {};
  });
  const env = {
    document: { getElementById: (id) => els[id] || null },
    window: { NovaCountryPicker: { populate: async (sel) => { sel.value = "GER"; return []; } } },
    fetch: b.fetch, getModPath: () => "C:/mods/probe", nbAlert: (m) => b.alerts.push(m),
    countryResearchedTechs: b.researched, activeCountryTag: "GER", selectedTechId: "t1",
    // the real updateSidebar hands the hook the tech it now shows
    updateSidebar: () => { if (b.sidebarHook) b.sidebarHook(els.techId.value); },
  };
  const hookOf = new Function(...Object.keys(env), "let refreshTechCountryBridge = null;\n" + code + "\ninitTechCountryBridge();\nreturn () => refreshTechCountryBridge;")(...Object.values(env));
  b.hook = () => hookOf();
  b.statusCalls = () => b.fetch.calls.filter((c) => /country-tech-status/.test(c.url)).length;
  b.line = () => els.techGrantStatus.textContent;
  b.shown = () => els.techRevokeBtn.style.display !== "none";
  b.state = () => ({ line: b.line(), display: els.techRevokeBtn.style.display });
  return b;
}

(async () => {
  let srv = null;
  try {
    srv = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.once("error", rej); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    // ⭐ SEND WHAT THE CLIENT SENDS — research.js setGranted: { tag, techId: t, active, modPath: getModPath() }
    const click = (mod, techId, active, tag = "GER") => fetch(base + "/api/technologies/set-country-tech", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tag, techId, active, modPath: mod }),
    }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    // …and refreshStatus: GET country-tech-status?tag=&techId=&modPath=
    const status = (mod, techId, tag = "GER") => fetch(`${base}/api/technologies/country-tech-status?tag=${encodeURIComponent(tag)}&techId=${encodeURIComponent(techId)}&modPath=${encodeURIComponent(mod)}`)
      .then((r) => r.json()).catch((e) => ({ error: String(e) }));

    console.log("\n[CONTROL] the fixture: the game is the test's own, and its Germany grants what the cases below assume");
    {
      const g = await fetch(base + "/api/settings/game-folder").then((r) => r.json()).catch(() => ({}));
      rec("Nova uses the fixture game found in the fixture Steam library", g.found === true && path.resolve(String(g.path || "")).toLowerCase() === path.resolve(GAME).toLowerCase(), g);
      const m = makeMod(false);
      const st = {};
      for (const t of TECHS) st[t] = (await status(m, t)).active;
      rec("country-tech-status, read through a mod without its own Germany: starts with the top-level, gated and dated techs, not fighter2",
        st.infantry_weapons === true && st.tech_support === true && st.dlc_tech === true && st.gw_artillery === true && st.fighter2 === false, st);
    }

    console.log("\n1. ⭐⭐⭐ a click that changes nothing, on a country the mod does not own: ok + noop, and NO history file in the mod");
    const noCopyIn = async (mod, label, techId, active, expectNote, tag = "GER") => {
      const r = await click(mod, techId, active, tag);
      const files = historyFiles(mod);
      const b = r.body || {};
      const note = String(b.note || "");
      rec(`${label}: answers ok, noop`, r.status === 200 && b.ok === true && b.noop === true && !b.error, r);
      rec(`…⭐⭐⭐ and the mod still has no history/countries file (it had none)`, files.length === 0,
        { files, sameBytesAsTheGame: files.includes(GER_NAME) && sha(path.join(mod, "history", "countries", GER_NAME)) === GAME_GER_SHA });
      if (expectNote) {
        rec(`…and says what the writer would have said: ${expectNote.source}`, expectNote.test(note) && (b.unmanagedTechs || []).includes(techId), b);
        // ⭐ #remove-tech-copies-the-base-file (review) — "Edit the history file directly" was true when the click had just copied the
        // file into the mod. Nothing is copied now, so that file is the inherited one, outside the mod.
        rec("…⭐ and, nothing having been copied, says so, and does not send the modder to edit the inherited file directly",
          !/Edit the history file directly/i.test(note) && /(your mod has no copy of it, and Nova made none|Nothing was copied into your mod)\./.test(note), note);
      } else {
        rec("…with no note (there is nothing the writer cannot manage)", !b.note && !b.unmanagedTechs, b);
      }
      return b;
    };
    const noCopy = (label, techId, active, expectNote, tag = "GER") => noCopyIn(makeMod(false), label, techId, active, expectNote, tag);
    // …the dated and gated notes name the file they are in: the base game's, which the mod has no copy of.
    const inGame = "That history is the base game's \"GER - Germany\\.txt\": your mod has no copy of it, and Nova made none\\. To change that block, your mod would need its own copy of the file, which replaces the original entirely\\.$";
    await noCopy("⭐ Remove fighter2, which Germany does not have (the triage's probe)", "fighter2", false, null);
    await noCopy("Remove gw_artillery, granted only inside 1939.1.1", "gw_artillery", false, new RegExp(`dated or DLC-gated block in GER's history.*it stays granted\\. ${inGame}`));
    await noCopy("Remove dlc_tech, granted only behind the La Resistance gate", "dlc_tech", false, new RegExp(`dated or DLC-gated block in GER's history.*it stays granted\\. ${inGame}`));
    await noCopy("Add infantry_weapons, which the file already grants at the top level", "infantry_weapons", true, null);
    await noCopy("Add gw_artillery, already granted inside 1939.1.1", "gw_artillery", true, new RegExp(`dated or DLC-gated block in GER's history.*it was already there and nothing changed\\. ${inGame}`));
    await noCopy("Remove for a tag with no history anywhere (nothing to mint)", "fighter2", false, null, "ZZZ");
    {
      const r = await click(makeMod(false), "fighter2", false);
      rec("…and the noop answer lists what the inherited file grants (sorted), as the writer's answer did",
        JSON.stringify((r.body || {}).techs) === JSON.stringify(["dlc_tech", "gw_artillery", "infantry_weapons", "tech_support"]), r.body);
    }
    rec("(the game's own Germany was never touched)", sha(GAME_GER) === GAME_GER_SHA, sha(GAME_GER));

    console.log("\n2. [CONTROL] a click that does change something still makes the mod's own copy, and edits it");
    {
      const mod = makeMod(false);
      const r = await click(mod, "infantry_weapons", false);
      const p = path.join(mod, "history", "countries", GER_NAME);
      const t = fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
      rec("Remove infantry_weapons (top level, inherited): ok, and not noop", r.status === 200 && r.body && r.body.ok && !r.body.noop && !r.body.note, r);
      rec("…the mod now has its own Germany, without infantry_weapons", historyFiles(mod).join() === GER_NAME && t !== "" && !/\binfantry_weapons\s*=/.test(t), t.slice(0, 200));
      rec("…keeping tech_support, the gate, the dated block and the BOM",
        /\btech_support\s*=\s*1/.test(t) && /has_dlc = "La Resistance"[\s\S]*dlc_tech = 1/.test(t) && /1939\.1\.1 = \{[\s\S]*gw_artillery = 1/.test(t) && t.charCodeAt(0) === 0xfeff, t);
      const s = await status(mod, "infantry_weapons");
      rec("…and the page's check now says Germany does not start with it", s.active === false, s);
    }
    {
      const mod = makeMod(false);
      const r = await click(mod, "fighter2", true);
      const p = path.join(mod, "history", "countries", GER_NAME);
      const t = fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
      rec("Add fighter2 (new): ok, and not noop", r.status === 200 && r.body && r.body.ok && !r.body.noop && !r.body.note, r);
      rec("…the mod's own Germany grants it at the top level, beside the techs it inherited",
        /set_technology = \{[^}]*fighter2 = 1[^}]*\}/.test(t) && /\binfantry_weapons = 1/.test(t) && /1939\.1\.1 = \{[\s\S]*gw_artillery = 1/.test(t), t);
    }

    console.log("\n3. in the mod's own Germany: a remove of a tech it does not grant writes nothing and says noop; the rest as before");
    {
      const mod = makeMod(true);
      const p = path.join(mod, "history", "countries", GER_NAME);
      const before = sha(p);
      const r = await click(mod, "fighter2", false);
      rec("Remove fighter2: ok, noop, no note", r.status === 200 && r.body && r.body.ok && r.body.noop === true && !r.body.note, r);
      rec("…and the file is byte-for-byte as it was", sha(p) === before, { before, after: sha(p) });
      const d = await click(mod, "gw_artillery", false);
      rec("Remove gw_artillery (dated): the writer's note, as before — the file is the mod's own, so edit it directly — and the file as it was",
        /^"gw_artillery" is granted inside a dated or DLC-gated block in GER's history, which Nova won't rewrite — so it stays granted\. Edit the history file directly to change it\.$/.test(String((d.body || {}).note || "")) && sha(p) === before, d.body);
      const k = await click(mod, "tech_support", false);
      const t = fs.readFileSync(p, "utf8");
      rec("[CONTROL] Remove tech_support: removed, and not noop", k.body && k.body.ok && !k.body.noop && !/\btech_support\s*=/.test(t) && /\binfantry_weapons = 1/.test(t), { body: k.body, t });
    }

    console.log("\n4. the page says what happened: nothing to remove, nothing to add — not \"✓ Removed\"");
    {
      const b = researchBridge(new Map([["t1", true]]));
      await tick();
      b.els.techId.value = "t5";
      b.post = { ok: true, noop: true, techs: [] };
      b.els.techRevokeBtn.fire("click"); await tick();
      rec("⭐⭐ research.js: a noop remove says the country does not start with the tech — nothing to remove — not \"✓ Removed\"",
        /^GER does not start with "t5" — nothing to remove\.$/.test(b.line()) && !b.shown(), b.state());
      const sent = b.fetch.calls.filter((c) => /set-country-tech/.test(c.url)).pop();
      rec("…having sent what the page sends", !!sent && JSON.stringify(sent.body) === JSON.stringify({ tag: "GER", techId: "t5", active: false, modPath: "C:/mods/probe" }), sent && sent.body);
      rec("…the page's own list of GER's techs is left alone, and no alert", b.researched.has("t1") && b.researched.size === 1 && b.alerts.length === 0, { researched: [...b.researched], alerts: b.alerts });
      b.post = { ok: true, noop: true, techs: [] };
      b.els.techGrantBtn.fire("click"); await tick();
      rec("⭐ a noop add says GER already starts with it — nothing to add — and shows Remove", /^GER already starts with "t5" researched — nothing to add\.$/.test(b.line()) && b.shown(), b.state());
      b.els.techId.value = "t1";
      b.post = { ok: true, techs: [] };
      b.els.techRevokeBtn.fire("click"); await tick();
      rec("[CONTROL] a real removal still says ✓ Removed, and takes the tech out of the page's list", /^✓ Removed "t1" from GER\.$/.test(b.line()) && !b.researched.has("t1"), { line: b.line(), researched: [...b.researched] });
      b.post = { ok: true, techs: [], note: "\"t1\" is granted inside a dated or DLC-gated block in GER's history, which Nova won't rewrite — so it stays granted. Edit the history file directly to change it." };
      b.els.techRevokeBtn.fire("click"); await tick();
      rec("[CONTROL] a note still comes first, with its alert", /stays granted/.test(b.line()) && b.alerts.length === 1, { line: b.line(), alerts: b.alerts });
    }
    // ⭐ review 2 of 1.0.8 — set-startup's two no-change answers are two facts. `noop`: the mod has no history file of its own for the
    // country. Remove is offered only once a check said the country recruits the character, and with no file of the mod's own that
    // check is startup-status, which reads the history the mod inherits — so that history still recruits it. `unchanged`: the mod's
    // own file has no recruit_character line for it. One sentence ("GER's history in your mod does not recruit this character")
    // served both, and under "✓ Already part of GER." it said the opposite of what the game does.
    const NOOP_LINE = /^Nothing was removed — your mod has no history file of its own for GER\. GER recruits this character in the history your mod inherits \(the base game's or a base mod's\), and Nova does not copy that whole file into your mod to take one line out\.$/;
    const UNCHANGED_LINE = /^Nothing was removed — GER's history in your mod does not recruit this character\.$/;
    {
      // characters.js initRecruitBridge, as it ships: its Remove posts /api/history/set-startup.
      const code = lift("characters.js", "initRecruitBridge");
      const els = {
        recruitCountrySelect: stubEl("recruitCountrySelect", { value: "GER", options: [{ value: "GER" }] }), recruitAddBtn: stubEl("recruitAddBtn"),
        recruitRemoveBtn: stubEl("recruitRemoveBtn"), recruitStatus: stubEl("recruitStatus"), chToken: stubEl("chToken", { value: "GER_probe" }),
      };
      let answer = {};
      const doFetch = stubFetch((call) => (/set-startup/.test(call.url) ? answer : /character-countries/.test(call.url) ? { tags: ["GER"] } : { active: true }));
      const env = { $: (id) => els[id] || null, modPath: () => "C:/mods/probe", fetch: doFetch, window: { NovaCountryPicker: { populate: async () => [] } }, setTimeout, clearTimeout };
      new Function(...Object.keys(env), `let recruitRefresh = null;\n${code}\ninitRecruitBridge();`)(...Object.values(env));
      await tick();
      const line = () => els.recruitStatus.textContent;
      for (const [label, a, want] of [
        ["noop (your mod has no history file for GER; the one it inherits still recruits the character)", { ok: true, noop: true }, NOOP_LINE],
        ["unchanged (your mod's own GER has no recruit_character line to take out)", { ok: true, unchanged: true }, UNCHANGED_LINE],
      ]) {
        answer = a;
        els.recruitRemoveBtn.fire("click"); await tick();
        const sent = doFetch.calls.filter((c) => /set-startup/.test(c.url)).pop();
        rec(`characters.js: Remove answered ${label} says nothing was removed, and why, not "✓ Removed from GER"`, want.test(line()), line());
        rec("…having sent what the page sends", !!sent && JSON.stringify(sent.body) === JSON.stringify({ tag: "GER", itemId: "GER_probe", itemType: "character", active: false, modPath: "C:/mods/probe" }), sent && sent.body);
      }
      answer = { ok: true };
      els.recruitRemoveBtn.fire("click"); await tick();
      rec("[CONTROL] characters.js: a real removal still says ✓ Removed from GER", /^✓ Removed from GER\.$/.test(line()), line());
      // ⛔ #an-add-the-inherited-history-has-copies-it — an Add answered `unchanged` wrote nothing either: the history already recruits
      // the character. This CONTROL held "✓ GER now recruits" for it, which was the old line; test-an-add-the-inherited-history-has-copies-nothing.js
      // holds both of the new ones (the mod's own history, and the one it inherits).
      answer = { ok: true, unchanged: true };
      els.recruitAddBtn.fire("click"); await tick();
      rec("[CONTROL] …and an add the mod's own file already had says so, and that nothing was written", /^GER's history in your mod already recruits this character\. Nothing was written\.$/.test(line()), line());
      answer = { ok: true };
      els.recruitAddBtn.fire("click"); await tick();
      rec("[CONTROL] …while a real add is reported as recruited", /^✓ GER now recruits this character at game start\.$/.test(line()), line());
    }
    {
      // ⭐⭐ …and the review's probe: the same page against this test's own server. The game's Germany recruits GER_probe; the mod holds
      // only its descriptor. Picking GER says "✓ Already part of GER." and offers Remove; Remove writes nothing and must say why.
      const mod = makeMod(false);
      const code = lift("characters.js", "initRecruitBridge");
      const els = {
        recruitCountrySelect: stubEl("recruitCountrySelect", { value: "GER", options: [{ value: "GER" }] }), recruitAddBtn: stubEl("recruitAddBtn"),
        recruitRemoveBtn: stubEl("recruitRemoveBtn", { style: { display: "none", color: "" } }), // characters.html ships it hidden
        recruitStatus: stubEl("recruitStatus"), chToken: stubEl("chToken", { value: "GER_probe" }),
      };
      const env = { $: (id) => els[id] || null, modPath: () => mod, fetch: (u, o) => fetch(base + u, o), window: { NovaCountryPicker: { populate: async () => [] } }, setTimeout, clearTimeout };
      new Function(...Object.keys(env), `let recruitRefresh = null;\n${code}\ninitRecruitBridge();`)(...Object.values(env));
      const line = () => els.recruitStatus.textContent;
      const shown = () => els.recruitRemoveBtn.style.display !== "none";
      await until(() => /^Not part of any country yet/.test(line()));
      els.recruitCountrySelect.fire("change");
      await until(() => /^✓ Already part of GER\./.test(line()));
      rec("[CONTROL] the page against the server: picking GER says it already recruits the character (its inherited history does), and offers Remove",
        /^✓ Already part of GER\.$/.test(line()) && shown(), { line: line(), shown: shown() });
      els.recruitRemoveBtn.fire("click");
      await until(() => /^(Nothing was removed|✓|Failed)/.test(line()));
      rec("⭐⭐ …Remove writes nothing, and the page says the mod has no file of its own and the inherited history still recruits the character",
        NOOP_LINE.test(line()) && historyFiles(mod).length === 0, { line: line(), files: historyFiles(mod) });
      rec("…and Remove stays offered, since GER still recruits the character", shown(), els.recruitRemoveBtn.style.display);
    }

    console.log("\n5. #a-hidden-button-is-hidden — Remove really hides now, so the bridge must say what the country has for the tech SHOWN");
    {
      const b = researchBridge(new Map([["t1", true], ["t2", false], ["t3", true], ["t4", false], ["t5", true]]));
      await tick();
      rec("research.js: when the country list fills, the bridge checks the tech shown — Remove appears for a country that has it",
        b.statusCalls() === 1 && b.shown() && /GER starts with this tech/.test(b.line()), { calls: b.fetch.calls.map((c) => c.url), ...b.state() });
      const hook = b.hook();
      b.sidebarHook = hook;
      rec("…and it hands the sidebar a hook (refreshTechCountryBridge)", typeof hook === "function", typeof hook);
      if (typeof hook === "function") {
        b.els.techId.value = "t2"; hook("t2"); await tick();
        rec("…the sidebar shows t2, which GER lacks: checked again, the line clears and Remove hides", b.statusCalls() === 2 && !b.shown() && b.line() === "", b.state());
        hook("t2"); await tick();
        rec("…the same tech again asks nothing", b.statusCalls() === 2, b.statusCalls());
        // The newest check wins: t3's (has it) answer is held, t4's (lacks it) comes back first.
        b.held.set("t3", deferred());
        b.els.techId.value = "t3"; hook("t3"); await tick();
        b.els.techId.value = "t4"; hook("t4"); await tick();
        b.held.get("t3").resolve(); b.held.delete("t3"); await tick();
        rec("…⭐ and an older check that comes back late does not overwrite the newer one (t4: no Remove)", !b.shown() && b.line() === "", b.state());
        // A click while a check is on its way: the click's answer stands.
        b.held.set("t5", deferred());
        b.els.techId.value = "t5"; hook("t5"); await tick();
        b.post = { ok: true, noop: true, techs: [] };
        b.els.techRevokeBtn.fire("click"); await tick();
        b.held.get("t5").resolve(); b.held.delete("t5"); await tick();
        rec("…⭐ and a check that was already on its way does not overwrite a click's answer",
          /^GER does not start with "t5" — nothing to remove\.$/.test(b.line()) && !b.shown(), b.state());
        // A real removal of the tech the tree shows: the click's line survives the sidebar refresh it triggers.
        b.els.techId.value = "t1"; hook("t1"); await tick();
        const before = b.statusCalls();
        b.post = { ok: true, techs: [] };
        b.els.techRevokeBtn.fire("click"); await tick();
        rec("…and the sidebar refresh that follows a real removal does not ask again or wipe its \"✓ Removed\"",
          b.statusCalls() === before && /^✓ Removed "t1" from GER\.$/.test(b.line()), { calls: b.statusCalls() - before, line: b.line() });
      }
      // The sidebar really calls the hook when it fills the tech id, and the page declares it before anything can use it.
      const rj = stripJsComments(fs.readFileSync(path.join(__dirname, "public", "research.js"), "utf8"));
      const us = rj.indexOf("function updateSidebar(");
      const fill = us === -1 ? -1 : rj.indexOf("techIdEl.value = tech.id;", us);
      const nextFn = us === -1 ? -1 : rj.indexOf("\n  function ", us + 10);
      const callAt = fill === -1 ? -1 : rj.indexOf("refreshTechCountryBridge(tech.id)", fill);
      rec("research.js: updateSidebar calls refreshTechCountryBridge(tech.id) once it has filled the tech id",
        fill !== -1 && callAt !== -1 && (nextFn === -1 || callAt < nextFn), { us, fill, callAt, nextFn });
      const decl = [...rj.matchAll(/\blet\s+refreshTechCountryBridge\s*=\s*null\s*;/g)].map((m) => m.index);
      const initCall = rj.indexOf("initTechCountryBridge();");
      rec("…and declares it once, at the top of the page's closure (before initTechCountryBridge() runs)",
        decl.length === 1 && initCall !== -1 && decl[0] < initCall && decl[0] < us, { decl, initCall, us });
    }

    console.log("\n6. ⭐ an add-on whose base mod holds Germany's history under another name: HOI4 loads the game's Germany as well");
    {
      const mod = makeAddon("Base Reich");
      const st = await status(mod, "infantry_weapons");
      const ct = await fetch(`${base}/api/technologies/country-techs?tag=GER&modPath=${encodeURIComponent(mod)}`).then((r) => r.json()).catch((e) => ({ error: String(e) }));
      rec("[CONTROL] the add-on's Germany is the base mod's, which lacks infantry_weapons, while country-techs has it from the game's own file",
        st.active === false && (ct.fromGame || []).includes("infantry_weapons"), { st, fromGame: ct.fromGame });
    }
    // The writer counts what the game's file grants as inherited and never writes it, so these clicks change nothing either.
    const beside = (active) => new RegExp(`^"infantry_weapons" is granted by the base game's "GER - Germany\\.txt", which HOI4 loads as well as GER's "GER - Reich\\.txt" because the two are named differently — so ${active ? "it was already there and nothing changed" : "it stays granted"}\\. Nothing was copied into your mod\\.$`);
    await noCopyIn(makeAddon("Base Reich"), "⭐⭐ Add infantry_weapons, which only the game's own Germany grants (the review's probe)", "infantry_weapons", true, beside(true));
    await noCopyIn(makeAddon("Base Reich"), "Remove infantry_weapons, the same tech: it stays granted (not \"does not start with it\")", "infantry_weapons", false, beside(false));
    await noCopyIn(makeAddon("Base Reich"), "Remove gw_artillery, granted only inside the base mod's own 1939.1.1", "gw_artillery", false,
      /^"gw_artillery" is granted inside a dated or DLC-gated block in GER's history, which Nova won't rewrite — so it stays granted\. That history is "GER - Reich\.txt" from a mod yours depends on: your mod has no copy of it, and Nova made none\./);
    await noCopyIn(makeAddon("Base Reich"), "Add tech_support, which the base mod's Germany grants at the top level", "tech_support", true, null);
    // ⭐ review 2 of 1.0.8 — what the game's Germany grants only behind a gate or in a dated block is NOT "already there": at the 1936
    // start, or without La Resistance, Germany lacks it. The writer still will not write it (its `inherited`), so these clicks change
    // nothing either, and the note says where the tech is granted and that Nova won't add it at the top level.
    const besideGated = (techId, active, who = "GER's") => new RegExp(`^"${techId}" is granted only inside a dated or DLC-gated block of the base game's "GER - Germany\\.txt", which HOI4 loads as well as ${who} "GER - Reich\\.txt" because the two are named differently`
      + (active ? "\\. Nova won't grant at the top level a tech that file already grants, so nothing changed\\." : " — so it stays granted\\.")
      + (who === "GER's" ? " Nothing was copied into your mod\\." : "") + "$");
    for (const [label, baseName, techId, active] of [
      ["⭐⭐ Add dlc_tech, which only the game's Germany grants, behind its La Resistance gate", "Base Reich", "dlc_tech", true],
      ["⭐⭐ Add gw_artillery on a Base Lean add-on, where only the game's own 1939.1.1 grants it", "Base Lean", "gw_artillery", true],
      ["Remove dlc_tech, the same gated tech: it stays granted behind the gate", "Base Reich", "dlc_tech", false],
    ]) {
      const b = await noCopyIn(makeAddon(baseName), label, techId, active, besideGated(techId, active));
      if (active) rec("…⭐ and does not say the tech was already there", !/already there/.test(String(b.note || "")), b.note);
    }
    rec("(the base mods' Germanys and the game's were never touched)", BASE_FILES.map(sha).join() === BASE_SHAS && sha(GAME_GER) === GAME_GER_SHA);

    console.log("\n6b. [CONTROL] where the game's Germany does not load, an Add of what only it grants is a real Add: copied and written");
    for (const [label, baseName, fileName] of [
      ["Base Alone replaces history/countries", "Base Alone", REICH_NAME],
      ["Base Same names its Germany as the game does, replacing the game's", "Base Same", GER_NAME],
      ["Base Reich, adding fighter2, which nothing grants", "Base Reich", REICH_NAME],
    ]) {
      const mod = makeAddon(baseName);
      const tech = /fighter2/.test(label) ? "fighter2" : "infantry_weapons";
      const r = await click(mod, tech, true);
      const p = path.join(mod, "history", "countries", fileName);
      const t = fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
      rec(`${label}: Add ${tech} answers ok, not noop, no note`, r.status === 200 && r.body && r.body.ok && !r.body.noop && !r.body.note, r);
      rec(`…and the add-on's own copy of the base mod's Germany grants it at the top level, beside tech_support and the dated block`,
        historyFiles(mod).join() === fileName && new RegExp(`set_technology = \\{[^}]*\\b${tech} = 1[^}]*\\}`).test(t) && /\btech_support = 1/.test(t)
          && /1939\.1\.1 = \{[\s\S]*gw_artillery = 1/.test(t), { files: historyFiles(mod), t });
    }

    console.log("\n6c. in the add-on's own Germany (named as the base mod's): the writer's note says which file grants the tech");
    {
      const mod = makeAddon("Base Reich", BASE_FILES[0]);
      const p = path.join(mod, "history", "countries", REICH_NAME);
      const before = sha(p);
      const r = await click(mod, "infantry_weapons", true);
      rec("Add infantry_weapons: the note names the game's Germany, not a dated or DLC-gated block, and the file is as it was",
        /^"infantry_weapons" is granted by the base game's "GER - Germany\.txt", which HOI4 loads as well as your mod's "GER - Reich\.txt" because the two are named differently — so it was already there and nothing changed\.$/.test(String((r.body || {}).note || ""))
          && sha(p) === before, { body: r.body, unchanged: sha(p) === before });
      const g = await click(mod, "dlc_tech", true);
      rec("⭐ Add dlc_tech, which only the game's Germany grants, behind a gate: the note says so, not \"already there\", and the file is as it was",
        besideGated("dlc_tech", true, "your mod's").test(String((g.body || {}).note || "")) && sha(p) === before, { body: g.body, unchanged: sha(p) === before });
      const d = await click(mod, "gw_artillery", false);
      rec("[CONTROL] Remove gw_artillery, in the add-on's own dated block: the in-mod note as before (edit the file directly)",
        /^"gw_artillery" is granted inside a dated or DLC-gated block in GER's history, which Nova won't rewrite — so it stays granted\. Edit the history file directly to change it\.$/.test(String((d.body || {}).note || ""))
          && sha(p) === before, d.body);
    }

    console.log(`\n=== a tech click that changes nothing copies nothing: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
  } catch (e) {
    console.error("HARNESS ERROR", e && e.stack ? e.stack.split("\n").slice(0, 10).join("\n") : e);
    process.exitCode = 1;
  } finally {
    try { if (srv) { srv.closeAllConnections(); srv.close(); } } catch (_) {}
    try { fs.rmSync(T, { recursive: true, force: true, maxRetries: 3 }); } catch (_) {}
  }
})();
