// ⛔ #rename-follows-only-the-first-reference-on-a-line — A RENAME LEFT EVERY REFERENCE AFTER THE FIRST ON ITS LINE.
//
// The rename walkers matched `(^|\n)([^\n#]*?\b<keyword>\s*=\s*)(<value>)` with /g. Each match consumed the start of
// its line, so only the first `<keyword> = …` on a line was rewritten. After a spirit rename,
// `OR = { has_idea = other_one has_idea = FIX_trail }` and `add_ideas = other_one add_ideas = FIX_trail` still named the
// old id, while the response said {ok:true, refWarning:""}. A `has_idea` naming an id nothing defines is always false,
// so the gate it guards silently inverts. Millennium Dawn writes 65 such references on 50 lines, Old World Blues 34 on
// 10. The same shape sat in four walkers: the generic one (spirit, decision, event and technology renames), the focus
// reward walk, the event schedule walk and the character recruit walk.
//
// Each now finds on a copy with every comment blanked (same length) and splices the original at those offsets, so a
// commented-out reference and a commented id inside a `{ … }` value are left as they are.
//
// The walkers are found in the source: the test fails while any regex in server.js still has the line-anchored shape.
// The requests are the ones the pages send (public/ideas.js, events.js, characters.js and decisions.js).
// Binds port 0 (the OS picks it), so it claims none; every write stays in this test's own temp folder.
// Run: node test-a-rename-follows-every-reference-on-a-line.js
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { maskJsComments } = require("./testlib-strip-comments.js");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-everyref-"));
const APP = path.join(ROOT, "appdata");
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(ROOT, "home"),
  HOI4_USER_DIR: path.join(ROOT, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(ROOT, "Documents"),
  HOI4_MODS_ROOT: path.join(ROOT, "mods"), NOVA_TEST_GAME_DETECTION: "off", HOI4_WORKSHOP_ROOT: path.join(ROOT, "workshop"),
});
for (const d of ["appdata", "home", "hoi4-user", "Documents", "mods", "workshop"]) fs.mkdirSync(path.join(ROOT, d), { recursive: true });
const server = require("./server.js");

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

// ── the shape, found in the source ─────────────────────────────────────────────────────────────────────────────
// The line-anchored lazy prefix, in both spellings a regex takes here: a literal (`(^|\n)([^\n#]*?`) and a RegExp
// string (`(^|\\n)([^\\n#]*?`). Comments are masked first, so the note that explains the fix is not counted.
{
  const code = maskJsComments(fs.readFileSync(path.join(__dirname, "server.js"), "utf8"));
  const shapes = ["(^|\\n)([^\\n#]*?", "(^|\\\\n)([^\\\\n#]*?"];
  const hits = [];
  code.split("\n").forEach((line, i) => { for (const s of shapes) if (line.includes(s)) hits.push(`server.js:${i + 1}: ${line.trim().slice(0, 140)}`); });
  console.log("\n[no walker in server.js still matches only the first reference on a line]");
  rec("⭐ no regex in server.js has the line-anchored `(^|\\n)([^\\n#]*?` prefix", hits.length === 0, hits);
  // …and the walkers that had it now go through the one splice helper.
  const callers = ["renameGrantRefsEverywhere", "renameIdeaRefsInFocusTrees", "renameEventRefsInCountryHistory", "renameCharacterRecruits"].map((fn) => {
    const at = code.indexOf(`function ${fn}(`);
    const next = at === -1 ? -1 : code.indexOf("\n  function ", at + 10);
    return { fn, found: at !== -1, splices: at !== -1 && code.slice(at, next === -1 ? undefined : next).includes("renameIdAtMaskedOffsets(") };
  });
  rec("each of the four walkers splices through renameIdAtMaskedOffsets", callers.every((c) => c.found && c.splices), callers);
}

const MODS = process.env.HOI4_MODS_ROOT;
const posix = (p) => p.split(path.sep).join("/");
function mkMod(name, dirs) {
  const dir = path.join(MODS, name);
  for (const d of dirs) fs.mkdirSync(path.join(dir, ...d.split("/")), { recursive: true });
  fs.writeFileSync(path.join(dir, "descriptor.mod"), `name="${name}"\nsupported_version="1.20.*"\n`);
  fs.writeFileSync(path.join(MODS, `${name}.mod`), `name="${name}"\npath="${posix(dir)}"\nsupported_version="1.20.*"\n`);
  return dir;
}
const w = (abs, text) => { fs.mkdirSync(path.dirname(abs), { recursive: true }); fs.writeFileSync(abs, text); return abs; };
const live = (text, id) => text.split("\n").filter((l) => {
  const code = l.replace(/#.*$/, "");
  return new RegExp(`(^|[^A-Za-z0-9_.])${id.replace(/\./g, "\\.")}(?![A-Za-z0-9_.])`).test(code);
});

const MOD = mkMod("everyref", ["common/ideas", "events", "common/national_focus", "history/countries", "common/characters",
  "common/decisions", "common/decisions/categories"]);
w(path.join(MOD, "common", "ideas", "x_fix.txt"), [
  "ideas = {",
  "\tcountry = {",
  "\t\tFIX_trail = {",
  "\t\t\tpicture = generic_morale_bonus",
  "\t\t\tmodifier = {",
  "\t\t\t\tstability_factor = 0.05",
  "\t\t\t}",
  "\t\t}",
  "\t\tother_one = {",
  "\t\t\tmodifier = {",
  "\t\t\t\twar_support_factor = 0.05",
  "\t\t\t}",
  "\t\t}",
  "\t}",
  "}",
  "",
].join("\n"));
const EVENTS = w(path.join(MOD, "events", "fxe2.txt"), [
  "add_namespace = fxe",
  "country_event = {",
  "\tid = fxe.1",
  "\ttrigger = { OR = { has_idea = other_one has_idea = FIX_trail } }",
  "\toption = {",
  "\t\tname = fxe.1.a",
  "\t\tadd_ideas = other_one add_ideas = FIX_trail",
  "\t\tremove_ideas = other_one remove_ideas = FIX_trail # remove_ideas = FIX_trail in a note stays",
  "\t\tswap_ideas = { remove_idea = other_one add_idea = FIX_trail } swap_ideas = { remove_idea = FIX_trail add_idea = other_one }",
  "\t\tadd_timed_idea = { idea = other_one days = 30 } add_timed_idea = { idea = FIX_trail days = 30 }",
  "\t\tmodify_timed_idea = { idea = other_one days = 5 } modify_timed_idea = { idea = FIX_trail days = 5 }",
  "\t\t# has_idea = FIX_trail add_ideas = FIX_trail   <- a commented-out line stays as it is",
  "\t\tadd_ideas = { other_one # FIX_trail was here once",
  "\t\t\tFIX_trail",
  "\t\t}",
  "\t\tadd_ideas = FIX_trail_extended",
  "\t}",
  "}",
  "",
].join("\n"));
const FOCUS = w(path.join(MOD, "common", "national_focus", "fx_tree.txt"), [
  "focus_tree = {",
  "\tid = fx_tree",
  "\tfocus = {",
  "\t\tid = fx_one",
  "\t\tcompletion_reward = { add_ideas = other_one add_ideas = FIX_trail }",
  "\t}",
  "}",
  "",
].join("\n"));

const srv = server.createApp().listen(0, "127.0.0.1", async () => {
  const PORT = srv.address().port;
  const post = (u, b) => fetch(`http://127.0.0.1:${PORT}${u}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) })
    .then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
  try {
    console.log("\n[a spirit rename: FIX_trail -> FIX_trail2, as the Spirit maker sends it]");
    {
      const otherBefore = (fs.readFileSync(EVENTS, "utf8").match(/\bother_one\b/g) || []).length;
      // public/ideas.js on a rename: the new id is not in the catalog, so mode is "create", and previousIdeaId is the
      // id the spirit was loaded as. The spirit is the mod's own, so no sourceRoot.
      const r = await post("/api/ideas/upsert-definition", {
        modPath: MOD, ideaId: "FIX_trail2", targetRelativeFile: "x_fix.txt", previousIdeaId: "FIX_trail",
        targetLocalizationPath: "localisation/english/custom_ideas_l_english.yml",
        name: "Fix Trail", desc: "", picture: "generic_morale_bonus",
        selectedEffects: ["allowed = {\nalways = yes\n}", "modifier = {\nstability_factor = 0.05\n}"],
        formSections: ["allowed", "equipment_bonus", "visible", "on_add", "modifier", "allowed_civil_war"],
        mode: "create", category: "country", traits: "", cost: "", removalCost: "", ledger: "",
      });
      rec("the rename went through", r.status === 200 && r.body && r.body.ok === true, r);
      const ev = fs.readFileSync(EVENTS, "utf8");
      rec("⭐ no live reference in the events file still names FIX_trail", live(ev, "FIX_trail").length === 0, live(ev, "FIX_trail"));
      rec("⭐ …the second has_idea in one OR is renamed", ev.includes("OR = { has_idea = other_one has_idea = FIX_trail2 } }"), ev.split("\n")[3]);
      rec("⭐ …and the second add_ideas on one line", ev.includes("add_ideas = other_one add_ideas = FIX_trail2\n"), ev.split("\n")[6]);
      rec("…and the second remove_ideas, its note left as it was",
        ev.includes("remove_ideas = other_one remove_ideas = FIX_trail2 # remove_ideas = FIX_trail in a note stays"), ev.split("\n")[7]);
      rec("…and both swap_ideas on one line",
        ev.includes("swap_ideas = { remove_idea = other_one add_idea = FIX_trail2 } swap_ideas = { remove_idea = FIX_trail2 add_idea = other_one }"), ev.split("\n")[8]);
      rec("…and the second add_timed_idea and modify_timed_idea",
        ev.includes("add_timed_idea = { idea = FIX_trail2 days = 30 }") && ev.includes("modify_timed_idea = { idea = FIX_trail2 days = 5 }"), ev.split("\n").slice(9, 11));
      rec("⭐ the commented-out line is left exactly as it was",
        ev.includes("\t\t# has_idea = FIX_trail add_ideas = FIX_trail   <- a commented-out line stays as it is"), ev.split("\n")[11]);
      rec("⭐ …and so is the id in a note inside a `{ … }` value, while the live one beside it follows",
        ev.includes("add_ideas = { other_one # FIX_trail was here once\n\t\t\tFIX_trail2\n\t\t}"), ev.split("\n").slice(12, 15));
      rec("…and a longer id that starts with the old one is not touched", ev.includes("add_ideas = FIX_trail_extended"), ev.split("\n")[15]);
      rec("…and the other spirit keeps every reference", (ev.match(/\bother_one\b/g) || []).length === otherBefore && otherBefore === 8,
        { before: otherBefore, after: (ev.match(/\bother_one\b/g) || []).length });
      const fo = fs.readFileSync(FOCUS, "utf8");
      rec("⭐ the focus reward with two add_ideas on one line follows", fo.includes("completion_reward = { add_ideas = other_one add_ideas = FIX_trail2 }"), fo);
    }

    console.log("\n[an event rename: fxe.1 -> fxe.7, scheduled twice on one history line]");
    {
      // The event walker's own pattern carries the id, so it reached the first `country_event = fxe.1` on a line
      // wherever it sat; what it missed was the SECOND, and the generic walker after it stops at the first
      // `country_event` of the line whatever its value. Both shapes are here.
      const HIST = w(path.join(MOD, "history", "countries", "ABC - Testland.txt"), [
        "capital = 1",
        "country_event = other_ns.1 country_event = fxe.1",
        "country_event = { id = other_ns.2 days = 3 } country_event = { id = fxe.1 days = 5 } # country_event = fxe.1",
        "news_event = fxe.10 news_event = fxe.1",
        "if = { limit = { has_dlc = \"La Resistance\" } country_event = fxe.1 } else = { country_event = fxe.1 }",
        "",
      ].join("\n"));
      const r = await post("/api/events/save", {
        modPath: MOD, namespace: "fxe", id: "7", previousEventId: "fxe.1", type: "country_event",
        title: "T", description: "D", triggeredOnly: "yes", options: [{ name: "fxe.7.a", title: "A", script: "" }],
      });
      rec("the rename went through", r.status === 200 && r.body && r.body.ok, r);
      const h = fs.readFileSync(HIST, "utf8");
      rec("⭐ the second bare schedule on a line follows", h.includes("country_event = other_ns.1 country_event = fxe.7\n"), h);
      rec("⭐ …and the second delayed one, its note left as it was",
        h.includes("country_event = { id = other_ns.2 days = 3 } country_event = { id = fxe.7 days = 5 } # country_event = fxe.1"), h);
      rec("…and the second news_event, while fxe.10 is not touched", h.includes("news_event = fxe.10 news_event = fxe.7"), h);
      rec("⭐ …and BOTH schedules of fxe.1 in one if/else line",
        h.includes("if = { limit = { has_dlc = \"La Resistance\" } country_event = fxe.7 } else = { country_event = fxe.7 }"), h);
      rec("…and no live line still names fxe.1", live(h, "fxe.1").length === 0, live(h, "fxe.1"));
    }

    console.log("\n[a character rename: ABC_joch -> ABC_jan_joch, recruited second on a line]");
    {
      w(path.join(MOD, "common", "characters", "custom_characters.txt"),
        "characters = {\n\tABC_joch = {\n\t\tname = ABC_joch\n\t\tcorps_commander = {\n\t\t\tskill = 3\n\t\t}\n\t}\n}\n");
      // As with events, the walker's pattern carries the token, so the first recruit of ABC_joch on a line was found
      // wherever it sat, and the second was not.
      const HIST = w(path.join(MOD, "history", "countries", "ABC - Testland.txt"),
        "capital = 1\nrecruit_character = someone_else recruit_character = ABC_joch # recruit_character = ABC_joch\nrecruit_character = ABC_joch_jr\n" +
        "if = { limit = { has_dlc = \"No Step Back\" } recruit_character = ABC_joch } else = { recruit_character = ABC_joch }\n");
      const r = await post("/api/characters/save", {
        modPath: MOD, token: "ABC_jan_joch", previousToken: "ABC_joch", previousFile: "custom_characters.txt",
        name: "Jan Joch", file: "custom_characters.txt", roleGeneral: true, generalType: "corps_commander", genSkill: 3,
      });
      rec("the rename went through", r.status === 200 && r.body && !r.body.error, r);
      const h = fs.readFileSync(HIST, "utf8");
      rec("⭐ the second recruit on a line follows, its note left as it was",
        h.includes("recruit_character = someone_else recruit_character = ABC_jan_joch # recruit_character = ABC_joch\n"), h);
      rec("…and a longer token that starts with the old one is not touched", h.includes("recruit_character = ABC_joch_jr\n"), h);
      rec("⭐ …and BOTH recruits of ABC_joch in one if/else line",
        h.includes("if = { limit = { has_dlc = \"No Step Back\" } recruit_character = ABC_jan_joch } else = { recruit_character = ABC_jan_joch }"), h);
    }

    console.log("\n[a decision rename: nova_old_decision -> nova_new_decision, named second on a line]");
    {
      const made = await post("/api/decisions/save", { modPath: MOD, id: "nova_old_decision", name: "Old", categoryId: "nova_decisions", cost: 25, days: 30 });
      rec("the decision was made", made.status === 200 && made.body && made.body.success !== false, made);
      const HIST = w(path.join(MOD, "history", "countries", "ABC - Testland.txt"), [
        "capital = 1",
        "activate_decision = nova_other activate_decision = nova_old_decision",
        "if = { limit = { has_decision = nova_other has_decision = nova_old_decision } }",
        "",
      ].join("\n"));
      const r = await post("/api/decisions/save", {
        modPath: MOD, id: "nova_new_decision", name: "New", categoryId: "nova_decisions", cost: 25, days: 30,
        previousId: "nova_old_decision", previousCategoryId: "nova_decisions",
      });
      rec("the rename went through", r.status === 200 && r.body && r.body.success !== false, r);
      const h = fs.readFileSync(HIST, "utf8");
      rec("⭐ the second activate_decision on a line follows", h.includes("activate_decision = nova_other activate_decision = nova_new_decision\n"), h);
      rec("⭐ …and the second has_decision", h.includes("has_decision = nova_other has_decision = nova_new_decision }"), h);
    }
  } catch (e) {
    rec("the run finished without an exception", false, e && e.stack);
  } finally {
    try { srv.closeAllConnections(); } catch (_) {}
    srv.close();
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
    console.log(`\ntest-a-rename-follows-every-reference-on-a-line: ${checks - fails.length}/${checks} checks passed`);
    if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
  }
});
srv.on("error", (e) => { console.error("listen error:", e.message); process.exit(1); });
