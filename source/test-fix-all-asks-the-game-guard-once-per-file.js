// ⛔ #a-game-copy-not-in-use-is-still-the-game — FIX ALL ASKS THE GAME-FOLDER GUARD ONCE PER FILE, NOT ONCE PER PROBLEM.
//
// b4ac04ea taught assertPathNotInGameRoot to walk up the folders around its path (gameFolderAroundPath), so a copy of the game no
// list names is refused by what it holds. Every safeModWrite asks it once per write, which costs little beside the write. But Mod
// Health's POST /api/modhealth/fix-batch asked it once per PROBLEM, and most problems in a mod resolve to the same .yml. Measured on
// fixtures (review of b4ac04ea, measured again for the fix): 3,000 missing names in one mod asked the disk about 45,000 times, 2.4 s
// against 1.5 s without the walk, and about 210,000 times in a mod with no descriptor.mod, 6.6 s. The handler is synchronous and
// server.js runs in Electron's main process, so Nova answered nothing else meanwhile, and the cost grew with every problem.
//
// Through the page's own requests (public/modhealth.js runs in a sandbox with a minimal DOM against a real server, as in
// test-a-nameless-advisor-is-named-by-its-trait.js: the scan GET /api/mod/index?fresh=1, then the body its Fix all button posts),
// counting the existsSync calls that ask about the game's program (mod-index.js HOI4_GAME_MARKERS) or a descriptor.mod while the
// batch is answered. Each mod has one focus tree of nameless focuses and one events file in a namespace nothing declares:
//   1. control: ten of each in a mod are fixed, two files written, and the spy sees the guard ask;
//   2. ⭐⭐⭐ a thousand of each in the same two files: every one is fixed, and the guard asks no more than for ten;
//   3. ⭐⭐ in a loose folder inside a copy of the game no list names (no descriptor.mod, so the walk refuses it): every problem is
//      still refused in the guard's own words, nothing in that copy changes, and a thousand cost the guard no more than ten.
// Everything is a fixture in one temp folder; the server listens on a free port.
"use strict";
// ⛔ FIRST, before any of Nova's modules: this process's app data is its own (testlib-own-app-data.js).
require("./testlib-own-app-data.js");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const crypto = require("crypto");

let pass = 0, fail = 0;
const failedChecks = [];   // named again at the end: the runner shows only a failing file's last lines
const ok = (c, m, x) => {
  if (c) { pass++; console.log("  ok   " + m); }
  else { fail++; failedChecks.push(m); console.log("  FAIL " + m + (x !== undefined ? "   -> " + JSON.stringify(x).slice(0, 700) : "")); }
};

const T = fs.mkdtempSync(path.join(os.tmpdir(), "nova-fix-all-asks-the-guard-once-"));
const write = (p, text) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p; };
// The game in use (HOI4_ROOT). One namespace it declares, so the scan judges event namespaces at all (its `size` guard).
const GAME = path.join(T, "Game", "Hearts of Iron IV");
write(path.join(GAME, "hoi4.exe"), "MZ");
write(path.join(GAME, "events", "base.txt"), "add_namespace = basens\ncountry_event = {\n\tid = basens.1\n\thidden = yes\n}\n");
// A copy of the game no list names: not chosen, not HOI4_ROOT, and detection is off.
const X = path.join(T, "Old", "HOI4 1.12");
write(path.join(X, "hoi4.exe"), "MZ");
const MODS = path.join(T, "mods");
/** A mod (or a loose folder) with `n` nameless focuses in one tree and `n` events in the undeclared namespace prbns, in one file. */
const fill = (dir, n, withDescriptor) => {
  if (withDescriptor) write(path.join(dir, "descriptor.mod"), `version="1.0"\nname="${path.basename(dir)}"\nsupported_version="1.20.*"\n`);
  let tree = "focus_tree = {\n\tid = probe_tree\n\tcountry = { factor = 0 }\n";
  for (let i = 0; i < n; i++) tree += `\tfocus = {\n\t\tid = PRB_focus_${i}\n\t\ticon = GFX_goal_generic_construct_infrastructure\n\t\tx = ${i}\n\t\ty = 0\n\t\tcost = 1\n\t}\n`;
  write(path.join(dir, "common", "national_focus", "probe.txt"), tree + "}\n");
  let events = "";
  for (let i = 1; i <= n; i++) events += `country_event = {\n\tid = prbns.${i}\n\ttitle = prbns.${i}.t\n\tdesc = prbns.${i}.d\n\tis_triggered_only = yes\n\toption = { name = prbns.${i}.a }\n}\n`;
  write(path.join(dir, "events", "probe_events.txt"), events);
  write(path.join(dir, "localisation", "english", "probe_l_english.yml"), "﻿l_english:\n existing:0 \"Existing\"\n");
  return dir;
};
const SMALL = fill(path.join(MODS, "ten_of_each"), 10, true);
const BIG = fill(path.join(MODS, "a_thousand_of_each"), 1000, true);
const LOOSE_SMALL = fill(path.join(X, "mod", "loose_ten"), 10, false);
const LOOSE_BIG = fill(path.join(X, "mod", "loose_thousand"), 1000, false);
for (const d of ["home", "hoi4-user", "Documents", "workshop"]) fs.mkdirSync(path.join(T, d), { recursive: true });
Object.assign(process.env, {
  NOVA_HOME_DIR: path.join(T, "home"), HOI4_USER_DIR: path.join(T, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(T, "Documents"),
  HOI4_MODS_ROOT: MODS, HOI4_WORKSHOP_ROOT: path.join(T, "workshop"), HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off",
});
// #a-bare-test-run-writes-into-the-real-app-data — before server.js: run bare, its app data is a sandbox.
require("./safe-write.js");
const { HOI4_GAME_MARKERS } = require("./mod-index.js");
const S = require("./server.js");

// ── The spy: existsSync calls naming the game's program or a descriptor.mod, counted only while a batch is being answered.
// server.js and mod-index.js call fs.existsSync on the module object at call time, so this sees the guard's every ask.
const MARKERS = new Set([...HOI4_GAME_MARKERS.flat(), "descriptor.mod"].map((n) => n.toLowerCase()));
const realExistsSync = fs.existsSync;
let counting = false;
let asked = { program: 0, descriptor: 0 };
fs.existsSync = function (p, ...rest) {
  if (counting) {
    let name = "";
    try { name = path.basename(String(p)).toLowerCase(); } catch (_) { name = ""; }
    if (name === "descriptor.mod") asked.descriptor++;
    else if (MARKERS.has(name)) asked.program++;
  }
  return realExistsSync.call(this, p, ...rest);
};
const total = (a) => a.program + a.descriptor;

const hashTree = (root) => {
  const out = {};
  const stack = [root];
  while (stack.length) {
    const cur = stack.pop();
    for (const e of fs.readdirSync(cur, { withFileTypes: true })) {
      const full = path.join(cur, e.name);
      if (e.isDirectory()) stack.push(full);
      else out[path.relative(root, full).replace(/\\/g, "/")] = crypto.createHash("sha1").update(fs.readFileSync(full)).digest("hex");
    }
  }
  return out;
};
const changedFiles = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]).sort();

let BASE = "";
// ── public/modhealth.js, run as the page runs it (the harness of test-a-nameless-advisor-is-named-by-its-trait.js) ──
function openPage(modPath) {
  const src = fs.readFileSync(path.join(__dirname, "public", "modhealth.js"), "utf8");
  const els = new Map();
  const ready = [];
  const timers = [];
  const pending = new Set();
  const posts = [];
  const batches = [];   // per fix-batch request: { asked, answer }
  const track = (p) => { pending.add(p); p.then(() => pending.delete(p), () => pending.delete(p)); return p; };
  const el = (id) => {
    const listeners = {};
    return {
      id, innerHTML: "", textContent: "", className: "", value: "", disabled: false, style: {}, dataset: {}, children: [], listeners,
      get firstChild() { return this.children[0] || null; },
      addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
      appendChild(c) { this.children.push(c); return c; },
      insertBefore(c) { this.children.unshift(c); return c; },
      insertAdjacentHTML(where, html) { this.innerHTML = where === "afterbegin" ? html + this.innerHTML : this.innerHTML + html; },
      querySelector() { return null; }, querySelectorAll() { return []; },
      classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
      closest() { return null; }, select() {}, remove() {}, setAttribute() {}, getAttribute() { return null; },
    };
  };
  const store = new Map([["activeModPath", modPath]]);
  const context = {
    console,
    document: {
      getElementById(id) { if (!els.has(id)) els.set(id, el(id)); return els.get(id); },
      createElement(tag) { return el("<" + tag + ">"); },
      querySelectorAll() { return []; },
      addEventListener(type, fn) { if (type === "DOMContentLoaded") ready.push(fn); },
      body: el("body"), execCommand() {},
    },
    window: {},
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    fetch: (url, opts) => {
      const post = !!opts && String(opts.method).toUpperCase() === "POST";
      if (post) posts.push({ url, body: JSON.parse(opts.body) });
      const batch = post && url === "/api/modhealth/fix-batch";
      // The handler is synchronous: by the time its answer arrives, everything it asked is counted, and nothing else ran.
      if (batch) { asked = { program: 0, descriptor: 0 }; counting = true; }
      return track(fetch(BASE + url, opts).then((res) => {
        if (batch) {
          counting = false;
          const row = { asked: Object.assign({}, asked), answer: null };
          batches.push(row);
          track(res.clone().json().then((j) => { row.answer = j; }, () => {}));
        }
        return { ok: res.ok, status: res.status, json: () => track(res.json()), text: () => track(res.text()) };
      }, (e) => { if (batch) counting = false; throw e; }));
    },
    confirm: () => true,
    alert: () => {},
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    clearTimeout: () => {},
  };
  vm.runInNewContext(src, context, { filename: "public/modhealth.js" });
  const settle = async () => {
    for (let quiet = 0; quiet < 3;) {
      if (pending.size) { quiet = 0; await Promise.allSettled([...pending]); }
      else { quiet++; await new Promise((r) => setImmediate(r)); }
    }
  };
  const content = () => context.document.getElementById("content");
  return {
    posts, batches,
    async load() { for (const f of ready) await f(); await settle(); },
    async clickFixAll() {
      const btn = { disabled: false, textContent: "" };
      for (const f of content().listeners.click || []) await f({ target: { closest: (sel) => (sel === ".mh-fixallbtn" ? btn : null) } });
      await settle();
      const due = timers.splice(0); for (const f of due) f(); // the rescan the page schedules after a fix
      await settle();
    },
    banner() { const m = /<div class="mh-fixall">[\s\S]*?Fix all (\d+)<\/button>/.exec(content().innerHTML); return m ? Number(m[1]) : 0; },
  };
}

/** Open Mod Health on `mod`, click Fix all, and say what the page sent, what the server answered and what the guard asked. */
const fixAll = async (mod, hashed = mod) => {
  const page = openPage(mod);
  await page.load();
  const offered = page.banner();
  const before = hashTree(hashed);
  await page.clickFixAll();
  const sent = page.posts.filter((p) => p.url === "/api/modhealth/fix-batch");
  const problems = sent.length === 1 ? sent[0].body.problems || [] : [];
  const b = page.batches[0] || { asked: { program: 0, descriptor: 0 }, answer: null };
  return { offered, sent, problems, answer: b.answer || {}, asked: b.asked, changed: changedFiles(before, hashTree(hashed)) };
};
const ids = (problems, rule) => problems.filter((p) => p.rule === rule).map((p) => p.entityId);
const keysIn = (file) => new Set(((fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "").match(/^\s*PRB_focus_\d+(?=:)/gm) || []).map((k) => k.trim()));
const declares = (file) => ((fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "").match(/^\s*add_namespace\s*=\s*prbns\s*$/gm) || []).length;
const YML = (dir) => path.join(dir, "localisation", "english", "probe_l_english.yml");
const EVENTS = (dir) => path.join(dir, "events", "probe_events.txt");
const BOTH_FILES = ["events/probe_events.txt", "localisation/english/probe_l_english.yml"];

let server = null;
(async () => {
  try {
    server = await new Promise((res, rej) => { const s = S.createApp().listen(0, "127.0.0.1", () => res(s)); s.once("error", rej); });
    BASE = `http://127.0.0.1:${server.address().port}`;

    console.log("\n1. control: ten nameless focuses and ten undeclared events in a mod");
    const s1 = await fixAll(SMALL);
    ok(s1.sent.length === 1 && s1.sent[0].body.modPath === SMALL, "(one batch request, for this mod: the page's own Fix all)", s1.sent.map((p) => p.body.modPath));
    ok(ids(s1.problems, "missing_localization").length === 10 && ids(s1.problems, "event_namespace_undeclared").length === 10 && s1.problems.length === 20,
      "(it sends the scan's ten missing names and ten undeclared events)", s1.problems.map((p) => p.rule + ":" + p.entityId));
    ok(s1.answer.fixed === 20 && s1.answer.failed === 0 && s1.answer.filesWritten === 2, "every one is fixed, in two files", s1.answer.summary || s1.answer);
    ok(keysIn(YML(SMALL)).size === 10 && declares(EVENTS(SMALL)) === 1 && JSON.stringify(s1.changed) === JSON.stringify(BOTH_FILES),
      "…the .yml holds the ten names, the events file declares prbns once, and nothing else changed", { keys: keysIn(YML(SMALL)).size, declares: declares(EVENTS(SMALL)), changed: s1.changed });
    ok(s1.asked.descriptor > 0 && s1.asked.program > 0,
      "CONTROL: the spy sees the guard: it asks about a descriptor.mod and about the game's program during the batch", s1.asked);

    console.log("\n2. ⭐⭐⭐ a thousand of each, in the same two files");
    const s2 = await fixAll(BIG);
    ok(s2.problems.length === 2000 && ids(s2.problems, "missing_localization").length === 1000,
      "(the page sends all two thousand problems in one batch)", { sent: s2.sent.length, problems: s2.problems.length });
    ok(s2.answer.fixed === 2000 && s2.answer.failed === 0 && s2.answer.filesWritten === 2, "every one is fixed, in the same two files", s2.answer.summary || s2.answer);
    ok(keysIn(YML(BIG)).size === 1000 && declares(EVENTS(BIG)) === 1 && JSON.stringify(s2.changed) === JSON.stringify(BOTH_FILES),
      "…all thousand names written, prbns declared once, nothing else changed", { keys: keysIn(YML(BIG)).size, declares: declares(EVENTS(BIG)), changed: s2.changed });
    ok(total(s2.asked) <= total(s1.asked) + 8,
      "⭐⭐⭐ the guard asks no more for two thousand problems than for twenty: once per file, not once per problem",
      { twenty: s1.asked, twoThousand: s2.asked });
    ok(total(s2.asked) < s2.problems.length / 10, "⭐⭐ …fewer than one ask of the disk for every ten problems", { asked: s2.asked, problems: s2.problems.length });

    console.log("\n3. ⭐⭐ a loose folder inside a copy of the game no list names: refused, as cheaply");
    ok(!S.gameFoldersToProtect().some((g) => path.resolve(g).toLowerCase() === path.resolve(X).toLowerCase()), "(that copy is in no list: the walk is what refuses it)", S.gameFoldersToProtect());
    const xBefore = hashTree(X);
    const l1 = await fixAll(LOOSE_SMALL, X);
    const l2 = await fixAll(LOOSE_BIG, X);
    const theGuards = (r) => (r.answer.results || []).length === r.problems.length && (r.answer.results || []).every((x) => !x.ok && /vanilla Hearts of Iron IV directory/.test(String(x.error || "")));
    ok(l1.problems.length === 20 && l1.answer.fixed === 0 && theGuards(l1), "ten of each: every problem is refused, in the guard's own words", l1.answer.summary || l1.answer);
    ok(l2.problems.length === 2000 && l2.answer.fixed === 0 && l2.answer.filesWritten === 0 && theGuards(l2),
      "⭐⭐ a thousand of each: every one of the two thousand is still told why", { problems: l2.problems.length, summary: l2.answer.summary, first: (l2.answer.results || [])[0] });
    ok(l1.changed.length === 0 && l2.changed.length === 0 && JSON.stringify(hashTree(X)) === JSON.stringify(xBefore),
      "⭐⭐ …and nothing in that copy of the game changed", { changed: [...l1.changed, ...l2.changed] });
    ok(total(l1.asked) > 0 && total(l2.asked) <= total(l1.asked) + 8,
      "⭐⭐ the refusal asks the disk no more for two thousand problems than for twenty", { twenty: l1.asked, twoThousand: l2.asked });

    const allow = await (await fetch(BASE + "/api/settings/allow-vanilla-edits")).json();
    ok(allow.allowed === false, "(the vanilla-write switch was never turned on for any of this)", allow);
  } catch (e) {
    fail++;
    failedChecks.push("threw: " + ((e && e.message) || e));
    console.log("  FAIL threw: " + (e && e.stack || e));
  } finally {
    fs.existsSync = realExistsSync;
    try { if (server) server.close(); } catch (_) {}
    await new Promise((r) => setTimeout(r, 200));
    // Temp fixtures only — never a mod directory (⛔ CLAUDE.md #1).
    try { fs.rmSync(T, { recursive: true, force: true, maxRetries: 3 }); } catch (_) {}
    for (const m of failedChecks) console.log("  failed: " + m.slice(0, 140));
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
