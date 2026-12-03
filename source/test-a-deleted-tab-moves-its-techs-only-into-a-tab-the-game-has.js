// ⛔ #delete-tab-rehomes-into-a-missing-folder — DELETE TAB MOVES A TAB'S TECHNOLOGIES ONLY INTO A TAB THE GAME HAS.
//
// Deleting a custom tab rewrote every technology in it to `folder = { name = infantry_folder … }` and answered ok, and the
// confirm promised "the Infantry tab". Old World Blues ships common/technology_tags/00_technology.txt, which replaces vanilla's
// file at the same path and declares no infantry_folder, so on an OWB add-on those technologies went into a folder the game does
// not load ('Technology "…" has invalid folder') and vanished from every tab. Now the techs move into infantry_folder only when
// a technology_tags file the game loads declares it AND the research screen the mod draws has its container; otherwise the delete
// is refused while the tab still holds any, before anything is written, and the technologies are named. The page asks the
// server where they would go (gui-layout's rehomeFolder) and its confirm names that tab. Both refusals name the tab the
// technologies would have gone into by its folder, the base game's Infantry tab (infantry_folder): "this mod's research screen
// has no Infantry tab" was false on Old World Blues, whose strip shows a tab called Infantry of its own (#delete-tab-names-the-
// missing-folder).
//
// Requests as research.js sends them: + Custom Tab's create-custom-folder (create: true), and delete-custom-folder
// { folderKey, modPath }.
"use strict";
const fs = require("fs");
const path = require("path");
const T = require("./testlib-research-tabs.js");

if (!fs.existsSync(path.join(T.GAME, "common", "technology_tags", "00_technology.txt"))) {
  console.log("SKIPPED — the base game is not installed here, so there is no research screen to delete a tab from");
  process.exit(0);
}
const S = T.sandbox("nova-delete-tab-rehome-");
const { createApp } = require("./server.js");
const { stripJsComments } = require("./testlib-strip-comments.js");
const C = T.checks("a deleted tab moves its techs only into a tab the game has");

const read = (p) => { try { return fs.readFileSync(p, "utf8"); } catch (_) { return null; } };
const VAN_TAGS = read(path.join(T.GAME, "common", "technology_tags", "00_technology.txt"));
const VAN_GUI = read(path.join(T.GAME, "interface", "countrytechtreeview.gui"));
const TECHS = ["nova_probe_rocket_1", "nova_probe_rocket_2"];
const techFile = (folder) => "technologies = {\n" + TECHS.map((id, i) =>
  `\t${id} = {\n\t\tresearch_cost = 1\n\t\tstart_year = 1936\n\t\tfolder = {\n\t\t\tname = ${folder}\n\t\t\tposition = { x = ${i * 2} y = 0 }\n\t\t}\n\t\tcategories = { infantry_weapons }\n\t}\n`).join("") + "}\n";
// `text` without the brace block that opens at the first `<key> = {` (a technology_folders entry or a GUI container).
function withoutBlock(text, start) {
  let d = 0, e = text.indexOf("{", start);
  for (; e < text.length; e++) { if (text[e] === "{") d++; else if (text[e] === "}") { d--; if (!d) break; } }
  return text.slice(0, start) + text.slice(e + 1);
}

(async () => {
  const app = await T.startServer(createApp);
  const FOLDER = "nova_probe_rockets_folder";
  // A mod with a custom tab holding TECHS and an empty one beside it, made the way the page makes them.
  const withTabs = async (mod) => {
    const a = await app.post("/api/research/create-custom-folder", { folderKey: FOLDER, ledger: "army", tabDdsPath: "", modPath: mod, name: "Probe Rockets", create: true });
    const b = await app.post("/api/research/create-custom-folder", { folderKey: "nova_probe_empty_folder", ledger: "army", tabDdsPath: "", modPath: mod, name: "Probe Empty", create: true });
    fs.mkdirSync(path.join(mod, "common", "technologies"), { recursive: true });
    fs.writeFileSync(path.join(mod, "common", "technologies", "nova_probe_rockets.txt"), techFile(FOLDER));
    return a.status === 200 && b.status === 200;
  };
  const refused = async (label, mod) => {
    const gl = await app.get("/api/research/gui-layout", { modPath: mod });
    C.rec(`${label}: the page is told there is nowhere to move technologies`, gl.status === 200 && gl.body.rehomeFolder === "", gl.body.rehomeFolder);
    if (!C.rec(`${label}: the two custom tabs are made`, await withTabs(mod))) return;
    const before = T.snapDir(mod), b0 = T.backupsCount(S.appdata);
    const r = await app.post("/api/research/delete-custom-folder", { folderKey: FOLDER, modPath: mod });
    const err = String(r.body.error || "");
    C.rec(`${label}: deleting the tab that holds technologies is refused`, r.status === 400 && /nothing was deleted/.test(err), r.body);
    C.rec(`${label}: …naming them`, TECHS.every((id) => err.includes(id)), err);
    // #delete-tab-names-the-missing-folder — "has no Infantry tab" was false on Old World Blues, whose strip has a tab called Infantry
    // of its own (fallout_infantry_folder): the tab it lacks is named by its folder.
    C.rec(`${label}: …and naming the tab they would have gone into by its folder, as one this mod does not have`,
      /the base game's Infantry tab \(infantry_folder\)/.test(err) && /this mod's research screen does not have that tab/.test(err) && !/has no Infantry tab/.test(err), err);
    C.rec(`${label}: …and nothing was written, nor backed up`, T.noChange(T.diffSnap(before, T.snapDir(mod))) && T.backupsCount(S.appdata) === b0,
      { diff: T.diffSnap(before, T.snapDir(mod)), backups: T.backupsCount(S.appdata) - b0 });
    // ⭐ CONTROL: a tab that holds nothing still deletes there — the refusal is about the technologies, not the mod.
    const e = await app.post("/api/research/delete-custom-folder", { folderKey: "nova_probe_empty_folder", modPath: mod });
    C.rec(`${label}: an empty tab still deletes`, e.status === 200 && e.body.ok === true && e.body.defRemoved === true && e.body.rehomedTo === "", e.body);
  };

  try {
    console.log("1. A mod whose technology_tags replace the base game's and declare no infantry_folder (Old World Blues' shape)");
    const m1 = T.makeMod(S.mods, "No Infantry Tags");
    const at = VAN_TAGS.search(/\binfantry_folder\s*=\s*\{/);
    C.rec("the base game declares infantry_folder in 00_technology.txt", at !== -1);
    fs.mkdirSync(path.join(m1, "common", "technology_tags"), { recursive: true });
    fs.writeFileSync(path.join(m1, "common", "technology_tags", "00_technology.txt"), withoutBlock(VAN_TAGS, at));
    await refused("no infantry_folder declared", m1);

    console.log("\n2. A mod whose own research screen has no infantry_folder container");
    const m2 = T.makeMod(S.mods, "No Infantry Container");
    const box = T.guiBlock(VAN_GUI, "infantry_folder");
    C.rec("the base game's research screen has an infantry_folder container", !!box);
    fs.mkdirSync(path.join(m2, "interface"), { recursive: true });
    fs.writeFileSync(path.join(m2, "interface", "countrytechtreeview.gui"), VAN_GUI.replace(box, () => ""));
    await refused("no infantry_folder container", m2);

    if (fs.existsSync(path.join(T.OWB_DIR, "common", "technology_tags"))) {
      console.log("\n3. An Old World Blues add-on");
      await refused("Old World Blues add-on", T.makeMod(S.mods, "OWB Delete Probe", [T.workshopMod(S.mods, T.OWB_DIR)]));
    } else console.log("\n3. (Old World Blues is not installed here: that case is not run)");

    console.log("\n4. ⭐ CONTROL: where the game has the Infantry tab, the technologies still move there and get grid boxes");
    const m4 = T.makeMod(S.mods, "With Infantry");
    const gl = await app.get("/api/research/gui-layout", { modPath: m4 });
    C.rec("the page is told infantry_folder", gl.body.rehomeFolder === "infantry_folder", gl.body.rehomeFolder);
    C.rec("the two custom tabs are made", await withTabs(m4));
    const r = await app.post("/api/research/delete-custom-folder", { folderKey: FOLDER, modPath: m4 });
    C.rec("the delete answers ok and says where the technologies went", r.status === 200 && r.body.ok === true && r.body.rehomedTo === "infantry_folder", r.body);
    const techs = read(path.join(m4, "common", "technologies", "nova_probe_rockets.txt")) || "";
    C.rec("…both technologies now name infantry_folder", (techs.match(/name\s*=\s*infantry_folder\b/g) || []).length === TECHS.length && !techs.includes(FOLDER), techs);
    const inf = T.guiBlock(read(path.join(m4, "interface", "countrytechtreeview.gui")) || "", "infantry_folder") || "";
    const boxes = TECHS.filter((id) => new RegExp(`name\\s*=\\s*"${id}_tree"`).test(inf));
    C.rec("…each has a grid box in the Infantry tab, and the count answered is the count written",
      boxes.length === TECHS.length && r.body.rehomedGridboxes === boxes.length, { boxes, answered: r.body.rehomedGridboxes });

    console.log("\n4b. An Infantry tab with no grid box to anchor new ones on: the techs move, and the answer says none were written");
    // The count used to be the number of techs moved, whatever addGridboxesForNewTechs did; it declines a folder with no grid box.
    const m5 = T.makeMod(S.mods, "Infantry Without Gridboxes");
    C.rec("the two custom tabs are made", await withTabs(m5));
    const gui5 = path.join(m5, "interface", "countrytechtreeview.gui");
    const inf5 = T.guiBlock(read(gui5) || "", "infantry_folder");
    if (C.rec("the mod's research screen has the Infantry container to empty", !!inf5)) {
      const indent = /^[ \t]*/.exec(inf5)[0];
      fs.writeFileSync(gui5, read(gui5).replace(inf5, () =>
        `${indent}containerWindowType = {\n${indent}\tname = "infantry_folder"\n${indent}\tposition = { x = 0 y = 0 }\n${indent}\tsize = { width = 100 height = 100 }\n${indent}}`));
      const r5 = await app.post("/api/research/delete-custom-folder", { folderKey: FOLDER, modPath: m5 });
      C.rec("the delete answers ok, moved the technologies into infantry_folder, and counts no grid box written",
        r5.status === 200 && r5.body.rehomedTo === "infantry_folder" && r5.body.rehomedFiles === 1 && r5.body.rehomedGridboxes === 0
          && /gridbox/i.test(String(r5.body.gridboxSkipped || "")), r5.body);
    }

    console.log("\n5. The page asks the server, refuses first, and names the real destination");
    const RJS = stripJsComments(read(path.join(__dirname, "public", "research.js")));
    C.rec("it reads gui-layout's rehomeFolder", /guiRehomeFolder = typeof gl\.rehomeFolder === "string" \? gl\.rehomeFolder : null;/.test(RJS));
    // …and holds "not known" (null) until gui-layout answers, so a page whose gui-layout failed does not refuse a delete on a guess.
    C.rec("…and knows nothing until gui-layout answers", /guiRehomeFolder = null;\s*try \{\s*const gl = await fetch\(`\/api\/research\/gui-layout/.test(RJS));
    const del = RJS.indexOf("/api/research/delete-custom-folder");
    const handler = RJS.slice(RJS.lastIndexOf('deleteBtn.addEventListener("click"', del), RJS.indexOf("tab.appendChild(deleteBtn)", del));
    const iRefuse = handler.indexOf("if (held.length && !rehomeTo)"), iConfirm = handler.indexOf("showNovaConfirmModal(");
    C.rec("…refuses a tab holding technologies when there is nowhere to move them, before its confirm", iRefuse !== -1 && iConfirm !== -1 && iRefuse < iConfirm);
    C.rec("…its confirm names the destination the server gave", /gameFolderName\(rehomeTo\)/.test(handler) && !/Infantry tab/.test(handler.slice(iConfirm)));
    // A typed infantry_folder only where the server's answer is not known, as before this fix; the server still decides then.
    C.rec("…and moves the editor's technologies there, not into a typed infantry_folder",
      /t\.folder = rehomedTo;/.test(handler) && (handler.match(/"infantry_folder"/g) || []).length === 1
        && /const REHOME_FOLDER = "infantry_folder";/.test(handler)
        && /const rehomeTo = deletingRehome \? "" : \(guiRehomeFolder === null \? REHOME_FOLDER : guiRehomeFolder\);/.test(handler), handler.length);
    // #delete-tab-names-the-missing-folder — the page's refusal is the one a modder reads first: it named "no Infantry tab" too.
    C.rec("…never into the tab being deleted, as on the server: a custom tab can be infantry_folder where no layer below has it",
      /const deletingRehome = heldFolder === REHOME_FOLDER;/.test(handler));
    const refusal = handler.slice(iRefuse, iConfirm);
    C.rec("…and its refusal names the tab by its folder, and says when it is the tab being deleted",
      /the base game's Infantry tab \(infantry_folder\)/.test(refusal) && !/has no Infantry tab/.test(refusal)
        && /deletingRehome \? "that is this tab" : "this mod's research screen does not have that tab"/.test(refusal), refusal.slice(0, 400));

    console.log("\n6. The server never moves a tab's technologies into the tab it is deleting");
    const SJS = stripJsComments(read(path.join(__dirname, "server.js")));
    C.rec("delete-custom-folder names the tab it deletes as the one destination it may not use",
      /researchRehomeFolder\(modRoot, folderKey\)/.test(SJS) && /function researchRehomeFolder\(modRoot, except\) \{\s*if \(!modRoot \|\| except === RESEARCH_REHOME_FOLDER\) return "";/.test(SJS));
    // …and its refusal says so then, rather than that the mod lacks the tab being deleted. (Not reached through the endpoint with an
    // installed base game: it declares infantry_folder, so the ownership guard refuses that delete first.)
    C.rec("…and its refusal says so when the tab being deleted is infantry_folder itself",
      /\(folderKey === RESEARCH_REHOME_FOLDER \? "that is the tab being deleted\. " : "this mod's research screen does not have that tab\. "\)/.test(SJS));
  } catch (err) {
    C.rec("the harness ran to the end", false, err && err.stack ? err.stack.split("\n").slice(0, 6).join(" | ") : String(err));
  } finally {
    await app.close();
    C.finish();
  }
})();
