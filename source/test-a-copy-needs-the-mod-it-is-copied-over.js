// ⛔ #a-copy-needs-the-mod-it-is-copied-over (LB-1, OC-1) — A WRITE THAT WOULD COPY THE BASE GAME'S FILE INTO AN ADD-ON WHOSE BASE MOD
// NOVA CANNOT SEE IS REFUSED, AND WRITES NOTHING.
//
// The owner's unity and md_domestic_investments_v2 name Millennium Dawn by its old name, "Millennium Dawn: Modern Day Mod", and so
// resolve to no installed mod. Nova then showed the base game beneath them, and every write that needed a file the add-on did not have
// copied the BASE GAME's in: Save Details on Germany gave the add-on 1936 Germany (57,925 bytes, where Millennium Dawn's is 97,834), a
// spirit's start chip the base game's Palestine, set-owner 64 the base game's 64-Brandenburg.txt beside Millennium Dawn's 64-Bretagne.txt,
// the Terrain brush its definition.csv, and colors.txt and adjacencies.csv the same way. In game the add-on still loads over Millennium
// Dawn (the game uses dependencies only to order the load), so each copy replaces Millennium Dawn's file of that path; Nova's own map check
// called the result unloadable. The research GUI copies and Generate a world already refused such a mod; these writers never adopted it.
//
// Pinned here, on a stand-in base mod "Base World: A Modern Day Mod" and add-ons naming it wrongly ("Base World: Modern Day Mod") or
// naming a mod that is not installed at all:
//   · every writer that copies from below refuses, names the missing mod (with Mod Health's "did you mean"), says what to do, and leaves
//     the whole mods folder byte-identical, with no empty folder, no backup, and no archive of a removal that never happened;
//   · a map request refused part-way puts back what it had written (create-state with provinces: the new state file goes again);
//   · Auto-fix, which judges a mod by the layers below it, refuses such a mod before it reads anything;
//   · a spirit's Save saves the spirit but not the officer-corps glow it adds to a copy of the base game's screen, and says why;
//   · Country Setup's Create Country, whose colour write comes after the country is made, says over that refusal that the country was
//     created and only its colour was not, with the refusal's reason but not its "try again" or "Nothing was written", which are untrue
//     there (#a-refused-colour-is-not-a-failed-create: the page's own note, run on the server's own refusal);
//   · the focus page's "Use your own copy" (/api/focus/copy-into-mod), which copies a tree file from below into the mod
//     at its own path, refuses the same way;
//   · so does the new-storyline wizard (/api/mod/create-template), whose capital's state file is copied into a mod that does not
//     exist yet: it is judged by the base mod names the form gives;
//   · a Map Save refused there and sent again under the SAME id (public/map.js keeps a stopped Save's id) once the name is corrected
//     is asked again, not answered from the Save's memo; so is one stopped by any other answer that is not ok; and a Save id is
//     answered for the mod it was asked about only;
//   · THE CONTROLS: an add-on naming its base mod rightly still copies the BASE MOD's file, a mod with no base mod still copies the base
//     game's, a misnamed add-on still edits a file it already has, and a write that copies nothing (a new state of its own) still runs.
//
// ⛔ Every write lands in this test's own mkdtemp sandbox: the game, the mods folder and every app-data folder are in it. No fixed port.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600)));
  if (!ok) fails.push(label);
};

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-copy-needs-base-"));
const DIRS = { game: "game", mods: "mods", home: "home", app: "appdata", user: "hoi4-user", docs: "Documents", ws: "workshop" };
for (const k of Object.keys(DIRS)) { DIRS[k] = path.join(ROOT, DIRS[k]); fs.mkdirSync(DIRS[k], { recursive: true }); }
Object.assign(process.env, {
  HOI4_ROOT: DIRS.game, HOI4_MODS_ROOT: DIRS.mods, NOVA_HOME_DIR: DIRS.home, APPDATA: DIRS.app, NOVA_APP_DATA_DIR: DIRS.app,
  XDG_CONFIG_HOME: DIRS.app, HOI4_USER_DIR: DIRS.user, NOVA_DOCUMENTS_DIR: DIRS.docs, HOI4_WORKSHOP_ROOT: DIRS.ws,
});
delete process.env.NOVA_WORLD_JOB;
const SW = require("./testlib-split-world.js");
const G = SW.makeGame(DIRS.game, SW.makeShapes({}), {});
const write = (root, rel, body) => { const p = path.join(root, ...rel.split("/")); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body); return p; };
const fwd = (p) => p.replace(/\\/g, "/");
// what the game ships beyond the split world: a colours file and one aircraft, for the colour and air-wing writers
write(DIRS.game, "common/countries/colors.txt", "AAA = {\n\tcolor = rgb { 200 30 30 }\n\tcolor_ui = rgb { 255 60 60 }\n}\nBBB = {\n\tcolor = rgb { 30 30 200 }\n\tcolor_ui = rgb { 60 60 255 }\n}\n");
write(DIRS.game, "common/units/equipment/planes.txt", "equipments = {\n\tprobe_fighter_equipment_0 = {\n\t\tyear = 1933\n\t\ttype = fighter\n\t}\n}\n");
// …its officer-corps screen, whose air_force_academy_spirit entry has no glow (vanilla's has none), and its continuous-focus palette: the
// two files a spirit's Save and the continuous-focus panel copy in from below to change
write(DIRS.game, "interface/countryofficercorpview.gui", "guiTypes = {\n\tcontainerWindowType = {\n\t\tname = \"air_force_academy_spirit_entry\"\n\t\tbuttonType = {\n\t\t\tname = \"button\"\n\t\t\tposition = { x = 0 y = 0 }\n\t\t}\n\t}\n}\n");
write(DIRS.game, "common/continuous_focus/generic.txt", "continuous_focus_palette = {\n\tid = generic_focus\n\tdefault = yes\n\tposition = { x = 50 y = 1000 }\n\tfocus = {\n\t\tid = game_continuous_focus\n\t\ticon = GFX_goal_generic_production\n\t\tdaily_cost = 1\n\t}\n}\n");
// …and a focus tree file, which the focus page's "Use your own copy" copies in at its own path (the base mod ships one of that name too)
const FOCUS_REL = "common/national_focus/probe_tree.txt";
const focusTree = (marker, id) => `# ${marker}\nfocus_tree = {\n\tid = ${id}\n\tcountry = {\n\t\tfactor = 0\n\t}\n\tfocus = {\n\t\tid = ${id}_first\n\t\tx = 0\n\t\ty = 0\n\t\tcost = 10\n\t}\n}\n`;
write(DIRS.game, FOCUS_REL, focusTree("the base game's tree", "probe_game_tree"));

const mod = (folder, name, deps, files) => {
  const dir = path.join(DIRS.mods, folder);
  const depBlock = deps && deps.length ? `dependencies={\n${deps.map((d) => `\t"${d}"\n`).join("")}}\n` : "";
  write(dir, "descriptor.mod", `version="1"\nname="${name}"\n${depBlock}supported_version="1.*"\n`);
  write(DIRS.mods, folder + ".mod", `version="1"\nname="${name}"\n${depBlock}supported_version="1.*"\npath="${fwd(dir)}"\n`);
  for (const [rel, body] of Object.entries(files || {})) write(dir, rel, body);
  return dir;
};
const AAA_HIST = "history/countries/AAA - Land of AAA.txt";
const STATE1 = (fs.readdirSync(path.join(DIRS.game, "history", "states")).find((f) => /^1-/.test(f)));
const gameState1 = fs.readFileSync(path.join(DIRS.game, "history", "states", STATE1), "utf8");
// the base mod, installed under its full name, with its own Land of AAA, state 1 and colours (each told apart from the game's by a marker)
const BASE_NAME = "Base World: A Modern Day Mod";
mod("base_world", BASE_NAME, [], {
  // an aircraft archetype of the base mod's, whose roles an add-on edits (#archetype-missions-add-on-cannot-edit)
  "common/units/equipment/base_planes.txt": "equipments = {\n\tbase_fighter_airframe = {\n\t\tis_archetype = yes\n\t\ttype = fighter\n\t\tinterface_category = interface_category_air\n\t\tallow_mission_type = {\n\t\t\tair_superiority\n\t\t}\n\t}\n}\n",
  [AAA_HIST]: "# the base mod's own AAA\ncapital = 1\noob = \"AAA_1936\"\nset_stability = 0.5\n",
  [`history/states/${STATE1}`]: gameState1.replace(/manpower = \d+/, "manpower = 4242"),
  "common/countries/colors.txt": "# the base mod's own colours\nAAA = {\n\tcolor = rgb { 9 9 9 }\n}\nBBB = {\n\tcolor = rgb { 8 8 8 }\n}\n",
  [FOCUS_REL]: focusTree("the base mod's own tree", "probe_base_tree"),
});
const SPIRIT = { "common/ideas/probe_ideas.txt": "ideas = {\n\tcountry = {\n\t\tprobe_start_spirit = {\n\t\t\tmodifier = { stability_factor = 0.01 }\n\t\t}\n\t}\n}\n" };
const ORPHAN = mod("orphan_addon", "Orphan Addon", ["Base World: Modern Day Mod"], SPIRIT);        // the old name: Mod Health's "did you mean"
const UNINST = mod("uninst_addon", "Uninstalled Base Addon", ["Base World: Damaged Continuum"], SPIRIT);   // nothing near it installed
const OWNS = mod("owns_addon", "Owns Addon", ["Base World: Modern Day Mod"], { [AAA_HIST]: "# the add-on's own AAA\ncapital = 1\noob = \"AAA_1936\"\n" });
// a misnamed add-on with a strategic-region file of the base game's name holding a region of its own: a block of the base game's
// edited there is APPENDED into the add-on's file (map-data editBlockInDir), a copy from below the path test cannot see
const REGIONS = mod("regions_addon", "Regions Addon", ["Base World: Modern Day Mod"], {
  "map/strategicregions/4-REGION.txt": "strategic_region = {\n\tid = 99\n\tname = \"REGION_99\"\n\tprovinces = { }\n\tweather = {}\n}\n" });
// a misnamed add-on still holding the tag file an older Nova wrote: ✨ New country moves its tags into today's file and DELETES it (a raw
// unlink, which safeModWrite never sees) before it copies the capital's state in — refused there, the deleted file must come back
const LEGACY = mod("legacy_addon", "Legacy Addon", ["Base World: Modern Day Mod"], {
  "common/country_tags/zz_nova_countries.txt": "ZZL = \"countries/Legacyland.txt\"\n" });
const RIGHT = mod("right_addon", "Right Addon", [BASE_NAME], SPIRIT);                              // control: the base mod by its name
const SOLO = mod("solo_mod", "Solo Mod", [], SPIRIT);                                               // control: no base mod at all
// a misnamed add-on whose name the modder corrects between two sends of one Map Save
const MEMO = mod("memo_addon", "Memo Addon", ["Base World: Modern Day Mod"], {});
// …and one whose Save stops at an answer that is no refusal, the name corrected before the rest of that Save is sent
const MEMO_STOPPED = mod("memo_stopped_addon", "Memo Stopped Addon", ["Base World: Modern Day Mod"], {});
// an installed mod built on a mod that is not, shipping its own state 1 (and no other): a storyline typed as built on it takes ITS
// state 1, which is no copy of the base game's, and is refused one the base game would give
const MID_NAME = "Mid Mod";
mod("mid_mod", MID_NAME, ["Base World: Damaged Continuum"], { [`history/states/${STATE1}`]: gameState1.replace(/manpower = \d+/, "manpower = 5151") });

const { createApp } = require("./server.js");
const mapData = require("./map-data.js");
const { stripJsComments, maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");
// ⛔ #a-refused-colour-is-not-a-failed-create — Country Setup's note once Create Country has made the country, lifted out of the page
// (public/country-setup.js createdCountryNote, a pure function) so the server's own refusal is run through it; null when it is gone
const createdNote = (() => {
  const raw = fs.readFileSync(path.join(__dirname, "public", "country-setup.js"), "utf8").replace(/\r\n/g, "\n");
  const lit = maskJsLiterals(raw);
  const at = lit.indexOf("function createdCountryNote(");
  const span = at >= 0 ? jsBodyAt(lit, at) : null;
  return span ? new Function(raw.slice(at, span[1] + 1) + "\nreturn createdCountryNote;")() : null;
})();

function hashTree(d) {
  const out = {};
  const walk = (x) => {
    let ents = [];
    try { ents = fs.readdirSync(x, { withFileTypes: true }); } catch (_) { return; }
    for (const e of ents) {
      const p = path.join(x, e.name), rel = path.relative(d, p).split(path.sep).join("/");
      if (e.isDirectory()) { out[rel + "/"] = "dir"; walk(p); } else out[rel] = crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex");
    }
  };
  walk(d);
  return out;
}
const changedBetween = (a, b) => Object.keys(b).filter((k) => a[k] !== b[k]).concat(Object.keys(a).filter((k) => !(k in b)));
const backupsDir = path.join(DIRS.app, "NovaModdingSuite", "backups");
const backupCount = () => { try { return fs.readdirSync(backupsDir).length; } catch (_) { return 0; } };
const has = (root, rel) => fs.existsSync(path.join(root, ...rel.split("/")));
const read = (root, rel) => { try { return fs.readFileSync(path.join(root, ...rel.split("/")), "utf8"); } catch (_) { return ""; } };

(async () => {
  const server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
  const base = `http://127.0.0.1:${server.address().port}`;
  let runN = 0;
  const call = (method, ep, body, headers) => fetch(base + ep, { method, headers: Object.assign({ "Content-Type": "application/json" }, headers || {}), ...(body ? { body: JSON.stringify(body) } : {}) })
    .then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  const post = (ep, body) => call("POST", ep, body);
  // a map write as flushMapSaves sends it: the body plus modPath, under the Save's run id
  const mapSave = (ep, body) => call("POST", ep, body, { "X-Nova-Map-Save": `copyguard${Date.now().toString(36)}${++runN}` });
  // Country Setup's Save Details body (country-setup.js), with Stability raised
  const details = (tag, modPath) => post("/api/history/save-country-details", { tag, modPath, details: { researchSlots: 4, stability: 0.73, warSupport: 0.3, convoys: 200,
    politics: { rulingParty: "fascism", electionsAllowed: "no", lastElection: "1933.3.5", electionFrequency: 48 }, popularities: { democratic: 35, communism: 10, fascism: 40, neutrality: 15 } } });
  // the ideas page's Save of a new spirit (ideas.js), in the category whose officer-corps entry has no glow
  const spirit = (modPath) => post("/api/ideas/upsert-definition", { modPath, ideaId: "probe_academy_spirit", targetRelativeFile: "custom_ideas.txt",
    targetLocalizationPath: "localisation/english/custom_ideas_l_english.yml", name: "Probe Academy", desc: "", picture: "", selectedEffects: [],
    formSections: ["allowed", "equipment_bonus", "visible", "on_add", "modifier", "available"], mode: "create", category: "air_force_academy_spirit",
    traits: "", cost: "", removalCost: "", ledger: "" });
  // the continuous-focus panel's Add (app.js cfApiSave), naming the palette file it loaded — or none
  const cfAdd = (modPath, file) => post("/api/continuous-focus/save", { modPath, file, paletteId: "generic_focus", op: "upsert-focus",
    focusId: "probe_continuous_focus", fields: { icon: "GFX_goal_generic_production", dailyCost: 1, modifier: "", available: "" } });
  const aaaState = G.states.find((s) => s.owner === "AAA" && s.id === 1) || G.states.find((s) => s.owner === "AAA");
  const otherState = G.states.find((s) => s.id !== aaaState.id);   // a state only the base game ships a file of
  // the new-storyline wizard's Create (app.js: POST /api/mod/create-template), an add-on when it names base mods
  const storyline = (modName, dependencies, capitalStateId) => post("/api/mod/create-template", { modName, countryName: "Probeland", countryTag: "ZZT",
    capitalStateId: capitalStateId || aaaState.id, color: "120 10 50", dependencies });
  try {
    console.log("THE SOURCE: one helper, every copy site through it");
    // (each file's own line endings, measured, never assumed: a checkout makes them CRLF)
    const src = (f) => stripJsComments(fs.readFileSync(path.join(__dirname, f), "utf8")).replace(/\r\n/g, "\n");
    const SERVER = src("server.js"), SAFE = src("safe-write.js"), MAPD = src("map-data.js");
    rec("safeModWrite asks the copy guard before it writes", /function safeModWrite\([^)]*\)\s*\{\s*assertNotStrayWrite\(absPath\);\s*cfg\.assertWritable\(absPath\);\s*_guardCopyIn\(absPath\);/.test(SAFE));
    const seed = /function seedEquipmentFileFromBase\(activeRoot, safeFile, subdir\) \{([\s\S]*?)\n  \}\n/.exec(SERVER);
    const seedBody = seed ? seed[1] : "";
    rec("the equipment seed refuses a copy from the base game before it reads one", seedBody.indexOf("refuseCopyFromBelow(") !== -1
      && seedBody.indexOf("refuseCopyFromBelow(") < seedBody.indexOf("fs.readFileSync(found"), seedBody.slice(0, 300));
    // derived: a seed loop of its own anywhere else is a copy site that never adopted the refusal (writeEquipmentToFile had one)
    const handSeeds = (SERVER.match(/\[\.\.\.\(resolveModDependencyRoots\(activeRoot\) \|\| \[\]\), resolveHoi4GameRoot\(\)\]/g) || []).length;
    rec("…and no writer seeds from below by a loop of its own", handSeeds === 1, `${handSeeds} seed-root lists`);
    const del = /function deleteCountry\(([\s\S]*?)\n\}\n/.exec(MAPD);
    const delBody = del ? del[1] : "";
    rec("Remove country asks the guard BEFORE it writes its archive", delBody.indexOf("copyInGuardWouldRefuse(") !== -1
      && delBody.indexOf("copyInGuardWouldRefuse(") < delBody.indexOf("fs.writeFileSync(path.join(snapDir"));
    // Country Setup's Create Country mirrors the colour with a second request whose answer it never read: a refusal there was silent
    const CS = src("public/country-setup.js");
    const mirror = /fetch\("\/api\/map\/set-country-color"[\s\S]{0,400}?\n/.exec(CS);
    // (⛔ #a-refused-colour-is-not-a-failed-create — …through its note, under a title of its own: the country was made)
    rec("Country Setup reads the colour write's answer and says a refusal", !!mirror && /\.then\(\(x\) => x\.json\(\)\)/.test(mirror[0]) && /refused === "missing-base-mod"/.test(mirror[0])
      && /nbAlert\(createdCountryNote\(name, tag, data\.capitalWarning, colorRefused\), "Country created"\);/.test(CS), mirror && mirror[0].slice(0, 300));
    rec("…and its note was lifted out of the page (or the checks of it below prove nothing)", typeof createdNote === "function");

    console.log("\nTHE CONTROLS FIRST: a base mod Nova sees, or none at all, copies as it always did");
    {
      const r = await details("AAA", RIGHT);
      rec("CONTROL: the base mod named rightly -> Save Details copies the BASE MOD's AAA", r.status === 200 && /the base mod's own AAA/.test(read(RIGHT, AAA_HIST)) && /set_stability = 0\.73/.test(read(RIGHT, AAA_HIST)), { status: r.status, body: r.body, file: read(RIGHT, AAA_HIST).slice(0, 80) });
      const s = await mapSave("/api/map/set-owner", { stateId: aaaState.id, owner: "BBB", modPath: RIGHT });
      rec("CONTROL: …and set-owner copies the base mod's state file", s.status === 200 && s.body.location === "dependency-override" && /manpower = 4242/.test(read(RIGHT, `history/states/${STATE1}`)), s.body);
      const r2 = await details("AAA", SOLO);
      rec("CONTROL: no base mod -> Save Details copies the base game's AAA, as before", r2.status === 200 && !/base mod's own/.test(read(SOLO, AAA_HIST)) && /set_stability = 0\.73/.test(read(SOLO, AAA_HIST)), { status: r2.status, body: r2.body });
      const s2 = await mapSave("/api/map/set-owner", { stateId: aaaState.id, owner: "BBB", modPath: SOLO });
      rec("CONTROL: …and set-owner copies the base game's state file", s2.status === 200 && s2.body.location === "vanilla-override", s2.body);
      // the whole-map clicks on a mod whose base mod Nova sees answer as they always did — whatever that is, never this refusal
      const rrOk = await post("/api/map/rebuild-regions", { modPath: RIGHT, dryRun: true });
      const dmOk = await mapSave("/api/map/blank-to-sea", { modPath: RIGHT });
      rec("CONTROL: Redraw regions' plan and Delete map are not refused for a base mod on the add-on that names it rightly",
        rrOk.body && rrOk.body.refused !== "missing-base-mod" && dmOk.body && dmOk.body.refused !== "missing-base-mod", [rrOk.status, rrOk.body && rrOk.body.error, dmOk.status, dmOk.body && dmOk.body.error]);
      const c2 = await mapSave("/api/map/set-country-color", { tag: "AAA", rgb: [10, 20, 30], modPath: SOLO });
      rec("CONTROL: …and a colour copies the base game's colors.txt", c2.status === 200 && has(SOLO, "common/countries/colors.txt"), c2.body);
      // ⭐ the seed's other half: an aircraft of the base mod's, its roles edited from an add-on that has no equipment folder yet. The seed
      // read the base mod's file, and the write answered "ENOENT: no such file or directory" (the folder was never made)
      const am = await post("/api/equipment/archetype-missions", { modPath: RIGHT, id: "base_fighter_airframe", missions: ["cas"] });
      rec("⭐ an add-on with no equipment folder edits a base mod aircraft's roles", am.body && am.body.ok === true
        && /\bcas\b/.test(read(RIGHT, "common/units/equipment/base_planes.txt")) && /is_archetype = yes/.test(read(RIGHT, "common/units/equipment/base_planes.txt")), am.body);
      const sg = await spirit(SOLO);
      rec("CONTROL: a spirit whose officer-corps entry has no glow still copies the base game's screen in, glow added", sg.body && sg.body.ok === true
        && typeof sg.body.guiRepair === "string" && /air_force_academy_spirit_glow/.test(read(SOLO, "interface/countryofficercorpview.gui")), sg.body);
      const sr = await spirit(RIGHT);
      rec("CONTROL: …and so does one on the add-on that names its base mod rightly (which has no screen of its own)", sr.body && sr.body.ok === true
        && /air_force_academy_spirit_glow/.test(read(RIGHT, "interface/countryofficercorpview.gui")), sr.body);
      const cf = await cfAdd(SOLO, "generic.txt");
      rec("CONTROL: …and a continuous focus copies the base game's palette in, the new focus added", cf.body && cf.body.ok === true
        && /game_continuous_focus/.test(read(SOLO, "common/continuous_focus/generic.txt")) && /probe_continuous_focus/.test(read(SOLO, "common/continuous_focus/generic.txt")), cf.body);
      // the focus page's "Use your own copy in your mod" (app.js copyLoadedTreeIntoMod: { modPath, relPath })
      const ci = await post("/api/focus/copy-into-mod", { modPath: RIGHT, relPath: FOCUS_REL });
      rec("CONTROL: \"Use your own copy\" on the add-on that names its base mod rightly copies the BASE MOD's tree", ci.status === 200 && ci.body.ok === true
        && /the base mod's own tree/.test(read(RIGHT, FOCUS_REL)), ci.body);
      const ci2 = await post("/api/focus/copy-into-mod", { modPath: SOLO, relPath: FOCUS_REL });
      rec("CONTROL: …and on a mod with no base mod the base game's, as before", ci2.status === 200 && ci2.body.ok === true && /the base game's tree/.test(read(SOLO, FOCUS_REL)), ci2.body);
      // the new-storyline wizard copies its capital's state file into the mod it makes, from the layer below that has one
      const tr = await storyline("Probe Storyline Right", [BASE_NAME]);
      const trState = read(String((tr.body && tr.body.modRoot) || "?"), `history/states/${STATE1}`);
      rec("CONTROL: a storyline typed as built on the base mod by its name takes the BASE MOD's state file", tr.status === 200 && tr.body.ok === true
        && /manpower = 4242/.test(trState), { body: tr.body, state: trState.slice(0, 80) });
      const ts = await storyline("Probe Storyline Solo", []);
      const tsState = read(String((ts.body && ts.body.modRoot) || "?"), `history/states/${STATE1}`);
      rec("CONTROL: …and a standalone storyline the base game's, as before", ts.status === 200 && ts.body.ok === true && /\bowner = ZZT\b/.test(tsState)
        && !/manpower = (4242|5151)/.test(tsState), { body: ts.body, state: tsState.slice(0, 80) });
      const tmid = await storyline("Probe Storyline Mid", [MID_NAME]);
      const tmidState = read(String((tmid.body && tmid.body.modRoot) || "?"), `history/states/${STATE1}`);
      rec("CONTROL: …and one typed as built on a mod whose own base is missing takes THAT mod's state file, which is no copy of the base game's",
        tmid.status === 200 && tmid.body.ok === true && /manpower = 5151/.test(tmidState), { body: tmid.body, state: tmidState.slice(0, 80) });
    }

    console.log("\n⭐⭐⭐ an add-on whose base mod Nova cannot see: every copy from below is refused, and nothing is written");
    const before = hashTree(DIRS.mods), backupsBefore = backupCount();
    let backupsBeforeNewCountry = -1;
    const refusedOk = (r, rel) => (r.status === 400 || (r.body && r.body.ok === false)) && /Base World: Modern Day Mod/.test(String(r.body.error || ""))
      && /did you mean "Base World: A Modern Day Mod"\?/.test(String(r.body.error || "")) && /Nothing was written\.$/.test(String(r.body.error || ""))
      && (!rel || String(r.body.error || "").includes(rel));
    {
      const r = await details("AAA", ORPHAN);
      rec("⭐⭐ Save Details is refused, naming the mod, the name it probably meant, and the file", refusedOk(r, AAA_HIST), r);
      rec("…and says what to do", /Correct the name in descriptor\.mod's dependencies, or install that mod, and try again\./.test(String(r.body.error || "")), r.body.error);
      const u = await details("AAA", UNINST);
      rec("⭐ a base mod that is not installed at all: refused, without a guess", u.status === 400 && /"Base World: Damaged Continuum", which is not installed \(or not under that name\)/.test(String(u.body.error || ""))
        && !/did you mean/.test(String(u.body.error || "")) && /Install it, or correct the name in descriptor\.mod's dependencies/.test(String(u.body.error || "")), u.body);
      const st = await post("/api/history/set-startup", { tag: "AAA", itemId: "probe_start_spirit", itemType: "spirit", active: true, modPath: ORPHAN });
      rec("⭐⭐ a spirit's start chip is refused", refusedOk(st, AAA_HIST), st);
      const so = await mapSave("/api/map/set-owner", { stateId: aaaState.id, owner: "BBB", modPath: ORPHAN });
      rec("⭐⭐⭐ set-owner (a Map Save) is refused", so.status === 400 && so.body.refused === "missing-base-mod" && refusedOk(so, `history/states/${STATE1}`), so.body);
      const co = await mapSave("/api/map/set-country-color", { tag: "AAA", rgb: [10, 20, 30], modPath: ORPHAN });
      rec("⭐⭐ a country colour is refused", co.status === 400 && refusedOk(co, "common/countries/colors.txt"), co.body);
      // ⛔ #a-refused-colour-is-not-a-failed-create — Country Setup's Create Country sends this colour write AFTER the country is made:
      // its note over this very refusal said "…and try again. Nothing was written.", under "Something went wrong"
      {
        const refusal = String(co.body.error || "");
        const note = typeof createdNote === "function" ? String(createdNote("Probeland", "ZZQ", "", refusal)) : "";
        rec("⭐⭐ Create Country's note over a refused colour says the country was created and only its colour was not written",
          note.startsWith("Country Probeland (ZZQ) created successfully!\n\n⚠ The country was created; only its map colour was not written. This mod is built on"), note);
        rec("⭐⭐ …keeps the refusal's reason and what to do", /did you mean "Base World: A Modern Day Mod"\?/.test(note)
          && note.includes("Writing its colour would copy the base game's common/countries/colors.txt into your mod")
          && note.includes("Correct the name in descriptor.mod's dependencies, or install that mod."), note);
        rec("⭐⭐⭐ …and says neither \"Nothing was written\" nor \"try again\": the country WAS written, and made again it is a duplicate",
          /Nothing was written/.test(refusal) && /try again/.test(refusal) && !/Nothing was written/i.test(note) && !/try again/i.test(note), note);
        rec("…and ends saying where to set the colour once that is done", note.endsWith(" Once that is done, set its colour with the Map's 🎨 Colour picker."), note);
        rec("CONTROL: with no refusal the note is the line it always was, a capital warning kept", typeof createdNote === "function"
          && createdNote("Probeland", "ZZQ", "", "") === "Country Probeland (ZZQ) created successfully!"
          && createdNote("Probeland", "ZZQ", "State 1 was owned by AAA.", "") === "Country Probeland (ZZQ) created successfully!\n\n⚠ State 1 was owned by AAA.");
      }
      // two writes, the first of them the mod's own new state file: the refusal of the second takes the first away again
      const cs = await mapSave("/api/map/create-state", { name: "Probe", owner: "AAA", provinces: [aaaState.provinces[aaaState.provinces.length - 1]], modPath: ORPHAN });
      rec("⭐⭐⭐ a new state taking a province from a base-game state is refused, and what it wrote first is gone again", cs.status === 400 && cs.body.refused === "missing-base-mod", cs.body);
      const inRegion3 = G.states.find((s) => s.region === 3);
      const mr = await mapSave("/api/map/move-province-region", { provinceId: inRegion3 && inRegion3.provinces[0], toRegionId: 4, modPath: REGIONS });
      rec("⭐⭐ a region block of the base game's, appended into the add-on's file of that name, is refused", !!inRegion3 && mr.status === 400 && refusedOk(mr, "map/strategicregions/4-REGION.txt"), mr.body);
      const dc = await post("/api/map/delete-country", { tag: "AAA", reassignTo: "", modPath: ORPHAN });
      rec("⭐⭐ Remove country is refused", dc.status === 400 && refusedOk(dc), dc.body);
      rec("⭐⭐ …and keeps no archive of a removal that never happened", !fs.existsSync(path.join(mapData.removedCountriesDir(ORPHAN), "AAA.json")));
      const af = await post("/api/map/auto-fix", { modPath: ORPHAN });
      rec("⭐⭐ Auto-fix, which judges the mod by the layers below it, is refused", af.status === 400 && af.body.refused === "missing-base-mod" && /Auto-fix would check your mod against the base game's map instead/.test(String(af.body.error || "")), af.body);
      const army = await call("GET", `/api/army?modPath=${encodeURIComponent(ORPHAN)}&tag=AAA`);
      const tpls = ((army.body && army.body.templates) || []).map((t) => Object.assign({}, t, { _origName: t.name }));
      tpls.push({ name: "Probe Division", _origName: "", regiments: [{ unit: "infantry", x: 0, y: 0 }, { unit: "infantry", x: 0, y: 1 }], support: [], _dirty: true });
      const as = await post("/api/army/save", { modPath: ORPHAN, tag: "AAA", file: (army.body && army.body.file) || "AAA_1936.txt", templates: tpls, divisions: (army.body && army.body.divisions) || [], baseFingerprint: (army.body && army.body.fingerprint) || "" });
      rec("⭐⭐ an army save copying the base game's order of battle is refused", army.body && army.body.ok === true && as.status === 400 && refusedOk(as, "history/units/AAA_1936.txt"), { get: army.body && army.body.file, save: as });
      const air = await post("/api/army/naval-air", { modPath: ORPHAN, tag: "AAA", domain: "air", airWings: [{ state: aaaState.id, groups: [{ equipment: "probe_fighter_equipment_0", amount: 10, owner: "AAA" }] }] });
      rec("⭐⭐ an air force save is refused before it writes its order of battle", air.body && air.body.ok === false && refusedOk(air, AAA_HIST), air.body);
      const cc = await post("/api/countries/create", { modPath: ORPHAN, tag: "ZZQ", name: "Probeland", color: "10 20 30", graphicalCulture: "western_european_gfx", capitalStateId: aaaState.id });
      rec("⭐⭐ Create Country on a base-game capital is refused", cc.status === 400 && refusedOk(cc, `history/states/${STATE1}`), cc.body);
      const sb = await post("/api/technologies/save-batch", { technologies: [], equipments: [], customTabs: [{ id: "probe_tab", name: "Probe" }], modPath: ORPHAN, countryTag: "AAA", countryTechIds: [], deletions: [], newTechIds: [] });
      rec("⭐⭐ a research save that sets a country's starting technologies is refused before its first write", sb.status === 400 && refusedOk(sb, AAA_HIST), sb.body);
      // the focus page's "Use your own copy" of a tree from below: the add-on's layer below is the base game, whose tree would take the
      // place of the base mod's file of that name in game
      const cim = await post("/api/focus/copy-into-mod", { modPath: ORPHAN, relPath: FOCUS_REL });
      rec("⭐⭐ \"Use your own copy\" of a base-game focus tree is refused", cim.status === 400 && refusedOk(cim, FOCUS_REL), cim.body);
      // the new-storyline wizard typed with the base mod's old name: nothing of the new mod is written, not even its folder
      const tm = await storyline("Probe Storyline Misnamed", ["Base World: Modern Day Mod"]);
      rec("⭐⭐ a storyline typed as built on the base mod by a name no installed mod has is refused, before its folder is made", tm.status === 400
        && refusedOk(tm, `history/states/${STATE1}`) && !fs.existsSync(path.join(DIRS.mods, "probe_storyline_misnamed")) && !fs.existsSync(path.join(DIRS.mods, "probe_storyline_misnamed.mod")), tm.body);
      rec("…and says to correct the name where it was typed: its descriptor.mod does not exist yet", /Correct the name you typed for the base mod, or install that mod, and try again\./.test(String(tm.body.error || "")), tm.body.error);
      const tdeep = await storyline("Probe Storyline Deep", [MID_NAME], otherState && otherState.id);
      rec("⭐ …and so is one typed as built on a mod whose own base is missing, for a capital only the base game ships, naming both", !!otherState && tdeep.status === 400
        && /This mod is built on "Mid Mod", and "Mid Mod" is built on "Base World: Damaged Continuum", which is not installed/.test(String(tdeep.body.error || ""))
        && /Nothing was written\.$/.test(String(tdeep.body.error || "")), tdeep.body);
      // ⭐ a raw deletion before the refused copy: the map page's ✨ New country body (public/map.js), on the add-on holding an older Nova's
      // tag file. Its tags move into today's file and the old one is deleted, then the capital's state is copied in: refused, and the
      // deleted file is put back (copyInGuardBeforeRemoving) — before, it stayed deleted under an answer saying nothing was written.
      // (It writes today's tag file twice before the refusal, and the second write's backup of the first stays: Nova never deletes one.)
      backupsBeforeNewCountry = backupCount();
      const nc = await post("/api/map/create-country", { modPath: LEGACY, tag: "ZZP", name: "Probeland", rgb: [1, 2, 3], stateIds: [aaaState.id], capitalStateId: aaaState.id });
      rec("⭐⭐⭐ ✨ New country on a base-game state is refused, and the tag file it had deleted first is back", nc.status === 400 && nc.body.refused === "missing-base-mod"
        && /"ZZL"|ZZL =/.test(read(LEGACY, "common/country_tags/zz_nova_countries.txt")), { body: nc.body, legacy: read(LEGACY, "common/country_tags/zz_nova_countries.txt") });
      // the whole-map clicks work the mod over against the map beneath it (the base game's here) and keep records outside the mod as they
      // go, which a put-back cannot reach: refused up front, as Auto-fix and 🌍 Generate a world are — the bodies public/map.js sends
      const tool = (r, words) => r.status === 400 && r.body.refused === "missing-base-mod" && words.test(String(r.body.error || "")) && /did you mean "Base World: A Modern Day Mod"\?/.test(String(r.body.error || ""));
      const dm = await mapSave("/api/map/blank-to-sea", { modPath: ORPHAN });
      rec("⭐⭐ Delete map is refused up front", tool(dm, /Delete map would blank the base game's map instead/), dm.body);
      const gl = await post("/api/map/generate-land", { modPath: ORPHAN, count: 4, seed: 1, ownerMode: "none", owner: "", replacesExistingWorld: true });
      rec("⭐⭐ Generate land is refused up front", tool(gl, /Generate land would build on the base game's map instead/), gl.body);
      const rr = await post("/api/map/rebuild-regions", { modPath: ORPHAN, dryRun: true });
      rec("⭐⭐ Redraw regions is refused up front, its plan included", tool(rr, /Redraw regions would draw the regions over the base game's map instead/), rr.body);
      // two changes in one Save: the second is answered from the Save's own memo, and refused all the same
      const sameSave = { "X-Nova-Map-Save": `copyguardsame${Date.now().toString(36)}` };
      const s1 = await call("POST", "/api/map/set-owner", { stateId: aaaState.id, owner: "BBB", modPath: ORPHAN }, sameSave);
      const s2 = await call("POST", "/api/map/set-country-color", { tag: "AAA", rgb: [10, 20, 30], modPath: ORPHAN }, sameSave);
      rec("⭐ two changes of one Save are both refused", s1.status === 400 && s2.status === 400 && s2.body.refused === "missing-base-mod", [s1.body, s2.body]);
      const cfn = await cfAdd(ORPHAN, "generic.txt");
      rec("⭐⭐ a continuous focus copying the base game's palette in is refused", cfn.status === 400 && refusedOk(cfn, "common/continuous_focus/generic.txt"), cfn.body);
      const cf0 = await cfAdd(ORPHAN, "");
      rec("⭐ …and so is the same copy when the panel names no file", cf0.status === 400 && refusedOk(cf0, "common/continuous_focus/generic.txt"), cf0.body);
    }
    const after = hashTree(DIRS.mods);
    const changed = changedBetween(before, after);
    rec("⭐⭐⭐ NOTHING in the mods folder changed — no file, no folder", changed.length === 0, changed);
    rec("⭐⭐ …and not one backup was taken by the refusals before ✨ New country", backupsBeforeNewCountry === backupsBefore, `${backupsBefore} -> ${backupsBeforeNewCountry}`);

    console.log("\nA WRITE THAT COPIES NOTHING still runs on that add-on");
    {
      const own = await details("AAA", OWNS);
      rec("⭐⭐ Save Details on a country file the add-on already has edits it", own.status === 200 && /the add-on's own AAA/.test(read(OWNS, AAA_HIST)) && /set_stability = 0\.73/.test(read(OWNS, AAA_HIST)), own.body);
      const ns = await mapSave("/api/map/create-state", { name: "", owner: "AAA", modPath: ORPHAN });
      rec("⭐⭐ a new state of its own, taking nothing from the base game, is made", ns.status === 200 && ns.body.ok === true && !!ns.body.file && has(ORPHAN, `history/states/${ns.body.file}`), ns.body);
      // a spirit's Save writes the spirit; only the officer-corps glow it adds would have been a copy, so only that is left out — and said
      const sp = await spirit(ORPHAN);
      const glowNote = ((sp.body && sp.body.warnings) || []).find((w) => /officer-corps/.test(w)) || "";
      rec("⭐⭐ a spirit is saved there, without the base game's officer-corps screen copied in for its glow", sp.body && sp.body.ok === true
        && /probe_academy_spirit/.test(read(ORPHAN, "common/ideas/custom_ideas.txt")) && !has(ORPHAN, "interface/countryofficercorpview.gui") && !sp.body.guiRepair, sp.body);
      rec("⭐ …and the save says so in the refusal's words, without claiming nothing was written",
        /^The spirit was saved, but the officer-corps screen's "air_force_academy_spirit_glow" was not added\. This mod is built on "Base World: Modern Day Mod"/.test(glowNote)
        && /did you mean "Base World: A Modern Day Mod"\?/.test(glowNote) && glowNote.includes("interface/countryofficercorpview.gui") && !/Nothing was written/.test(glowNote), glowNote || sp.body);
    }

    console.log("\n⭐ A MAP SAVE REFUSED, THE NAME CORRECTED, AND THE SAME SAVE SENT AGAIN (public/map.js keeps a stopped Save's id until its queue is empty)");
    {
      const id = { "X-Nova-Map-Save": `copyguardagain${Date.now().toString(36)}` };
      const colour = { tag: "AAA", rgb: [10, 20, 30], modPath: MEMO };
      const r1 = await call("POST", "/api/map/set-country-color", colour, id);
      rec("the Save is refused while the add-on names its base mod wrongly", r1.status === 400 && r1.body.refused === "missing-base-mod", r1.body);
      // the modder does what the refusal asks: corrects the name in descriptor.mod's dependencies, and presses 💾 Save again
      const desc = path.join(MEMO, "descriptor.mod");
      fs.writeFileSync(desc, fs.readFileSync(desc, "utf8").replace('"Base World: Modern Day Mod"', `"${BASE_NAME}"`));
      const r2 = await call("POST", "/api/map/set-country-color", colour, id);
      rec("⭐⭐ …and the SAME Save, sent again, is asked again: it copies the BASE MOD's colours in", r2.status === 200 && r2.body.ok !== false
        && /the base mod's own colours/.test(read(MEMO, "common/countries/colors.txt")), { status: r2.status, body: r2.body, file: read(MEMO, "common/countries/colors.txt").slice(0, 60) });
    }
    {
      // a Save stopped by an answer that is no refusal (here a tag the route turns away before it reads anything; the page stops at any
      // answer that is not ok): the modder sees to it and sends the rest under the same id, and may have corrected the base mod's name
      // meanwhile, as another page's refusal asks
      const id = { "X-Nova-Map-Save": `copyguardstopped${Date.now().toString(36)}` };
      const bad = await call("POST", "/api/map/set-country-color", { tag: "A!", rgb: [10, 20, 30], modPath: MEMO_STOPPED }, id);
      rec("a Save stopped by an answer that is no refusal", bad.status === 400 && bad.body.ok === false && bad.body.refused !== "missing-base-mod"
        && !has(MEMO_STOPPED, "common/countries/colors.txt"), bad.body);
      const desc = path.join(MEMO_STOPPED, "descriptor.mod");
      fs.writeFileSync(desc, fs.readFileSync(desc, "utf8").replace('"Base World: Modern Day Mod"', `"${BASE_NAME}"`));
      const r2 = await call("POST", "/api/map/set-country-color", { tag: "AAA", rgb: [10, 20, 30], modPath: MEMO_STOPPED }, id);
      rec("⭐ …the name corrected meanwhile, the SAME Save sent again is asked again too: it copies the BASE MOD's colours in", r2.status === 200
        && r2.body.ok !== false && /the base mod's own colours/.test(read(MEMO_STOPPED, "common/countries/colors.txt")),
        { status: r2.status, body: r2.body, file: read(MEMO_STOPPED, "common/countries/colors.txt").slice(0, 60) });
    }
    {
      // one Save id, first of a mod whose base mods Nova sees (no guard), then of the misnamed add-on: the memo is the mod's as well as the Save's
      const id = { "X-Nova-Map-Save": `copyguardtwomods${Date.now().toString(36)}` };
      const a = await call("POST", "/api/map/set-country-color", { tag: "BBB", rgb: [1, 2, 3], modPath: SOLO }, id);
      const b = await call("POST", "/api/map/set-country-color", { tag: "AAA", rgb: [1, 2, 3], modPath: ORPHAN }, id);
      rec("⭐ a Save id answered for one mod does not answer for another", a.status === 200 && b.status === 400 && b.body.refused === "missing-base-mod"
        && !has(ORPHAN, "common/countries/colors.txt"), [a.status, a.body && a.body.error, b.status, b.body && b.body.error]);
    }
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack);
  } finally {
    server.close();
    try { server.closeAllConnections(); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
  // only what this test made: its own mkdtemp sandbox
  try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  setTimeout(() => process.exit(process.exitCode || 0), 50);
})();
