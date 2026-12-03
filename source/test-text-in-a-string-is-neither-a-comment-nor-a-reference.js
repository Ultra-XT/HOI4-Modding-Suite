// ⛔ #a-hash-in-a-string-is-not-a-comment, #one-file-ends-where-the-next-begins, #text-in-a-string-is-not-a-reference —
// WHAT A "QUOTED STRING" SAYS IS TEXT: NOT A COMMENT, AND NOT A REFERENCE.
//
// Three things in mod-index.js, measured on the installed Workshop items on 2026-11-29 (read only):
//   1. stripLineComments took a # inside a string for a comment. Old World Blues writes
//      `immediate = { log = "… event lac_conquest_events.1 # Manpower event" }`, so the strip took the event's closing brace with
//      the rest of the line and the event ran on to the end of the file: 94 of OWB's events never reached the index, and 55 of
//      its 79 broken_reference errors named events it defines. The walk is braceBalanceOf's now.
//   2. scanEvents and scanFocuses share one /g regex across files, and a block that never closed `break`-ed out with its
//      lastIndex still set: the next file was read from that offset, and lost what came before it (nf_res.txt, all 18 events).
//      Every file starts at its first character now, and a block that never closes takes the rest of the file, where HOI4
//      closes it.
//   3. extractRefs read references out of string contents: Millennium Dawn's
//      `log = "[GetDateText]: [THIS.GetName]: focus = PER_total_liberation"` was two of its six broken_reference errors.
//
// Through the request the page sends (public/modhealth.js: GET /api/mod/index?fresh=1&modPath=). Binds port 0; its app data
// (testlib-own-app-data.js, first), mods folder, home, game user folder, Documents, an empty Workshop and a stand-in game folder
// are temp folders of its own.
"use strict";
require("./testlib-own-app-data.js"); // FIRST: before anything of Nova's decides where its app data is
const fs = require("fs");
const os = require("os");
const path = require("path");

const ENV = fs.mkdtempSync(path.join(os.tmpdir(), "nova-string-text-"));
const MODS = path.join(ENV, "mods");
const GAME = path.join(ENV, "game");
Object.assign(process.env, {
  HOI4_MODS_ROOT: MODS, NOVA_HOME_DIR: path.join(ENV, "home"), HOI4_USER_DIR: path.join(ENV, "hoi4-user"),
  NOVA_DOCUMENTS_DIR: path.join(ENV, "Documents"), HOI4_WORKSHOP_ROOT: path.join(ENV, "workshop"), HOI4_ROOT: GAME,
  NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
for (const d of [MODS, GAME, "home", "hoi4-user", "Documents", "workshop"]) fs.mkdirSync(path.isAbsolute(d) ? d : path.join(ENV, d), { recursive: true });
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const { createApp } = require("./server.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (detail === undefined ? "" : "   " + (typeof detail === "string" ? detail.slice(0, 300) : JSON.stringify(detail).slice(0, 300))));
  if (!ok) fails.push(label);
};
const W = (root, rel, body) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body, "utf8"); };
const EV = (id, extra) => `country_event = {\n\tid = ${id}\n\ttitle = ${id}.t\n\tdesc = ${id}.d\n\tis_triggered_only = yes\n${extra || ""}\toption = { name = ${id}.a }\n}\n`;
const FOCUS = (id, extra) => `\tfocus = {\n\t\tid = ${id}\n\t\ticon = GFX_goal_generic_construct_civ_factory\n\t\tx = 1\n\t\ty = 1\n\t\tcost = 1\n${extra || ""}\t}\n`;

let server;
(async () => {
  try {
    server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
    const BASE = "http://127.0.0.1:" + server.address().port;
    const mod = path.join(MODS, "string_text");
    W(mod, "descriptor.mod", 'version="1"\nname="String Text"\nsupported_version="1.20.*"\n');
    // 1. a # inside the log string of ea.1, with ea.2 after it in the same file
    W(mod, "events/a_log.txt", "add_namespace = ea\n\n"
      + EV("ea.1", '\timmediate = { log = "[GetDateText]: event ea.1 # Manpower event" }\n')
      + EV("ea.2"));
    // …and a plain file after it, whose first event sits before the offset a.txt's scan stopped at
    W(mod, "events/b_fine.txt", "add_namespace = eb\n" + EV("eb.1") + EV("eb.2") + EV("eb.3"));
    // 2. an event that never closes, then a file after it
    W(mod, "events/c_open.txt", "add_namespace = ec\n\n# an event whose last brace is missing: HOI4 closes it at the end of the file\n"
      + EV("ec.1").replace(/\}\n$/, "\n"));
    W(mod, "events/d_after.txt", "add_namespace = ed\n" + EV("ed.1") + EV("ed.2"));
    // a decision that fires every one of them, so a lost event is a broken_reference too
    W(mod, "common/decisions/d.txt", "string_text_category = {\n\tdec_fires_all = {\n\t\tcomplete_effect = {\n"
      + ["ea.1", "ea.2", "eb.1", "eb.2", "eb.3", "ec.1", "ed.1", "ed.2"].map((e) => `\t\t\tcountry_event = ${e}\n`).join("")
      + "\t\t}\n\t}\n}\n");
    // 2 again, for focuses: a.txt's focus never closes, and b.txt's first focus sits before the offset it stopped at
    W(mod, "common/national_focus/a_open.txt", "focus_tree = {\n\tid = tree_a\n\tcountry = { factor = 0 }\n\tdefault = no\n\tcontinuous_focus_position = { x = 50 y = 50 }\n"
      + FOCUS("FA_1").replace(/\t\}\n$/, ""));
    W(mod, "common/national_focus/b_after.txt", "focus_tree = {\n\tid = tree_b\n" + FOCUS("FB_1") + FOCUS("FB_2") + "}\n");
    // 3. words in a string are not references; the same words outside one still are
    W(mod, "common/national_focus/t.txt", "focus_tree = {\n\tid = tree_t\n"
      + FOCUS("T_a", '\t\tcompletion_reward = {\n\t\t\tlog = "[GetDateText]: [THIS.GetName]: focus = T_never_defined"\n'
        + '\t\t\tlog = "[GetDateText]: add_ideas = T_idea_never_defined"\n\t\t}\n')
      + FOCUS("T_b", "\t\tcompletion_reward = {\n\t\t\tadd_ideas = T_really_missing\n\t\t}\n")
      // a # in a string, and code after the string on the same line: the code is live, and a comment after it is not
      + FOCUS("T_c", '\t\tcompletion_reward = {\n\t\t\tlog = "a # b" add_ideas = T_after_a_string_missing # add_ideas = T_in_a_comment\n\t\t}\n')
      + "}\n");
    W(mod, "localisation/english/st_l_english.yml", "﻿l_english:\n"
      + ["FA_1", "FB_1", "FB_2", "T_a", "T_b", "T_c", "dec_fires_all"].map((k) => ` ${k}:0 "${k}"\n`).join(""));

    const j = await (await fetch(BASE + "/api/mod/index?fresh=1&modPath=" + encodeURIComponent(mod))).json();
    const ids = (type) => new Set((j.entities || []).filter((e) => e.type === type).map((e) => e.id));
    const events = ids("event"), focuses = ids("focus");
    const broken = (j.problems || []).filter((p) => p.rule === "broken_reference");
    const brokenIds = broken.map((p) => p.refId);

    console.log("\n-- 1. a # inside a string is text, not the start of a comment --");
    rec("ea.1, whose log string holds a #, is indexed", events.has("ea.1"), [...events]);
    rec("…and so is ea.2 after it, in the same file", events.has("ea.2"), [...events]);
    rec("…and nothing calls either missing", !brokenIds.includes("ea.1") && !brokenIds.includes("ea.2"), brokenIds);

    console.log("\n-- 2. each file is read from its start, and a block that never closes takes the rest of its file --");
    rec("every event of b_fine.txt is indexed", ["eb.1", "eb.2", "eb.3"].every((e) => events.has(e)), [...events]);
    rec("the event that never closes is indexed", events.has("ec.1"), [...events]);
    rec("…and the file after it is read from its start", events.has("ed.1") && events.has("ed.2"), [...events]);
    rec("counts.event counts all eight", j.counts && j.counts.event === 8, j.counts && j.counts.event);
    rec("no event the mod defines is called missing", !["eb.1", "eb.2", "eb.3", "ec.1", "ed.1", "ed.2"].some((e) => brokenIds.includes(e)), brokenIds);
    rec("the focus that never closes is indexed", focuses.has("FA_1"), [...focuses]);
    rec("…and both focuses of the file after it", focuses.has("FB_1") && focuses.has("FB_2"), [...focuses]);

    console.log("\n-- 3. words in a string are not references --");
    rec("a log line's `focus = T_never_defined` is not a reference", !brokenIds.includes("T_never_defined"), broken.map((p) => p.message));
    rec("…nor its `add_ideas = T_idea_never_defined`", !brokenIds.includes("T_idea_never_defined"), broken.map((p) => p.message));
    rec("THE CONTROL: the same call outside a string is still reported", brokenIds.includes("T_really_missing"), brokenIds);
    rec("…and so is a call after a string that holds a #, on the same line", brokenIds.includes("T_after_a_string_missing"), brokenIds);
    rec("…while the comment after it is still a comment", !brokenIds.includes("T_in_a_comment"), brokenIds);
    rec("nothing else is reported broken", broken.length === 2, broken.map((p) => p.refId));
  } catch (e) {
    console.error(e);
    fails.push("threw: " + e.message);
  } finally {
    if (server) { try { server.closeAllConnections(); } catch (_) { /* older node */ } server.close(); }
    try { fs.rmSync(ENV, { recursive: true, force: true }); } catch (_) { /* temp: left to the OS */ }
    for (const f of fails) console.log("   FAILED: " + f);
    console.log("\n" + (fails.length ? "FAILED " + fails.length + "/" + checks : "PASSED " + checks + "/" + checks));
    process.exitCode = fails.length ? 1 : 0;
    setTimeout(() => process.exit(process.exitCode), 300).unref();
  }
})();
