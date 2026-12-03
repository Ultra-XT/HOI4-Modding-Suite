// ⛔ #an-icon-edit-redraws-a-base-tab — AN ICON-ONLY EDIT OF A TAB THE GAME ALREADY HAS CHANGES THE ICON AND NOTHING ELSE.
//
// Edit Tab on a base tab with only a new icon picked used to do three more things:
//   • throw away that tab's item template and clone another tab's in its place. injectCustomFolderIntoTechTreeGui ran its
//     incomplete-template self-heal on EVERY folder, and the base layers ship templates without sub_technology_slot_0 on
//     purpose — vanilla 4 of its 12 tabs (artillery, naval, electronics, industry), Millennium Dawn 7 of 15 — so every tech in
//     vanilla's Engineering tab was drawn with the infantry box, 183x84 at -56,-7 instead of 204x72 at 0,5;
//   • copy the folder's technology_folders block into zz_nova_custom_folders.txt to change nothing, because the dialog sends
//     no ledger when the ledger was not touched (#an-icon-edit-declares-a-base-folder-again);
//   • write the name the dialog was filled with — the game's own — into the mod's localisation (#an-icon-edit-renames-a-base-tab).
// And + Custom Tab, given a name whose folder the game already declares ("Naval" is vanilla's naval_folder), rewrote that folder's
// definition with the dialog's default ledger, army where vanilla says navy, and answered "created" (#create-tab-takes-over-a-base-tab).
//
// Every request here is the one research.js sends: upload-gfx (image, type "tab", name, modPath), then create-custom-folder with
// ledger "" and the name the dialog is filled with, gui-layout's folderNames. The tabs are DERIVED from the installed GUIs.
"use strict";
const fs = require("fs");
const path = require("path");
const T = require("./testlib-research-tabs.js");

if (!fs.existsSync(path.join(T.GAME, "interface", "countrytechtreeview.gui"))) {
  console.log("SKIPPED — the base game is not installed here, so there is no base tab to edit");
  process.exit(0);
}
const S = T.sandbox("nova-icon-edit-base-tab-");
const { createApp } = require("./server.js");
const { stripJsComments } = require("./testlib-strip-comments.js");
const C = T.checks("an icon edit leaves a base tab alone");

const VAN_GUI = fs.readFileSync(path.join(T.GAME, "interface", "countrytechtreeview.gui"), "utf8");
const MD_GUI_FILE = path.join(T.MD_DIR, "interface", "countrytechtreeview.gui");
const read = (p) => { try { return fs.readFileSync(p, "utf8"); } catch (_) { return null; } };

// The tabs whose big item template carries no sub_technology_slot_0: exactly the ones the self-heal threw away.
const incompleteTabs = (gui) => T.tabButtons(gui).map((b) => b.folder)
  .filter((f) => { const t = T.guiBlock(gui, `techtree_${f}_item`); return t !== null && !/sub_technology_slot_0/.test(t); });
const templatesOf = (gui) => {
  const out = {};
  for (const b of T.tabButtons(gui)) for (const k of [`techtree_${b.folder}_item`, `techtree_${b.folder}_small_item`]) out[k] = T.guiBlock(gui, k);
  return out;
};

(async () => {
  const app = await T.startServer(createApp);
  const iconEdit = async (mod, folder) => {
    const gl = await app.get("/api/research/gui-layout", { modPath: mod });
    const name = (gl.body.folderNames || {})[folder] || "";
    const up = await app.form("/api/upload-gfx", [["image", await T.png()], ["type", "tab"], ["name", `${folder.replace(/_folder$/, "")}_tab`], ["modPath", mod]]);
    if (up.status !== 200 || !up.body.ddsPath) return { up, name };
    const r = await app.post("/api/research/create-custom-folder", { folderKey: folder, ledger: "", tabDdsPath: up.body.ddsPath, modPath: mod, name });
    return { up, r, name };
  };
  const baseTabCase = async (label, mod, baseGui) => {
    const folders = incompleteTabs(baseGui);
    C.rec(`${label}: tabs whose template has no sub_technology_slot_0, from its GUI`, folders.length >= 1, folders);
    const want = templatesOf(baseGui);
    for (const f of folders) {
      const { up, r, name } = await iconEdit(mod, f);
      if (!C.rec(`${label} ${f}: the icon upload is accepted`, up.status === 200 && !!up.body.ddsPath, up.body)) continue;
      C.rec(`${label} ${f} ("${name}"): Edit Tab answers ok`, r.status === 200 && r.body.ok === true, r.body);
      C.rec(`${label} ${f}: no folder definition is written`, r.body.wroteDef === false, r.body);
      C.rec(`${label} ${f}: no tab name is written`, r.body.wroteLoc === false, r.body);
    }
    const gui = read(path.join(mod, "interface", "countrytechtreeview.gui")) || baseGui;
    const got = templatesOf(gui);
    const changed = Object.keys(want).filter((k) => want[k] !== got[k]);
    C.rec(`${label}: every tab's item templates are byte-identical to the base layer's (${Object.keys(want).length} looked at)`,
      changed.length === 0, changed.map((k) => `${k}: ${want[k] === null ? "added" : got[k] === null ? "removed" : "rewritten"}`));
    const diff = T.differingLines(baseGui, gui);
    C.rec(`${label}: the research screen differs from the base layer's in tab-button sprite lines only`,
      diff !== null && diff.length <= folders.length && diff.every((d) => /^\s*quadTextureSprite\s*=/.test(d.b)),
      diff === null ? "its line count changed" : diff.slice(0, 6));
    const tags = path.join(mod, "common", "technology_tags");
    C.rec(`${label}: no technology_tags file in the mod`, !fs.existsSync(tags), fs.existsSync(tags) ? fs.readdirSync(tags) : "");
    const named = folders.flatMap((f) => T.locFilesDefining(mod, f).map((p) => `${f} in ${p}`));
    C.rec(`${label}: no tab name in the mod's localisation`, named.length === 0, named);
  };

  try {
    console.log("1. Icon-only Edit Tab on every base tab whose template the self-heal used to replace");
    await baseTabCase("vanilla", T.makeMod(S.mods, "Icon Edit Vanilla"), VAN_GUI);
    if (fs.existsSync(MD_GUI_FILE)) {
      const md = T.workshopMod(S.mods, T.MD_DIR);
      await baseTabCase("Millennium Dawn add-on", T.makeMod(S.mods, "Icon Edit MD", [md]), fs.readFileSync(MD_GUI_FILE, "utf8"));
    } else console.log("  (Millennium Dawn is not installed here: its half is not run)");

    console.log("\n2. A ledger the dialog did not change writes nothing; one it changed is written");
    const vanFolders = T.technologyFolders(T.GAME);
    const modL = T.makeMod(S.mods, "Ledger Probe");
    const F = [...vanFolders.keys()].find((k) => vanFolders.get(k) && T.tabButtons(VAN_GUI).some((b) => b.folder === k));
    const own = vanFolders.get(F);
    const other = ["army", "navy", "air", "civilian"].find((l) => l !== own);
    const shown = ((await app.get("/api/research/gui-layout", { modPath: modL })).body.folderNames || {})[F];
    let before = T.snapDir(modL);
    let r = await app.post("/api/research/create-custom-folder", { folderKey: F, ledger: own, tabDdsPath: "", modPath: modL, name: shown });
    C.rec(`${F} sent its own ledger (${own}) and its own name ("${shown}") answers ok and writes nothing at all`,
      r.status === 200 && r.body.wroteDef === false && T.noChange(T.diffSnap(before, T.snapDir(modL))), { body: r.body, diff: T.diffSnap(before, T.snapDir(modL)) });
    // ⭐ CONTROL: the override itself still works — a ledger the modder changed is the one thing that must reach the file.
    r = await app.post("/api/research/create-custom-folder", { folderKey: F, ledger: other, tabDdsPath: "", modPath: modL, name: shown });
    const def = read(path.join(modL, "common", "technology_tags", "zz_nova_custom_folders.txt")) || "";
    C.rec(`${F} sent "${other}" is written, with that ledger`,
      r.status === 200 && r.body.wroteDef === true && new RegExp(`\\b${F}\\s*=\\s*\\{[\\s\\S]*\\bledger\\s*=\\s*${other}\\b`).test(def), { body: r.body, def });

    console.log("\n2b. …measured against the declaration the game uses: the mod's own, where it declares the folder in a file of its own");
    // The mod's own entry is the one that loads over the layer below, so it is what "unchanged" means — for a folder only the mod
    // declares (an icon-only edit wrote `{ ledger = army }` beside it), and for a base folder the mod re-declares with another ledger.
    const modO = T.makeMod(S.mods, "Own Folder Probe");
    const OWN = "nova_own_probe_folder";
    const baseL = vanFolders.get(F), otherL = other;
    fs.mkdirSync(path.join(modO, "common", "technology_tags"), { recursive: true });
    fs.writeFileSync(path.join(modO, "common", "technology_tags", "my_research_tags.txt"),
      `technology_folders = {\n\t${OWN} = {\n\t\tledger = navy\n\t}\n\t${F} = {\n\t\tledger = ${otherL}\n\t}\n}\n`);
    const zzO = path.join(modO, "common", "technology_tags", "zz_nova_custom_folders.txt");
    r = await app.post("/api/research/create-custom-folder", { folderKey: OWN, ledger: "", tabDdsPath: "", modPath: modO, name: "" });
    C.rec(`a folder only the mod declares, sent no ledger, gets no second declaration`, r.status === 200 && r.body.wroteDef === false && !fs.existsSync(zzO), { body: r.body, zz: read(zzO) });
    r = await app.post("/api/research/create-custom-folder", { folderKey: F, ledger: otherL, tabDdsPath: "", modPath: modO, name: "" });
    C.rec(`${F}, which the mod re-declares as ${otherL}, sent ${otherL} writes nothing`, r.status === 200 && r.body.wroteDef === false && !fs.existsSync(zzO), { body: r.body, zz: read(zzO) });
    // ⭐ CONTROL: the base layer's ledger is a change here, since the mod's own entry says otherwise — it must be written.
    r = await app.post("/api/research/create-custom-folder", { folderKey: F, ledger: baseL, tabDdsPath: "", modPath: modO, name: "" });
    C.rec(`…and sent ${baseL}, the base layer's own, is written, with that ledger`,
      r.status === 200 && r.body.wroteDef === true && new RegExp(`\\b${F}\\s*=\\s*\\{[\\s\\S]*\\bledger\\s*=\\s*${baseL}\\b`).test(read(zzO) || ""), { body: r.body, zz: read(zzO) });

    console.log("\n2c. A layer below that writes its ledger on the line after the `=` is read as that ledger, as the page reads it");
    const nlBase = T.makeMod(S.mods, "Newline Ledger Base");
    fs.mkdirSync(path.join(nlBase, "common", "technology_tags"), { recursive: true });
    fs.writeFileSync(path.join(nlBase, "common", "technology_tags", "nl_research_tags.txt"),
      "technology_folders = {\n\tnova_nl_probe_folder = {\n\t\tledger =\n\t\t\tnavy\n\t}\n}\n");
    const modNL = T.makeMod(S.mods, "Newline Ledger Addon", ["Newline Ledger Base"]);
    const nlMeta = ((await app.get("/api/research/gui-layout", { modPath: modNL })).body.folderAvailability || {}).nova_nl_probe_folder;
    C.rec("the page reads that ledger as navy", !!nlMeta && nlMeta.ledger === "navy", nlMeta);
    r = await app.post("/api/research/create-custom-folder", { folderKey: "nova_nl_probe_folder", ledger: "navy", tabDdsPath: "", modPath: modNL, name: "" });
    C.rec("…and sent navy, the ledger it already has, nothing is declared", r.status === 200 && r.body.wroteDef === false
      && !fs.existsSync(path.join(modNL, "common", "technology_tags")), { body: r.body });

    console.log("\n3. + Custom Tab is refused a folder the game already declares, before anything is written");
    const modC = T.makeMod(S.mods, "Create Probe");
    const taken = [...vanFolders.keys()].find((k) => /^[a-z][a-z0-9_]*_folder$/.test(k) && vanFolders.get(k) && vanFolders.get(k) !== "army");
    const typed = taken.replace(/_folder$/, "").replace(/_/g, " ");
    before = T.snapDir(modC);
    r = await app.post("/api/research/create-custom-folder", { folderKey: taken, ledger: "army", tabDdsPath: "", modPath: modC, name: typed, create: true });
    C.rec(`+ Custom Tab "${typed}" (${taken}, the game's ${vanFolders.get(taken)} tab) is refused, pointing to Edit Tab`,
      r.status === 400 && /Edit Tab/.test(String(r.body.error || "")), r.body);
    C.rec("…and nothing was written", T.noChange(T.diffSnap(before, T.snapDir(modC))), T.diffSnap(before, T.snapDir(modC)));
    // ⭐ CONTROL: a genuinely new tab is still made, with both templates, the big one complete.
    r = await app.post("/api/research/create-custom-folder", { folderKey: "nova_probe_new_folder", ledger: "army", tabDdsPath: "", modPath: modC, name: "Nova Probe New", create: true });
    const guiC = path.join(modC, "interface", "countrytechtreeview.gui");
    let g = read(guiC) || "";
    const big = T.guiBlock(g, "techtree_nova_probe_new_folder_item");
    C.rec("a new tab is created", r.status === 200 && r.body.ok === true, r.body);
    C.rec("…with both item templates, the big one complete",
      !!big && /sub_technology_slot_0/.test(big) && !!T.guiBlock(g, "techtree_nova_probe_new_folder_small_item"), big && big.slice(0, 200));
    // ⭐ CONTROL: the self-heal still mends a template of a tab NOVA made. The fix is its scope, not its removal.
    if (big) {
      fs.writeFileSync(guiC, g.replace(big, () => big.replace(/sub_technology_slot_0/g, "sub_technology_slot_x")));
      const e = await iconEdit(modC, "nova_probe_new_folder");
      g = read(guiC) || "";
      C.rec("an icon edit of Nova's own tab mends its broken template",
        e.r && e.r.status === 200 && /sub_technology_slot_0/.test(T.guiBlock(g, "techtree_nova_probe_new_folder_item") || ""), e.r && e.r.body);
    }

    // #a-base-folder-block-the-game-does-not-load — a folder that only an UNLOADED file declares is not one the game has. Old World
    // Blues ships its own common/technology_tags/00_technology.txt, which replaces the base game's (where infantry_folder lives), so
    // "Infantry" on an OWB add-on is a new tab. Read as an override of the base game's block, sent that block's own ledger, it was
    // "an entry that changes nothing" and was declared nowhere.
    if (fs.existsSync(path.join(T.OWB_DIR, "common", "technology_tags", "00_technology.txt"))) {
      console.log("\n3b. A tab whose folder only a file the game does not load declares is made, and declared");
      const owbFolders = T.technologyFolders(T.OWB_DIR);
      const vanInf = vanFolders.get("infantry_folder");
      C.rec("Old World Blues declares no infantry_folder, and the base game's 00_technology.txt it replaces does",
        !owbFolders.has("infantry_folder") && !!vanInf && fs.existsSync(path.join(T.GAME, "common", "technology_tags", "00_technology.txt")), [...owbFolders.keys()].slice(0, 5));
      const modW = T.makeMod(S.mods, "OWB Infantry Probe", [T.workshopMod(S.mods, T.OWB_DIR)]);
      r = await app.post("/api/research/create-custom-folder", { folderKey: "infantry_folder", ledger: vanInf, tabDdsPath: "", modPath: modW, name: "Infantry", create: true });
      const zzW = read(path.join(modW, "common", "technology_tags", "zz_nova_custom_folders.txt")) || "";
      C.rec(`+ Custom Tab "Infantry" (ledger ${vanInf}) on an Old World Blues add-on is made, and declared`,
        r.status === 200 && r.body.wroteDef === true && new RegExp(`\\binfantry_folder\\s*=\\s*\\{[^}]*\\bledger\\s*=\\s*${vanInf}\\b`).test(zzW), { body: r.body, zzW });
    } else console.log("\n3b. (Old World Blues is not installed here: that case is not run)");

    console.log("\n4. The page: + Custom Tab says so first, and tells the server it is creating");
    const RJS = stripJsComments(fs.readFileSync(path.join(__dirname, "public", "research.js"), "utf8"));
    const iCreate = RJS.indexOf("JSON.stringify({ folderKey: folder, ledger, tabDdsPath, modPath, name, create: true })");
    const iRefuse = RJS.lastIndexOf("guiAllFolders.includes(folder)", iCreate);
    const iUpload = RJS.lastIndexOf('fetch("/api/upload-gfx"', iCreate);
    C.rec("+ Custom Tab sends create: true", iCreate !== -1);
    C.rec("…and refuses a folder the page lists before it uploads anything", iRefuse !== -1 && iUpload !== -1 && iRefuse < iUpload,
      { iRefuse, iUpload, iCreate });
  } catch (e) {
    C.rec("the harness ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    await app.close();
    C.finish();
  }
})();
