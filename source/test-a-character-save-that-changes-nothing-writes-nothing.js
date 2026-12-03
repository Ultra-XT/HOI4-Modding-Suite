// ⛔ #a-character-save-that-changes-nothing-writes-nothing — A CHARACTER SAVE THAT CHANGES NOTHING WRITES NOTHING.
//
// Opening a character and pressing Save, with no edit, rewrote common/characters/<file>.txt and kept a backup of it.
// For most characters the bytes came back identical (the 1.0.8 triage measured 99 of 99), but the file's modified time
// moved and the backup pool, which keeps only Nova's newest copies, pushed an older backup of real work out. Save Details
// stopped doing this in 1.0.8; the character writer was its sibling.
//
// Measuring the same thing over every character of five corpora (the body public/characters.js loadChar + collect
// builds, through a live server, on copies) found more that a Save that changed nothing DID change, each a shape the
// writer or the reader handled differently from the file:
//   (a) a character closed by `}` and a tab: the splice broke the line in two (base game 30, Road to 56 359, Rise of
//       Nations 1,328 characters);
//   (b) a portrait category given twice, Karl Dönitz's shape: the rebuild merged the two and dropped the `small` the
//       second one overrides (418 characters across the five);
//   (c) `cost = 75.000`, the same number as the `cost = 75` the serializer writes (53);
//   (d) a role giving one key twice, AST_cederic_hicks' `cost = 150.000` … `cost = 100` (24);
//   (e) the name the list reads: the base game's three corgis are called "Elizabeth II" by a has_country_leader trigger
//       inside their advisor, and a Save wrote that into the mod as their names (9 characters);
//   (f) a commented-out advisor below the live one, Road to 56's CAT_josep_irla: the live advisor was rebuilt from the
//       comment, losing its allowed, available, do_effect and ai_will_do;
//   (g) a name that is a reference, `USA_george_s_patton: "$george_patton$"` (194 base-game characters), or that ends in a
//       space: the box holds the resolved, trimmed text, the loc writer compared it with the raw value, and wrote the
//       text into the mod's localisation as the character's own name;
//   (h) an advisor slot the page's select has no option for — Old World Blues gives 687 advisors cultural_advisor or
//       economic_advisor — went back as "" and was written as political_advisor;
//   (i) `gender = male`, the game's default, which the form's gender box cannot hold (base game 24, Road to 56 21);
//   (j) a quoted name with a space inside the quotes, which the trimmed box cannot hold (Millennium Dawn's
//       `name = " Kim Seon-ho"`);
//   (k) a name key nothing defines, which the list shows as the key itself (Old World Blues' ENC_generic_advisor_1_NAME):
//       a Save wrote `KEY:0 "KEY"` into a new localisation file.
//
// Every one is a fixture here, in an LF file and a CRLF file, saved with the page's own body: the character file must
// come back byte-identical with its modified time unmoved, no backup taken and no localisation written. Then each fix is
// taken out in turn (server.js compiled in memory with that one change reverted) and the save it guards must write
// again, or the fixture no longer reaches the path. Two real edits prove the save still saves.
//
// Hermetic: the "game" is a stand-in folder holding hoi4.exe and one localisation file; every write is inside this
// test's own temp folders.
"use strict";
const { dir: APP_DATA } = require("./testlib-own-app-data.js"); // FIRST: before anything of Nova's decides where its app data is
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const Module = require("module");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-charnoop-"));
const ENV = fs.mkdtempSync(path.join(os.tmpdir(), "nova-charnoop-env-"));
const GAME = path.join(ENV, "game");
Object.assign(process.env, {
  HOI4_MODS_ROOT: ROOT,
  NOVA_HOME_DIR: path.join(ENV, "home"), HOI4_USER_DIR: path.join(ENV, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(ENV, "Documents"),
  HOI4_WORKSHOP_ROOT: path.join(ENV, "workshop"), HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off",
});
for (const d of ["home", "hoi4-user", "Documents", "workshop", "game/localisation/english"]) fs.mkdirSync(path.join(ENV, ...d.split("/")), { recursive: true });
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
// The base game's names: a reference (Patton's shape), a padded value (Rise of Nations' Contenson), the corgis' own names.
fs.writeFileSync(path.join(GAME, "localisation", "english", "stand_in_characters_l_english.yml"), "﻿l_english:\n" + [
  ' nua_patton_name:0 "George S. Patton"',
  ' NUA_george_patton:0 "$nua_patton_name$"',
  ' NUA_padded:0 "Stanislas de Contenson "',
  ' NUA_corgi:0 "Crackers"',
  ' NUA_tabbed:0 "Tabbed Person"',
  ' NUA_two_army:0 "Two Army"',
  ' NUA_decimal:0 "Decimal Person"',
  ' NUA_twice:0 "Twice Person"',
  ' NUA_commented:0 "Commented Person"',
  ' NUA_slotted:0 "Slotted Person"',
  ' NUA_gendered:0 "Gendered Person"',
].join("\n") + "\n", "utf8");
const { createApp } = require("./server.js");

const fails = [];
let checks = 0;
function rec(label, cond, detail) {
  checks++;
  if (cond) console.log("  ok   " + label);
  else {
    fails.push(label);
    console.log("  FAIL " + label + "  -> " + String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700));
  }
}

// One character per shape. Written with "\n"; the CRLF mod gets the same text with "\r\n".
const CHARS = [
  "characters = {",
  // (g) a name that is a reference in the base game
  "\tNUA_george_patton = {",
  "\t\tname = NUA_george_patton",
  "\t\tportraits = {",
  "\t\t\tarmy = {",
  "\t\t\t\tlarge = GFX_portrait_NUA_george_patton",
  "\t\t\t}",
  "\t\t}",
  "\t\tcorps_commander = {",
  "\t\t\ttraits = { trait_reckless }",
  "\t\t\tskill = 4",
  "\t\t\tattack_skill = 6",
  "\t\t\tdefense_skill = 2",
  "\t\t\tplanning_skill = 2",
  "\t\t\tlogistics_skill = 3",
  "\t\t\tlegacy_id = 0",
  "\t\t}",
  "\t}",
  // (g) a name the base game pads with a space
  "\tNUA_padded = {",
  "\t\tname = NUA_padded",
  "\t\tadvisor = {",
  "\t\t\tslot = political_advisor",
  "\t\t\tidea_token = NUA_padded",
  "\t\t\tcost = 150",
  "\t\t\ttraits = { captain_of_industry }",
  "\t\t}",
  "\t}",
  // (g) a name that is a reference in the mod's own localisation
  "\tNUA_own_ref = {",
  "\t\tname = NUA_own_ref",
  "\t\tadvisor = {",
  "\t\t\tslot = political_advisor",
  "\t\t\tidea_token = NUA_own_ref",
  "\t\t\tcost = 150",
  "\t\t\ttraits = { silent_workhorse }",
  "\t\t}",
  "\t}",
  // (a) closed by a brace and a tab
  "\tNUA_tabbed = {",
  "\t\tname = NUA_tabbed",
  "\t\tadvisor = {",
  "\t\t\tslot = political_advisor",
  "\t\t\tidea_token = NUA_tabbed",
  "\t\t\tcost = 150",
  "\t\t\ttraits = { popular_figurehead }",
  "\t\t}",
  "\t}\t",
  // (b) Karl Dönitz's portraits: the army category twice, `small` in both
  "\tNUA_two_army = {",
  "\t\tname = NUA_two_army",
  "\t\tportraits = {",
  "\t\t\tarmy = {",
  "\t\t\t\tlarge = GFX_portrait_NUA_two_army",
  "\t\t\t\tsmall = GFX_portrait_NUA_two_army_small",
  "\t\t\t}",
  "\t\t\tarmy = {",
  "\t\t\t\tsmall = GFX_idea_NUA_two_army",
  "\t\t\t}",
  "\t\t}",
  "\t\tnavy_leader = {",
  "\t\t\ttraits = { blue_water_expert }",
  "\t\t\tskill = 3",
  "\t\t\tattack_skill = 3",
  "\t\t\tdefense_skill = 2",
  "\t\t\tmaneuvering_skill = 3",
  "\t\t\tcoordination_skill = 2",
  "\t\t\tlegacy_id = 0",
  "\t\t}",
  "\t}",
  // (c) a decimal cost
  "\tNUA_decimal = {",
  "\t\tname = NUA_decimal",
  "\t\tadvisor = {",
  "\t\t\tslot = political_advisor",
  "\t\t\tidea_token = NUA_decimal",
  "\t\t\tcost = 75.000",
  "\t\t\ttraits = { silent_workhorse }",
  "\t\t}",
  "\t}",
  // (d) a role giving its cost twice: the game, the reader and the serializer take the last
  "\tNUA_twice = {",
  "\t\tname = NUA_twice",
  "\t\tadvisor = {",
  "\t\t\tslot = political_advisor",
  "\t\t\tidea_token = NUA_twice",
  "\t\t\tcost = 150",
  "\t\t\ttraits = { compassionate_gentleman }",
  "\t\t\tcost = 100",
  "\t\t}",
  "\t}",
  // (e) the corgis' shape: a trigger inside the advisor names somebody else
  "\tNUA_corgi = {",
  "\t\tname = NUA_corgi",
  "\t\tportraits = {",
  "\t\t\tarmy = {",
  "\t\t\t\tsmall = \"GFX_idea_NUA_corgi\"",
  "\t\t\t}",
  "\t\t}",
  "\t\tadvisor = {",
  "\t\t\tslot = political_advisor",
  "\t\t\tidea_token = NUA_corgi",
  "\t\t\tavailable = {",
  "\t\t\t\thas_country_leader = {",
  "\t\t\t\t\tname = \"Elizabeth II\"",
  "\t\t\t\t\truling_only = yes",
  "\t\t\t\t}",
  "\t\t\t}",
  "\t\t\ttraits = { face_licker }",
  "\t\t}",
  "\t}",
  // (f) CAT_josep_irla's shape: a second advisor commented out below the live one
  "\tNUA_commented = {",
  "\t\tname = NUA_commented",
  "\t\tadvisor = {",
  "\t\t\tslot = political_advisor",
  "\t\t\tidea_token = NUA_commented",
  "\t\t\tallowed = {",
  "\t\t\t\toriginal_tag = NUA",
  "\t\t\t}",
  "\t\t\tavailable = {",
  "\t\t\t\tNOT = { has_government = fascism }",
  "\t\t\t}",
  "\t\t\ttraits = { democratic_reformer }",
  "\t\t\tai_will_do = {",
  "\t\t\t\tfactor = 0",
  "\t\t\t}",
  "\t\t}",
  "\t#\tadvisor={",
  "\t#\t\tslot = political_advisor",
  "\t#\t\tidea_token = NUA_commented_2",
  "\t#\t\ttraits  = {",
  "\t#\t\t\tcompassionate_gentleman ",
  "\t#\t\t}",
  "\t#\t}",
  "\t}",
  // (i) `gender = male`, the game's default, which the form cannot hold (CHI_mao_renfeng's shape)
  "\tNUA_gendered = {",
  "\t\tname = NUA_gendered",
  "\t\tportraits = {",
  "\t\t\tcivilian = {",
  "\t\t\t\tsmall = GFX_portrait_NUA_gendered_small",
  "\t\t\t}",
  "\t\t}",
  "",
  "\t\tgender = male",
  "",
  "\t\tadvisor = {",
  "\t\t\tslot = political_advisor",
  "\t\t\tidea_token = NUA_gendered",
  "\t\t\ttraits = { silent_workhorse }",
  "\t\t}",
  "\t}",
  // (j) a literal name with a space inside its quotes, which the trimmed box cannot hold (Millennium Dawn's KOR_kim_seonho)
  "\tNUA_spaced = {",
  "\t\tname = \" Spaced Name\"",
  "\t\tadvisor = {",
  "\t\t\tslot = political_advisor",
  "\t\t\tidea_token = NUA_spaced_idea",
  "\t\t\tcost = 100",
  "\t\t\ttraits = { silent_workhorse }",
  "\t\t}",
  "\t}",
  // (k) a name key nothing defines (Old World Blues' ENC_generic_advisor_1_NAME): the list shows the key itself
  "\tNUA_unnamed_key = {",
  "\t\tname = NUA_UNNAMED_KEY_NAME",
  "\t\tadvisor = {",
  "\t\t\tslot = political_advisor",
  "\t\t\tidea_token = NUA_unnamed_key",
  "\t\t\tcost = 100",
  "\t\t\ttraits = { silent_workhorse }",
  "\t\t}",
  "\t}",
  // (h) a slot of the mod's own
  "\tNUA_slotted = {",
  "\t\tname = NUA_slotted",
  "\t\tadvisor = {",
  "\t\t\tslot = cultural_advisor",
  "\t\t\tidea_token = NUA_slotted",
  "\t\t\tcost = 100",
  "\t\t\ttraits = { silent_workhorse }",
  "\t\t}",
  "\t}",
  "}",
  ""].join("\n");
const MOD_LOC = "﻿l_english:\n NUA_own_ref:0 \"$nua_own_target$\"\n nua_own_target:0 \"Own Target\"\n";
const PAST = new Date("2020-01-01T00:00:00Z");

let seq = 0;
function mkMod(eol) {
  const dir = path.join(ROOT, "m" + (++seq));
  fs.mkdirSync(path.join(dir, "common", "characters"), { recursive: true });
  fs.mkdirSync(path.join(dir, "localisation", "english"), { recursive: true });
  fs.writeFileSync(path.join(dir, "descriptor.mod"), 'name="Nova character no-op"\nsupported_version="1.*"\n', "utf8");
  const file = path.join(dir, "common", "characters", "NUA.txt");
  fs.writeFileSync(file, eol === "\r\n" ? CHARS.replace(/\n/g, "\r\n") : CHARS, "utf8");
  const loc = path.join(dir, "localisation", "english", "nua_l_english.yml");
  fs.writeFileSync(loc, eol === "\r\n" ? MOD_LOC.replace(/\n/g, "\r\n") : MOD_LOC, "utf8");
  // An old modified time, so any write at all shows.
  fs.utimesSync(file, PAST, PAST);
  fs.utimesSync(loc, PAST, PAST);
  return dir;
}
const charFile = (dir) => path.join(dir, "common", "characters", "NUA.txt");
const walk = (d, out = []) => { let e = []; try { e = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return out; } for (const x of e) { const p = path.join(d, x.name); if (x.isDirectory()) walk(p, out); else out.push(p); } return out; };
const backupCount = () => walk(APP_DATA).filter((p) => /[\\/]backups[\\/]/i.test(p)).length;
const locState = (dir) => walk(path.join(dir, "localisation")).map((p) => p + "=" + fs.readFileSync(p, "latin1")).sort().join("\n");

// A back-out control: server.js with `pairs` applied, compiled in memory beside the real one (its requires resolve from
// this folder), in the file's own line endings.
function controlApp(pairs) {
  const file = path.join(__dirname, "server.js");
  const raw = fs.readFileSync(file, "utf8");
  const wasCrlf = raw.includes("\r\n");
  let out = wasCrlf ? raw.replace(/\r\n/g, "\n") : raw;
  for (const [from, to] of pairs) {
    if (!out.includes(from)) return { error: "anchor missing: " + from.slice(0, 90) };
    if (out.split(from).length !== 2) return { error: "anchor not unique: " + from.slice(0, 90) };
    out = out.replace(from, () => to);
  }
  const m = new Module(file, module);
  m.filename = file;
  m.paths = Module._nodeModulePaths(__dirname);
  try { m._compile(wasCrlf ? out.replace(/\n/g, "\r\n") : out, file); } catch (e) { return { error: String(e && e.message) }; }
  return { createApp: m.exports.createApp };
}
function serve(app) {
  return new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve({ base: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((r) => s.close(r)) }));
  });
}

// EXACTLY the body public/characters.js loadChar() + collect() produce for a character opened from the list and saved
// unedited. The advisor-slot select now holds the slot the character was loaded with (it gains an option for one it
// lacks); the ledger select has an option for every ledger the corpus uses.
function unescapeLocForEdit(value) {
  const s = String(value || "");
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c !== "\\" || i === s.length - 1) { out += c; continue; }
    const n = s[i + 1];
    if (n === "\\") { out += "\\"; i++; }
    else if (n === "n") { out += "\n"; i++; }
    else if (n === "r") { out += "\r"; i++; }
    else if (n === "t") { out += "\t"; i++; }
    else if (n === '"') { out += '"'; i++; }
    else out += c;
  }
  return out;
}
function pageBody(mod, file, c0, edit) {
  const c = c0;
  const loadedWithName = !!(c.name && c.name !== c.token);
  const body = {
    modPath: mod,
    token: String(c.token || "").trim(),
    name: unescapeLocForEdit(loadedWithName ? c.name : "").trim(),
    gender: c.gender === "female" ? "female" : "",
    file: file || "custom_characters.txt",
    portraitCivLarge: String(c.portraitCivLarge || "").trim(), portraitCivSmall: String(c.portraitCivSmall || "").trim(),
    portraitArmyLarge: String(c.portraitArmyLarge || "").trim(), portraitArmySmall: String(c.portraitArmySmall || "").trim(),
    portraitNavyLarge: c.portraitNavyLarge || "", portraitNavySmall: c.portraitNavySmall || "",
    roleLeader: !!c.roleLeader, leaderIdeology: String(c.leaderIdeology || "").trim(), leaderExpire: String(c.leaderExpire || "").trim(),
    leaderTraits: String(c.leaderTraits || "").trim(),
    roleAdvisor: !!c.roleAdvisor, advisorSlot: c.advisorSlot || "political_advisor", advisorCost: String(c.advisorCost || ""),
    advisorLedger: c.advisorLedger || "", advisorIdeaToken: String(c.advisorIdeaToken || "").trim(),
    advisorTraits: String(c.advisorTraits || "").trim(),
    roleGeneral: !!c.roleGeneral, generalType: c.generalType || "corps_commander",
    loadedRoles: { leader: !!c.roleLeader, advisor: !!c.roleAdvisor, generalType: c.roleGeneral ? (c.generalType || "corps_commander") : null },
    genSkill: String(c.genSkill || ""), genAttack: String(c.genAttack || ""), genDefense: String(c.genDefense || ""),
    genPlanning: String(c.genPlanning || ""), genLogistics: String(c.genLogistics || ""), generalTraits: String(c.generalTraits || "").trim(),
  };
  return Object.assign(body, edit || {});
}
async function listed(base, mod) {
  const data = await fetch(`${base}/api/characters/list?modPath=${encodeURIComponent(mod)}&includeBaseMod=1`).then((r) => r.json());
  const out = new Map();
  for (const f of (data.files || [])) for (const c of (f.characters || [])) out.set(c.token, { c, file: f.file });
  return out;
}
// Save one character as the page would and report what that did to the mod and the backup pool.
async function saveAndMeasure(base, mod, token, edit) {
  const list = await listed(base, mod);
  const hit = list.get(token);
  if (!hit) return { error: "not listed: " + token };
  const file = charFile(mod);
  const bytesBefore = fs.readFileSync(file);
  const mtimeBefore = fs.statSync(file).mtimeMs;
  const locBefore = locState(mod);
  const backupsBefore = backupCount();
  const r = await fetch(`${base}/api/characters/save`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(pageBody(mod, hit.file, hit.c, edit)),
  });
  const body = await r.json().catch(() => ({}));
  return {
    status: r.status, ok: !!(body && body.ok), error: body && body.error,
    listedName: hit.c.name,
    bytesSame: Buffer.compare(bytesBefore, fs.readFileSync(file)) === 0,
    mtimeSame: fs.statSync(file).mtimeMs === mtimeBefore,
    backupsTaken: backupCount() - backupsBefore,
    locSame: locState(mod) === locBefore,
    before: bytesBefore.toString("utf8"), after: fs.readFileSync(file, "utf8"),
  };
}
const untouched = (m) => m.status === 200 && m.ok && m.bytesSame && m.mtimeSame && m.backupsTaken === 0 && m.locSame;
const describe = (m) => m.error ? String(m.error) : `status ${m.status}, bytes ${m.bytesSame ? "same" : "CHANGED"}, mtime ${m.mtimeSame ? "same" : "MOVED"}, backups ${m.backupsTaken}, loc ${m.locSame ? "same" : "WRITTEN"}`;

const TOKENS = ["NUA_george_patton", "NUA_padded", "NUA_own_ref", "NUA_tabbed", "NUA_two_army", "NUA_decimal", "NUA_twice", "NUA_corgi",
  "NUA_commented", "NUA_gendered", "NUA_spaced", "NUA_unnamed_key", "NUA_slotted"];

// Each fix, taken out on its own, and the character whose no-edit Save it keeps from writing.
const BACKOUTS = [
  { name: "the writer's skip of an unchanged file", token: "NUA_padded", expect: (m) => m.bytesSame && !m.mtimeSame && m.backupsTaken > 0,
    pairs: [["    if (existing && (finalContent === existing || matchExistingLineEndings(abs, finalContent) === existing)) return abs;\n", ""]] },
  { name: "(a) the splice that puts a handed-back block back as it was", token: "NUA_tabbed", expect: (m) => !m.bytesSame,
    pairs: [['(handedBack || /^\\r?\\n/.test(tail) ? "" : "\\n")', '(/^\\r?\\n/.test(tail) ? "" : "\\n")']] },
  { name: "(b) folding a repeated portrait category", token: "NUA_two_army", expect: (m) => !m.bytesSame,
    pairs: [['    if (String(key || "").toLowerCase() === "portraits") sts = foldRepeatedCategories(sts);\n', ""]] },
  { name: "(c) reading 75.000 as 75", token: "NUA_decimal", expect: (m) => !m.bytesSame,
    pairs: [["      return /^-?\\d+\\.\\d+$/.test(s) && Number.isFinite(Number(s)) ? String(Number(s)) : s;", "      return s;"]] },
  { name: "(d) folding a role's repeated key", token: "NUA_twice", expect: (m) => !m.bytesSame,
    pairs: [['    if (ROLE_KEYS.has(String(key || "").toLowerCase())) sts = foldRepeatedScalars(sts);\n', ""]] },
  { name: "(e) the character's own top-level name", token: "NUA_corgi", expect: (m) => !m.locSame,
    pairs: [["    if (own) {\n      const v = String(own.value || \"\").trim();", "    if (false) {\n      const v = String(own.value || \"\").trim();"]] },
  { name: "(f) a commented-out block is not the block", token: "NUA_commented", expect: (m) => !m.bytesSame,
    pairs: [["function _matchNamedBlock(text, key, opts) {\n  const src = String(text == null ? \"\" : text);\n  const code = maskPdxNonCode(src);",
      "function _matchNamedBlock(text, key, opts) {\n  const src = String(text == null ? \"\" : text);\n  const code = src;"]] },
  { name: "(g) the inherited name compared as the list resolves it", token: "NUA_george_patton", expect: (m) => !m.locSame,
    pairs: [["if (inherited === undefined ? name !== locKey : !locTextUnchanged(inherited, name, { resolve: charShown })) {",
      "if (inherited === undefined ? name !== locKey : (inherited !== name && inherited !== escapedName)) {"]] },
  { name: "(k) a key nothing defines, shown as itself", token: "NUA_unnamed_key", expect: (m) => !m.locSame,
    pairs: [["if (inherited === undefined ? name !== locKey : !locTextUnchanged(inherited, name, { resolve: charShown })) {",
      "if (inherited === undefined || !locTextUnchanged(inherited, name, { resolve: charShown })) {"]] },
  { name: "(g) the mod's own name compared as the list resolves it", token: "NUA_own_ref", expect: (m) => !m.locSame,
    pairs: [["if (!locTextUnchanged(existingLoc.value, name, { raw: true, resolve: charShown })) {",
      "if (!locTextUnchanged(existingLoc.value, name, { raw: true })) {"]] },
  { name: "(i) reading `gender = male` as no gender", token: "NUA_gendered", expect: (m) => !m.bytesSame,
    pairs: [["    const kept = sts.filter((st) => !(String(st.key || \"\").toLowerCase() === \"gender\"\n"
      + "      && String(st.value == null ? \"\" : st.value).trim().replace(/^\"|\"$/g, \"\").toLowerCase() === \"male\"));", "    const kept = sts;"]] },
  { name: "(j) a quoted value compared trimmed", token: "NUA_spaced", expect: (m) => !m.bytesSame,
    pairs: [["const s = t.replace(/^\"|\"$/g, \"\").replace(/\\s+/g, \" \").trim();", "const s = t.replace(/^\"|\"$/g, \"\").replace(/\\s+/g, \" \");"]] },
];

// (h) is the page's: the advisor-slot select, given a value it has no option for, holds none and sends "".
// Cut as a statement whatever its shape — the one line this replaced, or the block — so a back-out of the page is run too.
function slotSnippet(src) {
  const HEAD = "    if (c.advisorSlot)";
  const at = src.indexOf(HEAD);
  if (at === -1 || src.indexOf(HEAD, at + 1) !== -1) return null;
  const head = /^    if \(c\.advisorSlot\)[ \t]*(\{)?/.exec(src.slice(at));
  if (!head[1]) { const eol = src.indexOf("\n", at); return src.slice(at, eol === -1 ? src.length : eol); }
  const open = at + head[0].length - 1;
  let d = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "{") d++;
    else if (src[i] === "}") { d--; if (!d) return src.slice(at, i + 1); }
  }
  return null;
}
function selectAfter(snippet, slot) {
  // An HTMLSelectElement as the browser behaves: setting a value no option has selects nothing, and value reads "".
  const options = ["political_advisor", "army_chief", "navy_chief", "air_chief", "high_command", "theorist"].map((v) => ({ value: v, textContent: v }));
  let selected = 0;
  const select = {
    options,
    appendChild(o) { options.push(o); return o; },
    get value() { return selected >= 0 && options[selected] ? options[selected].value : ""; },
    set value(v) { selected = options.findIndex((o) => o.value === String(v)); },
  };
  const ctx = { c: { advisorSlot: slot }, $: (id) => (id === "advisorSlot" ? select : null), document: { createElement: () => ({ value: "", textContent: "" }) } };
  vm.runInNewContext(snippet, ctx);
  return select.value;
}

(async () => {
  const live = await serve(createApp());
  try {
    // ── 1. A no-edit Save of every shape, LF and CRLF ──
    for (const eol of ["\n", "\r\n"]) {
      const mod = mkMod(eol);
      const label = eol === "\n" ? "LF" : "CRLF";
      const list = await listed(live.base, mod);
      rec(`${label}: the list holds all ${TOKENS.length} characters`, TOKENS.every((t) => list.has(t)), [...list.keys()]);
      for (const t of TOKENS) {
        const m = await saveAndMeasure(live.base, mod, t);
        rec(`${label}: a no-edit Save of ${t} leaves the mod as it was and takes no backup`, untouched(m), describe(m) + (m.bytesSame ? "" : "\n" + m.after));
      }
      rec(`${label}: the file still has the line endings it had`, !/\r\n/.test(fs.readFileSync(charFile(mod), "utf8")) === (eol === "\n"));
    }

    // ── 2. What the list showed, which is what the page sends back ──
    {
      const mod = mkMod("\n");
      const list = await listed(live.base, mod);
      const name = (t) => (list.get(t) ? list.get(t).c.name : null);
      rec("the corgi is listed by its own name, not by the trigger's", name("NUA_corgi") === "Crackers", name("NUA_corgi"));
      rec("Patton is listed by the name his reference resolves to", name("NUA_george_patton") === "George S. Patton", name("NUA_george_patton"));
      rec("the mod's own reference resolves too", name("NUA_own_ref") === "Own Target", name("NUA_own_ref"));
    }

    // ── 3. A real edit still saves, and only that character's block changes ──
    {
      const mod = mkMod("\n");
      const m = await saveAndMeasure(live.base, mod, "NUA_george_patton", { genSkill: "5" });
      const block = (t, token) => { const at = t.indexOf("\t" + token + " = {"); const end = t.indexOf("\n\t}", at); return at === -1 || end === -1 ? null : [at, end + 3]; };
      const [a0, a1] = block(m.before, "NUA_george_patton") || [0, 0];
      const [b0, b1] = block(m.after, "NUA_george_patton") || [0, 0];
      rec("an edited skill is written", m.ok && /\bskill = 5\b/.test(m.after.slice(b0, b1)) && m.backupsTaken === 1, describe(m));
      rec("…and every other character's text is as it was", a1 > a0 && b1 > b0 && m.before.slice(0, a0) === m.after.slice(0, b0) && m.before.slice(a1) === m.after.slice(b1),
        { before: m.before.slice(a1, a1 + 80), after: m.after.slice(b1, b1 + 80) });
      const n = await saveAndMeasure(live.base, mod, "NUA_padded", { name: "Stanislas Contenson" });
      const written = walk(path.join(mod, "localisation")).map((p) => fs.readFileSync(p, "utf8")).join("\n");
      rec("an edited name is written into the mod's localisation", n.ok && /NUA_padded:0 "Stanislas Contenson"/.test(written), written);
    }

    // ── 4. Each fix taken out on its own: the save it guards writes again ──
    for (const b of BACKOUTS) {
      const ctl = controlApp(b.pairs);
      if (ctl.error) { rec(`back-out control "${b.name}" compiles`, false, ctl.error); continue; }
      const srv = await serve(ctl.createApp());
      try {
        const mod = mkMod("\n");
        const m = await saveAndMeasure(srv.base, mod, b.token);
        rec(`back-out: without ${b.name}, a no-edit Save of ${b.token} writes again`, !m.error && b.expect(m), describe(m));
      } finally { await srv.close(); }
    }

    // ── 5. The page's slot select ──
    {
      const src = fs.readFileSync(path.join(__dirname, "public", "characters.js"), "utf8").replace(/\r\n/g, "\n");
      const snippet = slotSnippet(src);
      rec("public/characters.js loadChar gives the advisor slot to its select in one statement", !!snippet);
      if (snippet) {
        rec("a slot the select lists is held", selectAfter(snippet, "army_chief") === "army_chief");
        rec("a slot of the mod's own (Old World Blues' cultural_advisor) is held, so a no-edit Save sends it back", selectAfter(snippet, "cultural_advisor") === "cultural_advisor",
          selectAfter(snippet, "cultural_advisor"));
        // Back-out: the line this replaced, run against the same select.
        const old = '    if (c.advisorSlot) $("advisorSlot").value = c.advisorSlot;';
        rec("back-out: the old line leaves the select holding nothing for cultural_advisor", selectAfter(old, "cultural_advisor") === "");
      }
    }
  } finally {
    await live.close();
    for (const d of [ROOT, ENV]) { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp */ } }
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exit(1); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
