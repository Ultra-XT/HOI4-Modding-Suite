// ⛔ #a-later-dated-oob-block-is-not-this-start — A DATED ORDER-OF-BATTLE BLOCK IS JUDGED AGAINST THE DATE THE MOD STARTS ON.
//
// Military → Navy & Air's Save gives a country a starting air force or navy and wires it into the country's history. When that
// history also sets the order of battle inside a dated block, the save warns (#the-oob-reference-a-dated-block-overrules). Measured
// on release-1.0.8 (d4c2b393, CM5 of the final bug pass), it said the same of every such block: it "wins on any start date later than
// that — this mod's own start date included … Remove or edit that line in ITA's history file for these units to appear."
//   · true of Millennium Dawn: its 2000.1.1 blocks run at its 2000.1.1.12 start (a start carries an hour);
//   · not of the base game: Italy's 1939.1.1 block never runs on a 1936.1.1.12 start, only on the 1939 bookmark, so the units DO
//     appear at the start, and the advice was to take out the right order of battle for the later bookmark;
//   · nor of Rise of Nations, whose 1919, 1933, 1936 and 1940 blocks all come after its 1900 start.
// Held here, sending what army.js naSave sends for an air wing:
//   A. a block before the start (2000.1.1 under 2000.1.1.12): the warning as it was, advice included;
//   B. a block after the start (1939.1.1 under 1936.1.1.12): the start gets these units, a game started on a later bookmark from
//      1939.1.1 on gets that block's; no "remove or edit" advice, no "this mod's own start date included";
//   C. four blocks after a 1900 start: all four named, "from 1919.1.1 on";
//   D. one block at the start and one after: two warnings, each naming its own blocks, and the later one does not claim the start
//      gets these units;
//   E. a mod with no bookmark of its own starts on the base game's (1936.1.1.12), so a 1936.1.1 block is before it;
// and in every case overruledByDates still lists every block.
// Back-out control: with the old single warning, B, C and D fail.
// No fixed port (listen(0)); every file is in this test's own mkdtemp folder, the base game a fixture of its own.
"use strict";
require("./testlib-own-app-data.js");
const fs = require("fs");
const os = require("os");
const path = require("path");

const T = fs.mkdtempSync(path.join(os.tmpdir(), "nova-oob-later-block-"));
for (const [k, sub] of [["NOVA_HOME_DIR", "home"], ["HOI4_USER_DIR", "hoi4-user"], ["NOVA_DOCUMENTS_DIR", "Documents"],
  ["HOI4_MODS_ROOT", "mods"], ["HOI4_WORKSHOP_ROOT", "workshop"]]) {
  process.env[k] = path.join(T, sub);
  fs.mkdirSync(process.env[k], { recursive: true });
}
const write = (p, text) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p; };
const GAME = path.join(T, "game");
write(path.join(GAME, "hoi4.exe"), "");
// The base game's own start, for a mod that ships no bookmark; and the plane every wing here flies.
const BOOKMARK = (date) => `bookmarks = {\n\tbookmark = {\n\t\tname = "ZZ_START"\n\t\tdesc = "ZZ_START_DESC"\n\t\tdate = ${date}\n\t\tpicture = "GFX_select_date_1936"\n\t\tdefault_country = "ZZC"\n\t\tdefault = yes\n\t}\n}\n`;
write(path.join(GAME, "common", "bookmarks", "the_gathering_storm.txt"), BOOKMARK("1936.1.1.12"));
write(path.join(GAME, "common", "units", "equipment", "zz_planes.txt"), [
  "equipments = {",
  "\tzz_fighter = {",
  "\t\tyear = 1936",
  "\t\tis_archetype = yes",
  "\t\ttype = fighter",
  "\t\tinterface_category = interface_category_air",
  "\t\tallow_mission_type = { air_superiority }",
  "\t}",
  "\tzz_fighter_1 = {",
  "\t\tyear = 1936",
  "\t\tarchetype = zz_fighter",
  "\t}",
  "}",
  "",
].join("\n"));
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

let n = 0;
/** A mod whose ZZC sets its air order of battle in the dated blocks given; `start`, when given, is the mod's own bookmark, in a
 *  file named like the base game's so it replaces it, as Millennium Dawn's the_gathering_storm.txt does (with both loaded, a game
 *  of the mod could start on either, and the earlier one is the mod's start). */
function makeMod(start, dates) {
  const dir = path.join(process.env.HOI4_MODS_ROOT, `case${++n}`);
  write(path.join(dir, "descriptor.mod"), `version="1.0"\nname="Case ${n}"\nsupported_version="1.20.*"\n`);
  if (start) write(path.join(dir, "common", "bookmarks", "the_gathering_storm.txt"), BOOKMARK(start));
  write(path.join(dir, "history", "countries", "ZZC - Zed.txt"), ["capital = 1", 'oob = "ZZC_land"', ""]
    .concat(...dates.map((d) => [`${d} = {`, `\tset_air_oob = "ZZC_${d.replace(/\./g, "_")}_air"`, "}", ""])).join("\n"));
  return dir;
}

const { createApp } = require("./server.js");

(async () => {
  let srv = null;
  try {
    srv = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.once("error", rej); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    // ⭐ SEND WHAT THE CLIENT SENDS — army.js naSave for the air domain: one wing per staged state, { equipment, amount, owner }.
    const saveAir = (mod) => fetch(`${base}/api/army/naval-air`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ modPath: mod, tag: "ZZC", domain: "air", airWings: [{ state: 1, groups: [{ equipment: "zz_fighter_1", amount: 10, owner: "ZZC" }] }] }),
    }).then((r) => r.json());
    const OLD_ADVICE = /Remove or edit that line/;
    const OLD_CLAIM = /this mod's own start date included/;

    console.log("\nA. ⭐ a block before the start (Millennium Dawn's shape): the warning as it was");
    {
      const r = await saveAir(makeMod("2000.1.1.12", ["2000.1.1"]));
      const w = (r.warnings || []).join(" | ");
      rec("the air force saves, with one warning", r.ok === true && (r.warnings || []).length === 1, r);
      rec("…that the 2000.1.1 block wins on this mod's own start date, and to remove or edit that line",
        /inside 2000\.1\.1 = \{ \}/.test(w) && OLD_CLAIM.test(w) && OLD_ADVICE.test(w), w);
      rec("…and overruledByDates lists it", JSON.stringify(r.overruledByDates) === JSON.stringify(["2000.1.1"]), r.overruledByDates);
    }

    console.log("\nB. ⭐⭐⭐ a block after the start (the base game's 1939.1.1 under 1936.1.1.12)");
    {
      const r = await saveAir(makeMod("1936.1.1.12", ["1939.1.1"]));
      const w = (r.warnings || []).join(" | ");
      rec("the air force saves, with one warning", r.ok === true && (r.warnings || []).length === 1, r);
      rec("…⭐⭐⭐ no \"remove or edit that line\", no \"this mod's own start date included\"", !OLD_ADVICE.test(w) && !OLD_CLAIM.test(w), w);
      rec("…it says the start gets these units and a later bookmark from 1939.1.1 on gets that block's",
        /inside 1939\.1\.1 = \{ \}, which is after this mod's start \(1936\.1\.1\.12\), so a game started on this mod's start date gets these units; a game started on a later bookmark, from 1939\.1\.1 on, gets the order of battle set in that block instead\./.test(w), w);
      rec("…and overruledByDates still lists it", JSON.stringify(r.overruledByDates) === JSON.stringify(["1939.1.1"]), r.overruledByDates);
    }

    console.log("\nC. four blocks after a 1900 start (Rise of Nations' shape)");
    {
      const dates = ["1919.1.1", "1933.1.1", "1936.1.1", "1940.1.1"];
      const r = await saveAir(makeMod("1900.1.1.12", dates));
      const w = (r.warnings || []).join(" | ");
      rec("one warning, no removal advice", r.ok === true && (r.warnings || []).length === 1 && !OLD_ADVICE.test(w) && !OLD_CLAIM.test(w), w);
      rec("…naming all four blocks, \"which are after this mod's start (1900.1.1.12)\", from 1919.1.1 on, \"those blocks\"",
        dates.every((d) => w.includes(`${d} = { }`)) && /which are after this mod's start \(1900\.1\.1\.12\)/.test(w)
          && /from 1919\.1\.1 on, gets the order of battle set in those blocks instead\./.test(w), w);
      rec("…and overruledByDates lists all four", dates.every((d) => (r.overruledByDates || []).includes(d)) && r.overruledByDates.length === 4, r.overruledByDates);
    }

    console.log("\nD. one block at the start, one after it");
    {
      const r = await saveAir(makeMod("2000.1.1.12", ["2000.1.1", "2017.1.1"]));
      const ws = r.warnings || [];
      const atStart = ws.find((x) => /inside 2000\.1\.1 = \{ \}/.test(x)) || "";
      const later = ws.find((x) => /inside 2017\.1\.1 = \{ \}/.test(x)) || "";
      rec("two warnings, one per kind", r.ok === true && ws.length === 2 && atStart && later && atStart !== later, ws);
      rec("…the start one names only 2000.1.1 and keeps its advice", !/2017/.test(atStart) && OLD_ADVICE.test(atStart), atStart);
      rec("…the later one names only 2017.1.1, gives no advice, and does NOT say the start gets these units",
        !/inside 2000\.1\.1/.test(later) && !OLD_ADVICE.test(later) && !/gets these units/.test(later) && /from 2017\.1\.1 on/.test(later), later);
      rec("…and overruledByDates lists both", ["2000.1.1", "2017.1.1"].every((d) => (r.overruledByDates || []).includes(d)), r.overruledByDates);
    }

    console.log("\nE. a mod with no bookmark of its own starts on the base game's (1936.1.1.12)");
    {
      const r = await saveAir(makeMod(null, ["1936.1.1"]));
      const w = (r.warnings || []).join(" | ");
      rec("a 1936.1.1 block is before that start (the hour): the warning as it was", r.ok === true && (r.warnings || []).length === 1 && OLD_ADVICE.test(w) && OLD_CLAIM.test(w), w);
      const r2 = await saveAir(makeMod(null, ["1939.1.1"]));
      const w2 = (r2.warnings || []).join(" | ");
      rec("[CONTROL] a 1939.1.1 block is after it", r2.ok === true && /after this mod's start \(1936\.1\.1\.12\)/.test(w2) && !OLD_ADVICE.test(w2), w2);
    }

    console.log("\n[CONTROL] a history with no dated block: no warning");
    {
      const r = await saveAir(makeMod("1936.1.1.12", []));
      rec("no overruledByDates, no warning", r.ok === true && !(r.overruledByDates || []).length && !(r.warnings || []).length, r);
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
