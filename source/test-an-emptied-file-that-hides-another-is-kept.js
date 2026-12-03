// ⛔ #an-emptied-file-that-hides-another-is-kept — DELETING THE LAST EVENT OR CHARACTER OF A FILE KEEPS THE FILE WHEN IT STILL
// DOES SOMETHING.
//
// The event delete removed an events file once no event was left in it, and the character delete removed a characters file
// once its `characters = { }` was empty. HOI4 replaces a file wholesale at the same relative path, so a mod's copy of a lower
// layer's file is how the mod takes that file's content out of the game: removing the emptied copy brought the lower file back.
// On copies: an add-on over Millennium Dawn holding MD's events/Nepal.txt deleted nepal.2, nepal.3 and then nepal.1, and the
// list then showed all three again, inherited from MD; a mod holding the base game's common/characters/CRI.txt deleted
// CRI_ilyas_tarkhan and the base game's character loaded again. Both answered ok, removedEmptyFile:true, with no word.
// An events file can also hold the only `add_namespace` that other files' events need, and an event whose namespace nothing
// declares does not load (Novum Vexillum's Britain_News.txt declares `news` for 65 events in 6 other files).
//
// Now, before removing an emptied file, both deletes ask whether a lower layer (the base game, or a mod this one depends on,
// as getActiveRoots loads them for that folder, so not when the mod's own replace_path unloads it) has a file at the same
// relative path, case-insensitively; and the event delete keeps any events file that still declares a namespace. A kept file
// holds what is left: its add_namespace lines, or `characters = {` and `}`. The answer says so in refWarning, which every page
// shows (loading-overlay.js), and keptEmptyFile:true. An ordinary file of the mod's own is still tidied away.
//
// The requests are the pages' own: events.js sends { modPath, eventId, fileName }, characters.js { modPath, token, file }.
// Binds port 0, so it claims none. Every folder Nova writes to is this test's own mkdtemp sandbox.
// Run: node run-tests.js an-emptied-file-that-hides-another-is-kept
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-emptied-file-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game");
for (const d of [APP, MODS, GAME, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "workshop")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"), HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const { createApp } = require("./server.js");
{
  const realLog = console.log;
  console.log = (...a) => { if (typeof a[0] === "string" && a[0].startsWith("[API REQUEST]")) return; realLog(...a); };
}

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700)));
  if (!ok) fails.push(label);
};
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, "utf8"); };
const read = (file) => fs.readFileSync(file, "utf8");
const crlf = (lines) => lines.join("\r\n") + "\r\n";

const EVENT = (id) => [
  "country_event = {",
  `\tid = ${id}`,
  `\ttitle = ${id}.t`,
  "\tis_triggered_only = yes",
  "\toption = {",
  `\t\tname = ${id}.a`,
  "\t}",
  "}",
];
const WITH_NS = (ns, ids) => crlf([`add_namespace = ${ns}`, "", ...ids.flatMap((id) => [...EVENT(id), ""])]);
const NO_NS = (ids) => crlf(ids.flatMap((id) => [...EVENT(id), ""]));
const CHARS = (tokens) => crlf(["characters = {", ...tokens.flatMap((t) => [
  `\t${t} = {`,
  `\t\tname = ${t}`,
  "\t\tcorps_commander = {",
  "\t\t\tskill = 2",
  "\t\t\tattack_skill = 2",
  "\t\t\tdefense_skill = 2",
  "\t\t\tplanning_skill = 2",
  "\t\t\tlogistics_skill = 2",
  "\t\t}",
  "\t}",
]), "}"]);

// The lower layers: the base game, and a mod an add-on depends on.
put(path.join(GAME, "events", "LOWEV.txt"), WITH_NS("lowev", ["lowev.1"]));
put(path.join(GAME, "events", "LOWNS.txt"), NO_NS(["lowev.5"]));
put(path.join(GAME, "common", "characters", "LOW.txt"), CHARS(["LOW_guy"]));

const DESC = (name, extra = "") => `version="1.0"\nname="${name}"\nsupported_version="1.*"\n${extra}`;
function mkMod(folder, files, extra = "") {
  const dir = path.join(MODS, folder);
  put(path.join(dir, "descriptor.mod"), DESC(folder, extra));
  put(path.join(MODS, folder + ".mod"), DESC(folder, extra) + `path="${dir.replace(/\\/g, "/")}"\n`);
  for (const [rel, text] of Object.entries(files)) put(path.join(dir, ...rel.split("/")), text);
  return dir;
}
mkMod("f3base", {
  "events/BASEEV.txt": NO_NS(["lowev.7"]),
  "common/characters/BASE.txt": CHARS(["BASE_guy"]),
});

function serve(app) {
  return new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve({ base: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((r) => { try { s.closeAllConnections(); } catch (_) {} s.close(r); }) }));
  });
}

(async () => {
  const live = await serve(createApp());
  const post = async (route, body) => {
    const r = await fetch(live.base + route, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    let b = null; try { b = await r.json(); } catch (_) { b = null; }
    return { status: r.status, body: b };
  };
  // What events.js and characters.js send.
  const delEvent = (modPath, eventId, fileName) => post("/api/events/delete-definition", { modPath, eventId, fileName });
  const delChar = (modPath, token, file) => post("/api/characters/delete", { modPath, token, file });
  const ok = (r) => r.status === 200 && !!(r.body && r.body.ok);
  const says = (r, ...bits) => !!(r.body && typeof r.body.refWarning === "string" && bits.every((b) => r.body.refWarning.includes(b)));
  try {
    console.log("\n[1] a mod on the base game holding copies of the base game's files");
    {
      const mod = mkMod("f3-shadow", {
        "events/LOWEV.txt": WITH_NS("lowev", ["lowev.1"]),
        "events/LOWNS.txt": NO_NS(["lowev.5"]),
        "common/characters/LOW.txt": CHARS(["LOW_guy"]),
      });
      const ev = path.join(mod, "events", "LOWNS.txt");
      const r1 = await delEvent(mod, "lowev.5", "LOWNS.txt");
      rec("deleting the last event of LOWNS.txt answers ok", ok(r1), r1);
      rec("⭐ …and LOWNS.txt is still there, with no event in it", fs.existsSync(ev) && !/country_event/.test(read(ev)), fs.existsSync(ev) ? read(ev) : "(gone)");
      rec("⭐ …and the answer says it was kept, and why", !!(r1.body && r1.body.keptEmptyFile === true && r1.body.removedEmptyFile === false) && says(r1, "LOWNS.txt", "kept", "base game"), r1.body);

      const ch = path.join(mod, "common", "characters", "LOW.txt");
      const r2 = await delChar(mod, "LOW_guy", "LOW.txt");
      rec("deleting the last character of LOW.txt answers ok", ok(r2), r2);
      rec("⭐ …and LOW.txt is still there as an empty characters block", fs.existsSync(ch) && read(ch) === "characters = {\r\n}\r\n", fs.existsSync(ch) ? JSON.stringify(read(ch)) : "(gone)");
      rec("⭐ …and the answer says it was kept, and why", !!(r2.body && r2.body.keptEmptyFile === true && r2.body.removedEmptyFile === false) && says(r2, "LOW.txt", "kept", "base game"), r2.body);

      const ns = path.join(mod, "events", "LOWEV.txt");
      const r3 = await delEvent(mod, "lowev.1", "LOWEV.txt");
      rec("deleting the last event of LOWEV.txt (it declares lowev) answers ok, and the file stays with its namespace line",
        ok(r3) && fs.existsSync(ns) && /^add_namespace = lowev\r?$/m.test(read(ns)) && !/country_event/.test(read(ns)), { r3: r3.body, text: fs.existsSync(ns) ? read(ns) : "(gone)" });
    }

    console.log("\n[2] the same names in other capitals: Windows and the game match them anyway");
    {
      const mod = mkMod("f3-case", { "events/lowns.txt": NO_NS(["lowev.5"]), "common/characters/low.txt": CHARS(["LOW_guy"]) });
      const r1 = await delEvent(mod, "lowev.5", "lowns.txt");
      rec("⭐ lowns.txt is kept", ok(r1) && fs.existsSync(path.join(mod, "events", "lowns.txt")) && !!(r1.body && r1.body.keptEmptyFile), r1.body);
      const r2 = await delChar(mod, "LOW_guy", "low.txt");
      rec("⭐ low.txt is kept", ok(r2) && fs.existsSync(path.join(mod, "common", "characters", "low.txt")) && !!(r2.body && r2.body.keptEmptyFile), r2.body);
    }

    console.log("\n[3] an add-on holding copies of its dependency's files");
    {
      const mod = mkMod("f3-addon", { "events/BASEEV.txt": NO_NS(["lowev.7"]), "common/characters/BASE.txt": CHARS(["BASE_guy"]) }, 'dependencies = {\n\t"f3base"\n}\n');
      const r1 = await delEvent(mod, "lowev.7", "BASEEV.txt");
      rec("⭐ BASEEV.txt is kept, and the answer names the dependency's file", ok(r1) && fs.existsSync(path.join(mod, "events", "BASEEV.txt")) && says(r1, "BASEEV.txt", "kept", "depends on"), r1.body);
      const r2 = await delChar(mod, "BASE_guy", "BASE.txt");
      rec("⭐ BASE.txt is kept, and the answer names the dependency's file", ok(r2) && fs.existsSync(path.join(mod, "common", "characters", "BASE.txt")) && says(r2, "BASE.txt", "kept", "depends on"), r2.body);
    }

    console.log("\n[4] CONTROLS: an ordinary file of the mod's own is still tidied away");
    {
      const mod = mkMod("f3-own", {
        "events/mine.txt": WITH_NS("mine", ["mine.1"]),
        "events/more.txt": NO_NS(["mine.2"]),
        // A byte-order mark in front of the only namespace line: 24 of the base game's 129 events files start that way.
        "events/bom.txt": "﻿" + WITH_NS("bomns", ["bomns.1"]),
        "common/characters/mine.txt": CHARS(["MINE_guy"]),
      });
      const r1 = await delEvent(mod, "mine.2", "more.txt");
      rec("an events file with no namespace line and no lower copy is removed", ok(r1) && !fs.existsSync(path.join(mod, "events", "more.txt")) && !!(r1.body && r1.body.removedEmptyFile === true && !r1.body.keptEmptyFile), r1.body);
      const r2 = await delChar(mod, "MINE_guy", "mine.txt");
      rec("a characters file with no lower copy is removed", ok(r2) && !fs.existsSync(path.join(mod, "common", "characters", "mine.txt")) && !!(r2.body && r2.body.removedEmptyFile === true && !r2.body.keptEmptyFile), r2.body);
      const r3 = await delEvent(mod, "mine.1", "mine.txt");
      const f3 = path.join(mod, "events", "mine.txt");
      rec("⭐ an events file of the mod's own that declares a namespace is kept, with its namespace line, and says why",
        ok(r3) && fs.existsSync(f3) && /^add_namespace = mine\r?$/m.test(read(f3)) && !!(r3.body && r3.body.keptEmptyFile) && says(r3, "mine.txt", "add_namespace"), r3.body);
      const r4 = await delEvent(mod, "bomns.1", "bom.txt");
      const f4 = path.join(mod, "events", "bom.txt");
      rec("⭐ …and so is one whose only namespace line follows a byte-order mark",
        ok(r4) && fs.existsSync(f4) && read(f4).startsWith("﻿add_namespace = bomns") && !!(r4.body && r4.body.keptEmptyFile), { r4: r4.body, text: fs.existsSync(f4) ? JSON.stringify(read(f4)) : "(gone)" });
    }

    console.log("\n[5] CONTROLS: a mod whose replace_path unloads the folder hides nothing by keeping a file there");
    {
      const mod = mkMod("f3-rp", { "events/LOWNS.txt": NO_NS(["lowev.5"]), "common/characters/LOW.txt": CHARS(["LOW_guy"]) },
        'replace_path = "events"\nreplace_path = "common/characters"\n');
      const r1 = await delEvent(mod, "lowev.5", "LOWNS.txt");
      rec("LOWNS.txt is removed", ok(r1) && !fs.existsSync(path.join(mod, "events", "LOWNS.txt")) && !!(r1.body && r1.body.removedEmptyFile === true), r1.body);
      const r2 = await delChar(mod, "LOW_guy", "LOW.txt");
      rec("LOW.txt is removed", ok(r2) && !fs.existsSync(path.join(mod, "common", "characters", "LOW.txt")) && !!(r2.body && r2.body.removedEmptyFile === true), r2.body);
    }

    console.log("\n[6] the lower layers themselves are untouched");
    rec("the base game's and the dependency's files are as written",
      read(path.join(GAME, "events", "LOWNS.txt")) === NO_NS(["lowev.5"]) && read(path.join(GAME, "common", "characters", "LOW.txt")) === CHARS(["LOW_guy"])
      && read(path.join(MODS, "f3base", "events", "BASEEV.txt")) === NO_NS(["lowev.7"]) && read(path.join(MODS, "f3base", "common", "characters", "BASE.txt")) === CHARS(["BASE_guy"]));
  } catch (e) {
    rec("HARNESS", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    await live.close();
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp */ }
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exit(1); }
  if (checks < 18) { console.log(`only ${checks} checks ran — expected at least 18`); process.exit(1); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
