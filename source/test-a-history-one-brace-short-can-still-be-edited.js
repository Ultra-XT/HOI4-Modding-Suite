// #a-history-one-brace-short-refuses-every-military-write — A COUNTRY WHOSE HISTORY PARADOX SHIPS A BRACE SHORT CAN STILL BE
// GIVEN A STOCKPILE, A VARIANT, A NAVY AND AN AIR FORCE, AND A WRITE THAT IS REFUSED WRITES NOTHING.
//
// The base game's Norway history has 90 `{` and 89 `}`: its `1939.1.1 = {` is closed by the end of the file, which
// Clausewitz does and Paradox relies on (Old World Blues' LOS is off the other way, 4 open / 5 close). The Military
// tab's history writers asked whether the whole file came out balanced, not whether their edit made it worse, so for
// Norway the Starting stockpile, Create named variant, a Designer variant, Navy and Air, and an Arsenal variant's Save
// changes and Delete were all refused. And the refusals came late: the stockpile had already copied the base game's whole
// 'NOR - Norway.txt' into the mod, and the navy had written NOR_nova_navy.txt — a second try left two fleets in it.
// Found in bug pass 3 (sweep-data-makers military-brace-guard-refuses-short-history).
//
// This test sends what public/army.js sends (stockpileSave, the named-variant creator, saveDesignerVariant, naSave,
// saveVariantEdits, deleteVariantBlock) and holds, on a fixture history shaped like Norway's, inherited from the base game:
//   A. a starting-stockpile save writes, and only its region is added: the file is still a brace short, its BOM kept;
//   B. Create named variant writes its variant above that stockpile region;
//   C. a Designer variant save writes its region;
//   D. a navy save, twice, writes and wires the navy once;
//   E. an air save wires the air force beside it;
//   F. renaming the named variant in the Arsenal writes, and re-points the stockpile entry and the force_equipment_variants
//      pin in an order of battle of the mod's that is itself a brace short (FRA_1936.txt's shape);
//   G. deleting it writes, and unpins both;
//   H. CONTROL: an edit that WOULD unbalance the file is still refused, and nothing is written — a Designer rebuild of a
//      variant whose modules block carries a `}` in a comment, which the rebuild's own brace walk takes for the block's end;
//   I. a write the history check refuses writes nothing at all: no copy of the history in the mod, and for an air save no
//      OOB file either (reached through a region header Nova would not write itself, since its own text cannot unbalance a file);
//   J. the judge: worse than before, not merely unbalanced.
// Back-out controls: with the flat check back in the head writers A-E fail; with the head writers judging after the copy, and the
// naval/air save after the OOB file, I fails; with the flat check back in the Arsenal's update and remove F and G fail; with it back
// in the pin re-point the pin checks of F and G fail.
// No fixed port (listen(0)); every file is in this test's own mkdtemp folder, the base game a fixture of its own.
"use strict";
require("./testlib-own-app-data.js");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const T = fs.mkdtempSync(path.join(os.tmpdir(), "nova-brace-short-"));
for (const [k, sub] of [["NOVA_HOME_DIR", "home"], ["HOI4_USER_DIR", "hoi4-user"], ["NOVA_DOCUMENTS_DIR", "Documents"],
  ["HOI4_MODS_ROOT", "mods"], ["HOI4_WORKSHOP_ROOT", "workshop"]]) {
  process.env[k] = path.join(T, sub);
  fs.mkdirSync(process.env[k], { recursive: true });
}
const write = (p, text) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p; };
const GAME = path.join(T, "game");
write(path.join(GAME, "hoi4.exe"), "");
process.env.HOI4_ROOT = GAME;
process.env.NOVA_TEST_GAME_DETECTION = "off";
const { BACKUP_DIR } = require("./safe-write.js");

const fails = [];
let checks = 0;
function rec(label, cond, detail) {
  checks++;
  if (cond) console.log("  ok   " + label);
  else {
    const why = detail === undefined ? "" : "  -> " + String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 1400);
    fails.push(label + why);
    console.log("  FAIL " + label + why);
  }
}
const lf = (lines) => lines.join("\n");
const sha = (b) => crypto.createHash("sha1").update(b).digest("hex");
const tree = (dir) => {
  const out = {};
  const walk = (d) => { let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; } for (const e of es) { const p = path.join(d, e.name); if (e.isDirectory()) { out[path.relative(dir, p) + "/"] = "dir"; walk(p); } else out[path.relative(dir, p)] = sha(fs.readFileSync(p)); } };
  walk(dir);
  return out;
};
const changed = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]).sort();
const backups = () => { try { return fs.readdirSync(BACKUP_DIR).length; } catch (_) { return 0; } };
// Independent of Nova's judge on purpose: a comment-stripped raw count (none of these fixtures has a brace in a string).
const rawImbalance = (t) => { const s = String(t).replace(/#[^\n]*/g, ""); return (s.match(/\{/g) || []).length - (s.match(/\}/g) || []).length; };

// Nova's markers, read out of server.js rather than typed, so a renamed marker cannot make a region search come back empty.
const SRC = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
const constOf = (name) => { const m = new RegExp(`const ${name} = "([^"]+)";`).exec(SRC); if (!m) throw new Error(`server.js no longer defines ${name}`); return m[1]; };
const SP = [constOf("NOVA_SP_START"), constOf("NOVA_SP_END")];
const VAR = [constOf("NOVA_VAR_START"), constOf("NOVA_VAR_END"), constOf("NOVA_VAR_HDR")];
const OOB = [constOf("NOVA_OOB_START"), constOf("NOVA_OOB_END"), constOf("NOVA_OOB_HDR")];
const regionOf = (text, [a, b]) => { const s = text.indexOf(a), e = s === -1 ? -1 : text.indexOf(b, s); return s === -1 || e === -1 ? null : text.slice(s, e + b.length); };
const count = (text, needle) => text.split(needle).length - 1;

// ── the base game, a fixture ────────────────────────────────────────────────────────────────────────────────────────────
write(path.join(GAME, "common", "country_tags", "00_countries.txt"), lf(['ZZN = "countries/N.txt"', 'ZZB = "countries/B.txt"', 'ZZH = "countries/H.txt"', ""]));
// Norway's shape: a BOM, a head with its own DLC gate and leaders, and the `1939.1.1 = {` block the end of the file closes.
const NOR = "﻿" + lf([
  "capital = 110 # Oslo",
  "",
  'oob = "ZZN_1936"',
  "",
  "if = {",
  '\tlimit = { has_dlc = "Man the Guns" }',
  '\tset_naval_oob = "ZZN_1936_naval_mtg"',
  "}",
  "",
  "#Country Leaders ",
  "recruit_character = ZZN_johan",
  "set_research_slots = 3",
  "",
  "# 1939 Start #",
  "1939.1.1 = {",
  "\tif = {",
  '\t\tlimit = { has_dlc = "Man the Guns" }',
  "\t\tcreate_equipment_variant = {",
  '\t\t\tname = "Sleipner Class"',
  "\t\t\ttype = ship_hull_light_1",
  "\t\t\tparent_version = 0",
  "\t\t}",
  "\t}",
  "\tset_stability = 0.6",
  "",
]);
const NOR_PATH = write(path.join(GAME, "history", "countries", "ZZN - Norland.txt"), NOR);
// A history whose Nova regions carry headers Nova would not write: a variant whose type and a navy reference whose name hold a
// brace. Its own braces balance, and nothing below its naval/air region holds a quote.
const crafted = { name: "Old Walker", chassisType: "nova_mech_chassis_1 {", dlc: "Zz Dlc", designer: "tank", modules: [{ slot: "hull_slot", module: "nova_good_hull" }],
  upgrades: {}, fallbackType: "nova_plain_equipment", fallbackUpgrades: {}, icon: "", obsolete: false };
const BRK = lf([
  "capital = 2",
  "set_research_slots = 3",
  "",
  VAR[0],
  VAR[2] + JSON.stringify(crafted),
  "if = {",
  '\tlimit = { has_dlc = "Zz Dlc" }',
  "\tcreate_equipment_variant = {",
  '\t\tname = "Old Walker"',
  "\t\ttype = nova_mech_chassis_1",
  "\t\tparent_version = 0",
  "\t}",
  "}",
  VAR[1],
  "",
  OOB[0],
  OOB[2] + JSON.stringify({ naval: 'ZZB_navy" {' }),
  'set_naval_oob = "ZZB_navy"',
  OOB[1],
  "",
  "1936.1.1 = {",
  "\tset_stability = 0.5",
  "}",
  "",
]);
write(path.join(GAME, "history", "countries", "ZZB - Bracebreak.txt"), BRK);

// ── the mod: equipment of its own, an order of battle a brace short holding a pin, and a history of its own ─────────────────
const MOD = path.join(process.env.HOI4_MODS_ROOT, "zz_mil");
write(path.join(MOD, "descriptor.mod"), 'version="1.0"\nname="ZZ Military"\nsupported_version="1.*"\n');
write(path.join(MOD, "common", "units", "equipment", "zz_equipment.txt"), lf([
  "equipments = {",
  "\tzz_rifle_equipment = { year = 1918 is_archetype = yes type = infantry }",
  "\tzz_rifle_equipment_1 = { year = 1918 archetype = zz_rifle_equipment }",
  "\tzz_fighter_equipment = { year = 1933 is_archetype = yes type = fighter }",
  "\tzz_fighter_equipment_0 = { year = 1933 archetype = zz_fighter_equipment }",
  "\tzz_destroyer_1 = { year = 1922 type = screen_ship }",
  "\tnova_mech_chassis = { is_archetype = yes is_buildable = no type = armor",
  "\t\tmodule_slots = { hull_slot = { required = yes allowed_module_categories = { nova_hull } } } }",
  "\tnova_mech_chassis_1 = { archetype = nova_mech_chassis module_slots = inherit }",
  "\tnova_plain_equipment = { type = armor }",
  "}",
  "",
]));
write(path.join(MOD, "common", "units", "equipment", "modules", "zz_modules.txt"), "equipment_modules = {\n\tnova_good_hull = { category = nova_hull }\n}\n");
// FRA_1936.txt's shape: an instant_effect the end of the file closes, and a division whose equipment is pinned to ZZN's design.
const SHORT_OOB = write(path.join(MOD, "history", "units", "ZZN_short.txt"), lf([
  "units = {",
  '\tdivision = { name = "1st Rifles" location = 1 division_template = "Rifles" force_equipment_variants = { zz_rifle_equipment_1 = { owner = ZZN creator = ZZN version_name = "Named Rifle" } } }',
  "}",
  "instant_effect = {",
  "\tadd_equipment_production = { equipment = { type = zz_rifle_equipment_1 } requested_factories = 1 progress = 0.1 efficiency = 50 }",
  "",
]));
// A history of the mod's own, a brace short the same way, with a variant whose modules block has a `}` in a comment.
const HULL_PATH = write(path.join(MOD, "history", "countries", "ZZH - Hullland.txt"), lf([
  "capital = 3",
  "create_equipment_variant = {",
  '\tname = "Hull Walker"',
  "\ttype = nova_mech_chassis_1",
  "\tparent_version = 0",
  "\tmodules = {",
  "\t\thull_slot = nova_good_hull # was the old hull }",
  "\t}",
  "}",
  "",
  "1936.1.1 = {",
  "\tset_stability = 0.5",
  "",
]));

const { createApp, braceEditMadeItWorse, describeBraceImbalance } = require("./server.js");
const server = createApp().listen(0, "127.0.0.1", async () => {
  const BASE = `http://127.0.0.1:${server.address().port}`;
  const post = async (route, body) => {
    const r = await fetch(BASE + route, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  const ok = (r) => r.status === 200 && r.body && r.body.ok === true;
  // The bodies army.js sends.
  const stockpileSave = (tag, entries) => post("/api/army/stockpile", { modPath: MOD, tag, entries });
  const createNamed = (tag, name, type) => post("/api/equipment/variant/create-simple", { modPath: MOD, tag, name, type });
  const designerSave = (tag, name) => post("/api/equipment/variant/save", { modPath: MOD, tag, name, chassisType: "nova_mech_chassis_1",
    modules: { hull_slot: "nova_good_hull" }, fallbackType: "nova_plain_equipment", icon: "", obsolete: false });
  const navySave = (tag) => post("/api/army/naval-air", { modPath: MOD, tag, domain: "naval",
    fleets: [{ name: "Fleet", naval_base: 0, ships: [{ name: "Ship", definition: "destroyer", equipment: "zz_destroyer_1", amount: 1, owner: tag }] }] });
  const airSave = (tag) => post("/api/army/naval-air", { modPath: MOD, tag, domain: "air",
    airWings: [{ state: 1, groups: [{ equipment: "zz_fighter_equipment_0", amount: 10, owner: tag }] }] });
  // The Arsenal reads each variant's file and block from /api/equipment/variants/all, and sends them back.
  const variantNamed = async (name) => {
    const d = await (await fetch(`${BASE}/api/equipment/variants/all?modPath=${encodeURIComponent(MOD)}`)).json();
    return ((d && d.variants) || []).find((v) => v.name === name && v.source === "mod" && v.blockIdx >= 0) || null;
  };
  const saveVariantEdits = (v, set) => post("/api/equipment/variant/update", { modPath: MOD, file: v.file, blockIdx: v.blockIdx, expect: { name: v.name, type: v.type }, set });
  const deleteVariantBlock = (v) => post("/api/equipment/variant/remove-block", { modPath: MOD, file: v.file, blockIdx: v.blockIdx, expect: { name: v.name, type: v.type } });
  const MINE = path.join(MOD, "history", "countries", "ZZN - Norland.txt");
  const mine = () => (fs.existsSync(MINE) ? fs.readFileSync(MINE, "utf8") : "");
  const stockpileOf = async (tag) => (await (await fetch(`${BASE}/api/army/stockpile?modPath=${encodeURIComponent(MOD)}&tag=${tag}`)).json()).entries || [];
  try {
    console.log("\n[premise] the fixture is a brace short, as Norway is");
    rec("(fixture) one more `{` than `}`, by a raw count", rawImbalance(NOR) === 1, rawImbalance(NOR));
    rec("(fixture) …and Nova's judge says the 1939 block is left open", (() => { const u = describeBraceImbalance(NOR); return u && u.kind === "missing" && u.count === 1; })(), describeBraceImbalance(NOR));

    console.log("\n[A] a starting-stockpile save");
    {
      const r = await stockpileSave("ZZN", [{ type: "zz_rifle_equipment_1", variant_name: "Named Rifle", amount: 100 }]);
      rec("the save answers ok", ok(r), r.body);
      const after = fs.existsSync(MINE) ? mine() : "";
      const sp = regionOf(after, SP);
      rec("the stockpile region is written into the mod's copy", !!sp, after.slice(0, 600));
      rec("…and only it is added: every other byte is the base game's", !!sp && after.replace(sp + "\n\n", "") === NOR, after);
      rec("…so the file is still a brace short, and still starts with its BOM", rawImbalance(after) === 1 && after.charCodeAt(0) === 0xfeff, { imbalance: rawImbalance(after) });
    }

    console.log("\n[B] Create named variant");
    {
      const r = await createNamed("ZZN", "Named Rifle", "zz_rifle_equipment_1");
      rec("the create answers ok", ok(r), r.body);
      const after = mine();
      const block = 'create_equipment_variant = {\n\tname = "Named Rifle"\n\ttype = zz_rifle_equipment_1\n}';
      rec("the variant is written above the stockpile region that names it", after.indexOf(block) !== -1 && after.indexOf(block) < after.indexOf(SP[0]), after);
    }

    console.log("\n[C] a Designer variant save");
    {
      const r = await designerSave("ZZN", "Walker");
      rec("the save answers ok", ok(r), r.body);
      const vr = regionOf(mine(), VAR);
      rec("the variant region is written", !!vr && vr.includes('"name":"Walker"'), mine());
    }

    console.log("\n[D] a navy save, twice");
    {
      const r1 = await navySave("ZZN");
      const r2 = await navySave("ZZN");
      rec("both saves answer ok", ok(r1) && ok(r2), [r1.body, r2.body]);
      rec("the navy file is written", fs.existsSync(path.join(MOD, "history", "units", "ZZN_nova_navy.txt")), tree(MOD));
      const reg = regionOf(mine(), OOB);
      rec("…and the history loads it, once", !!reg && count(mine(), OOB[0]) === 1 && /set_naval_oob = "ZZN_nova_navy"/.test(reg), reg || mine());
    }

    console.log("\n[E] an air save");
    {
      const r = await airSave("ZZN");
      rec("the save answers ok", ok(r), r.body);
      const reg = regionOf(mine(), OOB) || "";
      rec("the history loads the air force beside the navy", /set_naval_oob = "ZZN_nova_navy"/.test(reg) && /set_air_oob = "ZZN_nova_air"/.test(reg), reg);
      rec("…and the file is still a brace short, as the base game ships it", rawImbalance(mine()) === 1, rawImbalance(mine()));
    }

    console.log("\n[F] renaming the named variant in the Arsenal");
    {
      const v = await variantNamed("Named Rifle");
      rec("(harness) the Arsenal lists the variant in the mod's copy", !!v && v.file === "ZZN - Norland.txt", v);
      const r = v ? await saveVariantEdits(v, { name: "Renamed Rifle", icon: "", obsolete: false }) : { status: 0, body: null };
      rec("the rename answers ok", ok(r), r.body);
      rec("…the variant is renamed", /name = "Renamed Rifle"/.test(mine()) && !/name = "Named Rifle"/.test(mine()), mine());
      const sp = await stockpileOf("ZZN");
      rec("…the stockpile entry follows it", sp.length === 1 && sp[0].variant_name === "Renamed Rifle", sp);
      rec("…and so does the pin in the order of battle that is a brace short", /version_name = "Renamed Rifle"/.test(fs.readFileSync(SHORT_OOB, "utf8")) && !!r.body && r.body.forceVariantsRepointed === 1,
        { file: fs.readFileSync(SHORT_OOB, "utf8"), body: r.body });
    }

    console.log("\n[G] deleting it");
    {
      const v = await variantNamed("Renamed Rifle");
      const r = v ? await deleteVariantBlock(v) : { status: 0, body: null };
      rec("the delete answers ok", ok(r), r.body);
      rec("…the variant is gone", ok(r) && !/name = "(?:Renamed|Named) Rifle"/.test(mine()), mine());
      const sp = await stockpileOf("ZZN");
      rec("…the stockpile entry no longer names it", sp.length === 1 && !sp[0].variant_name, sp);
      const oob = fs.readFileSync(SHORT_OOB, "utf8");
      rec("…and the order of battle's pin names no design, only its creator", !/version_name/.test(oob) && /owner = ZZN creator = ZZN \}/.test(oob), oob);
    }

    console.log("\n[H] CONTROL: an edit that would unbalance the file is still refused");
    {
      const v = await variantNamed("Hull Walker");
      const before = fs.readFileSync(HULL_PATH), b0 = backups();
      const r = v ? await saveVariantEdits(v, { name: "Hull Walker", icon: "", obsolete: false, modules: { hull_slot: "nova_good_hull" }, type: "nova_mech_chassis_1" }) : { status: 0, body: null };
      rec("the rebuild is refused, saying why", r.status === 200 && r.body && r.body.ok === false && /unbalance/i.test(String(r.body.error)), r.body);
      rec("…and nothing is written, nor backed up", fs.readFileSync(HULL_PATH).equals(before) && backups() === b0, { backups: [b0, backups()] });
    }

    console.log("\n[I] a write the history check refuses writes nothing");
    {
      let t0 = tree(MOD), b0 = backups();
      const r = await designerSave("ZZB", "Walker");
      rec("a Designer variant save is refused, saying why", r.status === 200 && r.body && r.body.ok === false && /unbalanced/i.test(String(r.body.error)), r.body);
      rec("…and nothing is written: no copy of the history in the mod, no backup", changed(t0, tree(MOD)).length === 0 && backups() === b0, changed(t0, tree(MOD)));
      t0 = tree(MOD); b0 = backups();
      const a = await airSave("ZZB");
      rec("an air save is refused, saying why", a.status === 200 && a.body && a.body.ok === false && /unbalanced/i.test(String(a.body.error)), a.body);
      rec("…and nothing is written: no air OOB file, no copy of the history, no backup", changed(t0, tree(MOD)).length === 0 && backups() === b0, changed(t0, tree(MOD)));
    }

    console.log("\n[J] the judge: worse than before, not merely unbalanced");
    {
      const balanced = "a = { b = 1 }\n", missingOne = "a = { b = 1\n", missingTwo = "a = { b = { c = 1\n", extra = "a = { b = 1 } }\n";
      rec("a balanced edit of a balanced file is not worse", braceEditMadeItWorse(balanced, balanced) === false);
      rec("carrying a file's one open block through is not worse", braceEditMadeItWorse(missingOne, missingOne + "c = { d = 2 }\n") === false);
      rec("leaving a block open in a balanced file is worse", braceEditMadeItWorse(balanced, missingOne) === true);
      rec("leaving a second block open is worse", braceEditMadeItWorse(missingOne, missingTwo) === true);
      rec("an extra closing brace is worse than any number left open", braceEditMadeItWorse(missingTwo, extra) === true);
      rec("closing what was left open is not worse", braceEditMadeItWorse(missingOne, balanced) === false);
    }

    console.log(`\n=== a history one brace short can still be edited: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) {
      fails.forEach((f) => console.log("   FAILED: " + f));
      // …and every failed check on one line, last: the runner shows only the last lines of a failing file.
      console.log("   FAILED CHECKS: " + fails.map((f) => f.split("  -> ")[0]).join("  |  "));
      process.exitCode = 1;
    }
  } catch (e) {
    console.error("HARNESS ERROR", e && e.stack ? e.stack.split("\n").slice(0, 6).join("\n") : e);
    process.exitCode = 1;
  } finally {
    try { server.closeAllConnections(); } catch (_) {}
    server.close();
    try { fs.rmSync(T, { recursive: true, force: true, maxRetries: 3 }); } catch (_) {}
  }
});
server.on("error", (e) => { console.error("listen error:", e.message); process.exitCode = 1; });
