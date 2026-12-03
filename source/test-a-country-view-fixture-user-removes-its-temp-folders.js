// test-a-country-view-fixture-user-removes-its-temp-folders.js — every test that builds makeCountryViewFixture's world removes it, and
// the temp folders it made itself, when it ends.
//
// The fixture writes a base game, a dependency and an add-on under os.tmpdir() (FX.ROOT), and the tests beside it make a sandbox there
// for app data (mkdtempSync). run-tests.js does not redirect the temp folder, so a test that forgets them leaves two folders behind on
// every run: test-a-focus-save-leaves-inherited-text-below.js and test-going-back-says-a-hand-written-rule-is-replaced.js had left 14
// each by 2026-12-02. The list of tests is read out of the source (every test-*.js calling makeCountryViewFixture), never typed in.
//
// Run: node test-a-country-view-fixture-user-removes-its-temp-folders.js
"use strict";
const fs = require("fs");
const path = require("path");
const { stripJsComments } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const rec = (name, ok, detail) => { checks++; console.log(`${ok ? "✓" : "✗"} ${name}`); if (!ok) fails.push(detail === undefined ? name : `${name} — ${typeof detail === "string" ? detail : JSON.stringify(detail)}`); };
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const users = fs.readdirSync(__dirname).filter((f) => /^test-.*\.js$/.test(f)).sort()
  .map((f) => ({ f, src: stripJsComments(fs.readFileSync(path.join(__dirname, f), "utf8")) }))
  .filter((u) => /\bmakeCountryViewFixture\s*\(/.test(u.src));
rec(`the tests that build the fixture are found (${users.length})`, users.length >= 10, users.map((u) => u.f));
for (const { f, src } of users) {
  const fixtures = [...src.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*makeCountryViewFixture\s*\(/g)].map((m) => m[1]);
  const own = [...src.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*fs\.mkdtempSync\s*\(/g)].map((m) => m[1]);
  const removes = (expr) => new RegExp(`rmSync\\(\\s*${esc(expr)}\\s*,`).test(src);
  const missing = [...fixtures.map((v) => `${v}.ROOT`), ...own].filter((expr) => !removes(expr));
  rec(`${f}: removes ${[...fixtures.map((v) => `${v}.ROOT`), ...own].join(", ") || "(nothing named)"}`, fixtures.length > 0 && missing.length === 0, { fixtures, own, missing });
}

console.log(`\n${checks - fails.length}/${checks} checks passed`);
if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
