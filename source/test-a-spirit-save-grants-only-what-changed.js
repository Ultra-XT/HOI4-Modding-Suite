// ⛔ #a-spirit-save-grants-only-what-changed — SAVING A SPIRIT (OR A DECISION) GRANTS ONLY WHAT CHANGED, AND NEVER TAKES A
// GRANT OUT OF ITS CONDITION.
//
// The base game's Sweden grants SWE_gustaf_v_idea inside `if = { limit = { has_dlc = "Arms Against Tyranny" } add_ideas =
// { … } }`. The Spirits page showed SWE as an editable owner chip for it (/api/history/item-countries asked
// isIdeaActiveInHistory, which counts an add_ideas at any depth before the first dated block), and the shared owner bridge
// (public/owner-bridge.js, the Decisions maker's too) posted /api/history/set-startup active:true for every chip on every
// Save. The writer, setIdeaInHistoryText, edits only the first top-level add_ideas; finding none there, it wrote a new one
// with no condition. So opening the spirit and pressing Save with no edit gave every Sweden the spirit, with or without
// the DLC, and in both branches of the if/else. A spirit in a later top-level block (Italy's ITA_iri_fake_ns) was granted
// twice the same way, and renaming SWE_hungershield did it too: renameStartupIdeaGrants took the old id out of the first
// block (where it was not) and added the new one there anyway.
//
// Pinned, with the requests the pages send:
//   1. the bridge, run whole, posts only what changed: nothing on a Save with no edit, an added country, a removed one —
//      for a spirit and for a decision; and changed against what is on disk for the id it saves, so an item generated over
//      an open one posts its chips, while a rename posts nothing (#a-duplicated-event-is-fired-by-its-chips);
//   2. a grant outside the writer's block is not a chip: it is sent beside them (alsoAtStart), drawn locked, never
//      posted — granted when the Country card's reader places it, maybe when it does not (a `NOT = { has_dlc }` branch);
//   3. a rename re-points a conditional grant where it is and writes no new block;
//   4. on the base game's own Sweden (read-only, copied), every spirit its history grants: Save with no edit posts nothing
//      and leaves the file byte-identical;
//   5. back-outs: the old bridge line posts a chip on a no-edit Save, the old chip test makes the gated grant a chip, the
//      old rename writes the unconditional block (server.js compiled in memory; the bridge run from a patched copy).
//
// Hermetic: a stand-in game folder (or the installed base game, read-only, for part 4); every write is in this test's own
// temp folders. Port 0.
"use strict";
const { dir: APP_DATA } = require("./testlib-own-app-data.js"); // FIRST: before anything of Nova's decides where its app data is
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const Module = require("module");

const GAME = "D:/SteamLibrary/steamapps/common/Hearts of Iron IV";
const HAVE_GAME = fs.existsSync(path.join(GAME, "hoi4.exe")) && fs.existsSync(path.join(GAME, "history", "countries", "SWE - Sweden.txt"));
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-spiritgrant-"));
const ENV = fs.mkdtempSync(path.join(os.tmpdir(), "nova-spiritgrant-env-"));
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
const sorted = (a) => [...(a || [])].sort();
const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

// ── Fixtures: the base game's shapes ────────────────────────────────────────────────────────────────────────────────
const lines = (...l) => l.join("\n") + "\n";
const HISTORY = {
  // Sweden: a grant inside a DLC check, its else-branch alternative behind NOT has_dlc, and one top-level grant.
  "SWE - Sweden.txt": lines(
    "\uFEFFcapital = 141",
    "add_ideas = { NUA_top_idea }",
    "if = {",
    "\tlimit = { has_dlc = \"Arms Against Tyranny\" }",
    "\tadd_ideas = {",
    "\t\tNUA_gated_idea",
    "\t}",
    "}",
    "if = {",
    "\tlimit = {",
    "\t\tNOT = { has_dlc = \"Arms Against Tyranny\" }",
    "\t}",
    "\tadd_ideas = { ",
    "\t\tNUA_notdlc_idea ",
    "\t}",
    "}",
    "activate_decision = NUA_decision",
    "1939.1.1 = {",
    "\tset_stability = 0.5",
    "}"),
  // Italy: a grant in a second top-level add_ideas block, which the writer does not edit.
  "ITA - Italy.txt": lines(
    "capital = 2",
    "add_ideas = {",
    "\tNUA_first_idea",
    "}",
    "set_research_slots = 3",
    "add_ideas = {",
    "\tNUA_later_idea",
    "}"),
  "GER - Germany.txt": lines("capital = 64"),
};
const IDEAS = lines("ideas = {", "\tcountry = {",
  ...["NUA_top_idea", "NUA_gated_idea", "NUA_notdlc_idea", "NUA_first_idea", "NUA_later_idea"].map((id) => `\t\t${id} = {\n\t\t\tmodifier = { stability_factor = 0.01 }\n\t\t}`),
  "\t}", "}");
let seq = 0;
function mkMod(extra) {
  const dir = path.join(ROOT, "m" + (++seq));
  fs.mkdirSync(path.join(dir, "history", "countries"), { recursive: true });
  fs.mkdirSync(path.join(dir, "common", "ideas"), { recursive: true });
  fs.writeFileSync(path.join(dir, "descriptor.mod"), 'name="Nova spirit grants"\nsupported_version="1.*"\n', "utf8");
  for (const [f, t] of Object.entries(HISTORY)) fs.writeFileSync(path.join(dir, "history", "countries", f), t, "utf8");
  fs.writeFileSync(path.join(dir, "common", "ideas", "NUA_ideas.txt"), IDEAS, "utf8");
  if (extra) extra(dir);
  return dir;
}
const hashTree = (dir) => {
  const out = {};
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else out[path.relative(dir, p)] = fs.readFileSync(p).toString("base64"); } };
  walk(dir);
  return out;
};
const changedFiles = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]).sort();
const walkFiles = (d, out = []) => { let e = []; try { e = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return out; } for (const x of e) { const p = path.join(d, x.name); if (x.isDirectory()) walkFiles(p, out); else out.push(p); } return out; };
const backupCount = () => walkFiles(APP_DATA).filter((p) => /[\\/]backups[\\/]/i.test(p)).length;

// ── The bridge, public/owner-bridge.js, run whole in a vm with a stub DOM ───────────────────────────────────────────
const BRIDGE = fs.readFileSync(path.join(__dirname, "public", "owner-bridge.js"), "utf8").replace(/\r\n/g, "\n");
const NEW_LINE = 'owners.forEach((tag) => { if (tag !== "__ALL__" && !loaded.has(tag)) writes.push({ tag, active: true }); });';
const OLD_LINE = 'owners.forEach((tag) => { if (tag !== "__ALL__") writes.push({ tag, active: true }); });';
// ⛔ #a-duplicated-event-is-fired-by-its-chips — `loaded` taken as on disk only for the id it was read for.
const BASELINE = "if (loadedFor !== itemId && !(renamedFrom && loadedFor === renamedFrom)) loaded = new Set();";
function makeEl(tag) {
  const el = {
    tagName: String(tag || "div").toUpperCase(), className: "", dataset: {}, style: { cssText: "", display: "", color: "" },
    title: "", value: "", children: [], named: [], listeners: {}, _html: "", _text: "",
    appendChild(c) { el.children.push(c); return c; },
    addEventListener(type, fn) { (el.listeners[type] = el.listeners[type] || []).push(fn); },
    click() { (el.listeners.click || []).forEach((fn) => fn({ preventDefault() {}, stopPropagation() {} })); },
    querySelector(sel) {
      const hit = (e) => sel.startsWith(".") ? String(e.className).split(/\s+/).includes(sel.slice(1)) : e.tagName === sel.toUpperCase();
      for (const e of [...el.named, ...el.children]) {
        if (hit(e)) return e;
        const deeper = e.querySelector(sel);
        if (deeper) return deeper;
      }
      return null;
    },
  };
  Object.defineProperty(el, "innerHTML", {
    get() { return el._html; },
    set(v) {
      el._html = String(v); el._text = ""; el.children = []; el.named = [];
      for (const m of el._html.matchAll(/<(\w+)\b([^>]*)>/g)) {
        const cls = /\bclass="([^"]*)"/.exec(m[2]);
        if (cls || m[1].toLowerCase() === "button") { const c = makeEl(m[1]); c.className = cls ? cls[1] : ""; el.named.push(c); }
      }
    },
  });
  Object.defineProperty(el, "textContent", {
    get() { return el._text || el._html.replace(/<[^>]*>/g, ""); },
    set(v) { el._text = String(v); el._html = ""; el.children = []; el.named = []; },
  });
  return el;
}
// One bridge as ideas.js / decisions.js attach it, with fetch routed to `base` and every POST recorded.
function openBridge(base, src, mod, itemType) {
  const host = makeEl("div");
  const posts = [];
  const ctx = {
    console, URLSearchParams, localStorage: { getItem: () => "" },
    document: { getElementById: (id) => (id === "host" ? host : null), createElement: (t) => makeEl(t) },
    fetch: async (url, opts) => {
      if (opts && opts.method === "POST") posts.push(JSON.parse(opts.body));
      return fetch(base + url, opts);
    },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: "owner-bridge.js" });
  const bridge = ctx.NovaOwnerBridge.attach({ host: "host", itemType, title: "…", applyVerb: "grant", getModPath: () => mod });
  const q = (sel) => host.querySelector(sel);
  return {
    bridge, posts: () => posts.filter((p) => p.tag).map((p) => `${p.tag}:${p.active}`),
    full: () => posts.filter((p) => p.tag).map((p) => `${p.itemId}:${p.tag}:${p.active}`),
    owners: () => sorted(bridge.owners()),
    locked: () => (q(".ob-elsewhere") ? q(".ob-elsewhere").children.filter((c) => c.className === "ob-locked").map((c) => c.dataset.tag) : []),
    lockedMaybe: () => (q(".ob-elsewhere") ? q(".ob-elsewhere").children.filter((c) => c.className === "ob-locked" && /\(maybe\)/.test(c.textContent)).map((c) => c.dataset.tag) : []),
  };
}
function serve(app) {
  return new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve({ base: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((r) => { try { s.closeAllConnections(); } catch (_) {} s.close(r); }) }));
  });
}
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
// The chip test as it was: every grant isIdeaActiveInHistory counts.
const OLD_CHIPS = ['          if (itemType === "spirit" && setIdeaInHistoryText(content, itemId, false) === content) {',
  '          if (false) {'];
// The rename as it was: the new id added whether or not the old one came out of the writer's block.
const OLD_RENAME = ["      if (next !== text) next = setIdeaInHistoryText(next, newId, true);\n      if (next !== text) {",
  "      next = setIdeaInHistoryText(next, newId, true);\n      if (next !== text) {"];

// A spirit opened on the Spirits page and saved under a new id: the body public/ideas.js sends (a rename is a create,
// because the page looks the NEW id up), with the boxes this test does not touch as the page fills them.
async function renameSpirit(base, mod, from, to) {
  const r = await fetch(base + "/api/ideas/upsert-definition", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      modPath: mod, ideaId: to, targetRelativeFile: "NUA_ideas.txt", previousIdeaId: from,
      targetLocalizationPath: "localisation/english/custom_ideas_l_english.yml", name: to, desc: "", picture: "GFX_idea_" + to,
      selectedEffects: ["allowed = {\nalways = yes\n}", "modifier = {\nstability_factor = 0.01\n}"],
      formSections: ["allowed", "equipment_bonus", "visible", "on_add", "modifier", "allowed_civil_war"],
      mode: "create", category: "country", traits: "", cost: "", removalCost: "", ledger: "",
    }),
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
const chipsOf = (base, mod, itemId, itemType = "spirit") =>
  fetch(`${base}/api/history/item-countries?itemType=${itemType}&itemId=${encodeURIComponent(itemId)}&modPath=${encodeURIComponent(mod)}`).then((r) => r.json());

(async () => {
  const FIX_BRIDGE = BRIDGE;
  const OLD_BRIDGE = BRIDGE.replace(NEW_LINE, () => OLD_LINE);
  rec("public/owner-bridge.js holds the line this pins, once", BRIDGE.split(NEW_LINE).length === 2 && OLD_BRIDGE !== BRIDGE);
  const live = await serve(createApp());
  const ctl = controlApp([OLD_CHIPS]);
  const ctlRename = controlApp([OLD_RENAME]);
  if (ctl.error || ctlRename.error) rec("back-out controls compile", false, ctl.error || ctlRename.error);
  const old = ctl.error ? null : await serve(ctl.createApp());
  const oldRename = ctlRename.error ? null : await serve(ctlRename.createApp());
  try {
    console.log("\n[1] which countries are chips, and which are beside them");
    {
      const mod = mkMod();
      const top = await chipsOf(live.base, mod, "NUA_top_idea");
      rec("a grant in the writer's block (Sweden's first top-level add_ideas) is a chip", same(top.tags, ["SWE"]), top);
      const gated = await chipsOf(live.base, mod, "NUA_gated_idea");
      rec("⭐ a grant inside `if = { limit = { has_dlc } }` is not a chip", gated.tags.length === 0, gated);
      rec("…it is beside them, granted (the Country card takes every DLC as owned)", same((gated.alsoAtStart || {}).granted, ["SWE"]), gated.alsoAtStart);
      const notdlc = await chipsOf(live.base, mod, "NUA_notdlc_idea");
      rec("⭐ its else-branch alternative, behind NOT has_dlc, is not a chip either", notdlc.tags.length === 0, notdlc);
      rec("…and still shown, as a maybe (the card does not place it)", same((notdlc.alsoAtStart || {}).maybe, ["SWE"]), notdlc.alsoAtStart);
      const later = await chipsOf(live.base, mod, "NUA_later_idea");
      rec("a grant in a later top-level block (Italy's shape) is beside them, granted", later.tags.length === 0 && same((later.alsoAtStart || {}).granted, ["ITA"]), later);
      const first = await chipsOf(live.base, mod, "NUA_first_idea");
      rec("…while the first block's grant is a chip", same(first.tags, ["ITA"]), first);
      const dec = await chipsOf(live.base, mod, "NUA_decision", "decision");
      rec("CONTROL: a decision's chips are as they were", same(dec.tags, ["SWE"]) && !("alsoAtStart" in dec), dec);
      if (old) {
        const o = await chipsOf(old.base, mod, "NUA_gated_idea");
        rec("BACK-OUT: with the old chip test the gated grant is a chip again (the checks above bite)", same(o.tags, ["SWE"]), o);
      }
    }

    console.log("\n[2] the bridge posts only what changed");
    for (const [itemType, itemId, label] of [["spirit", "NUA_top_idea", "a spirit"], ["spirit", "NUA_gated_idea", "a gated spirit"], ["decision", "NUA_decision", "a decision"]]) {
      const mod = mkMod();
      const before = hashTree(mod);
      const b0 = backupCount();
      const B = openBridge(live.base, FIX_BRIDGE, mod, itemType);
      await B.bridge.load(itemId);
      const r = await B.bridge.sync(itemId);
      rec(`${label}: ⭐ a Save with no edit posts nothing`, B.posts().length === 0 && r.failed.length === 0, B.posts());
      rec(`${label}: …and changes no file, takes no backup`, changedFiles(before, hashTree(mod)).length === 0 && backupCount() === b0, changedFiles(before, hashTree(mod)));
      B.bridge.owners().add("GER");
      await B.bridge.sync(itemId);
      rec(`${label}: an added country is posted, alone`, JSON.stringify(B.posts()) === '["GER:true"]', B.posts());
      B.bridge.owners().delete("GER");
      await B.bridge.sync(itemId);
      rec(`${label}: …and taken off again, posted as removed, alone`, JSON.stringify(B.posts()) === '["GER:true","GER:false"]', B.posts());
    }
    // #a-duplicated-event-is-fired-by-its-chips — ✨ AI generate keeps the open item's chips and saves a new id, not as a rename.
    const NO_CHECK_BRIDGE = BRIDGE.replace(BASELINE, () => "if (false) loaded = new Set();");
    rec("the bridge holds the check against the id the owners were read for, once", BRIDGE.split(BASELINE).length === 2 && NO_CHECK_BRIDGE !== BRIDGE);
    for (const [itemType, itemId, label] of [["spirit", "NUA_top_idea", "a spirit"], ["decision", "NUA_decision", "a decision"]]) {
      const mod = mkMod();
      const G = openBridge(live.base, FIX_BRIDGE, mod, itemType);
      await G.bridge.load(itemId);
      await G.bridge.sync(itemId + "_generated");
      rec(`${label}: ⭐ an item generated over it (its chips kept, a new id, no rename) is posted for each chip`,
        JSON.stringify(G.full()) === `["${itemId}_generated:SWE:true"]`, G.full());
      await G.bridge.sync(itemId + "_generated");
      rec(`${label}: …and a second Save of it posts nothing more`, G.full().length === 1, G.full());
      const R = openBridge(live.base, FIX_BRIDGE, mod, itemType);
      await R.bridge.load(itemId);
      await R.bridge.sync(itemId + "_renamed", itemId);
      rec(`${label}: CONTROL: a rename (renamedFrom the id it was opened as) posts nothing: the save re-points the grants itself`, R.full().length === 0, R.full());
      const O = openBridge(live.base, NO_CHECK_BRIDGE, mod, itemType);
      await O.bridge.load(itemId);
      await O.bridge.sync(itemId + "_generated2");
      rec(`${label}: BACK-OUT: without the check, the generated item posts nothing (the check above bites)`, O.full().length === 0, O.full());
    }
    {
      const mod = mkMod();
      const B = openBridge(live.base, FIX_BRIDGE, mod, "spirit");
      await B.bridge.load("NUA_gated_idea");
      rec("the gated grant is drawn locked, not as an owner", B.owners().length === 0 && same(B.locked(), ["SWE"]), { owners: B.owners(), locked: B.locked() });
      const N = openBridge(live.base, FIX_BRIDGE, mod, "spirit");
      await N.bridge.load("NUA_notdlc_idea");
      rec("…and its alternative locked as a maybe", N.owners().length === 0 && same(N.lockedMaybe(), ["SWE"]), { owners: N.owners(), maybe: N.lockedMaybe() });
    }
    {
      // BACK-OUT, both halves taken out: the damage as it was measured.
      if (old) {
        const mod = mkMod();
        const fp = path.join(mod, "history", "countries", "SWE - Sweden.txt");
        const before = fs.readFileSync(fp, "utf8");
        const B = openBridge(old.base, OLD_BRIDGE, mod, "spirit");
        await B.bridge.load("NUA_gated_idea");
        await B.bridge.sync("NUA_gated_idea");
        const after = fs.readFileSync(fp, "utf8");
        rec("BACK-OUT: the old bridge and the old chips give Sweden the gated spirit with no condition on a no-edit Save",
          JSON.stringify(B.posts()) === '["SWE:true"]' && after !== before && /\nadd_ideas = \{\s*NUA_top_idea\s+NUA_gated_idea\s*\}/.test(after), after);
        const C = openBridge(old.base, FIX_BRIDGE, mkMod(), "spirit");
        await C.bridge.load("NUA_gated_idea");
        await C.bridge.sync("NUA_gated_idea");
        rec("BACK-OUT: …the bridge alone, against the old chips, already posts nothing", C.posts().length === 0, C.posts());
      }
      const D = openBridge(live.base, OLD_BRIDGE, mkMod(), "spirit");
      await D.bridge.load("NUA_top_idea");
      await D.bridge.sync("NUA_top_idea");
      rec("BACK-OUT: the old bridge line posts the chip on a no-edit Save (the checks above bite)", JSON.stringify(D.posts()) === '["SWE:true"]', D.posts());
    }

    console.log("\n[3] a rename re-points a conditional grant where it is");
    {
      const mod = mkMod();
      const fp = path.join(mod, "history", "countries", "SWE - Sweden.txt");
      const before = fs.readFileSync(fp, "utf8");
      const r = await renameSpirit(live.base, mod, "NUA_gated_idea", "NUA_gated_renamed");
      const after = fs.readFileSync(fp, "utf8");
      rec("the rename saved", r.status === 200 && !r.body.error, r.body);
      rec("⭐ Sweden's gated grant is renamed in place, and nothing else in the file changed", after === before.replace("\t\tNUA_gated_idea\n", "\t\tNUA_gated_renamed\n"), after);
      const t = await renameSpirit(live.base, mod, "NUA_top_idea", "NUA_top_renamed");
      const after2 = fs.readFileSync(fp, "utf8");
      rec("CONTROL: a grant in the writer's block is still carried to the new id", t.status === 200 && /\nadd_ideas = \{\s*NUA_top_renamed\s*\}/.test(after2) && !/NUA_top_idea/.test(after2), after2);
      if (oldRename) {
        const mod2 = mkMod();
        await renameSpirit(oldRename.base, mod2, "NUA_gated_idea", "NUA_gated_renamed");
        const a = fs.readFileSync(path.join(mod2, "history", "countries", "SWE - Sweden.txt"), "utf8");
        rec("BACK-OUT: the old rename also writes the new id with no condition (the check above bites)",
          (a.match(/NUA_gated_renamed/g) || []).length === 2 && /\nadd_ideas = \{\s*NUA_top_idea\s+NUA_gated_renamed\s*\}/.test(a), a);
      }
    }

    console.log("\n[4] the base game's own Sweden, copied: every spirit its history grants");
    if (!HAVE_GAME) console.log("  SKIP — the base game is not installed at " + GAME + ", so part 4 did not run");
    else {
      const mod = path.join(ROOT, "sweden");
      fs.mkdirSync(path.join(mod, "history", "countries"), { recursive: true });
      fs.mkdirSync(path.join(mod, "common", "ideas"), { recursive: true });
      fs.writeFileSync(path.join(mod, "descriptor.mod"), 'name="Nova spirit grants Sweden"\nsupported_version="1.*"\n', "utf8");
      fs.copyFileSync(path.join(GAME, "history", "countries", "SWE - Sweden.txt"), path.join(mod, "history", "countries", "SWE - Sweden.txt"));
      fs.copyFileSync(path.join(GAME, "common", "ideas", "sweden.txt"), path.join(mod, "common", "ideas", "sweden.txt"));
      // Every idea id Sweden's history names in an add_ideas before its first dated block, derived from the file.
      const hist = fs.readFileSync(path.join(mod, "history", "countries", "SWE - Sweden.txt"), "utf8").replace(/#[^\n]*/g, "");
      const pre = hist.slice(0, (/(^|\n)\s*\d{4}\.\d{1,2}\.\d{1,2}\s*=\s*\{/.exec(hist) || { index: hist.length }).index);
      const ids = [...new Set([...pre.matchAll(/\badd_ideas\s*=\s*\{([^}]*)\}/g)].flatMap((m) => m[1].split(/\s+/).filter(Boolean)))];
      const before = hashTree(mod);
      const b0 = backupCount();
      const out = [];
      for (const id of ids) {
        const B = openBridge(live.base, FIX_BRIDGE, mod, "spirit");
        await B.bridge.load(id);
        await B.bridge.sync(id);
        out.push({ id, owners: B.owners(), locked: B.locked(), posts: B.posts() });
      }
      rec(`Sweden's history grants ${ids.length} spirits before its first dated block (derived from the file)`, ids.length >= 4, ids);
      rec("⭐ the base game's AAT-gated SWE_gustaf_v_idea is drawn locked, not as Sweden's chip", out.some((o) => o.id === "SWE_gustaf_v_idea" && o.owners.length === 0 && o.locked.includes("SWE")), out);
      rec("⭐ a Save with no edit of each posts nothing, and Sweden's file stays byte-identical, no backup",
        out.every((o) => o.posts.length === 0) && changedFiles(before, hashTree(mod)).length === 0 && backupCount() === b0, { out, changed: changedFiles(before, hashTree(mod)) });
      rec("…and no country that grants one of them is lost from view (a chip or locked beside them)", out.every((o) => o.owners.includes("SWE") || o.locked.includes("SWE")), out);
    }
  } catch (e) {
    rec("HARNESS", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    await live.close();
    if (old) await old.close();
    if (oldRename) await oldRename.close();
    for (const d of [ROOT, ENV]) { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp */ } }
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exit(1); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
