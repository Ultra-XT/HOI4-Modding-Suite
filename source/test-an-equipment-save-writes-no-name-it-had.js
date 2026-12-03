// ⛔ #an-equipment-save-writes-no-name-it-had — 💾 SAVE ON AN EQUIPMENT WRITES ITS NAME ONLY WHEN THE NAME BOX WAS CHANGED.
//
// Military → Equipment's 💾 Save posts /api/equipment/save with the Display name box every time, and the route wrote that name every
// time. Measured on release-1.0.8 (d4c2b393, CM4 of the final bug pass), a Save that changed nothing:
//   · in an add-on of Millennium Dawn, on infantry_weapons_2: made localisation/english/custom_equipment_l_english.yml restating
//     MD's own name, `infantry_weapons_2:0 "Small Arms 1975"` — a second definition of a key the base mod owns, which stops
//     following MD from then on — plus an empty common/units/equipment the equipment writer made before finding nothing to write;
//   · the same in an add-on of Rise of Nations, on infantry_equipment_2 "Infantry Equipment II";
//   · and for a name the mod defines itself, the mod's own .yml was rewritten with a backup, a `$key$` name replaced by the text it
//     stands for.
// The other makers already ask first (#a-plain-save-writes-no-localisation); this one never did.
//
// Held here, sending what army.js saveEquip sends (its EQ_STATS boxes, its six-resource grid, its statsAll grid, authoredStats,
// and the name box filled with the list's name):
//   1. no box changed, in an add-on with no folders yet: {ok, unchanged}, the add-on as it was (no localisation/, no common/), no
//      backup — for a name the base mod gives, and for one it gives as `$other_key$`;
//   2. no box changed in a mod that names its equipment itself: its .yml byte for byte (an escaped quote, a `:1`, a TAB, a comment,
//      a `$key$` name), no backup;
//   3. CONTROLS — a rename writes: into the add-on as a new line, into the mod's own line in place; a name nothing defines (the box
//      starts empty, so the modder typed it) is written; a stat edit writes the equipment and no name;
//   4. the page says "Nothing changed — nothing was written." for `unchanged`, "✓ Saved → <file>" for a write.
//   5. ⛔ #a-save-names-the-files-it-wrote — the answer says which files the save wrote (`writtenTo`, the equipment file or null;
//      `nameWrittenTo`, the localisation file the name went into), and the page names those: a rename in an add-on writes only the
//      name and said "✓ Saved → zz_gear.txt", a file the add-on does not have. Run on the server's own answer to that rename too.
// Back-out controls: writing the name unconditionally fails 1 and 2; making the equipment folder before the no-change return fails
// 1; without `unchanged` in the reply 1 and 2 fail; the page's old line fails 4; the answer without `writtenTo`/`nameWrittenTo`
// fails 5, and so does the page's line naming `file` whatever was written.
// No fixed port (listen(0)); every file is in this test's own mkdtemp folder, the base game a fixture of its own.
"use strict";
require("./testlib-own-app-data.js");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const T = fs.mkdtempSync(path.join(os.tmpdir(), "nova-eq-name-nochange-"));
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
const toPosix = (p) => p.split(path.sep).join("/");
const tree = (dir) => {
  const out = [];
  const walk = (d) => {
    let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
    for (const e of es) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { out.push(toPosix(path.relative(dir, p)) + "/"); walk(p); }
      else out.push(toPosix(path.relative(dir, p)) + " " + crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex"));
    }
  };
  walk(dir);
  return out.sort();
};

// The page's own lists, read out of public/army.js rather than typed here.
const ARMY = fs.readFileSync(path.join(__dirname, "public", "army.js"), "utf8");
const listOf = (name) => {
  const m = new RegExp(`const ${name} = \\[([\\s\\S]*?)\\];`).exec(ARMY);
  if (!m) throw new Error(`public/army.js: no ${name}`);
  return m[1];
};
const EQ_STATS = [...listOf("EQ_STATS").matchAll(/key:\s*"(\w+)"/g)].map((m) => m[1]);
const EQ_RESOURCES = [...listOf("EQ_RESOURCES").matchAll(/"(\w+)"/g)].map((m) => m[1]);
const MANAGED = (() => {
  const m = /const managedSnake = new Set\(\[([^\]]*)\]\)/.exec(ARMY);
  if (!m) throw new Error("public/army.js: no managedSnake");
  return new Set([...m[1].matchAll(/"(\w+)"/g)].map((x) => x[1]));
})();
const numOrEmpty = (v) => (v === undefined || v === null ? "" : String(v));

// ── the base mod: an archetype named by the base mod, a variant named `$zz_rifle$`.
const BASE = path.join(process.env.HOI4_MODS_ROOT, "zz_gear_base");
write(path.join(BASE, "descriptor.mod"), 'version="1.0"\nname="ZZ Gear Base"\nsupported_version="1.20.*"\n');
write(path.join(process.env.HOI4_MODS_ROOT, "zz_gear_base.mod"), `version="1.0"\nname="ZZ Gear Base"\npath="${toPosix(BASE)}"\nsupported_version="1.20.*"\n`);
const EQ = (root, f) => path.join(root, "common", "units", "equipment", f);
write(EQ(BASE, "zz_gear.txt"), [
  "equipments = {",
  "\tzz_rifle = {",
  "\t\tyear = 1936",
  "\t\tis_archetype = yes",
  "\t\ttype = infantry",
  "\t\tgroup_by = archetype",
  "\t\tinterface_category = interface_category_land",
  "\t\tbuild_cost_ic = 0.5",
  "\t\treliability = 0.8",
  "\t\tsoft_attack = 3",
  "\t\tresources = {",
  "\t\t\tsteel = 2",
  "\t\t}",
  "\t}",
  "\tzz_rifle_2 = {",
  "\t\tyear = 1939",
  "\t\tarchetype = zz_rifle",
  "\t\tbuild_cost_ic = 0.6",
  "\t\tsoft_attack = 4",
  "\t}",
  "}",
  "",
].join("\r\n"));
write(path.join(BASE, "localisation", "english", "zz_gear_l_english.yml"),
  "\uFEFFl_english:\r\n zz_rifle:0 \"Base Rifle\"\r\n zz_rifle_2:0 \"$zz_rifle$\"\r\n");

// ── a mod that names its own equipment: an escaped quote, a `:1`, a TAB and a comment; a `$key$` name; one with no name at all.
const OWN = path.join(process.env.HOI4_MODS_ROOT, "zz_own");
write(path.join(OWN, "descriptor.mod"), 'version="1.0"\nname="ZZ Own"\nsupported_version="1.20.*"\n');
write(EQ(OWN, "zz_own_gear.txt"), [
  "equipments = {",
  "\tzz_own_gun = {",
  "\t\tyear = 1936",
  "\t\tis_archetype = yes",
  "\t\ttype = infantry",
  "\t\tgroup_by = archetype",
  "\t\tinterface_category = interface_category_land",
  "\t\tbuild_cost_ic = 1",
  "\t\tsoft_attack = 5",
  "\t}",
  "\tzz_own_gun_2 = {",
  "\t\tyear = 1940",
  "\t\tarchetype = zz_own_gun",
  "\t\tbuild_cost_ic = 1.2",
  "\t}",
  "\tzz_nameless = {",
  "\t\tyear = 1936",
  "\t\tis_archetype = yes",
  "\t\ttype = infantry",
  "\t\tgroup_by = archetype",
  "\t\tinterface_category = interface_category_land",
  "\t\tbuild_cost_ic = 1",
  "\t}",
  "}",
  "",
].join("\n"));
const OWN_YML = path.join(OWN, "localisation", "english", "zz_own_l_english.yml");
const OWN_YML_TEXT = "\uFEFFl_english:\r\n\tzz_own_gun:1 \"The \\\"Own\\\" Gun\" # named by hand\r\n zz_own_gun_2:0 \"$zz_own_gun$\"\r\n";
write(OWN_YML, OWN_YML_TEXT);

let n = 0;
function makeAddon() {
  const dir = path.join(process.env.HOI4_MODS_ROOT, `case${++n}`);
  write(path.join(dir, "descriptor.mod"), `version="1.0"\nname="Case ${n}"\ndependencies={\n\t"ZZ Gear Base"\n}\nsupported_version="1.20.*"\n`);
  return dir;
}

const { createApp } = require("./server.js");

(async () => {
  let srv = null;
  let renameReply = null;   // the server's answer to the add-on rename (3), for the page's line (5)
  try {
    srv = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.once("error", rej); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const list = (mod) => fetch(`${base}/api/equipment/list?modPath=${encodeURIComponent(mod)}`).then((r) => r.json());
    // ⭐ SEND WHAT THE CLIENT SENDS — army.js saveEquip: the name box (the list's name), Year, the EQ_STATS boxes, the six-resource
    // grid (only values above 0), the statsAll grid without the stats the main grid owns (managedSnake), and authoredStats: what
    // the file declared, or a box that no longer holds what was loaded. `typed` stands in for the modder typing into a box.
    const save = async (mod, id, typed) => {
      const l = await list(mod);
      const eq = (l.equipment || []).find((e) => e.id === id);
      if (!eq) return { row: null, body: null, status: 0, reply: { error: `${id} not in the list` } };
      const body = { modPath: mod, id, name: String(eq.name || "").trim(), year: numOrEmpty(eq.year) };
      for (const k of EQ_STATS) body[k] = numOrEmpty(eq[k]);
      const res = {};
      for (const r of EQ_RESOURCES) { const v = parseInt((eq.resources || {})[r], 10); if (Number.isFinite(v) && v > 0) res[r] = v; }
      body.resources = res;
      const sa = {};
      for (const [k, v] of Object.entries(eq.statsAll || {})) { if (MANAGED.has(k)) continue; const x = Number(v); if (Number.isFinite(x)) sa[k] = x; }
      if (Object.keys(sa).length) body.statsAll = sa;
      Object.assign(body, typed || {});
      const was = (eq.authoredStats && typeof eq.authoredStats === "object") ? eq.authoredStats : {};
      const differs = (sentVal, loadedVal) => {
        const v = String(sentVal === undefined || sentVal === null ? "" : sentVal).trim();
        if (v === "") return false;
        const x = Number(v);
        return Number.isFinite(x) && loadedVal !== undefined && loadedVal !== null && loadedVal !== ""
          ? x !== Number(loadedVal) : v !== String(loadedVal === undefined || loadedVal === null ? "" : loadedVal);
      };
      body.authoredStats = { year: !!was.year || differs(body.year, eq.year), build_cost_ic: !!was.build_cost_ic || differs(body.buildCostIc, eq.buildCostIc) };
      const r = await fetch(`${base}/api/equipment/save`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      return { row: eq, body, status: r.status, reply: await r.json().catch(() => null) };
    };

    console.log("\n[CONTROL] the fixture: what the list shows");
    {
      const a = makeAddon();
      const l = await list(a);
      const row = (id) => (l.equipment || []).find((e) => e.id === id) || {};
      rec("the add-on edits the base mod's zz_rifle (isMod), shown as \"Base Rifle\"", row("zz_rifle").isMod === true && row("zz_rifle").name === "Base Rifle", row("zz_rifle"));
      rec("…and zz_rifle_2, named `$zz_rifle$`, shown as \"Base Rifle\" too", row("zz_rifle_2").isMod === true && row("zz_rifle_2").name === "Base Rifle", row("zz_rifle_2").name);
      const o = await list(OWN);
      const orow = (id) => (o.equipment || []).find((e) => e.id === id) || {};
      rec("the own mod's zz_own_gun is shown as `The \"Own\" Gun`, zz_own_gun_2 likewise, zz_nameless with no name",
        orow("zz_own_gun").name === 'The "Own" Gun' && orow("zz_own_gun_2").name === 'The "Own" Gun' && orow("zz_nameless").name == null,
        [orow("zz_own_gun").name, orow("zz_own_gun_2").name, orow("zz_nameless").name]);
    }

    console.log("\n1. ⭐⭐⭐ no box changed, in an add-on with no folders yet: unchanged, and the add-on as it was");
    for (const id of ["zz_rifle", "zz_rifle_2"]) {
      const a = makeAddon();
      const before = tree(a), bk = backups();
      const s = await save(a, id);
      rec(`${id}: answers ok, unchanged`, s.status === 200 && s.reply && s.reply.ok === true && s.reply.unchanged === true, s.reply);
      rec("…5. naming no file it wrote: writtenTo null, no nameWrittenTo", !!s.reply && s.reply.writtenTo === null && !("nameWrittenTo" in s.reply), s.reply);
      rec("…⭐⭐⭐ no localisation file restating the base mod's name, no empty folder, no backup",
        JSON.stringify(tree(a)) === JSON.stringify(before) && backups() === bk, { after: tree(a), backups: [bk, backups()] });
    }

    console.log("\n2. ⭐⭐ no box changed in a mod that names its equipment itself: its .yml byte for byte");
    for (const id of ["zz_own_gun", "zz_own_gun_2"]) {
      const before = tree(OWN), bk = backups();
      const s = await save(OWN, id);
      rec(`${id}: answers ok, unchanged`, s.reply && s.reply.ok === true && s.reply.unchanged === true, s.reply);
      rec("…the mod's files as they were — the escaped quote, the `:1`, the TAB, the comment, the `$key$` — and no backup",
        JSON.stringify(tree(OWN)) === JSON.stringify(before) && backups() === bk && fs.readFileSync(OWN_YML, "utf8") === OWN_YML_TEXT,
        { yml: JSON.stringify(fs.readFileSync(OWN_YML, "utf8")), backups: [bk, backups()] });
    }

    console.log("\n3. CONTROLS: what the modder did change is written");
    {
      const a = makeAddon();
      const s = await save(a, "zz_rifle", { name: "Renamed Rifle" });
      const yml = path.join(a, "localisation", "english", "custom_equipment_l_english.yml");
      const t = fs.existsSync(yml) ? fs.readFileSync(yml, "utf8") : "";
      rec("a rename in the add-on: ok, not unchanged, the new name written into the add-on",
        s.reply && s.reply.ok === true && !s.reply.unchanged && /^\s*zz_rifle:0 "Renamed Rifle"\s*$/m.test(t), { reply: s.reply, yml: t });
      rec("⭐⭐ 5. …and the answer names what it wrote: the add-on's localisation file, and no equipment file",
        !!s.reply && s.reply.writtenTo === null && s.reply.nameWrittenTo === "custom_equipment_l_english.yml", s.reply);
      renameReply = s.reply;
      const l = await list(a);
      rec("…and the list now shows it", ((l.equipment || []).find((e) => e.id === "zz_rifle") || {}).name === "Renamed Rifle");
      rec("…the equipment itself was not rewritten: no equipment file in the add-on", !fs.existsSync(path.join(a, "common")), tree(a));
    }
    {
      const s = await save(OWN, "zz_own_gun", { name: 'New "Own" Gun' });
      const t = fs.readFileSync(OWN_YML, "utf8");
      rec("a rename in the own mod: its own line, edited in place (TAB, `:1` and comment kept), the rest byte for byte",
        s.reply && s.reply.ok === true && !s.reply.unchanged
          && t === OWN_YML_TEXT.replace('"The \\"Own\\" Gun"', () => '"New \\"Own\\" Gun"'), { reply: s.reply, yml: JSON.stringify(t) });
      rec("⭐ 5. …and the answer names the mod's own file it went into", !!s.reply && s.reply.writtenTo === null && s.reply.nameWrittenTo === "zz_own_l_english.yml", s.reply);
      fs.writeFileSync(OWN_YML, OWN_YML_TEXT);
    }
    {
      const s = await save(OWN, "zz_nameless", { name: "Typed Name" });
      const yml = path.join(OWN, "localisation", "english", "custom_equipment_l_english.yml");
      const t = fs.existsSync(yml) ? fs.readFileSync(yml, "utf8") : "";
      rec("a name nothing defined (the box starts empty, so the modder typed it): written",
        s.reply && s.reply.ok === true && !s.reply.unchanged && /^\s*zz_nameless:0 "Typed Name"\s*$/m.test(t), { reply: s.reply, yml: t });
    }
    {
      const a = makeAddon();
      const s = await save(a, "zz_rifle", { softAttack: "7" });
      const eqf = EQ(a, "zz_gear.txt");
      const t = fs.existsSync(eqf) ? fs.readFileSync(eqf, "utf8") : "";
      rec("a stat edit in the add-on: ok, not unchanged, the base mod's file copied in with the new value, all CRLF",
        s.reply && s.reply.ok === true && !s.reply.unchanged && /\bsoft_attack = 7\r\n/.test(t) && !/[^\r]\n/.test(t), { reply: s.reply, t: JSON.stringify(t.slice(0, 200)) });
      rec("…and no name written for it", !fs.existsSync(path.join(a, "localisation")), tree(a));
      rec("5. …and the answer names the equipment file and no name file", !!s.reply && s.reply.writtenTo === "zz_gear.txt" && !("nameWrittenTo" in s.reply), s.reply);
    }

    console.log("\n4. the page: army.js saveEquip says what happened");
    {
      const bare = maskJsLiterals(ARMY);
      const hits = [...bare.matchAll(/(?:\basync\s+)?\bfunction\s+saveEquip\s*\(/g)];
      rec("saveEquip is defined once in public/army.js", hits.length === 1, hits.length);
      const body = hits.length === 1 ? jsBodyAt(bare, hits[0].index) : null;
      if (body) {
        const code = ARMY.slice(hits[0].index, body[1] + 1);
        const els = {};
        const $ = (id) => els[id] || null;
        let answer = {};
        const sent = [];
        const doFetch = (url, opts) => { sent.push({ url: String(url), body: JSON.parse(opts.body) }); return Promise.resolve({ json: async () => answer }); };
        const S = { equip: { all: [{ id: "zz_rifle", year: 1936, authoredStats: { year: true, build_cost_ic: true } }] } };
        const run = new Function("$", "modPath", "EQ_STATS", "EQ_RESOURCES", "document", "S", "fetch", "loadEquipment", "selectEquip",
          `${code}\nreturn saveEquip;`)($, () => "C:/mods/probe", EQ_STATS.map((key) => ({ key })), EQ_RESOURCES,
          { querySelectorAll: () => [] }, S, doFetch, async () => {}, () => {});
        for (const [label, a, want] of [
          ["{ok, unchanged}", { ok: true, id: "zz_rifle", file: "zz_gear.txt", requestedFile: "zz_gear.txt", unchanged: true }, /^Nothing changed — nothing was written\.$/],
          ["{ok, file} [CONTROL]", { ok: true, id: "zz_rifle", file: "zz_gear.txt", requestedFile: "zz_gear.txt" }, /^✓ Saved → zz_gear\.txt$/],
          // ⛔ #a-save-names-the-files-it-wrote — the files the answer says were written, and only those
          ["{ok, writtenTo: null, nameWrittenTo} — only the name written", { ok: true, id: "zz_rifle", file: "zz_gear.txt", requestedFile: "zz_gear.txt",
            writtenTo: null, nameWrittenTo: "custom_equipment_l_english.yml" }, /^✓ Name saved → custom_equipment_l_english\.yml$/],
          ["{ok, writtenTo, nameWrittenTo} — both written", { ok: true, id: "zz_rifle", file: "zz_gear.txt", requestedFile: "zz_gear.txt",
            writtenTo: "zz_gear.txt", nameWrittenTo: "zz_l_english.yml" }, /^✓ Saved → zz_gear\.txt · name → zz_l_english\.yml$/],
          ["{ok, writtenTo} — only the equipment written [CONTROL]", { ok: true, id: "zz_rifle", file: "zz_gear.txt", requestedFile: "zz_gear.txt",
            writtenTo: "zz_gear.txt" }, /^✓ Saved → zz_gear\.txt$/],
          ["⭐⭐ by the server's own answer to the add-on rename in 3", renameReply || { ok: false, error: "the rename in 3 gave no answer" },
            /^✓ Name saved → custom_equipment_l_english\.yml$/],
        ]) {
          Object.assign(els, {
            eqSaveStatus: { style: { color: "" }, textContent: "" }, eqSaveBtn: { textContent: "💾 Save", disabled: false },
            eqName: { value: "Base Rifle" }, eqYear: { value: "1936" },
          });
          answer = a;
          await run("zz_rifle");
          rec(`army.js: a Save answered ${label} says so`, want.test(els.eqSaveStatus.textContent), els.eqSaveStatus.textContent);
        }
        const last = sent.pop();
        rec("…having sent the name box as it was", !!last && last.url === "/api/equipment/save" && last.body.name === "Base Rifle" && last.body.id === "zz_rifle", last && last.body);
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
