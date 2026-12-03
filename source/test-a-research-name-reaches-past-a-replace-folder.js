// ⛔ #a-research-name-loses-to-a-replace-folder — A RESEARCH TAB OR SECTION-LABEL NAME GOES INTO THE ADD-ON'S OWN replace/ WHERE A
// BASE MOD NAMES IT FROM ONE.
//
// A .yml under a localisation `replace` folder wins over every file outside one. Millennium Dawn names 6 of its 15 research tabs
// there (Vehicles is armour_folder) and Old World Blues 15 of 19, with 19 of OWB's section labels. Renaming one on an add-on
// wrote the new name into an ordinary file, so in game the base mod's line won, while the Research page showed the new name.
// Now, where a layer below names the key from a replace folder, the add-on's line goes into its own localisation/english/
// replace/ — the tab name through set-folder-name and Edit Tab (upsertCustomFolderNameLoc), a section label through
// set-label-text. A line an earlier Nova wrote into its ordinary file for that key moves with it; a line the modder wrote stays
// exactly as it is. A key the layers below name outside any replace folder still goes where it always went. Which of two replace
// folders naming one key the game shows has not been tried in game: the add-on's line now stands level with the base mod's, where
// in an ordinary file it always lost.
//
// Requests as research.js sends them: set-folder-name { folderKey, name, modPath }, set-label-text { modPath, key, value }, and
// Edit Tab's create-custom-folder { folderKey, ledger: "", tabDdsPath: "", modPath, name } for a rename.
"use strict";
const fs = require("fs");
const path = require("path");
const T = require("./testlib-research-tabs.js");

if (!fs.existsSync(path.join(T.GAME, "interface", "countrytechtreeview.gui"))) {
  console.log("SKIPPED — the base game is not installed here");
  process.exit(0);
}
const S = T.sandbox("nova-research-name-replace-");
const { createApp } = require("./server.js");
const C = T.checks("a research name reaches past a replace folder");

const read = (p) => { try { return fs.readFileSync(p, "utf8"); } catch (_) { return null; } };
const write = (p, text) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); };
const NOVA_TABS = "localisation/english/nova_custom_folders_l_english.yml";
const NOVA_TABS_REPLACE = "localisation/english/replace/nova_custom_folders_l_english.yml";
const NOVA_LABELS = "localisation/english/zz_nova_research_labels_l_english.yml";
const NOVA_LABELS_REPLACE = "localisation/english/replace/zz_nova_research_labels_l_english.yml";
const valueIn = (file, key) => { const m = new RegExp(`^[ \\t\\uFEFF]*${key}:\\d*[ \\t]*"(.*)"`, "m").exec(read(file) || ""); return m ? m[1] : null; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function ymlUnder(dir, out = []) {
  let ents = [];
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return out; }
  for (const e of ents) { const p = path.join(dir, e.name); if (e.isDirectory()) ymlUnder(p, out); else if (/_l_english\.yml$/i.test(e.name)) out.push(p); }
  return out;
}
// A key `keys` offers that a base mod's english replace-folder files define. DERIVED from the install.
function namedInReplace(root, keys) {
  const files = ymlUnder(path.join(root, "localisation")).filter((f) => /[\\/]replace[\\/]/i.test(path.relative(root, f)));
  const text = files.map((f) => fs.readFileSync(f, "utf8")).join("\n");
  return keys.find((k) => new RegExp(`^[ \\t\\uFEFF]*${k}:\\d*[ \\t]*"`, "m").test(text)) || "";
}

(async () => {
  const app = await T.startServer(createApp);
  try {
    // A base mod that names one tab and one label from its replace folder, and one of each outside it.
    const base = T.makeMod(S.mods, "Replace Base");
    write(path.join(base, "localisation", "english", "replace", "base_research_l_english.yml"),
      "﻿l_english:\n armour_folder:0 \"Vehicles\"\n BASE_SECTION_LABEL:0 \"Base Label\"\n");
    write(path.join(base, "localisation", "english", "base_plain_l_english.yml"),
      "﻿l_english:\n naval_folder:0 \"Ships\"\n BASE_PLAIN_LABEL:0 \"Plain Label\"\n");
    // An add-on where an earlier Nova already wrote both names into its ordinary files.
    const mod = T.makeMod(S.mods, "Replace Addon", ["Replace Base"]);
    write(path.join(mod, ...NOVA_TABS.split("/")), "﻿l_english:\n armour_folder:0 \"Old\"\n other_folder:0 \"Keep\"\n");
    write(path.join(mod, ...NOVA_LABELS.split("/")), "﻿l_english:\n BASE_SECTION_LABEL:0 \"Old Label\"\n OTHER_LABEL:0 \"Keep\"\n");
    const at = (rel) => path.join(mod, ...rel.split("/"));

    console.log("1. A tab the base mod names from replace/");
    let r = await app.post("/api/research/set-folder-name", { folderKey: "armour_folder", name: "Tanks", modPath: mod });
    C.rec("set-folder-name answers ok", r.status === 200 && r.body.ok === true, r.body);
    C.rec("…the name is in the add-on's own replace folder, and only there", same(T.locFilesDefining(mod, "armour_folder"), [NOVA_TABS_REPLACE]) && valueIn(at(NOVA_TABS_REPLACE), "armour_folder") === "Tanks",
      T.locFilesDefining(mod, "armour_folder"));
    C.rec("…the line an earlier Nova wrote moved, and the rest of that file stayed", valueIn(at(NOVA_TABS), "other_folder") === "Keep" && valueIn(at(NOVA_TABS), "armour_folder") === null, read(at(NOVA_TABS)));
    r = await app.post("/api/research/create-custom-folder", { folderKey: "armour_folder", ledger: "", tabDdsPath: "", modPath: mod, name: "Tanks II" });
    C.rec("an Edit Tab rename edits that replace line in place", r.status === 200 && r.body.wroteLoc === true && same(T.locFilesDefining(mod, "armour_folder"), [NOVA_TABS_REPLACE])
      && valueIn(at(NOVA_TABS_REPLACE), "armour_folder") === "Tanks II", { body: r.body, files: T.locFilesDefining(mod, "armour_folder") });
    const gl = await app.get("/api/research/gui-layout", { modPath: mod });
    C.rec("the page shows the add-on's name", (gl.body.folderNames || {}).armour_folder === "Tanks II", (gl.body.folderNames || {}).armour_folder);

    console.log("\n2. ⭐ CONTROL: a tab the base mod names outside replace/ is named where it always was");
    r = await app.post("/api/research/set-folder-name", { folderKey: "naval_folder", name: "Boats", modPath: mod });
    C.rec("set-folder-name answers ok and writes the ordinary file", r.status === 200 && same(T.locFilesDefining(mod, "naval_folder"), [NOVA_TABS]), T.locFilesDefining(mod, "naval_folder"));

    console.log("\n3. A section label the base mod names from replace/, and one it names outside it");
    r = await app.post("/api/research/set-label-text", { modPath: mod, key: "BASE_SECTION_LABEL", value: "Mine" });
    C.rec("set-label-text answers ok", r.status === 200 && r.body.ok === true, r.body);
    C.rec("…the label is in the add-on's own replace folder, and only there", same(T.locFilesDefining(mod, "BASE_SECTION_LABEL"), [NOVA_LABELS_REPLACE])
      && valueIn(at(NOVA_LABELS_REPLACE), "BASE_SECTION_LABEL") === "Mine", T.locFilesDefining(mod, "BASE_SECTION_LABEL"));
    C.rec("…the earlier Nova line moved, and the rest of that file stayed", valueIn(at(NOVA_LABELS), "OTHER_LABEL") === "Keep" && valueIn(at(NOVA_LABELS), "BASE_SECTION_LABEL") === null, read(at(NOVA_LABELS)));
    r = await app.post("/api/research/set-label-text", { modPath: mod, key: "BASE_PLAIN_LABEL", value: "Mine Too" });
    C.rec("⭐ CONTROL: a label named outside replace/ goes into the ordinary file", r.status === 200 && same(T.locFilesDefining(mod, "BASE_PLAIN_LABEL"), [NOVA_LABELS]), T.locFilesDefining(mod, "BASE_PLAIN_LABEL"));

    console.log("\n4. A line the modder wrote is theirs");
    const own = T.makeMod(S.mods, "Replace Addon Own", ["Replace Base"]);
    const mine = path.join(own, "localisation", "english", "my_names_l_english.yml");
    write(mine, "﻿l_english:\n armour_folder:0 \"Mine\" # my own name\n");
    const mineBefore = fs.readFileSync(mine);
    r = await app.post("/api/research/set-folder-name", { folderKey: "armour_folder", name: "Tanks", modPath: own });
    C.rec("the new name goes into the add-on's replace folder", r.status === 200 && valueIn(path.join(own, ...NOVA_TABS_REPLACE.split("/")), "armour_folder") === "Tanks", r.body);
    C.rec("…and the modder's own file is byte-identical", fs.readFileSync(mine).equals(mineBefore), read(mine));

    console.log("\n5. The installed base mods");
    const MD_GUI = read(path.join(T.MD_DIR, "interface", "countrytechtreeview.gui"));
    if (MD_GUI) {
      const key = namedInReplace(T.MD_DIR, T.tabButtons(MD_GUI).map((b) => b.folder));
      C.rec("Millennium Dawn names a research tab from its english replace folder", !!key, key);
      if (key) {
        const m = T.makeMod(S.mods, "MD Name Probe", [T.workshopMod(S.mods, T.MD_DIR)]);
        r = await app.post("/api/research/set-folder-name", { folderKey: key, name: "Probe Name", modPath: m });
        C.rec(`Millennium Dawn add-on: renaming ${key} writes the add-on's replace folder`, r.status === 200 && same(T.locFilesDefining(m, key), [NOVA_TABS_REPLACE]), T.locFilesDefining(m, key));
      }
    } else console.log("  (Millennium Dawn is not installed here)");
    const OWB_GUI = read(path.join(T.OWB_DIR, "interface", "countrytechtreeview.gui"));
    if (OWB_GUI) {
      const labels = [...new Set([...T.maskPdxComments(OWB_GUI).matchAll(/\btext\s*=\s*"([A-Za-z0-9_]+)"/g)].map((x) => x[1]))];
      const key = namedInReplace(T.OWB_DIR, labels);
      C.rec("Old World Blues names a research section label from its replace folder", !!key, key);
      if (key) {
        const m = T.makeMod(S.mods, "OWB Label Probe", [T.workshopMod(S.mods, T.OWB_DIR)]);
        r = await app.post("/api/research/set-label-text", { modPath: m, key, value: "Probe Label" });
        C.rec(`Old World Blues add-on: relabelling ${key} writes the add-on's replace folder`, r.status === 200 && same(T.locFilesDefining(m, key), [NOVA_LABELS_REPLACE]), T.locFilesDefining(m, key));
      }
    } else console.log("  (Old World Blues is not installed here)");
  } catch (err) {
    C.rec("the harness ran to the end", false, err && err.stack ? err.stack.split("\n").slice(0, 6).join(" | ") : String(err));
  } finally {
    await app.close();
    C.finish();
  }
})();
