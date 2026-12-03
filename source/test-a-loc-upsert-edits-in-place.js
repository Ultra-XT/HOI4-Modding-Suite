// ⛔ #a-renamed-focus-keeps-its-place — /api/localization/upsert EDITS A KEY ITS FILE ALREADY DEFINES WHERE IT STANDS.
//
// The focus editor saves a focus's name and description through this endpoint, and its in-file branch stripped the focus's
// lines out (removeLocalizationStanzasForFocusId) and appended a rebuilt pair at the END of the file. So every rename moved
// them away from the comments above them:
//
//     # section B                         # section B
//     \tFOC_b:1 "Beta" # beta note   →     # section C
//     # section C                          FOC_c:0 "Gamma"
//     FOC_c:0 "Gamma"                       …
//                                           FOC_b:0 "Beta Two"
//
// "# section B" went on to caption FOC_c, the line's TAB, `:1` and note were gone, and an upsert that changed no text moved
// them (and took a backup) all the same. A file defining a key twice lost both copies for one at the end.
//
// Now a key the file defines is edited in place, through setLocLineValue (#loc-writer-keeps-the-line), and when the file
// defines it twice the LAST copy is the one edited: the copy HOI4 keeps. A new key is appended as before, with its empty
// description beside it; an ABSENT desc leaves a description alone (#loc-upsert-blanks-desc), and an upsert that changes
// nothing writes nothing. The bodies are the two the page sends: the focus editor's Save ({ path, entries: {id: {name,
// desc}} }, no modPath, an absolute path) and the continuous-focus name save ({ path, modPath, entries: {id: {name}} }).
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");

// Every folder Nova writes to is this test's own, set BEFORE server.js loads, which reads them as it loads.
const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-upsert-in-place-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods");
for (const d of [APP, MODS, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "workshop")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"), HOI4_ROOT: "", NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
const S = require("./server.js");
const { BACKUP_DIR } = require("./safe-write.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600)));
  if (!ok) fails.push(label);
};

const BOM = String.fromCharCode(0xfeff);
const MOD = path.join(MODS, "inplace");
const ENG = path.join(MOD, "localisation", "english");
fs.mkdirSync(ENG, { recursive: true });
fs.writeFileSync(path.join(MOD, "descriptor.mod"), 'name="In Place"\nsupported_version="1.16.*"\n', "utf8");
const FILE = path.join(ENG, "foc_l_english.yml");
const REL = "localisation/english/foc_l_english.yml";
const SEED = [
  "l_english:",
  " # section A",
  ' FOC_a:0 "Alpha"',
  ' FOC_a_desc:0 "Alpha desc"',
  " # section B",
  '\tFOC_b:1 "Beta" # beta note',
  ' FOC_b_desc:0 "Beta desc"',
  " # section C",
  ' FOC_c:0 "Gamma"',
  " # duplicated",
  ' FOC_dup:0 "First copy"',
  ' FOC_dup_desc:0 "First desc"',
  ' FOC_dup:0 "Second copy"',
  ' FOC_dup_desc:0 "Second desc"',
  " # the last line",
  ' FOC_z:0 "Omega"',
  "",
];
const read = () => fs.readFileSync(FILE, "utf8");
const lines = () => read().replace(BOM, "").split(/\r?\n/);
// comment text -> the key on the next code line (a caption map, never a multiset)
const captions = () => {
  const ls = lines(), out = {};
  ls.forEach((l, i) => {
    const c = /^\s*#\s*(.*)$/.exec(l);
    if (!c) return;
    for (let j = i + 1; j < ls.length; j++) { const k = /^\s*([A-Za-z0-9_.]+):/.exec(ls[j]); if (k) { out[c[1]] = k[1]; break; } }
  });
  return out;
};
const linesOf = (key) => lines().filter((l) => new RegExp(`^[ \\t]*${key}:`).test(l));
const backupsOfFile = () => (fs.existsSync(BACKUP_DIR) ? fs.readdirSync(BACKUP_DIR).filter((n) => n.endsWith("foc_l_english.yml")).length : 0);

S.setActiveRoot(MOD); // the focus editor sends no modPath: the endpoint reads the active mod
const server = S.createApp().listen(0, "127.0.0.1", async () => {
  const base = `http://127.0.0.1:${server.address().port}`;
  const upsert = async (body) => {
    const r = await fetch(base + "/api/localization/upsert", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  // public/app.js: the focus editor's Save, and the continuous-focus panel's name save.
  const editorSave = (entries) => upsert({ path: FILE, entries });
  const panelSave = (id, name) => upsert({ path: REL, modPath: MOD, entries: { [id]: { name } } });
  try {
    for (const eol of ["\n", "\r\n"]) {
      const label = eol === "\n" ? "LF" : "CRLF";
      fs.writeFileSync(FILE, BOM + SEED.join(eol), "utf8");
      const caps0 = captions();

      console.log(`\n[${label}] a rename edits the line where it stands`);
      let r = await editorSave({ FOC_b: { name: "Beta Two", desc: "Beta desc" } });
      rec("the focus editor's save succeeds", r.status === 200 && r.body && r.body.ok, r.body);
      rec("the name changed in place, TAB, `:1` and note kept", lines()[5] === '\tFOC_b:1 "Beta Two" # beta note', lines()[5]);
      rec("…its description, unchanged, is untouched", lines()[6] === ' FOC_b_desc:0 "Beta desc"', lines()[6]);
      rec("each comment still captions the key it captioned", JSON.stringify(captions()) === JSON.stringify(caps0), { before: caps0, after: captions() });
      rec("nothing was moved to the end of the file", lines()[15] === ' FOC_z:0 "Omega"' && lines().length === SEED.length, lines().slice(-4));
      rec("the key is defined once", linesOf("FOC_b").length === 1, linesOf("FOC_b"));
      const raw = read();
      rec(`the file is still ${label} throughout`, eol === "\n" ? !raw.includes("\r") : !/[^\r]\n/.test(raw), JSON.stringify(raw.slice(0, 120)));

      console.log(`\n[${label}] the continuous-focus panel's name-only save`);
      r = await panelSave("FOC_a", "Alpha Two");
      rec("the panel's save succeeds", r.status === 200 && r.body && r.body.ok, r.body);
      rec("the name changed in place", lines()[2] === ' FOC_a:0 "Alpha Two"', lines()[2]);
      rec("an ABSENT description is left alone", lines()[3] === ' FOC_a_desc:0 "Alpha desc"', lines()[3]);
      r = await panelSave("FOC_c", "Gamma Two");
      rec("a key with no description gains none from a name-only save", linesOf("FOC_c_desc").length === 0 && lines()[8] === ' FOC_c:0 "Gamma Two"', [lines()[8], linesOf("FOC_c_desc")]);

      console.log(`\n[${label}] an upsert that changes nothing writes nothing`);
      const before = fs.readFileSync(FILE);
      const mtime = fs.statSync(FILE).mtimeMs;
      const nBackups = backupsOfFile();
      r = await editorSave({ FOC_a: { name: "Alpha Two", desc: "Alpha desc" }, FOC_b: { name: "Beta Two", desc: "Beta desc" } });
      rec("the save succeeds", r.status === 200 && r.body && r.body.ok, r.body);
      rec("the file is byte-identical", fs.readFileSync(FILE).equals(before), read().slice(0, 200));
      rec("…was not rewritten", fs.statSync(FILE).mtimeMs === mtime, [mtime, fs.statSync(FILE).mtimeMs]);
      rec("…and took no backup", backupsOfFile() === nBackups, [nBackups, backupsOfFile()]);

      console.log(`\n[${label}] a key the file defines twice: the copy the game keeps is edited`);
      r = await editorSave({ FOC_dup: { name: "Dup Edited", desc: "Dup desc edited" } });
      rec("the save succeeds", r.status === 200 && r.body && r.body.ok, r.body);
      rec("the LAST copies took the edit", lines()[12] === ' FOC_dup:0 "Dup Edited"' && lines()[13] === ' FOC_dup_desc:0 "Dup desc edited"', lines().slice(10, 14));
      rec("the first copies are as they were", lines()[10] === ' FOC_dup:0 "First copy"' && lines()[11] === ' FOC_dup_desc:0 "First desc"', lines().slice(10, 14));
      const parsed = S.parseLocalizationFile(FILE);
      rec("what Nova (and the game) read is the edit", parsed.names.FOC_dup === "Dup Edited" && parsed.descriptions.FOC_dup_desc === "Dup desc edited", [parsed.names.FOC_dup, parsed.descriptions.FOC_dup_desc]);

      console.log(`\n[${label}] a key the file does not define is appended, as before`);
      r = await panelSave("FOC_new", "Brand New");
      rec("the save succeeds", r.status === 200 && r.body && r.body.ok, r.body);
      rec("the new name is appended with its (empty) description beside it", lines().slice(-3).join("|") === ' FOC_new:0 "Brand New"| FOC_new_desc:0 ""|', lines().slice(-4));
      r = await editorSave({ FOC_new2: { name: "Second New", desc: "Its words" } });
      rec("a new key with a description gets both", lines().slice(-3).join("|") === ' FOC_new2:0 "Second New"| FOC_new2_desc:0 "Its words"|', lines().slice(-4));
      rec("the lines that were there are all still in place", SEED.slice(0, 16).every((l, i) => [2, 5, 8, 12, 13].includes(i) || lines()[i] === l),
        SEED.slice(0, 16).map((l, i) => [l, lines()[i]]).filter(([a, b], i) => a !== b && ![2, 5, 8, 12, 13].includes(i)));

      console.log(`\n[${label}] a description the file lacks goes beside its name`);
      r = await editorSave({ FOC_c: { name: "Gamma Two", desc: "Gamma words" } });
      rec("the save succeeds", r.status === 200 && r.body && r.body.ok, r.body);
      const iC = lines().indexOf(' FOC_c:0 "Gamma Two"');
      rec("the description is on the line after its name", iC !== -1 && lines()[iC + 1] === ' FOC_c_desc:0 "Gamma words"', lines().slice(Math.max(0, iC - 1), iC + 3));
      rec("…so the captions still caption what they did", captions()["section C"] === "FOC_c" && captions().duplicated === "FOC_dup" && captions()["the last line"] === "FOC_z", captions());
      const raw2 = read();
      rec(`the file is still ${label} throughout after every append`, eol === "\n" ? !raw2.includes("\r") : !/[^\r]\n/.test(raw2), JSON.stringify(raw2.slice(-120)));
    }
  } catch (e) {
    console.error("HARNESS ERROR", e && e.stack ? e.stack.split("\n").slice(0, 8).join("\n") : e);
    fails.push("harness");
  } finally {
    try { server.closeAllConnections(); } catch (_) {}
    server.close();
    try { fs.rmSync(SBX, { recursive: true, force: true }); } catch (_) {}
    console.log(`\n=== a loc upsert edits in place: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((f) => console.log("   FAILED: " + f)); process.exitCode = 1; }
    if (checks < 40) { console.log(`   too few checks (${checks})`); process.exitCode = 1; }
  }
});
server.on("error", (e) => { console.error("listen error:", e.message); process.exitCode = 1; });
