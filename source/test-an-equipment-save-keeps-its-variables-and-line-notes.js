// #equipment-managed-stat-loses-its-variable + #equipment-save-drops-same-line-notes
// SAVING A LAND EQUIPMENT KEEPS ITS @VARIABLE STATS AND THE NOTES AT THE END OF ITS LINES.
//
// The modder's weapon said `soft_attack = @sa` and `build_cost_ic = @cost`. They opened it in Military > Equipment and
// pressed Save equipment, changing only the display name. The file then said `soft_attack = 6.5` and
// `build_cost_ic = 2.5`, so the variables no longer drove those stats, and `year = 1950 # intro` and
// `lend_lease_cost = 3 # keep` had lost their notes. Found in the 1.0.8 bug pass (MIL-1), on the real page.
//
// Two causes, both in the equipment writer:
//   1. serializeEquipment put an @variable back only in its statsAll loop. The editor never sends the eight stats it
//      has boxes for there: they go as top-level fields (softAttack, buildCostIc …), and statsAllGrid skips them. So
//      the managed loop wrote the resolved number. test-equipment-at-variable-stats.js passed because it posts
//      build_cost_ic inside statsAll, which only the specialized-gear view does.
//   2. mergePreservedEquipmentBlock carried comment LINES (#equipment-save-eats-comments) but not a note at the end of
//      a line: a re-emitted stat is a fresh line, and a carried statement's text stops at its value.
//
// This test sends what saveEquip() in public/army.js sends, built from the list response the way the page builds its
// boxes (the stat keys and the managed set are read out of army.js, not typed here), and holds:
//   A. a save that changes nothing but the name leaves the equipment file byte-identical;
//   B. a real edit (soft attack 6.5 -> 7) writes the new number, keeps `build_cost_ic = @cost`, keeps both line notes
//      on their own stats, keeps the comment line above soft_attack, and leaves each stat once;
//   C. in a CRLF file, the same edit keeps every line CRLF, and a stat the page clears (clearStats) takes its note
//      with it rather than leaving it on another line.
// Back-out controls: revert (1) and B's `build_cost_ic = @cost` and A's byte-identity fail; revert (2) and B's notes fail.
// No fixed port (listen(0)); every file is in this test's own mkdtemp folder, the base game a fixture of its own.
"use strict";
require("./testlib-own-app-data.js");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const T = fs.mkdtempSync(path.join(os.tmpdir(), "nova-eq-vars-notes-"));
for (const [k, sub] of [["NOVA_HOME_DIR", "home"], ["HOI4_USER_DIR", "hoi4-user"], ["NOVA_DOCUMENTS_DIR", "Documents"],
  ["HOI4_MODS_ROOT", "mods"], ["HOI4_WORKSHOP_ROOT", "workshop"]]) {
  process.env[k] = path.join(T, sub);
  fs.mkdirSync(process.env[k], { recursive: true });
}
const write = (p, text) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p; };
// The base game: a fixture with the program file detection asks for and the archetype the weapon names.
const GAME = path.join(T, "game");
write(path.join(GAME, "hoi4.exe"), "");
write(path.join(GAME, "common", "units", "equipment", "infantry.txt"), [
  "equipments = {", "\tinfantry_equipment = {", "\t\tyear = 1918", "\t\tis_archetype = yes", "\t\ttype = infantry",
  "\t\tbuild_cost_ic = 0.43", "\t\treliability = 0.9", "\t}", "}", ""].join("\n"));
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
    console.log("  FAIL " + label + (detail === undefined ? "" : "  -> " + String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600)));
  }
}
const sha = (p) => crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex");

const MOD = path.join(process.env.HOI4_MODS_ROOT, "vgt_mil1");
write(path.join(MOD, "descriptor.mod"), 'version="1.0"\nname="VGT MIL1"\nsupported_version="1.*"\n');
const EQ_DIR = path.join(MOD, "common", "units", "equipment");
const LF_FILE = write(path.join(EQ_DIR, "zz_vgt.txt"), [
  "@sa = 6.5",
  "@cost = 2.5",
  "",
  "equipments = {",
  "\tvgt_rifle_0 = {",
  "\t\tyear = 1950 # intro",
  "\t\tarchetype = infantry_equipment",
  "\t\t# tuned in playtest 4",
  "\t\tsoft_attack = @sa",
  "\t\thard_attack = 1",
  "\t\tlend_lease_cost = 3 # keep",
  "\t\treliability = 0.8",
  "\t\tbuild_cost_ic = @cost",
  "\t}",
  "}",
  "",
].join("\n"));
const CRLF_FILE = write(path.join(EQ_DIR, "zz_vgt_crlf.txt"), [
  "@cost_c = 3",
  "",
  "equipments = {",
  "\tvgt_rifle_c = {",
  "\t\tyear = 1950",
  "\t\tarchetype = infantry_equipment",
  "\t\tsoft_attack = 2 # base",
  "\t\tarmor_value = 5 # tuned",
  "\t\tmaximum_speed = 4 # fast",
  "\t\tbuild_cost_ic = @cost_c",
  "\t}",
  "}",
  "",
].join("\r\n"));

// ── what saveEquip() posts, read out of the page's own source ─────────────────────────────────────────────────────────
const ARMY = fs.readFileSync(path.join(__dirname, "public", "army.js"), "utf8");
const eqStatsSrc = (/const EQ_STATS = \[([\s\S]*?)\];/.exec(ARMY) || [])[1] || "";
const EQ_STAT_KEYS = [...eqStatsSrc.matchAll(/key:\s*"(\w+)"/g)].map((m) => m[1]);
const managedSrc = (/const managedSnake = new Set\(\[([^\]]*)\]\)/.exec(ARMY) || [])[1] || "";
const MANAGED = new Set([...managedSrc.matchAll(/"(\w+)"/g)].map((m) => m[1]));
const EQ_RES_SRC = (/const EQ_RESOURCES = \[([^\]]*)\]/.exec(ARMY) || [])[1] || "";
const EQ_RESOURCES = [...EQ_RES_SRC.matchAll(/"(\w+)"/g)].map((m) => m[1]);
rec("the page's stat boxes are read out of army.js (8 of them)", EQ_STAT_KEYS.length === 8 && EQ_STAT_KEYS.includes("buildCostIc"), EQ_STAT_KEYS);
rec("…and the managed set its extra grid skips", MANAGED.size === 8 && MANAGED.has("build_cost_ic") && MANAGED.has("soft_attack"), [...MANAGED]);
rec("…and the six resources it sends", EQ_RESOURCES.length === 6, EQ_RESOURCES);

const numOrEmpty = (v) => ((v === undefined || v === null) ? "" : v);
// The page: each box holds numOrEmpty(eq[key]); an edit replaces a box's value. statsAll is the extra grid (the item's
// own scalars minus the managed set); clearStats names a grid box that was rendered with a value and is now empty.
function pagePayload(item, { boxes = {}, name = "VGT Rifle", clear = [] } = {}) {
  const body = { modPath: MOD, id: item.id, name, year: String(numOrEmpty(item.year)) };
  for (const k of EQ_STAT_KEYS) body[k] = String(k in boxes ? boxes[k] : numOrEmpty(item[k]));
  const resources = {};
  for (const r of EQ_RESOURCES) { const v = parseInt((item.resources || {})[r], 10); if (Number.isFinite(v) && v > 0) resources[r] = v; }
  body.resources = resources;
  const statsAll = {};
  for (const [k, v] of Object.entries(item.statsAll || {})) {
    if (MANAGED.has(k) || clear.includes(k)) continue;
    const n = Number(v); if (Number.isFinite(n)) statsAll[k] = n;
  }
  if (Object.keys(statsAll).length) body.statsAll = statsAll;
  if (clear.length) body.clearStats = clear.slice();
  const was = item.authoredStats || {};
  body.authoredStats = {
    year: !!was.year,
    build_cost_ic: !!was.build_cost_ic || ("buildCostIc" in boxes && Number(boxes.buildCostIc) !== Number(item.buildCostIc)),
  };
  return body;
}

const blockOf = (text, id) => {
  const m = new RegExp(`(?:^|\\n)\\s*${id}\\s*=\\s*\\{`).exec(text);
  if (!m) return "";
  const open = text.indexOf("{", m.index);
  let d = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === "#") { while (i < text.length && text[i] !== "\n") i++; continue; }
    if (text[i] === "{") d++;
    else if (text[i] === "}" && --d === 0) return text.slice(open + 1, i);
  }
  return "";
};
const lineOf = (block, key) => (new RegExp(`^[ \\t]*${key}[ \\t]*=[^\\n]*`, "m").exec(block) || ["(absent)"])[0].replace(/\r$/, "");
const countKey = (block, key) => (block.match(new RegExp(`^[ \\t]*${key}[ \\t]*=`, "gm")) || []).length;
const endings = (p) => {
  const b = fs.readFileSync(p);
  let crlf = 0, lf = 0;
  for (let i = 0; i < b.length; i++) if (b[i] === 0x0a) { if (i > 0 && b[i - 1] === 0x0d) crlf++; else lf++; }
  return { crlf, lf };
};

const { createApp } = require("./server.js");
const server = createApp().listen(0, "127.0.0.1", async () => {
  const BASE = `http://127.0.0.1:${server.address().port}`;
  const list = async () => {
    const r = await fetch(`${BASE}/api/equipment/list?modPath=${encodeURIComponent(MOD)}`);
    const b = await r.json().catch(() => null);
    return Array.isArray(b) ? b : (b && (b.items || b.equipment)) || [];
  };
  const save = async (body) => {
    const r = await fetch(`${BASE}/api/equipment/save`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  try {
    let items = await list();
    let rifle = items.find((e) => e && e.id === "vgt_rifle_0");
    rec("the list carries the weapon, its @variables resolved", !!rifle && Number(rifle.softAttack) === 6.5 && Number(rifle.buildCostIc) === 2.5,
      rifle && { softAttack: rifle.softAttack, buildCostIc: rifle.buildCostIc });
    if (!rifle) throw new Error("vgt_rifle_0 is not in the list");

    console.log("\n[A] a save that changes only the name");
    const before = sha(LF_FILE);
    const a = pagePayload(rifle);
    rec("the payload is the page's: no managed stat in statsAll, lend_lease_cost in it",
      a.statsAll && Object.keys(a.statsAll).join(",") === "lend_lease_cost" && a.softAttack === "6.5" && a.buildCostIc === "2.5", a);
    const ra = await save(a);
    rec("the save answers ok", ra.status === 200 && ra.body && ra.body.ok === true, ra.body);
    rec("the equipment file is byte-identical", sha(LF_FILE) === before, fs.readFileSync(LF_FILE, "utf8"));

    console.log("\n[B] a real edit: soft attack 6.5 -> 7");
    items = await list();
    rifle = items.find((e) => e && e.id === "vgt_rifle_0");
    const beforeB = sha(LF_FILE);
    const rb = await save(pagePayload(rifle, { boxes: { softAttack: "7" } }));
    rec("the save answers ok", rb.status === 200 && rb.body && rb.body.ok === true, rb.body);
    const afterB = fs.readFileSync(LF_FILE, "utf8");
    const blk = blockOf(afterB, "vgt_rifle_0");
    rec("the file was rewritten for the edit", sha(LF_FILE) !== beforeB, afterB);
    rec("soft_attack is the new number", /^soft_attack = 7\s*$/.test(lineOf(blk, "soft_attack").trim()), lineOf(blk, "soft_attack"));
    rec("build_cost_ic is still @cost (a managed stat whose value did not change keeps its variable)",
      /^build_cost_ic = @cost\s*$/.test(lineOf(blk, "build_cost_ic").trim()), lineOf(blk, "build_cost_ic"));
    rec("year keeps its note `# intro`", /^year = 1950\s+# intro$/.test(lineOf(blk, "year").trim()), lineOf(blk, "year"));
    rec("lend_lease_cost keeps its note `# keep`", /^lend_lease_cost = 3\s+# keep$/.test(lineOf(blk, "lend_lease_cost").trim()), lineOf(blk, "lend_lease_cost"));
    rec("the comment line still sits directly above soft_attack", /# tuned in playtest 4[ \t]*\r?\n[ \t]*soft_attack = 7/.test(blk), blk);
    rec("every stat is written once", ["year", "archetype", "soft_attack", "hard_attack", "lend_lease_cost", "reliability", "build_cost_ic"]
      .every((k) => countKey(blk, k) === 1), blk);
    rec("each note is written once", (afterB.match(/# intro/g) || []).length === 1 && (afterB.match(/# keep/g) || []).length === 1, afterB);
    rec("the @variable definitions are still in the file", /^@sa = 6\.5$/m.test(afterB) && /^@cost = 2\.5$/m.test(afterB), afterB.slice(0, 80));

    console.log("\n[C] a CRLF file: an edit, and a stat the page clears");
    const crlf = items.find((e) => e && e.id === "vgt_rifle_c");
    rec("the CRLF weapon is listed", !!crlf);
    if (crlf) {
      const rc = await save(pagePayload(crlf, { boxes: { softAttack: "2.5" }, clear: ["armor_value"] }));
      rec("the save answers ok", rc.status === 200 && rc.body && rc.body.ok === true, rc.body);
      const afterC = fs.readFileSync(CRLF_FILE, "utf8");
      const cb = blockOf(afterC, "vgt_rifle_c");
      rec("every line is still CRLF", (() => { const e = endings(CRLF_FILE); return e.lf === 0 && e.crlf > 5; })(), endings(CRLF_FILE));
      rec("soft_attack is the new number and keeps `# base`", /^soft_attack = 2\.5\s+# base$/.test(lineOf(cb, "soft_attack").trim()), lineOf(cb, "soft_attack"));
      rec("maximum_speed keeps `# fast`", /^maximum_speed = 4\s+# fast$/.test(lineOf(cb, "maximum_speed").trim()), lineOf(cb, "maximum_speed"));
      rec("build_cost_ic is still @cost_c", /^build_cost_ic = @cost_c\s*$/.test(lineOf(cb, "build_cost_ic").trim()), lineOf(cb, "build_cost_ic"));
      rec("the cleared armor_value is gone", countKey(cb, "armor_value") === 0, cb);
      rec("…and its note `# tuned` went with it, onto no other line", !/# tuned/.test(afterC), afterC);
    }

    console.log(`\n=== equipment save keeps its variables and line notes: ${checks} checks, ${fails.length} failed ===`);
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
