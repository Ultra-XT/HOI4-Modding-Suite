// #country-tech-save-rebuilds-the-block — ADDING OR REMOVING ONE STARTING TECHNOLOGY CHANGES THAT ONE LINE, AND NO OTHER.
//
// writeCountryTechnologies (behind Country Setup's starting technologies, /api/technologies/save-country-techs; Research's
// "start with this tech", /api/technologies/set-country-tech; and save-batch's countryTechIds) rebuilt the country's top-level
// set_technology block from the sorted id list on every real edit. Adding one technology to the base game's AOI re-sorted all
// 49 entries alphabetically, dropped `armored_car1 = 1 #Fiat AB611 entered service in 1933`, and put the whole file through a
// blank-line collapse and a trim (582 lines became 577). 50 of the base game's 364 country files keep a comment inside that
// block. The Soviet Union's main block is its SECOND top-level one, so its `#WARNING: Do not just remove techs from here`
// (on that block's opening line) went too, folded into the first.
//
// Now each top-level block is spliced: a removed technology's own line goes (with its trailing comment, which is about it),
// an added one is written before the first block's closing brace, and nothing else in the file moves; a file with no block
// gets one after the head's last line of code. Pinned here on fixtures of each shape (LF with a byte-order mark, CRLF, two
// top-level blocks, a single-line block, a commented-out block, no block at all, no block and a comment closing the head),
// through all three endpoints, sending exactly what public/country-setup.js, public/research.js and its save-batch send; then
// on every country file of the base game and of Millennium Dawn, each copied into a mod of the test's own (said to be
// skipped where one is not installed): add one technology and the file is the original plus that one line (or that one
// block); take it away again and the file is byte-identical (or keeps only the block, emptied); take out one of its own
// and the file is the original minus that line.
//
// Binds port 0 (the OS picks it), so it claims none. Its app data (testlib-own-app-data.js, loaded first), home, game user
// folder, Documents, mods folder and an empty Workshop are temp folders of its own, and its back-out controls are compiled in
// memory, so no patched copy of server.js is written into the tree.
"use strict";
require("./testlib-own-app-data.js"); // FIRST: before anything of Nova's decides where its app data is
const fs = require("fs");
const os = require("os");
const path = require("path");
const Module = require("module");

const GAME = "D:/SteamLibrary/steamapps/common/Hearts of Iron IV";
const HAVE_GAME = fs.existsSync(path.join(GAME, "hoi4.exe")) && fs.existsSync(path.join(GAME, "history", "countries"));
// Read only, to copy its country files into a mod of the test's own; the server is given an empty Workshop of its own.
const MD_HISTORY = "D:/SteamLibrary/steamapps/workshop/content/394360/2777392649/history/countries";
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-techsplice-"));
const ENV = fs.mkdtempSync(path.join(os.tmpdir(), "nova-techsplice-env-"));
const STAND_IN = path.join(ENV, "game");
Object.assign(process.env, {
  HOI4_MODS_ROOT: ROOT,
  NOVA_HOME_DIR: path.join(ENV, "home"), HOI4_USER_DIR: path.join(ENV, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(ENV, "Documents"),
  HOI4_WORKSHOP_ROOT: path.join(ENV, "workshop"), HOI4_ROOT: HAVE_GAME ? GAME : STAND_IN, NOVA_TEST_GAME_DETECTION: "off",
});
for (const d of ["home", "hoi4-user", "Documents", "workshop", "game"]) fs.mkdirSync(path.join(ENV, d), { recursive: true });
if (!HAVE_GAME) fs.writeFileSync(path.join(STAND_IN, "hoi4.exe"), "a stand-in, not the game");
const { createApp } = require("./server.js");

const fails = [];
let checks = 0;
function rec(label, cond, detail) {
  checks++;
  if (cond) console.log("  ok   " + label);
  else {
    fails.push(label);
    console.log("  FAIL " + label + "  -> " + String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900));
  }
}

// A back-out control: server.js with `pairs` applied, compiled in memory beside the real one, in the file's own line endings.
function controlApp(pairs) {
  const file = path.join(__dirname, "server.js");
  const raw = fs.readFileSync(file, "utf8");
  const wasCrlf = raw.includes("\r\n");
  let out = wasCrlf ? raw.replace(/\r\n/g, "\n") : raw;
  for (const [from, to] of pairs) {
    if (!out.includes(from)) return { error: "anchor missing: " + from.slice(0, 90) };
    if (out.split(from).length !== 2) return { error: "anchor not unique: " + from.slice(0, 90) };
    out = out.replace(from, () => to);
  }
  const m = new Module(file, module);
  m.filename = file;
  m.paths = Module._nodeModulePaths(__dirname);
  try { m._compile(wasCrlf ? out.replace(/\n/g, "\r\n") : out, file); } catch (e) { return { error: String(e && e.message) }; }
  return { createApp: m.exports.createApp };
}

// The ids added below must be technologies the mod knows (save-country-techs refuses an id that exists nowhere), and must be
// in no base-game file, so each mod defines its own.
const PROBES = ["nua_probe_a", "nua_probe_b", "nua_probe_c", "nua_probe_e", "nua_probe_f", "nua_corpus_probe"];
const TECH_FILE = ["technologies = {",
  ...PROBES.map((id) => `\t${id} = {\n\t\tresearch_cost = 1\n\t\tfolder = { name = infantry_folder position = { x = 0 y = 0 } }\n\t}`), "}", ""].join("\n");

let seq = 0;
function mkMod(files) {
  const dir = path.join(ROOT, "m" + (++seq));
  fs.mkdirSync(path.join(dir, "history", "countries"), { recursive: true });
  fs.mkdirSync(path.join(dir, "common", "technologies"), { recursive: true });
  fs.writeFileSync(path.join(dir, "descriptor.mod"), 'name="m"\nsupported_version="1.20.*"\n', "utf8");
  fs.writeFileSync(path.join(dir, "common", "technologies", "nua_probes.txt"), TECH_FILE, "utf8");
  for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, "history", "countries", name), body);
  return dir;
}
const hist = (dir, name) => fs.readFileSync(path.join(dir, "history", "countries", name), "utf8");

// Line endings of a text: CRLF pairs and lone LFs.
function eolCounts(t) {
  let crlf = 0, lf = 0;
  for (let i = 0; i < t.length; i++) if (t[i] === "\n") { if (t[i - 1] === "\r") crlf++; else lf++; }
  return { crlf, lf };
}

// The caption map: every comment, with the key it sits on (a trailing comment) or the key on the next code line (a
// comment on a line of its own). A multiset of comments would pass a writer that kept every comment and moved it.
function captions(text) {
  const lines = String(text).replace(/^\uFEFF/, "").split(/\r?\n/);
  const keyOf = (l) => { const m = /^\s*([A-Za-z0-9_@.\-]+)\s*=/.exec(l.replace(/#.*$/, "")); return m ? m[1] : ""; };
  const out = [];
  lines.forEach((l, i) => {
    const at = l.indexOf("#");
    if (at === -1) return;
    const note = l.slice(at).trim();
    const before = l.slice(0, at);
    if (before.trim()) { out.push(note + " => " + keyOf(before)); return; }
    let next = "";
    for (let j = i + 1; j < lines.length; j++) { const c = lines[j].replace(/#.*$/, "").trim(); if (c) { next = keyOf(lines[j]) || c; break; } }
    out.push(note + " -> " + next);
  });
  return out;
}

// The test's own reading of where the first top-level set_technology block before the first dated block closes: comments and
// quoted strings blanked, depth counted. Returns { open, close, indent } (offsets into the text, BOM included) or null.
function firstTopBlock(text) {
  const mask = text.replace(/"[^"\n]*"/g, (s) => " ".repeat(s.length)).replace(/#[^\n]*/g, (s) => " ".repeat(s.length));
  const date = /(^|\n)[ \t]*\d{4}\.\d{1,2}\.\d{1,2}\s*=\s*\{/.exec(mask);
  const headEnd = date ? date.index + date[1].length : mask.length;
  const re = /\bset_technology\s*=\s*\{/g;
  let m;
  while ((m = re.exec(mask)) !== null && m.index < headEnd) {
    let d = 0;
    for (let i = 0; i < m.index; i++) { if (mask[i] === "{") d++; else if (mask[i] === "}") d--; }
    if (d !== 0) continue;
    const open = mask.indexOf("{", m.index);
    let dd = 0, close = -1;
    for (let i = open; i < mask.length; i++) { if (mask[i] === "{") dd++; else if (mask[i] === "}") { dd--; if (!dd) { close = i; break; } } }
    if (close === -1 || close > headEnd) return null;
    const body = text.slice(open + 1, close);
    const im = [...body.matchAll(/\n([ \t]+)[A-Za-z0-9_@.\-]+\s*=/g)].pop();
    return { open, close, indent: im ? im[1] : "\t" };
  }
  return null;
}

function serve(app) {
  return new Promise((resolve, reject) => {
    const s = app.listen(0, "127.0.0.1", () => {
      const base = `http://127.0.0.1:${s.address().port}`;
      const post = (u, b) => fetch(base + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) })
        .then(async (r) => ({ s: r.status, b: await r.json().catch(() => ({})) }));
      resolve({
        // EXACTLY the request public/country-setup.js loadCountryTechs makes, and the list it keeps.
        list: (dir, tag) => fetch(`${base}/api/technologies/country-techs?tag=${encodeURIComponent(tag)}&modPath=${encodeURIComponent(dir)}`)
          .then((r) => r.json()).then((d) => d.techs || []),
        // EXACTLY the body public/country-setup.js saveCountryTechs sends.
        save: (dir, tag, techIds) => post("/api/technologies/save-country-techs", { tag, modPath: dir, techIds }),
        // EXACTLY the body public/research.js sends for "start with this tech".
        setOne: (dir, tag, techId, active) => post("/api/technologies/set-country-tech", { tag, techId, active, modPath: dir }),
        // public/research.js saveAllChanges' body, with no technology of the mod's own edited.
        batch: (dir, tag, countryTechIds) => post("/api/technologies/save-batch", {
          technologies: [], equipments: {}, customTabs: [], modPath: dir, countryTag: tag, countryTechIds, deletions: [], newTechIds: [],
        }),
        stop: () => { try { s.closeAllConnections(); } catch (_) {} s.close(); },
      });
    });
    s.on("error", reject);
  });
}

// ── The fixtures ────────────────────────────────────────────────────────────────────────────────────────────────────
// AOI's shape: a BOM, LF, a caption above the block, in-block section notes, a commented-out tech, a trailing note on an entry,
// blank lines between groups, three blank lines after the block, and a dated block.
const A = "\uFEFF" + [
  "capital = 1",
  "",
  "# Starting tech",
  "set_technology = {",
  "\t# --- infantry ---",
  "\tinfantry_weapons = 1",
  "\tinfantry_weapons1 = 1",
  "\ttech_support = 1",
  "\t#formation_flying = 1",
  "",
  "\t# --- armour ---",
  "\tarmored_car1 = 1 #Fiat AB611 entered service in 1933",
  "\tgwtank = 1",
  "",
  "\tbasic_train = 1",
  "",
  "\tfuel_refining = 1",
  "}",
  "",
  "",
  "",
  "set_research_slots = 3",
  "",
  "1939.1.1 = {",
  "\tset_technology = {",
  "\t\tnua_dated_tech = 1",
  "\t}",
  "}",
  "",
].join("\n");
// The finder's own: CRLF, section notes inside the block, no dated block, two blank lines after it.
const B = ["capital = 2", "", "set_technology = {", "\t# --- infantry ---", "\tinfantry_weapons = 1", "\t# --- armour ---", "\tgwtank = 1", "}", "", "", "set_research_slots = 2", ""].join("\r\n");
// The Soviet Union's: two top-level blocks, the main one second, with Paradox's warning on its opening line.
const C = [
  "capital = 3", "", "#Add synthetic refineries tech", "set_technology = {", "\tsynth_oil_experiments = 1", "}", "",
  "# Starting tech", "set_technology = { #WARNING: Do not just remove techs from here -> It can impact a lot of stuff",
  "\tinfantry_weapons = 1", "\ttech_support = 1\t\t", "\tgw_artillery = 1", "}", "", "set_stability = 0.6", "",
].join("\n");
// A commented-out block above the real one — the pattern alone finds it, so the writer must not take it for a block.
const D = ["capital = 4", "# set_technology = { nua_old_tech = 1 }", "set_technology = {", "\tinfantry_weapons = 1", "}", ""].join("\n");
// No top-level block at all.
const E = ["capital = 5", "", "set_research_slots = 3", "", "1939.1.1 = {", "\tset_technology = {", "\t\tnua_dated_tech = 1", "\t}", "}", ""].join("\n");
// A block written on one line.
const F = ["capital = 6", "set_technology = { infantry_weapons = 1 tech_support = 1 }", ""].join("\n");
// Millennium Dawn's ARA: no top-level block, and the head ends with a comment above the first dated block.
const G = ["capital = 7", "#Uses default RSs", "2000.1.1 = {", "\tset_technology = {", "\t\tnua_dated_tech = 1", "\t}", "}", ""].join("\n");

const NAMES = { A: "NUA - Aoiland.txt", B: "NUB - Crlfland.txt", C: "NUC - Sovland.txt", D: "NUD - Noteland.txt", E: "NUE - Bareland.txt",
  F: "NUF - Oneland.txt", G: "NUG - Araland.txt" };
const TAGS = { A: "NUA", B: "NUB", C: "NUC", D: "NUD", E: "NUE", F: "NUF", G: "NUG" };
const allFixtures = () => Object.fromEntries(Object.entries({ A, B, C, D, E, F, G }).map(([k, v]) => [NAMES[k], v]));

// The test's own reading of where a new block goes when a file has none: after the head's last line that holds code (comments
// blanked), with a blank line before it. Worked out by lines, where the writer works by offsets.
function withNewBlock(text, ids) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const bom = text.charCodeAt(0) === 0xfeff ? "﻿" : "";
  const body = bom ? text.slice(1) : text;
  const date = /(^|\n)[ \t]*\d{4}\.\d{1,2}\.\d{1,2}\s*=\s*\{/.exec(body);
  const headEnd = date ? date.index + date[1].length : body.length;
  const lines = body.slice(0, headEnd).split("\n");
  let lastCode = -1;
  lines.forEach((l, i) => { if (l.replace(/"[^"\n]*"/g, "").replace(/#.*$/, "").trim()) lastCode = i; });
  if (lastCode === -1) return null; // not this check's shape
  const block = ["", "set_technology = {", ...ids.map((id) => `\t${id} = 1`), "}"];
  const hadBreak = lastCode < lines.length - 1;
  const out = [...lines.slice(0, lastCode + 1), ...block, ...lines.slice(lastCode + 1)];
  let head = out.join("\n");
  if (eol === "\r\n") head = head.replace(/\r?\n/g, "\r\n");
  if (!hadBreak) head += eol;
  return bom + head + body.slice(headEnd);
}

// Insert `line` at the start of the line holding the brace at `close`.
const insertAtCloseLine = (t, close, line) => { const ls = t.lastIndexOf("\n", close - 1) + 1; return t.slice(0, ls) + line + t.slice(ls); };

(async () => {
  let api = null;
  try {
    api = await serve(createApp());
    const dir = mkMod(allFixtures());

    console.log("\n[A] AOI's shape: add one, take two out — each changes its own line and nothing else");
    {
      const tag = TAGS.A, name = NAMES.A;
      const ids = await api.list(dir, tag);
      rec("the list the page keeps holds the block's entries and the dated one", ["infantry_weapons", "armored_car1", "fuel_refining", "nua_dated_tech"].every((x) => ids.includes(x)), ids);
      rec("…and not the commented-out one", !ids.includes("formation_flying"), ids);
      const r1 = await api.save(dir, tag, [...ids, "nua_probe_a"]);
      const t1 = hist(dir, name);
      const blk = firstTopBlock(A);
      const want1 = insertAtCloseLine(A, blk.close, "\tnua_probe_a = 1\n");
      rec("the save answers ok", r1.s === 200 && r1.b.ok === true, r1.b);
      rec("⭐ ADD: the file is the original plus that one line, before the block's closing brace", t1 === want1, { got: t1, want: want1 });
      rec("…the byte-order mark is kept", t1.charCodeAt(0) === 0xfeff, t1.charCodeAt(0));
      rec("…no entry was re-sorted, no comment lost, no blank line collapsed (the caption map is the original's)",
        JSON.stringify(captions(t1)) === JSON.stringify(captions(A)), { got: captions(t1), want: captions(A) });

      const r2 = await api.save(dir, tag, (await api.list(dir, tag)).filter((x) => x !== "armored_car1"));
      const t2 = hist(dir, name);
      const want2 = want1.replace("\tarmored_car1 = 1 #Fiat AB611 entered service in 1933\n", "");
      rec("⭐ REMOVE: armored_car1's line goes, with the note about it, and nothing else", r2.s === 200 && t2 === want2, { got: t2, want: want2 });
      rec("…and the notes on lines of their own above it now head the next entry, every other caption as it was",
        JSON.stringify(captions(t2)) === JSON.stringify(captions(A).filter((c) => !/^#Fiat/.test(c))
          .map((c) => c.replace(/ -> armored_car1$/, " -> gwtank"))), { got: captions(t2), was: captions(A) });

      const r3 = await api.save(dir, tag, (await api.list(dir, tag)).filter((x) => x !== "basic_train"));
      const t3 = hist(dir, name);
      const want3 = want2.replace("\tgwtank = 1\n\n\tbasic_train = 1\n\n", "\tgwtank = 1\n\n");
      rec("⭐ REMOVE between two blank lines: the line goes and ONE blank line stays", r3.s === 200 && t3 === want3, { got: t3, want: want3 });
      rec("…the three blank lines after the block are still three", /\n\}\n\n\n\nset_research_slots = 3\n/.test(t3), t3);
      rec("…the dated block is untouched", t3.endsWith("1939.1.1 = {\n\tset_technology = {\n\t\tnua_dated_tech = 1\n\t}\n}\n"), t3.slice(-80));
      rec("…and the response still names the dated tech it could not change", (r3.b.unmanagedTechs || []).includes("nua_dated_tech"), r3.b);
    }

    console.log("\n[B] CRLF, the finder's own fixture: the added line is CRLF too, and the notes stay");
    {
      const ids = await api.list(dir, TAGS.B);
      const r = await api.save(dir, TAGS.B, [...ids, "nua_probe_b"]);
      const t = hist(dir, NAMES.B);
      const want = insertAtCloseLine(B, firstTopBlock(B).close, "\tnua_probe_b = 1\r\n");
      rec("⭐ the file is the original plus one CRLF line", r.s === 200 && t === want, { got: t, want });
      rec("…with no lone LF anywhere", eolCounts(t).lf === 0, eolCounts(t));
      rec("…and `# --- infantry ---` / `# --- armour ---` still caption their entries", JSON.stringify(captions(t)) === JSON.stringify(captions(B)), captions(t));
    }

    console.log("\n[C] two top-level blocks (the Soviet Union's shape): an add goes into the first; the second keeps its warning");
    {
      const ids = await api.list(dir, TAGS.C);
      let r = await api.save(dir, TAGS.C, [...ids, "nua_probe_c"]);
      let t = hist(dir, NAMES.C);
      const want = C.replace("\tsynth_oil_experiments = 1\n}", "\tsynth_oil_experiments = 1\n\tnua_probe_c = 1\n}");
      rec("⭐ the added tech is the only change, in the first block", r.s === 200 && t === want, { got: t, want });
      rec("…the second block is byte-identical, warning included", t.includes(C.slice(C.indexOf("# Starting tech"))), t);
      r = await api.save(dir, TAGS.C, (await api.list(dir, TAGS.C)).filter((x) => x !== "tech_support"));
      t = hist(dir, NAMES.C);
      const want2 = want.replace("\ttech_support = 1\t\t\n", "");
      rec("⭐ removing a tech of the SECOND block takes only its line", r.s === 200 && t === want2, { got: t, want: want2 });
      rec("…and Paradox's warning is still on that block's opening line",
        /# Starting tech\nset_technology = \{ #WARNING: Do not just remove techs from here/.test(t), t);
      rec("…and the two blocks are still two (nothing folded)", (t.match(/(^|\n)set_technology/g) || []).length === 2, t);
    }

    console.log("\n[D] a commented-out block above the real one is not a block");
    {
      const ids = await api.list(dir, TAGS.D);
      const r0 = await api.save(dir, TAGS.D, ids);
      rec("a save that changes nothing leaves the file byte-identical", r0.s === 200 && hist(dir, NAMES.D) === D, hist(dir, NAMES.D));
      const r = await api.save(dir, TAGS.D, [...ids, "nua_probe_a"]);
      const t = hist(dir, NAMES.D);
      const want = D.replace("\tinfantry_weapons = 1\n}", "\tinfantry_weapons = 1\n\tnua_probe_a = 1\n}");
      rec("⭐ an add goes into the real block, and the comment is left as it was", r.s === 200 && t === want, { got: t, want });
    }

    console.log("\n[E] no top-level block: one is created, once");
    {
      const ids = await api.list(dir, TAGS.E);
      let r = await api.save(dir, TAGS.E, [...ids, "nua_probe_e"]);
      let t = hist(dir, NAMES.E);
      const want = E.replace("set_research_slots = 3\n\n", "set_research_slots = 3\n\nset_technology = {\n\tnua_probe_e = 1\n}\n\n");
      rec("⭐ a new block after the head's last line, and the dated block still follows as it did", r.s === 200 && t === want, { got: t, want });
      r = await api.save(dir, TAGS.E, [...(await api.list(dir, TAGS.E)), "nua_probe_f"]);
      t = hist(dir, NAMES.E);
      rec("…and a second add goes INTO it, not into a second block",
        t === want.replace("\tnua_probe_e = 1\n}", "\tnua_probe_e = 1\n\tnua_probe_f = 1\n}"), t);
      r = await api.save(dir, TAGS.E, (await api.list(dir, TAGS.E)).filter((x) => !/^nua_probe_/.test(x)));
      t = hist(dir, NAMES.E);
      // An emptied block is left in place. It grants nothing (the base game ships six empty ones, inside dated blocks: CAN, ITA,
      // KUR, NOR, SPR, TUR), and taking it out would leave a caption written above it captioning whatever follows.
      rec("…and taking both out takes their lines, and leaves the block", r.s === 200 && t === want.replace("\tnua_probe_e = 1\n", ""), t);
    }

    console.log("\n[G] no top-level block, and the head ends with a comment above the dated block (Millennium Dawn's ARA)");
    {
      const r = await api.save(dir, TAGS.G, [...(await api.list(dir, TAGS.G)), "nua_probe_a"]);
      const t = hist(dir, NAMES.G);
      const want = "capital = 7\n\nset_technology = {\n\tnua_probe_a = 1\n}\n#Uses default RSs\n2000.1.1 = {\n\tset_technology = {\n\t\tnua_dated_tech = 1\n\t}\n}\n";
      rec("⭐ the new block goes after the last line of code, and the comment stays above the block it captions", r.s === 200 && t === want, { got: t, want });
      rec("…the test's own reading of the rule agrees", withNewBlock(G, ["nua_probe_a"]) === want, withNewBlock(G, ["nua_probe_a"]));
      rec("…and the caption map is the original's", JSON.stringify(captions(t)) === JSON.stringify(captions(G)), captions(t));
    }

    console.log("\n[F] a block written on one line stays on one line");
    {
      let r = await api.save(dir, TAGS.F, [...(await api.list(dir, TAGS.F)), "nua_probe_f"]);
      let t = hist(dir, NAMES.F);
      rec("⭐ an add joins the line", r.s === 200 && t === "capital = 6\nset_technology = { infantry_weapons = 1 tech_support = 1 nua_probe_f = 1 }\n", t);
      r = await api.save(dir, TAGS.F, (await api.list(dir, TAGS.F)).filter((x) => x !== "tech_support"));
      t = hist(dir, NAMES.F);
      rec("…and a removal takes only the entry", r.s === 200 && t === "capital = 6\nset_technology = { infantry_weapons = 1 nua_probe_f = 1 }\n", t);
    }

    console.log("\n[set-country-tech, save-batch] the other two callers of the same writer");
    {
      const dir2 = mkMod({ [NAMES.A]: A });
      let r = await api.setOne(dir2, TAGS.A, "nua_probe_a", true);
      const want = insertAtCloseLine(A, firstTopBlock(A).close, "\tnua_probe_a = 1\n");
      rec("⭐ Research's \"start with this tech\": the original plus that one line", r.s === 200 && hist(dir2, NAMES.A) === want, { got: hist(dir2, NAMES.A), r: r.b });
      r = await api.setOne(dir2, TAGS.A, "nua_probe_a", false);
      rec("⭐ …and its Remove gives the original back, byte for byte", r.s === 200 && hist(dir2, NAMES.A) === A, hist(dir2, NAMES.A));
      const ids = await api.list(dir2, TAGS.A);
      r = await api.batch(dir2, TAGS.A, ids.filter((x) => x !== "gwtank"));
      rec("⭐ save-batch's countryTechIds: gwtank's line goes and nothing else",
        r.s === 200 && hist(dir2, NAMES.A) === A.replace("\tgwtank = 1\n", ""), { got: hist(dir2, NAMES.A), r: r.b });
    }

    // ── The corpora: every country file of the base game and of Millennium Dawn, each copied into one mod of the test's own
    // (read-only where they live). A file with a top-level block: add one tech, take it away again, then take out one of the
    // file's own. A file without one (the base game's PER, and 392 of Millennium Dawn's 393): add one tech, then take it away.
    for (const [label, HC, sample] of [["the base game", HAVE_GAME ? path.join(GAME, "history", "countries") : "", false], ["Millennium Dawn", MD_HISTORY, true]]) {
      console.log(`\n[corpus] every country file of ${label}`);
      if (!HC || !fs.existsSync(HC)) { console.log(`  SKIP — ${label} is not installed here, so none of its countries was tried`); continue; }
      const all = fs.readdirSync(HC).filter((f) => /\.txt$/i.test(f)).sort();
      const originals = Object.fromEntries(all.map((f) => [f, fs.readFileSync(path.join(HC, f), "utf8")]));
      const cdir = mkMod(originals);
      const t0 = Date.now();
      // Every file of the base game. Of Millennium Dawn's, whose requests cost four times as much (every save reads its
      // countries' many starting ideas), every tenth file and the first of each way a head can end (with a block or without,
      // the blank lines after it, a comment on its last line): 392 of its 393 have no block, in three such ways.
      const seen = new Set();
      const files = !sample ? all : all.filter((f, i) => {
        const t = originals[f].replace(/^﻿/, "");
        const dm = /(^|\n)[ \t]*\d{4}\.\d{1,2}\.\d{1,2}\s*=\s*\{/.exec(t);
        const head = t.slice(0, dm ? dm.index + dm[1].length : t.length);
        const lastLine = head.replace(/\s+$/, "").split("\n").pop();
        const key = JSON.stringify([!!firstTopBlock(originals[f]), head.slice(head.replace(/\s+$/, "").length), /^\s*#/.test(lastLine)]);
        const keep = i % 10 === 0 || !seen.has(key);
        seen.add(key);
        return keep;
      });
      const n = { block: 0, cut: 0, created: 0, other: [] };
      const bad = { add: [], back: [], cut: [], create: [], createBack: [] };
      for (const f of files) {
        const original = originals[f];
        const tag = f.slice(0, 3).toUpperCase();
        // Two files of one tag: only one of them is the country's, and which is the writer's business, not this check's.
        if (all.filter((g) => g.slice(0, 3).toUpperCase() === tag).length > 1) { n.other.push(f); continue; }
        const eol = original.includes("\r\n") ? "\r\n" : "\n";
        const blk = firstTopBlock(original);
        const ids = await api.list(cdir, tag);
        if (!blk) {
          const want = withNewBlock(original, ["nua_corpus_probe"]);
          if (want === null) { n.other.push(f); continue; }
          n.created++;
          await api.save(cdir, tag, [...ids, "nua_corpus_probe"]);
          if (hist(cdir, f) !== want) bad.create.push(f);
          await api.save(cdir, tag, ids);
          if (hist(cdir, f) !== want.replace("\tnua_corpus_probe = 1" + eol, "")) bad.createBack.push(f);
          continue;
        }
        // A first block that closes on a line it shares: [F] has that shape; the base game ships none.
        if (!/^[ \t]*$/.test(original.slice(original.lastIndexOf("\n", blk.close - 1) + 1, blk.close))) { n.other.push(f); continue; }
        n.block++;
        await api.save(cdir, tag, [...ids, "nua_corpus_probe"]);
        if (hist(cdir, f) !== insertAtCloseLine(original, blk.close, blk.indent + "nua_corpus_probe = 1" + eol)) bad.add.push(f);
        await api.save(cdir, tag, ids);
        if (hist(cdir, f) !== original) bad.back.push(f);
        // One of its own taken out: the first entry of the first block that has a line to itself.
        let at = blk.open + 1, cut = null;
        for (const l of original.slice(blk.open + 1, blk.close).split("\n")) {
          const code = l.replace(/#.*$/, "").replace(/\r$/, "");
          const mm = /^[ \t]*([A-Za-z0-9_@.\-]+)\s*=\s*[01]\s*$/.exec(code);
          if (mm && at > blk.open + 1 && ids.includes(mm[1])) { cut = { id: mm[1], start: at, end: at + l.length + 1 }; break; }
          at += l.length + 1;
        }
        if (!cut) continue;
        // An id the head grants twice goes everywhere the head grants it; such a file is not this check's shape.
        const b0 = original.charCodeAt(0) === 0xfeff ? 1 : 0;
        const dm = /(^|\n)[ \t]*\d{4}\.\d{1,2}\.\d{1,2}\s*=\s*\{/.exec(original.slice(b0));
        const headMask = original.slice(0, dm ? b0 + dm.index + dm[1].length : original.length)
          .replace(/"[^"\n]*"/g, (s) => " ".repeat(s.length)).replace(/#[^\n]*/g, (s) => " ".repeat(s.length));
        const esc = cut.id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        if ((headMask.match(new RegExp(`(^|[\\s{])${esc}\\s*=`, "g")) || []).length > 1) continue;
        n.cut++;
        // (the file is the original again, so the list is `ids` again)
        await api.save(cdir, tag, ids.filter((x) => x !== cut.id));
        let want = original.slice(0, cut.start) + original.slice(cut.end);
        // …and one blank line kept, where the line had a blank line on each side.
        const prevStart = want.lastIndexOf("\n", cut.start - 2) + 1;
        const nextEnd = want.indexOf("\n", cut.start);
        if (nextEnd !== -1 && !want.slice(prevStart, cut.start - 1).trim() && !want.slice(cut.start, nextEnd).trim()) {
          want = want.slice(0, cut.start) + want.slice(nextEnd + 1);
        }
        if (hist(cdir, f) !== want) bad.cut.push(f + ":" + cut.id);
      }
      console.log(`  ${files.length} files: ${n.block} with a top-level block (${n.cut} of them also had one of their own taken out), `
        + `${n.created} without one, ${n.other.length} of another shape${n.other.length ? " (" + n.other.slice(0, 5).join(", ") + ")" : ""}`
        + ` — ${((Date.now() - t0) / 1000).toFixed(1)} s`);
      rec(`${label}: nearly every file was one of the shapes checked (${n.other.length} of ${files.length} were not)`,
        n.block + n.created > 0 && n.other.length <= files.length * 0.02, n);
      rec(`⭐⭐ ${label}, ADD: the file is the original plus ONE line before the first block's closing brace (${n.block} files)`, bad.add.length === 0, bad.add.slice(0, 10));
      rec(`⭐⭐ ${label}: …and taking it away again gives the original back, byte for byte`, bad.back.length === 0, bad.back.slice(0, 10));
      rec(`⭐⭐ ${label}, REMOVE: taking out one of its own entries removes that line and nothing else (${n.cut} files)`, bad.cut.length === 0, bad.cut.slice(0, 10));
      rec(`⭐⭐ ${label}, no block yet: ADD makes one after the head's last line of code, and nothing else moves (${n.created} files)`, bad.create.length === 0, bad.create.slice(0, 10));
      rec(`${label}: …and taking it away again leaves only that block, emptied`, bad.createBack.length === 0, bad.createBack.slice(0, 10));
    }
    api.stop(); api = null;

    console.log("\n[back-out] with the old rebuild in place of the splice, the block is re-sorted and its notes are lost");
    {
      const built = controlApp([[
        "      head = spliceTopLevelTechBlocks(headRaw, stripped.spans, sorted, eol);",
        "      head = (() => { let h = headRaw; for (let i = stripped.spans.length - 1; i >= 1; i -= 1) h = h.slice(0, stripped.spans[i].start) + h.slice(stripped.spans[i].end);"
        + " const techBlock = \"set_technology = {\" + (first.trail || \"\") + \"\\n\" + sorted.map((id) => `\\t${id} = 1`).join(\"\\n\") + \"\\n}\";"
        + " return (h.slice(0, first.start) + techBlock + h.slice(first.end)).replace(/\\n{3,}/g, \"\\n\\n\"); })();"]]);
      if (built.error) rec("the control patched cleanly", false, built.error);
      else {
        const capi = await serve(built.createApp());
        try {
          const cdir = mkMod(allFixtures());
          const ids = await capi.list(cdir, TAGS.A);
          await capi.save(cdir, TAGS.A, [...ids, "nua_probe_a"]);
          const t = hist(cdir, NAMES.A);
          rec("…the control still writes the added tech (it is not just broken)", /\bnua_probe_a = 1/.test(t), t);
          rec("…and reproduces the damage: the trailing note and the section notes are gone, and the caption map moved",
            !/#Fiat AB611/.test(t) && !/# --- armour ---/.test(t) && JSON.stringify(captions(t)) !== JSON.stringify(captions(A)), t);
          await capi.save(cdir, TAGS.C, [...(await capi.list(cdir, TAGS.C)), "nua_probe_c"]);
          rec("…and folds the Soviet shape's second block into the first, losing Paradox's warning", !/#WARNING/.test(hist(cdir, NAMES.C)), hist(cdir, NAMES.C));
        } finally { capi.stop(); }
      }
    }

    console.log("\n[back-out] without the comment mask, the commented-out block is taken for the real one");
    {
      const built = controlApp([["      if (code[m.index] !== out[m.index]) continue;\n", ""]]);
      if (built.error) rec("the control patched cleanly", false, built.error);
      else {
        const capi = await serve(built.createApp());
        try {
          const cdir = mkMod({ [NAMES.D]: D });
          await capi.save(cdir, TAGS.D, [...(await capi.list(cdir, TAGS.D)), "nua_probe_a"]);
          const t = hist(cdir, NAMES.D);
          rec("…and the added tech is written INTO THE COMMENT, where the game never reads it",
            /# set_technology = \{[^\n]*nua_probe_a = 1/.test(t) && !/\tinfantry_weapons = 1\n\tnua_probe_a = 1\n\}/.test(t), t);
        } finally { capi.stop(); }
      }
    }

    console.log("\n[back-out] with a new block written after everything in the head, the comment closing the head captions it instead");
    {
      const built = controlApp([["    const last = maskPdxNonCode(head).search(/\\S\\s*$/);\n", "    const last = -1;\n"]]);
      if (built.error) rec("the control patched cleanly", false, built.error);
      else {
        const capi = await serve(built.createApp());
        try {
          const cdir = mkMod({ [NAMES.G]: G });
          await capi.save(cdir, TAGS.G, [...(await capi.list(cdir, TAGS.G)), "nua_probe_a"]);
          const t = hist(cdir, NAMES.G);
          rec("…the control still writes the block (it is not just broken)", /\nset_technology = \{\n\tnua_probe_a = 1\n\}\n/.test(t), t);
          rec("…and `#Uses default RSs` now sits above the new block, not the dated one", JSON.stringify(captions(t)) !== JSON.stringify(captions(G)), captions(t));
        } finally { capi.stop(); }
      }
    }

    if (fails.length) { console.log(""); fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
    console.log(`\n=== a starting tech edit changes only its own line: ${checks} checks, ${fails.length} failed ===`);
  } catch (e) {
    console.error("HARNESS ERROR", e && e.stack ? e.stack.split("\n").slice(0, 8).join("\n") : e);
    process.exitCode = 1;
  } finally {
    try { if (api) api.stop(); } catch (_) {}
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
    try { fs.rmSync(ENV, { recursive: true, force: true }); } catch (_) {}
  }
})();
