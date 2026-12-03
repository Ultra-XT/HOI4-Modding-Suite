// ⛔ #an-add-the-inherited-history-has-copies-it — AN ADD THE INHERITED HISTORY ALREADY HAS COPIES NOTHING INTO THE MOD, AND SAYS SO.
//
// The Characters page's Add to country and the Events page's owner chips post /api/history/set-startup with active:true. The
// handler ran ensureCountryHistoryFileInMod first, which copies the base game's or a base mod's history file into the mod, and only
// then found the edit changed nothing. Measured on release-1.0.8 (d4c2b393, triage of the final bug pass, CM1): ten such Adds, on a
// base-game mod and on add-ons over Millennium Dawn, The Road to 56, Rise of Nations and Old World Blues, each answered
// {ok:true, unchanged:true}, took no backup, and left a byte-identical copy of the country's whole history in the mod (the base
// game's 54 KB Italy for ITA_benito_mussolini, its Switzerland for BBA_SWI_annual_election.00, Millennium Dawn's France and Israel).
// That copy overrides the file below it by filename, so from then on it hides every change the base game or the base mod makes to
// the country. And the page said "✓ ITA now recruits this character at game start." when nothing had been written.
// Research's Remove and Add fixed this shape next door (#remove-tech-copies-the-base-file).
//
// Held here, on a fixture base game and base mod of the test's own, sending what characters.js setRecruit and events.js send:
//   1. an Add of a character, spirit, decision or event that the inherited history already has answers ok + unchanged + inherited
//      and leaves the mod without a history file and the backups as they were — on a base-game mod and on an add-on;
//   2. an event fired there in a form Nova does not rewrite keeps its note, which now names the inherited file and says the mod has
//      no copy of it, instead of "Change it in that file by hand" (the file is the base game's or a base mod's);
//   3. CONTROL: an Add that changes the history still copies the inherited file in and adds its one line, the rest byte for byte;
//   4. CONTROL: in the mod's own file an Add it already has writes nothing (as before), answered without `inherited`;
//   5. CONTROL: a tag with no history anywhere still gets its "TAG - Custom.txt";
//   6. the page: characters.js says the history already recruits the character, and which one, instead of "✓ now recruits".
// Back-out controls: with ensureCountryHistoryFileInMod back above the edit, 1 and 2 fail (the copy appears); with the page's old
// line, 6 fails. No fixed port (listen(0)); every file is in this test's own mkdtemp folder.
"use strict";
// ⛔ #a-test-that-chooses-a-game-keeps-it-to-itself — FIRST: this file's server is handed a game of its own.
require("./testlib-own-app-data.js");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const T = fs.mkdtempSync(path.join(os.tmpdir(), "nova-add-inherited-"));
for (const [k, sub] of [["NOVA_HOME_DIR", "home"], ["HOI4_USER_DIR", "hoi4-user"], ["NOVA_DOCUMENTS_DIR", "Documents"], ["HOI4_MODS_ROOT", "mods"]]) {
  process.env[k] = path.join(T, sub);
  fs.mkdirSync(process.env[k], { recursive: true });
}
// #a-bare-test-run-writes-into-the-real-app-data — the rest of the sandbox, decided as safe-write.js loads.
const { BACKUP_DIR } = require("./safe-write.js");
const { maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");

const fails = [];
let checks = 0;
function rec(label, cond, detail) {
  checks++;
  if (cond) console.log("  ok   " + label);
  else {
    fails.push(label);
    console.log("  FAIL " + label + (detail === undefined ? "" : "  -> " + String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  }
}
const write = (p, text) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p; };
const sha = (p) => { try { return crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex"); } catch (_) { return null; } };
const backups = () => { try { return fs.readdirSync(BACKUP_DIR).length; } catch (_) { return 0; } };
const toPosix = (p) => p.split(path.sep).join("/");

// ── the base game: Steam's library as detection reads it, with a country history in the base game's own shape (BOM, CRLF) that
// recruits a character, grants a spirit, activates a decision and fires two events — one at the top as Nova writes it, one
// inside a dated block with its own delay.
const STEAM = path.join(T, "Steam");
const GAME = path.join(STEAM, "steamapps", "common", "Hearts of Iron IV");
write(path.join(GAME, "hoi4.exe"), "MZ");
write(path.join(GAME, "launcher-settings.json"), JSON.stringify({ gameId: "hoi4", rawVersion: "v1.20.0.0", version: "v1.20.0.0" }));
write(path.join(STEAM, "steamapps", "appmanifest_394360.acf"), '"AppState"\n{\n\t"appid"\t\t"394360"\n\t"installdir"\t\t"Hearts of Iron IV"\n}\n');
fs.mkdirSync(path.join(STEAM, "steamapps", "workshop", "content", "394360"), { recursive: true });
write(path.join(GAME, "common", "country_tags", "00_countries.txt"), 'ZZA = "countries/Alpha.txt"\nZZB = "countries/Beta.txt"\nZZN = "countries/Nobody.txt"\n');
for (const n of ["Alpha", "Beta", "Nobody"]) write(path.join(GAME, "common", "countries", `${n}.txt`), "graphical_culture = western_european_gfx\ncolor = { 1 2 3 }\n");
const ALPHA = "ZZA - Alpha.txt";
const GAME_ALPHA_TEXT = "\uFEFF" + [
  "capital = 1", "",
  "recruit_character = ZZA_hero", "",
  "add_ideas = {", "\tZZA_spirit", "}", "",
  "activate_decision = ZZA_decision", "",
  "country_event = { id = zz_events.1 hours = 1 }", "",
  "1939.1.1 = {", "\tcountry_event = { id = zz_events.2 days = 30 }", "}", "",
].join("\r\n");
const GAME_ALPHA = write(path.join(GAME, "history", "countries", ALPHA), GAME_ALPHA_TEXT);
const GAME_ALPHA_SHA = sha(GAME_ALPHA);

// ── a base mod with a country of its own whose history (LF, no BOM) recruits a character and fires an event over several lines.
const BETA = "ZZB - Beta.txt";
const BASE_DIR = path.join(process.env.HOI4_MODS_ROOT, "zz_base");
write(path.join(BASE_DIR, "descriptor.mod"), 'version="1.0"\nname="ZZ Base Mod"\nsupported_version="1.20.*"\n');
write(path.join(process.env.HOI4_MODS_ROOT, "zz_base.mod"), `version="1.0"\nname="ZZ Base Mod"\npath="${toPosix(BASE_DIR)}"\nsupported_version="1.20.*"\n`);
const BASE_BETA_TEXT = ["capital = 2", "recruit_character = ZZB_hero", "country_event = {", "\tid = zz_events.3", "\tdays = 10", "}", ""].join("\n");
const BASE_BETA = write(path.join(BASE_DIR, "history", "countries", BETA), BASE_BETA_TEXT);
const BASE_BETA_SHA = sha(BASE_BETA);

let n = 0;
/** A fresh mod on the base game holding only its descriptor (or, with `ownAlpha`, its own copy of the game's Alpha). */
function makeMod(ownAlpha) {
  const dir = path.join(process.env.HOI4_MODS_ROOT, `case${++n}`);
  write(path.join(dir, "descriptor.mod"), `version="1.0"\nname="Case ${n}"\nsupported_version="1.20.*"\n`);
  if (ownAlpha) write(path.join(dir, "history", "countries", ALPHA), GAME_ALPHA_TEXT);
  return dir;
}
/** A fresh add-on of the base mod, holding only its descriptor. */
function makeAddon() {
  const dir = path.join(process.env.HOI4_MODS_ROOT, `case${++n}`);
  write(path.join(dir, "descriptor.mod"), `version="1.0"\nname="Case ${n}"\ndependencies={\n\t"ZZ Base Mod"\n}\nsupported_version="1.20.*"\n`);
  return dir;
}
const historyFiles = (mod) => { try { return fs.readdirSync(path.join(mod, "history", "countries")); } catch (_) { return []; } };

delete process.env.HOI4_ROOT;
process.env.NOVA_TEST_GAME_DETECTION = `steam=${STEAM}`;
process.env.HOI4_WORKSHOP_ROOT = path.join(STEAM, "steamapps", "workshop", "content", "394360");
const { createApp } = require("./server.js");

// ── the page's code, lifted out of public/*.js as it ships and run on a stub DOM ────────────────────────────────────────────
function lift(file, name) {
  const src = fs.readFileSync(path.join(__dirname, "public", file), "utf8");
  const bare = maskJsLiterals(src);
  const hits = [...bare.matchAll(new RegExp(`\\bfunction\\s+${name}\\s*\\(`, "g"))];
  if (hits.length !== 1) throw new Error(`${file}: ${hits.length} definitions of ${name}()`);
  const body = jsBodyAt(bare, hits[0].index);
  if (!body) throw new Error(`${file}: no body for ${name}()`);
  return src.slice(hits[0].index, body[1] + 1);
}
function stubEl(id, init) {
  const on = {};
  return Object.assign({
    id, value: "", textContent: "", checked: false, disabled: false, title: "", style: { display: "", color: "" },
    options: [], classList: { contains: () => false, add() {}, remove() {}, toggle() {} },
    addEventListener(type, fn) { (on[type] = on[type] || []).push(fn); },
    fire(type) { for (const fn of on[type] || []) fn({ type, target: this, preventDefault() {} }); },
  }, init || {});
}
const tick = async (k = 6) => { for (let i = 0; i < k; i++) await new Promise((r) => setImmediate(r)); };
const until = async (cond, ms = 15000) => { const end = Date.now() + ms; while (!cond() && Date.now() < end) await new Promise((r) => setTimeout(r, 10)); return cond(); };
/** characters.js initRecruitBridge as it ships, on a stub DOM, with `fetch` given. */
function recruitBridge(doFetch, mod, tag, token) {
  const code = lift("characters.js", "initRecruitBridge");
  const els = {
    recruitCountrySelect: stubEl("recruitCountrySelect", { value: tag, options: [{ value: tag }] }), recruitAddBtn: stubEl("recruitAddBtn"),
    recruitRemoveBtn: stubEl("recruitRemoveBtn", { style: { display: "none", color: "" } }), // characters.html ships it hidden
    recruitStatus: stubEl("recruitStatus"), chToken: stubEl("chToken", { value: token }),
  };
  const env = { $: (id) => els[id] || null, modPath: () => mod, fetch: doFetch, window: { NovaCountryPicker: { populate: async () => [] } }, setTimeout, clearTimeout };
  new Function(...Object.keys(env), `let recruitRefresh = null;\n${code}\ninitRecruitBridge();`)(...Object.values(env));
  return { els, line: () => els.recruitStatus.textContent };
}

(async () => {
  let srv = null;
  try {
    srv = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.once("error", rej); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    // ⭐ SEND WHAT THE CLIENT SENDS — characters.js setRecruit: { tag, itemId, itemType: "character", active, modPath }; events.js
    // (the owner chips): { tag, itemId, itemType: "event", active, eventDays, eventHours, modPath }; owner-bridge.js and
    // country-setup.js: { tag, itemId, itemType, active, modPath }.
    const setStartup = (body) => fetch(base + "/api/history/set-startup", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const status = (mod, tag, itemId, itemType) => fetch(`${base}/api/history/startup-status?tag=${tag}&itemId=${encodeURIComponent(itemId)}&itemType=${itemType}&modPath=${encodeURIComponent(mod)}`).then((r) => r.json());

    console.log("\n[CONTROL] the fixture: the game is the test's own, and the histories the mods inherit say what the cases assume");
    {
      const g = await fetch(base + "/api/settings/game-folder").then((r) => r.json()).catch(() => ({}));
      rec("Nova uses the fixture game found in the fixture Steam library", g.found === true && path.resolve(String(g.path || "")).toLowerCase() === path.resolve(GAME).toLowerCase(), g);
      const m = makeMod(false), a = makeAddon();
      const st = {
        hero: (await status(m, "ZZA", "ZZA_hero", "character")).active, spirit: (await status(m, "ZZA", "ZZA_spirit", "spirit")).active,
        decision: (await status(m, "ZZA", "ZZA_decision", "decision")).active, event1: (await status(m, "ZZA", "zz_events.1", "event")).active,
        betaHero: (await status(a, "ZZB", "ZZB_hero", "character")).active,
      };
      rec("startup-status, read through mods without a history of their own: each item is already there", Object.values(st).every((v) => v === true), st);
    }

    console.log("\n1. ⭐⭐⭐ an Add the inherited history already has: ok + unchanged + inherited, and NO history file in the mod");
    const noCopy = async (mod, label, body) => {
      const bk = backups();
      const r = await setStartup(Object.assign({ modPath: mod }, body));
      const b = r.body || {};
      rec(`${label}: answers ok, unchanged, inherited`, r.status === 200 && b.ok === true && b.unchanged === true && b.inherited === true && !b.error, r);
      rec("…⭐⭐⭐ and the mod still has no history/countries file (it had none), and no backup was taken",
        historyFiles(mod).length === 0 && backups() === bk, { files: historyFiles(mod), backups: [bk, backups()] });
      return b;
    };
    await noCopy(makeMod(false), "⭐ Add to country ZZA_hero, whom the game's ZZA recruits (characters.js setRecruit)", { tag: "ZZA", itemId: "ZZA_hero", itemType: "character", active: true });
    await noCopy(makeMod(false), "Add the spirit ZZA_spirit, which its top-level add_ideas grants (country-setup.js, owner-bridge.js)", { tag: "ZZA", itemId: "ZZA_spirit", itemType: "spirit", active: true });
    await noCopy(makeMod(false), "Add the decision ZZA_decision, which it activates (owner-bridge.js)", { tag: "ZZA", itemId: "ZZA_decision", itemType: "decision", active: true });
    await noCopy(makeMod(false), "⭐ Add the owner ZZA to zz_events.1, which it fires an hour in (events.js, fire date unchanged)", { tag: "ZZA", itemId: "zz_events.1", itemType: "event", active: true, eventDays: 0, eventHours: 0 });
    await noCopy(makeAddon(), "⭐ on an add-on: Add to country ZZB_hero, whom the base mod's ZZB recruits", { tag: "ZZB", itemId: "ZZB_hero", itemType: "character", active: true });

    console.log("\n2. ⭐⭐ an event the inherited history fires in a form Nova does not rewrite: the note names that file, and that it is not the mod's");
    {
      const b = await noCopy(makeMod(false), "Add the owner ZZA to zz_events.2, which it fires inside 1939.1.1 with days = 30", { tag: "ZZA", itemId: "zz_events.2", itemType: "event", active: true, eventDays: 0, eventHours: 0 });
      const w = String(b.refWarning || "");
      rec("…the note names the base game's file", /keeps the fire date it has in the base game's history\/countries\/ZZA - Alpha\.txt: the file fires it inside a block/.test(w), w);
      rec("…⭐ and says the mod has no copy of it and Nova made none, not \"Change it in that file by hand\"",
        /Your mod has no copy of that file, and Nova made none/.test(w) && !/Change it in that file by hand/.test(w), w);
    }
    {
      const b = await noCopy(makeAddon(), "on an add-on: Add the owner ZZB to zz_events.3, which the base mod fires over several lines with days = 10", { tag: "ZZB", itemId: "zz_events.3", itemType: "event", active: true, eventDays: 0, eventHours: 0 });
      const w = String(b.refWarning || "");
      rec("…the note names the base mod's file as one from a mod yours depends on",
        /keeps the fire date it has in history\/countries\/ZZB - Beta\.txt from a mod yours depends on: the file fires it over several lines/.test(w) && /Your mod has no copy of that file/.test(w), w);
    }
    rec("(the game's own ZZA and the base mod's ZZB were never touched)", sha(GAME_ALPHA) === GAME_ALPHA_SHA && sha(BASE_BETA) === BASE_BETA_SHA);

    console.log("\n3. [CONTROL] an Add that changes the history still copies the inherited file in and adds its one line");
    {
      const mod = makeMod(false);
      const r = await setStartup({ tag: "ZZA", itemId: "ZZA_new", itemType: "character", active: true, modPath: mod });
      const p = path.join(mod, "history", "countries", ALPHA);
      const t = fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
      rec("Add to country ZZA_new (not recruited yet): ok, and not unchanged", r.status === 200 && r.body && r.body.ok === true && !r.body.unchanged && !r.body.inherited, r);
      rec("…⭐ the mod now has its own ZZA: the game's file, BOM and CRLF kept, with one line added at the end",
        historyFiles(mod).join() === ALPHA && t === GAME_ALPHA_TEXT + "recruit_character = ZZA_new\r\n", JSON.stringify(t.slice(-120)));
    }
    {
      const mod = makeAddon();
      const r = await setStartup({ tag: "ZZB", itemId: "zz_events.9", itemType: "event", active: true, eventDays: 0, eventHours: 0, modPath: mod });
      const p = path.join(mod, "history", "countries", BETA);
      const t = fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
      rec("on an add-on: Add the owner ZZB to zz_events.9 (not fired yet): ok, and not unchanged", r.status === 200 && r.body && r.body.ok === true && !r.body.unchanged, r);
      rec("…the add-on has its own ZZB: the base mod's file with the firing line added", t === BASE_BETA_TEXT + "country_event = { id = zz_events.9 hours = 1 }\n", JSON.stringify(t));
    }

    console.log("\n4. [CONTROL] in the mod's own history an Add it already has writes nothing, answered without `inherited`");
    {
      const mod = makeMod(true);
      const p = path.join(mod, "history", "countries", ALPHA);
      const before = sha(p), bk = backups();
      const r = await setStartup({ tag: "ZZA", itemId: "ZZA_hero", itemType: "character", active: true, modPath: mod });
      rec("Add to country ZZA_hero: ok, unchanged, not inherited", r.status === 200 && r.body && r.body.ok && r.body.unchanged === true && !r.body.inherited, r);
      rec("…and the file is byte for byte as it was, with no backup", sha(p) === before && backups() === bk, { same: sha(p) === before, backups: [bk, backups()] });
    }

    console.log("\n5. [CONTROL] a country with no history anywhere still gets its own \"TAG - Custom.txt\"");
    {
      const mod = makeMod(false);
      const r = await setStartup({ tag: "ZZN", itemId: "ZZN_hero", itemType: "character", active: true, modPath: mod });
      const p = path.join(mod, "history", "countries", "ZZN - Custom.txt");
      const t = fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
      rec("Add to country ZZN_hero: ok, and the mod has ZZN - Custom.txt recruiting him", r.body && r.body.ok === true && !r.body.unchanged && /recruit_character = ZZN_hero/.test(t), { r: r.body, t });
    }

    console.log("\n6. the page: characters.js says the history already recruits the character, and which history — not \"✓ now recruits\"");
    {
      let answer = {};
      const calls = [];
      const doFetch = (url, opts) => {
        calls.push({ url: String(url), body: opts && opts.body ? JSON.parse(opts.body) : null });
        const a = /set-startup/.test(url) ? answer : /character-countries/.test(url) ? { tags: [] } : { active: true };
        return Promise.resolve({ ok: true, status: 200, json: async () => a });
      };
      const p = recruitBridge(doFetch, "C:/mods/probe", "ZZA", "ZZA_hero");
      await tick();
      for (const [label, a, want] of [
        ["{ok, unchanged, inherited}", { ok: true, unchanged: true, inherited: true },
          /^ZZA already recruits this character in the history your mod inherits \(the base game's or a base mod's\)\. Nothing was written\.$/],
        ["{ok, unchanged} (the mod's own history)", { ok: true, unchanged: true }, /^ZZA's history in your mod already recruits this character\. Nothing was written\.$/],
        ["{ok} (a real add) [CONTROL]", { ok: true }, /^✓ ZZA now recruits this character at game start\.$/],
      ]) {
        answer = a;
        p.els.recruitAddBtn.fire("click"); await tick();
        const sent = calls.filter((c) => /set-startup/.test(c.url)).pop();
        rec(`characters.js: Add answered ${label} says so`, want.test(p.line()), p.line());
        rec("…having sent what the page sends", !!sent && JSON.stringify(sent.body) === JSON.stringify({ tag: "ZZA", itemId: "ZZA_hero", itemType: "character", active: true, modPath: "C:/mods/probe" }), sent && sent.body);
      }
    }
    {
      // ⭐⭐ the same page against this test's own server: a base-game mod, the game's ZZA recruits ZZA_hero. Add writes nothing.
      const mod = makeMod(false);
      const p = recruitBridge((u, o) => fetch(base + u, o), mod, "ZZA", "ZZA_hero");
      await until(() => /^Not part of any country yet/.test(p.line()));
      p.els.recruitAddBtn.fire("click");
      await until(() => /Nothing was written|✓|Failed/.test(p.line()));
      rec("⭐⭐ the page against the server: Add says ZZA already recruits him in the history the mod inherits, and the mod has no history file",
        /^ZZA already recruits this character in the history your mod inherits/.test(p.line()) && historyFiles(mod).length === 0, { line: p.line(), files: historyFiles(mod) });
    }
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack);
  } finally {
    if (srv) await new Promise((r) => srv.close(r));
    try { fs.rmSync(T, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp: left to the OS */ }
    console.log(`\n${checks - fails.length}/${checks} checks passed`);
    if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
    setTimeout(() => process.exit(process.exitCode || 0), 50);
  }
})();
