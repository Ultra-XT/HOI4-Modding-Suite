// ⛔ #loc-value-ends-at-the-last-quote — A LOCALISATION VALUE IS READ TO THE LAST QUOTE ON ITS LINE, BY EVERY READER.
//
// HOI4 takes a value to the last quote on its line, and the base game relies on it: its english files carry 446 values
// with BARE inner quotes (measured 2026-11-29), such as
//
//     stability.37.t: ""A Somber and Sacred Duty""
//     news.190.c: "A symbol of the "dear friendship" between our nations."
//
// parseLocalizationFile closed a value at its FIRST unescaped quote, so the first read as "" and the second as
// "A symbol of the ". Every page that shows a name reads that parser (getLocalizationMap), so the Events editor showed the
// cut text, and a Save that changed nothing wrote it into the mod (test-a-plain-save-writes-no-localisation.js). The
// writers' matcher, locLineRegExp, already took the line to its last quote: reader and writer disagreed about where one
// value ended.
//
// The answer is locLineRegExp's, so this test DERIVES every expected value from it rather than typing one in: the value is
// what lies between its group 1 and its group 2. The lines marked "base game" are copied verbatim from the game's own
// english files. Pinned for each reader that ends a value on its line: parseLocalizationFile (and getLocalizationMap
// over it), mod-index's scanLocalization, and the one helper both now ask, locValueCloseQuote. A line with no closing
// quote still takes the multi-line branch, and a trailing `# comment` is still not part of the value.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");

// Every folder Nova writes to is this test's own, set BEFORE server.js loads, which reads them as it loads.
const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-loc-last-quote-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods");
for (const d of [APP, MODS, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "workshop")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"), HOI4_ROOT: "", NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
const S = require("./server.js");
const M = require("./mod-index.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 400)));
  if (!ok) fails.push(label);
};

const BOM = String.fromCharCode(0xfeff);
// [key, line]. The base game's lines are verbatim; the probe lines are the shapes a modder writes around them.
const LINES = [
  ["stability.37.t", ' stability.37.t: ""A Somber and Sacred Duty""'],                                  // base game
  ["DOD_hungary.6.b", ' DOD_hungary.6.b: ""Democracy" at work."'],                                        // base game
  ["news.190.c", ' news.190.c: "A symbol of the "dear friendship" between our nations."'],                // base game
  ["SPA_the_plan_imperial", ' SPA_the_plan_imperial: "The "Plan Imperial""'],                            // base game
  ["NZL_light_tank_equipment_1", ' NZL_light_tank_equipment_1: "Bob Semple "Tank""'],                    // base game
  ["SOV_order_227_desc", ' SOV_order_227_desc: ""It is time to finish retreating. Not one step back!""'], // base game
  ["FE_DIFFICULTY_VERY_EASY_TOOLTIP", ' FE_DIFFICULTY_VERY_EASY_TOOLTIP: "§L"We Can Do It!"§!"'],         // base game
  ["probe_noted", ' probe_noted:0 "Our "friends" in the east" # the modder\'s note'],
  ["probe_hash", '\tprobe_hash:1 "Our "friends" #1 in the world"'],
  ["probe_hash_desc", ' probe_hash_desc:0 "A "quoted" word"   #note after blanks'],
  ["probe_escaped", ' probe_escaped:0 "He said \\"no\\" twice"'],
  ["probe_plain", ' probe_plain:0 "Plain value"'],
];
// What the game shows for each: the text between locLineRegExp's two groups, then unescaped. Only probe_escaped has an
// escape, so its unescaped form is the one value written out here.
const UNESCAPED = { probe_escaped: 'He said "no" twice' };
const rawOf = (text, key) => {
  const m = S.locLineRegExp(key).exec(text);
  return m ? m[0].slice(m[1].length + 1, m[0].length - m[2].length - 1) : null;
};
const MULTI = [' probe_multi:0 "First half', 'second half"'];

function writeMod(name, eol) {
  const mod = path.join(MODS, name);
  const p = path.join(mod, "localisation", "english", `${name}_l_english.yml`);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(path.join(mod, "descriptor.mod"), `name="${name}"\nsupported_version="1.16.*"\n`, "utf8");
  const text = ["l_english:", ...LINES.map((l) => l[1]), ...MULTI, " probe_after:0 \"After the multi-line value\"", ""].join(eol);
  fs.writeFileSync(p, BOM + text, "utf8");
  return { mod, file: p, text };
}

try {
  for (const [label, eol] of [["LF", "\n"], ["CRLF", "\r\n"]]) {
    console.log(`\n[${label}] every reader ends each value where locLineRegExp does`);
    const { mod, file, text } = writeMod(`lastquote_${label.toLowerCase()}`, eol);
    const parsed = S.parseLocalizationFile(file);
    const scanned = M.scanLocalization(mod);
    const map = S.getLocalizationMap(mod);
    for (const [key, line] of LINES) {
      const raw = rawOf(text, key);
      if (raw === null) { rec(`${key}: locLineRegExp matches its line (the expectation comes from it)`, false, line); continue; }
      const want = Object.prototype.hasOwnProperty.call(UNESCAPED, key) ? UNESCAPED[key] : raw;
      const bucket = key.endsWith("_desc") ? "descriptions" : "names";
      rec(`parseLocalizationFile reads ${key} whole`, parsed[bucket][key] === want, { got: parsed[bucket][key], want });
      rec(`getLocalizationMap shows ${key} whole`, map && map[bucket] && map[bucket][key] === want, { got: map && map[bucket] && map[bucket][key], want });
      rec(`scanLocalization reads ${key} whole`, scanned[key] === raw, { got: scanned[key], want: raw });
      const open = line.indexOf('"');
      const close = M.locValueCloseQuote(line, open);
      rec(`locValueCloseQuote closes ${key} where locLineRegExp does`, close !== -1 && line.slice(open + 1, close) === raw, { close, got: close === -1 ? null : line.slice(open + 1, close), want: raw });
    }
    console.log(`\n[${label}] the shapes that did not move`);
    rec("a line with no closing quote still runs on to the next line", parsed.names.probe_multi === "First half\nsecond half", parsed.names.probe_multi);
    rec("…and the entry after it is still its own", parsed.names.probe_after === "After the multi-line value", parsed.names.probe_after);
    rec("a trailing comment is not part of the value", parsed.names.probe_noted === 'Our "friends" in the east' && !/note/.test(parsed.names.probe_noted), parsed.names.probe_noted);
    rec("a plain value is unchanged", parsed.names.probe_plain === "Plain value", parsed.names.probe_plain);
  }

  console.log("\n[locValueCloseQuote] the rule on its own");
  const lv = (s) => { const o = s.indexOf('"'); const c = M.locValueCloseQuote(s, o); return c === -1 ? null : s.slice(o + 1, c); };
  rec("an escaped quote is text, not the close", lv(' k:0 "a \\"b\\" c"') === 'a \\"b\\" c', lv(' k:0 "a \\"b\\" c"'));
  rec("an escaped BACKSLASH before the close does not hide it", lv(' k:0 "C:\\\\"') === "C:\\\\", lv(' k:0 "C:\\\\"'));
  rec("a carriage return after the close is a blank", lv(' k:0 "a "b" c"\r') === 'a "b" c', lv(' k:0 "a "b" c"\r'));
  rec("no closing quote answers -1", M.locValueCloseQuote(' k:0 "open', 5) === -1, M.locValueCloseQuote(' k:0 "open', 5));
  rec("junk after the last quote still ends the value there, not on the next line", lv(' k:0 "a "b" c" junk') === 'a "b" c', lv(' k:0 "a "b" c" junk'));
} catch (e) {
  console.error("HARNESS ERROR", e && e.stack ? e.stack.split("\n").slice(0, 8).join("\n") : e);
  fails.push("harness");
} finally {
  try { fs.rmSync(SBX, { recursive: true, force: true }); } catch (_) {}
}

console.log(`\n=== a loc value ends at its last quote: ${checks} checks, ${fails.length} failed ===`);
if (fails.length) { fails.forEach((f) => console.log("   FAILED: " + f)); process.exitCode = 1; }
if (checks < 100) { console.log(`   too few checks (${checks}): the fixture did not load`); process.exitCode = 1; }
