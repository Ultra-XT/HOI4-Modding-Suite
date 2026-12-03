// ⛔ FOUR SAVES THAT CHANGED SOMETHING NOBODY TOUCHED — found by the 1.0.8 bug-pass reviewers beside the fixes they checked.
//
//  A. #an-option-is-named-by-its-own-name-line — the Events list named an option by the FIRST `name =` anywhere in its block.
//     Vanilla's japan.3 writes `add_tech_bonus = { name = japan.3.t … }` above its real `name = japan.3.a`, so the list handed
//     the page the bonus's name and a Save that changed nothing wrote it over the option's own (20 of 82,232 options across the
//     base game, MD, R56, RoN and OWB put a nested name first). A `# name = …` note above the real line counted too.
//  B. #an-unchanged-focus-text-is-never-cut — /api/localization/upsert trimmed and cut to 1,600 characters every name and
//     description the focus page sent, and the page sends both for every edited focus. Renaming a focus whose description is
//     longer, or starts with a line break, rewrote that description: MD's BRA_amazon_conservation_system_decision_category_desc
//     lost its opening line break and 88 characters off its end. In the file the focus page picked, and in the file that
//     already held the key (the redirect branch), alike.
//  C. #a-refused-research-tab-writes-nothing — a new research tab refused for want of a research screen to copy (an add-on
//     whose base mod is not installed) had already written its technology_folders entry and made interface/.
//  D. #a-details-save-that-changes-nothing-writes-nothing — Country Setup's Save Details rewrote the mod's country file, and
//     filed a backup of it, when nothing had changed.
//
// Every request is the body the page sends (public/events.js, public/app.js's focus save, public/research.js, public/country-setup.js).
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

// Every folder Nova writes to is this test's own, set BEFORE server.js loads, which reads them as it loads.
const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-leaves-alone-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game");
for (const d of [APP, MODS, GAME, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "workshop")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"), HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});

const BOM = String.fromCharCode(0xfeff);
const put = (root, rel, body) => { const p = path.join(root, ...rel.split("/")); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body, "utf8"); return p; };
put(GAME, "hoi4.exe", "");

// ── the mod ──────────────────────────────────────────────────────────────────────────────────────────────────────────
const MOD = path.join(MODS, "leavesalone");
put(MOD, "descriptor.mod", 'name="Leaves Alone"\nsupported_version="1.16.*"\n');
const EVENTS = put(MOD, "events/probe_events.txt", [
  "add_namespace = jp",
  "",
  "country_event = {",            // japan.3's shape: the nested name is the event's own title key
  "\tid = jp.3",
  "\ttitle = jp.3.t",
  "\tdesc = jp.3.d",
  "\tis_triggered_only = yes",
  "\toption = {",
  "\t\tadd_tech_bonus = {",
  "\t\t\tname = jp.3.t",
  "\t\t\tbonus = 0.5",
  "\t\t\tuses = 1",
  "\t\t\tcategory = land_doctrine",
  "\t\t}",
  "\t\tname = jp.3.a",
  "\t}",
  "}",
  "",
  "country_event = {",            // a nested name that is no key of the event's at all
  "\tid = jp.5",
  "\ttitle = jp.5.t",
  "\tdesc = jp.5.d",
  "\tis_triggered_only = yes",
  "\toption = {",
  "\t\tadd_tech_bonus = {",
  "\t\t\tname = jp_doctrine_bonus",
  "\t\t\tbonus = 0.5",
  "\t\t\tuses = 1",
  "\t\t\tcategory = land_doctrine",
  "\t\t}",
  "\t\tname = jp.5.a",
  "\t}",
  "}",
  "",
  "country_event = {",            // a note above the real name line that names another
  "\tid = jp.4",
  "\ttitle = jp.4.t",
  "\tdesc = jp.4.d",
  "\tis_triggered_only = yes",
  "\toption = {",
  "\t\t# name = jp.4.old",
  "\t\tname = jp.4.a",
  "\t}",
  "}",
  "",
].join("\n"));
const EVLOC = put(MOD, "localisation/english/probe_events_l_english.yml", BOM + [
  "l_english:",
  ' jp.3.t:0 "Border Skirmish"', ' jp.3.d:0 "The border burns."', ' jp.3.a:0 "How could this have happened?!"',
  ' jp.5.t:0 "Five"', ' jp.5.d:0 "Five desc."', ' jp.5.a:0 "So be it."',
  ' jp.4.t:0 "Four"', ' jp.4.d:0 "Four desc."', ' jp.4.a:0 "Very well."',
  "",
].join("\n"));

// Two descriptions the old upsert cut: each starts with a line break (written \n in the file) and runs past 1,600 characters.
const LONG = "The Amazon is ours to keep. ".repeat(63).trim();        // 1,763 characters
const LONG2 = "Every river is a road. ".repeat(75).trim();             // 1,724 characters
const FOCUS = put(MOD, "localisation/english/probe_focus_l_english.yml", BOM + [
  "l_english:",
  " # the probe focus",
  ' BRA_probe:0 "Probe focus"',
  ` BRA_probe_desc:0 "\\n${LONG}"`,
  "",
].join("\n"));
const OTHER = put(MOD, "localisation/english/probe_other_l_english.yml", BOM + [
  "l_english:",
  ' BRA_other:0 "Other focus"',
  ` BRA_other_desc:0 "\\n${LONG2}"`,
  "",
].join("\n"));

const SWE = put(MOD, "history/countries/SWE - Sweden.txt", "capital = 1\n\nset_stability = 0.4\nset_war_support = 0.3\n");

const ORPHAN = path.join(MODS, "orphanaddon");
put(ORPHAN, "descriptor.mod", 'name="Orphan Addon"\nsupported_version="1.16.*"\ndependencies={\n\t"A Base Mod That Is Not Installed"\n}\n');
const ALONE = path.join(MODS, "nogui");
put(ALONE, "descriptor.mod", 'name="No Gui Anywhere"\nsupported_version="1.16.*"\n');

const S = require("./server.js");
S.setActiveRoot(MOD); // the focus editor sends no modPath: the endpoint reads the active mod

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 500)));
  if (!ok) fails.push(label);
};
const sha = (p) => crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex");
// Every file under a folder, with its hash: "nothing was written" is a comparison of all of it, new files included.
const tree = (root) => {
  const out = new Map();
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { out.set(path.relative(root, p) + "/", "dir"); walk(p); } else out.set(path.relative(root, p), sha(p)); } };
  walk(root);
  return out;
};
const treeDiff = (a, b) => {
  const out = [];
  for (const [k, v] of b) if (!a.has(k)) out.push("+" + k); else if (a.get(k) !== v) out.push("~" + k);
  for (const k of a.keys()) if (!b.has(k)) out.push("-" + k);
  return out;
};
const lineOf = (p, key) => (fs.readFileSync(p, "utf8").split(/\r?\n/).find((l) => new RegExp(`^\\s*${key.replace(/\./g, "\\.")}:`).test(l)) || "");

// public/events.js: the click handler fills the boxes from the list, Save reads them back trimmed (the body
// test-a-plain-save-writes-no-localisation.js mirrors in full; the fields here are the ones /api/events/save reads).
function eventBody(evt) {
  const idSplit = /^(.+)\.([^.]+)$/.exec(String(evt.fullId || ""));
  const namespace = (idSplit && idSplit[1]) || "custom_events", id = (idSplit && idSplit[2]) || "";
  return {
    modPath: MOD, namespace, id,
    type: evt.type || "country_event",
    title: String(evt.title || "").trim(), description: String(evt.description || "").trim(),
    picture: String(evt.picture || "").trim(),
    triggeredOnly: evt.triggeredOnly === "yes" ? "yes" : "no", hidden: evt.hidden === "yes" ? "yes" : "no",
    fireOnce: evt.fireOnce === "yes" ? "yes" : "no", major: evt.major === "yes" ? "yes" : "no",
    mtthDays: parseInt(evt.mtthDays || 0, 10) || 0,
    trigger: String(evt.trigger || "").trim(), immediate: String(evt.immediate || "").trim(), after: String(evt.after || "").trim(),
    timeoutDays: parseInt(evt.timeoutDays || 0, 10) || 0,
    options: (evt.options || []).map((opt) => {
      const ai = (opt.aiChance != null && opt.aiChance !== "") ? String(opt.aiChance).trim() : "";
      return {
        name: String(opt.name || "").trim() || `${namespace}.${id}.a`,
        title: String(opt.title || "").trim() || "",
        script: String(opt.script || "").trim() || "",
        aiChance: ai === "" ? null : Number(ai),
        trigger: String(opt.trigger || "").trim(),
      };
    }),
  };
}

const server = S.createApp().listen(0, "127.0.0.1", async () => {
  const base = `http://127.0.0.1:${server.address().port}`;
  const get = async (u) => (await fetch(base + u)).json();
  const post = async (u, body) => {
    const r = await fetch(base + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    let j = null; try { j = await r.json(); } catch (_) { j = null; }
    return { status: r.status, body: j };
  };
  try {
    // ── A ──────────────────────────────────────────────────────────────────────────────────────────────────────────
    console.log("\n[A] an event option is named by its own name line");
    const list = await get(`/api/events/list?modPath=${encodeURIComponent(MOD)}`);
    const evs = new Map(((list && list.events) || []).map((e) => [e.fullId, e]));
    rec("the list has the three probe events", ["jp.3", "jp.4", "jp.5"].every((k) => evs.has(k)), [...evs.keys()]);
    const optName = (k) => (((evs.get(k) || {}).options || [])[0] || {}).name;
    rec("jp.3's option is jp.3.a, not the bonus's jp.3.t", optName("jp.3") === "jp.3.a", optName("jp.3"));
    rec("jp.5's option is jp.5.a, not the bonus's jp_doctrine_bonus", optName("jp.5") === "jp.5.a", optName("jp.5"));
    rec("jp.4's option is jp.4.a, not the note's jp.4.old", optName("jp.4") === "jp.4.a", optName("jp.4"));
    const evLocBefore = sha(EVLOC);
    for (const k of ["jp.3", "jp.5", "jp.4"]) {
      if (!evs.has(k)) continue;
      const r = await post("/api/events/save", eventBody(evs.get(k)));
      rec(`a plain Save of ${k} succeeds`, r.status === 200 && r.body && r.body.ok !== false, r.body || r.status);
    }
    const evText = fs.readFileSync(EVENTS, "utf8");
    for (const [k, own, nested] of [["jp.3", "jp.3.a", "jp.3.t"], ["jp.5", "jp.5.a", "jp_doctrine_bonus"]]) {
      rec(`…${k} still names its option ${own}`, new RegExp(`^\\s*name = ${own.replace(/\./g, "\\.")}\\s*$`, "m").test(evText), evText);
      rec(`…and its bonus is still named ${nested}`, new RegExp(`add_tech_bonus = \\{[^}]*name = ${nested.replace(/\./g, "\\.")}`).test(evText), evText);
    }
    rec("…jp.4 still names its option jp.4.a", /^\s*name = jp\.4\.a\s*$/m.test(evText), evText);
    rec("…and no option took a name it did not have", !/^\s*name = (jp\.3\.t|jp_doctrine_bonus|jp\.4\.old)\s*$/m.test(evText.replace(/add_tech_bonus = \{[^}]*\}/g, "")), evText);
    rec("…and the events' localisation is untouched", sha(EVLOC) === evLocBefore);

    // ── B ──────────────────────────────────────────────────────────────────────────────────────────────────────────
    console.log("\n[B] an unchanged focus name or description is left exactly as it is");
    // public/app.js's focus save: { path, entries: { id: { name, desc } } }, desc as the page shows it (unescaped).
    const upsert = (entries) => post("/api/localization/upsert", { path: FOCUS, entries });
    const focusBefore = sha(FOCUS), otherBefore = sha(OTHER), descLine = lineOf(FOCUS, "BRA_probe_desc"), otherDescLine = lineOf(OTHER, "BRA_other_desc");
    let r = await upsert({ BRA_probe: { name: "Probe focus", desc: "\n" + LONG } });
    rec("an upsert of the focus's own text succeeds", r.status === 200 && r.body && r.body.ok, r.body || r.status);
    rec("…and writes nothing at all", sha(FOCUS) === focusBefore, lineOf(FOCUS, "BRA_probe_desc").slice(0, 80));
    r = await upsert({ BRA_probe: { name: "Renamed focus", desc: "\n" + LONG } });
    rec("a rename succeeds", r.status === 200 && r.body && r.body.ok, r.body || r.status);
    rec("…and changes the name", /^\s*BRA_probe:0 "Renamed focus"\s*$/.test(lineOf(FOCUS, "BRA_probe")), lineOf(FOCUS, "BRA_probe"));
    rec("…but not the long description it never touched", lineOf(FOCUS, "BRA_probe_desc") === descLine,
      `${lineOf(FOCUS, "BRA_probe_desc").length} vs ${descLine.length} characters`);
    rec("…which keeps its caption", /# the probe focus\r?\n\s*BRA_probe:/.test(fs.readFileSync(FOCUS, "utf8")));
    // The redirect branch: the key lives in another of the mod's files, which is where it is edited.
    r = await upsert({ BRA_other: { name: "Other focus", desc: "\n" + LONG2 } });
    rec("an upsert of a key another file holds succeeds", r.status === 200 && r.body && r.body.ok, r.body || r.status);
    rec("…and writes nothing in either file", sha(OTHER) === otherBefore && lineOf(FOCUS, "BRA_other") === "",
      lineOf(OTHER, "BRA_other_desc").slice(0, 80));
    r = await upsert({ BRA_other: { name: "Other renamed", desc: "\n" + LONG2 } });
    rec("a rename there changes the name where it stands", /^\s*BRA_other:0 "Other renamed"\s*$/.test(lineOf(OTHER, "BRA_other")), lineOf(OTHER, "BRA_other"));
    rec("…and not its long description", lineOf(OTHER, "BRA_other_desc") === otherDescLine,
      `${lineOf(OTHER, "BRA_other_desc").length} vs ${otherDescLine.length} characters`);
    // ⭐ CONTROL: an EDITED description is still written; without this, "never write a description" passes everything above.
    r = await upsert({ BRA_probe: { name: "Renamed focus", desc: "A short new description." } });
    rec("an edited description is written", /^\s*BRA_probe_desc:0 "A short new description\."\s*$/.test(lineOf(FOCUS, "BRA_probe_desc")), lineOf(FOCUS, "BRA_probe_desc"));

    // ── C ──────────────────────────────────────────────────────────────────────────────────────────────────────────
    console.log("\n[C] a refused new research tab writes nothing");
    // public/research.js's new-tab request.
    for (const [label, root] of [["an add-on whose base mod is not installed", ORPHAN], ["a mod with no research screen anywhere to copy", ALONE]]) {
      const before = tree(root);
      r = await post("/api/research/create-custom-folder", { folderKey: "probe_tab", ledger: "army", tabDdsPath: "", modPath: root, name: "Probe" });
      rec(`${label} is refused`, r.status === 400 && r.body && r.body.error, r.body || r.status);
      const d = treeDiff(before, tree(root));
      rec("…and nothing is written into it", d.length === 0, d);
    }

    // ── D ──────────────────────────────────────────────────────────────────────────────────────────────────────────
    console.log("\n[D] a Save Details that changes nothing writes nothing");
    // public/country-setup.js: { tag, modPath, details }.
    const appBefore = tree(APP), sweBefore = fs.statSync(SWE).mtimeMs;
    await new Promise((res) => setTimeout(res, 30));
    r = await post("/api/history/save-country-details", { tag: "SWE", modPath: MOD, details: { stability: 0.4, warSupport: 0.3 } });
    rec("the no-edit save succeeds and says so", r.status === 200 && r.body && r.body.unchanged === true, r.body || r.status);
    rec("…the file is not rewritten", fs.statSync(SWE).mtimeMs === sweBefore);
    const isBackup = (x) => x.startsWith("+") && !x.endsWith("/") && x.split(/[\\/]/).includes("backups");
    const newInApp = treeDiff(appBefore, tree(APP)).filter(isBackup);
    rec("…and no backup is filed", newInApp.length === 0, newInApp);
    // ⭐ CONTROL: a real edit is written and backed up — so the two checks above can tell "nothing" from "something".
    r = await post("/api/history/save-country-details", { tag: "SWE", modPath: MOD, details: { stability: 0.7, warSupport: 0.3 } });
    rec("an edited save is written", r.status === 200 && /set_stability = 0\.7/.test(fs.readFileSync(SWE, "utf8")), r.body || r.status);
    const newAfterEdit = treeDiff(appBefore, tree(APP)).filter(isBackup);
    rec("…and backed up first", newAfterEdit.length >= 1, newAfterEdit);
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack : String(e));
  } finally {
    server.close();
    console.log(`\n=== a save leaves alone what it did not change: ${checks} checks, ${fails.length} failed ===`);
    try { fs.rmSync(SBX, { recursive: true, force: true }); } catch (_) {}
    process.exit(fails.length ? 1 : 0);
  }
});
server.on("error", (e) => { console.error("listen error:", e.message); process.exitCode = 1; });
