// ⛔ #a-country-gets-its-own-tree (S4) — A COPY OF A TREE IS A NEW TREE: ONLY THAT TREE, ITS OWN IDS, EVERY REFERENCE WITH THEM.
//
// HOI4 needs every focus id and every tree id unique across all that loads, so giving a country its own copy of the generic tree
// (or + New Tree's Copy Generic Tree) has to rename every focus and every place the tree names one AS A FOCUS — and nothing that
// only spells the same word (an idea named after its focus, a shortcut's loc key, an inlay window's id). buildCountryTreeCopy is
// that copier, pure. What this pins, on a fixture that carries every reference key the copier knows (TREE_COPY_FOCUS_REF_KEYS, read
// from server.js, not typed here) and a `target` inside a shortcut:
//   1. only the chosen tree's block comes along: no sibling statement, no other tree; the marker is the first line;
//   2. `id` is the new tree id; the country block is replaced WHOLE — a nested modifier included — by the tag's own rule; `default = no`;
//   3. a `shared_focus` link goes unless kept; one a focus of the copy names (a prerequisite into its branch) stays, as forcedRoots;
//   4. every own focus id is renamed under every reference key, the source tree's has_focus_tree with it; the look-alikes are not;
//   5. the focus count is the source's, braces balance, one line ending — the source's (a CRLF source gives a CRLF-only copy);
//   6. with no tag (Copy Generic Tree): nobody's country block, and a marker the list does not read as a country's copy;
//   7. a tree whose last brace is missing (Clausewitz closes it at the end of the file) is copied whole and closed;
//   8. the helpers S5/S6 share: setFocusTreeCountryBlock touches only the country block; historyFocusCompletions;
//      focusFileDefinedIds; and treeRefVerdictFor, the cry-wolf filter of the split's notes.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-tree-copy-"));
process.env.HOI4_ROOT = path.join(ROOT, "game");
process.env.HOI4_MODS_ROOT = path.join(ROOT, "mods");
fs.mkdirSync(process.env.HOI4_ROOT, { recursive: true });
fs.mkdirSync(process.env.HOI4_MODS_ROOT, { recursive: true });
const S = require("./server.js");
const { buildCountryTreeCopy, TREE_COPY_FOCUS_REF_KEYS, novaCountryCopyMarker, novaTreeCopyMarker, readNovaCountryCopyMarker,
  setFocusTreeCountryBlock, historyFocusCompletions, focusFileDefinedIds, treeRefVerdictFor, buildAllowBranchIndex } = S;

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700)));
  if (!ok) fails.push(label);
};
const crlf = (s) => s.replace(/\r\n/g, "\n").replace(/\n/g, "\r\n");
const loneLf = (s) => { let n = 0; for (let i = 0; i < s.length; i++) if (s[i] === "\n" && s[i - 1] !== "\r") n++; return n; };
// braces of the text with comments and strings blanked
const braceBalance = (s) => { let d = 0, min = 0; for (const ch of s.replace(/"[^"\n]*"/g, "").replace(/#[^\n]*/g, "")) { if (ch === "{") d++; else if (ch === "}") { d--; min = Math.min(min, d); } } return { end: d, min }; };
const has = (text, key, value) => new RegExp(`(^|[^\\w.:@-])${key}[ \\t]*=[ \\t]*${value.replace(/[.]/g, "\\.")}(?![\\w.:@-])`, "m").test(text);

// ── The fixture: the generic tree, a sibling statement before it, another tree after it ─────────────────────────────────────
// Each own focus is referred to under EVERY reference key the copier knows — derived from TREE_COPY_FOCUS_REF_KEYS — so a key
// added to the copier and missing here, or one here the copier forgets, fails below.
const refLines = TREE_COPY_FOCUS_REF_KEYS.filter((k) => k !== "focus").map((k) => `\t\t\t${k} = gen_army`).join("\n");
const SOURCE = [
  "# the base game's generic tree",
  "search_filter_prios = { FOCUS_FILTER_POLITICAL = 1 }",
  "focus_tree = {",
  "\tid = generic_focus",
  "\t# who starts with it",
  "\tcountry = {",
  "\t\tfactor = 1",
  "\t\tmodifier = {",
  "\t\t\tadd = 5",
  "\t\t\ttag = SWE",
  "\t\t}",
  "\t}",
  "\tdefault = yes",
  "\treset_on_civilwar = no",
  "\t# the shared trees it links",
  "\tshared_focus = SH_root",
  "\tshared_focus = SH_other",
  "\tinlay_window = { id = gen_army position = { x = 0 y = 0 } }",
  "\tshortcut = { name = gen_army target = gen_army scroll_wheel_factor = 0.8 }",
  "\tfocus = {",
  "\t\tid = gen_army",
  "\t\ticon = gen_army",
  "\t\tx = 0",
  "\t\ty = 0",
  "\t\tcost = 10",
  "\t\tcompletion_reward = {",
  "\t\t\tadd_ideas = gen_army",
  "\t\t\tadd_tech_bonus = { name = gen_army bonus = 0.5 uses = 1 category = infantry_weapons }",
  "\t\t}",
  "\t}",
  "\tfocus = {",
  "\t\tid = gen_navy",
  "\t\tprerequisite = { focus = gen_army }",
  "\t\tmutually_exclusive = { focus = gen_air }",
  "\t\tx = 1",
  "\t\ty = 1",
  "\t\tcost = 10",
  "\t\tavailable = {",
  "\t\t\thas_focus_tree = generic_focus",
  "\t\t}",
  "\t\tcompletion_reward = {",
  "\t\t\tcountry_event = { id = gen_army.1 }",
  refLines,
  "\t\t}",
  "\t}",
  "\tfocus = {",
  "\t\tid = gen_air",
  "\t\tprerequisite = { focus = SH_other_child }   # a focus of a linked branch: that branch must stay",
  "\t\tmutually_exclusive = { focus = gen_navy }",
  "\t\tx = 2",
  "\t\ty = 1",
  "\t\tcost = 10",
  "\t}",
  "}",
  "focus_tree = {",
  "\tid = other_tree",
  "\tcountry = { factor = 0 }",
  "\tfocus = { id = other_a x = 0 y = 0 cost = 1 }",
  "}",
  "",
].join("\n");
const roots = { SH_root: ["SH_root"], SH_root_child: ["SH_root"], SH_other: ["SH_other"], SH_other_child: ["SH_other"] };
const sharedRootsOf = (id) => roots[id] || null;
const marker = novaCountryCopyMarker({ name: "Bhutan", tag: "BHU", sourceTreeId: "generic_focus", sourceRel: "common/national_focus/generic.txt", date: "2026-11-28" });
const copyOf = (text, extra = {}) => buildCountryTreeCopy(text, Object.assign({ sourceTreeId: "generic_focus", tag: "BHU", newTreeId: "BHU_focus", prefix: "BHU_", keepRoots: [], marker, sharedRootsOf }, extra));

console.log("\n1-2. only the tree, its header made the country's");
const c = copyOf(SOURCE);
const T = c.text;
rec("the marker is the first line", T.split("\n")[0] === marker && !!readNovaCountryCopyMarker(T), T.split("\n")[0]);
rec("…and it reads back as Bhutan's copy of generic_focus", (readNovaCountryCopyMarker(T) || {}).tag === "BHU", readNovaCountryCopyMarker(T));
rec("a sibling statement of the file does not come along", !/search_filter_prios/.test(T));
rec("…nor another tree of the file", !/other_tree|other_a/.test(T));
rec("exactly one focus_tree, with the new id", (T.match(/focus_tree\s*=\s*\{/g) || []).length === 1 && /^\tid = BHU_focus\r?$/m.test(T) && !/\bgeneric_focus\b/.test(T.replace(/^#.*$/m, "")), T.slice(0, 400));
const country = (T.match(/\tcountry = \{[\s\S]*?\n\t\}/) || [""])[0];
rec("the country block is replaced WHOLE, its nested modifier with it", /tag = BHU/.test(country) && /add = 100/.test(country) && !/SWE/.test(T) && !/add = 5/.test(T), country);
rec("…and there is one country block", (T.match(/(^|\n)\tcountry = /g) || []).length === 1);
rec("default = no, and no default = yes", /^\tdefault = no\r?$/m.test(T) && !/default = yes/.test(T));
rec("the rest of the header stays: reset_on_civilwar and the inlay window", /reset_on_civilwar = no/.test(T) && /inlay_window = \{ id = gen_army /.test(T));
// the caption above SH_root's line heads SH_other's too, which stays (a focus of the copy needs it): a caption goes with its lines only
// when all of them go, so it stays, over SH_other (#a-removed-link-takes-its-caption)
rec("the header's comments stay where they were; a caption over two links, one of which stays, stays over that one", T.includes("\t# who starts with it\n\tcountry = {") && T.includes("\t# the shared trees it links\n\tshared_focus = SH_other\n") && !/shared_focus = SH_root\b/.test(T), T.slice(0, 600));

console.log("\n3. the links");
rec("an unkept link no focus names goes", !/shared_focus = SH_root\b/.test(T) && c.droppedRoots.join() === "SH_root", c.droppedRoots);
rec("a link a focus of the copy names stays, and is reported as forced", /\tshared_focus = SH_other\r?\n/.test(T) && c.forcedRoots.length === 1 && c.forcedRoots[0].rootId === "SH_other" && c.forcedRoots[0].refs[0].id === "SH_other_child" && c.forcedRoots[0].refs[0].in === "gen_air", c.forcedRoots);
rec("…and the prerequisite into it is left as it is (it is not the copy's focus)", /prerequisite = \{ focus = SH_other_child \}/.test(T));
const kept = copyOf(SOURCE, { keepRoots: ["SH_root"] });
rec("a kept link stays, under its caption", /\t# the shared trees it links\r?\n\tshared_focus = SH_root\b/.test(kept.text) && kept.keptRoots.join() === "SH_root,SH_other" && kept.forcedRoots.length === 1, kept.keptRoots);
rec("a kept root the tree does not link is not added", !/NOT_LINKED/.test(copyOf(SOURCE, { keepRoots: ["NOT_LINKED"] }).text));

console.log("\n4. the renames");
rec("every own focus is renamed in its definition", ["gen_army", "gen_navy", "gen_air"].every((id) => has(T, "id", "BHU_" + id)) && !has(T, "id", "gen_navy") && !has(T, "id", "gen_air"), T);
for (const key of TREE_COPY_FOCUS_REF_KEYS) {
  rec(`${key} = <own focus> is renamed`, has(T, key, "BHU_gen_army") || has(T, key, "BHU_gen_air") || has(T, key, "BHU_gen_navy"), key);
  rec(`…and no ${key} still names an old own id`, !["gen_army", "gen_navy", "gen_air"].some((id) => has(T, key, id)), key);
}
rec("a shortcut's target is renamed, its name (a loc key) is not", /shortcut = \{ name = gen_army target = BHU_gen_army /.test(T), (T.match(/shortcut = \{[^}]*\}/) || [""])[0]);
rec("has_focus_tree = the source tree becomes the copy's id", has(T, "has_focus_tree", "BHU_focus") && !has(T, "has_focus_tree", "generic_focus"));
rec("look-alikes stay: an idea, an icon, a tech bonus's name, an inlay window's id, an event id",
  has(T, "add_ideas", "gen_army") && has(T, "icon", "gen_army") && /add_tech_bonus = \{ name = gen_army /.test(T) && /inlay_window = \{ id = gen_army /.test(T) && /country_event = \{ id = gen_army\.1 \}/.test(T), T);
rec("renames maps each own id to prefix + id", c.renames.size === 3 && c.renames.get("gen_navy") === "BHU_gen_navy", [...c.renames]);
rec("a reference to nothing in reach is reported, as it was in the source", c.outsideRefs.length === 0, c.outsideRefs);

console.log("\n5. the shape");
rec("the focus count is the source's", c.ownFocuses === 3 && c.copyFocuses === 3, { own: c.ownFocuses, copy: c.copyFocuses });
const bb = braceBalance(T);
rec("braces balance", bb.end === 0 && bb.min === 0, bb);
rec("an LF source gives an LF-only copy", T.indexOf("\r") === -1 && c.eol === "\n");
const cr = copyOf(crlf(SOURCE));
rec("a CRLF source gives a CRLF-only copy, marker line included", loneLf(cr.text) === 0 && (cr.text.match(/\r\n/g) || []).length > 40 && cr.text.startsWith(marker + "\r\n") && cr.eol === "\r\n", { lone: loneLf(cr.text) });
rec("…the same copy but for the line ending", cr.text.replace(/\r\n/g, "\n") === T);
const BOM = String.fromCharCode(0xfeff);
rec("a BOM on the source does not reach the copy", copyOf(BOM + SOURCE).text === T);

console.log("\n6. Copy Generic Tree: no country");
const g = buildCountryTreeCopy(SOURCE, { sourceTreeId: "generic_focus", tag: "", newTreeId: "mine_focus", prefix: "mine_", keepRoots: ["SH_root", "SH_other"],
  marker: novaTreeCopyMarker({ sourceTreeId: "generic_focus", sourceRel: "common/national_focus/generic.txt", date: "2026-11-28" }), sharedRootsOf });
rec("nobody's country block", /\tcountry = \{ factor = 0 \}/.test(g.text) && !/tag = /.test(g.text.replace(/^#.*$/m, "")));
rec("…every link kept", /shared_focus = SH_root\b/.test(g.text) && /shared_focus = SH_other\b/.test(g.text));
rec("…and its marker is not a country's copy's", g.text.startsWith("# Nova: a copy of generic_focus") && readNovaCountryCopyMarker(g.text) === null, g.text.split("\n")[0]);
rec("a tree with no country block gets one after its id", /\tid = x_focus\n\tcountry = \{ factor = 0 \}\n\tdefault = no/.test(buildCountryTreeCopy("focus_tree = {\n\tid = t\n\tfocus = { id = t_a x = 0 y = 0 }\n}\n", { sourceTreeId: "t", newTreeId: "x_focus", prefix: "x_" }).text));
let threw = "";
try { copyOf(SOURCE, { sourceTreeId: "no_such_tree" }); } catch (e) { threw = e.message; }
rec("a tree id the file does not hold is refused in words", /no focus tree with the id no_such_tree/.test(threw), threw);
threw = "";
try { copyOf(SOURCE, { newTreeId: "1bad" }); } catch (e) { threw = e.message; }
rec("a tree id the game's lexer refuses is refused", /cannot be a focus tree's id/.test(threw), threw);

console.log("\n7. a tree whose last brace is missing");
const open = SOURCE.slice(0, SOURCE.indexOf("focus_tree = {\n\tid = other_tree")).replace(/\}\n$/, "");
const oc = copyOf(open);
rec("it is copied whole, and closed", oc.copyFocuses === 3 && braceBalance(oc.text).end === 0, { focuses: oc.copyFocuses, braces: braceBalance(oc.text) });

console.log("\n8. the helpers the split shares");
const FILE = crlf("# mine\nfocus_tree = {\n\tid = BHU_focus\n\t# the owner\n\tcountry = {\n\t\tfactor = 0\n\t\tmodifier = {\n\t\t\tadd = 100\n\t\t\ttag = BHU\n\t\t}\n\t}   # after it\n\tdefault = no\n\tfocus = { id = BHU_a x = 0 y = 0 }\n}\n");
const back = setFocusTreeCountryBlock(FILE, "BHU_focus", "country = { factor = 0 }");
rec("setFocusTreeCountryBlock: only the country block changes", back === FILE.replace(/country = \{[\s\S]*?\r\n\t\}/, "country = { factor = 0 }"), back);
rec("…in the file's own line ending", loneLf(setFocusTreeCountryBlock(FILE, "BHU_focus", "country = {\n\t\tfactor = 0\n\t}")) === 0);
const hist = "capital = 1\ncomplete_national_focus = gen_army\n1939.1.1 = {\n\tcomplete_national_focus = gen_navy\n\tcomplete_national_focus = not_mine\n}\n# complete_national_focus = gen_air\n";
const hc = historyFocusCompletions(hist, ["gen_army", "gen_navy", "gen_air"]);
rec("historyFocusCompletions: every start's, then a dated start's; a comment and another tree's focus are not",
  JSON.stringify(hc) === JSON.stringify([{ date: "", ids: ["gen_army"] }, { date: "1939.1.1", ids: ["gen_navy"] }]), hc);
const ids = focusFileDefinedIds(SOURCE + "shared_focus = { id = SH_root x = 0 y = 0 }\n# focus = { id = commented }\n");
rec("focusFileDefinedIds: the trees, their focuses and the shared focuses, and no inlay window's or commented id",
  JSON.stringify(ids.trees) === JSON.stringify(["generic_focus", "other_tree"]) && ["gen_army", "gen_navy", "gen_air", "other_a", "SH_root"].every((x) => ids.focuses.includes(x)) && ids.focuses.length === 5, ids);

// treeRefVerdictFor over an index of a few script files, built the way the server builds it (buildAllowBranchIndex)
const files = [
  { rel: "common/decisions/GER.txt", text: "GER_cat = {\n\tallowed = { tag = GER }\n\tGER_take = {\n\t\tavailable = { has_focus_tree = generic_focus }\n\t}\n}\n" },
  { rel: "common/decisions/any.txt", text: "any_cat = {\n\tany_take = {\n\t\tavailable = { has_focus_tree = generic_focus }\n\t}\n}\n" },
  { rel: "common/decisions/sibling.txt", text: "sib_cat = {\n\tsib_take = {\n\t\tavailable = { tag = NOR has_focus_tree = generic_focus }\n\t}\n}\n" },
  { rel: "common/decisions/SWE.txt", text: "SWE_cat = {\n\tSWE_go = {\n\t\tcomplete_effect = {\n\t\t\tNOR = { var:SWE.com_nor = { load_focus_tree = generic_focus } }\n\t\t}\n\t}\n}\n" },
  { rel: "common/decisions/target.txt", text: "t_cat = {\n\tt_go = {\n\t\ttargets = { NOR DEN }\n\t\tcomplete_effect = { FROM = { load_focus_tree = generic_focus } }\n\t}\n}\n" },
  { rel: "events/e.txt", text: "country_event = {\n\tid = e.1\n\ttrigger = { tag = GER }\n\toption = { load_focus_tree = generic_focus }\n}\ncountry_event = {\n\tid = e.2\n\toption = { BHU = { load_focus_tree = generic_focus } }\n}\n" },
  { rel: "history/countries/BHU - Bhutan.txt", text: "capital = 1\nload_focus_tree = generic_focus\n" },
  { rel: "history/countries/NEP - Nepal.txt", text: "capital = 1\nload_focus_tree = generic_focus\n" },
];
const ctx = buildAllowBranchIndex({ files, tags: ["GER", "NOR", "DEN", "BHU", "NEP", "SWE"] });
const refs = ctx.treeRefs("generic_focus");
const verdict = (rel, nth = 0) => { const fi = files.findIndex((f) => f.rel === rel); const r = refs.filter((x) => x.file === fi)[nth]; return r ? treeRefVerdictFor(r, "BHU", ctx) : "none"; };
rec("the index finds every has_focus_tree and load_focus_tree line", refs.length === 9 && refs.filter((r) => r.kind === "has").length === 3, refs.length);
rec("a check in a category only GER may take does not apply to BHU", verdict("common/decisions/GER.txt") === "no");
rec("an unscoped check can", verdict("common/decisions/any.txt") === "maybe");
rec("a check beside tag = NOR does not", verdict("common/decisions/sibling.txt") === "no");
rec("a line in a scope derived from NOR's (a variable inside NOR = { }) does not", verdict("common/decisions/SWE.txt") === "no");
rec("a line on a targeted decision's FROM, whose targets leave BHU out, does not", verdict("common/decisions/target.txt") === "no");
rec("an event GER alone triggers does not; one that scopes to BHU does", verdict("events/e.txt", 0) === "no" && verdict("events/e.txt", 1) === "maybe", [verdict("events/e.txt", 0), verdict("events/e.txt", 1)]);
rec("BHU's own history does, at the start; NEP's does not", verdict("history/countries/BHU - Bhutan.txt") === "yes" && verdict("history/countries/NEP - Nepal.txt") === "no");

try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) { /* the runner's temp sweep */ }
console.log(`\n${checks - fails.length}/${checks} checks passed`);
if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exit(1); }
