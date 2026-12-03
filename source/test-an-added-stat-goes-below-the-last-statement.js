// ⛔ #an-added-stat-goes-below-the-last-statement — A STAT ADDED TO AN EQUIPMENT GOES BELOW ITS LAST STATEMENT, NOT BELOW A COMMENT.
//
// An equipment edit is spliced into the block on disk (spliceEquipmentBlockEdits, #an-equipment-edit-changes-only-its-own-lines):
// a stat the block did not have goes in as one new line. It went after the block's last non-blank character, so in a block that
// ENDS with a comment line the new stat landed under that comment, which then read as its caption: the base game's
// armored_car_equipment_1 ends in `#recon = 2` (ten of its blocks end in a comment, eighteen in Rise of Nations, one in Old World
// Blues), and a reliability typed for it came out as `#recon = 2` / `reliability = 0.7`. A follow-up of the final bug pass (research
// review of passes 3-4); the line endings were already right.
// Held here, comparing CAPTION MAPS (comment → the key on the next code line), never a multiset of comments:
//   1. spliceEquipmentBlockEdits itself: the new line under the last statement, the trailing comment still captioning nothing;
//      a last statement with a comment on its own line keeps it; a block with no statement at all still takes the line;
//   2. through Military → Equipment's Save (army.js saveEquip's body): one line added, every other line where it was, all CRLF.
// Back-out control: inserting after the last non-blank character again fails 1 and 2.
// No fixed port (listen(0)); every file is in this test's own mkdtemp folder, the base game a fixture of its own.
"use strict";
require("./testlib-own-app-data.js");
const fs = require("fs");
const os = require("os");
const path = require("path");

const T = fs.mkdtempSync(path.join(os.tmpdir(), "nova-added-stat-"));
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

const fails = [];
let checks = 0;
function rec(label, cond, detail) {
  checks++;
  if (cond) console.log("  ok   " + label);
  else {
    fails.push(label);
    console.log("  FAIL " + label + (detail === undefined ? "" : "  -> " + String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  }
}
/** comment text → the first token of the next line that is neither blank nor a comment ("" at the end of the text). */
const captions = (text) => {
  const lines = String(text).split(/\r?\n/);
  const out = [];
  lines.forEach((l, i) => {
    const c = /^\s*(#.*?)\s*$/.exec(l);
    if (!c) return;
    let j = i + 1;
    while (j < lines.length && (/^\s*$/.test(lines[j]) || /^\s*#/.test(lines[j]))) j++;
    out.push(`${c[1]} -> ${j < lines.length ? (/^\s*([^\s=]+)/.exec(lines[j]) || [, ""])[1] : ""}`);
  });
  return out;
};

const { createApp, spliceEquipmentBlockEdits } = require("./server.js");

(async () => {
  let srv = null;
  try {
    console.log("\n1. ⭐⭐ spliceEquipmentBlockEdits: the new line goes below the last statement");
    {
      const oldInner = "\r\n\t\tyear = 1936\r\n\t\tarchetype = zz_car\r\n\t\tsoft_attack = 3\r\n\t\t#recon = 2\r\n\t";
      const merged = "zz_car_1 = {\n\t\tyear = 1936\n\t\tarchetype = zz_car\n\t\tsoft_attack = 3\n\t\treliability = 0.7\n\t}";
      const out = spliceEquipmentBlockEdits(oldInner, merged);
      rec("the splice takes the edit (not null)", typeof out === "string", out);
      const norm = String(out).replace(/\r?\n/g, "\n");
      rec("⭐⭐ reliability goes under soft_attack, above `#recon = 2`", norm === "\n\t\tyear = 1936\n\t\tarchetype = zz_car\n\t\tsoft_attack = 3\n\t\treliability = 0.7\n\t\t#recon = 2\n\t", JSON.stringify(out));
      rec("…and the caption map is the old one: `#recon = 2` still captions no statement",
        JSON.stringify(captions(out)) === JSON.stringify(captions(oldInner)) && JSON.stringify(captions(oldInner)) === JSON.stringify(["#recon = 2 -> "]),
        { before: captions(oldInner), after: captions(out) });
    }
    {
      const oldInner = "\n\t\tyear = 1936\n\t\t#Offensive Abilities\n\t\tsoft_attack = 3 # per battalion\n\n\t\t# hard_attack = 1\n\t";
      const merged = "zz_car_2 = {\n\t\tyear = 1936\n\t\tsoft_attack = 3\n\t\treliability = 0.7\n\t}";
      const out = spliceEquipmentBlockEdits(oldInner, merged);
      rec("a last statement with a comment on its line keeps it, and the new line follows that line",
        out === "\n\t\tyear = 1936\n\t\t#Offensive Abilities\n\t\tsoft_attack = 3 # per battalion\n\t\treliability = 0.7\n\n\t\t# hard_attack = 1\n\t", JSON.stringify(out));
      rec("…caption map unchanged (`#Offensive Abilities` → soft_attack, `# hard_attack = 1` → nothing)",
        JSON.stringify(captions(out)) === JSON.stringify(captions(oldInner)), { before: captions(oldInner), after: captions(out) });
    }
    {
      const oldInner = "\n\t\t# nothing here yet\n\t";
      const out = spliceEquipmentBlockEdits(oldInner, "zz_empty = {\n\t\treliability = 0.7\n\t}");
      rec("[CONTROL] a block with no statement still takes the line", typeof out === "string" && /reliability = 0\.7/.test(out), JSON.stringify(out));
    }

    console.log("\n2. ⭐⭐ through Military → Equipment's Save: one line, above the trailing comment");
    {
      const MOD = path.join(process.env.HOI4_MODS_ROOT, "zz_cars");
      write(path.join(MOD, "descriptor.mod"), 'version="1.0"\nname="ZZ Cars"\nsupported_version="1.20.*"\n');
      const FILE = path.join(MOD, "common", "units", "equipment", "zz_cars.txt");
      const TEXT = [
        "equipments = {",
        "\tzz_car = {",
        "\t\tyear = 1936",
        "\t\tis_archetype = yes",
        "\t\ttype = motorized",
        "\t\tgroup_by = archetype",
        "\t\tinterface_category = interface_category_land",
        "\t\tbuild_cost_ic = 3",
        "\t\t#Offensive Abilities",
        "\t\tsoft_attack = 3",
        "\t\t#recon = 2",
        "\t}",
        "}",
        "",
      ].join("\r\n");
      write(FILE, TEXT);
      srv = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.once("error", rej); });
      const base = `http://127.0.0.1:${srv.address().port}`;
      const list = await fetch(`${base}/api/equipment/list?modPath=${encodeURIComponent(MOD)}`).then((r) => r.json());
      const eq = (list.equipment || []).find((e) => e.id === "zz_car") || {};
      // army.js saveEquip: name, Year, the EQ_STATS boxes (Reliability typed), authoredStats as the file declared them.
      const num = (v) => (v === undefined || v === null ? "" : String(v));
      const body = { modPath: MOD, id: "zz_car", name: String(eq.name || "Car"), year: num(eq.year), softAttack: num(eq.softAttack), hardAttack: num(eq.hardAttack),
        defense: num(eq.defense), breakthrough: num(eq.breakthrough), apAttack: num(eq.apAttack), airAttack: num(eq.airAttack), reliability: "0.7",
        buildCostIc: num(eq.buildCostIc), authoredStats: { year: true, build_cost_ic: true } };
      const r = await fetch(`${base}/api/equipment/save`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((x) => x.json());
      const t = fs.readFileSync(FILE, "utf8");
      rec("the save answers ok and writes the file", r.ok === true && !r.unchanged && t !== TEXT, { r, t: JSON.stringify(t) });
      const B = TEXT.split("\r\n"), A = t.split("\r\n");
      const at = A.findIndex((l, i) => l !== B[i]);
      rec("⭐⭐ exactly one line added, `reliability = 0.7`, right under soft_attack and above `#recon = 2`",
        A.length === B.length + 1 && A[at] === "\t\treliability = 0.7" && A[at - 1] === "\t\tsoft_attack = 3" && A[at + 1] === "\t\t#recon = 2"
          && B.slice(at).join("\n") === A.slice(at + 1).join("\n"), A.slice(Math.max(0, at - 2), at + 3));
      rec("…the caption map as it was, and every line CRLF", JSON.stringify(captions(t)) === JSON.stringify(captions(TEXT)) && !/[^\r]\n/.test(t),
        { before: captions(TEXT), after: captions(t) });
    }
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack);
  } finally {
    if (srv) await new Promise((r) => srv.close(r));
    try { fs.rmSync(T, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp: left to the OS */ }
    console.log(`\n${checks - fails.length}/${checks} checks passed`);
    if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
    setTimeout(() => process.exit(process.exitCode || 0), 50);
  }
})();
