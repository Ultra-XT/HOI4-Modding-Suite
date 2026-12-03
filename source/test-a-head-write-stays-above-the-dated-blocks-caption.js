// #head-region-splits-the-date-caption + #var-before-sp (create-simple)
// WHAT NOVA PUTS INTO A COUNTRY FILE'S HEAD GOES ABOVE THE COMMENT THAT CAPTIONS THE FIRST DATED BLOCK, AND A VARIANT
// MADE WITH "CREATE NAMED VARIANT" GOES ABOVE THE STARTING STOCKPILE THAT NAMES IT.
//
// A country file with `# === 1936 start ===` directly above its `1936.1.1 = {` block: a Starting stockpile save, a
// Designer variant save, a naval/air OOB save or Create named variant put Nova's block between that comment and its
// block, so the comment captioned Nova's block instead. The base game's Germany has `# SETUP THE 1939 SCENARIO` there,
// its Czechoslovakia `### 1939 SETUP ###` a blank line above the block (11 of its 253 country files with a dated block
// have a comment there). Those writers also collapsed every run of blank lines across the whole head, trimmed the
// trailing spaces off the head's last line and rewrote the end of the file. And Create named variant wrote its variant
// BELOW Nova's starting-stockpile region, though a stockpile entry pinned to a variant by name only resolves a variant
// created above it — the order writeCountryVariants keeps (#var-before-sp). Found in the 1.0.8 bug pass (M2-3).
//
// This test sends what the Military tab sends (public/army.js: stockpileSave, saveDesignerVariant, naSave, the named-
// variant creator) and holds, on a file with a two-line caption, a double blank line in its head and two dated blocks:
//   A. a stockpile save puts its region above the caption, and every other byte of the file is as it was;
//   B. Create named variant then puts its variant directly above that stockpile region, the caption still in place;
//   C. a Designer variant save on a CRLF copy puts its region above the caption, and every line stays CRLF;
//   D. a stockpile save after it keeps the variant region above the stockpile region, both above the caption;
//   E. an air OOB save puts its reference region above the caption;
//   F. a second identical stockpile save is byte-identical (nothing creeps);
//   G. CONTROL: a file with no caption gets the shape these writers always gave it;
//   H. Nova's own region directly above the date line is not taken for a caption: a re-save replaces it, once;
//   I. a caption a blank line above its block (Czechoslovakia's shape) gets the region above it too;
//   J. commented-out lines directly under the head's last line, a blank line above the date line, stay with that line:
//      the region goes below them, where it always went (a Workshop mod's Algeria has this shape);
//   K. a file with no dated block whose last line has trailing spaces, blank lines after it (the base game's Ukraine):
//      that line keeps its spaces and the blank lines stay at the end of the file.
// Back-out controls: with the caption walk disabled A-E and I fail; with create-simple placing its block as before (not
// above the stockpile region) B fails; with the head-wide blank-line collapse back A, B, E and K fail; with the Nova
// marker stop removed from the walk H fails (a second region is written); with every comment group above the date line
// taken for the caption J fails; with the head's end trimmed as before K fails.
// No fixed port (listen(0)); every file is in this test's own mkdtemp folder, the base game a fixture of its own.
"use strict";
require("./testlib-own-app-data.js");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const T = fs.mkdtempSync(path.join(os.tmpdir(), "nova-head-caption-"));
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
require("./safe-write.js");

const fails = [];
let checks = 0;
function rec(label, cond, detail) {
  checks++;
  if (cond) console.log("  ok   " + label);
  else {
    fails.push(label);
    console.log("  FAIL " + label + (detail === undefined ? "" : "  -> " + String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 1400)));
  }
}
const sha = (p) => crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex");

// The markers are Nova's; read them out of server.js rather than typing them, so a renamed marker cannot make a
// region search come back empty and every check below pass on a file Nova never wrote into.
const SRC = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
const constOf = (name) => {
  const m = new RegExp(`const ${name} = "([^"]+)";`).exec(SRC);
  if (!m) throw new Error(`server.js no longer defines ${name}`);
  return m[1];
};
const SP = [constOf("NOVA_SP_START"), constOf("NOVA_SP_END")];
const VAR = [constOf("NOVA_VAR_START"), constOf("NOVA_VAR_END")];
const OOB = [constOf("NOVA_OOB_START"), constOf("NOVA_OOB_END")];
const regionOf = (text, [a, b]) => {
  const s = text.indexOf(a), e = s === -1 ? -1 : text.indexOf(b, s);
  return s === -1 || e === -1 ? null : text.slice(s, e + b.length);
};
const count = (text, needle) => text.split(needle).length - 1;

const HEAD = ["capital = 16", "set_research_slots = 3", "", "", "set_stability = 0.5"].join("\n");
const CAPTION = ["# === 1936 start ===", "#   (the caption runs two lines)"].join("\n");
const TAIL = ["1936.1.1 = {", "\tadd_political_power = 50", "}", "", "", "", "1939.1.1 = {", "\tset_stability = 0.6", "}", "# end of file", "", ""].join("\n");
const ORIG = HEAD + "\n" + CAPTION + "\n" + TAIL;
// What a head looks like with Nova's blocks in it: each set apart by a blank line, the caption and the rest verbatim.
const withBlocks = (...blocks) => [HEAD, ...blocks].join("\n\n") + "\n\n" + CAPTION + "\n" + TAIL;

let modN = 0;
function makeMod(text) {
  const dir = path.join(process.env.HOI4_MODS_ROOT, `zzc_${++modN}`);
  write(path.join(dir, "descriptor.mod"), `version="1.0"\nname="ZZC ${modN}"\nsupported_version="1.*"\n`);
  write(path.join(dir, "common", "units", "equipment", "zz_equipment.txt"), [
    "equipments = {",
    "\tzz_rifle_equipment = { year = 1918 is_archetype = yes type = infantry }",
    "\tzz_rifle_equipment_1 = { year = 1918 archetype = zz_rifle_equipment }",
    "\tzz_fighter_equipment = { year = 1933 is_archetype = yes type = fighter }",
    "\tzz_fighter_equipment_0 = { year = 1933 archetype = zz_fighter_equipment }",
    "\tnova_mech_chassis = { is_archetype = yes is_buildable = no type = armor",
    "\t\tmodule_slots = { hull_slot = { required = yes allowed_module_categories = { nova_hull } } } }",
    "\tnova_mech_chassis_1 = { archetype = nova_mech_chassis module_slots = inherit }",
    "\tnova_plain_equipment = { type = armor }",
    "}",
    "",
  ].join("\n"));
  write(path.join(dir, "common", "units", "equipment", "modules", "zz_modules.txt"), "equipment_modules = {\n\tnova_good_hull = { category = nova_hull }\n}\n");
  return { dir, abs: write(path.join(dir, "history", "countries", "ZZC - Captionland.txt"), text) };
}

const { createApp } = require("./server.js");
const server = createApp().listen(0, "127.0.0.1", async () => {
  const BASE = `http://127.0.0.1:${server.address().port}`;
  const post = async (route, body) => {
    const r = await fetch(BASE + route, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  // The bodies army.js sends.
  const stockpileSave = (mod, entries) => post("/api/army/stockpile", { modPath: mod.dir, tag: "ZZC", entries });
  const createNamed = (mod, name, type) => post("/api/equipment/variant/create-simple", { modPath: mod.dir, tag: "ZZC", name, type });
  const designerSave = (mod, name) => post("/api/equipment/variant/save", { modPath: mod.dir, tag: "ZZC", name, chassisType: "nova_mech_chassis_1",
    modules: { hull_slot: "nova_good_hull" }, fallbackType: "nova_plain_equipment", icon: "", obsolete: false });
  const airSave = (mod) => post("/api/army/naval-air", { modPath: mod.dir, tag: "ZZC", domain: "air",
    airWings: [{ state: 1, groups: [{ equipment: "zz_fighter_equipment_0", amount: 10, owner: "ZZC" }] }] });
  const ok = (r) => r.status === 200 && r.body && r.body.ok === true;
  const read = (mod) => fs.readFileSync(mod.abs, "utf8");
  try {
    console.log("\n[A] a starting-stockpile save");
    const modA = makeMod(ORIG);
    {
      const r = await stockpileSave(modA, [{ type: "zz_rifle_equipment_1", variant_name: "Named Rifle", amount: 100 }]);
      rec("the save answers ok", ok(r), r.body);
      const after = read(modA);
      const sp = regionOf(after, SP);
      rec("Nova's stockpile region was written", !!sp, after);
      rec("the caption is still directly above its dated block", after.includes(CAPTION + "\n1936.1.1 = {"), after);
      rec("the region is above the caption, and every other byte is as it was", sp && after === withBlocks(sp), after);
      rec("the double blank line in the head is still there", after.includes("set_research_slots = 3\n\n\nset_stability = 0.5"), after);
      rec("the file ends as it did", after.endsWith("# end of file\n\n"), JSON.stringify(after.slice(-40)));
    }

    console.log("\n[B] Create named variant after it");
    {
      const r = await createNamed(modA, "Named Rifle", "zz_rifle_equipment_1");
      rec("the create answers ok", ok(r), r.body);
      const after = read(modA);
      const sp = regionOf(after, SP);
      const block = "create_equipment_variant = {\n\tname = \"Named Rifle\"\n\ttype = zz_rifle_equipment_1\n}";
      rec("the variant sits directly above the stockpile region that names it",
        sp && after.indexOf(block) !== -1 && after.indexOf(block) < after.indexOf(SP[0]), after);
      rec("…the caption is still directly above its dated block, the rest as it was", sp && after === withBlocks(block, sp), after);
      const g = await (await fetch(`${BASE}/api/army/stockpile?modPath=${encodeURIComponent(modA.dir)}&tag=ZZC`)).json();
      rec("the stockpile still reads back its one entry", g && g.ok === true && (g.entries || []).length === 1 && g.entries[0].variant_name === "Named Rifle", g);
    }

    console.log("\n[C] a Designer variant save on a CRLF file");
    const modC = makeMod(ORIG.replace(/\n/g, "\r\n"));
    {
      const r = await designerSave(modC, "Walker");
      rec("the save answers ok", ok(r), r.body);
      const b = fs.readFileSync(modC.abs);
      let crlf = 0, lf = 0;
      for (let i = 0; i < b.length; i++) if (b[i] === 0x0a) { if (i > 0 && b[i - 1] === 0x0d) crlf++; else lf++; }
      rec("every line is still CRLF", lf === 0 && crlf > 15, { crlf, lf });
      const after = b.toString("utf8").replace(/\r\n/g, "\n");
      const vr = regionOf(after, VAR);
      rec("Nova's variant region was written", !!vr, after);
      rec("the region is above the caption, and every other byte is as it was", vr && after === withBlocks(vr), after);
    }

    console.log("\n[D] a stockpile save after the variant save");
    {
      const r = await stockpileSave(modC, [{ type: "zz_rifle_equipment_1", amount: 50 }]);
      rec("the save answers ok", ok(r), r.body);
      const after = read(modC).replace(/\r\n/g, "\n");
      const vr = regionOf(after, VAR), sp = regionOf(after, SP);
      rec("the variant region stays above the stockpile region, both above the caption", vr && sp && after === withBlocks(vr, sp), after);
    }

    console.log("\n[E] an air OOB save");
    {
      const mod = makeMod(ORIG);
      const r = await airSave(mod);
      rec("the save answers ok", ok(r), r.body);
      const after = read(mod);
      const oob = regionOf(after, OOB);
      rec("Nova's naval/air reference region was written", !!oob && /set_air_oob\s*=/.test(oob), after);
      rec("the region is above the caption, and every other byte is as it was", oob && after === withBlocks(oob), after);
    }

    console.log("\n[F] the same stockpile saved again");
    {
      const before = sha(modC.abs);
      const r = await stockpileSave(modC, [{ type: "zz_rifle_equipment_1", amount: 50 }]);
      rec("the save answers ok", ok(r), r.body);
      rec("the file is byte-identical", sha(modC.abs) === before, read(modC));
    }

    console.log("\n[G] CONTROL: a file with no caption");
    {
      const plain = "capital = 1\n\n1939.1.1 = {\n\tset_stability = 0.6\n}\n";
      const mod = makeMod(plain);
      const r = await stockpileSave(mod, [{ type: "zz_rifle_equipment_1", amount: 5 }]);
      rec("the save answers ok", ok(r), r.body);
      const after = read(mod);
      const sp = regionOf(after, SP);
      rec("the region goes between the head and the dated block, as it always did",
        sp && after === "capital = 1\n\n" + sp + "\n\n1939.1.1 = {\n\tset_stability = 0.6\n}\n", after);
    }

    console.log("\n[H] Nova's own region directly above the date line");
    {
      const mod = makeMod("capital = 1\n\n1939.1.1 = {\n\tset_stability = 0.6\n}\n");
      await stockpileSave(mod, [{ type: "zz_rifle_equipment_1", amount: 5 }]);
      const glued = read(mod).replace(SP[1] + "\n\n1939.1.1", () => SP[1] + "\n1939.1.1");
      fs.writeFileSync(mod.abs, glued);
      rec("(fixture) the region's end marker now sits directly above the date line", glued.includes(SP[1] + "\n1939.1.1 = {"), glued);
      const r = await stockpileSave(mod, [{ type: "zz_rifle_equipment_1", amount: 7 }]);
      rec("the re-save answers ok", ok(r), r.body);
      const after = read(mod);
      rec("there is still exactly one stockpile region", count(after, SP[0]) === 1 && count(after, SP[1]) === 1, after);
      const g = await (await fetch(`${BASE}/api/army/stockpile?modPath=${encodeURIComponent(mod.dir)}&tag=ZZC`)).json();
      rec("…and it holds the new amount only", g && g.ok === true && (g.entries || []).length === 1 && g.entries[0].amount === 7, g);
    }

    console.log("\n[I] a caption a blank line above its block");
    {
      const head = "capital = 9\n\n", cap = "### 1939 SETUP ###\n\n", tail = "1939.1.1 = { #Everything before this\n\tset_stability = 0.6\n}\n";
      const mod = makeMod(head + cap + tail);
      const r = await stockpileSave(mod, [{ type: "zz_rifle_equipment_1", amount: 5 }]);
      rec("the save answers ok", ok(r), r.body);
      const after = read(mod);
      const sp = regionOf(after, SP);
      rec("the region is above the caption, which keeps its blank line", sp && after === "capital = 9\n\n" + sp + "\n\n" + cap + tail, after);
    }

    console.log("\n[J] commented-out lines under the head's last line");
    {
      const head = "capital = 9\nrecruit_character = ZZC_live\n#recruit_character = ZZC_old_one\n#recruit_character = ZZC_old_two\n";
      const tail = "\n2005.7.17 = {\n\tset_stability = 0.6\n}\n";
      const mod = makeMod(head + tail);
      const r = await stockpileSave(mod, [{ type: "zz_rifle_equipment_1", amount: 5 }]);
      rec("the save answers ok", ok(r), r.body);
      const after = read(mod);
      const sp = regionOf(after, SP);
      rec("the region goes below them, and they stay with the line above", sp && after === head + "\n" + sp + "\n" + tail, after);
    }

    console.log("\n[K] a file with no dated block, its last line with trailing spaces");
    {
      const text = "capital = 9\nrecruit_character = ZZC_last  \n\n\n";
      const mod = makeMod(text);
      const r = await stockpileSave(mod, [{ type: "zz_rifle_equipment_1", amount: 5 }]);
      rec("the save answers ok", ok(r), r.body);
      const after = read(mod);
      const sp = regionOf(after, SP);
      rec("that line keeps its spaces, and the blank lines stay at the end", sp && after === "capital = 9\nrecruit_character = ZZC_last  \n\n" + sp + "\n\n\n", after);
    }

    console.log(`\n=== a head write stays above the dated block's caption: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((f) => console.log("   FAILED: " + f)); process.exitCode = 1; }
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
