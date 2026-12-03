// #save-details-says-politics-was-not-saved-when-nobody-touched-it — SAVE DETAILS SAYS POLITICS WAS LEFT ALONE ONLY
// WHEN THE MODDER CHANGED IT.
//
// Country Setup sends politics and party popularity on every Save Details, as the page loaded them. For a country that
// sets them only inside a dated or conditional block — 385 of Millennium Dawn's 393 countries (inside 2000.1.1), 10 of
// the base game's, Brazil's behind a DLC `if` — the writer refuses to edit them, and it refused before asking whether they
// had been edited at all. So every Save Details on those countries, with no edit or only a Stability edit, answered "Saved
// — but 2 things were left alone": "Politics was NOT saved…" and "Party popularity was NOT saved…" (the base game's CHI,
// ETH, ROM and SPR only the second, "one thing"). Measured on no-edit saves sent as the page sends them. The note also called
// Brazil's DLC `if` a dated block. Found in bug pass 3 (sweep-script-makers NE8). Two more things the same comparison
// mends, found measuring the fix on the installed mods:
//   • a value the writer rewrites even when it is unchanged went into the file on a save that never touched politics.
//     Old World Blues' FRK and TOR have `election_frequency = 9001`; the writer clamps it to 1200 and re-indents the
//     block, so a Stability edit rewrote four politics lines, and a save with no edit at all copied the whole inherited
//     history into the mod to do it;
//   • on a country the mod inherits, the dry run collected its notes into the reply, and the run that then wrote said
//     them again: every note appeared twice.
//
// This test sends what public/country-setup.js saveCountryDetails sends (the details as loaded from
// GET /api/history/country-details, with only the modder's change) and holds:
//   A. Brazil's shape, inherited from the base game: no edit says nothing and writes nothing; a Stability edit says
//      nothing and changes that line only; a politics edit is refused with one note, "inside a dated or conditional
//      block"; a Stability edit with a politics edit writes the one line and says the politics note once;
//   B. Millennium Dawn's shape, in the mod: no edit says nothing; a popularity edit says the popularity note only;
//   C. Old World Blues' shape, inherited: no edit copies nothing; a Stability edit leaves the politics block byte for byte;
//   D. CONTROL: an editable top-level politics block still takes an edit, with no note.
// Back-out controls: without the comparison A (no edit, Stability), B (no edit) and C fail; with the dry run's notes
// collected into the reply again A's fourth check fails; with the old wording A's third fails.
// No fixed port (listen(0)); every file is in this test's own mkdtemp folder, the base game a fixture of its own.
"use strict";
require("./testlib-own-app-data.js");
const fs = require("fs");
const os = require("os");
const path = require("path");

const T = fs.mkdtempSync(path.join(os.tmpdir(), "nova-details-notes-"));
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
const lf = (lines) => lines.join("\n");

// Brazil's shape: politics and popularity only inside a DLC `if` and its `IF = { NOT … }` twin, nothing at the top.
const BRAVO = "﻿" + lf([
  "capital = 5",
  "set_stability = 0.4",
  "",
  "if = {",
  "\tlimit = { has_dlc = \"Trial of Allegiance\" }",
  "\tset_politics = {",
  "\t\truling_party = democratic",
  "\t\tlast_election = \"1934.10.14\"",
  "\t\telection_frequency = 48",
  "\t\telections_allowed = yes",
  "\t}",
  "\tset_popularities = {",
  "\t\tdemocratic = 60",
  "\t\tneutrality = 40",
  "\t}",
  "}",
  "IF = {",
  "\tlimit = { NOT = { has_dlc = \"Trial of Allegiance\" } }",
  "\tset_politics = {",
  "\t\truling_party = democratic",
  "\t\tlast_election = \"1934.10.14\"",
  "\t\telection_frequency = 48",
  "\t\telections_allowed = yes",
  "\t}",
  "\tset_popularities = {",
  "\t\tdemocratic = 55",
  "\t\tneutrality = 45",
  "\t}",
  "}",
  "",
  "1939.1.1 = {",
  "\tset_stability = 0.5",
  "}",
  "",
]);
// Millennium Dawn's shape: the whole start state inside the start-date block.
const MIKE = lf([
  "capital = 9",
  "2000.1.1 = {",
  "\tset_stability = 0.6",
  "\tset_politics = {",
  "\t\truling_party = communism",
  "\t\tlast_election = \"1999.5.2\"",
  "\t\telection_frequency = 60",
  "\t\telections_allowed = no",
  "\t}",
  "\tset_popularities = {",
  "\t\tdemocratic = 20 #Western",
  "\t\tcommunism = 70",
  "\t\tneutrality = 10",
  "\t}",
  "}",
  "",
]);
// Old World Blues' FRK: a top-level politics block, indented with spaces, whose frequency is over the writer's cap.
const OSCAR = lf([
  "capital = 12",
  "set_stability = 0.34",
  "set_war_support = 0.69",
  "",
  "set_politics = {",
  "    ruling_party = democratic",
  "    last_election = \"2273.07.04\"",
  "    election_frequency = 9001",
  "    elections_allowed = no",
  "}",
  "",
]).replace(/\n/g, "\r\n");
// CONTROL: one top-level block beside a dated one, which is editable.
const TANGO = lf([
  "capital = 3",
  "set_politics = {",
  "\truling_party = democratic",
  "\tlast_election = \"1936.1.1\"",
  "\telection_frequency = 48",
  "\telections_allowed = yes",
  "}",
  "1939.1.1 = {",
  "\tset_politics = {",
  "\t\truling_party = fascism",
  "\t}",
  "}",
  "",
]);
write(path.join(GAME, "history", "countries", "ZZB - Bravo.txt"), BRAVO);
write(path.join(GAME, "history", "countries", "ZZO - Oscar.txt"), OSCAR);
// Declared, so the only notes a save can give are about what it left alone.
write(path.join(GAME, "common", "country_tags", "00_countries.txt"), 'ZZB = "countries/Bravo.txt"\nZZO = "countries/Oscar.txt"\n');

const MOD = path.join(process.env.HOI4_MODS_ROOT, "zz_notes");
write(path.join(MOD, "descriptor.mod"), 'version="1.0"\nname="ZZ Notes"\nsupported_version="1.*"\n');
const MINE = path.join(MOD, "history", "countries");
write(path.join(MINE, "ZZM - Mike.txt"), MIKE);
write(path.join(MINE, "ZZT - Tango.txt"), TANGO);
const histFiles = () => (fs.existsSync(MINE) ? fs.readdirSync(MINE).sort() : []);

const { createApp } = require("./server.js");
const server = createApp().listen(0, "127.0.0.1", async () => {
  const BASE = `http://127.0.0.1:${server.address().port}`;
  const getJson = async (route) => (await fetch(BASE + route)).json();
  const post = async (route, body) => {
    const r = await fetch(BASE + route, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  // The body saveCountryDetails builds from what loadCountryDetails put into the boxes (public/country-setup.js).
  const pageDetails = async (tag, ideologies) => {
    const r = await getJson(`/api/history/country-details?tag=${tag}&modPath=${encodeURIComponent(MOD)}`);
    const d = r.details;
    if (!d) throw new Error(`${tag}: the page would load no details (${JSON.stringify(r).slice(0, 200)})`);
    const pct = (v) => (v === null || v === undefined ? null : Math.round(v * 100) / 100);
    return {
      researchSlots: d.researchSlots === null || d.researchSlots === undefined ? null : Math.round(d.researchSlots),
      stability: pct(d.stability),
      warSupport: pct(d.warSupport),
      convoys: d.convoys === null || d.convoys === undefined ? null : parseInt(String(d.convoys), 10),
      politics: {
        rulingParty: d.politics.rulingParty || "neutrality",
        electionsAllowed: d.politics.electionsAllowed || "no",
        lastElection: String(d.politics.lastElection || "").trim(),
        electionFrequency: d.politics.electionFrequency !== null && d.politics.electionFrequency !== undefined ? parseInt(String(d.politics.electionFrequency), 10) : 48,
      },
      popularities: Object.fromEntries(ideologies.map((id) => [id, d.popularities && d.popularities[id] !== undefined ? parseFloat(String(d.popularities[id])) : 0])),
    };
  };
  const save = (tag, details) => post("/api/history/save-country-details", { tag, modPath: MOD, details });
  const notesOf = (r) => (r.body && Array.isArray(r.body.notes) ? r.body.notes : null);
  try {
    const ideo = await getJson(`/api/ideologies?modPath=${encodeURIComponent(MOD)}`);
    const IDS = ((ideo && ideo.ideologies) || []).map((i) => i.id).filter(Boolean);
    rec("(harness) the page's ideology boxes are known", ["democratic", "communism", "neutrality"].every((i) => IDS.includes(i)), ideo);

    console.log("\n[A] Brazil's shape, inherited from the base game");
    {
      const page = await pageDetails("ZZB", IDS);
      rec("(fixture) the page shows the DLC block's politics and popularity",
        page.politics.rulingParty === "democratic" && page.popularities.democratic === 60, page);
      let r = await save("ZZB", page);
      rec("no edit: ok, unchanged, and no note", r.status === 200 && r.body.ok === true && r.body.unchanged === true && notesOf(r).length === 0, r.body);
      rec("…and nothing is copied into the mod", histFiles().length === 2, histFiles());

      r = await save("ZZB", { ...page, stability: 0.41 });
      rec("a Stability edit: ok, and no note", r.status === 200 && r.body.ok === true && r.body.unchanged === false && notesOf(r).length === 0, r.body);
      const mine = path.join(MINE, "ZZB - Bravo.txt");
      const got = fs.existsSync(mine) ? fs.readFileSync(mine, "utf8") : "";
      rec("…and only the stability line changed", got === BRAVO.replace("\nset_stability = 0.4\n", () => "\nset_stability = 0.41\n"), got);
      if (fs.existsSync(mine)) fs.rmSync(mine); // back to inheriting it, for the two checks below

      r = await save("ZZB", { ...page, politics: { ...page.politics, rulingParty: "communism" } });
      const pol = (notesOf(r) || []).filter((n) => /^Politics was NOT saved/.test(n));
      rec("a politics edit is refused with one note, naming a dated or conditional block, and nothing about popularity",
        r.status === 200 && r.body.ok === true && pol.length === 1 && /inside a dated or conditional block/.test(pol[0]) && notesOf(r).length === 1, r.body);
      // #a-refusal-says-only-what-nova-does — Brazil's set_politics sit in `if` gates in the head: a block added at the top
      // of the file goes below them and WOULD override them for every player, so the note must not say it "would not
      // replace that one". It says what Nova does instead.
      rec("…and the note says Nova changes it only at the top, not that a block added there would not replace this one",
        pol.length === 1 && !/would not replace/.test(pol[0]) && /Nova changes set_politics only in a block at the top, so nothing was written\./.test(pol[0]), pol[0]);

      r = await save("ZZB", { ...page, stability: 0.42, politics: { ...page.politics, rulingParty: "communism" } });
      const pol2 = (notesOf(r) || []).filter((n) => /^Politics was NOT saved/.test(n));
      const got2 = fs.existsSync(mine) ? fs.readFileSync(mine, "utf8") : "";
      rec("a Stability edit with a politics edit writes the one line and says the politics note once",
        r.status === 200 && r.body.ok === true && pol2.length === 1 && notesOf(r).length === 1
        && got2 === BRAVO.replace("\nset_stability = 0.4\n", () => "\nset_stability = 0.42\n"), { body: r.body, got: got2 });
      if (fs.existsSync(mine)) fs.rmSync(mine);
    }

    console.log("\n[B] Millennium Dawn's shape, in the mod");
    {
      const page = await pageDetails("ZZM", IDS);
      rec("(fixture) the page shows the start block's politics", page.politics.rulingParty === "communism" && page.popularities.communism === 70, page);
      let r = await save("ZZM", page);
      rec("no edit: ok, unchanged, and no note", r.status === 200 && r.body.ok === true && r.body.unchanged === true && notesOf(r).length === 0, r.body);
      r = await save("ZZM", { ...page, popularities: { ...page.popularities, communism: 60, democratic: 30 } });
      const n = notesOf(r) || [];
      rec("a popularity edit says the popularity note, and only that", r.status === 200 && n.length === 1 && /^Party popularity was NOT saved/.test(n[0]), r.body);
      rec("…and the file is as it was", fs.readFileSync(path.join(MINE, "ZZM - Mike.txt"), "utf8") === MIKE);
    }

    console.log("\n[C] Old World Blues' shape, inherited");
    {
      const page = await pageDetails("ZZO", IDS);
      rec("(fixture) the page shows the frequency the file has", page.politics.electionFrequency === 9001, page.politics);
      let r = await save("ZZO", page);
      rec("no edit: ok and unchanged", r.status === 200 && r.body.ok === true && r.body.unchanged === true, r.body);
      rec("…and nothing is copied into the mod", !histFiles().includes("ZZO - Oscar.txt"), histFiles());
      r = await save("ZZO", { ...page, stability: 0.35 });
      const mine = path.join(MINE, "ZZO - Oscar.txt");
      const got = fs.existsSync(mine) ? fs.readFileSync(mine, "utf8") : "";
      rec("a Stability edit changes that line, and the politics block stays byte for byte",
        r.status === 200 && r.body.ok === true && got === OSCAR.replace("\r\nset_stability = 0.34\r\n", () => "\r\nset_stability = 0.35\r\n"), got);
    }

    console.log("\n[D] CONTROL: an editable top-level politics block");
    {
      const page = await pageDetails("ZZT", IDS);
      const r = await save("ZZT", { ...page, politics: { ...page.politics, rulingParty: "communism" } });
      const got = fs.readFileSync(path.join(MINE, "ZZT - Tango.txt"), "utf8");
      rec("the top-level block takes the edit, with no note", r.status === 200 && r.body.ok === true && notesOf(r).length === 0
        && /^set_politics = \{\n\truling_party = communism\n/m.test(got) && /1939\.1\.1 = \{\n\tset_politics = \{\n\t\truling_party = fascism/.test(got), { body: r.body, got });
    }

    console.log(`\n=== Save Details says only what it left alone: ${checks} checks, ${fails.length} failed ===`);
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
