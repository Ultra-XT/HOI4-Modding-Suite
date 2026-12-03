// ⛔ #the-cache-forgot-what-it-uses — THE CACHE KEEPS WHAT IS USED, AND LETS GO ONLY OF WHAT NOTHING HAS READ FOR 14 DAYS.
//
// Nova's cache (cache/ in its app data) is pruned at every launch by pruneIconCache: every entry whose modified time is more than
// 14 days old is deleted, then the oldest first above 3 GB. Nothing moved that time on a hit, so an entry used every day was
// deleted 14 days after it was WRITTEN, and the owner saw Nova "lose its cache after a while". Measured on their machine: 3,478
// files (196 MB) written on four days only, and a session that read 738 of the older entries moved none of their times.
// Every validated hit now notes itself (noteIconCacheHit): its time moves to now, at most once a day, and never when that time is
// one of its files' times — savedInTheTickOf's trace of an answer saved in the clock tick of a write after it.
//
//   1. entries 13 days old: converted pictures asked for the way the pages ask (/api/icon-image by path and by sprite name, the
//      sprite pickers' /api/buildings/icon-file), a saved research catalogue asked for by the research page after a restart, and
//      a picture nothing asks for; then the clock two days on and the launch's prune: the used ones stay, the orphan goes;
//   2. a hit on an entry two hours old leaves its time alone (one metadata write a day at most);
//   3. a saved catalogue whose time is one of its files' times (saved in the tick of a write) keeps that time after a hit;
//   4. derived from server.js with comments masked, never a typed list: every validated hit of an entry read from the cache
//      folder (path.join(ICON_CACHE_DIR, …), or a function that hands one back — getDdsCacheFilePath, modIndexDiskPath) notes
//      itself, with the times its check gave savedInTheTickOf, and no note stands outside a validated hit. One control per hit.
// App data is this file's own (testlib-own-app-data.js), so the prune here can only ever delete this file's own entries. Binds
// nothing fixed: createApp().listen(0).
"use strict";
// FIRST, before any of Nova's modules: safe-write.js decides the app-data folder once, as it loads, and this file prunes the cache
// inside it. It must be this process's own, never the run's and never the modder's.
const ownAppData = require("./testlib-own-app-data.js");
require("./safe-write.js");
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { maskJsComments, maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");

let pass = 0, fail = 0;
const ok = (c, m, x) => {
  if (c) { pass++; console.log("  ok   " + m); }
  else { fail++; console.log("  FAIL " + m + (x !== undefined ? "   -> " + JSON.stringify(x).slice(0, 700) : "")); }
};
const DAY = 24 * 60 * 60 * 1000;
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-cache-keeps-used-"));
const write = (p, body) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body); return p; };
const techs = (id) => `technologies = {\n\t${id} = {\n\t\tresearch_cost = 1.5\n\t\tstart_year = 1936\n\t\tfolder = { name = infantry_folder position = { x = 0 y = 0 } }\n\t}\n}\n`;

// ── the world: a game with one technology, and two mods — one asked about, one Nova writes to ─────────────────────────────────
const GAME = path.join(ROOT, "game"), MODS = path.join(ROOT, "mods");
const USED = path.join(MODS, "used"), WROTE = path.join(MODS, "wrote");
write(path.join(GAME, "hoi4.exe"), "not really an exe");
write(path.join(GAME, "common", "technologies", "base.txt"), techs("base_tech_a"));
for (const [m, n] of [[USED, "Used"], [WROTE, "Wrote"]]) write(path.join(m, "descriptor.mod"), `name="Cache Keeps ${n}"\nsupported_version="1.*"\n`);
const USED_TECH = write(path.join(USED, "common", "technologies", "used.txt"), techs("used_tech_a"));
const WROTE_TECH = write(path.join(WROTE, "common", "technologies", "wrote.txt"), techs("wrote_tech_a"));
// the pictures: asked for by path, by sprite name, by a sprite picker, and one converted two hours ago
const DDS = { byPath: "gfx/interface/goals/asked_by_path.dds", bySprite: "gfx/interface/goals/asked_by_sprite.dds",
  byPicker: "gfx/interface/ideas/asked_by_a_picker.dds", young: "gfx/interface/goals/converted_two_hours_ago.dds" };
const SPRITE = "GFX_cache_keeps_asked_by_sprite";
for (const rel of Object.values(DDS)) write(path.join(USED, ...rel.split("/")), Buffer.from("DDS |" + rel));
write(path.join(USED, "interface", "cache_keeps.gfx"), `spriteTypes = {\n\tspriteType = {\n\t\tname = "${SPRITE}"\n\t\ttexturefile = "${DDS.bySprite}"\n\t}\n}\n`);

process.env.HOI4_ROOT = GAME;
process.env.HOI4_MODS_ROOT = MODS;
process.env.NOVA_HOME_DIR = path.join(ROOT, "home");

// ── the reads, counted by file (a hit is the saved copy's: its source file is not read) ──────────────────────────────────────
const keyOf = (p) => { const r = path.resolve(String(p)); return process.platform === "win32" ? r.toLowerCase() : r; };
const reads = new Map();
const count = (p) => { try { if (typeof p === "string" || Buffer.isBuffer(p)) { const k = keyOf(p); reads.set(k, (reads.get(k) || 0) + 1); } } catch (_) { /* an fd */ } };
const realRead = fs.readFileSync, realReadP = fs.promises.readFile;
fs.readFileSync = function readFileSync(p) { count(p); return realRead.apply(fs, arguments); };
fs.promises.readFile = function readFile(p) { count(p); return realReadP.apply(fs.promises, arguments); };
const readsOf = (f) => reads.get(keyOf(f)) || 0;

const S = require("./server.js");
const { safeModWrite, ICON_CACHE_DIR } = require("./safe-write.js");
// ⛔ The prune below deletes files. It runs only on a cache folder inside this process's own app data, or not at all.
const insideOwnAppData = (p) => keyOf(p).startsWith(keyOf(ownAppData.dir) + path.sep);
if (!insideOwnAppData(ICON_CACHE_DIR) || keyOf(S.ICON_CACHE_DIR) !== keyOf(ICON_CACHE_DIR)) {
  console.log(`  FAIL the cache folder is not this file's own app data, so nothing here may prune it: ${ICON_CACHE_DIR} (own: ${ownAppData.dir})`);
  process.exit(1);
}
fs.mkdirSync(ICON_CACHE_DIR, { recursive: true });

const mtimeOf = (p) => fs.statSync(p).mtimeMs;
const wholeSecondsAgo = (ms) => Math.floor((Date.now() - ms) / 1000);
const OLD = wholeSecondsAgo(13 * DAY);              // 13 days ago, to the whole second (exact through utimes)
const age = (p, secs) => fs.utimesSync(p, secs, secs);
const savedNow = (prefix) => new Set(fs.readdirSync(ICON_CACHE_DIR).filter((n) => n.startsWith(prefix)));
const PNG_1x1 = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const pngFor = (label) => Buffer.concat([PNG_1x1, Buffer.from(label)]);

// ── 4's judge, kept with the source it reads: every validated hit of a cache entry, and what it does ────────────────────────
/** server.js as the judge reads it: `code` with comments masked (a route's name readable), `lits` with literals masked too (a
 *  bracket left is the code's). Both the raw text's length, so an index in one is an index in the others. */
function parsed(raw) { return { raw, code: maskJsComments(raw), lits: maskJsLiterals(raw) }; }
function judgeSource({ code, lits: L }) {
  const problems = [];
  const starts = [0];
  for (let i = L.indexOf("\n"); i !== -1; i = L.indexOf("\n", i + 1)) starts.push(i + 1);
  const lineAt = (pos) => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= pos) lo = mid; else hi = mid - 1; } return lo + 1; };
  const PAIR = { "(": ")", "{": "}", "[": "]" };
  const closeOf = (open) => { const o = L[open], c = PAIR[o]; let d = 0; for (let i = open; i < L.length; i++) { if (L[i] === o) d++; else if (L[i] === c && --d === 0) return i; } return -1; };
  /** The arguments of the call whose "(" is at `open`, split at its own top-level commas, read where only comments are masked. */
  const argsAt = (open) => {
    const close = closeOf(open), args = [];
    let d = 0, from = open + 1;
    for (let i = open + 1; i < close; i++) {
      const ch = L[i];
      if (ch === "(" || ch === "[" || ch === "{") d++;
      else if (ch === ")" || ch === "]" || ch === "}") d--;
      else if (ch === "," && d === 0) { args.push(code.slice(from, i).trim()); from = i + 1; }
    }
    args.push(code.slice(from, close).trim());
    return { close, args };
  };
  const norm = (s) => String(s || "").replace(/\s+/g, "");
  // every declared function and route: a hit is put down to the innermost one around it
  const bodies = [];
  for (const m of L.matchAll(/\bfunction\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/g)) { const b = jsBodyAt(L, m.index); if (b) bodies.push({ name: m[1], open: b[0], close: b[1] }); }
  for (const m of code.matchAll(/\bapp\.(?:get|post|put|patch|delete|use)\(\s*(["'`])([^"'`]*)\1/g)) { const b = jsBodyAt(L, m.index); if (b) bodies.push({ name: "route " + m[2], open: b[0], close: b[1] }); }
  const innermost = (pos) => { let s = null; for (const b of bodies) if (b.open < pos && pos < b.close && (!s || b.open > s.open)) s = b; return s; };
  // where an entry lives: path.join(ICON_CACHE_DIR, …), or a call of a function that hands one back (derived from its return)
  const pathFns = bodies.filter((b) => /\breturn\s+path\s*\.\s*join\(\s*ICON_CACHE_DIR\b/.test(L.slice(b.open, b.close))).map((b) => b.name);
  const SRC = `path\\s*\\.\\s*join\\(\\s*ICON_CACHE_DIR\\b${pathFns.length ? `|(?<![\\w$.])(?:${pathFns.join("|")})\\s*\\(` : ""}`;
  const varsMemo = new Map();
  /** The names a function assigns an entry's path to. */
  const varsIn = (fn) => {
    if (!varsMemo.has(fn)) varsMemo.set(fn, new Set([...L.slice(fn.open, fn.close).matchAll(new RegExp(`(?<![\\w$.])([A-Za-z_$][\\w$]*)\\s*=(?![=>])\\s*(?:${SRC})`, "g"))].map((m) => m[1])));
    return varsMemo.get(fn);
  };
  const isEntryPath = (expr, fn) => (/^[A-Za-z_$][\w$]*$/.test(expr) ? varsIn(fn).has(expr) : new RegExp(`^(?:${SRC})`).test(expr));
  /** What an `if` does when its condition holds: its block, or its one statement. */
  const consequentAt = (condClose) => {
    let i = condClose + 1;
    while (i < L.length && /\s/.test(L[i])) i++;
    if (L[i] === "{") return [i, closeOf(i)];
    let d = 0;
    for (let j = i; j < L.length; j++) {
      const ch = L[j];
      if (ch === "(" || ch === "[" || ch === "{") d++;
      else if (ch === ")" || ch === "]" || ch === "}") { if (--d < 0) return [i, j - 1]; }
      else if (ch === ";" && d === 0) return [i, j];
    }
    return [i, L.length - 1];
  };
  const notesIn = (span) => [...L.slice(span[0], span[1] + 1).matchAll(/(?<![\w$.])noteIconCacheHit\s*\(/g)].map((m) => {
    const at = span[0] + m.index, { close, args } = argsAt(at + m[0].length - 1);
    return { at, end: L[close + 1] === ";" ? close + 2 : close + 1, args };
  });
  const ifs = [...L.matchAll(/(?<![\w$.])if\s*\(/g)].map((m) => { const open = m.index + m[0].length - 1; return { at: m.index, open, close: closeOf(open) }; });
  const READ = /(?<![\w$.])fs\s*\.\s*(?:promises\s*\.\s*readFile|readFileSync)\s*\(/;
  const hits = [];

  // (a) A SAVED ANSWER: JSON.parse of a read of an entry (or of a name a read was kept under), whose check is the first `if` after it
  // that names what it was parsed into. What that `if` does is the hit.
  for (const m of L.matchAll(/(?<![\w$.])JSON\s*\.\s*parse\s*\(/g)) {
    const fn = innermost(m.index);
    if (!fn) continue;
    const open = m.index + m[0].length - 1, close = closeOf(open), inner = L.slice(open + 1, close);
    let P = "";
    const rd = READ.exec(inner);
    if (rd) P = argsAt(open + 1 + rd.index + rd[0].length - 1).args[0];
    else if (/^\s*[A-Za-z_$][\w$]*\s*$/.test(inner)) {   // `const raw = await fs.promises.readFile(p, …); … JSON.parse(raw)`
      let last = null;
      for (const x of L.slice(fn.open, m.index).matchAll(new RegExp(`(?<![\\w$.])${inner.trim()}\\s*=(?![=>])\\s*(?:await\\s+)?fs\\s*\\.\\s*(?:promises\\s*\\.\\s*readFile|readFileSync)\\s*\\(`, "g"))) last = x;
      if (last) P = argsAt(fn.open + last.index + last[0].length - 1).args[0];
    }
    if (!P || !isEntryPath(norm(P), fn)) continue;
    const where = `${fn.name}:${lineAt(m.index)}`;
    const kept = /(?<![\w$.])([A-Za-z_$][\w$]*)\s*=\s*$/.exec(L.slice(Math.max(fn.open, m.index - 160), m.index));
    if (!kept) { problems.push(`${where} — a saved answer read from the cache folder (${P}) whose answer the scan cannot follow to its check`); continue; }
    const named = new RegExp(`(?<![\\w$.])${kept[1]}(?![\\w$])`);
    const check = ifs.find((c) => c.at > close && c.at < fn.close && named.test(L.slice(c.open + 1, c.close)));
    if (!check) { problems.push(`${where} — a saved answer read from the cache folder (${P}) and never checked`); continue; }
    const cond = L.slice(check.open + 1, check.close), tick = /(?<![\w$.])savedInTheTickOf\s*\(/.exec(cond);
    const times = tick ? argsAt(check.open + 1 + tick.index + tick[0].length - 1).args[1] || "" : "";
    hits.push({ fn: fn.name, at: check.at, line: lineAt(check.at), kind: "saved answer", path: P, times, span: consequentAt(check.close), readAt: m.index });
  }
  // (b) A PICTURE SERVED BECAUSE IT IS THERE: an `if` asking only whether an entry exists, and using it when it does. One that also
  // asks of something else (a conversion's result) is the check of a fresh write; one that parses it is (a); one that deletes it is
  // an invalidation.
  for (const c of ifs) {
    const cond = L.slice(c.open + 1, c.close), ex = /(?<![\w$.])fs\s*\.\s*existsSync\s*\(\s*([A-Za-z_$][\w$]*)\s*\)/.exec(cond);
    if (!ex) continue;
    const X = ex[1], fn = innermost(c.at);
    if (!fn || !varsIn(fn).has(X)) continue;
    const xRe = (flags) => new RegExp(`(?<![\\w$.])${X}(?![\\w$])`, flags);
    const rest = cond.replace(new RegExp(`(?<![\\w$.])fs\\s*\\.\\s*existsSync\\s*\\(\\s*${X}\\s*\\)`, "g"), "").replace(xRe("g"), "").replace(/&&|[()\s]/g, "");
    if (rest) continue;
    const span = consequentAt(c.close), body = L.slice(span[0], span[1] + 1);
    if (!xRe("").test(body) || /(?<![\w$.])JSON\s*\.\s*parse\s*\(/.test(body)) continue;
    if (new RegExp(`(?<![\\w$.])fs\\s*\\.\\s*(?:unlinkSync|rmSync)\\s*\\(\\s*${X}(?![\\w$])`).test(body)) continue;
    hits.push({ fn: fn.name, at: c.at, line: lineAt(c.at), kind: "picture", path: X, times: "", span });
  }
  hits.sort((a, b) => a.at - b.at);
  for (const h of hits) {
    const mine = notesIn(h.span).find((n) => norm(n.args[0]) === norm(h.path));
    h.note = mine || null;
    const where = `${h.fn}:${h.line}`;
    if (!mine) problems.push(`${where} — a validated hit of ${h.path} (${h.kind}) that does not note itself (noteIconCacheHit): the launch's prune deletes it fourteen days after it was made, however often it is used`);
    else if (h.times && norm(mine.args[1]) !== norm(h.times)) problems.push(`${where} — a hit checked with savedInTheTickOf(…, ${h.times}) notes itself without those times (${mine.args.join(", ")}): moved to now, an answer saved in the tick of a write loses the trace the next launch reads`);
  }
  // …and each note stands where its hit is decided, not merely somewhere inside the `if`: no later check in its own block can still
  // turn the entry away (a note put in front of `if (restored.length > 0)` keeps an index that an empty restore then rebuilds), and
  // no `return` before it in that block leaves it dead. Its block is the innermost { … } around it, read at its own depth.
  const ownDepth = (at) => {
    let d = 0, open = -1;
    for (let i = at - 1; i >= 0; i--) { const ch = L[i]; if (ch === "}") d++; else if (ch === "{") { if (d === 0) { open = i; break; } d--; } }
    if (open === -1) return null;
    const close = closeOf(open);
    let flat = "";
    d = 0;
    for (let i = open + 1; i < close; i++) { const ch = L[i]; if (ch === "{") { d++; flat += " "; } else if (ch === "}") { d--; flat += " "; } else flat += d === 0 ? ch : " "; }
    return { open, flat };
  };
  for (const h of hits) {
    if (!h.note) continue;
    const blk = ownDepth(h.note.at);
    if (!blk) continue;
    const before = blk.flat.slice(0, h.note.at - blk.open - 1), after = blk.flat.slice(h.note.end - blk.open - 1);
    const where = `${h.fn}:${h.line}`;
    if (/(?<![\w$.])return(?![\w$])/.test(before)) problems.push(`${where} — its note stands after a return in its own block, so it never runs`);
    if (/(?<![\w$.])if\s*\(/.test(after)) problems.push(`${where} — its note stands in front of a later check in its own block: an entry that check still turns away is kept for nothing`);
  }
  // …and no note stands anywhere else: on a miss it keeps an entry about to be rebuilt, before its check one that is about to fail it
  for (const m of L.matchAll(/(?<![\w$.])(?<!function\s+)noteIconCacheHit\s*\(/g)) {
    if (hits.some((h) => h.span[0] < m.index && m.index < h.span[1])) continue;
    const fn = innermost(m.index);
    problems.push(`${fn ? fn.name : "(module scope)"}:${lineAt(m.index)} — noteIconCacheHit outside a validated hit (on a miss, or before the check)`);
  }
  return { problems, hits, pathFns, bodies: bodies.length };
}

let server = null;
(async () => {
  try {
    server = await new Promise((res, rej) => { const s = S.createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
    const base = `http://127.0.0.1:${server.address().port}`;
    const getBytes = async (url) => { const r = await fetch(base + url); return { status: r.status, bytes: Buffer.from(await r.arrayBuffer()) }; };
    const getJson = async (url) => { const r = await fetch(base + url); const t = await r.text(); try { return JSON.parse(t); } catch (_) { return { status: r.status, text: t.slice(0, 300) }; } };
    // the research page's own request (research.js: /api/technologies/catalog?modPath=…)
    const catalogUrl = (m) => `/api/technologies/catalog?modPath=${encodeURIComponent(m)}`;
    const techIds = (b) => (b.technologies || []).map((t) => t.id).sort();
    // what the pages ask for a picture: by its path, by its sprite, and a sprite picker's (app.js: /api/buildings/icon-file?path=…)
    const byPathUrl = (rel) => `/api/icon-image?key=${encodeURIComponent(rel)}&modPath=${encodeURIComponent(USED)}`;
    const bySpriteUrl = `/api/icon-image?key=${encodeURIComponent(SPRITE)}&modPath=${encodeURIComponent(USED)}`;
    const ddsAbs = (rel) => path.join(USED, ...rel.split("/"));
    const byPickerUrl = `/api/buildings/icon-file?path=${encodeURIComponent(ddsAbs(DDS.byPicker))}`;

    console.log("\n1. ⭐⭐⭐ entries 13 days old: the ones Nova uses stay through the launch's prune, the one nothing uses goes");
    // the research catalogue, saved by the research page's first question, then put back 13 days
    const hadTech = savedNow("techcatalog_");
    const n0 = readsOf(USED_TECH);
    const first = await getJson(catalogUrl(USED));
    const madeTech = [...savedNow("techcatalog_")].filter((n) => !hadTech.has(n));
    ok(techIds(first).includes("used_tech_a") && madeTech.length === 1 && readsOf(USED_TECH) > n0,
      "(the fixture: the research page's question reads the mod's technology file and saves the catalogue)", { techs: techIds(first), madeTech, reads: readsOf(USED_TECH) - n0 });
    const ENTRY = path.join(ICON_CACHE_DIR, madeTech[0] || "missing.json");
    // the pictures, converted 13 days ago, where the server's own getDdsCacheFilePath keeps them; the sprite's path is the server's answer
    const probe = await getJson(bySpriteUrl + "&probe=1");
    ok(probe && keyOf(probe.path || "") === keyOf(ddsAbs(DDS.bySprite)), "(the fixture: the sprite resolves to its .dds, which has no picture beside it)", probe);
    const PNG = {
      byPath: S.getDdsCacheFilePath(ddsAbs(DDS.byPath)),
      bySprite: S.getDdsCacheFilePath(probe && probe.path ? probe.path : ddsAbs(DDS.bySprite)),
      byPicker: S.getDdsCacheFilePath(path.resolve(ddsAbs(DDS.byPicker))),
    };
    const ORPHAN = path.join(ICON_CACHE_DIR, crypto.createHash("sha1").update("a picture nothing asks for").digest("hex") + ".png");
    for (const [k, p] of Object.entries(PNG)) write(p, pngFor(k));
    write(ORPHAN, pngFor("orphan"));
    const old = [ENTRY, ...Object.values(PNG), ORPHAN];
    for (const p of old) age(p, OLD);
    ok(old.every((p) => fs.existsSync(p) && mtimeOf(p) === OLD * 1000) && new Set(old.map(keyOf)).size === old.length,
      "(the fixture: five entries in the cache folder, each last written 13 days ago)", old.map((p) => [path.basename(p), fs.existsSync(p) && mtimeOf(p)]));

    // …each used, through the code that serves it
    const t0 = Date.now();
    const r1 = await getBytes(byPathUrl(DDS.byPath));
    ok(r1.status === 200 && r1.bytes.equals(pngFor("byPath")), "(the picture asked for by its path is served from the cache)", { status: r1.status, bytes: r1.bytes.length });
    const r2 = await getBytes(bySpriteUrl);
    ok(r2.status === 200 && r2.bytes.equals(pngFor("bySprite")), "(the picture asked for by its sprite is served from the cache)", { status: r2.status, bytes: r2.bytes.length });
    const r3 = await getBytes(byPickerUrl);
    ok(r3.status === 200 && r3.bytes.equals(pngFor("byPicker")), "(the picture a sprite picker asks for is served from the cache)", { status: r3.status, bytes: r3.bytes.length });
    // …and the catalogue at a restart: nothing in memory, so the saved copy answers (its source file is not read)
    S.resetGameFolderCaches();
    const n1 = readsOf(USED_TECH), e1 = readsOf(ENTRY);
    const again = await getJson(catalogUrl(USED));
    ok(techIds(again).includes("used_tech_a") && readsOf(USED_TECH) === n1 && readsOf(ENTRY) === e1 + 1,
      "(after a restart the research page's question is the saved catalogue's: read once, the technology file not at all)", { techs: techIds(again), fileReads: readsOf(USED_TECH) - n1, entryReads: readsOf(ENTRY) - e1 });
    const used = [ENTRY, ...Object.values(PNG)];
    ok(used.every((p) => mtimeOf(p) >= t0 - 1000 && mtimeOf(p) <= Date.now() + 1000) && mtimeOf(ORPHAN) === OLD * 1000,
      "⭐⭐ each hit moved its entry's time to now, and the picture nothing asked for kept its 13 days", Object.fromEntries(old.map((p) => [path.basename(p), new Date(mtimeOf(p)).toISOString()])));
    // …then two days on, and the launch's prune (startServer calls it before anything is read)
    const realNow = Date.now;
    Date.now = () => realNow() + 2 * DAY;
    try { S.pruneIconCache(); } finally { Date.now = realNow; }
    ok(!fs.existsSync(ORPHAN), "(control: two days on, the picture nothing asked for is 15 days old, and the prune deletes it)");
    ok(used.every((p) => fs.existsSync(p)),
      "⭐⭐⭐ …and the three pictures and the research catalogue Nova used, all made 13 days ago, are kept", used.map((p) => [path.basename(p), fs.existsSync(p)]));

    console.log("\n2. ⭐⭐ a hit on an entry two hours old leaves its time alone: one metadata write a day at most");
    const YOUNG_AT = wholeSecondsAgo(2 * 3600 * 1000);
    const YOUNG = S.getDdsCacheFilePath(ddsAbs(DDS.young));
    write(YOUNG, pngFor("young"));
    age(YOUNG, YOUNG_AT);
    const r4 = await getBytes(byPathUrl(DDS.young));
    ok(r4.status === 200 && r4.bytes.equals(pngFor("young")), "(the picture converted two hours ago is served from the cache)", { status: r4.status, bytes: r4.bytes.length });
    ok(mtimeOf(YOUNG) === YOUNG_AT * 1000, "⭐⭐ …and its time is left as it was", { was: YOUNG_AT * 1000, now: mtimeOf(YOUNG) });
    // …and the line between the two, on the helper itself
    const SCRATCH = path.join(ROOT, "scratch");
    const nearly = write(path.join(SCRATCH, "nearly-a-day.png"), "x"), over = write(path.join(SCRATCH, "over-a-day.png"), "x");
    age(nearly, wholeSecondsAgo(23 * 3600 * 1000)); age(over, wholeSecondsAgo(25 * 3600 * 1000));
    const nearlyAt = mtimeOf(nearly), t1 = Date.now();
    S.noteIconCacheHit(nearly); S.noteIconCacheHit(over);
    ok(mtimeOf(nearly) === nearlyAt && mtimeOf(over) >= t1 - 1000, "⭐ (the helper: an entry 23 hours old is left alone, one 25 hours old is moved to now)", { nearly: [nearlyAt, mtimeOf(nearly)], over: mtimeOf(over) });
    // …and an EMPTY entry (a write killed half way) is never kept alive: a hit leaves its time alone, so the prune still takes it
    const empty = write(path.join(SCRATCH, "half-written.png"), "");
    age(empty, wholeSecondsAgo(25 * 3600 * 1000));
    const emptyAt = mtimeOf(empty);
    S.noteIconCacheHit(empty);
    ok(mtimeOf(empty) === emptyAt, "⭐ (…an empty entry 25 hours old keeps its time: a hit never keeps a half-written file alive)", { was: emptyAt, now: mtimeOf(empty) });
    let threw = null;
    try { S.noteIconCacheHit(path.join(SCRATCH, "never-there.png"), [1]); S.noteIconCacheHit(""); } catch (e) { threw = String(e && e.message || e); }
    ok(threw === null, "(…and a note about an entry that is not there costs nothing: best-effort, it never throws)", threw);

    console.log("\n3. ⭐⭐⭐ a saved catalogue whose time is one of its files' times keeps that time after a hit (savedInTheTickOf's trace)");
    // Nova writes the mod's technology file in this process (so the answer saved after it is taken back under its writes), and the
    // file's time and the saved copy's are set to one whole second, as one clock tick leaves them
    safeModWrite(WROTE_TECH, techs("wrote_tech_b"), "test-the-cache-keeps-what-is-used");
    age(WROTE_TECH, OLD);
    const hadWrote = savedNow("techcatalog_");
    const w1 = await getJson(catalogUrl(WROTE));
    const madeWrote = [...savedNow("techcatalog_")].filter((n) => !hadWrote.has(n));
    ok(techIds(w1).includes("wrote_tech_b") && madeWrote.length === 1, "(the fixture: the catalogue of the file Nova wrote is saved)", { techs: techIds(w1), madeWrote });
    const TICKED = path.join(ICON_CACHE_DIR, madeWrote[0] || "missing.json");
    if (fs.existsSync(TICKED)) age(TICKED, OLD);
    S.resetGameFolderCaches();
    const n2 = readsOf(WROTE_TECH), e2 = readsOf(TICKED);
    const w2 = await getJson(catalogUrl(WROTE));
    ok(techIds(w2).includes("wrote_tech_b") && readsOf(WROTE_TECH) === n2 && readsOf(TICKED) === e2 + 1,
      "(the second question is a hit: the saved copy, taken back under Nova's writes, and the technology file not read)", { techs: techIds(w2), fileReads: readsOf(WROTE_TECH) - n2, entryReads: readsOf(TICKED) - e2 });
    ok(fs.existsSync(TICKED) && mtimeOf(TICKED) === OLD * 1000 && mtimeOf(WROTE_TECH) === OLD * 1000,
      "⭐⭐⭐ …and the saved copy keeps its time, one of its files' times, though it is 13 days old: the trace the next launch reads stands", { entry: fs.existsSync(TICKED) && mtimeOf(TICKED), file: mtimeOf(WROTE_TECH), was: OLD * 1000 });
    // …and on the helper itself: the same entry, its times the files', is left; with times that are not its own it is moved
    const twin = write(path.join(SCRATCH, "saved-in-the-tick.json"), "{}");
    age(twin, OLD);
    S.noteIconCacheHit(twin, [OLD * 1000 - 7, OLD * 1000]);
    const kept = mtimeOf(twin), t2 = Date.now();
    S.noteIconCacheHit(twin, [OLD * 1000 - 7, OLD * 1000 + 1]);
    ok(kept === OLD * 1000 && mtimeOf(twin) >= t2 - 1000, "⭐ (the helper: an entry whose time is among its files' times is left, and the same entry is moved once it is not)", { kept, after: mtimeOf(twin) });
  } catch (e) {
    fail++;
    console.log("  FAIL (threw) " + (e && e.stack || e));
  } finally {
    fs.readFileSync = realRead; fs.promises.readFile = realReadP;
    if (server) await new Promise((r) => server.close(r));
  }

  console.log("\n4. ⭐⭐⭐ derived from server.js, comments masked: every validated hit of an entry read from the cache folder notes itself");
  try {
    const RAW = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
    const P0 = parsed(RAW), J = judgeSource(P0);
    const by = (k) => J.hits.filter((h) => h.kind === k).length;
    ok(J.bodies > 900, `(the scan reads every function and route: ${J.bodies})`);
    ok(J.pathFns.includes("getDdsCacheFilePath") && J.pathFns.includes("modIndexDiskPath"), `(where an entry lives, derived from what each function hands back: path.join(ICON_CACHE_DIR, …), ${J.pathFns.join(", ")})`, J.pathFns);
    ok(by("picture") > 0 && by("saved answer") > 0 && J.hits.some((h) => h.times),
      `(the validated hits, derived: ${J.hits.length} — ${by("picture")} pictures served because they are there, ${by("saved answer")} saved answers taken back after their checks, ${J.hits.filter((h) => h.times).length} of them checked with savedInTheTickOf)`, J.hits.map((h) => `${h.fn}:${h.line}`));
    for (const h of J.hits) console.log(`       hit   ${h.fn}:${h.line}  ${h.kind}  ${h.path}${h.times ? `  (times ${h.times})` : ""}`);
    const drove = ["route /api/icon-image", "tryConvertDdsToPngPathAsync", "collectAllTechnologies"];
    ok(drove.every((f) => J.hits.some((h) => h.fn === f)), `(the scan is not blind: the hits 1–3 drove are among them — ${drove.join(", ")})`, J.hits.map((h) => h.fn));
    ok(J.problems.length === 0, `⭐⭐⭐ each of the ${J.hits.length} validated hits notes itself (in ${new Set(J.hits.map((h) => h.fn)).size} functions and routes), with the times its check asked savedInTheTickOf of, and no note stands outside a validated hit`, J.problems);

    // controls: the same judge, on a copy with one thing changed, says so — exactly one problem more than the source as it is
    const added = (copy) => judgeSource(copy).problems.filter((x) => !J.problems.includes(x));
    // ⭐ one per hit, derived: its note blanked in a copy (same length, so every other index and line stands) is named, and only it
    for (const h of J.hits) {
      if (!h.note) { ok(false, `control: ${h.fn}:${h.line} has no note to take out`); continue; }
      const blank = (s) => s.slice(0, h.note.at) + " ".repeat(h.note.end - h.note.at) + s.slice(h.note.end);
      const p = added({ code: blank(P0.code), lits: blank(P0.lits) });
      ok(p.length === 1 && p[0].startsWith(`${h.fn}:${h.line} `) && /does not note itself/.test(p[0]), `⭐ control: the note of ${h.fn}:${h.line} taken out of a copy is named`, p);
    }
    // …a call DELETED from a copy of the source, which is then read afresh
    const cut = J.hits.find((h) => h.note);
    if (cut) {
      const p = added(parsed(RAW.slice(0, cut.note.at) + RAW.slice(cut.note.end).replace(/^ /, "")));
      ok(p.length === 1 && p[0].startsWith(`${cut.fn}:${cut.line} `), `⭐⭐ control: noteIconCacheHit deleted from ${cut.fn} in a copy of server.js is named`, p);
    }
    // …a note made before the check (a saved answer's, put in front of its read): outside a validated hit
    const early = J.hits.find((h) => h.kind === "saved answer" && h.note);
    if (early) {
      const lineStart = RAW.lastIndexOf("\n", early.readAt) + 1, indent = /^[ \t]*/.exec(RAW.slice(lineStart))[0].length;
      const p = added(parsed(RAW.slice(0, lineStart + indent) + `noteIconCacheHit(${early.path}); ` + RAW.slice(lineStart + indent)));
      ok(p.length === 1 && p[0].startsWith(`${early.fn}:`) && /outside a validated hit/.test(p[0]), `⭐ control: a note made before ${early.fn}'s check is named`, p);
    }
    // …and a hit checked with savedInTheTickOf that notes itself without those times
    const timed = J.hits.find((h) => h.times && h.note);
    if (timed) {
      const p = added(parsed(RAW.slice(0, timed.note.at) + `noteIconCacheHit(${timed.path});` + RAW.slice(timed.note.end)));
      ok(p.length === 1 && p[0].startsWith(`${timed.fn}:${timed.line} `) && /without those times/.test(p[0]), `⭐ control: ${timed.fn}'s note without ${timed.times} is named`, p);
    }
    // …a later check put behind a note, in its own block: the note is then in front of a check that can still turn the entry away
    const ahead = J.hits.find((h) => h.note);
    if (ahead) {
      const p = added(parsed(RAW.slice(0, ahead.note.end) + " if (Date.now() < 0) { }" + RAW.slice(ahead.note.end)));
      ok(p.length === 1 && p[0].startsWith(`${ahead.fn}:${ahead.line} `) && /in front of a later check/.test(p[0]), `⭐ control: a check put behind ${ahead.fn}'s note, in its block, is named`, p);
    }
    // …and a return put in front of a note, in its own block: the note never runs
    const dead = J.hits.filter((h) => h.note).slice(-1)[0];
    if (dead) {
      const p = added(parsed(RAW.slice(0, dead.note.at) + "return; " + RAW.slice(dead.note.at)));
      ok(p.length === 1 && p[0].startsWith(`${dead.fn}:${dead.line} `) && /after a return/.test(p[0]), `⭐ control: a return put in front of ${dead.fn}'s note is named`, p);
    }
  } catch (e) {
    fail++;
    console.log("  FAIL (threw) " + (e && e.stack || e));
  }
  try { fs.rmSync(ROOT, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp */ }
  console.log(`\n${fail ? "FAILED" : "PASSED"} ${pass}/${pass + fail}`);
  process.exit(fail ? 1 : 0);
})();
