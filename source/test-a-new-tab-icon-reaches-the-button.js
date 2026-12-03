// ⛔ #a-new-tab-icon-never-reaches-the-button — A NEW ICON FOR A TAB THAT ALREADY HAS A BUTTON IS DRAWN BY THAT BUTTON.
//
// Edit Tab with an icon wrote a .dds and a sprite and answered "The icon was written to your mod", but step 2 of
// injectCustomFolderIntoTechTreeGui put a sprite into a button only while CREATING the button. A tab made without an icon draws
// GFX_infantry_folder_tab, and a base tab may draw a sprite named after something else (vanilla 5 of its 12 tabs — Engineering
// draws GFX_techtree_engineering_tab — Millennium Dawn 10 of 15), so the new sprite was referenced by nothing, on the page or in
// game. Now the existing button is pointed at it: its quadTextureSprite value changes and nothing else in it does. For a folder
// a layer below defines, the sprite is GFX_<folder>_tab_nova, a name no layer below uses: Millennium Dawn's Vehicles button draws
// GFX_vehicle_folder_tab while its GFX_armour_folder_tab is another tab's art, and which of two definitions of one sprite name
// the game draws is not established.
//
// Pointing a button means editing the research screen, so a mod with no countrytechtreeview.gui of its own is given a copy of the
// one under it, which the game then uses instead of the base game's or base mod's (#an-icon-edit-copies-the-research-screen).
// create-custom-folder answers copiedGui when it did that, and Edit Tab and + Custom Tab say so, as the tab reorder did.
//
// The requests are research.js's: + Custom Tab sends create-custom-folder with create: true; Edit Tab sends upload-gfx (image,
// type "tab", name, modPath) and then create-custom-folder with ledger "" and the name its dialog shows.
"use strict";
const fs = require("fs");
const path = require("path");
const T = require("./testlib-research-tabs.js");

if (!fs.existsSync(path.join(T.GAME, "interface", "countrytechtreeview.gui"))) {
  console.log("SKIPPED — the base game is not installed here, so there is no research screen to edit");
  process.exit(0);
}
const S = T.sandbox("nova-tab-icon-button-");
const { createApp } = require("./server.js");
const C = T.checks("a new tab icon reaches the button");

const read = (p) => { try { return fs.readFileSync(p, "utf8"); } catch (_) { return null; } };
const guiOf = (mod) => read(path.join(mod, "interface", "countrytechtreeview.gui"));
const VAN_GUI = read(path.join(T.GAME, "interface", "countrytechtreeview.gui"));
const MD_GUI = read(path.join(T.MD_DIR, "interface", "countrytechtreeview.gui"));
const buttonOf = (gui, folder) => T.tabButtons(gui || "").find((b) => b.folder === folder) || null;
const withoutSprite = (text) => String(text || "").replace(/(\bquadTextureSprite\s*=\s*)"?[A-Za-z0-9_]+"?/, "$1<sprite>");

// Every sprite name a root's interface/*.gfx defines (a superset is fine: the question is only "is this name taken below?").
function spriteNames(root) {
  const names = new Set();
  (function walk(d) {
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
    for (const e of ents) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.gfx$/i.test(e.name)) {
        const t = T.maskPdxComments(fs.readFileSync(p, "latin1"));
        for (const m of t.matchAll(/\bname\s*=\s*"?([A-Za-z0-9_.\-]+)"?/g)) names.add(m[1]);
      }
    }
  })(path.join(root, "interface"));
  return names;
}
// The textureFile the mod's own .gfx gives `sprite`, as written ("" when the mod does not define it).
function modTextureOf(mod, sprite) {
  for (const rel of T.filesDefiningSprite(mod, sprite)) {
    const t = T.maskPdxComments(fs.readFileSync(path.join(mod, rel), "utf8"));
    const at = t.search(new RegExp(`\\bname\\s*=\\s*"?${sprite}"?(?=[\\s}])`));
    const m = /\btexturefile\s*=\s*"([^"]+)"/i.exec(t.slice(at));
    if (m) return m[1];
  }
  return "";
}

(async () => {
  const app = await T.startServer(createApp);
  const iconEdit = async (mod, folder, name) => {
    const up = await app.form("/api/upload-gfx", [["image", await T.png()], ["type", "tab"], ["name", `${folder.replace(/_folder$/, "")}_tab`], ["modPath", mod]]);
    if (up.status !== 200 || !up.body.ddsPath) return { up };
    const r = await app.post("/api/research/create-custom-folder", { folderKey: folder, ledger: "", tabDdsPath: up.body.ddsPath, modPath: mod, name });
    return { up, r, dds: path.relative(mod, up.body.ddsPath).split(path.sep).join("/") };
  };
  // A base tab whose button draws a sprite not named after it: after an icon edit the button draws a sprite no layer below
  // defines, the mod's own, pointing at the uploaded picture — and nothing else on the research screen moved.
  const baseTabs = async (label, mod, baseGui, rootsBelow) => {
    const taken = new Set();
    for (const r of rootsBelow) for (const n of spriteNames(r)) taken.add(n);
    const folders = T.tabButtons(baseGui).filter((b) => b.sprite && b.sprite !== `GFX_${b.folder}_tab`);
    C.rec(`${label}: tabs whose button draws another tab's sprite, from its GUI`, folders.length >= 1, folders.map((b) => b.folder));
    const names = (await app.get("/api/research/gui-layout", { modPath: mod })).body.folderNames || {};
    const copied = [];
    for (const b of folders) {
      const had = guiOf(mod) !== null;
      const e = await iconEdit(mod, b.folder, names[b.folder] || "");
      if (!C.rec(`${label} ${b.folder}: Edit Tab with an icon answers ok`, e.r && e.r.status === 200 && e.r.body.ok === true, e.r ? e.r.body : e.up.body)) continue;
      // ⛔ #an-icon-edit-copies-the-research-screen — the answer says when the mod was given its own research screen to point the
      // button: exactly when it had none before and has one now.
      copied.push({ folder: b.folder, had, has: guiOf(mod) !== null, said: e.r.body.copiedGui });
      const after = buttonOf(guiOf(mod), b.folder);
      const sprite = e.r.body.spriteKey;
      C.rec(`${label} ${b.folder}: the button draws the new sprite (was ${b.sprite})`, !!after && after.sprite === sprite && sprite !== b.sprite, after && after.sprite);
      C.rec(`${label} ${b.folder}: …a name no layer below defines`, !!sprite && !taken.has(sprite), sprite);
      C.rec(`${label} ${b.folder}: …defined once, by the mod, over the uploaded picture`,
        T.filesDefiningSprite(mod, sprite).length === 1 && modTextureOf(mod, sprite) === e.dds, { files: T.filesDefiningSprite(mod, sprite), tex: modTextureOf(mod, sprite), dds: e.dds });
      // …except by upload-gfx's own sprite, which it names GFX_<upload name>: on Millennium Dawn's naval_module_folder that is the
      // button's old sprite (1 tab of vanilla, MD and Old World Blues' 46). Older than this fix, and no longer drawn by the tab.
      const redefined = T.filesDefiningSprite(mod, b.sprite);
      C.rec(`${label} ${b.folder}: the sprite the button drew before is not redefined by the mod`,
        redefined.length === 0 || b.sprite === e.up.body.spriteName, { redefined, upload: e.up.body.spriteName });
      C.rec(`${label} ${b.folder}: nothing else in the button changed`, !!after && withoutSprite(after.text) === withoutSprite(b.text), after && after.text);
    }
    C.rec(`${label}: the first icon edit says the mod now has its own research screen, and no later one does`,
      copied.length === folders.length && copied.every((c) => c.said === (!c.had && c.has)) && copied[0].said === true
        && copied.slice(1).every((c) => c.said === false), copied);
    const diff = T.differingLines(baseGui, guiOf(mod) || baseGui);
    C.rec(`${label}: the research screen differs from the base layer's in those buttons' sprite lines only`,
      diff !== null && diff.length === folders.length && diff.every((d) => /^\s*quadTextureSprite\s*=/.test(d.b)), diff === null ? "its line count changed" : diff.slice(0, 6));
    const tabs = (await app.get("/api/research/folder-tabs", { modPath: mod })).body.tabs || [];
    const shown = folders.filter((b) => { const t = tabs.find((x) => x.folder === b.folder); return t && t.iconKey === (buttonOf(guiOf(mod), b.folder) || {}).sprite; });
    C.rec(`${label}: the page's tab strip shows each new sprite`, shown.length === folders.length, tabs.filter((t) => folders.some((b) => b.folder === t.folder)));
  };

  try {
    console.log("1. A tab made without an icon, given one by Edit Tab");
    const mod = T.makeMod(S.mods, "New Tab Icon");
    const folder = "nova_space_tech_folder";
    let r = await app.post("/api/research/create-custom-folder", { folderKey: folder, ledger: "army", tabDdsPath: "", modPath: mod, name: "Space Tech", create: true });
    C.rec("+ Custom Tab with no icon is created", r.status === 200 && r.body.ok === true, r.body);
    C.rec("…and says the mod, which had none, now has its own research screen", r.body.copiedGui === true && guiOf(mod) !== null, r.body);
    const gui0 = guiOf(mod);
    const b0 = buttonOf(gui0, folder);
    C.rec("…and its button draws a stand-in sprite, not its own", !!b0 && b0.sprite && b0.sprite !== `GFX_${folder}_tab`, b0 && b0.sprite);
    const e = await iconEdit(mod, folder, "Space Tech");
    C.rec("Edit Tab with an icon answers ok", e.r && e.r.status === 200 && e.r.body.ok === true, e.r ? e.r.body : e.up.body);
    C.rec("…and does not say the research screen was copied: the mod has its own", e.r && e.r.body.copiedGui === false, e.r && e.r.body);
    const gui1 = guiOf(mod);
    const b1 = buttonOf(gui1, folder);
    C.rec("the button now draws the tab's own sprite, the one the answer names",
      !!b1 && b1.sprite === `GFX_${folder}_tab` && e.r.body.spriteKey === b1.sprite, { button: b1 && b1.sprite, answer: e.r && e.r.body.spriteKey });
    C.rec("…which the mod defines over the uploaded picture", modTextureOf(mod, `GFX_${folder}_tab`) === e.dds, { tex: modTextureOf(mod, `GFX_${folder}_tab`), dds: e.dds });
    C.rec("…and nothing else in the button changed", !!b1 && withoutSprite(b1.text) === withoutSprite(b0.text), b1 && b1.text);
    const d01 = T.differingLines(gui0, gui1);
    C.rec("…nor anywhere else on the research screen", d01 !== null && d01.length === 1, d01 === null ? "its line count changed" : d01);
    const tabs = (await app.get("/api/research/folder-tabs", { modPath: mod })).body.tabs || [];
    C.rec("the page's tab strip shows the new sprite", (tabs.find((t) => t.folder === folder) || {}).iconKey === `GFX_${folder}_tab`, tabs.find((t) => t.folder === folder));
    const before = T.snapDir(mod);
    const again = await iconEdit(mod, folder, "Space Tech");
    C.rec("the same icon saved again changes no file", again.r && again.r.status === 200 && T.noChange(T.diffSnap(before, T.snapDir(mod))), T.diffSnap(before, T.snapDir(mod)));

    console.log("\n2. Base tabs whose button draws another tab's sprite");
    await baseTabs("vanilla", T.makeMod(S.mods, "Base Tab Icon"), VAN_GUI, [T.GAME]);
    if (MD_GUI) await baseTabs("Millennium Dawn add-on", T.makeMod(S.mods, "MD Tab Icon", [T.workshopMod(S.mods, T.MD_DIR)]), MD_GUI, [T.MD_DIR, T.GAME]);
    else console.log("  (Millennium Dawn is not installed here: its half is not run)");

    console.log("\n3. The page says when the mod was given its own research screen (#an-icon-edit-copies-the-research-screen)");
    // ⭐ CONTROL: an Edit Tab that writes no research screen says none was copied — a changed ledger on a base tab is one.
    const modL = T.makeMod(S.mods, "Ledger Only");
    const vanFolders = T.technologyFolders(T.GAME);
    const F = T.tabButtons(VAN_GUI).map((b) => b.folder).find((f) => vanFolders.get(f));
    const other = ["army", "navy", "air", "civilian"].find((l) => l !== vanFolders.get(F));
    r = await app.post("/api/research/create-custom-folder", { folderKey: F, ledger: other, tabDdsPath: "", modPath: modL, name: "" });
    C.rec(`CONTROL: a changed ledger on ${F} writes it, copies no research screen and says none was copied`,
      r.status === 200 && r.body.wroteDef === true && r.body.copiedGui === false && guiOf(modL) === null, r.body);
    const { stripJsComments } = require("./testlib-strip-comments.js");
    const RJS = stripJsComments(read(path.join(__dirname, "public", "research.js")));
    const note = /const RESEARCH_SCREEN_COPIED_NOTE = ("[^"]*"(?:\s*\+\s*"[^"]*")*);/.exec(RJS);
    C.rec("the page's note says the mod now has its own countrytechtreeview.gui, which the game uses from then on",
      !!note && /own research screen \(countrytechtreeview\.gui\)/.test(note[1]) && /The game uses your copy from now on/.test(note[1]), note && note[1]);
    // Edit Tab's branch: from `if (editingTabKey) {` to where + Custom Tab's own reading of the dialog starts.
    const edit0 = RJS.indexOf("if (editingTabKey) {"), edit1 = RJS.indexOf('const name = customTabNameInput ? customTabNameInput.value.trim() : "";', edit0);
    const editSrc = edit0 !== -1 && edit1 !== -1 ? RJS.slice(edit0, edit1) : "";
    C.rec("Edit Tab keeps create-custom-folder's copiedGui and adds the note to its notice",
      editSrc.includes("copiedGui = !!data.copiedGui;") && editSrc.includes('(copiedGui ? ` ${RESEARCH_SCREEN_COPIED_NOTE}` : "")'), editSrc.length);
    const cr0 = RJS.indexOf("JSON.stringify({ folderKey: folder, ledger, tabDdsPath, modPath, name, create: true })");
    const crSrc = RJS.slice(cr0, RJS.indexOf("} catch (err) {", cr0));
    C.rec("+ Custom Tab adds it to its \"Tab created\" message when the answer says copiedGui",
      crSrc.includes("const copiedNote = data.copiedGui ? ` ${RESEARCH_SCREEN_COPIED_NOTE}` : \"\";") && (crSrc.match(/\$\{copiedNote\}/g) || []).length === 2, crSrc.length);
  } catch (err) {
    C.rec("the harness ran to the end", false, err && err.stack ? err.stack.split("\n").slice(0, 6).join(" | ") : String(err));
  } finally {
    await app.close();
    C.finish();
  }
})();
