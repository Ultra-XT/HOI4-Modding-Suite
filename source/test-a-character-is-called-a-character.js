// ⛔ #a-character-is-not-an-idea — MOD HEALTH CALLS A CHARACTER A CHARACTER, AND SENDS EACH CARD TO THE MAKER THAT OWNS IT.
//
// A character is INDEXED as an idea (mod-index.js's scanCharacters marks it fromCharacter), so `add_ideas = <its advisor
// token>` resolves and the orphan rule can tell it apart. The rows read that index type straight off the entity, so a
// character with no name text was reported as 'Missing localization name key … for idea "GER_x"', one defined twice as
// 'Duplicate idea ID "GER_x"', a broken reference in its advisor block as 'idea "GER_x" references …' — and every one of
// those cards deep-linked to "↗ Open in National Spirits", a maker that does not show characters. The page's own table
// already had a character entry; no row ever reached it. The same table sent equipment to the Research Tree, where Home's
// progress strip (and the Research Tree's own "Open in Military" link) sends it to the Military tab, and a `unit` row (a
// division names group nothing defines) had no link at all.
//
// The rows now name a character as one (mod-index.js's entityKind); the entity keeps its index type, which the counts,
// the orphan rule and the reference lookups read. One consequence, accepted: the localisation fix picks its target file
// by that type, so a character's missing name now lands in the mod's *character* localisation file rather than its
// *idea* one, when it has both.
//
// What this pins, through the requests the Mod Health page sends and its own public/modhealth.js running in a sandbox with a
// minimal DOM against a real server:
//   • missing_localization, duplicate_id and broken_reference on a character say "character", and an idea's still say "idea";
//   • the index still counts characters and spirits apart, as before;
//   • a character's card links to the page Home's progress strip names for characters, equipment's and a unit's to the one it
//     names for equipment (derived from public/home.js and the page's own nav, never typed in);
//   • the per-card fix writes a character's missing name into the character localisation file, and nothing else changes.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");

// Every folder Nova writes to is this test's own, set BEFORE server.js loads, which reads them as it loads.
const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-character-kind-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods");
for (const d of [APP, MODS, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  GEMINI_API_KEY: "",
});
const { createApp } = require("./server.js");
const { maskJsComments } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (detail === undefined ? "" : "   " + (typeof detail === "string" ? detail.slice(0, 260) : JSON.stringify(detail).slice(0, 260))));
  if (!ok) fails.push(label);
};
const write = (root, rel, body) => {
  const p = path.join(root, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, body, "utf8");
  return p;
};
const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// ── public/modhealth.js, run as the page runs it (the harness of test-a-name-the-game-cannot-localise-is-not-auto-fixed.js) ──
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
    fetch: (url, opts) => track(fetch(base + url, opts).then((res) => ({ ok: res.ok, status: res.status, json: () => track(res.json()) }))),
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
  const content = () => context.document.getElementById("content");
  return {
    card: (p) => {
      const anchor = '<div class="meta">' + esc(p.entityType + " · " + p.entityId);
      return content().innerHTML.split('<div class="mh-problem ').slice(1).find((c) => c.includes(anchor)) || null;
    },
    async load() { for (const f of ready) await f(); await settle(); },
  };
}
const linkOf = (card) => {
  const m = card ? /<a class="mh-open" href="([^"]+)"[^>]*>↗ Open in ([^<]+)<\/a>/.exec(card) : null;
  return m ? { href: m[1], label: m[2] } : null;
};

// ── what the expected links are, derived: Home's progress strip names each maker's page, the page's own nav its name ──
const HOME = maskJsComments(fs.readFileSync(path.join(__dirname, "public", "home.js"), "utf8"));
const stepHref = (key) => (new RegExp('\\{\\s*key:\\s*"' + key + '"[^}]*?href:\\s*"([^"]+)"').exec(HOME) || [])[1] || null;
const NAV = fs.readFileSync(path.join(__dirname, "public", "modhealth.html"), "utf8");
const navLabel = (href) => (new RegExp('<a href="' + href.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + '" class="suite-nav-link"[^>]*>([^<]+)</a>').exec(NAV) || [])[1] || null;
const maker = (key) => { const href = stepHref(key); return href ? { href, label: navLabel(href) } : null; };

const CHAR = (id, body) => `\t${id} = {\n\t\tname = ${id}\n${body}\t}\n`;
const LEADER = "\t\tcountry_leader = {\n\t\t\tideology = despotism\n\t\t\texpire = \"1965.1.1.1\"\n\t\t\tid = -1\n\t\t}\n";
const ADVISER = "\t\tadvisor = {\n\t\t\tslot = political_advisor\n\t\t\tidea_token = GER_d6_adviser_token\n\t\t\ton_add = { country_event = d6_missing.1 }\n\t\t}\n";

let server;
(async () => {
  try {
    server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
    const BASE = "http://127.0.0.1:" + server.address().port;

    // ── a mod with a character and an idea in each of the three shapes, plus an equipment and a unit row ───────────
    const mod = fs.mkdtempSync(path.join(MODS, "kinds-"));
    write(mod, "descriptor.mod", 'name="characters and ideas"\nsupported_version="1.20.*"\n');
    write(mod, "common/characters/GER_d6.txt", "characters = {\n"
      + CHAR("GER_d6_nameless", LEADER) + CHAR("GER_d6_twice", LEADER) + CHAR("GER_d6_adviser", ADVISER) + "}\n");
    write(mod, "common/characters/GER_d6_copy.txt", "characters = {\n" + CHAR("GER_d6_twice", LEADER) + "}\n");
    write(mod, "common/ideas/d6_ideas.txt", "ideas = {\n\tcountry = {\n"
      + "\t\td6_nameless_idea = {\n\t\t\tremoval_cost = -1\n\t\t\ton_add = { country_event = d6_missing.2 }\n\t\t}\n"
      + "\t\td6_twice_idea = {\n\t\t\tremoval_cost = -1\n\t\t}\n\t}\n}\n");
    write(mod, "common/ideas/d6_ideas_copy.txt", "ideas = {\n\tcountry = {\n\t\td6_twice_idea = {\n\t\t\tremoval_cost = -1\n\t\t}\n\t}\n}\n");
    write(mod, "common/units/equipment/d6_equipment.txt", "equipments = {\n\td6_dup_equipment = {\n\t\tyear = 1936\n\t}\n}\n");
    write(mod, "common/units/equipment/d6_equipment_copy.txt", "equipments = {\n\td6_dup_equipment = {\n\t\tyear = 1936\n\t}\n}\n");
    write(mod, "history/units/GER_d6_oob.txt", "division_template = {\n\tname = \"D6 Infantry\"\n\tdivision_names_group = D6_NO_SUCH_GROUP\n"
      + "\tregiments = {\n\t\tinfantry = { x = 0 y = 0 }\n\t}\n}\n");
    // Three localisation files, so where a fix writes says which type it was told: one whose name holds neither word (and
    // sorts first, so it is where a key goes when no name matches), one for characters, one for ideas.
    const MISC = write(mod, "localisation/english/a_d6_misc_l_english.yml", "﻿l_english:\n d6_misc_key:0 \"Misc\"\n");
    const CHARS = write(mod, "localisation/english/d6_characters_l_english.yml", "﻿l_english:\n GER_d6_twice:0 \"Twice\"\n GER_d6_adviser:0 \"Adviser\"\n");
    const IDEAS = write(mod, "localisation/english/d6_ideas_l_english.yml", "﻿l_english:\n d6_twice_idea:0 \"Twice idea\"\n");

    // The page's own scan request (public/modhealth.js, scan()).
    const scan = await (await fetch(BASE + "/api/mod/index?fresh=1&modPath=" + encodeURIComponent(mod))).json();
    const problems = scan.problems || [];
    const row = (rule, id, ref) => problems.find((p) => p.rule === rule && p.entityId === id && (ref === undefined || p.refId === ref));

    console.log("\n-- a character's rows call it a character --");
    {
      const ml = row("missing_localization", "GER_d6_nameless");
      rec("missing name: entityType is character", !!ml && ml.entityType === "character", ml && ml.entityType);
      rec("...and the message says character", !!ml && ml.message.includes('for character "GER_d6_nameless"') && !/\bfor idea\b/.test(ml.message), ml && ml.message);
      const dup = row("duplicate_id", "GER_d6_twice");
      rec("defined twice: entityType is character", !!dup && dup.entityType === "character", dup && dup.entityType);
      rec("...and the message says character", !!dup && dup.message.startsWith('Duplicate character ID "GER_d6_twice" is defined 2 times'), dup && dup.message);
      const br = row("broken_reference", "GER_d6_adviser", "d6_missing.1");
      rec("broken reference from its advisor block: entityType is character", !!br && br.entityType === "character", br && br.entityType);
      rec("...and the message says character", !!br && br.message.startsWith('character "GER_d6_adviser" references event "d6_missing.1"'), br && br.message);
      const asIdea = problems.filter((p) => /^GER_d6_/.test(p.entityId || "") && (p.entityType === "idea" || /\bidea "GER_d6_/.test(p.message || "")));
      rec("no row about a character calls it an idea", asIdea.length === 0, asIdea.map((p) => p.rule + " " + p.entityId));
    }

    console.log("\n-- an idea's rows still call it an idea --");
    {
      const ml = row("missing_localization", "d6_nameless_idea");
      rec("missing name: entityType idea, 'for idea'", !!ml && ml.entityType === "idea" && ml.message.includes('for idea "d6_nameless_idea"'), ml && [ml.entityType, ml.message]);
      const dup = row("duplicate_id", "d6_twice_idea");
      rec("defined twice: entityType idea, 'Duplicate idea ID'", !!dup && dup.entityType === "idea" && dup.message.startsWith('Duplicate idea ID "d6_twice_idea"'), dup && [dup.entityType, dup.message]);
      const br = row("broken_reference", "d6_nameless_idea", "d6_missing.2");
      rec("broken reference: entityType idea, 'idea \"…\" references'", !!br && br.entityType === "idea" && br.message.startsWith('idea "d6_nameless_idea" references'), br && [br.entityType, br.message]);
      const eq = row("duplicate_id", "d6_dup_equipment");
      rec("an equipment defined twice is still equipment", !!eq && eq.entityType === "equipment" && eq.message.startsWith('Duplicate equipment ID'), eq && [eq.entityType, eq.message]);
    }

    console.log("\n-- the index still hosts characters as ideas, and counts them apart --");
    {
      const c = scan.counts || {};
      rec("four character definitions, three spirit definitions", c.character === 4 && c.spirit === 3, { character: c.character, spirit: c.spirit, idea: c.idea });
    }

    console.log("\n-- the page sends each card to the maker that owns it --");
    {
      const ch = maker("character"), id = maker("spirit"), mil = maker("equipment");
      rec("Home's progress strip and the page's nav name the character, spirit and equipment makers", !!(ch && ch.label && id && id.label && mil && mil.label),
        { ch, id, mil });
      // The `unit` row's fix is a template's names group, which the equipment maker's page edits: its own script writes the key.
      const milHtml = mil ? fs.readFileSync(path.join(__dirname, "public", mil.href), "utf8") : "";
      const scripts = [...milHtml.matchAll(/<script src="\.\/([^"?]+)/g)].map((m) => m[1]);
      const writesGroup = scripts.filter((s) => fs.existsSync(path.join(__dirname, "public", s))
        && /\bdivision_names_group\s*:/.test(maskJsComments(fs.readFileSync(path.join(__dirname, "public", s), "utf8"))));
      rec("...and that page's own script writes a template's division_names_group", writesGroup.length > 0, { page: mil && mil.href, scripts });

      const page = openPage(BASE, mod);
      await page.load();
      const want = (p, m, label) => {
        const got = linkOf(p ? page.card(p) : null);
        rec(label, !!got && !!m && got.href === m.href && got.label === m.label, { got, want: m });
      };
      want(row("missing_localization", "GER_d6_nameless"), ch, "a character's missing name opens the character maker");
      want(row("duplicate_id", "GER_d6_twice"), ch, "a character defined twice opens the character maker");
      want(row("broken_reference", "GER_d6_adviser", "d6_missing.1"), ch, "a character's broken reference opens the character maker");
      want(row("missing_localization", "d6_nameless_idea"), id, "CONTROL: an idea's missing name still opens the spirit maker");
      want(row("duplicate_id", "d6_dup_equipment"), mil, "an equipment defined twice opens the maker Home links equipment to");
      want(row("division_names_group_undefined", "D6_NO_SUCH_GROUP"), mil, "a division names group nothing defines opens it too");
    }

    console.log("\n-- the per-card fix writes a character's name into the character localisation file --");
    {
      const ml = row("missing_localization", "GER_d6_nameless");
      const misc = fs.readFileSync(MISC), ideas = fs.readFileSync(IDEAS);
      // The card's own request body (public/modhealth.js, the .mh-aifixbtn handler).
      const r = await (await fetch(BASE + "/api/modhealth/fix", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modPath: mod, problem: ml, apiKey: "" }),
      })).json();
      rec("the fix is applied", !!r && r.ok === true && !r.error, r);
      rec("...into the character localisation file", /^\s*GER_d6_nameless:\d*\s*"/m.test(fs.readFileSync(CHARS, "utf8")), fs.readFileSync(CHARS, "utf8"));
      rec("...and the idea and other localisation files are byte-identical", fs.readFileSync(IDEAS).equals(ideas) && fs.readFileSync(MISC).equals(misc));
    }
  } catch (e) {
    console.error(e);
    fails.push("threw: " + e.message);
  } finally {
    if (server) { try { server.closeAllConnections(); } catch (_) { /* older node */ } server.close(); }
    try { fs.rmSync(SBX, { recursive: true, force: true }); } catch (_) { /* scratch only */ }
    if (fails.length) console.log("\nfailed:\n" + fails.map((f) => "  " + f.slice(0, 150)).join("\n"));
    console.log("\n" + (fails.length ? "FAILED " + fails.length + "/" + checks : "PASSED " + checks + "/" + checks));
    process.exitCode = fails.length ? 1 : 0;
    setTimeout(() => process.exit(process.exitCode), 300).unref();
  }
})();
