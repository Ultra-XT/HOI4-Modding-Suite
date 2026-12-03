// ⛔ #a-removed-link-takes-its-caption — UNLINK TAKES THE LINE'S CAPTION WITH IT, AS THE COPY DOES — AND NOTHING THAT IS NOT ITS CAPTION.
//
// setSharedFocusConnection (POST /api/focus/shared-connection, enabled: false — the 🔗 Shared tree dialog's Unlink) took the
// `shared_focus = ROOT` line alone: on Millennium Dawn's generic tree "# Gagauzia mini tree" was left over a blank line, and by the
// caption rule (a comment belongs to the key on the next code line) it then captioned whatever came next. The page stages the same
// edit for its next Save (applyPendingTreeHeaderEdits, public/app.js), which put the caption back the same way.
// The first fix took EVERY comment line above the link, back to a blank or code line, and so deleted what is not a caption at all:
// the base game's estonia.txt (latvia, lithuania) parks a 35-line commented-out focus template right over its first link, and
// paraguay.txt (uruguay) two disabled links (`#shared_focus = …`) over a live one — an Unlink deleted them; Millennium Dawn's
// "# EU shared tree" heads USoE001 AND POTEF001, and went with USoE001, leaving POTEF001 bare. A comment multiset cannot see any of
// this, so this compares CAPTION MAPS (comment text → the code line after it) and what each comment HEADS (the statements right
// after its run of comment lines, up to a blank line or another comment), on LF and on CRLF text:
//   1. the server: an unlinked line takes its caption (one line or two, back to the blank or code line above) and, taken from
//      between two blank lines, one of them; a line with no caption takes nothing else; every other caption captions what it did;
//      a code line above is never taken; the first line of the tree's body takes its caption too — unless the statement after it
//      is headed by that caption as well (then it stays, over that statement);
//   2. the page's staged edit, built by cfSaveSharedConnection's own code (read out of app.js), gives the server's text byte for byte;
//   3. what is not a caption stays: a commented-out template over the link (estonia), disabled links over it (paraguay), a caption
//      that heads the line after the link too (Millennium Dawn's EU pair; The Road to 56's "# loyalist path" over a link and a
//      focus), a caption over a disabled link under the link; and a group's caption goes with the LAST of its lines, in either order;
//   4. the installed base game and Millennium Dawn (read only): every link of every tree, unlinked — no commented-out line of
//      script is lost, every comment that stays heads what it did less the unlinked line, every comment that goes headed that line
//      alone, nothing else moves, and the page gives the server's text;
//   5. through the endpoint, on a CRLF file: the same caption map on disk, and no lone LF;
//   6. a Link and then an Unlink of a new link still give the file back byte for byte.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-unlink-caption-"));
const GAME = path.join(ROOT, "game");
const MODS = path.join(ROOT, "mods");
const WORKSHOP = path.join(ROOT, "workshop", "content", "394360");
for (const d of [GAME, MODS, WORKSHOP]) fs.mkdirSync(d, { recursive: true });
process.env.HOI4_ROOT = GAME;
process.env.HOI4_MODS_ROOT = MODS;
process.env.HOI4_WORKSHOP_ROOT = WORKSHOP;
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "not really an exe");
const S = require("./server.js");
const { setSharedFocusConnection } = S;
const { stripJsComments, maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label + (detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600)));
};
const loneLf = (s) => { let n = 0; for (let i = 0; i < s.length; i++) if (s[i] === "\n" && s[i - 1] !== "\r") n++; return n; };
// comment text → the code line after it (blank and comment lines skipped, a trailing comment cut off)
const captionMap = (text) => {
  const lines = String(text).replace(/\r/g, "").split("\n");
  const map = {};
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t.startsWith("#")) continue;
    let j = i + 1;
    while (j < lines.length && (lines[j].trim() === "" || lines[j].trim().startsWith("#"))) j++;
    map[t] = j < lines.length ? lines[j].trim().replace(/\s+#.*$/, "") : "(the end)";
  }
  return map;
};
const without = (map, ...keys) => { const m = { ...map }; for (const k of keys) delete m[k]; return m; };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const blankRuns = (text) => (String(text).replace(/\r/g, "").match(/\n[ \t]*\n[ \t]*\n/g) || []).length;   // two blank lines together
// what each comment line HEADS: the statements on the lines right after its run of comment lines, up to a blank line, another
// comment or a closing brace (a caption over several lines heads them all) — [{ i (line index), text, heads: [code lines] }]
const headsOf = (text) => {
  const lines = String(text).replace(/\r/g, "").split("\n");
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t.startsWith("#")) continue;
    let j = i + 1;
    while (j < lines.length && lines[j].trim().startsWith("#")) j++;
    const heads = [];
    while (j < lines.length && lines[j].trim() !== "" && !lines[j].trim().startsWith("#") && !lines[j].trim().startsWith("}")) heads.push(lines[j++].trim().replace(/\s+#.*$/, ""));
    out.push({ i, text: t, heads });
  }
  return out;
};
// a commented-out line of script, by this test's own reading: `key = …`, `key < …`, `key {` or a lone brace after the #s
const isScriptComment = (t) => /^#+\s*(?:[A-Za-z0-9_.:@$-]+\s*[=<>{]|[{}])/.test(String(t).trim());
// the source's lines that are not in `after` (which must be the source with lines taken out): their indexes, or null if `after`
// holds anything the source does not
const linesTaken = (before, after) => {
  const a = String(before).replace(/\r/g, "").split("\n"), b = String(after).replace(/\r/g, "").split("\n");
  const taken = [];
  let j = 0;
  for (let i = 0; i < a.length; i++) { if (j < b.length && a[i] === b[j]) j++; else taken.push(i); }
  return j === b.length ? taken : null;
};

const SOURCE = [
  "# the file's own header",
  "focus_tree = {",
  "\t# the first link's caption",
  "\tshared_focus = FIRST_root",
  "\tid = generic_focus",
  "\tcountry = { factor = 1 }",
  "\tdefault = yes",
  "",
  "\t# GCC shared tree",
  "\tshared_focus = GCC_root",
  "",
  "\t# Gagauzia mini tree",
  "\t# (its second line)",
  "\tshared_focus = GAG_root",
  "",
  "\tshared_focus = BARE_root",
  "\tshared_focus = AU_root   # African Union",
  "\tshared_focus = BELOW_root",
  "\t# the panel",
  "\tcontinuous_focus_position = { x = 100 y = 100 }",
  "\t# the first focus",
  "\tfocus = {",
  "\t\tid = gen_a",
  "\t\t# a focus's own comment",
  "\t\tx = 0",
  "\t\ty = 0",
  "\t}",
  "}",
  "",
].join("\n");
const unlink = (text, id, treeId = "generic_focus") => setSharedFocusConnection(text, { sharedId: id, enabled: false, treeId });

// ── the page's staged edit, from app.js's own code ──────────────────────────────────────────────────────────────────────────────
const APP = fs.readFileSync(path.join(__dirname, "public", "app.js"), "utf8");
const APPC = stripJsComments(APP);
const fnSrc = (name) => {
  const code = maskJsLiterals(APPC);
  const at = code.search(new RegExp(`function ${name}\\s*\\(`));
  const b = at === -1 ? null : jsBodyAt(code, at);
  return b ? APPC.slice(at, b[1] + 1) : "";
};
// cfSaveSharedConnection's staging, from `const idPattern =` to the end of its pendingTreeHeaderEdits.set(…) statement
const stageAt = APPC.indexOf("const idPattern = String(sharedId)");
const setAt = APPC.indexOf('pendingTreeHeaderEdits.set("shared_focus:" + sharedId', stageAt);
const stageEnd = setAt === -1 ? -1 : APPC.indexOf("});", setAt);
const STAGE = stageAt !== -1 && setAt !== -1 && stageEnd !== -1 ? APPC.slice(stageAt, stageEnd + 3) : "";
// `treeId`: the open tree, which the staged edit names as the request does (#a-header-edit-lands-in-the-open-tree), and the
// functions that find that tree's block come along
const pageUnlink = (text, id, treeId = "generic_focus") => {
  const ctx = { pendingTreeHeaderEdits: new Map(), sharedId: id, enabled: false, treeId, dbgWarn: () => {}, out: null, text };
  vm.createContext(ctx);
  vm.runInContext(`${fnSrc("maskPdxComments")}\n${fnSrc("findMatchingBrace")}\n${fnSrc("focusTreeBlockById")}\n${fnSrc("applyPendingTreeHeaderEdits")}\n${STAGE}\nout = applyPendingTreeHeaderEdits(text);`, ctx);
  return ctx.out;
};
const pageOrThrown = (text, id, treeId) => { try { return pageUnlink(text, id, treeId); } catch (e) { return "threw: " + e.message; } };
rec("(the harness) app.js's staging and its functions were found", STAGE.length > 0 && /caption: !enabled/.test(STAGE) && fnSrc("applyPendingTreeHeaderEdits").length > 0 && fnSrc("maskPdxComments").length > 0
  && fnSrc("findMatchingBrace").length > 0 && fnSrc("focusTreeBlockById").length > 0,
  { stage: STAGE.slice(0, 200) });

for (const [label, src] of [["LF", SOURCE], ["CRLF", SOURCE.replace(/\n/g, "\r\n")]]) {
  const before = captionMap(src);
  console.log(`\n${label}: 1. the server's Unlink`);
  const gag = unlink(src, "GAG_root");
  rec(`${label}: Gagauzia's two caption lines go with its line; every other caption captions what it did`,
    eq(captionMap(gag), without(before, "# Gagauzia mini tree", "# (its second line)")) && !/GAG_root|Gagauzia|its second line/.test(gag), { got: captionMap(gag) });
  rec(`${label}: …taken from between two blank lines, it takes one of them: no two blank lines together`, blankRuns(gag) === 0 && blankRuns(src) === 0, gag);
  rec(`${label}: …and nothing else moved: the text is the source without those four lines`,
    gag === src.split(/(?<=\n)/).filter((l) => !/Gagauzia|its second line|GAG_root/.test(l)).filter((l, i, a) => !(l.trim() === "" && a[i - 1] && a[i - 1].trim() === "" && i > 0)).join(""), gag);
  const bare = unlink(src, "BARE_root");
  rec(`${label}: a line with no caption takes only itself — the AU line under it and every caption stay`,
    eq(captionMap(bare), before) && !/BARE_root/.test(bare) && bare.length === src.length - (label === "CRLF" ? "\tshared_focus = BARE_root\r\n" : "\tshared_focus = BARE_root\n").length, captionMap(bare));
  const below = unlink(src, "BELOW_root");
  rec(`${label}: a code line above (AU's, with its trailing comment) is never taken`, /shared_focus = AU_root   # African Union/.test(below) && eq(captionMap(below), before) && !/BELOW_root/.test(below), below);
  // the first link of the body is followed straight on by the tree's id: its caption heads that too, so it stays, over the id
  const first = unlink(src, "FIRST_root");
  rec(`${label}: a caption over the first link AND the statement right after it (the tree's id) stays, over that statement; only the link's line goes`,
    eq(captionMap(first), { ...before, "# the first link's caption": "id = generic_focus" }) && first === src.replace(label === "CRLF" ? "\tshared_focus = FIRST_root\r\n" : "\tshared_focus = FIRST_root\n", ""), first.slice(0, 160));
  // the first line of the body with a blank line after it: its own caption goes; the "{" line above is no blank line, so the blank one stays
  const eol = label === "CRLF" ? "\r\n" : "\n";
  const top = ["focus_tree = {", "\t# the caption", "\tshared_focus = TOP_root", "", "\tid = generic_focus", "}", ""].join(eol);
  const topOut = unlink(top, "TOP_root");
  rec(`${label}: the first line of the tree's body takes its own caption too, and a blank line after it stays: the "{" line above it is not a blank one`,
    topOut === ["focus_tree = {", "", "\tid = generic_focus", "}", ""].join(eol), topOut);
  if (label === "CRLF") rec("CRLF: no lone LF in any of them", [gag, bare, below, first, topOut].every((t) => loneLf(t) === 0), [gag, bare, below, first, topOut].map(loneLf));

  console.log(`${label}: 2. the page's staged Unlink gives the server's text`);
  for (const [id, text] of [["GAG_root", src], ["BARE_root", src], ["BELOW_root", src], ["FIRST_root", src], ["GCC_root", src], ["TOP_root", top]]) {
    const got = pageOrThrown(text, id);
    rec(`${label}: ${id}: the page's text is the server's, byte for byte`, got === unlink(text, id), { got: String(got).slice(0, 400) });
  }
}

// ── 3. what is not a caption stays ──────────────────────────────────────────────────────────────────────────────────────────────
// The shapes as the installed files have them (base game estonia.txt and paraguay.txt, Millennium Dawn's 00_generic.txt, The Road
// to 56's egypt.txt), cut down to the lines around the link.
const ESTONIA = [
  "focus_tree = {",
  "\tid = estonia_tree",
  "\tdefault = no",
  "",
  "\tcontinuous_focus_position = { x = 20 y = 1000 }",
  "",
  "#\tfocus = {",
  "#\t\tid = EST_",
  "#\t\ticon = GFX_",
  "#\t\tprerequisite = { focus = }",
  "#\t\tx = -3",
  "#",
  "#\t\tcost = 10",
  "#",
  "#\t\tavailable = {",
  "#",
  "#\t\t}",
  "#\t}",
  "\tshared_focus = BALTIC_rejoin_the_railways",
  "\tshared_focus = BALTIC_restore_workers_republic",
  "\t",
  "\t#####################################",
  "\t#### ERA OF SILENCE (HISTORICAL) ####",
  "\t#####################################",
  "\tfocus = {",
  "\t\tid = EST_era_of_silence",
  "\t\tx = 34",
  "\t\ty = 0",
  "\t}",
  "}",
  "",
].join("\n");
const PARAGUAY = [
  "focus_tree = {",
  "\tid = paraguay_focus",
  "\tcountry = { factor = 0 modifier = { add = 10 tag = PAR } }",
  "",
  "\tshared_focus = SMB_army",
  "\tshared_focus = SMB_navy",
  "\t#shared_focus = GUAY_disperse_military_power",
  "\t#shared_focus = GUAY_form_ties_with_the_military",
  "\tshared_focus = GUAY_rekindle_old_gripes",
  "\tshared_focus = GUAY_meet_with_the_old_powers",
  "\t",
  "\tdefault = no",
  "\t# a caption over a link and the disabled one under it",
  "\tshared_focus = UNDER_root",
  "\t#shared_focus = UNDER_disabled",
  "",
  "\t# a caption over a disabled link over the link",
  "\t#shared_focus = OVER_disabled",
  "\tshared_focus = OVER_root",
  "",
  "\t# loyalist path",
  "\tshared_focus = ARAB_the_holy_war",
  "\tfocus = {",
  "\t\tid = EGY_solidify_british_ties",
  "\t\tx = 56",
  "\t\ty = 0",
  "\t}",
  "}",
  "",
].join("\n");
const DAWN = [
  "focus_tree = {",
  "\tid = generic_focus",
  "\tcountry = { factor = 2 }",
  "",
  "\tdefault = no",
  "\treset_on_civilwar = yes",
  "",
  "\t# GCC Shared tree",
  "\tshared_focus = GCC_the_gcc",
  "",
  "\t# EU shared tree",
  "\tshared_focus = USoE001",
  "\tshared_focus = POTEF001",
  "",
  "\t# Gagauzia mini tree",
  "\tshared_focus = GGZ_mutlu_erim",
  "",
  "\t#African shared tree",
  "\tshared_focus = AFRICAN_UNION_shared_focus",
  "\t# Czechoslovakian shared tree",
  "\tshared_focus = CZE_SLO_open_political_court",
  "",
  "\t# Focus Shortcut",
  "\tshortcut = {",
  "\t\tname = GENERIC_political_reform",
  "\t\ttarget = GENERIC_political_reform",
  "\t}",
  "}",
  "",
].join("\n");
const dropLine = (text, re) => text.split(/(?<=\n)/).filter((l) => !re.test(l)).join("");
for (const [label, conv] of [["LF", (s) => s], ["CRLF", (s) => s.replace(/\n/g, "\r\n")]]) {
  console.log(`\n${label}: 3. what is not a caption stays`);
  const est = conv(ESTONIA), par = conv(PARAGUAY), dawn = conv(DAWN);
  const shapes = [];   // [what, source, id, treeId, want (the text the unlink must give)]
  shapes.push(["a commented-out focus template right over the link (estonia.txt): only the link's line goes", est, "BALTIC_rejoin_the_railways", "estonia_tree", dropLine(est, /BALTIC_rejoin_the_railways/)]);
  shapes.push(["two disabled links right over the link (paraguay.txt): only the link's line goes", par, "GUAY_rekindle_old_gripes", "paraguay_focus", dropLine(par, /GUAY_rekindle_old_gripes/)]);
  shapes.push(["a caption over the link and a disabled link right under it: the caption heads that too, and stays", par, "UNDER_root", "paraguay_focus", dropLine(par, /UNDER_root/)]);
  shapes.push(["a caption over a disabled link over the link: the walk stops at the disabled line, and nothing but the link goes", par, "OVER_root", "paraguay_focus", dropLine(par, /OVER_root/)]);
  shapes.push(["\"# loyalist path\" over a link and the focus right after it (The Road to 56's egypt.txt): it stays, over the focus", par, "ARAB_the_holy_war", "paraguay_focus", dropLine(par, /ARAB_the_holy_war/)]);
  shapes.push(["\"# EU shared tree\" over USoE001 and POTEF001 (Millennium Dawn): Unlink USoE001 leaves it over POTEF001", dawn, "USoE001", "generic_focus", dropLine(dawn, /USoE001/)]);
  shapes.push(["…and Unlink POTEF001 (the second of the two) leaves it over USoE001", dawn, "POTEF001", "generic_focus", dropLine(dawn, /POTEF001/)]);
  shapes.push(["a caption over a link with another caption right under it (\"#African shared tree\"): it is that link's, and goes", dawn, "AFRICAN_UNION_shared_focus", "generic_focus", dropLine(dawn, /AFRICAN_UNION_shared_focus|#African shared tree/)]);
  for (const [what, text, id, treeId, want] of shapes) {
    const got = unlink(text, id, treeId);
    const lostScript = headsOf(text).filter((c) => isScriptComment(c.text)).length - headsOf(got).filter((c) => isScriptComment(c.text)).length;
    rec(`${label}: ${what}`, got === want && lostScript === 0, { lostScript, got: got.slice(0, 700) });
    const page = pageOrThrown(text, id, treeId);
    rec(`${label}: …and the page's staged Unlink gives the same text`, page === got, String(page).slice(0, 300));
  }
  const eu = headsOf(unlink(dawn, "USoE001", "generic_focus")).find((c) => c.text === "# EU shared tree");
  rec(`${label}: (the heads) "# EU shared tree" heads POTEF001 after USoE001 went`, !!eu && eq(eu.heads, ["shared_focus = POTEF001"]), eu);
  // a group goes with the last of its lines, whichever goes first; between two blank lines, one of them goes too
  const both = dropLine(dawn, /USoE001|POTEF001|# EU shared tree/).replace(conv("\n\n\n"), conv("\n\n"));
  const one = unlink(unlink(dawn, "USoE001", "generic_focus"), "POTEF001", "generic_focus");
  const two = unlink(unlink(dawn, "POTEF001", "generic_focus"), "USoE001", "generic_focus");
  rec(`${label}: Unlink both EU links, in either order: the caption goes with the last, and one blank line with it`, one === both && two === both, { one: one.slice(0, 500), two: two.slice(0, 500) });
  let pageBoth = "";
  try { pageBoth = pageUnlink(pageUnlink(dawn, "USoE001"), "POTEF001"); } catch (e) { pageBoth = "threw: " + e.message; }
  rec(`${label}: …and the page's two staged Unlinks give the same text`, pageBoth === both, pageBoth.slice(0, 300));
  if (label === "CRLF") rec("CRLF: no lone LF in any of them", shapes.every(([, t, id, tid]) => loneLf(unlink(t, id, tid)) === 0) && loneLf(one) === 0, null);
}

// ── 4. the installed base game and Millennium Dawn, read only ───────────────────────────────────────────────────────────────────
console.log("\n4. every link of the installed base game and Millennium Dawn, unlinked (read only)");
{
  const CORPORA = [
    ["the base game", "D:/SteamLibrary/steamapps/common/Hearts of Iron IV/common/national_focus"],
    ["Millennium Dawn", "D:/SteamLibrary/steamapps/workshop/content/394360/2777392649/common/national_focus"],
  ];
  const maskComments = (s) => s.replace(/"(?:[^"\\\n]|\\.)*"|#[^\n]*/g, (m) => (m[0] === "#" ? " ".repeat(m.length) : m));
  // every live link on a line that starts directly in a focus_tree's body, with that tree's id: [{ id, treeId }]
  const linksIn = (text) => {
    const out = [];
    let depth = 0, tree = -1, treeId = "", pending = [];
    for (const ml of maskComments(text.replace(/\r/g, "")).split("\n")) {
      if (tree !== -1 && depth === tree) {
        const lm = /^[ \t]*shared_focus[ \t]*=[ \t]*([^\s{}#]+)/.exec(ml);
        if (lm) pending.push(lm[1]);
        const im = /^[ \t]*id[ \t]*=[ \t]*([A-Za-z0-9_]+)/.exec(ml);
        if (im && !treeId) treeId = im[1];
      }
      for (let k = 0; k < ml.length; k++) {
        if (ml[k] === "{") {
          depth++;
          if (tree === -1 && /(^|[^\w.])focus_tree\s*=\s*$/.test(ml.slice(0, k))) { tree = depth; treeId = ""; pending = []; }
        } else if (ml[k] === "}") {
          if (tree !== -1 && depth === tree) { for (const id of pending) out.push({ id, treeId }); tree = -1; }
          depth--;
        }
      }
    }
    if (tree !== -1) for (const id of pending) out.push({ id, treeId });   // a tree the file never closes (the game closes it at the end)
    return out;
  };
  for (const [name, dir] of CORPORA) {
    let files = [];
    try { files = fs.readdirSync(dir).filter((f) => /\.txt$/i.test(f)); } catch (_) { files = []; }
    if (!files.length) {
      console.log(`     SKIPPED — ${name} is not installed here: its links were not unlinked`);
      continue;
    }
    let links = 0, refused = 0, took = 0, pageSame = 0, pageAsked = 0;
    const bad = [];
    for (const f of files) {
      const text = fs.readFileSync(path.join(dir, f), "utf8");
      for (const { id, treeId } of linksIn(text)) {
        let got;
        try { got = setSharedFocusConnection(text, { sharedId: id, enabled: false, treeId }); } catch (_) { refused++; continue; }
        links++;
        const where = `${f}: ${id}`;
        if (got === text) { bad.push(`${where}: nothing was taken out`); continue; }
        const taken = linesTaken(text, got);
        if (!taken) { bad.push(`${where}: the text holds a line the file did not`); continue; }
        const lines = text.replace(/\r/g, "").split("\n");
        const linkAt = taken.find((i) => new RegExp(`^[ \\t]*shared_focus[ \\t]*=[ \\t]*${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w.-])`).test(lines[i]));
        const linkLine = linkAt == null ? "" : lines[linkAt].trim().replace(/\s+#.*$/, "");
        const comments = taken.filter((i) => lines[i].trim().startsWith("#"));
        const blanks = taken.filter((i) => lines[i].trim() === "");
        took += comments.length;
        if (linkAt == null) bad.push(`${where}: the link's own line is still there`);
        if (taken.length !== 1 + comments.length + blanks.length || blanks.length > 1) bad.push(`${where}: more than the link, its caption and one blank line went: ${taken.map((i) => lines[i].trim()).join(" | ")}`);
        const hb = headsOf(text), ha = headsOf(got);
        const takenSet = new Set(taken);
        for (const c of hb) {
          if (takenSet.has(c.i)) {
            if (isScriptComment(c.text)) bad.push(`${where}: a commented-out line of script went: ${c.text}`);
            if (!eq(c.heads, [linkLine])) bad.push(`${where}: a comment that heads more than the link went: ${c.text} (${c.heads.join(", ")})`);
          }
        }
        // the comments that stay, in order, against the comments of the text after
        const kept = hb.filter((c) => !takenSet.has(c.i));
        if (kept.length !== ha.length) bad.push(`${where}: ${kept.length} comments stayed, ${ha.length} are in the text`);
        else kept.forEach((c, k) => {
          const want = c.heads.filter((h, n) => !(h === linkLine && c.heads.indexOf(linkLine) === n));
          if (!eq(ha[k].heads, want)) bad.push(`${where}: "${c.text}" heads ${JSON.stringify(ha[k].heads)}, not ${JSON.stringify(want)}`);
        });
        // the page, for every link: its staged edit names the tree as the request does, so a link several trees of the file have
        // is taken out of this one (#a-header-edit-lands-in-the-open-tree; it took the file's first match, so this asked only of a
        // link the file has once)
        pageAsked++;
        if (pageOrThrown(text, id, treeId) === got) pageSame++;
        else bad.push(`${where}: the page's staged Unlink gives another text`);
      }
    }
    console.log(`     ${name}: ${links} links unlinked (${refused} ids the validator refuses), ${took} caption lines taken with them`);
    rec(`${name}: every link unlinked takes its line, its caption at most, and one blank line at most — no commented-out script, no comment that heads more`, links > 0 && bad.length === 0, bad.slice(0, 12));
    rec(`${name}: …and the page's staged Unlink gives the server's text for every link`, pageAsked > 0 && pageSame === pageAsked, { pageAsked, pageSame });
  }
}

(async () => {
  let srv = null;
  try {
    console.log("\n5. through the endpoint, on a CRLF file");
    const MOD = path.join(MODS, "captions");
    const GEN = "common/national_focus/generic.txt";
    fs.mkdirSync(path.join(MOD, "common", "national_focus"), { recursive: true });
    fs.writeFileSync(path.join(MOD, "descriptor.mod"), 'name="Captions"\nsupported_version="1.*"\n');
    const crlf = SOURCE.replace(/\n/g, "\r\n");
    fs.writeFileSync(path.join(MOD, ...GEN.split("/")), crlf);
    srv = await new Promise((resolve, reject) => { const s = S.createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const post = (u, b) => fetch(base + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) })
      .then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const onDisk = () => fs.readFileSync(path.join(MOD, ...GEN.split("/")), "utf8");
    // what cfSaveSharedConnection sends: modPath, relPath, treeId, sharedId, enabled
    let r = await post("/api/focus/shared-connection", { modPath: MOD, relPath: GEN, treeId: "generic_focus", sharedId: "GAG_root", enabled: false });
    const disk = onDisk();
    rec("Unlink answers ok and changed", r.status === 200 && r.body && r.body.ok === true && r.body.changed !== false, r.body);
    rec("…the file on disk: the caption map without Gagauzia's two lines", eq(captionMap(disk), without(captionMap(crlf), "# Gagauzia mini tree", "# (its second line)")), captionMap(disk));
    rec("…the same text the function gives, CRLF throughout", disk === unlink(crlf, "GAG_root") && loneLf(disk) === 0, { lone: loneLf(disk) });

    console.log("\n6. a Link and then an Unlink give the file back");
    const was = onDisk();
    r = await post("/api/focus/shared-connection", { modPath: MOD, relPath: GEN, treeId: "generic_focus", sharedId: "NEW_root", enabled: true });
    const linked = onDisk();
    r = await post("/api/focus/shared-connection", { modPath: MOD, relPath: GEN, treeId: "generic_focus", sharedId: "NEW_root", enabled: false });
    rec("Link wrote the line, and Unlink took it out again: byte for byte", /shared_focus = NEW_root/.test(linked) && onDisk() === was, { linked: linked.length, back: onDisk().length, was: was.length });
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    try { if (srv) { srv.closeAllConnections(); srv.close(); } } catch (_) {}
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
