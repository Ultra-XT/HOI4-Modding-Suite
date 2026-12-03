// #mio-orgkey-trailing-comment — A NO-EDIT COMPANY SAVE DROPPED THE NOTE WRITTEN AFTER ONE OF THE ORGANIZATION'S OWN LINES.
//
// mergePreservedMioBlock carries every organization-level statement the serializer does not write (name, task_capacity,
// visible, available, …) through verbatim, with the notes above it. But a note at the END of such a line —
// `task_capacity = 12 # capacity note`, or The Road to 56's `name = renault_bel # R56` and
// `visible = { has_global_flag = afg_dlc_focus_tree } #56`, 14 of them in that mod — is not part of the statement's text,
// and the carry-through never asked for it, so it was gone after the first Save. The trailing-note pass above it covers
// only the keys the serializer re-emits; mioOldTraitExtras already keeps such a note inside a trait.
//
// Compared as a CAPTION MAP (each note -> the key on its line, or the key on the next code line), never a whole-line
// diff: the carry-through moves those lines below the traits by design, and the game does not care about the order.
//
// Binds port 0 (the OS picks it), so it claims none. Every write stays in this test's own temp folder: its app data,
// home, game user folder, Documents, mods folder, an empty Workshop and a stand-in game folder (HOI4_ROOT).
// Run: node test-a-company-save-keeps-the-note-after-its-own-line.js
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-miotrail-"));
const APP = path.join(ROOT, "appdata");
const GAME = path.join(ROOT, "game");
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(ROOT, "home"),
  HOI4_USER_DIR: path.join(ROOT, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(ROOT, "Documents"),
  HOI4_MODS_ROOT: path.join(ROOT, "mods"), HOI4_WORKSHOP_ROOT: path.join(ROOT, "workshop"),
  HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off",
});
for (const d of ["appdata", "home", "hoi4-user", "Documents", "mods", "workshop", "game"]) fs.mkdirSync(path.join(ROOT, d), { recursive: true });
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const server = require("./server.js");

const fails = [];
let checks = 0;
function rec(label, cond, detail) {
  checks++;
  if (cond) console.log("  ok   " + label);
  else {
    const why = String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 500);
    fails.push(label + "  -> " + why); // the runner shows only the tail, so the summary carries the detail
    console.log("  FAIL " + label + "  -> " + why);
  }
}

// ── the page's own helpers, out of public/mio-editor.js ────────────────────────────────────────────────────────────
const MIO_JS = fs.readFileSync(path.join(__dirname, "public", "mio-editor.js"), "utf8");
const MIO_CODE = maskJsLiterals(MIO_JS);
function pageFunction(name) {
  const at = MIO_CODE.indexOf(`function ${name}(`);
  if (at === -1) return null;
  const body = jsBodyAt(MIO_CODE, at);
  return body ? MIO_JS.slice(at, body[1] + 1) : null;
}
const pageVar = (name) => { const m = new RegExp(`^[ \\t]*var ${name} = function[^\\r\\n]*;`, "m").exec(MIO_JS); return m ? m[0] : null; };
// eslint-disable-next-line no-new-func
const page = new Function(`${pageFunction("inferType")}\n${pageVar("isTok")}\n${pageVar("rowsFromObj")}\nreturn { inferType, isTok, rowsFromObj };`)();
rec("PRECONDITION: the page's inferType, isTok and rowsFromObj are in hand", typeof page.inferType === "function" && typeof page.isTok === "function" && typeof page.rowsFromObj === "function", Object.keys(page));

// What loadCompanyNow() puts in the draft and save() posts, field for field (public/mio-editor.js).
function editorBody(j, modPath) {
  const { inferType, isTok, rowsFromObj } = page;
  const d = { companyType: inferType(j.equipmentType, j.id + " " + (j.name || "")), id: j.id, loadedId: j.id, name: j.name || j.id, desc: j.desc || "", allowedTag: j.allowedTag || "", icon: j.icon || "", file: j.file || "nova_mio.txt",
    eq: (j.equipmentType || []).slice(), tech: (j.researchCategories || []).slice(), include: (j.include || []).slice(),
    initEq: rowsFromObj(j.initial && j.initial.equipmentBonus), initProd: rowsFromObj(j.initial && j.initial.productionBonus),
    traits: (j.traits || []).map((t, i) => ({ token: t.token, name: t.name || t.token, x: t.x || 0, y: (t.y != null ? t.y : i), relativeTo: t.relativeTo || "", icon: t.icon || "", parents: (t.parents || []).slice(),
      eq: rowsFromObj(t.equipmentBonus).length ? rowsFromObj(t.equipmentBonus) : [{ k: "", v: "" }], prod: rowsFromObj(t.productionBonus) })) };
  const rowsToObj = (arr) => { const o = {}; (arr || []).forEach((r) => { const k = (r.k || "").trim(); if (isTok(k) && r.v !== "" && !isNaN(Number(r.v))) o[k] = Number(r.v); }); return o; };
  return {
    modPath, id: d.id.trim(), name: d.name.trim() || d.id.trim(), desc: (d.desc || "").trim(),
    allowedTag: (d.allowedTag || "").trim(), icon: (d.icon || "").trim(), fileName: (d.file || "nova_mio.txt").trim() || "nova_mio.txt",
    equipmentType: d.eq.slice(), researchCategories: d.tech.slice(), include: (d.include || []).slice(),
    initial: { equipmentBonus: rowsToObj(d.initEq), productionBonus: rowsToObj(d.initProd) },
    traits: (d.traits || []).map((tr) => ({ token: (tr.token || "").trim(), name: (tr.name || "").trim(), x: Number(tr.x) || 0, y: Number(tr.y) || 0, relativeTo: (tr.relativeTo || "").trim(), icon: (tr.icon || "").trim(), parents: (tr.parents || []).slice(), equipmentBonus: rowsToObj(tr.eq), productionBonus: rowsToObj(tr.prod) })).filter((tr) => tr.token),
    writeIdeaFallback: true, companyType: d.companyType, // the editor's default; no host turns it off
    previousId: (d.loadedId || "").trim(),
  };
}

// ── the caption map: each note -> the key on its own line (trail) or on the next code line (lead) ─────────────────
function splitLine(line) {
  let inStr = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') inStr = !inStr;
    else if (line[i] === "#" && !inStr) return { code: line.slice(0, i), note: line.slice(i).trim() };
  }
  return { code: line, note: "" };
}
const keyOf = (code) => { const m = /([A-Za-z0-9_.\-]+)\s*=/.exec(code); return m ? m[1] : code.trim(); };
function captionMap(text) {
  const lines = String(text).replace(/\r/g, "").split("\n");
  const out = [];
  lines.forEach((ln, i) => {
    const { code, note } = splitLine(ln);
    if (!note) return;
    if (code.trim()) { out.push(`trail ${note} -> ${keyOf(code)}`); return; }
    let next = "<end>";
    for (let j = i + 1; j < lines.length; j++) { const n = splitLine(lines[j]).code.trim(); if (n) { next = keyOf(n); break; } }
    out.push(`lead ${note} -> ${next}`);
  });
  return out.sort();
}
const codeTokens = (text) => String(text).replace(/\r/g, "").split("\n").flatMap((ln) => splitLine(ln).code.match(/[{}=]|[^\s{}=]+/g) || []).sort();

// ── a mod holding a hand-written company, in an LF file and a CRLF file ─────────────────────────────────────────────
const MODS = process.env.HOI4_MODS_ROOT;
const MOD = path.join(MODS, "miotrail");
fs.mkdirSync(path.join(MOD, "common", "military_industrial_organization", "organizations"), { recursive: true });
fs.writeFileSync(path.join(MOD, "descriptor.mod"), 'name="miotrail"\nsupported_version="1.20.*"\n');
fs.writeFileSync(path.join(MODS, "miotrail.mod"), `name="miotrail"\npath="${MOD.split(path.sep).join("/")}"\nsupported_version="1.20.*"\n`);
const company = (id) => [
  "# A hand-written company, laid out the way a modder lays one out.",
  `${id} = {`,
  "\ticon = GFX_idea_generic_tank_manufacturer_1",
  "\tallowed = { original_tag = GER }",
  "\tequipment_type = { mio_cat_eq_all_medium_tank }",
  "\tresearch_categories = { CAT_armor }",
  "\t# the display name key",
  `\tname = ${id}_key # R56`,
  "\ttask_capacity = 12 # capacity note",
  "\tvisible = { has_global_flag = hand_flag } #56",
  "\tinitial_trait = {",
  `\t\tname = ${id}_initial`,
  "\t\tequipment_bonus = {",
  "\t\t\treliability = 0.05",
  "\t\t}",
  "\t}",
  "\ttrait = {",
  `\t\ttoken = ${id}_trait_a`,
  `\t\tname = ${id}_trait_a`,
  "\t\ticon = GFX_generic_mio_trait_icon_reliability",
  "\t\tposition = { x = 0 y = 0 }",
  "\t\tequipment_bonus = {",
  "\t\t\treliability = 0.05",
  "\t\t}",
  "\t}",
  "}",
  "",
];
const ORG_DIR = path.join(MOD, "common", "military_industrial_organization", "organizations");
const FIXTURES = [
  { id: "VGT_hand_organization", file: "hand.txt", eol: "\n" },
  { id: "VGT_hand_crlf_organization", file: "hand_crlf.txt", eol: "\r\n" },
];
for (const f of FIXTURES) fs.writeFileSync(path.join(ORG_DIR, f.file), company(f.id).join(f.eol));

const srv = server.createApp().listen(0, "127.0.0.1", async () => {
  const PORT = srv.address().port;
  const get = (u) => fetch(`http://127.0.0.1:${PORT}${u}`).then((r) => r.json());
  const post = (u, b) => fetch(`http://127.0.0.1:${PORT}${u}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json());
  try {
    for (const f of FIXTURES) {
      const abs = path.join(ORG_DIR, f.file);
      const before = fs.readFileSync(abs, "utf8");
      console.log(`\n[${f.id} in ${f.file}${f.eol === "\r\n" ? " (CRLF)" : ""}: two no-edit Saves]`);
      rec("PRECONDITION: the fixture carries a note after a carried line", captionMap(before).includes("trail # capacity note -> task_capacity"), captionMap(before));
      for (const n of [1, 2]) {
        const j = await get(`/api/mio/detail?id=${encodeURIComponent(f.id)}&modPath=${encodeURIComponent(MOD)}`);
        rec(`save ${n}: the editor opened the company`, j && j.ok, j);
        const r = await post("/api/mio", editorBody(j, MOD));
        rec(`save ${n}: the save went through`, r && r.ok, r);
        const after = fs.readFileSync(abs, "utf8");
        const lost = captionMap(before).filter((c) => !captionMap(after).includes(c));
        const gained = captionMap(after).filter((c) => !captionMap(before).includes(c));
        rec(`⭐ save ${n}: every note is still on the line it captioned (the trailing ones included)`, lost.length === 0 && gained.length === 0, { lost, gained });
        const counts = ["# capacity note", "#56", "# R56"].map((c) => after.split(c).length - 1);
        rec(`save ${n}: …with each note written once`, counts.every((c) => c === 1), counts);
        rec(`save ${n}: …and no code token gained or lost`, JSON.stringify(codeTokens(after)) === JSON.stringify(codeTokens(before)), { before: codeTokens(before).length, after: codeTokens(after).length });
        if (f.eol === "\r\n") {
          let lf = 0; for (let k = 0; k < after.length; k++) if (after[k] === "\n" && after[k - 1] !== "\r") lf++;
          rec(`save ${n}: …and the CRLF file has no lone LF`, lf === 0, lf);
        }
      }
    }
  } catch (e) {
    rec("the run finished without an exception", false, e && e.stack);
  } finally {
    try { srv.closeAllConnections(); } catch (_) {}
    srv.close();
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
    console.log(`\ntest-a-company-save-keeps-the-note-after-its-own-line: ${checks - fails.length}/${checks} checks passed`);
    if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
  }
});
srv.on("error", (e) => { console.error("listen error:", e.message); process.exit(1); });
