// ⛔ #a-misnamed-loc-file-is-not-loaded — A LOCALISATION FILE THE GAME SKIPS BECAUSE OF ITS NAME IS SAID TO BE SKIPPED, AND NO FIX
// PRETENDS OTHERWISE.
//
// HOI4 loads a localisation file only when its name ends in _l_<language>.yml (the wiki: "The filename has to contain the language's
// internal name as the file will not be loaded otherwise"), and Mod Health's own reader, scanLocalization, reads only those. The
// rules that judge a FILE, and their fixes, never asked:
//   · "Add the BOM" on Old World Blues' localisation/news_events.yml (no BOM, and a name the game skips) answered "its names will now
//     load in-game", and Nova's own next scan still called every name in it missing; the "Will it crash?" card said the BOM was the
//     whole repair;
//   · and Fix all wrote a made-up text into another file for every name whose real text sits in such a file. The Road to 56 keeps
//     its SAD and SIC names in SAD_I_english.yml and SIC_I_english.yml (a capital I for the l); Rise of Nations has
//     RON_Bhutan_I_english.yml, _Non_Aligned_Political_l_english.yml.yml and four more. The day the author renames the file, the two
//     texts compete ("defined with DIFFERENT text … HOI4 has no defined winner") and the made-up one can be the one shown.
// Measured 2026-12-01 at 98532b61 over the base game and the 15 installed Workshop items: 12 .yml files the game skips by name.
//
// ⛔ #a-rename-that-makes-two-texts-compete — AND "RENAME IT" ONLY WHERE A RENAME DOES NO HARM. Rise of Nations' RON_Bhutan_I_english.yml
// is an older copy of text the game loads: 406 of its keys are in WW2_l_english.yml and two more files, with other text. Its 8 rows
// said "rename that file", and renamed as they said, Nova's own next scan reported 406 keys "defined with DIFFERENT text … HOI4 has no
// defined winner". And "Add the BOM" (or Fix all) on a BOM-less skipped file added the BOM and the row went away: the rescan named the
// file nowhere, and Fix all counted it as fixed.
//
// Pinned here, through the requests the page sends — GET /api/mod/index?fresh=1&modPath=, GET /api/modhealth/loc-check?modPath=,
// POST /api/modhealth/fix {modPath, problem, apiKey} with the row as scanned, and Fix all clicked in public/modhealth.js itself:
//   · a missing name or tooltip whose text is in such a file says so, names the file and the name to give it, and is offered no fix:
//     no button, a line saying why, not sent by Fix all, refused by both fix routes, and no file the game loads gains a text for it;
//   · ⭐ when files the game loads already hold OTHER text for that file's keys, no row says to rename it: the rows, the card's line, the
//     crash card and "Add the BOM" say how many would compete and to copy the line across instead;
//   · that file's BOM row, and the crash card, say the game does not load it and name the rename; the row offers no "Add the BOM", Fix
//     all leaves the file alone, and the row is still there after it; a click on such a row (an older page's) adds the BOM and says the
//     rename is still to do, for a UTF-8 file and a UTF-16 one;
//   · a name the folder already holds is never offered;
//   · THE CONTROLS: a name with no text anywhere is still fixable; a BOM-less file the game does load, and localisation/languages.yml
//     (the language names the game opens by that name), keep "HOI4 won't read it", the button, Fix all and "its names will now load
//     in-game"; a skipped file whose keys the loaded files hold with the SAME text, or override from replace/, is still told to rename.
// Binds port 0. Its app data, mods folder, home, game user folder, Documents, an empty Workshop and a stand-in game folder are temp
// folders of its own.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const crypto = require("crypto");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-misnamed-loc-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game");
for (const d of [APP, MODS, GAME, path.join(SBX, "workshop"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "home")]) {
  fs.mkdirSync(d, { recursive: true });
}
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"),
  HOI4_MODS_ROOT: MODS, HOI4_ROOT: GAME, HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"),
  NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
const { createApp } = require("./server.js");
const { locFileNotLoadedSentence, locFileNotLoadedAdvice } = require("./mod-index.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 400)));
  if (!ok) fails.push(label);
};
const W = (root, rel, body) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body); return p; };
const BOM = "﻿";
const UTF8_BOM = Buffer.from([0xEF, 0xBB, 0xBF]);
const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const hashTree = (root) => {
  const out = {};
  const stack = [root];
  while (stack.length) {
    const cur = stack.pop();
    for (const e of fs.readdirSync(cur, { withFileTypes: true })) {
      const full = path.join(cur, e.name);
      if (e.isDirectory()) stack.push(full);
      else out[path.relative(root, full).replace(/\\/g, "/")] = crypto.createHash("sha1").update(fs.readFileSync(full)).digest("hex");
    }
  }
  return out;
};
const changedFiles = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]).sort();
// The keys every .yml the game LOADS defines (a name ending in _l_english.yml), read off the disk.
const loadedKeys = (root) => {
  const keys = new Set();
  const walk = (d) => {
    for (const e of fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }) : []) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (/_l_english\.yml$/i.test(e.name)) {
        for (const l of fs.readFileSync(full, "utf8").split(/\r?\n/)) { const m = /^\s*([^\s:#"]+):\d*\s*"/.exec(l); if (m) keys.add(m[1]); }
      }
    }
  };
  walk(path.join(root, "localisation"));
  return keys;
};

let BASE = "";

// ── public/modhealth.js, run as the page runs it (the harness of test-a-name-the-game-cannot-localise-is-not-auto-fixed.js) ──
// A minimal DOM: elements remember innerHTML and their listeners; fetch goes to this test's server; confirm() says yes; timers are
// held and run on demand, so "rescan after the fix" happens when the test says.
function openPage(modPath) {
  const src = fs.readFileSync(path.join(__dirname, "public", "modhealth.js"), "utf8");
  const els = new Map();
  const ready = [];
  const timers = [];
  const pending = new Set();
  const posts = [];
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
    fetch: (url, opts) => {
      if (opts && String(opts.method).toUpperCase() === "POST") posts.push({ url, body: JSON.parse(opts.body) });
      return track(fetch(BASE + url, opts).then((res) => ({ ok: res.ok, status: res.status, json: () => track(res.json()), text: () => track(res.text()) })));
    },
    confirm: () => true,
    alert: () => {},
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    clearTimeout: () => {},
  };
  vm.runInNewContext(src, context, { filename: "public/modhealth.js" });
  const settle = async () => {
    for (let quiet = 0; quiet < 3;) {
      if (pending.size) { quiet = 0; await Promise.allSettled([...pending]); }
      else { quiet++; await new Promise((r) => setImmediate(r)); }
    }
  };
  const content = () => context.document.getElementById("content");
  // The card that shows this row: its message is unique where its id is not (the same idea also has an orphan_spirit card).
  const card = (p) => content().innerHTML.split('<div class="mh-problem ').slice(1).find((c) => c.includes('<div class="msg">' + esc(p.message) + "</div>")) || null;
  return {
    posts, content, card,
    async load() { for (const f of ready) await f(); await settle(); },
    async clickFixAll() {
      const btn = { disabled: false, textContent: "" };
      for (const f of content().listeners.click || []) await f({ target: { closest: (sel) => (sel === ".mh-fixallbtn" ? btn : null) } });
      await settle();
      const due = timers.splice(0); for (const f of due) f(); // the rescan the page schedules after a fix
      await settle();
      return btn;
    },
  };
}

let server;
(async () => {
  try {
    server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
    BASE = "http://127.0.0.1:" + server.address().port;
    const scan = async (root) => ((await (await fetch(BASE + "/api/mod/index?fresh=1&modPath=" + encodeURIComponent(root))).json()).problems || []);
    const post = async (url, body) => (await fetch(BASE + url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();

    // ── a mod with names written in files the game skips, and the controls ──
    const mod = path.join(MODS, "misnamed_loc");
    const L = "localisation/english/";
    W(mod, "descriptor.mod", 'version="1"\nname="Misnamed Loc"\nsupported_version="1.20.*"\n');
    const idea = (id) => `\t\t${id} = {\n\t\t\tmodifier = { stability_factor = 0.01 }\n\t\t}\n`;
    W(mod, "common/ideas/zz_ideas.txt", "ideas = {\n\tcountry = {\n"
      + ["zz_in_typo_file", "zz_in_news", "zz_in_doubled", "zz_nowhere", "zz_in_good_file", "zz_only_in_old", "zz_only_in_same", "zz_only_in_repl"]
        .map(idea).join("") + "\t}\n}\n");
    W(mod, "common/scripted_effects/zz_effects.txt",
      "zz_effect = {\n\tcustom_effect_tooltip = zz_tt_in_typo_file\n\tcustom_effect_tooltip = zz_tt_nowhere\n\tcustom_effect_tooltip = zz_tt_only_in_old\n}\n");
    // #a-rename-that-makes-two-texts-compete — an OLD COPY (Rise of Nations' RON_Bhutan_I_english.yml, in small): two of its keys are in a
    // file the game loads with other text, and a name and a tooltip are only here. And its BOM-less sibling, one key the same way.
    W(mod, L + "zz_current_l_english.yml", BOM + 'l_english:\n zz_shared_a:0 "New A"\n zz_shared_b:0 "New B"\n zz_shared_c:0 "New C"\n zz_same_shared:0 "Same"\n');
    W(mod, L + "zz_old_I_english.yml", BOM + 'l_english:\n zz_shared_a:0 "Old A"\n zz_shared_b:0 "Old B"\n'
      + ' zz_only_in_old:0 "Only in the old copy"\n zz_tt_only_in_old:0 "A tooltip only in the old copy"\n');
    W(mod, L + "zz_oldnews.yml", 'l_english:\n zz_shared_c:0 "Old C"\n');                                // no BOM, an old copy
    // THE CONTROLS: a key a loaded file holds with the SAME text (# a note on it is not text), and one replace/ overrides
    W(mod, L + "zz_same_I_english.yml", BOM + 'l_english:\n zz_same_shared:1 "Same" # a note\n zz_only_in_same:0 "Only here"\n');
    W(mod, L + "replace/zz_override_l_english.yml", BOM + 'l_english:\n zz_overridden:0 "The override"\n');
    W(mod, L + "zz_repl_I_english.yml", BOM + 'l_english:\n zz_overridden:0 "The text replace/ overrides"\n zz_only_in_repl:0 "Only here"\n');
    W(mod, L + "zz_good_l_english.yml", BOM + 'l_english:\n zz_in_good_file:0 "Good"\n');
    W(mod, L + "zz_SAD_I_english.yml", BOM + 'l_english:\n zz_in_typo_file:0 "In a file the game skips"\n zz_tt_in_typo_file:0 "A tooltip in a file the game skips"\n');
    W(mod, L + "zz_news.yml", 'l_english:\n zz_in_news:0 "News"\n');                                    // no BOM, and a name the game skips
    W(mod, L + "zz_doubled_l_english.yml.yml", BOM + 'l_english: # a note on the header\n zz_in_doubled:0 "Doubled"\n');
    W(mod, L + "zz_nobom_l_english.yml", 'l_english:\n zz_loaded_key:0 "Loaded"\n');                     // THE CONTROL: no BOM, loaded by name
    W(mod, "localisation/languages.yml", 'l_english:\n english:0 "English"\n');                            // THE CONTROL: opened by that name
    W(mod, L + "zz_taken.yml", 'l_english:\n zz_taken_key:0 "Taken"\n');
    W(mod, L + "zz_taken_l_english.yml", BOM + 'l_english:\n zz_other_key:0 "Other"\n');                  // the name zz_taken.yml would get

    console.log("\n-- the list: a name whose text is in a file the game skips --");
    const rows = await scan(mod);
    rec("the scan answers", rows.length > 0, rows);
    const nameRow = (id) => rows.find((p) => p.rule === "missing_localization" && p.entityId === id);
    const ttRow = (id) => rows.find((p) => p.rule === "tooltip_key_no_localization" && p.entityId === id);
    const bomRow = (rel) => rows.find((p) => p.rule === "loc_missing_bom" && p.file === rel);
    const UNLOADED = [
      { id: "zz_in_typo_file", file: L + "zz_SAD_I_english.yml", rename: "zz_SAD_l_english.yml", why: "a capital I for the l" },
      { id: "zz_in_news", file: L + "zz_news.yml", rename: "zz_news_l_english.yml", why: "no _l_english in the name" },
      { id: "zz_in_doubled", file: L + "zz_doubled_l_english.yml.yml", rename: "zz_doubled_l_english.yml", why: "a doubled .yml, its header carrying a comment" },
    ];
    for (const u of UNLOADED) {
      const r = nameRow(u.id);
      rec(`⭐ ${u.id} (${u.why}): reported, and offered no fix`, !!r && r.autoFix === false, r && { autoFix: r.autoFix, message: r.message });
      rec(`…the row names the file its text is in`, !!r && r.locTextInUnloadedFile === u.file && r.message.includes(`"${u.file}"`), r && r.message);
      rec(`…and the name to give that file`, !!r && r.message.includes(`Rename that file to "${u.rename}"`), r && r.message);
    }
    const nowhere = nameRow("zz_nowhere");
    rec("THE CONTROL: a name with no text anywhere is still reported, and still fixable",
      !!nowhere && nowhere.autoFix !== false && !nowhere.locTextInUnloadedFile && !/Rename/.test(nowhere.message), nowhere);
    rec("THE CONTROL: a name in a file the game loads is not reported", !nameRow("zz_in_good_file"), nameRow("zz_in_good_file"));
    const tt = ttRow("zz_tt_in_typo_file");
    rec("⭐ a tooltip whose text is in such a file: offered no fix, and the row names the file and the new name",
      !!tt && tt.autoFix === false && tt.locTextInUnloadedFile === L + "zz_SAD_I_english.yml" && tt.message.includes('Rename that file to "zz_SAD_l_english.yml"'), tt);
    rec("…and does not tell the modder to add the key to a localisation file", !!tt && !/\bAdd zz_tt_in_typo_file to a localisation file\b/.test(tt.message), tt && tt.message);
    const ttNowhere = ttRow("zz_tt_nowhere");
    rec("THE CONTROL: a tooltip with no text anywhere is still fixable, and still says to add it",
      !!ttNowhere && ttNowhere.autoFix !== false && /Add zz_tt_nowhere to a localisation file/.test(ttNowhere.message), ttNowhere);

    console.log("\n-- #a-rename-that-makes-two-texts-compete: an old copy of loaded text is not told to rename --");
    const OLD = L + "zz_old_I_english.yml";
    const oldRows = [nameRow("zz_only_in_old"), ttRow("zz_tt_only_in_old")];
    for (const r of oldRows) {
      const id = r ? r.entityId : "(missing)";
      rec(`⭐ ${id}: its text is in the old copy, and it is still offered no fix`, !!r && r.autoFix === false && r.locTextInUnloadedFile === OLD, r && { autoFix: r.autoFix, file: r.locTextInUnloadedFile });
      rec(`⭐ …and the row does not say to rename that file`, !!r && !/Rename that file/.test(r.message) && !r.message.includes("zz_old_l_english.yml"), r && r.message);
      rec(`…it says how many of its keys would compete, and to copy this key's line across`,
        !!r && r.competingKeys === 2 && r.message.includes("2 of its keys are already defined, with other text, in files the game loads")
          && /Copy this key's own line from it into a file the game loads/.test(r.message), r && r.message);
    }
    for (const [id, rename, why] of [["zz_only_in_same", "zz_same_l_english.yml", "a key a loaded file holds with the SAME text"],
      ["zz_only_in_repl", "zz_repl_l_english.yml", "a key replace/ overrides"]]) {
      const r = nameRow(id);
      rec(`THE CONTROL: ${id} (${why}): still told to rename the file`,
        !!r && r.autoFix === false && r.message.includes(`Rename that file to "${rename}"`) && !r.competingKeys, r && r.message);
    }
    const oldNews = bomRow(L + "zz_oldnews.yml");
    rec("⭐ the BOM row of a BOM-less old copy offers no fix, and does not say to rename it",
      !!oldNews && oldNews.autoFix === false && oldNews.notLoadedByName === true && !oldNews.rename && !/Rename it/.test(oldNews.message), oldNews && oldNews.message);
    rec("…it says the one key would compete, and to copy what is still needed",
      !!oldNews && oldNews.competingKeys === 1 && oldNews.message.includes("1 of its keys is already defined, with other text, in files the game loads")
        && /Copy any line you still need from it into a file the game loads/.test(oldNews.message), oldNews && oldNews.message);
    rec("…and does not say every name in it shows as its raw key (its one key is loaded from elsewhere)",
      !!oldNews && /so the game reads none of it/.test(oldNews.message) && !/every name in it shows as its raw key/.test(oldNews.message), oldNews && oldNews.message);

    console.log("\n-- the list: a BOM-less file the game skips by its name --");
    const news = bomRow(L + "zz_news.yml");
    rec("⭐ its row says the game does not load it at all, and why",
      !!news && news.message.startsWith(locFileNotLoadedSentence(L + "zz_news.yml", { lang: "english" })) && /is not loaded by HOI4 at all/.test(news.message), news && news.message);
    rec("…names the new name", !!news && news.rename === "zz_news_l_english.yml" && news.message.includes('Rename it to "zz_news_l_english.yml"'), news);
    rec("…and does not promise that a BOM makes the game read it",
      !!news && !/HOI4 won't read it/.test(news.message) && /a BOM alone does not make the game load a file/.test(news.message), news && news.message);
    rec("⭐ …so it offers no \"Add the BOM\", and says the button comes with the new name",
      !!news && news.autoFix === false && /once the file has its new name, Mod Health offers "Add the BOM" for it/.test(news.message), news && { autoFix: news.autoFix, message: news.message });
    const taken = bomRow(L + "zz_taken.yml");
    rec("a name the folder already holds is never offered",
      !!taken && !taken.rename && !taken.message.includes("zz_taken_l_english.yml") && /so its name ends in _l_english\.yml/.test(taken.message), taken && taken.message);
    // …and the advice names the language the file's header gives, as the sentence before it does: it printed "_l_<language>.yml"
    rec("⭐ …and the advice names the file's language, not a placeholder", !!taken && !/<language>/.test(taken.message), taken && taken.message);
    rec("THE CONTROL: a file with no language header is still told the placeholder", /_l_<language>\.yml/.test(locFileNotLoadedAdvice({ lang: null, rename: null })));
    for (const rel of [L + "zz_nobom_l_english.yml", "localisation/languages.yml"]) {
      const r = bomRow(rel);
      rec(`THE CONTROL: ${rel}, a name the game loads, keeps the BOM sentence, and its fix`,
        !!r && /HOI4 won't read it/.test(r.message) && !r.notLoadedByName && r.autoFix !== false && !/not loaded by HOI4 at all/.test(r.message), r && r.message);
    }
    // …and the rule's help on the page says so too: it said every name must end in _l_<language>.yml, languages.yml included
    const { stripJsComments } = require("./testlib-strip-comments.js");
    const mhSrc = stripJsComments(fs.readFileSync(path.join(__dirname, "public", "modhealth.js"), "utf8"));
    const helpAt = mhSrc.indexOf("const RULE_HELP = {");   // (the rule's key appears twice before it: a chip label and the fix list)
    const bomHelp = helpAt === -1 ? null : /loc_missing_bom:\s*"(.*)",?[ \t]*\r?$/m.exec(mhSrc.slice(helpAt));
    rec("the BOM rule's help names localisation/languages.yml as the one exception, as the scan does",
      !!bomHelp && /its name has to end in _l_<language>\.yml \([^)]*localisation\/languages\.yml excepted\)/.test(bomHelp[1]), bomHelp && bomHelp[1].slice(-400));

    console.log("\n-- the \"Will it crash?\" card says what the list says --");
    const crash = await (await fetch(BASE + "/api/modhealth/loc-check?modPath=" + encodeURIComponent(mod))).json();
    const crashRow = (rel) => (crash.problems || []).find((p) => p.file === rel && p.issue === "no_bom");
    const firstSentence = news ? (news.message.split(/(?<=\.)\s+/)[0] || "") : "";
    const cn = crashRow(L + "zz_news.yml");
    rec("⭐ its row for the file says the list's sentence", !!cn && firstSentence.length > 20 && cn.message.includes(firstSentence), cn && cn.message);
    rec("…and the rename, and that the BOM alone is not the repair",
      !!cn && cn.message.includes('Rename it to "zz_news_l_english.yml"') && /a BOM alone does not make the game load a file/.test(cn.message) && !/HOI4 won't read it/.test(cn.message), cn && cn.message);
    rec("…word for word as the list says it (no \"Add the BOM\" on the list for it to point at)", !!cn && !!news && cn.message === news.message, cn && cn.message);
    const co = crashRow(L + "zz_oldnews.yml");
    rec("⭐ of the BOM-less old copy it says what the list says: no rename, copy what is needed",
      !!co && !!oldNews && co.message === oldNews.message && !/Rename it/.test(co.message), co && co.message);
    const cc = crashRow(L + "zz_nobom_l_english.yml");
    rec("THE CONTROL: a file the game loads keeps the card's BOM sentence", !!cc && /HOI4 won't read it/.test(cc.message), cc && cc.message);

    console.log("\n-- the page: no button for a name whose text is already written, and it says why --");
    const vetoed = [...UNLOADED.map((u) => nameRow(u.id)), tt, ...oldRows, nameRow("zz_only_in_same"), nameRow("zz_only_in_repl")].filter(Boolean);
    const page = openPage(mod);
    await page.load();
    for (const r of vetoed) {
      const c = page.card(r);
      rec(`${r.entityId}: its card has no fix button`, !!c && !/mh-aifixbtn/.test(c), c ? c.slice(0, 200) : "no card");
      rec(`…and says why, naming the file`, !!c && /mh-nofix/.test(c) && c.includes(esc(r.locTextInUnloadedFile)) && /does not load because of its name/.test(c), c ? c.slice(-320) : "no card");
    }
    // #a-rename-that-makes-two-texts-compete — the card's own line says what the row says
    for (const r of oldRows.filter(Boolean)) {
      const line = (page.card(r) || "").split('class="mh-nofix"')[1] || "";
      rec(`⭐ ${r.entityId} (the old copy): the card's line says to copy the line across, not to rename the file`,
        /Copy its line into a file the game loads/.test(line) && !/Rename that file/.test(line), line.slice(0, 320));
    }
    {
      const r = nameRow("zz_in_typo_file");
      const line = (page.card(r) || "").split('class="mh-nofix"')[1] || "";
      rec("THE CONTROL: a file whose keys nothing else defines: the card's line says to rename it", /Rename that file, as above/.test(line) && !/Copy its line/.test(line), line.slice(0, 320));
    }
    for (const r of [nowhere, ttNowhere].filter(Boolean)) {
      const c = page.card(r);
      rec(`THE CONTROL: ${r.entityId}'s card offers the deterministic Auto-fix`, !!c && /🩹 Auto-fix/.test(c) && !/mh-nofix/.test(c), c ? c.slice(0, 200) : "no card");
    }
    console.log("\n-- the page: no \"Add the BOM\" on a BOM-less file the game skips by its name, and it says why --");
    for (const [r, says, label] of [[news, /Rename it, as above, and Mod Health offers “Add the BOM” for it under its new name/, "zz_news.yml"],
      [oldNews, /Copy any line you still need from it into a file the game loads, as above/, "zz_oldnews.yml (an old copy)"]]) {
      const c = r ? page.card(r) : null;
      rec(`⭐ ${label}: its card has no button`, !!c && !/mh-aifixbtn/.test(c), c ? c.slice(0, 200) : "no card");
      const line = (c || "").split('class="mh-nofix"')[1] || "";
      rec(`…and its line says the game skips the file by its name, and what to do`, /the game skips this file because of its name, and a BOM alone would not change that/.test(line) && says.test(line), line.slice(0, 320));
    }
    for (const rel of [L + "zz_nobom_l_english.yml", "localisation/languages.yml"]) {
      const c = bomRow(rel) ? page.card(bomRow(rel)) : null;
      rec(`THE CONTROL: ${rel}'s card keeps "Add the BOM"`, !!c && /🩹 Add the BOM/.test(c) && !/mh-nofix/.test(c), c ? c.slice(0, 200) : "no card");
    }

    console.log("\n-- Fix all, clicked: it sends none of them, and no file the game loads gains a text for them --");
    const VETOED_KEYS = vetoed.map((r) => r.locKey || r.entityId);
    const skippedBefore = fs.readFileSync(path.join(mod, L + "zz_SAD_I_english.yml"));
    const SKIPPED_NO_BOM = [L + "zz_news.yml", L + "zz_oldnews.yml", L + "zz_taken.yml"];
    const noBomBefore = SKIPPED_NO_BOM.map((rel) => fs.readFileSync(path.join(mod, rel)));
    await page.clickFixAll();
    const sent = page.posts.filter((p) => p.url === "/api/modhealth/fix-batch").flatMap((p) => p.body.problems);
    rec("THE CONTROL: Fix all ran, and sent the two fixable names", ["zz_nowhere", "zz_tt_nowhere"].every((id) => sent.some((p) => p.entityId === id)), sent.map((p) => p.entityId));
    rec("⭐ …and none whose text is in a file the game skips", !sent.some((p) => VETOED_KEYS.includes(p.locKey || p.entityId) || p.locTextInUnloadedFile), sent.map((p) => p.entityId));
    rec("⭐ …and no BOM row of a file the game skips by its name", !sent.some((p) => p.rule === "loc_missing_bom" && (p.notLoadedByName || SKIPPED_NO_BOM.includes(p.file))),
      sent.filter((p) => p.rule === "loc_missing_bom").map((p) => p.file));
    rec("THE CONTROL: it sent the BOM rows of the files the game loads", [L + "zz_nobom_l_english.yml", "localisation/languages.yml"].every((rel) => sent.some((p) => p.rule === "loc_missing_bom" && p.file === rel)),
      sent.filter((p) => p.rule === "loc_missing_bom").map((p) => p.file));
    const keysAfter = loadedKeys(mod);
    rec("⭐ no file the game loads gained a text for any of them", VETOED_KEYS.every((k) => !keysAfter.has(k)), VETOED_KEYS.filter((k) => keysAfter.has(k)));
    rec("THE CONTROL: it wrote the two fixable keys", keysAfter.has("zz_nowhere") && keysAfter.has("zz_tt_nowhere"), [...keysAfter]);
    rec("the skipped file holding their text is byte-identical", fs.readFileSync(path.join(mod, L + "zz_SAD_I_english.yml")).equals(skippedBefore));
    rec("⭐ …and so is every BOM-less one the game skips: Fix all added no BOM to them", SKIPPED_NO_BOM.every((rel, i) => fs.readFileSync(path.join(mod, rel)).equals(noBomBefore[i])),
      SKIPPED_NO_BOM.map((rel) => fs.readFileSync(path.join(mod, rel)).slice(0, 4).toString("hex")));
    rec("THE CONTROL: the files the game loads gained their BOM", [L + "zz_nobom_l_english.yml", "localisation/languages.yml"].every((rel) => fs.readFileSync(path.join(mod, rel)).slice(0, 3).equals(UTF8_BOM)));
    const rescanned = await scan(mod);
    rec("a rescan still reports each of them, still with no fix",
      vetoed.every((r) => rescanned.some((p) => p.rule === r.rule && p.entityId === r.entityId && p.autoFix === false && p.locTextInUnloadedFile === r.locTextInUnloadedFile)),
      rescanned.filter((p) => VETOED_KEYS.includes(p.entityId)).map((p) => [p.entityId, p.autoFix]));
    rec("⭐ …and still names each BOM-less file the game skips, with no fix", SKIPPED_NO_BOM.every((rel) => rescanned.some((p) => p.rule === "loc_missing_bom" && p.file === rel && p.notLoadedByName && p.autoFix === false)),
      rescanned.filter((p) => p.rule === "loc_missing_bom").map((p) => [p.file, p.autoFix]));

    console.log("\n-- a client that sends them anyway is refused: both routes honour the scan's veto, not only the page's Fix all filter --");
    const snap = hashTree(mod);
    const batch = await post("/api/modhealth/fix-batch", { modPath: mod, problems: vetoed });
    rec("Fix all's route refuses every one", (batch.fixed || 0) === 0 && (batch.results || []).filter((r) => r.error).length === vetoed.length, batch);
    for (const p of vetoed) {
      const one = await post("/api/modhealth/fix", { modPath: mod, problem: p, apiKey: "" });
      rec(`the card's route refuses ${p.entityId}`, !!one.error && !one.ok, one);
    }
    rec("…and nothing in the mod changed", changedFiles(snap, hashTree(mod)).length === 0, changedFiles(snap, hashTree(mod)));

    console.log("\n-- \"Add the BOM\" clicked on a file the game skips by its name (an older page's row) says the rename is still to do --");
    const mod2 = path.join(MODS, "bom_card");
    W(mod2, "descriptor.mod", 'version="1"\nname="BOM Card"\nsupported_version="1.20.*"\n');
    W(mod2, "localisation/news_events.yml", 'l_english:\n zz_headline:0 "Headline"\n');                  // Old World Blues' shape
    W(mod2, "localisation/english/zz_wide.yml", Buffer.concat([Buffer.from([0xFF, 0xFE]), Buffer.from('l_english:\n zz_wide_key:0 "Wide"\n', "utf16le")]));
    W(mod2, "localisation/english/zz_plain_l_english.yml", 'l_english:\n zz_plain:0 "Plain"\n zz_headline_old:0 "Today"\n');   // THE CONTROL
    W(mod2, "localisation/english/zz_stale.yml", 'l_english:\n zz_headline_old:0 "Yesterday"\n');         // an old copy, no BOM
    W(mod2, "localisation/languages.yml", 'l_english:\n english:0 "English"\n');                          // THE CONTROL
    const rows2 = await scan(mod2);
    const SKIPPED2 = ["localisation/news_events.yml", "localisation/english/zz_wide.yml", "localisation/english/zz_stale.yml"];
    rec("the scan offers no \"Add the BOM\" on any of the three files the game skips (the page shows no button for it)",
      SKIPPED2.every((rel) => rows2.some((q) => q.rule === "loc_missing_bom" && q.file === rel && q.autoFix === false && q.notLoadedByName)),
      rows2.filter((q) => q.rule === "loc_missing_bom").map((q) => [q.file, q.autoFix]));
    rec("…and names the UTF-16 one's new name, read through its encoding",
      rows2.some((q) => q.rule === "loc_missing_bom" && q.file === "localisation/english/zz_wide.yml" && q.rename === "zz_wide_l_english.yml"),
      rows2.filter((q) => q.rule === "loc_missing_bom").map((q) => [q.file, q.rename]));
    // the card posts { modPath, problem, apiKey }, the problem being the row as scanned (public/modhealth.js)
    const click = async (rel) => {
      const p = rows2.find((q) => q.rule === "loc_missing_bom" && q.file === rel);
      return p ? post("/api/modhealth/fix", { modPath: mod2, problem: p, apiKey: "" }) : { error: "no BOM row for " + rel };
    };
    const a = await click("localisation/news_events.yml");
    rec("⭐ UTF-8: it adds the BOM", a.ok === true && fs.readFileSync(path.join(mod2, "localisation/news_events.yml")).slice(0, 3).equals(UTF8_BOM), a);
    rec("⭐ …and does not say the names will now load: it says the game still skips the file, and the new name",
      !!a.summary && !/will now load/.test(a.summary) && /HOI4 still will not load it/.test(a.summary) && a.summary.includes('Rename it to "news_events_l_english.yml"'), a.summary || a);
    const b = await click("localisation/english/zz_wide.yml");
    rec("⭐ UTF-16: it converts the file, and says the same",
      b.ok === true && /Converted/.test(b.summary || "") && /HOI4 still will not load it/.test(b.summary || "") && (b.summary || "").includes('Rename it to "zz_wide_l_english.yml"'), b);
    const s = await click("localisation/english/zz_stale.yml");
    rec("⭐ an old copy: it says the game still skips the file, and not to rename it but to copy what is needed",
      s.ok === true && /HOI4 still will not load it/.test(s.summary || "") && !/Rename it/.test(s.summary || "")
        && (s.summary || "").includes("1 of its keys is already defined, with other text, in files the game loads"), s);
    for (const rel of ["localisation/english/zz_plain_l_english.yml", "localisation/languages.yml"]) {
      const c = await click(rel);
      rec(`THE CONTROL: ${rel}, a name the game loads: "its names will now load in-game"`,
        c.ok === true && /its names will now load in-game/.test(c.summary || "") && !/still will not load/.test(c.summary || ""), c);
    }
  } catch (e) {
    console.error(e);
    fails.push("threw: " + e.message);
  } finally {
    if (server) { try { server.closeAllConnections(); } catch (_) { /* older node */ } server.close(); }
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp: left to the OS */ }
    for (const f of fails) console.log("   FAILED: " + f);
    console.log("\n" + (fails.length ? "FAILED " + fails.length + "/" + checks : "PASSED " + checks + "/" + checks));
    process.exitCode = fails.length || checks < 94 ? 1 : 0;
    setTimeout(() => process.exit(process.exitCode), 300).unref();
  }
})();
