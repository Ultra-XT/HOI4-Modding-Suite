// ⛔ #a-decision-named-by-its-name-key — A DECISION THAT DECLARES `name = KEY` IS SHOWN UNDER THAT KEY, SO MOD HEALTH TESTS THAT
// KEY, AND FIX ALL WRITES THAT KEY, NOT THE DECISION'S ID.
//
// scanDecisions recorded no ownName, while RULE 3 tests e.ownName for every entity it judges (#missing-loc-ignores-own-name): the
// key the game reads. So a decision named through its own `name =` was called nameless ("In-game, the ID will be displayed instead
// of a proper name"), and Fix all wrote a line for the id, which the game never reads. Measured 2026-12-01 at 98532b61: 44 of
// Millennium Dawn's 50 nameless-decision rows (heavy_industry_project4 = { name = heavy_industry_project … }, which MD localises),
// and 51 of the 329 of the base game's common/decisions copied as a mod — 43 by a key the base game localises
// (CZE_fortify_the_polish_border_no_72 is `name = CZE_fortify_the_polish_border_with_72`), 8 by a quoted text.
//
// Pinned through the requests the Mod Health page sends (public/modhealth.js): GET /api/mod/index?fresh=1&modPath=, Fix all's
// POST /api/modhealth/fix-batch { modPath, problems } with the rows its isDeterministicFix passes (read from the page's own source),
// and the card's POST /api/modhealth/fix { modPath, problem, apiKey }:
//   · not reported: a decision whose `name =` key has text, bare or quoted, and one whose name is a quoted text;
//   · reported under the KEY it declares, when that key has no text — and Fix all and the card write that key, not the id;
//   · THE CONTROLS: a decision with no `name =` is reported under its id, and so is one whose only `name =` sits inside an effect
//     (add_tech_bonus = { name = … }), which names the bonus, not the decision;
//   · after Fix all no decision row is left, and a second Fix all changes no file.
// Binds port 0. Its app data, mods folder, home, game user folder, Documents, an empty Workshop and a stand-in game folder are
// temp folders of its own.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-decname-"));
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

const NOT_REPORTED = ["ZZ_dec_named", "ZZ_dec_quoted_key", "ZZ_dec_literal"];
const CONTROLS = ["ZZ_dec_plain", "ZZ_dec_nested"];
const DECISIONS = "ZZ_names_category = {\n"
  + "\tZZ_dec_named = {\n\t\tname = ZZ_shown_name\n\t\ticon = generic\n\t\tcost = 10\n\t}\n"
  + "\tZZ_dec_quoted_key = {\n\t\tname = \"ZZ_shown_quoted\"\n\t\tcost = 10\n\t}\n"
  + "\tZZ_dec_literal = {\n\t\tname = \"Raise the Banner\"\n\t\tcost = 10\n\t}\n"
  + "\tZZ_dec_named_unwritten = {\n\t\tname = ZZ_name_nobody_wrote\n\t\tcost = 10\n\t}\n"
  + "\tZZ_dec_plain = {\n\t\tcost = 10\n\t}\n"
  + "\tZZ_dec_nested = {\n\t\tcost = 10\n\t\tcomplete_effect = {\n\t\t\tadd_tech_bonus = {\n\t\t\t\tname = ZZ_shown_name\n\t\t\t\tbonus = 0.5\n\t\t\t\tcategory = industry\n\t\t\t}\n\t\t}\n\t}\n"
  + "}\n";

let server;
(async () => {
  try {
    server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
    const BASE = "http://127.0.0.1:" + server.address().port;
    const scan = async (root) => (await fetch(BASE + "/api/mod/index?fresh=1&modPath=" + encodeURIComponent(root))).json();
    const post = async (ep, body) => (await fetch(BASE + ep, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
    const decisionRows = (j) => (j.problems || []).filter((p) => p.rule === "missing_localization" && p.entityType === "decision");

    const mod = path.join(MODS, "decnames");
    W(mod, "descriptor.mod", 'version="1"\nname="Decision Names"\nsupported_version="1.20.*"\n');
    W(mod, "common/decisions/categories/zz_cats.txt", "ZZ_names_category = {\n\ticon = generic\n}\n");
    W(mod, "common/decisions/zz_decisions.txt", DECISIONS);
    W(mod, "localisation/english/zz_names_l_english.yml", "﻿l_english:\n ZZ_names_category:0 \"Names\"\n ZZ_shown_name:0 \"Shown Name\"\n ZZ_shown_quoted:0 \"Shown Quoted\"\n");

    console.log("\n-- what the scan reports --");
    const j = await scan(mod);
    rec("the scan answers", Array.isArray(j.problems), j.error);
    const rows = decisionRows(j);
    const ids = rows.map((p) => p.entityId);
    for (const id of NOT_REPORTED) rec(`⭐ ${id} is not called nameless: its name = has a name`, !ids.includes(id), ids);
    const unwritten = rows.find((p) => p.entityId === "ZZ_dec_named_unwritten");
    rec("⭐ a decision whose name = key has no text is reported under THAT key", !!unwritten && unwritten.locKey === "ZZ_name_nobody_wrote", unwritten);
    rec("…and its message names the key it declares", !!unwritten && /declares name = ZZ_name_nobody_wrote/.test(unwritten.message), unwritten && unwritten.message);
    for (const id of CONTROLS) {
      const p = rows.find((r) => r.entityId === id);
      rec(`THE CONTROL: ${id} is still reported, under its id`, !!p && p.locKey === id, p);
    }
    rec("…and nothing else is", rows.length === CONTROLS.length + 1, ids);

    console.log("\n-- the card writes the key the game reads --");
    if (unwritten) {
      const r = await post("/api/modhealth/fix", { modPath: mod, problem: unwritten, apiKey: "" });
      rec("the card's fix is done", r.ok === true, r);
      const keys = ymlKeys(mod);
      rec("⭐ it wrote ZZ_name_nobody_wrote", keys.includes("ZZ_name_nobody_wrote"), keys);
      rec("…and not the id, which the game never reads", !keys.includes("ZZ_dec_named_unwritten"), keys);
    }

    console.log("\n-- Fix all writes a name for the controls only, and once --");
    const before = await scan(mod);
    const targets = (before.problems || []).filter((p) => p.file && isDeterministicFix(p));
    rec("the page's Fix all tier holds the two controls", targets.filter((p) => p.rule === "missing_localization").map((p) => p.entityId).sort().join() === CONTROLS.slice().sort().join(),
      targets.map((p) => p.entityId));
    const res = await post("/api/modhealth/fix-batch", { modPath: mod, problems: targets });
    rec("Fix all answers", !res.error && res.fixed >= 2, res);
    const written = ymlKeys(mod);
    rec("⭐ no name is written for a decision named through its name =", !NOT_REPORTED.some((k) => written.includes(k)) && !written.includes("ZZ_dec_named_unwritten"), written);
    rec("…and one is written for every control", CONTROLS.every((k) => written.includes(k)), written);
    const after = await scan(mod);
    rec("after Fix all, no decision is called nameless", decisionRows(after).length === 0, decisionRows(after).map((p) => p.entityId));
    const hash = hashTree(mod);
    const again = (after.problems || []).filter((p) => p.file && isDeterministicFix(p));
    if (again.length) await post("/api/modhealth/fix-batch", { modPath: mod, problems: again });
    rec("…and a second Fix all changes no file", hashTree(mod) === hash, again.map((p) => p.rule + " " + p.entityId));
  } catch (e) {
    console.error(e);
    fails.push("threw: " + e.message);
  } finally {
    if (server) { try { server.closeAllConnections(); } catch (_) { /* older node */ } server.close(); }
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp: left to the OS */ }
    for (const f of fails) console.log("   FAILED: " + f);
    console.log("\n" + (fails.length ? "FAILED " + fails.length + "/" + checks : "PASSED " + checks + "/" + checks));
    process.exitCode = fails.length || checks < 18 ? 1 : 0;
    setTimeout(() => process.exit(process.exitCode), 300).unref();
  }
})();
