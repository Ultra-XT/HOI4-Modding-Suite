// ⛔ #a-fractional-cost-is-read-whole — A FOCUS COST WITH DECIMALS IS READ WHOLE, SHOWN IN ROUNDED DAYS, AND KEPT BY A SAVE THAT
// DOES NOT CHANGE THE DAYS.
//
// Millennium Dawn writes `cost = 8.6` (8.6 weeks). The focus page read it as 8 (parseInt): the sidebar said 56 days, and the next
// Save of that focus — or of any focus in the tree, once its sidebar had been open — turned the box's days back into weeks and wrote
// `cost = 8` or `cost = 9` into a focus nobody changed. What this pins, by running app.js's own functions (the whole file loaded on
// a stubbed page, as test-a-second-section-on-one-line-is-seen.js loads it):
//   1. parseFocuses reads cost = 8.6 as 8.6 (and its source cost too), and a whole cost as before;
//   2. the sidebar shows round(cost × 7) days: 60;
//   3. applySidebarLiveChanges' own cost step (read out of app.js): a box still saying the days it was shown with keeps 8.6; a box
//      the modder changed writes its weeks; 0 is 0;
//   4. the Save (rewriteCoordinates) of a tree whose costs nobody changed gives the text back byte for byte, LF and CRLF; a changed
//      one rewrites that focus's cost line alone.
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripJsComments } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  const why = ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600);
  console.log((ok ? "  ok   " : "  FAIL ") + label + why);
  if (!ok) fails.push(label + why);
};

// app.js on a stubbed page: its function declarations attach to the sandbox
const noop = () => {};
const el = new Proxy({}, {
  get: (t, k) => {
    if (k === "style") return new Proxy({}, { get: () => "", set: () => true });
    if (k === "classList") return { add: noop, remove: noop, toggle: noop, contains: () => false };
    if (k === "dataset") return {};
    if (k === "children" || k === "options") return [];
    if (k === "querySelectorAll") return () => [];
    if (k === "getBoundingClientRect") return () => ({ x: 0, y: 0, width: 0, height: 0, top: 0, left: 0 });
    if (typeof k === "string" && /^(addEventListener|removeEventListener|appendChild|remove|focus|blur|click|setAttribute|dispatchEvent|insertBefore|replaceChildren|scrollTo)$/.test(k)) return noop;
    if (k === "querySelector" || k === "closest") return () => null;
    return "";
  },
  set: () => true,
});
const documentStub = new Proxy({}, {
  get: (t, k) => {
    if (k === "getElementById" || k === "querySelector") return () => null;
    if (k === "querySelectorAll") return () => [];
    if (k === "createElement") return () => el;
    if (k === "addEventListener") return noop;
    if (k === "body" || k === "documentElement" || k === "head") return el;
    if (k === "readyState") return "loading";
    return undefined;
  },
  set: () => true,
});
const sb = {
  console: { log: noop, warn: noop, error: noop, info: noop, debug: noop },
  JSON, Math, Date, Object, Array, String, Number, Boolean, RegExp, Error, Set, Map, Promise,
  parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
  setTimeout: noop, clearTimeout: noop, setInterval: noop, clearInterval: noop,
  requestAnimationFrame: noop, fetch: () => Promise.resolve({ json: () => Promise.resolve({}) }),
  localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
  document: documentStub, navigator: { userAgent: "node", clipboard: {} },
  location: { href: "http://localhost/", search: "" },
  alert: noop, prompt: () => null, confirm: () => false, performance: { now: () => 0 },
  addEventListener: noop, removeEventListener: noop,
};
sb.window = sb;
sb.globalThis = sb;
vm.createContext(sb);
const APP_RAW = fs.readFileSync(path.join(__dirname, "public", "app.js"), "utf8");
try { vm.runInContext(APP_RAW, sb, { filename: "app.js" }); } catch (_) {}
const APP = stripJsComments(APP_RAW);
rec("(the harness) app.js's functions are loaded", ["parseFocuses", "_rawCostShownDays", "rewriteCoordinates", "rewriteFocusBlockMetadata"].every((n) => typeof sb[n] === "function"),
  ["parseFocuses", "_rawCostShownDays", "rewriteCoordinates", "rewriteFocusBlockMetadata"].map((n) => `${n}: ${typeof sb[n]}`));

// applySidebarLiveChanges' cost step, as it is written: from reading the box to the line that sets focus.cost
const LIVE = (() => {
  const at = APP.search(/function applySidebarLiveChanges\s*\(/);
  const from = APP.indexOf("const _parsedDays = parseInt(sbFocusCostEl.value, 10);", at);
  const set = from === -1 ? -1 : APP.indexOf("focus.cost = ", from);
  const end = set === -1 ? -1 : APP.indexOf("\n", set);
  return at !== -1 && from !== -1 && end !== -1 ? APP.slice(from, end) : "";
})();
rec("(the harness) the sidebar's cost step was found", LIVE.length > 0 && LIVE.length < 1200, LIVE.slice(0, 300));
const costStep = new Function("sbFocusCostEl", "focus", "_rawCostShownDays", LIVE);
const typed = (days, focus) => { costStep({ value: String(days) }, focus, sb._rawCostShownDays); return focus.cost; };

for (const eol of ["\n", "\r\n"]) {
  const L = eol === "\n" ? "LF" : "CRLF";
  const TREE = ["focus_tree = {", "\tid = t", "\tfocus = {", "\t\tid = A", "\t\tx = 1", "\t\ty = 1", "\t\tcost = 8.6", "\t}",
    "\tfocus = {", "\t\tid = B", "\t\tx = 2", "\t\ty = 1", "\t\tcost = 10", "\t}", "}", ""].join(eol);
  console.log(`\n${L}: 1. read`);
  let parsed = sb.parseFocuses(TREE);
  const A = () => parsed.focuses.find((f) => f.id === "A");
  const B = () => parsed.focuses.find((f) => f.id === "B");
  rec(`${L}: cost = 8.6 is read as 8.6, its source cost too; cost = 10 as 10`, A().cost === 8.6 && A().sourceCost === 8.6 && B().cost === 10 && B().sourceCost === 10, [A().cost, A().sourceCost, B().cost]);

  console.log(`${L}: 2. shown`);
  rec(`${L}: the sidebar shows 60 days for 8.6 weeks (round(8.6 × 7)), 70 for 10`, sb._rawCostShownDays(A()) === 60 && sb._rawCostShownDays(B()) === 70, [sb._rawCostShownDays(A()), sb._rawCostShownDays(B())]);
  rec(`${L}: (the page) updateSidebarContent puts round(weeks × 7) in the box`, /sbFocusCostEl\.value = Math\.round\(_costWeeks \* 7\);/.test(APP), "");

  console.log(`${L}: 3. the box, and 4. the Save`);
  rec(`${L}: the box still saying 60: the cost stays 8.6`, typed(60, A()) === 8.6, A().cost);
  rec(`${L}: …and 70 on the whole one stays 10`, typed(70, B()) === 10, B().cost);
  const saved = sb.rewriteCoordinates(TREE, parsed);
  rec(`${L}: a Save with nothing changed gives the text back byte for byte (cost = 8.6 kept)`, saved === TREE, saved);
  parsed = sb.parseFocuses(TREE);
  rec(`${L}: the modder types 63 days: 9 weeks`, typed(63, A()) === 9, A().cost);
  const saved2 = sb.rewriteCoordinates(TREE, parsed);
  rec(`${L}: …and the Save rewrites that cost line alone`, saved2 === TREE.replace("\t\tcost = 8.6", "\t\tcost = 9"), saved2);
  parsed = sb.parseFocuses(TREE);
  rec(`${L}: 0 days is an instant focus: cost = 0`, typed(0, A()) === 0, A().cost);
}
console.log(`\n${checks - fails.length}/${checks} checks passed`);
if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
