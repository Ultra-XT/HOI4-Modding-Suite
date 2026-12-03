// ⛔ #a-quoted-event-id-named-the-next-key — AN EVENT WHOSE id IS IN QUOTES IS NOT NAMED AFTER THE KEY BELOW IT.
//
// ownEventIdOfBlock (mod-index.js, #an-event-is-named-by-its-own-id) reads an event's id off a copy of the block with comments
// and quoted strings blanked, and that copy blanked the quote marks too. So for `id = "nepal.1"` the pattern `id\s*=\s*(\S+)`
// ran on across the blanked string to the next statement: ownEventIdOfBlock('country_event = {\n\tid = "nepal.1"\n\ttitle =
// nepal.1.t\n}') answered "title", and the Events list showed a card named "title" while Mod Health indexed an event "title".
// The readers before it skipped such a block, as it does again: the quote marks now stay in the copy the id is read from, so a
// quoted id names no event, and a string's contents are still blank. None of the 102,481 event blocks installed on the machine
// this was found on has a quoted id, so nothing that ships changes.
// Pinned on the reader itself, and on what the Events page and Mod Health read from a file holding such an event.
// Binds port 0, so it claims none. Every folder Nova writes to is this test's own mkdtemp sandbox.
// Run: node run-tests.js a-quoted-event-id
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-quoted-event-id-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game");
for (const d of [APP, MODS, GAME, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "workshop")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"), HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const { createApp } = require("./server.js");
const { ownEventIdOfBlock, scanEvents } = require("./mod-index.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  const why = ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600);
  console.log((ok ? "  ok   " : "  FAIL ") + label + why);
  if (!ok) fails.push(label + why);
};
const lf = (lines) => lines.join("\n") + "\n";

(async () => {
  const server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
  const BASE = "http://127.0.0.1:" + server.address().port;
  try {
    console.log("1. the reader");
    const cases = [
      ["⭐ a quoted id names no event (not the key below it)", "country_event = {\n\tid = \"nepal.1\"\n\ttitle = nepal.1.t\n}", ""],
      ["…nor in a CRLF file", "country_event = {\r\n\tid = \"nepal.1\"\r\n\ttitle = nepal.1.t\r\n}", ""],
      ["…nor with the string on its own line", "country_event = {\n\tid =\n\t\"nepal.1\"\n\tdesc = nepal.1.d\n}", ""],
      ["CONTROL: an id written plainly is read", "country_event = {\n\tid = nepal.1\n\ttitle = nepal.1.t\n}", "nepal.1"],
      ["CONTROL: an id after a comment is read across the comment", "country_event = {\n\tid = # the id\n\tnepal.2\n}", "nepal.2"],
      ["CONTROL: `id = x` inside a quoted string is not read, the block's own id is", "country_event = {\n\tlog = \"id = fake.1\"\n\tid = real.1\n}", "real.1"],
      ["CONTROL: a quote inside a comment opens no string", "country_event = {\n\t# a \"quoted\" note, and an id = fake.2\n\tid = real.2\n}", "real.2"],
      ["CONTROL: a string holding a brace before the id", "country_event = {\n\tlog = \"} id = fake.3\"\n\tid = real.3\n}", "real.3"],
      ["CONTROL: an id fired inside the block before its own is not its own", "country_event = {\n\timmediate = { country_event = { id = other.1 } }\n\tid = real.4\n}", "real.4"],
    ];
    for (const [label, block, want] of cases) {
      const got = ownEventIdOfBlock(block);
      rec(`${label}: ${JSON.stringify(want)}`, got === want, { got });
    }

    console.log("\n2. what the Events page and Mod Health read from a file holding one");
    const mod = path.join(MODS, "quoted_id");
    const desc = `version="1.0"\nname="quoted_id"\nsupported_version="1.*"\n`;
    fs.mkdirSync(path.join(mod, "events"), { recursive: true });
    fs.writeFileSync(path.join(mod, "descriptor.mod"), desc);
    fs.writeFileSync(path.join(MODS, "quoted_id.mod"), desc + `path="${mod.split(path.sep).join("/")}"\n`);
    fs.writeFileSync(path.join(mod, "events", "q.txt"), lf(["add_namespace = qid", "", "country_event = {", "\tid = \"qid.1\"", "\ttitle = qid.1.t",
      "\tis_triggered_only = yes", "}", "", "country_event = {", "\tid = qid.2", "\ttitle = qid.2.t", "\tis_triggered_only = yes", "}"]));
    // public/events.js loadEvents(): GET /api/events/list?modPath=…
    const list = await (await fetch(`${BASE}/api/events/list?modPath=${encodeURIComponent(mod)}`)).json();
    const ids = (list.events || []).map((e) => e.fullId).filter(Boolean);
    rec("⭐ the Events list has no event named \"title\"", !ids.includes("title"), ids);
    rec("CONTROL: …and lists qid.2", ids.includes("qid.2"), ids);
    const scanned = scanEvents(mod).map((e) => e.id);
    rec("⭐ Mod Health's event index has no event named \"title\"", !scanned.includes("title"), scanned);
    rec("CONTROL: …and indexes qid.2", scanned.includes("qid.2"), scanned);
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
  const MIN = 13;
  if (checks < MIN) console.log(`only ${checks} checks ran, expected ${MIN}`);
  process.exitCode = fails.length || checks < MIN ? 1 : 0;
})();
