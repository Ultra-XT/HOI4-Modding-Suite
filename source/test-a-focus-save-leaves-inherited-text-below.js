// ⛔ #a-focus-save-restates-inherited-text — A FOCUS SAVE WRITES A NAME OR DESCRIPTION THE MOD DOES NOT DEFINE ONLY WHEN IT SAYS
// SOMETHING THE LAYERS BELOW DO NOT.
//
// The focus page sends every edited focus's name AND description, typed in or not: applySidebarLiveChanges queues both, read off
// the sidebar's boxes with .trim(), on any change there (a cost, an icon, a position). The continuous-focus editor sends its name box,
// filled from the same localisation map. POST /api/localization/upsert appended every key the mod's file lacked, so changing only
// a focus's cost on a tree copied in from below wrote the base game's or the dependency's text into the mod, trimmed: Millennium
// Dawn's PMR_federation_desc lost the six line breaks it opens with, and the mod owned keys it never wrote, which stop following
// the original. A continuous focus's unchanged name came with `<id>_desc:0 ""`, a blank description over the base game's. The
// events, decisions, spirit and research writers already leave such a key alone (test-tech-loc-inherited-not-restated.js). Here,
// with the bodies the page sends (public/app.js: the Save's { path, modPath, entries: { id: { name, desc } } } and
// cfSaveFocusName's { path, modPath, entries: { id: { name } } }), the boxes filled as the page fills them from GET /api/localization:
//   1. a Save that changed no text of focuses only the base game or the dependency names (one whose description ends with a space,
//      one that opens with line breaks, one with no description, one whose name is a $reference$): the mod's file is byte for
//      byte as it was, and no backup is taken; an unchanged continuous-focus name the same;
//   2. what is an edit is still written, and only that: a rename writes the name and not the description beside it; a description
//      changed writes the description and not the name; clearing an inherited description writes it empty; a continuous focus
//      renamed gets no empty description over the base game's;
//   3. a key the mod defines in another of its files: its name is edited there, and an unchanged description it inherits is
//      not written anywhere;
//   4. as before: a brand-new focus gets its name and an empty description beside it (both bodies), and a key the mod defines in
//      the file is edited in place, and left alone when unchanged.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const SANDBOX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-inherited-focus-loc-"));
const APPDATA = path.join(SANDBOX, "appdata");
const env = {
  APPDATA, XDG_CONFIG_HOME: APPDATA, NOVA_APP_DATA_DIR: APPDATA, NOVA_HOME_DIR: path.join(SANDBOX, "home"),
  HOI4_USER_DIR: path.join(SANDBOX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SANDBOX, "Documents"),
};
for (const [k, v] of Object.entries(env)) { process.env[k] = v; fs.mkdirSync(v, { recursive: true }); }
const { makeCountryViewFixture } = require("./testlib-a-country-view-fixture.js");
const FX = makeCountryViewFixture({ dependencyIn: "workshop" });   // a base game, a dependency in the Workshop, the add-on over it
const BOM = "﻿";
const write = (abs, text) => { fs.mkdirSync(path.dirname(abs), { recursive: true }); fs.writeFileSync(abs, text); };
// the base game's texts (LF): a description that ends with a space, a name with no description, a continuous focus, a reference
write(path.join(FX.GAME, "localisation", "english", "focus_l_english.yml"), `${BOM}l_english:\n`
  + ` army_effort:0 "Army Effort"\n army_effort_desc:0 "Build the army. "\n navy_effort:0 "Navy Effort"\n`
  + ` DEN_cf:0 "Undermine the Overlord"\n DEN_cf_desc:0 "Work against them."\n ref_focus:0 "$army_effort$"\n`
  + ` air_effort:0 "Air Effort"\n air_effort_desc:0 "Build the air force."\n SWE_cf:0 "Neutrality"\n SWE_cf_desc:0 "Stay out of it."\n`);
// the dependency's (CRLF), as Millennium Dawn writes PMR_federation_desc: opening with six line breaks
write(path.join(FX.DEP, "localisation", "english", "md_pmr_l_english.yml"), `${BOM}l_english:\r\n`
  + ` PMR_federation:0 "The Federation Project"\r\n PMR_federation_desc:0 "\\n\\n\\n\\n\\n\\n£PMR_desctext_federation \\n\\nThe time has come."\r\n`);
// the add-on's own: the file the page writes (CRLF, a comment, a focus of its own), and another that names air_effort
const LOC = path.join(FX.ADDON, "localisation", "english", "my_addon_l_english.yml");
const OWN = `${BOM}l_english:\r\n # my focuses\r\n my_focus:0 "Mine"\r\n my_focus_desc:0 "My own."\r\n`;
write(LOC, OWN);
const OTHER = path.join(FX.ADDON, "localisation", "english", "other_l_english.yml");
const OTHER_TEXT = `${BOM}l_english:\r\n air_effort:0 "Air Power"\r\n`;
write(OTHER, OTHER_TEXT);

const { createApp } = require("./server.js");
const { BACKUP_DIR } = require("./safe-write.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  const why = ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).replace(/\s+/g, " ").slice(0, 900);
  console.log((ok ? "  ok   " : "  FAIL ") + label + why);
  if (!ok) fails.push(label + why);
};
const read = (f) => fs.readFileSync(f, "utf8");
const backupsOf = (name) => { try { return fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith(name)).length; } catch (_) { return 0; } };
/** What `after` added to `before` at its end, line by line, or null when anything before it changed. */
const appended = (before, after) => (after.startsWith(before) ? after.slice(before.length).split(/\r?\n/).filter(Boolean) : null);

(async () => {
  let srv = null;
  try {
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const get = (u, q) => fetch(base + u + "?" + new URLSearchParams(q)).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const post = (u, b) => fetch(base + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    rec("(the harness) the backups folder is this test's own", path.resolve(BACKUP_DIR).toLowerCase().startsWith(path.resolve(SANDBOX).toLowerCase() + path.sep), BACKUP_DIR);
    // what the page shows, as fetchLocalizationMap has it, and the boxes it fills (updateSidebarContent: the name, else the id)
    const map = (await get("/api/localization", { modPath: FX.ADDON })).body || {};
    const box = (id) => ({ name: String((map.names || {})[id] || id).trim(), desc: String((map.descriptions || {})[`${id}_desc`] || "").trim() });
    rec("(the harness) the page shows the layers' texts: PMR_federation's description as it opens, with its line breaks",
      /^\n\n\n\n\n\n£PMR_desctext_federation/.test((map.descriptions || {}).PMR_federation_desc || "") && (map.descriptions || {}).army_effort_desc === "Build the army. ", map.descriptions && { pmr: map.descriptions.PMR_federation_desc, army: map.descriptions.army_effort_desc });
    // the Save's body (saveFileWithOptions) and the continuous focus's (cfSaveFocusName)
    const save = (entries) => post("/api/localization/upsert", { path: LOC, modPath: FX.ADDON, entries });
    const cfName = (id, name) => post("/api/localization/upsert", { path: LOC, modPath: FX.ADDON, entries: { [id]: { name } } });

    console.log("\n1. a Save that changed no text writes none");
    let before = read(LOC);
    let r = await save({ army_effort: box("army_effort"), PMR_federation: box("PMR_federation"), navy_effort: box("navy_effort"), ref_focus: box("ref_focus") });
    rec("(the harness) the Save answers ok", r.body && r.body.ok, r.body);
    rec("focuses only the base game and the dependency name, their text unchanged: the mod's file is byte for byte as it was", read(LOC) === before, appended(before, read(LOC)));
    rec("…and no backup was taken of it", backupsOf("my_addon_l_english.yml") === 0, backupsOf("my_addon_l_english.yml"));
    r = await cfName("DEN_cf", box("DEN_cf").name);
    rec("a continuous focus's name, unchanged: nothing written, no empty description", r.body && r.body.ok && read(LOC) === before, appended(before, read(LOC)));

    console.log("\n2. an edit is written, and only the edit");
    before = read(LOC);
    r = await save({ army_effort: { name: "Army Effort II", desc: box("army_effort").desc } });
    rec("a rename: the name, and not the description beside it", r.body && r.body.ok && JSON.stringify(appended(before, read(LOC))) === JSON.stringify([' army_effort:0 "Army Effort II"']), appended(before, read(LOC)));
    before = read(LOC);
    r = await save({ PMR_federation: { name: box("PMR_federation").name, desc: "A new description." } });
    rec("a description changed: the description, and not the name", r.body && r.body.ok && JSON.stringify(appended(before, read(LOC))) === JSON.stringify([' PMR_federation_desc:0 "A new description."']), appended(before, read(LOC)));
    before = read(LOC);
    r = await save({ navy_effort: { name: box("navy_effort").name, desc: "" }, ref_focus: { name: box("ref_focus").name, desc: "" } });
    rec("a focus the layers give no description, its box left empty: nothing", r.body && r.body.ok && read(LOC) === before, appended(before, read(LOC)));
    before = read(LOC);
    const cleared = await save({ DEN_cf: { name: box("DEN_cf").name, desc: "" } });
    rec("an inherited description cleared on purpose: written empty", cleared.body && cleared.body.ok && JSON.stringify(appended(before, read(LOC))) === JSON.stringify([' DEN_cf_desc:0 ""']), appended(before, read(LOC)));
    // another continuous focus of the base game, renamed
    before = read(LOC);
    r = await cfName("SWE_cf", "Armed Neutrality");
    rec("a continuous focus renamed: its name, and no empty description over the base game's", r.body && r.body.ok && JSON.stringify(appended(before, read(LOC))) === JSON.stringify([' SWE_cf:0 "Armed Neutrality"']), appended(before, read(LOC)));

    console.log("\n3. a key the mod defines in another of its files");
    before = read(LOC);
    const otherBefore = read(OTHER);
    r = await save({ air_effort: { name: "Air Supremacy", desc: box("air_effort").desc } });
    rec("its name is edited there, in place", r.body && r.body.ok && read(OTHER) === otherBefore.replace('"Air Power"', '"Air Supremacy"'), read(OTHER));
    rec("…and the description it inherits, unchanged, is written nowhere", read(LOC) === before && !/air_effort_desc/.test(read(OTHER)), { loc: appended(before, read(LOC)), other: read(OTHER) });

    console.log("\n4. as before");
    before = read(LOC);
    r = await save({ brand_new: { name: "Brand New", desc: "" } });
    rec("a brand-new focus: its name, and an empty description beside it", r.body && r.body.ok && JSON.stringify(appended(before, read(LOC))) === JSON.stringify([' brand_new:0 "Brand New"', ' brand_new_desc:0 ""']), appended(before, read(LOC)));
    before = read(LOC);
    r = await cfName("brand_new_cf", "New Continuous");
    rec("…and a brand-new continuous focus's name the same", r.body && r.body.ok && JSON.stringify(appended(before, read(LOC))) === JSON.stringify([' brand_new_cf:0 "New Continuous"', ' brand_new_cf_desc:0 ""']), appended(before, read(LOC)));
    before = read(LOC);
    r = await save({ my_focus: { name: "Mine", desc: "My own." } });
    rec("a focus the mod's file names, unchanged: left alone", r.body && r.body.ok && read(LOC) === before, read(LOC));
    r = await save({ my_focus: { name: "All Mine", desc: "My own." } });
    rec("…and renamed: edited where it stands, under its comment", r.body && r.body.ok && read(LOC) === before.replace(' my_focus:0 "Mine"', ' my_focus:0 "All Mine"'), read(LOC));
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    if (srv) await new Promise((r) => srv.close(r));
    // this test's own temp folders, as the other users of makeCountryViewFixture remove theirs (never a mod directory: ⛔ CLAUDE.md #1)
    try { fs.rmSync(FX.ROOT, { recursive: true, force: true }); } catch (_) {}
    try { fs.rmSync(SANDBOX, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
