// #mio-rename-rebuilds-the-company — RENAMING A COMPANY REBUILT IT FROM THE EDITOR'S FIELDS ALONE.
//
// Every read in POST /api/mio that keeps what the author wrote (readMioOnDisk, readMioAllowedBlock, and writeMioToFile's
// merge against the block on disk) looked the company up by the NEW id, which a rename has nowhere on disk. The writer
// appended a fresh block and the rename sweep cut the old one out. Renaming the base game's ENG_vauxhall_organization
// (copied into a mod) lost its DLC-gated `allowed`, all of `visible` and all of `available`; renaming Millennium Dawn's
// GRE_eas_materiel_manufacturer lost 47 limit_to_equipment_type, 48 on_complete, 48 ai_will_do and 40 all_parents, and
// moved it to the end of its file. The response said ok, with renamedFrom set.
//
// A rename is now done IN PLACE: the old block's key is renamed and the normal merge runs against it. So the strongest
// statement is the one checked here: a renamed company is EXACTLY what a no-edit save of the same company writes, under
// the new id. Its localisation moves with it (every language, where each line stands) instead of being deleted, and a
// starting trait named by Nova's own `<id>_initial` moves with its text.
//
// The request is the editor's own (testlib-mio-client.js lifts the page's helpers; a rename keeps loadedId as
// previousId). The base-game and Millennium Dawn halves read those files read-only when they are installed; the fixture
// half always runs, so the test never passes by skipping.
//
// Binds port 0 (the OS picks it), so it claims none. Every write stays in this test's own temp folder: its app data,
// home, game user folder, Documents, mods folder, an empty Workshop and a stand-in game folder (HOI4_ROOT).
// Run: node test-a-company-rename-keeps-everything-it-had.js
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-miorenameinplace-"));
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
const server = require("./server.js");
const M = require("./testlib-mio-client.js");

const fails = [];
let checks = 0;
function rec(label, cond, detail) {
  checks++;
  if (cond) console.log("  ok   " + label);
  else {
    const why = String(JSON.stringify(detail === undefined ? "" : detail)).slice(0, 400); // one line: the runner shows only the tail
    fails.push(label + "  -> " + why);
    console.log("  FAIL " + label + "  -> " + why);
  }
}
rec("PRECONDITION: the page's inferType, isTok and rowsFromObj are in hand", M.pageOk, Object.keys(M.page));

const ORG_REL = ["common", "military_industrial_organization", "organizations"];
const BASE_ENG = path.join("D:/SteamLibrary/steamapps/common/Hearts of Iron IV", ...ORG_REL, "ENG_organization.txt");
const MD_GRE = path.join("D:/SteamLibrary/steamapps/workshop/content/394360/2777392649", ...ORG_REL, "MD_GRE_organizations.txt");
const MODS = process.env.HOI4_MODS_ROOT;
function mkMod(name) {
  const dir = path.join(MODS, name);
  fs.mkdirSync(path.join(dir, ...ORG_REL), { recursive: true });
  fs.writeFileSync(path.join(dir, "descriptor.mod"), `name="${name}"\nsupported_version="1.20.*"\n`);
  fs.writeFileSync(path.join(MODS, `${name}.mod`), `name="${name}"\npath="${dir.split(path.sep).join("/")}"\nsupported_version="1.20.*"\n`);
  return dir;
}
const w = (abs, text) => { fs.mkdirSync(path.dirname(abs), { recursive: true }); fs.writeFileSync(abs, text); };

// A company with everything the editor has no field for, between two others, and its names in two languages.
const OLD = "VGT_works_organization", NEW = "VGT_plant_organization";
const FIXTURE = [
  "VGT_first_organization = {",
  "\tallowed = { original_tag = GER }",
  "\tequipment_type = { mio_cat_eq_all_medium_tank }",
  "\tresearch_categories = { CAT_armor }",
  "}",
  "",
  "# the works, gated on the DLC",
  `${OLD} = { # a label on its own line`,
  "\ticon = GFX_idea_generic_tank_manufacturer_1",
  "\tallowed = {",
  "\t\tOR = {",
  "\t\t\toriginal_tag = GER",
  "\t\t\toriginal_tag = AUS # if Austria survives",
  "\t\t}",
  "\t\thas_dlc = \"Arms Against Tyranny\"",
  "\t}",
  "\tvisible = { NOT = { has_country_flag = vgt_no_works } }",
  "\tavailable = {",
  "\t\t# not at war with the founder",
  "\t\tNOT = { has_war_with = GER }",
  "\t}",
  "\ttask_capacity = 12 # capacity note",
  "\ttree_header_text = VGT_works_header",
  "\tequipment_type = { mio_cat_eq_all_medium_tank }",
  "\tresearch_categories = { CAT_armor }",
  "\tinitial_trait = {",
  `\t\tname = ${OLD}_initial`,
  "\t\tequipment_bonus = {",
  "\t\t\treliability = 0.05",
  "\t\t}",
  "\t\torganization_modifier = { military_industrial_organization_size_up_requirement = -0.1 }",
  "\t}",
  "\ttrait = {",
  "\t\ttoken = vgt_works_a",
  "\t\tname = vgt_works_a",
  "\t\tposition = { x = 0 y = 0 }",
  "\t\tlimit_to_equipment_type = { medium_tank_chassis }",
  "\t\tequipment_bonus = {",
  "\t\t\treliability = 0.05 #MM: Not working",
  "\t\t}",
  "\t\ton_complete = { add_political_power = 10 }",
  "\t\tai_will_do = { factor = 2 }",
  "\t}",
  "\ttrait = {",
  "\t\ttoken = vgt_works_b",
  "\t\tname = vgt_works_b",
  "\t\tposition = { x = 1 y = 0 }",
  "\t\tall_parents = { vgt_works_a }",
  "\t\tmutually_exclusive = { vgt_works_c }",
  "\t\tequipment_bonus = {",
  "\t\t\tmaximum_speed = 0.05",
  "\t\t}",
  "\t}",
  "}",
  "",
  "VGT_last_organization = {",
  "\tallowed = { original_tag = ITA }",
  "\tequipment_type = { mio_cat_eq_all_light_tank }",
  "\tresearch_categories = { CAT_armor }",
  "}",
  "",
].join("\n");
const EN = (id) => `\uFEFFl_english:\n ${id}:0 "Works" # the name\n ${id}_desc:0 "Builds tanks."\n ${id}_initial:0 "Start of the works"\n vgt_works_a:0 "Trait A"\n vgt_works_b:0 "Trait B"\n`;
const FR = (id) => `\uFEFFl_french:\n ${id}:0 "Usine"\n ${id}_desc:0 "Construit des chars."\n`;
const CTRL = mkMod("rename_ctrl"), REN = mkMod("rename_it");
for (const dir of [CTRL, REN]) {
  w(path.join(dir, ...ORG_REL, "works.txt"), FIXTURE);
  w(path.join(dir, "localisation", "english", "works_l_english.yml"), EN(OLD));
  w(path.join(dir, "localisation", "french", "works_l_french.yml"), FR(OLD));
}

// The renamed block must be what a no-edit save writes, under the new id: the header, and Nova's own starting-trait key.
const swapped = (block, from, to) => block.replace(new RegExp(`^${from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s*=)`), () => to)
  .split(`name = ${from}_initial`).join(`name = ${to}_initial`);

const srv = server.createApp().listen(0, "127.0.0.1", async () => {
  const PORT = srv.address().port;
  const get = (u) => fetch(`http://127.0.0.1:${PORT}${u}`).then((r) => r.json());
  const post = (u, b) => fetch(`http://127.0.0.1:${PORT}${u}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json());
  const save = async (mod, id, edit) => {
    const j = await get(`/api/mio/detail?id=${encodeURIComponent(id)}&modPath=${encodeURIComponent(mod)}`);
    if (!j || !j.ok) return { ok: false, error: "detail: " + (j && j.error) };
    return post("/api/mio", M.editorBody(j, mod, edit));
  };
  // Save `oldId` as it is in CTRL, rename it to `newId` in REN, and compare the two files' blocks.
  async function compare(label, file, oldId, newId) {
    const ctrlAbs = path.join(CTRL, ...ORG_REL, file), renAbs = path.join(REN, ...ORG_REL, file);
    const orig = M.topBlocks(fs.readFileSync(renAbs, "utf8"));
    const at = orig.findIndex((b) => b.id === oldId);
    rec(`${label}: PRECONDITION: the file defines ${oldId}`, at !== -1, orig.map((b) => b.id).slice(0, 12));
    const c = await save(CTRL, oldId);
    rec(`${label}: the no-edit save went through (the control)`, c && c.ok && !c.renamedFrom, c);
    const r = await save(REN, oldId, { id: newId });
    rec(`${label}: the rename went through`, r && r.ok && r.renamedFrom === oldId, r);
    const ctrl = M.topBlocks(fs.readFileSync(ctrlAbs, "utf8"));
    const ren = M.topBlocks(fs.readFileSync(renAbs, "utf8"));
    const want = swapped((ctrl.find((b) => b.id === oldId) || {}).text || "", oldId, newId);
    const got = (ren.find((b) => b.id === newId) || {}).text || "";
    rec(`⭐ ${label}: the renamed company is exactly what a no-edit save writes, under the new id`, !!want && got === want,
      { want: want.slice(0, 300), got: got.slice(0, 300), wantLen: want.length, gotLen: got.length });
    rec(`${label}: …in the same place in its file, with no copy left under the old id`,
      ren.findIndex((b) => b.id === newId) === at && !ren.some((b) => b.id === oldId) && ren.length === orig.length,
      ren.map((b) => b.id).slice(0, 12));
    const before = orig[at] ? orig[at].text : "";
    // (a note on the company's own opening line captions its id, which is the one thing a rename changes)
    const d = M.multisetDiff(M.captionMap(swapped(before, oldId, newId)), M.captionMap(got));
    rec(`${label}: …and every note the company had is still on the key it captioned`, !d.lost.length && !d.gained.length, d);
    // (numbers as numbers: a bonus is written by formatHoi4Number, so `0.10` comes back as `0.1`, by design)
    const vt = (t) => M.codeTokens(t).map((x) => (/^-?\d+(\.\d+)?$/.test(x) ? String(Number(x)) : x));
    const td = M.multisetDiff(vt(swapped(before, oldId, newId)), vt(got));
    rec(`${label}: …and every code token, but for the id`, !td.lost.length && !td.gained.length, { lost: td.lost.slice(0, 12), gained: td.gained.slice(0, 12) });
    return { before, got };
  }
  try {
    console.log(`\n[the fixture: ${OLD} renamed to ${NEW}]`);
    const { before, got } = await compare("fixture", "works.txt", OLD, NEW);
    for (const k of ["allowed", "visible", "available", "task_capacity", "tree_header_text", "limit_to_equipment_type", "on_complete", "ai_will_do", "all_parents", "mutually_exclusive", "organization_modifier"]) {
      const n = (t) => (M.codeTokens(t).filter((x) => x === k)).length;
      rec(`fixture: …its ${k} survives (${n(before)})`, n(before) > 0 && n(got) === n(before), { before: n(before), after: n(got) });
    }
    rec("fixture: …its DLC gate is the author's, word for word", got.includes("has_dlc = \"Arms Against Tyranny\"") && got.includes("original_tag = AUS # if Austria survives"), got.slice(0, 500));
    rec("fixture: …and Nova's own starting-trait key moved with it", got.includes(`name = ${NEW}_initial`) && !got.includes(`${OLD}_initial`), got.slice(0, 900));
    const en = fs.readFileSync(path.join(REN, "localisation", "english", "works_l_english.yml"), "utf8");
    const fr = fs.readFileSync(path.join(REN, "localisation", "french", "works_l_french.yml"), "utf8");
    // Line by line, where each stood. (The indent is not asserted: the twin's loc writer re-indents a line it
    // rewrites, which is the localisation group's own fix, and a line it does not touch keeps its indent here.)
    const at = (text, n) => text.replace(/^﻿/, "").split("\n")[n] || "";
    rec(`⭐ the English names moved to ${NEW}, each on its own line, its note kept`,
      /^[ \t]*VGT_plant_organization:0 "Works" # the name$/.test(at(en, 1)) && /^[ \t]*VGT_plant_organization_desc:0 "Builds tanks\."$/.test(at(en, 2))
      && at(en, 3) === ` ${NEW}_initial:0 "Start of the works"`, en);
    rec("…and the French ones too (deleting them lost the translation)", at(fr, 1) === ` ${NEW}:0 "Usine"` && at(fr, 2) === ` ${NEW}_desc:0 "Construit des chars."`, fr);
    const left = [];
    const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else if (/\.(yml|txt)$/i.test(e.name) && new RegExp(`\\b${OLD}\\b`).test(fs.readFileSync(p, "utf8"))) left.push(path.relative(REN, p)); } };
    walk(REN);
    rec("…and no file in the mod names the old id any more", left.length === 0, left);
    rec("…and the trait names were left alone", en.includes(' vgt_works_a:0 "Trait A"') && en.includes(' vgt_works_b:0 "Trait B"'), en);

    // ── renamed AND moved to another file: merged against the old block, out of a CRLF file into an LF one ───────
    console.log("\n[a company renamed and moved from a CRLF file into an LF file]");
    {
      const MOVE = mkMod("rename_move");
      const src = ["VGT_moving_organization = {", "\tallowed = { original_tag = GER }", "\tvisible = { has_country_flag = vgt_moving } # seen by the founder",
        "\t# kept apart", "\tavailable = {", "\t\thas_war = no # at peace", "\t}", "\tequipment_type = { mio_cat_eq_all_medium_tank }", "\tresearch_categories = { CAT_armor }",
        "\ttrait = {", "\t\ttoken = vgt_moving_a", "\t\tname = vgt_moving_a", "\t\tposition = { x = 0 y = 0 }", "\t\ton_complete = {", "\t\t\tadd_political_power = 5", "\t\t}",
        "\t\tequipment_bonus = {", "\t\t\treliability = 0.05", "\t\t}", "\t}", "}", ""].join("\r\n");
      w(path.join(MOVE, ...ORG_REL, "moving.txt"), src);
      w(path.join(MOVE, ...ORG_REL, "target.txt"), "VGT_staying_organization = {\n\tallowed = { original_tag = ITA }\n\tequipment_type = { mio_cat_eq_all_light_tank }\n\tresearch_categories = { CAT_armor }\n}\n");
      const r = await save(MOVE, "VGT_moving_organization", { id: "VGT_moved_organization", file: "target.txt" });
      rec("the rename and move went through", r && r.ok && r.renamedFrom === "VGT_moving_organization" && r.file === "target.txt", r);
      const tgt = fs.readFileSync(path.join(MOVE, ...ORG_REL, "target.txt"), "utf8");
      const moved = (M.topBlocks(tgt).find((b) => b.id === "VGT_moved_organization") || {}).text || "";
      const was = M.topBlocks(src)[0].text;
      const toks = M.multisetDiff(M.codeTokens(was.replace("VGT_moving_organization", "VGT_moved_organization")), M.codeTokens(moved));
      rec("⭐ …and the moved company keeps every statement and note it had", !!moved && !toks.lost.length && !toks.gained.length
        && JSON.stringify(M.captionMap(was)) === JSON.stringify(M.captionMap(moved)), { toks, moved: moved.slice(0, 400) });
      rec("…with no CR carried into the LF file", !tgt.includes("\r"), JSON.stringify(tgt.slice(0, 200)));
      rec("…and none left under the old id in its old file", !/VGT_moving_organization/.test(fs.readFileSync(path.join(MOVE, ...ORG_REL, "moving.txt"), "utf8")), "");
    }

    // ── the base game's ENG_organization.txt and Millennium Dawn's MD_GRE_organizations.txt ──────────────────────
    for (const [label, src, oldId, newId, need] of [
      ["the base game's ENG_vauxhall_organization", BASE_ENG, "ENG_vauxhall_organization", "ENG_vauxhall_renamed_organization", ["allowed", "visible", "available", "has_dlc"]],
      ["Millennium Dawn's GRE_eas_materiel_manufacturer", MD_GRE, "GRE_eas_materiel_manufacturer", "GRE_eas_renamed", ["limit_to_equipment_type", "on_complete", "ai_will_do", "all_parents", "tree_header_text", "task_capacity"]],
    ]) {
      console.log(`\n[${label}, renamed]`);
      if (!fs.existsSync(src)) { console.log(`  (not installed at ${src} — this half did not run; the fixture half above did)`); continue; }
      const file = "x_" + path.basename(src);
      for (const dir of [CTRL, REN]) fs.copyFileSync(src, path.join(dir, ...ORG_REL, file));
      const res = await compare(label, file, oldId, newId);
      const census = need.map((k) => [k, M.codeTokens(res.before).filter((x) => x === k).length, M.codeTokens(res.got).filter((x) => x === k).length]);
      rec(`${label}: …every statement the editor has no field for survives`, census.every(([, a, b]) => a > 0 && a === b), census);
    }
  } catch (e) {
    rec("the run finished without an exception", false, e && e.stack);
  } finally {
    try { srv.closeAllConnections(); } catch (_) {}
    srv.close();
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
    console.log(`\ntest-a-company-rename-keeps-everything-it-had: ${checks - fails.length}/${checks} checks passed`);
    if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
  }
});
srv.on("error", (e) => { console.error("listen error:", e.message); process.exit(1); });
