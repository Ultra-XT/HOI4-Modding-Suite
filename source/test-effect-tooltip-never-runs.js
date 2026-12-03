// ⛔ #effect-tooltip-never-runs — WHAT IS INSIDE AN effect_tooltip IS SHOWN, NEVER RUN: THE allow_branch JUDGE AND THE SPLIT'S
// NOTES DO NOT COUNT IT.
//
// The judge walks from the top of a file to a line (abSetterState) to say whether it runs for a country. effect_tooltip was taken
// for a chance ("maybe"), so the base game's load_focus_tree inside one (JUNO_brazil_events.73, events/TOA_Brazil.txt) was named in
// the split's notes for all 280 countries on the generic tree, and a flag set only inside one could open a shared tree.
// custom_effect_tooltip, which takes a localisation key, was taken for a wrapper of effects that run. What this pins, through the
// split preview (what the page asks):
//   1. a shared tree whose flag is set for Bhutan only inside an effect_tooltip: "no"; the same flag set beside it for real: "yes";
//   2. a flag set inside a custom_effect_tooltip block is not taken as set: not "yes";
//   3. the notes name an event whose option gives the generic tree back, and not one where that line sits in an effect_tooltip.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-effect-tooltip-"));
const GAME = path.join(ROOT, "game");
const MODS = path.join(ROOT, "mods");
const WORKSHOP = path.join(ROOT, "workshop", "content", "394360");
for (const d of [GAME, MODS, WORKSHOP]) fs.mkdirSync(d, { recursive: true });
process.env.HOI4_ROOT = GAME;
process.env.HOI4_MODS_ROOT = MODS;
process.env.HOI4_WORKSHOP_ROOT = WORKSHOP;
const write = (dir, files) => {
  for (const [rel, body] of Object.entries(files)) {
    const p = path.join(dir, ...rel.split("/"));
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, body);
  }
  return dir;
};
const BOM = String.fromCharCode(0xfeff);
const sh = (id, flag, y) => `shared_focus = {\n\tid = ${id}\n\tallow_branch = { has_country_flag = ${flag} }\n\tx = 0\n\ty = ${y}\n\tcost = 5\n}\n`;
write(GAME, {
  "hoi4.exe": "not really an exe",
  "common/country_tags/00_countries.txt": ["BHU", "NEP"].map((t) => `${t} = "countries/${t}.txt"`).join("\n") + "\n",
  "common/national_focus/generic.txt": "focus_tree = {\n\tid = generic_focus\n\tcountry = { factor = 1 }\n\tdefault = yes\n"
    + "\tshared_focus = SH_tip\n\tshared_focus = SH_real\n\tshared_focus = SH_custom\n"
    + "\tfocus = {\n\t\tid = gen_a\n\t\tx = 0\n\t\ty = 0\n\t\tcost = 10\n\t}\n}\n",
  "common/national_focus/shared.txt": sh("SH_tip", "flag_in_a_tooltip", 3) + sh("SH_real", "flag_set_for_real", 4) + sh("SH_custom", "flag_in_a_custom_tooltip", 5),
  "common/on_actions/bhu_start.txt": "on_actions = {\n\ton_startup = {\n\t\teffect = {\n\t\t\tBHU = {\n"
    + "\t\t\t\teffect_tooltip = {\n\t\t\t\t\tset_country_flag = flag_in_a_tooltip\n\t\t\t\t}\n"
    + "\t\t\t\tset_country_flag = flag_set_for_real\n"
    + "\t\t\t\tcustom_effect_tooltip = {\n\t\t\t\t\tset_country_flag = flag_in_a_custom_tooltip\n\t\t\t\t}\n"
    + "\t\t\t}\n\t\t}\n\t}\n}\n",
  "events/give_back.txt": "add_namespace = give_back\n"
    + "country_event = {\n\tid = give_back.1\n\tis_triggered_only = yes\n\toption = {\n\t\teffect_tooltip = {\n\t\t\tload_focus_tree = generic_focus\n\t\t}\n\t}\n}\n"
    + "country_event = {\n\tid = give_back.2\n\tis_triggered_only = yes\n\toption = {\n\t\tload_focus_tree = generic_focus\n\t}\n}\n",
  "localisation/english/countries_l_english.yml": `${BOM}l_english:\n BHU:0 "Bhutan"\n NEP:0 "Nepal"\n`,
});
const M = write(path.join(MODS, "tooltips"), { "descriptor.mod": `name="Tooltips"\nsupported_version="1.*"\n` });

const { createApp } = require("./server.js");
let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label);
};

(async () => {
  let srv = null;
  try {
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const get = (u, q) => fetch(base + u + "?" + new URLSearchParams(q)).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const pv = (await get("/api/focus/country-own-tree/preview", { modPath: M, tag: "BHU" })).body || {};
    rec("the split preview answers for Bhutan", pv.ok === true && Array.isArray(pv.branches), pv);
    const br = new Map((pv.branches || []).map((b) => [b.rootId, b]));
    const v = (id) => (br.get(id) || {}).verdict;

    console.log("\n1. a flag set only inside an effect_tooltip is never set");
    rec("SH_tip (its flag set only in an effect_tooltip): no", v("SH_tip") === "no", br.get("SH_tip"));
    rec("SH_real (its flag set beside it, for real): yes", v("SH_real") === "yes", br.get("SH_real"));

    console.log("\n2. a custom_effect_tooltip block is no wrapper of effects");
    rec("SH_custom (its flag set inside a custom_effect_tooltip block): not yes", !!v("SH_custom") && v("SH_custom") !== "yes", br.get("SH_custom"));

    console.log("\n3. the notes");
    const load = (pv.notes || []).find((x) => x.kind === "load_focus_tree");
    rec("a note names the event whose option gives the generic tree back", !!load && /give_back\.2/.test(load.text), pv.notes);
    rec("…and not the one where that line is inside an effect_tooltip", !!load && !/give_back\.1/.test(load.text), load);
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    try { if (srv) { srv.closeAllConnections(); srv.close(); } } catch (_) {}
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
