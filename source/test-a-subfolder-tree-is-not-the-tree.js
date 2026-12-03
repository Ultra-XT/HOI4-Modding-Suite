// ⛔ #a-subfolder-tree-is-not-the-tree — A FILE DIRECTLY IN common/national_focus BEATS ONE IN A SUBFOLDER.
//
// Rise of Nations ships its generic tree twice, both `id = generic_focus`, `default = yes`, `country = { factor = 1 }`: the live
// _RON_Generic_DNC.txt and an older copy in "WIP Trees/archive/_RON_Generic.txt". Nova reads subfolders (whether the game does is
// not settled, and that stays as it is); the two tied, the later file won, and the focus page's list gave 434 countries the
// archived tree, which a split and Copy Generic Tree then copied. What this pins, on a RoN-shaped local base mod under an add-on:
//   1. when two files define one tree id, the one directly in the folder is that id's tree everywhere: the list (its generic entry,
//      each country, the history's load_focus_tree), /api/focus/tree-for-country, the split's source, Copy Generic Tree's source;
//      the subfolder's copy is a tree nobody starts with;
//   2. on a tie between two different trees, the one directly in the folder wins — a country's own tree, and the default tree a
//      country falls back to when nothing scores (one fixture each, so a back-out of either rule fails on its own).
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-subfolder-tree-"));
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
const f = (id) => `\tfocus = {\n\t\tid = ${id}\n\t\tx = 0\n\t\ty = 0\n\t\tcost = 10\n\t}\n`;
const tree = (id, rule, def, ids) => `focus_tree = {\n\tid = ${id}\n\tcountry = ${rule}\n\tdefault = ${def ? "yes" : "no"}\n` + ids.map(f).join("") + "}\n";
write(GAME, {
  "hoi4.exe": "not really an exe",
  "common/country_tags/00_countries.txt": ["ABK", "BHU", "HAI"].map((t) => `${t} = "countries/${t}.txt"`).join("\n") + "\n",
  "common/national_focus/generic.txt": tree("generic_focus", "{ factor = 1 }", true, ["vanilla_generic_a"]),
});
const mod = (folder, name, files, deps = []) => write(path.join(MODS, folder), {
  "descriptor.mod": `name="${name}"\nsupported_version="1.*"\n` + (deps.length ? `dependencies={\n${deps.map((d) => `\t"${d}"`).join("\n")}\n}\n` : ""),
  ...files,
});
const LIVE = "common/national_focus/_RON_Generic_DNC.txt";
const ARCHIVE = "common/national_focus/WIP Trees/archive/_RON_Generic.txt";
const RON = mod("ronish", "RoNish", {
  [LIVE]: tree("generic_focus", "{\n\t\tfactor = 1\n\t}", true, ["DNC_open", "DNC_live_only"]),
  [ARCHIVE]: tree("generic_focus", "{\n\t\tfactor = 1\n\t}", true, ["DNC_open", "DNC_archived_only", "DNC_archived_two"]),
  // two trees for Abkhazia that score the same: the one directly in the folder is its tree
  "common/national_focus/ABK.txt": tree("ABK_focus", "{ factor = 0 modifier = { add = 10 tag = ABK } }", false, ["ABK_top_a"]),
  "common/national_focus/WIP Trees/CW/ABK_cw.txt": tree("ABK_cw_focus", "{ factor = 0 modifier = { add = 10 tag = ABK } }", false, ["ABK_cw_a"]),
  "history/countries/HAI - Haiti.txt": "capital = 1\nload_focus_tree = generic_focus\n",
  "localisation/english/ron_l_english.yml": `${BOM}l_english:\n DNC_open:0 "Open"\n DNC_live_only:0 "Live"\n DNC_archived_only:0 "Archived"\n`,
});
fs.appendFileSync(path.join(RON, "descriptor.mod"), 'replace_path="common/national_focus"\n');
const ADDON = mod("ronish_addon", "RoNish addon", {}, ["RoNish"]);
// two default trees that score nothing, one directly in the folder and one in a subfolder that sorts after it
const TIE = mod("default_tie", "Default tie", {
  "common/national_focus/a_default.txt": tree("tie_top", "{ factor = 0 }", true, ["tie_top_a"]),
  "common/national_focus/sub/b_default.txt": tree("tie_sub", "{ factor = 0 }", true, ["tie_sub_a"]),
});
fs.appendFileSync(path.join(TIE, "descriptor.mod"), 'replace_path="common/national_focus"\n');

const { createApp } = require("./server.js");
let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label);
};
const rel = (abs) => path.relative(RON, abs).replace(/\\/g, "/");

(async () => {
  let srv = null;
  try {
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const get = (u, q) => fetch(base + u + "?" + new URLSearchParams(q)).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const post = (u, b) => fetch(base + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));

    console.log("\n1. one tree id in two files: the file directly in the folder is its tree");
    const L = (await get("/api/focus/tree-list", { modPath: ADDON })).body;
    const C = new Map((L.countries || []).map((c) => [c.tag, c]));
    rec("the list's generic entry is generic_focus in _RON_Generic_DNC.txt", L.generic.length === 1 && L.generic[0].relPath === LIVE && L.generic[0].ownFocuses === 2, L.generic);
    rec("Bhutan falls back to it", (C.get("BHU") || {}).kind === "generic" && (C.get("BHU") || {}).relPath === LIVE, C.get("BHU"));
    rec("Haiti's history loads generic_focus: the one in _RON_Generic_DNC.txt", (C.get("HAI") || {}).kind === "loaded" && (C.get("HAI") || {}).relPath === LIVE, C.get("HAI"));
    rec("the archived copy is a tree nobody starts with", (L.others || []).some((o) => o.relPath === ARCHIVE && o.treeId === "generic_focus"), L.others);
    for (const tag of ["BHU", "HAI"]) {
      const one = (await get("/api/focus/tree-for-country", { modPath: ADDON, tag })).body;
      rec(`/api/focus/tree-for-country gives ${tag} the same file`, one && one.tree && rel(one.tree.file) === LIVE, one);
    }
    const pv = (await get("/api/focus/country-own-tree/preview", { modPath: ADDON, tag: "BHU" })).body;
    rec("the split's source is _RON_Generic_DNC.txt", pv.ok && pv.source.relPath === LIVE && pv.ownFocuses === 2, pv);
    const dry = (await post("/api/focus/country-own-tree", { modPath: ADDON, tag: "BHU", keep: [], dryRun: true })).body;
    const copyText = ((dry.files || []).find((x) => /national_focus/.test(x.relPath)) || {}).text || "";
    rec("…and what it would write is that tree: its live focus, not the archived ones", /id = BHU_DNC_live_only\b/.test(copyText) && !/archived/.test(copyText) && /from common\/national_focus\/_RON_Generic_DNC\.txt/.test(copyText.split(/\r?\n/)[0]), copyText.slice(0, 400));
    const cg = (await post("/api/mod/copy-generic-focus-tree", { modPath: ADDON })).body;
    const cgText = cg && cg.focusTreePath && fs.existsSync(cg.focusTreePath) ? fs.readFileSync(cg.focusTreePath, "utf8") : "";
    rec("Copy Generic Tree copies the same tree", cg && cg.ok && cg.renamedFocuses === 2 && /_DNC_live_only\b/.test(cgText) && !/archived/.test(cgText) && /from common\/national_focus\/_RON_Generic_DNC\.txt/.test(cgText.split(/\r?\n/)[0]), cg);

    console.log("\n2. a tie between two trees: the file directly in the folder wins");
    rec("Abkhazia: its tree in ABK.txt, not the one in WIP Trees/CW scoring the same", (C.get("ABK") || {}).kind === "own" && (C.get("ABK") || {}).treeId === "ABK_focus", C.get("ABK"));
    const abk = (await get("/api/focus/tree-for-country", { modPath: ADDON, tag: "ABK" })).body;
    rec("…and the single endpoint agrees", abk && abk.tree && abk.tree.treeId === "ABK_focus", abk);
    const T = (await get("/api/focus/tree-list", { modPath: TIE })).body;
    const tb = (T.countries || []).find((c) => c.tag === "BHU") || {};
    rec("two default trees that score nothing: a country falls back to the one directly in the folder", tb.kind === "generic" && tb.treeId === "tie_top", tb);
    const tt = (await get("/api/focus/tree-for-country", { modPath: TIE, tag: "BHU" })).body;
    rec("…and the single endpoint agrees", tt && tt.tree && tt.tree.treeId === "tie_top", tt);
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    try { if (srv) { srv.closeAllConnections(); srv.close(); } } catch (_) {}
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
