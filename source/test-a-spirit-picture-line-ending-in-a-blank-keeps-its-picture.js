// #idea-picture-trailing-blank — A SPIRIT WHOSE `picture = …` LINE ENDS IN A BLANK LOST ITS PICTURE ON SAVE.
//
// The Spirit maker read the picture with /^\s*picture\s*=\s*"?([A-Za-z0-9_\.:-]+)"?(?:\s*#.*)?$/m, twice in
// public/ideas.js and once more in /api/ideas/edit-payload. `$` had to follow the token or a comment, so a line written
// `picture = ger_mefo_bills ` (one blank after the token, the base game's GER.txt:4185) matched nothing: the picture box
// fell back to GFX_idea_<id>, and a no-edit Save wrote `picture = GER_mefo_bills_1936_fake_ns`, a sprite that does not
// exist, so the icon went blank in game. 259 idea lines in the base game end in a blank after the token, 230 in Road to
// 56. The import and the simulator's preview read `\s*$`, which took the blank but not a note after the token.
//
// Now every reader of the line takes blanks, a note and a quoted token: the page's IDEA_PICTURE_LINE_RE and the
// server's ideaPictureTokenOf. The readers are found in the source, not listed here. And a Save that hands back the same
// picture leaves the line exactly as the author wrote it, blank included.
//
// Binds port 0 (the OS picks it), so it claims none; every write stays in this test's own temp folder.
// Run: node test-a-spirit-picture-line-ending-in-a-blank-keeps-its-picture.js
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { maskJsComments, maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-pictrail-"));
const APP = path.join(ROOT, "appdata");
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(ROOT, "home"),
  HOI4_USER_DIR: path.join(ROOT, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(ROOT, "Documents"),
  HOI4_MODS_ROOT: path.join(ROOT, "mods"), NOVA_TEST_GAME_DETECTION: "off", HOI4_WORKSHOP_ROOT: path.join(ROOT, "workshop"),
});
for (const d of ["appdata", "home", "hoi4-user", "Documents", "mods", "workshop"]) fs.mkdirSync(path.join(ROOT, d), { recursive: true });
const server = require("./server.js");

const fails = [];
let checks = 0;
function rec(label, cond, detail) {
  checks++;
  if (cond) console.log("  ok   " + label);
  else {
    fails.push(label);
    console.log("  FAIL " + label + "  -> " + String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700));
  }
}

// ── every reader of the picture line, out of the source ───────────────────────────────────────────────────────────
// A regex literal that starts `/^\s*picture`: the shape every token reader of the line has had. Found in the
// comment-masked text, so a pattern quoted in a note is not counted, and read whole from the original.
function pictureReaders(rel) {
  const raw = fs.readFileSync(path.join(__dirname, rel), "utf8");
  const code = maskJsComments(raw);
  const out = [];
  const needle = "/^\\s*picture";
  for (let at = code.indexOf(needle); at !== -1; at = code.indexOf(needle, at + 1)) {
    let i = at + 1, inClass = false;
    for (; i < raw.length; i++) {
      const c = raw[i];
      if (c === "\\") { i++; continue; }
      if (c === "[") inClass = true;
      else if (c === "]") inClass = false;
      else if (c === "/" && !inClass) break;
      else if (c === "\n") { i = -1; break; }
    }
    if (i < 0) continue;
    const flags = (/^[a-z]*/.exec(raw.slice(i + 1)) || [""])[0];
    const line = raw.slice(0, at).split("\n").length;
    try { out.push({ rel, line, re: new RegExp(raw.slice(at + 1, i), flags) }); } catch (e) { out.push({ rel, line, error: String(e) }); }
  }
  return out;
}
const READERS = [...pictureReaders("public/ideas.js"), ...pictureReaders("server.js")];

console.log("\n[every reader of the picture line, found in the source]");
rec("PRECONDITION: the page has a picture reader", READERS.some((r) => r.rel === "public/ideas.js"), READERS.map((r) => `${r.rel}:${r.line}`));
rec("PRECONDITION: the server has one", READERS.some((r) => r.rel === "server.js"), READERS.map((r) => `${r.rel}:${r.line}`));
rec("each one compiles", READERS.every((r) => r.re), READERS.filter((r) => !r.re));
const SHAPES = [
  ["a blank after the token", "\t\t\tpicture = ger_mefo_bills \n\t\t\tmodifier = {\n", "ger_mefo_bills"],
  ["a tab after the token", "\t\t\tpicture = ger_mefo_bills\t\n", "ger_mefo_bills"],
  ["a blank before a CRLF", "\t\t\tpicture = ger_mefo_bills \r\n\t\t\tmodifier = {\r\n", "ger_mefo_bills"],
  ["a note after the token", "\t\t\tpicture = berna #SWI_berna #latter is vanillas icon\n", "berna"],
  ["a note after a blank and a tab", "\t\t\tpicture = berna \t# was another\n", "berna"],
  ["a quoted token", "\t\t\tpicture = \"quoted_art\"\n", "quoted_art"],
  ["the plain shape", "\t\t\tpicture = plain_art\n", "plain_art"],
  ["a commented-out line above the real one", "\t\t\t# picture = old_art\n\t\t\tpicture = real_art \n", "real_art"],
];
for (const r of READERS.filter((x) => x.re)) {
  const misses = SHAPES.filter(([, text, want]) => { const m = r.re.exec(text); return !m || String(m[1]).trim() !== want; }).map(([what]) => what);
  rec(`⭐ ${r.rel}:${r.line} reads the token from every shape of the line`, misses.length === 0, misses);
}
{
  const fn = server.ideaPictureTokenOf;
  rec("the server's reader is the one its routes call", typeof fn === "function" && fn("\tpicture = ger_mefo_bills \n") === "ger_mefo_bills", typeof fn);
  const src = maskJsComments(fs.readFileSync(path.join(__dirname, "server.js"), "utf8"));
  const routes = ["/api/ideas/edit-payload", "/api/ideas/entry-preview"].map((route) => {
    const at = src.indexOf(`app.get("${route}"`);
    const end = at === -1 ? -1 : src.indexOf("app.", at + 20);
    return { route, at, calls: at !== -1 && src.slice(at, end === -1 ? undefined : end).includes("ideaPictureTokenOf(") };
  });
  rec("…in edit-payload and in entry-preview", routes.every((r) => r.calls), routes);
}

// ── the save, as the page makes it ──────────────────────────────────────────────────────────────────────────────
// The page's own helpers, out of public/ideas.js, so the boxes hold what they would hold in the editor.
const IDEAS_JS = fs.readFileSync(path.join(__dirname, "public", "ideas.js"), "utf8");
const IDEAS_CODE = maskJsLiterals(IDEAS_JS); // braces counted in code only: a `\\{` in a regex or a `${` is not one
function pageFunction(name) {
  const at = IDEAS_CODE.indexOf(`function ${name}(`);
  if (at === -1) return null;
  const body = jsBodyAt(IDEAS_CODE, at);
  return body ? IDEAS_JS.slice(at, body[1] + 1) : null;
}
// eslint-disable-next-line no-new-func
const page = new Function(`${pageFunction("dedentBlock")}\n${pageFunction("extractBraceBlock")}\nreturn { extractBraceBlock };`)();
const PAGE_PICTURE_RE = (READERS.find((r) => r.rel === "public/ideas.js" && r.re) || {}).re;
rec("PRECONDITION: the page's own extractBraceBlock is in hand", typeof page.extractBraceBlock === "function", typeof page.extractBraceBlock);

const MODS = process.env.HOI4_MODS_ROOT;
const posix = (p) => p.split(path.sep).join("/");
function mkMod(name) {
  const dir = path.join(MODS, name);
  fs.mkdirSync(path.join(dir, "common", "ideas"), { recursive: true });
  fs.writeFileSync(path.join(dir, "descriptor.mod"), `name="${name}"\nsupported_version="1.20.*"\n`);
  fs.writeFileSync(path.join(MODS, `${name}.mod`), `name="${name}"\npath="${posix(dir)}"\nsupported_version="1.20.*"\n`);
  return dir;
}
const MOD = mkMod("pictrail");
const FILES = {
  "x_fix.txt": "\n",
  "x_fix_crlf.txt": "\r\n",
};
const PIC = { FIX_trail: "generic_flexible_foreign_policy", FIX_tab_note: "generic_morale_bonus" };
for (const [file, eol] of Object.entries(FILES)) {
  const sfx = file.includes("crlf") ? "_c" : "";
  const text = [
    "ideas = {",
    "\tcountry = {",
    `\t\tFIX_trail${sfx} = {`,
    `\t\t\tpicture = ${PIC.FIX_trail} `,
    "\t\t\tallowed = {",
    "\t\t\t\toriginal_tag = GER",
    "\t\t\t}",
    "\t\t\tmodifier = {",
    "\t\t\t\tpolitical_power_factor = 0.1",
    "\t\t\t}",
    "\t\t}",
    `\t\tFIX_tab_note${sfx} = {`,
    `\t\t\tpicture = ${PIC.FIX_tab_note}\t# the old icon`,
    "\t\t\tmodifier = {",
    "\t\t\t\tstability_factor = 0.05",
    "\t\t\t}",
    "\t\t}",
    "\t}",
    "}",
    "",
  ].join(eol);
  fs.writeFileSync(path.join(MOD, "common", "ideas", file), text);
}
const pictureLine = (text, id) => {
  const at = text.indexOf(`${id} = {`);
  if (at === -1) return null;
  const m = /\n([^\n]*picture[^\n]*)\n/.exec(text.slice(at));
  return m ? m[1] : null;
};

const srv = server.createApp().listen(0, "127.0.0.1", async () => {
  const PORT = srv.address().port;
  const get = (u) => fetch(`http://127.0.0.1:${PORT}${u}`).then((r) => r.json());
  const post = (u, b) => fetch(`http://127.0.0.1:${PORT}${u}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json());
  try {
    for (const file of Object.keys(FILES)) {
      const sfx = file.includes("crlf") ? "_c" : "";
      for (const base of ["FIX_trail", "FIX_tab_note"]) {
        const id = base + sfx;
        const rel = `common/ideas/${file}`;
        const abs = path.join(MOD, "common", "ideas", file);
        const before = fs.readFileSync(abs, "utf8");
        const lineBefore = pictureLine(before, id);
        console.log(`\n[${id} in ${file}: \`${JSON.stringify(lineBefore)}\`]`);
        // What the page asks for when the spirit is clicked (public/ideas.js: edit-payload, then entry-block).
        const q = `ideaId=${id}&definitionFile=${encodeURIComponent(rel)}&sourceRoot=${encodeURIComponent(MOD)}`;
        const payload = await get(`/api/ideas/edit-payload?${q}&modPath=${encodeURIComponent(MOD)}`);
        rec("⭐ edit-payload hands back the spirit's own picture", payload.ok === true && payload.pictureToken === PIC[base], { ok: payload.ok, pictureToken: payload.pictureToken, error: payload.error });
        const block = await get(`/api/ideas/entry-block?${q}`);
        const fullBlock = String(block.blockText || "");
        const pm = PAGE_PICTURE_RE ? fullBlock.match(PAGE_PICTURE_RE) : null;
        const boxPicture = pm ? pm[1].trim() : "GFX_idea_" + id;
        rec("⭐ the page's picture box holds the spirit's own picture, not GFX_idea_<id>", boxPicture === PIC[base], boxPicture);
        const preview = await get(`/api/ideas/entry-preview?ideaId=${id}&modPath=${encodeURIComponent(MOD)}`);
        rec("the simulator's preview reads the same picture", preview.ok === true && preview.pictureToken === PIC[base], { ok: preview.ok, pictureToken: preview.pictureToken, error: preview.error });

        // A no-edit Save, with the boxes filled the way the page fills them (country spirit, mode edit: it is the mod's own).
        const allowed = page.extractBraceBlock(fullBlock, "allowed") || "always = yes";
        const modifiers = page.extractBraceBlock(fullBlock, "modifier") || "";
        const selectedEffects = [];
        if (allowed) selectedEffects.push(`allowed = {\n${allowed}\n}`);
        if (modifiers) selectedEffects.push(`modifier = {\n${modifiers}\n}`);
        const save = await post("/api/ideas/upsert-definition", {
          modPath: MOD, ideaId: id, targetRelativeFile: file,
          targetLocalizationPath: "localisation/english/custom_ideas_l_english.yml",
          name: payload.localizedName || id, desc: payload.localizedDesc || "", picture: boxPicture, selectedEffects,
          formSections: ["allowed", "equipment_bonus", "visible", "on_add", "modifier", "allowed_civil_war"],
          mode: "edit", category: "country", traits: "", cost: "", removalCost: "", ledger: "",
        });
        rec("the save went through", save && save.ok !== false && !save.error, save);
        const after = fs.readFileSync(abs, "utf8");
        rec("⭐ …and the picture line is exactly as the author wrote it", pictureLine(after, id) === lineBefore, { before: lineBefore, after: pictureLine(after, id) });
        rec("…and no spirit got a picture named after its id", !new RegExp(`picture = ${id}\\b`).test(after), pictureLine(after, id));
        if (sfx) {
          let lf = 0; for (let k = 0; k < after.length; k++) if (after[k] === "\n" && after[k - 1] !== "\r") lf++;
          rec("…and the CRLF file has no lone LF", lf === 0, lf);
        }
      }
    }

    console.log("\n[a CHANGED picture is still written, and the note on the line stays]");
    {
      const m = server.mergePictureIntoIdeaBlock;
      const b = "\t\tx = {\n\t\t\tpicture = old_art \t# the old icon\n\t\t}";
      rec("the same picture leaves the line byte for byte", m(b, "old_art") === b, m(b, "old_art"));
      rec("…and so does the same picture asked for as its GFX_idea_ sprite", m(b, "GFX_idea_old_art") === b, m(b, "GFX_idea_old_art"));
      rec("…and the same picture, quoted on disk", m("\t\tx = {\n\t\t\tpicture = \"old_art\"\n\t\t}", "old_art") === "\t\tx = {\n\t\t\tpicture = \"old_art\"\n\t\t}", m("\t\tx = {\n\t\t\tpicture = \"old_art\"\n\t\t}", "old_art"));
      rec("⭐ another picture replaces the token and keeps the note", m(b, "new_art") === "\t\tx = {\n\t\t\tpicture = new_art \t# the old icon\n\t\t}", m(b, "new_art"));
      rec("…and a token that only starts like the old one is a change", m(b, "old_art_2") === "\t\tx = {\n\t\t\tpicture = old_art_2 \t# the old icon\n\t\t}", m(b, "old_art_2"));
    }
  } catch (e) {
    rec("the run finished without an exception", false, e && e.stack);
  } finally {
    try { srv.closeAllConnections(); } catch (_) {}
    srv.close();
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
    console.log(`\ntest-a-spirit-picture-line-ending-in-a-blank-keeps-its-picture: ${checks - fails.length}/${checks} checks passed`);
    if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
  }
});
srv.on("error", (e) => { console.error("listen error:", e.message); process.exit(1); });
