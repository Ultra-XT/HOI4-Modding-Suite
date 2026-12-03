// #spirit-name-shows-id-over-inherited-loc — A SPIRIT NAMED BY A LAYER BELOW THE MOD OPENED WITH ITS ID AS ITS NAME, AND
// SAVE WROTE THAT ID OVER THE REAL NAME.
//
// A mod with the base game's common/ideas/france.txt copied in (a very common override) and no loc of its own: clicking
// FRA_dirigisme in the Spirit maker asked /api/ideas/edit-payload, which read the localisation of the entry's own root
// only, so it answered localizedName "" and the page put "FRA_dirigisme" in the name box. Save, with or without an edit,
// then wrote `FRA_dirigisme:0 "FRA_dirigisme"` into the mod's custom_ideas_l_english.yml: a second definition of a key
// the base game defines as "Dirigisme", whose winner the wiki calls undefined. Measured on 8 vanilla FRA spirits.
//
// Now the edit form shows the name and description the layers below resolve (the active mod's layered loc: the base
// game, its dependencies, the mod), and for a key the mod does not define the writer never writes the key or the id as
// its name, nor the text the layers below already give it. The same rule #spirit-save-blanks-inherited-desc applied to
// the description now covers an unchanged inherited description too. A key the mod DOES define is written as before.
//
// #spirit-open-rebuilds-the-whole-loc-map — and both questions are asked of those two keys only. The first version asked
// the whole layered map, and a loc write ends that map's cache, so the open after every Save that wrote a loc line (the
// page re-opens the spirit after each) re-parsed every English .yml of the base game and the dependencies: 2.0 s on a
// Millennium Dawn add-on, on the Electron main thread. So an open, and a Save, after a loc write must read as text only
// the lower layers' files that hold the key; the rest are searched as bytes.
//
// Binds port 0 (the OS picks it), so it claims none. Every write stays in this test's own temp folder: its app data,
// home, game user folder, Documents, mods folder, an empty Workshop and a stand-in game folder (HOI4_ROOT).
// Run: node test-a-spirit-keeps-the-name-the-layers-below-give-it.js
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { maskJsComments, maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-spiritbelow-"));
const APP = path.join(ROOT, "appdata");
const GAME = path.join(ROOT, "game");
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(ROOT, "home"),
  HOI4_USER_DIR: path.join(ROOT, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(ROOT, "Documents"),
  HOI4_MODS_ROOT: path.join(ROOT, "mods"), HOI4_WORKSHOP_ROOT: path.join(ROOT, "workshop"),
  HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off",
});
for (const d of ["appdata", "home", "hoi4-user", "Documents", "mods", "workshop", "game"]) fs.mkdirSync(path.join(ROOT, d), { recursive: true });
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const BOM = "﻿";
const write = (abs, text) => { fs.mkdirSync(path.dirname(abs), { recursive: true }); fs.writeFileSync(abs, text, "utf8"); };
// The base game's loc for the spirits the mod copies — vanilla keeps these in lar_ideas_l_english.yml.
write(path.join(GAME, "localisation", "english", "lar_ideas_l_english.yml"), BOM + [
  "l_english:",
  ' FRA_dirigisme:0 "Dirigisme"',
  ' FRA_dirigisme_desc:0 "The state \\"steers\\" the economy.\\nNo market decides."',
  ' FRA_shared_name:0 "Shared Name"',
  ' FRA_shared_name_desc:0 "Shared description."',
  "",
].join("\n"));
// …and the rest of a base game's English loc, which names none of these spirits.
const fillers = (prefix, n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [
  `localisation/english/${prefix}_${String(i).padStart(2, "0")}_l_english.yml`,
  BOM + `l_english:\n ${prefix.toUpperCase()}_key_${i}:0 "Filler ${i}"\n ${prefix.toUpperCase()}_key_${i}_desc:0 "Filler text ${i}."\n`,
]));
for (const [rel, text] of Object.entries(fillers("game_filler", 16))) write(path.join(GAME, rel), text);
// One key every layer defines, so the lookup's precedence is tested against the map's: the base mod over the base game,
// and in the add-on its replace/ folder over its plain file.
write(path.join(GAME, "localisation", "english", "prec_l_english.yml"), BOM + 'l_english:\n PREC_key:0 "from the game"\n PREC_key_desc:0 "game desc"\n');
const server = require("./server.js");
// Every .yml under the given folders that this process reads as TEXT while `textReads` is on (parseLocalizationFile reads
// with "utf8"; a search of a file's bytes reads it with no encoding).
const realReadFileSync = fs.readFileSync;
let textReads = null, lowerDirs = [];
fs.readFileSync = function (p, opts) {
  if (textReads && (typeof opts === "string" ? opts : (opts && opts.encoding)) && /\.yml$/i.test(String(p))) {
    const abs = path.resolve(String(p));
    if (lowerDirs.some((d) => abs.toLowerCase().startsWith(d))) textReads.add(abs);
  }
  return realReadFileSync.apply(fs, arguments);
};

const fails = [];
let checks = 0;
function rec(label, cond, detail) {
  checks++;
  if (cond) console.log("  ok   " + label);
  else {
    const why = String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 400);
    fails.push(label + "  -> " + why); // the runner shows only the tail, so the summary carries the detail
    console.log("  FAIL " + label + "  -> " + why);
  }
}

// ── the page, out of public/ideas.js ─────────────────────────────────────────────────────────────────────────────
const IDEAS_JS = fs.readFileSync(path.join(__dirname, "public", "ideas.js"), "utf8");
const IDEAS_CODE = maskJsLiterals(IDEAS_JS); // braces counted in code only
function pageFunction(name) {
  const at = IDEAS_CODE.indexOf(`function ${name}(`);
  if (at === -1) return null;
  const body = jsBodyAt(IDEAS_CODE, at);
  return body ? IDEAS_JS.slice(at, body[1] + 1) : null;
}
// eslint-disable-next-line no-new-func
const page = new Function(`${pageFunction("unescapeLocForEdit")}\nreturn { unescapeLocForEdit };`)();
console.log("\n[the page asks for the spirit under the mod it saves into]");
rec("PRECONDITION: the page's own unescapeLocForEdit is in hand", typeof page.unescapeLocForEdit === "function", typeof page.unescapeLocForEdit);
{
  // Every template literal that asks edit-payload, found in the comment-masked page and read whole.
  const code = maskJsComments(IDEAS_JS);
  const asks = [];
  for (let at = code.indexOf("`/api/ideas/edit-payload?"); at !== -1; at = code.indexOf("`/api/ideas/edit-payload?", at + 1)) {
    const end = code.indexOf("`", at + 1);
    asks.push(code.slice(at, end + 1));
  }
  rec("PRECONDITION: the page asks edit-payload somewhere", asks.length > 0, asks.length);
  rec("⭐ every edit-payload request names the active mod (modPath = getModPath())", asks.length > 0 && asks.every((u) => /[?&]modPath=\$\{encodeURIComponent\(getModPath\(\)\)\}/.test(u)), asks);
}

// ── a base mod, and an add-on that copies spirits from it and from the base game ────────────────────────────────────
const MODS = process.env.HOI4_MODS_ROOT;
const posix = (p) => p.split(path.sep).join("/");
function mkMod(dirName, name, extra, files) {
  const dir = path.join(MODS, dirName);
  write(path.join(dir, "descriptor.mod"), `name="${name}"\nsupported_version="1.20.*"\n${extra || ""}`);
  write(path.join(MODS, `${dirName}.mod`), `name="${name}"\npath="${posix(dir)}"\nsupported_version="1.20.*"\n${extra || ""}`);
  for (const [rel, text] of Object.entries(files || {})) write(path.join(dir, rel), text);
  return dir;
}
const spirit = (id, extra) => [
  `\t\t${id} = {`,
  ...(extra || []),
  "\t\t\tpicture = generic_morale_bonus",
  "\t\t\tallowed = {",
  "\t\t\t\toriginal_tag = FRA",
  "\t\t\t}",
  "\t\t\tmodifier = {",
  "\t\t\t\tstability_factor = 0.05",
  "\t\t\t}",
  "\t\t}",
];
const ideasFile = (...blocks) => ["ideas = {", "\tcountry = {", ...blocks.flat(), "\t}", "}", ""].join("\n");
const BASE = mkMod("namebase", "Name Base", "", {
  "common/ideas/bas.txt": ideasFile(spirit("BAS_spirit")),
  "localisation/english/namebase_l_english.yml": BOM + 'l_english:\n BAS_spirit:0 "Base Spirit"\n BAS_spirit_desc:0 "Written by the base mod."\n',
  ...fillers("base_filler", 6),
  "localisation/english/zz_prec_l_english.yml": BOM + 'l_english:\n PREC_key:0 "from the base mod"\n',
});
const MOD = mkMod("nameaddon", "Name Addon", 'dependencies = {\n\t"Name Base"\n}\n', {
  "common/ideas/france.txt": ideasFile(spirit("FRA_dirigisme"), spirit("FRA_redirected", ["\t\t\tname = FRA_shared_name"])),
  "common/ideas/bas_copy.txt": ideasFile(spirit("BAS_spirit")),
  "common/ideas/own.txt": ideasFile(spirit("OWN_spirit"), spirit("OWN_nodesc")),
  "localisation/english/own_l_english.yml": BOM + 'l_english:\n OWN_spirit:0 "Own Name"\n OWN_spirit_desc:0 "Own description."\n OWN_nodesc:0 "No Description"\n',
  "localisation/english/zz_prec_l_english.yml": BOM + 'l_english:\n PREC_key_desc:0 "the add-on\'s plain file"\n',
  "localisation/english/replace/prec_l_english.yml": BOM + 'l_english:\n PREC_key_desc:0 "the add-on\'s replace folder"\n',
});
lowerDirs = [GAME, BASE].map((d) => path.resolve(d).toLowerCase() + path.sep);
// The lower layers' .yml files that define `key` (derived from the fixture, not typed in).
function lowerFilesDefining(...keys) {
  const out = [];
  const walk = (dir) => {
    let ents = [];
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
    for (const e of ents) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (/\.yml$/i.test(e.name) && keys.some((k) => new RegExp(`^\\s*${k}:`, "m").test(realReadFileSync(full, "utf8")))) out.push(path.resolve(full));
    }
  };
  for (const d of [GAME, BASE]) walk(path.join(d, "localisation"));
  return out;
}
const lowerYmlCount = (() => { let n = 0; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) walk(path.join(d, e.name)); else if (/\.yml$/i.test(e.name)) n++; } }; for (const d of [GAME, BASE]) walk(path.join(d, "localisation")); return n; })();
const CUSTOM_LOC = path.join(MOD, "localisation", "english", "custom_ideas_l_english.yml");

// Every line under the add-on's localisation that defines `key`, as `<file>: <line>`.
function modLocLines(key) {
  const out = [];
  const walk = (dir) => {
    let ents = [];
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
    for (const e of ents) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (/\.yml$/i.test(e.name)) {
        for (const line of fs.readFileSync(full, "utf8").split(/\r?\n/)) {
          if (new RegExp(`^\\s*${key}:\\d*\\s*"`).test(line)) out.push(`${path.relative(MOD, full)}: ${line.trim()}`);
        }
      }
    }
  };
  walk(path.join(MOD, "localisation"));
  return out;
}

const srv = server.createApp().listen(0, "127.0.0.1", async () => {
  const PORT = srv.address().port;
  const get = (u) => fetch(`http://127.0.0.1:${PORT}${u}`).then((r) => r.json());
  const post = (u, b) => fetch(`http://127.0.0.1:${PORT}${u}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json());
  // What the page asks when the spirit is clicked, and the boxes it fills from the answer (public/ideas.js).
  const open = async (id, file) => {
    const q = `ideaId=${id}&definitionFile=${encodeURIComponent(`common/ideas/${file}`)}&sourceRoot=${encodeURIComponent(MOD)}&modPath=${encodeURIComponent(MOD)}`;
    const payload = await get(`/api/ideas/edit-payload?${q}`);
    return {
      payload,
      nameBox: page.unescapeLocForEdit(payload.localizedName || id),
      descBox: page.unescapeLocForEdit(payload.localizedDesc || ""),
    };
  };
  // …and the Save it makes: a country spirit of the mod's own file is an edit (public/ideas.js, the upsert-definition body).
  const save = (id, file, name, desc, mode = "edit") => post("/api/ideas/upsert-definition", {
    modPath: MOD, ideaId: id, targetRelativeFile: file,
    targetLocalizationPath: "localisation/english/custom_ideas_l_english.yml",
    name: String(name).trim(), desc: String(desc).trim(), picture: "generic_morale_bonus",
    selectedEffects: ["allowed = {\noriginal_tag = FRA\n}", "modifier = {\nstability_factor = 0.05\n}"],
    formSections: ["allowed", "equipment_bonus", "visible", "on_add", "modifier", "allowed_civil_war"],
    mode, category: "country", traits: "", cost: "", removalCost: "", ledger: "",
  });
  const CASES = [
    { id: "FRA_dirigisme", file: "france.txt", key: "FRA_dirigisme", layer: "the base game", name: "Dirigisme", desc: 'The state "steers" the economy.\nNo market decides.' },
    { id: "BAS_spirit", file: "bas_copy.txt", key: "BAS_spirit", layer: "the dependency", name: "Base Spirit", desc: "Written by the base mod." },
    { id: "FRA_redirected", file: "france.txt", key: "FRA_shared_name", layer: "the base game, through `name =`", name: "Shared Name", desc: "Shared description." },
  ];
  try {
    for (const c of CASES) {
      console.log(`\n[${c.id}: named by ${c.layer}, and the mod has no loc for it]`);
      const o = await open(c.id, c.file);
      rec("edit-payload answered", o.payload.ok === true, o.payload);
      rec(`⭐ the name box shows the name the game shows ("${c.name}"), not the id`, o.nameBox === c.name, o.nameBox);
      rec("⭐ …and the description box the description it shows", o.descBox === c.desc, o.descBox);
      const r = await save(c.id, c.file, o.nameBox, o.descBox);
      rec("a no-edit Save went through", r && r.ok !== false && !r.error, r);
      rec(`⭐ …and wrote no name line for ${c.key} into the mod`, modLocLines(c.key).length === 0, modLocLines(c.key));
      rec("…and no description line", modLocLines(`${c.key}_desc`).length === 0, modLocLines(`${c.key}_desc`));
    }

    console.log("\n[the page before the fix: the id in the name box, or an empty box]");
    for (const [id, file, key] of [["FRA_dirigisme", "france.txt", "FRA_dirigisme"], ["FRA_redirected", "france.txt", "FRA_shared_name"]]) {
      for (const typed of [id, ""]) {
        const r = await save(id, file, typed, "");
        rec(`a Save of ${id} with ${typed ? "its id" : "an empty box"} as the name went through`, r && r.ok !== false && !r.error, r);
        rec(`⭐ …and wrote nothing over the real name (${key}, ${id})`, modLocLines(key).length === 0 && modLocLines(id).length === 0, [...modLocLines(key), ...modLocLines(id)]);
      }
    }

    console.log("\n[the mod's own loc is written as before]");
    {
      const ownBefore = fs.readFileSync(path.join(MOD, "localisation", "english", "own_l_english.yml"), "utf8");
      const o = await open("OWN_spirit", "own.txt");
      rec("the name box shows the mod's own name", o.nameBox === "Own Name" && o.descBox === "Own description.", [o.nameBox, o.descBox]);
      const r = await save("OWN_spirit", "own.txt", o.nameBox, o.descBox);
      rec("a no-edit Save went through", r && r.ok !== false && !r.error, r);
      const own = path.join("localisation", "english", "own_l_english.yml");
      // (The line is rewritten in place, as it always was — which drops its leading blank. That is the writer's own
      // older habit, not this rule's, so only the lines' text is compared here.)
      rec("…and the mod's own file still holds its one line each, with the same text",
        JSON.stringify(modLocLines("OWN_spirit")) === JSON.stringify([`${own}: OWN_spirit:0 "Own Name"`])
        && JSON.stringify(modLocLines("OWN_spirit_desc")) === JSON.stringify([`${own}: OWN_spirit_desc:0 "Own description."`]),
        [ownBefore, fs.readFileSync(path.join(MOD, own), "utf8")]);
    }

    console.log("\n[a real edit of an inherited name is still written, and then the mod owns it]");
    {
      let r = await save("FRA_dirigisme", "france.txt", "Planned Economy", 'The state "steers" the economy.\nNo market decides.');
      rec("an edited name is saved", r && r.ok !== false && !r.error, r);
      rec("⭐ …into the mod, under the key the game reads", JSON.stringify(modLocLines("FRA_dirigisme")) === JSON.stringify([`${path.relative(MOD, CUSTOM_LOC)}: FRA_dirigisme:0 "Planned Economy"`]), modLocLines("FRA_dirigisme"));
      rec("…while the description it did not change is still left to the base game", modLocLines("FRA_dirigisme_desc").length === 0, modLocLines("FRA_dirigisme_desc"));
      r = await save("FRA_dirigisme", "france.txt", "Planned Economy", "A new description.");
      rec("an edited description is saved", r && r.ok !== false && !r.error && JSON.stringify(modLocLines("FRA_dirigisme_desc")) === JSON.stringify([`${path.relative(MOD, CUSTOM_LOC)}: FRA_dirigisme_desc:0 "A new description."`]), [r, modLocLines("FRA_dirigisme_desc")]);
      r = await save("FRA_dirigisme", "france.txt", "Dirigisme", "A new description.");
      rec("⭐ the mod now owns the key, so changing it back to the base game's wording is written too",
        r && r.ok !== false && !r.error && JSON.stringify(modLocLines("FRA_dirigisme")) === JSON.stringify([`${path.relative(MOD, CUSTOM_LOC)}: FRA_dirigisme:0 "Dirigisme"`]), [r, modLocLines("FRA_dirigisme")]);
      const o = await open("FRA_dirigisme", "france.txt");
      rec("…and the form shows the mod's own text", o.nameBox === "Dirigisme" && o.descBox === "A new description.", [o.nameBox, o.descBox]);
    }

    console.log("\n[a new spirit]");
    {
      let r = await save("NEW_unnamed", "france.txt", "", "", "create");
      rec("a new spirit with no name is created", r && r.ok !== false && !r.error && /\bNEW_unnamed = \{/.test(fs.readFileSync(path.join(MOD, "common", "ideas", "france.txt"), "utf8")), r);
      rec("…with no `NEW_unnamed:0 \"NEW_unnamed\"` line (a key with no line already shows as the key)", modLocLines("NEW_unnamed").length === 0, modLocLines("NEW_unnamed"));
      r = await save("NEW_named", "france.txt", "A Named One", "Its description.", "create");
      rec("⭐ a new spirit given a name gets its name and description", r && r.ok !== false && !r.error
        && JSON.stringify(modLocLines("NEW_named")) === JSON.stringify([`${path.relative(MOD, CUSTOM_LOC)}: NEW_named:0 "A Named One"`])
        && JSON.stringify(modLocLines("NEW_named_desc")) === JSON.stringify([`${path.relative(MOD, CUSTOM_LOC)}: NEW_named_desc:0 "Its description."`]), [r, modLocLines("NEW_named"), modLocLines("NEW_named_desc")]);
    }

    console.log("\n[after a Save that writes a loc line, the next open and Save read as text only the lower files holding the key]");
    {
      rec("PRECONDITION: the lower layers hold many .yml files a rebuild would re-parse", lowerYmlCount >= 20, lowerYmlCount);
      const during = async (fn) => { textReads = new Set(); try { return { v: await fn(), reads: [...textReads] }; } finally { textReads = null; } };
      // A Save of the mod's own spirit with its name changed writes a loc line: the write that ends the layered map's cache.
      let r = await save("OWN_spirit", "own.txt", "Own Name, edited", "Own description.");
      rec("a Save that writes a loc line went through", r && r.ok !== false && !r.error && modLocLines("OWN_spirit").length === 1, [r, modLocLines("OWN_spirit")]);
      // …then the page opens a spirit whose name is the mod's and whose description is nowhere, so the open asks the layers
      // below for OWN_nodesc_desc.
      const o = await during(() => open("OWN_nodesc", "own.txt"));
      rec("the open answered with the mod's own name and no description", o.v.payload.ok === true && o.v.nameBox === "No Description" && o.v.descBox === "", [o.v.nameBox, o.v.descBox]);
      const holdDesc = lowerFilesDefining("OWN_nodesc_desc");
      rec("⭐ …and read as text none of the lower layers' .yml files but those holding the key", o.reads.every((f) => holdDesc.includes(f)), { textReads: o.reads.length, of: lowerYmlCount, holding: holdDesc.length });
      // Another loc write, then a no-edit Save of a spirit named by the base game: the writer asks the layers below whether
      // the boxes only repeat them.
      r = await save("OWN_spirit", "own.txt", "Own Name", "Own description.");
      rec("another Save that writes a loc line went through", r && r.ok !== false && !r.error, r);
      const s = await during(() => save("FRA_redirected", "france.txt", "Shared Name", "Shared description."));
      rec("the no-edit Save of FRA_redirected went through and wrote no line for the name and description it shows",
        s.v && s.v.ok !== false && !s.v.error && modLocLines("FRA_shared_name").length === 0 && modLocLines("FRA_shared_name_desc").length === 0, [s.v, modLocLines("FRA_shared_name"), modLocLines("FRA_shared_name_desc")]);
      const holdShared = lowerFilesDefining("FRA_shared_name", "FRA_shared_name_desc");
      rec("PRECONDITION: one base-game file holds that name", holdShared.length === 1, holdShared);
      rec("⭐ …and read as text none of the lower layers' .yml files but the one holding it", s.reads.every((f) => holdShared.includes(f)), { textReads: s.reads.length, of: lowerYmlCount, holding: holdShared.length });
    }

    console.log("\n[the two-key lookup answers what the whole layered map answers]");
    {
      const map = server.getLocalizationMap(MOD);
      const keys = [...Object.keys(map.names || {}), ...Object.keys(map.descriptions || {})];
      rec("PRECONDITION: the map resolves the key every layer defines by its precedence",
        map.names.PREC_key === "from the base mod" && map.descriptions.PREC_key_desc === "the add-on's replace folder",
        [map.names.PREC_key, map.descriptions.PREC_key_desc]);
      rec("PRECONDITION: …and holds keys from all three layers", ["FRA_dirigisme_desc", "BAS_spirit", "OWN_nodesc", "GAME_FILLER_key_3", "BASE_FILLER_key_2"].every((k) => keys.includes(k)), keys.length);
      const differ = keys.filter((k) => {
        const b = k.endsWith("_desc") ? "descriptions" : "names";
        return server.layeredLocValuesFor(MOD, [k])[b][k] !== map[b][k];
      });
      rec("⭐ for every key the map holds, the lookup gives exactly the map's text", typeof server.layeredLocValuesFor === "function" && differ.length === 0, differ.slice(0, 8));
      const none = server.layeredLocValuesFor(MOD, ["NOBODY_defines_this", "NOBODY_defines_this_desc"]);
      rec("…and nothing for a key no layer defines", Object.keys(none.names).length === 0 && Object.keys(none.descriptions).length === 0, none);
    }
  } catch (e) {
    rec("the run finished without an exception", false, e && e.stack);
  } finally {
    try { srv.closeAllConnections(); } catch (_) {}
    srv.close();
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
    console.log(`\ntest-a-spirit-keeps-the-name-the-layers-below-give-it: ${checks - fails.length}/${checks} checks passed`);
    if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
  }
});
srv.on("error", (e) => { console.error("listen error:", e.message); process.exit(1); });
