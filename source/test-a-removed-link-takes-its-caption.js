// ⛔ #a-removed-link-takes-its-caption — A SHARED-TREE LINK THE COPY LEAVES OUT TAKES THE COMMENT LINES DIRECTLY ABOVE IT.
//
// buildCountryTreeCopy takes out each `shared_focus = ROOT` line the copy does not keep, and left the comments above it: in every
// split of Millennium Dawn's generic tree, "# GCC Shared tree", "# EU shared tree" and six more captions sat together over
// `shortcut = {` — by the caption rule (a comment belongs to the key on the next code line) every one of them now captioned the
// shortcut. A comment multiset cannot see that, so this compares CAPTION MAPS (comment text → the code line after it):
//   1. keeping one link: the captions of the links taken out are gone (one line or two, back to the blank or code line above);
//      every other caption captions what it did; a link's trailing comment goes with its line;
//   2. keeping every link: every caption stays over its own link;
//   3. the same on a CRLF source (Millennium Dawn's files are CRLF), with no lone LF;
//   4. a caption over several links goes only when every one of them goes, and what is not a caption — a commented-out focus
//      template or a disabled link over a link the copy leaves out — stays, every line of it.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-link-caption-"));
process.env.HOI4_ROOT = path.join(ROOT, "game");
process.env.HOI4_MODS_ROOT = path.join(ROOT, "mods");
process.env.HOI4_WORKSHOP_ROOT = path.join(ROOT, "workshop");
for (const d of [process.env.HOI4_ROOT, process.env.HOI4_MODS_ROOT, process.env.HOI4_WORKSHOP_ROOT]) fs.mkdirSync(d, { recursive: true });
const { buildCountryTreeCopy, novaCountryCopyMarker } = require("./server.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label);
};
const loneLf = (s) => { let n = 0; for (let i = 0; i < s.length; i++) if (s[i] === "\n" && s[i - 1] !== "\r") n++; return n; };
// comment text → the code line after it (blank and comment lines skipped, a trailing comment cut off)
const captionMap = (text) => {
  const lines = String(text).replace(/\r/g, "").split("\n");
  const map = {};
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t.startsWith("#")) continue;
    let j = i + 1;
    while (j < lines.length && (lines[j].trim() === "" || lines[j].trim().startsWith("#"))) j++;
    map[t] = j < lines.length ? lines[j].trim().replace(/\s+#.*$/, "") : "(the end)";
  }
  return map;
};
const SOURCE = [
  "focus_tree = {",
  "\tid = generic_focus",
  "\tcountry = { factor = 1 }",
  "\tdefault = yes",
  "\t# GCC Shared tree",
  "\tshared_focus = GCC_root",
  "\t# EU shared tree",
  "\t# (its second line)",
  "\tshared_focus = EU_root",
  "",
  "\t# Benelux shared tree",
  "\tshared_focus = BNL_root",
  "\tshared_focus = AU_root   # African Union",
  "\t# Nordic shared tree",
  "\tshared_focus = NRD_root",
  "",
  "\t# the shortcut",
  "\tshortcut = { name = gen_a target = gen_a }",
  "\t# the first focus",
  "\tfocus = {",
  "\t\tid = gen_a",
  "\t\tx = 0",
  "\t\ty = 0",
  "\t}",
  "}",
  "",
].join("\n");
const marker = novaCountryCopyMarker({ name: "Bhutan", tag: "BHU", sourceTreeId: "generic_focus", sourceRel: "common/national_focus/generic.txt", date: "2026-11-29" });
const copyOf = (text, keepRoots) => buildCountryTreeCopy(text, { sourceTreeId: "generic_focus", tag: "BHU", newTreeId: "BHU_focus", prefix: "BHU_", keepRoots, marker, sharedRootsOf: () => null });
const LINKS = ["GCC_root", "EU_root", "BNL_root", "AU_root", "NRD_root"];
// the shortcut's target is the copy's focus; its name is a localisation key and stays
const SHORTCUT = "shortcut = { name = gen_a target = BHU_gen_a }";
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

for (const [label, src] of [["LF", SOURCE], ["CRLF", SOURCE.replace(/\n/g, "\r\n")]]) {
  console.log(`\n${label}: 1. keeping one link (BNL_root)`);
  const one = copyOf(src, ["BNL_root"]);
  const want1 = {
    [marker]: "focus_tree = {",
    "# Benelux shared tree": "shared_focus = BNL_root",
    "# the shortcut": SHORTCUT,
    "# the first focus": "focus = {",
  };
  const got1 = captionMap(one.text);
  rec(`${label}: the copy's caption map is the kept lines' captions, each over what it captioned`, eq(got1, want1), { got: got1 });
  rec(`${label}: …the links taken out are gone, the kept one stays`, eq(one.keptRoots, ["BNL_root"]) && LINKS.every((r) => new RegExp(`shared_focus = ${r}\\b`).test(one.text) === (r === "BNL_root")), one.text);
  rec(`${label}: …a link's trailing comment went with its line`, !/African Union/.test(one.text), one.text);
  rec(`${label}: …and no caption of a link taken out is left anywhere`, !/GCC Shared tree|EU shared tree|its second line|Nordic shared tree/.test(one.text), one.text);

  console.log(`${label}: 2. keeping every link`);
  const all = copyOf(src, LINKS);
  const want2 = {
    [marker]: "focus_tree = {",
    "# GCC Shared tree": "shared_focus = GCC_root",
    "# EU shared tree": "shared_focus = EU_root",
    "# (its second line)": "shared_focus = EU_root",
    "# Benelux shared tree": "shared_focus = BNL_root",
    "# Nordic shared tree": "shared_focus = NRD_root",
    "# the shortcut": SHORTCUT,
    "# the first focus": "focus = {",
  };
  const got2 = captionMap(all.text);
  rec(`${label}: every caption stays over its own link`, eq(got2, want2) && /African Union/.test(all.text), { got: got2 });
  if (label === "CRLF") rec("CRLF: the copies have no lone LF", loneLf(one.text) === 0 && loneLf(all.text) === 0, { one: loneLf(one.text), all: loneLf(all.text) });
}

// 4. a caption over several links (Millennium Dawn's "# EU shared tree" heads USoE001 and POTEF001) goes only with the whole group, and
//    what is not a caption at all stays: a commented-out focus template over a link (the base game's estonia.txt), a disabled link
//    over one (paraguay.txt) — the first fix took every comment run above a link, and these with it
const GROUPS = [
  "focus_tree = {",
  "\tid = generic_focus",
  "\tcountry = { factor = 1 }",
  "\tdefault = yes",
  "",
  "\t# EU shared tree",
  "\tshared_focus = EU1_root",
  "\tshared_focus = EU2_root",
  "",
  "#\tfocus = {",
  "#\t\tid = TPL_",
  "#",
  "#\t}",
  "\tshared_focus = TPL_root",
  "",
  "\t#shared_focus = OFF_root",
  "\tshared_focus = DIS_root",
  "",
  "\t# the first focus",
  "\tfocus = {",
  "\t\tid = gen_a",
  "\t\tx = 0",
  "\t\ty = 0",
  "\t}",
  "}",
  "",
].join("\n");
const NOT_CAPTIONS = ["#\tfocus = {", "#\t\tid = TPL_", "#", "#\t}", "\t#shared_focus = OFF_root"];
for (const [label, src] of [["LF", GROUPS], ["CRLF", GROUPS.replace(/\n/g, "\r\n")]]) {
  console.log(`\n${label}: 4. a caption over several links, and what is not a caption`);
  const nl = label === "CRLF" ? "\r\n" : "\n";
  const lines = (t) => t.split(/\r?\n/);
  const none = copyOf(src, []);
  rec(`${label}: every link left out: the caption over both EU links goes with them`, !/EU shared tree/.test(none.text) && !/shared_focus = EU[12]_root/.test(none.text), none.text);
  rec(`${label}: …and the commented-out template and the disabled link stay, every line of them, in order`,
    NOT_CAPTIONS.every((l) => lines(none.text).includes(l)) && none.text.includes(["#\tfocus = {", "#\t\tid = TPL_", "#", "#\t}"].join(nl)) && !/shared_focus = (TPL|DIS)_root/.test(none.text), none.text);
  const two = copyOf(src, ["EU2_root"]);
  rec(`${label}: EU2 kept: the caption stays, over it`, two.text.includes(`\t# EU shared tree${nl}\tshared_focus = EU2_root${nl}`) && !/shared_focus = EU1_root/.test(two.text), two.text);
  const one = copyOf(src, ["EU1_root"]);
  rec(`${label}: EU1 kept: the caption stays, over it`, one.text.includes(`\t# EU shared tree${nl}\tshared_focus = EU1_root${nl}`) && !/shared_focus = EU2_root/.test(one.text), one.text);
  if (label === "CRLF") rec("CRLF: no lone LF", [none, two, one].every((c) => loneLf(c.text) === 0), [none, two, one].map((c) => loneLf(c.text)));
}

try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
console.log(`\n${checks - fails.length}/${checks} checks passed`);
if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
