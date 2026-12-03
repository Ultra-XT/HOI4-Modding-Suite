// ⛔ #a-mod-switch-carries-the-open-item-into-the-next-mod — WHAT WAS OPEN IN ONE MOD IS NEVER SAVED INTO THE NEXT.
//
// Four makers kept what they had open when the header's mod selector changed. The unsaved-work guard asks only about a
// form that was EDITED, and an opened, untouched one is not, so the switch went through without a word and Save then
// wrote the first mod's item into the second:
//   • National Spirits: the spirit, with `sourceRoot` naming the mod just left — the second mod gained an ideas file and a
//     localisation file holding it, under "Successfully saved";
//   • Designers & Companies: the company, as a rename (`previousId`) of a company the second mod never had;
//   • Characters: the character, into the file of the same name in the second mod (a fork's own character rewritten);
//   • Research: the queue Save sends — a deletion queued in the first mod deleted the second mod's own technology of the
//     same name. A country switch the user agreed to as "discard" kept that queue too, in the same mod.
// The Event and Decision makers already emptied their editors on a switch (clearEventEditorForModSwitch,
// clearDecisionEditorForModSwitch); these now do the same. The in-flight halves go with it, on every one of these pages:
// a spirit, a picture, the countries an item starts with, a list or a tree still loading for the mod just left is dropped
// instead of landing on the new mod's page, where the next Save would have written it.
//
// Pinned through the real pages (public/ideas.js, mio-editor.js, characters.js, owner-bridge.js, research.js, events.js,
// decisions.js in headless Chromium), so every request is the page's own. Each case gets a fresh pair of mods, A and B,
// where B has its own items of the same names in files of the same names (a fork), and holds:
//   1. Spirits: open A's spirit, switch to B: the editor is empty, Save posts nothing and says why, A and B byte-identical;
//   2. Spirits: a spirit still opening when the switch happens does not land in the emptied editor;
//   3. Spirits: A's spirit's picture and the countries that start with it, still loading at the switch, do not land either,
//      and a new spirit then saved in B is granted to no country;
//   4. Spirits: A's list still loading when the switch happens does not land over B's;
//   5. Designers: the same as 1 for a company, directly and by way of the Spirits tab;
//   6. Characters: the same for a character ("Add to country" offers B's countries, not A's, and none when B has none), and
//      for A's list still loading;
//   7. Research: two deletions queued in A, then a switch to B: Ctrl+Z while B's tree loads and after brings none back, and
//      Save in B sends no deletion;
//   8. Research: A's tree still loading at the switch is not drawn over B's;
//   9. Research: a deletion, then a country switch agreed to as discard: Save sends no deletion;
//  10. Research: a Save still writing holds a mod switch until it is done, and lands in the mod it started in;
//  11. Events and Decisions: the editors were already emptied (the control); now neither list still loading for A lands
//      over B's, and an event's countries arriving after the switch fire nothing in B;
//  12. BACK-OUT: each guard taken out on its own (the page patched in memory): its check above fails.
// And the pages' own lists and trees while the next mod's are on their way (B's answer held, as a big mod's takes seconds):
//  13. Events and Decisions: A's list does not stay on screen to be clicked, nor come back through the search: a card clicked
//      there filled the emptied editor with A's item, and Save wrote it into B;
//  14. Research: A's tree does not stay to be searched and opened, the form shows no tech, and Save Changes refuses until B's
//      tree is drawn: an A tech opened and edited there went into B's file of the same name;
//  15. Country Setup: A's MSA details and A's ideologies, arriving after B's own MSA has opened, do not land on it, and an edit
//      to two popularities changes only those two lines in B's file (B's slots, stability and extra ideology stay);
//  16. BACK-OUT for 13-15, the same way as 12.
// Every folder is this test's own mkdtemp sandbox (a stand-in game, the app data, the mods root), and every request goes
// to this test's own server, on a port the system picks. Without playwright the pages cannot run, and the test fails
// rather than pass on nothing.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

// Every folder Nova reads or writes is this test's own, set BEFORE server.js loads, which reads them as it loads.
const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-mod-switch-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), USER = path.join(SBX, "hoi4-user");
const GAME = path.join(SBX, "game"), WS = path.join(SBX, "workshop");
for (const d of [APP, MODS, USER, GAME, WS, path.join(SBX, "home"), path.join(SBX, "Documents")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: USER, NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"),
  HOI4_MODS_ROOT: MODS, HOI4_WORKSHOP_ROOT: WS, HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
// The server logs every request it answers; thousands of those lines would bury this test's own.
{ const log = console.log; console.log = (...a) => { if (typeof a[0] === "string" && a[0].startsWith("[API REQUEST]")) return; log(...a); }; }
const { createApp } = require("./server.js");
const { snapshot, diffSnap } = require("./testlib-research-save.js");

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
const lf = (lines) => lines.join("\n") + "\n";
const BOM = "﻿";
const norm = (p) => fwd(String(p || "")).replace(/\/+$/, "").toLowerCase();
// A 1x1 picture, answered for every base-game picture the pages ask for (see session()).
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

// ── The fixture: A and B, where B is a fork — its own character, company and technologies of the same names in files of
// the same names, so a write from A's editor into B shows as a change to a file B already had.
const chars = (name, cost, trait) => lf([
  "characters = {", "\tMSW_char = {", "\t\tname = MSW_char", "\t\tportraits = {", "\t\t\tcivilian = {", "\t\t\t\tlarge = GFX_portrait_unknown",
  "\t\t\t}", "\t\t}", "\t\tadvisor = {", "\t\t\tslot = political_advisor", "\t\t\tidea_token = MSW_char_advisor", `\t\t\tcost = ${cost}`,
  `\t\t\ttraits = { ${trait} }`, "\t\t}", "\t}", "}",
]);
const org = (cat, tag) => lf([
  "MSW_org = {", `\tallowed = { original_tag = ${tag} }`, "\ticon = GFX_idea_generic_tank_manufacturer_1",
  `\tequipment_type = { ${cat} }`, "\tresearch_categories = { CAT_armor }", "}",
]);
const tech = (id, cost, x, y) => [
  `\t${id} = {`, `\t\tresearch_cost = ${cost}`, "\t\tstart_year = 1936", "\t\tfolder = {", "\t\t\tname = infantry_folder",
  `\t\t\tposition = { x = ${x} y = ${y} }`, "\t\t}", "\t\tcategories = { infantry_weapons }", "\t}",
];
const techs = (cost, onlyB) => lf(["technologies = {", ...tech("msw_tech_a", cost, 0, 0), ...tech("msw_tech_b", cost, 2, 2),
  ...(onlyB ? tech("msw_tech_only_b", cost, 4, 4) : []), "}"]);
function mkMod(folder, name, files) {
  const dir = path.join(MODS, folder);
  const desc = `version="1.0"\nname="${name}"\nsupported_version="1.*"\n`;
  put(path.join(dir, "descriptor.mod"), desc);
  put(path.join(MODS, folder + ".mod"), desc + `path="${fwd(dir)}"\n`);
  for (const [rel, text] of Object.entries(files)) put(path.join(dir, ...rel.split("/")), text);
  return dir;
}
function mkPair(tag, { owners = false, bCountry = false, csFork = false } = {}) {
  const A = mkMod(`msw_${tag}_a`, `Switch ${tag} A`, {
    "common/ideas/msw_a_ideas.txt": lf(["ideas = {", "\tcountry = {", "\t\t# A's own spirit", "\t\tMSW_spirit = {", "\t\t\tpicture = generic_morale_bonus",
      "\t\t\tmodifier = {", "\t\t\t\tstability_factor = 0.05", "\t\t\t}", "\t\t}", "\t}", "}"]),
    "common/characters/msw_chars.txt": chars("Alice of A", 150, "silent_workhorse"),
    "common/military_industrial_organization/organizations/msw_mio.txt": org("mio_cat_eq_all_medium_tank", "GER"),
    "common/technologies/msw_techs.txt": techs(1, false),
    // Two countries of its own, so the Research page has a country to switch to.
    "common/country_tags/msw_tags.txt": lf(['MSA = "countries/MSA.txt"', 'MSB = "countries/MSB.txt"']),
    "common/countries/MSA.txt": lf(["color = { 10 20 30 }"]),
    "common/countries/MSB.txt": lf(["color = { 30 20 10 }"]),
    // MSA fires A's event at game start, and (with `owners`) starts with A's spirit, so opening either finds MSA. Only the
    // case that needs it gives the spirit an owner: once the owner chips arrive after a spirit has opened, the Spirit maker
    // counts them as unsaved work (see the concern in this change's notes), and its mod switch then asks to discard.
    // With `csFork`, MSA's own research slots and stability, which B's MSA does not share (see B below).
    "history/countries/MSA - Alpha.txt": lf(["capital = 1", ...(csFork ? ["set_research_slots = 3", "set_stability = 0.5"] : []),
      ...(owners ? ["add_ideas = {", "\tMSW_spirit", "}"] : []), "country_event = { id = mswev.1 days = 5 }"]),
    "history/countries/MSB - Beta.txt": lf(["capital = 2"]),
    "events/msw_events.txt": lf(["add_namespace = mswev", "", "country_event = {", "\tid = mswev.1", "\ttitle = mswev.1.t", "\tdesc = mswev.1.d",
      "\tis_triggered_only = yes", "\toption = {", "\t\tname = mswev.1.a", "\t}", "}"]),
    "common/decisions/categories/msw_categories.txt": lf(["MSW_category = {", "\ticon = generic_decision", "}"]),
    "common/decisions/msw_decisions.txt": lf(["MSW_category = {", "\tMSW_decision = {", "\t\ticon = generic_decision", "\t\tcost = 10",
      "\t\tcomplete_effect = {", "\t\t\tadd_political_power = 1", "\t\t}", "\t}", "}"]),
    "localisation/english/msw_a_l_english.yml": BOM + lf(["l_english:", ' MSW_spirit:0 "A Spirit"', ' MSW_char:0 "Alice of A"',
      ' MSW_org:0 "A Works"', ' mswev.1.t:0 "An Event"', ' mswev.1.d:0 "Of A."', ' mswev.1.a:0 "Fine"', ' MSW_category:0 "A Decisions"',
      ' MSW_decision:0 "A Decision"']),
  });
  const B = mkMod(`msw_${tag}_b`, `Switch ${tag} B`, {
    "common/ideas/msw_b_ideas.txt": lf(["ideas = {", "\tcountry = {", "\t\tMSW_b_spirit = {", "\t\t\tpicture = generic_production_bonus",
      "\t\t\tmodifier = {", "\t\t\t\tpolitical_power_gain = 0.1", "\t\t\t}", "\t\t}", "\t}", "}"]),
    "common/characters/msw_chars.txt": chars("Alice of B", 300, "captain_of_industry"),
    "common/military_industrial_organization/organizations/msw_mio.txt": org("mio_cat_eq_all_light_tank", "ITA"),
    "common/technologies/msw_techs.txt": techs(2, true),
    "localisation/english/msw_b_l_english.yml": BOM + lf(["l_english:", ' MSW_b_spirit:0 "B Spirit"', ' MSW_char:0 "Alice of B"']),
    // With `bCountry`, a country of B's own, as a real game's countries would be: what "Add to country" should offer in B.
    // Without it B has none to offer, and neither has the stand-in game.
    ...(bCountry ? {
      "common/country_tags/msw_b_tags.txt": lf(['MSZ = "countries/MSZ.txt"']),
      "common/countries/MSZ.txt": lf(["color = { 50 60 70 }"]),
      "history/countries/MSZ - Zeta.txt": lf(["capital = 3"]),
    } : {}),
    // With `csFork`, B's own MSA, in a history file of the same name as A's, and one ideology more than the four the stand-in
    // game falls back to, which B's MSA gives a popularity: what Save Details must keep when another popularity is edited.
    ...(csFork ? {
      "common/country_tags/msw_b_fork_tags.txt": lf(['MSA = "countries/MSA.txt"']),
      "common/countries/MSA.txt": lf(["color = { 10 20 30 }"]),
      "history/countries/MSA - Alpha.txt": lf(["capital = 1", "set_research_slots = 5", "set_stability = 0.9", "set_popularities = {",
        "\tdemocratic = 20", "\tfascism = 10", "\tcommunism = 10", "\tneutrality = 50", "\tmsw_ideo = 10", "}"]),
      "common/ideologies/msw_ideologies.txt": lf(["ideologies = {", ...["democratic", "fascism", "communism", "neutrality", "msw_ideo"]
        .flatMap((i) => [`\t${i} = {`, "\t\tcan_host_government_in_exile = yes", "\t}"]), "}"]),
    } : {}),
  });
  return { A, B, snap: () => ({ A: snapshot(A), B: snapshot(B) }) };
}
// What changed in A and in B between two snapshots, as one list of "A: rel" / "B: rel".
const changes = (s0, s1) => ["A", "B"].flatMap((k) => { const d = diffSnap(s0[k], s1[k]); return [...d.changed, ...d.added, ...d.removed].map((r) => `${k}: ${r}`); });
// Every backup Nova keeps lives under the app data; a save that writes nothing takes none.
function backups() {
  const out = [];
  const walk = (d) => { let e = []; try { e = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; } for (const x of e) { const p = path.join(d, x.name); if (x.isDirectory()) walk(p); else if (/backup/i.test(p)) out.push(p); } };
  walk(APP);
  return out.length;
}

// ── The pages, and the fix taken out of them for the back-out ───────────────────────────────────────────────────────
const SRC = (f) => fs.readFileSync(path.join(__dirname, "public", f), "utf8");
const once = (src, from, to) => (src.split(from).length === 2 ? src.replace(from, () => to) : null);
const every = (src, from, to, n) => (src.split(from).length === n + 1 ? src.split(from).join(to) : null);
// `from`, the first time it appears inside the function that starts at `head` (before the function's closing line).
const inFn = (src, head, from, to) => {
  const at = src.indexOf(head);
  const end = at === -1 ? -1 : src.indexOf("\n  }", at);
  const i = at === -1 ? -1 : src.indexOf(from, at);
  return at !== -1 && i !== -1 && i < end && src.indexOf(head, at + 1) === -1 ? src.slice(0, i) + to + src.slice(i + from.length) : null;
};
// Several `once` replacements in a row: null when any of them is missing or ambiguous.
const onceAll = (src, pairs) => pairs.reduce((s, [from, to]) => (s === null ? null : once(s, from, to)), src);
// Each guard of the fix, taken out on its own: the page served this way must fail the check that guard answers for.
const BACKOUT = {
  // 13-15: the list, the tree and the country form while the next mod's answer is on its way.
  eventsNoListClear: onceAll(SRC("events.js"), [
    ["eventsListAwaitsMod = true;", "eventsListAwaitsMod = false;"],
    ['if (list) list.innerHTML = `<div style="padding: 12px; color: #8b949e; font-size: 13px;">Loading events…</div>`;', ""],
    ["    allEvents = [];", ""],
  ]),
  decisionsNoListClear: onceAll(SRC("decisions.js"), [
    ["decisionsListAwaitsMod = true;", "decisionsListAwaitsMod = false;"],
    ['if (list) list.innerHTML = `<div style="padding: 12px; color: #8b949e; font-size: 13px;">Loading decisions…</div>`;', ""],
  ]),
  researchNoTreeClear: once(SRC("research.js"), "clearTreeOfTheModLeft();", "/* backed out */"),
  researchNoSaveWait: once(SRC("research.js"), "if (treeLoadedFor !== activeRoot) {", "if (false) {"),
  researchNeither: onceAll(SRC("research.js"), [["clearTreeOfTheModLeft();", "/* backed out */"], ["if (treeLoadedFor !== activeRoot) {", "if (false) {"]]),
  countryNoGen: every(SRC("country-setup.js"), "if (gen !== countryLoadGen) return;", "", 10),
  countryNoIdeologyGuard: every(SRC("country-setup.js"), "if (getActiveModPath() !== mod) return;", "", 2),
  ideasNoClear: once(SRC("ideas.js"), "clearIdeaEditorForModSwitch();", "/* backed out */"),
  ideasNoGen: every(SRC("ideas.js"), "if (myGen !== ideaLoadGen) return;", "", 3),
  ideasNoListSeq: every(SRC("ideas.js"), "if (seq !== ideaListSeq) return;", "", 3),
  ideasNoIconSeq: every(SRC("ideas.js"), "if (seq !== iconPreviewSeq) return;", "", 2),
  ownerNoGen: every(SRC("owner-bridge.js"), "if (myGen !== loadGen) return;", "", 2),
  mioNoReset: once(SRC("mio-editor.js"), "this.resetForModSwitch = function (o) {", "this.resetForModSwitch = function (o) { return;"),
  charsNoClear: once(SRC("characters.js"), "clearCharacterEditorForModSwitch();", "/* backed out */"),
  charsNoListSeq: once(SRC("characters.js"), "if (seq !== listSeq) return;", ""),
  charsNoRepopulate: once(SRC("characters.js"), "recruitRepopulate ? recruitRepopulate() : ", ""),
  charsNoEmptyList: once(SRC("characters.js"), 'if (!list || !list.length) sel.innerHTML = ""; ', ""),
  researchNoForget: once(SRC("research.js"), "if (value !== lastModPath) forgetEditsOfTheModLeft();", "/* backed out */"),
  researchNoDiscard: once(SRC("research.js"), "forgetTechEdits(); // …and the rest", "// …and the rest"),
  researchNoHistReset: inFn(SRC("research.js"), "function forgetTechEdits() {", "histReset();", "/* backed out */"),
  researchNoLeftMod: every(SRC("research.js"), "if (leftMod()) return;", "", 6),
  researchNoHold: once(SRC("research.js"), "if (researchSaveInFlight && next !== lastModPath) {", "if (false) {"),
  eventsNoListSeq: every(SRC("events.js"), "if (seq !== eventsListSeq) return;", "", 3),
  eventsNoBridgeGen: every(SRC("events.js"), "if (myGen !== eventBridgeGen) return;", "", 3),
  decisionsNoListSeq: every(SRC("decisions.js"), "if (seq !== decisionsListSeq) return;", "", 2),
};

function serve(app) {
  return new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve({ base: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((r) => { try { s.closeAllConnections(); } catch (_) {} s.close(r); }) }));
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(100); }
  throw new Error("timed out waiting for " + label);
}
// A request held until the test lets it go: what a slow answer from a big mod looks like to the page.
function gate(match) {
  let open = null;
  const held = new Set();
  return {
    held,
    hold() { if (!open) { let res; const p = new Promise((r) => { res = r; }); open = { p, res }; } },
    release() { if (open) { const o = open; open = null; o.res(); } },
    async pass(url) {
      if (!open || !match(url)) return;
      const o = open;
      held.add(url);
      await o.p;
      held.delete(url);
    },
  };
}
// The modPath / sourcePath a request names, as a path.
const urlMod = (u) => { try { const q = new URL(u).searchParams; return norm(q.get("sourcePath") || q.get("modPath") || ""); } catch (_) { return ""; } };

// One page with `mod` active: every POST recorded, every nbAlert recorded instead of drawn, nothing leaving this test's
// own server, `gates` holding what they match, and (for the back-out) page scripts swapped for the patched ones.
async function session(browser, base, mod, page0, { swap = {}, gates = [] } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
  await ctx.addInitScript((m) => {
    try {
      if (!localStorage.getItem("activeModPath")) localStorage.setItem("activeModPath", m);
      localStorage.setItem("nova_seen_welcome", "1");
      localStorage.setItem("hoi4_help_dismissed", "1");
      localStorage.setItem("nova_startup_backup_warning_seen", "1");
      sessionStorage.setItem("novaBackupWarnShown", "1");
      sessionStorage.setItem("novaMapDevWarnShown", "1");
    } catch (_) {}
    window.__said = [];
    window.nbAlert = (msg) => { window.__said.push(String(msg)); };
  }, mod);
  await ctx.route("**/*", async (route) => {
    const u = route.request().url();
    if (!u.startsWith(base + "/")) return route.abort();
    if (u.includes("/api/update-check")) return route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":false}' });
    // The stand-in game ships no pictures, and Research's tech card swaps a picture that fails for the base game's
    // idea_unknown.dds, which then fails too and is asked for again, for as long as the page is open (measured here: tens
    // of thousands of requests). A picture answers instead, so the page goes quiet and settle() can tell when it has.
    if (u.includes("/api/vanilla-ui")) return route.fulfill({ status: 200, contentType: "image/png", body: PNG });
    for (const g of gates) await g.pass(u);
    const plain = u.split("?")[0];
    for (const [file, body] of Object.entries(swap)) {
      if (plain.endsWith("/" + file)) return route.fulfill({ status: 200, contentType: "application/javascript; charset=utf-8", body });
    }
    return route.continue().catch(() => {});
  });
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
    if (r.method() === "POST") { const p = { path: r.url().slice(base.length).split("?")[0], body: r.postData(), status: null }; posts.push(p); r.__p = p; }
  });
  page.on("response", (resp) => { const r = resp.request(); if (r.__p) r.__p.status = resp.status(); });
  const done = (r) => inflight.delete(r);
  page.on("requestfinished", done);
  page.on("requestfailed", done);
  const heldNow = () => new Set(gates.flatMap((g) => [...g.held]));
  // Quiet: nothing in flight but what a gate is holding, for `quietMs`.
  const settle = async (quietMs = 500, maxMs = 30000) => {
    const t0 = Date.now();
    let quietSince = Date.now();
    while (Date.now() - t0 < maxMs) {
      await page.waitForTimeout(100);
      const held = heldNow();
      if ([...inflight].some((r) => !held.has(r.url()))) quietSince = Date.now();
      else if (Date.now() - quietSince >= quietMs) return true;
    }
    return false;
  };
  await page.goto(`${base}/${page0}`, { waitUntil: "load" });
  const S = { page, posts, errors, settle, close: () => ctx.close() };
  S.said = () => page.evaluate(() => window.__said.slice());
  S.val = (id) => page.evaluate((x) => { const e = document.getElementById(x); return e ? e.value : null; }, id);
  S.text = (sel) => page.evaluate((s) => { const el = document.querySelector(s); return el ? el.textContent : ""; }, sel);
  // Switch the header's mod selector to `mod`, as a modder picks it.
  S.switchTo = async (m) => {
    const v = await page.evaluate((want) => {
      const n = (p) => String(p || "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
      const o = [...document.getElementById("headerModSelector").options].find((x) => n(x.value) === want);
      return o ? o.value : null;
    }, norm(m));
    if (!v) throw new Error("the mod selector does not list " + m);
    await page.selectOption("#headerModSelector", v);
  };
  S.selected = () => page.evaluate(() => String(document.getElementById("headerModSelector").value || "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase());
  // Click the button of a Nova modal (confirm) whose label is `label`.
  S.answer = async (label) => {
    await page.waitForFunction((l) => [...document.querySelectorAll("button")].some((b) => b.offsetParent !== null && b.textContent.trim() === l), label, { timeout: 30000 });
    await page.evaluate((l) => { const bs = [...document.querySelectorAll("button")].filter((b) => b.offsetParent !== null && b.textContent.trim() === l); bs[bs.length - 1].click(); }, label);
  };
  // Press a button and let the page go quiet; the POSTs it made.
  S.press = async (btnId) => {
    const before = posts.length;
    await page.evaluate((id) => document.getElementById(id).click(), btnId);
    await settle(800);
    return posts.slice(before).map((p) => ({ path: p.path, status: p.status, body: (() => { try { return JSON.parse(p.body); } catch (_) { return null; } })() }));
  };
  return S;
}

// ── Each maker's open ───────────────────────────────────────────────────────────────────────────────────────────────
async function listedSpirit(S, id) {
  await S.page.waitForFunction(() => document.getElementById("ideasListSearch"), null, { timeout: 60000 });
  await S.page.fill("#ideasListSearch", id.toLowerCase());
  await S.page.waitForFunction((v) => [...document.querySelectorAll("#ideasList .decision-item")].some((x) => x.textContent.trim() === v), id, { timeout: 60000 });
}
const clickSpirit = (S, id) => S.page.evaluate((v) => [...document.querySelectorAll("#ideasList .decision-item")].find((x) => x.textContent.trim() === v).click(), id);
async function openSpirit(S, id) {
  await listedSpirit(S, id);
  await clickSpirit(S, id);
  await S.page.waitForFunction((v) => /^Loaded /.test(document.getElementById("aiStatus").textContent) && document.getElementById("ideaId").value === v, id, { timeout: 60000 });
  await S.settle();
}
const spiritForm = (S) => S.page.evaluate(() => ({
  id: document.getElementById("ideaId").value, name: document.getElementById("ideaName").value,
  modifiers: document.getElementById("ideaModifiers").value, status: document.getElementById("aiStatus").textContent,
  deleteShown: !document.getElementById("deleteIdeaBtn").classList.contains("is-hidden"),
}));
async function openCompany(S, id) {
  await S.page.waitForFunction((v) => [...document.querySelectorAll("#ideasList .decision-item")].some((d) => d.dataset.id === v), id, { timeout: 60000 });
  await S.page.evaluate((v) => [...document.querySelectorAll("#ideasList .decision-item")].find((d) => d.dataset.id === v).click(), id);
  await S.page.waitForFunction((v) => document.getElementById("mioId") && document.getElementById("mioId").value === v && /Editing/.test(document.getElementById("mioStatus").textContent), id, { timeout: 60000 });
  await S.settle();
}
const companyForm = (S) => S.page.evaluate(() => ({ id: (document.getElementById("mioId") || {}).value, status: (document.getElementById("mioStatus") || {}).textContent }));
async function charactersListed(S, file) {
  await S.page.waitForFunction((f) => [...document.querySelectorAll("#charList .category-title")].some((t) => t.textContent.includes(f)), file, { timeout: 60000 });
  await S.page.evaluate((f) => { for (const t of document.querySelectorAll("#charList .category-title")) if (t.textContent.includes(f) && !t.classList.contains("expanded")) t.click(); }, file);
}
async function openCharacter(S) {
  await charactersListed(S, "msw_chars.txt");
  await S.page.evaluate(() => [...document.querySelectorAll("#charList .ch-card")].find((d) => /MSW_char/.test(d.textContent)).click());
  await S.page.waitForFunction(() => document.getElementById("chToken").value === "MSW_char", null, { timeout: 30000 });
  await S.settle();
}
const charForm = (S) => S.page.evaluate(() => ({
  token: document.getElementById("chToken").value, name: document.getElementById("chName").value,
  status: document.getElementById("charStatus").textContent, deleteShown: !document.getElementById("deleteCharBtn").classList.contains("is-hidden"),
  cards: [...document.querySelectorAll("#charList .ch-card")].map((c) => c.textContent.replace(/\s+/g, " ").trim()),
  // The countries "Add to country" offers: it writes the character into the history of the one picked, in the mod selected.
  recruit: (() => { const s = document.getElementById("recruitCountrySelect"); return s ? [...s.options].map((o) => o.value).filter(Boolean) : null; })(),
}));
async function researchReady(S, id) {
  await S.page.waitForFunction((v) => Array.isArray(window.allTechs) && window.allTechs.some((t) => t && t.id === v), id, { timeout: 180000 });
  await S.page.waitForFunction(() => { const b = document.getElementById("saveAllBtn"); return b && !b.disabled; }, null, { timeout: 60000 });
  await S.settle();
}
const research = (S) => S.page.evaluate(() => ({
  pending: window.researchPendingDeletions ? window.researchPendingDeletions() : null,
  dirtyIds: window.__researchDirtyIds ? window.__researchDirtyIds() : null,
  selected: window.selectedTechId || null,
  techs: (window.allTechs || []).filter((t) => t && /^msw_/.test(t.id)).map((t) => t.id).sort(),
}));
// Queue the deletion of `id`, as the Delete button does, and confirm it.
async function queueDeletion(S, id) {
  await S.page.evaluate((v) => { window.selectedTechId = v; document.getElementById("deleteTechBtn").click(); }, id);
  await S.answer("Delete");
  await S.page.waitForFunction((v) => (window.researchPendingDeletions() || []).includes(v), id, { timeout: 30000 });
}
// What Research says when Save Changes refuses because the tree on screen is not the selected mod's. Research draws its alerts
// into the page (its own nbAlert, showNovaInfoModal), not through window.nbAlert, so this reads the page's text.
const researchToldStillLoading = (S) => S.page.evaluate(() => document.body.innerText.includes("still loading the research tree"));
// Save Changes, and what the page sent: the save-batch body and the answer's status; or, when it refuses, `refused`.
async function researchSave(S) {
  const answered = S.page.waitForResponse((r) => r.url().includes("/api/technologies/save-batch"), { timeout: 120000 }).catch(() => null);
  const before = S.posts.length;
  await S.page.evaluate(() => document.getElementById("saveAllBtn").click());
  for (const t0 = Date.now(); Date.now() - t0 < 120000; await sleep(100)) {
    if (S.posts.slice(before).some((p) => p.path === "/api/technologies/save-batch")) break;
    if (await researchToldStillLoading(S)) { await S.settle(); return { status: null, body: null, refused: true }; }
  }
  const res = await answered;
  if (!res) throw new Error("Save Changes sent no save-batch and said nothing");
  await S.page.waitForFunction(() => { const b = document.getElementById("saveAllBtn"); return b && !b.disabled; }, null, { timeout: 120000 });
  await S.settle();
  const p = S.posts.slice(before).find((x) => x.path === "/api/technologies/save-batch");
  return { status: res.status(), body: p ? JSON.parse(p.body) : null };
}

// ── The cases ───────────────────────────────────────────────────────────────────────────────────────────────────────
// Spirits: open A's spirit, switch to B, Save.
async function spiritCase(browser, base, tag, swap) {
  const P = mkPair(tag);
  const S = await session(browser, base, P.A, "ideas.html", { swap });
  try {
    await openSpirit(S, "MSW_spirit");
    const o = { inA: await spiritForm(S), s0: P.snap(), b0: backups() };
    await S.switchTo(P.B);
    await S.page.waitForFunction(() => Array.isArray(window.allSpirits) && window.allSpirits.some((s) => s.ideaId === "MSW_b_spirit"), null, { timeout: 60000 });
    await S.settle();
    o.inB = await spiritForm(S);
    o.sent = await S.press("saveIdeaBtn");
    o.said = await S.said();
    o.changed = changes(o.s0, P.snap());
    o.newBackups = backups() - o.b0;
    o.errors = S.errors;
    return o;
  } finally { await S.close(); }
}
// Spirits: the switch happens while A's spirit is still opening (its block held), then the answer arrives.
async function spiritInFlightCase(browser, base, tag, swap) {
  const P = mkPair(tag);
  const g = gate((u) => u.includes("/api/ideas/entry-block"));
  const S = await session(browser, base, P.A, "ideas.html", { swap, gates: [g] });
  try {
    await listedSpirit(S, "MSW_spirit");
    await S.settle();
    g.hold();
    await clickSpirit(S, "MSW_spirit");
    await until(() => g.held.size > 0, 30000, "the spirit's block to be asked for");
    await S.switchTo(P.B);
    await S.page.waitForFunction(() => /Pick a spirit|Loading/.test(document.getElementById("aiStatus").textContent), null, { timeout: 30000 }).catch(() => {});
    await S.settle();
    const s0 = P.snap();
    g.release();
    await S.settle();
    const o = { inB: await spiritForm(S) };
    o.sent = await S.press("saveIdeaBtn");
    o.changed = changes(s0, P.snap());
    o.errors = S.errors;
    return o;
  } finally { g.release(); await S.close(); }
}
// Spirits: A's spirit opened, but its picture and the countries that start with it (MSA, in A) still on their way when the
// switch happens; once they arrive, a new spirit is written in B and saved, as a modder carrying on in B would.
async function spiritBridgesInFlightCase(browser, base, tag, swap) {
  const P = mkPair(tag, { owners: true });
  const g = gate((u) => (u.includes("/api/history/item-countries") && /MSW_spirit/.test(u)) || (u.includes("/api/ideas/sprite-url") && /generic_morale_bonus/.test(u)));
  const S = await session(browser, base, P.A, "ideas.html", { swap, gates: [g] });
  try {
    await listedSpirit(S, "MSW_spirit");
    await S.settle();
    g.hold();
    await clickSpirit(S, "MSW_spirit");
    await S.page.waitForFunction(() => /^Loaded /.test(document.getElementById("aiStatus").textContent), null, { timeout: 60000 });
    await until(() => g.held.size >= 2, 30000, "the spirit's picture and its countries to be asked for");
    await S.switchTo(P.B);
    await S.page.waitForFunction(() => Array.isArray(window.allSpirits) && window.allSpirits.some((s) => s.ideaId === "MSW_b_spirit"), null, { timeout: 60000 });
    await S.settle();
    g.release();
    await S.settle();
    const bridge = () => S.page.evaluate(() => ({
      chips: (document.querySelector("#ideaOwnerBridge .ob-chips") || {}).textContent || "",
      status: (document.querySelector("#ideaOwnerBridge .ob-status") || {}).textContent || "",
      preview: (document.getElementById("ideaPicturePreview") || {}).innerHTML || "",
    }));
    const o = { inB: await bridge() };
    await S.page.fill("#ideaId", "MSW_new_spirit");
    await S.page.fill("#ideaName", "A New Spirit");
    const s0 = P.snap();
    o.sent = await S.press("saveIdeaBtn");
    o.changed = changes(s0, P.snap());
    o.errors = S.errors;
    return o;
  } finally { g.release(); await S.close(); }
}
// Spirits: A's list is still loading when the switch happens, then it arrives.
async function spiritListCase(browser, base, tag, swap) {
  const P = mkPair(tag);
  const g = gate((u) => u.includes("/api/ideas/catalog") && urlMod(u) === norm(P.A));
  g.hold();
  const S = await session(browser, base, P.A, "ideas.html", { swap, gates: [g] });
  try {
    await until(() => g.held.size > 0, 60000, "A's spirit list to be asked for");
    await S.page.waitForFunction(() => document.getElementById("headerModSelector") && document.getElementById("headerModSelector").options.length > 1, null, { timeout: 60000 });
    await S.switchTo(P.B);
    await S.page.waitForFunction(() => Array.isArray(window.allSpirits) && window.allSpirits.some((s) => s.ideaId === "MSW_b_spirit"), null, { timeout: 60000 });
    g.release();
    await S.settle();
    return {
      ids: await S.page.evaluate(() => (window.allSpirits || []).map((s) => s.ideaId).sort()),
      shown: await S.page.evaluate(() => [...document.querySelectorAll("#ideasList .category-title")].map((t) => t.textContent.replace(/\s+/g, " ").trim())),
      errors: S.errors,
    };
  } finally { g.release(); await S.close(); }
}
// Designers: open A's company, switch to B (optionally by way of the Spirits tab), Save the company.
async function companyCase(browser, base, tag, { detour = false, swap } = {}) {
  const P = mkPair(tag);
  const S = await session(browser, base, P.A, "ideas.html?mode=designers", { swap });
  try {
    await openCompany(S, "MSW_org");
    const o = { inA: await companyForm(S), s0: P.snap() };
    if (detour) { await S.page.evaluate(() => document.querySelector('.idea-mode-btn[data-mode="spirits"]').click()); await S.settle(); }
    await S.switchTo(P.B);
    await S.settle();
    if (detour) { await S.page.evaluate(() => document.querySelector('.idea-mode-btn[data-mode="designers"]').click()); }
    await S.page.waitForFunction(() => [...document.querySelectorAll("#ideasList .decision-item")].some((d) => d.dataset.id === "MSW_org"), null, { timeout: 60000 });
    await S.settle();
    o.inB = await companyForm(S);
    o.sent = await S.press("mioSaveBtn");
    o.after = await companyForm(S);
    o.changed = changes(o.s0, P.snap());
    o.errors = S.errors;
    return o;
  } finally { await S.close(); }
}
// Characters: open A's character, switch to B, Save.
async function characterCase(browser, base, tag, swap) {
  const P = mkPair(tag, { bCountry: true });
  const S = await session(browser, base, P.A, "characters.html", { swap });
  try {
    await openCharacter(S);
    const o = { inA: await charForm(S), s0: P.snap() };
    await S.switchTo(P.B);
    await charactersListed(S, "msw_chars.txt");
    await S.page.waitForFunction(() => [...document.querySelectorAll("#charList .ch-card")].some((c) => /Alice of B/.test(c.textContent)), null, { timeout: 60000 });
    await S.settle();
    o.inB = await charForm(S);
    o.sent = await S.press("saveCharBtn");
    o.after = await charForm(S);
    o.changed = changes(o.s0, P.snap());
    o.errors = S.errors;
    return o;
  } finally { await S.close(); }
}
// Characters: A's list is still loading when the switch happens, then it arrives.
async function characterListCase(browser, base, tag, swap) {
  const P = mkPair(tag);
  const g = gate((u) => u.includes("/api/characters/list") && urlMod(u) === norm(P.A));
  g.hold();
  const S = await session(browser, base, P.A, "characters.html", { swap, gates: [g] });
  try {
    await until(() => g.held.size > 0, 60000, "A's character list to be asked for");
    await S.page.waitForFunction(() => document.getElementById("headerModSelector") && document.getElementById("headerModSelector").options.length > 1, null, { timeout: 60000 });
    // "Add to country" lists A's countries before the switch, so what it lists after is the switch's doing.
    await S.page.waitForFunction(() => { const s = document.getElementById("recruitCountrySelect"); return s && [...s.options].some((o) => o.value === "MSA"); }, null, { timeout: 60000 });
    await S.switchTo(P.B);
    await charactersListed(S, "msw_chars.txt");
    g.release();
    await S.settle();
    await charactersListed(S, "msw_chars.txt");
    const f = await charForm(S);
    return { cards: f.cards, recruit: f.recruit, errors: S.errors };
  } finally { g.release(); await S.close(); }
}
// Research: queue two deletions in A (two steps Ctrl+Z can walk back through), switch to B agreeing to discard, press
// Ctrl+Z while B's tree is still on its way (its catalog held) and again once it is drawn, then Save in B.
async function researchModCase(browser, base, tag, swap) {
  const P = mkPair(tag);
  const g = gate((u) => u.includes("/api/technologies/catalog") && urlMod(u) === norm(P.B));
  const S = await session(browser, base, P.A, "research.html", { swap, gates: [g] });
  try {
    await researchReady(S, "msw_tech_a");
    const s0 = P.snap();
    // Two steps, as a modder makes them: the first settles into the history before the second is made. (Edits made within
    // one frame settle as ONE step, the way a drag does, and a test can make two that fast.)
    const settledAt = (n) => S.page.waitForFunction((k) => { const d = window.researchHistoryDepth(); return d.undo >= k && !d.pending; }, n, { timeout: 30000 });
    await queueDeletion(S, "msw_tech_a");
    await settledAt(1);
    await queueDeletion(S, "msw_tech_b");
    await settledAt(2);
    const o = { inA: await research(S), depthA: await S.page.evaluate(() => window.researchHistoryDepth().undo) };
    g.hold();
    await S.switchTo(P.B);
    await S.answer("Switch (discard)");
    await until(() => g.held.size > 0, 60000, "B's tree to be asked for");
    await S.page.evaluate(() => window.researchUndo());
    o.undoMidLoad = await research(S);
    g.release();
    await researchReady(S, "msw_tech_only_b");
    o.inB = await research(S);
    await S.page.evaluate(() => window.researchUndo());
    await S.settle();
    o.afterUndo = await research(S);
    o.save = await researchSave(S);
    o.changed = changes(s0, P.snap());
    o.errors = S.errors;
    return o;
  } finally { g.release(); await S.close(); }
}
// Research: A's tree still on its way (its catalog held) when the switch to B happens; B's is drawn, then A's arrives.
async function researchTreeInFlightCase(browser, base, tag, swap) {
  const P = mkPair(tag);
  const g = gate((u) => u.includes("/api/technologies/catalog") && urlMod(u) === norm(P.A));
  g.hold();
  const S = await session(browser, base, P.A, "research.html", { swap, gates: [g] });
  try {
    await until(() => g.held.size > 0, 60000, "A's tree to be asked for");
    await S.switchTo(P.B);
    await researchReady(S, "msw_tech_only_b");
    g.release();
    await S.settle();
    const o = { after: await research(S) };
    o.save = await researchSave(S);
    o.errors = S.errors;
    return o;
  } finally { g.release(); await S.close(); }
}
// Research: queue a deletion in A, switch COUNTRY (agreeing to discard), Save.
async function researchCountryCase(browser, base, tag, swap) {
  const P = mkPair(tag);
  const S = await session(browser, base, P.A, "research.html", { swap });
  try {
    await researchReady(S, "msw_tech_a");
    await S.page.waitForFunction(() => { const s = document.getElementById("headerCountrySelector"); return s && [...s.options].some((o) => o.value === "MSB"); }, null, { timeout: 60000 });
    const s0 = P.snap();
    const o = { country0: await S.val("headerCountrySelector") };
    const other = o.country0 === "MSB" ? "MSA" : "MSB";
    await queueDeletion(S, "msw_tech_a");
    o.queued = await research(S);
    await S.page.selectOption("#headerCountrySelector", other);
    await S.answer("Switch (discard)");
    await S.page.waitForFunction((c) => document.getElementById("headerCountrySelector").value === c, other, { timeout: 30000 });
    await researchReady(S, "msw_tech_a");
    o.country1 = await S.val("headerCountrySelector");
    o.after = await research(S);
    o.save = await researchSave(S);
    o.changed = changes(s0, P.snap());
    o.errors = S.errors;
    return o;
  } finally { await S.close(); }
}
// Research: a Save still writing (its save-batch held) when the mod selector is changed.
async function researchSaveHoldsCase(browser, base, tag, swap) {
  const P = mkPair(tag);
  const g = gate((u) => u.includes("/api/technologies/save-batch"));
  const S = await session(browser, base, P.A, "research.html", { swap, gates: [g] });
  try {
    await researchReady(S, "msw_tech_a");
    const s0 = P.snap();
    await queueDeletion(S, "msw_tech_a");
    g.hold();
    const answered = S.page.waitForResponse((r) => r.url().includes("/api/technologies/save-batch"), { timeout: 120000 });
    await S.page.evaluate(() => document.getElementById("saveAllBtn").click());
    await until(() => g.held.size > 0, 30000, "the save to be sent");
    await S.switchTo(P.B);
    await S.page.waitForTimeout(400);
    // Asked to discard, a modder getting on with it agrees: the hold has to stand BEFORE that question, not after it.
    const asked = await S.page.evaluate(() => [...document.querySelectorAll("button")].some((b) => b.offsetParent !== null && b.textContent.trim() === "Switch (discard)"));
    if (asked) { await S.answer("Switch (discard)"); await S.page.waitForTimeout(400); }
    const o = {
      asked,
      selectedMidSave: await S.selected(),
      stored: await S.page.evaluate(() => String(localStorage.getItem("activeModPath") || "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase()),
      told: await S.page.evaluate(() => document.body.innerText.includes("still saving into the mod you were editing")),
    };
    g.release();
    await answered;
    await S.page.waitForFunction(() => { const b = document.getElementById("saveAllBtn"); return b && !b.disabled; }, null, { timeout: 120000 });
    await S.settle();
    o.saved = S.posts.filter((p) => p.path === "/api/technologies/save-batch").map((p) => JSON.parse(p.body));
    o.changed = changes(s0, P.snap());
    o.errors = S.errors;
    return o;
  } finally { g.release(); await S.close(); }
}
// CONTROL: the Event and Decision makers, which clear their editors already.
async function eventCase(browser, base, tag) {
  const P = mkPair(tag);
  const S = await session(browser, base, P.A, "events.html");
  try {
    await S.page.waitForFunction(() => document.getElementById("eventsListSearch") && document.querySelector("#eventsList .category-container"), null, { timeout: 60000 });
    await S.page.fill("#eventsListSearch", "mswev.1");
    await S.page.waitForFunction(() => [...document.querySelectorAll(".event-item-card .event-card-id")].some((e) => e.textContent.trim() === "mswev.1"), null, { timeout: 30000 });
    await S.page.evaluate(() => [...document.querySelectorAll(".event-item-card")].find((e) => (e.querySelector(".event-card-id") || {}).textContent.trim() === "mswev.1").click());
    await S.page.waitForFunction(() => `${document.getElementById("eventNamespace").value}.${document.getElementById("eventId").value}` === "mswev.1", null, { timeout: 30000 });
    await S.settle();
    const s0 = P.snap();
    await S.page.fill("#eventsListSearch", "");
    await S.switchTo(P.B);
    await S.settle();
    const o = { inB: { ns: await S.val("eventNamespace"), id: await S.val("eventId") } };
    o.sent = await S.press("saveEventBtn");
    o.changed = changes(s0, P.snap());
    // Everything B now holds that it did not, as text: none of it may be A's event.
    const s1 = P.snap();
    o.bText = Object.entries(s1.B).filter(([rel]) => !(rel in s0.B) || !s0.B[rel].equals(s1.B[rel])).map(([rel, buf]) => `${rel}: ${buf.toString("utf8")}`).join("\n");
    return o;
  } finally { await S.close(); }
}
async function decisionCase(browser, base, tag) {
  const P = mkPair(tag);
  const S = await session(browser, base, P.A, "decisions.html");
  try {
    await S.page.waitForFunction(() => document.getElementById("decisionsListSearch"), null, { timeout: 60000 });
    await S.page.fill("#decisionsListSearch", "msw_decision");
    const pick = (v) => [...document.querySelectorAll(".decision-item")].find((x) => ((x.querySelector(".f") || x).textContent || "").trim() === v);
    await S.page.waitForFunction(`(${pick.toString()})("MSW_decision")`, null, { timeout: 30000 });
    await S.page.evaluate(`(${pick.toString()})("MSW_decision").click()`);
    await S.page.waitForFunction(() => document.getElementById("decisionId").value === "MSW_decision", null, { timeout: 30000 });
    await S.settle();
    const s0 = P.snap();
    await S.switchTo(P.B);
    await S.settle();
    const o = { inB: await S.val("decisionId") };
    o.sent = await S.press("saveDecisionBtn");
    o.said = await S.said();
    o.changed = changes(s0, P.snap());
    return o;
  } finally { await S.close(); }
}

// Events and Decisions: A's list still loading when the switch happens; B's is drawn, then A's arrives. The cards shown.
async function listInFlightCase(browser, base, tag, { page0, listUrl, cards, swap }) {
  const P = mkPair(tag);
  const g = gate((u) => u.includes(listUrl) && urlMod(u) === norm(P.A));
  g.hold();
  const S = await session(browser, base, P.A, page0, { swap, gates: [g] });
  try {
    await until(() => g.held.size > 0, 60000, "A's list to be asked for");
    await S.page.waitForFunction(() => document.getElementById("headerModSelector") && document.getElementById("headerModSelector").options.length > 1, null, { timeout: 60000 });
    await S.switchTo(P.B);
    await S.settle();
    g.release();
    await S.settle();
    return { shown: await S.page.evaluate((sel) => [...document.querySelectorAll(sel)].map((e) => e.textContent.replace(/\s+/g, " ").trim()), cards), errors: S.errors };
  } finally { g.release(); await S.close(); }
}
// Events: A's event opened, the countries that fire it (MSA, 5 days in) still on their way when the switch happens; once they
// arrive, Save on the emptied editor (which writes a new placeholder event, as it always has) must fire it for nobody.
async function eventBridgeInFlightCase(browser, base, tag, swap) {
  const P = mkPair(tag);
  const g = gate((u) => u.includes("/api/history/event-countries") && /mswev/.test(u));
  const S = await session(browser, base, P.A, "events.html", { swap, gates: [g] });
  try {
    await S.page.waitForFunction(() => document.getElementById("eventsListSearch") && document.querySelector("#eventsList .category-container"), null, { timeout: 60000 });
    await S.page.fill("#eventsListSearch", "mswev.1");
    await S.page.waitForFunction(() => [...document.querySelectorAll(".event-item-card .event-card-id")].some((e) => e.textContent.trim() === "mswev.1"), null, { timeout: 30000 });
    await S.settle();
    g.hold();
    await S.page.evaluate(() => [...document.querySelectorAll(".event-item-card")].find((e) => (e.querySelector(".event-card-id") || {}).textContent.trim() === "mswev.1").click());
    await until(() => g.held.size > 0, 30000, "the event's countries to be asked for");
    await S.page.fill("#eventsListSearch", "");
    await S.switchTo(P.B);
    await S.settle();
    g.release();
    await S.settle();
    // The next event saved in B is a new one, typed in. Save with no event open writes nothing at all (#an-emptied-event-
    // editor-says-so), so pressing it on the emptied editor would show nothing about the countries.
    await S.page.fill("#eventNamespace", "mswb");
    await S.page.fill("#eventId", "1");
    const s0 = P.snap();
    const o = { sent: await S.press("saveEventBtn") };
    o.changed = changes(s0, P.snap());
    o.errors = S.errors;
    return o;
  } finally { g.release(); await S.close(); }
}

// ── 13-15: what is on screen while the next mod's answer is on its way ──────────────────────────────────────────────
// The card of `id` in a maker's list, as the page draws it (page-side source): an Event shows its id in .event-card-id, a
// Decision in .f.
const PICK = {
  events: (v) => [...document.querySelectorAll(".event-item-card")].find((e) => ((e.querySelector(".event-card-id") || {}).textContent || "").trim() === v) || null,
  decisions: (v) => [...document.querySelectorAll(".decision-item")].find((x) => (((x.querySelector(".f") || x).textContent) || "").trim() === v) || null,
};
// Events or Decisions: A's item found by the search in A; then the switch to B with B's list held. Whatever of A's is still on
// screen is clicked, as a modder carrying on would; then the search is typed into, and a card it brings back is clicked too.
// B's list then lands, and Save is pressed.
async function staleCardCase(browser, base, tag, { kind, swap }) {
  const ev = kind === "events";
  const c = ev
    ? { page0: "events.html", listUrl: "/api/events/list", search: "#eventsListSearch", id: "mswev.1", save: "saveEventBtn" }
    : { page0: "decisions.html", listUrl: "/api/decisions/list", search: "#decisionsListSearch", id: "MSW_decision", save: "saveDecisionBtn" };
  const P = mkPair(tag);
  const g = gate((u) => u.includes(c.listUrl) && urlMod(u) === norm(P.B));
  const S = await session(browser, base, P.A, c.page0, { swap, gates: [g] });
  const pick = `(${PICK[kind].toString()})(${JSON.stringify(c.id)})`;
  const shown = () => S.page.evaluate(`!!${pick}`);
  const click = () => S.page.evaluate(`(() => { const el = ${pick}; if (el) el.click(); return !!el; })()`);
  const editor = () => (ev ? S.page.evaluate(() => `${document.getElementById("eventNamespace").value}.${document.getElementById("eventId").value}`) : S.val("decisionId"));
  try {
    await S.page.waitForFunction((s) => !!document.querySelector(s), c.search, { timeout: 60000 });
    await S.page.fill(c.search, c.id.toLowerCase());
    await S.page.waitForFunction(`!!${pick}`, null, { timeout: 30000 });
    await S.settle();
    g.hold();
    await S.switchTo(P.B);
    await until(() => g.held.size > 0, 60000, "B's list to be asked for");
    const o = { shownAtSwitch: await shown() };
    o.clicked = o.shownAtSwitch ? await click() : false;
    await S.settle();
    await S.page.fill(c.search, c.id.toLowerCase().slice(0, 4));
    await S.page.waitForTimeout(300);
    o.shownBySearch = await shown();
    if (o.shownBySearch && !o.clicked) o.clicked = await click();
    await S.settle();
    o.editorMidLoad = await editor();
    g.release();
    await S.settle();
    o.listAfter = await S.page.evaluate((sel) => document.querySelector(sel).textContent.replace(/\s+/g, " ").trim(), ev ? "#eventsList" : "#decisionsList");
    const s0 = P.snap();
    o.sent = await S.press(c.save);
    o.said = await S.said();
    o.changed = changes(s0, P.snap());
    const s1 = P.snap();
    // Everything B now holds that it did not, as text: none of it may be A's item.
    o.bText = Object.entries(s1.B).filter(([rel]) => !(rel in s0.B) || !s0.B[rel].equals(s1.B[rel])).map(([rel, buf]) => `${rel}: ${buf.toString("utf8")}`).join("\n");
    o.errors = S.errors;
    return o;
  } finally { g.release(); await S.close(); }
}
// Research: open a tech the way a modder finds one, the search; false when the search does not offer it.
async function openTechBySearch(S, id) {
  await S.page.fill("#techSearchInput", id);
  const listed = await S.page.waitForFunction((v) => [...document.querySelectorAll("#techSearchResults .tech-search-row")].some((r) => r.dataset.id === v), id, { timeout: 3000 })
    .then(() => true, () => false);
  if (!listed) { await S.page.fill("#techSearchInput", ""); return false; }
  await S.page.evaluate((v) => [...document.querySelectorAll("#techSearchResults .tech-search-row")].find((r) => r.dataset.id === v).click(), id);
  await S.page.waitForFunction((v) => window.selectedTechId === v, id, { timeout: 10000 });
  return true;
}
const techForm = (S) => S.page.evaluate(() => {
  const p = document.getElementById("editorPanel");
  return { shown: !!p && p.style.display !== "none", id: (document.getElementById("techId") || {}).value || "", cost: (document.getElementById("techCost") || {}).value || "" };
});
// Research: A's msw_tech_a open; the switch to B with B's tree held; then, still held, A's msw_tech_a searched for, opened if the
// search offers it, its cost typed as 7, and Save Changes pressed. B's tree then lands.
async function researchStaleTreeCase(browser, base, tag, swap) {
  const P = mkPair(tag);
  const g = gate((u) => u.includes("/api/technologies/catalog") && urlMod(u) === norm(P.B));
  const S = await session(browser, base, P.A, "research.html", { swap, gates: [g] });
  try {
    await researchReady(S, "msw_tech_a");
    const o = { openedInA: await openTechBySearch(S, "msw_tech_a") };
    o.inA = await techForm(S);
    const s0 = P.snap();
    g.hold();
    await S.switchTo(P.B);
    await until(() => g.held.size > 0, 60000, "B's tree to be asked for");
    await S.page.waitForTimeout(200);
    o.midLoad = { form: await techForm(S), techs: (await research(S)).techs };
    o.found = await openTechBySearch(S, "msw_tech_a");
    if (o.found) await S.page.fill("#techCost", "7");
    const before = S.posts.length;
    await S.page.evaluate(() => document.getElementById("saveAllBtn").click());
    await S.settle();
    o.sentMidLoad = S.posts.slice(before).filter((p) => p.path === "/api/technologies/save-batch").map((p) => JSON.parse(p.body));
    o.told = await researchToldStillLoading(S);
    g.release();
    await researchReady(S, "msw_tech_only_b");
    o.after = await research(S);
    o.changed = changes(s0, P.snap());
    o.errors = S.errors;
    return o;
  } finally { g.release(); await S.close(); }
}
// Country Setup: A's ideologies held from the start; MSA clicked in A with its details held; the switch to B, where B's own MSA
// opens with B's ideologies; then A's details arrive, then A's ideologies; then two popularities are edited (the total kept at
// 100) and Save Details is pressed.
async function countryCase(browser, base, tag, swap) {
  const P = mkPair(tag, { csFork: true });
  const gD = gate((u) => u.includes("/api/history/country-details") && urlMod(u) === norm(P.A));
  const gI = gate((u) => u.includes("/api/ideologies") && urlMod(u) === norm(P.A));
  gI.hold();
  const S = await session(browser, base, P.A, "country-setup.html", { swap, gates: [gD, gI] });
  const form = () => S.page.evaluate(() => ({
    title: (document.getElementById("csPanelTitle") || {}).textContent || "",
    slots: document.getElementById("csResearchSlots").value,
    stability: document.getElementById("csStability").value,
    ideologies: [...document.querySelectorAll('[data-ideology-input="1"]')].map((e) => `${e.dataset.ideology}=${e.value}`),
  }));
  try {
    await until(() => gI.held.size > 0, 60000, "A's ideologies to be asked for");
    await S.page.waitForFunction(() => [...document.querySelectorAll(".cs-country-item .cs-tag")].some((t) => t.textContent.trim() === "MSA"), null, { timeout: 60000 });
    await S.settle();
    gD.hold();
    await S.page.evaluate(() => [...document.querySelectorAll(".cs-country-item")].find((e) => e.querySelector(".cs-tag").textContent.trim() === "MSA").click());
    await until(() => gD.held.size > 0, 30000, "A's MSA details to be asked for");
    await S.switchTo(P.B);
    // The page reopens the country picked, from the mod switched to: B's own MSA, with B's five ideologies.
    await S.page.waitForFunction(() => document.getElementById("csResearchSlots").value === "5" && !!document.querySelector('[data-ideology-input="1"][data-ideology="msw_ideo"]'), null, { timeout: 60000 });
    await S.settle();
    const o = { inB: await form() };
    gD.release();
    await S.settle();
    o.afterDetails = await form();
    gI.release();
    await S.settle();
    o.afterIdeologies = await form();
    await S.page.fill('[data-ideology-input="1"][data-ideology="democratic"]', "25");
    await S.page.fill('[data-ideology-input="1"][data-ideology="neutrality"]', "45");
    const s0 = P.snap();
    o.sent = await S.press("csSaveDetailsBtn");
    o.said = await S.said();
    o.changed = changes(s0, P.snap());
    o.bFile = fs.readFileSync(path.join(P.B, "history", "countries", "MSA - Alpha.txt"), "utf8");
    o.errors = S.errors;
    return o;
  } finally { gD.release(); gI.release(); await S.close(); }
}

(async () => {
  let chromium = null;
  try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
  if (!chromium) {
    rec("playwright is here to drive the pages (SKIPPED otherwise — that is not a pass)", false);
    console.log(`\n${checks - fails.length}/${checks} checks passed`);
    process.exit(1);
  }
  rec("the back-out patches apply, each anchor where this test takes it out", Object.values(BACKOUT).every(Boolean),
    Object.fromEntries(Object.entries(BACKOUT).map(([k, v]) => [k, !!v])));
  const live = await serve(createApp());
  const browser = await chromium.launch();
  const posted = (sent, p) => sent.filter((x) => x.path === p);
  const T0 = Date.now();
  const laps = [];
  const lap = (label) => laps.push(`${label} ${((Date.now() - T0) / 1000).toFixed(0)}s`);
  try {
    console.log("\n[1] Spirits: A's spirit open, switch to B, Save"); lap("[1]");
    {
      const o = await spiritCase(browser, live.base, "sp");
      rec("A's spirit opened in A", o.inA.id === "MSW_spirit" && /stability_factor = 0.05/.test(o.inA.modifiers) && o.inA.deleteShown, o.inA);
      rec("⭐ switching to B empties the editor: no id, no modifiers, no Delete", o.inB.id === "" && o.inB.modifiers === "" && o.inB.name === "" && !o.inB.deleteShown, o.inB);
      rec("…and says what to do next", /Pick a spirit from the list, or create a new one/.test(o.inB.status), o.inB.status);
      rec("⭐ Save posts nothing", posted(o.sent, "/api/ideas/upsert-definition").length === 0 && o.sent.length === 0, o.sent);
      rec("…and says why", o.said.includes("Spirit ID is required."), o.said);
      rec("⭐ A and B are byte-identical, and no backup was taken", o.changed.length === 0 && o.newBackups === 0, { changed: o.changed, backups: o.newBackups });
      rec("…with no script error on the page", o.errors.length === 0, o.errors);
    }

    console.log("\n[2] Spirits: the switch lands while A's spirit is still opening"); lap("[2]");
    {
      const o = await spiritInFlightCase(browser, live.base, "spf");
      rec("⭐ the late answer for A's spirit does not fill B's emptied editor", o.inB.id === "" && o.inB.modifiers === "" && o.inB.name === "", o.inB);
      rec("…and the status still says to pick one", /Pick a spirit from the list/.test(o.inB.status), o.inB.status);
      rec("…Save posts nothing, and A and B are byte-identical", o.sent.length === 0 && o.changed.length === 0, { sent: o.sent, changed: o.changed });
      rec("…with no script error on the page", o.errors.length === 0, o.errors);
    }

    console.log("\n[3] Spirits: A's spirit's picture and countries arrive after the switch; a new spirit is saved in B"); lap("[3]");
    {
      const o = await spiritBridgesInFlightCase(browser, live.base, "spb");
      rec("⭐ the countries that start with A's spirit do not land on B's emptied editor", !/MSA/.test(o.inB.chips) && !/Saving will/.test(o.inB.status), o.inB);
      rec("⭐ …nor does its picture", o.inB.preview.trim() === "Icon", o.inB.preview.slice(0, 200));
      rec("the new spirit is written into B, as asked", posted(o.sent, "/api/ideas/upsert-definition").length === 1 && o.changed.some((c) => /^B: common\/ideas\//.test(c)), { sent: o.sent.map((p) => p.path), changed: o.changed });
      rec("⭐ …and granted to no country: no history is written, in B or in A", posted(o.sent, "/api/history/set-startup").length === 0 && !o.changed.some((c) => /history\//.test(c) || /^A: /.test(c)),
        { sent: o.sent.map((p) => p.path), changed: o.changed });
      rec("…with no script error on the page", o.errors.length === 0, o.errors);
    }

    console.log("\n[4] Spirits: A's list arrives after the switch to B"); lap("[4]");
    {
      const o = await spiritListCase(browser, live.base, "spl");
      rec("⭐ the sidebar holds B's spirits only, not A's that arrived late", o.ids.includes("MSW_b_spirit") && !o.ids.includes("MSW_spirit"), o);
      rec("…and shows only B's file", o.shown.some((t) => /msw_b_ideas/.test(t)) && !o.shown.some((t) => /msw_a_ideas/.test(t)), o.shown);
      rec("…with no script error on the page", o.errors.length === 0, o.errors);
    }

    console.log("\n[5] Designers: A's company open, switch to B, Save — directly, and by way of the Spirits tab"); lap("[5]");
    for (const detour of [false, true]) {
      const o = await companyCase(browser, live.base, detour ? "cod" : "co", { detour });
      const how = detour ? " (by way of the Spirits tab)" : "";
      rec(`A's company opened in A${how}`, o.inA.id === "MSW_org", o.inA);
      rec(`⭐ switching to B empties the company form${how}`, o.inB.id === "" && /Pick a company from the list/.test(o.inB.status), o.inB);
      rec(`⭐ Save posts nothing and says why${how}`, posted(o.sent, "/api/mio").length === 0 && /Company id must start/.test(o.after.status), { sent: o.sent, status: o.after.status });
      rec(`…A and B are byte-identical${how}`, o.changed.length === 0, o.changed);
      rec(`…with no script error on the page${how}`, o.errors.length === 0, o.errors);
    }

    console.log("\n[6] Characters: A's character open, switch to B, Save; and A's list arriving late"); lap("[6]");
    {
      const o = await characterCase(browser, live.base, "ch");
      rec("A's character opened in A, with A's countries to add it to", o.inA.token === "MSW_char" && /Alice of A/.test(o.inA.name) && o.inA.deleteShown
        && Array.isArray(o.inA.recruit) && o.inA.recruit.includes("MSA"), o.inA);
      rec("⭐ switching to B empties the editor: no token, no name, no Delete", o.inB.token === "" && o.inB.name === "" && !o.inB.deleteShown, o.inB);
      rec("…and says what to do next", /Pick a character from the list, or create a new one/.test(o.inB.status), o.inB.status);
      rec("⭐ …and “Add to country” offers B's country, not A's", Array.isArray(o.inB.recruit) && o.inB.recruit.includes("MSZ") && !o.inB.recruit.includes("MSA") && !o.inB.recruit.includes("MSB"), o.inB.recruit);
      rec("⭐ Save posts nothing and says why", posted(o.sent, "/api/characters/save").length === 0 && /Token required/.test(o.after.status), { sent: o.sent, status: o.after.status });
      rec("…A and B are byte-identical (B's own MSW_char untouched)", o.changed.length === 0, o.changed);
      rec("…with no script error on the page", o.errors.length === 0, o.errors);
      const l = await characterListCase(browser, live.base, "chl");
      rec("⭐ the list holds B's character only, not A's that arrived late", l.cards.some((c) => /Alice of B/.test(c)) && !l.cards.some((c) => /Alice of A/.test(c)), l.cards);
      rec("⭐ B has no country to offer (nor has the stand-in game): “Add to country” offers none, not A's", Array.isArray(l.recruit) && l.recruit.length === 0, l.recruit);
      rec("…with no script error on the page", l.errors.length === 0, l.errors);
    }

    console.log("\n[7] Research: two deletions queued in A, switch to B, Ctrl+Z while B loads and after, Save in B"); lap("[7]");
    {
      const o = await researchModCase(browser, live.base, "rm");
      rec("the deletions are queued in A, two steps Ctrl+Z can walk back", JSON.stringify(o.inA.pending) === '["msw_tech_a","msw_tech_b"]' && o.depthA >= 2, { pending: o.inA.pending, depth: o.depthA });
      rec("⭐ Ctrl+Z pressed while B's tree is still on its way brings none of A's queue back", JSON.stringify(o.undoMidLoad.pending) === "[]", o.undoMidLoad);
      rec("⭐ after the switch nothing is queued, nothing is marked edited, nothing is selected", JSON.stringify(o.inB.pending) === "[]" && JSON.stringify(o.inB.dirtyIds) === "[]" && !o.inB.selected, o.inB);
      rec("…and B's own tree is the one shown", o.inB.techs.includes("msw_tech_only_b") && o.inB.techs.includes("msw_tech_a"), o.inB.techs);
      rec("⭐ …nor does Ctrl+Z once it is drawn", JSON.stringify(o.afterUndo.pending) === "[]", o.afterUndo);
      rec("⭐ Save in B sends no deletion and no technology", o.save.status === 200 && o.save.body && o.save.body.deletions.length === 0 && o.save.body.technologies.length === 0, o.save.body && { deletions: o.save.body.deletions, techs: o.save.body.technologies.length });
      rec("⭐ A and B are byte-identical (B keeps its own msw_tech_a)", o.changed.length === 0, o.changed);
      rec("…with no script error on the page", o.errors.length === 0, o.errors);
    }

    console.log("\n[8] Research: A's tree arrives after the switch to B"); lap("[8]");
    {
      const o = await researchTreeInFlightCase(browser, live.base, "rt");
      rec("⭐ A's tree, arriving late, is not drawn over B's", o.after.techs.includes("msw_tech_only_b"), o.after);
      rec("…and Save in B sends nothing", o.save.body && o.save.body.deletions.length === 0 && o.save.body.technologies.length === 0, o.save.body && { deletions: o.save.body.deletions, techs: o.save.body.technologies.length });
      rec("…with no script error on the page", o.errors.length === 0, o.errors);
    }

    console.log("\n[9] Research: a deletion queued, then a country switch agreed to as discard, then Save"); lap("[9]");
    {
      const o = await researchCountryCase(browser, live.base, "rc");
      rec("the deletion is queued", JSON.stringify(o.queued.pending) === '["msw_tech_a"]', o.queued);
      rec("the country switched", !!o.country1 && o.country1 !== o.country0, [o.country0, o.country1]);
      rec("⭐ the discard forgot the queued deletion, and the tech is back on the canvas", JSON.stringify(o.after.pending) === "[]" && o.after.techs.includes("msw_tech_a"), o.after);
      rec("⭐ Save sends no deletion, and A is byte-identical", o.save.body && o.save.body.deletions.length === 0 && o.changed.length === 0, { deletions: o.save.body && o.save.body.deletions, changed: o.changed });
      rec("…with no script error on the page", o.errors.length === 0, o.errors);
    }

    console.log("\n[10] Research: the mod selector is changed while a Save is still writing"); lap("[10]");
    {
      const o = await researchSaveHoldsCase(browser, live.base, "rs");
      const P = { A: norm(path.join(MODS, "msw_rs_a")), B: norm(path.join(MODS, "msw_rs_b")) };
      rec("⭐ the switch waits: the selector stays on A while the save writes, with no offer to discard", o.selectedMidSave === P.A && o.stored === P.A && !o.asked,
        { selected: o.selectedMidSave, stored: o.stored, asked: o.asked });
      rec("…and says why", o.told, o.told);
      rec("⭐ the save lands in the mod it started in: A's msw_tech_a deleted, B untouched", o.saved.length === 1 && norm(o.saved[0].modPath) === P.A
        && JSON.stringify(o.changed) === JSON.stringify(["A: common/technologies/msw_techs.txt"]), { changed: o.changed, modPath: o.saved.map((s) => s.modPath) });
      rec("…with no script error on the page", o.errors.length === 0, o.errors);
    }

    console.log("\n[11] Events and Decisions: the open item, the list, and an event's countries, across a switch"); lap("[11]");
    {
      const e = await eventCase(browser, live.base, "ev");
      rec("Events: switching to B empties the event editor", e.inB.ns === "" && e.inB.id === "", e.inB);
      rec("Events: …and nothing of A's event lands in B on Save", !/mswev|An Event|Of A\./.test(e.bText), e.bText);
      const d = await decisionCase(browser, live.base, "de");
      rec("Decisions: switching to B empties the decision editor", d.inB === "", d.inB);
      rec("Decisions: …Save posts nothing, and A and B stay byte-identical", posted(d.sent, "/api/decisions/save").length === 0 && d.changed.length === 0, { changed: d.changed, sent: d.sent, said: d.said });
      const el = await listInFlightCase(browser, live.base, "evl", { page0: "events.html", listUrl: "/api/events/list", cards: "#eventsList" });
      rec("⭐ Events: A's list arriving late is not drawn over B's", !/mswev|msw_events/.test(el.shown.join(" ")), el.shown);
      rec("…with no script error on the page", el.errors.length === 0, el.errors);
      const dl = await listInFlightCase(browser, live.base, "del", { page0: "decisions.html", listUrl: "/api/decisions/list", cards: "#decisionsList" });
      rec("⭐ Decisions: A's list arriving late is not drawn over B's", !/MSW_decision|msw_decisions/.test(dl.shown.join(" ")), dl.shown);
      rec("…with no script error on the page", dl.errors.length === 0, dl.errors);
      const eb = await eventBridgeInFlightCase(browser, live.base, "evb");
      rec("⭐ Events: the countries that fire A's event, arriving after the switch, fire nothing in B", posted(eb.sent, "/api/history/set-startup").length === 0
        && posted(eb.sent, "/api/history/set-startup-all").length === 0 && !eb.changed.some((c) => /history\//.test(c) || /^A: /.test(c)), { sent: eb.sent.map((p) => p.path), changed: eb.changed });
      rec("…while Save did write the new event, mswb.1, into B (a Save that wrote nothing would make the check above say nothing)",
        posted(eb.sent, "/api/events/save").length === 1 && eb.changed.some((c) => /^B: events\//.test(c)), { sent: eb.sent.map((p) => p.path), changed: eb.changed });
      rec("…with no script error on the page", eb.errors.length === 0, eb.errors);
    }

    console.log("\n[12] BACK-OUT: the pages with each guard of the fix taken out"); lap("[12]");
    if (!Object.values(BACKOUT).every(Boolean)) rec("BACK-OUT: could not run, the fix is not where this test takes it out (see the first check)", false);
    else {
      const bites = (label, ok, detail) => rec(`BACK-OUT ${label} (the checks above bite)`, ok, detail);
      const sp = await spiritCase(browser, live.base, "bsp", { "ideas.js": BACKOUT.ideasNoClear });
      const up = posted(sp.sent, "/api/ideas/upsert-definition");
      bites("Spirits, no clear: A's spirit stays in the editor, and Save writes it into B", sp.inB.id === "MSW_spirit" && up.length === 1
        && norm(up[0].body.modPath) === norm(path.join(MODS, "msw_bsp_b")) && sp.changed.some((c) => /^B: /.test(c)), { inB: sp.inB.id, changed: sp.changed });
      const spf = await spiritInFlightCase(browser, live.base, "bspf", { "ideas.js": BACKOUT.ideasNoGen });
      bites("Spirits, no load guard: the late answer fills B's emptied editor with A's spirit", /stability_factor = 0.05/.test(spf.inB.modifiers) && /^Loaded MSW_spirit/.test(spf.inB.status), spf.inB);
      const sbo = await spiritBridgesInFlightCase(browser, live.base, "bsbo", { "owner-bridge.js": BACKOUT.ownerNoGen });
      bites("Spirits, no owner-chip guard: A's countries land, and the new spirit is granted to MSA in B", posted(sbo.sent, "/api/history/set-startup").some((p) => p.body && p.body.tag === "MSA"),
        { chips: sbo.inB.chips, sent: sbo.sent.map((p) => p.path) });
      const sbi = await spiritBridgesInFlightCase(browser, live.base, "bsbi", { "ideas.js": BACKOUT.ideasNoIconSeq });
      bites("Spirits, no picture guard: A's picture lands on B's emptied editor", sbi.inB.preview.trim() !== "Icon", sbi.inB.preview.slice(0, 200));
      const spl = await spiritListCase(browser, live.base, "bspl", { "ideas.js": BACKOUT.ideasNoListSeq });
      bites("Spirits, no list guard: A's list arriving late is drawn over B's", spl.ids.includes("MSW_spirit"), spl.ids);
      const co = await companyCase(browser, live.base, "bco", { swap: { "ideas.js": BACKOUT.ideasNoClear } });
      const mp = posted(co.sent, "/api/mio");
      bites("Designers, no clear: A's company stays, and Save writes it into B as a rename", co.inB.id === "MSW_org" && mp.length === 1
        && mp[0].body.previousId === "MSW_org" && co.changed.some((c) => /^B: /.test(c)), { inB: co.inB, changed: co.changed });
      const com = await companyCase(browser, live.base, "bcom", { swap: { "mio-editor.js": BACKOUT.mioNoReset } });
      bites("Designers, no company-form reset: A's company stays, and Save writes it into B", com.inB.id === "MSW_org" && com.changed.some((c) => /^B: /.test(c)), { inB: com.inB, changed: com.changed });
      const ch = await characterCase(browser, live.base, "bch", { "characters.js": BACKOUT.charsNoClear });
      bites("Characters, no clear: A's character stays, and Save rewrites B's own file", ch.inB.token === "MSW_char"
        && posted(ch.sent, "/api/characters/save").length === 1 && ch.changed.includes("B: common/characters/msw_chars.txt"), { inB: ch.inB.token, changed: ch.changed });
      const chr = await characterCase(browser, live.base, "bchr", { "characters.js": BACKOUT.charsNoRepopulate });
      bites("Characters, no country re-list: “Add to country” still offers A's MSA in B", Array.isArray(chr.inB.recruit) && chr.inB.recruit.includes("MSA"), chr.inB.recruit);
      const chl = await characterListCase(browser, live.base, "bchl", { "characters.js": BACKOUT.charsNoListSeq });
      bites("Characters, no list guard: A's list arriving late is drawn over B's", chl.cards.some((c) => /Alice of A/.test(c)), chl.cards);
      const chn = await characterListCase(browser, live.base, "bchn", { "characters.js": BACKOUT.charsNoEmptyList });
      bites("Characters, no emptying: B, with no country to offer, still offers A's MSA in “Add to country”", Array.isArray(chn.recruit) && chn.recruit.includes("MSA"), chn.recruit);
      const rm = await researchModCase(browser, live.base, "brm", { "research.js": BACKOUT.researchNoForget });
      bites("Research, nothing forgotten: Save in B sends A's deletions and deletes B's own msw_tech_a", rm.save.body && rm.save.body.deletions.some((d) => d.techId === "msw_tech_a")
        && rm.changed.includes("B: common/technologies/msw_techs.txt"), { deletions: rm.save.body && rm.save.body.deletions, changed: rm.changed });
      const rh = await researchModCase(browser, live.base, "brh", { "research.js": BACKOUT.researchNoHistReset });
      bites("Research, no history reset: Ctrl+Z while B loads brings A's queued deletion back", (rh.undoMidLoad.pending || []).includes("msw_tech_a"), rh.undoMidLoad);
      const rt = await researchTreeInFlightCase(browser, live.base, "brt", { "research.js": BACKOUT.researchNoLeftMod });
      bites("Research, no tree guard: A's tree arriving late is drawn over B's", !rt.after.techs.includes("msw_tech_only_b"), rt.after.techs);
      const rc = await researchCountryCase(browser, live.base, "brc", { "research.js": BACKOUT.researchNoDiscard });
      bites("Research, no discard on a country switch: Save still deletes msw_tech_a from A", rc.save.body && rc.save.body.deletions.some((d) => d.techId === "msw_tech_a")
        && rc.changed.includes("A: common/technologies/msw_techs.txt"), { deletions: rc.save.body && rc.save.body.deletions, changed: rc.changed });
      const rs = await researchSaveHoldsCase(browser, live.base, "brs", { "research.js": BACKOUT.researchNoHold });
      bites("Research, no hold: the switch goes through while the Save is still writing", rs.selectedMidSave === norm(path.join(MODS, "msw_brs_b")), { selected: rs.selectedMidSave });
      const evl = await listInFlightCase(browser, live.base, "bevl", { page0: "events.html", listUrl: "/api/events/list", cards: "#eventsList", swap: { "events.js": BACKOUT.eventsNoListSeq } });
      bites("Events, no list guard: A's list arriving late is drawn over B's", /msw_events/.test(evl.shown.join(" ")), evl.shown);
      const evb = await eventBridgeInFlightCase(browser, live.base, "bevb", { "events.js": BACKOUT.eventsNoBridgeGen });
      bites("Events, no countries guard: the new event in B is fired for MSA", posted(evb.sent, "/api/history/set-startup").some((p) => p.body && p.body.tag === "MSA"), { sent: evb.sent.map((p) => p.path) });
      const del = await listInFlightCase(browser, live.base, "bdel", { page0: "decisions.html", listUrl: "/api/decisions/list", cards: "#decisionsList", swap: { "decisions.js": BACKOUT.decisionsNoListSeq } });
      bites("Decisions, no list guard: A's list arriving late is drawn over B's", /MSW_decision|msw_decisions/.test(del.shown.join(" ")), del.shown);
    }

    console.log("\n[13] Events and Decisions: A's list while B's is on its way, and Save once it lands"); lap("[13]");
    {
      const e = await staleCardCase(browser, live.base, "evs", { kind: "events" });
      rec("⭐ Events: while B's list loads, A's events are not on screen to click", !e.shownAtSwitch && !e.clicked, { shown: e.shownAtSwitch, clicked: e.clicked });
      rec("⭐ Events: …nor does the search bring them back", !e.shownBySearch, e.shownBySearch);
      rec("Events: …and the editor stays empty", e.editorMidLoad === ".", e.editorMidLoad);
      rec("Events: B's list is drawn once it lands (B has no event, and says so)", /No events/.test(e.listAfter) && !/mswev/.test(e.listAfter), e.listAfter.slice(0, 200));
      rec("⭐ Events: Save then writes nothing of A's event into B, and nothing into A", !/mswev|An Event|Of A\./.test(e.bText) && !e.changed.some((c) => /^A: /.test(c)),
        { changed: e.changed, bText: e.bText.slice(0, 400) });
      rec("Events: …with no script error on the page", e.errors.length === 0, e.errors);
      const d = await staleCardCase(browser, live.base, "des", { kind: "decisions" });
      rec("⭐ Decisions: while B's list loads, A's decisions are not on screen to click", !d.shownAtSwitch && !d.clicked, { shown: d.shownAtSwitch, clicked: d.clicked });
      rec("Decisions: …nor does the search bring them back, and the editor stays empty", !d.shownBySearch && d.editorMidLoad === "", { shown: d.shownBySearch, editor: d.editorMidLoad });
      rec("⭐ Decisions: Save posts nothing, and A and B stay byte-identical", posted(d.sent, "/api/decisions/save").length === 0 && d.changed.length === 0, { sent: d.sent.map((p) => p.path), changed: d.changed, said: d.said });
      rec("Decisions: …with no script error on the page", d.errors.length === 0, d.errors);
    }

    console.log("\n[14] Research: A's tree while B's is on its way: search, open, edit, Save Changes"); lap("[14]");
    {
      const o = await researchStaleTreeCase(browser, live.base, "rst");
      rec("A's msw_tech_a opened in A, through the search", o.openedInA && o.inA.shown && o.inA.id === "msw_tech_a", o.inA);
      rec("⭐ while B's tree loads, none of A's tree is left: the search does not offer msw_tech_a", !o.found && o.midLoad.techs.length === 0, { found: o.found, techs: o.midLoad.techs });
      rec("⭐ …and the form shows no technology (nothing typed there goes nowhere)", !o.midLoad.form.shown, o.midLoad.form);
      rec("⭐ Save Changes pressed then sends nothing, and says why", o.sentMidLoad.length === 0 && o.told, { sent: o.sentMidLoad.length, told: o.told });
      rec("⭐ A and B are byte-identical (B keeps its own msw_tech_a)", o.changed.length === 0, o.changed);
      rec("…and B's own tree is drawn once it lands", o.after.techs.includes("msw_tech_only_b"), o.after.techs);
      rec("…with no script error on the page", o.errors.length === 0, o.errors);
    }

    console.log("\n[15] Country Setup: A's MSA details and ideologies arriving after B's own MSA has opened; an edit saved"); lap("[15]");
    {
      const o = await countryCase(browser, live.base, "cs");
      rec("B's own MSA opened after the switch: 5 slots, 90 stability, B's five ideologies", o.inB.slots === "5" && o.inB.stability === "90"
        && o.inB.ideologies.includes("msw_ideo=10"), o.inB);
      rec("⭐ A's MSA details, arriving after that, do not land on it", o.afterDetails.slots === "5" && o.afterDetails.stability === "90", o.afterDetails);
      rec("⭐ A's ideologies, arriving after that, do not replace B's: the msw_ideo box is still there", o.afterIdeologies.ideologies.includes("msw_ideo=10")
        && o.afterIdeologies.slots === "5", o.afterIdeologies);
      rec("Save Details writes B's file only", posted(o.sent, "/api/history/save-country-details").length === 1 && JSON.stringify(o.changed) === JSON.stringify(["B: history/countries/MSA - Alpha.txt"]),
        { changed: o.changed, said: o.said });
      rec("⭐ …with the two popularities edited, and B's own slots, stability and msw_ideo kept", /democratic = 25/.test(o.bFile) && /neutrality = 45/.test(o.bFile)
        && /set_research_slots = 5/.test(o.bFile) && /set_stability = 0\.9/.test(o.bFile) && /msw_ideo = 10/.test(o.bFile), o.bFile);
      rec("…with no script error on the page", o.errors.length === 0, o.errors);
    }

    console.log("\n[16] BACK-OUT for 13-15"); lap("[16]");
    if (!Object.values(BACKOUT).every(Boolean)) rec("BACK-OUT: could not run, the fix is not where this test takes it out (see the first check)", false);
    else {
      const bites = (label, ok, detail) => rec(`BACK-OUT ${label} (the checks above bite)`, ok, detail);
      const e = await staleCardCase(browser, live.base, "bevs", { kind: "events", swap: { "events.js": BACKOUT.eventsNoListClear } });
      bites("Events, the list kept: A's event is clicked while B's list loads, and Save writes it into B", e.clicked && /mswev\.1|An Event/.test(e.bText),
        { clicked: e.clicked, bText: e.bText.slice(0, 300) });
      const d = await staleCardCase(browser, live.base, "bdes", { kind: "decisions", swap: { "decisions.js": BACKOUT.decisionsNoListClear } });
      bites("Decisions, the list kept: A's decision is clicked while B's list loads, and Save writes it into B", d.clicked && posted(d.sent, "/api/decisions/save").length === 1
        && d.changed.some((c) => /^B: /.test(c)), { clicked: d.clicked, changed: d.changed });
      const rt = await researchStaleTreeCase(browser, live.base, "brst", { "research.js": BACKOUT.researchNoTreeClear });
      bites("Research, the tree kept: the search opens A's msw_tech_a while B's tree loads, and the form shows it", rt.found && rt.midLoad.form.shown, { found: rt.found, form: rt.midLoad.form });
      const rw = await researchStaleTreeCase(browser, live.base, "brsw", { "research.js": BACKOUT.researchNoSaveWait });
      bites("Research, no wait for the tree: Save Changes sends a save while B's tree loads", rw.sentMidLoad.length === 1, { sent: rw.sentMidLoad.length });
      const rn = await researchStaleTreeCase(browser, live.base, "brsn", { "research.js": BACKOUT.researchNeither });
      bites("Research, neither: Save Changes writes A's msw_tech_a, cost 7, into B's file", rn.sentMidLoad.length === 1 && rn.changed.includes("B: common/technologies/msw_techs.txt"),
        { sent: rn.sentMidLoad.map((b) => ({ modPath: b.modPath, techs: (b.technologies || []).map((t) => t.id) })), changed: rn.changed });
      const cg = await countryCase(browser, live.base, "bcsg", { "country-setup.js": BACKOUT.countryNoGen });
      // The stability box then still shows what A's answer filled it with, and Save Details leaves a box it did not change as
      // the file says it (#a-rounded-stat-box-is-not-an-edit), so B's 0.9 stays; the slots are sent, and A's 3 is written.
      bites("Country Setup, no generation: A's 3 slots and 50 stability land on B's MSA, and Save Details writes the 3 slots into B",
        cg.afterDetails.slots === "3" && cg.afterDetails.stability === "50" && /set_research_slots = 3/.test(cg.bFile),
        { afterDetails: cg.afterDetails, bFile: cg.bFile });
      const ci = await countryCase(browser, live.base, "bcsi", { "country-setup.js": BACKOUT.countryNoIdeologyGuard });
      bites("Country Setup, no ideology guard: A's four boxes replace B's five, and the edit drops msw_ideo from B's file",
        !ci.afterIdeologies.ideologies.includes("msw_ideo=10") && !/msw_ideo/.test(ci.bFile), { afterIdeologies: ci.afterIdeologies, bFile: ci.bFile });
    }
  } catch (e) {
    rec("HARNESS", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    await browser.close().catch(() => {});
    await live.close();
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp */ }
  }
  lap("end");
  console.log("\n  sections started at: " + laps.join(", "));
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) {
    console.log("FAILED:\n  " + fails.join("\n  "));
    // The runner shows a failing file's last lines only: every failed check by name, on one line, so none is cut off.
    console.log(`FAILED (${fails.length}): ` + fails.map((f) => f.split("   -> ")[0].trim()).join(" | "));
    process.exit(1);
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
