// #rename-turns-an-or-into-an-and — RENAMING ONE ALTERNATIVE OF AN OR, THEN LINKING ANOTHER PARENT BEFORE THE SAVE,
// WROTE THE OR AS AN AND OF ALL OF THEM.
//
// `prerequisite = { focus = A focus = B }` is A OR B. The model keeps that as focus.prerequisiteGroups, read once by
// the parser, and the writer and the simulator both rebuild the groups from it, filtered against the live id list
// (#prereq-groups-go-stale). The rename pass in applySelectedFocusIdEdit mapped focus.prerequisites and
// mutuallyExclusive but not the groups, so after renaming A the group still said [A, B] while the live list said
// [A_new, B]. Filtering dropped A, and A_new, in no group, came back as a requirement of its own:
//
//     rename A to A_new, link N    ->   written   B && A_new && N        (the file said A|B, plus the new N)
//                                       simulator with only B done: locked
//
// Alternatives are usually mutually exclusive, so "B and A_new" can never both be done and the child is lost. It needs
// a rename and then a prerequisite edit of a dependent focus in the same session, before a save re-reads the file;
// the save's own text cleanup renames the file correctly, which is why a plain rename never showed it. Vanilla's
// afghanistan.txt AFG_modern_economy (AFG_iron_mines OR AFG_chromite_mines) is one such focus.
//
// Lifts the shipped rename pass out of public/app.js and runs it beside the shipped writer and simulator, loaded the
// way test-focus-prereq-and-or.js loads them: no ports, no writes, read-only on the corpora.
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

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

// Same DOM-stubbed VM load as test-focus-prereq-and-or.js.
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

for (const fn of ["parseFocuses", "cleanupReferencesInBlock", "rewriteFocusBlockPrerequisites", "arePrereqsCompleted"]) {
  rec(`${fn} is loaded`, typeof sb[fn] === "function", typeof sb[fn]);
}

console.log("\n[the shipped rename pass] lifted out of applySelectedFocusIdEdit");
// The way test-focus-delete-relatives.js lifts the delete pass: anchored on a line that must occur exactly once.
const ANCHOR = "if (focus.relativePositionId === oldId) focus.relativePositionId = nextId;";
const hits = APP_RAW.split(ANCHOR).length - 1;
rec("the rename pass is found, exactly once", hits === 1, hits);
const at = APP_RAW.indexOf(ANCHOR);
const fnAt = APP_RAW.indexOf("async function applySelectedFocusIdEdit(");
const s = APP_RAW.lastIndexOf("parsed.focuses.forEach(", at);
const e = APP_RAW.indexOf("\n  });", at);
rec("…inside applySelectedFocusIdEdit", fnAt !== -1 && s > fnAt && e > at, { fnAt, s, at, e });
let renamePass = null;
try { renamePass = new Function("parsed", "oldId", "nextId", APP_RAW.slice(s, e + "\n  });".length)); } catch (err) { rec("…and it parses", false, err.message); }
rec("…and runs", typeof renamePass === "function", typeof renamePass);

// The AND/OR shape of a block, as "a|b && c": `|` is one section's entries (OR), `&&` separates sections (AND).
// Comments blanked first, so a disabled entry is not counted.
const shapeOf = (raw) => {
  const text = String(raw).replace(/"[^"]*"|#[^\r\n]*/g, (x) => (x[0] === '"' ? x : x.replace(/[^\r\n]/g, " ")));
  const out = [];
  const re = /(^|[^A-Za-z0-9_])prerequisites?\s*=\s*\{/gi;
  let m;
  while ((m = re.exec(text)) !== null) {
    const open = m.index + m[0].length - 1;
    let d = 0, close = -1;
    for (let i = open; i < text.length; i++) {
      if (text[i] === "{") d++;
      else if (text[i] === "}") { d--; if (!d) { close = i; break; } }
    }
    if (close < 0) break;
    const ids = [...text.slice(open, close + 1).matchAll(/\bfocus\s*=\s*\{?\s*([A-Za-z0-9_.:-]+)/g)].map((x) => x[1]);
    if (ids.length) out.push([...new Set(ids)].join("|"));
    re.lastIndex = close + 1;
  }
  return out.join(" && ");
};
// The save, in its own order: rewriteCoordinates renames the file text first (cleanupReferencesInBlock), then, for a
// focus whose prerequisites were edited, rebuilds the sections from the model.
const saveAfterLink = (block, model, oldId, nextId, linked) => sb.rewriteFocusBlockPrerequisites(
  sb.cleanupReferencesInBlock(block, new Set(), new Map([[oldId, nextId]])),
  Object.assign({}, model, { prerequisites: [...model.prerequisites, linked], prereqsEdited: true }));

console.log("\n[THE BUG] rename A in A|B, then link N");
if (renamePass) {
  const child = { id: "C", prerequisites: ["A", "B"], prerequisiteGroups: [["A", "B"]], mutuallyExclusive: ["A"], relativePositionId: "A" };
  renamePass({ focuses: [child] }, "A", "A_new");
  rec("the groups follow the rename", JSON.stringify(child.prerequisiteGroups) === '[["A_new","B"]]', child.prerequisiteGroups);
  rec("CONTROL: …and so, as before, do the flat list, the exclusions and the position anchor",
    JSON.stringify(child.prerequisites) === '["A_new","B"]' && JSON.stringify(child.mutuallyExclusive) === '["A_new"]'
    && child.relativePositionId === "A_new", child);
  const block = "\tfocus = {\r\n\t\tid = C\r\n\t\ticon = GFX_x\r\n\t\tprerequisite = { focus = A focus = B }\r\n\t}";
  const out = saveAfterLink(block, child, "A", "A_new", "N");
  rec("the save writes A_new|B && N, not an AND of all three", shapeOf(out) === "A_new|B && N", shapeOf(out));
  rec("…and the simulator lets B alone unlock the OR", sb.arePrereqsCompleted(child, new Set(["B"])) === true, "");
  rec("CONTROL: …while neither alternative done still locks it", sb.arePrereqsCompleted(child, new Set()) === false, "");
}

console.log("\n[RUN] every OR in every installed tree: rename one alternative, then link a new parent");
{
  // DERIVED: every installed corpus, the same scan test-focus-prereq-and-or.js uses.
  const roots = { vanilla: "D:/SteamLibrary/steamapps/common/Hearts of Iron IV" };
  const WS = "D:/SteamLibrary/steamapps/workshop/content/394360";
  try {
    for (const d of fs.readdirSync(WS)) if (fs.existsSync(path.join(WS, d, "common", "national_focus"))) roots["ws/" + d] = path.join(WS, d);
  } catch (_) { /* no workshop */ }
  let ors = 0, files = 0, shapeBad = 0, simBad = 0;
  const examples = [];
  const LINKED = "nova_probe_new_parent";
  for (const [label, root] of Object.entries(roots)) {
    const dir = path.join(root, "common", "national_focus");
    let list = [];
    try { list = fs.readdirSync(dir).filter((f) => /\.txt$/i.test(f)); } catch (_) { continue; }
    for (const file of list) {
      let text = "";
      try { text = fs.readFileSync(path.join(dir, file), "utf8"); } catch (_) { continue; }
      let parsed;
      try { parsed = sb.parseFocuses(text); } catch (_) { continue; }
      files++;
      for (const f of (parsed && parsed.focuses) || []) {
        const gi = (f.prerequisiteGroups || []).findIndex((g) => new Set(g).size >= 2);
        if (gi === -1 || !renamePass) continue;
        const group = f.prerequisiteGroups[gi];
        const oldId = group[0];
        const other = group.find((x) => x !== oldId);
        const nextId = `${oldId}__nova_rn`;
        ors++;
        const model = {
          id: f.id,
          prerequisites: [...f.prerequisites],
          prerequisiteGroups: f.prerequisiteGroups.map((g) => [...g]),
          mutuallyExclusive: [...f.mutuallyExclusive],
          relativePositionId: f.relativePositionId,
        };
        renamePass({ focuses: [model] }, oldId, nextId);
        const block = text.slice(f.blockStart, f.blockEnd);
        const rename = (shape) => shape.split(" && ").map((g) => g.split("|").map((x) => (x === oldId ? nextId : x)).join("|")).join(" && ");
        const want = [rename(shapeOf(block)), LINKED].filter(Boolean).join(" && ");
        const got = shapeOf(saveAfterLink(block, model, oldId, nextId, LINKED));
        if (got !== want) { shapeBad++; if (examples.length < 4) examples.push({ at: `${label}/${file} ${f.id}`, want, got }); }
        // Every OTHER requirement met by its first id, and this OR by an alternative other than the renamed one.
        const done = new Set(f.prerequisiteGroups.filter((g, i) => i !== gi && !g.includes(oldId)).map((g) => g[0]));
        done.add(other);
        if (!f.prerequisiteGroups.some((g, i) => i !== gi && g.includes(oldId)) && sb.arePrereqsCompleted(model, done) !== true) {
          simBad++;
          if (examples.length < 4) examples.push({ at: `${label}/${file} ${f.id}`, simulator: "locked" });
        }
      }
    }
  }
  if (!files) {
    console.log("     SKIPPED — no installed corpus; the fixture above still ran");
  } else {
    console.log(`     ${ors} focuses with an OR, in ${files} files`);
    // CONTROL: the shape this is about really is common, so a clean run below means something.
    rec("CONTROL: over a thousand focuses carry an OR", ors > 1000, ors);
    rec("RUN: renaming an alternative and then linking a parent keeps the OR in what is written", shapeBad === 0, { shapeBad, examples });
    rec("RUN: …and the simulator still lets the other alternative unlock it", simBad === 0, { simBad, examples });
  }
}

console.log(`\n=== a renamed parent stays in its OR: ${checks} checks, ${fails.length} failed ===`);
if (fails.length) { fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
