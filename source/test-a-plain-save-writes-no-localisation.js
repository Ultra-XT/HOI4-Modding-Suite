// ⛔ #a-plain-save-writes-no-localisation — OPENING AN EVENT OR A DECISION AND SAVING IT UNCHANGED WRITES NO LOCALISATION.
//
// The base game writes values with BARE inner quotes (446 english lines, measured 2026-11-29), and the parser closed each
// at its first one (#loc-value-ends-at-the-last-quote). So the Events editor opened
//
//     news.190.c: "A symbol of the "dear friendship" between our nations."
//
// as "A symbol of the ", the page trimmed the box, and a Save that changed nothing found "A symbol of the" differing from
// the base game's text and wrote it into the mod: the game then showed the cut text, from the mod, for good. The same went
// for a mod's OWN line: `arme.6.t:0 "The "Iron" Front"` was rewritten as `"The \"Iron\" Front"` (or worse, cut) by a save
// nobody made an edit in, and a value like `"Our "friends" #1 in the world"` lost everything after `friends`.
//
// And an EDITED save rebuilt the whole line: the event writer kept the trailing comment but dropped the indent and version
// digit (` arme.5.t:0` came back at column 0), and the decision writer replaced the entire match, so
// `\tmy_dec2:1 "Old title" # note` came back as `my_dec2:0 "New title"` (#loc-writer-keeps-the-line).
//
// Everything here goes through the real endpoints with the body the page sends: the list is fetched as public/events.js and
// public/decisions.js fetch it, the boxes are filled the way their click handlers fill them (through each page's own
// unescapeLocForEdit, extracted from the shipped file), and read back the way Save reads them (trimmed). The base game is a
// sandbox folder holding hoi4.exe and real lines copied from the game's english files.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

// Every folder Nova writes to is this test's own, set BEFORE server.js loads, which reads them as it loads.
const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-plain-save-loc-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game");
for (const d of [APP, MODS, GAME, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "workshop")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"), HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});

const BOM = String.fromCharCode(0xfeff);
const put = (root, rel, body) => { const p = path.join(root, ...rel.split("/")); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body, "utf8"); return p; };

// ── the base game: its program, and lines copied verbatim from its english files ─────────────────────────────────────
put(GAME, "hoi4.exe", "");
put(GAME, "localisation/english/events_l_english.yml", BOM + [
  "l_english:",
  ' stability.37.t: ""A Somber and Sacred Duty""',
  ' news.190.c: "A symbol of the "dear friendship" between our nations."',
  ' DOD_hungary.6.b: ""Democracy" at work."',
  ' mutiny_event.3.a: "Good speech."',
  ' SPA_the_plan_imperial: "The "Plan Imperial""',
  // Two more shapes a box comes back in that are not edits: a value the page shows RESOLVED, and one it TRIMS.
  ' AAT_Sweden.38.t: "[FROM.GetName] moves to puppet [DEN.GetName]"',
  ' AAT_Sweden.39.t: "$AAT_Sweden.38.t$"',
  ' AAT_norway_monarchist.2.t: "The King Is Dead! "',
  ' AAT_Sweden.24.a: "Very disappointing. "',
  ' PRC_border_wars_cat: "Border Conflicts"',
  ' SLO_little_war_warning_mission: "$PRC_border_wars_cat$"',
  ' RAJ_deploy_emergency_healthcare: "Deploy Emergency Healthcare "',
  "",
].join("\n"));

// ── the mod ──────────────────────────────────────────────────────────────────────────────────────────────────────────
const MOD = path.join(MODS, "plainsave");
put(MOD, "descriptor.mod", 'name="Plain Save"\nsupported_version="1.16.*"\n');
put(MOD, "events/probe_events.txt", [
  "add_namespace = stability",
  "add_namespace = arme",
  "add_namespace = AAT_Sweden",
  "",
  "country_event = {",
  "\tid = AAT_Sweden.39",
  "\ttitle = AAT_Sweden.39.t",
  "\tdesc = AAT_norway_monarchist.2.t",
  "\tis_triggered_only = yes",
  "\toption = {",
  "\t\tname = AAT_Sweden.24.a",
  "\t}",
  "}",
  "",
  "country_event = {",
  "\tid = stability.37",
  "\ttitle = stability.37.t",
  "\tdesc = news.190.c",
  "\tpicture = GFX_report_event_generic_read_write",
  "\tis_triggered_only = yes",
  "\toption = {",
  "\t\tname = DOD_hungary.6.b",
  "\t}",
  "\toption = {",
  "\t\tname = mutiny_event.3.a",
  "\t}",
  "}",
  "",
  "country_event = {",
  "\tid = arme.6",
  "\ttitle = arme.6.t",
  "\tdesc = arme.6.d",
  "\tis_triggered_only = yes",
  "\toption = {",
  "\t\tname = arme.6.a",
  "\t}",
  "}",
  "",
  "country_event = {",
  "\tid = arme.5",
  "\ttitle = arme.5.t",
  "\tdesc = arme.5.d",
  "\tis_triggered_only = yes",
  "\toption = {",
  "\t\tname = arme.5.a",
  "\t}",
  "}",
  "",
].join("\n"));
// The modder's own file, CRLF, with captions above keys and every prefix shape: a leading space, a TAB, a `:1`, a note.
const ARME = put(MOD, "localisation/english/arme_l_english.yml", BOM + [
  "l_english:",
  " # The Iron Front",
  ' arme.6.t:0 "The "Iron" Front"',
  ' arme.6.a:0 "So be it."',
  " # Fifth",
  ' arme.5.t:0 "Old five"',
  '\tarme.5.d:1 "Old desc" # note',
  ' arme.5.a:0 "Fine."',
  "",
].join("\r\n"));
// Nova's own fallback file, which the events list reads first (loadEventLocalizations).
const CUSTOM_EV = put(MOD, "localisation/english/custom_events_l_english.yml", BOM + [
  "l_english:",
  ' arme.6.d:0 "Our "friends" #1 in the world"',
  "",
].join("\n"));
put(MOD, "common/decisions/categories/probe_categories.txt", "probe_category = {\n}\n");
put(MOD, "common/decisions/probe_decisions.txt", [
  "probe_category = {",
  "\tprobe_plan = {",
  "\t\tname = SPA_the_plan_imperial",
  "\t\tcost = 10",
  "\t\tcomplete_effect = {",
  "\t\t\tadd_political_power = 1",
  "\t\t}",
  "\t}",
  "\tmy_dec = {",
  "\t\tcost = 5",
  "\t\tcomplete_effect = {",
  "\t\t\tadd_political_power = 1",
  "\t\t}",
  "\t}",
  "\tmy_dec2 = {",
  "\t\tcost = 5",
  "\t\tcomplete_effect = {",
  "\t\t\tadd_political_power = 2",
  "\t\t}",
  "\t}",
  "\tSLO_little_war_warning_mission = {",
  "\t\tcost = 5",
  "\t\tcomplete_effect = {",
  "\t\t\tadd_political_power = 3",
  "\t\t}",
  "\t}",
  "\tRAJ_deploy_emergency_healthcare = {",
  "\t\tcost = 5",
  "\t\tcomplete_effect = {",
  "\t\t\tadd_political_power = 4",
  "\t\t}",
  "\t}",
  "}",
  "",
].join("\n"));
const DECS = put(MOD, "localisation/english/probe_decisions_l_english.yml", BOM + [
  "l_english:",
  " # the decree",
  ' my_dec:0 "The "Iron" Decree"',
  ' my_dec_desc:0 "Signed by "the" council."',
  " # the second one",
  '\tmy_dec2:1 "Old title" # note',
  ' my_dec2_desc:0 "Its tooltip."',
  "",
].join("\n"));

const { createApp } = require("./server.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 500)));
  if (!ok) fails.push(label);
};

// Each page's own unescapeLocForEdit, out of the shipped file (the extraction test-loc-edit-roundtrip.js uses).
const extractUnescape = (file) => {
  const src = fs.readFileSync(path.join(__dirname, "public", file), "utf8").split(/\r?\n/);
  const start = src.findIndex((l) => l.includes("function unescapeLocForEdit"));
  if (start === -1) throw new Error(`public/${file} has no unescapeLocForEdit`);
  let depth = 0, end = -1;
  for (let i = start; i < src.length; i++) {
    for (const c of src[i]) { if (c === "{") depth++; else if (c === "}") depth--; }
    if (i > start && depth === 0) { end = i; break; }
  }
  return eval("(" + src.slice(start, end + 1).join("\n") + ")");
};
const evUnescape = extractUnescape("events.js");
const decUnescape = extractUnescape("decisions.js");

// What the mod's localisation folder holds, file by file, so "nothing changed" is a byte comparison of all of it.
const LOCDIR = path.join(MOD, "localisation");
function snapshot() {
  const out = new Map();
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else out.set(path.relative(LOCDIR, p), crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex"));
    }
  };
  walk(LOCDIR);
  return out;
}
const diffSnap = (a, b) => {
  const out = [];
  for (const [k, v] of b) if (!a.has(k)) out.push(`+${k}`); else if (a.get(k) !== v) out.push(`~${k}`);
  for (const k of a.keys()) if (!b.has(k)) out.push(`-${k}`);
  return out;
};
const modDefines = (key) => {
  const re = new RegExp(`^[ \\t]*${key.replace(/\./g, "\\.")}:\\d*[ \\t]*"`, "m");
  const hits = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (re.test(fs.readFileSync(p, "utf8"))) hits.push(e.name); } };
  walk(LOCDIR);
  return hits;
};

// public/events.js: the click handler fills the boxes, Save reads them back trimmed.
function eventBody(evt, edits = {}) {
  const idSplit = /^(.+)\.([^.]+)$/.exec(String(evt.fullId || ""));
  const namespace = (idSplit && idSplit[1]) || "custom_events", id = (idSplit && idSplit[2]) || "";
  const box = (k, v) => (Object.prototype.hasOwnProperty.call(edits, k) ? edits[k] : evUnescape(v || ""));
  return {
    modPath: MOD, namespace, id,
    type: evt.type || "country_event",
    title: String(box("title", evt.title)).trim(),
    description: String(box("description", evt.description)).trim(),
    picture: String(evt.picture || "").trim(),
    triggeredOnly: evt.triggeredOnly === "yes" ? "yes" : "no",
    hidden: evt.hidden === "yes" ? "yes" : "no",
    fireOnce: evt.fireOnce === "yes" ? "yes" : "no",
    major: evt.major === "yes" ? "yes" : "no",
    mtthDays: parseInt(evt.mtthDays || 0, 10) || 0,
    trigger: String(evt.trigger || "").trim(),
    immediate: String(evt.immediate || "").trim(),
    after: String(evt.after || "").trim(),
    timeoutDays: parseInt(evt.timeoutDays || 0, 10) || 0,
    options: (evt.options || []).map((opt) => {
      const ai = (opt.aiChance != null && opt.aiChance !== "") ? String(opt.aiChance).trim() : "";
      return {
        name: String(opt.name || "").trim() || `${namespace}.${id}.a`,
        title: String(evUnescape(opt.title || "")).trim() || "",
        script: String(opt.script || "").trim() || "",
        aiChance: ai === "" ? null : Number(ai),
        trigger: String(opt.trigger || "").trim(),
      };
    }),
  };
}
// public/decisions.js: the same, for a decision in its category.
function decisionBody(cat, dec, edits = {}) {
  const readable = (id) => String(id || "new_decision").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  const t = (v) => String(v || "").trim();
  const isMission = (dec.decisionType || "normal") === "mission";
  const nameBox = Object.prototype.hasOwnProperty.call(edits, "name") ? edits.name : decUnescape(dec.name || readable(dec.id));
  return {
    modPath: MOD, categoryId: cat.id, id: dec.id, fileName: cat.fileName, categoryIcon: "",
    previousId: dec.id, previousCategoryId: cat.id,
    name: String(nameBox).trim() || readable(dec.id),
    cost: (dec.cost !== "" && dec.cost != null) ? dec.cost : "0",
    icon: t(dec.icon), days: dec.days || "0", fireOnce: dec.fireOnce === "yes" ? "yes" : "no",
    available: t(dec.available), modifier: t(dec.modifier), effect: t(dec.effect),
    decisionType: dec.decisionType || "normal", scope: dec.scope || "country", cooldown: dec.cooldown || "0",
    targetTrigger: t(dec.targetTrigger), removeEffect: t(dec.removeEffect),
    activation: isMission ? t(dec.activation) : "", cancelTrigger: t(dec.cancelTrigger),
    selectableMission: isMission ? (dec.selectableMission === "yes" ? "yes" : "no") : "",
    cancelEffect: t(dec.cancelEffect), targetRootTrigger: t(dec.targetRootTrigger), targetArray: t(dec.targetArray),
    aiHintPpCost: t(dec.aiHintPpCost), fixedRandomSeed: t(dec.fixedRandomSeed), targetNonExisting: t(dec.targetNonExisting),
    targetsDynamic: t(dec.targetsDynamic), isGood: isMission ? (dec.isGood === "yes" ? "yes" : "no") : "no",
    visible: t(dec.visible), allowed: t(dec.allowed), aiWillDo: t(dec.aiWillDo), priority: t(dec.priority),
    cancelIfNotVisible: dec.cancelIfNotVisible === "yes" ? "yes" : "", customCostText: t(dec.customCostText),
    customCostTrigger: t(dec.customCostTrigger), targetedModifier: t(dec.targetedModifier), removeTrigger: t(dec.removeTrigger),
    onMapMode: t(dec.onMapMode), highlightStates: t(dec.highlightStates),
  };
}
const lines = (p) => fs.readFileSync(p, "utf8").replace(BOM, "").split(/\r?\n/);
// comment text -> the key on the next code line (the caption map CLAUDE.md asks for, never a multiset)
const captions = (p) => {
  const ls = lines(p), out = {};
  ls.forEach((l, i) => {
    const c = /^\s*#\s*(.*)$/.exec(l);
    if (!c) return;
    for (let j = i + 1; j < ls.length; j++) { const k = /^\s*([A-Za-z0-9_.]+):/.exec(ls[j]); if (k) { out[c[1]] = k[1]; break; } }
  });
  return out;
};

const server = createApp().listen(0, "127.0.0.1", async () => {
  const base = `http://127.0.0.1:${server.address().port}`;
  const get = async (u) => (await fetch(base + u)).json();
  const post = async (u, body) => {
    const r = await fetch(base + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  const eventsNow = async () => {
    const d = await get(`/api/events/list?modPath=${encodeURIComponent(MOD)}`);
    return new Map(((d && d.events) || []).map((e) => [e.fullId, e]));
  };
  const decisionsNow = async () => {
    const d = await get(`/api/decisions/list?modPath=${encodeURIComponent(MOD)}`);
    const out = new Map();
    for (const cat of (d && d.categories) || []) for (const dec of cat.decisions || []) out.set(dec.id, { cat, dec });
    return out;
  };
  try {
    console.log("\n[events] the list shows the text the game shows");
    let ev = await eventsNow();
    const s37 = ev.get("stability.37"), a6 = ev.get("arme.6");
    rec("the events list has the probe events", !!s37 && !!a6 && ev.has("arme.5"), [...ev.keys()]);
    if (!s37 || !a6) throw new Error("fixture events missing");
    rec("a base-game title that is ALL quote is read whole", s37.title === '"A Somber and Sacred Duty"', s37.title);
    rec("a base-game value with inner quotes is read to its last quote", s37.description === 'A symbol of the "dear friendship" between our nations.', s37.description);
    rec("…and an option's", (s37.options || [])[0] && s37.options[0].title === '"Democracy" at work.', s37.options && s37.options[0]);
    rec("the mod's own inner-quote title is read whole", a6.title === 'The "Iron" Front', a6.title);
    rec("…and a value whose inner quote a `#` follows (Nova's own fallback file)", a6.description === 'Our "friends" #1 in the world', a6.description);

    console.log("\n[events] a plain Save writes no localisation at all");
    let before = snapshot();
    let r = await post("/api/events/save", eventBody(s37));
    rec("the base-game event saves", r.status === 200 && r.body && !r.body.error, r.body);
    rec("no localisation file in the mod changed or appeared", diffSnap(before, snapshot()).length === 0, diffSnap(before, snapshot()));
    for (const k of ["stability.37.t", "news.190.c", "DOD_hungary.6.b", "mutiny_event.3.a"]) {
      rec(`the mod gained no copy of the base game's ${k}`, modDefines(k).length === 0, modDefines(k));
    }
    const sw = ev.get("AAT_Sweden.39");
    rec("the list shows a `$key$` title resolved, and keeps a value's trailing space", !!sw && sw.title === "[FROM.GetName] moves to puppet [DEN.GetName]" &&
      sw.description === "The King Is Dead! " && (sw.options || [])[0] && sw.options[0].title === "Very disappointing. ", sw && { t: sw.title, d: sw.description, o: sw.options });
    before = snapshot();
    r = await post("/api/events/save", eventBody(sw));
    rec("the event whose boxes came back resolved and trimmed saves", r.status === 200 && r.body && !r.body.error, r.body);
    rec("…and no localisation file in the mod changed or appeared", diffSnap(before, snapshot()).length === 0, diffSnap(before, snapshot()));
    for (const k of ["AAT_Sweden.39.t", "AAT_norway_monarchist.2.t", "AAT_Sweden.24.a"]) {
      rec(`the mod gained no copy of the base game's ${k}`, modDefines(k).length === 0, modDefines(k));
    }
    before = snapshot();
    r = await post("/api/events/save", eventBody(a6));
    rec("the mod's own event saves", r.status === 200 && r.body && !r.body.error, r.body);
    rec("its inner-quote lines are byte-identical: no localisation file changed", diffSnap(before, snapshot()).length === 0, diffSnap(before, snapshot()));
    rec("…and `#1 in the world` is still there", /arme\.6\.d:0 "Our "friends" #1 in the world"/.test(fs.readFileSync(CUSTOM_EV, "utf8")), fs.readFileSync(CUSTOM_EV, "utf8"));

    console.log("\n[events] an edited Save changes the value and nothing else on its line");
    const capsBefore = captions(ARME);
    const arme5Before = lines(ARME);
    ev = await eventsNow();
    r = await post("/api/events/save", eventBody(ev.get("arme.5"), { title: "New five", description: "New desc" }));
    rec("the edited event saves", r.status === 200 && r.body && !r.body.error, r.body);
    let after = lines(ARME);
    rec("the title kept its leading space and its key", after.includes(' arme.5.t:0 "New five"'), after.filter((l) => /arme\.5\.t/.test(l)));
    rec("the description kept its TAB, its `:1` and its note", after.includes('\tarme.5.d:1 "New desc" # note'), after.filter((l) => /arme\.5\.d/.test(l)));
    rec("every other line is as it was", after.length === arme5Before.length && after.every((l, i) => l === arme5Before[i] || /arme\.5\.[td]:/.test(l)),
      after.filter((l, i) => l !== arme5Before[i]));
    rec("each comment still captions the key it captioned", JSON.stringify(captions(ARME)) === JSON.stringify(capsBefore), { before: capsBefore, after: captions(ARME) });
    const raw = fs.readFileSync(ARME, "utf8");
    rec("the CRLF file is still CRLF throughout", !/[^\r]\n/.test(raw) && raw.includes("\r\n"), (raw.match(/[^\r]\n/g) || []).length);
    rec("the mod defines the edited keys once each", modDefines("arme.5.t").length === 1 && modDefines("arme.5.d").length === 1, [modDefines("arme.5.t"), modDefines("arme.5.d")]);

    console.log("\n[decisions] the list shows the text the game shows");
    let dm = await decisionsNow();
    const plan = dm.get("probe_plan"), mine = dm.get("my_dec");
    rec("the decisions list has the probe decisions", !!plan && !!mine && dm.has("my_dec2"), [...dm.keys()]);
    if (!plan || !mine) throw new Error("fixture decisions missing");
    rec("a decision named by a base-game key with inner quotes is read whole", plan.dec.name === 'The "Plan Imperial"', plan.dec.name);
    rec("the mod's own inner-quote name is read whole", mine.dec.name === 'The "Iron" Decree', mine.dec.name);

    console.log("\n[decisions] a plain Save writes no localisation at all");
    before = snapshot();
    r = await post("/api/decisions/save", decisionBody(plan.cat, plan.dec));
    rec("the decision named by a base-game key saves", r.status === 200 && r.body && !r.body.error, r.body);
    rec("no localisation file in the mod changed or appeared", diffSnap(before, snapshot()).length === 0, diffSnap(before, snapshot()));
    rec("the mod gained no copy of the base game's SPA_the_plan_imperial", modDefines("SPA_the_plan_imperial").length === 0, modDefines("SPA_the_plan_imperial"));
    for (const id of ["SLO_little_war_warning_mission", "RAJ_deploy_emergency_healthcare"]) {
      const d = dm.get(id);
      if (!d) { rec(`the decisions list has ${id}`, false, [...dm.keys()]); continue; }
      before = snapshot();
      r = await post("/api/decisions/save", decisionBody(d.cat, d.dec));
      rec(`${id} (its name came back ${id.startsWith("SLO") ? "resolved" : "trimmed"}) saves`, r.status === 200 && r.body && !r.body.error, r.body);
      rec(`…and no localisation file in the mod changed or appeared`, diffSnap(before, snapshot()).length === 0, diffSnap(before, snapshot()));
      rec(`the mod gained no copy of the base game's ${id}`, modDefines(id).length === 0, modDefines(id));
    }
    before = snapshot();
    r = await post("/api/decisions/save", decisionBody(mine.cat, mine.dec));
    rec("the mod's own decision saves", r.status === 200 && r.body && !r.body.error, r.body);
    rec("its inner-quote line is byte-identical: no localisation file changed", diffSnap(before, snapshot()).length === 0, diffSnap(before, snapshot()));

    console.log("\n[decisions] an edited Save changes the value and nothing else on its line");
    const decCaps = captions(DECS);
    const decBefore = lines(DECS);
    dm = await decisionsNow();
    const two = dm.get("my_dec2");
    r = await post("/api/decisions/save", decisionBody(two.cat, two.dec, { name: "New title" }));
    rec("the renamed decision saves", r.status === 200 && r.body && !r.body.error, r.body);
    after = lines(DECS);
    rec("the name kept its TAB, its `:1` and its note", after.includes('\tmy_dec2:1 "New title" # note'), after.filter((l) => /my_dec2:/.test(l)));
    rec("every other line is as it was", after.length === decBefore.length && after.every((l, i) => l === decBefore[i] || /my_dec2:/.test(l)),
      after.filter((l, i) => l !== decBefore[i]));
    rec("each comment still captions the key it captioned", JSON.stringify(captions(DECS)) === JSON.stringify(decCaps), { before: decCaps, after: captions(DECS) });
    rec("the mod defines my_dec2 once", modDefines("my_dec2").length === 1, modDefines("my_dec2"));
  } catch (e) {
    console.error("HARNESS ERROR", e && e.stack ? e.stack.split("\n").slice(0, 8).join("\n") : e);
    fails.push("harness");
  } finally {
    try { server.closeAllConnections(); } catch (_) {}
    server.close();
    try { fs.rmSync(SBX, { recursive: true, force: true }); } catch (_) {}
    console.log(`\n=== a plain save writes no localisation: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((f) => console.log("   FAILED: " + f)); process.exitCode = 1; }
    if (checks < 30) { console.log(`   too few checks (${checks})`); process.exitCode = 1; }
  }
});
server.on("error", (e) => { console.error("listen error:", e.message); process.exitCode = 1; });
