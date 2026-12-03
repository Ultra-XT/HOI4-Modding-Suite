// ⛔ #save-roles-with-no-change-copies-the-base-file — 💾 SAVE ROLES THAT CHANGES NO ROLE WRITES NOTHING; ONE THAT DOES KEEPS THE FILE'S
// LINE ENDINGS, AND WORKS IN AN ADD-ON THAT HAS NO EQUIPMENT FOLDER YET.
//
// Military → Equipment shows a role editor for a base mod's aircraft in an add-on (a dependency's equipment counts as the mod's), and
// 💾 Save roles posts /api/equipment/archetype-missions with the boxes that are ticked. Measured on release-1.0.8 (d4c2b393, triage of
// the final bug pass, CM2 and CM6):
//   · with no box touched, the route compared nothing with the roles the aircraft already had: it copied the base mod's whole file
//     into the add-on and said "✓ Saved to the mod." Millennium Dawn's MD_plane_airframes.txt (140 KB, every airframe it defines)
//     was then frozen in the add-on at today's version, since a file of the same name under common/units/equipment replaces the
//     base mod's wholesale;
//   · the roles it wrote were built with "\n", so on a CRLF file (Old World Blues, The Road to 56, Rise of Nations) the copy mixed
//     the two line endings — 683 CRLF and 11 LF in OWB's air_blimp_eq.txt. safeModWrite keeps a file's own ending only when the
//     file is already on disk, and a file seeded from the base mod is not; writeEquipmentToFile does this next door
//     (#equipment-save-mixes-line-endings) and this route never adopted it;
//   · in an add-on with no common/units/equipment folder yet, every Save roles failed with a raw
//     "ENOENT: no such file or directory, open '…\MD_plane_airframes.txt.tmp-…'": the route never made the folder.
//
// Held here, on a base mod of the test's own (one LF airframe file, one CRLF), sending what army.js handleRoleSave sends — the ticked
// boxes, in the page's box order (S.equip.airMissions), ticked where effectiveMissions(archetype) has the role:
//   1. no box changed, in an add-on that has an equipment folder: {ok, unchanged}, nothing written, no backup — for a single-value
//      `allow_mission_type = training` and for a block listing its roles in another order than the boxes;
//   2. a real change copies the base mod's file in with the new roles, the rest of the file byte for byte, in the file's own line
//      endings: CRLF stays all CRLF, LF all LF;
//   3. in an add-on with no equipment folder: no change writes nothing and makes no folder; a real change writes (the folder is made
//      then); a save the brace check refuses still makes no folder;
//   4. the page says "Nothing changed — nothing was written." for `unchanged`, "✓ Saved to the mod." for a write.
// Back-out controls: without the no-change answer 1 and the no-change half of 3 fail (the copy appears); without the line-ending
// fix 2 fails (lone LF in a CRLF file); without the folder 3's real change fails (ENOENT); with the page's old line 4 fails.
// No fixed port (listen(0)); every file is in this test's own mkdtemp folder, the base game a fixture of its own.
"use strict";
require("./testlib-own-app-data.js");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const T = fs.mkdtempSync(path.join(os.tmpdir(), "nova-roles-nochange-"));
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
const sha = (p) => { try { return crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex"); } catch (_) { return null; } };
const backups = () => { try { return fs.readdirSync(BACKUP_DIR).length; } catch (_) { return 0; } };
const toPosix = (p) => p.split(path.sep).join("/");
const eolOf = (text) => { let crlf = 0, lf = 0; for (let i = 0; i < text.length; i++) if (text[i] === "\n") { if (text[i - 1] === "\r") crlf++; else lf++; } return { crlf, lf }; };
const tree = (dir) => {
  const out = [];
  const walk = (d) => { let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; } for (const e of es) { const p = path.join(d, e.name); out.push(toPosix(path.relative(dir, p)) + (e.isDirectory() ? "/" : "")); if (e.isDirectory()) walk(p); } };
  walk(dir);
  return out.sort();
};

// ── a base mod with two airframe files: one LF, a single-value role and a second airframe beside it; one CRLF, its roles in a block
// in another order than the page's boxes. And a third whose file a closing brace too many follows, which the brace check refuses.
const BASE = path.join(process.env.HOI4_MODS_ROOT, "zz_air_base");
write(path.join(BASE, "descriptor.mod"), 'version="1.0"\nname="ZZ Air Base"\nsupported_version="1.20.*"\n');
write(path.join(process.env.HOI4_MODS_ROOT, "zz_air_base.mod"), `version="1.0"\nname="ZZ Air Base"\npath="${toPosix(BASE)}"\nsupported_version="1.20.*"\n`);
const LF_FILE = "zz_lf_planes.txt", CRLF_FILE = "zz_crlf_planes.txt", BROKEN_FILE = "zz_broken_planes.txt";
const LF_TEXT = [
  "equipments = {",
  "\tzz_lf_airframe = {",
  "\t\tyear = 1936",
  "\t\tis_archetype = yes",
  "\t\ttype = fighter",
  "\t\tinterface_category = interface_category_air",
  "\t\tallow_mission_type = training",
  "\t\tair_range = 1000",
  "\t}",
  "\tzz_lf_other = {",
  "\t\tyear = 1936",
  "\t\tis_archetype = yes",
  "\t\ttype = cas",
  "\t\tinterface_category = interface_category_air",
  "\t\tallow_mission_type = { cas }",
  "\t}",
  "}",
  "",
].join("\n");
const CRLF_TEXT = [
  "equipments = {",
  "\tzz_crlf_airframe = {",
  "\t\tyear = 1940",
  "\t\tis_archetype = yes",
  "\t\ttype = fighter",
  "\t\tinterface_category = interface_category_air",
  "",
  "\t\tallow_mission_type = {",
  "\t\t\ttraining",
  "\t\t\tair_superiority",
  "\t\t\tcas",
  "\t\t}",
  "\t\tair_range = 900",
  "\t}",
  "}",
  "",
].join("\r\n");
const BROKEN_TEXT = "equipments = {\n\tzz_broken_airframe = {\n\t\tyear = 1936\n\t\tis_archetype = yes\n\t\ttype = fighter\n\t\tinterface_category = interface_category_air\n\t\tallow_mission_type = { cas }\n\t}\n}\n}\n";
const EQ = (root, f) => path.join(root, "common", "units", "equipment", f);
write(EQ(BASE, LF_FILE), LF_TEXT);
write(EQ(BASE, CRLF_FILE), CRLF_TEXT);
write(EQ(BASE, BROKEN_FILE), BROKEN_TEXT);
const BASE_SHAS = [LF_FILE, CRLF_FILE, BROKEN_FILE].map((f) => sha(EQ(BASE, f))).join();

let n = 0;
/** An add-on of the base mod: with `withFolder`, the empty common/units/equipment an earlier equipment save leaves. */
function makeAddon(withFolder) {
  const dir = path.join(process.env.HOI4_MODS_ROOT, `case${++n}`);
  write(path.join(dir, "descriptor.mod"), `version="1.0"\nname="Case ${n}"\ndependencies={\n\t"ZZ Air Base"\n}\nsupported_version="1.20.*"\n`);
  if (withFolder) fs.mkdirSync(path.join(dir, "common", "units", "equipment"), { recursive: true });
  return dir;
}

const { createApp } = require("./server.js");

// army.js handleRoleSave as it ships, on a stub DOM: a click on a role editor's 💾 Save roles.
function lift(file, name) {
  const src = fs.readFileSync(path.join(__dirname, "public", file), "utf8");
  const bare = maskJsLiterals(src);
  const hits = [...bare.matchAll(new RegExp(`(?:\\basync\\s+)?\\bfunction\\s+${name}\\s*\\(`, "g"))];
  if (hits.length !== 1) throw new Error(`${file}: ${hits.length} definitions of ${name}()`);
  const body = jsBodyAt(bare, hits[0].index);
  if (!body) throw new Error(`${file}: no body for ${name}()`);
  return src.slice(hits[0].index, body[1] + 1);
}

(async () => {
  let srv = null;
  try {
    srv = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.once("error", rej); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const list = (mod) => fetch(`${base}/api/equipment/list?modPath=${encodeURIComponent(mod)}`).then((r) => r.json());
    // ⭐ SEND WHAT THE CLIENT SENDS — army.js roleBlock ticks a box when effectiveMissions(target) has the role, in
    // S.equip.airMissions order (the list's airMissions), and handleRoleSave posts { modPath, id, missions: <ticked> }.
    const ticked = async (mod, id) => {
      const l = await list(mod);
      const row = (l.equipment || []).find((e) => e.id === id) || {};
      let eff = (row.missions || []).length ? row.missions : [];
      if (!eff.length && row.archetype) { const a = (l.equipment || []).find((e) => e.id === row.archetype); eff = (a && a.missions) || []; }
      return { boxes: (l.airMissions || []).filter((b) => eff.includes(b)), row };
    };
    const save = (mod, id, missions) => fetch(base + "/api/equipment/archetype-missions", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ modPath: mod, id, missions }),
    }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));

    console.log("\n[CONTROL] the fixture: the add-on sees the base mod's airframes as its own, with their roles");
    {
      const a = makeAddon(true);
      const lf = await ticked(a, "zz_lf_airframe"), crlf = await ticked(a, "zz_crlf_airframe");
      rec("zz_lf_airframe is editable here (isMod) and flies training", lf.row.isMod === true && lf.boxes.join() === "training", lf);
      rec("zz_crlf_airframe flies training, air_superiority and cas — ticked in the page's own box order",
        crlf.row.isMod === true && crlf.boxes.join() === "air_superiority,cas,training", crlf);
    }

    console.log("\n1. ⭐⭐⭐ no box changed, in an add-on with an equipment folder: ok + unchanged, and nothing written");
    for (const id of ["zz_lf_airframe", "zz_crlf_airframe"]) {
      const a = makeAddon(true);
      const before = tree(a), bk = backups();
      const { boxes } = await ticked(a, id);
      const r = await save(a, id, boxes);
      rec(`${id}: answers ok, unchanged`, r.status === 200 && r.body && r.body.ok === true && r.body.unchanged === true, r);
      rec("…⭐⭐⭐ and the add-on is as it was: no copy of the base mod's file, no backup", JSON.stringify(tree(a)) === JSON.stringify(before) && backups() === bk, { before, after: tree(a), backups: [bk, backups()] });
    }

    console.log("\n2. ⭐⭐ a real change copies the base mod's file in, in that file's own line endings");
    {
      const a = makeAddon(true);
      const r = await save(a, "zz_crlf_airframe", ["air_superiority", "interception", "cas", "training"]);
      const t = fs.existsSync(EQ(a, CRLF_FILE)) ? fs.readFileSync(EQ(a, CRLF_FILE), "utf8") : "";
      rec("adding interception to the CRLF airframe: ok, not unchanged", r.body && r.body.ok === true && !r.body.unchanged, r);
      const e = eolOf(t);
      rec("…⭐⭐ the copy is all CRLF, like the base mod's file — no lone LF", t !== "" && e.lf === 0 && e.crlf > 0, e);
      const l = await ticked(a, "zz_crlf_airframe");
      rec("…and the airframe now flies exactly those four roles", l.boxes.slice().sort().join() === "air_superiority,cas,interception,training", l.boxes);
      rec("…the lines outside the airframe's role block are the base mod's, in order",
        t.replace(/\r\n\t\tallow_mission_type = \{\r\n(\t\t\t\w+\r\n)+\t\t\}/, "") === CRLF_TEXT.replace(/\r\n\t\tallow_mission_type = \{\r\n(\t\t\t\w+\r\n)+\t\t\}/, ""), JSON.stringify(t));
    }
    {
      const a = makeAddon(true);
      const r = await save(a, "zz_lf_airframe", ["cas", "training"]);
      const t = fs.existsSync(EQ(a, LF_FILE)) ? fs.readFileSync(EQ(a, LF_FILE), "utf8") : "";
      const e = eolOf(t);
      rec("[CONTROL] adding cas to the LF airframe: ok, and the copy is all LF", r.body && r.body.ok === true && !r.body.unchanged && t !== "" && e.crlf === 0 && !/\r/.test(t), { r: r.body, e });
      rec("…keeping the other airframe in that file, as it was", t.includes("\tzz_lf_other = {\n\t\tyear = 1936\n\t\tis_archetype = yes\n\t\ttype = cas\n\t\tinterface_category = interface_category_air\n\t\tallow_mission_type = { cas }\n\t}"), t);
    }

    console.log("\n3. ⭐⭐ an add-on with no equipment folder yet");
    {
      const a = makeAddon(false);
      const before = tree(a), bk = backups();
      const { boxes } = await ticked(a, "zz_crlf_airframe");
      const r = await save(a, "zz_crlf_airframe", boxes);
      rec("no box changed: ok, unchanged — and no folder made, no file, no backup",
        r.body && r.body.ok === true && r.body.unchanged === true && JSON.stringify(tree(a)) === JSON.stringify(before) && backups() === bk, { r: r.body, after: tree(a) });
      const r2 = await save(a, "zz_crlf_airframe", ["air_superiority", "cas"]);
      const t = fs.existsSync(EQ(a, CRLF_FILE)) ? fs.readFileSync(EQ(a, CRLF_FILE), "utf8") : "";
      rec("⭐⭐ a real change: ok, not the raw ENOENT of a temp file", r2.body && r2.body.ok === true && !/ENOENT/.test(String(r2.body.error || "")), r2);
      rec("…the file is written, all CRLF, with the roles asked for", t !== "" && eolOf(t).lf === 0 && /allow_mission_type = \{\r\n\t\t\tair_superiority\r\n\t\t\tcas\r\n\t\t\}/.test(t), JSON.stringify(t.slice(0, 300)));
    }
    {
      const a = makeAddon(false);
      const r = await save(a, "zz_broken_airframe", ["air_superiority"]);
      rec("[CONTROL] a save the brace check refuses: refused, and no folder was made for it",
        r.body && r.body.ok === false && /brace/i.test(String(r.body.error || "")) && !fs.existsSync(path.join(a, "common")), { r: r.body, tree: tree(a) });
    }
    rec("(the base mod's files were never touched)", [LF_FILE, CRLF_FILE, BROKEN_FILE].map((f) => sha(EQ(BASE, f))).join() === BASE_SHAS);

    console.log("\n4. the page: army.js handleRoleSave says what happened");
    {
      const code = lift("army.js", "handleRoleSave");
      let answer = {};
      const calls = [];
      const doFetch = (url, opts) => { calls.push({ url: String(url), body: opts && opts.body ? JSON.parse(opts.body) : null }); return Promise.resolve({ ok: true, json: async () => answer }); };
      const S = { equip: { all: [{ id: "zz_lf_airframe", missions: ["training"] }] } };
      const run = new Function("S", "modPath", "fetch", `${code}\nreturn handleRoleSave;`)(S, () => "C:/mods/probe", doFetch);
      const status = { textContent: "", style: { color: "" } };
      const box = { querySelector: (sel) => (sel === ".role-status" ? status : null), getAttribute: (k) => (k === "data-arch" ? "zz_lf_airframe" : null), querySelectorAll: () => [{ value: "training" }] };
      const btn = { disabled: false, closest: (sel) => (sel === ".role-save" ? btn : sel === ".role-editor" ? box : null) };
      for (const [label, a, want] of [
        ["{ok, unchanged}", { ok: true, id: "zz_lf_airframe", missions: ["training"], unchanged: true }, /^Nothing changed — nothing was written\.$/],
        ["{ok} [CONTROL]", { ok: true, id: "zz_lf_airframe", missions: ["training"] }, /^✓ Saved to the mod\.$/],
      ]) {
        answer = a;
        await run({ target: btn });
        rec(`army.js: Save roles answered ${label} says so`, want.test(status.textContent), status.textContent);
      }
      const sent = calls.pop();
      rec("…having sent what the page sends", !!sent && JSON.stringify(sent.body) === JSON.stringify({ modPath: "C:/mods/probe", id: "zz_lf_airframe", missions: ["training"] }), sent && sent.body);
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
