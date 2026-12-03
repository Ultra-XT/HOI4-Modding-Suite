// The "Unit positions describe the old map" warning says what it found: each part names its own provinces by their own kind, and
// it says whose map/unitstacks.txt it read. #a-unit-stack-message-says-what-it-found
//
// THE DEFECT (bug pass 3, map-regions-checks F5, on c10c4afc). unitstacks_disagrees_with_province_type built one province list from
// both of its lists and printed it after "naval slot(s) sit on LAND province(s)", and called every land-only slot's province "SEA".
// A lake fails both tests — a sea-only slot on anything but sea, a land-only slot on anything but land — so it lands in either list.
// And the message always ended "this mod owns a definition.csv and does not, so it inherits rows describing the ORIGINAL province
// types", although findUnitStackMismatches says whose file it read (isModsOwn). Opened on Novum Vexillum, which ships its own
// 9.8 MB map/unitstacks.txt, it read: "3 naval slot(s) sit on LAND province(s) (7349, 8913), 2 "ship in port" slot(s) sit on SEA
// province(s) … this mod owns a definition.csv and does not" — both provinces are lakes, 8913 carries no sea-only slot at all, and
// the file it denies is there. A modder following it looks for land, sea and a missing file, and finds none of them.
//
// THE DEFECT, PART TWO (review of that fix). The part about sea provinces short of the required set said "N sea province(s) have no
// unit positions at all", and named none of them. findUnitStackMismatches reports a sea province that lacks ANY required type, and a
// province turned from land to sea keeps its land rows: with Novum Vexillum's map over the base game, sea province 10166 has
// seventeen rows in the base game's unitstacks.txt and lacks only types 11 and 12, and the warning said it had no unit positions at
// all. That part now names each province and the required types it lacks, and says "no unit positions at all" only of a province
// the file gives no row.
//
// WHAT THIS PINS, through GET /api/map/validate?modPath (the request the Map editor and Mod Health's card send):
//   1. a mod with its OWN unitstacks.txt: "N sea-only slot(s) on land province 2 and lake province 4", "N land-only "ship in port"
//      slot(s) on lake province 5 and sea province 1", and "This mod's own map/unitstacks.txt has N row(s) that its own
//      definition.csv contradicts" — the counts and the kinds derived from the rule's own items, never the inherited-file sentence;
//   2. THE CONTROL: a mod that owns definition.csv and inherits the game's unitstacks.txt keeps the inherited-file sentence, with
//      its own province named by its own kind; 2b. with a short sea province too, each part in its own words;
//   3. a mod with its own file and only sea provinces short of the required set — one that kept its land rows, one with none — is
//      told each one and the required types it lacks, never "no unit positions at all" of the one with rows. The wording is derived
//      from the rule's own answer, and that answer is checked against the fixture's own rows and map-data.js's own required set;
//   4. on the installed corpus (read-only; a SKIP line the runner reports when absent), Novum Vexillum's own warning names each lake as a
//      lake, each part its own provinces, and its own file;
//   5. on the installed corpus, Novum Vexillum's definition.csv over the base game (the review's case): each short sea province is
//      named with the types it lacks, checked against the base game's own rows, and none with rows is said to have none.
// THE BACK-OUTS, run on this fix (31 checks with Novum Vexillum installed, 24 without). Putting the short part back as it was ("N sea
// province(s) have no unit positions at all", no names), the finder's answer kept: 7 fail (2b's two on the message, 3's three, 5's
// two). Putting the province list back without the short sea provinces: 1 fails (3's "names both"). map-data.js as it was before this
// fix, finder and message both: 11 fail (those eight and the three that check the answer against the rows). The first fix's own
// back-out, putting the c10c4afc message back, failed 10 of the 18 checks this file had then (sections 1, 3 and 4's wording, 2's land).
"use strict";

const fs = require("fs");
const path = require("path");
const lib = require("./testlib-two-layer-map.js");
const { maskJsComments } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label);
};

const world = lib.makeWorld("us-wording");
for (const [k, sub] of [["APPDATA", "appdata"], ["XDG_CONFIG_HOME", "appdata"], ["NOVA_APP_DATA_DIR", "appdata"], ["HOI4_USER_DIR", "hoi4-user"],
  ["NOVA_DOCUMENTS_DIR", "Documents"], ["HOI4_WORKSHOP_ROOT", "workshop"]]) {
  process.env[k] = path.join(world.ROOT, sub);
  fs.mkdirSync(process.env[k], { recursive: true });
}
const { createApp } = require("./server.js");
const md = require("./map-data.js");

const RULE = "unitstacks_disagrees_with_province_type";
// The slot sets and the required set, read out of map-data.js's own CODE (comments masked): this test types no list the rule reads.
const MD_CODE = maskJsComments(fs.readFileSync(path.join(__dirname, "map-data.js"), "utf8"));
const listIn = (name) => { const m = new RegExp("const " + name + " = (?:new Set\\()?\\[([\\d,\\s]+)\\]").exec(MD_CODE); return m ? m[1].split(",").map((s) => +s.trim()) : []; };
const SEA_ONLY = new Set(listIn("UNITSTACK_SEA_ONLY_TYPES")), LAND_ONLY = new Set(listIn("UNITSTACK_LAND_ONLY_TYPES"));
const REQUIRED = listIn("UNITSTACK_SEA_REQUIRED");

const row = (p, t) => `${p};${t};100.00;9.50;100.00;0.00;0.24`;
const SEA_FLOOR = [0, 1, 2, 9, 10, 11, 12, 21, 22, 23, 30, 31, 38];      // fixture rows: every sea province in vanilla carries these
const GAME_STACKS = SEA_FLOOR.map((t) => row(1, t)).concat([2, 3, 4, 5].flatMap((p) => [row(p, 1), row(p, 2)]));
lib.write(world.GAME, { "map/unitstacks.txt": GAME_STACKS.join("\n") + "\n" });
const told = (v) => ((v && v.problems) || []).filter((p) => p.rule === RULE);
const INHERITS = "this mod owns a definition.csv and does not, so it inherits";

/** What each part of the message should say, derived from the rule's own items: "<kind> province(s) <ids>" per kind, in the
 *  order the items first name each kind — and the items of the two lists told apart by the slot type's own set. */
function expectedParts(items, seaOnly, landOnly) {
  const part = (list) => {
    const byKind = new Map();
    for (const r of list) { if (!byKind.has(r.kind)) byKind.set(r.kind, []); if (!byKind.get(r.kind).includes(r.province)) byKind.get(r.kind).push(r.province); }
    return [...byKind].map(([k, ps]) => `${k} province${ps.length === 1 ? "" : "s"} ${ps.join(", ")}`).join(" and ");
  };
  const sea = items.filter((r) => seaOnly.has(r.type)), land = items.filter((r) => landOnly.has(r.type));
  return {
    sea: sea.length ? `${sea.length} sea-only slot(s) on ${part(sea)}` : "",
    land: land.length ? `${land.length} land-only "ship in port" slot(s) on ${part(land)}` : "",
    rows: sea.length + land.length,
  };
}
/** What the short-sea-province part should say, from the rule's own answer (findUnitStackMismatches' seaMissingFloor): each province
 *  with the required types it lacks, or "no unit positions at all" when the file gives it no row. */
function expectedShort(floor) {
  const or = (a) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} or ${a[a.length - 1]}`);
  const each = floor.slice(0, 6).map((r) => (r.noRows ? `province ${r.province} has no unit positions at all` : `province ${r.province} has no type ${or(r.lacking || [])}`));
  return floor.length ? `${floor.length} sea province(s) lack slot types every sea province on the shipping maps carries (${each.join("; ")}${floor.length > 6 ? "; …" : ""})` : "";
}
/** province -> the set of slot types a unitstacks.txt gives it, read here and not by map-data.js. */
function rowsOf(lines) {
  const out = new Map();
  for (const l of lines) {
    const c = String(l).trim().split(";");
    if (c.length < 7 || !/^\d+$/.test(c[0]) || !/^\d+$/.test(c[1])) continue;
    if (!out.has(+c[0])) out.set(+c[0], new Set());
    out.get(+c[0]).add(+c[1]);
  }
  return out;
}
/** Whether the answer's `lacking` and `noRows` are what the file's own rows say: the required set less the types each has. */
const answerMatchesRows = (floor, rows) => floor.every((r) => JSON.stringify(r.lacking) === JSON.stringify(REQUIRED.filter((t) => !(rows.get(r.province) || new Set()).has(t))) && r.noRows === !rows.has(r.province));
/** Whether the message says province p has no unit positions at all: by name, or in the old count form that said it of every one. */
const saysNoneOf = (msg, p) => new RegExp(`\\bprovince ${p} has no unit positions at all`).test(msg) || /\d+ sea province\(s\) have no unit positions at all/.test(msg);
const VAN = "D:/SteamLibrary/steamapps/common/Hearts of Iron IV", WS = "D:/SteamLibrary/steamapps/workshop/content/394360";
function findNV() {
  let NV = "";
  try { for (const id of fs.readdirSync(WS)) { const r = path.join(WS, id); let d = ""; try { d = fs.readFileSync(path.join(r, "descriptor.mod"), "utf8"); } catch (_) {} if (/name\s*=\s*"Novum Vexillum"/.test(d) && fs.existsSync(path.join(r, "map", "unitstacks.txt")) && fs.existsSync(path.join(r, "map", "definition.csv"))) NV = r; } } catch (_) {}
  return NV && fs.existsSync(path.join(VAN, "map", "definition.csv")) && fs.existsSync(path.join(VAN, "map", "unitstacks.txt")) ? NV : "";
}

(async () => {
  let srv = null;
  try {
    console.log("0. THE CONTROL: the slot sets this test reads are map-data.js's own");
    {
      rec("the sea-only, land-only and required sets were read out of map-data.js's code", SEA_ONLY.size > 0 && LAND_ONLY.size > 0 && REQUIRED.length > 0,
        { seaOnly: [...SEA_ONLY], landOnly: [...LAND_ONLY], required: REQUIRED });
      const probe = md.findUnitStackMismatches({ modRoot: null, gameRoot: world.GAME, dependencyRoots: [] });
      rec("the game's own pair is consistent", probe.seaTypeOnLand.length === 0 && probe.landTypeOnSea.length === 0 && probe.seaMissingFloor.length === 0, probe);
    }
    srv = await lib.startServer(createApp);

    console.log("\n1. ⭐⭐⭐ A mod with its OWN unitstacks.txt, contradicting its own definition.csv on land, two lakes and the sea");
    {
      const mod = world.mod("us own file", {
        "map/definition.csv": lib.DEF({ 4: "4;200;200;0;lake;false;lakes;0", 5: "5;0;200;200;lake;false;lakes;0" }),
        "map/unitstacks.txt": GAME_STACKS.concat([row(2, 13), row(4, 11), row(4, 12), row(4, 15), row(5, 19), row(5, 20), row(1, 19)]).join("\n") + "\n",
      });
      const v = await srv.validate(mod);
      const t = told(v);
      rec("THE CONTROL: the rule fires once", t.length === 1, lib.rulesIn(v));
      const msg = t.length ? t[0].message : "", items = t.length ? t[0].items || [] : [];
      const want = expectedParts(items, SEA_ONLY, LAND_ONLY);
      rec("THE CONTROL: its items name land 2, lake 4, lake 5 and sea 1, seven rows", want.rows === 7 && JSON.stringify([...new Set(items.map((r) => r.province + ":" + r.kind))].sort()) === JSON.stringify(["1:sea", "2:land", "4:lake", "5:lake"]), items);
      rec("⭐⭐⭐ the sea-only part names its own provinces by their own kind", !!want.sea && msg.includes(want.sea), { want: want.sea, msg: msg.slice(0, 400) });
      rec("⭐⭐⭐ …and so does the land-only part", !!want.land && msg.includes(want.land), { want: want.land, msg: msg.slice(0, 400) });
      rec("⭐⭐⭐ it says the file is the mod's own, and how many of its rows contradict", msg.startsWith(`This mod's own map/unitstacks.txt has ${want.rows} row(s) that its own definition.csv contradicts: `), msg.slice(0, 200));
      rec("⭐⭐⭐ …and never that the mod has no unitstacks.txt", !msg.includes(INHERITS) && !/still describes the map you started from/.test(msg), msg);
      rec("⭐⭐ no lake is called land or sea", !/LAND province|SEA province/.test(msg) && !/(land|sea) provinces? [\d, ]*\b(4|5)\b/.test(msg), msg.slice(0, 400));
      rec("THE CONTROL: the province list the map highlights is unchanged: every province named, once", JSON.stringify((t[0] && t[0].provinces || []).slice().sort()) === JSON.stringify([1, 2, 4, 5]), t[0] && t[0].provinces);
    }

    console.log("\n2. THE CONTROL: a mod that owns definition.csv and inherits the game's unitstacks.txt");
    {
      const mod = world.mod("us inherited file", { "map/definition.csv": lib.DEF({ 1: "1;0;0;200;land;false;plains;1" }) });
      const v = await srv.validate(mod);
      const t = told(v);
      const msg = t.length ? t[0].message : "", want = expectedParts(t.length ? t[0].items || [] : [], SEA_ONLY, LAND_ONLY);
      rec("the rule fires, on the sea province it made land", t.length === 1 && JSON.stringify(t[0].provinces) === "[1]", t);
      rec("⭐⭐ …naming it as land, by the slots' own count", want.sea === "4 sea-only slot(s) on land province 1" && msg.includes(want.sea), { want: want.sea, msg: msg.slice(0, 300) });
      rec("⭐⭐ …and it keeps the inherited-file sentence: that file is the game's", msg.startsWith("map/unitstacks.txt still describes the map you started from: ") && msg.includes(INHERITS), msg);
    }

    console.log("\n2b. ⭐⭐ The same inherited file, with a land province made sea as well: both parts, each in its own words");
    {
      const mod = world.mod("us inherited both", { "map/definition.csv": lib.DEF({ 1: "1;0;0;200;land;false;plains;1", 3: "3;0;200;0;sea;false;ocean;0" }) });
      const v = await srv.validate(mod);
      const t = told(v);
      const msg = t.length ? t[0].message : "", want = expectedParts(t.length ? t[0].items || [] : [], SEA_ONLY, LAND_ONLY);
      const found = md.findUnitStackMismatches({ modRoot: mod, gameRoot: world.GAME, dependencyRoots: [] });
      const short = expectedShort(found.seaMissingFloor);
      rec("THE CONTROL: the rule's own answer has slots on land 1 and province 3 short, with the game's two rows on it",
        t.length === 1 && !!want.sea && found.seaMissingFloor.length === 1 && found.seaMissingFloor[0].province === 3 && rowsOf(GAME_STACKS).has(3) && answerMatchesRows(found.seaMissingFloor, rowsOf(GAME_STACKS)), found.seaMissingFloor);
      rec("⭐⭐⭐ the message is the slot part and the short part, joined, then the inherited-file sentence",
        msg.startsWith(`map/unitstacks.txt still describes the map you started from: ${want.sea}; and ${short}.`) && msg.includes(INHERITS), { want: `${want.sea}; and ${short}.`, msg: msg.slice(0, 400) });
      rec("⭐⭐⭐ …and it never says province 3, which has rows, has no unit positions at all", !saysNoneOf(msg, 3), msg.slice(0, 400));
    }

    console.log("\n3. ⭐⭐⭐ A mod with its own file and only sea provinces short of the required set: one that kept its land rows, one with none");
    {
      const STACKS3 = GAME_STACKS.filter((l) => !l.startsWith("4;"));
      const mod = world.mod("us own file short", {
        "map/definition.csv": lib.DEF({ 3: "3;0;200;0;sea;false;ocean;0", 4: "4;200;200;0;sea;false;ocean;0" }),
        "map/unitstacks.txt": STACKS3.join("\n") + "\n",
      });
      const v = await srv.validate(mod);
      const t = told(v);
      const msg = t.length ? t[0].message : "";
      const rows = rowsOf(STACKS3);
      const found = md.findUnitStackMismatches({ modRoot: mod, gameRoot: world.GAME, dependencyRoots: [] });
      const floor = found.seaMissingFloor, shortIds = floor.map((r) => r.province);
      const withRows = shortIds.filter((p) => rows.has(p)), bare = shortIds.filter((p) => !rows.has(p));
      rec("the rule fires", t.length === 1, lib.rulesIn(v));
      rec("THE CONTROL: the rule's own answer is the two sea provinces, one the file gives rows and one it gives none",
        JSON.stringify(shortIds.slice().sort()) === "[3,4]" && withRows.length === 1 && bare.length === 1 && found.seaTypeOnLand.length + found.landTypeOnSea.length === 0, { floor, withRows, bare });
      rec("⭐⭐⭐ …and its lacking types are the required set less the rows the file gives each", answerMatchesRows(floor, rows), floor);
      const want = expectedShort(floor);
      rec("⭐⭐⭐ it names each province and the required types it lacks, of the mod's own file, with no contradicting rows claimed",
        msg.startsWith(`In this mod's own map/unitstacks.txt, ${want}.`) && !/row\(s\) that its own definition\.csv contradicts/.test(msg), { want, msg: msg.slice(0, 300) });
      rec("⭐⭐⭐ …it never says the province that has rows has no unit positions at all", withRows.every((p) => !saysNoneOf(msg, p)), msg.slice(0, 300));
      rec("⭐⭐ …and says it of the one the file gives no row", bare.every((p) => new RegExp(`\\bprovince ${p} has no unit positions at all`).test(msg)), msg.slice(0, 300));
      rec("⭐⭐ the province list the map highlights names both", JSON.stringify((t[0] && t[0].provinces || []).slice().sort()) === JSON.stringify(shortIds.slice().sort()), t[0] && t[0].provinces);
      rec("…and not the inherited-file sentence", !msg.includes(INHERITS), msg);
    }

    const NV = findNV();
    console.log("\n4. ⭐⭐⭐ The installed corpus: Novum Vexillum's own warning (read-only; nothing is written)");
    {
      const found = NV ? md.findUnitStackMismatches({ modRoot: NV, gameRoot: VAN, dependencyRoots: [] }) : null;
      const n = found ? found.seaTypeOnLand.length + found.landTypeOnSea.length : 0;
      if (!n) console.log("  SKIP — Novum Vexillum is not installed, or ships no contradicting slot any more; sections 1 to 3 stand alone.");
      else {
        const p = md.validateMapBitmap({ modRoot: NV, gameRoot: VAN, dependencyRoots: [] }).filter((x) => x.rule === RULE);
        const msg = p.length ? p[0].message : "";
        const want = expectedParts(found.seaTypeOnLand.concat(found.landTypeOnSea), SEA_ONLY, LAND_ONLY);
        rec(`THE CONTROL: NV's own file is the one read, and ${n} of its rows contradict its definition.csv`, found.isModsOwn === true && p.length === 1, { isModsOwn: found.isModsOwn, told: p.length });
        rec("⭐⭐⭐ each part names its own provinces by their own kind", (!want.sea || msg.includes(want.sea)) && (!want.land || msg.includes(want.land)), { want, msg: msg.slice(0, 400) });
        rec("⭐⭐⭐ …and the message says NV's file is its own, not that NV has none", msg.startsWith(`This mod's own map/unitstacks.txt has ${want.rows} row(s)`) && !msg.includes(INHERITS), msg.slice(0, 300));
      }
    }

    console.log("\n5. ⭐⭐⭐ The installed corpus: Novum Vexillum's definition.csv over the base game (the game and NV read-only; the copy is this test's own)");
    {
      let found = null, mod = "";
      if (NV) {
        mod = world.mod("us NV definition over the game", {});
        fs.mkdirSync(path.join(mod, "map"), { recursive: true });
        fs.copyFileSync(path.join(NV, "map", "definition.csv"), path.join(mod, "map", "definition.csv"));
        found = md.findUnitStackMismatches({ modRoot: mod, gameRoot: VAN, dependencyRoots: [] });
      }
      const floor = found ? found.seaMissingFloor : [];
      if (!floor.length) console.log("  SKIP — Novum Vexillum is not installed, or none of its sea provinces is short in the base game's file; sections 2b and 3 stand alone.");
      else {
        const rows = rowsOf(fs.readFileSync(path.join(VAN, "map", "unitstacks.txt"), "utf8").split("\n"));
        const p = md.validateMapBitmap({ modRoot: mod, gameRoot: VAN, dependencyRoots: [] }).filter((x) => x.rule === RULE);
        const msg = p.length ? p[0].message : "";
        const withRows = floor.filter((r) => rows.has(r.province)).map((r) => r.province);
        rec(`THE CONTROL: the base game's file is the one read, ${floor.length} of NV's sea province(s) are short in it, ${withRows.length} of them with rows`,
          found.isModsOwn === false && p.length === 1 && withRows.length > 0, { isModsOwn: found.isModsOwn, told: p.length, floor: floor.slice(0, 6) });
        rec("⭐⭐⭐ the answer's lacking types are the required set less the base game's own rows", answerMatchesRows(floor, rows), floor.slice(0, 6));
        rec("⭐⭐⭐ the message names each one and the required types it lacks", msg.includes(expectedShort(floor)), { want: expectedShort(floor), msg: msg.slice(0, 500) });
        rec("⭐⭐⭐ …and never says one that has rows has no unit positions at all", withRows.every((q) => !saysNoneOf(msg, q)), msg.slice(0, 500));
      }
    }
  } catch (e) {
    rec("harness threw: " + (e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : e), false);
  } finally {
    if (srv) srv.close();
    world.cleanup();
    console.log(`\n=== the unit-stack warning names the province kind and whose file: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((f) => console.log("   FAILED: " + f)); process.exitCode = 1; }
    if (checks < 24) { console.log("   too few checks ran"); process.exitCode = 1; }
  }
})();
