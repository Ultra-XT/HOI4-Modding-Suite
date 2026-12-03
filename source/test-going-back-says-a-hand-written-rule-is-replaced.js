// ⛔ #going-back-replaces-a-hand-written-rule — "+ NEW TREE > 🌐 GENERIC TREE" SAYS, BEFORE SAVE, WHAT BECOMES OF A HAND-WRITTEN
// TREE'S COUNTRY RULE, AND PROMISES A WAY BACK ONLY FOR A TREE NOVA MADE.
//
// Going back writes the tree's country rule as `country = { factor = 0 }`, whatever it said (POST …/country-own-tree/unassign). For
// a tree Nova made for the country that loses nothing: ✂ Give reuses the file and writes Nova's rule again. A hand-written tree's
// rule is its own (a has_dlc, a weight against the other trees, a note), and ✂ Give never brings it back: it reuses only Nova's
// copies, and makes a new copy of the generic tree for any other. Yet the chooser said "you can give it back later", the status after
// Save "✂ Give Nepal its own tree offers it back", and nothing said the rule went. The decision for 1.0.8: words, not a new write
// path. What this pins:
//   1. the server: Nepal's hand-written tree (CRLF; a caption above its rule; add = 15, the tag and a has_dlc in it; a has_dlc in a
//      comment) is listed as Nepal's own and not Nova's (novaCopy false), and the preview names the DLC its rule checks, only the
//      one outside the comment (ruleDlc);
//   2. the words (public/focus-tree-picker.js, fed those answers): the chooser, the banner while it waits, the Save button's title and
//      the status after Save say the rule becomes `country = { factor = 0 }`, name the has_dlc, say the file is backed up first, and
//      promise no way back; a rule with no has_dlc is said the same way, without one;
//   3. the page (public/app.js, read out of the file and run here): beginPendingUnassign carries the list entry's novaCopy and the
//      preview's ruleDlc on pendingUnassign, and the Save button's title is the picker's;
//   4. Save writes what the words say, as it did before this fix: only the rule changes, to `country = { factor = 0 }` (its caption
//      stays, the file stays CRLF), the file as it was is in Nova's backups folder, the tree is listed among the trees no country
//      starts with, and ✂ Give's preview for Nepal reuses nothing;
//   5. a tree Nova made (Bhutan's, from ✂ Give): its words are as they were — "you can give it back later", and "✂ Give Bhutan its
//      own tree offers it back".
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");

// every place Nova may write, inside this test's own temp folders, before server.js is required
const SANDBOX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-hand-written-rule-"));
const APPDATA = path.join(SANDBOX, "appdata");
const env = {
  APPDATA, XDG_CONFIG_HOME: APPDATA, NOVA_APP_DATA_DIR: APPDATA, NOVA_HOME_DIR: path.join(SANDBOX, "home"),
  HOI4_USER_DIR: path.join(SANDBOX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SANDBOX, "Documents"),
};
for (const [k, v] of Object.entries(env)) { process.env[k] = v; fs.mkdirSync(v, { recursive: true }); }
const { makeCountryViewFixture } = require("./testlib-a-country-view-fixture.js");
const FX = makeCountryViewFixture({ dependencyIn: "workshop" });   // HOI4_ROOT / HOI4_MODS_ROOT / HOI4_WORKSHOP_ROOT: its own temp folder
const { stripJsComments, maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");

// Nepal's hand-written tree in the working mod (the add-on), CRLF, as a modder writes one
const REL = "common/national_focus/nep_handmade.txt";
const CAPTION = "\t# Only with La Resistance; otherwise the generic tree";
const RULE = ["\tcountry = {", "\t\tfactor = 0", "\t\tmodifier = {", "\t\t\tadd = 15 # beats the other trees", "\t\t\ttag = NEP",
  "\t\t\thas_dlc = \"La Resistance\"", "\t\t\t# has_dlc = \"Waking the Tiger\"", "\t\t}", "\t}"];
const HANDMADE = ["focus_tree = {", "\tid = nep_handmade_focus", CAPTION, ...RULE, "\tdefault = no",
  "\tfocus = {", "\t\tid = nep_a", "\t\tx = 0", "\t\ty = 0", "\t\tcost = 10", "\t}", "}", ""].join("\r\n");
const ABS = path.join(FX.ADDON, ...REL.split("/"));
fs.mkdirSync(path.dirname(ABS), { recursive: true });
fs.writeFileSync(ABS, HANDMADE);

const { createApp } = require("./server.js");
const { BACKUP_DIR } = require("./safe-write.js");
const FTP = require("./public/focus-tree-picker.js");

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
/** Every file under `dir`, as paths relative to it. */
const filesUnder = (dir) => {
  const out = [];
  const walk = (d) => { let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; } for (const e of es) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else out.push(path.relative(dir, p)); } };
  walk(dir);
  return out;
};

// ── the page's own code, read out of public/app.js ───────────────────────────────────────────────────────────────────────────────
const APPC = stripJsComments(fs.readFileSync(path.join(__dirname, "public", "app.js"), "utf8"));
const CODE = maskJsLiterals(APPC);
const fnSrc = (name) => {   // the function's whole text, `async` included
  const m = new RegExp(`(?:async\\s+)?function ${name}\\s*\\(`).exec(CODE);
  const b = m ? jsBodyAt(CODE, m.index + m[0].indexOf("function")) : null;
  return b ? APPC.slice(m.index, b[1] + 1) : "";
};
const BEGIN = fnSrc("beginPendingUnassign");
const HINTS = fnSrc("updateToolbarHints");
rec("(the harness) beginPendingUnassign and updateToolbarHints were read out of app.js", BEGIN.length > 0 && HINTS.length > 0, { begin: BEGIN.length, hints: HINTS.length });
/** The page's beginPendingUnassign(entry, preview), with the tree it opens stubbed: → what it leaves in pendingUnassign. */
async function pageBegins(entry, preview) {
  const ctx = { FTP, entry, preview, pendingUnassign: null, statuses: [], result: null,
    openFocusTreeEntry: async () => true, renderTreeViewBanner: () => {}, refreshPrimaryButtons: () => {} };
  ctx.setStatus = (s) => ctx.statuses.push(String(s));
  vm.createContext(ctx);
  try { vm.runInContext(BEGIN + "\nresult = beginPendingUnassign(entry, preview);", ctx); await ctx.result; } catch (e) { return { threw: e.message }; }
  return ctx.pendingUnassign ? JSON.parse(JSON.stringify(ctx.pendingUnassign)) : null;
}
/** The Save button's title, as the page's updateToolbarHints sets it while `p` waits (every other button of the toolbar: none). */
function pageSaveTitle(p, list) {
  const ctx = { FTP, pendingUnassign: p, focusTreeList: list, saveInFlight: false, loadInFlight: false, parsed: {}, dirty: false,
    HISTORY_ENABLED: true, saveBtn: { title: "" } };
  for (const m of HINTS.matchAll(/\b([A-Za-z_$][\w$]*(?:Btn|El))\b/g)) if (!(m[1] in ctx)) ctx[m[1]] = null;
  vm.createContext(ctx);
  try { vm.runInContext(HINTS + "\nupdateToolbarHints();", ctx); } catch (e) { return `threw: ${e.message}`; }
  return ctx.saveBtn.title;
}

(async () => {
  let srv = null;
  try {
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const get = (u, q) => fetch(base + u + "?" + new URLSearchParams(q)).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const post = (u, b) => fetch(base + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const listNow = async () => (await get("/api/focus/tree-list", { modPath: FX.ADDON })).body;
    // what chooseNewTreeOrGeneric asks: modPath, tag and the entry's relPath
    const preview = async (e) => (await get("/api/focus/country-own-tree/unassign-preview", { modPath: FX.ADDON, tag: e.tag, relPath: e.relPath || "" })).body;
    rec("(the harness) the backups folder is this test's own", path.resolve(BACKUP_DIR).toLowerCase().startsWith(path.resolve(SANDBOX).toLowerCase() + path.sep), BACKUP_DIR);

    console.log("\n1. the server: Nepal's hand-written tree, and the DLC its rule checks");
    let list = await listNow();
    const nep = list && (list.countries || []).find((c) => c.tag === "NEP");
    rec("(the harness) the list says Nepal starts with its own tree, nep_handmade.txt", !!nep && nep.kind === "own" && nep.fileName === "nep_handmade.txt", nep);
    rec("…which Nova did not make (novaCopy false)", !!nep && nep.novaCopy === false, nep && nep.novaCopy);
    const pre = await preview(nep);
    rec("(the harness) the preview answers: Nepal starts with the generic tree then", !!pre && pre.ok && pre.after && pre.after.kind === "generic", pre);
    rec("the preview names the DLC the rule checks, and not the one in a comment: [\"La Resistance\"]", !!pre && eq(pre.ruleDlc, ["La Resistance"]), pre && pre.ruleDlc);

    console.log("\n2. the words, before and after Save");
    const RULE_WORDS = "its country rule, which checks has_dlc = \"La Resistance\", becomes country = { factor = 0 }";
    const cw = FTP.backToGenericChooserWords(nep, pre, "");
    rec("the chooser: the rule becomes country = { factor = 0 }, naming the has_dlc, and the file is backed up first",
      cw.generic.label === "🌐 Generic tree" && !cw.generic.disabled
      && cw.generic.text === `Nepal starts with the generic tree again. Its own tree stays in your mod, unused, but ${RULE_WORDS}: Nova backs the file up first, into its own backups folder.`, cw.generic);
    const p = await pageBegins(nep, pre);
    rec("the page carries the entry's novaCopy and the preview's ruleDlc on pendingUnassign", !!p && p.novaCopy === false && eq(p.ruleDlc, ["La Resistance"]), p);
    const w = FTP.pendingUnassignWords(p || {}, list, null);
    rec("the banner while it waits says the same, and that nothing is written until Save",
      w.after === `Its own tree, nep_handmade.txt, stays in your mod, unused, but ${RULE_WORDS}: Nova backs the file up first, into its own backups folder. Nothing is written until you Save.`, w.after);
    rec("the Save button's title says it too", w.saveTitle === `Save gives Nepal the generic tree back. Its own tree stays in your mod, unused, but ${RULE_WORDS}: Nova backs the file up first.`, w.saveTitle);
    rec("…and the page's Save button shows the picker's title", pageSaveTitle(p, list) === w.saveTitle, pageSaveTitle(p, list));
    rec("the status after Save: where the tree is, what its rule is now, and where the file as it was is",
      w.done === "Nepal starts with the generic tree again. Its own tree, nep_handmade.txt, stays in your mod, unused: you find it under “Trees no country starts with”. Its country rule is now country = { factor = 0 }, and the file as it was is in Nova's backups folder, until newer backups push it out.", w.done);
    const promises = [cw.generic.text, w.after, w.saveTitle, w.done].filter((t) => /give it back|offers it back|✂ Give/.test(t));
    rec("none of them promises a way back that ✂ Give does not offer", promises.length === 0, promises);
    const noDlc = FTP.backToGenericChooserWords(nep, Object.assign({}, pre, { ruleDlc: [] }), "");
    const noDlcW = FTP.pendingUnassignWords(Object.assign({}, p, { ruleDlc: [] }), list, null);
    rec("a rule that checks no DLC: said the same way, without one",
      noDlc.generic.text === "Nepal starts with the generic tree again. Its own tree stays in your mod, unused, but its country rule becomes country = { factor = 0 }: Nova backs the file up first, into its own backups folder."
      && noDlcW.after === "Its own tree, nep_handmade.txt, stays in your mod, unused, but its country rule becomes country = { factor = 0 }: Nova backs the file up first, into its own backups folder. Nothing is written until you Save.", [noDlc.generic.text, noDlcW.after]);
    const two = FTP.backToGenericChooserWords(nep, Object.assign({}, pre, { ruleDlc: ["La Resistance", "Waking the Tiger"] }), "");
    rec("two DLCs: both named", two.generic.text.includes("which checks has_dlc = \"La Resistance\" and has_dlc = \"Waking the Tiger\", becomes country = { factor = 0 }"), two.generic.text);
    const group = FTP.backToGenericChooserWords(nep, Object.assign({}, pre, { after: Object.assign({}, pre.after, { kind: "group", treeId: "gulf_focus", sameTreeAs: ["QAT"] }) }), "");
    const other = FTP.backToGenericChooserWords(nep, Object.assign({}, pre, { after: Object.assign({}, pre.after, { kind: "own", treeId: "nep_other_focus", fileName: "nep_other.txt" }) }), "");
    rec("going to a group tree, or to another tree of its own: the same, and no promise",
      group.generic.text === `Nepal starts with gulf_focus again, the same tree as 1 other country. Its own tree stays in your mod, unused, but ${RULE_WORDS}: Nova backs the file up first, into its own backups folder.`
      && other.generic.text === `Nepal starts with its other tree, nep_other_focus (nep_other.txt). The tree open now stays in your mod, unused, but ${RULE_WORDS}: Nova backs the file up first, into its own backups folder.`, [group.generic.text, other.generic.text]);

    console.log("\n3. Save writes what the words say (this fix changes no write)");
    const before = fs.readFileSync(ABS, "utf8");
    const backupsBefore = new Set(filesUnder(BACKUP_DIR));
    // applyPendingUnassign's body
    const saved = await post("/api/focus/country-own-tree/unassign", { modPath: FX.ADDON, tag: p.tag, relPath: p.relPath });
    rec("(the harness) Save answers ok, having written nep_handmade.txt", saved.body && saved.body.ok && eq(saved.body.written, [REL]), saved.body);
    const after = fs.readFileSync(ABS, "utf8");
    const want = before.replace(RULE.join("\r\n"), "\tcountry = { factor = 0 }");
    rec("only the rule changed, to country = { factor = 0 }: its caption stays above it, the rest is byte for byte as it was", want !== before && after === want, after);
    rec("…and the file is still CRLF", loneLf(after) === 0, loneLf(after));
    const made = filesUnder(BACKUP_DIR).filter((f) => !backupsBefore.has(f));
    const backup = made.find((f) => /focus-tree-unassign/.test(f) && /nep_handmade\.txt$/.test(f));
    rec("the file as it was is in Nova's backups folder", !!backup && fs.readFileSync(path.join(BACKUP_DIR, backup), "utf8") === before, made);
    list = await listNow();
    const nepNow = (list.countries || []).find((c) => c.tag === "NEP");
    const spare = (list.others || []).find((o) => o.relPath === REL);
    rec("Nepal starts with the generic tree, and its tree is among the trees no country starts with, as no copy of Nova's",
      !!nepNow && nepNow.kind === "generic" && !!spare && spare.novaCopyOf === "" && /no country starts with it/.test((FTP.rowsOf(list).find((r) => r.key === spare.key) || {}).hint || ""), { nepNow, spare });
    const give = (await get("/api/focus/country-own-tree/preview", { modPath: FX.ADDON, tag: "NEP" })).body;
    rec("✂ Give's preview for Nepal reuses nothing: there was no way back to promise", !!give && give.ok && !give.reuse, give && { ok: give.ok, reuse: give.reuse, error: give.error });

    console.log("\n4. a tree Nova made keeps its words");
    const split = await post("/api/focus/country-own-tree", { modPath: FX.ADDON, tag: "BHU", keep: [], reuse: false });
    rec("(the harness) ✂ Give gives Bhutan its own tree", split.body && split.body.ok, split.body);
    list = await listNow();
    const bhu = (list.countries || []).find((c) => c.tag === "BHU");
    rec("(the harness) the list says Bhutan's own tree is Nova's copy", !!bhu && bhu.kind === "own" && bhu.novaCopy === true, bhu);
    const bpre = await preview(bhu);
    rec("(the harness) its preview answers, and Nova's rule checks no DLC", !!bpre && bpre.ok && eq(bpre.ruleDlc, []), bpre);
    const bcw = FTP.backToGenericChooserWords(bhu, bpre, "");
    rec("the chooser: \"…stays in your mod, unused, and you can give it back later.\"", bcw.generic.text === "Bhutan starts with the generic tree again. Its own tree stays in your mod, unused, and you can give it back later.", bcw.generic.text);
    const bp = await pageBegins(bhu, bpre);
    rec("the page carries novaCopy true", !!bp && bp.novaCopy === true && eq(bp.ruleDlc, []), bp);
    const bw = FTP.pendingUnassignWords(bp || {}, list, null);
    rec("the banner, the Save button and the status are as they were",
      bw.after === `Its own tree, ${bhu.fileName}, stays in your mod, unused. Nothing is written until you Save.`
      && bw.saveTitle === "Save gives Bhutan the generic tree back. Its own tree stays in your mod, unused."
      && pageSaveTitle(bp, list) === bw.saveTitle
      && bw.done === `Bhutan starts with the generic tree again. Its own tree, ${bhu.fileName}, stays in your mod, unused: you find it under “Trees no country starts with”, and ✂ Give Bhutan its own tree offers it back.`,
      [bw.after, bw.saveTitle, bw.done]);
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    if (srv) await new Promise((r) => srv.close(r));
    // this test's own temp folders, as the other users of makeCountryViewFixture remove theirs (never a mod directory: ⛔ CLAUDE.md #1)
    try { fs.rmSync(FX.ROOT, { recursive: true, force: true }); } catch (_) {}
    try { fs.rmSync(SANDBOX, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
