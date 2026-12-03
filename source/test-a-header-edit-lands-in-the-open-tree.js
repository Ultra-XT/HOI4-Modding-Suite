// ⛔ #a-header-edit-lands-in-the-open-tree — A LINK, AN UNLINK OR A PANEL MOVE STAYS, AT SAVE, IN THE TREE IT WAS MADE IN.
//
// Novum Vexillum's japan.txt holds six trees, Japan's own the sixth; Hearts of Minecraft's generic_focus_tree.txt holds six, the 🌐
// generic one the second (30 shipping files in the 7 corpora hold more than one). 🔗 Link and Unlink wrote their line into the open
// tree on disk (POST /api/focus/shared-connection names it) and staged the same edit for the next Save, which writes the page's own
// copy of the file: applyPendingTreeHeaderEdits matched it against the whole file, and inserted under the file's first focus_tree.
// So the Save took the line out of the tree the modder changed and put it into the first tree, which other countries start with,
// while the status said "Saved". The continuous-focus panel read and moved the first tree's position the same way.
// What this pins, with the page's own code (public/app.js, read out of the file and run here) and the server's writers:
//   1. a Link staged for the sixth tree of a japan.txt-shaped file (CRLF), applied as Save applies it — to the page's copy of the
//      file, which never saw the server's write: the line is in the sixth tree, once, and every other tree, and everything outside
//      the trees, is byte for byte as it was: the tree the server's own write changes, and no other;
//   2. an Unlink staged for the second tree of a generic_focus_tree.txt-shaped file whose first and third trees link the same shared
//      tree: the page's text is the server's, byte for byte, and the first and third keep their line;
//   3. the panel reads the OPEN tree's position (the sixth's, not the first's), and a drag staged for it replaces that tree's own
//      line (the server's writer gives the same text), or goes under that tree's `focus_tree = {` line when it has none;
//   4. a Link and a panel move together, as one Save carries them: the sixth tree only;
//   5. with no tree named, or one the file does not hold, an edit does what it did: the first live focus_tree;
//   6. the installed base game and Workshop mods (read only, each skipped when not installed): every tree of every file that holds
//      more than one — a staged Link, Unlink and panel move each change that tree's block and nothing else, and the Unlink gives
//      the server's text;
//   7. through the page (headless Chromium, skipped when not installed): pick the country whose tree is the last of its file,
//      🔗 Link, drag the panel, Save; then 🔗 Unlink a shared tree the file's first tree links too, change a focus's cost, Save.
//      On disk, each time: only that tree changed, and it holds what was done.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const crypto = require("crypto");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-open-tree-edit-"));
const GAME = path.join(ROOT, "game");
const MODS = path.join(ROOT, "mods");
const WORKSHOP = path.join(ROOT, "workshop", "content", "394360");
const APPDATA = path.join(ROOT, "appdata");
const env = {
  APPDATA, XDG_CONFIG_HOME: APPDATA, NOVA_APP_DATA_DIR: APPDATA, NOVA_HOME_DIR: path.join(ROOT, "home"),
  HOI4_USER_DIR: path.join(ROOT, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(ROOT, "Documents"),
  HOI4_ROOT: GAME, HOI4_MODS_ROOT: MODS, HOI4_WORKSHOP_ROOT: WORKSHOP,
};
for (const [k, v] of Object.entries(env)) { process.env[k] = v; fs.mkdirSync(v, { recursive: true }); }
const S = require("./server.js");
const { setSharedFocusConnection, setFocusTreeContinuousPosition } = S;
const { stripJsComments, maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  const why = ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).replace(/\s+/g, " ").slice(0, 900);
  console.log((ok ? "  ok   " : "  FAIL ") + label + why);
  if (!ok) fails.push(label + why);
};
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const loneLf = (s) => { let n = 0; for (let i = 0; i < s.length; i++) if (s[i] === "\n" && s[i - 1] !== "\r") n++; return n; };

// ── this test's own reading of a file's trees (not the page's): comments blanked, braces matched, the block's first `id =` line ──
// (a quoted string's insides blanked too, so a brace in one is not counted)
const maskComments = (s) => String(s).replace(/"(?:[^"\\\n]|\\.)*"|#[^\n]*/g, (m) => (m[0] === "#" ? " ".repeat(m.length) : `"${" ".repeat(m.length - 2)}"`));
function braceEnd(s, open) { let d = 0; for (let i = open; i < s.length; i++) { if (s[i] === "{") d++; else if (s[i] === "}" && --d === 0) return i; } return -1; }
/** [{ id, start, end, text }] for each focus_tree of `text`, in file order; `outside`: the text with every tree's block cut out. */
function treesOf(text) {
  const m = maskComments(text);
  const out = [];
  const re = /(^|[^\w.])focus_tree\s*=\s*\{/g;
  let hit;
  while ((hit = re.exec(m)) !== null) {
    const open = m.indexOf("{", hit.index + hit[1].length);
    const close = braceEnd(m, open);
    if (close === -1) break;
    const idm = m.slice(open + 1, close).match(/(?:^|\n)\s*id\s*=\s*([A-Za-z0-9_]+)/);
    out.push({ id: idm ? idm[1] : "", start: open, end: close + 1, text: text.slice(open, close + 1) });
    re.lastIndex = close + 1;
  }
  let outside = "", at = 0;
  for (const t of out) { outside += text.slice(at, t.start) + "{…}"; at = t.end; }
  out.outside = outside + text.slice(at);
  return out;
}
/** The live `shared_focus = X` lines at the top level of one tree's block. */
function linksOfBlock(block) {
  const m = maskComments(block);
  const top = [];
  let d = 0, line = "";
  for (const ch of m) {
    if (ch === "{") { d++; if (d === 1) continue; }
    if (ch === "}") { d--; if (d === 0) continue; }
    if (d === 1) { if (ch === "\n") { top.push(line); line = ""; } else line += ch; }
  }
  top.push(line);
  return top.map((l) => (/^[ \t]*shared_focus[ \t]*=[ \t]*([^\s{}#]+)/.exec(l) || [])[1]).filter(Boolean);
}
/** Which trees' blocks differ between two texts (matched by position), and whether the text outside the trees did. */
function treesChanged(before, after) {
  const a = treesOf(before), b = treesOf(after);
  if (a.length !== b.length) return { count: `${a.length} trees before, ${b.length} after` };
  return { changed: a.filter((t, i) => t.text !== b[i].text).map((t) => t.id), outside: a.outside === b.outside };
}

// ── the page's own code, read out of public/app.js ───────────────────────────────────────────────────────────────────────────────
const APP = fs.readFileSync(path.join(__dirname, "public", "app.js"), "utf8");
const APPC = stripJsComments(APP);
const CODE = maskJsLiterals(APPC);
const fnSrc = (name) => {
  const at = CODE.search(new RegExp(`function ${name}\\s*\\(`));
  const b = at === -1 ? null : jsBodyAt(CODE, at);
  return b ? APPC.slice(at, b[1] + 1) : "";
};
// cfSaveSharedConnection's staging: from `const idPattern =` to the end of its pendingTreeHeaderEdits.set(…) statement
const linkAt = APPC.indexOf("const idPattern = String(sharedId)");
const linkSet = APPC.indexOf('pendingTreeHeaderEdits.set("shared_focus:" + sharedId', linkAt);
const linkEnd = linkSet === -1 ? -1 : APPC.indexOf("});", linkSet);
const LINK_STAGE = linkAt !== -1 && linkSet !== -1 && linkEnd !== -1 ? APPC.slice(linkAt, linkEnd + 3) : "";
// cfStageTreePosition's staging: its pendingTreeHeaderEdits.set("continuous_focus_position", …) statement
const stageFn = fnSrc("cfStageTreePosition");
const panelAt = stageFn.indexOf('pendingTreeHeaderEdits.set("continuous_focus_position"');
const panelEnd = panelAt === -1 ? -1 : stageFn.indexOf("});", panelAt);
const PANEL_STAGE = panelAt !== -1 && panelEnd !== -1 ? stageFn.slice(panelAt, panelEnd + 3) : "";
const PAGE = ["maskPdxComments", "findMatchingBrace", "focusTreeBlockById", "applyPendingTreeHeaderEdits", "parseTreeContinuousPosition",
  "continuousPositionOfOpenTree"].map((n) => fnSrc(n));
rec("(the harness) the page's staging and the functions Save runs were read out of app.js",
  LINK_STAGE.length > 0 && PANEL_STAGE.length > 0 && PAGE.every((s) => s.length > 0), { link: LINK_STAGE.length, panel: PANEL_STAGE.length, fns: PAGE.map((s) => s.length) });
/** The page's Save over `text` with these edits staged as the page stages them. edits: [{ link|unlink: id, treeId } | { panel: [x, y], treeId }] */
function pageSave(text, edits) {
  const ctx = { pendingTreeHeaderEdits: new Map(), dbgWarn: () => {}, text, out: null };
  vm.createContext(ctx);
  let code = PAGE.join("\n") + "\n";
  for (const e of edits) {
    if (e.panel) code += `{ const cfState = { treeId: ${JSON.stringify(e.treeId)} }; const x = ${e.panel[0]}, y = ${e.panel[1]}; ${PANEL_STAGE} }\n`;
    else code += `{ const sharedId = ${JSON.stringify(e.link || e.unlink)}, enabled = ${!!e.link}, treeId = ${JSON.stringify(e.treeId)}; ${LINK_STAGE} }\n`;
  }
  vm.runInContext(code + "out = applyPendingTreeHeaderEdits(text);", ctx);
  return ctx.out;
}
/** What the panel shows for the tree open in `text`: the page's continuousPositionOfOpenTree. */
function panelReads(text, openTreeId) {
  const ctx = { text, openTreeId, out: null };
  vm.createContext(ctx);
  try { vm.runInContext(PAGE.join("\n") + "\nout = continuousPositionOfOpenTree(text, openTreeId);", ctx); } catch (e) { return { threw: e.message }; }
  return JSON.parse(JSON.stringify(ctx.out));
}

// ── the shapes ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const header = (id, rule, links, pos) => [
  "focus_tree = {", `\tid = ${id}`, ...rule, ...links.map((l) => `\tshared_focus = ${l}`), "\t", ...(pos ? [`\tcontinuous_focus_position = { x = ${pos[0]} y = ${pos[1]} }`] : []), "}", "",
];
const ZERO = ["\tcountry = {", "\t\tfactor = 0", "\t}"];
// Novum Vexillum's japan.txt: six header-only trees, Japan's own the sixth, the shared trees they link defined below them
const JAPAN = [
  ...header("japan_focus_general", ZERO, ["JAP_cool_japan", "JAP_end_of_prolonged_recession"], [50, 720]),
  ...header("japan_focus_after_kato", ZERO, ["JAP_cool_japan", "JAP_triumph_of_democracy"], [50, 720]),
  ...header("japan_focus_communist", ZERO, ["JAP_cool_japan"], [50, 720]),
  ...header("japan_focus_nationalist", ZERO, ["JAP_cool_japan"], [50, 720]),
  ...header("japan_focus_democratic", ZERO, ["JAP_cool_japan"], [50, 720]),
  ...header("japan_focus_2000", ["\tcountry = {", "\t\tfactor = 0", "\t\tmodifier = {", "\t\t\tadd = 20", "\t\t\ttag = JAP", "\t\t}", "\t}"], ["JAP_heisei_ojisan"], [930, 850]),
  "### search_filters = {FOCUS_FILTER_POLITICAL}",
  "shared_focus = {", "\tid = AIN_hokkaido_government_established", "\ticon = GFX_goal_generic_construct_civ_factory", "\tx = 0", "\ty = 0", "\tcost = 10", "}",
  "",
].join("\r\n");
// Hearts of Minecraft's generic_focus_tree.txt: the 🌐 generic tree the second, the chaos branch linked by the first and third too
const GENERIC = [
  "focus_tree = {", "\tid = HoM_GENR_focus_tree", "\t# dummy, DO NOT USE", "\tcountry = { factor = 0 }", "\tdefault = no", "\tshared_focus = GENR_chaos_across_the_overworld",
  "\tcontinuous_focus_position = { x = -40 y = 1050 }", "}", "",
  "focus_tree = {", "\tid = HoM_GENR_focus_tree_show", "\tcountry = { factor = 1 }", "\tdefault = yes", "", "\t# the chaos branch",
  "\tshared_focus = GENR_chaos_across_the_overworld", "", "\tshared_focus = GENR_end_of_the_world", "\tcontinuous_focus_position = { x = -40 y = 1050 }", "}", "",
  "focus_tree = {", "\tid = HoM_overworld_focus_tree", "\tcountry = { factor = 0 modifier = { add = 10 tag = OVW } }", "\tshared_focus = GENR_chaos_across_the_overworld",
  "\tcontinuous_focus_position = { x = 800 y = 800 }", "}", "",
].join("\r\n");
const SIXTH = "japan_focus_2000";

console.log("\n1. a Link staged for the sixth tree, at Save");
{
  const server = setSharedFocusConnection(JAPAN, { sharedId: "AIN_hokkaido_government_established", enabled: true, treeId: SIXTH });
  const sc = treesChanged(JAPAN, server);
  rec("(the harness) the server's own write changes the sixth tree only", eq(sc.changed, [SIXTH]) && sc.outside, sc);
  const page = pageSave(JAPAN, [{ link: "AIN_hokkaido_government_established", treeId: SIXTH }]);
  const pc = treesChanged(JAPAN, page);
  rec("the page's Save changes the sixth tree too, and no other: every other tree byte for byte as it was", eq(pc.changed, [SIXTH]) && pc.outside, pc);
  const t6 = treesOf(page).find((t) => t.id === SIXTH);
  rec("…the sixth tree links it once, beside its own link, as on disk after the server's write",
    eq(linksOfBlock(t6.text).sort(), linksOfBlock(treesOf(server).find((t) => t.id === SIXTH).text).sort())
    && linksOfBlock(t6.text).filter((l) => l === "AIN_hokkaido_government_established").length === 1, linksOfBlock(t6.text));
  rec("…and the first tree does not link it", !linksOfBlock(treesOf(page)[0].text).includes("AIN_hokkaido_government_established"), linksOfBlock(treesOf(page)[0].text));
}

console.log("\n2. an Unlink staged for the second tree of three that link the same shared tree");
{
  const server = setSharedFocusConnection(GENERIC, { sharedId: "GENR_chaos_across_the_overworld", enabled: false, treeId: "HoM_GENR_focus_tree_show" });
  const page = pageSave(GENERIC, [{ unlink: "GENR_chaos_across_the_overworld", treeId: "HoM_GENR_focus_tree_show" }]);
  rec("the page's Save gives the server's text, byte for byte (its caption and one blank line go with it)", page === server, { page: page.slice(0, 600) });
  const pc = treesChanged(GENERIC, page);
  rec("…the second tree only: the first and third keep their line", eq(pc.changed, ["HoM_GENR_focus_tree_show"]) && pc.outside
    && linksOfBlock(treesOf(page)[0].text).includes("GENR_chaos_across_the_overworld") && linksOfBlock(treesOf(page)[2].text).includes("GENR_chaos_across_the_overworld")
    && !linksOfBlock(treesOf(page)[1].text).includes("GENR_chaos_across_the_overworld"), pc);
  rec("…and no lone LF in a CRLF file", loneLf(page) === 0, loneLf(page));
}

console.log("\n3. the continuous-focus panel");
{
  const read = panelReads(JAPAN, SIXTH);
  rec("the panel reads the open tree's position: the sixth tree's (930, 850), not the first's (50, 720)", eq(read, { treeId: SIXTH, pos: { x: 930, y: 850 } }), read);
  const read1 = panelReads(JAPAN, "japan_focus_general");
  rec("…the first tree's, when the first is open", eq(read1, { treeId: "japan_focus_general", pos: { x: 50, y: 720 } }), read1);
  const page = pageSave(JAPAN, [{ panel: [1050, 930], treeId: SIXTH }]);
  const pc = treesChanged(JAPAN, page);
  rec("a drag staged for it changes the sixth tree only", eq(pc.changed, [SIXTH]) && pc.outside, pc);
  rec("…its own line, as the server's writer changes it: the same text", page === setFocusTreeContinuousPosition(JAPAN, { x: 1050, y: 930, treeId: SIXTH }), page.slice(-700));
  // a sixth tree with no position of its own: the line goes under its own `focus_tree = {` line
  const bare = JAPAN.replace("\tcontinuous_focus_position = { x = 930 y = 850 }\r\n", "");
  const readBare = panelReads(bare, SIXTH);
  rec("an open tree with no position of its own reads none (the palette's then), not the first tree's", eq(readBare, { treeId: SIXTH, pos: null }), readBare);
  const pageBare = pageSave(bare, [{ panel: [1050, 930], treeId: SIXTH }]);
  const bc = treesChanged(bare, pageBare);
  const t6 = treesOf(pageBare).find((t) => t.id === SIXTH);
  rec("…and a drag staged for it goes under the sixth tree's own `focus_tree = {` line, nowhere else",
    eq(bc.changed, [SIXTH]) && bc.outside && /^\{\r?\n\tcontinuous_focus_position = \{ x = 1050 y = 930 \}\r?\n\tid = japan_focus_2000/.test(t6.text), { bc, t6: t6.text.slice(0, 120) });
}

console.log("\n4. a Link and a panel move in one Save");
{
  const page = pageSave(JAPAN, [{ link: "AIN_hokkaido_government_established", treeId: SIXTH }, { panel: [1050, 930], treeId: SIXTH }]);
  const pc = treesChanged(JAPAN, page);
  const t6 = treesOf(page).find((t) => t.id === SIXTH);
  rec("the sixth tree only, with the link and the new position", eq(pc.changed, [SIXTH]) && pc.outside && linksOfBlock(t6.text).includes("AIN_hokkaido_government_established")
    && /continuous_focus_position = \{ x = 1050 y = 930 \}/.test(t6.text) && !/x = 930 y = 850/.test(t6.text), pc);
}

console.log("\n5. no tree named, or one the file does not hold: as before, the first live tree");
{
  for (const [label, treeId] of [["no tree named", ""], ["a tree the file does not hold", "no_such_tree"]]) {
    const link = treesChanged(JAPAN, pageSave(JAPAN, [{ link: "AIN_hokkaido_government_established", treeId }]));
    const panel = treesChanged(JAPAN, pageSave(JAPAN, [{ panel: [1, 2], treeId }]));
    rec(`${label}: a Link and a panel move go into the first tree, as they did`, eq(link.changed, ["japan_focus_general"]) && eq(panel.changed, ["japan_focus_general"]), { link, panel });
  }
  const commented = "# focus_tree = {\r\n#\tid = old_tree\r\n# }\r\n" + JAPAN;
  const c = treesChanged(commented, pageSave(commented, [{ panel: [1, 2], treeId: "" }]));
  rec("…the first LIVE tree: a commented-out one above it is not a tree", eq(c.changed, ["japan_focus_general"]) && c.outside, c);
  rec("the panel of a file opened with no entry reads its first tree", eq(panelReads(JAPAN, ""), { treeId: "japan_focus_general", pos: { x: 50, y: 720 } }), panelReads(JAPAN, ""));
}

console.log("\n6. every tree of every installed file that holds several (read only)");
{
  const CORPORA = [
    ["the base game", "D:/SteamLibrary/steamapps/common/Hearts of Iron IV/common/national_focus"],
    ["Millennium Dawn", "D:/SteamLibrary/steamapps/workshop/content/394360/2777392649/common/national_focus"],
    ["Novum Vexillum", "D:/SteamLibrary/steamapps/workshop/content/394360/1827273767/common/national_focus"],
    ["Hearts of Minecraft", "D:/SteamLibrary/steamapps/workshop/content/394360/2624254320/common/national_focus"],
    ["Old World Blues", "D:/SteamLibrary/steamapps/workshop/content/394360/2265420196/common/national_focus"],
    ["The Road to 56", "D:/SteamLibrary/steamapps/workshop/content/394360/820260968/common/national_focus"],
    ["Rise of Nations", "D:/SteamLibrary/steamapps/workshop/content/394360/2026448968/common/national_focus"],
  ];
  let filesSeen = 0, treesSeen = 0, firstOnly = 0;
  for (const [name, dir] of CORPORA) {
    let files = [];
    try { files = fs.readdirSync(dir).filter((f) => /\.txt$/i.test(f)); } catch (_) { files = []; }
    if (!files.length) { console.log(`     SKIPPED — ${name} is not installed here: its files were not tried`); continue; }
    let multi = 0, trees = 0, edits = 0;
    const bad = [];
    for (const f of files) {
      const text = fs.readFileSync(path.join(dir, f), "utf8");
      const ts = treesOf(text);
      if (ts.length < 2) continue;
      multi++;
      const ids = ts.map((t) => t.id);
      ts.forEach((t, i) => {
        if (!t.id || ids.indexOf(t.id) !== i) return;   // a tree with no id, or a second tree of the same id: no edit can name it
        trees++;
        if (i === 0) firstOnly++;
        const where = `${f}: ${t.id} (tree ${i + 1} of ${ts.length})`;
        const link = treesChanged(text, pageSave(text, [{ link: "NOVA_test_new_link", treeId: t.id }]));
        edits++;
        if (!eq(link.changed, [t.id]) || !link.outside) bad.push(`${where}: a Link changed ${JSON.stringify(link)}`);
        const panel = treesChanged(text, pageSave(text, [{ panel: [123, 456], treeId: t.id }]));
        edits++;
        if (!eq(panel.changed, [t.id]) || !panel.outside) bad.push(`${where}: a panel move changed ${JSON.stringify(panel)}`);
        const own = linksOfBlock(t.text);
        if (own.length) {
          const id = own[own.length - 1];
          let server = null;
          try { server = setSharedFocusConnection(text, { sharedId: id, enabled: false, treeId: t.id }); } catch (_) { server = null; }
          if (server !== null && server !== text) {
            edits++;
            const page = pageSave(text, [{ unlink: id, treeId: t.id }]);
            if (page !== server) bad.push(`${where}: the page's Unlink of ${id} is not the server's text (${JSON.stringify(treesChanged(text, page))})`);
          }
        }
      });
    }
    filesSeen += multi;
    treesSeen += trees;
    console.log(`     ${name}: ${multi} files of several trees, ${trees} trees, ${edits} edits staged`);
    rec(`${name}: every staged Link, panel move and Unlink changes its own tree and nothing else, and the Unlink is the server's text`, bad.length === 0, bad.slice(0, 8));
  }
  if (filesSeen) rec(`(the harness) files of several trees were tried (${filesSeen} files, ${treesSeen} trees, ${treesSeen - firstOnly} of them not the first)`, treesSeen - firstOnly > 0, { filesSeen, treesSeen });
}

// ── 7. through the page ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const BOM = String.fromCharCode(0xfeff);
const write = (dir, files) => {
  for (const [rel, body] of Object.entries(files)) {
    const p = path.join(dir, ...rel.split("/"));
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, body);
  }
  return dir;
};
write(GAME, {
  "hoi4.exe": "not really an exe",
  "common/country_tags/00_countries.txt": `JAP = "countries/Japan.txt"\nGER = "countries/Germany.txt"\n`,
  "localisation/english/countries_l_english.yml": `${BOM}l_english:\n JAP:0 "Japan"\n GER:0 "Germany"\n`,
  "common/continuous_focus/palette.txt": "continuous_focus_palette = {\n\tid = default_palette\n\tcountry = { factor = 1 }\n\tdefault = yes\n\tposition = { x = 50 y = 1000 }\n"
    + "\tfocus = {\n\t\tid = cf_one\n\t\ticon = GFX_goal_generic_construct_civ_factory\n\t\tdaily_cost = 1\n\t\tavailable = { }\n\t\tmodifier = { stability_factor = 0.05 }\n\t}\n}\n",
});
const MULTI = path.join(MODS, "multi");
const REL = "common/national_focus/japan.txt";
const focusBlock = (id, x) => ["\tfocus = {", `\t\tid = ${id}`, "\t\ticon = GFX_goal_generic_army_doctrines", `\t\tx = ${x}`, "\t\ty = 0", "\t\tcost = 10", "\t}"];
const MULTI_JAPAN = [
  "focus_tree = {", "\tid = jap_general", ...ZERO, "\tdefault = no", "\tshared_focus = SH_a", "\tcontinuous_focus_position = { x = 50 y = 720 }", ...focusBlock("JAP_general_a", 0), "}", "",
  "focus_tree = {", "\tid = jap_other", ...ZERO, "\tdefault = no", "\tcontinuous_focus_position = { x = 60 y = 730 }", ...focusBlock("JAP_other_a", 2), "}", "",
  "focus_tree = {", "\tid = jap_own", "\tcountry = {", "\t\tfactor = 0", "\t\tmodifier = {", "\t\t\tadd = 20", "\t\t\ttag = JAP", "\t\t}", "\t}", "\tdefault = no",
  "\tshared_focus = SH_a", "\tcontinuous_focus_position = { x = 930 y = 850 }", ...focusBlock("JAP_own_a", 4), "}", "",
  "shared_focus = {", "\tid = SH_a", "\ticon = GFX_goal_generic_construct_civ_factory", "\tx = 6", "\ty = 0", "\tcost = 5", "}", "",
  "shared_focus = {", "\tid = SH_b", "\ticon = GFX_goal_generic_construct_civ_factory", "\tx = 8", "\ty = 0", "\tcost = 5", "}", "",
].join("\r\n");
write(MULTI, {
  "descriptor.mod": `name="Multi"\nsupported_version="1.*"\n`,
  [REL]: MULTI_JAPAN,
  "common/national_focus/generic.txt": "focus_tree = {\r\n\tid = multi_generic\r\n\tcountry = { factor = 1 }\r\n\tdefault = yes\r\n" + focusBlock("multi_generic_a", 0).join("\r\n") + "\r\n}\r\n",
  "localisation/english/multi_l_english.yml": `${BOM}l_english:\n JAP_own_a:0 "Own A"\n`,
});
fs.writeFileSync(path.join(MODS, "multi.mod"), `name="Multi"\npath="${MULTI.replace(/\\/g, "/")}"\nsupported_version="1.*"\n`);
const ABS = path.join(MULTI, ...REL.split("/"));

(async () => {
  let srv = null, browser = null;
  try {
    console.log("\n7. through the page: pick Japan (the third tree of japan.txt), Link, drag the panel, Save; Unlink, a cost, Save");
    let chromium = null;
    try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
    if (!chromium) { console.log("     SKIPPED — playwright is not installed here: no page was driven"); return; }
    srv = await new Promise((resolve, reject) => { const s = S.createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    try { browser = await chromium.launch(); } catch (e) {
      console.log("     SKIPPED — playwright's Chromium would not start here: no page was driven (" + String(e && e.message || e).split("\n")[0] + ")");
      return;
    }
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
    await ctx.addInitScript((mod) => {
      try {
        if (!sessionStorage.getItem("openTreeGuard")) {
          localStorage.setItem("activeModPath", mod);
          localStorage.setItem("nova_seen_welcome", "1");
          localStorage.setItem("hoi4_help_dismissed", "1");
          sessionStorage.setItem("novaBackupWarnShown", "1");
          sessionStorage.setItem("openTreeGuard", "1");
        }
      } catch (_) {}
    }, MULTI);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e && e.message || e).slice(0, 300)));
    page.on("dialog", (d) => { errors.push("a native dialog: " + d.message().slice(0, 200)); d.dismiss().catch(() => {}); });
    const posts = [];
    page.on("request", (r) => { if (r.method() === "POST" && /\/api\/focus\/shared-connection/.test(r.url())) { try { posts.push(JSON.parse(r.postData() || "{}")); } catch (_) {} } });
    const settle = async (ms = 700) => {
      await page.waitForFunction(() => !loadInFlight && !saveInFlight && !heldRollbackRunning && !focusTreeListFetch, null, { timeout: 60000 });
      await page.waitForTimeout(ms);
    };
    const status = () => page.evaluate(() => document.getElementById("statusText").textContent.trim());
    const openShared = async () => {
      await page.click("#sharedFocusToolbarGroup [data-sf-manage]");
      await page.waitForFunction(() => { const o = document.getElementById("sfManagerOverlay"); return !!o && !o.querySelector(".sf-dialog-wait"); }, null, { timeout: 60000 });
    };
    const answerAsk = async () => {
      await page.waitForTimeout(800);
      if (await page.$("#novaConfirmModalOverlay")) await page.click('#novaConfirmModalOverlay [data-act="ok"]');
      await settle(1000);
      await page.evaluate(() => { const o = document.getElementById("sfManagerOverlay"); if (o) o.remove(); });
    };
    const save = async () => {
      await page.click("#saveBtn");
      await page.waitForFunction(() => !saveInFlight && !loadInFlight && !dirty, null, { timeout: 60000 });
      await settle(1000);
    };

    await page.goto(base + "/index.html", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => typeof focusTreeList !== "undefined" && focusTreeList && focusTreeList.countries && !loadInFlight, null, { timeout: 120000 });
    await settle(1200);
    await page.evaluate(() => { for (const d of document.querySelectorAll("dialog[open]")) d.close(); });
    const box = page.locator("#countryTreeSelect");
    await box.click();
    await box.fill("Japan");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => !loadInFlight && loadedTreeEntry && loadedTreeEntry.key === "country:JAP", null, { timeout: 60000 });
    await page.evaluate(() => { try { NovaCombo.close(); } catch (_) {} document.getElementById("countryTreeSelect").blur(); });
    await settle(1200);
    const opened = await page.evaluate(() => ({ treeId: loadedTreeEntry.treeId, kind: loadedTreeEntry.kind, file: loadedPath, panel: cfState && { treeId: cfState.treeId, position: cfState.position } }));
    rec("(the harness) Japan opens its own tree, the third of japan.txt, in the mod", opened.treeId === "jap_own" && opened.kind === "own" && path.resolve(opened.file) === path.resolve(ABS), opened);
    rec("the panel shows Japan's tree's position (930, 850), not the first tree's (50, 720)", !!opened.panel && opened.panel.treeId === "jap_own" && eq(opened.panel.position, { x: 930, y: 850 }), opened.panel);

    const before = fs.readFileSync(ABS, "utf8");
    await openShared();
    await page.selectOption("#sfAddSelect", "SH_b");
    await page.click("#sfManagerOverlay [data-sf-add]");
    await answerAsk();
    const afterLink = fs.readFileSync(ABS, "utf8");
    const lc = treesChanged(before, afterLink);
    rec("🔗 Link SH_b writes it into Japan's tree on disk, and no other (the page names the tree)",
      eq(lc.changed, ["jap_own"]) && linksOfBlock(treesOf(afterLink)[2].text).includes("SH_b") && posts.some((p) => p.treeId === "jap_own" && p.sharedId === "SH_b" && p.enabled === true), { lc, posts });
    // a real drag of the panel's head
    const head = await page.$("#cfPanel [data-cf-head]");
    if (!head) throw new Error("the continuous-focus panel is not on the page");
    await head.scrollIntoViewIfNeeded();
    const bb = await head.boundingBox();
    await page.mouse.move(bb.x + 200, bb.y + 20);
    await page.mouse.down();
    await page.mouse.move(bb.x + 260, bb.y + 60, { steps: 6 });
    await page.mouse.move(bb.x + 320, bb.y + 100, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    const moved = await page.evaluate(() => ({ dirty, position: cfState && cfState.position }));
    rec("(the harness) the drag moved the panel and left the tree unsaved", moved.dirty === true && !!moved.position && !eq(moved.position, { x: 930, y: 850 }), moved);
    await save();
    const afterSave = fs.readFileSync(ABS, "utf8");
    const sc = treesChanged(before, afterSave);
    const own = treesOf(afterSave)[2];
    rec("Save: Japan's tree, and only it, changed — it holds the link and the panel's new position; the first tree is as it was",
      eq(sc.changed, ["jap_own"]) && sc.outside && linksOfBlock(own.text).includes("SH_b")
      && own.text.includes(`continuous_focus_position = { x = ${moved.position.x} y = ${moved.position.y} }`)
      && treesOf(afterSave)[0].text === treesOf(before)[0].text, { sc, own: own.text.slice(0, 400), status: await status() });
    rec("…in the file's own line endings", loneLf(afterSave) === 0, loneLf(afterSave));

    const beforeUnlink = afterSave;
    await openShared();
    await page.click('#sfManagerOverlay [data-sf-disable="SH_a"]');
    await answerAsk();
    const afterUnlink = fs.readFileSync(ABS, "utf8");
    rec("🔗 Unlink SH_a takes it out of Japan's tree on disk; the first tree keeps its own",
      eq(treesChanged(beforeUnlink, afterUnlink).changed, ["jap_own"]) && !linksOfBlock(treesOf(afterUnlink)[2].text).includes("SH_a") && linksOfBlock(treesOf(afterUnlink)[0].text).includes("SH_a"),
      treesChanged(beforeUnlink, afterUnlink));
    await page.evaluate(() => { selectedIds.clear(); selectedIds.add("JAP_own_a"); openSidebarForSelection(); renderFocuses(); });
    await page.waitForTimeout(300);
    await page.locator("#sb-focus-cost").fill("77");
    await page.locator("#sb-focus-cost").dispatchEvent("input");
    await page.locator("#sb-focus-cost").dispatchEvent("change");
    await page.waitForTimeout(300);
    await save();
    const afterSave2 = fs.readFileSync(ABS, "utf8");
    const s2 = treesChanged(beforeUnlink, afterSave2);
    rec("Save: Japan's tree, and only it, changed — no SH_a, its focus's new cost; the first tree still links SH_a, byte for byte as it was",
      eq(s2.changed, ["jap_own"]) && s2.outside && !linksOfBlock(treesOf(afterSave2)[2].text).includes("SH_a") && /cost = 11\b/.test(treesOf(afterSave2)[2].text)
      && treesOf(afterSave2)[0].text === treesOf(beforeUnlink)[0].text && treesOf(afterSave2)[1].text === treesOf(beforeUnlink)[1].text, { s2, status: await status() });
    rec("no page error, no native dialog", errors.length === 0, errors);
  } catch (e) {
    rec("the test ran to its end", false, String(e && e.stack || e).split("\n").slice(0, 4).join(" | "));
  } finally {
    try { if (browser) await browser.close(); } catch (_) {}
    if (srv) { try { srv.closeAllConnections(); } catch (_) {} srv.close(); }
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
    console.log(`\n=== a header edit lands in the open tree: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
  }
})();
