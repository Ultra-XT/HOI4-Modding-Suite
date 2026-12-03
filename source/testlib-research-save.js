// #a-research-save-that-changed-nothing-writes-nothing — THE RESEARCH PAGE, DRIVEN THE WAY A MODDER DRIVES IT, AND WHAT ITS
// SAVE LEFT ON DISK.
//
// Shared by test-a-research-save-that-changed-nothing-writes-nothing.js (a made-up mod, always runs) and its -corpus twin
// (copies of the base game and of Millennium Dawn). Both open public/research.html in headless Chromium against the test's own
// server, pick a technology through the search box, type into the boxes if asked, press Save, and keep the request the page
// sent. So every request is the page's own, never one a test built (CLAUDE.md: send what the client sends).
"use strict";
const fs = require("fs");
const path = require("path");

/** Every file under `dir`, as posix relative path → absolute path. */
function walk(dir, base = dir, out = {}) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) walk(abs, base, out);
    else if (e.isFile()) out[path.relative(base, abs).split(path.sep).join("/")] = abs;
  }
  return out;
}

/** Every file under `dir`, as relative path → its bytes. */
function snapshot(dir) {
  const out = {};
  for (const [rel, abs] of Object.entries(walk(dir))) out[rel] = fs.readFileSync(abs);
  return out;
}

function diffSnap(a, b) {
  const changed = [], added = [], removed = [];
  for (const k of Object.keys(b)) { if (!(k in a)) added.push(k); else if (!a[k].equals(b[k])) changed.push(k); }
  for (const k of Object.keys(a)) if (!(k in b)) removed.push(k);
  return { changed, added, removed };
}

/** Put `dir` back as `snap` says: files the save added are removed, files it changed are rewritten. Inside a sandbox only. */
function restore(dir, snap, sandbox) {
  const inside = path.resolve(dir).toLowerCase().startsWith(path.resolve(sandbox).toLowerCase() + path.sep);
  if (!inside) throw new Error(`refusing to restore ${dir}: not inside ${sandbox}`);
  const now = walk(dir);
  for (const [rel, abs] of Object.entries(now)) if (!(rel in snap)) fs.unlinkSync(abs);
  for (const [rel, buf] of Object.entries(snap)) {
    const abs = path.join(dir, ...rel.split("/"));
    let cur = null;
    try { cur = fs.readFileSync(abs); } catch (_) { cur = null; }
    if (cur && cur.equals(buf)) continue;
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, buf);
  }
}

/** Same length as `text`, with every `#` note and every quoted string blanked, so a brace or a key inside one is never seen. */
function maskPdx(text) {
  const t = String(text);
  let out = "";
  let inStr = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (inStr) { out += c === "\n" ? "\n" : " "; if (c === "\"") inStr = false; continue; }
    if (c === "\"") { inStr = true; out += " "; continue; }
    if (c === "#") { while (i < t.length && t[i] !== "\n") { out += " "; i++; } if (i < t.length) out += "\n"; continue; }
    out += c;
  }
  return out;
}

/** [start, end) of `<id> = { … }` at depth `depth` (1 = directly inside `technologies = {` / `equipments = {`), or null. */
function blockRange(text, id, depth = 1) {
  const m = maskPdx(text);
  const esc = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(^|[\\s{])${esc}\\s*=\\s*\\{`, "g");
  let hit;
  while ((hit = re.exec(m)) !== null) {
    const start = hit.index + hit[1].length;
    let d = 0;
    for (let i = 0; i < start; i++) { if (m[i] === "{") d++; else if (m[i] === "}") d--; }
    if (d !== depth) continue;
    const open = m.indexOf("{", start);
    let dd = 0;
    for (let i = open; i < m.length; i++) {
      if (m[i] === "{") dd++;
      else if (m[i] === "}") { dd--; if (dd === 0) return { start, end: i + 1 }; }
    }
    return null;
  }
  return null;
}

/**
 * The ids a block's `enable_equipments = { … }` names, in order, comments out — every such block, and only the bare ids at its
 * own level: the base game's rocket_engines opens its list with `limit = { NOT = { has_dlc = … } }`, which is not an id.
 */
function enabledIn(block) {
  const m = maskPdx(block);
  const out = [];
  const re = /(^|\s)enable_equipments\s*=\s*\{/g;
  let hit;
  while ((hit = re.exec(m)) !== null) {
    const open = m.indexOf("{", hit.index + hit[1].length);
    let d = 0, close = -1;
    for (let i = open; i < m.length; i++) { if (m[i] === "{") d++; else if (m[i] === "}") { d--; if (d === 0) { close = i; break; } } }
    if (close === -1) break;
    const toks = m.slice(open + 1, close).match(/[{}=]|[^\s{}=]+/g) || [];
    let depth = 0;
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      if (t === "{") { depth++; continue; }
      if (t === "}") { depth--; continue; }
      if (depth !== 0 || t === "=") continue;
      if (toks[i + 1] === "=") { i += toks[i + 2] === "{" ? 1 : 2; continue; } // a key: `limit = { … }` or `key = value`
      out.push(t);
    }
    re.lastIndex = close + 1;
  }
  return out;
}

/** The lines that differ between two texts, as a multiset each way (line endings ignored). */
function lineDelta(a, b) {
  const A = String(a).split(/\r?\n/), B = String(b).split(/\r?\n/);
  const left = new Map();
  for (const l of A) left.set(l, (left.get(l) || 0) + 1);
  const plus = [];
  for (const l of B) { const c = left.get(l) || 0; if (c > 0) left.set(l, c - 1); else plus.push(l); }
  const minus = [];
  for (const [l, c] of left) for (let i = 0; i < c; i++) minus.push(l);
  return { minus, plus };
}

/** The tokens of a Paradox text: barewords, quoted strings (kept whole), braces and operators; comments and whitespace go. */
function tokensOf(text) {
  const t = String(text), toks = [];
  let i = 0;
  while (i < t.length) {
    const c = t[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === "#") { while (i < t.length && t[i] !== "\n") i++; continue; }
    if (c === "\"") { const q = t.indexOf("\"", i + 1); const e = q === -1 ? t.length : q + 1; toks.push(t.slice(i, e)); i = e; continue; }
    if (c === "{" || c === "}") { toks.push(c); i++; continue; }
    if (/[=<>!?]/.test(c)) { let op = c; i++; while (i < t.length && /[=<>]/.test(t[i])) op += t[i++]; toks.push(op); continue; }
    let w = "";
    while (i < t.length && !/[\s#"{}=<>!?]/.test(t[i])) w += t[i++];
    toks.push(w);
  }
  return toks;
}

/**
 * The top-level statements of a `<id> = { … }` block, each as its code: `key op value`, the value a token, a quoted string or a
 * `{ … }` block, written as its tokens with one space between them and each number one way (`0.10` says what `0.1` says). So
 * two blocks that say the same in another layout — blank lines, indents, a one-line block spread out, notes — give the same codes.
 */
function statementsOf(block) {
  const toks = tokensOf(block);
  const open = toks.indexOf("{");
  if (open === -1) return [];
  let d = 0, close = toks.length;
  for (let k = open; k < toks.length; k++) { if (toks[k] === "{") d++; else if (toks[k] === "}") { d--; if (d === 0) { close = k; break; } } }
  const inner = toks.slice(open + 1, close);
  const num = (w) => (/^[-+]?(\d+\.?\d*|\.\d+)$/.test(w) ? String(Number(w)) : w);
  const out = [];
  let k = 0;
  while (k < inner.length) {
    const s = k;
    if (inner[k] === "{" || inner[k] === "}") { k++; continue; } // a brace with no key is no statement
    k++;
    if (k < inner.length && /^[=<>!?]/.test(inner[k])) {
      k++;
      if (inner[k] === "{") {
        let dd = 0;
        for (; k < inner.length; k++) { if (inner[k] === "{") dd++; else if (inner[k] === "}") { dd--; if (dd === 0) { k++; break; } } }
      } else k++;
    }
    // …and a key's capitals aside: the base game spells one both ways (5 `XOR = {` and 2 `xor={` in its technologies), and
    // the writer always writes `xor`
    const words = inner.slice(s, k).map(num);
    words[0] = words[0].toLowerCase();
    out.push(words.join(" "));
  }
  return out;
}

/**
 * What a block SAYS, its layout aside: the codes of its statements as a set (a statement given twice word for word says it
 * once), and its paths by where each leads and its coefficient — a rewrite also puts a path's keys in another order.
 */
function saysOf(block) {
  const plain = new Set(), paths = new Set();
  for (const s of statementsOf(block)) {
    const lead = /^path = \{.* leads_to_tech = (\S+)/.exec(s);
    if (!lead) { plain.add(s); continue; }
    // a path that gives no coefficient costs 1, which the writer then spells out (Rise of Nations' tank_armor_8b)
    const k = / research_cost_coeff = (\S+)/.exec(s);
    paths.add(`path to ${lead[1]}, research_cost_coeff ${k ? k[1] : "1"}`);
  }
  return { plain, paths };
}

/**
 * Open the Research page on `modDir`, pick `techId`, apply `edits` ([{ id, value }] — typed into the box, then `change`),
 * press Save, and return what happened. `country` is put where the page keeps the country it views. Nothing leaves this
 * test's own server: every other request is refused, and the update check is answered here.
 */
async function saveOnce(browser, baseUrl, modDir, techId, { edits = [], country = "", inspect = null, noSave = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  try {
    await ctx.addInitScript(([m, c]) => {
      try {
        if (c) localStorage.setItem("activeCountryTag", c);
        localStorage.setItem("activeModPath", m);
        sessionStorage.setItem("novaBackupWarnShown", "1");
        sessionStorage.setItem("novaMapDevWarnShown", "1");
      } catch (_) { /* storage off: the page still opens */ }
    }, [modDir, country]);
    await ctx.route("**/*", (route) => {
      const u = route.request().url();
      if (!u.startsWith(baseUrl + "/")) return route.abort();
      if (u.includes("/api/update-check")) return route.fulfill({ status: 200, contentType: "application/json", body: "{\"ok\":false}" });
      return route.continue();
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("dialog", (d) => { errors.push("dialog: " + d.message()); d.accept().catch(() => {}); });
    let request = null;
    page.on("request", (r) => {
      if (r.url().includes("/api/technologies/save-batch")) { try { request = r.postDataJSON(); } catch (_) { request = null; } }
    });
    await page.goto(baseUrl + "/research.html", { waitUntil: "domcontentloaded" });
    await page.waitForFunction((id) => Array.isArray(window.allTechs) && window.allTechs.some((t) => t && t.id === id),
      techId, { timeout: 600000 });
    await page.fill("#techSearchInput", techId);
    await page.waitForSelector(`.tech-search-row[data-id="${techId}"]`, { timeout: 60000 });
    await page.click(`.tech-search-row[data-id="${techId}"]`);
    await page.waitForFunction((id) => window.selectedTechId === id
      && (document.getElementById("techId") || {}).value === id, techId, { timeout: 60000 });
    const shown = await page.evaluate(() => {
      const v = (id) => { const e = document.getElementById(id); return e ? (e.type === "checkbox" ? e.checked : e.value) : undefined; };
      const sel = document.getElementById("techFolderSelect");
      return {
        techName: v("techName"), techX: v("techX"), techY: v("techY"), folder: v("techFolderSelect"),
        folderOptions: sel ? [...sel.options].map((o) => ({ value: o.value, text: o.textContent })) : [],
        enableEquipment: v("enableEquipment"), equipId: v("equipId"), equipArchetype: v("equipArchetype"),
        equipCost: v("equipCost"), equipSoftAttack: v("equipSoftAttack"), equipReliability: v("equipReliability"),
      };
    });
    for (const e of edits) {
      await page.click(`#${e.id}`, { clickCount: 3 });
      await page.fill(`#${e.id}`, e.value);
      await page.dispatchEvent(`#${e.id}`, "change");
    }
    const extra = inspect ? await page.evaluate(inspect) : undefined;
    if (noSave) return { status: 0, body: null, request: null, shown, errors, extra };
    const answered = page.waitForResponse((r) => r.url().includes("/api/technologies/save-batch"), { timeout: 600000 });
    await page.click("#saveAllBtn");
    const res = await answered;
    let body = null;
    try { body = await res.json(); } catch (_) { body = null; }
    // the page reloads its catalogue after a save; let that finish so nothing is still in flight when the next case starts
    await page.waitForFunction(() => {
      const b = document.getElementById("saveAllBtn");
      return !b || !b.disabled;
    }, null, { timeout: 600000 }).catch(() => {});
    return { status: res.status(), body, request, shown, errors, extra };
  } finally {
    await ctx.close().catch(() => {});
  }
}

/**
 * The checks both tests make, reported through the test's own `rec(label, ok, detail)`. `out` is { before, after, d, r }:
 * the mod's bytes before and after the save, their diff, and what saveOnce returned.
 */
function makeChecks(rec) {
  // The files a save may rewrite without this fix group having a say: the technology files of the techs in the batch (the
  // LATER tech-block rebuild, #research-save-rebuilds-tech-blocks) and the page's icon sidecar. Everything else must come
  // back byte-identical.
  const later = (request) => {
    const techFiles = new Set(((request && request.technologies) || []).map((t) => `common/technologies/${t.fileName}`));
    return (rel) => techFiles.has(rel) || rel === "editor_tech_icons.json";
  };
  const show = (out, rel) => {
    const b = out.before[rel], a = out.after[rel];
    if (b && a) return `${rel}: ${JSON.stringify(lineDelta(b.toString("utf8"), a.toString("utf8"))).slice(0, 500)}`;
    return a ? `${rel}: ADDED ${a.toString("utf8").slice(0, 400)}` : `${rel}: REMOVED`;
  };
  const onlyLater = (name, out) => {
    const isLater = later(out.r.request);
    const other = [...out.d.changed, ...out.d.added, ...out.d.removed].filter((rel) => !isLater(rel));
    rec(`${name}: every equipment and localisation file is byte-identical, and nothing else was written`, other.length === 0,
      other.map((rel) => show(out, rel)));
    for (const rel of [...out.d.changed, ...out.d.added].filter(isLater)) {
      console.log(`       LATER — ${rel} ${out.d.added.includes(rel) ? "was created" : "was rewritten"}`);
    }
  };
  // A tech file the save rewrote: outside the batch's blocks byte-identical; inside, what the page sends for the block.
  const holdTechFile = (label, out, fileName, want) => {
    const rel = `common/technologies/${fileName}`;
    if (!out.before[rel] || !out.after[rel]) { rec(`${label}: ${rel} is still there`, false); return; }
    const b = out.before[rel].toString("utf8"), a = out.after[rel].toString("utf8");
    const savedIds = ((out.r.request && out.r.request.technologies) || []).filter((t) => t.fileName === fileName).map((t) => t.id);
    const outside = (t) => {
      const ranges = savedIds.map((id) => blockRange(t, id)).filter(Boolean).sort((x, y) => x.start - y.start);
      const parts = [];
      let at = 0;
      for (const r of ranges) { parts.push(t.slice(at, r.start)); at = r.end; }
      parts.push(t.slice(at));
      return parts;
    };
    const ob = outside(b), oa = outside(a);
    const firstDiff = ob.findIndex((p, i) => p !== oa[i]);
    rec(`${label}: ${fileName} outside the saved techs' blocks is byte-identical`, ob.length === oa.length && firstDiff === -1,
      firstDiff === -1 ? { parts: [ob.length, oa.length] } : lineDelta(ob[firstDiff] || "", oa[firstDiff] || ""));
    const hasFolder = (t) => /(^|\s)folder\s*=\s*\{/.test(maskPdx(t));
    for (const [id, w] of Object.entries(want)) {
      const rb = blockRange(b, id), ra = blockRange(a, id);
      if (!rb || !ra) { rec(`${label}: ${id} is still in ${fileName}`, false, { before: !!rb, after: !!ra }); continue; }
      const blockB = b.slice(rb.start, rb.end), blockA = a.slice(ra.start, ra.end);
      rec(`${label}: ${id} still unlocks ${JSON.stringify(enabledIn(blockB))}`,
        JSON.stringify(enabledIn(blockA)) === JSON.stringify(enabledIn(blockB)), { after: enabledIn(blockA) });
      rec(`${label}: ${id} ${hasFolder(blockB) ? "keeps its folder" : "is still in no folder"}`, hasFolder(blockA) === hasFolder(blockB),
        blockA.slice(0, 600));
      if (w.position) rec(`${label}: ${id} still says ${w.position}`, maskPdx(blockA).includes(w.position), blockA.slice(0, 600));
      if (blockA !== blockB) {
        const d = lineDelta(blockB, blockA);
        console.log(`       LATER #research-save-rebuilds-tech-blocks — ${id}'s block was rewritten: -${JSON.stringify(d.minus).slice(0, 300)} +${JSON.stringify(d.plus).slice(0, 300)}`);
      }
    }
    // The rewrite is LATER, but only its LAYOUT may change: blank lines go, nested lines are re-indented, a one-line block is
    // spread out, statements change places, and a statement the block gives twice word for word is written once (the base
    // game's AST_war_carriers_tech gives research_cost and start_year twice). Every statement of every saved block must still
    // be in it (saysOf). What a block now says that it did not is printed, not failed: on Millennium Dawn, which replaces
    // common/technologies, early_fighter gains paths to the base game's fighter1, CAS1 and naval_bomber1, which it does not
    // load (#research-save-paths-ignore-replace-path, LATER as well).
    for (const id of savedIds) {
      const rb = blockRange(b, id), ra = blockRange(a, id);
      if (!rb || !ra) continue;
      const sb = saysOf(b.slice(rb.start, rb.end)), sa = saysOf(a.slice(ra.start, ra.end));
      const lost = [...sb.plain].filter((s) => !sa.plain.has(s)).concat([...sb.paths].filter((s) => !sa.paths.has(s)));
      rec(`${label}: ${id} still says everything it said, whatever its layout`, lost.length === 0, lost);
      const gained = [...sa.plain].filter((s) => !sb.plain.has(s)).concat([...sa.paths].filter((s) => !sb.paths.has(s)));
      if (gained.length) console.log(`       LATER — ${id} now also says ${JSON.stringify(gained).slice(0, 500)}`);
    }
  };
  // `rel` differs in exactly one line; `from` / `to` are that line before and after (a string, or a test of the line).
  const oneLineChanged = (name, out, rel, from, to, what) => {
    const b = out.before[rel], a = out.after[rel];
    if (!b || !a) { rec(`${name}: ${rel} is still there`, false); return; }
    const B = b.toString("utf8").split("\n"), A = a.toString("utf8").split("\n");
    const at = [];
    for (let i = 0; i < Math.max(A.length, B.length); i++) if (A[i] !== B[i]) at.push(i);
    const is = (want, line) => (typeof want === "function" ? want(line) : want === line);
    rec(`${name}: ${rel} changed exactly one line, ${what || `${JSON.stringify(String(from).trim())} -> ${JSON.stringify(String(to).trim())}`}`,
      at.length === 1 && B[at[0]] !== undefined && A[at[0]] !== undefined && is(from, B[at[0]]) && is(to, A[at[0]]),
      at.slice(0, 6).map((i) => `${i}: ${JSON.stringify(B[i])} -> ${JSON.stringify(A[i])}`));
  };
  return { later, onlyLater, holdTechFile, oneLineChanged };
}

module.exports = { walk, snapshot, diffSnap, restore, maskPdx, blockRange, enabledIn, lineDelta, statementsOf, saysOf, saveOnce, makeChecks };
