// test-going-back-names-the-tree-it-goes-back-to.js — while a country going back waits for Save, every line names the tree Save gives it,
// in the banner lead's words: "the generic tree", or the id of its group's tree or of another tree that names it.
//
// ⛔ #going-back-names-the-tree-it-goes-back-to: the lead said "Germany (GER) goes back to european_focus when you Save." while the Save
// button's tooltip said "Save gives Germany the generic tree back.", and so did the line an edit leaves, the activity line while Save
// runs, the 🔗 dialog and the status after "Active mod" changed. The generic tree's words stay exactly as they were.
//
// The kinds are read out of the server's countryTreeAfterUnassign (never typed in); the page's functions out of public/app.js.
//
// Run: node test-going-back-names-the-tree-it-goes-back-to.js
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripJsComments, maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");
const FTP = require("./public/focus-tree-picker.js");

let checks = 0;
const fails = [];
const rec = (name, ok, detail) => { checks++; console.log(`${ok ? "✓" : "✗"} ${name}`); if (!ok) fails.push(detail === undefined ? name : `${name} — ${typeof detail === "string" ? detail : JSON.stringify(detail)}`); };

// ── the kinds of tree a country can go back to, as the server names them ──────────────────────────────────────────────────────────
const SRV = stripJsComments(fs.readFileSync(path.join(__dirname, "server.js"), "utf8"));
const afterFn = (() => { const i = SRV.indexOf("function countryTreeAfterUnassign("); const b = i === -1 ? null : jsBodyAt(maskJsLiterals(SRV), i); return b ? SRV.slice(i, b[1] + 1) : ""; })();
const kinds = [...new Set([
  ...[...afterFn.matchAll(/(?<![.\w])kind\s*(?:=|===|:)\s*"([a-z]+)"/g)].map((m) => m[1]),     // kind = "group", kind === "own", { kind: "none"
  ...[...afterFn.matchAll(/\?\s*"([a-z]+)"\s*:\s*d\.kind\b/g)].map((m) => m[1]),               // the scan's "shared" answered as "generic"
])];
rec(`(the harness) the server's kinds of tree after going back were read: ${kinds.join(", ")}`, ["generic", "group", "own"].every((k) => kinds.includes(k)), { kinds, read: afterFn.length });

// ── the words module ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const pend = (kind, novaCopy) => ({ tag: "GER", name: "Germany", relPath: "common/national_focus/GER_focus.txt", novaCopy, ruleDlc: [],
  afterEntry: { kind, treeId: kind === "generic" ? "generic_focus" : "european_focus", file: "x/european.txt", fileName: "european.txt" } });
for (const novaCopy of [true, false]) {
  const g = FTP.pendingUnassignWords(pend("generic", novaCopy), [], null);
  rec(`the generic tree, novaCopy ${novaCopy}: its words are as they were`, g.back === "the generic tree"
    && g.lead === "Germany (GER) goes back to the generic tree when you Save."
    && g.saveTitle.startsWith("Save gives Germany the generic tree back. Its own tree stays in your mod, unused")
    && g.cancelledByEdit === "Germany keeps its own tree (GER_focus.txt): an edit cancels going back to the generic tree, and nothing was written. Make your change in its own tree."
    && g.done.startsWith("Germany starts with the generic tree again."), g);
  for (const kind of kinds.filter((k) => k !== "generic" && k !== "none")) {
    const w = FTP.pendingUnassignWords(pend(kind, novaCopy), [], null);
    const lines = { saveTitle: w.saveTitle, cancelledByEdit: w.cancelledByEdit, done: w.done, link: w.cancelledByLink("A shared tree", true), unlink: w.cancelledByLink("A shared tree", false) };
    rec(`${kind} tree, novaCopy ${novaCopy}: the lead names european_focus, and so does every line, never "the generic tree"`,
      w.back === "european_focus" && w.lead === "Germany (GER) goes back to european_focus when you Save."
      && w.saveTitle.startsWith("Save gives Germany european_focus back.")
      && Object.values(lines).every((s) => s.includes("european_focus") && !s.includes("the generic tree")), lines);
  }
}

// ── the page ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const APPC = stripJsComments(fs.readFileSync(path.join(__dirname, "public", "app.js"), "utf8"));
const CODE = maskJsLiterals(APPC);
const fnSrc = (name) => {
  const m = new RegExp(`(?:async\\s+)?function ${name}\\s*\\(`).exec(CODE);
  const b = m ? jsBodyAt(CODE, m.index + m[0].indexOf("function")) : null;
  return b ? APPC.slice(m.index, b[1] + 1) : "";
};
const BACK = fnSrc("pendingUnassignBackWords"), HINTS = fnSrc("updateToolbarHints"), APPLY = fnSrc("applyPendingUnassign");
rec("(the harness) pendingUnassignBackWords, updateToolbarHints and applyPendingUnassign were read out of app.js", !!(BACK && HINTS && APPLY), { BACK: BACK.length, HINTS: HINTS.length, APPLY: APPLY.length });
/** The Save button's title while `p` waits, as updateToolbarHints sets it; withFtp false: the page's own words, the picker not loaded. */
function pageSaveTitle(p, withFtp) {
  const ctx = { FTP: withFtp ? FTP : null, pendingUnassign: p, focusTreeList: [], saveInFlight: false, loadInFlight: false, parsed: {}, dirty: false,
    HISTORY_ENABLED: true, saveBtn: { title: "" } };
  for (const m of HINTS.matchAll(/\b([A-Za-z_$][\w$]*(?:Btn|El))\b/g)) if (!(m[1] in ctx)) ctx[m[1]] = null;
  vm.createContext(ctx);
  try { vm.runInContext(`${BACK}\n${HINTS}\nupdateToolbarHints();`, ctx); } catch (e) { return `threw: ${e.message}`; }
  return ctx.saveBtn.title;
}
/** What Save shows while it runs and when the server refuses: the activity line and the status. */
async function pageApply(p) {
  const ctx = { FTP, pendingUnassign: p, focusTreeList: [], saveInFlight: false, activities: [], statuses: [], result: null,
    refreshPrimaryButtons: () => {}, workingFocusModPath: () => "C:/mods/x", parseJsonSafe: async (r) => r.json(),
    fetch: async () => ({ ok: false, status: 400, json: async () => ({ ok: false, error: "refused by the stub" }) }),
    openFocusTreeEntryByKey: async () => true };
  ctx.focusPageActivity = (t) => { ctx.activities.push(String(t)); return () => {}; };
  ctx.setStatus = (s) => ctx.statuses.push(String(s));
  vm.createContext(ctx);
  try { vm.runInContext(`${BACK}\n${APPLY}\nresult = applyPendingUnassign();`, ctx); await ctx.result; } catch (e) { return { threw: e.message }; }
  return { activities: ctx.activities, statuses: ctx.statuses };
}
(async () => {
  for (const kind of kinds.filter((k) => k !== "none")) {
    const p = pend(kind, true);
    const named = kind === "generic" ? "the generic tree" : "european_focus";
    const withFtp = pageSaveTitle(p, true), without = pageSaveTitle(p, false);
    rec(`${kind}: the Save button's title names ${named}, the picker loaded or not`,
      withFtp === FTP.pendingUnassignWords(p, [], null).saveTitle && withFtp.startsWith(`Save gives Germany ${named} back.`)
      && without === `Save gives Germany ${named} back. Its own tree stays in your mod, unused.`, { withFtp, without });
    const a = await pageApply(p);
    rec(`${kind}: the activity line while Save runs names ${named}`, Array.isArray(a.activities) && a.activities.length === 1 && a.activities[0] === `Giving Germany ${named} back…`, a);
  }
  // the 🔗 dialog's intro and the status after "Active mod" changed are built with the same words (no literal names the generic tree)
  const literal = [...APPC.matchAll(/`[^`]*(?:goes back to|going back to|Save gives [^`]{0,40}|Giving [^`]{0,40}) the generic tree[^`]*`/g)].map((m) => m[0].slice(0, 120));
  rec("no line of the page says \"(goes|going) back to the generic tree\" or \"…gives/Giving … the generic tree back\" in fixed words", literal.length === 0, literal);
  const uses = (APPC.match(/\bpendingUnassignBackWords\(/g) || []).length;
  rec(`the page's lines ask pendingUnassignBackWords (${uses - 1} callers)`, uses - 1 >= 4, uses);

  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
