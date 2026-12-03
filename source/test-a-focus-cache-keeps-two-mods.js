// ⛔ #a-focus-cache-keeps-every-mod — THE FOCUS PAGE'S FOUR PER-MOD CACHES KEEP TWO MODS, AND ONLY THE NAMES THEY NEED.
//
// The tree list's parse (_focusTreeScanCache), the allow_branch index (_allowBranchIndexCache), every id of a mod's layers
// (_treeCopyLayerCache) and the languages that name a tree's focuses (_treeCopyLocScanCache) were never cut: every mod a modder
// opened in a session stayed in memory with its whole index, until a tree was written. Measured after a full GC on Millennium Dawn,
// Old World Blues and the base game: 969 MB in use, 368 MB of it in these four. And what each kept was more than it said: a focus
// id cut from a file is, in V8, a view into the whole file, so a Set of ids kept every national_focus file of every layer.
// What this pins, on fixture mods over a fixture base game:
//   1. three mods asked for → each cache holds at most FOCUS_CACHE_MODS (2), the two asked for last;
//   2. least recently USED goes first: a hit keeps its mod;
//   3. a mod pushed out is read again, with the same answer;
//   4. what the caches hold of a mod whose tree file is 10 MB is a small part of it (dropFocusTreeCaches frees less than 3 MB) —
//      with a control that the measure sees a 10 MB text kept alive by a few ids cut from it.
"use strict";
const v8 = require("v8");
v8.setFlagsFromString("--expose-gc");
const gc = require("vm").runInNewContext("gc");
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-focus-cache-"));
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
write(GAME, {
  "hoi4.exe": "not really an exe",
  "common/country_tags/00_countries.txt": ["GER", "BHU", "NEP"].map((t) => `${t} = "countries/${t}.txt"`).join("\n") + "\n",
  "common/national_focus/generic.txt": "focus_tree = {\n\tid = generic_focus\n\tcountry = { factor = 1 }\n\tdefault = yes\n\tshared_focus = SH_flagged_root\n"
    + f("generic_army_effort") + f("generic_navy_effort", "\t\tprerequisite = { focus = generic_army_effort }\n") + "}\n",
  "common/national_focus/shared.txt": "shared_focus = {\n\tid = SH_flagged_root\n\tallow_branch = { has_country_flag = bhu_gets_the_shared_tree }\n\tx = 0\n\ty = 3\n\tcost = 5\n}\n",
  "history/countries/BHU - Bhutan.txt": "capital = 1\nset_country_flag = bhu_gets_the_shared_tree\n",
  "localisation/english/focus_l_english.yml": `${BOM}l_english:\n generic_army_effort:0 "Army Effort"\n generic_navy_effort:0 "Navy Effort"\n`,
});
const mod = (folder, files = {}) => write(path.join(MODS, folder), { "descriptor.mod": `name="${folder}"\nsupported_version="1.*"\n`, ...files });
const A = mod("cache_a"), B = mod("cache_b"), C = mod("cache_c");
// A mod whose one tree file is 10 MB of code (2,000 focuses with long rewards, ids long enough to be views into it).
const reward = "\t\tcompletion_reward = {\n" + "\t\t\tadd_political_power = 1\n".repeat(200) + "\t\t}\n";
const bigFocuses = [];
for (let i = 0; i < 2000; i++) bigFocuses.push(f(`big_tree_focus_number_${i}`, reward));
const BIG_TEXT = "focus_tree = {\n\tid = big_tree_of_germany\n\tcountry = { factor = 0 modifier = { add = 10 tag = GER } }\n\tdefault = no\n" + bigFocuses.join("") + "}\n";
const BIG = mod("cache_big", { "common/national_focus/big.txt": BIG_TEXT });
bigFocuses.length = 0;

const S = require("./server.js");
const { createApp, focusTreeCacheKeys, FOCUS_CACHE_MODS, dropFocusTreeCaches, keptString, focusFileDefinedIds } = S;

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label);
};
const key = (m) => path.resolve(m);
// in use after a full GC, in and outside the heap (a big file read as text can be held outside it). The regex run last holds its
// subject (RegExp.lastMatch), so one on a short string comes first; and V8 lets the last big string of a job go only after the job,
// so the GC runs on a turn of the event loop (measured: in the same job, a view dropped a line earlier still held 10 MB).
const heapMb = async () => {
  /a/.exec("a");
  await new Promise((r) => setImmediate(r));
  gc(); gc();
  const m = process.memoryUsage();
  return (m.heapUsed + m.external) / 1048576;
};

(async () => {
  let srv = null;
  try {
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const get = (u, q) => fetch(base + u + "?" + new URLSearchParams(q)).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const post = (u, b) => fetch(base + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    rec("the caches keep two mods (FOCUS_CACHE_MODS)", FOCUS_CACHE_MODS === 2, FOCUS_CACHE_MODS);
    dropFocusTreeCaches();

    console.log("\n1. three mods asked for: each cache keeps the two asked for last");
    const firstA = (await get("/api/focus/tree-list", { modPath: A })).body;
    rec("the tree list answers for the first mod", firstA && firstA.ok === true && firstA.countries.length === 3, firstA);
    await get("/api/focus/tree-list", { modPath: B });
    await get("/api/focus/tree-list", { modPath: C });
    let k = focusTreeCacheKeys();
    rec("the tree lists' parse: at most 2, the last two (B, C)", k.scan.length <= 2 && JSON.stringify(k.scan) === JSON.stringify([key(B), key(C)]), k.scan);
    for (const m of [A, B, C]) {
      const r = await get("/api/focus/shared-available", { modPath: m, tag: "BHU" });
      if (m === A) rec("the judged shared-tree list answers (the flag holds for Bhutan: yes)", r.body && r.body.ok && r.body.roots.some((x) => x.rootId === "SH_flagged_root" && x.verdict === "yes"), r.body);
    }
    k = focusTreeCacheKeys();
    rec("the allow_branch index: at most 2, the last two", k.allowBranch.length <= 2 && JSON.stringify(k.allowBranch) === JSON.stringify([key(B), key(C)]), k.allowBranch);
    for (const m of [A, B, C]) {
      const r = await get("/api/focus/country-own-tree/preview", { modPath: m, tag: "BHU" });
      if (m === A) rec("the split preview answers", r.body && r.body.ok === true && r.body.target.treeId === "BHU_focus", r.body);
    }
    k = focusTreeCacheKeys();
    rec("every id of a mod's layers: at most 2, the last two", k.layers.length <= 2 && JSON.stringify(k.layers) === JSON.stringify([key(B), key(C)]), k.layers);
    for (const m of [A, B, C]) {
      const r = await post("/api/focus/country-own-tree", { modPath: m, tag: "BHU", keep: [], dryRun: true });
      if (m === A) rec("the split's dry run answers, with a names file", r.body && r.body.ok === true && r.body.files.some((x) => /_l_english\.yml$/.test(x.relPath)), r.body);
    }
    k = focusTreeCacheKeys();
    rec("which languages name a tree's focuses: at most 2", k.locNames.length <= 2 && k.locNames.length >= 1, k.locNames);

    console.log("\n2. the least recently USED goes first");
    // the parse holds [B, C]; B asked again is a hit and moves to the end; then A comes in and C — not B — goes
    await get("/api/focus/tree-list", { modPath: B });
    await get("/api/focus/tree-list", { modPath: A });
    k = focusTreeCacheKeys();
    rec("after B (a hit) and A: B and A are kept, C went", JSON.stringify(k.scan) === JSON.stringify([key(B), key(A)]), k.scan);

    console.log("\n3. a mod pushed out is read again");
    const againA = (await get("/api/focus/tree-list", { modPath: A })).body;
    rec("A's list, read again after it was pushed out, is the same answer", JSON.stringify(againA) === JSON.stringify(firstA));

    console.log("\n4. what they keep of a mod with a 10 MB tree file");
    {
      // the measure itself, on the way the layers' ids were kept: five ids focusFileDefinedIds cuts from the 10 MB file keep the
      // file's masked text alive; copies of them do not
      let views = focusFileDefinedIds(fs.readFileSync(path.join(BIG, "common", "national_focus", "big.txt"), "utf8")).focuses.slice(0, 5);
      const h1 = await heapMb();
      const copies = views.map(keptString);
      views = null;
      const h2 = await heapMb();
      rec("control: five ids cut from the 10 MB file keep its text alive (the measure sees it)", h1 - h2 > 8, { kept: +(h1 - h2).toFixed(1), h1: +h1.toFixed(1), h2: +h2.toFixed(1) });
      rec("…and keptString's copies are the same strings", copies.length === 5 && copies.every((c, i) => c === `big_tree_focus_number_${i}`), copies);
    }
    const tl = (await get("/api/focus/tree-list", { modPath: BIG })).body;
    rec("the big mod's list: Germany starts with the 2,000-focus tree", tl && tl.countries.some((c) => c.tag === "GER" && c.treeId === "big_tree_of_germany"), tl && tl.countries);
    const pv = (await get("/api/focus/country-own-tree/preview", { modPath: BIG, tag: "BHU" })).body;
    rec("…and a preview there read every id of its layers", pv && pv.ok === true, pv);
    k = focusTreeCacheKeys();
    rec("…both kept", k.scan.includes(key(BIG)) && k.layers.includes(key(BIG)), k);
    const held = await heapMb();
    dropFocusTreeCaches();
    const freed = held - await heapMb();
    rec(`dropping the four caches frees less than 3 MB of a mod whose tree file is ${(BIG_TEXT.length / 1048576).toFixed(1)} MB`, BIG_TEXT.length > 10 * 1048576 && freed < 3, { freedMb: +freed.toFixed(1) });
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    try { if (srv) { srv.closeAllConnections(); srv.close(); } } catch (_) {}
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
