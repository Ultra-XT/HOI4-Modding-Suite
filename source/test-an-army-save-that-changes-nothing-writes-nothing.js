// #an-army-save-that-changes-nothing-writes-nothing — MILITARY'S SAVE ARMY WITH NOTHING EDITED WRITES NOTHING.
//
// The Army page's 💾 Save army is on whether or not anything was edited, and /api/army/save wrote the merged order of
// battle into the mod and then wired it into the country's history whatever the merge had done. On a mod over the base
// game, with nothing edited:
//   • Germany: GER_1936.txt was copied into the mod byte for byte, where it hides every later base-game change to that
//     army (24 of Road to 56's countries and Rise of Nations' WLA likewise);
//   • Crimea: CRI_khanate_soldiers.txt, which only the restore_crimean_khanate decision loads, was copied in and wired as
//     the country's start army, `oob = "CRI_khanate_soldiers"`, with the whole history copied into the mod to hold it
//     (8 base-game countries, 10 of Millennium Dawn's, 56 of Old World Blues');
//   • Abkhazia, with no army at all: an empty ABK_nova.txt and `oob = "ABK_nova"` (233 of the base game's countries).
// Found in bug pass 3 (sweep-data-makers army-save-wires-oob-without-edit, army-save-copies-base-oob).
//
// This test sends what the Army page sends — /api/army's model through army.js load()'s column model and save()'s
// mapping (pinned against army.js below) — and holds:
//   A. Germany's shape (an inherited OOB the history loads): a save with nothing edited writes nothing into the mod, not
//      even a folder, says the country is wired, and hands back the fingerprint the page loaded, so a second save goes
//      through rather than meeting "changed on disk";
//   B. Crimea's shape (an inherited OOB of the country's own that nothing in its history loads): nothing written, nothing
//      wired, the history not copied;
//   C. Abkhazia's shape (no army, no file): nothing written, no empty file, nothing wired;
//   D. the mod's own OOB, unchanged: the file is not rewritten and no backup is taken;
//   E. CONTROL: an edit of Germany's army still writes the file, as the merge has it;
//   F. CONTROL: a template and a division given to Abkhazia still write its file and wire it.
// Back-out control: without the unchanged-merge return, A, B, C and D fail.
//
// …and the pages say what the Save did. Both answered `{ unchanged: true }` with the status line of a Save that wrote: the
// Army page "✓ Saved 0 templates + 0 divisions → ABK_nova.txt." for a file that exists nowhere, and for Germany
// "✓ Saved 5 templates + 30 divisions → GER_1936.txt (wired).  ⚠ GER's army is split across DLC variants — GER_1936_nsb.txt
// still has the old version."; the Map editor's 🪖 Army tool "✅ Saved ABK's army — 0 divisions → history/units/ABK_nova.txt."
// (review of this fix, on the real army.html over the base game). Run, not read — each page's own functions against this
// server, on a mod of its own over the same base game:
//   G. the Army page (public/army.js loadCountry + saveArmy): Abkhazia's shape, and a country whose army is split across DLC
//      branches, saved with nothing edited (the second with a template changed and changed back), say that nothing changed
//      and nothing was written: no file, no "wired", no DLC note. The page is clean and keeps the file's fingerprint, as after
//      any Save. CONTROL: an edit says ✓ Saved, names the file and says the other DLC file still has the old version;
//   H. the 🪖 Army tool (public/map.js armyLoad + armySave, lifted by testlib-map-page): the same on its panel line and on the
//      map's status line, and its undo steps and changed-template marks end at the Save as before. CONTROL: a placed division
//      says ✓ Saved and ✅ Saved.
//   On both, a Save whose answer comes back after another country was picked (#toctou) says nothing was written for the
//   previous country, not "Saved — country changed while saving"; CONTROL: one that wrote still says that.
// Back-out control: with army.js's saveArmy as it was, G's five ⭐ checks fail and H's pass; with map.js's armySave as it
// was, H's four. With the no-change line said before the Save's bookkeeping instead of after it, G's or H's bookkeeping
// check fails.
// No fixed port (listen(0)); every file is in this test's own mkdtemp folder, the base game a fixture of its own.
"use strict";
const APPDATA = require("./testlib-own-app-data.js").dir;
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const PAGE = require("./testlib-map-page.js");
const { maskJsComments } = require("./testlib-strip-comments.js");

const T = fs.mkdtempSync(path.join(os.tmpdir(), "nova-army-noop-"));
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

const fails = [];
let checks = 0;
function rec(label, cond, detail) {
  checks++;
  if (cond) console.log("  ok   " + label);
  else {
    const why = detail === undefined ? "" : "  -> " + String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 1200);
    fails.push(label + why);
    console.log("  FAIL " + label + why);
  }
}
const lf = (lines) => lines.join("\n");
const filesUnder = (dir) => {
  const out = [];
  const walk = (d) => { let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; } for (const e of es) { const p = path.join(d, e.name); if (e.isDirectory()) { out.push(p + path.sep); walk(p); } else out.push(p); } };
  walk(dir);
  return out.sort();
};

const OOB = (tag, file) => lf([
  `# ${file}`,
  "division_template = {",
  `\tname = "${tag} Infantry"`,
  "\tregiments = {",
  "\t\tinfantry = { x = 0 y = 0 }",
  "\t\tinfantry = { x = 0 y = 1 }",
  "\t\tinfantry = { x = 1 y = 0 }",
  "\t}",
  "\tsupport = {",
  "\t\tengineer = { x = 0 y = 0 }",
  "\t}",
  "}",
  "",
  "units = {",
  `\tdivision = { name = "1st ${tag}" location = 11 division_template = "${tag} Infantry" start_experience_factor = 0.3 }`,
  `\tdivision = { name = "2nd ${tag}" location = 12 division_template = "${tag} Infantry" }`,
  "}",
  "",
]);
// The base game, a fixture: Germany loads its army, Crimea has an army of its own that its history never loads (an
// event or decision does), Abkhazia has none.
write(path.join(GAME, "common", "country_tags", "00_countries.txt"), lf(["ZZG = \"countries/G.txt\"", "ZZC = \"countries/C.txt\"", "ZZA = \"countries/A.txt\"", "ZZD = \"countries/D.txt\"", ""]));
const GER_HIST = lf(["capital = 1", "oob = \"ZZG_1936\"", ""]);
const CRI_HIST = lf(["capital = 2", ""]);
const ABK_HIST = lf(["capital = 3", "#oob = \"ZZA_1936\"", ""]);
write(path.join(GAME, "history", "countries", "ZZG - Germanland.txt"), GER_HIST);
write(path.join(GAME, "history", "countries", "ZZC - Crimealand.txt"), CRI_HIST);
write(path.join(GAME, "history", "countries", "ZZA - Abkhazland.txt"), ABK_HIST);
write(path.join(GAME, "history", "units", "ZZG_1936.txt"), OOB("ZZG", "ZZG_1936.txt"));
write(path.join(GAME, "history", "units", "ZZC_khanate_soldiers.txt"), OOB("ZZC", "ZZC_khanate_soldiers.txt"));
// …and a country whose army is split across DLC branches, as the base game's Germany's is (GER_1936.txt, GER_1936_nsb.txt):
// after a Save that wrote, the pages say the other file still has the old version.
write(path.join(GAME, "history", "countries", "ZZD - Dualland.txt"), lf(["capital = 5", "if = {", "\tlimit = { has_dlc = \"No Step Back\" }",
  "\tset_oob = \"ZZD_1936_nsb\"", "\telse = { set_oob = \"ZZD_1936\" }", "}", ""]));
write(path.join(GAME, "history", "units", "ZZD_1936.txt"), OOB("ZZD", "ZZD_1936.txt"));
write(path.join(GAME, "history", "units", "ZZD_1936_nsb.txt"), OOB("ZZD", "ZZD_1936_nsb.txt"));

// A mod over it holding only its descriptor, and one with a country and an army of its own.
const MOD = path.join(process.env.HOI4_MODS_ROOT, "zz_army");
write(path.join(MOD, "descriptor.mod"), 'version="1.0"\nname="ZZ Army"\nsupported_version="1.*"\n');
const OWN = path.join(process.env.HOI4_MODS_ROOT, "zz_own_army");
write(path.join(OWN, "descriptor.mod"), 'version="1.0"\nname="ZZ Own Army"\nsupported_version="1.*"\n');
write(path.join(OWN, "common", "country_tags", "zz_tags.txt"), 'ZZM = "countries/M.txt"\n');
write(path.join(OWN, "history", "countries", "ZZM - Mineland.txt"), lf(["capital = 4", "oob = \"ZZM_1936\"", ""]));
const OWN_OOB = write(path.join(OWN, "history", "units", "ZZM_1936.txt"), OOB("ZZM", "ZZM_1936.txt").replace(/\n/g, "\r\n"));
// …and two more over the base game, holding only their descriptors: one for the Army page (G), one for the 🪖 Army tool (H).
const PAGE_MOD = path.join(process.env.HOI4_MODS_ROOT, "zz_army_page");
write(path.join(PAGE_MOD, "descriptor.mod"), 'version="1.0"\nname="ZZ Army Page"\nsupported_version="1.*"\n');
const MAP_MOD = path.join(process.env.HOI4_MODS_ROOT, "zz_army_map");
write(path.join(MAP_MOD, "descriptor.mod"), 'version="1.0"\nname="ZZ Army Map"\nsupported_version="1.*"\n');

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
  "body: JSON.stringify({ modPath: modPath(), tag: S.country, file: S.model.file, templates, divisions: S.model.divisions, baseFingerprint: S.model.fingerprint || \"\" }),",
]) rec(`army.js still loads and saves as this test does: ${expr.slice(0, 60)}…`, ARMY.includes(expr), "");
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
// The Army page's own loadCountry and saveArmy (G), lifted out of public/army.js — the IIFE's functions open and close at
// two spaces — with `pl`, the page's own plural. With LF line ends whatever the checkout wrote (#a-lift-reads-lf).
const ARMY_LF = ARMY.replace(/\r\n/g, "\n");
const ARMY_MASKED = maskJsComments(ARMY_LF);
const liftArmy = (opening) => PAGE.liftFrom(ARMY_LF, ARMY_MASKED, opening, "\n  }", "public/army.js");
const ARMY_PL = /\n {2}(const pl = [^\n]*)\n/.exec(ARMY_MASKED);
rec("army.js's own plural helper is read from its source", !!ARMY_PL, "");

const { createApp } = require("./server.js");
const server = createApp().listen(0, "127.0.0.1", async () => {
  const BASE = `http://127.0.0.1:${server.address().port}`;
  const army = async (mod, tag) => (await fetch(`${BASE}/api/army?modPath=${encodeURIComponent(mod)}&tag=${tag}`)).json();
  // One page session: load, let `edit` change the model the page holds, post what army.js saveArmy posts.
  const pageSave = async (mod, tag, edit, fingerprint) => {
    const d = await army(mod, tag);
    const model = { file: d.file || (tag + "_nova.txt"), fingerprint: d.fingerprint || "", templates: (d.templates || []).map(loadTemplate), divisions: d.divisions || [] };
    if (edit) edit(model);
    const r = await fetch(`${BASE}/api/army/save`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ modPath: mod, tag, file: model.file, templates: model.templates.map(saveTemplate), divisions: model.divisions,
        baseFingerprint: fingerprint !== undefined ? fingerprint : (model.fingerprint || "") }),
    });
    return { status: r.status, body: await r.json().catch(() => null), loaded: d };
  };
  // The server's answers to the page's Save, read off a copy of each response; `hooks.afterSave` runs while the answer is on
  // its way back, where a modder can pick another country (#toctou).
  const pageFetch = (answers, hooks) => async (u, init) => {
    const r = await fetch(BASE + u, init);
    if (String(u).split("?")[0] === "/api/army/save") {
      answers.push(await r.clone().json().catch(() => null));
      if (hooks.afterSave) hooks.afterSave();
    }
    return r;
  };
  // G: the Army page — public/army.js's loadCountry and saveArmy in a sandbox standing in for the browser.
  const armyPage = (mod) => {
    const el = () => ({ style: {}, textContent: "", disabled: false, value: "" });
    const els = { armySaveStatus: el(), armySaveBtn: el() };
    const answers = [], hooks = {};
    const sb = {
      console, S: { unsaved: false }, LINE_COLS, COL_CAP, SUPPORT_CAP,
      $: (id) => els[id] || (els[id] = el()), modPath: () => mod, fetch: pageFetch(answers, hooks),
      setUnsaved: (v) => { sb.S.unsaved = !!v; }, deployEditDirty: () => false, applyDeployEdit() {}, esc: (s) => String(s),
      renderArmyVariantWarning() {}, renderTemplateList() {}, renderDesigner() {}, renderDeploy() {}, loadStockpile() {}, loadNavalAir() {},
    };
    vm.createContext(sb);
    vm.runInContext([ARMY_PL ? ARMY_PL[1] : "", liftArmy("async function loadCountry("), liftArmy("async function saveArmy()")].join("\n"), sb);
    return { sb, answers, hooks, said: () => String(els.armySaveStatus.textContent) };
  };
  // H: the Map editor's 🪖 Army tool — public/map.js's armyLoad and armySave, run by testlib-map-page.
  const mapTool = (mod) => {
    const els = { armySaveBtn: PAGE.element("button"), armySaveStatus: PAGE.element("span") };
    const answers = [], hooks = {};
    const p = PAGE.runPage([["function armyHasUnsaved()", "\n"], "async function armyLoad(", "async function armySave()"], {
      armyTag: "", armyModel: { file: "", templates: [], divisions: [] }, armyLoadSeq: 0, armyDirtyTemplates: new Set(), armyRemovedSinceSave: false,
      armyVariants: [], armyTemplate: "", armyUndo: [], armyRedo: [], updateUndoButtons() {}, renderArmyPanel() {}, draw() {},
      modPath: () => mod, $: (id) => els[id] || null, confirm: () => false, fetch: pageFetch(answers, hooks),
    });
    return Object.assign(p, { answers, hooks, panel: () => String(els.armySaveStatus.textContent || ""), bar: () => p.statuses[p.statuses.length - 1] || "" });
  };
  // What a Save that wrote nothing must not say: that it saved, a file's name, that it wired one, or what a DLC file lacks.
  const claimsAWrite = (line) => /Saved|\.txt|history\/units|wired|DLC|old version/i.test(line);
  const backups = () => filesUnder(BACKUP_DIR).length;
  rec("(harness) the backups are kept in this test's own app data", path.resolve(BACKUP_DIR).toLowerCase().startsWith(path.resolve(APPDATA).toLowerCase() + path.sep), BACKUP_DIR);
  try {
    console.log("\n[A] Germany's shape: an inherited OOB the history loads, nothing edited");
    {
      const before = filesUnder(MOD);
      const r = await pageSave(MOD, "ZZG");
      rec("(fixture) the page loads the inherited file, wired", r.loaded.file === "ZZG_1936.txt" && r.loaded.oobWired === true && (r.loaded.divisions || []).length === 2, r.loaded);
      rec("the save answers ok, unchanged, and wired", r.status === 200 && r.body && r.body.ok === true && r.body.unchanged === true && r.body.oobWired === true, r.body);
      rec("…nothing is written into the mod, not even a folder", JSON.stringify(filesUnder(MOD)) === JSON.stringify(before), filesUnder(MOD));
      rec("…and the fingerprint is the one the page loaded", r.body && r.body.fingerprint === r.loaded.fingerprint && !!r.loaded.fingerprint, { got: r.body && r.body.fingerprint, loaded: r.loaded.fingerprint });
      const again = await pageSave(MOD, "ZZG", null, r.body && r.body.fingerprint);
      rec("a second save with that fingerprint goes through", again.status === 200 && again.body && again.body.ok === true, again.body);
    }

    console.log("\n[B] Crimea's shape: an inherited OOB nothing in the history loads, nothing edited");
    {
      const before = filesUnder(MOD);
      const r = await pageSave(MOD, "ZZC");
      rec("(fixture) the page loads the country's own file, which nothing wires", r.loaded.file === "ZZC_khanate_soldiers.txt" && r.loaded.oobWired === false, r.loaded);
      rec("the save answers ok and unchanged, and does not call it wired", r.status === 200 && r.body && r.body.ok === true && r.body.unchanged === true && r.body.oobWired === false, r.body);
      rec("…nothing is written into the mod: no OOB copy, no history copy, no oob line", JSON.stringify(filesUnder(MOD)) === JSON.stringify(before), filesUnder(MOD));
    }

    console.log("\n[C] Abkhazia's shape: no army and no file, nothing edited");
    {
      const before = filesUnder(MOD);
      const r = await pageSave(MOD, "ZZA");
      rec("(fixture) the page loads an empty army in a file that does not exist", r.loaded.exists === false && (r.loaded.templates || []).length === 0 && (r.loaded.divisions || []).length === 0, r.loaded);
      rec("the save answers ok and unchanged", r.status === 200 && r.body && r.body.ok === true && r.body.unchanged === true && r.body.oobWired === false, r.body);
      rec("…no empty file, no history copy, no oob line", JSON.stringify(filesUnder(MOD)) === JSON.stringify(before), filesUnder(MOD));
    }

    console.log("\n[D] the mod's own OOB, unchanged");
    {
      const bytes = fs.readFileSync(OWN_OOB);
      const mtime = fs.statSync(OWN_OOB).mtimeMs;
      const b0 = backups();
      const r = await pageSave(OWN, "ZZM");
      rec("the save answers ok and unchanged", r.status === 200 && r.body && r.body.ok === true && r.body.unchanged === true && r.body.oobWired === true, r.body);
      rec("…the file is not rewritten", fs.readFileSync(OWN_OOB).equals(bytes) && fs.statSync(OWN_OOB).mtimeMs === mtime, { mtime, now: fs.statSync(OWN_OOB).mtimeMs });
      rec("…and no backup is taken", backups() === b0, { before: b0, after: backups() });
      rec("…and the CRLF file's fingerprint is the one the page loaded", r.body && r.body.fingerprint === r.loaded.fingerprint, { got: r.body && r.body.fingerprint, loaded: r.loaded.fingerprint });
    }

    console.log("\n[E] CONTROL: an edit of Germany's army");
    {
      const r = await pageSave(MOD, "ZZG", (m) => { m.templates[0].priority = 2; m.templates[0]._dirty = true; });
      const mine = path.join(MOD, "history", "units", "ZZG_1936.txt");
      rec("the save answers ok, wired, and says it changed something", r.status === 200 && r.body && r.body.ok === true && !r.body.unchanged && r.body.oobWired === true, r.body);
      const got = fs.existsSync(mine) ? fs.readFileSync(mine, "utf8") : "";
      rec("…the file is written into the mod with the edit", /priority = 2/.test(got), got);
      rec("…and the history, which already loads it, is not copied", !fs.existsSync(path.join(MOD, "history", "countries", "ZZG - Germanland.txt")), filesUnder(MOD));
    }

    console.log("\n[F] CONTROL: Abkhazia given a template and a division");
    {
      const r = await pageSave(MOD, "ZZA", (m) => {
        m.templates.push({ name: "ZZA Militia", _origName: "", cols: [["infantry"], [], [], [], []], support: [], priority: undefined, names_group: "",
          template_counter: undefined, is_locked: "", override_model: "", _overflowRegiments: [], _overflowSupport: [], _dirty: true });
        m.divisions.push({ name: "1st Militia", location: 21, template: "ZZA Militia", _dirty: true });
      });
      rec("the save answers ok and wired", r.status === 200 && r.body && r.body.ok === true && r.body.oobWired === true && r.body.file === "ZZA_nova.txt", r.body);
      const oob = path.join(MOD, "history", "units", "ZZA_nova.txt");
      rec("…its file is written", fs.existsSync(oob) && /ZZA Militia/.test(fs.readFileSync(oob, "utf8")), filesUnder(MOD));
      const hist = path.join(MOD, "history", "countries", "ZZA - Abkhazland.txt");
      rec("…and its history wires it", fs.existsSync(hist) && /^oob = "ZZA_nova"$/m.test(fs.readFileSync(hist, "utf8")), fs.existsSync(hist) ? fs.readFileSync(hist, "utf8") : "(none)");
    }

    console.log("\n[G] the Army page says what its Save did (army.js loadCountry + saveArmy, run)");
    {
      const P = armyPage(PAGE_MOD);
      const before = filesUnder(PAGE_MOD);
      await P.sb.loadCountry("ZZA");
      await P.sb.saveArmy();
      const said = P.said();
      rec("(fixture) the page loaded Abkhazia's empty army, and its Save wrote nothing", P.sb.S.model && P.sb.S.model.file === "ZZA_nova.txt" && P.sb.S.model.templates.length === 0
        && P.answers.length === 1 && P.answers[0] && P.answers[0].unchanged === true && JSON.stringify(filesUnder(PAGE_MOD)) === JSON.stringify(before), { file: P.sb.S.model && P.sb.S.model.file, answers: P.answers });
      rec("⭐⭐ the page says nothing changed and nothing was written", /^Nothing changed\b/.test(said) && /nothing was written/.test(said), said);
      rec("⭐⭐ …not that it saved, and it names no file: ZZA_nova.txt exists nowhere", !claimsAWrite(said), said);
      rec("…and the page is clean, as after any Save", P.sb.S.unsaved === false, { unsaved: P.sb.S.unsaved });
    }
    {
      const P = armyPage(PAGE_MOD);
      const before = filesUnder(PAGE_MOD);
      await P.sb.loadCountry("ZZD");
      const loaded = P.sb.S.model || {};
      const fp = loaded.fingerprint;
      const other = (P.sb.S.landVariants || []).map((v) => v.file).filter((f) => f !== loaded.file);
      // the modder changed a template and changed it back: the page is dirty, and the file would come out as it is
      loaded.templates[0]._dirty = true; P.sb.S.unsaved = true;
      await P.sb.saveArmy();
      const said = P.said();
      rec("(fixture) the page loaded an army split across DLC branches (one more land file beside the one it edits), and its Save wrote nothing",
        other.length === 1 && P.answers.length === 1 && P.answers[0] && P.answers[0].unchanged === true && JSON.stringify(filesUnder(PAGE_MOD)) === JSON.stringify(before), { file: loaded.file, variants: P.sb.S.landVariants, answers: P.answers });
      rec("⭐⭐ the page says nothing was written, names no file and says nothing is wired", /^Nothing changed\b/.test(said) && /nothing was written/.test(said) && !/Saved|\.txt|wired/i.test(said), said);
      rec("⭐⭐ …and does not say the other DLC file \"still has the old version\" of a Save that changed nothing", !/DLC|old version/i.test(said), said);
      rec("…its bookkeeping is a Save's: clean, no template dirty, and the fingerprint still the file's", P.sb.S.unsaved === false && loaded.templates.every((t) => t._dirty === false) && !!fp && P.sb.S.model.fingerprint === fp,
        { unsaved: P.sb.S.unsaved, fp: P.sb.S.model.fingerprint, loaded: fp });
      // CONTROL: an edit, on the same page
      loaded.templates[0].priority = 2; loaded.templates[0]._dirty = true; P.sb.S.unsaved = true;
      await P.sb.saveArmy();
      const said2 = P.said();
      const mine = path.join(PAGE_MOD, "history", "units", String(loaded.file));
      rec("CONTROL: an edit is saved, and the page says ✓ Saved and names the file it wrote", P.answers.length === 2 && P.answers[1] && P.answers[1].ok === true && !P.answers[1].unchanged
        && /^✓ Saved /.test(said2) && said2.includes(String(loaded.file)) && fs.existsSync(mine) && /priority = 2/.test(fs.readFileSync(mine, "utf8")), { said: said2, answer: P.answers[1] });
      rec("CONTROL: …and that the other DLC file still has the old version", other.length === 1 && said2.includes(other[0]) && /old version/.test(said2), said2);
    }
    {
      // another country picked while the Save's answer is on its way (#toctou): the line is about the previous country
      const P = armyPage(PAGE_MOD);
      await P.sb.loadCountry("ZZA");
      P.hooks.afterSave = () => { P.sb.S.model = { file: "ZZC_khanate_soldiers.txt", fingerprint: "", templates: [], divisions: [] }; };
      await P.sb.saveArmy();
      const said = P.said();
      rec("⭐ a Save that wrote nothing, with another country picked meanwhile, says nothing was written for the previous country",
        P.answers.length === 1 && P.answers[0] && P.answers[0].unchanged === true && /previous country/.test(said) && /nothing was written/.test(said) && !/Saved/i.test(said), { said, answers: P.answers });
      // CONTROL: the same race after a Save that wrote (Abkhazia given a template and a division)
      const Q = armyPage(PAGE_MOD);
      await Q.sb.loadCountry("ZZA");
      Q.sb.S.model.templates.push({ name: "ZZA Militia", _origName: "", cols: [["infantry"], [], [], [], []], support: [], priority: undefined, names_group: "",
        template_counter: undefined, is_locked: "", override_model: "", _overflowRegiments: [], _overflowSupport: [], _dirty: true });
      Q.sb.S.model.divisions.push({ name: "1st Militia", location: 21, template: "ZZA Militia", _dirty: true });
      Q.hooks.afterSave = () => { Q.sb.S.model = { file: "ZZC_khanate_soldiers.txt", fingerprint: "", templates: [], divisions: [] }; };
      await Q.sb.saveArmy();
      rec("CONTROL: …and one that wrote still says Saved, for the previous country", Q.answers.length === 1 && Q.answers[0] && Q.answers[0].ok === true && !Q.answers[0].unchanged
        && /^Saved — country changed while saving/.test(Q.said()) && fs.existsSync(path.join(PAGE_MOD, "history", "units", "ZZA_nova.txt")), { said: Q.said(), answers: Q.answers });
    }

    console.log("\n[H] the Map editor's 🪖 Army tool says what its Save did (map.js armyLoad + armySave, run)");
    {
      const M = mapTool(MAP_MOD);
      const before = filesUnder(MAP_MOD);
      await M.sb.armyLoad("ZZA");
      await M.sb.armySave();
      const panel = M.panel(), bar = M.bar();
      rec("(fixture) the tool loaded Abkhazia's empty army, and its Save wrote nothing", M.sb.armyTag === "ZZA" && M.sb.armyModel.file === "ZZA_nova.txt" && M.sb.armyModel.divisions.length === 0
        && M.answers.length === 1 && M.answers[0] && M.answers[0].unchanged === true && JSON.stringify(filesUnder(MAP_MOD)) === JSON.stringify(before), { file: M.sb.armyModel.file, answers: M.answers });
      rec("⭐⭐ the Army panel says nothing changed and nothing was written, not that it saved, and names no file", /^Nothing changed\b/.test(panel) && /nothing was written/.test(panel) && !claimsAWrite(panel), panel);
      rec("⭐⭐ …and so does the map's status line, not \"✅ Saved ZZA's army — 0 divisions → history/units/ZZA_nova.txt.\"", /Nothing changed/.test(bar) && /nothing was written/.test(bar) && bar.includes("ZZA") && !claimsAWrite(bar), bar);
    }
    {
      const M = mapTool(MAP_MOD);
      const before = filesUnder(MAP_MOD);
      await M.sb.armyLoad("ZZD");
      const fp = M.sb.armyModel.fingerprint, file = M.sb.armyModel.file;
      const other = (M.sb.armyVariants || []).map((v) => v.file).filter((f) => f !== file);
      // undo steps taken before the Save, and a template marked changed whose values are as they were
      M.sb.armyUndo.push({ step: "taken before the Save" }); M.sb.armyRedo.push({ step: "undone before the Save" });
      M.sb.armyDirtyTemplates.add("ZZD Infantry");
      await M.sb.armySave();
      const panel = M.panel(), bar = M.bar();
      rec("(fixture) the tool loaded an army split across DLC branches, and its Save wrote nothing", other.length === 1 && M.answers.length === 1 && M.answers[0] && M.answers[0].unchanged === true
        && JSON.stringify(filesUnder(MAP_MOD)) === JSON.stringify(before), { file, variants: M.sb.armyVariants, answers: M.answers });
      rec("⭐⭐ the panel and the status line say nothing was written, with no file, no \"wired\" and no DLC note", /nothing was written/.test(panel) && /nothing was written/.test(bar) && !claimsAWrite(panel) && !claimsAWrite(bar), { panel, bar });
      rec("…its bookkeeping is a Save's: the undo steps end here, nothing unsaved, and the fingerprint still the file's", M.sb.armyUndo.length === 0 && M.sb.armyRedo.length === 0 && M.sb.armyHasUnsaved() === false && !!fp && M.sb.armyModel.fingerprint === fp,
        { undo: M.sb.armyUndo.length, redo: M.sb.armyRedo.length, unsaved: M.sb.armyHasUnsaved(), fp: M.sb.armyModel.fingerprint, loaded: fp });
      // CONTROL: a division placed
      M.sb.armyModel.divisions.push({ name: "9. ZZD Infantry", location: 13, template: "ZZD Infantry", _dirty: true });
      await M.sb.armySave();
      const panel2 = M.panel(), bar2 = M.bar();
      const mine = path.join(MAP_MOD, "history", "units", String(file));
      rec("CONTROL: a placed division is saved, and both lines say so and name the file", M.answers.length === 2 && M.answers[1] && M.answers[1].ok === true && !M.answers[1].unchanged
        && /^✓ Saved /.test(panel2) && panel2.includes(String(file)) && /^✅ Saved ZZD's army/.test(bar2) && fs.existsSync(mine) && /9\. ZZD Infantry/.test(fs.readFileSync(mine, "utf8")), { panel: panel2, bar: bar2, answer: M.answers[1] });
      rec("CONTROL: …and that the other DLC file was not changed", other.length === 1 && panel2.includes(other[0]) && /DLC variant/.test(bar2), { panel: panel2, bar: bar2 });
    }
    {
      // another country picked while the Save's answer is on its way (#toctou)
      const M = mapTool(MAP_MOD);
      await M.sb.armyLoad("ZZA");
      M.hooks.afterSave = () => { M.sb.armyModel = { file: "", templates: [], divisions: [] }; };
      await M.sb.armySave();
      const panel = M.panel();
      rec("⭐ a Save that wrote nothing, with another country picked meanwhile, says nothing was written for the previous country",
        M.answers.length === 1 && M.answers[0] && M.answers[0].unchanged === true && /previous country/.test(panel) && /nothing was written/.test(panel) && !/Saved/i.test(panel), { panel, answers: M.answers });
      // CONTROL: the same race after a Save that wrote (a division placed for Germany's shape)
      const N = mapTool(MAP_MOD);
      await N.sb.armyLoad("ZZG");
      N.sb.armyModel.divisions.push({ name: "9. ZZG Infantry", location: 14, template: "ZZG Infantry", _dirty: true });
      N.hooks.afterSave = () => { N.sb.armyModel = { file: "", templates: [], divisions: [] }; };
      await N.sb.armySave();
      rec("CONTROL: …and one that wrote still says Saved, for the previous country", N.answers.length === 1 && N.answers[0] && N.answers[0].ok === true && !N.answers[0].unchanged
        && /^Saved — country changed while saving/.test(N.panel()) && fs.existsSync(path.join(MAP_MOD, "history", "units", "ZZG_1936.txt")), { panel: N.panel(), answers: N.answers });
    }

    console.log(`\n=== an army save that changes nothing writes nothing: ${checks} checks, ${fails.length} failed ===`);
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
