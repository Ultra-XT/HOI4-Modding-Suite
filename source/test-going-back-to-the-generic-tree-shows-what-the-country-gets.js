// ⛔ #going-back-shows-what-the-country-gets — "+ NEW TREE > 🌐 GENERIC TREE" SHOWS THE TREE THE COUNTRY WILL START WITH, BEFORE SAVE.
//
// The owner: "if he wants to turn back to generic, he has to click on new tree, and click generic tree, and saving it". Between the
// click and Save the focus page shows the tree the country WILL start with once its own tree names nobody, as the country will see
// it, and nothing is written. GET /api/focus/country-own-tree/unassign-preview answers that tree as `after`: { kind, treeId,
// relPath, file, fileName, layer, sourceName, readOnly, sameTreeAs }, decided by the list's own rule over the files as they are, with
// that one tree's country block as the unassign writes it. What this pins, for an add-on over a Millennium Dawn-shaped mod
// (testlib-a-country-view-fixture.js, the dependency a local mod) and two small mods of its own:
//   - Bhutan's own tree given back: the generic tree, in the dependency, read-only here, used by nobody else in `sameTreeAs`
//   - Qatar's own tree given back: the tree it had with the United Arab Emirates (a group tree), naming them
//   - a country with a second tree of its own: that one ("own"); a country with no other tree and no generic tree: "none"
//   - the preview writes nothing; and once the unassign is written, the list gives the country exactly the tree `after` named.
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { makeCountryViewFixture } = require("./testlib-a-country-view-fixture.js");
const FX = makeCountryViewFixture({ dependencyIn: "mods" });
const tree = (id, rule, focusId) => `focus_tree = {\r\n\tid = ${id}\r\n\tcountry = ${rule}\r\n\tdefault = no\r\n\tfocus = {\r\n\t\tid = ${focusId}\r\n\t\tx = 0\r\n\t\ty = 0\r\n\t\tcost = 10\r\n\t}\r\n}\r\n`;
const names = (tag, score) => `{ factor = 0 modifier = { add = ${score} tag = ${tag} } }`;
const mod = (folder, descriptor, files) => {
  const dir = path.join(FX.MODS, folder);
  for (const [rel, body] of Object.entries(Object.assign({ "descriptor.mod": descriptor }, files))) {
    const p = path.join(dir, ...rel.split("/"));
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, body);
  }
  return dir;
};
// two trees name Bhutan: its own (10) and a spare (5); the base game's generic tree underneath
const TWO = mod("two_trees", `name="Two Trees"\nsupported_version="1.*"\n`, {
  "common/national_focus/BHU_main.txt": tree("BHU_main", names("BHU", 10), "BHU_main_a"),
  "common/national_focus/BHU_spare.txt": tree("BHU_spare", names("BHU", 5), "BHU_spare_a"),
});
// every tree below replaced: Bhutan's own tree is the only tree that reaches it
const LONE = mod("lone", `name="Lone"\nsupported_version="1.*"\nreplace_path="common/national_focus"\n`, {
  "common/national_focus/BHU_only.txt": tree("BHU_only", names("BHU", 10), "BHU_only_a"),
});
const { createApp } = require("./server.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  const why = ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900);
  console.log((ok ? "  ok   " : "  FAIL ") + label + why);
  if (!ok) fails.push(label + why);
};
const same = (a, b) => !!a && !!b && path.resolve(String(a)).toLowerCase() === path.resolve(String(b)).toLowerCase();
/** Every file of the fixture: bytes and modification time. */
function snapshot() {
  const out = new Map();
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else out.set(path.relative(FX.ROOT, p), crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex") + "@" + fs.statSync(p).mtimeMs); } };
  walk(FX.ROOT);
  return out;
}
const changesBetween = (a, b) => { const o = []; for (const [k, v] of a) if (!b.has(k)) o.push("removed " + k); else if (b.get(k) !== v) o.push("changed " + k); for (const k of b.keys()) if (!a.has(k)) o.push("added " + k); return o; };

(async () => {
  let srv = null;
  try {
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const get = (u, q) => fetch(base + u + "?" + new URLSearchParams(q)).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const post = (u, b) => fetch(base + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const listOf = async (m) => (await get("/api/focus/tree-list", { modPath: m })).body;
    const entry = async (m, tag) => ((await listOf(m)).countries || []).find((c) => c.tag === tag) || null;
    // what the page sends (app.js chooseNewTreeOrGeneric): the working mod, the country's tag, its own tree's path in the mod
    const preview = async (m, e) => (await get("/api/focus/country-own-tree/unassign-preview", { modPath: m, tag: e.tag, relPath: e.relPath })).body;
    const unassign = async (m, e) => (await post("/api/focus/country-own-tree/unassign", { modPath: m, tag: e.tag, relPath: e.relPath })).body;
    /** The list's entry for the country, after the unassign, is the tree `after` named. */
    const sameTree = (a, e) => !!a && !!e && a.treeId === e.treeId && same(a.file, e.file) && a.relPath === e.relPath;

    console.log("\n1. Bhutan, given its own tree in the add-on, goes back");
    const gen0 = (await listOf(FX.ADDON)).generic[0];
    const split = await post("/api/focus/country-own-tree", { modPath: FX.ADDON, tag: "BHU", keep: [], reuse: false });
    let bhu = await entry(FX.ADDON, "BHU");
    rec("(the harness) Bhutan has its own tree in the add-on", split.body && split.body.ok && bhu && bhu.kind === "own" && same(path.dirname(path.dirname(path.dirname(bhu.file))), FX.ADDON), { split: split.body, bhu });
    let disk = snapshot();
    let p = await preview(FX.ADDON, bhu);
    rec("the preview answers", p && p.ok, p);
    const a = p && p.after;
    rec("…`after`: the generic tree, the one the list gives the countries that use it", !!a && a.kind === "generic" && a.treeId === gen0.treeId && same(a.file, FX.files.generic) && a.relPath === gen0.relPath && a.fileName === gen0.fileName, a);
    rec("…in the mod the add-on depends on, read-only here, as the list says of it", !!a && a.sourceName === gen0.sourceName && a.layer === gen0.layer && !!a.readOnly && a.readOnly === gen0.readOnly, a && { layer: a.layer, readOnly: a.readOnly, list: gen0.readOnly });
    rec("…naming no other country (it is not a group tree)", !!a && Array.isArray(a.sameTreeAs) && a.sameTreeAs.length === 0, a && a.sameTreeAs);
    rec("the preview wrote nothing", changesBetween(disk, snapshot()).length === 0, changesBetween(disk, snapshot()));
    const done = await unassign(FX.ADDON, bhu);
    const after = await entry(FX.ADDON, "BHU");
    rec("once given back, the list gives Bhutan exactly the tree `after` named", done && done.ok && after && after.kind === "generic" && sameTree(a, after), { done, after });

    console.log("\n2. Qatar, given its own tree, goes back to the tree it had with the United Arab Emirates");
    const before = await listOf(FX.ADDON);
    const qat0 = before.countries.find((c) => c.tag === "QAT");
    const partners = before.countries.filter((c) => c.tag !== "QAT" && c.treeId === qat0.treeId && same(c.file, qat0.file)).map((c) => c.tag).sort();
    rec("(the harness) Qatar starts with a tree another country has too", qat0.kind === "group" && partners.length > 0, { qat0, partners });
    await post("/api/focus/country-own-tree", { modPath: FX.ADDON, tag: "QAT", keep: [], reuse: false });
    const qat = await entry(FX.ADDON, "QAT");
    disk = snapshot();
    p = await preview(FX.ADDON, qat);
    const qa = p && p.after;
    rec("`after`: that group tree, naming the countries that have it", !!qa && qa.kind === "group" && qa.treeId === qat0.treeId && same(qa.file, qat0.file) && (qa.sameTreeAs || []).join() === partners.join(), qa);
    rec("the preview wrote nothing", changesBetween(disk, snapshot()).length === 0, changesBetween(disk, snapshot()));
    await unassign(FX.ADDON, qat);
    const qatAfter = await entry(FX.ADDON, "QAT");
    rec("once given back, the list gives Qatar that tree", qatAfter && qatAfter.kind === "group" && sameTree(qa, qatAfter), qatAfter);

    console.log("\n3. a country with a second tree of its own");
    const main = await entry(TWO, "BHU");
    rec("(the harness) Bhutan starts with BHU_main in Two Trees", main && main.kind === "own" && main.treeId === "BHU_main", main);
    p = await preview(TWO, main);
    const ta = p && p.after;
    rec("`after`: its other tree, BHU_spare, its own", !!ta && ta.kind === "own" && ta.treeId === "BHU_spare" && ta.fileName === "BHU_spare.txt" && !ta.readOnly, ta);
    await unassign(TWO, main);
    const spare = await entry(TWO, "BHU");
    rec("once given back, the list gives Bhutan BHU_spare", spare && sameTree(ta, spare), spare);

    console.log("\n4. a country no other tree reaches, with no generic tree to fall back to");
    const only = await entry(LONE, "BHU");
    rec("(the harness) Bhutan starts with BHU_only in Lone, which replaces every tree below", only && only.kind === "own" && only.treeId === "BHU_only", only);
    disk = snapshot();
    p = await preview(LONE, only);
    rec("`after`: none — the page then does not offer the generic tree", p && p.ok && p.after && p.after.kind === "none" && !p.after.file, p);
    rec("the preview wrote nothing", changesBetween(disk, snapshot()).length === 0, changesBetween(disk, snapshot()));
  } catch (e) {
    rec("the test ran to its end", false, e && e.stack);
  } finally {
    if (srv) { try { srv.closeAllConnections(); } catch (_) {} srv.close(); }
    try { fs.rmSync(FX.ROOT, { recursive: true, force: true }); } catch (_) {}
    console.log(`\n=== going back to the generic tree shows what the country gets: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
  }
})();
