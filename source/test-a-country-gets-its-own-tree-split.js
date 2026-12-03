// ⛔ #a-country-gets-its-own-tree (S5-S8) — EDITING A COUNTRY THAT SHARES A TREE GIVES IT ITS OWN; NOTHING ELSE CHANGES.
//
// The owner: editing a country that falls back to the generic tree must change only that country, by giving it a tree file of
// its own; "New tree → Generic" puts it back. The server half, on layered fixtures:
//   S5  /api/focus/country-own-tree/preview + POST: who may split (generic and group trees; not a country's own, a history's
//       load_focus_tree, a dynamic tag); the names, free in EVERY layer; the branches judged for the country; keep nothing by
//       default unless the tree has no focuses of its own; the notes, scoped to the country (a check only another country can
//       meet is never named); names first and the tree last, English text as it is and every other language as an alias; an
//       add-on over a LOCAL base mod writes only into the add-on (the base byte-identical); a CRLF source gives a CRLF-only copy;
//       a failure half-way leaves nothing behind (what was written is moved out to Nova's store, never deleted); a Workshop mod
//       the modder picked is split like any mod of theirs; `reuse` gives an unassigned copy back instead of copying.
//   S6  unassign-preview + unassign: only the country block changes, no file goes; the references that keep pointing at the
//       tree; the country then scores back to the generic tree; a tree naming two countries is refused.
//   S7  copy-into-mod: the same relative path, byte for byte; refused when the mod has it, or no lower layer does.
//   S8  copy-generic finds Millennium Dawn's generic tree (00_generic.txt, factor 2) by the list's rule, keeps its links, replaces
//       a nested country block whole, takes a tree id and ids no layer has; the focus editor's localisation auto-pick passes over a
//       names file a copy wrote.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-own-tree-"));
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
const crlf = (s) => s.replace(/\r\n/g, "\n").replace(/\n/g, "\r\n");
const loneLf = (s) => { let n = 0; for (let i = 0; i < s.length; i++) if (s[i] === "\n" && s[i - 1] !== "\r") n++; return n; };
const BOM = String.fromCharCode(0xfeff);

// ── The base game ────────────────────────────────────────────────────────────────────────────────────────────────────────
const f = (id, body = "") => `\tfocus = {\n\t\tid = ${id}\n\t\tx = 0\n\t\ty = 0\n\t\tcost = 10\n${body}\t}\n`;
const TAGS = ["GER", "ITA", "RSI", "BHU", "NEP", "BEL", "HOL", "LUX", "SWE"];
write(GAME, {
  "hoi4.exe": "not really an exe",
  "common/country_tags/00_countries.txt": TAGS.map((t) => `${t} = "countries/${t}.txt"`).join("\n") + "\n",
  "common/country_tags/zz_dynamic_countries.txt": `dynamic_tags = yes\nD01 = "countries/D01.txt"\n`,
  "common/national_focus/generic.txt": "focus_tree = {\n\tid = generic_focus\n\tcountry = {\n\t\tfactor = 1\n\t}\n\tdefault = yes\n"
    + "\tshared_focus = SH_open\n\tshared_focus = BNL_joint\n\tshortcut = { name = gen_a target = gen_a }\n"
    + f("gen_a", "\t\tcompletion_reward = { add_ideas = gen_a }\n")
    + f("gen_b", "\t\tprerequisite = { focus = gen_a }\n\t\trelative_position_id = gen_a\n")
    + f("gen_c", "\t\tmutually_exclusive = { focus = gen_b }\n\t\tavailable = { has_completed_focus = gen_a }\n")
    + "}\n",
  "common/national_focus/shared.txt": "shared_focus = {\n\tid = SH_open\n\tallow_branch = { tag = BHU }\n\tx = 0\n\ty = 5\n\tcost = 5\n}\n"
    + "shared_focus = {\n\tid = SH_open_child\n\tprerequisite = { focus = SH_open }\n\tx = 0\n\ty = 6\n\tcost = 5\n}\n"
    + "joint_focus = {\n\tid = BNL_joint\n\tallow_branch = { OR = { tag = BEL tag = HOL tag = LUX } }\n\tx = 2\n\ty = 5\n\tcost = 5\n}\n",
  "common/national_focus/italy.txt": "focus_tree = {\n\tid = italian_focus\n\tcountry = { factor = 0 modifier = { add = 10 OR = { tag = ITA tag = RSI } } }\n\tdefault = no\n" + f("ita_a") + "}\n",
  "common/national_focus/germany.txt": "focus_tree = {\n\tid = german_focus\n\tcountry = { factor = 0 modifier = { add = 10 tag = GER } }\n\tdefault = no\n" + f("ger_a") + "}\n",
  // names Nepal's copy cannot have: a focus id with its prefix, its tree id, and its file
  "common/national_focus/NEP_focus.txt": "focus_tree = {\n\tid = NEP_focus\n\tcountry = { factor = 0 }\n\tdefault = no\n" + f("NEP_gen_a") + "}\n",
  "history/countries/BHU - Bhutan.txt": "capital = 1\n1939.1.1 = {\n\tcomplete_national_focus = gen_a\n}\n",
  "history/countries/GER - Germany.txt": "capital = 1\n",
  "common/decisions/checks.txt": "GER_cat = {\n\tallowed = { tag = GER }\n\tGER_only_check = {\n\t\tavailable = { has_focus_tree = generic_focus }\n\t}\n}\n"
    + "open_cat = {\n\topen_check = {\n\t\tavailable = { has_focus_tree = generic_focus }\n\t}\n}\n",
  "events/give_back.txt": "country_event = {\n\tid = give_back.1\n\tis_triggered_only = yes\n\toption = { load_focus_tree = generic_focus }\n}\n",
  "localisation/english/focus_l_english.yml": `${BOM}l_english:\n gen_a:0 "Army A"\n gen_a_desc:0 "Desc of A"\n gen_b:0 "Navy B"\n gen_c:0 "Air C"\n open_check:0 "Open Check"\n GER_only_check:0 "German Check"\n`,
  "localisation/german/focus_l_german.yml": `${BOM}l_german:\n gen_a:0 "Heer A"\n`,
});
let n = 0;
const mod = (folder, name, files, deps = [], where = MODS) => write(path.join(where, folder), {
  "descriptor.mod": `name="${name}"\nsupported_version="1.*"\n` + (deps.length ? `dependencies={\n${deps.map((d) => `\t"${d}"`).join("\n")}\n}\n` : ""),
  ...files,
});
const PLAIN = mod("plain", "Plain", {
  "localisation/english/plain_l_english.yml": `${BOM}l_english:\n plain_key:0 "Mine"\n`,
  // a file of the modder's that sorts after the names file a split writes (BHU_focus_l_english.yml): the names file still goes last
  "localisation/english/zeta_l_english.yml": `${BOM}l_english:\n zeta_key:0 "Zeta"\n`,
  "common/decisions/bhu.txt": "bhu_cat = {\n\tbhu_after = {\n\t\tavailable = { has_completed_focus = BHU_gen_a }\n\t}\n}\n",
});
// (b)+(c)+(e) Millennium Dawn's shape, as a LOCAL base mod, every file CRLF: the focus folder replaced, a factor-2 generic tree with a
// nested country block, a dummy default — and names an automatic copy must not take: a tree `addon_focus_tree`, a focus `addon_md_a`.
const LOCAL_BASE = mod("localbase", "Local Base", {
  "common/national_focus/00_generic.txt": crlf("focus_tree = {\n\tid = generic_focus\n\tcountry = {\n\t\tfactor = 2\n\t\tmodifier = {\n\t\t\tadd = 0\n\t\t\ttag = SWE\n\t\t}\n\t}\n\tdefault = no\n\tshared_focus = AU_root\n"
    + f("md_a") + f("md_b", "\t\tprerequisite = { focus = md_a }\n") + "}\n"),
  "common/national_focus/00_dummy.txt": crlf("focus_tree = {\n\tid = dummy_generic_focus\n\tcountry = { factor = 0 }\n\tdefault = yes\n" + f("dummy_a") + "}\n"),
  "common/national_focus/au.txt": crlf("shared_focus = {\n\tid = AU_root\n\tx = 0\n\ty = 3\n\tcost = 5\n}\n"),
  "common/national_focus/taken.txt": crlf("focus_tree = {\n\tid = addon_focus_tree\n\tcountry = { factor = 0 }\n\tdefault = no\n" + f("addon_md_a") + "}\n"),
  "localisation/english/md_l_english.yml": crlf(`${BOM}l_english:\n md_a:0 "MD Army"\n md_b:0 "MD Navy"\n md_b_desc:0 "MD Navy desc"\n`),
});
fs.appendFileSync(path.join(LOCAL_BASE, "descriptor.mod"), 'replace_path="common/national_focus"\n');
const ADDON = mod("addon", "Addon", {}, ["Local Base"]);
// (d) a generic tree with no focuses of its own: only shared trees
const NOFOC_BASE = mod("nofocbase", "Nofoc Base", {
  "common/national_focus/generic.txt": "focus_tree = {\n\tid = generic_focus\n\tcountry = { factor = 1 }\n\tdefault = yes\n\tshared_focus = LB_one\n\tshared_focus = LB_two\n}\n",
  "common/national_focus/lb.txt": "shared_focus = {\n\tid = LB_one\n\tallow_branch = { tag = BHU }\n\tx = 0\n\ty = 0\n\tcost = 5\n}\nshared_focus = {\n\tid = LB_two\n\tallow_branch = { tag = GER }\n\tx = 1\n\ty = 0\n\tcost = 5\n}\n",
});
const NOFOC = mod("nofoc", "Nofoc", {}, ["Nofoc Base"]);
// a mod whose focus folder is a FILE: the tree's write fails after its names were written
const BROKEN = mod("broken", "Broken", { "common/national_focus": "not a folder" });
const WS = mod("2000001", "Workshop Thing", {}, [], WORKSHOP);

const S = require("./server.js");
const { createApp, setFocusTreeCountryBlock, novaTreeCountryBlock, readNovaCountryCopyMarker } = S;
const { maskJsComments } = require("./testlib-strip-comments.js");
const FTP = require("./public/focus-tree-picker.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label);
};
const listFiles = (dir) => {
  const out = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { out.push(path.relative(dir, p).replace(/\\/g, "/") + "/"); walk(p); } else out.push(path.relative(dir, p).replace(/\\/g, "/")); } };
  walk(dir);
  return out.sort();
};
const hashDir = (dir) => listFiles(dir).map((r) => r.endsWith("/") ? r : `${r}:${crypto.createHash("sha1").update(fs.readFileSync(path.join(dir, r))).digest("hex")}`).join("\n");
const read = (dir, rel) => fs.readFileSync(path.join(dir, ...rel.split("/")), "utf8");

(async () => {
  let srv = null;
  try {
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const get = (u, q) => fetch(base + u + "?" + new URLSearchParams(q)).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const post = (u, b) => fetch(base + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const country = async (m, tag) => ((await get("/api/focus/tree-list", { modPath: m })).body.countries || []).find((c) => c.tag === tag) || {};
    const preview = async (m, tag) => (await get("/api/focus/country-own-tree/preview", { modPath: m, tag })).body || {};

    console.log("\nS5. who may have a tree of its own");
    const ger = await get("/api/focus/country-own-tree/preview", { modPath: PLAIN, tag: "GER" });
    rec("a country with its own tree is refused, in words", ger.status === 400 && /already has its own tree \(german_focus/.test(ger.body.error), ger.body);
    const dyn = await get("/api/focus/country-own-tree/preview", { modPath: PLAIN, tag: "D01" });
    rec("a dynamic tag is refused", dyn.status === 400 && /not a country that loads/.test(dyn.body.error), dyn.body);
    const ita = await preview(PLAIN, "ITA");
    rec("a country on a group tree may (italian_focus, shared with RSI)", ita.ok && ita.kind === "group" && ita.source.treeId === "italian_focus" && ita.target.treeId === "ITA_focus", ita);

    console.log("\nS5. the preview for a country on the generic tree");
    const pv = await preview(PLAIN, "BHU");
    rec("Bhutan, generic, from the base game's generic.txt", pv.ok && pv.kind === "generic" && pv.source.treeId === "generic_focus" && pv.source.relPath === "common/national_focus/generic.txt" && pv.source.layer === "base", pv);
    rec("the target: BHU_focus.txt, tree BHU_focus, ids BHU_…", pv.target && pv.target.relPath === "common/national_focus/BHU_focus.txt" && pv.target.treeId === "BHU_focus" && pv.target.prefix === "BHU_", pv.target);
    const br = new Map((pv.branches || []).map((b) => [b.rootId, b]));
    rec("its shared trees judged for Bhutan: SH_open yes (it names BHU), BNL_joint no", br.get("SH_open") && br.get("SH_open").verdict === "yes" && br.get("SH_open").focusCount === 2 && br.get("BNL_joint") && br.get("BNL_joint").verdict === "no" && br.get("BNL_joint").joint === true, pv.branches);
    rec("keep nothing by default (the owner's choice)", Array.isArray(pv.keepByDefault) && pv.keepByDefault.length === 0, pv.keepByDefault);
    const notes = (pv.notes || []).map((x) => x.kind + ": " + x.text);
    const note = (kind) => (pv.notes || []).find((x) => x.kind === kind);
    rec("a note: in the 1939 start it begins with Army A done, and its own tree with none", note("history") && /1939\.1\.1/.test(note("history").text) && /Army A/.test(note("history").text), notes);
    rec("a note names the unscoped has_focus_tree check, by its name", note("has_focus_tree") && /Open Check/.test(note("has_focus_tree").text), notes);
    rec("…and NOT the one only Germany can take (the cry-wolf rule)", !notes.some((t) => /German Check|GER_only_check/.test(t)), notes);
    rec("a note names the event that gives the generic tree back", note("load_focus_tree") && /give_back\.1/.test(note("load_focus_tree").text), notes);
    rec("a note: it does not follow later changes, including game updates", note("does-not-follow") && /including game updates/.test(note("does-not-follow").text), notes);
    rec("no joint note for Bhutan, whom the joint branch leaves out", !note("joint"), notes);
    const bel = await preview(PLAIN, "BEL");
    const bj = (bel.branches || []).find((b) => b.rootId === "BNL_joint") || {};
    rec("Belgium: the joint branch reaches it, with HOL and LUX as partners, and a note says it leaves them", bj.verdict === "yes" && JSON.stringify(bj.partners) === '["HOL","LUX"]' && (bel.notes || []).some((x) => x.kind === "joint" && /BNL_joint/.test(x.text)), bel);
    rec("no history note for Belgium, which completes nothing", !(bel.notes || []).some((x) => x.kind === "history"), bel.notes);
    const nf = await preview(NOFOC, "BHU");
    rec("a generic tree with no focuses of its own: the shared trees that reach the country are kept by default, and a note says why",
      nf.ok && nf.ownFocuses === 0 && JSON.stringify(nf.keepByDefault) === '["LB_one"]' && (nf.notes || []).some((x) => x.kind === "branches-kept"), nf);
    // the confirm (public/focus-tree-picker.js) renders that answer: what the server keeps by default is a choice, TICKED
    const nfWords = FTP.giveOwnTreeWords(nf, "Nofoc", () => "");
    rec("…and the confirm offers it ticked, as a choice the modder can untick",
      nfWords.choices.length === 1 && nfWords.choices[0].rootId === "LB_one" && nfWords.choices[0].checked === true, nfWords.choices);
    const np = await preview(PLAIN, "NEP");
    rec("names no layer has: NEP_2_ ids, tree NEP_focus_2, file NEP_focus_2.txt (the base game has NEP_gen_a, NEP_focus and NEP_focus.txt)",
      np.target && np.target.prefix === "NEP_2_" && np.target.treeId === "NEP_focus_2" && np.target.relPath === "common/national_focus/NEP_focus_2.txt", np.target);

    console.log("\nS5. the split");
    const before = new Set(listFiles(PLAIN));
    const dry = await post("/api/focus/country-own-tree", { modPath: PLAIN, tag: "BHU", keep: [], dryRun: true });
    rec("dryRun answers every file it would write, and writes none", dry.status === 200 && dry.body.dryRun === true && dry.body.files.length === 3 && listFiles(PLAIN).join() === [...before].join(), dry.body);
    const sp = await post("/api/focus/country-own-tree", { modPath: PLAIN, tag: "BHU", keep: [] });
    rec("the split answers ok, naming what it wrote: the names first, the tree last", sp.status === 200 && sp.body.ok && JSON.stringify(sp.body.written) ===
      JSON.stringify(["localisation/english/BHU_focus_l_english.yml", "localisation/german/BHU_focus_l_german.yml", "common/national_focus/BHU_focus.txt"]), sp.body);
    const added = listFiles(PLAIN).filter((r) => !before.has(r) && !r.endsWith("/"));
    rec("…and those are the only files added", JSON.stringify(added.sort()) === JSON.stringify(sp.body.written.slice().sort()), added);
    const tree = read(PLAIN, "common/national_focus/BHU_focus.txt");
    rec("the tree: Bhutan's marker first, its own id and rule, default = no", (readNovaCountryCopyMarker(tree) || {}).tag === "BHU" && /\tid = BHU_focus\n/.test(tree) && /tag = BHU/.test(tree) && /default = no/.test(tree) && !/default = yes/.test(tree), tree.slice(0, 500));
    rec("…its focuses and their references renamed, the idea not", /id = BHU_gen_a\n/.test(tree) && /prerequisite = \{ focus = BHU_gen_a \}/.test(tree) && /relative_position_id = BHU_gen_a/.test(tree) && /has_completed_focus = BHU_gen_a/.test(tree) && /target = BHU_gen_a/.test(tree) && /add_ideas = gen_a\b/.test(tree), tree);
    rec("…and no shared tree kept (keep: [])", !/shared_focus/.test(tree));
    const en = read(PLAIN, "localisation/english/BHU_focus_l_english.yml");
    rec("English names: BOM, header, the names marker, the text as it is", en.startsWith(BOM + "l_english:\n# Nova: names for common/national_focus/BHU_focus.txt\n") && en.includes(' BHU_gen_a:0 "Army A"') && en.includes(' BHU_gen_a_desc:0 "Desc of A"') && en.includes(' BHU_gen_c:0 "Air C"'), en);
    const de = read(PLAIN, "localisation/german/BHU_focus_l_german.yml");
    rec("German names: an alias to the source's key, for the key German has", de.startsWith(BOM + "l_german:\n") && de.includes(' BHU_gen_a:0 "$gen_a$"') && !de.includes("BHU_gen_b"), de);
    const bhu = await country(PLAIN, "BHU");
    rec("the list: Bhutan now starts with its own tree, a Nova copy, in the mod", bhu.kind === "own" && bhu.treeId === "BHU_focus" && bhu.novaCopy === true && bhu.layer === "mod", bhu);
    const nep = await country(PLAIN, "NEP");
    rec("…and Nepal still with the generic one", nep.kind === "generic" && nep.treeId === "generic_focus", nep);
    const again = await post("/api/focus/country-own-tree", { modPath: PLAIN, tag: "BHU", keep: [] });
    rec("a second split of a country that has its own tree now is refused", again.status === 400 && /already has its own tree/.test(again.body.error), again.body);
    const st = await get("/api/localization/status", { modPath: PLAIN });
    const files = (st.body.files || []).map((x) => path.basename(x));
    rec("the localisation status lists the modder's own file first and the names file last, naming it in novaNamesFiles",
      JSON.stringify(files) === JSON.stringify(["plain_l_english.yml", "zeta_l_english.yml", "BHU_focus_l_english.yml"]) && (st.body.novaNamesFiles || []).map((x) => path.basename(x)).join() === "BHU_focus_l_english.yml", st.body);

    console.log("\nS5. an add-on over a LOCAL base mod, every file of it CRLF");
    const baseHash = hashDir(LOCAL_BASE);
    const ap = await preview(ADDON, "BHU");
    rec("Bhutan's tree there is the base mod's factor-2 generic_focus", ap.ok && ap.kind === "generic" && ap.source.relPath === "common/national_focus/00_generic.txt" && ap.source.layer === "dependency", ap);
    const as = await post("/api/focus/country-own-tree", { modPath: ADDON, tag: "BHU", keep: ["AU_root"] });
    rec("the split writes into the add-on", as.status === 200 && as.body.ok && fs.existsSync(path.join(ADDON, "common", "national_focus", "BHU_focus.txt")), as.body);
    rec("…and the base mod is byte-identical", hashDir(LOCAL_BASE) === baseHash);
    const at = read(ADDON, "common/national_focus/BHU_focus.txt");
    rec("a CRLF source gives a CRLF-only copy", loneLf(at) === 0 && (at.match(/\r\n/g) || []).length > 10, { lone: loneLf(at) });
    rec("…its names file CRLF too", loneLf(read(ADDON, "localisation/english/BHU_focus_l_english.yml")) === 0);
    rec("…the kept shared tree linked, the nested country block replaced whole", /shared_focus = AU_root\r\n/.test(at) && !/SWE/.test(at) && /tag = BHU/.test(at), at.slice(0, 400));

    console.log("\nS5. a failure half-way");
    const brokenBefore = hashDir(BROKEN);
    const bf = await post("/api/focus/country-own-tree", { modPath: BROKEN, tag: "BHU", keep: [] });
    rec("the split fails and says nothing was written", bf.status === 400 && /^Nothing was written: /.test(bf.body.error || ""), bf.body);
    rec("…and nothing was: the mod is as it was, its new localisation folders gone too", hashDir(BROKEN) === brokenBefore, listFiles(BROKEN));
    const store = path.join(process.env.NOVA_HOME_DIR || os.homedir(), ".nova", "copies_taken_back");
    const kept = fs.existsSync(store) ? listFiles(store).filter((r) => /BHU_focus_l_english\.yml$/.test(r)) : [];
    rec("…what it had written was MOVED to Nova's store, not deleted", kept.length >= 1, kept);
    // ⛔ #a-workshop-download-is-the-users-to-edit — a Steam Workshop download the modder picked is split like any mod of theirs:
    // the preview the page asks first does not call it read-only, and the split writes into it
    const wsp = await preview(WS, "BHU");
    rec("a Steam Workshop download's preview does not call it read-only", wsp.ok && !wsp.readOnly, wsp);
    const wsr = await post("/api/focus/country-own-tree", { modPath: WS, tag: "BHU", keep: [] });
    rec("…and the split is not refused as one, and writes into it", wsr.status === 200 && !/Steam Workshop download/.test(String(wsr.body.error || ""))
      && listFiles(WS).length > 1, { res: wsr.body, files: listFiles(WS) });

    console.log("\nS6. back to the generic tree");
    const up = await get("/api/focus/country-own-tree/unassign-preview", { modPath: PLAIN, tag: "BHU", relPath: "common/national_focus/BHU_focus.txt" });
    rec("the preview names the mod's file that still points at the tree", up.status === 200 && (up.body.references || []).some((r) => r.relPath === "common/decisions/bhu.txt" && r.ids.includes("BHU_gen_a")), up.body);
    rec("…and not the tree's own file", !(up.body.references || []).some((r) => r.relPath === "common/national_focus/BHU_focus.txt"), up.body.references);
    const treeBefore = read(PLAIN, "common/national_focus/BHU_focus.txt");
    const filesBefore = listFiles(PLAIN).join();
    const un = await post("/api/focus/country-own-tree/unassign", { modPath: PLAIN, tag: "BHU", relPath: "common/national_focus/BHU_focus.txt" });
    const treeAfter = read(PLAIN, "common/national_focus/BHU_focus.txt");
    rec("unassign answers ok", un.status === 200 && un.body.ok, un.body);
    rec("…only the country block changed, to nobody's", treeAfter === setFocusTreeCountryBlock(treeBefore, "BHU_focus", novaTreeCountryBlock("")) && /country = \{ factor = 0 \}/.test(treeAfter) && treeAfter.replace(/country = \{ factor = 0 \}/, "") === treeBefore.replace(/country = \{[\s\S]*?\n\t\}/, ""), treeAfter.slice(0, 400));
    rec("…and no file went", listFiles(PLAIN).join() === filesBefore);
    const back = await country(PLAIN, "BHU");
    rec("Bhutan scores back to the generic tree, its copy offered back", back.kind === "generic" && back.treeId === "generic_focus" && back.unassignedCopy && back.unassignedCopy.relPath === "common/national_focus/BHU_focus.txt", back);
    const twoTags = mod("two", "Two", { "common/national_focus/pair.txt": "focus_tree = {\n\tid = pair_focus\n\tcountry = { factor = 0 modifier = { add = 10 OR = { tag = BHU tag = NEP } } }\n" + f("pair_a") + "}\n" });
    const tw = await post("/api/focus/country-own-tree/unassign", { modPath: twoTags, tag: "BHU", relPath: "common/national_focus/pair.txt" });
    rec("a tree naming two countries is refused", tw.status === 400 && /no other country/.test(tw.body.error), tw.body);
    const pre = await preview(PLAIN, "BHU");
    rec("a later split offers the unassigned copy back", pre.reuse && pre.reuse.relPath === "common/national_focus/BHU_focus.txt" && pre.reuse.treeId === "BHU_focus", pre.reuse);
    const filesBeforeReuse = listFiles(PLAIN).join();
    const ru = await post("/api/focus/country-own-tree", { modPath: PLAIN, tag: "BHU", reuse: true });
    rec("reuse gives that copy back instead of copying: the same file, no new one", ru.status === 200 && ru.body.reused === true && JSON.stringify(ru.body.written) === '["common/national_focus/BHU_focus.txt"]' && listFiles(PLAIN).join() === filesBeforeReuse, ru.body);
    rec("…its tree as it was before Back to generic", read(PLAIN, "common/national_focus/BHU_focus.txt") === treeBefore);
    rec("…and Bhutan starts with it again", (await country(PLAIN, "BHU")).kind === "own");

    console.log("\nS7. a lower layer's file into the mod");
    const cm = await post("/api/focus/copy-into-mod", { modPath: PLAIN, relPath: "common/national_focus/germany.txt" });
    rec("copied to the same relative path, byte for byte", cm.status === 200 && cm.body.ok && read(PLAIN, "common/national_focus/germany.txt") === read(GAME, "common/national_focus/germany.txt"), cm.body);
    rec("…saying later updates of the original do not reach it", /do not reach your copy/.test(cm.body.note || "") && /the base game/.test(cm.body.note || ""), cm.body.note);
    rec("…and Germany's tree is now the mod's", (await country(PLAIN, "GER")).layer === "mod");
    const cm2 = await post("/api/focus/copy-into-mod", { modPath: PLAIN, relPath: "common/national_focus/germany.txt" });
    rec("a second copy is refused: the mod has that path", cm2.status === 400 && /already has/.test(cm2.body.error), cm2.body);
    const cm3 = await post("/api/focus/copy-into-mod", { modPath: PLAIN, relPath: "common/national_focus/nowhere.txt" });
    rec("a path no lower layer loads is refused", cm3.status === 400 && /No layer below/.test(cm3.body.error), cm3.body);

    console.log("\nS8. Copy Generic Tree on Millennium Dawn's shape");
    const baseHash2 = hashDir(LOCAL_BASE);
    const cg = await post("/api/mod/copy-generic-focus-tree", { modPath: ADDON });
    const cgRel = cg.body && cg.body.focusTreePath ? path.relative(ADDON, cg.body.focusTreePath).replace(/\\/g, "/") : "";
    const ct = cgRel ? read(ADDON, cgRel) : "";
    rec("it copies the base mod's 00_generic.txt generic_focus, by the list's rule", cg.status === 200 && /Local Base/.test(cg.body.copiedFrom) && /a copy of generic_focus from common\/national_focus\/00_generic\.txt/.test(ct.split("\n")[0]), cg.body);
    rec("…under a tree id no layer has (the base mod has addon_focus_tree)", cg.body.treeId === "addon_focus_tree_2" && /\tid = addon_focus_tree_2\r?\n/.test(ct), cg.body.treeId);
    rec("…with ids no layer has (the base mod has addon_md_a)", /id = addon_focus_tree_md_a\r?\n/.test(ct) && !/id = addon_md_a\b/.test(ct), ct);
    rec("…keeping its shared link, nobody's country block, default = no", /shared_focus = AU_root/.test(ct) && /\tcountry = \{ factor = 0 \}/.test(ct) && !/SWE|factor = 2/.test(ct) && /default = no/.test(ct), ct.slice(0, 500));
    rec("…its source's line ending, and names in a names file of its own", loneLf(ct) === 0 && cg.body.locFile && /# Nova: names for /.test(read(ADDON, cg.body.locFile)) && /addon_focus_tree_md_b_desc:0 "MD Navy desc"/.test(read(ADDON, cg.body.locFile)), cg.body);
    rec("…saying it is a tree for the owner dialog, not a country's", /no country starts with it yet/.test(cg.body.note || ""), cg.body.note);
    rec("…and the base mod is byte-identical", hashDir(LOCAL_BASE) === baseHash2);

    console.log("\nS8. the focus editor's localisation auto-pick");
    const app = maskJsComments(fs.readFileSync(path.join(__dirname, "public", "app.js"), "utf8").replace(/\r/g, ""));
    const at0 = app.indexOf("async function syncLocalizationTargetFromStatus(");
    const body = at0 === -1 ? "" : app.slice(at0, app.indexOf("\n}\n", at0));
    rec("it reads novaNamesFiles and picks only among the other files", /payload\.novaNamesFiles/.test(body) && /setLocalizationTargetPath\(pickable\[0\]\)/.test(body) && !/setLocalizationTargetPath\(files\[0\]\)/.test(body), body.slice(0, 900));
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    try { if (srv) { srv.closeAllConnections(); srv.close(); } } catch (_) {}
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
