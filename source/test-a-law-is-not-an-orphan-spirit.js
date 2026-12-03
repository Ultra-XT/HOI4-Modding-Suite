// ⛔ #a-law-is-not-an-orphan-spirit — AN IDEA IN A SLOT THE PLAYER FILLS (A LAW, A DESIGNER, A MOD'S OWN SLOT) IS PICKED, NOT
// GRANTED, SO MOD HEALTH AND HOME DO NOT CALL IT AN ORPHAN NATIONAL SPIRIT.
//
// RULE 1 (orphan_spirit) exempted the idea slots a hand-typed list named (the manufacturers, a _spirit suffix, the advisor slots)
// and no other. The base game's common/idea_tags declares `government = { slot = mobilization_laws slot = trade_laws slot = economy
// … }`, and a player picks a law in its slot whether or not anything grants it. So a mod carrying the base game's _economic.txt and
// _manpower.txt unchanged got 32 orphan_spirit warnings on Home and in Mod Health, one per law, telling the modder to grant each
// to a country at game start; +++Easybuff got 75, every idea of the cheat slots its own common/idea_tags declares; Old World Blues
// 175 and The Digital Frontier 449 (its companies, branch and structure slots). Measured 2026-12-01 at 98532b61.
//
// The slots now come from every loaded layer's common/idea_tags (the mod's, the base game's unless a replace_path unloads them):
// each explicit `slot = X` of a category that is not `hidden = yes`. Pinned here, through GET /api/mod/index?fresh=1&modPath= (as
// Mod Health sends it) and GET /api/mod/index?modPath= (as Home sends it):
//   · not reported: an idea in a base-game law slot, and one in a slot the mod's own idea_tags declares;
//   · THE CONTROLS, still reported: a national spirit nothing grants (the `country` category has no slot line, and the category
//     key it stands for must not count as one), an idea in the hidden category's own slot, an idea in a slot of a hidden category,
//     an idea in a slot no category declares, and an idea in a base-game law slot in a mod whose replace_path unloads the base
//     game's idea_tags;
//   · Home still counts every idea as a Spirit (the National Spirits page lists laws too): only the warnings move.
// Binds port 0. Its app data, mods folder, home, game user folder, Documents, an empty Workshop and a stand-in game folder are temp
// folders of its own.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-lawslot-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game");
for (const d of [APP, MODS, GAME, path.join(SBX, "workshop"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "home")]) {
  fs.mkdirSync(d, { recursive: true });
}
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"),
  HOI4_MODS_ROOT: MODS, HOI4_ROOT: GAME, HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"),
  NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
const { createApp } = require("./server.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 400)));
  if (!ok) fails.push(label);
};
const W = (root, rel, body) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body, "utf8"); return p; };
const idea = (id) => `\t\t${id} = {\n\t\t\tmodifier = { stability_factor = 0.01 }\n\t\t}\n`;

// The base game's idea categories, in the shape its 00_idea.txt writes them.
W(GAME, "common/idea_tags/00_idea.txt", "idea_categories = {\n"
  + "\thidden_ideas = {\n\t\thidden = yes\n\t\tcost = 0\n\t\tremoval_cost = -1\n\t\tledger = hidden\n\t}\n"
  + "\tcountry = {\n\t\ttype = national_spirit\n\t\tcost = 0\n\t\tremoval_cost = -1\n\t\tledger = hidden\n\t}\n"
  + "\tgovernment = {\n\t\tslot = mobilization_laws\n\t\tslot = trade_laws\n\t\tslot = economy\n\t\tcharacter_slot = political_advisor\n\t\tledger = civilian\n\t\tcost = 150\n\t\tremoval_cost = 0\n\t}\n"
  + "}\n");

const PICKED = ["zz_civilian_economy", "zz_export_focus", "zz_volunteer_only", "zz_cheat_idea"];
const CONTROLS = ["zz_national_spirit", "zz_hidden_idea", "zz_hidden_slot_idea", "zz_unknown_slot_idea"];
const IDEAS = "ideas = {\n"
  + "\teconomy = {\n" + idea("zz_civilian_economy") + "\t}\n"
  + "\ttrade_laws = {\n" + idea("zz_export_focus") + "\t}\n"
  + "\tmobilization_laws = {\n" + idea("zz_volunteer_only") + "\t}\n"
  + "\tzz_cheat_slot = {\n" + idea("zz_cheat_idea") + "\t}\n"
  + "\tcountry = {\n" + idea("zz_national_spirit") + "\t}\n"
  + "\thidden_ideas = {\n" + idea("zz_hidden_idea") + "\t}\n"
  + "\tzz_hidden_slot = {\n" + idea("zz_hidden_slot_idea") + "\t}\n"
  + "\tzz_unknown_slot = {\n" + idea("zz_unknown_slot_idea") + "\t}\n"
  + "}\n";

let server;
(async () => {
  try {
    server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
    const BASE = "http://127.0.0.1:" + server.address().port;
    const index = async (root, fresh) => (await fetch(BASE + "/api/mod/index?" + (fresh ? "fresh=1&" : "") + "modPath=" + encodeURIComponent(root))).json();
    const orphans = (j) => (j.problems || []).filter((p) => p.rule === "orphan_spirit").map((p) => p.entityId);

    const mod = path.join(MODS, "law_slots");
    W(mod, "descriptor.mod", 'version="1"\nname="Law Slots"\nsupported_version="1.20.*"\n');
    // the mod's own categories: a slot for the player (Easybuff's cheat slots have this shape) and a hidden one with a slot of its own
    W(mod, "common/idea_tags/zz_cheat.txt", "idea_categories = {\n"
      + "\tzz_cheats = {\n\t\tslot = zz_cheat_slot\n\t\tcost = 0\n\t\tremoval_cost = 0\n\t\tledger = civilian\n\t}\n"
      + "\tzz_hidden_category = {\n\t\thidden = yes\n\t\tslot = zz_hidden_slot\n\t}\n"
      + "}\n");
    W(mod, "common/ideas/zz_ideas.txt", IDEAS);

    console.log("\n-- Mod Health's scan --");
    const j = await index(mod, true);
    rec("the scan answers", Array.isArray(j.problems), j.error);
    const ids = orphans(j);
    for (const id of PICKED) rec(`⭐ ${id}, in a slot the player fills, is not called an orphan`, !ids.includes(id), ids);
    for (const id of CONTROLS) rec(`THE CONTROL: ${id} is still reported`, ids.includes(id), ids);
    rec("…and nothing else is", ids.length === CONTROLS.length, ids);

    console.log("\n-- Home's request: the same rows, and every idea still a Spirit --");
    const h = await index(mod);
    rec("Home is shown the same orphan rows", orphans(h).slice().sort().join() === ids.slice().sort().join(), orphans(h));
    rec("…its warning count is the rows it is shown", h.counts && h.counts.warnings === (h.problems || []).filter((p) => p.severity === "warning").length, h.counts);
    rec("⭐ …and it still counts all 8 ideas as Spirits, laws included, as the National Spirits page lists them", h.counts && h.counts.spirit === 8, h.counts);

    console.log("\n-- a mod whose replace_path unloads the base game's idea_tags does not inherit the base game's law slots --");
    const rp = path.join(MODS, "law_slots_rp");
    W(rp, "descriptor.mod", 'version="1"\nname="Law Slots Replaced"\nreplace_path="common/idea_tags"\nsupported_version="1.20.*"\n');
    W(rp, "common/ideas/zz_ideas.txt", "ideas = {\n\teconomy = {\n" + idea("zz_rp_economy") + "\t}\n}\n");
    const ids2 = orphans(await index(rp, true));
    rec("THE CONTROL: its idea in the base game's economy slot is reported", ids2.includes("zz_rp_economy"), ids2);
  } catch (e) {
    console.error(e);
    fails.push("threw: " + e.message);
  } finally {
    if (server) { try { server.closeAllConnections(); } catch (_) { /* older node */ } server.close(); }
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp: left to the OS */ }
    for (const f of fails) console.log("   FAILED: " + f);
    console.log("\n" + (fails.length ? "FAILED " + fails.length + "/" + checks : "PASSED " + checks + "/" + checks));
    process.exitCode = fails.length || checks < 14 ? 1 : 0;
    setTimeout(() => process.exit(process.exitCode), 300).unref();
  }
})();
