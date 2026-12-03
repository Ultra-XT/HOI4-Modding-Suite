// ⛔ #a-note-reads-as-the-game-shows-it — THE SPLIT'S NOTES QUOTE A NAME AS THE GAME SHOWS IT TO THAT COUNTRY.
//
// The notes quote focus and decision names from the localisation. A name that is an alias (`$army_effort$`, the base game's own way
// of naming a copy's focus) or carries the country's name or adjective ([ROOT.GetName], [Root.GetNameDef], [ROOT.GetAdjective]) was
// quoted raw. What this pins, through the split preview's notes:
//   1. one level of `$key$` is the text of that key; a key nothing names stays as it is;
//   2. [ROOT.GetName] / [Root.GetNameDef] are the country's name, [ROOT.GetAdjective] its adjective (BHU_ADJ) — and for a country
//      with no adjective in the localisation, its name;
//   3. a decision's name in a note reads the same way;
//   4. the copy's own English names are copied as they are (the game resolves them there);
//   5. (F3) another scope's name is "another country", any other [ … ] token "…", a § colour code goes, and a name with no words left
//      is no name: the id alone. No bracket and no § reaches the modder, and every focus's or decision's id stays there to find —
//      the notes showed "Coax [FROM.GetName] to join the Nordic Defense Council" and "§YThe Declaration of the Rights of Man…§!".
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-note-names-"));
const GAME = path.join(ROOT, "game");
const MODS = path.join(ROOT, "mods");
const WORKSHOP = path.join(ROOT, "workshop", "content", "394360");
for (const d of [GAME, MODS, WORKSHOP]) fs.mkdirSync(d, { recursive: true });
process.env.HOI4_ROOT = GAME;
process.env.HOI4_MODS_ROOT = MODS;
process.env.HOI4_WORKSHOP_ROOT = WORKSHOP;
const write = (dir, files) => {
  for (const [rel, body] of Object.entries(files)) {
    const p = path.join(dir, ...rel.split("/"));
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, body);
  }
  return dir;
};
const BOM = String.fromCharCode(0xfeff);
const f = (id) => `\tfocus = {\n\t\tid = ${id}\n\t\tx = 0\n\t\ty = 0\n\t\tcost = 10\n\t}\n`;
const done = ["gen_a", "gen_b", "gen_c", "gen_d", "gen_e", "gen_f", "gen_g"].map((id) => `complete_national_focus = ${id}\n`).join("");
write(GAME, {
  "hoi4.exe": "not really an exe",
  "common/country_tags/00_countries.txt": ["BHU", "NEP"].map((t) => `${t} = "countries/${t}.txt"`).join("\n") + "\n",
  "common/national_focus/generic.txt": "focus_tree = {\n\tid = generic_focus\n\tcountry = { factor = 1 }\n\tdefault = yes\n" + ["gen_a", "gen_b", "gen_c", "gen_d", "gen_e", "gen_f", "gen_g"].map(f).join("") + "}\n",
  "history/countries/BHU - Bhutan.txt": "capital = 1\n" + done,
  "history/countries/NEP - Nepal.txt": "capital = 1\n" + done,
  "common/decisions/rally.txt": "rally_cat = {\n\trally_the_country = {\n\t\tavailable = { has_focus_tree = generic_focus }\n\t}\n"
    + "\trally_others = {\n\t\tavailable = { has_focus_tree = generic_focus }\n\t}\n"
    + "\trally_dates = {\n\t\tavailable = { has_focus_tree = generic_focus }\n\t}\n}\n",
  "localisation/english/focus_l_english.yml": `${BOM}l_english:\n`
    + ` army_effort:0 "Army Effort"\n`
    + ` gen_a:0 "$army_effort$"\n`
    + ` gen_b:0 "[ROOT.GetAdjective] Navy"\n`
    + ` gen_c:0 "Unite [Root.GetNameDef]"\n`
    + ` gen_d:0 "$nobody_names_this$ Air"\n`
    + ` gen_e:0 "Coax [FROM.GetName] to join the §YNordic§! Defense Council"\n`
    + ` gen_f:0 "Outlaw [ROOT.GetNeutralParty] Activities"\n`
    + ` gen_g:0 "§Y[GetDateText]§!"\n`
    + ` rally_the_country:0 "Rally [ROOT.GetName]"\n`
    + ` rally_others:0 "§GRally [FROM.GetNameDefCap]§!"\n`
    + ` rally_dates:0 "§Y[GetDateText]§!"\n`,
  "localisation/english/countries_l_english.yml": `${BOM}l_english:\n BHU:0 "Bhutan"\n BHU_ADJ:0 "Bhutanese"\n NEP:0 "Nepal"\n`,
});
const M = write(path.join(MODS, "names"), { "descriptor.mod": `name="Names"\nsupported_version="1.*"\n` });

const { createApp } = require("./server.js");
let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label);
};

(async () => {
  let srv = null;
  try {
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const get = (u, q) => fetch(base + u + "?" + new URLSearchParams(q)).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const post = (u, b) => fetch(base + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const note = (pv, kind) => ((pv.notes || []).find((x) => x.kind === kind) || {}).text || "";

    const b = (await get("/api/focus/country-own-tree/preview", { modPath: M, tag: "BHU" })).body || {};
    const bh = note(b, "history");
    console.log("\n1-2. Bhutan's history note");
    rec("an alias is the text of its key: Army Effort", /: Army Effort \(gen_a\), /.test(bh), bh);
    rec("[ROOT.GetAdjective] is Bhutan's adjective: Bhutanese Navy", /Bhutanese Navy/.test(bh), bh);
    rec("[Root.GetNameDef] is Bhutan's name: Unite Bhutan", /Unite Bhutan/.test(bh), bh);
    rec("an alias to a key nothing names stays as it is", /\$nobody_names_this\$ Air/.test(bh), bh);
    rec("…and no other raw alias or ROOT token is left", !/\$army_effort\$|\[ROOT|\[Root/.test(bh), bh);

    const n = (await get("/api/focus/country-own-tree/preview", { modPath: M, tag: "NEP" })).body || {};
    const nh = note(n, "history");
    rec("Nepal, which has no NEP_ADJ: its name stands for the adjective (Nepal Navy), and its name is used", /Nepal Navy/.test(nh) && /Unite Nepal/.test(nh), nh);

    console.log("\n3. a decision's name");
    const has = note(b, "has_focus_tree");
    rec("the decision that asks is named as Bhutan sees it: “Rally Bhutan”", /the decision “Rally Bhutan” \(rally_the_country\)/.test(has), has);

    console.log("\n5. (F3) the other tokens and the colour codes");
    rec("another scope's name is another country, and § codes go: “Coax another country to join the Nordic Defense Council”", /Coax another country to join the Nordic Defense Council/.test(bh), bh);
    rec("any other token is …: “Outlaw … Activities”", /Outlaw … Activities/.test(bh), bh);
    rec("a name with no words left is no name: the decision is named by its id alone (rally_dates)", /the decision rally_dates\b/.test(has) && !/“”/.test(has), has);
    rec("a decision's name the same way: “Rally another country” (rally_others)", /the decision “Rally another country” \(rally_others\)/.test(has), has);
    const all = [...(b.notes || []), ...(n.notes || [])].map((x) => String(x.text || ""));
    rec("no bracket and no § in any note of Bhutan's or Nepal's", all.length > 0 && all.every((t) => !/[[\]§]/.test(t)), all.filter((t) => /[[\]§]/.test(t)));
    rec("…and every focus and decision the notes list is there by its id: “Name (id)”",
      ["Army Effort (gen_a)", "Bhutanese Navy (gen_b)", "Unite Bhutan (gen_c)", "Air (gen_d)", "Council (gen_e)", "Activities (gen_f)"].every((x) => bh.includes(x)) && / and 1 more\./.test(bh)
      && /\(rally_others\)/.test(has) && /\(rally_the_country\)/.test(has), { bh, has });

    console.log("\n4. the copy's own names are copied as they are");
    const dry = (await post("/api/focus/country-own-tree", { modPath: M, tag: "BHU", keep: [], dryRun: true })).body || {};
    const en = ((dry.files || []).find((x) => /_l_english\.yml$/.test(x.relPath)) || {}).text || "";
    rec("the alias and the tokens are written as the source has them", en.includes(' BHU_gen_a:0 "$army_effort$"') && en.includes(' BHU_gen_b:0 "[ROOT.GetAdjective] Navy"') && en.includes(' BHU_gen_c:0 "Unite [Root.GetNameDef]"'), en);
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    try { if (srv) { srv.closeAllConnections(); srv.close(); } } catch (_) {}
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
