// Turning on vanilla editing no longer promises that Steam's Verify integrity undoes what Nova does. ⛔ #verify-integrity-leaves-what-nova-adds
// (bug pass 5, MW-3, and its review)
//
// THE DEFECT: the Map editor's first Save with the base game's files as the mod asked "Turn it ON now and save?" and promised "• Undo any
// time with Steam → HOI4 → Verify integrity of game files." Home's switch said changes "are undone by Steam's 'Verify integrity of game
// files'". After that yes, + New state, New country, + new strategic region and + new supply area write NEW files into the game folder for
// the rest of the session, with no further question: run on a base-game mod they added 49 files, 44 at paths the game does not ship
// (history/states/1082-STATE_1082.txt holding Ile de France's province 9523, common/country_tags/00_nova_countries.txt, the country's
// history, names and 15 flags, map/strategicregions/zz_nova_regions.txt, map/supplyareas/zz_nova_areas.txt, localisation). Verify puts
// back the files the game ships that are changed or missing and leaves every other file where it is, so those stay, and load under every
// mod: a state 1082 is the id Nova gives the first new state on any base-game mod (server.js records such a leftover's state id conflict).
//
// THE REVIEW: Home's switch opens EVERY page, not the map alone (one flag on the server, allowVanillaEdits, that both write guards read,
// and five pages unlock their Save on it), and the first fix named only the map's additions there. Measured on a sandbox copy of the
// base game's text folders, with the switch on and the base game selected, each of those pages' own Save of a new item adds files the
// game does not ship: an event events/custom_events.txt and localisation/english/custom_events_l_english.yml; a decision
// common/decisions/custom_decisions.txt, its categories/custom_decisions_category.txt and their localisation; a national spirit
// common/ideas/custom_ideas.txt and its localisation; a character common/characters/custom_characters.txt and its localisation.
//
// THE FIX (text only; the creating tools are not refused in this release): every page that names Verify integrity says it restores the
// game's own files and leaves the files Nova adds; the two confirms that turn vanilla editing on name what the map's creating tools add
// and say those files load under every mod until deleted by hand; and Home's switch also names what each page it opens adds. The words
// "restores the files the game ships with … a file Nova adds there stays until you delete it" are the release's own elsewhere (the
// vanilla banner, a9a668f7), so the confirms say it the same way.
//
// What this pins, all derived from the source:
//   1-3. every string in public/ that names Verify integrity (comments masked): none calls it an undo, each says what it puts back and
//        what it leaves; the confirms that turn the switch on (in a page that POSTs /api/settings/allow-vanilla-edits) name the map's
//        additions and say they load under every mod;
//   4.   Home's switch (the page holding id="allowVanillaEditsToggle") names what each page it unlocks adds: the pages that ask the
//        server about the switch and unlock Save on it (setWriteControlsLocked(… vanillaEditsAllowed)), each named by its own <title>;
//   5.   THE PREMISE, on this test's own server and a stand-in game: with the switch OFF an event save on the base game is refused and
//        adds nothing (the control); ON, the Events, Decisions, National Spirit and Character pages' own Save of a new item each adds
//        files the game folder did not have, and Home's switch names every one of those pages.
// Back-out control: Home's map-only sentence back fails section 4 (and 5's last check); either old "undo" sentence back fails section 2.
// Every folder is this test's own mkdtemp sandbox, and every request goes to its own server, on a port the system picks.
// Run: node run-tests.js test-verify-integrity-is-not-promised-as-an-undo
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-verify-integrity-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), USER = path.join(SBX, "hoi4-user");
const GAME = path.join(SBX, "game"), WS = path.join(SBX, "workshop");
for (const d of [APP, MODS, USER, GAME, WS, path.join(SBX, "home"), path.join(SBX, "Documents")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: USER, NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"),
  HOI4_MODS_ROOT: MODS, HOI4_WORKSHOP_ROOT: WS, HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
// A stand-in base game: the program is the marker Nova reads; the pages make every folder they save into.
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
fs.writeFileSync(path.join(GAME, "launcher-settings.json"), JSON.stringify({ gameId: "hoi4", rawVersion: "1.20.0.0", version: "v1.20.0.0" }));
{ const log = console.log; console.log = (...a) => { if (typeof a[0] === "string" && a[0].startsWith("[API REQUEST]")) return; log(...a); }; }
const { maskJsComments } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700)));
  if (!ok) fails.push(label);
};

const PUB = path.join(__dirname, "public");
// every page script and page, comments masked in the scripts (an explanation above the text names the old promise)
const files = fs.readdirSync(PUB).filter((f) => /\.(js|html)$/i.test(f)).sort();
const texts = files.map((f) => {
  const raw = fs.readFileSync(path.join(PUB, f), "utf8").replace(/\r\n/g, "\n");
  return { f, code: /\.js$/i.test(f) ? maskJsComments(raw) : raw };
});
/** The statement a mention sits in: from the `window.confirm(` (or the start of the line) before it to the `);` that closes it. */
const statementAt = (code, at) => {
  const open = code.lastIndexOf("window.confirm(", at);
  const inConfirm = open !== -1 && at - open < 1500;
  const from = inConfirm ? open : code.lastIndexOf("\n", at) + 1;
  const end = code.indexOf(");", at);
  return { inConfirm, text: code.slice(from, end === -1 ? code.length : end + 2) };
};
/** A page that turns the switch on: its script POSTs /api/settings/allow-vanilla-edits. */
const postsTheSwitch = (code) => /fetch\(\s*"\/api\/settings\/allow-vanilla-edits"\s*,\s*\{[^}]{0,200}method:\s*"POST"/.test(code);
const sites = [];
for (const { f, code } of texts) for (let at = code.search(/Verify integrity/i); at !== -1; at = (() => { const n = code.slice(at + 1).search(/Verify integrity/i); return n === -1 ? -1 : at + 1 + n; })()) {
  const st = statementAt(code, at);
  sites.push({
    f, line: code.slice(0, at).split("\n").length, turnsTheSwitchOn: st.inConfirm && /\.js$/i.test(f) && postsTheSwitch(code),
    text: st.text.replace(/"\s*\+\s*"/g, "").replace(/\s+/g, " "),
  });
}

// The page that holds the switch, and the script that reads it.
const switchPage = texts.find((t) => /\.html$/i.test(t.f) && /id="allowVanillaEditsToggle"/.test(t.code));
const switchScript = texts.find((t) => /\.js$/i.test(t.f) && /["']allowVanillaEditsToggle["']/.test(t.code));
// The pages the switch unlocks: their script asks the server about it and unlocks Save on its answer. Each is named by its own <title>
// ("Event Maker — Nova Modding Suite" → "event").
const unlocked = texts.filter((t) => /\.js$/i.test(t.f)
  && /fetch\(\s*"\/api\/settings\/allow-vanilla-edits"\s*\)/.test(t.code)
  && /setWriteControlsLocked\([^)]*vanillaEditsAllowed/.test(t.code))
  .map((t) => {
    // `<script src="events.js?v=…">` or `<script src="./characters.js?v=…">`
    const page = texts.find((h) => /\.html$/i.test(h.f) && new RegExp(`<script[^>]*src="(?:\\./)?${t.f.replace(/\./g, "\\.")}(?:\\?[^"]*)?"`).test(h.code));
    const title = page && (page.code.match(/<title>\s*([^<]*?)\s*(?:—|<)/) || [])[1];
    return { script: t.f, page: page && page.f, noun: title ? title.replace(/\s+(Maker|Setup|Editor)$/i, "").toLowerCase() : null };
  });
const nounOfScript = (f) => (unlocked.find((u) => u.script === f) || {}).noun || null;
const homeSite = sites.find((s) => switchScript && s.f === switchScript.f && s.turnsTheSwitchOn);

const doesNotPromiseUndo = (t) => !/\bundo\b|\bundone\b|\bundoes\b/i.test(t);
const saysWhatItPutsBack = (t) => /restores the files the game ships with|puts back the game's own files Nova changed/.test(t);
const saysWhatItLeaves = (t) => /a file Nova adds there stays until you delete it|does not remove files Nova adds/.test(t);
const MAP_ADDS = ["state", "country", "flag", "strategic region", "supply area"];
const namesTheMapsAdditions = (t) => MAP_ADDS.every((w) => t.includes(w)) && /their names|the files that name them/.test(t);
const saysTheyLoadEverywhere = (t) => /load under every mod until you delete them by hand/.test(t);

console.log("1. Where the pages speak of Verify integrity");
rec("THE CONTROL: the Map editor's vanilla Save confirm and Home's vanilla switch both do, and both turn the switch on (and are found)",
  sites.some((s) => s.f === "map.js" && s.turnsTheSwitchOn) && !!homeSite, sites.map((s) => `${s.f}:${s.line}${s.turnsTheSwitchOn ? " (turns it on)" : ""}`));

console.log("\n2. ⭐⭐⭐ None promises it as an undo, and each says what it puts back and what it leaves");
for (const s of sites) {
  const t = s.text;
  rec(`⭐⭐⭐ ${s.f}:${s.line} does not call Verify integrity an undo`, doesNotPromiseUndo(t), t);
  rec(`⭐⭐⭐ ${s.f}:${s.line} says it restores the game's own files`, saysWhatItPutsBack(t), t);
  rec(`⭐⭐⭐ ${s.f}:${s.line} says a file Nova adds is not removed`, saysWhatItLeaves(t), t);
}

console.log("\n3. ⭐⭐⭐ Each confirm that turns vanilla editing on names what the map adds, and that it loads under every mod");
for (const s of sites.filter((x) => x.turnsTheSwitchOn)) {
  rec(`⭐⭐⭐ ${s.f}:${s.line} names what the map's creating tools add (${MAP_ADDS.join(", ")}, and their names)`, namesTheMapsAdditions(s.text), s.text);
  rec(`⭐⭐ ${s.f}:${s.line} says those load under every mod until deleted by hand`, saysTheyLoadEverywhere(s.text), s.text);
}

console.log("\n4. ⭐⭐⭐ Home's switch opens every page, so it names what each page it unlocks adds");
rec("the switch is on a page, read by its script (derived: id=\"allowVanillaEditsToggle\")", !!switchPage && !!switchScript, { page: switchPage && switchPage.f, script: switchScript && switchScript.f });
rec("the pages the switch unlocks are found, each named by its <title> (derived: they ask about the switch and unlock Save on it)",
  unlocked.length >= 4 && unlocked.every((u) => u.page && u.noun), unlocked);
for (const u of unlocked) {
  rec(`⭐⭐⭐ Home's switch names what the ${u.page} page adds ("${u.noun}")`, !!homeSite && homeSite.text.toLowerCase().includes(u.noun || "\u0000"), homeSite && homeSite.text);
}

function serve(app) {
  return new Promise((resolve, reject) => {
    const s = app.listen(0, "127.0.0.1", () => resolve({ base: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((r) => { try { s.closeAllConnections(); } catch (_) {} s.close(r); }) }));
    s.once("error", reject);
  });
}
const listGame = () => {
  const out = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else out.push(path.relative(GAME, p).replace(/\\/g, "/")); } };
  walk(GAME);
  return out.sort();
};

(async () => {
  console.log("\n5. ⭐⭐⭐ THE PREMISE: with the switch ON, every page Home's switch opens adds files to the game folder");
  const { createApp } = require("./server.js");
  const live = await serve(createApp());
  const send = async (method, url, body) => {
    const init = body === undefined ? { method } : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
    const r = await fetch(live.base + url, init);
    let d = null;
    try { d = await r.json(); } catch (_) { d = null; }
    return { status: r.status, d: d || {} };
  };
  // home.js's toggle: POST /api/settings/allow-vanilla-edits { allowed }
  const setSwitch = async (allowed) => (await send("POST", "/api/settings/allow-vanilla-edits", { allowed })).d.allowed === allowed;
  try {
    const list = (await send("GET", "/api/mods/list")).d;
    const game = (list.mods || []).find((m) => m.isVanilla === true);
    rec("the mod list offers the stand-in game as the Vanilla entry", !!game && path.resolve(game.path) === path.resolve(GAME), (list.mods || []).map((m) => [m.name, m.isVanilla]));
    const modPath = game ? game.path : GAME;
    // events.js's Save of a new event, in the namespace its New event button fills in (custom_events)
    const eventBody = {
      modPath, namespace: "custom_events", id: "1", type: "country_event", title: "Probe title", description: "Probe description", picture: "",
      triggeredOnly: "no", hidden: "no", fireOnce: "no", major: "no", mtthDays: 0, trigger: "", immediate: "", after: "", timeoutDays: 0,
      options: [{ name: "custom_events.1.a", title: "Probe option", script: "", aiChance: null, trigger: "" }],
    };
    // decisions.js's Save of a new decision with the form's defaults, in the category it offers first (custom_decisions)
    const decisionBody = {
      modPath, categoryId: "custom_decisions", id: "probe_decision", fileName: "", categoryIcon: "", previousId: "", previousCategoryId: "",
      name: "Probe decision", cost: "50", icon: "", days: "365", fireOnce: "yes", available: "", modifier: "", effect: "add_political_power = 10",
      decisionType: "normal", scope: "country", cooldown: "0", targetTrigger: "", removeEffect: "", activation: "", cancelTrigger: "",
      selectableMission: "", cancelEffect: "", targetRootTrigger: "", targetArray: "", aiHintPpCost: "", fixedRandomSeed: "",
      targetNonExisting: "", targetsDynamic: "", isGood: "no", visible: "", allowed: "", aiWillDo: "", priority: "", cancelIfNotVisible: "",
      customCostText: "", customCostTrigger: "", targetedModifier: "", removeTrigger: "", onMapMode: "", highlightStates: "",
    };
    // ideas.js's Save of a new country spirit into the file its form fills in (custom_ideas.txt)
    const spiritBody = {
      modPath, ideaId: "probe_spirit", targetRelativeFile: "custom_ideas.txt", targetLocalizationPath: "localisation/english/custom_ideas_l_english.yml",
      name: "Probe spirit", desc: "Probe description", picture: "", selectedEffects: ["modifier = {\nstability_factor = 0.05\n}"],
      formSections: ["allowed", "equipment_bonus", "visible", "on_add", "modifier", "allowed_civil_war"],
      mode: "create", category: "country", traits: "", cost: "", removalCost: "", ledger: "",
    };
    // characters.js's collect() for a new character into the file its form fills in (custom_characters.txt)
    const characterBody = {
      modPath, token: "GER_probe_character", name: "Probe Character", gender: "", file: "custom_characters.txt",
      portraitCivLarge: "", portraitCivSmall: "", portraitArmyLarge: "", portraitArmySmall: "", portraitNavyLarge: "", portraitNavySmall: "",
      roleLeader: false, leaderIdeology: "", leaderExpire: "", leaderTraits: "",
      roleAdvisor: true, advisorSlot: "political_advisor", advisorCost: "150", advisorLedger: "", advisorIdeaToken: "GER_probe_character_advisor", advisorTraits: "",
      roleGeneral: false, generalType: "corps_commander", loadedRoles: null,
      genSkill: "3", genAttack: "3", genDefense: "3", genPlanning: "2", genLogistics: "2", generalTraits: "",
    };

    rec("THE CONTROL: the switch is off", (await send("GET", "/api/settings/allow-vanilla-edits")).d.allowed === false);
    let before = listGame();
    const off = await send("POST", "/api/events/save", eventBody);
    rec("THE CONTROL: with the switch off, an event saved on the base game is refused and adds nothing",
      off.status === 400 && /vanilla Hearts of Iron IV directory/.test(String(off.d.error || "")) && JSON.stringify(listGame()) === JSON.stringify(before), off);

    rec("the switch is on (home.js's request)", await setSwitch(true));
    const added = [];
    for (const [script, url, body] of [
      ["events.js", "/api/events/save", eventBody],
      ["decisions.js", "/api/decisions/save", decisionBody],
      ["ideas.js", "/api/ideas/upsert-definition", spiritBody],
      ["characters.js", "/api/characters/save", characterBody],
    ]) {
      before = listGame();
      const r = await send("POST", url, body);
      const now = listGame();
      const gained = now.filter((p) => !before.includes(p));
      rec(`⭐⭐⭐ ${script}'s Save of a new item on the base game adds files the game folder did not have`, r.status === 200 && gained.length > 0, { status: r.status, error: r.d.error, gained });
      if (gained.length) console.log(`         ${script} added: ${gained.join(", ")}`);
      if (r.status === 200 && gained.length) added.push(script);
    }
    rec("⭐⭐⭐ Home's switch names every page whose Save added files there (by the page's own <title>)",
      added.length === 4 && added.every((f) => nounOfScript(f) && !!homeSite && homeSite.text.toLowerCase().includes(nounOfScript(f))),
      { added: added.map((f) => [f, nounOfScript(f)]), home: homeSite && homeSite.text });
  } catch (e) {
    rec("HARNESS", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    try { await setSwitch(false); } catch (_) { /* the server is this test's own */ }
    await live.close();
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp */ }
  }
  console.log(`\n=== Verify integrity is not promised as an undo: ${checks} checks, ${fails.length} failed ===`);
  if (fails.length) {
    fails.forEach((f) => console.log("   FAILED: " + f));
    // The runner shows a failing file's last lines only: every failed check by name, on one line, so none is cut off.
    console.log(`FAILED (${fails.length}): ` + fails.join(" | "));
  }
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
