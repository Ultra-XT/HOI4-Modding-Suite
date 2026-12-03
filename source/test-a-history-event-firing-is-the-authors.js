// ⛔ #a-history-event-firing-is-the-authors — SAVING AN EVENT LEAVES HOW A COUNTRY'S HISTORY FIRES IT AS IT IS.
//
// Opening an event that a country's history fires and pressing Save, with no edit, rewrote that history: the Events page
// (public/events.js syncEventOwnersToGame) posted /api/history/set-startup active:true for every owner on every Save, and
// the add path (server.js setCountryEventInHistory) took every line firing the id out of the file, wherever it sat, then
// put one back at the end. The base game's Switzerland fires BBA_SWI_annual_election.00 inside its By Blood Alone and
// start-date checks with `months = 12`, and again in 1939.1.1 with `months = 4`: both went, and one top-level
// `country_event = { id = … hours = 1 }` came back, so the event fired in every start, an hour in. Road to 56's Albania
// lost the second of its two albania.9 firings and their comments; Old World Blues' Dunwich fires nf_pfc.1 as a news_event
// over several lines, which stayed, and gained a country_event, so it fired twice; Millennium Dawn's SAU_startup.1 moved
// out of its 2000.1.1 block.
//
// Pinned here, with the request the page sends:
//   1. the page posts only what changed — nothing on a Save with no edit; a new owner; every owner when the date moved;
//      a removed one (syncEventOwnersToGame cut out of public/events.js and run with a recording fetch); and changed
//      against what is on disk for the id it saves, so a copy (⧉ Duplicate, ✨ AI generate) posts every chip, while a
//      rename the save carried out posts nothing (#a-duplicated-event-is-fired-by-its-chips);
//   2. the server leaves a file that already fires the id exactly as it is when no other delay is asked for, in every
//      shape above, LF and CRLF, with no backup; a changed delay is written in place into a single top-level one-line
//      country_event, keeping its comment, and any other form is left as it is with a note naming the file; an id the
//      file does not fire yet is added at the end, the head of the file untouched;
//   3. on the base game's own history files (read-only, copied), the request a no-edit Save used to send for every event
//      a country fires leaves every file byte-identical;
//   4. back-outs: the old page line posts on a no-edit Save, and server.js compiled in memory with the old add path
//      rebuilds Switzerland's file.
//
// Hermetic: a stand-in game folder (or the installed base game, read-only, for part 3); every write is in this test's
// own temp folders. Port 0.
"use strict";
const { dir: APP_DATA } = require("./testlib-own-app-data.js"); // FIRST: before anything of Nova's decides where its app data is
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const Module = require("module");
const { maskJsComments, maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");

const GAME = "D:/SteamLibrary/steamapps/common/Hearts of Iron IV";
const HAVE_GAME = fs.existsSync(path.join(GAME, "hoi4.exe")) && fs.existsSync(path.join(GAME, "history", "countries"));
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-evfire-"));
const ENV = fs.mkdtempSync(path.join(os.tmpdir(), "nova-evfire-env-"));
const STAND_IN = path.join(ENV, "game");
Object.assign(process.env, {
  HOI4_MODS_ROOT: ROOT,
  NOVA_HOME_DIR: path.join(ENV, "home"), HOI4_USER_DIR: path.join(ENV, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(ENV, "Documents"),
  HOI4_WORKSHOP_ROOT: path.join(ENV, "workshop"), HOI4_ROOT: HAVE_GAME ? GAME : STAND_IN, NOVA_TEST_GAME_DETECTION: "off",
});
for (const d of ["home", "hoi4-user", "Documents", "workshop", "game"]) fs.mkdirSync(path.join(ENV, d), { recursive: true });
if (!HAVE_GAME) fs.writeFileSync(path.join(STAND_IN, "hoi4.exe"), "a stand-in, not the game");
const { createApp } = require("./server.js");

const fails = [];
let checks = 0;
function rec(label, cond, detail) {
  checks++;
  if (cond) console.log("  ok   " + label);
  else {
    fails.push(label);
    console.log("  FAIL " + label + "  -> " + String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900));
  }
}

// ── 1. The page: syncEventOwnersToGame, cut out of public/events.js ─────────────────────────────────────────────────
const EVENTS_JS = fs.readFileSync(path.join(__dirname, "public", "events.js"), "utf8").replace(/\r\n/g, "\n");
function fnText(src, name) {
  const lits = maskJsLiterals(src), code = maskJsComments(src);
  const m = new RegExp("(?:async\\s+)?function\\s+" + name + "\\s*\\(").exec(lits);
  const body = m && jsBodyAt(lits, m.index);
  return body ? code.slice(m.index, body[1] + 1) : "";
}
const SYNC = fnText(EVENTS_JS, "syncEventOwnersToGame");
const OLD_LINE = 'eventOwners.forEach((tag) => { if (tag !== "__ALL__") writes.push({ tag, active: true }); });';
const NEW_LINE = 'eventOwners.forEach((tag) => { if (tag !== "__ALL__" && (scheduleChanged || !loadedOwners.has(tag))) writes.push({ tag, active: true }); });';
// ⛔ #a-duplicated-event-is-fired-by-its-chips — the check that takes the owners as on disk only for the id they were read for.
const BASELINE = "if (loadedOwnersFor !== fullId && !(renamedFrom && loadedOwnersFor === renamedFrom)) {";
// What one Save sends, given what the event loaded with (read for `loadedFor`), what the form holds now, the id it is saved
// as, and the id the save says it renamed it from.
async function pageSync(fnSrc, { loaded, owners, loadedDays = 0, loadedHours = 0, days = 0, hours = 0, loadedFor = "ns.1", saveAs = "ns.1", renamedFrom = null }) {
  const posts = [];
  const ctx = {
    console, JSON, Set, Map, Promise,
    fetch: async (url, opts) => {
      posts.push({ url: String(url), body: JSON.parse(opts.body) });
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    },
  };
  vm.createContext(ctx);
  vm.runInContext(
    `let loadedOwners = new Set(${JSON.stringify(loaded)}); let eventOwners = new Set(${JSON.stringify(owners)});\n`
    + `let loadedOwnersFor = ${JSON.stringify(loadedFor)};\n`
    + `let loadedEventDays = ${loadedDays}; let loadedEventHours = ${loadedHours};\n`
    + `async function syncDateHint() { return { days: ${days}, hours: ${hours}, valid: true }; }\n`
    + `function getModPath() { return "MOD"; }\n`
    + fnSrc + "\nglobalThis.__sync = syncEventOwnersToGame; globalThis.__loaded = () => [...loadedOwners]; globalThis.__loadedFor = () => loadedOwnersFor;", ctx);
  const r = await ctx.__sync(saveAs, renamedFrom);
  return {
    posts: posts.map((p) => `${p.url.replace("/api/history/", "")} ${p.body.tag || "ALL"} ${p.body.active} ${p.body.eventDays || 0}/${p.body.eventHours || 0}`),
    ids: [...new Set(posts.map((p) => p.body.itemId))], failed: r.failed, loadedAfter: ctx.__loaded().sort(), loadedForAfter: ctx.__loadedFor(),
  };
}

// ── 2. The server, through the endpoint the page posts to ───────────────────────────────────────────────────────────
const BOM = "\uFEFF";
// The shapes, each in the file of a country that fires it. eol and BOM as the real files have them.
const SHAPES = {
  // The base game's Switzerland: nested in a DLC and a start-date check, `months`, a trailing comment, and fired again
  // in a dated block.
  SWI: { id: "BBA_SWI_annual_election.00", bom: true, text: [
    "capital = 1",
    "set_stability = 0.85",
    "if = { #########   By Blood Alone Stuff",
    "\tlimit = { has_dlc = \"By Blood Alone\" }",
    "\tif = {",
    "\t\tlimit = { has_start_date < 1936.01.02 }",
    "\t\tcountry_event = { id = BBA_SWI_annual_election.00 months = 12 } #Triggers the event for the yearly elections ",
    "\t}",
    "}",
    "1939.1.1 = {",
    "\tif = {",
    "\t\tlimit = { has_dlc = \"By Blood Alone\" }",
    "\t\tcountry_event = { id = BBA_SWI_annual_election.00 months = 4 } #Triggers the event for the yearly elections ",
    "\t}",
    "}",
    ""] },
  // Road to 56's Albania: fired twice at the top level, each with its own delay and comment.
  ALB: { id: "albania.9", bom: true, text: [
    "capital = 2",
    "country_event = { id = albania.9 days = 40 }\t#strikes event",
    "country_event = { id = albania.9 days = 365 random_days = 25 }\t#exercises with Italy",
    "set_politics = { ruling_party = neutrality }",
    ""] },
  // Old World Blues' Dunwich: a news_event over several lines.
  DUN: { id: "nf_pfc.1", text: [
    "capital = 3",
    "news_event = {",
    "\tid = nf_pfc.1",
    "\tdays = 10",
    "}",
    ""] },
  // Millennium Dawn's Saudi Arabia: a bare firing inside the start block.
  SAU: { id: "SAU_startup.1", text: [
    "capital = 4",
    "2000.1.1 = {",
    "\tcountry_event = SAU_startup.1",
    "\tset_stability = 0.5",
    "}",
    ""] },
  // The one form a changed delay is written into: a top-level one-line country_event, with a comment.
  SMP: { id: "simple.1", text: [
    "capital = 5",
    "",
    "country_event = { id = simple.1 days = 5 } # keep me",
    "set_stability = 0.6",
    ""] },
  // …and its bare sibling.
  BAR: { id: "bare.1", text: ["capital = 7", "country_event = bare.1", ""] },
  // Not fired at all yet; and fired only in a comment, which is not a firing.
  NEW: { id: "fresh.1", text: ["\t# a note at the head of the file", "", "capital = 6", "set_stability = 0.7", ""] },
  CMT: { id: "cmt.1", text: ["capital = 8", "# country_event = { id = cmt.1 days = 3 }", ""] },
};
let seq = 0;
function mkMod(eol) {
  const dir = path.join(ROOT, "m" + (++seq));
  fs.mkdirSync(path.join(dir, "history", "countries"), { recursive: true });
  fs.writeFileSync(path.join(dir, "descriptor.mod"), 'name="Nova event firing"\nsupported_version="1.*"\n', "utf8");
  for (const [tag, s] of Object.entries(SHAPES)) {
    const t = s.text.join("\n");
    fs.writeFileSync(path.join(dir, "history", "countries", `${tag} - Test.txt`), (s.bom ? BOM : "") + (eol === "\r\n" ? t.replace(/\n/g, "\r\n") : t), "utf8");
  }
  return dir;
}
const histFile = (mod, tag) => path.join(mod, "history", "countries", `${tag} - Test.txt`);
const walk = (d, out = []) => { let e = []; try { e = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return out; } for (const x of e) { const p = path.join(d, x.name); if (x.isDirectory()) walk(p, out); else out.push(p); } return out; };
const backupCount = () => walk(APP_DATA).filter((p) => /[\\/]backups[\\/]/i.test(p)).length;
function serve(app) {
  return new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve({ base: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((r) => { try { s.closeAllConnections(); } catch (_) {} s.close(r); }) }));
  });
}
// EXACTLY the body syncEventOwnersToGame posts.
async function setStartup(base, mod, tag, itemId, eventDays, eventHours, active = true) {
  const r = await fetch(base + "/api/history/set-startup", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tag, itemId, itemType: "event", active, eventDays, eventHours, modPath: mod }),
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
async function measure(base, mod, tag, itemId, days, hours) {
  const fp = histFile(mod, tag);
  const before = fs.readFileSync(fp);
  const b0 = backupCount();
  const r = await setStartup(base, mod, tag, itemId, days, hours);
  const after = fs.readFileSync(fp);
  return { r, same: Buffer.compare(before, after) === 0, backups: backupCount() - b0, before: before.toString("utf8"), after: after.toString("utf8") };
}

// server.js compiled in memory with `pairs` applied, in the file's own line endings.
function controlApp(pairs) {
  const file = path.join(__dirname, "server.js");
  const raw = fs.readFileSync(file, "utf8");
  const wasCrlf = raw.includes("\r\n");
  let out = wasCrlf ? raw.replace(/\r\n/g, "\n") : raw;
  for (const [from, to] of pairs) {
    if (out.split(from).length !== 2) return { error: "anchor not found exactly once: " + from.slice(0, 90) };
    out = out.replace(from, () => to);
  }
  const m = new Module(file, module);
  m.filename = file;
  m.paths = Module._nodeModulePaths(__dirname);
  try { m._compile(wasCrlf ? out.replace(/\n/g, "\r\n") : out, file); } catch (e) { return { error: String(e && e.message) }; }
  return { createApp: m.exports.createApp };
}
// The add path as it was: strip every line firing the id, trim, append one.
const OLD_SERVER = [
  ["    if (fires.length) {\n      const first = fires[0];", "    if (false) {\n      const first = fires[0];"],
  ['    const out = text.replace(/\\s+$/, "");\n    return (out ? out + "\\n" : "") + line + "\\n";',
    '    const out = text.replace(anyForm, "").trim();\n    return (out ? out + "\\n" : "") + line + "\\n";'],
];

(async () => {
  console.log("\n[1] the page sends only what changed");
  rec("syncEventOwnersToGame was cut out of public/events.js", SYNC.length > 1000 && SYNC.includes(NEW_LINE), SYNC.length);
  {
    const a = await pageSync(SYNC, { loaded: ["SWI"], owners: ["SWI"] });
    rec("⭐ a Save with no edit posts nothing", a.posts.length === 0 && a.failed.length === 0, a.posts);
    rec("…and still believes SWI is wired", JSON.stringify(a.loadedAfter) === '["SWI"]', a.loadedAfter);
    const b = await pageSync(SYNC, { loaded: ["SWI"], owners: ["SWI", "GER"], loadedDays: 40, days: 40 });
    rec("an added owner is posted, alone, with the date", JSON.stringify(b.posts) === '["set-startup GER true 40/0"]', b.posts);
    const c = await pageSync(SYNC, { loaded: ["SWI", "GER"], owners: ["GER"] });
    rec("a removed owner is posted as removed, alone", JSON.stringify(c.posts) === '["set-startup SWI false 0/0"]', c.posts);
    const d = await pageSync(SYNC, { loaded: ["SWI", "GER"], owners: ["SWI", "GER"], loadedDays: 40, days: 50, hours: 2 });
    rec("a moved date re-posts every owner with it", JSON.stringify(d.posts.slice().sort()) === '["set-startup GER true 50/2","set-startup SWI true 50/2"]', d.posts);
    const e = await pageSync(SYNC, { loaded: ["__ALL__"], owners: ["__ALL__"], loadedDays: 3, days: 3 });
    rec("CONTROL: All countries with no change still posts nothing", e.posts.length === 0, e.posts);
    const old = SYNC.replace(NEW_LINE, () => OLD_LINE);
    const z = await pageSync(old, { loaded: ["SWI"], owners: ["SWI"] });
    rec("BACK-OUT: the old line posts SWI on a Save with no edit (the checks above bite)", old !== SYNC && JSON.stringify(z.posts) === '["set-startup SWI true 0/0"]', z.posts);
  }

  console.log("\n[1b] …against what is on disk for the id it saves (#a-duplicated-event-is-fired-by-its-chips)");
  {
    rec("the check is in syncEventOwnersToGame, once", SYNC.split(BASELINE).length === 2);
    // ⧉ Duplicate and ✨ AI generate keep the chips read for ns.1 and save ns.2, not as a rename.
    const dup = await pageSync(SYNC, { loaded: ["SWI"], owners: ["SWI"], loadedDays: 40, days: 40, saveAs: "ns.2" });
    rec("⭐ a copy (owners read for ns.1, saved as ns.2, no rename) posts every chip for it, with the date",
      JSON.stringify(dup.posts) === '["set-startup SWI true 40/0"]' && JSON.stringify(dup.ids) === '["ns.2"]', dup);
    rec("…and its owners then describe ns.2", dup.loadedForAfter === "ns.2" && JSON.stringify(dup.loadedAfter) === '["SWI"]', dup);
    const off = await pageSync(SYNC, { loaded: ["SWI", "GER"], owners: ["GER"], saveAs: "ns.2" });
    rec("…a chip taken off before that Save is not posted as removed: the copy never had it", JSON.stringify(off.posts) === '["set-startup GER true 0/0"]', off.posts);
    const all = await pageSync(SYNC, { loaded: ["__ALL__"], owners: ["__ALL__"], loadedDays: 3, days: 3, saveAs: "ns.2" });
    rec("…an All-countries copy is granted to every country", JSON.stringify(all.posts) === '["set-startup-all ALL true 3/0"]', all.posts);
    const same = await pageSync(SYNC, { loaded: ["SWI"], owners: ["SWI"], saveAs: "ns.1" });
    rec("CONTROL: an item generated under the open event's own id is that event: nothing posted", same.posts.length === 0, same.posts);
    const ren = await pageSync(SYNC, { loaded: ["SWI"], owners: ["SWI"], saveAs: "ns.2", renamedFrom: "ns.1" });
    rec("CONTROL: a rename the save carried out (renamedFrom ns.1) posts nothing: it re-pointed the history itself",
      ren.posts.length === 0 && ren.loadedForAfter === "ns.2", ren);
    const fresh = await pageSync(SYNC, { loaded: [], owners: ["GER"], loadedFor: null, saveAs: "ns.2" });
    rec("CONTROL: a new event's chip is posted, as before", JSON.stringify(fresh.posts) === '["set-startup GER true 0/0"]', fresh.posts);
    const noCheck = SYNC.replace(BASELINE, () => "if (false) {");
    const z = await pageSync(noCheck, { loaded: ["SWI"], owners: ["SWI"], loadedDays: 40, days: 40, saveAs: "ns.2" });
    rec("BACK-OUT: without the check, the copy posts nothing (the checks above bite)", noCheck !== SYNC && z.posts.length === 0, z.posts);
  }

  const live = await serve(createApp());
  try {
    for (const eol of ["\n", "\r\n"]) {
      const label = eol === "\n" ? "LF" : "CRLF";
      console.log(`\n[2] the server, ${label}: what a Save with no edit used to send, for each shape`);
      const mod = mkMod(eol);
      // The delay the page loads (event-countries), which is what it sends back.
      for (const tag of ["SWI", "ALB", "DUN", "SAU", "SMP", "BAR"]) {
        const id = SHAPES[tag].id;
        const ec = await fetch(`${live.base}/api/history/event-countries?itemId=${encodeURIComponent(id)}&modPath=${encodeURIComponent(mod)}`).then((r) => r.json());
        rec(`${label} ${tag}: the page lists ${tag} as firing ${id}`, (ec.tags || []).includes(tag), ec);
        const m = await measure(live.base, mod, tag, id, ec.days || 0, ec.hours || 0);
        rec(`${label} ${tag}: ⭐ posting it back with the date the page loaded leaves the file byte-identical, no backup`,
          m.r.status === 200 && m.r.body.ok && m.same && m.backups === 0, { r: m.r, backups: m.backups, after: m.same ? "" : m.after });
      }

      console.log(`\n[2b] ${label}: a changed date`);
      for (const [tag, why] of [["SWI", /2 times/], ["ALB", /2 times/], ["DUN", /news_event/], ["SAU", /inside a block/]]) {
        const id = SHAPES[tag].id;
        const m = await measure(live.base, mod, tag, id, 77, 0);
        const note = String((m.r.body && m.r.body.refWarning) || "");
        rec(`${label} ${tag}: a changed date leaves the author's form as it is, no backup`, m.r.status === 200 && m.same && m.backups === 0, { r: m.r, after: m.same ? "" : m.after });
        rec(`${label} ${tag}: …and says so, naming the file`, note.includes(`history/countries/${tag} - Test.txt`) && why.test(note) && note.includes(id), note);
      }
      {
        const m = await measure(live.base, mod, "SMP", "simple.1", 7, 0);
        const want = m.before.replace("country_event = { id = simple.1 days = 5 } # keep me", "country_event = { id = simple.1 days = 7 } # keep me");
        rec(`${label} SMP: ⭐ a changed date is written in place, the comment kept, nothing else changed`, m.r.status === 200 && m.r.body.ok && m.after === want && m.backups === 1,
          { after: m.after, want });
        const n = await measure(live.base, mod, "BAR", "bare.1", 0, 5);
        rec(`${label} BAR: …and into a bare one, as a block`, n.after === n.before.replace("country_event = bare.1", "country_event = { id = bare.1 hours = 5 }"), n.after);
        const o = await measure(live.base, mod, "SMP", "simple.1", 0, 0);
        rec(`${label} SMP: a date cleared back to day one is written in place as Nova's day-one form`,
          o.after === m.after.replace("country_event = { id = simple.1 days = 7 }", "country_event = { id = simple.1 hours = 1 }"), o.after);
      }
      {
        const m = await measure(live.base, mod, "NEW", "fresh.1", 3, 0);
        rec(`${label} NEW: an id the file does not fire yet is added at the end`, m.r.status === 200 && m.after.endsWith(`set_stability = 0.7${eol}country_event = { id = fresh.1 days = 3 }${eol}`), JSON.stringify(m.after));
        rec(`${label} NEW: …with the head of the file as it was`, m.after.startsWith(`\t# a note at the head of the file${eol}${eol}capital = 6`), JSON.stringify(m.after.slice(0, 60)));
        const c = await measure(live.base, mod, "CMT", "cmt.1", 3, 0);
        rec(`${label} CMT: a firing only in a comment is not one: the id is added, the comment stays`,
          c.after === `capital = 8${eol}# country_event = { id = cmt.1 days = 3 }${eol}country_event = { id = cmt.1 days = 3 }${eol}`, JSON.stringify(c.after));
      }
      for (const [tag] of Object.entries(SHAPES)) {
        const t = fs.readFileSync(histFile(mod, tag), "utf8");
        rec(`${label} ${tag}: still ${label} only, the BOM ${SHAPES[tag].bom ? "kept" : "never added"}`,
          (eol === "\r\n" ? !/[^\r]\n/.test(t) : !t.includes("\r")) && (t.charCodeAt(0) === 0xfeff) === !!SHAPES[tag].bom);
      }
    }

    console.log("\n[3] the base game's own history files, copied: what a Save with no edit used to send, for every event a country fires");
    // Every history file of the base game that fires an event, and the ids it fires (derived from the files), copied
    // into a mod of their own; then, per country and event, the delay the page loads and the post it used to send back.
    const vanillaRun = async (base, label) => {
      const src = path.join(GAME, "history", "countries");
      const fired = [];
      for (const f of fs.readdirSync(src).filter((x) => /\.txt$/i.test(x))) {
        const text = fs.readFileSync(path.join(src, f), "utf8").replace(/#[^\n]*/g, "");
        const ids = new Set();
        for (const m of text.matchAll(/\b(?:country_event|news_event)\s*=\s*(?:\{[^}]*?\bid\s*=\s*([A-Za-z0-9_.]+)|([A-Za-z0-9_.]+))/g)) ids.add(m[1] || m[2]);
        if (ids.size) fired.push({ f, ids: [...ids] });
      }
      const mod = path.join(ROOT, "vanilla-copy-" + label);
      fs.mkdirSync(path.join(mod, "history", "countries"), { recursive: true });
      fs.writeFileSync(path.join(mod, "descriptor.mod"), 'name="Nova event firing vanilla"\nsupported_version="1.*"\n', "utf8");
      for (const { f } of fired) fs.copyFileSync(path.join(src, f), path.join(mod, "history", "countries", f));
      const changed = [], refused = [];
      let posts = 0;
      const b0 = backupCount();
      for (const { f, ids } of fired) {
        const tag = f.slice(0, 3).toUpperCase();
        for (const id of ids) {
          const ec = await fetch(`${base}/api/history/event-countries?itemId=${encodeURIComponent(id)}&modPath=${encodeURIComponent(mod)}`).then((r) => r.json());
          if (!(ec.tags || []).includes(tag)) continue;
          posts++;
          const r = await setStartup(base, mod, tag, id, ec.days || 0, ec.hours || 0);
          if (r.status !== 200) refused.push(`${f} ${id}: ${r.status} ${JSON.stringify(r.body)}`);
        }
        if (!fs.readFileSync(path.join(mod, "history", "countries", f)).equals(fs.readFileSync(path.join(src, f)))) changed.push(f);
      }
      return { fired, posts, changed, refused, backups: backupCount() - b0 };
    };
    if (!HAVE_GAME) console.log("  SKIP — the base game is not installed at " + GAME + ", so part 3 and its back-out did not run");
    else {
      const v = await vanillaRun(live.base, "fix");
      rec(`the base game fires events from ${v.fired.length} country history files (derived from the files)`, v.fired.length >= 5, v.fired.length);
      rec(`⭐ ${v.posts} such posts, one per country and event, leave every one of those files byte-identical, with no backup`,
        v.posts >= 15 && v.changed.length === 0 && v.refused.length === 0 && v.backups === 0, v);
    }

    console.log("\n[4] back-out: the old add path");
    {
      const ctl = controlApp(OLD_SERVER);
      if (ctl.error) rec("back-out control compiles", false, ctl.error);
      else {
        const srv = await serve(ctl.createApp());
        try {
          const mod = mkMod("\n");
          const m = await measure(srv.base, mod, "SWI", SHAPES.SWI.id, 0, 0);
          rec("BACK-OUT: the old add path rebuilds Switzerland's file on a no-edit request (the checks above bite)",
            !m.same && !m.after.includes("months = 12") && /country_event = \{ id = BBA_SWI_annual_election\.00 hours = 1 \}\n?$/.test(m.after), m.after);
          const d = await measure(srv.base, mod, "DUN", SHAPES.DUN.id, 10, 0);
          rec("BACK-OUT: …and gives Dunwich a second firing", (d.after.match(/nf_pfc\.1/g) || []).length === 2, d.after);
          if (HAVE_GAME) {
            const v = await vanillaRun(srv.base, "ctl");
            console.log(`  (the old add path changed ${v.changed.length} of the ${v.fired.length} base-game files: ${v.changed.join(", ")})`);
            rec("BACK-OUT: …and the base game's own Switzerland, among the files it changes", v.changed.includes("SWI - Switzerland.txt"), v.changed);
          }
        } finally { await srv.close(); }
      }
    }
  } finally {
    await live.close();
    for (const d of [ROOT, ENV]) { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp */ } }
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exit(1); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
