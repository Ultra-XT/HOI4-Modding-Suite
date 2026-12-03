// #owner-chips-miss-dated-grants — THE SPIRIT MAKER'S OWNER CHIPS SHOW EVERY COUNTRY THAT STARTS WITH THE SPIRIT, AND
// WRITE NOTHING NEW.
//
// The "Grant this spirit at game start to…" chips (public/owner-bridge.js) load their owners from
// GET /api/history/item-countries, which asks isIdeaActiveInHistory of the mod's own history files: it reads only
// `add_ideas = { … }` before the first dated block, the one place set-startup edits. The base game's Germany grants
// sour_loser after its 1939.1.1 block, the USA writes `add_ideas = X` and DLC checks, Millennium Dawn writes its
// countries inside its 2000.1.1 start block, and a country whose history the mod inherits is not in its folder at all.
// So for sour_loser on a mod owning a copy of Germany the chips answered {"tags":[]}, and turning GER on posted
// set-startup active:true, which wrote a second grant at line 441 (Germany's own is at 876); on an empty add-on the
// same click first copied Germany's whole 57,904-byte history into the mod.
//
// The fix keeps `tags` — the chips the bridge edits and its sync diffs against — as they were (less, since
// #a-spirit-save-grants-only-what-changed, a grant inside a condition before the first dated block, which the writer
// cannot edit either), and sends the countries that ALSO start with the spirit beside them as `alsoAtStart` { granted,
// maybe, inherited, startDate }, from
// the Country card's reader (countryStartIdeaIds) over the one history file the game reads for each country. The
// bridge draws those locked, outside `owners` and `loaded`, so its sync never diffs or posts them, and it refuses to
// Add one.
//
// Binds port 0 (the OS picks it), so it claims none. Every write stays in temp folders of this test's own: its app data
// (testlib-own-app-data.js, loaded first), and its home, game user folder, Documents, mods folder and an empty Workshop.
// The installed base game is read, read-only, through HOI4_ROOT; without it part 2 and the Germany checks say they
// were skipped, and parts 1 and 3 run over a stand-in game folder. The back-out controls are compiled or run in
// memory, so nothing patched is written into the tree.
"use strict";
require("./testlib-own-app-data.js"); // FIRST: before anything of Nova's decides where its app data is
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const Module = require("module");

const GAME = "D:/SteamLibrary/steamapps/common/Hearts of Iron IV";
const HAVE_GAME = fs.existsSync(path.join(GAME, "hoi4.exe")) && fs.existsSync(path.join(GAME, "history", "countries", "GER - Germany.txt"));
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-ownerchips-"));
// Without the game, a folder holding a stand-in hoi4.exe (what marks a game folder) so HOI4_ROOT is honoured, and
// NOVA_TEST_GAME_DETECTION keeps the server from looking for a game anywhere else on the machine.
const STAND_IN = path.join(ROOT, "game");
Object.assign(process.env, {
  NOVA_HOME_DIR: path.join(ROOT, "home"), HOI4_USER_DIR: path.join(ROOT, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(ROOT, "Documents"),
  HOI4_MODS_ROOT: path.join(ROOT, "mods"), HOI4_WORKSHOP_ROOT: path.join(ROOT, "workshop"),
  HOI4_ROOT: HAVE_GAME ? GAME : STAND_IN, NOVA_TEST_GAME_DETECTION: "off",
});
for (const d of ["home", "hoi4-user", "Documents", "mods", "workshop", "game"]) fs.mkdirSync(path.join(ROOT, d), { recursive: true });
if (!HAVE_GAME) fs.writeFileSync(path.join(STAND_IN, "hoi4.exe"), "a stand-in, not the game");
const { createApp } = require("./server.js");
const countryCard = require("./public/country-card.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700)));
  if (!ok) fails.push(label);
};
const sorted = (a) => [...(a || [])].sort();
const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

function mkMod(name, descriptorName, files, extra = "") {
  const dir = path.join(ROOT, "mods", name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "descriptor.mod"), `name="${descriptorName}"\nsupported_version="1.20.*"\n${extra}`, "utf8");
  for (const [rel, body] of Object.entries(files || {})) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    if (Buffer.isBuffer(body)) fs.writeFileSync(path.join(dir, rel), body); else fs.writeFileSync(path.join(dir, rel), body, "utf8");
  }
  return dir;
}
const lines = (...l) => l.join("\n") + "\n";
const H = "history/countries/";

// Millennium Dawn's shape — a 2000.1.1 bookmark, spirits inside the start block, after it and behind conditions — with a
// dependency underneath, written here so this part runs with or without an installed game.
const BEE_BASE = mkMod("BeeBase", "Bee Base", {
  [H + "KKK - Inherited.txt"]: lines("2000.1.1 = {", "\tadd_ideas = bee_spirit", "}"),
  [H + "MMM - Inherited maybe.txt"]: lines("2000.1.1 = {", "\tif = {", "\t\tlimit = { is_ai = yes }", "\t\tadd_ideas = bee_spirit", "\t}", "}"),
  [H + "LLL - Shadowed.txt"]: lines("2000.1.1 = {", "\tadd_ideas = bee_spirit", "}"),
  [H + "BBB - Start.txt"]: lines("capital = 2"),
});
const BEE = mkMod("Bee", "Bee", {
  "common/bookmarks/bee.txt": lines("bookmarks = {", "\tbookmark = {", "\t\tname = BEE", "\t\tdate = 2000.1.1.12", "\t\tdefault = yes", "\t}", "}"),
  "common/ideas/bee.txt": lines("ideas = {", "\tcountry = {", "\t\tbee_spirit = { }", "\t\tbee_other = { }", "\t\tbee_solo = { }", "\t}", "}"),
  // The chips' own: a top-level block before the first dated one.
  [H + "AAA - Top.txt"]: lines("capital = 1", "add_ideas = {", "\tbee_spirit", "}", "2000.1.1 = {", "\tset_politics = { ruling_party = neutrality }", "}"),
  // …also there, and granted again in the start block: a chip, never beside one.
  [H + "III - Both.txt"]: lines("add_ideas = { bee_spirit }", "2000.1.1 = {", "\tadd_ideas = bee_spirit", "}"),
  // …and inside a DLC gate before the first dated block, which isIdeaActiveInHistory counts. It was a chip, and a Save
  // that changed nothing wrote it again outside the gate; since #a-spirit-save-grants-only-what-changed it is beside the
  // chips, granted (the Country card takes every DLC as owned).
  [H + "JJJ - Gated.txt"]: lines("if = {", "\tlimit = { has_dlc = \"La Resistance\" }", "\tadd_ideas = { bee_spirit }", "}"),
  // Granted where the chips do not edit.
  [H + "BBB - Start.txt"]: lines("capital = 1", "2000.1.1 = {", "\tadd_ideas = { bee_other bee_spirit bee_solo }", "}"),
  [H + "CCC - After.txt"]: lines("capital = 1", "2000.1.1 = {", "\tset_politics = { ruling_party = neutrality }", "}", "add_ideas = bee_spirit"),
  [H + "HHH - Dlc.txt"]: lines("if = {", "\tlimit = { has_dlc = \"La Resistance\" }", "\tadd_ideas = bee_spirit", "}"),
  // Behind a condition Nova cannot judge.
  [H + "DDD - Maybe.txt"]: lines("2000.1.1 = {", "\tif = {", "\t\tlimit = { has_government = democratic }", "\t\tadd_ideas = bee_spirit", "\t}", "}"),
  // Not at the start: after the start date, taken away again, only in a comment, or only in the dependency's copy.
  [H + "EEE - Later.txt"]: lines("2010.1.1 = {", "\tadd_ideas = bee_spirit", "}"),
  [H + "FFF - Removed.txt"]: lines("2000.1.1 = {", "\tadd_ideas = bee_spirit", "\tremove_ideas = bee_spirit", "}"),
  [H + "GGG - Comment.txt"]: lines("# add_ideas = bee_spirit", "capital = 1"),
  [H + "LLL - Shadowed.txt"]: lines("capital = 1"),
}, "dependencies = {\n\t\"Bee Base\"\n}\n");
const BEE_CHIPS = ["AAA", "III"];
const BEE_GRANTED = ["BBB", "CCC", "HHH", "JJJ", "KKK"];
const BEE_MAYBE = ["DDD", "MMM"];
const BEE_INHERITED = ["KKK", "MMM"];
const ADDON = mkMod("Addon", "Addon", {});
let copies = 0;
function freshCopy(mod) {
  const dir = mod + "-copy" + (++copies);
  fs.cpSync(mod, dir, { recursive: true });
  return dir;
}
const GER_FILE = HAVE_GAME ? path.join(GAME, "history", "countries", "GER - Germany.txt") : null;
const OWNS = HAVE_GAME ? mkMod("Owns", "Owns", {
  [H + "GER - Germany.txt"]: fs.readFileSync(GER_FILE),
  [H + "ENG - Britain.txt"]: fs.readFileSync(path.join(GAME, "history", "countries", "ENG - Britain.txt")),
}) : null;
// A mod owning a copy of every country history of the base game, so the chips (`tags`) are not empty.
const FULL = HAVE_GAME ? mkMod("Full", "Full", {}) : null;
if (FULL) fs.cpSync(path.join(GAME, "history", "countries"), path.join(FULL, "history", "countries"), { recursive: true });

// The back-out control for the server half: server.js with the new field taken out, compiled in memory beside the
// real one (its requires resolve from this folder), so nothing is written into the tree. The field is the whole
// `if (itemType === "spirit") { … }` block that fills it (#a-spirit-save-grants-only-what-changed added the countries the
// chips no longer hold to it), cut by its braces in the comment-masked text.
const SERVER_FROM_HEAD = `      if (itemType === "spirit") {\n        out.alsoAtStart = spiritStartersElsewhere(modPath, itemId, tags);`;
function controlCreateApp() {
  const file = path.join(__dirname, "server.js");
  const raw = fs.readFileSync(file, "utf8");
  const wasCrlf = raw.includes("\r\n");
  const lf = wasCrlf ? raw.replace(/\r\n/g, "\n") : raw;
  if (lf.split(SERVER_FROM_HEAD).length !== 2) return { error: "anchor not found exactly once" };
  const at = lf.indexOf(SERVER_FROM_HEAD);
  const code = lf.replace(/\/\/[^\n]*/g, (c) => " ".repeat(c.length));
  const open = code.indexOf("{", at);
  let close = -1;
  for (let i = open, d = 0; i < code.length; i++) { if (code[i] === "{") d++; else if (code[i] === "}" && --d === 0) { close = i; break; } }
  if (close === -1) return { error: "the block's closing brace was not found" };
  const patched = lf.slice(0, at) + lf.slice(close + 1);
  const m = new Module(file, module);
  m.filename = file;
  m.paths = Module._nodeModulePaths(__dirname);
  try { m._compile(wasCrlf ? patched.replace(/\n/g, "\r\n") : patched, file); } catch (e) { return { error: String(e && e.message) }; }
  return { createApp: m.exports.createApp };
}
function listen(make) {
  return new Promise((resolve, reject) => {
    const s = make().listen(0, "127.0.0.1", () => resolve({
      base: `http://127.0.0.1:${s.address().port}`,
      stop: () => { try { s.closeAllConnections(); } catch (_) {} s.close(); },
    }));
    s.on("error", reject);
  });
}
// EXACTLY the request public/owner-bridge.js load() makes, and the one the map's Country card makes
// (public/country-card.js requests()).
const bridgeUrl = (itemType, itemId, mod) => `/api/history/item-countries?itemType=${encodeURIComponent(itemType)}&itemId=${encodeURIComponent(itemId)}&modPath=${encodeURIComponent(mod)}`;
const chipsOf = (srv, itemId, mod, itemType = "spirit") => fetch(srv.base + bridgeUrl(itemType, itemId, mod)).then((r) => r.json());
const cardIdeas = (srv, tag, mod) => fetch(srv.base + countryCard.requests(tag, mod).ideas).then((r) => r.json());

// ── The bridge itself, public/owner-bridge.js, run whole in a vm with a stub DOM ────────────────────────────────────
const BRIDGE_RAW = fs.readFileSync(path.join(__dirname, "public", "owner-bridge.js"), "utf8").replace(/\r\n/g, "\n");
const NAIVE_FROM = "        startsElsewhere = lockedOnly(also.granted);\n";
const GUARD_LINE = /\n      if \(startsElsewhere\.includes\(tag\)\)[^\n]*\n/;
const BRIDGES = {
  fix: BRIDGE_RAW,
  // The naive fix: the countries that start with it become ordinary chips, owners the save diffs against.
  naive: BRIDGE_RAW.replace(NAIVE_FROM, () => NAIVE_FROM + "        startsElsewhere.forEach((t) => { owners.add(t); loaded.add(t); });\n        startsElsewhere = [];\n"),
  // The fix without its Add guard.
  noguard: BRIDGE_RAW.replace(GUARD_LINE, "\n"),
};
// Elements carry what the bridge reads and writes: innerHTML (its markup creates the elements it then looks up by class),
// textContent, style, dataset, title, value, children and click listeners.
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
// One bridge, as ideas.js attaches it, with fetch routed to the live server and every POST recorded.
function openBridge(srv, variant, mod, itemType = "spirit") {
  const host = makeEl("div");
  const posts = [];
  const ctx = {
    console, URLSearchParams, localStorage: { getItem: () => "" },
    document: { getElementById: (id) => (id === "ideaOwnerBridge" ? host : null), createElement: (t) => makeEl(t) },
    fetch: async (url, opts) => {
      if (opts && opts.method === "POST") posts.push({ url: String(url), body: JSON.parse(opts.body) });
      return fetch(srv.base + url, opts);
    },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(BRIDGES[variant], ctx, { filename: "owner-bridge.js" });
  const bridge = ctx.NovaOwnerBridge.attach({
    host: "ideaOwnerBridge", itemType, title: "Grant this spirit at game start to…", applyVerb: "grant", getModPath: () => mod,
  });
  const q = (sel) => host.querySelector(sel);
  return {
    bridge, posts,
    owners: () => sorted(bridge.owners()),
    chipTags: () => q(".ob-chips").children.map((c) => c.textContent.replace(/×|&times;/g, "").trim()).sort(),
    chipsSay: () => q(".ob-chips").textContent,
    lockedTags: () => (q(".ob-elsewhere") ? q(".ob-elsewhere").children.filter((c) => c.className === "ob-locked").map((c) => c.dataset.tag) : []),
    lockedMaybe: () => (q(".ob-elsewhere") ? q(".ob-elsewhere").children.filter((c) => c.className === "ob-locked" && /\(maybe\)/.test(c.textContent)).map((c) => c.dataset.tag) : []),
    lockedHaveButtons: () => (q(".ob-elsewhere") ? q(".ob-elsewhere").children.some((c) => /<button/i.test(c.innerHTML) || c.querySelector("button")) : false),
    lockedShown: () => !!q(".ob-elsewhere") && q(".ob-elsewhere").style.display !== "none",
    lockedTitle: (tag) => ((q(".ob-elsewhere") ? q(".ob-elsewhere").children : []).find((c) => c.dataset.tag === tag) || {}).title || "",
    status: () => q(".ob-status").textContent,
    add: (tag) => { q(".ob-picker").value = tag; q(".ob-add").click(); },
    remove: (tag) => { const chip = q(".ob-chips").children.find((c) => c.textContent.replace(/×|&times;/g, "").trim() === tag); if (chip) chip.querySelector("button").click(); return !!chip; },
  };
}
const startupPosts = (b) => b.posts.filter((p) => p.url === "/api/history/set-startup").map((p) => p.body);
const hashTree = (dir) => {
  const out = {};
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else out[path.relative(dir, p)] = fs.readFileSync(p).toString("base64"); } };
  walk(dir);
  return out;
};
const changedFiles = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]).sort();

// What one variant of the bridge does with one spirit, against the live server, on a mod of its own.
async function bridgeRun(srv, variant, mod, itemId, lockedTag) {
  const before = hashTree(mod);
  const B = openBridge(srv, variant, mod);
  await B.bridge.load(itemId);
  const data = await chipsOf(srv, itemId, mod);
  const a = data.alsoAtStart || {};
  const out = { owners: B.owners(), tags: data.tags, locked: sorted(B.lockedTags()), maybe: sorted(B.lockedMaybe()) };
  out.ownersAreTheChips = same(B.owners(), data.tags) && same(B.chipTags(), data.tags);
  out.lockedAreTheField = same(B.lockedTags(), [...(a.granted || []), ...(a.maybe || [])]) && same(B.lockedMaybe(), a.maybe);
  out.lockedNoButtons = !B.lockedHaveButtons();
  const n0 = B.owners().length;
  B.add(lockedTag);
  out.addRefused = B.owners().length === n0 && !B.owners().includes(lockedTag);
  out.addSaidWhy = /already given this at game start/.test(B.status());
  await B.bridge.sync(itemId);
  const posted = startupPosts(B);
  out.posted = posted.map((p) => `${p.tag}:${p.active}`);
  out.neverPostsALockedCountry = !posted.some((p) => [...(a.granted || []), ...(a.maybe || [])].includes(p.tag));
  // This asserted that the save posted every chip again, which is what it did. Since #a-spirit-save-grants-only-what-changed
  // the bridge posts only what changed, so a save after a refused Add posts nothing at all.
  out.postsOnlyWhatChanged = posted.length === 0;
  out.changed = changedFiles(before, hashTree(mod));
  return { out, B, data };
}

(async () => {
  let srv = null, csrv = null;
  try {
    srv = await listen(createApp);
    const ctl = controlCreateApp();
    if (ctl.error) rec("the back-out server was built", false, ctl.error);
    else csrv = await listen(ctl.createApp);

    console.log("\n[1] Millennium Dawn's shape: the start block, after it, a DLC check, a condition, a dependency underneath");
    {
      const r = await chipsOf(srv, "bee_spirit", BEE);
      const a = r.alsoAtStart || {};
      rec("the chips are still the countries whose top-level block before the first dated one grants it", JSON.stringify(r.tags) === JSON.stringify(BEE_CHIPS), r.tags);
      rec("⭐ the countries given it in the 2000.1.1 start block, after it, behind a DLC check or in the dependency come beside them",
        JSON.stringify(a.granted) === JSON.stringify(BEE_GRANTED), a);
      rec("…one behind a condition Nova cannot judge comes apart, as maybe", JSON.stringify(a.maybe) === JSON.stringify(BEE_MAYBE), a);
      rec("…and the ones whose file the mod inherits are named", JSON.stringify(a.inherited) === JSON.stringify(BEE_INHERITED), a);
      rec("…not the 2010 one, the one removed again, the comment, or the dependency's copy the mod's own file shadows",
        !["EEE", "FFF", "GGG", "LLL"].some((t) => [...(a.granted || []), ...(a.maybe || [])].includes(t)), a);
      rec("…and never a country that is already a chip", !BEE_CHIPS.some((t) => [...(a.granted || []), ...(a.maybe || [])].includes(t)), a);
      rec("…with the start date it was judged at", !!a.startDate && a.startDate.year === 2000 && a.startDate.month === 1 && a.startDate.day === 1, a.startDate);
      const solo = await chipsOf(srv, "bee_solo", BEE);
      rec("a spirit only the start block gives: no chips, the one country beside them", solo.tags.length === 0 && JSON.stringify((solo.alsoAtStart || {}).granted) === JSON.stringify(["BBB"]), solo);
      const none = await chipsOf(srv, "bee_nowhere", BEE);
      const na = none.alsoAtStart || {};
      rec("a spirit no country starts with: nothing beside the chips", none.tags.length === 0 && !!none.alsoAtStart && (na.granted || [1]).length === 0 && (na.maybe || [1]).length === 0, none);
      const dec = await chipsOf(srv, "bee_spirit", BEE, "decision");
      rec("a decision's chips carry no such field (the bridge is shared with the Decisions maker)", dec && Array.isArray(dec.tags) && !("alsoAtStart" in dec), dec);
      if (csrv) {
        const c = await chipsOf(csrv, "bee_spirit", BEE);
        rec("the chips, days and all are byte-for-byte the unfixed server's", JSON.stringify({ tags: r.tags, days: r.days, all: r.all }) === JSON.stringify(c), { fix: r, ctl: c });
        rec("BACK-OUT: without the change none of the countries beside the chips is sent (the checks above bite)", !c.alsoAtStart && JSON.stringify(c.tags) === JSON.stringify(BEE_CHIPS), c);
      }
    }

    console.log("\n[2] the base game, every country (derived from its history folder), against the Country card's own request");
    if (!HAVE_GAME) {
      console.log("  SKIP — the base game is not installed at " + GAME + ", so part 2 and the Germany checks did not run");
    } else {
      const own = await chipsOf(srv, "sour_loser", OWNS);
      rec("Germany's sour_loser, on a mod owning a copy of Germany: still no chip (it is given after the 1939.1.1 block)", JSON.stringify(own.tags) === "[]", own);
      rec("⭐ …and GER is sent beside the chips, as the mod's own file", ((own.alsoAtStart || {}).granted || []).includes("GER") && !((own.alsoAtStart || {}).inherited || []).includes("GER"), own.alsoAtStart);
      const eng = await chipsOf(srv, "stiff_upper_lip", OWNS);
      rec("Britain's stiff_upper_lip on the same mod: ENG is a chip, and not beside it", JSON.stringify(eng.tags) === JSON.stringify(["ENG"]) && !((eng.alsoAtStart || {}).granted || []).includes("ENG"), eng);
      const inh = await chipsOf(srv, "sour_loser", ADDON);
      rec("sour_loser on an empty add-on: GER beside the chips, inherited", inh.tags.length === 0 && ((inh.alsoAtStart || {}).granted || []).includes("GER") && ((inh.alsoAtStart || {}).inherited || []).includes("GER"), inh);
      const usa = await chipsOf(srv, "USA_monroe_doctrine_enforcer", ADDON);
      rec("the USA's `add_ideas = X` on an empty add-on: USA beside the chips", ((usa.alsoAtStart || {}).granted || []).includes("USA"), usa);
      if (csrv) {
        const cown = await chipsOf(csrv, "sour_loser", OWNS);
        rec("BACK-OUT: without the change GER is missing (the checks above bite)", !cown.alsoAtStart && JSON.stringify(cown.tags) === "[]", cown);
      }

      const tags = [...new Set(fs.readdirSync(path.join(GAME, "history", "countries")).filter((f) => /\.txt$/i.test(f)).map((f) => f.slice(0, 3).toUpperCase()))].sort();
      const expGranted = new Map(), expMaybe = new Map();
      for (const tag of tags) {
        const c = await cardIdeas(srv, tag, ADDON);
        for (const s of c.spirits || []) { if (!expGranted.has(s.id)) expGranted.set(s.id, []); expGranted.get(s.id).push(tag); }
        for (const s of c.unsure || []) { if (!expMaybe.has(s.id)) expMaybe.set(s.id, []); expMaybe.get(s.id).push(tag); }
      }
      const ids = [...expGranted.keys()].sort();
      const bad = { addon: [], full: [], overlap: [], chips: [], unanswered: [] };
      let missedByChips = 0, inheritedOk = true;
      for (const id of ids) {
        const eg = expGranted.get(id) || [], em = expMaybe.get(id) || [];
        const ra = await chipsOf(srv, id, ADDON);
        const aa = ra.alsoAtStart;
        if (!aa) { bad.unanswered.push("addon:" + id); continue; }
        if (ra.tags.length || !same(aa.granted, eg) || !same(aa.maybe, em)) bad.addon.push({ id, got: aa, want: { granted: eg, maybe: em } });
        if (!same(aa.inherited, [...aa.granted, ...aa.maybe])) inheritedOk = false;
        const rf = await chipsOf(srv, id, FULL);
        const af = rf.alsoAtStart;
        if (!af) { bad.unanswered.push("full:" + id); continue; }
        const have = new Set(rf.tags);
        if ([...af.granted, ...af.maybe].some((t) => have.has(t))) bad.overlap.push(id);
        if (!same(af.granted, eg.filter((t) => !have.has(t))) || !same(af.maybe, em.filter((t) => !have.has(t))) || af.inherited.length) bad.full.push({ id, got: af, chips: rf.tags, want: { granted: eg, maybe: em } });
        missedByChips += eg.filter((t) => !have.has(t)).length;
        if (csrv) {
          const cf = await chipsOf(csrv, id, FULL);
          if (JSON.stringify({ tags: rf.tags, days: rf.days, all: rf.all }) !== JSON.stringify(cf)) bad.chips.push({ id, fix: rf.tags, ctl: cf.tags });
        }
      }
      rec(`every spirit's answer carries the field (${ids.length} spirits the cards of ${tags.length} countries show)`, bad.unanswered.length === 0, bad.unanswered.slice(0, 12));
      rec("⭐⭐ on an empty add-on, the countries beside the chips are EXACTLY the ones whose Country card lists the spirit (and its maybes)", bad.addon.length === 0, bad.addon.slice(0, 4));
      rec("…every one of them named as inherited", inheritedOk, null);
      rec("⭐⭐ on a mod owning a copy of every country, the same, less the chips", bad.full.length === 0, bad.full.slice(0, 4));
      rec("…none is sent twice (a chip AND beside the chips)", bad.overlap.length === 0, bad.overlap.slice(0, 12));
      rec("…and the gap was real: spirits a card shows that the chips do not hold (71, in 33 countries, measured on 1.20)", missedByChips >= 50, missedByChips);
      if (csrv) rec("⭐⭐ the chips, days and all are identical to the unfixed server's, for every spirit", bad.chips.length === 0, bad.chips.slice(0, 6));
    }

    console.log("\n[3] the bridge (public/owner-bridge.js, run whole): locked chips, never owners, never posted");
    rec("the naive back-out variant of the bridge differs from the bridge (its anchor was found)", BRIDGES.naive !== BRIDGES.fix, NAIVE_FROM);
    rec("the no-guard back-out variant of the bridge differs from the bridge (its anchor was found)", BRIDGES.noguard !== BRIDGES.fix, String(GUARD_LINE));
    {
      const mod = freshCopy(BEE);
      const { out, B } = await bridgeRun(srv, "fix", mod, "bee_spirit", "BBB");
      rec("Bee: the owners are the server's chips, exactly (what the save diffs against and the unsaved check reads)", out.ownersAreTheChips, out);
      rec("Bee: ⭐ every country beside the chips is drawn, locked, the maybes as maybe", out.lockedAreTheField && same(out.locked, [...BEE_GRANTED, ...BEE_MAYBE]) && same(out.maybe, BEE_MAYBE), out);
      rec("Bee: …with no ✕", out.lockedNoButtons, out);
      rec("Bee: …and a title that says where it is written", /history file this mod inherits/.test(B.lockedTitle("KKK")) && /this mod's history file/.test(B.lockedTitle("BBB")) && /only if a condition Nova cannot judge holds/.test(B.lockedTitle("DDD")), { KKK: B.lockedTitle("KKK"), BBB: B.lockedTitle("BBB") });
      rec("Bee: ⭐ adding a country that already starts with it is refused", out.addRefused, out);
      rec("Bee: …and the bridge says why", out.addSaidWhy, B.status());
      rec("Bee: ⭐ the save posts nothing for a locked country", out.neverPostsALockedCountry, out.posted);
      rec("Bee: …and nothing else either: nothing changed, so nothing is posted", out.postsOnlyWhatChanged, out.posted);
      rec("Bee: …and no locked country's file moved, nor was an inherited one copied in",
        !out.changed.some((f) => /^history[\\/]countries[\\/](BBB|CCC|HHH|DDD|KKK|MMM)/.test(f)), out.changed);
      // A maybe may be added: making a conditional grant unconditional is a real edit. It is then drawn once, as the owner.
      B.add("DDD");
      rec("Bee: a maybe country can be added, and is then an owner, not a locked chip", B.owners().includes("DDD") && !B.lockedTags().includes("DDD"), { owners: B.owners(), locked: B.lockedTags() });
      B.remove("DDD");
      rec("Bee: …and taken off again it is locked again", !B.owners().includes("DDD") && B.lockedMaybe().includes("DDD"), { owners: B.owners(), locked: B.lockedTags() });

      const S = openBridge(srv, "fix", BEE);
      await S.bridge.load("bee_solo");
      rec("a spirit only the start block gives: no chips, BBB locked, and the chips do not say there are none", S.owners().length === 0 && same(S.lockedTags(), ["BBB"]) && !/No countries yet/.test(S.chipsSay()), { owners: S.owners(), locked: S.lockedTags(), chips: S.chipsSay() });
      S.bridge.clear();
      rec("…a fresh spirit (clear) drops them", S.lockedTags().length === 0 && !S.lockedShown() && /No countries yet/.test(S.chipsSay()), { locked: S.lockedTags(), chips: S.chipsSay() });
      const D = openBridge(srv, "fix", BEE, "decision");
      await D.bridge.load("bee_spirit");
      rec("the Decisions maker's bridge is as it was: no locked chips, the box hidden", D.lockedTags().length === 0 && !D.lockedShown() && /No countries yet/.test(D.chipsSay()), { locked: D.lockedTags(), chips: D.chipsSay() });

      if (csrv) {
        const C = openBridge(csrv, "fix", BEE);
        await C.bridge.load("bee_spirit");
        rec("BACK-OUT: against the unfixed server the bridge draws no locked chip (the drawing checks bite)", C.lockedTags().length === 0 && same(C.owners(), BEE_CHIPS), { locked: C.lockedTags() });
      }
      const naive = await bridgeRun(srv, "naive", freshCopy(BEE), "bee_spirit", "BBB");
      // The naive merge puts them in `loaded` too, so the bridge, which now posts only what changed, posts none of them on
      // this save (#a-spirit-save-grants-only-what-changed): it is caught by the owners and the drawing.
      rec("BACK-OUT Bee: the naive merge is caught (the owners are not the chips, and the locked ones are not drawn)",
        !naive.out.ownersAreTheChips && !naive.out.lockedAreTheField, naive.out);
      const ng = await bridgeRun(srv, "noguard", freshCopy(BEE), "bee_spirit", "BBB");
      rec("BACK-OUT Bee: without the Add guard the add goes through, and the save writes it (the refusal checks bite)",
        !ng.out.addRefused && !ng.out.neverPostsALockedCountry && ng.out.changed.some((f) => /BBB/.test(f)), ng.out);
    }
    if (!HAVE_GAME) {
      console.log("  SKIP — the base game is not installed at " + GAME + ", so there is no Germany to copy");
    } else {
      // Germany, through the bridge: what the measured damage was, and that the save now leaves it alone.
      for (const [mod, label] of [[OWNS, "a mod owning Germany"], [ADDON, "an empty add-on"]]) {
        const fp = path.join(mod, "history", "countries", "GER - Germany.txt");
        const before = fs.existsSync(fp) ? fs.readFileSync(fp) : null;
        const { out } = await bridgeRun(srv, "fix", mod, "sour_loser", "GER");
        rec(`Germany on ${label}: GER is drawn locked and is not an owner`, out.locked.includes("GER") && !out.owners.includes("GER"), out);
        rec(`Germany on ${label}: ⭐ turning GER on is refused, the save posts nothing`, out.addRefused && out.posted.length === 0, out);
        const after = fs.existsSync(fp) ? fs.readFileSync(fp) : null;
        rec(`Germany on ${label}: …and Germany's file is as it was (${before ? "byte-identical" : "never copied in"})`,
          before ? !!after && after.equals(before) : after === null, { before: before && before.length, after: after && after.length });
        const ng = await bridgeRun(srv, "noguard", freshCopy(mod), "sour_loser", "GER");
        const ngFile = path.join(mod + "-copy" + copies, "history", "countries", "GER - Germany.txt");
        const ngText = fs.existsSync(ngFile) ? fs.readFileSync(ngFile, "utf8") : "";
        const grants = (ngText.replace(/#[^\n]*/g, "").match(/\bsour_loser\b/g) || []).length;
        rec(`BACK-OUT Germany on ${label}: without the guard the same click writes a second grant${before ? "" : " into a copy of Germany's whole file"}`,
          !ng.out.addRefused && grants === 2 && (before ? true : ngText.length > 50000), { grants, bytes: ngText.length, posted: ng.out.posted });
      }
    }
  } catch (e) {
    rec("HARNESS", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    if (srv) srv.stop();
    if (csrv) csrv.stop();
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  // The failures first and the count last, so the tail a runner shows always carries the count.
  if (fails.length) { console.log(""); fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
  console.log(`\n=== owner chips show the countries that start with a spirit: ${checks} checks, ${fails.length} failed ===`);
})();
