// #mio-trait-notes-dropped — A NO-EDIT COMPANY SAVE DROPPED THE NOTES WRITTEN INSIDE ITS TRAITS.
//
// Inside a trait the writer regenerates token, name, icon, position, relative_position_id, any_parent and the two
// bonus blocks from the editor's model, and it skipped those statements together with their notes. So a no-edit save
// of the base game's own 00_generic_organization.txt lost notes in 6 of its 30 organizations, none of them a code
// token: `token = generic_mio_trait_anti_tank_rifle #elephant gun`, `air_bombing = 0.05 #MM: Not working` inside an
// equipment_bonus, and a held-back `#production_bonus = { … }` parked a blank line above one. Across the install, 13
// organizations lost 23 lines. The starting trait's name and bonus blocks carried the same shapes.
//
// Compared as a CAPTION MAP (each note -> the key on its own line, or on the next code line), never a whole-line diff,
// with the same request the editor sends (testlib-mio-client.js lifts the page's own helpers). The corpus half reads
// the base game's file when the install is there; the fixture half always runs, so the test never passes by skipping.
//
// Binds port 0 (the OS picks it), so it claims none. Every write stays in this test's own temp folder: its app data,
// home, game user folder, Documents, mods folder, an empty Workshop and a stand-in game folder (HOI4_ROOT).
// Run: node test-a-company-save-keeps-the-notes-inside-its-traits.js
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-miotraitnotes-"));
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
    fails.push(label + "  -> " + why); // the runner shows only the tail, so the summary carries the detail
    console.log("  FAIL " + label + "  -> " + why);
  }
}
rec("PRECONDITION: the page's inferType, isTok and rowsFromObj are in hand", M.pageOk, Object.keys(M.page));

// The base game's file, read-only, when it is installed where the other MIO tests look for it.
const INSTALL = "D:/SteamLibrary/steamapps/common/Hearts of Iron IV";
const GENERIC = path.join(INSTALL, "common", "military_industrial_organization", "organizations", "00_generic_organization.txt");

const MODS = process.env.HOI4_MODS_ROOT;
const MOD = path.join(MODS, "miotraitnotes");
const ORG_DIR = path.join(MOD, "common", "military_industrial_organization", "organizations");
fs.mkdirSync(ORG_DIR, { recursive: true });
fs.writeFileSync(path.join(MOD, "descriptor.mod"), 'name="miotraitnotes"\nsupported_version="1.20.*"\n');
fs.writeFileSync(path.join(MODS, "miotraitnotes.mod"), `name="miotraitnotes"\npath="${MOD.split(path.sep).join("/")}"\nsupported_version="1.20.*"\n`);

// Every placement the corpora use, on a key the writer regenerates.
const company = (id) => [
  `${id} = {`,
  "\ticon = GFX_idea_generic_tank_manufacturer_1",
  "\tallowed = { original_tag = GER }",
  "\tequipment_type = { mio_cat_eq_all_medium_tank }",
  "\tresearch_categories = { CAT_armor }",
  "\tinitial_trait = {",
  `\t\tname = ${id}_initial # the starting trait's own key`,
  "\t\tequipment_bonus = {",
  "\t\t\treliability = 0.05 # a note on the starting bonus",
  "\t\t}",
  "\t}",
  "\ttrait = {",
  `\t\ttoken = ${id}_trait_a #elephant gun`,
  "\t\t# the name note",
  `\t\tname = ${id}_trait_a`,
  "\t\ticon = GFX_generic_mio_trait_icon_reliability",
  "\t\tposition = { x = 0 y = 0 } #MM: This one could be moved up",
  "\t\t#production_bonus = {",
  "\t\t#\tproduction_resource_penalty_factor = -0.15",
  "\t\t#}",
  "",
  "\t\tequipment_bonus = { # the bonus block's own label",
  "\t\t\t# above a stat",
  "\t\t\treliability = 0.05",
  "\t\t\tair_bombing = 0.05 #MM: Not working",
  "\t\t\t# after the last stat",
  "\t\t}",
  "\t}",
  "\ttrait = {",
  `\t\ttoken = ${id}_trait_b`,
  `\t\tname = ${id}_trait_b`,
  "\t\tposition = { x = 1 y = 0 }",
  `\t\tany_parent = { ${id}_trait_a } # needs the first`,
  "\t\tequipment_bonus = {",
  "\t\t\tmaximum_speed = 0.05",
  "\t\t}",
  "\t}",
  "}",
  "",
];
const FIXTURES = [
  { id: "VGT_notes_organization", file: "notes.txt", eol: "\n" },
  { id: "VGT_notes_crlf_organization", file: "notes_crlf.txt", eol: "\r\n" },
];
for (const f of FIXTURES) fs.writeFileSync(path.join(ORG_DIR, f.file), company(f.id).join(f.eol));
const haveCorpus = fs.existsSync(GENERIC);
if (haveCorpus) fs.copyFileSync(GENERIC, path.join(ORG_DIR, "x_00_generic_organization.txt"));

const srv = server.createApp().listen(0, "127.0.0.1", async () => {
  const PORT = srv.address().port;
  const get = (u) => fetch(`http://127.0.0.1:${PORT}${u}`).then((r) => r.json());
  const post = (u, b) => fetch(`http://127.0.0.1:${PORT}${u}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json());
  const save = async (id) => {
    const j = await get(`/api/mio/detail?id=${encodeURIComponent(id)}&modPath=${encodeURIComponent(MOD)}`);
    if (!j || !j.ok) return { ok: false, error: "detail: " + (j && j.error) };
    return post("/api/mio", M.editorBody(j, MOD));
  };
  try {
    // ── the fixture: every placement, two no-edit saves, LF and CRLF ─────────────────────────────────────────────
    for (const f of FIXTURES) {
      const abs = path.join(ORG_DIR, f.file);
      const before = fs.readFileSync(abs, "utf8");
      console.log(`\n[${f.id} in ${f.file}${f.eol === "\r\n" ? " (CRLF)" : ""}: two no-edit Saves]`);
      for (const n of [1, 2]) {
        const r = await save(f.id);
        rec(`save ${n}: the save went through`, r && r.ok, r);
        const after = fs.readFileSync(abs, "utf8");
        const d = M.multisetDiff(M.captionMap(before), M.captionMap(after));
        rec(`⭐ save ${n}: every note inside the traits is still on the key it captioned`, !d.lost.length && !d.gained.length, d);
        const notes = ["#elephant gun", "#MM: Not working", "#production_bonus = {", "# after the last stat", "# needs the first", "# a note on the starting bonus", "# the bonus block's own label"];
        const counts = notes.map((c) => after.split(c).length - 1);
        rec(`save ${n}: …each written once`, counts.every((c) => c === 1), notes.map((c, i) => `${c}=${counts[i]}`));
        rec(`save ${n}: …and no code token gained or lost`, JSON.stringify(M.codeTokens(after)) === JSON.stringify(M.codeTokens(before)), M.multisetDiff(M.codeTokens(before), M.codeTokens(after)));
        rec(`save ${n}: …and the held-back block is still a blank line above the bonus it sat over`, /#\}\r?\n[ \t]*\r?\n[ \t]*equipment_bonus = \{/.test(after), after.slice(0, 1200));
        if (f.eol === "\r\n") rec(`save ${n}: …and the CRLF file has no lone LF`, M.loneLf(after) === 0, M.loneLf(after));
      }
    }

    // ── the base game's 00_generic_organization.txt: a no-edit save of every organization ────────────────────────
    console.log("\n[the base game's 00_generic_organization.txt, copied into the mod: a no-edit save of every organization]");
    if (!haveCorpus) {
      console.log("  (no HOI4 install at " + INSTALL + " — the corpus half did not run; the fixture half above did)");
    } else {
      const abs = path.join(ORG_DIR, "x_00_generic_organization.txt");
      const orig = M.topBlocks(fs.readFileSync(abs, "utf8"));
      rec("PRECONDITION: the base game's file holds its 30 organizations", orig.length === 30, orig.length);
      const notesBefore = orig.reduce((n, b) => n + M.captionMap(b.text).length, 0);
      rec("PRECONDITION: …with notes inside them to lose", notesBefore > 20, notesBefore);
      const errors = [];
      for (const b of orig) { const r = await save(b.id); if (!r || !r.ok) errors.push(`${b.id}: ${r && r.error}`); }
      rec("every save went through", errors.length === 0, errors);
      const now = new Map(M.topBlocks(fs.readFileSync(abs, "utf8")).map((b) => [b.id, b.text]));
      const lostNotes = [], tokenDrift = [];
      // A bonus value is written by formatHoi4Number, so `0.10` comes back as `0.1`: the same number, by design.
      const valueTokens = (text) => M.codeTokens(text).map((t) => (/^-?\d+(\.\d+)?$/.test(t) ? String(Number(t)) : t));
      for (const b of orig) {
        const after = now.get(b.id) || "";
        const d = M.multisetDiff(M.captionMap(b.text), M.captionMap(after));
        if (d.lost.length || d.gained.length) lostNotes.push({ id: b.id, ...d });
        const t = M.multisetDiff(valueTokens(b.text), valueTokens(after));
        if (t.lost.length || t.gained.length) tokenDrift.push({ id: b.id, lost: t.lost.slice(0, 6), gained: t.gained.slice(0, 6) });
      }
      rec("⭐ no organization lost or moved a note (caption map)", lostNotes.length === 0, lostNotes);
      rec("…and none gained or lost a code token (numbers compared as numbers)", tokenDrift.length === 0, tokenDrift);
    }
  } catch (e) {
    rec("the run finished without an exception", false, e && e.stack);
  } finally {
    try { srv.closeAllConnections(); } catch (_) {}
    srv.close();
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
    console.log(`\ntest-a-company-save-keeps-the-notes-inside-its-traits: ${checks - fails.length}/${checks} checks passed`);
    if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
  }
});
srv.on("error", (e) => { console.error("listen error:", e.message); process.exit(1); });
