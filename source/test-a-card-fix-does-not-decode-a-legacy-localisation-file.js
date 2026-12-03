// ⛔ #a-card-fix-decoded-a-legacy-localisation-file — MOD HEALTH'S CARD AUTO-FIX NEVER DECODES A .yml IT CANNOT READ BACK BYTE FOR BYTE.
//
// The per-card "🩹 Auto-fix" for a missing name (POST /api/modhealth/fix, missing_localization) read its target .yml with a bare
// utf8 read and wrote it back with a BOM. A file saved in Windows-1252 (Notepad's "ANSI") has every é as the single byte 0xE9,
// which no UTF-8 decoder can read, so each one came back as U+FFFD: measured at 8cb806bb on a sandboxed server with the card's
// own request, `p2_old_key:0 "Réformer l'armée"` (0xE9 twice) came back with EF BF BD in place of each é — every accented character
// of every key in the file, to add one line — and the answer was ok:true, "Added localisation name …". 0xE9 converts back to é in
// any editor; U+FFFD carries nothing and cannot. "Fix all" (POST /api/modhealth/fix-batch) refused the very same file and left it
// byte-identical, and so did the card's own quote and duplicate-key fixes. Filed 2026-08-28 (#legacy-encoded-loc-clobbered).
//
// It also took TWO backups of the file for one click (one of its own, then safeModWrite's), so the 200-place backup pool filled
// twice as fast.
//
// ⛔ #an-ai-fix-decoded-a-legacy-file — the card's "✨ AI Auto-Fix" read its file the same way, so a Windows-1252 script went to the
// model with U+FFFD in it, and the answer was written back with "�" over every accented character in the file.
//
// What this pins, through the requests the Mod Health page sends (GET /api/mod/index?fresh=1, then the card's POST
// /api/modhealth/fix { modPath, problem, apiKey } and Fix all's POST /api/modhealth/fix-batch { modPath, problems }):
//   · a Windows-1252 .yml is refused by the card, with a reason that says UTF-8, and is byte-identical afterwards; no backup taken;
//   · Fix all refuses it too, and its reason sends the modder to an editor, not to the BOM fix (which converts UTF-16 only);
//   · THE CONTROL: the same file saved as UTF-8 gets the key, keeps its BOM, its accents and its CRLF line endings, and exactly ONE
//     backup of it is taken — byte-identical to what was there, and the one the answer names;
//   · a Windows-1252 focus file is refused by the AI fix BEFORE any request leaves Nova (the model is a stand-in in this process:
//     nothing here reaches the network), and is byte-identical; THE CONTROL: the same file saved as UTF-8 goes to the stand-in,
//     and its answer is written, accents and all.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");

// The sandbox, before server.js loads: it reads these as it loads. Every write this test makes stays inside SBX, and the game is
// a folder of the test's own (a stub hoi4.exe), so nothing on this machine's install is read either.
const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-cardloc-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game");
for (const d of [APP, MODS, GAME, path.join(SBX, "workshop"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "home")]) {
  fs.mkdirSync(d, { recursive: true });
}
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "not really an exe");
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"),
  HOI4_MODS_ROOT: MODS, HOI4_ROOT: GAME, HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"),
  NOVA_TEST_GAME_DETECTION: "off",   // never this machine's own copy of the game
  GEMINI_API_KEY: "",
});

// The AI model, stood in for INSIDE this process: server.js calls the global fetch, so every request it would send to Google is
// answered here and counted, and none leaves the machine. The stand-in "fixes" the broken reference by renaming it.
const realFetch = global.fetch;
const modelAsked = { list: 0, generate: 0 };
const BEGIN = "----- BEGIN CURRENT FILE CONTENT -----\n", END = "\n----- END CURRENT FILE CONTENT -----";
global.fetch = async (url, opts) => {
  const u = String(url);
  if (!u.includes("generativelanguage.googleapis.com")) return realFetch(url, opts);
  if (u.includes("/models?")) {
    modelAsked.list++;
    return { json: async () => ({ models: [{ name: "models/gemini-flash-latest", supportedGenerationMethods: ["generateContent"] }] }) };
  }
  modelAsked.generate++;
  const prompt = String((((JSON.parse(String((opts && opts.body) || "{}")).contents || [])[0] || {}).parts || [{}])[0].text || "");
  const a = prompt.indexOf(BEGIN), b = prompt.indexOf(END, a + BEGIN.length);
  const file = a >= 0 && b > a ? prompt.slice(a + BEGIN.length, b) : "";
  return { json: async () => ({ candidates: [{ content: { parts: [{ text: file.replace("PRB_missing_focus", "PRB_card_focus_two") }] } }] }) };
};

const { createApp } = require("./server.js");

const BOM = String.fromCharCode(0xFEFF), FFFD = String.fromCharCode(0xFFFD);
// "Réformer l'armée": \xE9 is é as a JS string, so it is the byte C3 A9 in UTF-8 and the byte E9 in Latin-1 (Windows-1252)
const TEXT = "R\xE9former l'arm\xE9e";
const REPLACEMENT_BYTES = Buffer.from([0xEF, 0xBF, 0xBD]);

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 400)));
  if (!ok) fails.push(label);
};

const W = (root, rel, body) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body); return p; };
const IDEAS = "ideas = {\n\tcountry = {\n\t\tcard_new_idea = {\n\t\t\tallowed = { always = no }\n\t\t\tmodifier = { stability_factor = 0.05 }\n\t\t}\n\t}\n}\n";
const mkBare = (name) => {
  const root = path.join(MODS, name);
  W(root, "descriptor.mod", `version="1.0"\nname="${name}"\nsupported_version="1.20.*"\n`);
  W(MODS, name + ".mod", `version="1.0"\nname="${name}"\nsupported_version="1.20.*"\npath="${root.replace(/\\/g, "/")}"\n`);
  return root;
};
/** A mod with one nameless idea and one localisation file, `ymlName`, holding `ymlBytes`. */
const mkMod = (name, ymlName, ymlBytes) => {
  const root = mkBare(name);
  W(root, "common/ideas/card.txt", IDEAS);
  return { root, yml: W(root, "localisation/english/" + ymlName, ymlBytes) };
};
// A focus whose prerequisite names a focus nowhere defined: a broken_reference, which the card offers to the AI. A comment in
// French at the top, as an author's note often is; CRLF, as a file saved on Windows usually is.
const FOCUS = (comment) => [
  "# " + comment, "focus_tree = {", "\tid = prb_card_tree", "\tcountry = { factor = 0 }", "\tfocus = {", "\t\tid = PRB_card_focus",
  "\t\tx = 0", "\t\ty = 0", "\t\tcost = 10", "\t\tprerequisite = { focus = PRB_missing_focus }", "\t}", "}", "",
].join("\r\n");
const BACKUPS = path.join(APP, "NovaModdingSuite", "backups");
const backupsOf = (fileName) => { try { return fs.readdirSync(BACKUPS).filter((n) => n.endsWith("__" + fileName)); } catch (_) { return []; } };

(async () => {
  const server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
  const BASE = "http://127.0.0.1:" + server.address().port;
  const post = async (ep, body) => (await fetch(BASE + ep, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
  const scan = async (root) => (await (await fetch(BASE + "/api/mod/index?fresh=1&modPath=" + encodeURIComponent(root))).json()).problems || [];
  const missingName = async (root) => (await scan(root)).find((p) => p.rule === "missing_localization" && p.entityId === "card_new_idea") || null;
  const brokenRef = async (root) => (await scan(root)).find((p) => p.rule === "broken_reference" && p.refId === "PRB_missing_focus") || null;
  try {
    console.log("\n1. ⭐⭐⭐ a Windows-1252 localisation file: the card refuses it, and leaves every byte");
    {
      // Notepad's "ANSI": é is the byte 0xE9, which is not UTF-8 on its own. CRLF, no BOM — as such a file usually is.
      const LEGACY = Buffer.from("l_english:\r\n card_old_key:0 \"" + TEXT + "\"\r\n", "latin1");
      const { root, yml } = mkMod("legacy_mod", "cardlegacy_ideas_l_english.yml", LEGACY);
      rec("THE CONTROL: the fixture really is not UTF-8, and holds the byte 0xE9",
        !Buffer.from(LEGACY.toString("utf8"), "utf8").equals(LEGACY) && LEGACY.includes(0xE9));
      const problem = await missingName(root);
      rec("the scan reports the nameless idea", !!problem, problem);
      if (problem) {
        // what modhealth.js's card sends: { modPath, problem, apiKey: <stored key> } — nothing stored, so ""
        const r = await post("/api/modhealth/fix", { modPath: root, problem, apiKey: "" });
        rec("⭐⭐⭐ the card's fix is refused, not reported as done", !r.ok && !!r.error, r);
        rec("…with a reason that says the file is not UTF-8", /UTF-8/.test(String(r.error || "")), r.error);
        rec("…and it names the file", String(r.error || "").includes("cardlegacy_ideas_l_english.yml"), r.error);
        const after = fs.readFileSync(yml);
        rec("⭐⭐⭐ the file is byte-identical", after.equals(LEGACY), after.toString("hex"));
        rec("…its 0xE9 bytes still there, and no U+FFFD written over them",
          after.includes(0xE9) && !after.includes(REPLACEMENT_BYTES), after.toString("hex"));
        rec("…and nothing was written, so no backup was taken", backupsOf("cardlegacy_ideas_l_english.yml").length === 0,
          backupsOf("cardlegacy_ideas_l_english.yml"));
      }

      console.log("\n2. …Fix all refuses the same file, and its reason points at an editor, not at a button that cannot convert it");
      // a mod of its own, so this answer does not hang on what the card did to the first one
      const other = mkMod("legacy_mod_all", "cardlegacy2_ideas_l_english.yml", LEGACY);
      const problem2 = await missingName(other.root);
      rec("the scan reports the nameless idea there too", !!problem2, problem2);
      if (problem2) {
        const b = await post("/api/modhealth/fix-batch", { modPath: other.root, problems: [problem2] });
        const row = (b.results || []).find((x) => x.entityId === "card_new_idea") || {};
        rec("Fix all refuses it as well", !row.ok && /not valid UTF-8/.test(String(row.error || "")), b);
        rec("…and the file is byte-identical", fs.readFileSync(other.yml).equals(LEGACY));
        // The "Add the BOM" fix converts UTF-16 only; a Windows-1252 file it refuses, rightly. "(the “Add the BOM” fix converts it)"
        // sent the modder to a button that would answer "isn't UTF-8 — open it in your editor".
        rec("⭐ the reason says to re-save it in an editor", /in your editor/.test(String(row.error || "")), row.error);
        rec("⭐ …and no longer says the BOM fix converts any such file", !/fix converts it\)/.test(String(row.error || "")), row.error);
      }
    }

    console.log("\n3. THE CONTROL: the same file saved as UTF-8 gets the key, keeps what it had, and is backed up ONCE");
    {
      const ORIGINAL = Buffer.from(BOM + "l_english:\r\n card_old_key:0 \"" + TEXT + "\"\r\n", "utf8");
      const { root, yml } = mkMod("utf8_mod", "cardutf8_ideas_l_english.yml", ORIGINAL);
      const problem = await missingName(root);
      rec("the scan reports the nameless idea", !!problem, problem);
      if (problem) {
        const r = await post("/api/modhealth/fix", { modPath: root, problem, apiKey: "" });
        rec("the card's fix is done", r.ok === true && r.mode === "localization", r);
        const text = fs.readFileSync(yml, "utf8");
        rec("…the key is written", /^ card_new_idea:0 "Card New Idea"\r?$/m.test(text), text);
        rec("…the accents are kept", text.includes(TEXT) && !text.includes(FFFD), text);
        rec("…the file keeps exactly one BOM", text.charCodeAt(0) === 0xFEFF && text.split(BOM).length === 2, JSON.stringify(text.slice(0, 12)));
        rec("…and its CRLF line endings", !/[^\r]\n/.test(text), JSON.stringify(text));
        const taken = backupsOf("cardutf8_ideas_l_english.yml");
        rec("⭐⭐ exactly ONE backup of the file was taken for the one click", taken.length === 1, taken);
        if (taken.length >= 1) {
          const bp = path.join(BACKUPS, taken[0]);
          rec("…byte-identical to what was there", fs.readFileSync(bp).equals(ORIGINAL), fs.readFileSync(bp).toString("hex").slice(0, 80));
          rec("…and it is the one the answer names", path.resolve(String(r.backupPath || "")) === path.resolve(bp), { named: r.backupPath, found: bp });
        }
      }
    }

    console.log("\n4. ⭐⭐⭐ a Windows-1252 focus file: the AI fix refuses it before anything is sent, and leaves every byte");
    {
      const LEGACY = Buffer.from(FOCUS("R\xE9formes de l'arm\xE9e"), "latin1");
      const root = mkBare("legacy_ai_mod");
      const file = W(root, "common/national_focus/card_ai.txt", LEGACY);
      rec("THE CONTROL: the focus file really is not UTF-8", !Buffer.from(LEGACY.toString("utf8"), "utf8").equals(LEGACY) && LEGACY.includes(0xE9));
      const problem = await brokenRef(root);
      rec("the scan reports the broken prerequisite, in that file", !!problem && problem.file === "common/national_focus/card_ai.txt", problem);
      if (problem) {
        // the card's AI request, with a key stored (modhealth.js sends localStorage's gemini_api_key as apiKey)
        const r = await post("/api/modhealth/fix", { modPath: root, problem, apiKey: "nova-test-key-not-a-real-one" });
        rec("⭐⭐⭐ the AI fix is refused, not applied", !r.ok && !!r.error, r);
        rec("…with a reason that says the file is not UTF-8, and names it", /not valid UTF-8/.test(String(r.error || "")) && String(r.error || "").includes("card_ai.txt"), r.error);
        rec("⭐⭐⭐ …and nothing was sent: the model was never asked", modelAsked.list === 0 && modelAsked.generate === 0, modelAsked);
        const after = fs.readFileSync(file);
        rec("⭐⭐⭐ the file is byte-identical, its 0xE9 bytes still there", after.equals(LEGACY) && !after.includes(REPLACEMENT_BYTES), after.toString("hex").slice(0, 120));
        rec("…and no backup was taken, since nothing was written", backupsOf("card_ai.txt").length === 0, backupsOf("card_ai.txt"));
      }
    }

    console.log("\n5. THE CONTROL: the same focus file saved as UTF-8 goes to the model, and its answer is written");
    {
      const ORIGINAL = Buffer.from(FOCUS(TEXT), "utf8");
      const root = mkBare("utf8_ai_mod");
      const file = W(root, "common/national_focus/card_ai_utf8.txt", ORIGINAL);
      const problem = await brokenRef(root);
      rec("the scan reports the broken prerequisite", !!problem, problem);
      if (problem) {
        const r = await post("/api/modhealth/fix", { modPath: root, problem, apiKey: "nova-test-key-not-a-real-one" });
        rec("the AI fix is applied", r.ok === true && r.mode === "ai", r);
        rec("…after one request to the model (the stand-in in this process)", modelAsked.generate === 1, modelAsked);
        const text = fs.readFileSync(file, "utf8");
        rec("…its answer is in the file, with the comment's accents intact",
          text.includes("prerequisite = { focus = PRB_card_focus_two }") && text.includes("# " + TEXT) && !text.includes(FFFD), text);
        const taken = backupsOf("card_ai_utf8.txt");
        rec("…after one backup, byte-identical to what was there",
          taken.length === 1 && fs.readFileSync(path.join(BACKUPS, taken[0])).equals(ORIGINAL), taken);
      }
    }
  } catch (e) {
    console.error(e);
    fails.push("threw: " + e.message);
  } finally {
    global.fetch = realFetch;
    try { server.closeAllConnections(); } catch (_) { /* older node */ }
    server.close();
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp: left to the OS */ }
  }
  if (fails.length) fails.forEach((f) => console.log("   FAILED: " + f));
  console.log("\n" + (fails.length ? "FAILED " + fails.length + "/" + checks : "PASSED " + checks + "/" + checks));
  process.exitCode = fails.length || checks < 34 ? 1 : 0;
})();
