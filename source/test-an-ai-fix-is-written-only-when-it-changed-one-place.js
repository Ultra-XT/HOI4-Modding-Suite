// ⛔ #an-ai-fix-changed-more-than-one-place, #an-ai-fix-the-model-did-not-finish — MOD HEALTH WRITES AN AI ANSWER ONLY WHEN THE
// MODEL FINISHED IT, AND IT CHANGED THE FILE IN ONE PLACE.
//
// The card's "✨ AI Auto-Fix" (POST /api/modhealth/fix, every rule the deterministic tier does not cover) sends the whole file to
// the model and writes the whole answer back. Its gates asked only that the answer be non-empty, changed, brace-balanced and within
// max(1,500, 2%) characters of the file's size; finishReason was never read. Reproduced at fd43801b through this route with the
// model stood in for in-process (as test-a-card-fix-does-not-decode-a-legacy-localisation-file.js does), on a copy of the base
// game's events/Britain.txt with one call pointed at britain.999: an answer that fixed the call AND dropped the file's last event
// (549 characters) was written and reported as "AI applied a minimal fix … (23764 → 23212 bytes)"; so were an answer that dropped
// britain.12 from the middle, one that dropped all 36 comment lines, and the same last-event answer marked MAX_TOKENS. The rescan
// then read Healthy. /api/ai/logic already refuses an answer the model did not finish; this route never adopted it.
//
// Now: an answer whose finishReason is there and is not STOP is not written (cut off, blocked, …), and after the size gate, the
// answer must differ from the file in ONE window no wider than that same budget, compared with a leading BOM, the line-ending
// style, indentation, trailing blanks and blank lines ignored, but not a line break, since a `#` comment ends there
// (#an-ai-fix-joined-a-line-to-a-comment: the first form of this check squashed line breaks to spaces too, and wrote an answer that
// pulled every event's `fire_only_once = yes` up onto the note line above it, commenting all 30 out). What this pins, through the
// requests the Mod Health page sends (GET /api/mod/index?fresh=1, then the card's POST /api/modhealth/fix { modPath, problem,
// apiKey }), on a 30-event file (BOM, LF, no line break at its end, accents in its notes and log lines, a statement under each
// note) whose first event calls tst.999:
//   · WRITTEN, as before: the fix alone; the fix without the BOM; with every line's trailing blanks stripped; with every blank line
//     dropped; the call removed instead of corrected; a second change beside the fix; a CRLF copy of the file answered in LF; an
//     answer with no finishReason at all (the stand-in the other test uses) and one that says STOP;
//   · REFUSED, the file byte-identical and no backup taken: the fix + the last event dropped; + an event from the middle dropped;
//     + every comment dropped; + every accent stripped; + one value changed far from the fix; + every event's statement pulled up
//     onto the note line above it; + one such statement far from the fix; + one note far from the fix split in two; the fix alone
//     marked MAX_TOKENS, SAFETY, BLOCKLIST (either case: it is said to be blocked, not "did not finish") or OTHER — each answer
//     saying which check refused it;
//   · A FENCED ANSWER (#an-ai-fix-writes-only-its-fenced-file) is written as the block's content only: after "Here is the corrected
//     file:" (that sentence was written as the file's first line, above add_namespace), with a sentence after the fence too, in a
//     fence tagged hoi4 (the 4 was written above the file); a fence never closed and a stray closing fence are written as before;
//     a second block after the file is refused as more than one block. A fence at the END of a line is a fence too: a block closed
//     on the file's last line ("}```", the file having no line break at its end) is written as the fix, on the 30-event file (it
//     was refused) and on a small one ("}```" was written), with a sentence after it too; so is a fence opened at the end of the
//     sentence before it, and one whose closing fence is written twice (refused as a second block). ONE fence with words on both
//     sides is refused: taken as an opening fence, the sentence after it was written as the whole small file.
//   · ⛔ #an-ai-answer-that-is-not-the-file — AN ANSWER THAT IS NOT THE FILE is refused on a file under the size budget's 1,500-
//     character floor, where no older gate could: a sentence saying the AI could not fix it (it was written as the whole file and
//     reported as applied), the same sentence in a fence, and another file; the fix alone and the call removed are still written.
// The model is a stand-in inside this process: nothing here reaches the network. Binds port 0, so it claims none. Every folder Nova
// writes to is this test's own mkdtemp sandbox.
// Run: node run-tests.js an-ai-fix-is-written-only
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-ai-one-place-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game");
for (const d of [APP, MODS, GAME, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "workshop")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"), HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");

// The model, stood in for INSIDE this process: server.js calls the global fetch, so every request it would send to Google is
// answered here, and none leaves the machine. Each case sets what the next answer is: a function of the file the prompt carries,
// and the finishReason to put beside it (none at all when undefined).
const realFetch = global.fetch;
const asked = { list: 0, generate: 0 };
let NEXT = null;
const BEGIN = "----- BEGIN CURRENT FILE CONTENT -----\n", END = "\n----- END CURRENT FILE CONTENT -----";
global.fetch = async (url, opts) => {
  const u = String(url);
  if (!u.includes("generativelanguage.googleapis.com")) return realFetch(url, opts);
  if (u.includes("/models?")) {
    asked.list++;
    return { json: async () => ({ models: [{ name: "models/gemini-flash-latest", supportedGenerationMethods: ["generateContent"] }] }) };
  }
  asked.generate++;
  const prompt = String((((JSON.parse(String((opts && opts.body) || "{}")).contents || [])[0] || {}).parts || [{}])[0].text || "");
  const a = prompt.indexOf(BEGIN), b = prompt.indexOf(END, a + BEGIN.length);
  const file = a >= 0 && b > a ? prompt.slice(a + BEGIN.length, b) : "";
  const candidate = { content: { parts: [{ text: NEXT.reply(file) }] } };
  if (NEXT.finishReason !== undefined) candidate.finishReason = NEXT.finishReason;
  return { json: async () => ({ candidates: [candidate] }) };
};
const { createApp } = require("./server.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  const why = ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600);
  console.log((ok ? "  ok   " : "  FAIL ") + label + why);
  if (!ok) fails.push(label);   // the detail is printed above; the runner shows the last 12 lines only, so the summary stays one line each
};
const BOM = String.fromCharCode(0xfeff);
const COMBINING = new RegExp("[" + String.fromCharCode(0x300) + "-" + String.fromCharCode(0x36f) + "]", "g");
const BACKUPS = path.join(APP, "NovaModdingSuite", "backups");
const backupsOf = (fileName) => { try { return fs.readdirSync(BACKUPS).filter((n) => n.endsWith("__" + fileName)); } catch (_) { return []; } };

// ── The fixture: 30 events, the first calling tst.999, which nothing defines. Notes with accents and trailing blanks in every
// event; each event about 400 characters, so the file is some 12,000 and an event at its end is far from the fix.
const EVENT = (n) => [
  "country_event = {",
  `\tid = tst.${n}`,
  `\ttitle = tst.${n}.t`,
  `\tdesc = tst.${n}.d`,
  "\tpicture = GFX_report_event_generic_read_write",
  "\tis_triggered_only = yes",
  `\t# Réforme ${n}, by hand   `,
  "\tfire_only_once = yes",
  "\toption = {",
  `\t\tname = tst.${n}.a`,
  `\t\tlog = "[GetDateText]: Élysée tst.${n} option a, as the author logs it"`,
  n === 1 ? "\t\tcountry_event = { days = 1 id = tst.999 }" : `\t\tadd_political_power = ${n * 5}`,
  "\t}",
  "\toption = {",
  `\t\tname = tst.${n}.b`,
  `\t\tadd_stability = 0.0${n % 9 + 1}`,
  "\t}",
  "}",
].join("\n");
const EVENTS = Array.from({ length: 30 }, (_, i) => EVENT(i + 1));
const FILE = BOM + "add_namespace = tst\n\n# ── The tst events ──   \n# Written by hand; Nova must not lose a line of it.\n\n" + EVENTS.join("\n\n");
const FIX = (t) => t.replace("id = tst.999 }", "id = tst.2 }");

let modN = 0;
function mkMod(text) {
  const name = `ai_mod_${++modN}`;
  const root = path.join(MODS, name);
  const desc = `version="1.0"\nname="${name}"\nsupported_version="1.20.*"\n`;
  fs.mkdirSync(path.join(root, "events"), { recursive: true });
  fs.writeFileSync(path.join(root, "descriptor.mod"), desc);
  fs.writeFileSync(path.join(MODS, name + ".mod"), desc + `path="${root.split(path.sep).join("/")}"\n`);
  const file = path.join(root, "events", `tst_${modN}.txt`);
  fs.writeFileSync(file, text, "utf8");
  return { root, file, name: `tst_${modN}.txt` };
}

(async () => {
  const server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
  const BASE = "http://127.0.0.1:" + server.address().port;
  const post = async (ep, body) => (await fetch(BASE + ep, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
  const scan = async (root) => (await (await fetch(BASE + "/api/mod/index?fresh=1&modPath=" + encodeURIComponent(root))).json()).problems || [];
  // One click of the card's AI fix on a fresh copy of `text`, the stand-in answering `reply` with `finishReason`.
  const click = async (text, reply, finishReason) => {
    const m = mkMod(text);
    const problem = (await scan(m.root)).find((p) => p.rule === "broken_reference" && p.refId === "tst.999") || null;
    if (!problem) return { m, problem: null, r: {}, before: Buffer.from(text, "utf8") };
    NEXT = { reply, finishReason };
    const g0 = asked.generate;
    // modhealth.js's card sends { modPath, problem, apiKey: <the stored key> }
    const r = await post("/api/modhealth/fix", { modPath: m.root, problem, apiKey: "nova-test-key-not-a-real-one" });
    return { m, problem, r, asked: asked.generate - g0, before: Buffer.from(text, "utf8") };
  };
  const written = async (label, text, reply, finishReason, expectText) => {
    const { m, problem, r, asked: n } = await click(text, reply, finishReason);
    rec(`${label}: the scan reports the call to tst.999`, !!problem, problem);
    if (!problem) return;
    rec(`${label}: WRITTEN — the model was asked once and its answer applied`, r.ok === true && r.mode === "ai" && n === 1, r);
    const after = fs.readFileSync(m.file, "utf8");
    rec(`${label}: …the file is the answer`, after === expectText, after.slice(0, 300));
    rec(`${label}: …after one backup`, backupsOf(m.name).length === 1, backupsOf(m.name));
  };
  const refused = async (label, text, reply, finishReason, why) => {
    const { m, problem, r, asked: n, before } = await click(text, reply, finishReason);
    rec(`${label}: the scan reports the call to tst.999`, !!problem, problem);
    if (!problem) return;
    rec(`⭐⭐⭐ ${label}: REFUSED, not reported as applied (the model was asked)`, !r.ok && !!r.error && n === 1, r);
    rec(`${label}: …and the answer says why: ${why}`, new RegExp(why, "i").test(String(r.error || "")) && /Nothing was changed/.test(String(r.error || "")), r.error);
    rec(`⭐⭐⭐ ${label}: …the file is byte-identical`, fs.readFileSync(m.file).equals(before));
    rec(`${label}: …and no backup was taken`, backupsOf(m.name).length === 0, backupsOf(m.name));
  };
  // The written file as the route writes it: line endings to LF, trailing whitespace off, one line break at the end; and a file
  // that was all CRLF is written back in CRLF (safeModWrite keeps a file's line ending).
  const asWritten = (t) => t.replace(/\r\n/g, "\n").replace(/\s+$/, "") + "\n";
  try {
    const fixed = FIX(FILE);
    rec("THE FIXTURE: the fix is one call, the file holds 30 events, 32 notes, a statement under each event's note, its accents and trailing blanks, and is over 10,000 characters",
      fixed !== FILE && (FILE.match(/^country_event = \{/gm) || []).length === 30 && (FILE.match(/^\s*#/gm) || []).length === 32
        && (FILE.match(/by hand {3}\n\tfire_only_once = yes\n/g) || []).length === 30
        && /É/.test(FILE) && / {3}\n/.test(FILE) && FILE.length > 10000, { length: FILE.length });

    console.log("\n1. answers that change the file in one place are written, as before");
    await written("the fix alone", FILE, FIX, "STOP", asWritten(fixed));
    await written("the fix alone, with no finishReason at all", FILE, FIX, undefined, asWritten(fixed));
    await written("the fix, the model leaving out the BOM", FILE, (f) => FIX(f).replace(BOM, ""), "STOP", asWritten(fixed.replace(BOM, "")));
    const noTrailing = (t) => t.split("\n").map((l) => l.replace(/[ \t]+$/, "")).join("\n");
    await written("the fix, every line's trailing blanks stripped", FILE, (f) => noTrailing(FIX(f)), "STOP", asWritten(noTrailing(fixed)));
    // A line break is kept by the check (#an-ai-fix-joined-a-line-to-a-comment), a blank line is not: one dropped is spacing.
    const noBlankLines = (t) => t.replace(/\n\n+/g, "\n");
    await written("the fix, every blank line dropped", FILE, (f) => noBlankLines(FIX(f)), "STOP", asWritten(noBlankLines(fixed)));
    const removed = (t) => t.replace("\n\t\tcountry_event = { days = 1 id = tst.999 }", "");
    await written("the call removed instead of corrected", FILE, removed, "STOP", asWritten(removed(FILE)));
    const twice = (t) => FIX(t).replace("days = 1 id = tst.2", "days = 2 id = tst.2");
    await written("the fix and a second change beside it", FILE, twice, "STOP", asWritten(twice(FILE)));
    const crlfFile = FILE.replace(/\n/g, "\r\n");
    await written("a CRLF copy of the file, answered in LF", crlfFile, (f) => FIX(f).replace(/\r\n/g, "\n"), "STOP", asWritten(fixed).replace(/\n/g, "\r\n"));

    console.log("\n2. ⭐⭐⭐ answers that change it anywhere else are refused, and leave the file as it was");
    const lastStart = FIX(FILE).lastIndexOf("\n\ncountry_event = {");
    await refused("the fix + the last event dropped", FILE, (f) => FIX(f).slice(0, f.lastIndexOf("\n\ncountry_event = {")), "STOP", "more than one place");
    const mid = EVENTS[14];
    await refused("the fix + an event from the middle dropped", FILE, (f) => FIX(f).replace("\n\n" + mid, ""), "STOP", "more than one place");
    await refused("the fix + every comment line dropped", FILE, (f) => FIX(f).split("\n").filter((l) => !/^\s*#/.test(l)).join("\n"), "STOP", "more than one place");
    await refused("the fix + every accent stripped", FILE, (f) => FIX(f).normalize("NFD").replace(COMBINING, ""), "STOP", "more than one place");
    await refused("the fix + one value changed far from it", FILE, (f) => FIX(f).replace("add_political_power = 125", "add_political_power = 1250"), "STOP", "more than one place");
    const dropComments = FIX(FILE).split("\n").filter((l) => !/^\s*#/.test(l)).join("\n");
    rec("…(those answers pass every older gate: each is within the size budget, so only the new check can refuse them)",
      lastStart > 0 && FILE.length - FIX(FILE).slice(0, lastStart).length < 1500 && FILE.length - FIX(FILE).replace("\n\n" + mid, "").length < 1500
        && FILE.length - dropComments.length < 1500 && FIX(FILE).normalize("NFD").replace(COMBINING, "") !== FIX(FILE),
      { lastDropped: FILE.length - FIX(FILE).slice(0, lastStart).length, commentsDropped: FILE.length - dropComments.length });
    // ⛔ #an-ai-fix-joined-a-line-to-a-comment — a `#` comment runs to the end of its line, so a line break is not spacing: a
    // statement pulled up onto the note line above it is commented out, and a note split in two makes its last words code. None of
    // these adds or drops a brace or much size, so only the one-place check can see them, and it squashed line breaks to spaces.
    const joinAll = (t) => FIX(t).replace(/(# Réforme \d+, by hand) *\n\tfire_only_once = yes/g, (m, note) => note + " fire_only_once = yes");
    const joinFar = (t) => FIX(t).replace(/(# Réforme 25, by hand) *\n\tfire_only_once = yes/, (m, note) => note + " fire_only_once = yes");
    const splitFar = (t) => FIX(t).replace("# Réforme 25, by hand", "# Réforme 25,\n\tby hand");
    const asCode = (t) => (t.match(/^[ \t]*fire_only_once = yes/gm) || []).length;
    const braces = (t) => (t.match(/[{}]/g) || []).length;
    rec("…(the joined answers leave 0 and 29 of the 30 statements as code, the split one makes a note's words code; each keeps every brace and is within the size budget)",
      asCode(FILE) === 30 && asCode(joinAll(FILE)) === 0 && asCode(joinFar(FILE)) === 29 && /^\tby hand {3}$/m.test(splitFar(FILE))
        && [joinAll, joinFar, splitFar].every((f) => braces(f(FILE)) === braces(FILE) && Math.abs(f(FILE).length - FILE.length) < 1500),
      { joinAll: asCode(joinAll(FILE)), joinFar: asCode(joinFar(FILE)), sizes: [joinAll, joinFar, splitFar].map((f) => f(FILE).length - FILE.length) });
    await refused("the fix + every event's statement pulled up onto the note line above it (all 30 commented out)", FILE, joinAll, "STOP", "more than one place");
    await refused("the fix + one statement far from it pulled up onto its note line", FILE, joinFar, "STOP", "more than one place");
    await refused("the fix + one note far from it split in two (its last words become code)", FILE, splitFar, "STOP", "more than one place");

    console.log("\n3. ⭐⭐⭐ an answer the model did not finish is refused, however whole it looks");
    await refused("the fix alone, marked MAX_TOKENS", FILE, FIX, "MAX_TOKENS", "cut off");
    await refused("the fix alone, marked SAFETY", FILE, FIX, "SAFETY", "blocked");
    await refused("the fix alone, marked OTHER", FILE, FIX, "OTHER", "did not finish");
    // A blocklist stop, in any case, is said to be a blocked answer: it was refused, but described as "did not finish (it stopped with
    // "BLOCKLIST")", since the reason pattern read "blocked" and not "block".
    await refused("the fix alone, marked BLOCKLIST", FILE, FIX, "BLOCKLIST", "was blocked by the AI's own filter");
    await refused("the fix alone, marked blocklist", FILE, FIX, "blocklist", "was blocked by the AI's own filter");

    console.log("\n4. ⭐⭐⭐ an answer that holds a fenced block is written as that block's content only");
    // ⛔ #an-ai-fix-writes-only-its-fenced-file — only the ``` lines were taken out, so "Here is the corrected file:" became the file's
    // first line, above add_namespace: near the top of the file the one-place check lets such a line through.
    await written("the fix in a fence, after \"Here is the corrected file:\"", FILE, (f) => "Here is the corrected file:\n```txt\n" + FIX(f) + "\n```", "STOP", asWritten(fixed));
    await written("the fix in a fence, a sentence before it and one after it", FILE,
      (f) => "Here is the corrected file:\n\n```\n" + FIX(f) + "\n```\n\nI pointed the call at tst.2, which the file defines.", "STOP", asWritten(fixed));
    await written("the fix in a fence tagged hoi4 (the tag's 4 is not written above the file)", FILE, (f) => "```hoi4\n" + FIX(f) + "\n```", "STOP", asWritten(fixed));
    await written("the fix in a fence the model never closed (as before)", FILE, (f) => "```\n" + FIX(f), "STOP", asWritten(fixed));
    await written("the fix with a stray closing fence and nothing after it (as before)", FILE, (f) => FIX(f) + "\n```\n", "STOP", asWritten(fixed));
    await refused("the fix in a fence, then a second block (a diff of it)", FILE,
      (f) => "```\n" + FIX(f) + "\n```\nThe change:\n```diff\n- id = tst.999\n+ id = tst.2\n```", "STOP", "more than one block");
    // ⛔ …A FENCE AT THE END OF A LINE IS A FENCE TOO. The file has no line break at its end, so a model echoing it byte for byte
    // closes its fence on the file's last line, "}```". Read only at a line's start, that answer ran on to the end: here it was
    // refused as changing the file in more than one place, and over a small file "}```" was written as its last line (1.0.7 wrote
    // both as the fix). A closing fence written twice was refused as a second block, where 1.0.7 wrote the fix.
    const SMALL = BOM + "add_namespace = tst\n\n" + EVENTS.slice(0, 2).join("\n\n");
    const SAY = "I pointed the call at tst.2, which the file defines.";
    rec("…(the file ends with no line break, and the small one is under the size budget's 1,500-character floor, so no older gate can refuse an answer that replaces all of it)",
      /\}$/.test(FILE) && /\}$/.test(SMALL) && SMALL.length < 1500 && FIX(SMALL) !== SMALL, { small: SMALL.length });
    await written("the fix in a fence closed on the file's last line", FILE, (f) => "```txt\n" + FIX(f) + "```", "STOP", asWritten(fixed));
    await written("a small file, the fix in a fence closed on its last line (\"}```\" is not written)", SMALL, (f) => "```txt\n" + FIX(f) + "```", "STOP", asWritten(FIX(SMALL)));
    await written("a small file, the fix in a fence closed on its last line, then a sentence", SMALL, (f) => "```txt\n" + FIX(f) + "```\n" + SAY, "STOP", asWritten(FIX(SMALL)));
    await written("the fix in a fence opened at the end of the sentence before it", FILE, (f) => "Here is the corrected file: ```\n" + FIX(f) + "\n```", "STOP", asWritten(fixed));
    await written("the fix in a fence whose closing fence is written twice", FILE, (f) => "```\n" + FIX(f) + "\n```\n```", "STOP", asWritten(fixed));
    // ONE fence with words on both sides is not guessed at. Taken as an opening fence, this answer's sentence was written as the
    // whole of the small file.
    await refused("a small file, the fix, then one fence and a sentence after it", SMALL, (f) => FIX(f) + "\n```\n" + SAY, "STOP", "words both before and after");
    await refused("the fix after a sentence and a fence that is never closed", FILE, (f) => "Here is the corrected file:\n```txt\n" + FIX(f), "STOP", "words both before and after");

    console.log("\n5. ⭐⭐⭐ an answer that is not the file is refused, on a file too small for any older gate to see it");
    // ⛔ #an-ai-answer-that-is-not-the-file — every gate measured against a budget of at least 1,500 characters, so on a smaller file
    // "I could not fix this one safely." was written as the whole file and reported as "AI applied a minimal fix".
    const NOT_FIXED = "I could not fix this one safely.";
    const OTHER_FILE = "add_namespace = other\n\ncountry_event = {\n\tid = other.1\n\tis_triggered_only = yes\n}";
    rec("…(the small file is under the 1,500-character floor, so the size and one-place gates both pass all of it; the other file shares some lines)",
      SMALL.length < 1500 && OTHER_FILE.split("\n").some((l) => l.trim() && SMALL.includes(l)), { small: SMALL.length });
    await refused("a small file, answered with a sentence and no file", SMALL, () => NOT_FIXED, "STOP", "keeps only 0 of the file's");
    await refused("a small file, answered with that sentence in a fence", SMALL, () => "```\n" + NOT_FIXED + "\n```", "STOP", "keeps only 0 of the file's");
    await refused("a small file, answered with another file", SMALL, () => OTHER_FILE, "STOP", "keeps only");
    await written("a small file, the fix alone (control)", SMALL, FIX, "STOP", asWritten(FIX(SMALL)));
    await written("a small file, the call removed (control)", SMALL, removed, "STOP", asWritten(removed(SMALL)));
  } catch (e) {
    console.error(e);
    fails.push("threw: " + e.message);
  } finally {
    global.fetch = realFetch;
    try { server.closeAllConnections(); } catch (_) { /* older node */ }
    server.close();
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp: left to the OS */ }
  }
  if (fails.length) fails.forEach((f) => console.log("   FAILED: " + f));
  console.log("\n" + (fails.length ? "FAILED " + fails.length + "/" + checks : "PASSED " + checks + "/" + checks));
  const MIN = 177;
  if (checks < MIN) console.log(`only ${checks} checks ran, expected ${MIN}`);
  process.exitCode = fails.length || checks < MIN ? 1 : 0;
})();
