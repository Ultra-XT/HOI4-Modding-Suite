// ⛔ #an-ai-only-decision-needs-no-name — A DECISION ONLY THE AI'S COUNTRIES ARE GIVEN IS NEVER ON A PLAYER'S SCREEN, SO MOD
// HEALTH DOES NOT ASK FOR ITS NAME, AND FIX ALL WRITES NONE.
//
// Millennium Dawn drew 447 missing_localization warnings, 311 of them decisions, and most of those sit in categories such as
// AFG_ai_path_category, whose `allowed = { is_ai = yes original_tag = AFG }` is read once at the start of the game: a player's
// country never has them. Each row said "In-game, the ID will be displayed instead of a proper name", which is false for them,
// and Fix all wrote a made-up name ("Afg Rally The Republicans") into the modder's localisation for every one.
//
// Only that exact gate is exempt: `is_ai = yes` as one of the allowed block's own statements, with no `is_ai = no` anywhere in
// it, in the definition the game loads (the mod's own, the base game's, or the mod's file that replaces the base game's at the
// same path). The controls stay reported and fixable: a category with no allowed, an is_ai inside an OR, an allowed that also
// says is_ai = no, a gate that is only a comment, a gate in `visible`, a category defined twice where one definition has no
// gate, one nothing defines, and the base game's AI-only category in a mod whose replace_path unloads the base game's categories.
//
// Through the requests the page sends (public/modhealth.js): GET /api/mod/index?fresh=1&modPath=, and Fix all's
// POST /api/modhealth/fix-batch { modPath, problems } with the rows its isDeterministicFix passes. Binds port 0; its app data
// (testlib-own-app-data.js, first), mods folder, home, game user folder, Documents, an empty Workshop and a stand-in game folder
// are temp folders of its own.
"use strict";
require("./testlib-own-app-data.js"); // FIRST: before anything of Nova's decides where its app data is
const fs = require("fs");
const os = require("os");
const path = require("path");

const ENV = fs.mkdtempSync(path.join(os.tmpdir(), "nova-ai-only-decisions-"));
const MODS = path.join(ENV, "mods");
const GAME = path.join(ENV, "game");
Object.assign(process.env, {
  HOI4_MODS_ROOT: MODS, NOVA_HOME_DIR: path.join(ENV, "home"), HOI4_USER_DIR: path.join(ENV, "hoi4-user"),
  NOVA_DOCUMENTS_DIR: path.join(ENV, "Documents"), HOI4_WORKSHOP_ROOT: path.join(ENV, "workshop"), HOI4_ROOT: GAME,
  NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
for (const d of [MODS, GAME, "home", "hoi4-user", "Documents", "workshop"]) fs.mkdirSync(path.isAbsolute(d) ? d : path.join(ENV, d), { recursive: true });
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const { createApp } = require("./server.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (detail === undefined ? "" : "   " + (typeof detail === "string" ? detail.slice(0, 300) : JSON.stringify(detail).slice(0, 300))));
  if (!ok) fails.push(label);
};
const W = (root, rel, body) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body, "utf8"); };
const ymlKeys = (root) => {
  const out = [];
  const stack = [path.join(root, "localisation")];
  while (stack.length) {
    const cur = stack.pop();
    let ents = [];
    try { ents = fs.readdirSync(cur, { withFileTypes: true }); } catch (_) { continue; }
    for (const e of ents) {
      const full = path.join(cur, e.name);
      if (e.isDirectory()) stack.push(full);
      else if (/\.yml$/i.test(e.name)) for (const m of fs.readFileSync(full, "utf8").matchAll(/^\s*([A-Za-z0-9_.\-]+):\d*\s*"/gm)) out.push(m[1]);
    }
  }
  return out;
};

// The base game's categories: an AI-only one a mod's decisions use, one with no gate that the mod's file at the same path
// replaces with a gated one, and an AI-only one the mod defines a second time elsewhere, with no gate.
W(GAME, "common/decisions/categories/zz_base_cats.txt", "ZZ_base_ai_category = {\n\tallowed = {\n\t\tis_ai = yes\n\t}\n\ticon = generic\n}\n");
W(GAME, "common/decisions/categories/zz_replaced.txt", "ZZ_replaced_category = {\n\ticon = generic\n}\n");
W(GAME, "common/decisions/categories/zz_twice_base.txt", "ZZ_twice_category = {\n\tallowed = { is_ai = yes }\n}\n");

const AI_ONLY = ["ZZ_dec_ai", "ZZ_dec_base_ai", "ZZ_dec_replaced"];
const CONTROLS = ["ZZ_dec_player", "ZZ_dec_or", "ZZ_dec_also_no", "ZZ_dec_comment", "ZZ_dec_visible", "ZZ_dec_twice", "ZZ_dec_undefined"];
const DECISIONS = "ZZ_ai_path_category = {\n\tZZ_dec_ai = { cost = 0 }\n}\n"
  + "ZZ_base_ai_category = {\n\tZZ_dec_base_ai = { cost = 0 }\n}\n"
  + "ZZ_player_category = {\n\tZZ_dec_player = { cost = 0 }\n}\n"
  + "ZZ_or_category = {\n\tZZ_dec_or = { cost = 0 }\n}\n"
  + "ZZ_also_no_category = {\n\tZZ_dec_also_no = { cost = 0 }\n}\n"
  + "ZZ_comment_category = {\n\tZZ_dec_comment = { cost = 0 }\n}\n"
  + "ZZ_visible_category = {\n\tZZ_dec_visible = { cost = 0 }\n}\n"
  + "ZZ_replaced_category = {\n\tZZ_dec_replaced = { cost = 0 }\n}\n"
  + "ZZ_twice_category = {\n\tZZ_dec_twice = { cost = 0 }\n}\n"
  + "ZZ_undefined_category = {\n\tZZ_dec_undefined = { cost = 0 }\n}\n";

let server;
(async () => {
  try {
    server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
    const BASE = "http://127.0.0.1:" + server.address().port;
    const scan = async (root) => (await fetch(BASE + "/api/mod/index?fresh=1&modPath=" + encodeURIComponent(root))).json();
    const missingDecisions = (j) => (j.problems || []).filter((p) => p.rule === "missing_localization" && p.entityType === "decision");

    const mod = path.join(MODS, "ai_only");
    W(mod, "descriptor.mod", 'version="1"\nname="AI Only"\nsupported_version="1.20.*"\n');
    W(mod, "common/decisions/categories/mod_cats.txt", ""
      + "ZZ_ai_path_category = {\n\tallowed = {\n\t\tis_ai = yes\n\t\toriginal_tag = ZZA\n\t}\n\ticon = GFX_decisions_category_political\n\tpriority = 100\n}\n"
      + "ZZ_player_category = {\n\ticon = generic\n}\n"
      + "ZZ_or_category = {\n\tallowed = { OR = { is_ai = yes tag = ZZA } }\n}\n"
      + "ZZ_also_no_category = {\n\tallowed = {\n\t\tis_ai = yes\n\t\tOR = { is_ai = no tag = ZZA }\n\t}\n}\n"
      + "ZZ_comment_category = {\n\tallowed = {\n\t\t# is_ai = yes\n\t\ttag = ZZA\n\t}\n}\n"
      + "ZZ_visible_category = {\n\tvisible = { is_ai = yes }\n}\n"
      + "ZZ_twice_category = {\n\ticon = generic\n}\n");
    // the same relative path as the base game's file: it replaces that file whole, so its gate is the only definition that loads
    W(mod, "common/decisions/categories/zz_replaced.txt", "ZZ_replaced_category = {\n\tallowed = { is_ai = yes }\n\ticon = generic\n}\n");
    W(mod, "common/decisions/zz_decisions.txt", DECISIONS);

    console.log("\n-- a decision in a category only the AI's countries are given needs no name --");
    const j = await scan(mod);
    rec("the scan answers", Array.isArray(j.problems), j.error);
    const rows = missingDecisions(j);
    const ids = rows.map((p) => p.entityId);
    rec("⭐ a decision in the mod's own AI-only category is not reported", !ids.includes("ZZ_dec_ai"), ids);
    rec("⭐ …nor one in the base game's AI-only category", !ids.includes("ZZ_dec_base_ai"), ids);
    rec("⭐ …nor one in a category the mod's file at the base game's path gates, though the base game's file did not", !ids.includes("ZZ_dec_replaced"), ids);
    for (const id of CONTROLS) rec(`THE CONTROL: ${id} is still reported`, ids.includes(id), ids);
    rec("…each as one Fix all may repair", CONTROLS.every((id) => { const p = rows.find((r) => r.entityId === id); return p && p.file && p.autoFix !== false; }), rows);
    rec("…and nothing else is", rows.length === CONTROLS.length, ids);

    console.log("\n-- Fix all writes a name for the controls only --");
    // public/modhealth.js: targets = lastProblems.filter((p) => p.file && isDeterministicFix(p)); missing_localization is in the
    // tier unless the scan set autoFix: false on the row
    const targets = (j.problems || []).filter((p) => p.file && p.rule === "missing_localization" && p.autoFix !== false);
    const res = await (await fetch(BASE + "/api/modhealth/fix-batch", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ modPath: mod, problems: targets }),
    })).json();
    rec("Fix all answers", !res.error, res.error);
    const written = ymlKeys(mod);
    rec("⭐ no name is written for an AI-only decision", !AI_ONLY.some((k) => written.includes(k)), written);
    rec("…and one is written for every control", CONTROLS.every((k) => written.includes(k)), written);

    console.log("\n-- a mod whose replace_path unloads the base game's categories does not inherit the base game's gate --");
    const rp = path.join(MODS, "ai_only_rp");
    W(rp, "descriptor.mod", 'version="1"\nname="AI Only Replaced"\nreplace_path="common/decisions/categories"\nsupported_version="1.20.*"\n');
    W(rp, "common/decisions/zz_decisions.txt", "ZZ_base_ai_category = {\n\tZZ_dec_base_ai_rp = { cost = 0 }\n}\n");
    const ids2 = missingDecisions(await scan(rp)).map((p) => p.entityId);
    rec("THE CONTROL: its decision in that category is reported", ids2.includes("ZZ_dec_base_ai_rp"), ids2);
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
