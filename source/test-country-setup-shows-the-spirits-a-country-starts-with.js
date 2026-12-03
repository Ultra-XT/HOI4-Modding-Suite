// #setup-misses-dated-spirits — COUNTRY SETUP SHOWS EVERY NATIONAL SPIRIT A COUNTRY STARTS WITH, AND WRITES NOTHING NEW.
//
// Country Setup's list (/api/history/country-spirits) reads only `add_ideas = { … }` before the first dated block. The
// base game's Germany adds its starting spirits after its 1939.1.1 block, the USA writes `add_ideas = X` and DLC checks,
// and Millennium Dawn writes every country inside its 2000.1.1 start block: the page said "No starting national spirits
// assigned." for them, while the map's Country card (/api/countries/start-ideas) showed them. (CHANGELOG.md 1.0.7 listed
// it as a known issue.)
//
// That list is also the baseline Save Details diffs against, and the spirit writer (setIdeaInHistoryText) edits only the
// first top-level `add_ideas = { … }` before the first dated block. So a fix that put the other spirits INTO the list
// would offer a Remove that answers ok and changes nothing, and an Add that grants a spirit a second time. Measured on
// scratch copies: removing vanilla GER's sour_loser answered {ok:true, unchanged:true, refWarning:""} with the file
// byte-identical; adding it wrote a second grant before the 1939.1.1 block. The fix keeps the list exactly as it was and
// sends the rest beside it (`alsoAtStart`), from the card's reader, for the page to SHOW — read-only rows, no Remove, and
// an Add of one of them is refused.
//
// Binds port 0 (the OS picks it), so it claims none. Every write stays in temp folders of this test's own: its app data
// (testlib-own-app-data.js, loaded first), and its home, game user folder, Documents, mods folder and an empty Workshop.
// The installed base game is read, read-only, through HOI4_ROOT; without it parts 2 and 4 say they were skipped, and
// parts 1 and 3 run over a stand-in game folder.
"use strict";
require("./testlib-own-app-data.js"); // FIRST: before anything of Nova's decides where its app data is
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const Module = require("module");

const GAME = "D:/SteamLibrary/steamapps/common/Hearts of Iron IV";
const HAVE_GAME = fs.existsSync(path.join(GAME, "hoi4.exe")) && fs.existsSync(path.join(GAME, "history", "countries", "GER - Germany.txt"));
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-setupspirits-"));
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
const { maskJsComments, maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");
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

function mkMod(name, files) {
  const dir = path.join(ROOT, "mods", name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "descriptor.mod"), `name="${name}"\nsupported_version="1.20.*"\n`, "utf8");
  for (const [rel, body] of Object.entries(files || {})) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    if (Buffer.isBuffer(body)) fs.writeFileSync(path.join(dir, rel), body); else fs.writeFileSync(path.join(dir, rel), body, "utf8");
  }
  return dir;
}

// Millennium Dawn's shape, written here so this part runs with or without an installed game.
const BEE = mkMod("Bee", {
  "common/bookmarks/bee.txt": "bookmarks = {\n\tbookmark = {\n\t\tname = BEE\n\t\tdate = 2000.1.1.12\n\t\tdefault = yes\n\t}\n}\n",
  "common/ideas/bee.txt": "ideas = {\n\tcountry = {\n\t\tbee_editable = { }\n\t\tbee_start_one = { }\n\t\tbee_start_two = { }\n\t\tbee_removed = { }\n\t\tbee_later = { }\n\t\tbee_maybe = { }\n\t\tbee_after_block = { }\n\t}\n\thidden_ideas = {\n\t\tbee_hidden = { }\n\t}\n\tbee_policy = {\n\t\tlaw = yes\n\t\tbee_law_a = {\n\t\t\tdefault = yes\n\t\t}\n\t\tbee_law_b = { }\n\t}\n}\n",
  "history/countries/BEE - Bee.txt": [
    "capital = 1",
    "add_ideas = {",
    "\tbee_editable",
    "}",
    "2000.1.1 = {",
    "\tadd_ideas = { bee_start_one bee_start_two bee_removed bee_hidden bee_law_b }",
    "\tif = {",
    "\t\tlimit = { has_government = democratic }",
    "\t\tadd_ideas = bee_maybe",
    "\t}",
    "\tremove_ideas = bee_removed",
    "}",
    "2010.1.1 = {",
    "\tadd_ideas = bee_later",
    "}",
    "add_ideas = bee_after_block",
    "",
  ].join("\n"),
});
const ADDON = mkMod("Addon", {});
let copies = 0;
function freshCopy(mod) {
  const dir = mod + "-copy" + (++copies);
  fs.cpSync(mod, dir, { recursive: true });
  return dir;
}
const OWNS = HAVE_GAME ? mkMod("Owns", { "history/countries/GER - Germany.txt": fs.readFileSync(path.join(GAME, "history", "countries", "GER - Germany.txt")) }) : null;

// The back-out control for the server half: server.js with the new field taken out, compiled in memory beside the
// real one (its requires resolve from this folder), so nothing is written into the tree.
function controlCreateApp() {
  const file = path.join(__dirname, "server.js");
  const raw = fs.readFileSync(file, "utf8");
  const from = ", alsoAtStart: spiritsGivenElsewhere(modPath, tag, spirits) });";
  if (raw.split(from).length !== 2) return { error: "anchor not found exactly once" };
  const m = new Module(file, module);
  m.filename = file;
  m.paths = Module._nodeModulePaths(__dirname);
  try { m._compile(raw.replace(from, () => " });"), file); } catch (e) { return { error: String(e && e.message) }; }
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
// EXACTLY the request public/country-setup.js loadCountrySpirits makes, and the one the map's Country card makes
// (public/country-card.js requests()).
const setupList = (srv, tag, mod) => { const qs = new URLSearchParams({ tag }); if (mod) qs.set("modPath", mod); return fetch(`${srv.base}/api/history/country-spirits?${qs}`).then((r) => r.json()); };
const cardIdeas = (srv, tag, mod) => fetch(srv.base + countryCard.requests(tag, mod).ideas).then((r) => r.json());

// ── The page's own functions, run in a vm with a stub DOM ─────────────────────────────────────────────────
// Each is cut out of public/country-setup.js where the CODE declares it (not a comment or a string), at its own closing
// brace, counted in text whose comments and literals are blanked (testlib-strip-comments.js jsBodyAt).
const CS_RAW = fs.readFileSync(path.join(__dirname, "public", "country-setup.js"), "utf8").replace(/\r\n/g, "\n");
function pageParts(src) {
  const lits = maskJsLiterals(src), code = maskJsComments(src);
  const fn = (name) => {
    const m = new RegExp("(?:async\\s+)?function\\s+" + name + "\\s*\\(").exec(lits);
    const body = m && jsBodyAt(lits, m.index);
    return body ? code.slice(m.index, body[1] + 1) : "";
  };
  const constant = (name) => {
    const m = new RegExp("\\bconst\\s+" + name + "\\s*=").exec(lits);
    if (!m) return "";
    for (let i = m.index, depth = 0; i < lits.length; i++) {
      const c = lits[i];
      if (c === "(" || c === "{" || c === "[") depth++;
      else if (c === ")" || c === "}" || c === "]") depth--;
      else if (c === ";" && depth === 0) return code.slice(m.index, i + 1);
    }
    return "";
  };
  return { fn, constant };
}
const PAGE_FNS = ["stripLoc", "escapeAttr", "spiritIconHtml", "loadCountrySpirits", "renderSpirits", "renderSpiritsElsewhere", "addSpirit", "setSpiritStatus", "removeSpirit", "flushStagedStartup"];
function pageScript(src) {
  const { fn, constant } = pageParts(src);
  const fns = PAGE_FNS.map((n) => [n, fn(n)]);
  const consts = ["SPIRIT_SHIELD", "spiritsChanged"].map((n) => [n, constant(n)]);
  const missing = [...fns, ...consts].filter(([, t]) => !t).map(([n]) => n);
  return {
    missing,
    text: [
      "\"use strict\";",
      // countryLoadGen: the page's generation for a country's loads (#a-mod-switch-carries-the-open-item-into-the-next-mod), which
      // loadCountrySpirits reads; nothing here picks another country, so it stays where the page starts it.
      "let currentSpirits = [], savedSpirits = [], spiritsElsewhere = [], spiritsMaybe = [], currentTechs = [], savedTechs = [], locMap = {}, picMap = {}, countryLoadGen = 0;",
      ...consts.map(([, t]) => t),
      ...fns.map(([, t]) => t),
      "globalThis.__page = { loadCountrySpirits, addSpirit, removeSpirit, flushStagedStartup, get current() { return currentSpirits; }, get saved() { return savedSpirits; } };",
    ].join("\n"),
  };
}
function makeEl() {
  const el = { className: "", textContent: "", style: { cssText: "" }, children: [], dataset: {}, _html: "" };
  Object.defineProperty(el, "innerHTML", { get() { return el._html; }, set(v) { el._html = String(v); el.children = []; } });
  el.appendChild = (c) => { el.children.push(c); return c; };
  el.querySelectorAll = (sel) => sel !== ".cs-spirit-remove" ? [] : el.children.flatMap((ch) =>
    [...String(ch._html || "").matchAll(/<button class="cs-spirit-remove" data-id="([^"]*)"/g)].map((m) => ({ dataset: { id: m[1] }, addEventListener() {} })));
  return el;
}
// `answer(url, opts)` stands in for the server; every request the page sends, other than the list itself, is recorded.
function openPage(src, tag, mod, answer) {
  const sent = [];
  const alerts = [];
  let dirty = 0;
  const list = makeEl();
  const ctx = {
    console, URLSearchParams,
    document: { createElement: () => makeEl(), getElementById: () => null },
    spiritsList: list, spiritCountEl: makeEl(), filePath: makeEl(), fileStatus: makeEl(), fileBar: { style: {} }, addInput: { value: "" },
    getActiveModPath: () => mod, selectedTag: tag,
    nbAlert: (m) => alerts.push(String(m)), csMarkDirty: () => { dirty++; }, saveCountryTechs: async () => true,
    fetch: async (url, opts) => {
      if (!String(url).startsWith("/api/history/country-spirits")) sent.push(opts && opts.body ? JSON.parse(opts.body) : { url: String(url) });
      return answer(String(url), opts);
    },
  };
  vm.createContext(ctx);
  const script = pageScript(src);
  vm.runInContext(script.text, ctx);
  const rows = () => list.children.filter((c) => /cs-spirit-row/.test(c.className));
  const idOf = (r) => (/<div class="cs-spirit-id">([^<]*)<\/div>/.exec(r._html) || [])[1];
  return {
    page: ctx.__page, sent, alerts, dirty: () => dirty, missing: script.missing,
    shownIds: () => rows().map(idOf),
    maybeIds: () => rows().filter((r) => /only if a condition Nova cannot judge holds/.test(r._html)).map(idOf),
    removeIds: () => list.querySelectorAll(".cs-spirit-remove").map((b) => b.dataset.id),
    emptyNote: () => /No starting national spirits assigned/.test(list._html),
    count: () => ctx.spiritCountEl.textContent,
  };
}
const NAIVE_FROM = "      currentSpirits = data.spirits || [];\n";
const GUARD_LINE = /\n    if \(spiritsElsewhere\.includes\(spiritId\)\)[^\n]*\n/;
const VARIANTS = {
  fix: CS_RAW,
  // The naive fix: the spirits given elsewhere become part of the list the page edits and diffs against.
  naive: CS_RAW.replace(NAIVE_FROM, () => "      currentSpirits = [...(data.spirits || []), ...(((data.alsoAtStart || {}).granted) || [])];\n"),
  // The fix without its Add guard.
  noguard: CS_RAW.replace(GUARD_LINE, "\n"),
};

// What one variant of the page does with one country, against the live server.
async function pageChecks(srv, variant, tag, mod) {
  const P = openPage(VARIANTS[variant], tag, mod, (url, opts) => fetch(srv.base + url, opts));
  await P.page.loadCountrySpirits(tag);
  const data = await setupList(srv, tag, mod);
  const granted = (data.alsoAtStart && data.alsoAtStart.granted) || [];
  const maybe = (data.alsoAtStart && data.alsoAtStart.maybe) || [];
  const out = { granted, maybe, missing: P.missing };
  out.baseline = JSON.stringify(P.page.saved) === JSON.stringify(data.spirits) && JSON.stringify(P.page.current) === JSON.stringify(data.spirits);
  out.shown = granted.length > 0 && granted.every((id) => P.shownIds().includes(id));
  out.maybeShownAsMaybe = maybe.every((id) => P.maybeIds().includes(id));
  out.noRemoveOnReadOnly = P.removeIds().every((id) => (data.spirits || []).includes(id));
  out.notEmpty = !P.emptyNote();
  out.count = P.count();
  await P.page.flushStagedStartup();
  out.unchangedSendsNothing = P.sent.length === 0;
  if (granted.length) {
    const d0 = P.dirty(), n0 = P.page.current.length, a0 = P.alerts.length;
    P.page.addSpirit(granted[0]);
    await P.page.flushStagedStartup();
    out.addRefused = P.page.current.length === n0 && P.dirty() === d0 && P.sent.length === 0;
    out.addSaidWhy = P.alerts.length === a0 + 1 && /already given at game start/.test(P.alerts[P.alerts.length - 1] || "");
  }
  // Whatever the page offers, a request naming a read-only spirit must never leave it.
  for (const id of P.removeIds()) if (granted.includes(id)) P.page.removeSpirit(id);
  await P.page.flushStagedStartup();
  out.neverSendsAReadOnlySpirit = !P.sent.some((b) => b && granted.includes(b.itemId));
  return out;
}

(async () => {
  let srv = null;
  try {
    srv = await listen(createApp);

    console.log("\n[1] Millennium Dawn's shape: the start block, a later block, a removal, a law, a hidden idea, a condition");
    {
      const r = await setupList(srv, "BEE", BEE);
      rec("the list the page edits is still the top-level block before the first dated one", JSON.stringify(r.spirits) === JSON.stringify(["bee_editable"]), r.spirits);
      const a = r.alsoAtStart || {};
      rec("⭐ the spirits given in the 2000.1.1 start block, and the brace-less one after it, are sent beside it",
        same(a.granted, ["bee_after_block", "bee_start_one", "bee_start_two"]), a);
      rec("…a spirit behind a condition Nova cannot judge is sent apart, as maybe", same(a.maybe, ["bee_maybe"]), a);
      rec("…and not the law, the hidden idea, the one removed again, the 2010 one, or one already in the list",
        !["bee_law_b", "bee_hidden", "bee_removed", "bee_later", "bee_editable"].some((id) => (a.granted || []).includes(id) || (a.maybe || []).includes(id)), a);
      rec("…with the start date it was judged at", !!a.startDate && a.startDate.year === 2000, a.startDate);
    }

    console.log("\n[2] the base game, every country (derived from its history folder)");
    if (!HAVE_GAME) {
      console.log("  SKIP — the base game is not installed at " + GAME + ", so parts 2 and 4 did not run");
    } else {
      const tags = [...new Set(fs.readdirSync(path.join(GAME, "history", "countries")).filter((f) => /\.txt$/i.test(f)).map((f) => f.slice(0, 3).toUpperCase()))];
      const notShown = [], overlap = [], notAnswered = [];
      let gaining = 0;
      const listed = {};
      for (const tag of tags) {
        const [s, c] = await Promise.all([setupList(srv, tag, ADDON), cardIdeas(srv, tag, ADDON)]);
        listed[tag] = s.spirits;
        if (!s.alsoAtStart) notAnswered.push(tag);
        const a = s.alsoAtStart || {};
        const shown = new Set([...(s.spirits || []), ...(a.granted || [])]);
        for (const sp of c.spirits || []) if (sp.known !== false && !shown.has(sp.id)) notShown.push(tag + ":" + sp.id);
        for (const id of [...(a.granted || []), ...(a.maybe || [])]) if ((s.spirits || []).includes(id)) overlap.push(tag + ":" + id);
        if ((a.granted || []).length) gaining++;
      }
      rec(`every country's list carries the field (${tags.length} countries)`, notAnswered.length === 0, notAnswered.slice(0, 12));
      rec(`⭐⭐ every national spirit the Country card shows is on the page, for all ${tags.length} countries`, notShown.length === 0, notShown.slice(0, 12));
      rec("…none is sent twice (in the list AND beside it)", overlap.length === 0, overlap.slice(0, 12));
      rec("…and the gap was real: some countries gain spirits (measured 34 of 364 on 1.20)", gaining >= 20, gaining);
      const ger = await setupList(srv, "GER", ADDON);
      rec("Germany: its four starting spirits, written after the 1939.1.1 block",
        ["sour_loser", "GER_mefo_bills_1936_fake_ns", "GER_army_1936_fake_ns", "GER_airforce_fake_ns"].every((id) => ((ger.alsoAtStart || {}).granted || []).includes(id)), ger.alsoAtStart);
      rec("…and none of its three laws", !["partial_economic_mobilisation", "limited_exports", "limited_conscription"].some((id) => ((ger.alsoAtStart || {}).granted || []).includes(id)), ger.alsoAtStart);
      const usa = await setupList(srv, "USA", ADDON);
      rec("the USA: `add_ideas = X`, DLC checks and after-the-block spirits",
        ["USA_monroe_doctrine_enforcer", "bureau_of_ordnance_spirit", "great_depression"].every((id) => ((usa.alsoAtStart || {}).granted || []).includes(id)), usa.alsoAtStart);

      // ⭐ THE LIST THE PAGE EDITS IS BYTE-FOR-BYTE WHAT IT WAS: compared with a server that has the change backed out.
      const ctl = controlCreateApp();
      if (ctl.error) rec("the back-out server was built", false, ctl.error);
      else {
        const csrv = await listen(ctl.createApp);
        try {
          const changed = [];
          for (const tag of tags) { const s = await setupList(csrv, tag, ADDON); if (JSON.stringify(s.spirits) !== JSON.stringify(listed[tag])) changed.push(tag); }
          rec("⭐⭐ the list the page edits and diffs against is identical to the unfixed server's, for every country", changed.length === 0, changed.slice(0, 12));
          const cger = await setupList(csrv, "GER", ADDON);
          rec("BACK-OUT: without the change Germany's starting spirits are not sent (the check above bites)", !cger.alsoAtStart && (cger.spirits || []).length === 0, cger);
          const cbee = await setupList(csrv, "BEE", BEE);
          rec("BACK-OUT: …nor the start block's", !cbee.alsoAtStart && JSON.stringify(cbee.spirits) === JSON.stringify(["bee_editable"]), cbee);
        } finally { csrv.stop(); }
      }
    }

    console.log("\n[3] the page: shows them read-only, sends nothing it did not send before");
    rec("the naive back-out variant of the page differs from the page (its anchor was found)", VARIANTS.naive !== VARIANTS.fix, NAIVE_FROM);
    rec("the no-guard back-out variant of the page differs from the page (its anchor was found)", VARIANTS.noguard !== VARIANTS.fix, String(GUARD_LINE));
    for (const [tag, mod, label, expectGranted] of [
      ["BEE", BEE, "Bee (start block)", ["bee_start_one"]],
      ...(HAVE_GAME ? [["GER", ADDON, "Germany (inherited)", ["sour_loser"]]] : []),
    ]) {
      const out = await pageChecks(srv, "fix", tag, mod);
      rec(`${label}: every page function this drives was found in public/country-setup.js`, out.missing.length === 0, out.missing);
      rec(`${label}: the server sends the spirits given elsewhere`, expectGranted.every((id) => out.granted.includes(id)), out.granted);
      rec(`${label}: the baseline Save diffs against is the server's list, exactly`, out.baseline, out);
      rec(`${label}: ⭐ every spirit given elsewhere is drawn`, out.shown, out);
      rec(`${label}: …and one behind a condition is drawn as such`, out.maybeShownAsMaybe, out);
      rec(`${label}: ⭐ …with no ✕ Remove`, out.noRemoveOnReadOnly, out);
      rec(`${label}: the list does not say there are none`, out.notEmpty, out);
      rec(`${label}: the count says how many are set elsewhere`, out.count.includes(`(+${out.granted.length + out.maybe.length} set elsewhere in the file)`), out.count);
      rec(`${label}: Save with nothing changed sends nothing`, out.unchangedSendsNothing, out);
      rec(`${label}: ⭐ adding a spirit given elsewhere is refused, and nothing is sent`, out.addRefused === true, out);
      rec(`${label}: …and the page says why`, out.addSaidWhy === true, out);
      rec(`${label}: no request ever names a read-only spirit`, out.neverSendsAReadOnlySpirit, out);
      // The broken variants may write, so each gets a copy of the mod of its own.
      const naive = await pageChecks(srv, "naive", tag, freshCopy(mod));
      rec(`BACK-OUT ${label}: the naive merge is caught (baseline / Remove / request)`, !naive.baseline && !naive.noRemoveOnReadOnly && !naive.neverSendsAReadOnlySpirit, naive);
      const ng = await pageChecks(srv, "noguard", tag, freshCopy(mod));
      rec(`BACK-OUT ${label}: without the Add guard, the add goes through (the refusal check bites)`, ng.addRefused === false, ng);
    }

    console.log("\n[4] a real write: the page adds one spirit to a mod that owns a copy of Germany");
    if (!HAVE_GAME) {
      console.log("  SKIP — the base game is not installed at " + GAME + ", so there is no Germany to copy");
    } else {
      const fp = path.join(OWNS, "history", "countries", "GER - Germany.txt");
      const before = fs.readFileSync(fp, "utf8");
      const P = openPage(VARIANTS.fix, "GER", OWNS, (url, opts) => fetch(srv.base + url, opts));
      await P.page.loadCountrySpirits("GER");
      await P.page.flushStagedStartup();
      rec("Save with nothing changed leaves the file byte-identical", fs.readFileSync(fp, "utf8") === before, "the file moved");
      P.page.addSpirit("sour_loser");
      await P.page.flushStagedStartup();
      rec("adding sour_loser (given after the 1939.1.1 block) writes nothing", fs.readFileSync(fp, "utf8") === before && P.sent.length === 0, P.sent);
      P.page.addSpirit("nova_probe_new_spirit");
      await P.page.flushStagedStartup();
      const after = fs.readFileSync(fp, "utf8");
      rec("a new spirit is one request", P.sent.length === 1 && P.sent[0].itemId === "nova_probe_new_spirit" && P.sent[0].active === true, P.sent);
      const eol = before.indexOf("\r\n") !== -1 ? "\r\n" : "\n";
      const inserted = ["add_ideas = {", "\tnova_probe_new_spirit", "}", "", ""].join(eol);
      rec("…which inserts one block, and every other byte of the file is as it was", after !== before && after.replace(inserted, "") === before,
        { added: after.length - before.length });
      rec("…and sour_loser is still granted exactly as often as before", (after.match(/\bsour_loser\b/g) || []).length === (before.match(/\bsour_loser\b/g) || []).length, null);
    }
  } catch (e) {
    rec("HARNESS", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    if (srv) srv.stop();
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  // The failures first and the count last, so the tail a runner shows always carries the count.
  if (fails.length) { console.log(""); fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
  console.log(`\n=== country setup shows the spirits a country starts with: ${checks} checks, ${fails.length} failed ===`);
})();
