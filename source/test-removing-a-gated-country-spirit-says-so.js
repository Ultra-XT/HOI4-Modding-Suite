// #gated-spirit-remove-is-a-silent-no-op — COUNTRY SETUP LISTED SPIRITS ITS REMOVE COULD NOT TAKE OUT.
//
// /api/history/country-spirits — the list Country Setup draws — scans EVERY `add_ideas` block in the
// pre-date region with no brace-depth check, so it lists spirits sitting inside a DLC gate such as
// `if = { limit = { has_dlc = "Arms Against Tyranny" } add_ideas = { … } }`. The writer
// setIdeaInHistoryText is depth-checked on purpose (#spirit-lands-inside-the-dlc-gate) and returns the text
// untouched for such an id, so POST /api/history/set-startup {active:false} answered
// {ok:true, unchanged:true} and wrote nothing.
//
// No client anywhere reads `unchanged`. public/country-setup.js only checks `noop`, which is set by the
// "your mod does not own this country" branch and therefore NOT set here — so the page advanced
// savedSpirits, announced "Country details saved successfully!", reloaded, and the spirit was still there
// with nothing saying why. public/owner-bridge.js counted it as written and dropped the tag from `loaded`.
//
// Measured across the six installed corpora: 101 country history files declare 535 spirits this way —
// vanilla alone 45 files / 181 spirits (ARG, AST, AUS, BRA, BUL, SWE, …).
//
// Refusing to edit inside the gate is still the right behaviour; being silent about it is not. The refusal
// now goes out on `refWarning`, the channel public/loading-overlay.js already drains for every write.
//
// What must NOT change is pinned below: a top-level add and a top-level remove still write, and neither
// they nor a genuinely empty no-op (re-adding a spirit that is already there, removing one that was never
// there) may produce a warning.
//
// #second-top-level-add-ideas — A SPIRIT IN ANOTHER TOP-LEVEL BLOCK IS NOT BEHIND A CONDITION.
//
// The writer edits only the FIRST depth-zero add_ideas before the first dated block. The base game's Italy grants
// ITA_iri_fake_ns and ITA_re_fake_ns from a second one (line 494; its first is at line 34), and Japan does the same,
// so their Remove changed nothing too — and the note said the spirit "sits inside a conditional block", which is
// false. The note now names the line the spirit is on and the line the first block opens on. Pinned on a fixture of
// Italy's shape, and on every such spirit of the installed base game, found by a line scan of this file's own and
// read through HOI4_ROOT, read-only (said to be skipped when the game is not installed or ships none). A message
// fix only: the writer is unchanged, and an addition still goes into the first block.
//
// Binds port 0 (the OS picks it), so it claims none. Its app data (testlib-own-app-data.js, loaded first), home, game
// user folder, Documents, mods folder and an empty Workshop are temp folders of its own, and its back-out controls are
// compiled in memory, so no patched copy of server.js is written into the tree.
"use strict";
require("./testlib-own-app-data.js"); // FIRST: before anything of Nova's decides where its app data is
const fs = require("fs");
const os = require("os");
const path = require("path");
const Module = require("module");

const GAME = "D:/SteamLibrary/steamapps/common/Hearts of Iron IV";
const HAVE_GAME = fs.existsSync(path.join(GAME, "hoi4.exe")) && fs.existsSync(path.join(GAME, "history", "countries"));
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-gatedspirit-"));
const ENV = fs.mkdtempSync(path.join(os.tmpdir(), "nova-gatedspirit-env-"));
// Without the game, a folder holding a stand-in hoi4.exe (what marks a game folder) so HOI4_ROOT is honoured, and
// NOVA_TEST_GAME_DETECTION keeps the server from looking for a game anywhere else on the machine.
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
    console.log("  FAIL " + label + "  -> " + String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700));
  }
}

// A back-out control: server.js with `pairs` applied, compiled in memory beside the real one (its requires resolve
// from this folder), in the file's own line endings.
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

// A country whose ONLY pre-date add_ideas sits inside a DLC gate — the shape 101 shipped history files use.
const GATED = [
  "capital = 1",
  "",
  "if = {",
  "\tlimit = { has_dlc = \"Arms Against Tyranny\" }",
  "\tadd_ideas = {",
  "\t\tnua_gated_spirit",
  "\t\tnua_gated_second",
  "\t}",
  "}",
  "",
  "set_research_slots = 3",
  ""].join("\n");

// Italy's shape (history/countries/ITA - Italy.txt): a gated add_ideas, the first top-level block, other statements,
// then a SECOND top-level block just above the 1939.1.1 block that takes its spirits away again — with a comment
// naming one of them first, which is not where it is.
const SECOND = [
  "capital = 1",
  "",
  "if = {",
  "\tlimit = { has_dlc = \"By Blood Alone\" }",
  "\tadd_ideas = { nua_gated_third }",
  "}",
  "",
  "add_ideas = {",
  "\tnua_first_one",
  "\tnua_first_two",
  "}",
  "",
  "set_research_slots = 3",
  "# nua_second_spirit is granted below; this comment is not where it is",
  "add_ideas = {",
  "\tnua_second_spirit",
  "\tnua_second_other",
  "}",
  "",
  "1939.1.1 = {",
  "\tremove_ideas = {",
  "\t\tnua_second_spirit",
  "\t\tnua_second_other",
  "\t}",
  "}",
  ""].join("\n");

let seq = 0;
function mkMod(body, name = "NUA - Nova.txt") {
  const dir = path.join(ROOT, "m" + (++seq));
  fs.mkdirSync(path.join(dir, "history", "countries"), { recursive: true });
  fs.writeFileSync(path.join(dir, "descriptor.mod"), 'name="m"\nsupported_version="1.19.*"\n', "utf8");
  if (Buffer.isBuffer(body)) fs.writeFileSync(path.join(dir, "history", "countries", name), body);
  else fs.writeFileSync(path.join(dir, "history", "countries", name), body, "utf8");
  return dir;
}
const histPath = (dir, name = "NUA - Nova.txt") => path.join(dir, "history", "countries", name);
const histOf = (dir, name) => fs.readFileSync(histPath(dir, name), "utf8");
const bytesOf = (dir, name) => fs.readFileSync(histPath(dir, name));

// Depth of the first occurrence of `needle`, counted the way the game reads the file.
function depthOf(text, needle) {
  const at = text.indexOf(needle);
  if (at === -1) return -1;
  let d = 0;
  for (let i = 0; i < at; i++) {
    const c = text[i];
    if (c === "#") { while (i < text.length && text[i] !== "\n") i++; continue; }
    if (c === '"') { i++; while (i < text.length && text[i] !== '"') { if (text[i] === "\\") i++; i++; } continue; }
    if (c === "{") d++;
    else if (c === "}") d = Math.max(0, d - 1);
  }
  return d;
}

// The ids a country history grants from a top-level add_ideas block OTHER than the first, before its first dated block,
// with the line each is on and the line the first block opens on. A LINE scan, not the server's character walk: the
// code of each line (comment cut off, a quoted string emptied), the block opener at depth zero at the start of a line.
function laterTopLevelIds(text) {
  const lines = text.replace(/^\uFEFF/, "").split("\n");
  const out = [];
  let depth = 0, blocks = 0, inLater = false, firstLine = 0;
  for (let n = 0; n < lines.length; n++) {
    let code = "";
    for (let i = 0, q = false; i < lines[n].length; i++) {
      const c = lines[n][i];
      if (q) { if (c === '"') q = false; continue; }
      if (c === '"') { q = true; code += '""'; continue; }
      if (c === "#") break;
      code += c;
    }
    if (depth === 0 && /^\s*\d{4}\.\d{1,2}\.\d{1,2}\s*=\s*\{/.test(code)) break;
    let rest = code;
    if (depth === 0) {
      const m = /^\s*add_ideas\s*=\s*\{/i.exec(code);
      if (m) {
        blocks++;
        if (blocks === 1) firstLine = n + 1;
        inLater = blocks > 1;
        rest = code.slice(m[0].length);
        depth = 1;
      }
    }
    let seg = "";
    const flush = () => { for (const t of seg.split(/\s+/).filter(Boolean)) out.push({ id: t, line: n + 1, firstLine }); seg = ""; };
    for (const c of rest) {
      if (c === "{") { depth++; continue; }
      if (c === "}") { depth = Math.max(0, depth - 1); if (depth === 0 && inLater) { flush(); inLater = false; } continue; }
      if (depth === 1 && inLater) seg += c;
    }
    if (inLater) flush();
  }
  return out;
}

function serve(app) {
  return new Promise((resolve, reject) => {
    const s = app.listen(0, "127.0.0.1", () => {
      const base = `http://127.0.0.1:${s.address().port}`;
      resolve({
        // EXACTLY the body public/country-setup.js flushStagedStartup builds.
        spirit: (dir, itemId, active, tag = "NUA") => fetch(`${base}/api/history/set-startup`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tag, itemId, itemType: "spirit", active, modPath: dir }),
        }).then(async (r) => ({ s: r.status, b: await r.json().catch(() => ({})) })),
        // EXACTLY the request public/country-setup.js loadCountrySpirits makes.
        list: (dir, tag = "NUA") => {
          const qs = new URLSearchParams({ tag });
          if (dir) qs.set("modPath", dir);
          return fetch(`${base}/api/history/country-spirits?${qs}`).then((r) => r.json());
        },
        stop: () => { try { s.closeAllConnections(); } catch (_) {} s.close(); },
      });
    });
    s.on("error", reject);
  });
}
const warnOf = (r) => String((r && r.b && r.b.refWarning) || "");

(async () => {
  let api = null;
  try {
    api = await serve(createApp());

    console.log("\n[the fixture really has the property] the spirit is gated, and the LIST still offers it");
    const dir = mkMod(GATED);
    rec("the fixture declares the spirit BELOW depth zero", depthOf(histOf(dir), "nua_gated_spirit") === 2,
      { depth: depthOf(histOf(dir), "nua_gated_spirit") });
    rec("…and the file has no top-level add_ideas at all",
      depthOf(histOf(dir), "add_ideas") === 1, histOf(dir));
    const l0 = await api.list(dir);
    rec("Country Setup's list offers it anyway", Array.isArray(l0.spirits) && l0.spirits.includes("nua_gated_spirit"), l0);
    rec("…from a file the mod owns, so the `noop` branch the client already handles cannot fire",
      l0.inMod === true, l0);

    console.log("\n[the defect] Remove writes nothing — and now says so");
    const before = bytesOf(dir);
    const r = await api.spirit(dir, "nua_gated_spirit", false);
    const after = bytesOf(dir);
    rec("the remove still answers ok (it is a refusal, not a failure)", r.s === 200 && r.b && r.b.ok === true, r.b);
    rec("…the file is byte-identical, so nothing was removed", before.equals(after), "the file moved");
    rec("…and the spirit is still on disk", /nua_gated_spirit/.test(histOf(dir)), histOf(dir));
    rec("…`noop`, the only flag the client reads, is NOT set", !(r.b && r.b.noop), r.b);
    rec("THE FIX: the reply carries a warning", warnOf(r).length > 0, r.b);
    rec("…that names the spirit", warnOf(r).includes("nua_gated_spirit"), warnOf(r));
    rec("…says nothing was removed", /nothing was removed/i.test(warnOf(r)), warnOf(r));
    rec("…names the file to open", warnOf(r).includes("NUA - Nova.txt"), warnOf(r));
    rec("…and points at the line the spirit is actually on",
      warnOf(r).includes("(line " + (histOf(dir).slice(0, histOf(dir).indexOf("nua_gated_spirit")).split("\n").length) + ")"),
      warnOf(r));
    rec("…on `refWarning`, the field public/loading-overlay.js drains",
      /body\.refWarning/.test(fs.readFileSync(path.join(__dirname, "public", "loading-overlay.js"), "utf8")),
      "loading-overlay.js no longer reads refWarning — the note has nowhere to appear");

    console.log("\n[must not change] a real write still happens, and stays quiet");
    const bAdd = bytesOf(dir);
    const rAdd = await api.spirit(dir, "nua_top_spirit", true);
    const aAdd = bytesOf(dir);
    rec("adding a spirit still writes", rAdd.b && rAdd.b.ok === true && !bAdd.equals(aAdd), rAdd.b);
    rec("…at top level", depthOf(histOf(dir), "nua_top_spirit") === 1, histOf(dir));
    rec("…with no warning", warnOf(rAdd) === "", warnOf(rAdd));
    const rDel = await api.spirit(dir, "nua_top_spirit", false);
    rec("removing a top-level spirit still writes", rDel.b && rDel.b.ok === true && !/nua_top_spirit/.test(histOf(dir)), histOf(dir));
    rec("…with no warning", warnOf(rDel) === "", warnOf(rDel));

    console.log("\n[must not change] the gated one still warns once a top-level block exists");
    const r2 = await api.spirit(dir, "nua_gated_second", false);
    rec("…still refused", r2.b && r2.b.unchanged === true && /nua_gated_second/.test(histOf(dir)), r2.b);
    rec("…and still explains itself", warnOf(r2).includes("nua_gated_second"), warnOf(r2));
    rec("…as a conditional block, which it is", /conditional block/.test(warnOf(r2)) && !/another top-level/.test(warnOf(r2)), warnOf(r2));

    console.log("\n[must not change] an honestly empty no-op must stay silent");
    const dirTop = mkMod("capital = 1\n\nadd_ideas = {\n\texisting_spirit\n}\n\nset_research_slots = 3\n");
    const rDup = await api.spirit(dirTop, "existing_spirit", true);
    rec("re-adding a spirit that is already there changes nothing", rDup.b && rDup.b.unchanged === true, rDup.b);
    rec("…and says nothing (the user asked to ADD, and it IS granted)", warnOf(rDup) === "", warnOf(rDup));
    const rMissing = await api.spirit(dirTop, "never_here", false);
    rec("removing a spirit the file never had changes nothing", rMissing.b && rMissing.b.unchanged === true, rMissing.b);
    rec("…and says nothing", warnOf(rMissing) === "", warnOf(rMissing));

    console.log("\n[must not change] a spirit only inside a DATED block is neither listed nor warned about");
    const dirDate = mkMod("capital = 1\n\n1939.1.1 = {\n\tadd_ideas = { late_spirit }\n}\n");
    const lDate = await api.list(dirDate);
    rec("the list does not offer it", !(lDate.spirits || []).includes("late_spirit"), lDate);
    const rDate = await api.spirit(dirDate, "late_spirit", false);
    rec("…and removing it produces no warning about a gate", warnOf(rDate) === "", warnOf(rDate));

    console.log("\n[must not change] the other item types are untouched");
    const rDec = await api.spirit(dirTop, "existing_spirit", false); // real removal, to leave the file clean
    rec("the real removal still works", rDec.b && rDec.b.ok === true && !/existing_spirit/.test(histOf(dirTop)), histOf(dirTop));

    console.log("\n[#second-top-level-add-ideas] a spirit in ANOTHER top-level add_ideas block: the note says so, and where");
    const dir2 = mkMod(SECOND);
    const want = laterTopLevelIds(histOf(dir2));
    rec("the fixture has the property: two spirits in a second top-level block, by this file's own line scan",
      JSON.stringify(want.map((w) => [w.id, w.line, w.firstLine])) === JSON.stringify([["nua_second_spirit", 16, 8], ["nua_second_other", 17, 8]]), want);
    rec("…at depth one, where a top-level block's ids sit", depthOf(histOf(dir2), "\tnua_second_spirit") === 1,
      { depth: depthOf(histOf(dir2), "\tnua_second_spirit") });
    const l2 = await api.list(dir2);
    rec("Country Setup's list offers both, each with a Remove", want.every((w) => (l2.spirits || []).includes(w.id)) && l2.inMod === true, l2);
    for (const w of want) {
      const b2 = bytesOf(dir2);
      const rw = await api.spirit(dir2, w.id, false);
      const warn = warnOf(rw);
      rec(`${w.id}: the remove still answers ok and writes nothing (the writer is unchanged)`,
        rw.s === 200 && rw.b && rw.b.ok === true && rw.b.unchanged === true && !rw.b.noop && b2.equals(bytesOf(dir2)), rw.b);
      rec("…⭐ the note says it is in another top-level add_ideas block", /another top-level add_ideas block/.test(warn), warn);
      rec("…⭐ and no longer that it sits inside a conditional block", !/conditional/i.test(warn), warn);
      rec("…names the spirit and the file, and says nothing was removed",
        warn.includes(`"${w.id}"`) && warn.includes("NUA - Nova.txt") && /nothing was removed/.test(warn), warn);
      rec(`…⭐ points at the line it is on (${w.line}), not the comment that names it`, warn.includes(`(line ${w.line})`), warn);
      rec(`…and at the line the first block opens on (${w.firstLine})`, warn.includes(`(line ${w.firstLine})`), warn);
    }
    const rg3 = await api.spirit(dir2, "nua_gated_third", false);
    rec("a spirit behind a real gate in the same file still gets the gated note",
      rg3.b && rg3.b.unchanged === true && /conditional block/.test(warnOf(rg3)) && !/another top-level/.test(warnOf(rg3)), warnOf(rg3));
    const rAdd2 = await api.spirit(dir2, "nua_added", true);
    const t2 = histOf(dir2);
    rec("an addition still goes into the FIRST top-level block, quietly",
      rAdd2.b && rAdd2.b.ok === true && warnOf(rAdd2) === "" && t2.indexOf("nua_added") > t2.indexOf("nua_first_two") && t2.indexOf("nua_added") < t2.indexOf("set_research_slots"),
      { b: rAdd2.b, text: t2.slice(0, 260) });
    const rFirst = await api.spirit(dir2, "nua_first_one", false);
    rec("…and a remove from the first block still writes, quietly",
      rFirst.b && rFirst.b.ok === true && !rFirst.b.unchanged && !/nua_first_one/.test(histOf(dir2)) && warnOf(rFirst) === "",
      { b: rFirst.b, warn: warnOf(rFirst) });

    console.log("\n[#second-top-level-add-ideas] every such spirit of the installed base game (found by the line scan, read-only)");
    if (!HAVE_GAME) {
      console.log("  SKIP — the base game is not installed at " + GAME + ", so no shipped country was tried");
    } else {
      const HC = path.join(GAME, "history", "countries");
      const found = [];
      for (const f of fs.readdirSync(HC).filter((x) => /\.txt$/i.test(x)).sort()) {
        for (const w of laterTopLevelIds(fs.readFileSync(path.join(HC, f), "utf8"))) found.push(Object.assign({ file: f, tag: f.slice(0, 3).toUpperCase() }, w));
      }
      if (!found.length) {
        console.log("  SKIP — the installed base game ships no country with a spirit in a second top-level add_ideas block");
      } else {
        console.log(`  ..   found ${found.length} (measured on 1.20: Italy's two, Japan's two): ` + found.map((w) => `${w.tag}:${w.id}@${w.line}`).join(", "));
        for (const w of found) {
          const dirG = mkMod(fs.readFileSync(path.join(HC, w.file)), w.file);
          const lg = await api.list(dirG, w.tag);
          const bg = bytesOf(dirG, w.file);
          const rgm = await api.spirit(dirG, w.id, false, w.tag);
          const warn = warnOf(rgm);
          rec(`${w.tag} ${w.id}: listed; the remove writes nothing; the note names line ${w.line} of another top-level block and line ${w.firstLine}, not a condition`,
            (lg.spirits || []).includes(w.id) && rgm.b && rgm.b.ok === true && rgm.b.unchanged === true && bg.equals(bytesOf(dirG, w.file)) &&
            /another top-level add_ideas block/.test(warn) && !/conditional/i.test(warn) && warn.includes(`(line ${w.line})`) &&
            warn.includes(`(line ${w.firstLine})`) && warn.includes(w.file),
            { listed: (lg.spirits || []).includes(w.id), b: rgm.b, warn });
        }
      }
    }
    api.stop(); api = null;

    console.log("\n[back-out] with the note suppressed, the remove goes silent again");
    {
      const built = controlApp([[
        "        if (!active && itemType === \"spirit\" && isIdeaActiveInHistory(content, itemId)) {",
        "        if (false && !active && itemType === \"spirit\" && isIdeaActiveInHistory(content, itemId)) {"]]);
      if (built.error) rec("the control patched cleanly", false, built.error);
      else {
        const capi = await serve(built.createApp());
        try {
          const cdir = mkMod(GATED);
          const cl = await capi.list(cdir);
          rec("…the control fixture is still offered by the list", (cl.spirits || []).includes("nua_gated_spirit"), cl);
          const cb = bytesOf(cdir);
          const c = await capi.spirit(cdir, "nua_gated_spirit", false);
          rec("…the control still answers ok:true", c.b && c.b.ok === true, c.b);
          rec("…still writes nothing", cb.equals(bytesOf(cdir)), "the control's file moved");
          rec("…and reproduces the SILENT no-op — no warning at all", warnOf(c) === "",
            "the back-out still warned, so the change under test is not what produces the warning");
          // …while the control CAN still speak on that channel, so "no warning" is a real measurement.
          const cAdd = await capi.spirit(cdir, "nua_top_spirit", true);
          rec("…and the control's write path still works (it is not just broken)",
            cAdd.b && cAdd.b.ok === true && /nua_top_spirit/.test(histOf(cdir)), cAdd.b);
        } finally { capi.stop(); }
      }
    }

    console.log("\n[back-out] #second-top-level-add-ideas — without the later-block check, the note calls it a condition again");
    {
      const built = controlApp([[
        "          const later = laterTopLevelAddIdeasHolding(content, itemId);",
        "          const later = null;"]]);
      if (built.error) rec("the control patched cleanly", false, built.error);
      else {
        const capi = await serve(built.createApp());
        try {
          const cdir = mkMod(SECOND);
          const cb = bytesOf(cdir);
          const c = await capi.spirit(cdir, "nua_second_spirit", false);
          rec("…the control still refuses: ok, nothing written", c.b && c.b.ok === true && c.b.unchanged === true && cb.equals(bytesOf(cdir)), c.b);
          rec("…and reproduces the FALSE note: a conditional block, and no other top-level block named",
            /conditional block/.test(warnOf(c)) && !/another top-level/.test(warnOf(c)),
            "the back-out did not say 'conditional', so the change under test is not what fixes the note");
        } finally { capi.stop(); }
      }
    }

    // The failures first and the count last, so the tail a runner shows always carries the count.
    if (fails.length) { console.log(""); fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
    console.log(`\n=== gated country spirit remove says so: ${checks} checks, ${fails.length} failed ===`);
  } catch (e) {
    console.error("HARNESS ERROR", e && e.stack ? e.stack.split("\n").slice(0, 8).join("\n") : e);
    process.exitCode = 1;
  } finally {
    try { if (api) api.stop(); } catch (_) {}
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
    try { fs.rmSync(ENV, { recursive: true, force: true }); } catch (_) {}
  }
})();
