// ⛔ #a-debug-decision-needs-no-name — A DECISION ONLY DEBUG MODE SHOWS IS NEVER ON A PLAYER'S SCREEN, SO MOD HEALTH DOES NOT ASK
// FOR ITS NAME, AND FIX ALL WRITES NONE.
//
// `is_debug = yes` holds only in a game started with -debug (the game's documentation/triggers_documentation.md). Paradox ships 257
// decisions gated that way with no name: a mod carrying the base game's common/decisions got 329 "missing name" warnings, 257 of them
// these (154 through their category's allowed or visible — debug_decisions, NOR_debug_decisions_category, … — and 103 through their
// own visible), and Fix all wrote a made-up name for every one (" DEBUG_MUN_show_skoda:0 "DEBUG MUN Show Skoda""). The Road to 56
// drew 253 of its 454. Measured 2026-12-01 at 98532b61.
//
// Only that exact gate is exempt: `is_debug = yes` as one of the own statements of the category's or the decision's `allowed` or
// `visible`, in every definition of the category the game loads (the mod's own, the base game's, or the mod's file that replaces
// the base game's at the same path). The controls stay reported and fixable: an is_debug inside an OR or a NOT, `is_debug = no`, a
// gate that is only a comment, a category defined twice where one definition has no gate, a gate in the decision's `available`
// (a greyed-out decision is still on screen), a `visible` written twice, an is_debug in an effect's limit, a decision with no gate
// at all, and the base game's debug category in a mod whose replace_path unloads the base game's categories.
//
// Through the requests the page sends (public/modhealth.js): GET /api/mod/index?fresh=1&modPath=, and Fix all's
// POST /api/modhealth/fix-batch { modPath, problems } with the rows its isDeterministicFix passes, read from the page's own source.
// Binds port 0. Its app data, mods folder, home, game user folder, Documents, an empty Workshop and a stand-in game folder are temp
// folders of its own.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-debugdec-"));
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
const hashTree = (root) => {
  const out = {};
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else out[path.relative(root, p)] = crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex");
    }
  };
  walk(root);
  return JSON.stringify(out);
};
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
// the page's own Fix all tier, read from its source, so this sends what the page sends
const { isDeterministicFix } = (() => {
  const src = fs.readFileSync(path.join(__dirname, "public", "modhealth.js"), "utf8");
  const a = src.indexOf("const DETERMINISTIC_FIXES = {");
  const b = src.indexOf("const LOC_ONLY_FIXES");
  if (a < 0 || b < a) throw new Error("the page's DETERMINISTIC_FIXES block was not found");
  // eslint-disable-next-line no-new-func
  return new Function(src.slice(a, b) + "\nreturn { isDeterministicFix };")();
})();

// The base game's own: a debug category, the shape of its debug_decisions (visible = { is_debug = yes is_ai = no OR = { … } }).
W(GAME, "common/decisions/categories/zz_base_cats.txt",
  "ZZ_base_debug_category = {\n\ticon = generic_research\n\tvisible = {\n\t\tis_debug = yes\n\t\tis_ai = no\n\t\tOR = {\n\t\t\tAND = { has_country_flag = zz_flag tag = ZZA }\n\t\t\tNOT = { tag = ZZA }\n\t\t}\n\t}\n\tpriority = 6\n}\n");

const DEBUG_ONLY = ["ZZ_dec_in_debug_allowed", "ZZ_dec_in_debug_visible", "ZZ_dec_in_base_debug", "ZZ_dec_own_visible", "ZZ_dec_own_allowed"];
const CONTROLS = ["ZZ_dec_in_or", "ZZ_dec_in_not", "ZZ_dec_in_no", "ZZ_dec_in_comment", "ZZ_dec_in_twice",
  "ZZ_dec_own_available", "ZZ_dec_own_or", "ZZ_dec_own_twice", "ZZ_dec_own_limit", "ZZ_dec_plain"];
const CATEGORIES = ""
  + "ZZ_debug_allowed_category = {\n\tallowed = {\n\t\tis_debug = yes\n\t\ttag = ZZA\n\t}\n}\n"
  + "ZZ_debug_visible_category = {\n\tpriority = 1000\n\tvisible = { is_debug = yes }\n\tallowed = { original_tag = ZZA }\n}\n"
  + "ZZ_or_category = {\n\tvisible = { OR = { is_debug = yes tag = ZZA } }\n}\n"
  + "ZZ_not_category = {\n\tvisible = { NOT = { is_debug = yes } }\n}\n"
  + "ZZ_no_category = {\n\tvisible = { is_debug = no }\n}\n"
  + "ZZ_comment_category = {\n\tvisible = {\n\t\t# is_debug = yes\n\t\ttag = ZZA\n\t}\n}\n"
  + "ZZ_twice_category = {\n\tvisible = { is_debug = yes }\n}\n"
  + "ZZ_plain_category = {\n\ticon = generic\n}\n";
const DECISIONS = ""
  + "ZZ_debug_allowed_category = {\n\tZZ_dec_in_debug_allowed = { cost = 0 }\n}\n"
  + "ZZ_debug_visible_category = {\n\tZZ_dec_in_debug_visible = { cost = 0 }\n}\n"
  + "ZZ_base_debug_category = {\n\tZZ_dec_in_base_debug = { cost = 0 }\n}\n"
  + "ZZ_or_category = {\n\tZZ_dec_in_or = { cost = 0 }\n}\n"
  + "ZZ_not_category = {\n\tZZ_dec_in_not = { cost = 0 }\n}\n"
  + "ZZ_no_category = {\n\tZZ_dec_in_no = { cost = 0 }\n}\n"
  + "ZZ_comment_category = {\n\tZZ_dec_in_comment = { cost = 0 }\n}\n"
  + "ZZ_twice_category = {\n\tZZ_dec_in_twice = { cost = 0 }\n}\n"
  + "ZZ_plain_category = {\n"
  + "\tZZ_dec_own_visible = {\n\t\tpriority = 1000\n\t\tvisible = {\n\t\t\tis_debug = yes\n\t\t}\n\t\tcomplete_effect = { add_political_power = 10 }\n\t}\n"
  + "\tZZ_dec_own_allowed = {\n\t\tallowed = { is_debug = yes}\n\t}\n"
  + "\tZZ_dec_own_available = {\n\t\tavailable = { is_debug = yes }\n\t}\n"
  + "\tZZ_dec_own_or = {\n\t\tvisible = { OR = { is_debug = yes has_country_flag = zz_flag } }\n\t}\n"
  + "\tZZ_dec_own_twice = {\n\t\tvisible = { is_debug = yes }\n\t\tvisible = { tag = ZZA }\n\t}\n"
  + "\tZZ_dec_own_limit = {\n\t\tcomplete_effect = {\n\t\t\tif = {\n\t\t\t\tlimit = { is_debug = yes }\n\t\t\t\tadd_political_power = 10\n\t\t\t}\n\t\t}\n\t}\n"
  + "\tZZ_dec_plain = { cost = 0 }\n"
  + "}\n";

let server;
(async () => {
  try {
    server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
    const BASE = "http://127.0.0.1:" + server.address().port;
    const scan = async (root) => (await fetch(BASE + "/api/mod/index?fresh=1&modPath=" + encodeURIComponent(root))).json();
    const decisionRows = (j) => (j.problems || []).filter((p) => p.rule === "missing_localization" && p.entityType === "decision");

    const mod = path.join(MODS, "debug_only");
    W(mod, "descriptor.mod", 'version="1"\nname="Debug Only"\nsupported_version="1.20.*"\n');
    W(mod, "common/decisions/categories/zz_cats.txt", CATEGORIES);
    // a second definition of ZZ_twice_category, with no gate, in another file
    W(mod, "common/decisions/categories/zz_cats_again.txt", "ZZ_twice_category = {\n\ticon = generic\n}\n");
    W(mod, "common/decisions/zz_decisions.txt", DECISIONS);
    W(mod, "localisation/english/zz_debug_l_english.yml", "﻿l_english:\n zz_unrelated_key:0 \"Unrelated\"\n");

    console.log("\n-- a decision only debug mode shows needs no name --");
    const j = await scan(mod);
    rec("the scan answers", Array.isArray(j.problems), j.error);
    const ids = decisionRows(j).map((p) => p.entityId);
    for (const id of DEBUG_ONLY) rec(`⭐ ${id} is not reported`, !ids.includes(id), ids);
    for (const id of CONTROLS) rec(`THE CONTROL: ${id} is still reported`, ids.includes(id), ids);
    rec("…each as one Fix all may repair", CONTROLS.every((id) => { const p = decisionRows(j).find((r) => r.entityId === id); return p && isDeterministicFix(p); }), decisionRows(j));
    rec("…and nothing else is", ids.length === CONTROLS.length, ids);

    console.log("\n-- Fix all writes a name for the controls only, once --");
    const targets = (j.problems || []).filter((p) => p.file && isDeterministicFix(p));
    const res = await (await fetch(BASE + "/api/modhealth/fix-batch", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ modPath: mod, problems: targets }),
    })).json();
    rec("Fix all answers", !res.error && res.fixed === CONTROLS.length, res);
    const written = ymlKeys(mod);
    rec("⭐ no name is written for a debug-only decision", !DEBUG_ONLY.some((k) => written.includes(k)), written);
    rec("…and one is written for every control", CONTROLS.every((k) => written.includes(k)), written);
    const after = await scan(mod);
    rec("after Fix all no decision is called nameless", decisionRows(after).length === 0, decisionRows(after).map((p) => p.entityId));
    const hash = hashTree(mod);
    const again = (after.problems || []).filter((p) => p.file && isDeterministicFix(p));
    if (again.length) {
      await fetch(BASE + "/api/modhealth/fix-batch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ modPath: mod, problems: again }) });
    }
    rec("…and a second Fix all changes no file", hashTree(mod) === hash, again.map((p) => p.rule + " " + p.entityId));

    console.log("\n-- a mod whose replace_path unloads the base game's categories does not inherit the base game's gate --");
    const rp = path.join(MODS, "debug_only_rp");
    W(rp, "descriptor.mod", 'version="1"\nname="Debug Only Replaced"\nreplace_path="common/decisions/categories"\nsupported_version="1.20.*"\n');
    W(rp, "common/decisions/zz_decisions.txt", "ZZ_base_debug_category = {\n\tZZ_dec_base_debug_rp = { cost = 0 }\n}\n");
    const ids2 = decisionRows(await scan(rp)).map((p) => p.entityId);
    rec("THE CONTROL: its decision in that category is reported", ids2.includes("ZZ_dec_base_debug_rp"), ids2);
  } catch (e) {
    console.error(e);
    fails.push("threw: " + e.message);
  } finally {
    if (server) { try { server.closeAllConnections(); } catch (_) { /* older node */ } server.close(); }
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp: left to the OS */ }
    for (const f of fails) console.log("   FAILED: " + f);
    console.log("\n" + (fails.length ? "FAILED " + fails.length + "/" + checks : "PASSED " + checks + "/" + checks));
    process.exitCode = fails.length || checks < 24 ? 1 : 0;
    setTimeout(() => process.exit(process.exitCode), 300).unref();
  }
})();
