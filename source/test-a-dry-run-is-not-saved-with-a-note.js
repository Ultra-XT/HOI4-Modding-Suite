// ⛔ #a-dry-run-saved-nothing #notes-shown-once — "SAVED — WITH A NOTE" ONLY FOR A WRITE, AND ONLY ONCE.
//
// public/loading-overlay.js wraps window.fetch on every page and shows the notes a write's reply carries (`warnings`, `refWarning`…)
// as "Saved — with a note". The focus page's 🔗 Link asks the server first (POST /api/focus/shared-connection with dryRun: true,
// which writes nothing) and asks the modder with its warnings. The surface showed that dry run's warnings as "Saved — with a note"
// — untrue, nothing was saved — and over the very question being asked; and once the modder said "Link it", the write's reply
// carried the same warnings and they came a second time. What this pins, running the surface's own code on stubs:
//   - a write's notes are shown (the control: the surface works here)
//   - a dry run's are not; a write whose request says X-Nova-Notes-Shown (the page asked with them) is not shown again, whether
//     the headers are a plain object or a Headers; a GET never was
//   - and the focus page marks exactly the write it asked about: the header is set only after the modder's yes.
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripJsComments } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  const why = ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600);
  console.log((ok ? "  ok   " : "  FAIL ") + label + why);
  if (!ok) fails.push(label + why);
};

(async () => {
  try {
    const SRC = fs.readFileSync(path.join(__dirname, "public", "loading-overlay.js"), "utf8");
    const marker = SRC.indexOf("if (window.__novaWriteNotes) return;");
    const start = marker === -1 ? -1 : SRC.lastIndexOf("(function () {", marker);
    const end = marker === -1 ? -1 : SRC.indexOf("})();", marker);
    rec("(the harness) the write-note surface is found in loading-overlay.js", marker !== -1 && start !== -1 && end !== -1, { marker, start, end });
    const surface = SRC.slice(start, end + "})();".length);

    // the stubs: a fetch that answers each URL with a JSON body, and the modal the surface shows notes in
    const replies = new Map();
    const shown = [];
    const fetchStub = (url) => Promise.resolve({
      ok: true,
      headers: { get: (k) => (String(k).toLowerCase() === "content-type" ? "application/json; charset=utf-8" : "") },
      clone() { return { json: () => Promise.resolve(replies.get(url)) }; },
    });
    const window = { fetch: fetchStub, nbAlert: (msg, title) => shown.push({ msg, title }) };
    const ctx = vm.createContext({ window, document: { getElementById: () => null }, setTimeout: (fn) => { fn(); return 0; }, Date, String, Array, Promise });
    vm.runInContext(surface, ctx);
    rec("(the harness) the surface wrapped fetch", window.fetch !== fetchStub, null);
    const ticks = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); };
    const ask = async (url, init, body) => {
      replies.set(url, body);
      const n = shown.length;
      await window.fetch(url, init);
      await ticks();
      return shown.slice(n);
    };
    const json = { "Content-Type": "application/json" };

    let s = await ask("/api/write-a", { method: "POST", headers: json, body: "{}" }, { ok: true, warnings: ["The write has a note."] });
    rec("a write's note is shown, as \"Saved — with a note\" (the control)", s.length === 1 && s[0].title === "Saved — with a note" && s[0].msg === "The write has a note.", s);
    s = await ask("/api/write-b", { method: "POST", headers: json, body: '{"dryRun":true}' }, { ok: true, dryRun: true, changed: true, warning: "A dry run's note.", warnings: ["A dry run's note."] });
    rec("a dry run's note is not: nothing was saved", s.length === 0, s);
    s = await ask("/api/write-c", { method: "POST", headers: Object.assign({ "X-Nova-Notes-Shown": "1" }, json), body: "{}" }, { ok: true, warnings: ["A note the page asked with."] });
    rec("a write whose request says the page asked with its notes: not shown again", s.length === 0, s);
    const hdrs = new Map([["content-type", "application/json"], ["x-nova-notes-shown", "1"]]);
    s = await ask("/api/write-d", { method: "POST", headers: { get: (k) => hdrs.get(String(k).toLowerCase()) || null }, body: "{}" }, { ok: true, warnings: ["A note, Headers-style."] });
    rec("…also when the headers are a Headers object", s.length === 0, s);
    s = await ask("/api/write-e", { method: "POST", headers: json, body: "{}" }, { ok: true, warnings: ["Another write's note."] });
    rec("the next write's note is shown again", s.length === 1 && s[0].msg === "Another write's note.", s);
    s = await ask("/api/read", { method: "GET" }, { ok: true, warnings: ["A read's note."] });
    rec("a GET's never is", s.length === 0, s);

    // the focus page: the header only on the write the modder said yes to
    const APP = stripJsComments(fs.readFileSync(path.join(__dirname, "public", "app.js"), "utf8"));
    const at = APP.indexOf("async function cfSaveSharedConnection(");
    const rest = at === -1 ? "" : APP.slice(at);
    const close = /\r?\n\}\r?\n/.exec(rest);           // the function's own closing brace, at the start of a line (either line ending)
    const body = close ? rest.slice(0, close.index) : rest;
    const yes = body.indexOf("askFocusPage(FTP.sharedLinkAskWords(");
    const askedSet = body.indexOf("asked = true;");
    const header = body.indexOf('headers["X-Nova-Notes-Shown"] = "1"');
    rec("(the harness) the focus page's Link is found", at !== -1 && yes !== -1, { at, yes });
    rec("the focus page marks its write only after the modder's yes to the warnings", askedSet > yes && header > askedSet && /if \(asked\) headers\["X-Nova-Notes-Shown"\] = "1";/.test(body), { yes, askedSet, header });
  } catch (e) {
    rec("the test ran to its end", false, e && e.stack);
  } finally {
    console.log(`\n=== a dry run is not saved with a note, and a note asked with is shown once: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
  }
})();
