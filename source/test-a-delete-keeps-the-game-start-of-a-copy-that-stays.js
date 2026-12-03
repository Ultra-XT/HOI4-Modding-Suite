// ⛔ #a-delete-unwired-a-copy-that-stays — DELETING ONE OF TWO COPIES OF A DECISION OR AN EVENT LEAVES THE GAME START OF THE COPY
// THAT STAYS.
//
// THE DEFECT (measured at d9708234 and at 45ff75bd through the pages' own requests, on a sandboxed copy): a mod defines the decision
// rv_two once in rv_two_a.txt and once in rv_two_b.txt, and a country history starts it, `activate_decision = rv_two`. Delete on the
// card under rv_two_b.txt took b's copy out (as it should) and then unwired the id from every history: the activate_decision line
// went, so the copy that stays in rv_two_a.txt no longer started active, and the dangling-reference note named rv_two_a.txt, the
// surviving definition, as "a reference to a decision that no longer exists". The localisation strip right above it, and the rename's
// cleanup, already asked decisionIdStillPresent first; the unwire never did. The Events maker's Delete had the same shape: it says
// the event "is STILL defined in ev_a.txt, so it will still load in game", and took its `country_event = { id = … }` out of every
// history all the same, with the same note beside it.
//
// THE FIX (server.js): /api/decisions/delete-definition unwires only when decisionIdStillPresent says no file defines the id any
// more; /api/events/delete-definition only when no other file defines the event (its `survivors`, computed before the unwire now).
// What this pins, through the bodies public/decisions.js and public/events.js send ({ modPath, categoryId, decisionId, fileName } and
// { modPath, eventId, fileName }), on a fresh copy of the mod for each Delete:
//   · deleting b's copy of rv_two, or of the event rvev.1, leaves the country history byte-identical, takes no backup of it, and says
//     nothing about a reference to something that no longer exists; the other file's copy is byte-identical;
//   · CONTROLS: rv_one and rvev.2, each defined once, are deleted and unwired exactly as before: only their own history line goes,
//     with one backup of the history (so the backup check above is not vacuous).
// Binds port 0 only; every folder Nova writes to is this test's own mkdtemp sandbox.
// Run: node run-tests.js a-delete-keeps-the-game-start
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-delete-copy-stays-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game");
for (const d of [APP, MODS, GAME, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "workshop")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"), HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const { createApp } = require("./server.js");
const { maskJsComments } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  const why = ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600);
  console.log((ok ? "  ok   " : "  FAIL ") + label + why);
  if (!ok) fails.push(label);
};
const BOM = String.fromCharCode(0xfeff);
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, "utf8"); };
const BACKUPS = path.join(APP, "NovaModdingSuite", "backups");
const HIST_REL = path.join("history", "countries", "AAA - Aland.txt");
// The backup pool names a copy after the file's whole path, its separators turned into "__".
const historyBackups = (modName) => {
  try { return fs.readdirSync(BACKUPS).filter((n) => n.includes("__" + modName + "__") && n.endsWith("AAA - Aland.txt")); } catch (_) { return []; }
};

// ── The fixture: rv_two and rvev.1 once in each of two files; rv_one and rvev.2 (the controls) once. A history starts all four,
// written the way Nova's own Startup toggles write them, under a BOM and the author's own comment.
const A_DEC = "rv_cat = {\n\t# a's copy\n\trv_two = {\n\t\ticon = generic_decision\n\t\tcost = 20\n\t}\n}\n";
const B_DEC = "rv_cat = {\n\trv_two = {\n\t\ticon = generic_decision\n\t\tcost = 21\n\t}\n\trv_one = {\n\t\ticon = generic_decision\n\t\tcost = 5\n\t}\n}\n";
const EV = (n, note) => `country_event = {\n\tid = rvev.${n}\n\ttitle = rvev.${n}.t\n\tis_triggered_only = yes\n\t# ${note}\n\toption = { name = rvev.${n}.a }\n}\n`;
const HISTORY = BOM + "# Aland's start, by hand\ncapital = 1\nactivate_decision = rv_two\nactivate_decision = rv_one\n" +
  "country_event = { id = rvev.1 hours = 1 }\ncountry_event = { id = rvev.2 hours = 1 }\n";
let modN = 0;
function mkMod() {
  const name = `rv_copy_${++modN}`;
  const root = path.join(MODS, name);
  const desc = `version="1.0"\nname="${name}"\nsupported_version="1.*"\n`;
  put(path.join(root, "descriptor.mod"), desc);
  put(path.join(MODS, name + ".mod"), desc + `path="${root.split(path.sep).join("/")}"\n`);
  put(path.join(root, "common", "decisions", "categories", "rv_cat.txt"), "rv_cat = {\n\ticon = generic_decision\n}\n");
  put(path.join(root, "common", "decisions", "rv_two_a.txt"), A_DEC);
  put(path.join(root, "common", "decisions", "rv_two_b.txt"), B_DEC);
  put(path.join(root, "events", "ev_a.txt"), "add_namespace = rvev\n\n" + EV(1, "a's copy") + "\n" + EV(2, "only here"));
  put(path.join(root, "events", "ev_b.txt"), "add_namespace = rvev\n\n" + EV(1, "b's copy") + "\n" + EV(3, "keeps the file"));
  put(path.join(root, "localisation", "english", "rv_l_english.yml"), BOM + 'l_english:\n rv_two:0 "Two Homes"\n rv_one:0 "One Home"\n');
  put(path.join(root, HIST_REL), HISTORY);
  return { name, root, read: (rel) => fs.readFileSync(path.join(root, rel), "utf8") };
}

(async () => {
  const server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
  const BASE = "http://127.0.0.1:" + server.address().port;
  const post = async (ep, body) => {
    const r = await fetch(BASE + ep, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  try {
    // ── 0. the bodies this test sends are the pages' own (comment-masked source).
    const decSrc = maskJsComments(fs.readFileSync(path.join(__dirname, "public", "decisions.js"), "utf8"));
    const evSrc = maskJsComments(fs.readFileSync(path.join(__dirname, "public", "events.js"), "utf8"));
    rec("public/decisions.js's Delete sends { modPath, categoryId, decisionId, fileName: homeFileFor(…) }",
      /fetch\("\/api\/decisions\/delete-definition"[\s\S]{0,300}?modPath: getModPath\(\),\s*categoryId,\s*decisionId: id,\s*fileName: homeFileFor\(categoryId, id\)/.test(decSrc));
    rec("public/events.js's Delete sends { modPath, eventId, fileName: the card's file }",
      /fetch\("\/api\/events\/delete-definition"[\s\S]{0,300}?modPath: getModPath\(\),\s*eventId: fullId,[\s\S]{0,120}?fileName: loadedEventFileName/.test(evSrc));

    console.log("\n1. ⭐⭐⭐ a decision defined in two files: Delete on b's card leaves the history that starts it");
    {
      const m = mkMod();
      const aBefore = m.read("common/decisions/rv_two_a.txt");
      // decisions.js: homeFileFor answers the opened card's file (test-a-decision-in-two-files-is-saved-where-it-was-opened.js pins it)
      const r = await post("/api/decisions/delete-definition", { modPath: m.root, categoryId: "rv_cat", decisionId: "rv_two", fileName: "rv_two_b.txt" });
      rec("the Delete answers ok", r.status === 200 && r.body.ok === true, r.body);
      rec("…b's copy is gone", !/rv_two = \{/.test(m.read("common/decisions/rv_two_b.txt")), m.read("common/decisions/rv_two_b.txt"));
      rec("…a's copy, the one that stays, is byte-identical", m.read("common/decisions/rv_two_a.txt") === aBefore);
      rec("⭐⭐⭐ …the country history still starts it: byte-identical", m.read(HIST_REL) === HISTORY, m.read(HIST_REL));
      rec("…and was not backed up (it was not written)", historyBackups(m.name).length === 0, historyBackups(m.name));
      rec("⭐ …and the answer calls nothing a reference to a decision that no longer exists", !/no longer exists|rv_two_a\.txt/.test(String(r.body.refWarning || "")), r.body.refWarning);
    }

    console.log("\n2. CONTROL: a decision defined once is deleted and unwired as before");
    {
      const m = mkMod();
      const r = await post("/api/decisions/delete-definition", { modPath: m.root, categoryId: "rv_cat", decisionId: "rv_one", fileName: "rv_two_b.txt" });
      rec("the Delete answers ok", r.status === 200 && r.body.ok === true, r.body);
      rec("…rv_one is gone from b, and b's rv_two stays", !/rv_one = \{/.test(m.read("common/decisions/rv_two_b.txt")) && /rv_two = \{/.test(m.read("common/decisions/rv_two_b.txt")));
      rec("…the history lost exactly its activate_decision line", m.read(HIST_REL) === HISTORY.replace("activate_decision = rv_one\n", ""), m.read(HIST_REL));
      rec("…after one backup of the history", historyBackups(m.name).length === 1, historyBackups(m.name));
    }

    console.log("\n3. ⭐⭐⭐ an event defined in two files: Delete on b's card leaves the history that fires it");
    {
      const m = mkMod();
      const aBefore = m.read("events/ev_a.txt");
      const r = await post("/api/events/delete-definition", { modPath: m.root, eventId: "rvev.1", fileName: "ev_b.txt" });
      rec("the Delete answers ok, from ev_b.txt, naming ev_a.txt as still defining it",
        r.status === 200 && r.body.ok === true && r.body.deletedFromFile === "ev_b.txt" && JSON.stringify(r.body.remainingDefinitionFiles) === '["ev_a.txt"]', r.body);
      rec("…b's copy is gone", !/id = rvev\.1\b/.test(m.read("events/ev_b.txt")), m.read("events/ev_b.txt"));
      rec("…a's copy, the one that stays, is byte-identical", m.read("events/ev_a.txt") === aBefore);
      rec("⭐⭐⭐ …the country history still fires it: byte-identical", m.read(HIST_REL) === HISTORY, m.read(HIST_REL));
      rec("…and was not backed up (it was not written)", historyBackups(m.name).length === 0, historyBackups(m.name));
      const w = String(r.body.refWarning || "");
      rec("⭐ …the answer still says it will load in game, and calls nothing a reference to an event that no longer exists",
        /STILL defined in ev_a\.txt/.test(w) && !/no longer exists/.test(w), w);
    }

    console.log("\n4. CONTROL: an event defined once is deleted and unwired as before");
    {
      const m = mkMod();
      const r = await post("/api/events/delete-definition", { modPath: m.root, eventId: "rvev.2", fileName: "ev_a.txt" });
      rec("the Delete answers ok, with no file still defining it", r.status === 200 && r.body.ok === true && Array.isArray(r.body.remainingDefinitionFiles) && !r.body.remainingDefinitionFiles.length, r.body);
      rec("…the history lost exactly its country_event line", m.read(HIST_REL) === HISTORY.replace("country_event = { id = rvev.2 hours = 1 }\n", ""), m.read(HIST_REL));
      rec("…after one backup of the history", historyBackups(m.name).length === 1, historyBackups(m.name));
    }
  } catch (e) {
    console.error(e);
    fails.push("threw: " + e.message);
  } finally {
    try { server.closeAllConnections(); } catch (_) { /* older node */ }
    server.close();
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp: left to the OS */ }
  }
  if (fails.length) fails.forEach((f) => console.log("   FAILED: " + f));
  console.log("\n" + (fails.length ? "FAILED " + fails.length + "/" + checks : "PASSED " + checks + "/" + checks));
  const MIN = 21;
  if (checks < MIN) console.log(`only ${checks} checks ran, expected ${MIN}`);
  process.exitCode = fails.length || checks < MIN ? 1 : 0;
})();
