// ⛔ #a-differing-duplicate-got-a-dead-ai-button — A DUPLICATED LOC KEY WHOSE COPIES DIFFER OFFERS NO FIX AT ALL.
//
// loc_duplicate_key is in Mod Health's deterministic tier only when every copy says the same thing (its gate is
// `p.allIdentical === true`): HOI4 keeps the last copy, so removing identical earlier ones cannot change the game, and
// removing DIFFERING ones would throw away text the author wrote. 1,027 of the corpus's 2,256 duplicated keys differ.
//
// The card read only "is it deterministic?", and everything that was not got the purple "✨ AI Auto-Fix". So every
// differing duplicate offered a button whose confirm said "Every copy says exactly the same thing and HOI4 already
// ignores all but the last, so nothing changes in game", and whose request the server's own loc_duplicate_key branch
// always refuses ("say different things, so Nova will not choose between them") before the AI path is reached. A rule in
// the tier whose gate refuses one problem now has no fix of either kind on that card, and the card says why.
//
// What this pins, through public/modhealth.js itself running in a sandbox with a minimal DOM against a real server:
//   • a differing duplicate's card has no fix button and says why; an identical one keeps its blue Auto-fix;
//   • the server still refuses the differing one when sent the card's own body, so there is nothing a button could do;
//   • no rule of the tier, derived from DETERMINISTIC_FIXES itself, shows the AI button for any shape of problem (a page
//     reply this test writes, since the scan cannot be made to emit every shape) — and an AI-tier rule still does, so
//     the check can see the button when it is there.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");

// Every folder Nova writes to is this test's own, set BEFORE server.js loads, which reads them as it loads.
const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-differing-dup-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods");
for (const d of [APP, MODS, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  GEMINI_API_KEY: "",
});
const { createApp } = require("./server.js");
const { maskJsComments } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (detail === undefined ? "" : "   " + (typeof detail === "string" ? detail.slice(0, 260) : JSON.stringify(detail).slice(0, 260))));
  if (!ok) fails.push(label);
};
const write = (root, rel, body) => {
  const p = path.join(root, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, body, "utf8");
  return p;
};
const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// ── public/modhealth.js, run as the page runs it ─────────────────────────────────────────────────────────────
// The harness of test-a-name-the-game-cannot-localise-is-not-auto-fixed.js: elements remember innerHTML and their
// listeners, confirm() says yes, timers are held. fetch goes to this test's server unless `reply` answers it.
function openPage(base, modPath, reply) {
  const src = fs.readFileSync(path.join(__dirname, "public", "modhealth.js"), "utf8");
  const els = new Map();
  const ready = [];
  const pending = new Set();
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
      const canned = reply ? reply(url, opts) : undefined;
      const got = canned !== undefined ? Promise.resolve(canned)
        : fetch(base + url, opts).then(async (res) => ({ status: res.status, json: await res.json() }));
      return track(got.then((r) => ({ ok: r.status < 400, status: r.status, json: () => Promise.resolve(r.json) })));
    },
    confirm: () => true,
    alert: () => {},
    setTimeout: () => 0,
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
    content,
    card: (p) => {
      const anchor = '<div class="meta">' + esc(p.entityType + " · " + p.entityId);
      return content().innerHTML.split('<div class="mh-problem ').slice(1).find((c) => c.includes(anchor)) || null;
    },
    banner: () => { const m = /<div class="mh-fixall">[\s\S]*?Fix all (\d+)<\/button>/.exec(content().innerHTML); return m ? Number(m[1]) : 0; },
    async load() { for (const f of ready) await f(); await settle(); },
  };
}
const AI_LABEL = "✨ AI Auto-Fix";
const hasButton = (c) => /class="mh-aifixbtn"/.test(c);

let server;
(async () => {
  try {
    server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
    const BASE = "http://127.0.0.1:" + server.address().port;

    // ── a real mod: two identical duplicates and one whose copies differ, in one file ────────────────────────
    const mod = fs.mkdtempSync(path.join(MODS, "dupes-"));
    write(mod, "descriptor.mod", 'name="differing duplicates"\nsupported_version="1.20.*"\n');
    // #the-same-text-is-not-different-text — and three whose copies say the same thing on lines that differ outside the quotes:
    // a comment, the number after the colon, the indent. The fix deletes whole lines, so it stays withheld; what the row and the
    // card say about the TEXT is what changed. (A comment holding a quote is not one of them: the game reads a value to the LAST
    // quote on its line, so that comment is part of the text. test-the-same-key-in-two-files-has-no-winner.js pins it.)
    const SAME_TEXT = ["d5_note", "d5_ver", "d5_indent"];
    const YML = write(mod, "localisation/english/d5_l_english.yml", "﻿l_english:\n"
      + ' d5_same:0 "Identical"\n'
      + ' d5_also_same:0 "Also identical"\n'
      + ' d5_diff:0 "A short title"\n'
      + ' d5_keep:0 "Untouched"\n'
      + ' d5_note:0 "Same words" # keep this note\n'
      + ' d5_ver:0 "Same words"\n'
      + '  d5_indent:0 "Same words"\n'
      + ' d5_same:0 "Identical"\n'
      + ' d5_also_same:0 "Also identical"\n'
      + ' d5_diff:0 "A paragraph of description the author actually wrote."\n'
      + ' d5_note:0 "Same words"\n'
      + ' d5_ver:1 "Same words"\n'
      + ' d5_indent:0 "Same words"\n');

    const scan = await (await fetch(BASE + "/api/mod/index?fresh=1&modPath=" + encodeURIComponent(mod))).json();
    const dup = (id) => (scan.problems || []).find((p) => p.rule === "loc_duplicate_key" && p.entityId === id);
    const same = dup("d5_same"), alsoSame = dup("d5_also_same"), diff = dup("d5_diff");
    console.log("\n-- the scan: two duplicates whose copies match, one whose copies differ --");
    rec("d5_same and d5_also_same are reported as identical", !!same && same.allIdentical === true && !!alsoSame && alsoSame.allIdentical === true,
      [same && same.allIdentical, alsoSame && alsoSame.allIdentical]);
    rec("d5_diff is reported as NOT identical", !!diff && diff.allIdentical === false, diff && diff.allIdentical);
    rec("…and its message says the copies say DIFFERENT things", !!diff && diff.sameText === false && /say DIFFERENT things/.test(diff.message),
      diff && [diff.sameText, diff.message]);
    for (const id of SAME_TEXT) {
      const p = dup(id);
      rec(`⭐ ${id}: its copies say the same thing on lines that differ, so the fix stays withheld`, !!p && p.allIdentical === false && p.sameText === true,
        p && [p.allIdentical, p.sameText]);
      rec(`⭐ …and its message says the copies say the same thing, not DIFFERENT things`, !!p && !/DIFFERENT/.test(p.message)
        && /every copy says the same thing, but the lines differ outside the quotes/.test(p.message), p && p.message);
    }

    console.log("\n-- the page: no button on the differing one, and it says why --");
    const page = openPage(BASE, mod);
    await page.load();
    const cDiff = diff ? page.card(diff) : null;
    rec("the differing duplicate has a card", !!cDiff);
    rec("...with no fix button", !!cDiff && !hasButton(cDiff), cDiff ? cDiff.slice(0, 200) : "no card");
    rec("...and in particular no AI button", !!cDiff && !cDiff.includes(AI_LABEL), cDiff ? cDiff.slice(0, 200) : "no card");
    rec("...and it says there is no auto-fix, and why", !!cDiff && /mh-nofix/.test(cDiff) && /say different things/.test(cDiff),
      cDiff ? cDiff.slice(-300) : "no card");
    for (const id of SAME_TEXT) {
      const p = dup(id);
      const c = p ? page.card(p) : null;
      // the note itself, not the message above it, which says the same words
      const note = c ? (/<div class="mh-nofix"[^>]*>([^<]*)<\/div>/.exec(c) || [])[1] || "" : "";
      rec(`⭐ ${id}: no fix button, and the card's note says the copies say the same thing`, !!c && !hasButton(c)
        && /every copy says the same thing/.test(note) && !/different things/i.test(note), note || (c ? c.slice(-360) : "no card"));
    }
    for (const p of [same, alsoSame]) {
      const c = p ? page.card(p) : null;
      rec(`${p && p.entityId}: the identical duplicate keeps its blue Auto-fix`, !!c && hasButton(c) && /🩹 Auto-fix/.test(c)
        && /data-deterministic="1"/.test(c) && !/mh-nofix/.test(c), c ? c.slice(0, 200) : "no card");
    }
    rec("the Fix all banner counts the two identical duplicates and not the differing one", page.banner() === 2, page.banner());

    console.log("\n-- the server refuses the differing one, so there was nothing a button could do --");
    {
      const before = fs.readFileSync(YML);
      // The card's own request body (public/modhealth.js, the .mh-aifixbtn handler), as it would have sent it.
      const r = await (await fetch(BASE + "/api/modhealth/fix", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modPath: mod, problem: diff, apiKey: "" }),
      })).json();
      rec("POST /api/modhealth/fix with the differing row is refused", !!r && !!r.error && !r.ok, r);
      rec("...because the copies differ, not for want of an AI key", !!r && /say different things/.test(String(r.error || "")), r && r.error);
      rec("...and the file is byte-identical", fs.readFileSync(YML).equals(before));
    }

    // ── every rule of the tier, in every shape a problem of it can take ──────────────────────────────────────
    console.log("\n-- no rule of the deterministic tier ever shows the AI button --");
    {
      const mh = maskJsComments(fs.readFileSync(path.join(__dirname, "public", "modhealth.js"), "utf8"));
      const at = mh.indexOf("DETERMINISTIC_FIXES = {");
      const tier = at === -1 ? [] : [...mh.slice(at, mh.indexOf("};", at)).matchAll(/^[ \t]{4}([a-z_]+)\s*:/gm)].map((m) => m[1]);
      const aiAt = mh.indexOf("AI_APPROPRIATE = new Set");
      const aiRule = aiAt === -1 ? null : (/"([a-z_]+)"/.exec(mh.slice(aiAt, mh.indexOf("]", aiAt))) || [])[1];
      rec("the tier's rules are read from DETERMINISTIC_FIXES itself", tier.length >= 5 && tier.includes("loc_duplicate_key"), tier);
      rec("an AI-tier rule is read from AI_APPROPRIATE for the control", !!aiRule, aiRule);

      // Each shape a gate reads, and the scan's own veto. The page renders whatever its scan answers, so this test
      // answers the page's scan itself; every other request still goes to the server.
      const SHAPES = [{}, { allIdentical: true }, { allIdentical: false }, { autoFix: false }];
      const problems = [];
      for (const rule of tier) {
        SHAPES.forEach((shape, i) => problems.push(Object.assign({
          severity: "warning", rule, entityType: "localisation", entityId: rule + "_shape" + i,
          file: "localisation/english/x_l_english.yml", line: 2, copies: 2, message: "shape " + i + " of " + rule,
        }, shape)));
      }
      const control = { severity: "error", rule: aiRule, entityType: "focus", entityId: "control_for_the_ai_button",
        file: "common/national_focus/x.txt", message: "the control" };
      problems.push(control);
      const FAKE = path.join(SBX, "a-mod-this-test-answers-for");
      const fake = openPage(BASE, FAKE, (url) => (String(url).startsWith("/api/mod/index")
        ? { status: 200, json: { problems, counts: { errors: 1, warnings: problems.length - 1 }, isVanilla: false } } : undefined));
      await fake.load();
      const ai = problems.filter((p) => p !== control).filter((p) => { const c = fake.card(p); return !c || c.includes(AI_LABEL); });
      rec(`none of the ${problems.length - 1} cards of the ${tier.length} tier rules shows the AI button (or is missing)`, ai.length === 0,
        ai.map((p) => p.entityId));
      const cc = fake.card(control);
      rec(`CONTROL: an AI-tier rule (${aiRule}) still shows it, so this check can see one`, !!cc && cc.includes(AI_LABEL), cc ? cc.slice(0, 200) : "no card");
    }
  } catch (e) {
    console.error(e);
    fails.push("threw: " + e.message);
  } finally {
    if (server) { try { server.closeAllConnections(); } catch (_) { /* older node */ } server.close(); }
    try { fs.rmSync(SBX, { recursive: true, force: true }); } catch (_) { /* scratch only */ }
    if (fails.length) console.log("\nfailed:\n" + fails.map((f) => "  " + f.slice(0, 150)).join("\n"));
    console.log("\n" + (fails.length ? "FAILED " + fails.length + "/" + checks : "PASSED " + checks + "/" + checks));
    process.exitCode = fails.length ? 1 : 0;
    setTimeout(() => process.exit(process.exitCode), 300).unref();
  }
})();
