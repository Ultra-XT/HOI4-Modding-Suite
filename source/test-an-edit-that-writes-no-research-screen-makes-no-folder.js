// ⛔ #an-edit-that-writes-no-research-screen-makes-no-folder — A RESEARCH EDIT THAT WRITES NO countrytechtreeview.gui LEAVES NO
// EMPTY interface/ FOLDER IN THE MOD.
//
// injectCustomFolderIntoTechTreeGui made interface/ at its top, before it knew whether it had anything to write, and then
// returned "nothing changed" for an Edit Tab that changed only a base tab's ledger: in a mod with no research screen of its own,
// that edit left an empty interface/ behind (the review of wave 4's research tabs measured it, probe p7). addGridboxesForNewTechs,
// next door, made the folder the same way before its own "nothing to add" returns, so a technology save that needed no new grid
// box (a tech the base game's screen already places) left one too. Each now makes the folder right before the one write that
// needs it.
// Pinned through the requests the Research page sends (create-custom-folder as Edit Tab and + Custom Tab send it) and through
// /api/technologies/save, on the installed base game, read only; every folder written is this test's own mkdtemp sandbox.
// Run: node run-tests.js an-edit-that-writes-no-research-screen
"use strict";
const fs = require("fs");
const path = require("path");
const T = require("./testlib-research-tabs.js");

if (!fs.existsSync(path.join(T.GAME, "interface", "countrytechtreeview.gui"))) {
  console.log("SKIPPED — the base game is not installed here, so there is no research screen to edit");
  process.exit(0);
}
const S = T.sandbox("nova-no-empty-interface-");
const { createApp } = require("./server.js");
const C = T.checks("an edit that writes no research screen makes no folder");
const VAN_GUI = fs.readFileSync(path.join(T.GAME, "interface", "countrytechtreeview.gui"), "utf8");
const iface = (mod) => path.join(mod, "interface");

(async () => {
  const app = await T.startServer(createApp);
  try {
    console.log("1. Edit Tab on a base tab, changing only its ledger, in a mod with no research screen of its own");
    const vanFolders = T.technologyFolders(T.GAME);
    const F = [...vanFolders.keys()].find((k) => vanFolders.get(k) && T.tabButtons(VAN_GUI).some((b) => b.folder === k));
    const own = vanFolders.get(F);
    const other = ["army", "navy", "air", "civilian"].find((l) => l !== own);
    const modL = T.makeMod(S.mods, "Ledger Only");
    const shown = ((await app.get("/api/research/gui-layout", { modPath: modL })).body.folderNames || {})[F];
    // research.js Edit Tab: create-custom-folder { folderKey, ledger, tabDdsPath, modPath, name } (no icon picked: tabDdsPath "")
    let r = await app.post("/api/research/create-custom-folder", { folderKey: F, ledger: own, tabDdsPath: "", modPath: modL, name: shown });
    C.rec(`${F} sent its own ledger answers ok and writes no research screen`, r.status === 200 && r.body.ok === true && !fs.existsSync(path.join(iface(modL), "countrytechtreeview.gui")), r.body);
    C.rec("⭐ …and leaves no interface/ folder behind (its own ledger)", !fs.existsSync(iface(modL)));
    r = await app.post("/api/research/create-custom-folder", { folderKey: F, ledger: other, tabDdsPath: "", modPath: modL, name: shown });
    C.rec(`${F} sent "${other}" writes the ledger, and no research screen`, r.status === 200 && r.body.wroteDef === true && !fs.existsSync(path.join(iface(modL), "countrytechtreeview.gui")), r.body);
    C.rec("⭐ …and leaves no interface/ folder behind (a changed ledger)", !fs.existsSync(iface(modL)));

    console.log("\n2. A technology save that needs no new grid box, in a mod with no research screen of its own");
    // A technology the base game's screen already places: its gridbox is in the folder's container.
    const box = T.guiBlock(VAN_GUI, F) || "";
    const placed = (/name\s*=\s*"?([A-Za-z0-9_]+)_tree"?/.exec(box) || [])[1];
    const modT = T.makeMod(S.mods, "Placed Tech");
    if (C.rec(`the base game's ${F} container places a technology (derived: ${placed})`, !!placed)) {
      r = await app.post("/api/technologies/save", { modPath: modT, tech: { id: placed, fileName: "nova_probe_technologies.txt", folder: F, name: "Probe", year: 1936 } });
      C.rec(`saving ${placed} answers ok and writes no research screen`, r.status === 200 && !(r.body && r.body.error) && !fs.existsSync(path.join(iface(modT), "countrytechtreeview.gui")), r.body);
      C.rec("⭐ …and leaves no interface/ folder behind (a technology save)", !fs.existsSync(iface(modT)));
    }

    console.log("\n3. CONTROLS: an edit that does write the research screen still makes the folder it needs");
    const modN = T.makeMod(S.mods, "New Tab");
    r = await app.post("/api/research/create-custom-folder", { folderKey: "nova_probe_space_folder", ledger: "army", tabDdsPath: "", modPath: modN, name: "Probe Space", create: true });
    C.rec("CONTROL: + Custom Tab in a mod with no research screen writes interface/countrytechtreeview.gui",
      r.status === 200 && r.body.ok === true && fs.existsSync(path.join(iface(modN), "countrytechtreeview.gui")), r.body);
    const modG = T.makeMod(S.mods, "New Tech");
    r = await app.post("/api/technologies/save", { modPath: modG, tech: { id: "nova_probe_new_tech", fileName: "nova_probe_technologies.txt", folder: F, name: "Probe New", year: 1936 } });
    C.rec(`CONTROL: a new technology saved into ${F} gets its grid box, in interface/countrytechtreeview.gui`,
      r.status === 200 && /nova_probe_new_tech_tree/.test((() => { try { return fs.readFileSync(path.join(iface(modG), "countrytechtreeview.gui"), "utf8"); } catch (_) { return ""; } })()), r.body);
  } catch (err) {
    C.rec("the harness ran to the end", false, err && err.stack ? err.stack.split("\n").slice(0, 6).join(" | ") : String(err));
  } finally {
    await app.close();
    C.finish();
  }
})();
