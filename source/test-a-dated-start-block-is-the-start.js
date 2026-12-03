// ⛔ #a-dated-start-block-is-the-start — WHAT A COUNTRY'S HISTORY DOES "AT THE START" IS WHAT IT DOES BY THE DATE A GAME OF THE MOD
// STARTS ON, AND THAT DATE IS THE MOD'S BOOKMARKS'.
//
// Millennium Dawn writes Syria's whole start inside its `2000.1.1 = { … }` block (`load_focus_tree = Syria_2000`) and starts every
// game at 2000.1.1.12. The focus page read the undated part only: it listed Syria as a country of a group tree, offered to give it a
// tree of its own the game would never use, and its notes said "in a start on or after 2000.1.1" for something every game does.
// What this pins, on a base game (1936.1.1.12) and three mods over it:
//   1. the start is the earliest bookmark the game loads with the mod — common/bookmarks through the layers, a file of the same name
//      replacing the lower layer's wholesale (an empty one replaces it with nothing), replace_path honoured — else the base game's;
//      GET /api/focus/tree-list says which ({ date, source });
//   2. a load_focus_tree in a dated block on or before the start is the tree the country starts with ("loaded"); one in a block after
//      it is not (the country keeps the tree its rule gives it); the same history over a 1936 start loads nothing;
//   3. the notes say precisely when: "At the start of the game" for a block on or before the start, "In a game started on or after
//      2011.1.1" for one after it, and the load note names the history line's date and an event's happening;
//   4. going back to the generic tree is refused for a tree a dated block loads at the start, and the refusal names the block and the
//      start date; over a 1936 start, where that block never runs, it is offered.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-dated-start-"));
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
const NAMES = { SYR: "Syria", IRQ: "Iraq", JOR: "Jordan", LEB: "Lebanon" };
const bookmark = (date, extra = "") => `bookmarks = {\n\tbookmark = {\n\t\tname = "B_${date.replace(/\./g, "_")}"\n\t\tdate = ${date}\n\t\t"SYR" = { history = "SYR_DESC" }\n${extra}\t}\n}\n`;
const focus = (id) => `\tfocus = {\n\t\tid = ${id}\n\t\tx = 0\n\t\ty = 0\n\t\tcost = 10\n\t}\n`;
write(GAME, {
  "hoi4.exe": "not really an exe",
  "common/country_tags/00_countries.txt": Object.keys(NAMES).map((t) => `${t} = "countries/${t}.txt"`).join("\n") + "\n",
  "common/bookmarks/the_gathering_storm.txt": bookmark("1936.1.1.12", "\t\tdefault = yes\n"),
  "common/national_focus/generic.txt": "focus_tree = {\n\tid = generic_focus\n\tcountry = { factor = 1 }\n\tdefault = yes\n" + focus("gen_a") + focus("gen_b") + "}\n",
  "localisation/english/countries_l_english.yml": `${BOM}l_english:\n` + Object.entries(NAMES).map(([k, v]) => ` ${k}:0 "${v}"\n`).join(""),
});
const mod = (folder, name, files, extra = "") => write(path.join(MODS, folder), { "descriptor.mod": `name="${name}"\nsupported_version="1.*"\n${extra}`, ...files });
// the trees and histories every mod below ships: Syria's tree (its rule picks Syria too), a tree only a history loads
const COMMON = {
  "common/national_focus/syria.txt": "focus_tree = {\n\tid = syria_2000\n\tcountry = { factor = 0 modifier = { add = 10 tag = SYR } }\n" + focus("syr_a") + "}\n",
  "common/national_focus/levant.txt": "focus_tree = {\n\tid = levant_focus\n\tcountry = { factor = 0 }\n" + focus("lev_a") + "}\n",
  "history/countries/SYR - Syria.txt": "capital = 1\n2000.1.1 = {\n\tload_focus_tree = syria_2000\n}\n",
  "history/countries/IRQ - Iraq.txt": "capital = 1\n2011.1.1 = {\n\tload_focus_tree = levant_focus\n}\n",
  "history/countries/JOR - Jordan.txt": "capital = 1\nload_focus_tree = { tree = levant_focus keep_completed = yes }\n",
  "history/countries/LEB - Lebanon.txt": "capital = 1\n2000.1.1 = {\n\tcomplete_national_focus = gen_a\n}\n2011.1.1 = {\n\tcomplete_national_focus = gen_b\n\tload_focus_tree = generic_focus\n}\n",
  "events/lev.txt": "add_namespace = lev\ncountry_event = {\n\tid = lev.1\n\toption = {\n\t\tname = lev.1.a\n\t\tload_focus_tree = generic_focus\n\t}\n}\n",
};
// Millennium Dawn's shape: the base game's bookmark file replaced by an empty one of the same name, a 2000 bookmark and a later one
const DAWN = mod("dawn", "Dawn", { ...COMMON,
  "common/bookmarks/the_gathering_storm.txt": "\n",
  "common/bookmarks/blitzkrieg.txt": bookmark("2000.1.1.12", "\t\tdefault = yes\n"),
  "common/bookmarks/later.txt": bookmark("2011.1.1.12"),
});
const NOBOOK = mod("nobook", "No Bookmarks", { ...COMMON });   // no bookmark of its own: the base game's 1936 start
const REPLACED = mod("replaced", "Replaced", { ...COMMON, "common/bookmarks/fifties.txt": bookmark("1950.1.1.12") }, 'replace_path="common/bookmarks"\n');

const S = require("./server.js");
let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label + (detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600)));
};

(async () => {
  let srv = null;
  try {
    srv = await new Promise((resolve, reject) => { const s = S.createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const get = (u, q) => fetch(base + u + "?" + new URLSearchParams(q)).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const list = async (m) => (await get("/api/focus/tree-list", { modPath: m })).body || {};
    const entry = (L, t) => (L.countries || []).find((c) => c.tag === t) || {};

    console.log("1. the date a game of each mod starts on");
    const D = await list(DAWN), N = await list(NOBOOK), R = await list(REPLACED);
    rec("Dawn: 2000.1.1.12, its earliest bookmark — the base game's 1936 file is replaced by an empty one, the 2011 one is later", D.start && D.start.date === "2000.1.1.12" && D.start.source === "bookmark", D.start);
    rec("No Bookmarks: the base game's bookmark, which loads with it: 1936.1.1.12", N.start && N.start.date === "1936.1.1.12" && N.start.source === "bookmark", N.start);
    rec("Replaced (replace_path = common/bookmarks): its own 1950.1.1.12, the base game's not loaded", R.start && R.start.date === "1950.1.1.12" && R.start.source === "bookmark", R.start);

    console.log("\n2. what each country starts with");
    rec("Dawn: Syria starts with syria_2000, which its 2000.1.1 block loads", entry(D, "SYR").kind === "loaded" && entry(D, "SYR").treeId === "syria_2000", entry(D, "SYR"));
    rec("Dawn: Jordan starts with levant_focus, which its undated load_focus_tree = { tree = … } loads", entry(D, "JOR").kind === "loaded" && entry(D, "JOR").treeId === "levant_focus", entry(D, "JOR"));
    rec("Dawn: Iraq's 2011.1.1 block is after the start: it starts with the generic tree", entry(D, "IRQ").kind === "generic" && entry(D, "IRQ").treeId === "generic_focus", entry(D, "IRQ"));
    rec("No Bookmarks (1936): Syria's 2000.1.1 block never runs at the start — its tree is its own by the tree's rule, not loaded", entry(N, "SYR").kind === "own" && entry(N, "SYR").treeId === "syria_2000", entry(N, "SYR"));
    rec("Replaced (1950): the same", entry(R, "SYR").kind === "own", entry(R, "SYR"));

    console.log("\n3. the notes say when");
    const notesOf = async (m, tag) => ((await get("/api/focus/country-own-tree/preview", { modPath: m, tag })).body || {}).notes || [];
    const texts = (ns, kind) => ns.filter((x) => x.kind === kind).map((x) => String(x.text || ""));
    const dl = await notesOf(DAWN, "LEB");
    const dh = texts(dl, "history");
    rec("Dawn, Lebanon: its 2000.1.1 block is the start: \"At the start of the game Lebanon begins with 1 focus …\"", dh.some((t) => /^At the start of the game Lebanon begins with 1 focus of the generic tree already done: gen_a\./.test(t)), dh);
    rec("…its 2011.1.1 block is not: \"In a game started on or after 2011.1.1 Lebanon begins with …\"", dh.some((t) => /^In a game started on or after 2011\.1\.1 Lebanon begins with 1 focus of the generic tree already done: gen_b\./.test(t)), dh);
    const dload = texts(dl, "load_focus_tree").join(" ");
    const places = ["in a game started on or after 2011.1.1 (LEB - Lebanon.txt's history)", "when the event lev.1 happens"];
    const loadNote = (a, b) => `Lebanon is given the generic tree back (load_focus_tree = generic_focus) ${a} or ${b}: from then on the game uses the generic tree for Lebanon, not its own tree.`;
    rec("…the load note says when: in a game started on or after 2011.1.1 (its history), or when the event lev.1 happens",
      dload === loadNote(places[0], places[1]) || dload === loadNote(places[1], places[0]), dload);
    const nh = texts(await notesOf(NOBOOK, "LEB"), "history");
    rec("No Bookmarks (1936), Lebanon: both blocks are after the start, and say so", nh.some((t) => /^In a game started on or after 2000\.1\.1 Lebanon/.test(t)) && nh.some((t) => /^In a game started on or after 2011\.1\.1 Lebanon/.test(t)) && !nh.some((t) => /^At the start/.test(t)), nh);

    console.log("\n4. going back to the generic tree");
    const back = (m) => get("/api/focus/country-own-tree/unassign-preview", { modPath: m, tag: "SYR", relPath: "common/national_focus/syria.txt" });
    const d4 = await back(DAWN);
    rec("Dawn: refused, naming the line, its 2000.1.1 block and the start date",
      d4.status === 400 && /^Syria \(SYR\) starts with syria_2000 because its history, history\/countries\/SYR - Syria\.txt, loads it on line 3 \(load_focus_tree = syria_2000\), inside its 2000\.1\.1 block, which runs at the start of a game of this mod \(2000\.1\.1\.12\)/.test(String((d4.body || {}).error || "")), d4.body);
    const n4 = await back(NOBOOK);
    rec("No Bookmarks (1936): offered — the block never runs at the start", n4.status === 200 && n4.body && n4.body.ok === true && n4.body.treeId === "syria_2000", n4.body);
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    try { if (srv) { srv.closeAllConnections(); srv.close(); } } catch (_) {}
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
