// ⛔ #fix-all-outcome-wiped — FIX ALL SAYS WHAT IT DID, AND WHY ANYTHING FAILED, AFTER THE RESCAN THAT FOLLOWS IT.
//
// Mod Health's "Fix all" wrote its outcome into its own button — "✓ Fixed 3 · 2 failed in 1 file — rescanning…" — and
// then always rescanned 0.7 s later. The rescan replaces the whole list, banner and button with it, so the outcome
// flashed past, and WHY those two failed was never shown at all, although the reply names a reason for every row it
// could not fix ("That file is not valid UTF-8…", "say different things, so Nova will not choose between them…"). A
// refusal of the whole request (a Workshop download, a mod folder that is gone) flashed past the same way, on a mod where
// the rescan can take twenty seconds, after which the list looked as if nothing had been tried.
//
// The outcome is now a note above the list, kept until the next manual Rescan or mod switch. Fix all still rescans after
// a refusal, deliberately: that reply's `error` also comes from the route's outer catch, which can be reached after earlier
// files were written, so a refusal is not proof the disk is unchanged.
//
// What this pins, through public/modhealth.js itself running in a sandbox with a minimal DOM against a real server, with
// the page's timers held so its rescan runs when this test says:
//   • a Fix all that fixes one problem and fails two (made real: the file is changed on disk after the scan, so the server
//     re-derives and refuses) shows, after its rescan, a note with the counts, every distinct reason the reply gave, and
//     the problems it stopped — escaped as the page escapes text — above the rescan's list, not the one before it;
//   • the note stays through a re-render of the list, and a manual Rescan clears it, as does a switch to another mod,
//     so switching back does not bring it back;
//   • a refusal of the whole request, and a request that never got an answer, each leave a note naming why after the
//     rescan (this test answers those two requests itself, in the shape server.js's fix-batch refuses with);
//   • #fix-all-note-follows-its-mod — a note is only ever drawn above the list of the mod it is about. A Fix all on a big
//     mod takes seconds, and the Active Mod selector stays live while it runs. Its reply landing after a switch put "✓ Fix
//     all fixed 2 problems" above the OTHER mod's list, by the rescan that follows the reply and equally by the switch's own
//     scan, which a server busy with the batch answers after it (fix-batch is synchronous). Both orders are held here.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");

// Every folder Nova writes to is this test's own, set BEFORE server.js loads, which reads them as it loads.
const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-fix-all-outcome-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods");
for (const d of [APP, MODS, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  GEMINI_API_KEY: "",
});
const { createApp } = require("./server.js");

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
// The page's own escapeHtml (public/modhealth.js): what a server string looks like once the page has put it on screen.
const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// ── public/modhealth.js, run as the page runs it ─────────────────────────────────────────────────────────────
// The harness of test-a-name-the-game-cannot-localise-is-not-auto-fixed.js: elements remember innerHTML and their
// listeners, confirm() says yes, timers are held and run on demand. fetch goes to this test's server unless `answer`
// answers it (an object is the reply, an Error a request that never got one), and every request and reply is kept.
// A request a `hold` matches waits, unsent, until the test releases it, and is then sent to the server as it was.
function openPage(base, modPath) {
  const src = fs.readFileSync(path.join(__dirname, "public", "modhealth.js"), "utf8");
  const els = new Map();
  const ready = [];
  const timers = [];
  const pending = new Set();
  const requests = [];
  const holds = [];
  let answer = null;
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
      const req = { method: String((opts && opts.method) || "GET").toUpperCase(), url, body: opts && opts.body ? JSON.parse(opts.body) : undefined };
      requests.push(req);
      const send = () => fetch(base + url, opts).then(async (res) => ({ status: res.status, json: await res.json() }));
      const reply = (r) => { req.reply = r.json; return { ok: r.status < 400, status: r.status, json: () => Promise.resolve(r.json) }; };
      const held = holds.find((h) => !h.req && h.match(req));
      if (held) {
        // Kept out of `pending` while held, or settle() would wait for it forever.
        held.req = req;
        return new Promise((resolve, reject) => { held.release = () => { const p = track(send().then(reply)); p.then(resolve, reject); return settle(); }; });
      }
      const canned = answer ? answer(req) : undefined;
      const got = canned instanceof Error ? Promise.reject(canned)
        : canned !== undefined ? Promise.resolve(canned)
          : send();
      return track(got.then(reply));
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
  const runTimers = async () => { await settle(); for (const f of timers.splice(0)) f(); await settle(); };
  const $ = (id) => context.document.getElementById(id);
  const fire = async (id, type) => { for (const f of $(id).listeners[type] || []) await f({ target: { closest: () => null } }); await settle(); };
  return {
    requests,
    html: () => $("content").innerHTML,
    answerWith(fn) { answer = fn; },
    async load() { for (const f of ready) await f(); await settle(); },
    banner() { const m = /<div class="mh-fixall">[\s\S]*?Fix all (\d+)<\/button>/.exec($("content").innerHTML); return m ? Number(m[1]) : 0; },
    // The banner's button, clicked; then the rescan the page schedules after it.
    async clickFixAll() {
      const btn = { disabled: false, textContent: "" };
      for (const f of $("content").listeners.click || []) await f({ target: { closest: (sel) => (sel === ".mh-fixallbtn" ? btn : null) } });
      await runTimers();
      return btn;
    },
    // The same button, clicked while its request is held: the click is not waited for, so the test can act meanwhile.
    pressFixAll() {
      const btn = { disabled: false, textContent: "" };
      const done = Promise.all(($("content").listeners.click || []).map((f) => f({ target: { closest: (sel) => (sel === ".mh-fixallbtn" ? btn : null) } })));
      return { btn, done };
    },
    // The next request `match` accepts waits until the test calls the returned handle's release() (which settles after it).
    hold(match) { const h = { match, req: null, release: null }; holds.push(h); return h; },
    settle,
    runTimers,
    async clickRescan() { await fire("rescanBtn", "click"); },
    // The Active Mod selector, changed to another mod (its listener is attached once /api/mods/list has answered).
    async switchMod(to) { $("modSelector").value = to; await fire("modSelector", "change"); },
    hasModSwitch: () => ($("modSelector").listeners.change || []).length > 0,
    async search(q) { $("mhSearch").value = q; await fire("mhSearch", "input"); await runTimers(); },
  };
}
const notes = (html) => html.split('<div class="mh-fixoutcome"').length - 1;
// The note's own markup: from its opening tag to the </div> that closes it, counting the divs inside it.
const noteOf = (html) => {
  const at = html.indexOf('<div class="mh-fixoutcome"');
  if (at === -1) return "";
  const tag = /<div\b|<\/div>/g;
  tag.lastIndex = at;
  for (let depth = 0, m; (m = tag.exec(html));) {
    depth += m[0] === "</div>" ? -1 : 1;
    if (depth === 0) return html.slice(at, m.index + 6);
  }
  return html.slice(at);
};

let server;
(async () => {
  try {
    server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
    const BASE = "http://127.0.0.1:" + server.address().port;

    // ── three problems Fix all offers to repair: an unnamed idea, an identical duplicate, a quote that never closes ──
    const mod = fs.mkdtempSync(path.join(MODS, "outcome-"));
    write(mod, "descriptor.mod", 'name="fix all outcome"\nsupported_version="1.20.*"\n');
    write(mod, "common/ideas/d7_ideas.txt", "ideas = {\n\tcountry = {\n\t\td7_nameless_idea = {\n\t\t\tremoval_cost = -1\n\t\t}\n\t}\n}\n");
    const YML = write(mod, "localisation/english/d7_l_english.yml", "﻿l_english:\n"
      + ' d7_same:0 "Same text"\n'
      + ' d7_open:0 "never closes\n'
      + ' d7_same:0 "Same text"\n');

    const page = openPage(BASE, mod);
    await page.load();
    console.log("\n-- the page offers to fix all three --");
    rec("the Fix all banner counts three", page.banner() === 3, page.banner());
    // What tells the list after the rescan from this one: the unnamed idea's card, by its message as the page draws it,
    // escaped (the raw-quoted text never reaches the screen). Asked of this list first, so that check can fail.
    const reportsTheMissingName = (h) => h.includes(esc('Missing localization name key "d7_nameless_idea"'));
    const beforeFixAll = page.html();
    rec("...and the list reports the unnamed idea's missing name", reportsTheMissingName(beforeFixAll), beforeFixAll.slice(0, 400));

    // Between the scan and the click, the author edits the file: the duplicate now differs and the quote is closed. The
    // server re-derives every fix from disk, so it repairs the unnamed idea and refuses the other two, each with its reason.
    fs.writeFileSync(YML, "﻿l_english:\n"
      + ' d7_same:0 "Same text"\n'
      + ' d7_open:0 "never closes"\n'
      + ' d7_same:0 "Different text"\n', "utf8");
    await page.clickFixAll();
    const sent = page.requests.filter((r) => r.method === "POST" && r.url === "/api/modhealth/fix-batch");
    const reply = sent.length ? sent[0].reply || {} : {};
    const errors = (reply.results || []).filter((r) => r && r.error);
    console.log("\n-- one fixed, two refused, each for its own reason --");
    rec("one batch request, carrying the three", sent.length === 1 && (sent[0].body.problems || []).length === 3, sent.map((r) => (r.body.problems || []).length));
    rec("the reply: one fixed in one file, two failed with two different reasons", reply.fixed === 1 && reply.failed === 2
      && reply.filesWritten === 1 && errors.length === 2 && new Set(errors.map((r) => r.error)).size === 2, reply);
    const rescanned = page.requests.slice(page.requests.indexOf(sent[0]) + 1).some((r) => r.method === "GET" && r.url.startsWith("/api/mod/index"));
    rec("the page rescanned afterwards", rescanned, page.requests.map((r) => r.method + " " + r.url.slice(0, 40)));

    console.log("\n-- after the rescan, the outcome is still on screen --");
    let html = page.html();
    let note = noteOf(html);
    rec("there is one note, above the list", notes(html) === 1 && html.startsWith('<div class="mh-fixoutcome"'), html.slice(0, 200));
    rec("...saying what was fixed and how many were not", /fixed 1 problem in 1 file/.test(note) && /2 could not be fixed/.test(note), note);
    for (const r of errors) {
      rec(`...naming why ${r.entityId} failed, as the server said it`, note.includes(esc(r.error)), { want: r.error, note });
      rec(`...and naming ${r.entityId}`, note.includes(esc(r.entityId)), note);
    }
    rec("the list below it is the fresh scan: the unnamed idea's missing name is no longer reported", !reportsTheMissingName(html), html.slice(0, 400));

    console.log("\n-- it stays through a re-render, and a manual Rescan clears it --");
    await page.search("zz_nothing_is_called_this");
    html = page.html();
    rec("a search that matches nothing: the note is still there, once", notes(html) === 1 && /No problems match/.test(html), html.slice(0, 300));
    await page.search("");
    rec("...and with the search cleared", notes(page.html()) === 1, page.html().slice(0, 200));
    await page.clickRescan();
    rec("a manual Rescan clears it", notes(page.html()) === 0, page.html().slice(0, 200));

    // ── a refusal of the whole request, and a request that never got an answer ──────────────────────────────────
    const modB = fs.mkdtempSync(path.join(MODS, "refused-"));
    write(modB, "descriptor.mod", 'name="refused"\nsupported_version="1.20.*"\n');
    write(modB, "common/ideas/d7b_ideas.txt", "ideas = {\n\tcountry = {\n"
      + "\t\td7b_first_idea = {\n\t\t\tremoval_cost = -1\n\t\t}\n\t\td7b_second_idea = {\n\t\t\tremoval_cost = -1\n\t\t}\n\t}\n}\n");
    write(modB, "localisation/english/d7b_l_english.yml", "﻿l_english:\n");
    // server.js's fix-batch refuses a whole request as `res.status(400).json({ error: err.message })`; the text here carries
    // the characters the page must escape.
    const REFUSAL = 'Nova will not write into "' + modB + '" <it is a Steam Workshop download> & nothing was written.';
    const pageB = openPage(BASE, modB);
    await pageB.load();
    rec("a second mod, with two unnamed ideas Fix all offers to repair", pageB.banner() === 2, pageB.banner());
    console.log("\n-- a refused request leaves a note saying why --");
    pageB.answerWith((req) => (req.method === "POST" && req.url === "/api/modhealth/fix-batch" ? { status: 400, json: { error: REFUSAL } } : undefined));
    await pageB.clickFixAll();
    html = pageB.html();
    note = noteOf(html);
    rec("after the rescan, one note says Fix all failed, and why", notes(html) === 1 && /Fix all failed:/.test(note) && note.includes(esc(REFUSAL)), note || html.slice(0, 200));
    const post = pageB.requests.filter((r) => r.method === "POST" && r.url === "/api/modhealth/fix-batch").pop();
    rec("...and it still rescanned, since a refusal is not proof that nothing was written",
      !!post && pageB.requests.slice(pageB.requests.indexOf(post) + 1).some((r) => r.method === "GET" && r.url.startsWith("/api/mod/index")));
    console.log("\n-- and so does a request that never got an answer --");
    const DROPPED = "socket hang up (this test dropped it)";
    pageB.answerWith((req) => (req.method === "POST" && req.url === "/api/modhealth/fix-batch" ? new Error(DROPPED) : undefined));
    await pageB.clickFixAll();
    note = noteOf(pageB.html());
    rec("after the rescan, one note says Fix all failed, and why", notes(pageB.html()) === 1 && /Fix all failed:/.test(note) && note.includes(esc(DROPPED)), note || pageB.html().slice(0, 200));

    console.log("\n-- switching to another mod clears it: it was about the other one --");
    pageB.answerWith(null);
    rec("the page has its Active Mod selector", pageB.hasModSwitch());
    await pageB.switchMod(mod);
    const lastScan = pageB.requests.filter((r) => r.method === "GET" && r.url.startsWith("/api/mod/index")).pop();
    rec("...which scans the mod it was switched to", !!lastScan && lastScan.url.includes(encodeURIComponent(mod)), lastScan && lastScan.url);
    rec("...and shows no note", notes(pageB.html()) === 0, pageB.html().slice(0, 200));
    // A note is drawn only above its own mod's list (#fix-all-note-follows-its-mod), so the switch's clear shows only on
    // coming back: without it, the old note returns above a fresh list of the mod it was run on.
    await pageB.switchMod(modB);
    const backScan = pageB.requests.filter((r) => r.method === "GET" && r.url.startsWith("/api/mod/index")).pop();
    html = pageB.html();
    rec("switching back scans the mod Fix all ran on and shows its list", !!backScan && backScan.url.includes(encodeURIComponent(modB)) && pageB.banner() === 2,
      backScan && backScan.url);
    rec("...and does not bring its note back", notes(html) === 0, noteOf(html) || html.slice(0, 200));

    // ── #fix-all-note-follows-its-mod: the reply lands after a switch to another mod ────────────────────────────────
    const unnamedPair = (dir, prefix) => {
      write(dir, "descriptor.mod", 'name="' + prefix + '"\nsupported_version="1.20.*"\n');
      write(dir, "common/ideas/" + prefix + "_ideas.txt", "ideas = {\n\tcountry = {\n"
        + "\t\t" + prefix + "_first_idea = {\n\t\t\tremoval_cost = -1\n\t\t}\n"
        + "\t\t" + prefix + "_second_idea = {\n\t\t\tremoval_cost = -1\n\t\t}\n\t}\n}\n");
      write(dir, "localisation/english/" + prefix + "_l_english.yml", "﻿l_english:\n");
    };
    const modD = fs.mkdtempSync(path.join(MODS, "switched-to-"));
    unnamedPair(modD, "d7d");
    const isBatch = (req) => req.method === "POST" && req.url === "/api/modhealth/fix-batch";
    const scansOfD = (pg) => pg.requests.filter((r) => r.method === "GET" && r.url.startsWith("/api/mod/index") && r.url.includes(encodeURIComponent(modD)));
    // The list on screen is the switched-to mod's: its problems, and none of the mod Fix all was run on.
    const showsD = (h) => h.includes("d7d_first_idea") && !/d7[ce]_/.test(h);

    console.log("\n-- a switch to another mod while Fix all runs: the reply lands after the switch's scan, then the rescan --");
    const modC = fs.mkdtempSync(path.join(MODS, "switched-from-"));
    unnamedPair(modC, "d7c");
    const pageC = openPage(BASE, modC);
    await pageC.load();
    rec("a mod with two unnamed ideas Fix all offers to repair, and the Active Mod selector", pageC.banner() === 2 && pageC.hasModSwitch(), pageC.banner());
    const batchC = pageC.hold(isBatch);
    const pressC = pageC.pressFixAll();
    await pageC.settle();
    rec("its batch request is out, for that mod, and held", !!batchC.req && batchC.req.body.modPath === modC && !batchC.req.reply, batchC.req && batchC.req.body.modPath);
    await pageC.switchMod(modD);
    html = pageC.html();
    rec("the switch scans the other mod and shows its list, with no note", showsD(html) && notes(html) === 0 && scansOfD(pageC).length === 1, html.slice(0, 200));
    await batchC.release();
    await pressC.done;
    rec("the held reply: Fix all fixed both, in the mod it was sent for", !!batchC.req.reply && batchC.req.reply.fixed === 2 && batchC.req.reply.failed === 0, batchC.req.reply);
    await pageC.runTimers();
    html = pageC.html();
    rec("the rescan that follows the reply scans the mod now selected", scansOfD(pageC).length === 2, pageC.requests.map((r) => r.method + " " + r.url.slice(-30)));
    rec("...and the first mod's note is not above its list", showsD(html) && notes(html) === 0, noteOf(html) || html.slice(0, 200));

    console.log("\n-- ...and when the switch's own scan is answered after the reply, as the server answers it --");
    const modE = fs.mkdtempSync(path.join(MODS, "switched-from-again-"));
    unnamedPair(modE, "d7e");
    const pageE = openPage(BASE, modE);
    await pageE.load();
    rec("another mod with two unnamed ideas Fix all offers to repair", pageE.banner() === 2 && pageE.hasModSwitch(), pageE.banner());
    const batchE = pageE.hold(isBatch);
    const pressE = pageE.pressFixAll();
    await pageE.settle();
    const scanD = pageE.hold((req) => req.method === "GET" && req.url.startsWith("/api/mod/index") && req.url.includes(encodeURIComponent(modD)));
    await pageE.switchMod(modD);
    rec("its batch request and the switch's scan are both out, and held", !!batchE.req && !!scanD.req && !batchE.req.reply && !scanD.req.reply,
      pageE.requests.map((r) => r.method + " " + r.url.slice(-30)));
    await batchE.release();
    await pressE.done;
    rec("the batch is answered first: Fix all fixed both", !!batchE.req.reply && batchE.req.reply.fixed === 2 && batchE.req.reply.failed === 0, batchE.req.reply);
    await scanD.release();
    html = pageE.html();
    rec("then the switch's scan: the other mod's list, with no note above it", showsD(html) && notes(html) === 0, noteOf(html) || html.slice(0, 200));
    await pageE.runTimers();
    html = pageE.html();
    rec("...nor after the rescan that follows the reply", showsD(html) && notes(html) === 0 && scansOfD(pageE).length === 2, noteOf(html) || html.slice(0, 200));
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
