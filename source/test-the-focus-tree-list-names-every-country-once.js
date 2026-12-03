// ⛔ #generic-tree-list — THE FOCUS PAGE LISTS EVERY COUNTRY, ONCE, WITH THE TREE THE GAME GIVES IT.
//
// The owner: the focus page should list EVERY country, generic ones included, and say which tree each starts with. The page
// listed files, one tag read off each, so 265 of Millennium Dawn's countries — every one that falls back to its generic tree —
// were nowhere in it. GET /api/focus/tree-list?modPath answers from one parse of every tree that loads, and decides each country
// by the SAME rule /api/focus/tree-for-country uses (decideFocusTreeIndex), so the list and the map's country card cannot
// disagree. What this pins, on layered fixtures:
//   1. the countries are the catalogue's, minus the dynamic tags (`dynamic_tags = yes`), each once — derived, not typed;
//   2. for every country, and for tags that are not tags, the list says what the single endpoint says;
//   3. the kinds: own, group (sameTreeAs), generic (with usedBy on the generic entry), loaded; a Nova copy and an unassigned one;
//      a tree nobody starts with in `others`;
//   4. the layers: a Workshop dependency (MD-shaped: replace_path, a factor-2 generic tree, a dummy default) is read-only and says
//      why; a LOCAL base mod is not; the base game is, while "Allow editing vanilla game files" is off;
//   5. a generic tree with no focuses of its own; a CRLF tree file;
//   6. each history file read once, and each layer's history/countries listed once, per request;
//   7. the parse is kept only while the files are the same ones.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-tree-list-"));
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
write(GAME, { "hoi4.exe": "not really an exe" });   // what resolveHoi4GameRoot looks for
const srvMod = require("./server.js");
const { createApp, novaCountryCopyMarker, focusFileReadOnlyReason, focusReadOnlyDependencyReason, dropFocusTreeCaches } = srvMod;

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700)));
  if (!ok) fails.push(label);
};

// ── The fixtures ─────────────────────────────────────────────────────────────────────────────────────────────────────
const focus = (id, x) => `\tfocus = {\n\t\tid = ${id}\n\t\tx = ${x}\n\t\ty = 0\n\t\tcost = 10\n\t}\n`;
const TREE = (id, rule, opts = {}) => `focus_tree = {\n\tid = ${id}\n\tcountry = ${rule}\n\tdefault = ${opts.def ? "yes" : "no"}\n`
  + (opts.links || []).map((l) => `\tshared_focus = ${l}\n`).join("")
  + (opts.focuses == null ? [`${id}_a`, `${id}_b`] : opts.focuses).map((f, i) => focus(f, i)).join("") + "}\n";
const TAGS = ["GER", "ITA", "RSI", "HAI", "CUB", "BHU", "NEP"];
write(GAME, {
  "common/country_tags/00_countries.txt": TAGS.map((t) => `${t} = "countries/${t}.txt"`).join("\n") + "\n",
  // The game's own shape: everything after this marker is a throwaway tag for civil wars and releasables.
  "common/country_tags/zz_dynamic_countries.txt": `dynamic_tags = yes\nD01 = "countries/D01.txt"\nD02 = "countries/D01.txt"\n`,
  "common/national_focus/generic.txt": TREE("generic_focus", "{ factor = 1 }", { def: true }),
  "common/national_focus/germany.txt": TREE("german_focus", "{ factor = 0 modifier = { add = 10 tag = GER } }"),
  "common/national_focus/italy.txt": TREE("italian_focus", "{ factor = 0 modifier = { add = 10 OR = { tag = ITA tag = RSI } } }"),
  // The base game's no-DLC fallback shape (india.txt): with every DLC owned, nobody starts with it.
  "common/national_focus/germany_old.txt": TREE("german_old_focus", '{ factor = 0 modifier = { add = 10 tag = GER NOT = { has_dlc = "Waking the Tiger" } } }'),
  "common/national_focus/haiti.txt": TREE("haiti_focus", "{ factor = 0 }"),
  "history/countries/HAI - Haiti.txt": "capital = 1\nload_focus_tree = { tree = haiti_focus keep_completed = no }\n",
  "history/countries/CUB - Cuba.txt": "capital = 1\n1939.1.1 = {\n\tload_focus_tree = haiti_focus\n}\n",
  "history/countries/GER - Germany.txt": "capital = 1\n",
});
let n = 0;
const mod = (name, files, deps = [], where = MODS) => write(path.join(where, where === MODS ? "m" + (++n) : String(1000000 + (++n))), {
  "descriptor.mod": `name="${name}"\nsupported_version="1.*"\n` + (deps.length ? `dependencies={\n${deps.map((d) => `\t"${d}"`).join("\n")}\n}\n` : ""),
  ...files,
});
// Nova's own copy of the generic tree for Bhutan — CRLF, as a copy of a CRLF source is (fixture (e)) — and an unassigned copy for
// Nepal, given back to the generic tree: its country block names nobody. Their marker line is the copier's own (novaCountryCopyMarker).
const crlf = (s) => s.replace(/\r\n/g, "\n").replace(/\n/g, "\r\n");
const marker = (name, tag) => novaCountryCopyMarker({ name, tag, sourceTreeId: "generic_focus", sourceRel: "common/national_focus/generic.txt", date: "2026-11-28" });
const PLAIN = mod("Plain", {
  "common/national_focus/BHU_focus.txt": crlf(marker("Bhutan", "BHU") + "\n" + TREE("BHU_focus", "{\n\t\tfactor = 0\n\t\tmodifier = {\n\t\t\tadd = 100\n\t\t\ttag = BHU\n\t\t}\n\t}")),
  "common/national_focus/NEP_focus.txt": marker("Nepal", "NEP") + "\n" + TREE("NEP_focus", "{ factor = 0 }"),
});
// (b) Millennium Dawn's shape, in the Workshop: the focus folder replaced, a factor-2 generic tree that names nobody, the one
// default parked on a dummy that scores 0 — under an add-on.
const MDX = mod("MD Fixture", {
  "common/national_focus/00_generic.txt": TREE("generic_focus", "{ factor = 2 }", { links: ["AU_root"] }),
  "common/national_focus/00_dummy.txt": TREE("dummy_generic_focus", "{ factor = 0 }", { def: true }),
  "common/national_focus/germany.txt": TREE("md_german_focus", "{ factor = 0 modifier = { add = 10 tag = GER } }"),
}, [], WORKSHOP);
fs.appendFileSync(path.join(MDX, "descriptor.mod"), 'replace_path="common/national_focus"\n');
const MD_ADDON = mod("MD Addon", {}, ["MD Fixture"]);
// (c) an add-on over a LOCAL base mod, whose generic tree (d) has no focuses of its own: it is only shared trees.
const LOCAL_BASE = mod("Local Base", {
  "common/national_focus/generic.txt": TREE("generic_focus", "{ factor = 1 }", { def: true, links: ["LB_branch_one", "LB_branch_two"], focuses: [] }),
});
const LOCAL_ADDON = mod("Local Addon", {}, ["Local Base"]);

const dynamicTagsOf = (root) => {
  // The fixture's own country_tags files, read as the game reads them: every tag after `dynamic_tags = yes`.
  const out = new Set();
  const dir = path.join(root, "common", "country_tags");
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []) {
    const t = fs.readFileSync(path.join(dir, f), "utf8");
    const at = t.search(/dynamic_tags\s*=\s*yes/);
    if (at !== -1) for (const m of t.slice(at).matchAll(/([A-Z0-9]{3})\s*=\s*"/g)) out.add(m[1]);
  }
  return out;
};

(async () => {
  let srv = null;
  try {
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const get = (u) => fetch(base + u).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const list = async (m) => (await get(`/api/focus/tree-list?modPath=${encodeURIComponent(m)}`)).body;
    const single = async (m, tag) => (await get(`/api/focus/tree-for-country?tag=${encodeURIComponent(tag)}&modPath=${encodeURIComponent(m)}`)).body;
    const byTag = (L) => new Map(((L && L.countries) || []).map((c) => [c.tag, c]));

    for (const [label, m] of [["the base game itself", GAME], ["a mod over the base game", PLAIN], ["an add-on over a Workshop MD-shaped mod", MD_ADDON], ["an add-on over a local base mod", LOCAL_ADDON]]) {
      console.log(`\n1-2. ${label}: every country once, as the single endpoint decides it`);
      const L = await list(m);
      rec(`${label}: the list answers`, L && L.ok === true, L);
      if (!L || !L.ok) continue;
      const catalog = ((await get(`/api/countries/catalog?modPath=${encodeURIComponent(m)}`)).body || []).map((c) => String(c.tag));
      const dyn = dynamicTagsOf(GAME);
      const want = [...new Set(catalog)].filter((t) => !dyn.has(t)).sort();
      const got = L.countries.map((c) => c.tag);
      rec(`${label}: the countries are the catalogue's ${want.length} tags minus its ${dyn.size} dynamic ones`,
        want.length >= TAGS.length && JSON.stringify([...got].sort()) === JSON.stringify(want), { got: [...got].sort(), want });
      rec(`${label}: …each listed once`, new Set(got).size === got.length, got);
      rec(`${label}: …and no dynamic tag among them`, dyn.size === 2 && got.every((t) => !dyn.has(t)), got.filter((t) => dyn.has(t)));
      const disagree = [];
      for (const c of L.countries) {
        const s = await single(m, c.tag);
        const kindOk = s.kind === "shared" ? c.kind === "generic" : s.kind === "own" ? (c.kind === "own" || c.kind === "group") : s.kind === c.kind;
        const treeOk = s.tree ? (s.tree.treeId === c.treeId && s.tree.file === c.file && s.tree.layer === c.layer) : (c.treeId === "" && c.file === "");
        if (!kindOk || !treeOk) disagree.push({ tag: c.tag, single: s.kind + ":" + (s.tree && s.tree.treeId), list: c.kind + ":" + c.treeId });
      }
      rec(`${label}: the list and /api/focus/tree-for-country agree on every one of its ${L.countries.length} countries`, disagree.length === 0, disagree);
      const usedBy = L.countries.filter((c) => c.kind === "generic").length;
      rec(`${label}: the generic entries' usedBy add up to the countries listed as generic (${usedBy})`,
        L.generic.reduce((s, g) => s + g.usedBy, 0) === usedBy, L.generic);
      const starts = new Set(L.countries.filter((c) => c.file).map((c) => `${c.treeId}|${c.file}`));
      rec(`${label}: no tree in "others" is anybody's starting tree`, L.others.every((o) => !starts.has(`${o.treeId}|${o.file}`) && !L.generic.some((g) => g.treeId === o.treeId && g.file === o.file)), L.others);
    }

    console.log("\n2b. a tag that is not letters and digits is scored by every rule, exactly as before");
    {
      // scoreFocusTreeCountryBlock strips what is not a letter or digit from the tag it is given, so `ge_r` names GER. The
      // batch scores a tag only by the rules that name it; a tag of any other shape must take the full scoring, or it would
      // answer differently from the endpoint as it was.
      const a = await single(PLAIN, "ge_r"), b = await single(PLAIN, "GER");
      rec("tree-for-country?tag=ge_r answers what it always did: GER's own tree", a.kind === "own" && a.tree && b.tree && a.tree.treeId === b.tree.treeId && a.tree.treeId === "german_focus", { a, b });
      const z = await single(PLAIN, "ZZZ");
      rec("…and a tag nothing names falls back to the generic tree", z.kind === "generic" && z.tree && z.tree.treeId === "generic_focus", z);
    }

    console.log("\n3. the kinds, on a mod over the base game");
    const L = await list(PLAIN);
    const C = byTag(L);
    const ro = focusFileReadOnlyReason(path.join(GAME, "common", "national_focus", "generic.txt"));
    rec("the base game's read-only reason is the one focusFileReadOnlyReason gives, and it is not empty", !!ro && /base game/i.test(ro), ro);
    const ger = C.get("GER") || {};
    rec("GER: its own tree, german_focus, from the base game, read-only with that reason",
      ger.kind === "own" && ger.treeId === "german_focus" && ger.layer === "base" && ger.readOnly === ro, ger);
    const ita = C.get("ITA") || {}, rsi = C.get("RSI") || {};
    rec("ITA and RSI: a group tree, each naming the other in sameTreeAs",
      ita.kind === "group" && rsi.kind === "group" && JSON.stringify(ita.sameTreeAs) === '["RSI"]' && JSON.stringify(rsi.sameTreeAs) === '["ITA"]' && ita.treeId === "italian_focus", { ita, rsi });
    const hai = C.get("HAI") || {};
    rec("HAI: the tree its history's load_focus_tree names", hai.kind === "loaded" && hai.treeId === "haiti_focus", hai);
    const cub = C.get("CUB") || {};
    rec("CUB: a load_focus_tree inside a dated block is not the start, so it falls back to the generic tree",
      cub.kind === "generic" && cub.treeId === "generic_focus" && cub.relPath === "common/national_focus/generic.txt", cub);
    const bhu = C.get("BHU") || {};
    rec("BHU: Nova's copy in the mod (a CRLF file) is its own tree, novaCopy, writable",
      bhu.kind === "own" && bhu.treeId === "BHU_focus" && bhu.novaCopy === true && bhu.layer === "mod" && bhu.readOnly === "", bhu);
    const nep = C.get("NEP") || {};
    rec("NEP: back on the generic tree, its unassigned copy offered back",
      nep.kind === "generic" && nep.novaCopy === false && nep.unassignedCopy && nep.unassignedCopy.relPath === "common/national_focus/NEP_focus.txt" && nep.unassignedCopy.treeId === "NEP_focus", nep);
    rec("…and only NEP is offered one", L.countries.filter((c) => c.unassignedCopy).map((c) => c.tag).join() === "NEP", L.countries.filter((c) => c.unassignedCopy));
    rec("one generic entry: the base game's generic_focus, with its two focuses and no links",
      L.generic.length === 1 && L.generic[0].treeId === "generic_focus" && L.generic[0].layer === "base" && L.generic[0].ownFocuses === 2
      && L.generic[0].links.length === 0 && L.generic[0].key === "generic:generic_focus|common/national_focus/generic.txt", L.generic);
    const other = new Map(L.others.map((o) => [o.treeId, o]));
    rec("others: the no-DLC fallback tree nobody starts with", other.has("german_old_focus") && !other.has("german_focus"), L.others);
    rec("others: the unassigned copy, novaCopyOf NEP", other.has("NEP_focus") && other.get("NEP_focus").novaCopyOf === "NEP", other.get("NEP_focus"));
    rec("keys: a country by its tag, a tree by id and path", ger.key === "country:GER" && other.get("german_old_focus").key === "tree:german_old_focus|common/national_focus/germany_old.txt", { ger: ger.key, o: other.get("german_old_focus") });

    console.log("\n4. the layers");
    {
      const M = await list(MD_ADDON);
      const g = M.generic[0] || {};
      const wsReason = focusFileReadOnlyReason(path.join(MDX, "common", "national_focus", "00_generic.txt"));
      // ⛔ #a-workshop-download-is-the-users-to-edit — a Workshop file has no reason of its own (a download the modder picks is theirs to
      // edit); BELOW the working mod it is held as any mod yours depends on is
      rec("a Workshop file has no read-only reason of its own", wsReason === "", wsReason);
      rec("MD-shaped add-on: the generic entry is the dependency's factor-2 generic_focus, read-only as the mod yours depends on",
        M.generic.length === 1 && g.treeId === "generic_focus" && g.relPath === "common/national_focus/00_generic.txt" && g.layer === "dependency"
        && g.sourceName === "MD Fixture" && g.readOnly === focusReadOnlyDependencyReason("MD Fixture") && JSON.stringify(g.links) === '["AU_root"]', M.generic);
      rec("…its dummy default is a tree nobody starts with", M.others.some((o) => o.treeId === "dummy_generic_focus"), M.others);
      const mg = byTag(M).get("GER") || {};
      rec("…GER gets the dependency's own German tree", mg.kind === "own" && mg.treeId === "md_german_focus" && mg.layer === "dependency", mg);
      const all = [...M.generic, ...M.countries, ...M.others].map((x) => x.file).filter(Boolean);
      rec("…and the base game's trees, which its replace_path unloads, are nowhere in the answer", all.every((f) => !path.resolve(f).startsWith(path.resolve(GAME))), all.filter((f) => path.resolve(f).startsWith(path.resolve(GAME))));
      const ita2 = byTag(M).get("ITA") || {};
      rec("…so ITA falls back to the dependency's generic tree, which wants everybody", ita2.kind === "generic" && ita2.treeId === "generic_focus" && ita2.layer === "dependency", ita2);

      const LB = await list(LOCAL_ADDON);
      const lg = LB.generic[0] || {};
      // #a-lower-layer-file-is-viewed-not-adopted — a layer that is not the working mod is read-only from the focus page, by name
      const depReason = focusReadOnlyDependencyReason("Local Base");
      rec("the dependency reason names the mod and says where changes belong", /^In Local Base, the mod yours depends on\./.test(depReason) && /your own mod/.test(depReason), depReason);
      rec("local base mod: its generic tree replaces the base game's at the same path, and is read-only as that mod's",
        LB.generic.length === 1 && lg.layer === "dependency" && lg.sourceName === "Local Base" && lg.readOnly === depReason && path.resolve(lg.file).startsWith(path.resolve(LOCAL_BASE)), LB.generic);
      const lbCountries = LB.countries.filter((c) => c.layer === "dependency");
      rec("…and so is every country's entry on a tree of that mod", lbCountries.length > 0 && lbCountries.every((c) => c.readOnly === depReason), lbCountries.map((c) => [c.tag, c.readOnly]));
      rec("…a generic tree with no focuses of its own: ownFocuses 0, its two shared trees listed",
        lg.ownFocuses === 0 && JSON.stringify(lg.links) === '["LB_branch_one","LB_branch_two"]', lg);

      const B = await list(GAME);
      rec("the base game as the workspace: its generic entry is the base layer, read-only", B.generic.length === 1 && B.generic[0].layer === "base" && B.generic[0].readOnly === ro, B.generic);
    }

    console.log("\n6. one read of each history file, one listing of each history/countries, per request");
    {
      await list(PLAIN);   // warm the catalogue and the parse: what is measured is the list's own reading
      const reads = new Map(), lists = new Map();
      const isHist = (p) => /[\\/]history[\\/]countries([\\/]|$)/i.test(String(p));
      const origRead = fs.readFileSync, origDir = fs.readdirSync;
      fs.readFileSync = function (p, ...a) { if (typeof p === "string" && isHist(p)) reads.set(path.resolve(p), (reads.get(path.resolve(p)) || 0) + 1); return origRead.call(this, p, ...a); };
      fs.readdirSync = function (p, ...a) { if (typeof p === "string" && /[\\/]history[\\/]countries[\\/]?$/i.test(p)) lists.set(path.resolve(p), (lists.get(path.resolve(p)) || 0) + 1); return origDir.call(this, p, ...a); };
      let L2;
      try { L2 = await list(PLAIN); } finally { fs.readFileSync = origRead; fs.readdirSync = origDir; }
      rec("the list answered while being watched", L2 && L2.ok === true, L2);
      rec("the three history files were each read at most once", reads.size >= 1 && [...reads.values()].every((v) => v === 1), Object.fromEntries(reads));
      rec("…and each layer's history/countries listed at most once", lists.size >= 1 && [...lists.values()].every((v) => v === 1), Object.fromEntries(lists));
    }

    console.log("\n7. the parse is kept only while the files are the same");
    {
      const a = await list(PLAIN), b = await list(PLAIN);
      rec("two requests with nothing changed answer the same", JSON.stringify(a) === JSON.stringify(b));
      // Nepal is given a tree of its own outside Nova (an editor, a sync): the next request must see it.
      const p = path.join(PLAIN, "common", "national_focus", "NEP_focus.txt");
      fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace("country = { factor = 0 }", "country = { factor = 0 modifier = { add = 50 tag = NEP } }"));
      const c = byTag(await list(PLAIN)).get("NEP") || {};
      rec("a tree file changed on disk is read again: NEP now starts with its own tree", c.kind === "own" && c.treeId === "NEP_focus" && c.novaCopy === true && c.unassignedCopy === null, c);
      rec("dropFocusTreeCaches is exported for the writers that change trees", typeof dropFocusTreeCaches === "function");
      dropFocusTreeCaches();
      const d = byTag(await list(PLAIN)).get("NEP") || {};
      rec("…and after it the list is built again, the same", d.kind === "own" && d.treeId === "NEP_focus", d);
    }
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    try { if (srv) { srv.closeAllConnections(); srv.close(); } } catch (_) {}
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
