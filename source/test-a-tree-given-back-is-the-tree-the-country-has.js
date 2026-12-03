// ⛔ #a-tree-given-back-is-the-tree-it-has — "BACK TO THE GENERIC TREE" ONLY FOR THE TREE THE COUNTRY STARTS WITH BY ITS RULE.
//
// /api/focus/country-own-tree/unassign (and its preview) asked only that the tree's country block name the country and no other.
// It answered ok and wrote the file for (a) a tree the country does not start with — Bhutan's spare tree scoring 2, where its own
// scores 10 — and (b) a tree its history loads with load_focus_tree, which the game uses whatever the tree's rule says. Either way
// the country kept its tree: a save reported green for a change the game ignores. What this pins:
//   (a) refused, naming the tree it does start with; the file untouched; the list unchanged;
//   (b) refused, naming the history file and its load_focus_tree line; the file untouched;
//   the preview refuses both with the same words; and the tree it does start with by its rule is still given back (ok), also when
//   another country's history loads that same tree.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-tree-given-back-"));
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
const tree = (id, rule, ids) => `focus_tree = {\n\tid = ${id}\n\tcountry = ${rule}\n\tdefault = no\n` + ids.map(f).join("") + "}\n";
const names = (tag, score) => `{ factor = 0 modifier = { add = ${score} tag = ${tag} } }`;
write(GAME, {
  "hoi4.exe": "not really an exe",
  "common/country_tags/00_countries.txt": ["BHU", "NEP", "GER"].map((t) => `${t} = "countries/${t}.txt"`).join("\n") + "\n",
  "common/national_focus/generic.txt": "focus_tree = {\n\tid = generic_focus\n\tcountry = { factor = 1 }\n\tdefault = yes\n" + f("gen_a") + "}\n",
  "localisation/english/countries_l_english.yml": `${BOM}l_english:\n BHU:0 "Bhutan"\n NEP:0 "Nepal"\n GER:0 "Germany"\n`,
});
const mod = (folder, files) => write(path.join(MODS, folder), { "descriptor.mod": `name="${folder}"\nsupported_version="1.*"\n`, ...files });
const OWN = "common/national_focus/BHU_own.txt", SPARE = "common/national_focus/BHU_spare.txt", NEPF = "common/national_focus/NEP_own.txt";
const M = mod("given_back", {
  [OWN]: tree("BHU_own", names("BHU", 10), ["BHU_own_a"]),
  [SPARE]: tree("BHU_spare", names("BHU", 2), ["BHU_spare_a"]),
  [NEPF]: tree("NEP_own", names("NEP", 10), ["NEP_own_a"]),
  "history/countries/NEP - Nepal.txt": "capital = 1\nload_focus_tree = NEP_own   # Nepal's tree\n1939.1.1 = {\n\tload_focus_tree = generic_focus\n}\n",
});
// a tree naming only Bhutan, which Germany's history also loads: Bhutan starts with it by its rule, and may give it back
const GRP = mod("given_back_group", {
  "common/national_focus/BHU_g.txt": tree("BHU_g", names("BHU", 10), ["BHU_g_a"]),
  "history/countries/GER - Germany.txt": "capital = 1\nload_focus_tree = BHU_g\n",
});

const { createApp } = require("./server.js");
let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label);
};
const bytes = (dir, rel) => fs.readFileSync(path.join(dir, ...rel.split("/")), "utf8");

(async () => {
  let srv = null;
  try {
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const get = (u, q) => fetch(base + u + "?" + new URLSearchParams(q)).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const post = (u, b) => fetch(base + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const country = async (m, tag) => ((await get("/api/focus/tree-list", { modPath: m })).body.countries || []).find((c) => c.tag === tag) || {};
    // what the page sends: the country's tag and the tree file's path in the mod
    const ask = async (m, tag, relPath) => ({
      preview: await get("/api/focus/country-own-tree/unassign-preview", { modPath: m, tag, relPath }),
      post: await post("/api/focus/country-own-tree/unassign", { modPath: m, tag, relPath }),
    });

    const b0 = await country(M, "BHU"), n0 = await country(M, "NEP");
    rec("the fixture: Bhutan starts with its own tree BHU_own, Nepal with NEP_own through its history", b0.kind === "own" && b0.treeId === "BHU_own" && n0.kind === "loaded" && n0.treeId === "NEP_own", { b0, n0 });

    console.log("\n(a) a tree the country does not start with");
    const spareBefore = bytes(M, SPARE);
    const a = await ask(M, "BHU", SPARE);
    rec("the unassign is refused, in words naming the tree it does start with", a.post.status === 400 && a.post.body.ok === false
      && /Bhutan \(BHU\) does not start with BHU_spare/.test(a.post.body.error) && /its own tree BHU_own \(BHU_own\.txt\)/.test(a.post.body.error), a.post.body);
    rec("…the file is as it was", bytes(M, SPARE) === spareBefore);
    rec("…and Bhutan still starts with BHU_own", (await country(M, "BHU")).treeId === "BHU_own");
    rec("the preview says the same, before the page asks", a.preview.status === 400 && a.preview.body.error === a.post.body.error, a.preview.body);

    console.log("\n(b) a tree the country's history loads");
    const nepBefore = bytes(M, NEPF);
    const b = await ask(M, "NEP", NEPF);
    rec("the unassign is refused, naming the history file and its load_focus_tree line", b.post.status === 400 && b.post.body.ok === false
      && /Nepal \(NEP\) starts with NEP_own because its history, history\/countries\/NEP - Nepal\.txt, loads it on line 2 \(load_focus_tree = NEP_own   # Nepal's tree\)/.test(b.post.body.error)
      && /change that line first/.test(b.post.body.error), b.post.body);
    rec("…the file is as it was", bytes(M, NEPF) === nepBefore);
    rec("…and Nepal still starts with NEP_own", (await country(M, "NEP")).treeId === "NEP_own");
    rec("the preview says the same", b.preview.status === 400 && b.preview.body.error === b.post.body.error, b.preview.body);

    console.log("\nthe tree the country starts with by its rule is still given back");
    const g = await ask(GRP, "BHU", "common/national_focus/BHU_g.txt");
    rec("…when another country's history loads that same tree (Germany): the preview and the unassign answer ok", g.preview.status === 200 && g.preview.body.ok && g.post.status === 200 && g.post.body.ok, g);
    rec("…and Bhutan falls back to the generic tree, Germany keeps BHU_g", (await country(GRP, "BHU")).kind === "generic" && (await country(GRP, "GER")).treeId === "BHU_g");
    const o = await ask(M, "BHU", OWN);
    rec("Bhutan's own tree BHU_own: the preview and the unassign answer ok", o.preview.status === 200 && o.preview.body.ok && o.post.status === 200 && o.post.body.ok && JSON.stringify(o.post.body.written) === JSON.stringify([OWN]), o);
    rec("…and Bhutan now starts with the tree that scored next, BHU_spare", (await country(M, "BHU")).treeId === "BHU_spare");
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    try { if (srv) { srv.closeAllConnections(); srv.close(); } } catch (_) {}
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
