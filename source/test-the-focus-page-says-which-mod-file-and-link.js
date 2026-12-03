// ⛔ #the-wait-names-the-mod #a-save-says-what-it-wrote #a-cancelled-wait-names-what-cancelled-it — THE FOCUS PAGE'S WORDS NAME THE
// MOD BY ITS NAME, A SAVED FILE BY ITS PLACE IN THE MOD, A TREE EVERY COUNTRY FALLS BACK TO AS THE GENERIC TREE, AND THE LINK THAT
// CANCELLED GOING BACK TO IT.
//
// Users are modders: they read names, not folders or modes. What the page said, and what this pins by running the page's own
// functions (read out of public/app.js, with public/focus-tree-picker.js as it is) on a stand-in page:
//   F4  while the country list loads, "Reading the countries of vgt_md_addon…" — the mod's FOLDER, because the list is asked for
//       before "Active mod" has the mods' names. Now "your mod" until then, and the mod's name in the same words (beside the box and
//       on the veil, which is never left without a line) the moment "Active mod" has it;
//   F9  "Saved (absolute mode) to C:\Users\…\BHU_focus.txt". Now "Saved common/national_focus/BHU_focus.txt in VGT MD Addon." — and
//       "in your mod", "in the mod folder …", "in the base game" where that is all that is known;
//   F10 the owner dialog's "Generic / fallback tree" and "default / fallback tree": the generic tree, and default = yes said as such;
//   F11 a Link (or Unlink) clicked while 🌐 Generic tree waits for Save cancelled the wait with "an edit cancels going back to the
//       generic tree". Now the status names the Link and the shared tree, and that nothing was written, the link included.
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripJsComments, maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");
const FTP = require("./public/focus-tree-picker.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  const why = ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600);
  console.log((ok ? "  ok   " : "  FAIL ") + label + why);
  if (!ok) fails.push(label + why);
};

const APPC = stripJsComments(fs.readFileSync(path.join(__dirname, "public", "app.js"), "utf8"));
const MASK = maskJsLiterals(APPC);
const fnSrc = (name) => {
  const at = MASK.search(new RegExp(`(?:async\\s+)?function ${name}\\s*\\(`));
  const b = at === -1 ? null : jsBodyAt(MASK, at);
  return b ? APPC.slice(at, b[1] + 1) : "";
};
const NEED = ["pathEquals", "focusPageActivity", "workingFocusModPath", "workingFocusModName", "modNameOfRoot", "renameTreeListWait",
  "populateCountryTreeSelect", "populateFocusModSelector", "focusSavedFileWords", "inferModRootFromFocusPath", "isLoadedFocusUnderVanillaGameInstall",
  "parseJsonSafe", "cancelPendingUnassign", "sharedLinkAsked", "cfSaveSharedConnection", "sharedRootLabel", "stripLocDisplayCodes", "renderTreeOwnerCurrent"];
const srcs = NEED.map((n) => [n, fnSrc(n)]);
const isForLine = (/const focusTreeListIsFor = [^\n]*/.exec(APPC) || [""])[0];
rec("(the harness) every function was found in app.js", srcs.every(([, s]) => s.length > 0) && !!isForLine, srcs.filter(([, s]) => !s).map(([n]) => n));

// ── a stand-in page ────────────────────────────────────────────────────────────────────────────────────────────────────────────
const MODS_DIR = "C:\\Users\\someone\\Documents\\Paradox Interactive\\Hearts of Iron IV\\mod";
const MOD = `${MODS_DIR}\\vgt_md_addon`;
const OTHER = `${MODS_DIR}\\other_mod`;
const GAME = "D:\\Games\\Hearts of Iron IV";
const store = new Map();
const acts = [];   // the veil's lines: { t, order, ended, endOrder }
let seq = 0;
const el = (id) => ({ id, textContent: "", innerHTML: "", className: "", classList: { list: [], add(c) { this.list.push(c); } } });
const sel = { options: [], _html: "", set innerHTML(v) { this.options = []; this._html = v; }, get innerHTML() { return this._html; }, appendChild(o) { this.options.push(o); } };
const els = { countryTreeSelectWait: el("countryTreeSelectWait"), focusModSelector: sel, treeOwnerCurrent: el("treeOwnerCurrent") };
const statuses = [];
const fetched = [];
let treeListAnswer = null;   // the tree list's answer, held until the test lets it go
const ctx = {
  console, URLSearchParams, encodeURIComponent, FTP,
  window: { NovaLoading: { activity: (t) => { const a = { t, order: ++seq, ended: false, endOrder: 0 }; acts.push(a); return () => { if (!a.ended) { a.ended = true; a.endOrder = ++seq; } }; } } },
  localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) },
  document: { getElementById: (id) => els[id] || null, createElement: () => ({ value: "", textContent: "", selected: false }) },
  fetch: (url) => {
    fetched.push(String(url));
    if (String(url).startsWith("/api/mods/list")) return Promise.resolve({ ok: true, json: async () => ({ mods: [{ path: MOD, name: "VGT MD Addon" }, { path: OTHER, name: "Other Mod" }] }) });
    if (String(url).startsWith("/api/focus/tree-list")) return new Promise((resolve) => { treeListAnswer = resolve; });
    return Promise.reject(new Error("the page asked for " + url));
  },
  setStatus: (s) => statuses.push(String(s)),
  renderTreeViewBanner: () => {}, refreshPrimaryButtons: () => {}, applyTreeListToLoaded: () => {}, syncCountryTreeSelectToLoaded: () => {},
  openFocusTreeEntryByKey: async (key) => { ctx.opened.push(key); },
  opened: [],
  getLocalization: (id) => (id === "SH_nordic" ? "§YNordic Union§!" : id),
  treeOwnerEsc: (s) => String(s), treeOwnerCountryLabel: (t) => t,
};
vm.createContext(ctx);
vm.runInContext(`var focusTreeList = null, focusTreeListFor = "", focusTreeListFetch = null, focusTreeListGen = 0, focusTreeListRows = [];
var pendingUnassign = null, countryView = null, sharedRootsKnown = new Map(), sharedRootsJudged = [], hoi4GameRootPath = ${JSON.stringify(GAME)};
${isForLine}
${srcs.map(([, s]) => s).join("\n")}`, ctx);
const run = (code) => vm.runInContext(code, ctx);
const tick = () => new Promise((r) => setImmediate(r));

(async () => {
  try {
    console.log("F4. the words that wait for the country list");
    store.set("activeModPath", MOD);
    const listAsked = run("populateCountryTreeSelect()");
    const wait = els.countryTreeSelectWait;
    rec("asked before \"Active mod\" has the mods' names: \"Reading the countries of your mod…\" — never the folder", wait.textContent === "Reading the countries of your mod…" && !/vgt_md_addon/.test(wait.textContent), wait.textContent);
    rec("…and the veil says the same", acts.length === 1 && acts[0].t === "Reading the countries of your mod…" && !acts[0].ended, acts);
    await run("populateFocusModSelector()");
    rec("\"Active mod\" has the names: the same words now name the mod — \"Reading the countries of VGT MD Addon…\"", wait.textContent === "Reading the countries of VGT MD Addon…", wait.textContent);
    rec("…on the veil too: its new line first, then the old one ends, so it is never without one",
      acts.length === 2 && acts[1].t === "Reading the countries of VGT MD Addon…" && !acts[1].ended && acts[0].ended && acts[0].endOrder > acts[1].order, acts);
    run("renameTreeListWait()");
    rec("…asked again with nothing new, nothing changes", acts.length === 2 && wait.textContent === "Reading the countries of VGT MD Addon…", acts);
    treeListAnswer({ ok: false, status: 500, json: async () => ({ ok: false, error: "the server is not there" }) });
    await listAsked;
    rec("the list's answer ends the veil's line it has now (the mod's name)", acts[1].ended && /^Couldn't read the countries/.test(wait.textContent), { acts, wait: wait.textContent });
    rec("no wait word ever named the folder", acts.every((a) => !/vgt_md_addon/.test(a.t)), acts.map((a) => a.t));
    rec("the search box's empty words while it waits name the mod the same way (workingFocusModName)",
      APPC.includes('emptyText: () => (focusTreeList ? "No country or tree matches." : `Reading the countries of ${workingFocusModName()}…`)'), "");
    rec("workingFocusModName gives the name, and \"your mod\" — never the folder — while there is none", run("workingFocusModName()") === "VGT MD Addon"
      && (() => { const keep = sel.options; sel.options = []; const w = run("workingFocusModName()"); sel.options = keep; return w === "your mod"; })(), run("workingFocusModName()"));

    console.log("\nF9. what a Save says it wrote");
    const words = (p) => run(`focusSavedFileWords(${JSON.stringify(p)})`);
    rec("the working mod's file: \"common/national_focus/BHU_focus.txt in VGT MD Addon\"", words(`${MOD}\\common\\national_focus\\BHU_focus.txt`) === "common/national_focus/BHU_focus.txt in VGT MD Addon", words(`${MOD}\\common\\national_focus\\BHU_focus.txt`));
    rec("another mod's file, by that mod's name", words(`${OTHER}\\common\\national_focus\\x.txt`) === "common/national_focus/x.txt in Other Mod", words(`${OTHER}\\common\\national_focus\\x.txt`));
    const keep = sel.options;
    sel.options = [];
    rec("before \"Active mod\" has names: \"… in your mod\", and another mod's \"… in the mod folder other_mod\"",
      words(`${MOD}\\common\\national_focus\\BHU_focus.txt`) === "common/national_focus/BHU_focus.txt in your mod" && words(`${OTHER}\\common\\national_focus\\x.txt`) === "common/national_focus/x.txt in the mod folder other_mod",
      [words(`${MOD}\\common\\national_focus\\BHU_focus.txt`), words(`${OTHER}\\common\\national_focus\\x.txt`)]);
    sel.options = keep;
    rec("a file of the game's own: \"common/national_focus/generic.txt in the base game\"", words(`${GAME}\\common\\national_focus\\generic.txt`) === "common/national_focus/generic.txt in the base game", words(`${GAME}\\common\\national_focus\\generic.txt`));
    const save = fnSrc("saveFileWithOptions");
    rec("the Save and the Autosave say it so, and no mode", /setStatus\(`Saved \$\{savedWords\}\.`\)/.test(save) && /setStatus\(`Autosaved \$\{savedWords\}\.`\)/.test(save)
      && /const savedWords = focusSavedFileWords\(savePath\)/.test(save) && !/absolute mode/.test(save), "");

    console.log("\nF10. the owner dialog says generic tree");
    const html = fs.readFileSync(path.join(__dirname, "public", "index.html"), "utf8");
    const dlg = (/<dialog id="treeOwnerDialog"[\s\S]*?<\/dialog>/.exec(html) || [""])[0];
    const visible = dlg.replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    rec("(the harness) the dialog was found", /How should the game choose this tree\?/.test(visible), visible.slice(0, 200));
    rec("its choice reads \"Generic tree\", and its checkbox says default = yes and what it is", /Generic tree Used by any country that doesn't have its own tree\./.test(visible)
      && /Also mark it default = yes: the generic tree the game falls back to when no tree wants a country/.test(visible), visible);
    rec("…never \"fallback tree\", \"Shared / …\" or \"shared tree\" in what the modder reads", !/fallback tree|shared \/|\/ fallback|shared tree/i.test(visible), visible.match(/.{0,40}(fallback tree|shared \/|\/ fallback|shared tree).{0,40}/gi));
    const cur = (tree) => { els.treeOwnerCurrent.innerHTML = ""; els.treeOwnerCurrent.textContent = ""; run(`renderTreeOwnerCurrent(${JSON.stringify(tree)})`); return els.treeOwnerCurrent.innerHTML || els.treeOwnerCurrent.textContent; };
    const d1 = cur({ isDefault: true }), d2 = cur({ hasCountryBlock: true, weight: 2, isDefault: true });
    rec("what it says a tree is now: \"Currently the generic tree (default = yes) — used by any country without its own.\"", d1 === "Currently the <strong>generic tree</strong> (default = yes) — used by any country without its own.", d1);
    rec("…and a generic tree also marked default = yes says so", d2 === "Currently a <strong>generic tree</strong> — used by every country that doesn't have its own (weight 2) · also marked default = yes.", d2);
    rec("its Save and its warning say the generic tree and default = yes, never \"default / fallback\"",
      APPC.includes("`the generic tree for every country without its own (weight ${weight})`") && APPC.includes("is already this mod's default = yes tree, and HOI4 ")
      && APPC.includes('", also marked default = yes"') && !/default \/ fallback|Shared \/ fallback|Generic \/ fallback|flagged default|flagged as the default/.test(APPC), "");

    console.log("\nF11. a Link while 🌐 Generic tree waits for Save");
    const waiting = { tag: "BHU", name: "Bhutan", relPath: "common/national_focus/BHU_focus.txt", ownKey: "country:BHU", afterEntry: { kind: "generic", treeId: "generic_focus", fileName: "generic.txt" } };
    run("sharedRootsKnown.set('SH_nordic', { rootId: 'SH_nordic', focusCount: 3 }); focusTreeList = { countries: [], generic: [] };");
    ctx.waiting = waiting;
    const n0 = fetched.length;
    run("pendingUnassign = waiting;");
    const linked = await run("sharedLinkAsked('SH_nordic', true, {})");
    await tick(); await tick();
    rec("Link: nothing linked, the wait is over and the country's own tree opens again", linked === false && run("pendingUnassign") === null && ctx.opened[ctx.opened.length - 1] === "country:BHU", { linked, opened: ctx.opened });
    rec("…the status names the Link and the shared tree: \"Linking Nordic Union (SH_nordic, 3 focuses) cancelled going back to the generic tree: …\"",
      statuses[statuses.length - 1] === "Linking Nordic Union (SH_nordic, 3 focuses) cancelled going back to the generic tree: Bhutan keeps its own tree (BHU_focus.txt), and nothing was written, the link included. Link it again to add it to Bhutan's own tree.",
      statuses[statuses.length - 1]);
    run("pendingUnassign = waiting;");
    const unlinked = await run("cfSaveSharedConnection('SH_nordic', false, {})");
    await tick(); await tick();
    rec("Unlink (the dialog's own button, cfSaveSharedConnection) the same way",
      unlinked === false && statuses[statuses.length - 1] === "Unlinking Nordic Union (SH_nordic, 3 focuses) cancelled going back to the generic tree: Bhutan keeps its own tree (BHU_focus.txt), and nothing was written, the unlink included. Unlink it again to take it out of Bhutan's own tree.",
      statuses[statuses.length - 1]);
    rec("…and nothing was asked of the server: nothing was written", fetched.length === n0, fetched.slice(n0));
    run("pendingUnassign = waiting;");
    await run("cancelPendingUnassign('edit')");
    rec("any other edit still says it is an edit", /an edit cancels going back to the generic tree, and nothing was written/.test(statuses[statuses.length - 1]), statuses[statuses.length - 1]);
    const grp = FTP.pendingUnassignWords(Object.assign({}, waiting, { afterEntry: { kind: "group", treeId: "gulf_focus", fileName: "gulf.txt" } }), { countries: [], generic: [] }, null);
    rec("going back to a group tree, the words name that tree", /^Linking X cancelled going back to gulf_focus: Bhutan keeps its own tree \(BHU_focus\.txt\)/.test(grp.cancelledByLink("X", true)), grp.cancelledByLink("X", true));
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
