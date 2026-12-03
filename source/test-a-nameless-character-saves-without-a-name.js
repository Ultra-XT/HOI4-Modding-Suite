// #nameless-character-cannot-be-saved — A CHARACTER THE BASE GAME LEAVES NAMELESS COULD NOT BE SAVED, AND A NAME WOULD
// HAVE BEEN INVENTED FOR IT.
//
// The base game ships characters with no name on purpose. ENG.txt's fifteen communist ministers sit under
// "# Communist ministers, intentionally without loc so they are randomized", and a nameless advisor is shown in game by
// its trait. The Character maker opens one with an empty Name box, and its Save stopped at "⛔ Name required" before
// sending anything, so not even a trait or a cost could be changed. Lifting only that check would have been worse: the
// server took an empty name as the token, wrote `name = <token>` into the block and ` <token>:0 "<token>"` into
// custom_characters_l_english.yml, and the minister would have shown his raw id.
//
// Now the page asks a name only of a new character, a country leader, and one that loaded with a name; and a save with
// no name and no name form of the author's own writes no localisation line and leaves the block's `name` as it was:
// none if it had none, `name = <token>` (or `name = "<token>"`) if it had that.
//
// Pinned by running the page's own loadChar, collect and save (cut out of public/characters.js) in a vm against the
// real server, on fixtures of the base game's shape and, where the game is installed, on its own ENG.txt (copied
// read-only into the test's mod) and on its minister inherited from the game layer. Back-out controls: the page with
// the old rule (a variant of its source, in memory) and the server without the new rule (compiled in memory), so no
// patched copy of either is written into the tree.
//
// Binds port 0 (the OS picks it), so it claims none. Its app data (testlib-own-app-data.js, loaded first), home, game
// user folder, Documents, mods folder, an empty Workshop and a stand-in game folder are temp folders of its own; the
// installed game is only read. Saves are paced, so no file is rewritten in quick succession.
"use strict";
require("./testlib-own-app-data.js"); // FIRST: before anything of Nova's decides where its app data is
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const Module = require("module");

const GAME = "D:/SteamLibrary/steamapps/common/Hearts of Iron IV";
const GAME_ENG = path.join(GAME, "common", "characters", "ENG.txt");
const HAVE_GAME = fs.existsSync(path.join(GAME, "hoi4.exe")) && fs.existsSync(GAME_ENG);
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-nameless-"));
const STAND_IN = path.join(ROOT, "game");
Object.assign(process.env, {
  NOVA_HOME_DIR: path.join(ROOT, "home"), HOI4_USER_DIR: path.join(ROOT, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(ROOT, "Documents"),
  HOI4_MODS_ROOT: path.join(ROOT, "mods"), HOI4_WORKSHOP_ROOT: path.join(ROOT, "workshop"),
  HOI4_ROOT: HAVE_GAME ? GAME : STAND_IN, NOVA_TEST_GAME_DETECTION: "off",
});
for (const d of ["home", "hoi4-user", "Documents", "mods", "workshop", "game"]) fs.mkdirSync(path.join(ROOT, d), { recursive: true });
fs.writeFileSync(path.join(STAND_IN, "hoi4.exe"), "a stand-in, not the game");
const { createApp } = require("./server.js");
const { maskJsComments, maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  const why = detail == null ? "" : (typeof detail === "string" ? detail : JSON.stringify(detail));
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || !why ? "" : "   -> " + why.slice(0, 700)));
  // The detail goes into the closing list too, which is the part of the output a runner shows.
  if (!ok) fails.push(label + (why ? "  -> " + why.replace(/\s+/g, " ").slice(0, 200) : ""));
};
const breathe = () => new Promise((r) => setTimeout(r, 250));

// The base game's shapes: a nameless advisor (the randomised minister), one whose block says `name = <its token>`, and
// one with a name of its own.
const FIXTURE = [
  "characters = {",
  "\tNUA_random_minister_1 = {",
  "\t\tportraits = { army = { small = \"GFX_idea_generic_army_europe_5\" } }",
  "\t\tadvisor = {",
  "\t\t\tcost = 100",
  "\t\t\tslot = theorist",
  "\t\t\tidea_token = NUA_random_minister_1",
  "\t\t\tallowed = { original_tag = NUA }",
  "\t\t\ttraits = { little_rocket_man }",
  "\t\t}",
  "\t}",
  "\tNUA_bare_name = {",
  "\t\tname = NUA_bare_name",
  "\t\tadvisor = {",
  "\t\t\tcost = 100",
  "\t\t\tslot = political_advisor",
  "\t\t\tidea_token = NUA_bare_name",
  "\t\t\ttraits = { silent_workhorse }",
  "\t\t}",
  "\t}",
  // …one that quotes its own token as its name, which names nothing more than no name does…
  "\tNUA_quoted_token = {",
  "\t\tname = \"NUA_quoted_token\"",
  "\t\tadvisor = {",
  "\t\t\tcost = 100",
  "\t\t\tslot = political_advisor",
  "\t\t\tidea_token = NUA_quoted_token",
  "\t\t\ttraits = { silent_workhorse }",
  "\t\t}",
  "\t}",
  "\tNUA_named = {",
  "\t\tname = \"Nua Named\"",
  "\t\tadvisor = {",
  "\t\t\tcost = 100",
  "\t\t\tslot = political_advisor",
  "\t\t\tidea_token = NUA_named",
  "\t\t\ttraits = { silent_workhorse }",
  "\t\t}",
  "\t}",
  "}",
  "",
].join("\n");
let seq = 0;
function mkMod(files) {
  const dir = path.join(ROOT, "mods", "m" + (++seq));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "descriptor.mod"), 'name="m"\nsupported_version="1.20.*"\n', "utf8");
  for (const [rel, body] of Object.entries(files || {})) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    if (Buffer.isBuffer(body)) fs.writeFileSync(path.join(dir, rel), body); else fs.writeFileSync(path.join(dir, rel), body, "utf8");
  }
  return dir;
}
// Every localisation line in the mod that defines `key`.
function locLinesFor(mod, key) {
  const out = [];
  const walk = (d) => { for (const e of (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }) : [])) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.yml$/i.test(e.name)) for (const l of fs.readFileSync(p, "utf8").split(/\r?\n/)) if (new RegExp(`^\\s*${key}:`).test(l)) out.push(e.name + ": " + l.trim());
  } };
  walk(path.join(mod, "localisation"));
  return out;
}
// A character's block as written, from its key to its closing brace.
function blockOf(text, token) {
  const m = new RegExp(`(^|\\n)[ \\t]*${token}[ \\t]*=[ \\t]*\\{`).exec(text);
  if (!m) return "";
  const open = text.indexOf("{", m.index + m[1].length);
  for (let i = open, d = 0; i < text.length; i++) { if (text[i] === "{") d++; else if (text[i] === "}" && --d === 0) return text.slice(m.index + m[1].length, i + 1); }
  return "";
}
const hasNameLine = (blk) => /(^|\n)[ \t]*name[ \t]*=/.test(blk.replace(/#[^\n]*/g, ""));

// ── The page's own functions, run in a vm with a stub DOM ─────────────────────────────────────────────────
const CH_RAW = fs.readFileSync(path.join(__dirname, "public", "characters.js"), "utf8").replace(/\r\n/g, "\n");
function fnText(src, name) {
  const lits = maskJsLiterals(src), code = maskJsComments(src);
  const m = new RegExp("(?:async\\s+)?function\\s+" + name + "\\s*\\(").exec(lits);
  const body = m && jsBodyAt(lits, m.index);
  return body ? code.slice(m.index, body[1] + 1) : "";
}
const PAGE_FNS = ["unescapeLocForEdit", "setRole", "loadChar", "collect", "save"];
const OLD_RULE_FROM = "if (!body.name && (!loadedToken || body.roleLeader || loadedWithName)) {";
const VARIANTS = { fix: CH_RAW, oldRule: CH_RAW.split(OLD_RULE_FROM).join("if (!body.name) {") };
function openPage(src, mod, srvBase) {
  const els = {};
  // `options` and `appendChild`: loadChar gives a select an option for a slot it does not list
  // (#a-character-save-that-changes-nothing-writes-nothing), so a select here has to have options to look through.
  const el = (id) => els[id] || (els[id] = {
    id, value: "", checked: false, textContent: "", style: {}, focus() {}, dispatchEvent() {},
    classList: { add() {}, remove() {}, toggle() {} },
    options: [], appendChild(o) { this.options.push(o); return o; },
  });
  const sent = [];
  const fns = PAGE_FNS.map((n) => [n, fnText(src, n)]);
  const ctx = {
    console, window: {}, document: { querySelectorAll: () => [], createElement: () => ({ value: "", textContent: "" }) },
    fetch: async (url, opts) => { sent.push(opts && opts.body ? JSON.parse(opts.body) : { url: String(url) }); return fetch(srvBase + url, opts); },
  };
  vm.createContext(ctx);
  vm.runInContext([
    "\"use strict\";",
    "const $ = (id) => __el(id);",
    "let allFiles = [], editingFile = null, loadedToken = null, loadedWithName = false, carriedNavyPortraits = { large: \"\", small: \"\" };",
    "let loadedRoles = null, loadedInstances = [], loadedInstanceIndex = 0, recruitRefresh = null, chUnsaved = null;",
    "const expandedFolders = new Set();",
    "function modPath() { return __mod; }",
    "function renderInstancePicker() {} function updateGeneralStatLabels() {} function updateLivePreview() {} async function loadList() {}",
    ...fns.map(([, t]) => t),
    "globalThis.__page = { loadChar, save, get loadedWithName() { return loadedWithName; } };",
  ].join("\n"), Object.assign(ctx, { __el: el, __mod: mod }));
  return { page: ctx.__page, el, sent, missing: fns.filter(([, t]) => !t).map(([n]) => n), status: () => el("charStatus").textContent };
}

// Back-out controls for the server half: server.js with the new rule taken out (or only its quoted-token half),
// compiled in memory beside the real one.
const RULE = "      const keepNameAsLoaded = !String(b.name || \"\").trim() && !instanceLocKey\n" +
  "        && (!authoredNameForm || (authoredNameForm.kind === \"key\" && authoredNameForm.key === token));\n";
// …and the localisation writer's own later guard, which since #a-character-save-that-changes-nothing-writes-nothing also
// declines to write a key nothing defines as its own text (` <token>:0 "<token>"`). Taken out with the rule, or these
// controls could not show the line this rule keeps from being written.
const KEY_AS_ITSELF = ["if (inherited === undefined ? name !== locKey : !locTextUnchanged(inherited, name, { resolve: charShown })) {",
  "if (inherited === undefined || !locTextUnchanged(inherited, name, { resolve: charShown })) {"];
function controlCreateApp(to) {
  const file = path.join(__dirname, "server.js");
  const raw = fs.readFileSync(file, "utf8");
  const wasCrlf = raw.includes("\r\n");
  const out = wasCrlf ? raw.replace(/\r\n/g, "\n") : raw;
  const from = RULE;
  if (out.split(from).length !== 2) return { error: "anchor not found exactly once" };
  if (out.split(KEY_AS_ITSELF[0]).length !== 2) return { error: "localisation guard anchor not found exactly once" };
  const patched = out.replace(from, () => to).replace(KEY_AS_ITSELF[0], () => KEY_AS_ITSELF[1]);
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
// EXACTLY the request public/characters.js loadList makes.
const listOf = (srv, mod) => fetch(`${srv.base}/api/characters/list?modPath=${encodeURIComponent(mod)}&includeBaseMod=1`).then((r) => r.json());
async function findChar(srv, mod, token) {
  const l = await listOf(srv, mod);
  for (const f of (l.files || [])) { const c = (f.characters || []).find((x) => x.token === token); if (c) return { c, file: f.file, own: true }; }
  for (const f of (l.baseModFiles || [])) { const c = (f.characters || []).find((x) => x.token === token); if (c) return { c: { ...c, file: f.file }, file: f.file, own: false }; }
  return null;
}
// Open `token` on the page, optionally change the advisor's cost, and press Save.
async function openAndSave(srv, variant, mod, token, cost) {
  const hit = await findChar(srv, mod, token);
  if (!hit) return { error: "not listed: " + token };
  const P = openPage(VARIANTS[variant], mod, srv.base);
  P.page.loadChar(hit.c, hit.file);
  const nameShown = P.el("chName").value;
  const loadedWithName = P.page.loadedWithName;
  if (cost != null) P.el("advisorCost").value = String(cost);
  await breathe();
  await P.page.save();
  return { P, hit, nameShown, loadedWithName, saves: P.sent.filter((b) => b && b.token === token) };
}

(async () => {
  let srv = null;
  try {
    srv = await listen(createApp);
    const P0 = openPage(VARIANTS.fix, "", srv.base);
    rec("every page function this drives was found in public/characters.js", P0.missing.length === 0, P0.missing);
    rec("the old-rule back-out variant differs from the page (its anchor was found)", VARIANTS.oldRule !== VARIANTS.fix, OLD_RULE_FROM);

    console.log("\n[1] a nameless advisor (the base game's randomised minister): open, change nothing, Save");
    const FILE = "common/characters/NUA.txt";
    {
      const mod = mkMod({ [FILE]: FIXTURE });
      const fp = path.join(mod, FILE);
      const r = await openAndSave(srv, "fix", mod, "NUA_random_minister_1", null);
      rec("the Name box opens empty, and the page knows it loaded without a name", r.nameShown === "" && r.loadedWithName === false, r);
      rec("⭐ Save is sent, not refused", r.saves.length === 1 && !/Name required/.test(r.P.status()), r.P.status());
      rec("…with an empty name, as the box says", r.saves[0] && r.saves[0].name === "", r.saves[0]);
      rec("…and it is saved", /^✓ Saved/.test(r.P.status()), r.P.status());
      rec("…the file is byte-identical", fs.readFileSync(fp, "utf8") === FIXTURE, fs.readFileSync(fp, "utf8"));
      rec("…and no localisation line names the minister", locLinesFor(mod, "NUA_random_minister_1").length === 0, locLinesFor(mod, "NUA_random_minister_1"));
    }

    console.log("\n[2] the same minister with a real edit (its cost)");
    {
      const mod = mkMod({ [FILE]: FIXTURE });
      const fp = path.join(mod, FILE);
      const r = await openAndSave(srv, "fix", mod, "NUA_random_minister_1", 150);
      const blk = blockOf(fs.readFileSync(fp, "utf8"), "NUA_random_minister_1");
      rec("the edit is saved", r.saves.length === 1 && /cost = 150/.test(blk), { status: r.P.status(), blk });
      rec("⭐ the block is given no `name`", !hasNameLine(blk), blk);
      rec("⭐ and no localisation line names him (none says his name is his id)", locLinesFor(mod, "NUA_random_minister_1").length === 0, locLinesFor(mod, "NUA_random_minister_1"));
      rec("…his trait, slot, gate and portrait are still there", /little_rocket_man/.test(blk) && /slot = theorist/.test(blk) && /original_tag = NUA/.test(blk) && /GFX_idea_generic_army_europe_5/.test(blk), blk);
      rec("…and the characters beside him are untouched", blockOf(fs.readFileSync(fp, "utf8"), "NUA_bare_name") === blockOf(FIXTURE, "NUA_bare_name")
        && blockOf(fs.readFileSync(fp, "utf8"), "NUA_named") === blockOf(FIXTURE, "NUA_named"), null);
    }

    console.log("\n[3] a block that says `name = <its token>`: the statement stays as it was");
    {
      const mod = mkMod({ [FILE]: FIXTURE });
      const fp = path.join(mod, FILE);
      const r = await openAndSave(srv, "fix", mod, "NUA_bare_name", 150);
      const blk = blockOf(fs.readFileSync(fp, "utf8"), "NUA_bare_name");
      rec("the Name box opens empty (a name that is the token counts as none)", r.nameShown === "" && r.saves.length === 1, r.P.status());
      rec("⭐ `name = NUA_bare_name` is still there, once", (blk.match(/\bname = NUA_bare_name\b/g) || []).length === 1 && /cost = 150/.test(blk), blk);
      rec("…and no localisation line is written for it", locLinesFor(mod, "NUA_bare_name").length === 0, locLinesFor(mod, "NUA_bare_name"));
    }
    {
      const mod = mkMod({ [FILE]: FIXTURE });
      const fp = path.join(mod, FILE);
      const r = await openAndSave(srv, "fix", mod, "NUA_quoted_token", 150);
      const blk = blockOf(fs.readFileSync(fp, "utf8"), "NUA_quoted_token");
      rec("a block that says `name = \"<its token>\"` opens nameless too, and saves", r.nameShown === "" && r.saves.length === 1 && /cost = 150/.test(blk), { status: r.P.status(), blk });
      rec("⭐ …keeping `name = \"NUA_quoted_token\"` as written, once, and writing no localisation line for it",
        (blk.match(/\bname = "NUA_quoted_token"/g) || []).length === 1 && locLinesFor(mod, "NUA_quoted_token").length === 0, { blk, loc: locLinesFor(mod, "NUA_quoted_token") });
    }

    console.log("\n[4] where a name is still required");
    {
      const mod = mkMod({ [FILE]: FIXTURE });
      const fp = path.join(mod, FILE);
      // One that loaded with a name, and the box cleared.
      const hit = await findChar(srv, mod, "NUA_named");
      const P = openPage(VARIANTS.fix, mod, srv.base);
      P.page.loadChar(hit.c, hit.file);
      rec("a character with a name opens with it", P.el("chName").value === "Nua Named" && P.page.loadedWithName === true, P.el("chName").value);
      P.el("chName").value = "";
      await P.page.save();
      rec("⭐ …and with the box cleared, Save is refused before anything is sent", P.sent.length === 0 && /Name required/.test(P.status()), P.status());
      // A country leader with no name.
      const P2 = openPage(VARIANTS.fix, mod, srv.base);
      P2.page.loadChar((await findChar(srv, mod, "NUA_random_minister_1")).c, hit.file);
      P2.el("roleLeader").checked = true;
      await P2.page.save();
      rec("⭐ a nameless character made a country leader is refused (it would be named after its token, the country tag)", P2.sent.length === 0 && /Name required/.test(P2.status()), P2.status());
      // A new character: newChar leaves loadedToken null, which is what the rule reads.
      const P3 = openPage(VARIANTS.fix, mod, srv.base);
      P3.el("chToken").value = "NUA_brand_new";
      P3.el("roleAdvisor").checked = true;
      await P3.page.save();
      rec("⭐ a new character with no name is refused", P3.sent.length === 0 && /Name required/.test(P3.status()), P3.status());
      rec("…and the file was never written", fs.readFileSync(fp, "utf8") === FIXTURE, null);
    }

    console.log("\n[5] the base game's own ENG.txt, copied into a mod");
    if (!HAVE_GAME) console.log("  SKIP — the base game is not installed at " + GAME + ", so its ministers were not tried");
    else {
      const ENG = fs.readFileSync(GAME_ENG);
      const mod = mkMod({ [FILE.replace("NUA", "ENG")]: ENG });
      const fp = path.join(mod, "common", "characters", "ENG.txt");
      const l = await listOf(srv, mod);
      const own = ((l.files || []).find((f) => f.file === "ENG.txt") || {}).characters || [];
      const ministers = own.filter((c) => /^ENG_random_communist_minister_\d+$/.test(c.token));
      rec(`its fifteen randomised ministers are listed, every one with no name of its own (${ministers.length})`, ministers.length === 15 && ministers.every((c) => !c.name || c.name === c.token), ministers.map((c) => c.name));
      const r0 = await openAndSave(srv, "fix", mod, "ENG_random_communist_minister_14", null);
      rec("⭐ ENG_random_communist_minister_14 saves with nothing changed, and the file is byte-identical", r0.saves.length === 1 && /^✓ Saved/.test(r0.P.status()) && Buffer.compare(fs.readFileSync(fp), ENG) === 0, r0.P.status());
      // The edit in a copy of its own, so no file is written twice.
      const modB = mkMod({ [FILE.replace("NUA", "ENG")]: ENG });
      const r1 = await openAndSave(srv, "fix", modB, "ENG_random_communist_minister_14", 150);
      const after = fs.readFileSync(path.join(modB, "common", "characters", "ENG.txt"), "utf8");
      const blk = blockOf(after, "ENG_random_communist_minister_14");
      rec("⭐ …and with its cost changed: saved, no `name`, and no localisation line", /^✓ Saved/.test(r1.P.status()) && /cost = 150/.test(blk) && !hasNameLine(blk)
        && locLinesFor(modB, "ENG_random_communist_minister_14").length === 0, { status: r1.P.status(), blk, loc: locLinesFor(modB, "ENG_random_communist_minister_14") });
      rec("…its research bonus, visible and allowed gates and trait are carried", /rocketry = 0\.050/.test(blk) && /ENG_trade_unions_demand_minister_appointment_14/.test(blk) && /original_tag = ENG/.test(blk) && /little_rocket_man/.test(blk), blk);
      rec("…and the other fourteen are untouched", ministers.filter((c) => c.token !== "ENG_random_communist_minister_14").every((c) => blockOf(after, c.token) === blockOf(ENG.toString("utf8"), c.token)), null);

      console.log("\n[6] the same minister inherited from the game, saved into a mod that has no ENG.txt");
      const mod2 = mkMod({});
      const r2 = await openAndSave(srv, "fix", mod2, "ENG_random_communist_minister_14", 150);
      const written = r2.saves.length === 1 && /^✓ Saved/.test(r2.P.status());
      const outFile = written ? path.join(mod2, "common", "characters", String((/Saved to (.+)$/.exec(r2.P.status()) || [])[1] || "").replace(/^common\/characters\//, "")) : "";
      const blk2 = outFile && fs.existsSync(outFile) ? blockOf(fs.readFileSync(outFile, "utf8"), "ENG_random_communist_minister_14") : "";
      rec("it is listed from the game, opens nameless, and saves", !!r2.hit && r2.hit.own === false && r2.nameShown === "" && written, { status: r2.P && r2.P.status() });
      rec("⭐ the mod's copy has no `name` and no localisation line", !!blk2 && !hasNameLine(blk2) && locLinesFor(mod2, "ENG_random_communist_minister_14").length === 0,
        { blk2, loc: locLinesFor(mod2, "ENG_random_communist_minister_14") });
    }

    console.log("\n[back-out] the page with the old rule refuses the nameless minister");
    {
      const mod = mkMod({ [FILE]: FIXTURE });
      const r = await openAndSave(srv, "oldRule", mod, "NUA_random_minister_1", 150);
      rec("BACK-OUT: nothing is sent and the status says Name required (the check in [1] bites)", r.saves.length === 0 && /Name required/.test(r.P.status()), r.P.status());
    }
    srv.stop(); srv = null;

    console.log("\n[back-out] the server without the new rule names the minister after his id");
    {
      const ctl = controlCreateApp("      const keepNameAsLoaded = false;\n");
      if (ctl.error) rec("the back-out server was built", false, ctl.error);
      else {
        const csrv = await listen(ctl.createApp);
        try {
          const mod = mkMod({ [FILE]: FIXTURE });
          const fp = path.join(mod, FILE);
          const r = await openAndSave(csrv, "fix", mod, "NUA_random_minister_1", 150);
          const blk = blockOf(fs.readFileSync(fp, "utf8"), "NUA_random_minister_1");
          rec("BACK-OUT: the save still goes through (the control is not just broken)", r.saves.length === 1 && /cost = 150/.test(blk), r.P.status());
          rec("BACK-OUT: …and it writes `name = <token>` and a localisation line saying so (the checks in [2] bite)",
            hasNameLine(blk) && locLinesFor(mod, "NUA_random_minister_1").some((l) => /NUA_random_minister_1:0 "NUA_random_minister_1"/.test(l)),
            { blk, loc: locLinesFor(mod, "NUA_random_minister_1") });
        } finally { csrv.stop(); }
      }
    }
    console.log("\n[back-out] the server without the quoted-token half writes a localisation line for that one");
    {
      const ctl = controlCreateApp("      const keepNameAsLoaded = !String(b.name || \"\").trim() && !authoredNameForm && !instanceLocKey;\n");
      if (ctl.error) rec("the back-out server was built", false, ctl.error);
      else {
        const csrv = await listen(ctl.createApp);
        try {
          const mod = mkMod({ [FILE]: FIXTURE });
          const r = await openAndSave(csrv, "fix", mod, "NUA_quoted_token", 150);
          rec("BACK-OUT: the save goes through", r.saves.length === 1 && /^✓ Saved/.test(r.P.status()), r.P.status());
          rec("BACK-OUT: …and writes ` NUA_quoted_token:0 \"NUA_quoted_token\"` (the check in [3] bites)",
            locLinesFor(mod, "NUA_quoted_token").some((l) => /NUA_quoted_token:0 "NUA_quoted_token"/.test(l)), locLinesFor(mod, "NUA_quoted_token"));
        } finally { csrv.stop(); }
      }
    }
  } catch (e) {
    rec("HARNESS", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    if (srv) srv.stop();
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  // The failures first and the count last, so the tail a runner shows always carries the count.
  if (fails.length) { console.log(""); fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
  console.log(`\n=== a nameless character saves without a name: ${checks} checks, ${fails.length} failed ===`);
})();
