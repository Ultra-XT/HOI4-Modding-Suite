// #generic-tree-list #country-view — THE LAYERED MODS THE FOCUS PAGE'S COUNTRY LIST AND COUNTRY VIEW ARE TESTED ON.
//
// The owner's case: an add-on (the WORKING mod) over Millennium Dawn, where Bhutan and 265 other countries start with MD's generic
// tree. Here, in a temp folder:
//   the base game  — the country tags (and a dynamic one), their names, a generic.txt the dependency's replace_path hides
//   the dependency — Millennium Dawn's shape, every file CRLF: `replace_path = "common/national_focus"`, a generic tree with a
//                    `country = { factor = 2 }` rule that names no country, three focuses (a prerequisite, a relative position),
//                    three shared trees linked to it: SH_bel (only Belgium may take it), SH_hol (only the Netherlands, which has
//                    its own tree: it reaches no country on the generic tree) and SH_flag (behind a global flag: the game
//                    decides); a dummy `default = yes` tree no country starts with; a group tree for Qatar and the United Arab
//                    Emirates whose own focus needs a focus of its shared tree (so a copy keeps that link whatever is ticked);
//                    Germany's and the Netherlands' own trees
//   the add-on     — depends on it by name, with a names file of its own.
// dependencyIn: "workshop" puts the dependency in a Steam Workshop folder (Nova never writes there, as for MD); "mods" puts it
// beside the add-on as a LOCAL mod, a folder a write that got past the page WOULD reach — what a guard test needs.
// Sets HOI4_ROOT / HOI4_MODS_ROOT / HOI4_WORKSHOP_ROOT, so it is called BEFORE server.js is required. Nothing is written outside
// the temp folder it makes (prefix "nova-country-view-").
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const BOM = String.fromCharCode(0xfeff);
const crlf = (s) => String(s).replace(/\r\n/g, "\n").replace(/\n/g, "\r\n");
const f = (id, body = "", x = 0, y = 0) => `\tfocus = {\n\t\tid = ${id}\n\t\tx = ${x}\n\t\ty = ${y}\n\t\tcost = 10\n${body}\t}\n`;
const sf = (kind, id, body = "", x = 0, y = 0) => `${kind} = {\n\tid = ${id}\n${body}\tx = ${x}\n\ty = ${y}\n\tcost = 5\n}\n`;

const TAGS = { BHU: "Bhutan", NEP: "Nepal", BEL: "Belgium", HOL: "Netherlands", QAT: "Qatar", UAE: "United Arab Emirates", GER: "Germany" };

function makeCountryViewFixture(options = {}) {
  const dependencyIn = options.dependencyIn === "mods" ? "mods" : "workshop";
  const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-country-view-"));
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
  write(GAME, {
    "hoi4.exe": "not really an exe",
    "common/country_tags/00_countries.txt": Object.keys(TAGS).map((t) => `${t} = "countries/${t}.txt"`).join("\n") + "\n",
    "common/country_tags/zz_dynamic_countries.txt": `dynamic_tags = yes\nD01 = "countries/D01.txt"\n`,
    "localisation/english/countries_l_english.yml": `${BOM}l_english:\n` + Object.entries(TAGS).map(([t, n]) => ` ${t}:0 "${n}"\n`).join(""),
    // hidden by the dependency's replace_path: never the generic tree of a country here
    "common/national_focus/generic.txt": "focus_tree = {\n\tid = vanilla_generic_focus\n\tcountry = { factor = 1 }\n\tdefault = yes\n" + f("van_a") + "}\n",
  });
  const depName = "Modern Day";
  const DEP = path.join(dependencyIn === "workshop" ? WORKSHOP : MODS, dependencyIn === "workshop" ? "2777000001" : "modern_day");
  const depFiles = {
    "descriptor.mod": `name="${depName}"\nsupported_version="1.*"\nreplace_path="common/national_focus"\n`,
    "common/national_focus/00_generic.txt": "focus_tree = {\n\tid = generic_focus\n\tcountry = {\n\t\tfactor = 2\n\t}\n\tdefault = no\n"
      + "\tshared_focus = SH_bel\n\tshared_focus = SH_hol\n\tshared_focus = SH_flag\n"
      + f("gen_a", "", 4, 0) + f("gen_b", "\t\tprerequisite = { focus = gen_a }\n\t\trelative_position_id = gen_a\n", 0, 1)
      + f("gen_c", "\t\tmutually_exclusive = { focus = gen_b }\n", 6, 1) + "}\n",
    "common/national_focus/00_generic_dummy.txt": "focus_tree = {\n\tid = dummy_generic_focus\n\tcountry = { factor = 0 }\n\tdefault = yes\n" + f("dummy_a") + "}\n",
    "common/national_focus/gulf.txt": "focus_tree = {\n\tid = gulf_focus\n\tcountry = {\n\t\tfactor = 0\n\t\tmodifier = {\n\t\t\tadd = 10\n\t\t\tOR = { tag = QAT tag = UAE }\n\t\t}\n\t}\n\tdefault = no\n"
      + "\tshared_focus = GCC_root\n" + f("gulf_a", "", 2, 0) + f("gulf_b", "\t\tprerequisite = { focus = GCC_child }\n", 2, 3) + "}\n",
    "common/national_focus/germany.txt": "focus_tree = {\n\tid = german_focus\n\tcountry = { factor = 0 modifier = { add = 10 tag = GER } }\n\tdefault = no\n" + f("ger_a") + f("ger_b", "\t\tprerequisite = { focus = ger_a }\n", 0, 1) + "}\n",
    "common/national_focus/holland.txt": "focus_tree = {\n\tid = dutch_focus\n\tcountry = { factor = 0 modifier = { add = 10 tag = HOL } }\n\tdefault = no\n" + f("hol_a") + "}\n",
    "common/national_focus/shared.txt": sf("shared_focus", "SH_bel", "\tallow_branch = { tag = BEL }\n", 0, 4)
      + sf("shared_focus", "SH_bel_child", "\tprerequisite = { focus = SH_bel }\n\trelative_position_id = SH_bel\n", 0, 1)
      + sf("shared_focus", "SH_hol", "\tallow_branch = { tag = HOL }\n", 3, 4)
      + sf("shared_focus", "SH_flag", "\tallow_branch = { has_global_flag = modern_day_union_formed }\n", 6, 4)
      + sf("shared_focus", "GCC_root", "\tallow_branch = { OR = { tag = QAT tag = UAE } }\n", 0, 1)
      + sf("shared_focus", "GCC_child", "\tprerequisite = { focus = GCC_root }\n\trelative_position_id = GCC_root\n", 0, 1),
    "localisation/english/modern_day_focus_l_english.yml": `${BOM}l_english:\n gen_a:0 "Army Effort"\n gen_a_desc:0 "Build the army."\n gen_b:0 "Navy Effort"\n gen_c:0 "Air Effort"\n SH_bel:0 "Benelux Union"\n GCC_root:0 "Gulf Council"\n`,
  };
  for (const k of Object.keys(depFiles)) depFiles[k] = crlf(depFiles[k]);
  write(DEP, depFiles);
  const ADDON = write(path.join(MODS, "my_addon"), {
    "descriptor.mod": `name="My Addon"\nsupported_version="1.*"\ndependencies={\n\t"${depName}"\n}\n`,
    "localisation/english/my_addon_l_english.yml": `${BOM}l_english:\n my_addon_key:0 "Mine"\n`,
  });
  fs.writeFileSync(path.join(MODS, "my_addon.mod"), `name="My Addon"\npath="${ADDON.replace(/\\/g, "/")}"\nsupported_version="1.*"\ndependencies={\n\t"${depName}"\n}\n`);
  if (dependencyIn === "mods") {
    fs.writeFileSync(path.join(MODS, "modern_day.mod"), `name="${depName}"\npath="${DEP.replace(/\\/g, "/")}"\nsupported_version="1.*"\nreplace_path="common/national_focus"\n`);
  }
  const nf = (rel) => path.join(DEP, "common", "national_focus", rel);
  return {
    ROOT, GAME, MODS, WORKSHOP, DEP, ADDON, TAGS, dependencyIn,
    files: { generic: nf("00_generic.txt"), dummy: nf("00_generic_dummy.txt"), gulf: nf("gulf.txt"), germany: nf("germany.txt"), shared: nf("shared.txt") },
  };
}

module.exports = { makeCountryViewFixture };
