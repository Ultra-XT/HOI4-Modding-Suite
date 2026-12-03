// ⛔ #a-research-save-that-changed-nothing-writes-nothing — A RESEARCH SAVE WRITES WHAT THE MODDER CHANGED, AND NOTHING ELSE.
//
// Every field of a technology funnels into one function on the Research page (syncForm), and Save runs it too. It used to
// rebuild the equipment the tech unlocks from the handful of boxes the page shows, and send that back as the equipment. So a
// save that changed nothing, of a tech that unlocks a fighter, wrote the fighter without its air_attack — the page has no box
// for it — with the tech's start year as its year, the tech's name as its name, and `infantry_equipment` as the archetype of
// an equipment that is one (#research-save-rebuilds-unedited-equipment). It also cut `enable_equipments` down to the one id
// the box shows, put a folderless tech into the select's first folder, read a half-column position as a whole one, revived a
// commented-out cost, and wrote names the catalogue had only borrowed — the first equipment's, a country's weapon, the bare id.
// Renaming the tech's id made every box read as edited from then on, so the equipment was rebuilt from them after all.
//
// Here a made-up mod is opened in the real page (headless Chromium, this test's own server, every folder in its mkdtemp
// sandbox) and each of those shapes is saved twice: once with nothing edited — every equipment and localisation file must come
// back byte-identical — and once with one box edited, which must change that box's line and no other. The technology blocks
// the save rewrites are a known LATER item (#research-save-rebuilds-tech-blocks): this test holds what the page sends for
// them — the unlocked equipment, the folder, the position — and everything outside them, and prints what differs inside.
// An equipment that gives one stat twice keeps both copies through an edit of another box, and the other copy's value typed
// into that stat's box is an edit that lands.
// Two more shapes the writer is not faithful to, each held by the guard that answers it (#an-unedited-equipment-is-not-written):
//   • a tier duplicate_archetypes GENERATES, shown first: no file defines it, so a changed file box writes nothing, while a
//     typed cost is an edit and does write it;
//   • `resources = { steel = 1 tungsten = 2 }` on one line, which the catalogue reads as no resources at all: sent back
//     untouched it is not written, so the line is not lost.
// And a chassis whose soft, hard and air attack live only inside `module_add_stats_multiplier`, as the base game's
// light_tank_chassis_0's do: a typed cost adds that one line, not three stats the block never declared at its top level
// (#an-unedited-nested-stat-is-not-the-equipments-own). And a name or description the layer below ends with whitespace,
// which the page sends back trimmed: no localisation is written (#research-save-trims-what-it-shows).
// And stats that share a line, as a one-line block's do (58 of Millennium Dawn's techs unlock one first, `GNSS1 = { archetype
// = Missile }`): a typed box goes onto that line, so four saves one after another must keep what each before them wrote; two
// stats on one line of a longer block keep both through an edit of a third; and an archetype that is not the first statement
// of its line is read, shown and kept (#a-stat-that-shares-its-line-is-the-equipments-own).
// test-a-research-save-that-changed-nothing-writes-nothing-corpus.js asks the same of the base game, Millennium Dawn and
// Rise of Nations.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-research-noedit-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), USER = path.join(SBX, "hoi4-user");
const GAME = path.join(SBX, "steam", "steamapps", "common", "Hearts of Iron IV");
const WS = path.join(SBX, "steam", "steamapps", "workshop", "content", "394360");
for (const d of [APP, MODS, USER, GAME, WS, path.join(SBX, "home"), path.join(SBX, "Documents")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: USER, NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"),
  HOI4_MODS_ROOT: MODS, HOI4_WORKSHOP_ROOT: WS, HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
const { createApp } = require("./server.js");
const L = require("./testlib-research-save.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700)));
  // the detail is printed again at the end, because a runner shows only the tail of a failing file's output
  if (!ok) fails.push(label + (detail === undefined ? "" : "   " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
};
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, "utf8"); };
const crlf = (t) => t.replace(/\r?\n/g, "\r\n");
const BOM = "﻿";

fs.writeFileSync(path.join(GAME, "hoi4.exe"), "not really an exe");
// the base game's own equipment: the Research page holds no entry for it (only the mods'), so it shows Nova's display default
put(path.join(GAME, "common", "units", "equipment", "nvt_game_guns.txt"), [
  "equipments = {",
  "\tnvt_game_gun = {",
  "\t\tyear = 1918",
  "\t\tis_archetype = yes",
  "\t\ttype = artillery",
  "\t\tsoft_attack = 25",
  "\t\tbuild_cost_ic = 3.5",
  "\t}",
  "\tnvt_game_gun_1 = {",
  "\t\tyear = 1934",
  "\t\tarchetype = nvt_game_gun",
  "\t}",
  "}",
  ""].join("\n"));
put(path.join(GAME, "localisation", "english", "nvt_game_l_english.yml"), BOM + "l_english:\n nvt_game_gun_1:0 \"Game Gun One\"\n");

// ── the layer below: a mod the add-ons depend on, never written ────────────────────────────────────────────────────────────
const BASE = path.join(MODS, "nvt_base");
put(path.join(BASE, "descriptor.mod"), "version=\"1.0\"\nname=\"NVT Base\"\nsupported_version=\"1.*\"\n");
put(path.join(MODS, "nvt_base.mod"), `version="1.0"\nname="NVT Base"\nsupported_version="1.*"\npath="${BASE.split(path.sep).join("/")}"\n`);
put(path.join(BASE, "common", "units", "equipment", "nvt_dep_guns.txt"), [
  "equipments = {",
  "\tnvt_dep_gun = {",
  "\t\tyear = 1918",
  "\t\tis_archetype = yes",
  "\t\ttype = infantry",
  "\t\tsoft_attack = 3",
  "\t\treliability = 0.8",
  "\t\tbuild_cost_ic = 0.5",
  "\t\tresources = {",
  "\t\t\tsteel = 1",
  "\t\t}",
  "\t}",
  "\tnvt_dep_gun_1 = {",
  "\t\tyear = 1918",
  "\t\tarchetype = nvt_dep_gun",
  "\t\tsoft_attack = 3",
  "\t}",
  "\tnvt_trim_gun_1 = {",
  "\t\tyear = 1918",
  "\t\tarchetype = nvt_dep_gun",
  "\t}",
  "}",
  ""].join("\n"));
put(path.join(BASE, "localisation", "english", "nvt_base_l_english.yml"), BOM + [
  "l_english:",
  " nvt_plane_1:0 \"Plane One\"",
  " nvt_plane_1_desc:0 \"A plane.\"",
  " nvt_fighter_desc:0 \"$nvt_plane_1_desc$\"",     // a description that is a reference to a DESCRIPTION
  " nvt_gun_1:0 \"Gun One\"",
  " nvt_dep_gun_1:0 \"Dep Gun One\"",
  " nvt_sam:0 \"Sam Launcher\"",
  " NVA_nvt_plane_1:0 \"Nova Hawk\"",              // a country's name for the weapon (Millennium Dawn ships 10,751 of these)
  " nvt_trim:0 \"Trim Tech \"",                    // a name that ends with a space,
  " nvt_trim_desc:0 \"Two line breaks end this.\\n\\n\"", // a description that ends with two (the base game's concentrated_industry_desc)
  " nvt_trim_gun_1:0 \"Trim Gun \"",               // and a weapon's name a tech with none borrows, ending with a space
  ""].join("\n"));

// ── the mod being edited ──────────────────────────────────────────────────────────────────────────────────────────────────
const TECH_AIR = crlf([
  "@row2 = -6.5",
  "",
  "technologies = {",
  "\t# the fighter, on a half column",
  "\tnvt_fighter = {",
  "\t\tenable_equipments = {",
  "\t\t\tnvt_plane_1",
  "\t\t\tnvt_plane_cas_1",
  "\t\t}",
  "\t\tresearch_cost = 1.5",
  "\t\tstart_year = 1936",
  "\t\tfolder = {",
  "\t\t\tname = air_techs_folder",
  "\t\t\tposition = { x = @row2 y = 2 }",
  "\t\t}",
  "\t\tcategories = {",
  "\t\t\tair_equipment",
  "\t\t}",
  "\t\tai_will_do = {",
  "\t\t\tfactor = 1",
  "\t\t}",
  "\t}",
  "",
  "\t# granted by a focus, drawn in no tab",
  "\tnvt_folderless = {",
  "\t\tenable_equipments = {",
  "\t\t\tnvt_game_gun_1",
  "\t\t\tnvt_dep_gun_1",
  "\t\t}",
  "\t\tresearch_cost = 1",
  "\t\tstart_year = 1936",
  "\t\tallow = {",
  "\t\t\talways = no",
  "\t\t}",
  "\t\tai_will_do = {",
  "\t\t\tfactor = 1",
  "\t\t}",
  "\t}",
  "",
  "\t# its first equipment is a tier duplicate_archetypes GENERATES: no file defines nvt_plane_cas_1",
  "\tnvt_cas_tech = {",
  "\t\tenable_equipments = {",
  "\t\t\tnvt_plane_cas_1",
  "\t\t}",
  "\t\tresearch_cost = 1",
  "\t\tstart_year = 1936",
  "\t\tfolder = {",
  "\t\t\tname = air_techs_folder",
  "\t\t\tposition = { x = 2 y = 2 }",
  "\t\t}",
  "\t\tai_will_do = {",
  "\t\t\tfactor = 1",
  "\t\t}",
  "\t}",
  "}",
  ""].join("\n"));
const TECH_LAND = [
  "technologies = {",
  "\tnvt_gunner = {",
  "\t\tenable_equipments = {",
  "\t\t\tnvt_gun_1",
  "\t\t}",
  "\t\tresearch_cost = 1",
  "\t\tstart_year = 1936",
  "\t\tfolder = {",
  "\t\t\tname = infantry_folder",
  "\t\t\tposition = { x = 2 y = 0 }",
  "\t\t}",
  "\t\tai_will_do = {",
  "\t\t\tfactor = 1",
  "\t\t}",
  "\t}",
  "\tnvt_sam_tech = {",
  "\t\tenable_equipments = {",
  "\t\t\tnvt_sam",
  "\t\t}",
  "\t\tresearch_cost = 1",
  "\t\tstart_year = 1960",
  "\t\tfolder = {",
  "\t\t\tname = infantry_folder",
  "\t\t\tposition = { x = 4 y = 0 }",
  "\t\t}",
  "\t\tai_will_do = {",
  "\t\t\tfactor = 1",
  "\t\t}",
  "\t}",
  "\tnvt_shared = {",
  "\t\tenable_equipments = {",
  "\t\t\tnvt_shared",
  "\t\t}",
  "\t\tresearch_cost = 1",
  "\t\tstart_year = 1936",
  "\t\tfolder = {",
  "\t\t\tname = infantry_folder",
  "\t\t\tposition = { x = 6 y = 0 }",
  "\t\t}",
  "\t\tai_will_do = {",
  "\t\t\tfactor = 1",
  "\t\t}",
  "\t}",
  "\tnvt_repeater = {",
  "\t\tenable_equipments = {",
  "\t\t\tnvt_rep_1",
  "\t\t}",
  "\t\tresearch_cost = 1",
  "\t\tstart_year = 1936",
  "\t\tfolder = {",
  "\t\t\tname = infantry_folder",
  "\t\t\tposition = { x = 8 y = 0 }",
  "\t\t}",
  "\t\tai_will_do = {",
  "\t\t\tfactor = 1",
  "\t\t}",
  "\t}",
  "\tnvt_oneliner = {",
  "\t\tenable_equipments = {",
  "\t\t\tnvt_gun_2",
  "\t\t}",
  "\t\tresearch_cost = 1",
  "\t\tstart_year = 1939",
  "\t\tfolder = {",
  "\t\t\tname = infantry_folder",
  "\t\t\tposition = { x = 10 y = 0 }",
  "\t\t}",
  "\t\tai_will_do = {",
  "\t\t\tfactor = 1",
  "\t\t}",
  "\t}",
  "\tnvt_tanker = {",
  "\t\tenable_equipments = {",
  "\t\t\tnvt_chassis_1",
  "\t\t}",
  "\t\tresearch_cost = 1",
  "\t\tstart_year = 1922",
  "\t\tfolder = {",
  "\t\t\tname = infantry_folder",
  "\t\t\tposition = { x = 12 y = 0 }",
  "\t\t}",
  "\t\tai_will_do = {",
  "\t\t\tfactor = 1",
  "\t\t}",
  "\t}",
  "\t# its name and description are the layer below's, and each ends with whitespace",
  "\tnvt_trim = {",
  "\t\tresearch_cost = 1",
  "\t\tstart_year = 1936",
  "\t\tfolder = {",
  "\t\t\tname = infantry_folder",
  "\t\t\tposition = { x = 14 y = 0 }",
  "\t\t}",
  "\t\tai_will_do = {",
  "\t\t\tfactor = 1",
  "\t\t}",
  "\t}",
  "\t# no name of its own: it borrows its weapon's, which ends with a space",
  "\tnvt_trim_borrow = {",
  "\t\tenable_equipments = {",
  "\t\t\tnvt_trim_gun_1",
  "\t\t}",
  "\t\tresearch_cost = 1",
  "\t\tstart_year = 1936",
  "\t\tfolder = {",
  "\t\t\tname = infantry_folder",
  "\t\t\tposition = { x = 16 y = 0 }",
  "\t\t}",
  "\t\tai_will_do = {",
  "\t\t\tfactor = 1",
  "\t\t}",
  "\t}",
  "}",
  ""].join("\n");
// The base game's light_tank_chassis_0 has this shape: its soft, hard and air attack live only inside a module multiplier, and
// the catalogue reads them as the chassis' own (-0.05 each).
const CHASSIS = [
  "equipments = {",
  "\tnvt_chassis = {",
  "\t\tyear = 1918",
  "\t\tis_archetype = yes",
  "\t\ttype = armor",
  "\t\tbuild_cost_ic = 6",
  "\t\treliability = 0.8",
  "\t}",
  "\tnvt_chassis_1 = { #the first chassis",
  "\t\tyear = 1922",
  "\t\tarchetype = nvt_chassis",
  "\t\tpriority = 2000",
  "",
  "\t\tmodule_add_stats_multiplier = {",
  "\t\t\tsoft_attack = -0.05",
  "\t\t\thard_attack = -0.05",
  "\t\t\tair_attack = -0.05",
  "\t\t}",
  "",
  "\t}",
  "}",
  ""].join("\n");
const PLANES = [
  "duplicate_archetypes = {",
  "\tnvt_plane_cas = {",
  "\t\tarchetype = nvt_plane",
  "\t\ttype = cas",
  "\t}",
  "}",
  "",
  "equipments = {",
  "\tnvt_plane = {",
  "\t\tyear = 1933",
  "\t\tis_archetype = yes",
  "\t\ttype = fighter",
  "\t\tair_attack = 10",
  "\t\treliability = 0.7",
  "\t\tbuild_cost_ic = 20",
  "\t\tresources = {",
  "\t\t\taluminium = 2",
  "\t\t}",
  "\t}",
  "",
  "\tnvt_plane_1 = {",
  "\t\tyear = 1936",
  "",
  "\t\tarchetype = nvt_plane",
  "\t\tpriority = 10",
  "\t\tbuild_cost_ic = 24  # the cost",
  "\t\t# the main stat of a fighter: the page has no box for it",
  "\t\tair_attack = 18",
  "\t\tnaval_strike_attack = 1",
  "\t\tnaval_strike_attack = 2",
  "\t\treliability = 0.8",
  "\t\tresources = {",
  "\t\t\t#oil = 1",
  "\t\t\taluminium = 3",
  "\t\t}",
  "\t}",
  "}",
  ""].join("\n");
const GUNS = crlf([
  "equipments = {",
  "\tnvt_gun = {",
  "\t\tyear = 1918",
  "\t\tis_archetype = yes",
  "\t\ttype = infantry",
  "\t\tsoft_attack = 2",
  "\t\treliability = 0.8",
  "\t\tbuild_cost_ic = 0.4",
  "\t\tresources = {",
  "\t\t\tsteel = 1",
  "\t\t}",
  "\t}",
  "\tnvt_gun_1 = {",
  "\t\tyear = 1936",
  "\t\tarchetype = nvt_gun",
  "\t\t# build_cost_ic = 36",
  "\t\tsoft_attack = 3",
  "\t\treliability = 0.9",
  "\t}",
  "\t# an equipment that IS an archetype, as Millennium Dawn's SAM is",
  "\tnvt_sam = {",
  "\t\tyear = 1960",
  "\t\tis_archetype = yes",
  "\t\ttype = anti_air",
  "\t\tair_attack = 20",
  "\t\tbuild_cost_ic = 5",
  "\t\tresources = {",
  "\t\t\tsteel = 2",
  "\t\t}",
  "\t}",
  "\t# a tech and the equipment it unlocks share one id, as 319 of Millennium Dawn's do",
  "\tnvt_shared = {",
  "\t\tyear = 1936",
  "\t\tarchetype = nvt_gun",
  "\t\tsoft_attack = 5",
  "\t}",
  "\t# one stat given twice with two values, as Rise of Nations' mtg_submarine_hull_4 gives its reliability",
  "\tnvt_rep_1 = {",
  "\t\tyear = 1936",
  "\t\tarchetype = nvt_gun",
  "\t\treliability = 0.8",
  "\t\tsoft_attack = 7",
  "\t\treliability = 0.9",
  "\t}",
  "\t# two resources on one line: the catalogue reads none",
  "\tnvt_gun_2 = {",
  "\t\tyear = 1939",
  "\t\tarchetype = nvt_gun",
  "\t\tresources = { steel = 1 tungsten = 2 }",
  "\t}",
  "}",
  ""].join("\n"));
// Stats that share a line. nvt_sat_1 is Millennium Dawn's GNSS1 in shape; the other two are made up, and no installed corpus
// ships them, but the edits above write the first (a box typed into a one-line block goes onto its line).
const SATS = [
  "equipments = {",
  "\tnvt_sat = {",
  "\t\tyear = 1960",
  "\t\tis_archetype = yes",
  "\t\ttype = infantry",
  "\t}",
  "\tnvt_sat_1 = { archetype = nvt_sat }",
  "\t# its archetype is not the first statement on its line",
  "\tnvt_arch_1 = { year = 1936 archetype = nvt_sat soft_attack = 4 hard_attack = 1 }",
  "\t# two stats on one line of a block written over several, and an archetype switched off above the live one",
  "\tnvt_two_1 = {",
  "\t\tyear = 1936",
  "\t\t#archetype = nvt_gun",
  "\t\tarchetype = nvt_sat",
  "\t\tsoft_attack = 5 hard_attack = 2",
  "\t}",
  "}",
  ""].join("\n");
const TECH_SATS = ["technologies = {", ...[["nvt_sat_tech", "nvt_sat_1", 18], ["nvt_arch_tech", "nvt_arch_1", 20], ["nvt_two_tech", "nvt_two_1", 22]]
  .flatMap(([tech, eq, x]) => [
    `\t${tech} = {`,
    "\t\tenable_equipments = {",
    `\t\t\t${eq}`,
    "\t\t}",
    "\t\tresearch_cost = 1",
    "\t\tstart_year = 1936",
    "\t\tfolder = {",
    "\t\t\tname = infantry_folder",
    `\t\t\tposition = { x = ${x} y = 0 }`,
    "\t\t}",
    "\t\tai_will_do = {",
    "\t\t\tfactor = 1",
    "\t\t}",
    "\t}"]), "}", ""].join("\n");
const ADD_LOC = BOM + [
  "l_english:",
  " nvt_gunner:0 \"Gunnery\"",
  " nvt_gunner_desc:0 \"$nvt_gun_1_desc$\"",        // the mod's OWN description, a reference
  " nvt_gun_1_desc:0 \"Guns go bang.\"",
  " nvt_shared:0 \"Shared Thing\"",
  ""].join("\n");

function makeAddOn(name, { country = false } = {}) {
  const dir = path.join(MODS, name);
  const desc = `version="1.0"\nname="${name}"\nsupported_version="1.*"\ndependencies={\n\t"NVT Base"\n}\n`;
  put(path.join(dir, "descriptor.mod"), desc);
  put(path.join(MODS, name + ".mod"), desc + `path="${dir.split(path.sep).join("/")}"\n`);
  put(path.join(dir, "common", "technologies", "nvt_air.txt"), TECH_AIR);
  put(path.join(dir, "common", "technologies", "nvt_land.txt"), TECH_LAND);
  put(path.join(dir, "common", "units", "equipment", "nvt_planes.txt"), PLANES);
  put(path.join(dir, "common", "units", "equipment", "nvt_guns.txt"), GUNS);
  put(path.join(dir, "common", "units", "equipment", "nvt_chassis.txt"), CHASSIS);
  put(path.join(dir, "common", "technologies", "nvt_sats.txt"), TECH_SATS);
  put(path.join(dir, "common", "units", "equipment", "nvt_sats.txt"), SATS);
  put(path.join(dir, "localisation", "english", "nvt_add_l_english.yml"), ADD_LOC);
  if (country) {
    put(path.join(dir, "common", "country_tags", "nvt_countries.txt"), "NVA = \"countries/Nova Land.txt\"\n");
    put(path.join(dir, "common", "countries", "Nova Land.txt"), "graphical_culture = western_european_gfx\ngraphical_culture_2d = western_european_2d\ncolor = { 20 120 200 }\n");
  }
  return dir;
}

const C = L.makeChecks(rec);

(async () => {
  let server = null, browser = null;
  try {
    let chromium = null;
    try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
    if (!chromium) { rec("playwright is here to drive the page (without it nothing below ran — that is not a pass)", false); process.exitCode = 1; return; }
    server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
    const BASEURL = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch();
    const baseBefore = L.snapshot(BASE);

    // One mod per case, so no case sees another's writes or caches — except where saves follow one another on purpose (runOn).
    const run = async (name, techId, opts = {}) => runOn(makeAddOn(`nvt_add_${name}`, opts), name, techId, opts);
    const runOn = async (dir, name, techId, opts = {}) => {
      const before = L.snapshot(dir);
      const r = await L.saveOnce(browser, BASEURL, dir, techId, opts);
      const after = L.snapshot(dir);
      const d = L.diffSnap(before, after);
      rec(`${name}: the save answered ok`, r.status === 200 && r.body && r.body.ok !== false, { status: r.status, body: r.body });
      rec(`${name}: the page raised no error and no dialog`, r.errors.length === 0, r.errors);
      return { dir, before, after, d, r };
    };
    // 1 ── a fighter, nothing edited ──────────────────────────────────────────────────────────────────────────────────────
    {
      const out = await run("fighter", "nvt_fighter");
      rec("fighter: the page shows the half column as -6.5", out.r.shown.techX === "-6.5", out.r.shown);
      rec("fighter: the page shows the fighter's own cost", out.r.shown.equipCost === "24", out.r.shown);
      C.onlyLater("fighter", out);
      C.holdTechFile("fighter", out, "nvt_air.txt", { nvt_fighter: { position: "x = @row2" } });
      const sent = out.r.request && out.r.request.equipments && out.r.request.equipments.nvt_plane_1;
      rec("fighter: the fighter is sent as it was loaded — air_attack, its own year and name, no stamped archetype",
        !!sent && Number(sent.airAttack) === 18 && Number(sent.year) === 1936 && sent.name === "Plane One" && sent.archetype === "nvt_plane",
        sent && { airAttack: sent.airAttack, year: sent.year, name: sent.name, archetype: sent.archetype });
    }

    // 2 ── a tech in no folder, unlocking the base game's equipment and the layer below's ───────────────────────────────────
    {
      const out = await run("folderless", "nvt_folderless");
      rec("folderless: the folder box says the tech is in no folder", out.r.shown.folder === ""
        && out.r.shown.folderOptions.some((o) => o.value === "" && /no folder/i.test(o.text)), out.r.shown);
      C.onlyLater("folderless", out);
      C.holdTechFile("folderless", out, "nvt_air.txt", { nvt_folderless: {} });
      rec("folderless: the boxes show Nova's display default for the base game's gun", out.r.shown.equipId === "nvt_game_gun_1"
        && out.r.shown.equipArchetype === "infantry_equipment", out.r.shown);
      const eqs = (out.r.request && out.r.request.equipments) || {};
      rec("folderless: that display default was not sent as an equipment of the mod's", !("nvt_game_gun_1" in eqs), Object.keys(eqs));
      rec("folderless: the layer below's gun went back as it was loaded", !!eqs.nvt_dep_gun_1 && eqs.nvt_dep_gun_1.archetype === "nvt_dep_gun"
        && Number(eqs.nvt_dep_gun_1.year) === 1918, eqs.nvt_dep_gun_1);
    }

    // 2b ── the same display default with its archetype box emptied and a cost typed: an id the base game defines is never
    //       handed Nova's starter archetype. (What the save then writes for an equipment the mod does not own is a known open
    //       issue — the other boxes still hold the display default — so this case holds only the archetype it is sent with.)
    {
      const out = await run("folderless_cleared", "nvt_folderless", { edits: [{ id: "equipArchetype", value: "" }, { id: "equipCost", value: "4" }] });
      const eq = out.r.request && out.r.request.equipments && out.r.request.equipments.nvt_game_gun_1;
      rec("folderless_cleared: the base game's gun is not given `infantry_equipment` as its archetype", !!eq && eq.archetype === "",
        eq && { archetype: eq.archetype, buildCostIc: eq.buildCostIc });
    }

    // 3 ── a tech with its own name, a referenced description, and an equipment whose cost is commented out ──────────────────
    {
      const out = await run("gunner", "nvt_gunner");
      rec("gunner: a commented-out build cost is shown as no cost, not as 36", out.r.shown.equipCost === "", out.r.shown);
      C.onlyLater("gunner", out);
    }

    // 4 ── …and one box edited: that line changes, and the commented cost stays commented ──────────────────────────────────
    {
      const out = await run("gunner_edit", "nvt_gunner", { edits: [{ id: "equipSoftAttack", value: "4" }] });
      C.oneLineChanged("gunner_edit", out, "common/units/equipment/nvt_guns.txt", "\t\tsoft_attack = 3\r", "\t\tsoft_attack = 4\r");
      const g = out.after["common/units/equipment/nvt_guns.txt"];
      const block = g ? (() => { const t = g.toString(); const r = L.blockRange(t, "nvt_gun_1"); return r ? t.slice(r.start, r.end) : ""; })() : "";
      rec("gunner_edit: nvt_gun_1 has no live build_cost_ic line (its `# build_cost_ic = 36` was switched off)",
        !/build_cost_ic/.test(L.maskPdx(block)) && block.includes("# build_cost_ic = 36"), block);
      rec("gunner_edit: no localisation was written", !Object.keys(out.after).some((rel) => rel.startsWith("localisation/") && !(out.before[rel] && out.before[rel].equals(out.after[rel]))));
    }

    // 5 ── a fighter with one box edited: the cost line changes, in place, comment kept; nothing is appended ───────────────────
    {
      const out = await run("fighter_edit", "nvt_fighter", { edits: [{ id: "equipCost", value: "25" }] });
      C.oneLineChanged("fighter_edit", out, "common/units/equipment/nvt_planes.txt", "\t\tbuild_cost_ic = 24  # the cost", "\t\tbuild_cost_ic = 25  # the cost");
      const other = [...out.d.changed, ...out.d.added].filter((rel) => !C.later(out.r.request)(rel) && rel !== "common/units/equipment/nvt_planes.txt");
      rec("fighter_edit: no other file but the tech's own was written", other.length === 0, other);
    }

    // 6 ── an equipment that IS an archetype: nothing edited, nothing stamped ────────────────────────────────────────────────
    {
      const out = await run("sam", "nvt_sam_tech");
      C.onlyLater("sam", out);
    }

    // 7 ── the same fighter with a country selected: its name is the country's weapon's, borrowed ─────────────────────────────
    {
      const out = await run("country", "nvt_fighter", { country: "NVA" });
      rec("country: the page views NVA and names the fighter after NVA's weapon", out.r.request && out.r.request.countryTag === "NVA"
        && out.r.shown.techName === "Nova Hawk", { countryTag: out.r.request && out.r.request.countryTag, name: out.r.shown.techName });
      C.onlyLater("country", out);
    }

    // 8 ── a tech and its equipment share one id, and the tech is renamed: the rename stands ──────────────────────────────────
    {
      const out = await run("shared", "nvt_shared", { edits: [{ id: "techName", value: "Shared Renamed" }] });
      const loc = out.after["localisation/english/nvt_add_l_english.yml"];
      const text = loc ? loc.toString("utf8") : "";
      rec("shared: the mod's own key now says the new name", /^ nvt_shared:0 "Shared Renamed"$/m.test(text), text);
      rec("shared: and only that line of the file changed", (() => {
        const d = L.lineDelta(out.before["localisation/english/nvt_add_l_english.yml"].toString("utf8"), text);
        return d.minus.length === 1 && d.plus.length === 1 && d.minus[0] === " nvt_shared:0 \"Shared Thing\"";
      })(), L.lineDelta(out.before["localisation/english/nvt_add_l_english.yml"].toString("utf8"), text));
      rec("shared: the shared equipment's file is byte-identical", out.before["common/units/equipment/nvt_guns.txt"].equals(out.after["common/units/equipment/nvt_guns.txt"]));
    }

    // 9 ── the tech's ID renamed and nothing else: the equipment it unlocks is still the one loaded, not rebuilt from the boxes ──
    {
      const out = await run("renamed", "nvt_gunner", { edits: [{ id: "techId", value: "nvt_gunner_two" }] });
      const sent = out.r.request && out.r.request.equipments && out.r.request.equipments.nvt_gun_1;
      rec("renamed: the gun went back as it was loaded (its own statsAll and authoredStats), not rebuilt from the boxes",
        !!sent && !!sent.authoredStats && typeof sent.authoredStats === "object" && !!sent.statsAll && Number(sent.statsAll.soft_attack) === 3,
        sent && { authoredStats: sent.authoredStats, statsAll: sent.statsAll });
      rec("renamed: the gun's file is byte-identical", !!out.before["common/units/equipment/nvt_guns.txt"]
        && out.before["common/units/equipment/nvt_guns.txt"].equals(out.after["common/units/equipment/nvt_guns.txt"] || Buffer.alloc(0)));
    }

    // 10 ── an equipment that gives one stat twice, with two values: another box edited changes that box's line, and both copies
    //       stay where the author put them (the editor shows the first, the one it reads) ──────────────────────────────────────
    {
      const out = await run("repeated_kept", "nvt_repeater", { edits: [{ id: "equipSoftAttack", value: "8" }] });
      rec("repeated_kept: the page shows the first of the two reliabilities, the one the catalogue reads", out.r.shown.equipReliability === "0.8", out.r.shown);
      C.oneLineChanged("repeated_kept", out, "common/units/equipment/nvt_guns.txt", "\t\tsoft_attack = 7\r", "\t\tsoft_attack = 8\r");
    }

    // 11 ── …and the OTHER copy's value typed into that stat's box is an edit, and it lands: it is not mistaken for the copy
    //       coming back unchanged (#an-equipment-edit-changes-only-its-own-lines) ─────────────────────────────────────────────
    {
      const out = await run("repeated_edit", "nvt_repeater", { edits: [{ id: "equipReliability", value: "0.9" }] });
      const g = out.after["common/units/equipment/nvt_guns.txt"];
      const t = g ? g.toString("utf8") : "";
      const r = L.blockRange(t, "nvt_rep_1");
      const block = r ? L.maskPdx(t.slice(r.start, r.end)) : "";
      const rel = [...block.matchAll(/(?:^|\n)[ \t]*reliability[ \t]*=[ \t]*([0-9.]+)/g)].map((m) => m[1]);
      rec("repeated_edit: the typed 0.9 lands — every reliability line of nvt_rep_1 says 0.9", rel.length >= 1 && rel.every((v) => Number(v) === 0.9), { rel, block });
      rec("repeated_edit: and its soft_attack is still 7", /(?:^|\n)[ \t]*soft_attack[ \t]*=[ \t]*7\b/.test(block), block);
      const other = [...out.d.changed, ...out.d.added].filter((rel2) => !C.later(out.r.request)(rel2) && rel2 !== "common/units/equipment/nvt_guns.txt");
      rec("repeated_edit: no other file but the tech's own was written", other.length === 0, other);
    }

    // `rel` gained exactly one line, `wantLine` (trimmed), and every other line is where it was.
    const oneLineAdded = (name, out, rel, wantLine) => {
      const b = out.before[rel], a = out.after[rel];
      if (!b || !a) { rec(`${name}: ${rel} is still there`, false); return; }
      const B = b.toString("utf8").split("\n"), A = a.toString("utf8").split("\n");
      let i = 0;
      while (i < B.length && B[i] === A[i]) i++;
      const added = A[i] === undefined ? "" : A[i].replace(/\r$/, "");
      rec(`${name}: ${rel} gained exactly one line, ${JSON.stringify(wantLine)}, and every other line is where it was`,
        A.length === B.length + 1 && added.trim() === wantLine && B.slice(i).join("\n") === A.slice(i + 1).join("\n"),
        { at: i, added, lines: [B.length, A.length], delta: L.lineDelta(b.toString("utf8"), a.toString("utf8")) });
    };
    const othersWritten = (out, rel) => [...out.d.changed, ...out.d.added, ...out.d.removed]
      .filter((f) => !C.later(out.r.request)(f) && f !== rel);

    // 12 ── two resources on one line, which the catalogue reads as none: sent back untouched, the gun is not written, so the
    //       line is not lost (#an-unedited-equipment-is-not-written) ─────────────────────────────────────────────────────────
    {
      const out = await run("oneliner", "nvt_oneliner");
      C.onlyLater("oneliner", out);
      const g = out.after["common/units/equipment/nvt_guns.txt"];
      rec("oneliner: nvt_gun_2 still has `resources = { steel = 1 tungsten = 2 }`",
        !!g && g.toString("utf8").includes("\t\tresources = { steel = 1 tungsten = 2 }\r\n"));
    }

    // 13 ── a tier duplicate_archetypes generates, shown first. Nothing edited: nothing written. Its file box changed: still
    //       nothing — no file defines it, and a block written for it would win over the tier the game generates, for good ────────
    {
      const out = await run("cas", "nvt_cas_tech");
      rec("cas: the page shows the generated tier", out.r.shown.equipId === "nvt_plane_cas_1", out.r.shown);
      C.onlyLater("cas", out);
    }
    {
      const out = await run("cas_file", "nvt_cas_tech", { edits: [{ id: "equipFile", value: "nvt_cas_planes.txt" }] });
      const sent = out.r.request && out.r.request.equipments && out.r.request.equipments.nvt_plane_cas_1;
      rec("cas_file: the page sent the generated tier with the new file", !!sent && sent.fileName === "nvt_cas_planes.txt",
        sent && { fileName: sent.fileName });
      C.onlyLater("cas_file", out);
    }

    // 14 ── …and its cost typed: that is an edit, and it is written — as a block of its own in the file that generates it ───────
    {
      const rel = "common/units/equipment/nvt_planes.txt";
      const out = await run("cas_cost", "nvt_cas_tech", { edits: [{ id: "equipCost", value: "30" }] });
      const b = out.before[rel], a = out.after[rel];
      const t = a ? a.toString("utf8") : "";
      const r = L.blockRange(t, "nvt_plane_cas_1");
      const block = r ? L.maskPdx(t.slice(r.start, r.end)) : "";
      rec("cas_cost: nvt_plane_cas_1 is written, with the typed cost", /(?:^|\n)[ \t]*build_cost_ic[ \t]*=[ \t]*30\b/.test(block), t.slice(-700));
      const d = b && a ? L.lineDelta(b.toString("utf8"), t) : null;
      rec("cas_cost: and no line already in the file changed or went", !!d && d.minus.length === 0, d);
      rec("cas_cost: no other file but the tech's own was written", othersWritten(out, rel).length === 0, othersWritten(out, rel));
    }

    // 15 ── a chassis whose soft, hard and air attack live only inside a module multiplier: a typed cost adds that one line, not
    //       three top-level stats the block never declared (#an-unedited-nested-stat-is-not-the-equipments-own) ──────────────────
    {
      const rel = "common/units/equipment/nvt_chassis.txt";
      const out = await run("tanker_edit", "nvt_tanker", { edits: [{ id: "equipCost", value: "7" }] });
      rec("tanker_edit: the page shows the chassis with no cost of its own (it inherits one)", out.r.shown.equipCost === "", out.r.shown);
      oneLineAdded("tanker_edit", out, rel, "build_cost_ic = 7");
      rec("tanker_edit: no other file but the tech's own was written", othersWritten(out, rel).length === 0, othersWritten(out, rel));
    }

    // 16 ── a name that ends with a space and a description that ends with two line breaks, both the layer below's, and a name
    //       borrowed from a weapon whose own ends with a space. The page reads its boxes trimmed, so it sends all three back
    //       without the whitespace: that is not an edit, and nothing is written (#research-save-trims-what-it-shows) ───────────
    {
      const out = await run("trim", "nvt_trim");
      const t = ((out.r.request && out.r.request.technologies) || []).find((x) => x.id === "nvt_trim");
      rec("trim: the page sent the name and description back trimmed", !!t && t.name === "Trim Tech" && t.description === "Two line breaks end this.",
        t && { name: t.name, description: t.description });
      C.onlyLater("trim", out);
    }
    {
      const out = await run("trim_borrowed", "nvt_trim_borrow");
      const t = ((out.r.request && out.r.request.technologies) || []).find((x) => x.id === "nvt_trim_borrow");
      rec("trim_borrowed: the page sent the borrowed name back trimmed", !!t && t.name === "Trim Gun", t && { name: t.name });
      C.onlyLater("trim_borrowed", out);
    }

    // 17 ── a one-line block, edited in four saves one after another. Each typed box goes onto that line, and each save keeps
    //       what the saves before it wrote. The catalogue's stat map is read line by line, so it saw only the first statement
    //       of the line: the third save took the second's reliability for a stat the block does not declare, and dropped it,
    //       and the fourth dropped the third's soft attack (#a-stat-that-shares-its-line-is-the-equipments-own) ─────────────────
    {
      const rel = "common/units/equipment/nvt_sats.txt";
      const dir = makeAddOn("nvt_add_sat_steps");
      const isSat = (l) => /^\tnvt_sat_1 = \{.*\}$/.test(l);
      let want = ["archetype = nvt_sat"];
      const steps = [["equipCost", "100", "build_cost_ic = 100"], ["equipReliability", "0.9", "reliability = 0.9"],
        ["equipSoftAttack", "5", "soft_attack = 5"], ["equipCost", "120", "build_cost_ic = 120"]];
      for (const [i, [box, value, said]] of steps.entries()) {
        const name = `sat_step${i + 1} (${box} ${value})`;
        const out = await runOn(dir, name, "nvt_sat_tech", { edits: [{ id: box, value }] });
        want = [...want.filter((s) => s.split(" ")[0] !== said.split(" ")[0]), said];
        C.oneLineChanged(name, out, rel, isSat, isSat, "the nvt_sat_1 line");
        const a = out.after[rel] ? out.after[rel].toString("utf8") : "";
        const r = L.blockRange(a, "nvt_sat_1");
        const says = r ? L.statementsOf(a.slice(r.start, r.end)) : [];
        rec(`${name}: nvt_sat_1 says ${want.join(", ")}, and nothing else`, JSON.stringify([...says].sort()) === JSON.stringify([...want].sort()),
          a.split("\n").find((l) => l.startsWith("\tnvt_sat_1 =")));
        rec(`${name}: no other file but the tech's own was written`, othersWritten(out, rel).length === 0, othersWritten(out, rel));
      }
    }

    // 18 ── two stats on one line of a block written over several: a typed cost adds its own line and keeps both. The block
    //       also switches an archetype off with `#` above its live one, which is not read (#an-archetype-that-shares-its-line-is-read
    //       reads mid-line, so only the comment mask keeps it from reading that one) ───────────────────────────────────────────
    {
      const rel = "common/units/equipment/nvt_sats.txt";
      const out = await run("twostats_cost", "nvt_two_tech", { edits: [{ id: "equipCost", value: "3" }] });
      rec("twostats_cost: the page shows the live archetype, not the one switched off", out.r.shown.equipArchetype === "nvt_sat", out.r.shown);
      oneLineAdded("twostats_cost", out, rel, "build_cost_ic = 3");
      rec("twostats_cost: no other file but the tech's own was written", othersWritten(out, rel).length === 0, othersWritten(out, rel));
    }

    // 19 ── a one-line block whose archetype is not its first statement. The catalogue read its archetype as none, so the page
    //       showed an empty box and sent "" back, and a typed cost then deleted `archetype = nvt_sat` from the line. Now the
    //       archetype is read, shown and kept, and so is every stat on the line. Nothing edited, nothing is written
    //       (#an-archetype-that-shares-its-line-is-read) ──────────────────────────────────────────────────────────────────────
    {
      const rel = "common/units/equipment/nvt_sats.txt";
      const out = await run("archline", "nvt_arch_tech");
      rec("archline: the page shows the archetype", out.r.shown.equipArchetype === "nvt_sat", out.r.shown);
      C.onlyLater("archline", out);
      const ed = await run("archline_cost", "nvt_arch_tech", { edits: [{ id: "equipCost", value: "2" }] });
      C.oneLineChanged("archline_cost", ed, rel, "\tnvt_arch_1 = { year = 1936 archetype = nvt_sat soft_attack = 4 hard_attack = 1 }",
        "\tnvt_arch_1 = { year = 1936 archetype = nvt_sat soft_attack = 4 hard_attack = 1 build_cost_ic = 2 }");
      rec("archline_cost: no other file but the tech's own was written", othersWritten(ed, rel).length === 0, othersWritten(ed, rel));
    }

    const baseAfter = L.snapshot(BASE);
    const bd = L.diffSnap(baseBefore, baseAfter);
    rec("the mod underneath was never written", !bd.changed.length && !bd.added.length && !bd.removed.length, bd);
  } catch (e) {
    rec("the run finished", false, String(e && e.stack || e)); // a FAIL, printed again at the end where the runner's tail shows it
    process.exitCode = 1;
  } finally {
    try { if (browser) await browser.close(); } catch (_) {}
    try { if (server) { server.closeAllConnections(); server.close(); } } catch (_) {}
    try { fs.rmSync(SBX, { recursive: true, force: true }); } catch (_) {}
    if (fails.length) { fails.forEach((f) => console.log("   FAILED: " + f)); process.exitCode = 1; }
    if (checks < 40) { console.log(`   only ${checks} checks ran`); process.exitCode = 1; }
    console.log(`test-a-research-save-that-changed-nothing-writes-nothing: ${checks - fails.length}/${checks} passed`);
  }
})();
