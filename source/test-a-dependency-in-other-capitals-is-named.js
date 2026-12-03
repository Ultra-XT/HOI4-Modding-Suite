// ⛔ #a-dependency-in-other-capitals-was-called-resolved — MOD HEALTH SAYS A DEPENDENCY IS NOT FOUND WHEN THE PAGES CANNOT READ
// IT, AND ONLY THEN.
//
// The dependency warning asked a resolver of its own, which compared names without case and read only the launcher's .mod
// files, while the index, every page and the copy-a-research-GUI paths match a name exactly over every mod folder. So an add-on
// whose descriptor wrote "millennium dawn: a modern day mod" was told nothing about its dependency, while every page read
// nothing of Millennium Dawn and Mod Health listed its references into it as broken (the review measured 2 error rows, and 553
// technologies where the exact name gives 1,487). The near miss turned a capitals-only difference away too (`d > 0`), so even
// a consistent warning would have offered no "did you mean". And the other way round, a mod folder with no .mod file, which
// every page reads, was called missing.
//
// What this pins, through the request the page sends (public/modhealth.js: GET /api/mod/index?fresh=1&modPath=):
//   · a name in other capitals, or other punctuation, is reported, with the installed name to use and why it matters;
//   · controls: the exact name is not reported and its reference resolves; a typo still gets its suggestion (without the
//     capitals sentence); a folder with no .mod file is read and not reported; two installed names one letter-case apart give
//     no guess;
//   · Home's disk copy is keyed by the descriptor too, so correcting the name as the row asks moves the key
//     (modIndexFingerprint), where the dependency set it was keyed by is matched without case.
// Binds port 0; its app data (testlib-own-app-data.js, first), mods folder, home, game user folder, Documents, an empty Workshop
// and a stand-in game folder are temp folders of its own.
"use strict";
require("./testlib-own-app-data.js"); // FIRST: before anything of Nova's decides where its app data is
const fs = require("fs");
const os = require("os");
const path = require("path");

const ENV = fs.mkdtempSync(path.join(os.tmpdir(), "nova-dep-capitals-"));
const MODS = path.join(ENV, "mods");
const GAME = path.join(ENV, "game");
Object.assign(process.env, {
  HOI4_MODS_ROOT: MODS, NOVA_HOME_DIR: path.join(ENV, "home"), HOI4_USER_DIR: path.join(ENV, "hoi4-user"),
  NOVA_DOCUMENTS_DIR: path.join(ENV, "Documents"), HOI4_WORKSHOP_ROOT: path.join(ENV, "workshop"), HOI4_ROOT: GAME,
  NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
for (const d of [MODS, GAME, "home", "hoi4-user", "Documents", "workshop"]) fs.mkdirSync(path.isAbsolute(d) ? d : path.join(ENV, d), { recursive: true });
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const { createApp, modIndexFingerprint } = require("./server.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (detail === undefined ? "" : "   " + (typeof detail === "string" ? detail.slice(0, 300) : JSON.stringify(detail).slice(0, 300))));
  if (!ok) fails.push(label);
};
const W = (root, rel, body) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body, "utf8"); };
// A mod folder, and (unless noModFile) the launcher's .mod file naming it, as the launcher writes one.
const mkMod = (folder, name, deps, opts = {}) => {
  const dir = path.join(MODS, folder);
  const depBlock = deps && deps.length ? `dependencies={\n${deps.map((d) => `\t"${d}"\n`).join("")}}\n` : "";
  W(dir, "descriptor.mod", `version="1"\nname="${name}"\n${depBlock}supported_version="1.20.*"\n`);
  if (!opts.noModFile) W(MODS, folder + ".mod", `version="1"\nname="${name}"\n${depBlock}path="${dir.replace(/\\/g, "/")}"\n`);
  return dir;
};
// a mod whose focus grants an idea its dependency defines (the shape of test-a-dependency-that-does-not-resolve-says-so.js)
const consumer = (folder, dep, idea) => {
  const dir = mkMod(folder, folder, [dep]);
  W(dir, "common/national_focus/f.txt", "focus_tree = {\n\tid = t\n\tcountry = { factor = 1 }\n"
    + `\tfocus = {\n\t\tid = ${folder}_focus\n\t\ticon = GFX_a\n\t\tx = 1\n\t\ty = 1\n\t\tcost = 1\n`
    + `\t\tcompletion_reward = { add_ideas = ${idea} }\n\t}\n}\n`);
  return dir;
};
const IDEA = (id) => `ideas = {\n\tcountry = {\n\t\t${id} = { removal_cost = -1 }\n\t}\n}\n`;

let server;
(async () => {
  try {
    const base = mkMod("base_mod", "Base Mod: The Original");
    W(base, "common/ideas/base.txt", IDEA("base_idea"));
    const folderOnly = mkMod("folder_only_base", "Folder Only Base", [], { noModFile: true });
    W(folderOnly, "common/ideas/fo.txt", IDEA("folder_only_idea"));
    mkMod("twin_a", "Twin Mod");
    mkMod("twin_b", "TWIN MOD");
    const caseMod = consumer("case_mod", "base mod: the original", "base_idea");
    const punctMod = consumer("punct_mod", "Base Mod - The Original", "base_idea");
    const typoMod = consumer("typo_mod", "Base Mod: The Orignal", "base_idea");
    const exactMod = consumer("exact_mod", "Base Mod: The Original", "base_idea");
    const foMod = consumer("folder_only_consumer", "Folder Only Base", "folder_only_idea");
    const twinMod = mkMod("twin_consumer", "twin_consumer", ["twin mod"]);

    server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
    const BASE = "http://127.0.0.1:" + server.address().port;
    const scan = async (root) => (await fetch(BASE + "/api/mod/index?fresh=1&modPath=" + encodeURIComponent(root))).json();
    const rows = (j, rule) => (j.problems || []).filter((p) => p.rule === rule);

    console.log("\n-- a dependency named in other capitals, or other punctuation, is reported --");
    for (const [label, dir, written] of [["capitals", caseMod, "base mod: the original"], ["punctuation", punctMod, "Base Mod - The Original"]]) {
      const j = await scan(dir);
      const dep = rows(j, "dependency_not_found");
      rec(`⭐ ${label}: the dependency is reported`, dep.length === 1 && dep[0].entityId === written, dep.map((p) => p.entityId));
      rec(`⭐ …with the installed name to use`, !!dep[0] && dep[0].suggestion === "Base Mod: The Original", dep[0] && dep[0].suggestion);
      rec(`…and saying Nova reads a dependency only under its exact name`, !!dep[0] && /only under its exact name, capitals and punctuation included/.test(dep[0].message), dep[0] && dep[0].message);
      rec(`…above the broken reference it explains, which is reported too: no page reads that mod`,
        (j.problems || [])[0] && j.problems[0].rule === "dependency_not_found" && rows(j, "broken_reference").some((p) => p.refId === "base_idea"),
        (j.problems || []).map((p) => p.rule + ":" + (p.refId || p.entityId)));
    }

    console.log("\n-- the controls --");
    {
      const j = await scan(exactMod);
      rec("THE CONTROL: the exact name is not reported", rows(j, "dependency_not_found").length === 0, rows(j, "dependency_not_found").map((p) => p.entityId));
      rec("…and its reference resolves", !rows(j, "broken_reference").some((p) => p.refId === "base_idea"), rows(j, "broken_reference").map((p) => p.refId));
    }
    {
      const dep = rows(await scan(typoMod), "dependency_not_found");
      rec("a typo is still reported, with its suggestion", dep.length === 1 && dep[0].suggestion === "Base Mod: The Original", dep.map((p) => [p.entityId, p.suggestion]));
      rec("…and without the capitals sentence, which is not why it missed", !!dep[0] && !/capitals and punctuation included/.test(dep[0].message), dep[0] && dep[0].message);
    }
    {
      const j = await scan(foMod);
      rec("⭐ a mod folder with no .mod file, which every page reads, is not called missing", rows(j, "dependency_not_found").length === 0,
        rows(j, "dependency_not_found").map((p) => p.message));
      rec("…and the reference into it resolves", !rows(j, "broken_reference").some((p) => p.refId === "folder_only_idea"), rows(j, "broken_reference").map((p) => p.refId));
    }
    {
      const dep = rows(await scan(twinMod), "dependency_not_found");
      rec("two installed names one letter-case apart: reported, with no guess between them", dep.length === 1 && !dep[0].suggestion, dep.map((p) => [p.entityId, p.suggestion]));
    }

    console.log("\n-- Home's disk copy is keyed by the descriptor too --");
    {
      const before = modIndexFingerprint(caseMod);
      const d = path.join(caseMod, "descriptor.mod");
      fs.writeFileSync(d, fs.readFileSync(d, "utf8").replace('"base mod: the original"', '"Base Mod: The Original"'), "utf8");
      const after = modIndexFingerprint(caseMod);
      rec("⭐ correcting the name as the row asks moves the key Home's cold start reads by", before !== after, { before, after });
      const dep = rows(await scan(caseMod), "dependency_not_found");
      rec("…and the corrected mod has no row", dep.length === 0, dep.map((p) => p.entityId));
      rec("…and its reference resolves", !rows(await scan(caseMod), "broken_reference").some((p) => p.refId === "base_idea"));
    }
  } catch (e) {
    console.error(e);
    fails.push("threw: " + e.message);
  } finally {
    if (server) { try { server.closeAllConnections(); } catch (_) { /* older node */ } server.close(); }
    try { fs.rmSync(ENV, { recursive: true, force: true }); } catch (_) { /* temp: left to the OS */ }
    for (const f of fails) console.log("   FAILED: " + f);
    console.log("\n" + (fails.length ? "FAILED " + fails.length + "/" + checks : "PASSED " + checks + "/" + checks));
    process.exitCode = fails.length ? 1 : 0;
    setTimeout(() => process.exit(process.exitCode), 300).unref();
  }
})();
