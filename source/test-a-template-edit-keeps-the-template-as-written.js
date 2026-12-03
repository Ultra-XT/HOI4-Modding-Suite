// #template-edit-rebuilds-the-whole-template — EDITING A DIVISION TEMPLATE KEEPS THE TEMPLATE AS IT WAS WRITTEN.
//
// The modder changed one value (priority) of a hand-commented template and saved. The battalion captions inside its
// regiments (`#1st battailon`, `#Cavalry`, `#Artilery` in Millennium Dawn's USA_2000_nsb.txt) and the note at the end
// of its name line were gone, and an un-modelled `regimental_support` block had moved below `support`. Found in the
// 1.0.8 bug pass (MIL-2) on the real page; every untouched template stayed byte-identical. A dirty template went
// through mergePreservedTemplateBlock(genDivisionTemplate(et), seg.text), which rebuilt it from the model and put back
// only top-level leading comments and un-modelled keys, at the end. Divisions were already spliced
// (#oob-edit-regenerates-the-whole-division); templates never adopted it.
//
// This test sends what the Army page sends — /api/army's templates through army.js load()'s column model and save()'s
// mapping (the mapping expressions are pinned against army.js below, so a change there fails here first) — and holds:
//   A. a priority edit adds one line, `priority = 2`, after support: the captions inside regiments, the note on the name
//      line, the note inside support, the blank lines and regimental_support's place are all as written, and every
//      other template, the units block and the rest of the file are byte-identical;
//   B. a battalion added: regiments is rewritten from the model (its captions go with it — the slots changed), and
//      everything else in the template is as written, the name line's note included;
//   C. a rename and an unlock: the name's value changes and its note stays; `is_locked` goes with the comment line
//      directly above it; `priority = 1 # low` is untouched;
//   D. the same priority edit in a CRLF file leaves every line CRLF;
//   E. a template marked dirty whose values did not change leaves the file byte-identical;
//   and on every save the template reads back as the model the page sent.
// Back-out control: make mergePreservedTemplateBlock skip the splice (the rebuild only) and A, B, C and E fail.
// No fixed port (listen(0)); every file is in this test's own mkdtemp folder, the base game a fixture of its own.
"use strict";
require("./testlib-own-app-data.js");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const T = fs.mkdtempSync(path.join(os.tmpdir(), "nova-tpl-splice-"));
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
const U = require("./unit-data.js");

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
const sha = (p) => crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex");

const BRIGADE = [
  "division_template = {",
  "\tname = \"Infantry Brigade\" #become an IBCT later",
  "\tdivision_names_group = ZZT_INF_01",
  "\tregiments = {",
  "\t#1st battalion",
  "\t\tinfantry = { x = 0 y = 0 }",
  "\t\tinfantry = { x = 0 y = 1 }",
  "\t#2nd battalion",
  "\t\tinfantry = { x = 1 y = 0 }",
  "\t\tinfantry = { x = 1 y = 1 }",
  "\t#Artillery",
  "\t\tartillery_brigade = { x = 2 y = 0 }",
  "\t}",
  "",
  "\tregimental_support = {",
  "\t\tengineer = { x = 0 y = 0 }",
  "\t}",
  "",
  "\tsupport = {",
  "\t\trecon = { x = 0 y = 0 }\t# scouts",
  "\t\tengineer = { x = 0 y = 1 }",
  "\t}",
  "}",
];
const CAVALRY = [
  "division_template = {",
  "\tname = \"Locked Cavalry\" # keep",
  "\t# locked by design",
  "\tis_locked = yes",
  "\tregiments = {",
  "\t\tcavalry = { x = 0 y = 0 }",
  "\t}",
  "\tpriority = 1 # low",
  "}",
];
const OTHER = ["division_template = {", "\tname = \"Other\"", "\tregiments = {", "\t\tinfantry = { x = 0 y = 0 }", "\t}", "}"];
const UNITS = [
  "units = {",
  "\tdivision = { name = \"1st\" location = 1 division_template = \"Infantry Brigade\" }",
  "\tdivision = { name = \"2nd\" location = 2 division_template = \"Locked Cavalry\" }",
  "\tdivision = { name = \"3rd\" location = 3 division_template = \"Other\" }",
  "}",
];
const FILE_LINES = ["# ZZT order of battle", "", ...BRIGADE, ...CAVALRY, ...OTHER, "", ...UNITS, ""];

let modN = 0;
function makeMod(eolStr) {
  const dir = path.join(process.env.HOI4_MODS_ROOT, `zzt_${++modN}`);
  write(path.join(dir, "descriptor.mod"), `version="1.0"\nname="ZZT ${modN}"\nsupported_version="1.*"\n`);
  write(path.join(dir, "history", "countries", "ZZT - Testland.txt"), "capital = 1\noob = \"ZZT_1936\"\n");
  const abs = write(path.join(dir, "history", "units", "ZZT_1936.txt"), FILE_LINES.join(eolStr));
  return { dir, abs };
}

// ── army.js load() and save(), for the templates ──────────────────────────────────────────────────────────────────────
const ARMY = fs.readFileSync(path.join(__dirname, "public", "army.js"), "utf8");
const grid = /const LINE_COLS = (\d+), COL_CAP = (\d+), SUPPORT_CAP = (\d+);/.exec(ARMY);
rec("army.js's grid sizes are read from its source", !!grid, "");
const [LINE_COLS, COL_CAP, SUPPORT_CAP] = grid ? grid.slice(1).map(Number) : [5, 5, 5];
for (const expr of [
  "(t.regiments || []).slice().sort((a, b) => (a.x - b.x) || (a.y - b.y))",
  "const supAll = (t.support || []).slice().sort((a, b) => (a.x - b.x) || (a.y - b.y));",
  "regiments: t.cols.flatMap((col, x) => col.map((u, y) => ({ unit: u, x, y }))).concat(t._overflowRegiments || []),",
  "support: t.support.map((u, i) => ({ unit: u, x: 0, y: i })).concat(t._overflowSupport || []),",
  "_origName: t._origName, // stable identity",
]) rec(`army.js still maps templates as this test does: ${expr.slice(0, 60)}…`, ARMY.includes(expr), "");
function loadTemplate(t) {
  const cols = Array.from({ length: LINE_COLS }, () => []);
  const overflow = [];
  (t.regiments || []).slice().sort((a, b) => (a.x - b.x) || (a.y - b.y)).forEach((r) => {
    let c = Math.max(0, Math.min(LINE_COLS - 1, Number(r.x) || 0));
    if (cols[c].length >= COL_CAP) {
      const free = cols.findIndex((k) => k.length < COL_CAP);
      if (free === -1) { overflow.push({ unit: r.unit, x: Number(r.x) || 0, y: Number(r.y) || 0 }); return; }
      c = free;
    }
    cols[c].push(r.unit);
  });
  const supAll = (t.support || []).slice().sort((a, b) => (a.x - b.x) || (a.y - b.y));
  return {
    name: t.name || "", _origName: t.name || "", cols, support: supAll.map((r) => r.unit).slice(0, SUPPORT_CAP),
    priority: t.priority, names_group: t.division_names_group || "", template_counter: t.template_counter,
    is_locked: t.is_locked || "", override_model: t.override_model || "", _overflowRegiments: overflow,
    _overflowSupport: supAll.slice(SUPPORT_CAP).map((r) => ({ unit: r.unit, x: Number(r.x) || 0, y: Number(r.y) || 0 })), _dirty: false,
  };
}
const saveTemplate = (t) => ({
  name: t.name,
  regiments: t.cols.flatMap((col, x) => col.map((u, y) => ({ unit: u, x, y }))).concat(t._overflowRegiments || []),
  support: t.support.map((u, i) => ({ unit: u, x: 0, y: i })).concat(t._overflowSupport || []),
  priority: t.priority,
  division_names_group: t.names_group || undefined,
  template_counter: (t.template_counter === "" || t.template_counter == null) ? undefined : Number(t.template_counter),
  is_locked: t.is_locked === "yes" ? "yes" : undefined,
  override_model: (t.override_model || "").trim() || undefined,
  _origName: t._origName,
  _dirty: !!t._dirty,
});

const segOf = (text, name) => {
  const p = U.parseUnitsFile(String(text).replace(/^﻿/, ""));
  const t = p.templates.find((x) => x.name === name);
  return t ? t._raw : null;
};
const sameModel = (raw, sent) => {
  const t = U.parseUnitsFile(raw).templates[0];
  const slots = (l) => (l || []).map((s) => `${s.unit}|${Number(s.x)}|${Number(s.y)}`).sort().join(",");
  return !!t && t.name === sent.name && slots(t.regiments) === slots(sent.regiments) && slots(t.support) === slots(sent.support)
    && String(t.priority == null ? "" : t.priority) === String(sent.priority == null ? "" : sent.priority)
    && String(t.is_locked || "") === String(sent.is_locked || "")
    && String(t.division_names_group || "") === String(sent.division_names_group || "");
};

const { createApp } = require("./server.js");
const server = createApp().listen(0, "127.0.0.1", async () => {
  const BASE = `http://127.0.0.1:${server.address().port}`;
  const army = async (mod) => (await fetch(`${BASE}/api/army?modPath=${encodeURIComponent(mod.dir)}&tag=ZZT`)).json();
  // One page session: load, let `edit` change the model the page holds, save the body army.js save() posts.
  const pageSave = async (mod, edit) => {
    const d = await army(mod);
    const model = { file: d.file, fingerprint: d.fingerprint, templates: (d.templates || []).map(loadTemplate), divisions: d.divisions || [] };
    edit(model);
    const templates = model.templates.map(saveTemplate);
    const r = await fetch(`${BASE}/api/army/save`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ modPath: mod.dir, tag: "ZZT", file: model.file, templates, divisions: model.divisions, baseFingerprint: model.fingerprint || "" }),
    });
    return { status: r.status, body: await r.json().catch(() => null), templates, loaded: d };
  };
  const tplIn = (model, name) => model.templates.find((t) => t.name === name);
  const ORIG = FILE_LINES.join("\n");
  try {
    console.log("\n[A] a priority edit on a hand-commented template");
    {
      const mod = makeMod("\n");
      const r = await pageSave(mod, (m) => { const t = tplIn(m, "Infantry Brigade"); t.priority = 2; t._dirty = true; });
      rec("the page loaded the file it wires", r.loaded && r.loaded.file === "ZZT_1936.txt" && (r.loaded.templates || []).length === 3, r.loaded);
      rec("the save answers ok", r.status === 200 && r.body && r.body.ok === true, r.body);
      const after = fs.readFileSync(mod.abs, "utf8");
      const want = BRIGADE.slice(0, -1).concat(["\tpriority = 2", "}"]).join("\n");
      rec("the template is as written, plus `priority = 2` after support", segOf(after, "Infantry Brigade") === want, segOf(after, "Infantry Brigade"));
      rec("…and reads back as the template the page sent", sameModel(segOf(after, "Infantry Brigade") || "", r.templates.find((t) => t.name === "Infantry Brigade")), "");
      rec("the rest of the file is byte-identical", after === ORIG.replace(BRIGADE.join("\n"), () => want), after);
    }

    console.log("\n[B] a battalion added: regiments follows the model, the rest stays as written");
    {
      const mod = makeMod("\n");
      const r = await pageSave(mod, (m) => { const t = tplIn(m, "Infantry Brigade"); t.cols[2].push("artillery_brigade"); t._dirty = true; });
      rec("the save answers ok", r.status === 200 && r.body && r.body.ok === true, r.body);
      const seg = segOf(fs.readFileSync(mod.abs, "utf8"), "Infantry Brigade") || "";
      rec("the new battalion is in regiments", /artillery_brigade = \{ x = 2 y = 1 \}/.test(seg), seg);
      rec("…which reads back as the template the page sent", sameModel(seg, r.templates.find((t) => t.name === "Infantry Brigade")), seg);
      rec("the name line keeps its note", seg.includes("\tname = \"Infantry Brigade\" #become an IBCT later\n"), seg);
      rec("support is as written, its note included", seg.includes(BRIGADE.slice(18, 22).join("\n")), seg);
      rec("regimental_support is still above support, with the blank lines between",
        seg.includes(["\t}", "", "\tregimental_support = {", "\t\tengineer = { x = 0 y = 0 }", "\t}", "", "\tsupport = {"].join("\n")), seg);
      rec("no priority was invented", !/priority/.test(seg), seg);
    }

    console.log("\n[C] a rename and an unlock");
    {
      const mod = makeMod("\n");
      const r = await pageSave(mod, (m) => {
        const t = tplIn(m, "Locked Cavalry"); t.name = "Cavalry Regiment"; t.is_locked = ""; t._dirty = true;
        for (const d of m.divisions) if (d.template === "Locked Cavalry") { d.template = "Cavalry Regiment"; d._dirty = true; }
      });
      rec("the save answers ok", r.status === 200 && r.body && r.body.ok === true, r.body);
      const seg = segOf(fs.readFileSync(mod.abs, "utf8"), "Cavalry Regiment") || "";
      const want = ["division_template = {", "\tname = \"Cavalry Regiment\" # keep", "\tregiments = {", "\t\tcavalry = { x = 0 y = 0 }", "\t}", "\tpriority = 1 # low", "}"].join("\n");
      rec("the name changed and kept its note; is_locked went with its caption; priority untouched", seg === want, seg);
      rec("…and it reads back as the template the page sent", sameModel(seg, r.templates.find((t) => t.name === "Cavalry Regiment")), "");
    }

    console.log("\n[D] the same priority edit in a CRLF file");
    {
      const mod = makeMod("\r\n");
      const r = await pageSave(mod, (m) => { const t = tplIn(m, "Infantry Brigade"); t.priority = 2; t._dirty = true; });
      rec("the save answers ok", r.status === 200 && r.body && r.body.ok === true, r.body);
      const b = fs.readFileSync(mod.abs);
      let crlf = 0, lf = 0;
      for (let i = 0; i < b.length; i++) if (b[i] === 0x0a) { if (i > 0 && b[i - 1] === 0x0d) crlf++; else lf++; }
      rec("every line is still CRLF", lf === 0 && crlf === FILE_LINES.length, { crlf, lf });
      const after = b.toString("utf8");
      rec("…and the edit is the one line", after === ORIG.replace(BRIGADE.join("\n"), () => BRIGADE.slice(0, -1).concat(["\tpriority = 2", "}"]).join("\n")).replace(/\n/g, "\r\n"), after);
    }

    console.log("\n[E] a template marked dirty whose values did not change");
    {
      const mod = makeMod("\n");
      const before = sha(mod.abs);
      const r = await pageSave(mod, (m) => { for (const t of m.templates) t._dirty = true; });
      rec("the save answers ok", r.status === 200 && r.body && r.body.ok === true, r.body);
      rec("the file is byte-identical", sha(mod.abs) === before, fs.readFileSync(mod.abs, "utf8"));
    }

    console.log(`\n=== a template edit keeps the template as written: ${checks} checks, ${fails.length} failed ===`);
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
