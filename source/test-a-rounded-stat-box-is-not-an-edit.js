// ⛔ #a-rounded-stat-box-is-not-an-edit — A STABILITY OR WAR SUPPORT BOX SHOWING WHAT IT WAS FILLED WITH IS NOT AN EDIT.
//
// Countries → Save Details. The Stability and War support boxes show the country's share as a whole percent
// (Math.round(v * 100)), and the page sent the box back as value / 100. A country whose history says
// `set_stability = 0.575` — The Road to 56's China, the one such country among the 2,844 probed across eight corpora — shows
// 57, so a Save Details that changed nothing sent 0.57: the save wrote `set_stability = 0.57` and, the history being the base
// mod's, copied the whole 'CHI - China.txt' into the mod, where it hides every later change of the base mod's (a follow-up of
// the final bug pass, measured on c10c4afc and release-1.0.8).
// Held here with public/country-setup.js's own setStatField / statPercentToSend on stub boxes, filled from
// /api/history/country-details the way loadCountryDetails fills them:
//   1. a box still showing 57 for 0.575 sends null, and so does War support's untouched 30;
//   2. that save answers {ok, unchanged}: nothing copied into the mod, no backup;
//   3. [CONTROL] the body the page sent before (0.57) is written, copying the history in — the server writes what it is sent;
//   4. a box the modder typed into sends its value, and the save changes that one line;
//   5. a box showing the game's default sends null, as before.
// Back-out control: without the "still showing what it was filled with" test, 1 and 2 fail.
// No fixed port (listen(0)); every file is in this test's own mkdtemp folder, the base game a fixture of its own.
"use strict";
require("./testlib-own-app-data.js");
const fs = require("fs");
const os = require("os");
const path = require("path");

const T = fs.mkdtempSync(path.join(os.tmpdir(), "nova-rounded-stat-"));
for (const [k, sub] of [["NOVA_HOME_DIR", "home"], ["HOI4_USER_DIR", "hoi4-user"], ["NOVA_DOCUMENTS_DIR", "Documents"],
  ["HOI4_MODS_ROOT", "mods"], ["HOI4_WORKSHOP_ROOT", "workshop"]]) {
  process.env[k] = path.join(T, sub);
  fs.mkdirSync(process.env[k], { recursive: true });
}
const write = (p, text) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p; };
const GAME = path.join(T, "game");
write(path.join(GAME, "hoi4.exe"), "");
process.env.HOI4_ROOT = GAME;
process.env.NOVA_TEST_GAME_DETECTION = "off";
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
const backups = () => { try { return fs.readdirSync(BACKUP_DIR).length; } catch (_) { return 0; } };

// The Road to 56's China's shape: a share that is not a whole percent.
const CHARLIE = [
  "capital = 613",
  "set_research_slots = 3",
  "set_stability = 0.575",
  "set_war_support = 0.3",
  "set_politics = {",
  "\truling_party = neutrality",
  "\tlast_election = \"1932.1.1\"",
  "\telection_frequency = 48",
  "\telections_allowed = no",
  "}",
  "set_popularities = {",
  "\tdemocratic = 10",
  "\tfascism = 20",
  "\tcommunism = 5",
  "\tneutrality = 65",
  "}",
  "",
].join("\r\n");
// …and a country that sets no stability of its own: its box shows the default.
const DELTA = ["capital = 614", "set_politics = {", "\truling_party = neutrality", "\telections_allowed = no", "}", ""].join("\r\n");
write(path.join(GAME, "history", "countries", "ZZC - Charlie.txt"), CHARLIE);
write(path.join(GAME, "history", "countries", "ZZD - Delta.txt"), DELTA);
write(path.join(GAME, "common", "country_tags", "00_countries.txt"), 'ZZC = "countries/Charlie.txt"\nZZD = "countries/Delta.txt"\n');
const MOD = path.join(process.env.HOI4_MODS_ROOT, "zz_round");
write(path.join(MOD, "descriptor.mod"), 'version="1.0"\nname="ZZ Round"\nsupported_version="1.*"\n');
const MINE = path.join(MOD, "history", "countries");

// public/country-setup.js, as it ships: the three functions that fill a stat box and read it back.
const SRC = fs.readFileSync(path.join(__dirname, "public", "country-setup.js"), "utf8");
function lift(name) {
  const bare = maskJsLiterals(SRC);
  const hits = [...bare.matchAll(new RegExp(`\\bfunction\\s+${name}\\s*\\(`, "g"))];
  if (hits.length !== 1) throw new Error(`country-setup.js: ${hits.length} definitions of ${name}()`);
  const body = jsBodyAt(bare, hits[0].index);
  if (!body) throw new Error(`country-setup.js: no body for ${name}()`);
  return SRC.slice(hits[0].index, body[1] + 1);
}
const page = new Function(`${lift("markUserEdited")}\n${lift("setStatField")}\n${lift("statPercentToSend")}\nreturn { setStatField, statPercentToSend };`)();
// An <input>: what is put into .value reads back as a string, as in the page.
const box = () => {
  let v = "";
  return { get value() { return v; }, set value(x) { v = x === null || x === undefined ? "" : String(x); }, dataset: {}, style: {}, title: "", removeAttribute(k) { delete this[k]; } };
};
const pct = (v) => Math.round(v * 100);

const { createApp } = require("./server.js");

(async () => {
  let srv = null;
  try {
    srv = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.once("error", rej); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const getJson = (route) => fetch(base + route).then((r) => r.json());
    const save = (tag, details) => fetch(base + "/api/history/save-country-details", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tag, modPath: MOD, details }),
    }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const ideo = await getJson(`/api/ideologies?modPath=${encodeURIComponent(MOD)}`);
    const IDS = ((ideo && ideo.ideologies) || []).map((i) => i.id).filter(Boolean);
    // loadCountryDetails, then saveCountryDetails' body: `typed` stands in for the modder typing into a box.
    const pageFor = async (tag, typed) => {
      const r = await getJson(`/api/history/country-details?tag=${tag}&modPath=${encodeURIComponent(MOD)}`);
      const d = r.details, defs = r.defaults || {};
      const stab = box(), ws = box();
      page.setStatField(stab, d.stability, defs.stability, pct);
      page.setStatField(ws, d.warSupport, defs.warSupport, pct);
      for (const [el, v] of [[stab, typed && typed.stability], [ws, typed && typed.warSupport]]) {
        if (v !== undefined) { el.value = String(v); el.dataset.csDefault = ""; } // the input handler's markUserEdited
      }
      const details = {
        researchSlots: d.researchSlots === null || d.researchSlots === undefined ? null : Math.round(d.researchSlots),
        stability: page.statPercentToSend(stab),
        warSupport: page.statPercentToSend(ws),
        convoys: d.convoys === null || d.convoys === undefined ? null : parseInt(String(d.convoys), 10),
        politics: {
          rulingParty: d.politics.rulingParty || "neutrality",
          electionsAllowed: d.politics.electionsAllowed || "no",
          lastElection: String(d.politics.lastElection || "").trim(),
          electionFrequency: d.politics.electionFrequency !== null && d.politics.electionFrequency !== undefined ? parseInt(String(d.politics.electionFrequency), 10) : 48,
        },
        popularities: Object.fromEntries(IDS.map((id) => [id, d.popularities && d.popularities[id] !== undefined ? parseFloat(String(d.popularities[id])) : 0])),
      };
      return { stab, ws, d, details };
    };

    console.log("\n1. ⭐⭐ the boxes show 57 and 30, and an untouched box sends null");
    const p = await pageFor("ZZC");
    rec("(fixture) Charlie's stability 0.575 shows as 57, war support 0.3 as 30", p.stab.value === "57" && p.ws.value === "30", [p.stab.value, p.ws.value, p.d.stability]);
    rec("⭐⭐ …and both send null", p.details.stability === null && p.details.warSupport === null, [p.details.stability, p.details.warSupport]);

    console.log("\n2. ⭐⭐⭐ that Save Details changes nothing and copies nothing");
    {
      const bk = backups();
      const r = await save("ZZC", p.details);
      rec("answers ok, unchanged", r.status === 200 && r.body && r.body.ok === true && r.body.unchanged === true, r.body);
      rec("…⭐⭐⭐ no copy of 'ZZC - Charlie.txt' in the mod, no backup", !fs.existsSync(MINE) && backups() === bk, { mine: fs.existsSync(MINE) ? fs.readdirSync(MINE) : null });
    }

    console.log("\n3. [CONTROL] the body the page sent before: 0.57, which the save writes");
    {
      const r = await save("ZZC", { ...p.details, stability: Math.round(0.575 * 100) / 100 });
      const t = fs.existsSync(path.join(MINE, "ZZC - Charlie.txt")) ? fs.readFileSync(path.join(MINE, "ZZC - Charlie.txt"), "utf8") : "";
      rec("set_stability = 0.57 is written, the history copied into the mod", r.body && r.body.ok === true && /\bset_stability = 0\.57\r\n/.test(t), { body: r.body, t: t.slice(0, 120) });
      fs.rmSync(MINE, { recursive: true, force: true }); // only this test's own temp mod: back to inheriting
    }

    console.log("\n4. a box the modder typed into sends its value, and the save changes that line only");
    {
      const q = await pageFor("ZZC", { stability: 60 });
      rec("typed 60: sends 0.6, war support still null", q.details.stability === 0.6 && q.details.warSupport === null, [q.details.stability, q.details.warSupport]);
      const r = await save("ZZC", q.details);
      const t = fs.existsSync(path.join(MINE, "ZZC - Charlie.txt")) ? fs.readFileSync(path.join(MINE, "ZZC - Charlie.txt"), "utf8") : "";
      rec("…the save writes set_stability = 0.6 and nothing else", r.body && r.body.ok === true && t === CHARLIE.replace("set_stability = 0.575", () => "set_stability = 0.6"), JSON.stringify(t));
    }

    console.log("\n5. a box showing the default sends null");
    {
      const q = await pageFor("ZZD");
      rec("Delta sets no stability: its box is a default and sends null", q.stab.dataset.csDefault === "1" ? q.details.stability === null : q.stab.value === "" && q.details.stability === null,
        { value: q.stab.value, def: q.stab.dataset.csDefault, sent: q.details.stability });
      const typed = await pageFor("ZZD", { stability: 45 });
      rec("[CONTROL] typed into, it sends the value", typed.details.stability === 0.45, typed.details.stability);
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
