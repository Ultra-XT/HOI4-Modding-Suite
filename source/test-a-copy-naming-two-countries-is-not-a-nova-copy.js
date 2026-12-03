// ⛔ #generic-tree-list — A FILE WITH BHUTAN'S NOVA MARKER IS BHUTAN'S COPY ONLY WHILE ITS COUNTRY BLOCK NAMES BHUTAN AND NO OTHER.
//
// The list's novaCopy says "Nova made this tree for this country, and it is still only that country's": the page then offers
// Back to generic for it. It needs three things — the marker names the country, the country block names that country, and no other
// country. Cutting the last two (`!!t && t.markerTag === x.tag`) failed no test. What this pins: a modder who widened Bhutan's copy
// to Nepal as well (the marker line kept) has no Nova copy any more, for either country; the same file naming Bhutan alone is one.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-two-country-copy-"));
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
const f = (id) => `\tfocus = {\n\t\tid = ${id}\n\t\tx = 0\n\t\ty = 0\n\t\tcost = 10\n\t}\n`;
write(GAME, {
  "hoi4.exe": "not really an exe",
  "common/country_tags/00_countries.txt": ["BHU", "NEP", "GER"].map((t) => `${t} = "countries/${t}.txt"`).join("\n") + "\n",
  "common/national_focus/generic.txt": "focus_tree = {\n\tid = generic_focus\n\tcountry = { factor = 1 }\n\tdefault = yes\n" + f("gen_a") + "}\n",
});
const { createApp, novaCountryCopyMarker, readNovaCountryCopyMarker } = require("./server.js");
const marker = novaCountryCopyMarker({ name: "Bhutan", tag: "BHU", sourceTreeId: "generic_focus", sourceRel: "common/national_focus/generic.txt", date: "2026-11-29" });
const copy = (rule) => `${marker}\nfocus_tree = {\n\tid = BHU_focus\n\tcountry = ${rule}\n\tdefault = no\n` + f("BHU_gen_a") + "}\n";
const mod = (folder, rule) => write(path.join(MODS, folder), {
  "descriptor.mod": `name="${folder}"\nsupported_version="1.*"\n`,
  "common/national_focus/BHU_focus.txt": copy(rule),
});
const WIDENED = mod("widened", "{\n\t\tfactor = 0\n\t\tmodifier = {\n\t\t\tadd = 100\n\t\t\tOR = { tag = BHU tag = NEP }\n\t\t}\n\t}");
const ALONE = mod("alone", "{\n\t\tfactor = 0\n\t\tmodifier = {\n\t\t\tadd = 100\n\t\t\ttag = BHU\n\t\t}\n\t}");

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
    const list = async (m) => new Map((((await (await fetch(`${base}/api/focus/tree-list?` + new URLSearchParams({ modPath: m }))).json()).countries) || []).map((c) => [c.tag, c]));
    rec("the fixture: both files carry Bhutan's marker", (readNovaCountryCopyMarker(fs.readFileSync(path.join(WIDENED, "common", "national_focus", "BHU_focus.txt"), "utf8")) || {}).tag === "BHU"
      && (readNovaCountryCopyMarker(fs.readFileSync(path.join(ALONE, "common", "national_focus", "BHU_focus.txt"), "utf8")) || {}).tag === "BHU");

    const W = await list(WIDENED);
    const wb = W.get("BHU") || {}, wn = W.get("NEP") || {};
    rec("widened to Nepal: Bhutan and Nepal both start with BHU_focus", wb.treeId === "BHU_focus" && wn.treeId === "BHU_focus" && wb.kind === "group", { wb, wn });
    rec("…and it is not Bhutan's Nova copy", wb.novaCopy === false, wb);
    rec("…nor Nepal's", wn.novaCopy === false, wn);

    const A = await list(ALONE);
    const ab = A.get("BHU") || {};
    rec("control: the same file naming Bhutan alone is Bhutan's Nova copy", ab.kind === "own" && ab.treeId === "BHU_focus" && ab.novaCopy === true, ab);
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    try { if (srv) { srv.closeAllConnections(); srv.close(); } } catch (_) {}
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
