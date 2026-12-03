// ⛔ #an-add-the-inherited-history-has-copies-it — MOD HEALTH'S "ADD TO A COUNTRY AT GAME START" SAYS SO WHEN THE COUNTRY ALREADY
// GRANTS THE SPIRIT, INSTEAD OF "✓ ADDED".
//
// Mod Health lists a spirit nothing in the mod or its dependencies grants (orphan_spirit) with a one-click fix: pick a country and
// the page posts /api/history/set-startup { tag, itemId, itemType: "spirit", active: true, modPath }. The rule does not count the
// base game's grants, so a mod with its own copy of the base game's common/ideas/italy.txt (the usual start of an Italy rework) has
// vittoria_mutilata listed, though the base game's Italy grants it in the top-level add_ideas of its history: 141 orphan_spirit
// warnings in such a mod, measured on the final bug pass of 1.0.8. set-startup used to copy Italy's whole history into the mod for
// that click and then find nothing to add; it now copies nothing and answers { ok, unchanged, inherited }
// (test-an-add-the-inherited-history-has-copies-nothing.js). The page read only `error` and `refWarning`, so it said
// "✓ Added to ITA. Rescanning…" for a write that never happened, and the rescan listed the spirit again. characters.js, the other
// caller with a line of its own for an Add, already reads both flags.
//
// Pinned on public/modhealth.js openFixPicker as it ships, lifted and run on a stub DOM:
//   1. each reply set-startup can give an Add: { unchanged, inherited } and { unchanged } say the history already grants the spirit
//      and that nothing was written, in the line's own grey, and do not rescan (a rescan redraws the row without the line);
//      [CONTROLS] { ok } says "✓ Added" and rescans, a refWarning still wins and stops the rescan, and an error says "Failed";
//   2. against this test's own server, on a fixture game whose country history grants the spirit and a mod that carries its own
//      copy of the game's ideas file: the scan lists the spirit, the click says the inherited history grants it, the mod is byte for
//      byte as it was and no backup is taken; the rescan still lists it, as the line says it may;
//      [CONTROL] a spirit the history does not grant is added: the mod gets the country's history with the spirit in its add_ideas,
//      the page says "✓ Added" and rescans, and the scan no longer lists it; then, in that copy, an Add it already has answers
//      { unchanged } without `inherited`, and the page says the history in the mod grants it.
// Back-out control: without the `unchanged` branch in the .mh-confirm handler, 1 and 2 fail ("✓ Added to …", and a rescan).
// No fixed port (listen(0)); every file is in this test's own mkdtemp folder, and its app data is its own.
"use strict";
require("./testlib-own-app-data.js");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const T = fs.mkdtempSync(path.join(os.tmpdir(), "nova-mh-already-grants-"));
const GAME = path.join(T, "game"), MODS = path.join(T, "mods");
for (const d of [GAME, MODS, path.join(T, "workshop"), path.join(T, "hoi4-user"), path.join(T, "Documents"), path.join(T, "home")]) {
  fs.mkdirSync(d, { recursive: true });
}
Object.assign(process.env, {
  NOVA_HOME_DIR: path.join(T, "home"), HOI4_USER_DIR: path.join(T, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(T, "Documents"),
  HOI4_MODS_ROOT: MODS, HOI4_ROOT: GAME, HOI4_WORKSHOP_ROOT: path.join(T, "workshop"),
  NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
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
const backups = () => { try { return fs.readdirSync(BACKUP_DIR).length; } catch (_) { return 0; } };
/** Every file under `dir`, with a hash of its bytes: a tree that is "byte for byte as it was" compares equal. */
function hashTree(dir) {
  const out = {};
  const walk = (d, rel) => {
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
    for (const e of ents) {
      const p = path.join(d, e.name), r = rel ? rel + "/" + e.name : e.name;
      if (e.isDirectory()) { out[r + "/"] = "dir"; walk(p, r); }
      else out[r] = crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex");
    }
  };
  walk(dir, "");
  return JSON.stringify(out);
}

// ── the base game: a country whose history (BOM, CRLF, as the base game writes them) grants ZZA_spirit in its top-level add_ideas,
// before its first dated block; and the ideas file defining that spirit and ZZA_other, which nothing grants.
write(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
write(path.join(GAME, "common", "country_tags", "00_countries.txt"), 'ZZA = "countries/Alpha.txt"\n');
write(path.join(GAME, "common", "countries", "Alpha.txt"), "graphical_culture = western_european_gfx\ncolor = { 1 2 3 }\n");
const ALPHA = "ZZA - Alpha.txt";
const GAME_ALPHA_TEXT = "\uFEFF" + [
  "capital = 1", "",
  "add_ideas = {", "\tZZA_spirit", "}", "",
  "1939.1.1 = {", "\tadd_political_power = 100", "}", "",
].join("\r\n");
write(path.join(GAME, "history", "countries", ALPHA), GAME_ALPHA_TEXT);
const IDEAS_TEXT = "ideas = {\n\tcountry = {\n"
  + "\t\tZZA_spirit = {\n\t\t\tmodifier = { stability_factor = 0.05 }\n\t\t}\n"
  + "\t\tZZA_other = {\n\t\t\tmodifier = { war_support_factor = 0.05 }\n\t\t}\n"
  + "\t}\n}\n";
write(path.join(GAME, "common", "ideas", "zz_alpha.txt"), IDEAS_TEXT);

let n = 0;
/** A mod on the base game with its own copy of the game's ideas file, as a rework of a base-game country starts. */
function makeMod() {
  const dir = path.join(MODS, `case${++n}`);
  write(path.join(dir, "descriptor.mod"), `version="1.0"\nname="Case ${n}"\nsupported_version="1.20.*"\n`);
  write(path.join(dir, "common", "ideas", "zz_alpha.txt"), IDEAS_TEXT);
  return dir;
}

const { createApp } = require("./server.js");

// ── the page's code, lifted out of public/modhealth.js as it ships and run on a stub DOM ─────────────────────────────────────────
const MH_SRC = fs.readFileSync(path.join(__dirname, "public", "modhealth.js"), "utf8");
function lift(name) {
  const bare = maskJsLiterals(MH_SRC);
  const hits = [...bare.matchAll(new RegExp(`(?:\\basync\\s+)?\\bfunction\\s+${name}\\s*\\(`, "g"))];
  if (hits.length !== 1) throw new Error(`modhealth.js: ${hits.length} definitions of ${name}()`);
  const body = jsBodyAt(bare, hits[0].index);
  if (!body) throw new Error(`modhealth.js: no body for ${name}()`);
  return MH_SRC.slice(hits[0].index, body[1] + 1);
}
const PICKER = lift("openFixPicker");
// The status line's own colour, read off the markup the picker writes: a line that only informs keeps it.
const STATUS_GREY = (/class="mh-fixstatus" style="[^"]*\bcolor:(#[0-9a-fA-F]{3,6})/.exec(PICKER) || [])[1] || null;

function stubEl(cls, init) {
  const on = {};
  return Object.assign({
    cls, value: "", textContent: "", style: { color: "" },
    addEventListener(type, fn) { (on[type] = on[type] || []).push(fn); },
    fire(type) { for (const fn of on[type] || []) fn({ type, target: this, preventDefault() {} }); },
  }, init || {});
}
const until = async (cond, ms = 15000) => { const end = Date.now() + ms; while (!cond() && Date.now() < end) await new Promise((r) => setTimeout(r, 10)); return cond(); };

/** modhealth.js openFixPicker as it ships, on a stub DOM: the row's controls, the page's scan() and setTimeout() recorded. */
async function fixPicker(doFetch, mod, spirit, tag) {
  const els = {};
  const row = {
    className: "", style: { cssText: "" }, removed: false,
    set innerHTML(html) {
      this._html = html;
      for (const c of [".mh-country", ".mh-confirm", ".mh-cancel", ".mh-fixstatus"]) els[c] = stubEl(c, c === ".mh-country" ? { value: tag } : {});
    },
    get innerHTML() { return this._html; },
    querySelector: (sel) => els[sel] || null,
    remove() { this.removed = true; },
  };
  const fixEl = {
    dataset: { spirit }, kids: [],
    querySelector: (sel) => (sel === ".mh-fixrow" ? fixEl.kids.find((k) => k.className === "mh-fixrow") || null : null),
    appendChild(k) { fixEl.kids.push(k); },
  };
  const rescans = [];
  const env = {
    document: { createElement: () => row },
    loadCountries: async () => [{ tag, name: tag }],
    escapeHtml: (s) => String(s == null ? "" : s),
    localStorage: { getItem: (k) => (k === "activeModPath" ? mod : null) },
    fetch: doFetch,
    scan: () => {},
    setTimeout: (fn, ms) => { rescans.push({ fn, ms }); },
  };
  const open = new Function(...Object.keys(env), `${PICKER}\nreturn openFixPicker;`)(...Object.values(env));
  await open(fixEl);
  const status = () => (els[".mh-fixstatus"] || { textContent: "(no status line)", style: {} });
  return {
    async add() {
      els[".mh-confirm"].fire("click");
      await until(() => !/^Adding/.test(status().textContent));
      return { line: status().textContent, color: status().style.color, rescans: rescans.splice(0) };
    },
  };
}

(async () => {
  let srv = null;
  try {
    rec("(the picker's status line starts grey, as its markup says)", !!STATUS_GREY, PICKER.slice(0, 200));

    console.log("\n1. every reply set-startup gives an Add: what the page says, and whether it rescans");
    {
      let reply = null;
      const sent = [];
      const stubFetch = (url, opts) => {
        sent.push({ url: String(url), body: opts && opts.body ? JSON.parse(opts.body) : null });
        return Promise.resolve({ ok: reply.status === 200, status: reply.status, json: async () => reply.body });
      };
      const cases = [
        ["⭐⭐⭐ {ok, unchanged, inherited} (the base game's or a base mod's history grants it)",
          { status: 200, body: { ok: true, unchanged: true, inherited: true, refWarning: "" } },
          /^ZZA already grants this spirit at game start in the history your mod inherits \(the base game's or a base mod's\)\. Nothing was written\. Mod Health counts only the grants in your mod and the mods it depends on, so it may still list this spirit\.$/,
          false, STATUS_GREY],
        ["⭐⭐ {ok, unchanged} (the mod's own history grants it)",
          { status: 200, body: { ok: true, unchanged: true, refWarning: "" } },
          /^ZZA's history in your mod already grants this spirit at game start\. Nothing was written\.$/, false, STATUS_GREY],
        ["[CONTROL] {ok} (a real add)", { status: 200, body: { ok: true, refWarning: "" } }, /^✓ Added to ZZA\. Rescanning…$/, true, null],
        ["[CONTROL] {ok, refWarning} (the tag is no country the game loads)",
          { status: 200, body: { ok: true, refWarning: "ZZA is not in the tag list, so the game ignores the file." } },
          /^⚠ ZZA is not in the tag list, so the game ignores the file\.$/, false, null],
        ["[CONTROL] {ok, unchanged, refWarning}: the warning still comes first",
          { status: 200, body: { ok: true, unchanged: true, refWarning: "ZZA is not in the tag list, so the game ignores the file." } },
          /^⚠ ZZA is not in the tag list/, false, null],
        ["[CONTROL] a refusal", { status: 400, body: { error: "Must have an active mod selected." } }, /^Failed: Must have an active mod selected\.$/, false, null],
      ];
      for (const [label, r, want, rescans, color] of cases) {
        reply = r;
        const p = await fixPicker(stubFetch, "C:/mods/probe", "ZZA_spirit", "ZZA");
        const got = await p.add();
        rec(`${label}: says ${want}`, want.test(got.line), got.line);
        rec(`…${rescans ? "and rescans" : "⭐ and does not rescan"}`, rescans ? got.rescans.length === 1 : got.rescans.length === 0, got.rescans.length);
        if (color) rec("…in the line's own grey", got.color === color, got.color);
        const last = sent[sent.length - 1];
        rec("…having sent what the page sends", !!last && /\/api\/history\/set-startup$/.test(last.url)
          && JSON.stringify(last.body) === JSON.stringify({ tag: "ZZA", itemId: "ZZA_spirit", itemType: "spirit", active: true, modPath: "C:/mods/probe" }), last);
      }
    }

    srv = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.once("error", rej); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const serverFetch = (u, o) => fetch(base + u, o);
    // ⭐ SEND WHAT THE CLIENT SENDS — modhealth.js scan(): GET /api/mod/index?fresh=1&modPath=<activeModPath>.
    const orphans = async (mod) => {
      const j = await fetch(`${base}/api/mod/index?fresh=1&modPath=${encodeURIComponent(mod)}`).then((r) => r.json());
      return (j.problems || []).filter((p) => p.rule === "orphan_spirit").map((p) => p.entityId).sort();
    };

    console.log("\n2. ⭐⭐⭐ against the server: a spirit the inherited history grants is not added, and the page says so");
    const mod = makeMod();
    {
      const listed = await orphans(mod);
      rec("[CONTROL] the scan lists both spirits, ZZA_spirit too, though the game's ZZA grants it", JSON.stringify(listed) === JSON.stringify(["ZZA_other", "ZZA_spirit"]), listed);
      const before = hashTree(mod), bk = backups();
      const got = await (await fixPicker(serverFetch, mod, "ZZA_spirit", "ZZA")).add();
      rec("⭐⭐⭐ the page says ZZA already grants it in the history the mod inherits, and that nothing was written",
        /^ZZA already grants this spirit at game start in the history your mod inherits .*Nothing was written\./.test(got.line), got.line);
      rec("…⭐ and does not rescan", got.rescans.length === 0, got.rescans.length);
      rec("…⭐⭐ and the mod is byte for byte as it was (no history/countries copy), with no backup taken",
        hashTree(mod) === before && backups() === bk, { history: fs.existsSync(path.join(mod, "history")), backups: [bk, backups()] });
      const again = await orphans(mod);
      rec("…the Rescan button still lists it, as the line says it may", again.includes("ZZA_spirit"), again);
    }

    console.log("\n   [CONTROL] a spirit the history does not grant is added, and the page says so");
    {
      const got = await (await fixPicker(serverFetch, mod, "ZZA_other", "ZZA")).add();
      const p = path.join(mod, "history", "countries", ALPHA);
      const t = fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
      rec("the page says \"✓ Added to ZZA. Rescanning…\" and rescans", got.line === "✓ Added to ZZA. Rescanning…" && got.rescans.length === 1, got);
      rec("…the mod now has ZZA's history: the game's file, BOM and CRLF kept, with ZZA_other added to its add_ideas",
        t === GAME_ALPHA_TEXT.replace("\tZZA_spirit\r\n}", "\tZZA_spirit\r\n\tZZA_other\r\n}"), JSON.stringify(t));
      const after = await orphans(mod);
      rec("…and the rescan lists neither spirit now (the mod's own history grants both)", after.length === 0, after);
    }

    console.log("\n   [CONTROL] in the mod's own history, an Add it already has: { unchanged } without `inherited`, said as the mod's");
    {
      const p = path.join(mod, "history", "countries", ALPHA);
      const before = hashTree(mod), bk = backups();
      const got = await (await fixPicker(serverFetch, mod, "ZZA_spirit", "ZZA")).add();
      rec("the page says ZZA's history in the mod already grants it, and does not rescan",
        got.line === "ZZA's history in your mod already grants this spirit at game start. Nothing was written." && got.rescans.length === 0, got);
      rec("…and the mod is byte for byte as it was, with no backup taken", hashTree(mod) === before && backups() === bk && fs.existsSync(p), { backups: [bk, backups()] });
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
