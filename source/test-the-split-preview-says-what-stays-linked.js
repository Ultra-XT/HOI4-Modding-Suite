// ⛔ #the-split-preview-says-what-stays-linked — THE PREVIEW NAMES THE SHARED TREES THE SPLIT KEEPS WHATEVER THE PAGE KEEPS.
//
// A country's copy of a tree keeps a shared tree (a 🔗 branch) that one of its focuses names — a prerequisite on a shared focus,
// has_completed_focus of one — whatever the page asks to keep, or that focus could never be taken (buildCountryTreeCopy's
// forcedRoots). The POST did; the preview did not say so: for Qatar it answered GCC_the_gcc "yes" and keep-by-default nothing, the
// confirm read "links no shared trees", and the copy linked GCC_the_gcc. What this pins, on a fixture shaped like that:
//   1. the preview's forcedRoots are the POST's, keeping nothing and keeping another root, each root with a note in plain words;
//   2. a root no focus names is not among them; a reference from the tree's header is not counted as one of the country's focuses;
//   3. the preview writes nothing.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-stays-linked-"));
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
const f = (id, body = "") => `\tfocus = {\n\t\tid = ${id}\n\t\tx = 0\n\t\ty = 0\n\t\tcost = 10\n${body}\t}\n`;
const sh = (id, body = "") => `shared_focus = {\n\tid = ${id}\n\tx = 0\n\ty = 5\n\tcost = 5\n${body}}\n`;
write(GAME, {
  "hoi4.exe": "not really an exe",
  "common/country_tags/00_countries.txt": ["QAT", "BHU"].map((t) => `${t} = "countries/${t}.txt"`).join("\n") + "\n",
  "common/national_focus/generic.txt": "focus_tree = {\n\tid = generic_focus\n\tcountry = { factor = 1 }\n\tdefault = yes\n"
    + "\tshared_focus = GCC_the_gcc\n\tshared_focus = EU_root\n\tshared_focus = HDR_root\n"
    + "\tinitial_show_position = { focus = HDR_root }\n"
    + f("gen_a", "\t\tprerequisite = { focus = GCC_child }\n")
    + f("gen_b", "\t\tavailable = { has_completed_focus = GCC_the_gcc }\n\t\tbypass = { has_completed_focus = GCC_child }\n")
    + f("gen_c", "\t\tprerequisite = { focus = gen_a }\n\t\tavailable = { has_completed_focus = GCC_the_gcc }\n")
    + f("gen_d", "\t\trelative_position_id = gen_a\n")
    + "}\n",
  "common/national_focus/shared.txt": sh("GCC_the_gcc") + sh("GCC_child", "\tprerequisite = { focus = GCC_the_gcc }\n") + sh("EU_root") + sh("HDR_root"),
  "localisation/english/countries_l_english.yml": `${BOM}l_english:\n QAT:0 "Qatar"\n BHU:0 "Bhutan"\n`,
});
const M = write(path.join(MODS, "linked"), { "descriptor.mod": `name="Linked"\nsupported_version="1.*"\n` });

const { createApp } = require("./server.js");
let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label);
};
const hashDir = (dir) => {
  const out = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else out.push(path.relative(dir, p) + ":" + crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex")); } };
  walk(dir);
  return out.sort().join("\n");
};

(async () => {
  let srv = null;
  try {
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const get = (u, q) => fetch(base + u + "?" + new URLSearchParams(q)).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const post = (u, b) => fetch(base + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));

    const before = hashDir(M);
    const pv = (await get("/api/focus/country-own-tree/preview", { modPath: M, tag: "QAT" })).body;
    rec("the preview answers for Qatar, keeping nothing by default", pv && pv.ok === true && Array.isArray(pv.keepByDefault) && pv.keepByDefault.length === 0, pv);
    const forced = (pv && pv.forcedRoots) || [];
    console.log("\n1. the preview's forcedRoots are the POST's");
    rec("the preview names GCC_the_gcc and HDR_root, nothing else", JSON.stringify(forced.map((r) => r.rootId).sort()) === '["GCC_the_gcc","HDR_root"]', forced);
    const gcc = forced.find((r) => r.rootId === "GCC_the_gcc") || {};
    rec("…GCC_the_gcc with its note: three of Qatar's focuses need focuses from it", gcc.note === "GCC_the_gcc stays linked: 3 of Qatar's focuses need focuses from it.", gcc);
    rec("…and the references that keep it", Array.isArray(gcc.refs) && gcc.refs.length === 4 && gcc.refs.every((x) => ["gen_a", "gen_b", "gen_c"].includes(x.in)), gcc.refs);
    const hdr = forced.find((r) => r.rootId === "HDR_root") || {};
    rec("a reference from the tree's header is not one of Qatar's focuses", hdr.note === "HDR_root stays linked: the tree's header points at focuses from it.", hdr);
    const none = (await post("/api/focus/country-own-tree", { modPath: M, tag: "QAT", keep: [], dryRun: true })).body;
    rec("the POST keeping nothing keeps the same roots, with the same words", none && none.ok && JSON.stringify(none.forcedRoots) === JSON.stringify(forced), { post: none && none.forcedRoots, preview: forced });
    rec("…and its copy links them, and not EU_root", none && none.files && (() => { const t = none.files.find((x) => /national_focus/.test(x.relPath)).text; return /shared_focus = GCC_the_gcc/.test(t) && /shared_focus = HDR_root/.test(t) && !/shared_focus = EU_root/.test(t); })(), none && none.files);
    const eu = (await post("/api/focus/country-own-tree", { modPath: M, tag: "QAT", keep: ["EU_root"], dryRun: true })).body;
    rec("the POST keeping EU_root: the same forced roots, and EU_root kept as asked", eu && eu.ok && JSON.stringify(eu.forcedRoots) === JSON.stringify(forced) && eu.keptRoots.includes("EU_root"), eu && { forcedRoots: eu.forcedRoots, keptRoots: eu.keptRoots });

    console.log("\n2. a root no focus names is not kept anyway");
    rec("EU_root is not among them", !forced.some((r) => r.rootId === "EU_root"));

    console.log("\n3. the preview writes nothing");
    rec("the mod is as it was", hashDir(M) === before);
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    try { if (srv) { srv.closeAllConnections(); srv.close(); } } catch (_) {}
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
