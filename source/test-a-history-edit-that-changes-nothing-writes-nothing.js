// ⛔ #a-history-edit-that-changes-nothing-writes-nothing — 💾 SAVE STOCKPILE WITH NOTHING CHANGED WRITES NOTHING AND COPIES NOTHING.
//
// The starting-stockpile, equipment-variant and naval/air writers edit a country's history through writeCountryHistoryEdit. It
// judged the edit before copying anything in (#a-history-one-brace-short-refuses-every-military-write), but never asked whether
// the edit changed anything. Measured on release-1.0.8 (d4c2b393, a follow-up of the final bug pass), saving Norway's starting
// stockpile again with nothing changed:
//   · in the mod that owns 'NOR - Norway.txt': rewrote it with the same bytes, a new mtime and a backup;
//   · in an add-on over a base mod Nova built, whose history already holds that stockpile: copied the base mod's whole
//     'NOR - Norway.txt' into the add-on, where it hides every later change of the base mod's by filename;
// and the page said "✓ Saved 1 entry → NOR - Norway.txt" either way.
// Held here, sending what army.js stockpileSave sends ({ modPath, tag, entries }, the entries GET /api/army/stockpile loaded):
//   1. the owning mod: {ok, unchanged}, the file byte for byte with its mtime, no backup;
//   2. the add-on: {ok, unchanged}, no history/ in the add-on, no backup;
//   3. CONTROLS: a real change writes, in the add-on by copying the history in first; and a country with no history anywhere
//      still gets its "TAG - Custom.txt";
//   4. the page says "Nothing changed — nothing was written." for `unchanged`, "✓ Saved 1 entry → <file>" for a write.
// Back-out controls: without the no-change return 1 and 2 fail; the page's old line fails 4.
// No fixed port (listen(0)); every file is in this test's own mkdtemp folder, the base game a fixture of its own.
"use strict";
require("./testlib-own-app-data.js");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const T = fs.mkdtempSync(path.join(os.tmpdir(), "nova-hist-nochange-"));
for (const [k, sub] of [["NOVA_HOME_DIR", "home"], ["HOI4_USER_DIR", "hoi4-user"], ["NOVA_DOCUMENTS_DIR", "Documents"],
  ["HOI4_MODS_ROOT", "mods"], ["HOI4_WORKSHOP_ROOT", "workshop"]]) {
  process.env[k] = path.join(T, sub);
  fs.mkdirSync(process.env[k], { recursive: true });
}
const write = (p, text) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p; };
const toPosix = (p) => p.split(path.sep).join("/");
const GAME = path.join(T, "game");
write(path.join(GAME, "hoi4.exe"), "");
write(path.join(GAME, "history", "countries", "NOR - Norway.txt"),
  "\uFEFFcapital = 110\r\noob = \"NOR_1936\"\r\nset_research_slots = 3\r\n\r\n# 1939\r\n1939.1.1 = {\r\n\toob = \"NOR_1939\"\r\n}\r\n");
write(path.join(GAME, "common", "units", "equipment", "zz_infantry.txt"), [
  "equipments = {", "\tinfantry_equipment = {", "\t\tyear = 1918", "\t\tis_archetype = yes", "\t\ttype = infantry",
  "\t\tgroup_by = archetype", "\t\tinterface_category = interface_category_land", "\t\tbuild_cost_ic = 0.5", "\t}",
  "\tinfantry_equipment_1 = {", "\t\tyear = 1918", "\t\tarchetype = infantry_equipment", "\t}", "}", "",
].join("\n"));
process.env.HOI4_ROOT = GAME;
process.env.NOVA_TEST_GAME_DETECTION = "off";
const { BACKUP_DIR } = require("./safe-write.js");
const { maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");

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
const backups = () => { try { return fs.readdirSync(BACKUP_DIR).length; } catch (_) { return 0; } };
const tree = (dir) => {
  const out = [];
  const walk = (d) => {
    let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
    for (const e of es) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { out.push(toPosix(path.relative(dir, p)) + "/"); walk(p); }
      else { const st = fs.statSync(p); out.push(`${toPosix(path.relative(dir, p))} ${crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex")} ${st.mtimeMs}`); }
    }
  };
  walk(dir);
  return out.sort();
};
const mkMod = (folder, name, deps) => {
  const dir = path.join(process.env.HOI4_MODS_ROOT, folder);
  const dep = deps ? `dependencies={\n${deps.map((d) => `\t"${d}"`).join("\n")}\n}\n` : "";
  write(path.join(dir, "descriptor.mod"), `version="1.0"\nname="${name}"\n${dep}supported_version="1.20.*"\n`);
  write(path.join(process.env.HOI4_MODS_ROOT, `${folder}.mod`), `version="1.0"\nname="${name}"\npath="${toPosix(dir)}"\n${dep}supported_version="1.20.*"\n`);
  return dir;
};

const { createApp } = require("./server.js");

(async () => {
  let srv = null;
  try {
    srv = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.once("error", rej); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    // ⭐ SEND WHAT THE CLIENT SENDS — army.js stockpileSave posts { modPath, tag, entries }, entries = what loadStockpile loaded.
    const load = (mod, tag) => fetch(`${base}/api/army/stockpile?modPath=${encodeURIComponent(mod)}&tag=${tag}`).then((r) => r.json());
    const save = (mod, tag, entries) => fetch(`${base}/api/army/stockpile`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ modPath: mod, tag, entries }),
    }).then((r) => r.json());
    const ONE = { type: "infantry_equipment_1", amount: 1234 };

    const OWN = mkMod("zz_own", "ZZ Own");
    const BASE = mkMod("zz_built_base", "ZZ Built Base");
    const ADDON = mkMod("zz_addon", "ZZ Addon", ["ZZ Built Base"]);
    const hist = (root) => path.join(root, "history", "countries", "NOR - Norway.txt");

    console.log("\n[CONTROL] a first save writes: Norway's history is copied in, with the stockpile");
    {
      const r = await save(OWN, "NOR", [ONE]);
      rec("the owning mod: ok, not unchanged, the history written with the entry", r.ok === true && !r.unchanged && fs.existsSync(hist(OWN))
        && /add_equipment_to_stockpile/.test(fs.readFileSync(hist(OWN), "utf8")), r);
      const r2 = await save(BASE, "NOR", [ONE]);
      rec("the base mod too (Nova built it)", r2.ok === true && fs.existsSync(hist(BASE)), r2);
    }

    console.log("\n1. ⭐⭐ the owning mod saves the same stockpile again");
    {
      await new Promise((r) => setTimeout(r, 30)); // an mtime that moves is then visible
      const loaded = await load(OWN, "NOR");
      rec("[CONTROL] the page loads the one entry", loaded.ok === true && (loaded.entries || []).length === 1, loaded);
      const before = tree(OWN), bk = backups();
      const r = await save(OWN, "NOR", loaded.entries);
      rec("answers ok, unchanged", r.ok === true && r.unchanged === true, r);
      rec("…⭐⭐ 'NOR - Norway.txt' byte for byte, mtime too, and no backup", JSON.stringify(tree(OWN)) === JSON.stringify(before) && backups() === bk,
        { before, after: tree(OWN), backups: [bk, backups()] });
    }

    console.log("\n2. ⭐⭐⭐ the add-on saves the stockpile it inherits, unchanged");
    {
      const loaded = await load(ADDON, "NOR");
      rec("[CONTROL] the add-on's page shows the base mod's entry", loaded.ok === true && (loaded.entries || []).length === 1, loaded);
      const before = tree(ADDON), bk = backups();
      const r = await save(ADDON, "NOR", loaded.entries);
      rec("answers ok, unchanged", r.ok === true && r.unchanged === true, r);
      rec("…⭐⭐⭐ no copy of the base mod's history in the add-on, no backup", JSON.stringify(tree(ADDON)) === JSON.stringify(before) && !fs.existsSync(path.join(ADDON, "history")) && backups() === bk,
        { after: tree(ADDON), backups: [bk, backups()] });
    }

    console.log("\n3. CONTROLS: a real change still writes");
    {
      const loaded = await load(ADDON, "NOR");
      const r = await save(ADDON, "NOR", (loaded.entries || []).concat([{ type: "infantry_equipment_1", amount: 99 }]));
      const t = fs.existsSync(hist(ADDON)) ? fs.readFileSync(hist(ADDON), "utf8") : "";
      rec("the add-on adds an entry: ok, not unchanged, the base mod's history copied in with both entries",
        r.ok === true && !r.unchanged && (t.match(/add_equipment_to_stockpile/g) || []).length === 2 && /oob = "NOR_1939"/.test(t), { r, t: t.slice(0, 300) });
      const NEW = mkMod("zz_new_country", "ZZ New Country");
      const r2 = await save(NEW, "ZZN", [ONE]);
      rec("a country with no history anywhere still gets its 'ZZN - Custom.txt'", r2.ok === true && !r2.unchanged
        && fs.existsSync(path.join(NEW, "history", "countries", "ZZN - Custom.txt")), r2);
    }

    console.log("\n4. the page: army.js stockpileSave says what happened");
    {
      const src = fs.readFileSync(path.join(__dirname, "public", "army.js"), "utf8");
      const bare = maskJsLiterals(src);
      const hits = [...bare.matchAll(/(?:\basync\s+)?\bfunction\s+stockpileSave\s*\(/g)];
      rec("stockpileSave is defined once in public/army.js", hits.length === 1, hits.length);
      const body = hits.length === 1 ? jsBodyAt(bare, hits[0].index) : null;
      if (body) {
        const code = src.slice(hits[0].index, body[1] + 1);
        const els = {};
        let answer = {};
        const sent = [];
        const S = { country: "NOR", stockpile: [ONE], _spSavedCount: 1 };
        const run = new Function("$", "S", "stockpileRowFilled", "stockpileAdd", "confirm", "fetch", "modPath", "showSaveWarnings", "loadStockpile",
          `${code}\nreturn stockpileSave;`)((id) => els[id] || null, S, () => false, () => "", () => true,
          (url, opts) => { sent.push({ url: String(url), body: JSON.parse(opts.body) }); return Promise.resolve({ json: async () => answer }); },
          () => "C:/mods/probe", () => {}, async () => {});
        for (const [label, a, want] of [
          ["{ok, unchanged}", { ok: true, tag: "NOR", count: 1, file: "NOR - Norway.txt", unchanged: true }, /^Nothing changed — nothing was written\.$/],
          ["{ok} [CONTROL]", { ok: true, tag: "NOR", count: 1, file: "NOR - Norway.txt" }, /^✓ Saved 1 entry → NOR - Norway\.txt$/],
        ]) {
          Object.assign(els, { spStatus: { style: { color: "" }, textContent: "" }, spSaveBtn: { disabled: false } });
          answer = a;
          await run();
          rec(`army.js: a stockpile save answered ${label} says so`, want.test(els.spStatus.textContent), els.spStatus.textContent);
        }
        const last = sent.pop();
        rec("…having sent { modPath, tag, entries }", !!last && last.url === "/api/army/stockpile" && JSON.stringify(last.body) === JSON.stringify({ modPath: "C:/mods/probe", tag: "NOR", entries: [ONE] }), last && last.body);
      }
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
