// ⛔ #an-upgrade-is-offered-only-what-it-can-attach-to — ＋ NEW UPGRADE OFFERS ONLY EQUIPMENT IN THE MOD'S OWN FILES.
//
// Military → Equipment → ＋ New upgrade lists "Which equipment gets it", and the save writes `upgrades = { <id> }` into each ticked
// equipment's block — only in a file the mod itself has (attachUpgradeToEquipment): a mod file replaces the base game's or base
// mod's file of the same name wholesale, so writing one there would freeze every other equipment in it. The list offered every row
// with `isMod`, which is true of a dependency's equipment too. Measured on release-1.0.8 (d4c2b393, CM7 of the final bug pass), in a
// fresh add-on: Rise of Nations 1,551 rows offered, Millennium Dawn 817, The Road to 56 558, Old World Blues 321 — and not one of
// them could be attached: each came back "its file (infantry.txt) is not in this mod", followed by "Pick the equipment it belongs
// to and Nova will write that line for you", though the modder just had.
//
// Held here:
//   1. /api/equipment/list marks `ownFile` exactly the rows whose file is in the mod's own common/units/equipment: none of a base
//      mod's in a fresh add-on; the add-on's own file's; a base mod's file the add-on has its own copy of; never a base-game row;
//   2. ⭐ derived, not typed: an upgrade asked to attach to EVERY isMod row attaches exactly the ownFile ones, and refuses each
//      other one for its file not being in the mod;
//   3. when every pick was refused, the note no longer says "Pick the equipment it belongs to"; with no pick it still does;
//   4. the page (army.js openUpgradeEditor) offers the ownFile rows only, and with none says the base game's or base mod's files
//      are why.
// Back-out controls: `ownFile` set from isMod fails 1 and 2; the page filtering on isMod, or its old empty text, fails 4; the old
// note fails 3.
// No fixed port (listen(0)); every file is in this test's own mkdtemp folder, the base game a fixture of its own.
"use strict";
require("./testlib-own-app-data.js");
const fs = require("fs");
const os = require("os");
const path = require("path");

const T = fs.mkdtempSync(path.join(os.tmpdir(), "nova-upg-ownfile-"));
for (const [k, sub] of [["NOVA_HOME_DIR", "home"], ["HOI4_USER_DIR", "hoi4-user"], ["NOVA_DOCUMENTS_DIR", "Documents"],
  ["HOI4_MODS_ROOT", "mods"], ["HOI4_WORKSHOP_ROOT", "workshop"]]) {
  process.env[k] = path.join(T, sub);
  fs.mkdirSync(process.env[k], { recursive: true });
}
const write = (p, text) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p; };
const EQ = (root, f) => path.join(root, "common", "units", "equipment", f);
const family = (id, year) => [
  `\t${id} = {`, `\t\tyear = ${year}`, "\t\tis_archetype = yes", "\t\ttype = armor", "\t\tgroup_by = archetype",
  "\t\tinterface_category = interface_category_armor", "\t\tbuild_cost_ic = 5", "\t\treliability = 0.8", "\t}",
  `\t${id}_1 = {`, `\t\tyear = ${year}`, `\t\tarchetype = ${id}`, "\t\tbuild_cost_ic = 6", "\t}",
];
const file = (...fams) => ["equipments = {", ...[].concat(...fams), "}", ""].join("\n");

const GAME = path.join(T, "game");
write(path.join(GAME, "hoi4.exe"), "");
write(EQ(GAME, "zz_game_tanks.txt"), file(family("zz_game_tank", 1936)));
process.env.HOI4_ROOT = GAME;
process.env.NOVA_TEST_GAME_DETECTION = "off";

const BASE = path.join(process.env.HOI4_MODS_ROOT, "zz_upg_base");
write(path.join(BASE, "descriptor.mod"), 'version="1.0"\nname="ZZ Upg Base"\nsupported_version="1.20.*"\n');
write(path.join(process.env.HOI4_MODS_ROOT, "zz_upg_base.mod"), `version="1.0"\nname="ZZ Upg Base"\npath="${BASE.split(path.sep).join("/")}"\nsupported_version="1.20.*"\n`);
write(EQ(BASE, "zz_base_tanks.txt"), file(family("zz_base_tank", 1936)));
write(EQ(BASE, "zz_base_more.txt"), file(family("zz_base_other", 1939)));

let n = 0;
function makeAddon(setup) {
  const dir = path.join(process.env.HOI4_MODS_ROOT, `case${++n}`);
  write(path.join(dir, "descriptor.mod"), `version="1.0"\nname="Case ${n}"\ndependencies={\n\t"ZZ Upg Base"\n}\nsupported_version="1.20.*"\n`);
  if (setup) setup(dir);
  return dir;
}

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

const { maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");
const { createApp } = require("./server.js");
const ARMY = fs.readFileSync(path.join(__dirname, "public", "army.js"), "utf8");
function lift(name) {
  const bare = maskJsLiterals(ARMY);
  const hits = [...bare.matchAll(new RegExp(`(?:\\basync\\s+)?\\bfunction\\s+${name}\\s*\\(`, "g"))];
  if (hits.length !== 1) throw new Error(`army.js: ${hits.length} definitions of ${name}()`);
  const body = jsBodyAt(bare, hits[0].index);
  if (!body) throw new Error(`army.js: no body for ${name}()`);
  return ARMY.slice(hits[0].index, body[1] + 1);
}

(async () => {
  let srv = null;
  try {
    srv = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.once("error", rej); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const list = (mod) => fetch(`${base}/api/equipment/list?modPath=${encodeURIComponent(mod)}`).then((r) => r.json());
    // ⭐ SEND WHAT THE CLIENT SENDS — army.js upgSave.
    const saveUpgrade = (mod, id, attachTo) => fetch(`${base}/api/equipment/upgrade`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ modPath: mod, id, abbreviation: "", cost: "land", max_level: 5, stats: { reliability: 0.05 }, attachTo }),
    }).then((r) => r.json());
    const rows = async (mod) => { const l = await list(mod); const by = {}; for (const e of l.equipment || []) by[e.id] = e; return by; };

    const fresh = makeAddon();
    const withOwn = makeAddon((d) => write(EQ(d, "zz_addon_tanks.txt"), file(family("zz_addon_tank", 1940))));
    const withCopy = makeAddon((d) => write(EQ(d, "zz_base_tanks.txt"), fs.readFileSync(EQ(BASE, "zz_base_tanks.txt"))));

    console.log("\n1. ⭐⭐ the list marks `ownFile` exactly the rows in the mod's own files");
    {
      const r = await rows(fresh);
      rec("[CONTROL] in a fresh add-on, the base mod's rows are isMod (that is why they were offered)",
        r.zz_base_tank && r.zz_base_tank.isMod === true && r.zz_base_other_1 && r.zz_base_other_1.isMod === true, r.zz_base_tank);
      rec("⭐⭐ …and none of them is ownFile", Object.values(r).every((e) => e.ownFile === false), Object.values(r).filter((e) => e.ownFile).map((e) => e.id));
    }
    {
      const r = await rows(withOwn);
      rec("an add-on with its own file: that file's rows are ownFile, the base mod's are not, a base-game row is not",
        r.zz_addon_tank.ownFile === true && r.zz_addon_tank_1.ownFile === true && r.zz_base_tank.ownFile === false
          && r.zz_game_tank && r.zz_game_tank.ownFile === false, ["zz_addon_tank", "zz_addon_tank_1", "zz_base_tank", "zz_game_tank"].map((id) => [id, r[id] && r[id].ownFile]));
    }
    {
      const r = await rows(withCopy);
      rec("an add-on with its own copy of a base mod's file: that file's rows are ownFile, the other base file's are not",
        r.zz_base_tank.ownFile === true && r.zz_base_tank_1.ownFile === true && r.zz_base_other.ownFile === false,
        ["zz_base_tank", "zz_base_tank_1", "zz_base_other"].map((id) => [id, r[id] && r[id].ownFile]));
    }

    console.log("\n2. ⭐⭐⭐ derived: the save attaches exactly the ownFile rows, and refuses every other isMod row for its file");
    for (const [label, mod] of [["the add-on with its own file", withOwn], ["the add-on with a copied file", withCopy], ["the fresh add-on", fresh]]) {
      const r = await rows(mod);
      const isMod = Object.values(r).filter((e) => e.isMod).map((e) => e.id).sort();
      const own = Object.values(r).filter((e) => e.ownFile).map((e) => e.id).sort();
      const s = await saveUpgrade(mod, `zz_probe_upg_${n++}`, isMod);
      const attached = (s.attachedTo || []).slice().sort();
      const notInMod = (s.attachSkipped || []).filter((x) => /is not in this mod/.test(x.why)).map((x) => x.id).sort();
      rec(`${label}: attached = the ownFile rows (${own.length})`, s.ok === true && JSON.stringify(attached) === JSON.stringify(own), { attached, own, skipped: s.attachSkipped });
      rec("…and every other isMod row was refused for its file not being in the mod",
        JSON.stringify(notInMod) === JSON.stringify(isMod.filter((id) => !own.includes(id))), { notInMod, isMod, own });
    }

    console.log("\n3. the note after the save");
    {
      const s = await saveUpgrade(fresh, "zz_probe_upg_refused", ["zz_base_tank"]);
      const notes = (s.notes || []).join(" | ");
      rec("every pick refused: the reason is given, and no \"Pick the equipment it belongs to\"",
        /zz_base_tank was not given this upgrade: its file \(zz_base_tanks\.txt\) is not in this mod\./.test(notes)
          && /no equipment lists it yet/.test(notes) && !/Pick the equipment it belongs to/.test(notes), notes);
      const s2 = await saveUpgrade(fresh, "zz_probe_upg_unpicked", []);
      rec("[CONTROL] nothing picked: it still says to pick one", /Pick the equipment it belongs to and Nova will write that line for you\./.test((s2.notes || []).join(" ")), s2.notes);
    }

    console.log("\n4. the page: army.js openUpgradeEditor");
    {
      const answers = { [fresh]: await list(fresh), [withOwn]: await list(withOwn) };
      const code = lift("openUpgradeEditor");
      for (const [label, mod, want] of [
        ["a fresh add-on", fresh, []],
        ["the add-on with its own file", withOwn, ["zz_addon_tank", "zz_addon_tank_1"]],
      ]) {
        const S = {};
        let rendered = 0;
        const doFetch = (url) => Promise.resolve({ json: async () => answers[decodeURIComponent(String(url).split("modPath=")[1] || "")] });
        const run = new Function("$", "S", "fetch", "modPath", "renderUpgradeEditor", "renderUpgradeAttachList", `${code}\nreturn openUpgradeEditor;`)(
          (id) => (id === "dsgPicker" || id === "upgAttachBox" ? {} : null), S, doFetch, () => mod, () => {}, () => { rendered++; });
        run();
        await new Promise((r) => setTimeout(r, 30));
        const got = (S.upgAttachable || []).map((e) => e.id).sort();
        rec(`${label}: offers ${want.length ? want.join(", ") : "nothing"}`, rendered > 0 && JSON.stringify(got) === JSON.stringify(want), got);
      }
      const box = { innerHTML: "" };
      const render = new Function("$", "S", "esc", `${lift("renderUpgradeAttachList")}\nreturn renderUpgradeAttachList;`)(
        (id) => (id === "upgAttachBox" ? box : null), { upgAttachable: [], upgDraft: { attachTo: [] } }, (s) => String(s));
      render();
      rec("…and with nothing to offer, it says a mod file replaces the base game’s or base mod’s file", /base game’s or base mod’s file of the same name wholesale/.test(box.innerHTML), box.innerHTML);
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
