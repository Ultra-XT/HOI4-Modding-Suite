// #home-notice-says-what-holds — Home's once-per-launch notice says only what is true of the app it opens.
//
// Until 1.0.8 public/startup-backup-warning.js said Nova was "still in active development and hasn't been fully tested yet"
// (1.0.8 is the last release) and that edits go "only to your active mod, never to the base game" — false while ⚙ Settings →
// Advanced → "Allow editing vanilla game files" is on. It now names that switch and says it is off at every start, and it
// carries the same warning about Nova's own backups as the Map editor's notice. Every phrase this test compares against is
// DERIVED from the page or the server that makes it true, so the notice cannot drift from them unseen:
//   - the switch's label, read from public/home.html (the div after id="allowVanillaEditsToggle");
//   - "off every time Nova starts", cross-checked against home.html's own "Resets each time you launch Nova." and against
//     server.js, whose allowVanillaEdits starts false (an in-memory flag, so a launch resets it);
//   - "keeps only the newest backups, so they are no substitute for your own copy", read from public/map-dev-warning.js.
// Comments are stripped before any check (testlib-strip-comments.js): the notice's own header quotes the old sentences.
"use strict";
const fs = require("fs");
const path = require("path");
const { stripJsComments, maskJsLiterals } = require("./testlib-strip-comments.js");

const fails = [];
let checks = 0;
function rec(label, cond, detail) {
  checks++;
  if (cond) console.log("  ok   " + label);
  else {
    fails.push(label);
    console.log("  FAIL " + label + (detail === undefined ? "" : "  -> " + String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 400)));
  }
}
const read = (rel) => fs.readFileSync(path.join(__dirname, rel), "utf8");

const NOTICE = "public/startup-backup-warning.js";
const code = stripJsComments(read(NOTICE));
// The notice is built from string literals; join them so a phrase split across two literals still reads as one.
const literals = [];
code.replace(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/g, (_m, a, b) => { literals.push(a !== undefined ? a : b); return _m; });
const text = literals.join("").replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
rec("the notice's text could be read out of its string literals", text.length > 200, text.length);

// 1. The two sentences that stopped being true are gone.
for (const re of [/active development/i, /fully tested/i, /never to the base game/i, /save games/i]) {
  rec("the notice no longer says " + re, !re.test(text), (text.match(re) || [""])[0]);
}

// 2. It names the vanilla switch by its real label, and where it is.
const home = read("public/home.html");
const at = home.indexOf('id="allowVanillaEditsToggle"');
rec("public/home.html still has the vanilla switch", at !== -1);
const after = at === -1 ? "" : home.slice(at, at + 1200);
const labelM = after.match(/<div[^>]*>\s*([^<]*?vanilla[^<]*?)\s*<\/div>/i);
const label = labelM ? labelM[1].trim() : "";
rec("the switch's label could be read off home.html", label.length > 5, after.slice(0, 300));
rec("the notice names the switch by its label: " + JSON.stringify(label), !!label && text.includes(label), text);
rec("the notice says where the switch is (Settings → Advanced)", /Settings\s*→\s*Advanced/.test(text), text);
const resetM = after.match(/<div[^>]*>\s*([^<]*Resets each time you launch Nova[^<]*?)\s*<\/div>/);
rec("home.html still says the switch resets at each launch", !!resetM, after.slice(0, 400));
rec("the notice says the switch is off every time Nova starts", /off every time Nova starts/.test(text), text);
// Comments AND string/template contents masked: a log line that prints "allowVanillaEdits = ${…}" is not an assignment.
const server = maskJsLiterals(read("server.js"));
rec("server.js starts allowVanillaEdits false, so a launch really resets it", /\blet allowVanillaEdits = false;/.test(server));
const assigns = server.match(/\ballowVanillaEdits\s*=[^=]/g) || [];
rec("server.js sets allowVanillaEdits only in its declaration and the Settings route (2 assignments)", assigns.length === 2, assigns);

// 3. It says what the Map editor's notice says about Nova's own backups, word for word.
const mapNotice = stripJsComments(read("public/map-dev-warning.js"));
const shared = "keeps only the newest backups, so they are no substitute for your own copy";
rec("the Map editor's notice still carries the backup sentence", mapNotice.includes(shared));
rec("the Home notice carries the same backup sentence", text.includes(shared), text);
rec("the Home notice asks for a copy of the mod folder and its .mod file", /copy of your mod folder and its \.mod file/.test(text), text);

// 4. The notice still loads on Home, and its button still has a listener (CSP: no inline handler).
rec("home.html still includes the notice", /<script src="\.\/startup-backup-warning\.js"><\/script>/.test(home));
rec("the notice's button is wired with addEventListener", /btn\.addEventListener\("click", close\)/.test(code));
rec("the notice has no inline event handler", !/\son[a-z]+\s*=/i.test(literals.join(" ")));

console.log(`\n${checks - fails.length}/${checks} checks passed`);
if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exit(1); }
