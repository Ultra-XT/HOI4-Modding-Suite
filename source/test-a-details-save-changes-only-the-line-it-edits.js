// #a-details-save-reformats-the-whole-history — ONE EDIT IN SAVE DETAILS CHANGES ONE LINE.
//
// Country Setup's Save Details (POST /api/history/save-country-details) ran its result through
// `out.replace(/\n{3,}/g, "\n\n").trim()` whenever any field changed: every run of blank lines in the file folded to
// one, and the blank lines at its top and end went. A Stability edit on the base game's Italy removed 22 blank lines
// as well as the old stability line; on Germany the blank line after the BOM went too. And a field the file did not
// have yet went in directly above the first dated block, so in Germany `set_stability = 0.71` landed between
// `# SETUP THE 1939 SCENARIO` and `1939.1.1 = {`, and that comment headed Nova's line. The head writers next door
// place their blocks above such a caption since #head-region-splits-the-date-caption; this writer never adopted it.
// Found in bug pass 3 (sweep-script-makers NE5).
//
// This test sends what public/country-setup.js saveCountryDetails sends — the details as the page loads them from
// GET /api/history/country-details, with the one field changed — and holds:
//   A. a Stability edit on a country that sets it only behind a DLC check adds exactly one line, directly under the
//      head's last line: the caption stays on its dated block, and the BOM, the blank line under it, the double blank
//      lines in the head and in the dated block, and the blank lines at the end are all still there;
//   B. the same on a CRLF copy: one line more, every line still CRLF;
//   B2. the same on a CRLF copy with one LF line: the new line is CRLF, the file's own ending, not one more LF line;
//   C. an edit of a value the file already has changes that line and nothing else;
//   D. a file with no dated block and no newline at its end (Millennium Dawn's shape) gains the line at its end and
//      still ends without one, its blank lines kept;
//   E. a file with no dated block and blank lines at its end keeps them after the new line;
//   F. a new politics block goes in above the caption too, in the file's own line ending;
//   G. the base game's country files whose first dated block has a caption, and those with the most runs of blank
//      lines (derived from the files, when the base game is installed), copied into the mod: a Stability edit
//      changes exactly one line, keeps the BOM and line endings, and leaves every caption on its block.
// Back-out controls: with the whole-file collapse put back, A to G fail; with insertAtStart writing above the date
// line as before, A, B, B2, F and G fail; with it writing a bare LF, B2 fails (on a file that is all CRLF, safeModWrite
// converts it anyway).
// No fixed port (listen(0)); every file is in this test's own mkdtemp folder, the base game a fixture of its own.
"use strict";
require("./testlib-own-app-data.js");
const fs = require("fs");
const os = require("os");
const path = require("path");

const T = fs.mkdtempSync(path.join(os.tmpdir(), "nova-details-one-line-"));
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

// The real base game, read-only, for G. Its files are copied into the mod; the server never sees this folder.
const REAL = "D:/SteamLibrary/steamapps/common/Hearts of Iron IV/history/countries";

const fails = [];
let checks = 0;
function rec(label, cond, detail) {
  checks++;
  if (cond) console.log("  ok   " + label);
  else {
    const why = detail === undefined ? "" : "  -> " + String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 1400);
    fails.push(label + why);
    console.log("  FAIL " + label + why);
  }
}
const BOM = "\ufeff";
const lf = (lines) => lines.join("\n");
const eolCounts = (t) => { let crlf = 0, lone = 0; for (let i = 0; i < t.length; i++) if (t[i] === "\n") { if (i > 0 && t[i - 1] === "\r") crlf++; else lone++; } return { crlf, lone }; };
// Where two texts differ, as whole lines: the lines of `a` that went and the lines of `b` that came.
function lineDiff(a, b) {
  const A = a.split("\n"), B = b.split("\n");
  let p = 0; while (p < A.length && p < B.length && A[p] === B[p]) p++;
  let s = 0; while (s < A.length - p && s < B.length - p && A[A.length - 1 - s] === B[B.length - 1 - s]) s++;
  return { at: p, removed: A.slice(p, A.length - s), added: B.slice(p, B.length - s) };
}

// Shaped on the base game's Germany: BOM, a blank line under it, stability only behind a DLC check, two blank lines and
// a caption above the first dated block, blank-line runs inside it and blank lines at the end.
const ORIG = BOM + lf([
  "",
  "capital = 64 # Berlin",
  "",
  "set_research_slots = 4",
  "",
  "",
  "set_convoys = 50",
  "if = {",
  "\tlimit = { has_dlc = \"Man the Guns\" }",
  "\tset_stability = 0.7 # was 0.75",
  "}",
  "else = {",
  "\tset_stability = 0.75",
  "}",
  "set_war_support = 0.3",
  "",
  "",
  "# SETUP THE 1939 SCENARIO",
  "1939.1.1 = {",
  "",
  "\tset_stability = 0.6",
  "",
  "",
  "\tadd_political_power = 50",
  "}",
  "",
  "",
  "",
]);
const CAPTION_ON_ITS_BLOCK = "# SETUP THE 1939 SCENARIO\n1939.1.1 = {";
const after = (text, anchorLine, newLine) => {
  const at = text.indexOf("\n" + anchorLine + "\n");
  if (at === -1) throw new Error("fixture has no line " + anchorLine);
  const cut = at + 1 + anchorLine.length;
  return text.slice(0, cut) + "\n" + newLine + text.slice(cut);
};

let modN = 0;
function makeMod(files) {
  const dir = path.join(process.env.HOI4_MODS_ROOT, `zzd_${++modN}`);
  write(path.join(dir, "descriptor.mod"), `version="1.0"\nname="ZZD ${modN}"\nsupported_version="1.*"\n`);
  const abs = {};
  for (const [name, text] of Object.entries(files)) abs[name] = write(path.join(dir, "history", "countries", name), text);
  return { dir, abs };
}

const { createApp } = require("./server.js");
const server = createApp().listen(0, "127.0.0.1", async () => {
  const BASE = `http://127.0.0.1:${server.address().port}`;
  const getJson = async (route) => (await fetch(BASE + route)).json();
  const post = async (route, body) => {
    const r = await fetch(BASE + route, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  // The body saveCountryDetails builds from what loadCountryDetails put into the boxes (public/country-setup.js): a box
  // showing a default sends null, a percentage box sends its whole number over 100, an empty convoys box null, the
  // politics and every ideology box as loaded. `edit` then changes what the modder typed.
  const pageDetails = async (mod, tag, ideologies) => {
    const r = await getJson(`/api/history/country-details?tag=${tag}&modPath=${encodeURIComponent(mod.dir)}`);
    const d = r.details;
    if (!d) throw new Error(`${tag}: the page would load no details (${JSON.stringify(r).slice(0, 200)})`);
    const pct = (v) => (v === null || v === undefined ? null : Math.round(v * 100) / 100);
    return {
      loaded: r,
      details: {
        researchSlots: d.researchSlots === null || d.researchSlots === undefined ? null : Math.round(d.researchSlots),
        stability: d.stability === null || d.stability === undefined ? null : pct(d.stability),
        warSupport: d.warSupport === null || d.warSupport === undefined ? null : pct(d.warSupport),
        convoys: d.convoys === null || d.convoys === undefined ? null : parseInt(String(d.convoys), 10),
        politics: {
          rulingParty: d.politics.rulingParty || "neutrality",
          electionsAllowed: d.politics.electionsAllowed || "no",
          lastElection: String(d.politics.lastElection || "").trim(),
          electionFrequency: d.politics.electionFrequency !== null && d.politics.electionFrequency !== undefined ? parseInt(String(d.politics.electionFrequency), 10) : 48,
        },
        popularities: Object.fromEntries(ideologies.map((id) => [id, d.popularities && d.popularities[id] !== undefined ? parseFloat(String(d.popularities[id])) : 0])),
      },
    };
  };
  const save = (mod, tag, details) => post("/api/history/save-country-details", { tag, modPath: mod.dir, details });
  const okSave = (r) => r.status === 200 && r.body && r.body.ok === true && r.body.unchanged === false;
  try {
    const ideo = await getJson("/api/ideologies");
    const IDEOLOGIES = ((ideo && ideo.ideologies) || []).map((i) => i.id).filter(Boolean);
    rec("(harness) the page's ideology boxes are known", IDEOLOGIES.length >= 4, ideo);

    console.log("\n[A] a Stability edit on a country that sets it only behind a DLC check");
    {
      const mod = makeMod({ "ZZA - Alpha.txt": ORIG });
      const p = await pageDetails(mod, "ZZA", IDEOLOGIES);
      rec("(fixture) the page shows the gated 70", p.details.stability === 0.7, p.details);
      const r = await save(mod, "ZZA", { ...p.details, stability: 0.71 });
      rec("the save answers ok and says it changed the file", okSave(r), r.body);
      const got = fs.readFileSync(mod.abs["ZZA - Alpha.txt"], "utf8");
      rec("exactly one line is added, directly under the head's last line, and every other byte is as it was",
        got === after(ORIG, "set_war_support = 0.3", "set_stability = 0.71"), lineDiff(ORIG, got));
      rec("the caption is still directly above its dated block", got.includes(CAPTION_ON_ITS_BLOCK), lineDiff(ORIG, got));
      rec("the BOM and the blank line under it are still there", got.startsWith(BOM + "\ncapital = 64"), JSON.stringify(got.slice(0, 20)));
      rec("the double blank line in the head is still there", got.includes("set_research_slots = 4\n\n\nset_convoys = 50"), lineDiff(ORIG, got));
      rec("the double blank line inside the dated block is still there", got.includes("\tset_stability = 0.6\n\n\n\tadd_political_power"), lineDiff(ORIG, got));
      rec("the blank lines at the end are still there", got.endsWith("}\n\n\n"), JSON.stringify(got.slice(-12)));
    }

    console.log("\n[B] the same on a CRLF copy");
    {
      const crlf = ORIG.replace(/\n/g, "\r\n");
      const mod = makeMod({ "ZZB - Bravo.txt": crlf });
      const p = await pageDetails(mod, "ZZB", IDEOLOGIES);
      const r = await save(mod, "ZZB", { ...p.details, stability: 0.71 });
      rec("the save answers ok", okSave(r), r.body);
      const got = fs.readFileSync(mod.abs["ZZB - Bravo.txt"], "utf8");
      const e = eolCounts(got), e0 = eolCounts(crlf);
      rec("every line is still CRLF, one more of them", e.lone === 0 && e.crlf === e0.crlf + 1, { before: e0, after: e });
      rec("…and it is the one line, in its place", got === after(ORIG, "set_war_support = 0.3", "set_stability = 0.71").replace(/\n/g, "\r\n"),
        lineDiff(crlf.replace(/\r\n/g, "\n"), got.replace(/\r\n/g, "\n")));
    }

    console.log("\n[B2] the same on a CRLF copy with one LF line in it");
    {
      // A file that already mixes them is written as it is (safeModWrite converts only a file that is all CRLF), so the new
      // line's own ending is the writer's: CRLF, the file's style, not one more LF pocket.
      const mixed = ORIG.replace(/\n/g, "\r\n").replace("\tadd_political_power = 50\r\n", () => "\tadd_political_power = 50\n");
      const mod = makeMod({ "ZZH - Hotel.txt": mixed });
      const p = await pageDetails(mod, "ZZH", IDEOLOGIES);
      const r = await save(mod, "ZZH", { ...p.details, stability: 0.71 });
      rec("the save answers ok", okSave(r), r.body);
      const got = fs.readFileSync(mod.abs["ZZH - Hotel.txt"], "utf8");
      const e = eolCounts(got), e0 = eolCounts(mixed);
      rec("the line goes in with a CRLF, and the one LF line is still the only one", e.lone === e0.lone && e.crlf === e0.crlf + 1, { before: e0, after: e });
      rec("…and it is the one line, in its place",
        got === after(ORIG, "set_war_support = 0.3", "set_stability = 0.71").replace(/\n/g, "\r\n").replace("\tadd_political_power = 50\r\n", () => "\tadd_political_power = 50\n"),
        lineDiff(mixed.replace(/\r\n/g, "\n"), got.replace(/\r\n/g, "\n")));
    }

    console.log("\n[C] an edit of a value the file has changes that line only");
    {
      const mod = makeMod({ "ZZC - Charlie.txt": ORIG });
      const p = await pageDetails(mod, "ZZC", IDEOLOGIES);
      rec("(fixture) the page shows the file's war support", p.details.warSupport === 0.3, p.details);
      const r = await save(mod, "ZZC", { ...p.details, warSupport: 0.35 });
      rec("the save answers ok", okSave(r), r.body);
      const got = fs.readFileSync(mod.abs["ZZC - Charlie.txt"], "utf8");
      rec("only the war support line changed", got === ORIG.replace("\nset_war_support = 0.3\n", () => "\nset_war_support = 0.35\n"), lineDiff(ORIG, got));
    }

    console.log("\n[D] no dated block and no newline at the end (Millennium Dawn's shape)");
    {
      const text = "capital = 5\n\n\nset_convoys = 10";
      const mod = makeMod({ "ZZE - Echo.txt": text });
      const p = await pageDetails(mod, "ZZE", IDEOLOGIES);
      rec("(fixture) the Stability box shows a default, so the page sends null", p.details.stability === null, p.details);
      const r = await save(mod, "ZZE", { ...p.details, stability: 0.51 });
      rec("the save answers ok", okSave(r), r.body);
      const got = fs.readFileSync(mod.abs["ZZE - Echo.txt"], "utf8");
      rec("the line goes at the end, the blank lines stay, and the file still ends without a newline",
        got === text + "\nset_stability = 0.51", JSON.stringify(got));
    }

    console.log("\n[E] no dated block, blank lines at the end");
    {
      const text = "capital = 5\nset_convoys = 10\n\n\n";
      const mod = makeMod({ "ZZF - Foxtrot.txt": text });
      const p = await pageDetails(mod, "ZZF", IDEOLOGIES);
      const r = await save(mod, "ZZF", { ...p.details, stability: 0.51 });
      rec("the save answers ok", okSave(r), r.body);
      const got = fs.readFileSync(mod.abs["ZZF - Foxtrot.txt"], "utf8");
      rec("the line goes under the last line, and the blank lines stay at the end",
        got === "capital = 5\nset_convoys = 10\nset_stability = 0.51\n\n\n", JSON.stringify(got));
    }

    console.log("\n[F] a new politics block on a CRLF file with a caption");
    {
      const crlf = ORIG.replace(/\n/g, "\r\n");
      const mod = makeMod({ "ZZG - Golf.txt": crlf });
      const p = await pageDetails(mod, "ZZG", IDEOLOGIES);
      rec("(fixture) the page shows no politics of the country's own", p.details.politics.rulingParty === "neutrality", p.details.politics);
      const r = await save(mod, "ZZG", { ...p.details, politics: { ...p.details.politics, rulingParty: "democratic" } });
      rec("the save answers ok", okSave(r), r.body);
      const got = fs.readFileSync(mod.abs["ZZG - Golf.txt"], "utf8");
      const want = after(ORIG, "set_war_support = 0.3", "set_politics = {\n\truling_party = democratic\n}").replace(/\n/g, "\r\n");
      rec("the block goes under the head's last line, above the caption, every line CRLF", got === want,
        lineDiff(crlf.replace(/\r\n/g, "\n"), got.replace(/\r\n/g, "\n")));
    }

    console.log("\n[G] the base game's countries, copied into the mod");
    if (!fs.existsSync(REAL)) {
      console.log("  ..   the base game is not installed here: A-F above still hold the rule on fixtures");
    } else {
      // Derived from the files: every country whose first dated block has a comment directly above it, or one blank line
      // above it (Czechoslovakia's shape), and the ten with the most runs of two or more blank lines.
      const all = fs.readdirSync(REAL).filter((f) => /^[A-Z][A-Z0-9]{2} .*\.txt$/i.test(f)).sort();
      const captioned = [], runs = [];
      for (const f of all) {
        const t = fs.readFileSync(path.join(REAL, f), "utf8").replace(/\r\n/g, "\n");
        const m = /(^|\n)[ \t]*\d{4}\.\d{1,2}\.\d{1,2}\s*=\s*\{/.exec(t);
        if (m) {
          const above = t.slice(0, m.index + (m[1] ? m[1].length : 0)).split("\n").slice(-4, -1);
          const last = above[above.length - 1] || "", prev = above[above.length - 2] || "";
          if (last.trim().startsWith("#") || (!last.trim() && prev.trim().startsWith("#"))) captioned.push(f);
        }
        runs.push([f, (t.match(/\n[ \t]*\n[ \t]*\n/g) || []).length]);
      }
      runs.sort((a, b) => b[1] - a[1]);
      const picked = [...new Set([...captioned, ...runs.slice(0, 10).map(([f]) => f)])];
      rec(`(corpus) ${captioned.length} countries caption their first dated block, and the ten most blank-line runs are found`,
        captioned.length >= 5 && runs[0][1] >= 5, { captioned, top: runs.slice(0, 10) });
      const files = {};
      for (const f of picked) files[f] = fs.readFileSync(path.join(REAL, f), "utf8");
      const mod = makeMod(files);
      const bad = [];
      for (const f of picked) {
        const tag = f.slice(0, 3).toUpperCase();
        const before = files[f];
        let p;
        try { p = await pageDetails(mod, tag, IDEOLOGIES); } catch (e) { bad.push({ f, why: e.message }); continue; }
        const shown = Math.round((p.details.stability === null ? (p.loaded.defaults && p.loaded.defaults.stability) || 0.5 : p.details.stability) * 100);
        const r = await save(mod, tag, { ...p.details, stability: (shown >= 100 ? shown - 1 : shown + 1) / 100 });
        const got = fs.readFileSync(mod.abs[f], "utf8");
        const d = lineDiff(before.replace(/\r\n/g, "\n"), got.replace(/\r\n/g, "\n"));
        const one = d.added.length === 1 && d.removed.length <= 1 && /^\s*set_stability = /.test(d.added[0]);
        const keptBom = (before.charCodeAt(0) === 0xfeff) === (got.charCodeAt(0) === 0xfeff);
        const e0 = eolCounts(before), e1 = eolCounts(got);
        const keptEol = (e0.crlf > 0) === (e1.crlf > 0) && (e0.lone > 0) === (e1.lone > 0);
        // The two lines directly above the first date line — the caption, or the caption and its blank line — are the
        // ones that were there before.
        const twoAbove = (t) => {
          const u = t.replace(/\r\n/g, "\n");
          const m = /(^|\n)[ \t]*\d{4}\.\d{1,2}\.\d{1,2}\s*=\s*\{/.exec(u);
          return m ? u.slice(0, m.index + (m[1] ? m[1].length : 0)).split("\n").slice(-3, -1) : [];
        };
        const keptCaption = !captioned.includes(f) || JSON.stringify(twoAbove(before)) === JSON.stringify(twoAbove(got));
        if (!okSave(r) || !one || !keptBom || !keptEol || !keptCaption) bad.push({ f, status: r.status, body: r.body, diff: { at: d.at, removed: d.removed.slice(0, 3), added: d.added.slice(0, 3), n: [d.removed.length, d.added.length] }, keptBom, keptEol, keptCaption });
      }
      rec(`a Stability edit changes exactly one line in each of the ${picked.length}, keeps its BOM and line endings, and leaves each caption on its block`,
        bad.length === 0, bad.slice(0, 4));
    }

    console.log(`\n=== a details save changes only the line it edits: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) {
      fails.forEach((f) => console.log("   FAILED: " + f));
      // …and every failed check on one line, last: the runner shows only the last lines of a failing file.
      console.log("   FAILED CHECKS: " + fails.map((f) => f.split("  -> ")[0]).join("  |  "));
      process.exitCode = 1;
    }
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
