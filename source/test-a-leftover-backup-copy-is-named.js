// ⛔ #a-backup-copy-left-in-the-mod — MOD HEALTH NAMES THE BACKUP COPIES AN OLDER NOVA LEFT INSIDE THE MOD.
//
// Nova 1.0.6 and earlier left its own copies inside the mod it edited: 26 map writers copied the file they rewrote to a sibling
// with ".bak" on the end (map/buildings.txt, provinces.bmp, definition.csv, adjacencies.csv, rivers.bmp, weatherpositions.txt,
// railways.txt, supply_nodes.txt, history/countries/*.txt, common/countries/colors.txt), the region repair kept
// map/strategicregions_bak/, and Remove country kept its archives in .nova/removed_countries/. The game reads none of them; the
// launcher uploads the whole mod folder, so they go up to the Workshop with it. Measured on the owner's machine: 43 such files,
// 63.9 MB, one inside a subscribed Workshop item. None of Mod Health's rules looked, and the 1.0.7 notes told modders to delete
// them by hand.
//
// Now map-data.js findLeftoverBackupsInMod lists them (read only, and only by the names those writers gave them, in the folders
// they put them in), and computeModIndexPayload adds ONE warning row for them, which the counts take in
// (#the-counts-missed-the-servers-own-rows) and the page shows with no fix button of either tier: taking files out of the mod is not
// a text edit.
//
// ⛔ Review of b1: the lister first looked under all of map/ and in history/states/ too, where no old writer ever wrote, so a
// modder's own editor copies there were named as copies an older Nova left. They are decoys now. The in-scope names are typed
// below on purpose: they are what 1.0.6 and earlier wrote, which no source today holds and no change can grow.
//
// Pinned on a fixture holding every shape in scope and a decoy of every kind out of it, through the real /api/mod/index and
// through public/modhealth.js run against it (the harness of test-a-duplicate-whose-copies-differ-offers-no-fix.js).
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const crypto = require("crypto");

// Every folder Nova reads or writes is this test's own, set BEFORE server.js loads, which reads them as it loads.
const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-leftover-copies-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game");
const WS = path.join(SBX, "steam", "steamapps", "workshop", "content", "394360");
for (const d of [APP, MODS, GAME, WS, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"),
  HOI4_MODS_ROOT: MODS, HOI4_WORKSHOP_ROOT: WS, HOI4_ROOT: GAME, GEMINI_API_KEY: "",
});

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   " + (typeof detail === "string" ? detail.slice(0, 400) : JSON.stringify(detail).slice(0, 400))));
  if (!ok) fails.push(label);
};
const write = (root, files) => {
  for (const [rel, body] of Object.entries(files)) {
    const p = path.join(root, ...rel.split("/"));
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, body);
  }
  return root;
};
const tree = (d) => {
  const out = {};
  const walk = (x) => { for (const e of fs.readdirSync(x, { withFileTypes: true })) { const p = path.join(x, e.name); if (e.isDirectory()) { out[path.relative(d, p) + "/"] = "dir"; walk(p); } else out[path.relative(d, p)] = crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex"); } };
  walk(d);
  return out;
};

// ── the fixture: every shape the old writers left, and a decoy of every kind the lister must leave out ─────────────────────────
const BIG = Buffer.alloc(1572864 + 4321, 0x41);   // a buildings copy of ~1.5 MB, so the size is said in MB
const IN_SCOPE = {
  "map/buildings.txt.bak": BIG,                                        // the map writers' sibling copies, each directly in map/
  "map/provinces.bmp.bak": Buffer.from([0x42, 0x4d, 1, 2, 3, 4]),
  "map/definition.csv.bak": "0;0;0;0;land;false;unknown;0\n",
  "map/adjacencies.csv.bak": "From;To;Type;Through;start_x;start_y;stop_x;stop_y;adjacency_rule_name;Comment\n",
  "map/rivers.bmp.bak": Buffer.from([0x42, 0x4d, 9, 9]),
  "map/weatherpositions.txt.bak": "1;10.0;0.0;10.0;small\n",
  "map/railways.txt.bak": "1 2 1 2\n",
  "map/supply_nodes.txt.bak": "1 1\n",
  "common/countries/colors.txt.bak": "AAA = { color = rgb { 1 2 3 } }\n",   // setCountryColor's
  "history/countries/AAA - Aland.txt.bak": "capital = 1\n",          // setCountryCapital's / Delete map's
  "map/strategicregions_bak/1.txt": "strategic_region = { id = 1 }\n",   // fixFractionedRegions' old folder
  ".nova/removed_countries/AAA.json": '{"tag":"AAA"}\n',               // Remove country's old archive…
  ".nova/removed_countries/restored/BBB-2026.json": '{"tag":"BBB"}\n', // …and the one Restore set aside
};
const SHAPE = (rel) => (rel.startsWith(".nova/") ? "removal_archive" : rel.startsWith("map/strategicregions_bak/") ? "region_backup" : "copy");
const DECOYS = {
  "tools/focus-drag-editor/notes.txt.bak": "the modder's own tool folder (the owner's unity mod holds 14 such files)\n",
  "common/ideas/ideas.txt.bak": "a folder no old writer used\n",
  "history/countries/sub/deep.txt.bak": "not directly in history/countries\n",
  "map/strategicregions_bak/README.md": "the modder's own note beside the old region backup\n",
  ".nova/removed_countries/notes.txt": "not an archive\n",
  // ⛔ review of b1 — where, and of what, no old writer ever made a copy
  "map/strategicregions/12-Region.txt.bak": "an editor's backup-on-save below map/'s top level\n",
  "history/states/1-A.txt.bak": "a state file: no old writer copied one\n",
  "map/heightmap.bmp.bak": "a map file no old writer rewrote\n",
  "common/countries/Aland.txt.bak": "a countries file other than colors.txt\n",
  "history/countries/README.md.bak": "not a copy of a history file\n",
};
const LIVE = {
  "descriptor.mod": 'name="Has Copies"\nsupported_version="1.*"\ndependencies={\n\t"No Such Mod Installed"\n}\n',
  "map/buildings.txt": "1;arms_factory;10.00;9.50;10.00;0.00;0\n",
  "common/countries/colors.txt": "AAA = { color = rgb { 9 8 7 } }\n",
};
const MOD = write(path.join(MODS, "has_copies"), Object.assign({}, LIVE, IN_SCOPE, DECOYS));
fs.mkdirSync(path.join(MOD, "map", "old.bak"), { recursive: true });   // a FOLDER with that ending: not a copy
const CLEAN = write(path.join(MODS, "clean"), { "descriptor.mod": 'name="Clean"\nsupported_version="1.*"\n', "map/buildings.txt": "x\n" });
const ITEM = write(path.join(WS, "2900000002"), { "descriptor.mod": 'name="A Workshop Mod"\nsupported_version="1.*"\n', "common/countries/colors.txt.bak": "x\n" });
write(GAME, { "hoi4.exe": "not really an exe", "map/definition.csv.bak": "0;0;0;0;land;false;unknown;0\n" });   // the game's own: never a row

const srv = require("./server.js");
const { createApp } = srv;
const md = require("./map-data.js");
const { maskJsComments } = require("./testlib-strip-comments.js");
const { execFileSync } = require("child_process");
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** #mod-index-fingerprint-blind-dirs — A SECOND LAUNCH of Nova on this test's own app data: nothing in memory, only the disk copy the
 *  first one saved. Answers what Home's first request (GET /api/mod/index, no ?fresh) gets for `mod`, through the real route, in a
 *  process of its own. The environment is this one's: every folder is the sandbox's. */
const RELAUNCH = `
const http = require("http");
const s = require(${JSON.stringify(path.join(__dirname, "server.js"))}).createApp().listen(0, "127.0.0.1", () => {
  // the answer is written first; the process then ends the way this suite's files end, its server closed and no exit mid-close
  const done = (out) => { process.stdout.write("\\n@@relaunch@@" + out + "\\n"); s.close(); setTimeout(() => process.exit(0), 300).unref(); };
  const url = "http://127.0.0.1:" + s.address().port + "/api/mod/index?modPath=" + encodeURIComponent(process.argv[1]);
  http.get(url, { agent: false }, (res) => { let body = ""; res.setEncoding("utf8"); res.on("data", (c) => { body += c; }); res.on("end", () => done(body)); })
    .on("error", (e) => done(JSON.stringify({ error: String(e) })));
});`;
// the answer's own line, wherever the server's request log lands around it
const relaunch = (mod) => {
  const said = execFileSync(process.execPath, ["-e", RELAUNCH, mod], { encoding: "utf8", env: Object.assign({}, process.env), cwd: __dirname, timeout: 120000 });
  const line = said.split(/\r?\n/).find((l) => l.startsWith("@@relaunch@@"));
  return line ? JSON.parse(line.slice("@@relaunch@@".length)) : { error: "the second launch gave no answer: " + said.slice(-300) };
};
const filesOf = (j) => { const r = ((j && j.problems) || []).find((p) => p.rule === "backup_copy_in_mod"); return r ? r.files : []; };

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
/** The one card whose message is `msg`, as the page rendered it (the card opens with <div class="mh-problem …">). */
const cardOf = (html, msg) => {
  const cards = html.split('<div class="mh-problem ').slice(1);
  return cards.find((c) => c.includes(msg.slice(0, 60))) || "";
};
const escHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

let server;
(async () => {
  try {
    const want = Object.keys(IN_SCOPE).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const wantBytes = Object.values(IN_SCOPE).reduce((s, b) => s + Buffer.byteLength(b), 0);

    console.log("\n-- the lister: every shape in scope, no decoy, nothing opened --");
    {
      const before = tree(MOD);
      const got = md.findLeftoverBackupsInMod(MOD);
      rec("⭐⭐ it lists exactly the copies in the folders the old writers used", JSON.stringify(got.map((x) => x.rel)) === JSON.stringify(want), { got: got.map((x) => x.rel), want });
      rec("…each with its size on disk", got.every((x) => IN_SCOPE[x.rel] != null && x.bytes === Buffer.byteLength(IN_SCOPE[x.rel])), got.map((x) => [x.rel, x.bytes]));
      rec("…and its shape", got.every((x) => x.shape === SHAPE(x.rel)), got.map((x) => [x.rel, x.shape]));
      for (const d of [...Object.keys(DECOYS), "map/old.bak"]) rec(`the decoy ${d} is left out`, !got.some((x) => x.rel === d || x.rel.startsWith(d + "/")));
      rec("⭐ it only reads: the mod is byte for byte as it was", JSON.stringify(tree(MOD)) === JSON.stringify(before));
      rec("a mod with none lists none", md.findLeftoverBackupsInMod(CLEAN).length === 0, md.findLeftoverBackupsInMod(CLEAN));
      rec("…and a folder that is not there lists none, without throwing", md.findLeftoverBackupsInMod(path.join(SBX, "never-made")).length === 0);
    }

    // #mod-index-fingerprint-blind-dirs — the row is part of the payload Home's saved scan replays while the fingerprint matches, so every
    // folder the lister reads must be one the fingerprint watches. map/ and .nova/removed_countries were not (review of b1).
    console.log("\n-- ⭐⭐ every folder the lister reads is one the saved scan's fingerprint watches --");
    {
      const PROBE = path.join(SBX, "probe_mod");
      fs.mkdirSync(PROBE, { recursive: true });
      // the folders it reads, recorded off fs itself while it lists: derived from what it does, not typed here
      const seen = new Set();
      const realReaddir = fs.readdirSync;
      fs.readdirSync = function (p, ...rest) { seen.add(path.relative(PROBE, String(p)).split(path.sep).join("/")); return realReaddir.call(fs, p, ...rest); };
      try { md.findLeftoverBackupsInMod(PROBE); } finally { fs.readdirSync = realReaddir; }
      const dirs = [...seen].filter((d) => d && !d.startsWith(".."));
      rec("the lister's reads were seen, one per place an older Nova left a copy", dirs.length >= 5, dirs);
      const blind = [];
      for (const d of dirs) {
        const at = path.join(PROBE, ...d.split("/"));
        fs.mkdirSync(at, { recursive: true });
        const before = srv.modIndexFingerprint(PROBE);
        fs.writeFileSync(path.join(at, "colors.txt.bak"), "x\n");
        if (srv.modIndexFingerprint(PROBE) === before) blind.push(d);
      }
      rec("⭐⭐ a file appearing in any of them moves the fingerprint", blind.length === 0, { blind, dirs });
    }

    server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
    const BASE = "http://127.0.0.1:" + server.address().port;
    const scanOf = async (mod) => (await fetch(BASE + "/api/mod/index?fresh=1&modPath=" + encodeURIComponent(mod))).json();

    console.log("\n-- ⭐⭐⭐ the scan: ONE warning row for all of them, which the counts take in --");
    let row = null;
    {
      const before = tree(MOD);
      const j = await scanOf(MOD);
      const rows = (j.problems || []).filter((p) => p.rule === "backup_copy_in_mod");
      row = rows[0] || null;
      rec("⭐⭐⭐ the scan has exactly one backup_copy_in_mod row", rows.length === 1, { rows: rows.length, error: j.error, rules: (j.problems || []).map((p) => p.rule) });
      rec("…a warning about a file, not an error", !!row && row.severity === "warning" && row.entityType === "file", row);
      rec("⭐⭐ it lists the copies in scope and no decoy", !!row && JSON.stringify(row.files) === JSON.stringify(want), row && row.files);
      rec("…with their count and their total size", !!row && row.count === want.length && row.bytes === wantBytes, row && { count: row.count, bytes: row.bytes, wantBytes });
      rec("…and names the first of them as its file", !!row && row.file === want[0], row && row.file);
      const msg = String((row && row.message) || "");
      rec("⭐ the message says how many and how big", msg.includes(`${want.length} backup copies`) && msg.includes(`${(wantBytes / 1048576).toFixed(1)} MB`), msg);
      rec("…names the first three and how many more", want.slice(0, 3).every((r) => msg.includes(r)) && msg.includes(`and ${want.length - 3} more`), msg);
      rec("…says the game never reads them and that they go up to the Workshop", /never reads/.test(msg) && /uploads the whole mod folder/.test(msg) && /Workshop/.test(msg), msg);
      rec("…and what to do", /Move them out of the mod folder/.test(msg), msg);
      // The 1.0.8 notes review: Remove country's archives are the only record of an older Nova's removal, and Restore reads them in
      // the mod. Moved out by hand, as "Move them out" says of the rest, the country is gone from 🏳 Manage countries.
      rec("⭐ …but to leave Remove country's archives where Restore reads them",
        /Leave Remove country's archives \(\.nova\/removed_countries\) where they are/.test(msg) && /Restore in 🏳 Manage countries reads them there/.test(msg)
        && /next Remove or Restore moves them into Nova's own store/.test(msg), msg);
      const withoutNames = (row && row.files ? row.files : []).reduce((m, r) => m.split(r).join(""), msg);
      rec("…and never spells the ending itself: that comes only with a name from disk", !/\.bak/i.test(withoutNames), withoutNames);
      // #the-counts-missed-the-servers-own-rows — the recount at the end of computeModIndexPayload counts it with no further change
      const P = j.problems || [], k = j.counts || {};
      rec("⭐⭐ the counts count it: every count is the count of the list shown",
        k.problems === P.length && k.errors === P.filter((p) => p.severity === "error").length && k.warnings === P.filter((p) => p.severity === "warning").length,
        { counts: { problems: k.problems, errors: k.errors, warnings: k.warnings }, rows: P.map((p) => p.severity + ":" + p.rule) });
      rec("…so the ring cannot say Healthy above it", (k.warnings || 0) >= 1, k);
      rec("a dependency that names no installed mod stays the first row, above it", P.length >= 2 && P[0].rule === "dependency_not_found" && P[1].rule === "backup_copy_in_mod", P.map((p) => p.rule));
      rec("⭐ the scan only reads: the mod is byte for byte as it was", JSON.stringify(tree(MOD)) === JSON.stringify(before));
    }

    console.log("\n-- where there are none, or the folder is not the mod's to judge --");
    {
      const clean = await scanOf(CLEAN);
      rec("a mod with no copies has no such row", !(clean.problems || []).some((p) => p.rule === "backup_copy_in_mod"), (clean.problems || []).map((p) => p.rule));
      const game = await scanOf(GAME);
      rec("the game's own folder (viewed read only) has none, though it holds a copy", game.isVanilla === true && !(game.problems || []).length, { isVanilla: game.isVanilla, problems: (game.problems || []).length, error: game.error });
      const item = await scanOf(ITEM);
      const wrow = (item.problems || []).find((p) => p.rule === "backup_copy_in_mod");
      rec("⭐ a Steam Workshop download holding one has the row too", !!wrow && wrow.count === 1 && wrow.file === "common/countries/colors.txt.bak", item.problems);
      // ⛔ #a-workshop-download-is-the-users-to-edit — a download the modder picked is theirs to change: move the copies out, or get a clean one
      rec("…saying to move them out of the mod folder, or how to get a clean copy from Steam", !!wrow && /Steam Workshop download/.test(wrow.message)
        && /Move them out of the mod folder/.test(wrow.message) && /unsubscribe and subscribe again/.test(wrow.message) && !/Nova will not change/.test(wrow.message),
        wrow && wrow.message);
      rec("…and not the upload advice, which is for the modder's own mod", !!wrow && !/uploads the whole mod folder/.test(wrow.message), wrow && wrow.message);
      rec("…and its counts take it in", (item.counts || {}).warnings === (item.problems || []).filter((p) => p.severity === "warning").length, item.counts);
    }

    // #mod-index-fingerprint-blind-dirs (review of b1) — the row tells the modder to move the copies out of the mod, and the 1.0.7 notes
    // told them to delete them by hand. Home's first request after a launch is answered from the disk copy the last scan saved, for as
    // long as the fingerprint matches, and map/ and .nova/removed_countries were not in it: the copy moved out was listed again on
    // every launch, until some other file changed.
    console.log("\n-- ⭐⭐⭐ a copy moved out by hand is gone from the next launch's list, not replayed from the saved scan --");
    {
      const HAND = write(path.join(MODS, "moved_by_hand"), { "descriptor.mod": 'name="Moved By Hand"\nsupported_version="1.*"\n',
        "map/buildings.txt.bak": "1;arms_factory;1.00;1.00;1.00;0.00;0\n", ".nova/removed_countries/AAA.json": '{"tag":"AAA"}\n' });
      const ASIDE = path.join(SBX, "the-modders-own-folder");
      fs.mkdirSync(ASIDE, { recursive: true });
      const first = await scanOf(HAND);   // Mod Health's scan, which saves the copy the next launch reads
      rec("Mod Health's scan lists both", same(filesOf(first), [".nova/removed_countries/AAA.json", "map/buildings.txt.bak"]), filesOf(first));
      rec("…and saved the copy a next launch reads first", fs.existsSync(srv.modIndexDiskPath(HAND)));
      fs.renameSync(path.join(HAND, "map", "buildings.txt.bak"), path.join(ASIDE, "buildings.txt.bak"));   // moved out by hand
      const next = relaunch(HAND);
      rec("⭐⭐⭐ the next launch lists only the one still in the mod", same(filesOf(next), [".nova/removed_countries/AAA.json"]), { files: filesOf(next), error: next.error });
      fs.renameSync(path.join(HAND, ".nova", "removed_countries", "AAA.json"), path.join(ASIDE, "AAA.json"));
      const last = relaunch(HAND);
      rec("⭐⭐ …and once that one is out too, the launch after has no such row, and its counts agree", !filesOf(last).length && !last.error
        && (last.counts || {}).problems === (last.problems || []).length, { files: filesOf(last), counts: last.counts, error: last.error });
    }

    console.log("\n-- ⭐⭐ the page: the card says what the row says, explains it, and offers no fix of either tier --");
    {
      const page = openPage(BASE, MOD);
      await page.load();
      const h = page.html();
      const card = row ? cardOf(h, escHtml(row.message)) : "";
      rec("the card is on the page, with the server's message", !!card && card.includes(escHtml(row.message)), h.slice(0, 400));
      rec("⭐⭐ it has no Auto-fix and no AI button", !!card && !/mh-aifixbtn/.test(card) && !/mh-aifix-container/.test(card), card.slice(0, 600));
      // ⛔ …and no button of its own. "📦 Move them out of the mod" (50c5d2ef) took the copies out of the modder's mod folder: new
      // behaviour in a release of bug fixes only, which the owner has not agreed to (test-a-backup-must-not-ship-with-the-mod.js's header),
      // so it was withdrawn before release (review of b1/b2). The row says what to do; doing it stays the modder's.
      rec("⛔ …nor a button of its own: moving them out stays the modder's to do", !!card && !/mh-movecopies/.test(card) && !/class="mh-fixbtn"/.test(card), card.slice(0, 600));
      rec("…and Fix all does not count it", !/class="mh-fixall"/.test(h));
      rec("⭐ its “What does this mean?” explains where they came from and why they matter", !!card && /mh-why/.test(card) && /never reads any of them/.test(card) && /uploads the whole mod folder/.test(card), card.slice(0, 900));
      const MH = maskJsComments(fs.readFileSync(path.join(__dirname, "public", "modhealth.js"), "utf8"));
      const label = MH.slice(MH.indexOf("const RULE_LABEL"), MH.indexOf("const DETERMINISTIC_FIXES"));
      rec("the rule has a friendly label for its chip", /backup_copy_in_mod\s*:\s*"[^"]+"/.test(label));
    }
  } catch (e) {
    console.error(e);
    fails.push("threw: " + e.message);
  } finally {
    if (server) { try { server.closeAllConnections(); } catch (_) { /* older node */ } server.close(); }
    try { fs.rmSync(SBX, { recursive: true, force: true }); } catch (_) { /* scratch only */ }
    if (!fails.length && checks < 30) fails.push(`only ${checks} checks ran`);   // a run that stopped early is not a pass
    for (const f of fails) console.log("   FAILED: " + f);
    console.log("\n" + (fails.length ? "FAILED " + fails.length + "/" + checks : "PASSED " + checks + "/" + checks));
    process.exitCode = fails.length ? 1 : 0;
    setTimeout(() => process.exit(process.exitCode), 300).unref();
  }
})();
