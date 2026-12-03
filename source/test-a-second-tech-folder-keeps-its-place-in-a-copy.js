// #extra-folder-token-moves-without-its-definition — A COPIED TECHNOLOGY'S SECOND PLACEMENT LOST ITS NUMBER.
//
// A technology can sit in two research tabs: one `folder = { … }` block for each. Nova models the first; the others
// ride through extraScript verbatim. Copy Generic Tree copies every base-game technology into the mod's own
// custom_technologies.txt, and a position written as an @token (`position = { x = @mothership_x y = 7 }`) went with
// it, while the `@mothership_x = 3` that declares it stayed in the base game's file. HOI4 declares @variables per file
// and resolves an unknown one to 0, so the second placement of seven base-game technologies (reinforced_wings_mothership,
// miniature_fighters and aerial_hangars in air_techs_folder; four sp_armored_lc_* in armour_folder) moved to x = 0 or
// y = 0, and the copied file used three variables it never declared. The FIRST folder already had this rule
// (#tech-var-moves-without-its-definition): a token the target file does not declare is written as its number.
//
// Now the extra folders follow it too. Pinned on a fixture of that shape, with a token the target file DOES declare
// (kept), a trailing comment on the position line and a commented-out folder line carrying a token of its own (both
// kept, untouched), and a second placement whose folder name is quoted (the reader takes `name = "support_folder"` as
// that folder, so its token is resolved too); and, where the base game is installed, on every one of its technologies whose extra folder is
// positioned by an @token, copied exactly as public/research.js's Copy Generic Tree copies it and saved as
// saveAllChanges saves it. The written file is then scanned: every @token its code uses, it declares.
//
// The game is a folder of the test's own: a stand-in hoi4.exe, the fixture, and (read-only, copied) the base game's
// technology files when it is installed, so the catalogue holds both. Binds port 0 (the OS picks it), so it claims none.
// Its app data (testlib-own-app-data.js, loaded first), home, game user folder, Documents, mods folder and an empty
// Workshop are temp folders of its own, and its back-out control is compiled in memory, so no patched copy of server.js
// is written into the tree.
"use strict";
require("./testlib-own-app-data.js"); // FIRST: before anything of Nova's decides where its app data is
const fs = require("fs");
const os = require("os");
const path = require("path");
const Module = require("module");

const GAME = "D:/SteamLibrary/steamapps/common/Hearts of Iron IV";
const GAME_TECH = path.join(GAME, "common", "technologies");
const HAVE_GAME = fs.existsSync(path.join(GAME, "hoi4.exe")) && fs.existsSync(GAME_TECH);
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-xfolder-"));
const ENV = fs.mkdtempSync(path.join(os.tmpdir(), "nova-xfolder-env-"));
const STAND_IN = path.join(ENV, "game");
Object.assign(process.env, {
  HOI4_MODS_ROOT: ROOT,
  NOVA_HOME_DIR: path.join(ENV, "home"), HOI4_USER_DIR: path.join(ENV, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(ENV, "Documents"),
  HOI4_WORKSHOP_ROOT: path.join(ENV, "workshop"), HOI4_ROOT: STAND_IN, NOVA_TEST_GAME_DETECTION: "off",
});
for (const d of ["home", "hoi4-user", "Documents", "workshop", "game"]) fs.mkdirSync(path.join(ENV, d), { recursive: true });
fs.writeFileSync(path.join(STAND_IN, "hoi4.exe"), "a stand-in, not the game");
const SI_TECH = path.join(STAND_IN, "common", "technologies");
fs.mkdirSync(SI_TECH, { recursive: true });
// The fixture: a technology in two tabs, the second placed by two tokens, one with a note on its line, and a
// commented-out third placement carrying a token nothing declares.
fs.writeFileSync(path.join(SI_TECH, "nua_fixture_techs.txt"), [
  "@nua_row = 3",
  "@nua_year = 7",
  "technologies = {",
  "\tnua_two_tabs = {",
  "\t\tresearch_cost = 1",
  "\t\tstart_year = 1936",
  "\t\tfolder = {",
  "\t\t\tname = infantry_folder",
  "\t\t\tposition = { x = 1 y = @nua_year }",
  "\t\t}",
  "\t\tfolder = {",
  "\t\t\tname = support_folder",
  "\t\t\tposition = { x = @nua_row y = @nua_year } # moved from row 2",
  "\t\t}",
  "\t\t#folder = { name = armour_folder position = { x = @nua_radar y = 0 } }",
  "\t}",
  // …and one whose second folder's name is quoted, which the reader takes as that folder (parseOneFolderBody).
  "\tnua_quoted_tab = {",
  "\t\tresearch_cost = 1",
  "\t\tfolder = { name = infantry_folder position = { x = 2 y = 1 } }",
  "\t\tfolder = { name = \"support_folder\" position = { x = @nua_row y = 4 } }",
  "\t}",
  "}",
  "",
].join("\n"), "utf8");
if (HAVE_GAME) for (const f of fs.readdirSync(GAME_TECH).filter((n) => /\.txt$/i.test(n))) fs.copyFileSync(path.join(GAME_TECH, f), path.join(SI_TECH, f));
const { createApp } = require("./server.js");

const fails = [];
let checks = 0;
function rec(label, cond, detail) {
  checks++;
  if (cond) console.log("  ok   " + label);
  else {
    const why = String(typeof detail === "string" ? detail : JSON.stringify(detail));
    // The detail goes into the closing list too, which is the part of the output a runner shows.
    fails.push(label + "  -> " + why.replace(/\s+/g, " ").slice(0, 240));
    console.log("  FAIL " + label + "  -> " + why.slice(0, 900));
  }
}

// A back-out control: server.js with `pairs` applied, compiled in memory beside the real one, in the file's own line endings.
function controlApp(pairs) {
  const file = path.join(__dirname, "server.js");
  const raw = fs.readFileSync(file, "utf8");
  const wasCrlf = raw.includes("\r\n");
  let out = wasCrlf ? raw.replace(/\r\n/g, "\n") : raw;
  for (const [from, to] of pairs) {
    if (!out.includes(from)) return { error: "anchor missing: " + from.slice(0, 90) };
    if (out.split(from).length !== 2) return { error: "anchor not unique: " + from.slice(0, 90) };
    out = out.replace(from, () => to);
  }
  const m = new Module(file, module);
  m.filename = file;
  m.paths = Module._nodeModulePaths(__dirname);
  try { m._compile(wasCrlf ? out.replace(/\n/g, "\r\n") : out, file); } catch (e) { return { error: String(e && e.message) }; }
  return { createApp: m.exports.createApp };
}

let seq = 0;
function mkMod(files) {
  const dir = path.join(ROOT, "m" + (++seq));
  fs.mkdirSync(path.join(dir, "common", "technologies"), { recursive: true });
  fs.writeFileSync(path.join(dir, "descriptor.mod"), 'name="m"\nsupported_version="1.20.*"\n', "utf8");
  for (const [name, body] of Object.entries(files || {})) fs.writeFileSync(path.join(dir, "common", "technologies", name), body, "utf8");
  return dir;
}

// Comments and quoted strings blanked, so only code is read.
const codeOf = (t) => String(t).replace(/"[^"\n]*"/g, (s) => " ".repeat(s.length)).replace(/#[^\n]*/g, (s) => " ".repeat(s.length));
// The @variables a file's code declares, and the ones it uses without declaring (a token, not `resource@microchips`).
function undeclaredTokens(text) {
  const code = codeOf(text);
  const declared = new Set([...code.matchAll(/(?:^|\n)[ \t]*@([A-Za-z0-9_]+)[ \t]*=/g)].map((m) => m[1]));
  const used = [...code.matchAll(/(^|[^A-Za-z0-9_])@([A-Za-z0-9_]+)(?![A-Za-z0-9_]|[ \t]*=)/g)].map((m) => m[2]);
  return [...new Set(used.filter((u) => !declared.has(u)))].sort();
}
// A technology's direct-child block of `technologies = { }`, as written.
function techBlock(text, id) {
  const m = new RegExp(`(^|\\n)\\t${id} = \\{`).exec(text);
  if (!m) return "";
  const open = text.indexOf("{", m.index + m[1].length);
  let d = 0;
  for (let i = open; i < text.length; i++) { if (text[i] === "{") d++; else if (text[i] === "}" && --d === 0) return text.slice(m.index + m[1].length, i + 1); }
  return "";
}

function serve(app) {
  return new Promise((resolve, reject) => {
    const s = app.listen(0, "127.0.0.1", () => {
      const base = `http://127.0.0.1:${s.address().port}`;
      const json = async (r) => ({ s: r.status, b: await r.json().catch(() => ({})) });
      resolve({
        // EXACTLY the request public/research.js's loadTechnologies makes (no country picked).
        catalog: (dir) => fetch(`${base}/api/technologies/catalog?modPath=${encodeURIComponent(dir)}`).then(json),
        // public/research.js's saveAllChanges body after Copy Generic Tree, for the techs given.
        save: (dir, technologies, equipments, customTabs) => fetch(base + "/api/technologies/save-batch", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ technologies, equipments, customTabs, modPath: dir, countryTag: null, countryTechIds: null, deletions: [], newTechIds: [] }),
        }).then(json),
        stop: () => { try { s.closeAllConnections(); } catch (_) {} s.close(); },
      });
    });
    s.on("error", reject);
  });
}

// Copy Generic Tree, as public/research.js does it, of the techs `pick` chooses; then the save.
async function copyAndSave(api, dir, pick) {
  const cat = await api.catalog(dir);
  const base = (cat.b.technologies || []).filter((t) => !t.isMod);
  const copied = base.filter(pick).map((t) => { const c = JSON.parse(JSON.stringify(t)); c.isMod = true; c.fileName = "custom_technologies.txt"; return c; });
  const equips = {};
  Object.entries(cat.b.equipments || {}).forEach(([id, eq]) => {
    if (eq.isMod) return;
    const c = JSON.parse(JSON.stringify(eq)); c.isMod = true; c.fileName = "zz_nova_equipment.txt"; equips[id] = c;
  });
  const saved = await api.save(dir, copied, equips, Array.isArray(cat.b.customTabs) ? cat.b.customTabs : []);
  const file = path.join(dir, "common", "technologies", "custom_technologies.txt");
  return { copied, saved, text: fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "" };
}
const tokenPlaced = (t) => (t.extraFolders || []).some((f) => (f.posVarX && f.posVarX.token) || (f.posVarY && f.posVarY.token));

(async () => {
  let api = null;
  try {
    api = await serve(createApp());

    console.log("\n[fixture] a technology in two tabs, its second placement written with two tokens");
    {
      const dir = mkMod();
      const r = await copyAndSave(api, dir, (t) => t.id === "nua_two_tabs");
      rec("the save went through", r.saved.s === 200 && r.saved.b.ok === true && r.copied.length === 1, r.saved.b);
      const blk = techBlock(r.text, "nua_two_tabs");
      rec("⭐ the second placement is written as the numbers its tokens stood for", /name = support_folder\n\t*position = \{ x = 3 y = 7 \} # moved from row 2\n/.test(blk), blk);
      rec("…the note on that line is still on it", /y = 7 \} # moved from row 2/.test(blk), blk);
      rec("…the first placement as before (the main folder's own rule)", /name = infantry_folder\n\t*position = \{ x = 1 y = 7 \}/.test(blk), blk);
      rec("…and the commented-out placement is left exactly as written, token and all",
        blk.includes("#folder = { name = armour_folder position = { x = @nua_radar y = 0 } }"), blk);
      rec("⭐ the copied file uses no @token it does not declare", undeclaredTokens(r.text).length === 0, undeclaredTokens(r.text));
      const again = await api.catalog(dir);
      const t = (again.b.technologies || []).find((x) => x.isMod && x.id === "nua_two_tabs");
      const xf = t && (t.extraFolders || []).find((f) => f.folderName === "support_folder");
      rec("…and read back, the copy sits in support_folder at (3, 7), where the original does", !!xf && xf.folderName === "support_folder" && xf.x === 3 && xf.y === 7, t && t.extraFolders);
    }

    console.log("\n[fixture] a second placement whose folder name is quoted");
    {
      const dir = mkMod();
      const r = await copyAndSave(api, dir, (t) => t.id === "nua_quoted_tab");
      const blk = techBlock(r.text, "nua_quoted_tab");
      rec("the save went through", r.saved.s === 200 && r.saved.b.ok === true && r.copied.length === 1, r.saved.b);
      rec("⭐ `name = \"support_folder\"` is that folder: its token is written as the number it stood for",
        /name = "support_folder" position = \{ x = 3 y = 4 \}/.test(blk), blk);
      rec("…and the copied file uses no @token it does not declare", undeclaredTokens(r.text).length === 0, undeclaredTokens(r.text));
    }

    console.log("\n[fixture] a token the file being written DOES declare is kept");
    {
      const dir = mkMod({ "custom_technologies.txt": "@nua_row = 3\n@nua_year = 7\ntechnologies = {\n}\n" });
      const r = await copyAndSave(api, dir, (t) => t.id === "nua_two_tabs");
      const blk = techBlock(r.text, "nua_two_tabs");
      rec("the second placement keeps `x = @nua_row y = @nua_year`", r.saved.b.ok === true && /name = support_folder\n\t*position = \{ x = @nua_row y = @nua_year \} # moved from row 2/.test(blk), blk);
      rec("…and the file still declares everything it uses", undeclaredTokens(r.text).length === 0, undeclaredTokens(r.text));
    }

    console.log("\n[the base game] every technology whose extra folder is placed by an @token, copied as Copy Generic Tree copies it");
    let baseCopied = 0;
    if (!HAVE_GAME) {
      console.log("  SKIP — the base game is not installed at " + GAME + ", so none of its technologies was copied");
    } else {
      const dir = mkMod();
      const before = (await api.catalog(dir)).b.technologies || [];
      const want = new Map(before.filter((t) => !t.isMod && !/^nua_/.test(t.id) && tokenPlaced(t))
        .map((t) => [t.id, t.extraFolders.map((f) => `${f.folderName}@${f.x},${f.y}`)]));
      const r = await copyAndSave(api, dir, (t) => want.has(t.id));
      baseCopied = r.copied.length;
      rec(`the base game has technologies of this shape (${want.size}: ${[...want.keys()].join(", ")})`, want.size > 0, want.size);
      rec("…and the save of their copies went through", r.saved.s === 200 && r.saved.b.ok === true && r.copied.length === want.size, r.saved.b);
      rec("⭐⭐ the written custom_technologies.txt uses no @token it does not declare", undeclaredTokens(r.text).length === 0, undeclaredTokens(r.text));
      const after = new Map(((await api.catalog(dir)).b.technologies || []).filter((t) => t.isMod).map((t) => [t.id, (t.extraFolders || []).map((f) => `${f.folderName}@${f.x},${f.y}`)]));
      const moved = [...want.keys()].filter((id) => JSON.stringify(after.get(id)) !== JSON.stringify(want.get(id)));
      rec("⭐⭐ …and read back, every copy's extra placement is where the original's is", moved.length === 0,
        moved.map((id) => `${id}: ${JSON.stringify(want.get(id))} -> ${JSON.stringify(after.get(id))}`));
    }
    api.stop(); api = null;

    console.log("\n[back-out] with extraScript written verbatim again, the copy carries the tokens and loses the places");
    {
      const built = controlApp([[
        "      ? literalizeUndeclaredExtraFolderTokens(tech.extraScript, tech.extraFolders, targetVarNames) : tech.extraScript;",
        "      ? tech.extraScript : tech.extraScript;"]]);
      if (built.error) rec("the control patched cleanly", false, built.error);
      else {
        const capi = await serve(built.createApp());
        try {
          const dir = mkMod();
          const r = await copyAndSave(capi, dir, (t) => t.id === "nua_two_tabs" || (HAVE_GAME && tokenPlaced(t) && !/^nua_/.test(t.id)));
          rec("…the control still saves (it is not just broken)", r.saved.b.ok === true && r.copied.length === 1 + (HAVE_GAME ? baseCopied : 0), r.saved.b);
          rec("…and the written file uses tokens it never declares", undeclaredTokens(r.text).includes("nua_row"), undeclaredTokens(r.text));
        } finally { capi.stop(); }
      }
    }

    console.log("\n[back-out] with the folder name read from the mask, a quoted name is never matched");
    {
      const built = controlApp([[
        "      const nk = /\\bname\\s*=/.exec(body);\n" +
        "      const nm = nk ? /^\\s*\"?([A-Za-z0-9_]+)\"?/.exec(text.slice(open + 1 + nk.index + nk[0].length, close)) : null;\n",
        "      const nm = /\\bname\\s*=\\s*\"?([A-Za-z0-9_]+)\"?/.exec(body);\n"]]);
      if (built.error) rec("the control patched cleanly", false, built.error);
      else {
        const capi = await serve(built.createApp());
        try {
          const dir = mkMod();
          const r = await copyAndSave(capi, dir, (t) => t.id === "nua_quoted_tab" || t.id === "nua_two_tabs");
          rec("…the control still saves, and still literalises a bare name", r.saved.b.ok === true && r.copied.length === 2
            && /name = support_folder\n\t*position = \{ x = 3 y = 7 \}/.test(techBlock(r.text, "nua_two_tabs")), r.saved.b);
          rec("…and the quoted one keeps the token its file does not declare", /name = "support_folder" position = \{ x = @nua_row y = 4 \}/.test(techBlock(r.text, "nua_quoted_tab")),
            techBlock(r.text, "nua_quoted_tab"));
        } finally { capi.stop(); }
      }
    }

    if (fails.length) { console.log(""); fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
    console.log(`\n=== a second tech folder keeps its place in a copy: ${checks} checks, ${fails.length} failed ===`);
  } catch (e) {
    console.error("HARNESS ERROR", e && e.stack ? e.stack.split("\n").slice(0, 8).join("\n") : e);
    process.exitCode = 1;
  } finally {
    try { if (api) api.stop(); } catch (_) {}
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
    try { fs.rmSync(ENV, { recursive: true, force: true }); } catch (_) {}
  }
})();
