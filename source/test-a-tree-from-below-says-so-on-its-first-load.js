// ⛔ #a-tree-from-below-offers-a-copy — THE BANNER OF A TREE THIS PAGE CANNOT SAVE IS DRAWN ON ITS FIRST LOAD (DESIGN-v2 C5).
//
// The focus page draws the banner above the tree (renderTreeViewBanner, public/app.js) when a tree opens: setLoadedTreeState calls it,
// and that runs BEFORE the load adopts the new tree's parse — on the page's first load `parsed` is still null. The banner waited for
// `parsed` too, so the 🌐 generic tree of an add-on over Millennium Dawn (a Steam Workshop download) opened with no banner: nothing said
// why an edit was undone, and "Use your own copy in your mod" was not offered. It came back only when something drew the banner again
// later (the tree list arriving), which a page whose list is already there never does. What this pins, running the page's own
// function on stubs with `parsed` null:
//   - a tree this page cannot save, with its file open: the banner shows, says why, and offers the copy
//   - with no file open: no banner (the control: the stubs can hide it)
//   - a country's view and a tree waiting to go back to the generic tree: drawn too, before the parse
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripJsComments } = require("./testlib-strip-comments.js");
const FTP = require("./public/focus-tree-picker.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  const why = ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600);
  console.log((ok ? "  ok   " : "  FAIL ") + label + why);
  if (!ok) fails.push(label + why);
};

try {
  const APP = stripJsComments(fs.readFileSync(path.join(__dirname, "public", "app.js"), "utf8"));
  const at = APP.indexOf("function renderTreeViewBanner() {");
  let fn = "";
  if (at !== -1) {
    let i = APP.indexOf("{", at), d = 0;
    for (; i < APP.length; i++) { if (APP[i] === "{") d++; else if (APP[i] === "}") { d--; if (d === 0) { fn = APP.slice(at, i + 1); break; } } }
  }
  rec("(the harness) renderTreeViewBanner is found in app.js", fn.length > 400, fn.length);

  // the page's state, as the stubs: one fake banner element, every global the function reads
  const el = {
    hidden: true, innerHTML: "", classes: new Set(),
    classList: { add(...c) { c.forEach((x) => el.classes.add(x)); }, remove(...c) { c.forEach((x) => el.classes.delete(x)); } },
    querySelector() { return { addEventListener() {} }; },
  };
  const escapeHtml = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const generic = {
    key: "generic:generic_focus|common/national_focus/00_generic.txt", treeId: "generic_focus", relPath: "common/national_focus/00_generic.txt",
    file: "C:/sbx/workshop/2777392649/common/national_focus/00_generic.txt", fileName: "00_generic.txt", layer: "dependency",
    sourceName: "Millennium Dawn: A Modern Day Mod", readOnly: "Steam Workshop download (Nova does not write into those)", usedBy: 266,
  };
  const list = { generic: [generic], countries: [{ tag: "BHU", name: "Bhutan", kind: "generic", key: "country:BHU", treeId: "generic_focus", file: generic.file, relPath: generic.relPath, fileName: generic.fileName }], others: [] };
  const ctx = vm.createContext({
    document: { getElementById: (id) => (id === "treeViewBanner" ? el : null) }, FTP, escapeHtml, String, Array, Object, JSON,
    parsed: null, loadedPath: "", pendingUnassign: null, countryView: null, countryViewSharedCounts: null, focusTreeList: list,
    loadedTreeReadOnly: "", loadedTreeEntry: null,
    readOnlyTreeCanBeCopied: () => true, workingFocusModName: () => "VGT MD Addon",
    saveFile: async () => {}, cancelPendingUnassign: async () => {}, openGiveOwnTreeConfirm: async () => {}, copyLoadedTreeIntoMod: async () => {},
  });
  vm.runInContext(fn, ctx);
  const draw = (state) => {
    // the context's own globals: reset, then this state (parsed stays null: the load has not adopted the new tree's parse yet)
    Object.assign(ctx, { parsed: null, loadedPath: "", pendingUnassign: null, countryView: null, loadedTreeReadOnly: "", loadedTreeEntry: null }, state);
    el.hidden = true; el.innerHTML = ""; el.classes.clear();
    vm.runInContext("renderTreeViewBanner();", ctx);
    return { hidden: el.hidden, html: el.innerHTML, classes: [...el.classes] };
  };

  let b = draw({ loadedPath: "" });
  rec("no file open: no banner (the control: the stubs can hide it)", b.hidden === true && b.html === "", b);

  b = draw({ loadedPath: generic.file, loadedTreeEntry: generic, loadedTreeReadOnly: generic.readOnly });
  const want = FTP.readOnlyBannerWords(generic, generic.readOnly, { canCopy: true, modName: "VGT MD Addon" });
  rec("⭐ the Workshop's generic tree, its parse not adopted yet (parsed null): the banner shows", b.hidden === false && b.classes.includes("tree-view-banner--held"), b);
  rec("…saying why it cannot be saved here", b.html.includes(escapeHtml(want.lead)), { html: b.html.slice(0, 300), lead: want.lead });
  rec("…and offering \"Use your own copy in your mod\"", /data-copy-into-mod/.test(b.html) && b.html.includes(escapeHtml(want.button)), b.html.slice(-200));

  const bhu = list.countries[0];
  b = draw({ loadedPath: generic.file, loadedTreeEntry: bhu, countryView: bhu });
  rec("a country's view, its parse not adopted yet: drawn too", b.hidden === false && /data-give-own-tree/.test(b.html), b);

  b = draw({ loadedPath: generic.file, loadedTreeEntry: bhu, countryView: bhu,
    pendingUnassign: { tag: "BHU", name: "Bhutan", relPath: "common/national_focus/BHU_focus.txt", treeId: "BHU_focus", ownKey: "country:BHU", afterEntry: Object.assign({}, bhu), references: [] } });
  rec("a tree waiting to go back to the generic tree, its parse not adopted yet: drawn too", b.hidden === false && /data-unassign-save/.test(b.html) && b.classes.includes("tree-view-banner--pending"), b);
} catch (e) {
  rec("the test ran to its end", false, e && e.stack);
} finally {
  console.log(`\n=== a tree from below says so on its first load: ${checks} checks, ${fails.length} failed ===`);
  if (fails.length) { fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
}
