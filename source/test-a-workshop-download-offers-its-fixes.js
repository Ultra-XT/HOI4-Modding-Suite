// ⛔ #a-workshop-download-is-the-users-to-edit — MOD HEALTH OFFERS A STEAM WORKSHOP DOWNLOAD EVERY FIX IT OFFERS ANY MOD, AND THEY WRITE.
//
// 1.0.7 refused every write into a Workshop download, so this page listed one's problems with no fix of any kind and a note saying
// Nova only reads it (#a-workshop-download-offers-no-fix). The owner, 2026-12-03: a Workshop download the modder picks is theirs to
// edit, and what a Steam update later does to it is theirs to weigh. So the page offers the same buttons on one as on the modder's own
// mod — Fix all, the blue Auto-fix, the orphan spirit's picker, the purple AI button — with no read-only note, and the fixes write.
// The scan still says isWorkshop (Mod Health's leftover-copies row words its advice by it).
//
// Pinned through public/modhealth.js itself, run in a sandbox with a minimal DOM against a real server (the harness of
// test-a-duplicate-whose-copies-differ-offers-no-fix.js), on a decoy Workshop item and, as the control, the same files in the
// user's own mod folder.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");

// Every folder Nova reads or writes is this test's own, set BEFORE server.js loads, which reads them as it loads.
const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-workshop-nofix-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game");
const WS = path.join(SBX, "steam", "steamapps", "workshop", "content", "394360");
for (const d of [APP, MODS, GAME, WS, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents")]) fs.mkdirSync(d, { recursive: true });
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "not really an exe");   // what resolveHoi4GameRoot looks for
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"),
  HOI4_MODS_ROOT: MODS, HOI4_WORKSHOP_ROOT: WS, HOI4_ROOT: GAME, GEMINI_API_KEY: "",
});
const { createApp } = require("./server.js");
const { maskJsComments } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   " + (typeof detail === "string" ? detail.slice(0, 300) : JSON.stringify(detail).slice(0, 300))));
  if (!ok) fails.push(label);
};
const write = (root, files) => {
  for (const [rel, body] of Object.entries(files)) {
    const p = path.join(root, ...rel.split("/"));
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, body, "utf8");
  }
  return root;
};
const tree = (d) => {
  const out = {};
  const walk = (x) => { for (const e of fs.readdirSync(x, { withFileTypes: true })) { const p = path.join(x, e.name); if (e.isDirectory()) walk(p); else out[path.relative(d, p)] = fs.readFileSync(p).toString("base64"); } };
  walk(d);
  return out;
};

// ── public/modhealth.js, run as the page runs it (test-a-duplicate-whose-copies-differ-offers-no-fix.js's harness) ──────────
function openPage(base, modPath) {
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
    fetch: (url, opts) => track(fetch(base + url, opts).then(async (res) => {
      const json = await res.json();
      return { ok: res.status < 400, status: res.status, json: () => Promise.resolve(json) };
    })),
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
  return {
    html: () => context.document.getElementById("content").innerHTML,
    async load() { for (const f of ready) await f(); await settle(); },
  };
}
const count = (html, re) => (html.match(re) || []).length;

// The same files twice: once as a Workshop download, once as the user's own mod. Each gives the page all three kinds of fix: two
// localisation files without a BOM (the deterministic tier, so Fix all too), a spirit nothing grants (its picker) and an event with
// no title (the AI tier).
const FILES = (name) => ({
  "descriptor.mod": `name="${name}"\nsupported_version="1.*"\n`,
  "localisation/english/ws_a_l_english.yml": "l_english:\n ws_a:0 \"A\"\n",
  "localisation/english/ws_b_l_english.yml": "l_english:\n ws_b:0 \"B\"\n",
  "common/ideas/ws_ideas.txt": "ideas = {\n\tcountry = {\n\t\tws_spirit = {\n\t\t\tmodifier = { stability_factor = 0.1 }\n\t\t}\n\t}\n}\n",
  "events/ws_events.txt": "add_namespace = ws\ncountry_event = {\n\tid = ws.1\n\toption = { name = ws.1.a }\n}\n",
});
const ITEM = write(path.join(WS, "2900000001"), FILES("A Workshop Mod"));
const OWN = write(path.join(MODS, "own_copy"), FILES("My Own Copy"));

let server;
(async () => {
  try {
    server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
    const BASE = "http://127.0.0.1:" + server.address().port;
    const scanOf = async (mod) => (await fetch(BASE + "/api/mod/index?fresh=1&modPath=" + encodeURIComponent(mod))).json();

    console.log("\n-- the scan says which mod is a Workshop download --");
    const item = await scanOf(ITEM), own = await scanOf(OWN);
    const rules = (j) => [...new Set((j.problems || []).map((p) => p.rule))].sort();
    rec("⭐ the Workshop item's scan says isWorkshop: true", item.isWorkshop === true, { isWorkshop: item.isWorkshop, error: item.error });
    rec("THE CONTROL: the user's own mod says isWorkshop: false", own.isWorkshop === false, { isWorkshop: own.isWorkshop, error: own.error });
    rec("…and it is still scanned like any mod: the same problems in both", rules(item).join() === rules(own).join() && (item.problems || []).length === (own.problems || []).length,
      { item: rules(item), own: rules(own) });
    for (const r of ["loc_missing_bom", "orphan_spirit", "event_no_title"]) {
      rec(`the fixture gives the page a ${r} problem`, rules(own).includes(r), rules(own));
    }

    console.log("\n-- ⭐⭐ the page: the Workshop item's problems are listed with every fix the user's own mod is offered --");
    {
      const page = openPage(BASE, ITEM);
      await page.load();
      const h = page.html();
      rec("every problem has its card", count(h, /<div class="mh-problem /g) === (item.problems || []).length, { cards: count(h, /<div class="mh-problem /g), problems: (item.problems || []).length });
      rec("⭐⭐ the localisation cards have the blue Add the BOM", /data-deterministic="1"[\s\S]{0,600}?🩹 Add the BOM/.test(h), h.slice(0, 300));
      rec("⭐⭐ …the event has the AI button", /data-deterministic="0"[\s\S]{0,600}?✨ AI Auto-Fix/.test(h));
      rec("⭐ …the spirit has its picker", count(h, /class="mh-fixbtn"/g) >= 1, count(h, /class="mh-fixbtn"/g));
      rec("⭐ …the list has Fix all", count(h, /class="mh-fixallbtn"/g) === 1);
      rec("⭐⭐ …and there is no read-only note", !/class="mh-readonly"/.test(h) && !/Nova only reads/.test(h), h.slice(0, 400));
    }

    console.log("\n-- ⭐⭐ the fixes write: Fix all's request is carried out in the Workshop item --");
    {
      const before = tree(ITEM);
      const boms = (item.problems || []).filter((p) => p.rule === "loc_missing_bom");
      // the body public/modhealth.js sends for Fix all: { modPath, problems }
      const batch = await (await fetch(BASE + "/api/modhealth/fix-batch", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modPath: ITEM, problems: boms }) })).json();
      rec("Fix all's request is not refused", !batch.error && !/Steam Workshop download/.test(JSON.stringify(batch)), batch);
      const after = tree(ITEM);
      const changed = Object.keys(after).filter((k) => after[k] !== before[k]).sort();
      const locs = boms.map((p) => path.normalize(p.file)).sort();
      rec("⭐⭐ …and it changed exactly the two localisation files, which now start with a BOM",
        boms.length === 2 && JSON.stringify(changed.map((k) => path.normalize(k))) === JSON.stringify(locs)
        && changed.every((k) => Buffer.from(after[k], "base64").slice(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))),
        { changed, locs });
    }

    console.log("\n-- THE CONTROL: the same files in the user's own mod keep every fix --");
    {
      const page = openPage(BASE, OWN);
      await page.load();
      const h = page.html();
      rec("the localisation cards keep the blue Add the BOM", /data-deterministic="1"[\s\S]{0,600}?🩹 Add the BOM/.test(h), h.slice(0, 300));
      rec("…the event keeps the AI button", /data-deterministic="0"[\s\S]{0,600}?✨ AI Auto-Fix/.test(h));
      rec("…the spirit keeps its picker", count(h, /class="mh-fixbtn"/g) >= 1);
      rec("…the list keeps Fix all", count(h, /class="mh-fixallbtn"/g) === 1);
      rec("…and there is no read-only note", !/class="mh-readonly"/.test(h));
    }

    console.log("\n-- the page holds no fix back for a Workshop download --");
    {
      const MH = maskJsComments(fs.readFileSync(path.join(__dirname, "public", "modhealth.js"), "utf8"));
      rec("public/modhealth.js keeps no Workshop flag to hold a fix back by", !/isWorkshop|lastIsWorkshop/.test(MH));
    }
  } catch (e) {
    console.error(e);
    fails.push("threw: " + e.message);
  } finally {
    if (server) { try { server.closeAllConnections(); } catch (_) { /* older node */ } server.close(); }
    try { fs.rmSync(SBX, { recursive: true, force: true }); } catch (_) { /* scratch only */ }
    if (!fails.length && checks < 20) fails.push(`only ${checks} checks ran`);   // a run that stopped early is not a pass
    for (const f of fails) console.log("   FAILED: " + f);
    console.log("\n" + (fails.length ? "FAILED " + fails.length + "/" + checks : "PASSED " + checks + "/" + checks));
    process.exitCode = fails.length ? 1 : 0;
    setTimeout(() => process.exit(process.exitCode), 300).unref();
  }
})();
