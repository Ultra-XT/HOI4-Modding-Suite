// ⛔ #loc-writer-keeps-the-line — EVERY WRITER THAT EDITS A LOCALISATION LINE IN PLACE CHANGES ONLY THE QUOTED VALUE.
//
// A loc line is `<prefix>"<value>"<trail>`: the prefix is the indent, the key as the modder spelled it and its version
// digit; the trail is the blanks and `# comment` after the closing quote. Fourteen writers edited an existing line by
// `txt.replace(locLineRegExp(key), (_m, _p, trail) => ` ${key}:0 "${value}"` + trail)`, which kept the trail and REBUILT
// the prefix, and the decision writer replaced the whole match, trail and all:
//
//     \tmy_dec:1 "Old" # note    →    my_dec:0 "New"
//
// Some did it on a save that changed no text at all (the folder, equipment and country-name writers), so the modder's file
// showed a diff for nothing. A few writers already kept both groups; the rest never adopted them. Now there is one owner,
// setLocLineValue, and this test DERIVES the writers from the source instead of listing them: every `.replace(` in
// server.js whose pattern matches a loc line (locLineRegExp, a variable or arrow built from it, or a `new RegExp` of the
// `KEY:\d*…"` shape) must either REMOVE lines or keep both groups by name. The classifier is shown the old shapes first, so
// a scan that has gone blind fails instead of passing. Then setLocLineValue and locTextUnchanged are pinned on their own,
// and two writers with no page of their own are driven directly.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");

// Every folder Nova writes to is this test's own, set BEFORE server.js loads, which reads them as it loads.
const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-loc-keeps-line-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods");
for (const d of [APP, MODS, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "workshop")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"), HOI4_ROOT: "", NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
const S = require("./server.js");
const { maskJsComments, maskJsLiterals } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700)));
  if (!ok) fails.push(label);
};

// ── the classifier ───────────────────────────────────────────────────────────────────────────────────────────────────
// `.replace(` sites whose pattern is a loc-line matcher, with their replacement argument, in comment-masked source.
const LOC_SHAPE = /:\\\\d\*[^"\n]{0,16}"/; // a RegExp source holding `:\\d*` then, close by, the value's opening quote
function locReplaceSites(raw) {
  const src = maskJsComments(raw);
  const lit = maskJsLiterals(raw); // same length; strings blanked, so brackets in it are the code's own
  const lineOf = (i) => src.slice(0, i).split("\n").length;
  const declBefore = (id, at) => {
    const re = new RegExp(`\\b(?:const|let|var)\\s+${id.replace(/\$/g, "\\$")}\\s*=\\s*`, "g");
    let last = null;
    for (const m of src.slice(0, at).matchAll(re)) last = m;
    return last ? src.slice(last.index + last[0].length, last.index + last[0].length + 240) : null;
  };
  // The arguments of the call whose `(` is at `open`, split at its top-level commas.
  const args = (open) => {
    const out = [];
    let depth = 0, start = open + 1;
    for (let i = open; i < lit.length; i++) {
      const c = lit[i];
      if (c === "(" || c === "[" || c === "{") depth++;
      else if (c === ")" || c === "]" || c === "}") {
        depth--;
        if (depth === 0) { out.push(src.slice(start, i)); return out; }
      } else if (c === "," && depth === 1) { out.push(src.slice(start, i)); start = i + 1; }
    }
    return out;
  };
  const sites = [];
  for (const m of src.matchAll(/\.replace(?:All)?\(/g)) {
    const open = m.index + m[0].length - 1;
    const a = args(open);
    if (a.length < 2) continue;
    const pat = a[0].trim();
    let kind = "";
    if (/^locLineRegExp\(/.test(pat)) kind = "locLineRegExp(…)";
    else if (/^new RegExp\(/.test(pat) && LOC_SHAPE.test(pat)) kind = "new RegExp(loc shape)";
    else {
      const idm = /^([A-Za-z_$][\w$]*)\s*(?:\([^)]*\))?$/.exec(pat);
      const d = idm && declBefore(idm[1], m.index);
      if (d && /^(?:\([^)]*\)\s*=>\s*)?locLineRegExp\(/.test(d)) kind = `${idm[1]} from locLineRegExp`;
      else if (d && /^(?:\([^)]*\)\s*=>\s*)?new RegExp\(/.test(d) && LOC_SHAPE.test(d)) kind = `${idm[1]} = new RegExp(loc shape)`;
    }
    if (!kind) continue;
    sites.push({ line: lineOf(m.index), kind, rep: a.slice(1).join(",").trim() });
  }
  return sites;
}
// A site is fine when it REMOVES (an empty replacement, or a callback that keeps the match or drops it), or KEEPS both
// groups (a callback whose second and third parameters, the prefix and the trail, are both used).
function verdict(rep) {
  if (/^(["'`])\s*(?:\\n)?\s*\1$/.test(rep)) return "removes";
  const cb = /^(?:function\s*)?\(([^)]*)\)\s*=>\s*([\s\S]*)$/.exec(rep);
  if (!cb) return "REBUILDS (a replacement that is not a callback)";
  const params = cb[1].split(",").map((p) => p.trim()).filter(Boolean);
  const body = cb[2];
  const uses = (id) => !!id && !/^_/.test(id) && new RegExp(`(^|[^\\w$.])${id.replace(/\$/g, "\\$")}(?![\\w$])`).test(body);
  if (params.length >= 3 && uses(params[1]) && uses(params[2])) return "keeps prefix and trail";
  const keepOrDrop = new RegExp(`\\?\\s*${(params[0] || "\u0000").replace(/\$/g, "\\$")}\\s*:\\s*(["'])\\1|\\?\\s*(["'])\\2\\s*:\\s*${(params[0] || "\u0000").replace(/\$/g, "\\$")}(?![\\w$])`);
  if (params.length >= 1 && keepOrDrop.test(body)) return "removes";
  return "REBUILDS (the prefix or the trail is not carried)";
}

try {
  console.log("\n[the classifier] sees the shapes it must refuse");
  const OLD = [
    "function a(text, key, readable) { const line = ` ${key}:0 \"${readable}\"`; const re = locLineRegExp(key); return text.replace(re, (_m, _p, trail) => line + (trail || \"\")); }",
    "function b(txt, key, escaped) { const lineRe = (k) => locLineRegExp(k); return txt.replace(lineRe(key), asLiteralReplacement(`${key}:0 \"${escaped}\"`)); }",
    "function c(txt, folderKey, line) { const re = new RegExp(`^([ \\\\t]*${esc(folderKey)}\\\\s*:\\\\d*\\\\s+)\".*\"([ \\\\t]*(?:#[^\\\\n]*)?)$`, \"m\"); return txt.replace(re, (_m, _p, trail) => line + (trail || \"\")); }",
    "function d(txt, key) { return txt.replace(locLineRegExp(key), (m, prefix, trail) => `${key}:0 \"x\"` + trail); }",
  ];
  for (const snippet of OLD) {
    const s = locReplaceSites(snippet);
    rec(`an old writer is found and refused: ${snippet.slice(9, 60)}…`, s.length === 1 && /^REBUILDS/.test(verdict(s[0].rep)), s.map((x) => [x.kind, verdict(x.rep)]));
  }
  const GOOD = [
    "function e(txt, k) { return txt.replace(locLineRegExp(k, \"gm\"), (m, prefix, trail) => `${prefix}\"v\"${trail}`); }",
    "function f(t, id) { const nameRe = locLineRegExp(id, \"gm\"); return t.replace(nameRe, \"\"); }",
    "function g(t, keep) { const keyRe = new RegExp(`^[ \\\\t]*(${p}):\\\\d*[ \\\\t]*\".*$`, \"gm\"); return t.replace(keyRe, (line, key) => (keep.has(key) ? line : \"\")); }",
  ];
  for (const snippet of GOOD) {
    const s = locReplaceSites(snippet);
    rec(`a remover or a writer that keeps both groups passes: ${snippet.slice(9, 60)}…`, s.length === 1 && !/^REBUILDS/.test(verdict(s[0].rep)), s.map((x) => [x.kind, verdict(x.rep)]));
  }

  console.log("\n[server.js] every loc-line replacement removes lines or keeps both groups");
  const sites = locReplaceSites(fs.readFileSync(path.join(__dirname, "server.js"), "utf8"));
  rec("the scan finds the loc-line replacements server.js still has (removers among them)", sites.length >= 4, sites.length);
  for (const s of sites) rec(`server.js:${s.line} [${s.kind}] ${verdict(s.rep)}`, !/^REBUILDS/.test(verdict(s.rep)), s.rep.slice(0, 220));
  const masked = maskJsComments(fs.readFileSync(path.join(__dirname, "server.js"), "utf8"));
  const callers = (masked.match(/\bsetLocLineValue\(/g) || []).length - 1; // less its own definition
  rec("the writers go through setLocLineValue (each writer site calls it)", callers >= 18, callers);

  console.log("\n[setLocLineValue] only the quoted value changes");
  const set = S.setLocLineValue;
  const one = (text, key, v) => set(text, key, v);
  rec("the indent, key and version digit are kept", one('l_english:\n\tKey_A:1 "Old"\n', "Key_A", "New") === 'l_english:\n\tKey_A:1 "New"\n', one('l_english:\n\tKey_A:1 "Old"\n', "Key_A", "New"));
  rec("a version-less line stays version-less", one(' k: "Old"\n', "k", "New") === ' k: "New"\n', one(' k: "Old"\n', "k", "New"));
  rec("the trailing comment and its blanks are kept", one(' k:0 "Old"   # the note\n', "k", "New") === ' k:0 "New"   # the note\n', one(' k:0 "Old"   # the note\n', "k", "New"));
  rec("an inner-quote value is replaced whole", one(' k:0 "Our "friends" #1 here" # x\n', "k", "New") === ' k:0 "New" # x\n', one(' k:0 "Our "friends" #1 here" # x\n', "k", "New"));
  rec("CRLF stays CRLF", one('l_english:\r\n k:0 "Old"\r\n x:0 "X"\r\n', "k", "New") === 'l_english:\r\n k:0 "New"\r\n x:0 "X"\r\n', JSON.stringify(one('l_english:\r\n k:0 "Old"\r\n x:0 "X"\r\n', "k", "New")));
  rec("CRLF with a comment stays CRLF", one(' k:0 "Old" # n\r\n', "k", "New") === ' k:0 "New" # n\r\n', JSON.stringify(one(' k:0 "Old" # n\r\n', "k", "New")));
  rec("a `$&` in the value is text, not a backreference", one(' k:0 "Old"\n', "k", "$& and $1 and $$") === ' k:0 "$& and $1 and $$"\n', one(' k:0 "Old"\n', "k", "$& and $1 and $$"));
  const dup = ' k:0 "First"\n x:0 "X"\n k:0 "Last" # kept\n';
  rec("a key defined twice: the LAST copy is edited, the one the game keeps", one(dup, "k", "New") === ' k:0 "First"\n x:0 "X"\n k:0 "New" # kept\n', one(dup, "k", "New"));
  rec("a longer key sharing the prefix is not touched", one(' k_desc:0 "D"\n k:0 "K"\n', "k", "New") === ' k_desc:0 "D"\n k:0 "New"\n', one(' k_desc:0 "D"\n k:0 "K"\n', "k", "New"));
  rec("a dotted key is matched literally", one(' a.1.t:0 "T"\n aX1.t:0 "U"\n', "a.1.t", "New") === ' a.1.t:0 "New"\n aX1.t:0 "U"\n', one(' a.1.t:0 "T"\n aX1.t:0 "U"\n', "a.1.t", "New"));
  rec("a key no line defines answers null (the caller appends)", one(' x:0 "X"\n', "k", "New") === null, one(' x:0 "X"\n', "k", "New"));
  rec("the same value gives back the same text", one(' k:1 "Same" # n\n', "k", "Same") === ' k:1 "Same" # n\n', one(' k:1 "Same" # n\n', "k", "Same"));

  console.log("\n[locTextUnchanged] what an unedited box comes back as");
  const same = S.locTextUnchanged;
  rec("a raw value with escaped quotes equals its unescaped box", same('The \\"Iron\\" Front', 'The "Iron" Front', { raw: true }) === true);
  rec("a raw value with BARE inner quotes equals itself", same('The "Iron" Front', 'The "Iron" Front', { raw: true }) === true);
  rec("a value with a trailing space equals its trimmed box", same("The King Is Dead! ", "The King Is Dead!") === true);
  rec("a value the page showed resolved equals the resolved box", same("$a$", "Alpha", { resolve: (v) => v.replace("$a$", "Alpha") }) === true);
  // The Events page unescapes again what getLocalizationMap already unescaped, so a value holding a literal `\n` or `\"`
  // comes back one escape level down; it is still the stored text.
  rec("a box the page unescaped once more is unchanged", same("First\\nSecond", "First\nSecond") === true && same('He said \\"no\\"', 'He said "no"') === true);
  rec("a real edit is an edit", same("Old", "New", { raw: true, resolve: (v) => v }) === false);
  rec("a change of inner text is an edit, trimming aside", same(" Old ", "Old!") === false);
  rec("nothing stored is never unchanged", same(undefined, "x") === false && same(null, "") === false);

  console.log("\n[writers with no page of their own] driven directly");
  const MOD = path.join(MODS, "keepline");
  const ENG = path.join(MOD, "localisation", "english");
  fs.mkdirSync(ENG, { recursive: true });
  fs.writeFileSync(path.join(MOD, "descriptor.mod"), 'name="Keep Line"\n', "utf8");
  const BOM = String.fromCharCode(0xfeff);
  const FOLD = path.join(ENG, "my_folders_l_english.yml");
  fs.writeFileSync(FOLD, BOM + 'l_english:\r\n # tabs\r\n\tmy_folder:1 "Old Tab" # the first tab\r\n other_folder:0 "Other"\r\n', "utf8");
  const before = fs.readFileSync(FOLD, "utf8");
  S.upsertCustomFolderNameLoc(MOD, "my_folder", "Old Tab");
  rec("a research tab saved under its own name: its file is unchanged", fs.readFileSync(FOLD, "utf8") === before, fs.readFileSync(FOLD, "utf8"));
  S.upsertCustomFolderNameLoc(MOD, "my_folder", "New Tab");
  const fold = fs.readFileSync(FOLD, "utf8");
  rec("a renamed tab keeps its TAB, its `:1` and its note", fold.includes('\r\n\tmy_folder:1 "New Tab" # the first tab\r\n'), JSON.stringify(fold));
  rec("…and its neighbours", fold.includes('\r\n # tabs\r\n') && fold.includes('\r\n other_folder:0 "Other"\r\n'), JSON.stringify(fold));
  rec("…and the file is still CRLF throughout", !/[^\r]\n/.test(fold), JSON.stringify(fold));

  const TWICE = path.join(ENG, "twice_l_english.yml");
  fs.writeFileSync(TWICE, BOM + 'l_english:\n twice_key:0 "First copy"\n # the one the game keeps\n\ttwice_key:2 "Second copy" # note\n', "utf8");
  S.setLocalizationKeyInPlace(MOD, "twice_key", "Edited", "zz_override_l_english.yml");
  const tw = fs.readFileSync(TWICE, "utf8");
  rec("an in-place edit of a key the file defines twice edits the LAST copy, prefix and note kept", tw.includes('\n\ttwice_key:2 "Edited" # note\n'), tw);
  rec("…and leaves the first copy as it was", tw.includes('\n twice_key:0 "First copy"\n'), tw);
  rec("…and writes no override file", !fs.existsSync(path.join(ENG, "zz_override_l_english.yml")), fs.readdirSync(ENG));
} catch (e) {
  console.error("HARNESS ERROR", e && e.stack ? e.stack.split("\n").slice(0, 8).join("\n") : e);
  fails.push("harness");
} finally {
  try { fs.rmSync(SBX, { recursive: true, force: true }); } catch (_) {}
}

console.log(`\n=== every loc writer keeps the line: ${checks} checks, ${fails.length} failed ===`);
if (fails.length) { fails.forEach((f) => console.log("   FAILED: " + f)); process.exitCode = 1; }
if (checks < 35) { console.log(`   too few checks (${checks})`); process.exitCode = 1; }
