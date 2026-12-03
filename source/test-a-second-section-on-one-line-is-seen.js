// #second-section-on-one-line — A SECOND `prerequisite = { }` ON THE SAME LINE WAS INVISIBLE TO THE FOCUS EDITOR.
//
// Real mods put two sibling sections on one line, the second straight after the first one's closing brace. Hearts of
// Minecraft's BWC.txt, BWC_disolve_the_black_table:
//
//     prerequisite = { focus = BWC_learn_after_every_attack  } prerequisite = { focus = BWC_learn_to_fight_with_low_supplies  }
//
// HOI4 reads that as "both". Every scan in the focus editor anchored on the START of a line, `(^|\n)\s*prerequisite`,
// so it saw only the first. Measured over every installed corpus: 231 focuses with 260 such sections, all in three
// mods (Hearts of Minecraft 136, Old World Blues 86, ten of them with two `mutually_exclusive` on one line, Rise of
// Nations 9); vanilla has none. For those focuses the editor drew no link and validated nothing, and the simulator
// ignored the hidden parent. Deleting or renaming that parent left `focus = <old id>` behind, and a prerequisite that
// names a focus which no longer exists never comes true, so the child could never be taken.
//
// ⚠️ FIXING ONLY THE READERS IS WORSE. The writer rebuilds every group it read, and the stripper, still anchored,
// removed only the section that opens its line, so every hidden group was written twice: A && B became A && B && B,
// on 215 focuses. Readers and strippers must find the SAME sections, so they now share one scanner,
// findFocusSections: comments and quoted text masked, depth-aware (a same-named key nested inside completion_reward is
// not the focus's own), and case-insensitive like the stripper always was.
//
// Two neighbours with the same root, fixed with it:
//   · the sidebar's condition reader (F7, F9) was line-anchored and blind to depth. It showed an ADVISOR's ai_will_do,
//     from inside completion_reward, as the focus's own, and editing the AI weight deleted the advisor's (7 Old World
//     Blues focuses). It missed Road to 56's `}\t\tavailable = {`, so an edit wrote a second available block. The
//     stripper is depth-aware and finds that one now too, so the reader had to move with it: a stripper that removes
//     a section the sidebar never showed deletes it the moment the user types into the empty box.
//   · the stripper trimmed `[ \t]` before the newline it cut at, which left the `\r` of a CRLF file behind and wrote
//     `\r\r\n` on every rewrite (F8).
// The rename's other blind spot, an inline entry that is not the last on its line, is the same function's other half
// and is guarded in test-focus-rename-updates-references.js.
//
// Loads public/app.js into a VM the way test-focus-prereq-and-or.js does: no ports, no writes, read-only on the
// corpora. Every corpus check compares the code with this test's OWN reading of the block (sectionsOf below), not with
// the scanner under test, so the two cannot be wrong together.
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

// Same DOM-stubbed VM load as test-focus-prereq-and-or.js: app.js is browser code, and its `function` declarations
// attach to the sandbox.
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

// ---------------------------------------------------------------------------------------------------------------------
// THIS TEST'S OWN READING OF A FOCUS BLOCK: what HOI4 sees, written independently of findFocusSections.
// Comments and quoted text are blanked first, keeping length and line breaks, so a `#`-disabled section or a brace
// inside a string is not structure. (The last answer is kept: the RUN asks about one block many times in a row.)
let blankMemo = { text: null, code: "" };
const blank = (t) => {
  const text = String(t);
  if (blankMemo.text !== text) {
    blankMemo = {
      text,
      code: text.replace(/"[^"]*"|#[^\r\n]*/g, (s) => (s[0] === '"'
        ? `"${s.slice(1, -1).replace(/[^\r\n]/g, " ")}"`
        : s.replace(/[^\r\n]/g, " "))),
    };
  }
  return blankMemo.code;
};
// Every `name = {` in a block at ANY depth (1 = directly inside the focus), whether it opens its line, its body, and the
// focus ids in it.
function sectionsOf(block, name) {
  const code = blank(block);
  const re = new RegExp(`(^|[^A-Za-z0-9_])${name}\\s*=\\s*\\{`, "gi");
  const out = [];
  let m;
  while ((m = re.exec(code)) !== null) {
    const start = m.index + m[1].length;
    const open = m.index + m[0].length - 1;
    let depth = 0;
    for (let i = 0; i < start; i += 1) { if (code[i] === "{") depth += 1; else if (code[i] === "}") depth -= 1; }
    let d = 0, close = -1;
    for (let i = open; i < code.length; i += 1) {
      if (code[i] === "{") d += 1;
      else if (code[i] === "}") { d -= 1; if (d === 0) { close = i; break; } }
    }
    if (close === -1) break;
    const lineStart = code.lastIndexOf("\n", start - 1) + 1;
    out.push({
      depth,
      atLineStart: code.slice(lineStart, start).trim() === "",
      body: block.slice(open + 1, close),
      ids: [...code.slice(open, close + 1).matchAll(/\bfocus\s*=\s*\{?\s*([A-Za-z0-9_.:-]+)/g)].map((x) => x[1]),
    });
    re.lastIndex = start + 1; // keep scanning INSIDE it, so a nested one is seen, with its depth
  }
  return out;
}
const REF_NAMES = ["prerequisite", "prerequisites", "mutually_exclusive"];
const top = (block, name) => sectionsOf(block, name).filter((s) => s.depth === 1);
// The order collectFocusPrerequisiteGroups reads them in: every `prerequisite` section, then every `prerequisites`.
const groupsOf = (block) => [...top(block, "prerequisite"), ...top(block, "prerequisites")].map((s) => s.ids).filter((ids) => ids.length);
// The AND/OR shape, as "a|b && c": `|` is one section's entries (OR), `&&` separates sections (AND).
const shapeOf = (block) => groupsOf(block).map((ids) => [...new Set(ids)].join("|")).join(" && ");
const mutexOf = (block) => top(block, "mutually_exclusive").flatMap((s) => s.ids);
const refsOf = (block) => REF_NAMES.flatMap((n) => top(block, n).flatMap((s) => s.ids));
const count = (s, re) => (String(s).match(re) || []).length;
const bareLf = (s) => count(s, /(^|[^\r])\n/g);
const bodyText = (s) => s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join("\n");

console.log("\n[the shipped functions are there]");
for (const fn of ["findFocusSections", "parseFocuses", "collectFocusIdsFromSection", "collectFocusPrerequisiteGroups",
  "stripAllSubsectionsNamed", "extractFocusSectionBody", "cleanupReferencesInBlock", "rewriteFocusBlockPrerequisites",
  "rewriteFocusBlockMutuallyExclusive", "rewriteFocusBlockConditions"]) {
  rec(`${fn} is loaded`, typeof sb[fn] === "function", typeof sb[fn]);
}

// ---------------------------------------------------------------------------------------------------------------------
// FIXTURES. A one-focus tree; `lines` go in after the icon line.
const tree = (lines, eol = "\n") => ["focus_tree = {", "\tid = t", "\tfocus = {", "\t\tid = X", "\t\ticon = GFX_x", ...lines,
  "\t\tx = 1", "\t\ty = 1", "\t\tcompletion_reward = {", "\t\t\tadd_political_power = 1", "\t\t}", "\t}", "}", ""].join(eol);
const one = (txt) => {
  const f = sb.parseFocuses(txt).focuses[0];
  return { f, block: txt.slice(f.blockStart, f.blockEnd) };
};
const prereqEdit = (block, f, prerequisites) => sb.rewriteFocusBlockPrerequisites(block,
  Object.assign({}, f, { prerequisites: prerequisites || f.prerequisites, prereqsEdited: true }));

console.log("\n[F1-F4] two prerequisite sections on one line");
const T1 = tree(["\t\tprerequisite = { focus = A } prerequisite = { focus = B focus = C }"]);
const { f: f1, block: b1 } = one(T1);
rec("F1 the flat list holds A, B and C", JSON.stringify(f1.prerequisites) === '["A","B","C"]', f1.prerequisites);
rec("F1 the groups say A AND (B OR C)", JSON.stringify(f1.prerequisiteGroups) === '[["A"],["B","C"]]', f1.prerequisiteGroups);
rec("F2 a prerequisite edit that changes nothing keeps A && B|C, each section written once",
  shapeOf(prereqEdit(b1, f1)) === "A && B|C", shapeOf(prereqEdit(b1, f1)));
rec("F3 unlinking B leaves A && C", shapeOf(prereqEdit(b1, f1, ["A", "C"])) === "A && C", shapeOf(prereqEdit(b1, f1, ["A", "C"])));
rec("F3 unlinking A leaves B|C", shapeOf(prereqEdit(b1, f1, ["B", "C"])) === "B|C", shapeOf(prereqEdit(b1, f1, ["B", "C"])));
rec("F3 unlinking all three leaves no prerequisite", shapeOf(prereqEdit(b1, f1, [])) === "", prereqEdit(b1, f1, []));
const d4 = sb.cleanupReferencesInBlock(b1, new Set(["C"]), new Map());
rec("F4 deleting C removes it from the second section", JSON.stringify(refsOf(d4)) === '["A","B"]', d4);
const r4 = sb.cleanupReferencesInBlock(b1, new Set(), new Map([["C", "C_new"]]));
rec("F4 renaming C follows it into the second section", JSON.stringify(refsOf(r4)) === '["A","B","C_new"]', r4);

console.log("\n[F5] two mutually_exclusive sections on one line");
const T5 = tree(["\t\tmutually_exclusive = { focus = M1 } mutually_exclusive = { focus = M2 }"]);
const { f: f5, block: b5 } = one(T5);
rec("F5 both are read", JSON.stringify(f5.mutuallyExclusive) === '["M1","M2"]', f5.mutuallyExclusive);
const m5 = sb.rewriteFocusBlockMutuallyExclusive(b5, Object.assign({}, f5, { mutuallyExclusive: ["M1"], mutexEdited: true }));
rec("F5 unlinking M2 removes it, and M1 stays", JSON.stringify(mutexOf(m5)) === '["M1"]', m5);

console.log("\n[F6] a commented-out section is not one");
const T6 = tree(["\t\tprerequisite = { focus = A } # prerequisite = { focus = Z }", "\t\t# prerequisite = { focus = Y }"]);
const { f: f6, block: b6 } = one(T6);
rec("F6 neither commented-out section is read", JSON.stringify(f6.prerequisiteGroups) === '[["A"]]', f6.prerequisiteGroups);
const o6 = prereqEdit(b6, f6);
rec("F6 …and a prerequisite edit keeps both comments",
  /# prerequisite = \{ focus = Z \}/.test(o6) && /# prerequisite = \{ focus = Y \}/.test(o6), o6);

console.log("\n[F7] a condition nested inside completion_reward is not the focus's own");
const T7 = tree(["\t\tcompletion_reward = {", "\t\t\tadd_advisor_role = {", "\t\t\t\tadvisor = {", "\t\t\t\t\tai_will_do = {",
  "\t\t\t\t\t\tfactor = 10", "\t\t\t\t\t}", "\t\t\t\t}", "\t\t\t}", "\t\t}"]);
const { f: f7, block: b7 } = one(T7);
rec("F7 an advisor's ai_will_do is not shown as the focus's", f7.aiWillDo === "", f7.aiWillDo);
const o7 = sb.rewriteFocusBlockConditions(b7, Object.assign({}, f7, { aiWillDo: "factor = 2" }));
rec("F7 …and setting the focus's AI weight keeps the advisor's", /factor = 10/.test(o7) && /factor = 2/.test(o7), o7);

console.log("\n[F8] a CRLF block keeps clean CRLF");
const T8 = tree(["\t\tprerequisite = { focus = A }", "\t\tprerequisite = { focus = B }"], "\r\n");
const { f: f8, block: b8 } = one(T8);
const o8 = prereqEdit(b8, f8, ["A", "B", "N"]);
rec("F8 a prerequisite rewrite leaves no stray \\r and no bare LF", !/\r\r/.test(o8) && bareLf(o8) === 0, JSON.stringify(o8));
const s8 = sb.stripAllSubsectionsNamed(b8, "prerequisite");
rec("F8 …nor does the strip on its own", !/\r\r/.test(s8) && bareLf(s8) === 0 && !/prerequisite/.test(s8), JSON.stringify(s8));

console.log("\n[F9] a condition section that does not open its line");
const T9 = tree(["\t\tsearch_filters = { FOCUS_FILTER_X }\t\tavailable = {", "\t\t\thas_war = no", "\t\t}"]);
const { f: f9, block: b9 } = one(T9);
rec("F9 it reaches the sidebar", f9.available === "has_war = no", f9.available);
const o9 = sb.rewriteFocusBlockConditions(b9, Object.assign({}, f9, { available: "has_stability > 0.5" }));
rec("F9 …and an edit leaves exactly one, with what precedes it on the line intact",
  top(o9, "available").length === 1 && bodyText(top(o9, "available")[0].body) === "has_stability > 0.5"
  && /search_filters = \{ FOCUS_FILTER_X \}/.test(o9), o9);

// The review of 32eb825a: the scan restarted one character AFTER a section's closing brace, so a second section written
// straight after it (`}prerequisite = {`, the style 3 shipping focuses use for `}completion_reward = {`) was not seen.
console.log("\n[F10] a second section with no blank after the first one's closing brace");
const T10 = tree(["\t\tprerequisite = { focus = A }prerequisite = { focus = B }",
  "\t\tmutually_exclusive = { focus = M1 }mutually_exclusive = { focus = M2 }"]);
const { f: f10, block: b10 } = one(T10);
rec("F10 both prerequisite sections are read", JSON.stringify(f10.prerequisiteGroups) === '[["A"],["B"]]', f10.prerequisiteGroups);
rec("F10 both mutually_exclusive sections are read", JSON.stringify(f10.mutuallyExclusive) === '["M1","M2"]', f10.mutuallyExclusive);
const d10 = sb.cleanupReferencesInBlock(b10, new Set(["B"]), new Map());
rec("F10 deleting B reaches the second section", !/focus = B\b/.test(d10) && /focus = A\b/.test(d10), d10);
const r10 = sb.cleanupReferencesInBlock(b10, new Set(), new Map([["B", "B_new"]]));
rec("F10 renaming B reaches the second section", /focus = B_new\b/.test(r10) && !/focus = B\b/.test(r10), r10);
rec("F10 a prerequisite edit that changes nothing keeps A && B, each section written once",
  shapeOf(prereqEdit(b10, f10)) === "A && B", shapeOf(prereqEdit(b10, f10)));

// The 1.0.8 notes review: deleting a focus that another focus lists on a line of its own left `\r\r\n` there in a CRLF file. The
// line-anchored removal took the `\n` and the entry, not the `\r` before them, and a delete rebuilds no section (1.0.7 did the same).
console.log("\n[F11] deleting a focus listed on a line of its own keeps a CRLF file's line endings");
const b11 = "\tfocus = {\r\n\t\tid = F11\r\n\t\tprerequisite = {\r\n\t\t\tfocus = A\r\n\t\t\tfocus = B\r\n\t\t}\r\n"
  + "\t\tmutually_exclusive = {\r\n\t\t\tfocus = M1\r\n\t\t}\r\n\t}\r\n";
const d11 = sb.cleanupReferencesInBlock(b11, new Set(["A", "M1"]), new Map());
rec("F11 the deleted entries are gone, the other one stays", !/focus = A\b/.test(d11) && !/focus = M1\b/.test(d11) && /focus = B\b/.test(d11), d11);
rec("F11 ⭐ no carriage return is left without its line feed", !/\r(?!\n)/.test(d11), JSON.stringify(d11));
rec("F11 every line still ends CRLF", !/(^|[^\r])\n/.test(d11), JSON.stringify(d11));
const l11 = "\tfocus = {\n\t\tid = F11\n\t\tprerequisite = {\n\t\t\tfocus = A\n\t\t\tfocus = B\n\t\t}\n\t}\n";
rec("F11 …and an LF file is left LF", sb.cleanupReferencesInBlock(l11, new Set(["A"]), new Map()) === "\tfocus = {\n\t\tid = F11\n\t\tprerequisite = {\n\t\t\tfocus = B\n\t\t}\n\t}\n",
  JSON.stringify(sb.cleanupReferencesInBlock(l11, new Set(["A"]), new Map())));

// ---------------------------------------------------------------------------------------------------------------------
// RUN IT over every installed corpus, DERIVED the same way test-focus-prereq-and-or.js derives them.
const ROOTS = (() => {
  const r = { vanilla: "D:/SteamLibrary/steamapps/common/Hearts of Iron IV" };
  const WS = "D:/SteamLibrary/steamapps/workshop/content/394360";
  try {
    for (const d of fs.readdirSync(WS)) {
      if (fs.existsSync(path.join(WS, d, "common", "national_focus"))) r["ws/" + d] = path.join(WS, d);
    }
  } catch (_) {}
  return r;
})();
const CONDITIONS = [
  ["available", "available"], ["allow_branch", "allowBranch"], ["ai_will_do", "aiWillDo"],
  ["bypass", "bypass"], ["select_effect", "selectEffect"],
];

let corpusFocuses = 0;
// A: the focuses with a reference section that does not open its line
let hiddenFocuses = 0, hiddenSections = 0, hiddenIds = 0;
const badA = { reader: [], noop: [], unlink: [], del: [], rename: [], crlf: [] };
// B: the condition sections the old reader got wrong
let condCases = 0, condNested = 0, condMidLine = 0;
const badB = { reader: [], edit: [], crlf: [] };

const note = (list, what) => { if (list.length < 4) list.push(what); else list.push(null); };
const crlfOk = (before, after) => count(after, /\r\r/g) <= count(before, /\r\r/g) && (bareLf(before) > 0 || bareLf(after) === 0);

for (const [corpus, root] of Object.entries(ROOTS)) {
  const dir = path.join(root, "common", "national_focus");
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => /\.txt$/i.test(f)); } catch (_) { continue; }
  for (const file of files) {
    let text = "";
    try { text = fs.readFileSync(path.join(dir, file), "utf8"); } catch (_) { continue; }
    let parsed;
    try { parsed = sb.parseFocuses(text); } catch (_) { continue; }
    for (const f of (parsed && parsed.focuses) || []) {
      corpusFocuses++;
      const block = text.slice(f.blockStart, f.blockEnd);
      const where = `${corpus}/${file} ${f.id}`;

      // ── A ──
      const refSections = REF_NAMES.map((n) => [n, top(block, n)]);
      const hidden = refSections.flatMap(([n, secs]) => secs.filter((x) => !x.atLineStart).map((x) => ({ n, ids: x.ids })));
      if (hidden.length) {
        hiddenFocuses++;
        hiddenSections += hidden.length;
        const flat = [...new Set(groupsOf(block).flat())];
        if (JSON.stringify(f.prerequisites) !== JSON.stringify(flat)
          || JSON.stringify(f.prerequisiteGroups) !== JSON.stringify(groupsOf(block))
          || JSON.stringify(f.mutuallyExclusive) !== JSON.stringify(mutexOf(block))) note(badA.reader, where);
        if (flat.length) {
          const out = prereqEdit(block, f);
          if (shapeOf(out) !== shapeOf(block)) note(badA.noop, `${where}: ${shapeOf(block)} -> ${shapeOf(out)}`);
          if (!crlfOk(block, out)) note(badA.crlf, where);
        }
        const mutex = mutexOf(block);
        if (mutex.length) {
          const out = sb.rewriteFocusBlockMutuallyExclusive(block, Object.assign({}, f, { mutexEdited: true }));
          // HOI4 reads sibling mutually_exclusive sections as one set, so the rebuild may collapse them into one.
          if ([...new Set(mutexOf(out))].sort().join() !== [...new Set(mutex)].sort().join()) note(badA.noop, `${where}: mutex ${mutex} -> ${mutexOf(out)}`);
          if (!crlfOk(block, out)) note(badA.crlf, where);
        }
        const refs = refsOf(block);
        for (const { n, ids } of hidden) {
          for (const id of [...new Set(ids)]) {
            hiddenIds++;
            // unlink, the way the editor does: drop it from the model, flag the edit, rebuild
            const out = n === "mutually_exclusive"
              ? sb.rewriteFocusBlockMutuallyExclusive(block, Object.assign({}, f, { mutuallyExclusive: f.mutuallyExclusive.filter((x) => x !== id), mutexEdited: true }))
              : prereqEdit(block, f, f.prerequisites.filter((x) => x !== id));
            const left = n === "mutually_exclusive" ? mutexOf(out) : groupsOf(out).flat();
            const others = n === "mutually_exclusive" ? f.mutuallyExclusive.filter((x) => x !== id) : f.prerequisites.filter((x) => x !== id);
            if (left.includes(id) || !others.every((x) => left.includes(x))) note(badA.unlink, `${where}: ${id}`);
            if (!crlfOk(block, out)) note(badA.crlf, where);
            // delete it: every reference goes, every other stays
            const del = refsOf(sb.cleanupReferencesInBlock(block, new Set([id]), new Map()));
            if (JSON.stringify(del) !== JSON.stringify(refs.filter((x) => x !== id))) note(badA.del, `${where}: ${id}`);
            // rename it: every reference follows, in place
            const ren = refsOf(sb.cleanupReferencesInBlock(block, new Set(), new Map([[id, `${id}__nova_rn`]])));
            if (JSON.stringify(ren) !== JSON.stringify(refs.map((x) => (x === id ? `${id}__nova_rn` : x)))) note(badA.rename, `${where}: ${id}`);
          }
        }
      }

      // ── B ── a condition section nested in another, or not opening its line
      for (const [name, field] of CONDITIONS) {
        if (block.toLowerCase().indexOf(name) === -1) continue;
        const all = sectionsOf(block, name);
        const tops = all.filter((x) => x.depth === 1);
        const nested = all.filter((x) => x.depth > 1).length;
        const midLine = tops.some((x) => !x.atLineStart);
        if (!nested && !midLine) continue;
        condCases++;
        if (nested) condNested++;
        if (midLine) condMidLine++;
        const want = tops.length ? bodyText(tops[0].body) : "";
        if (f[field] !== want) note(badB.reader, `${where} ${name}: ${JSON.stringify(f[field]).slice(0, 60)}`);
        const value = name === "ai_will_do" ? "factor = 3" : "always = yes";
        if (value === f[field]) continue;
        const out = sb.rewriteFocusBlockConditions(block, Object.assign({}, f, { [field]: value }));
        const after = sectionsOf(out, name);
        const afterTops = after.filter((x) => x.depth === 1);
        if (afterTops.length !== 1 || bodyText(afterTops[0].body) !== value || after.filter((x) => x.depth > 1).length !== nested) {
          note(badB.edit, `${where} ${name}: ${afterTops.length} top-level, nested ${nested} -> ${after.filter((x) => x.depth > 1).length}`);
        }
        if (!crlfOk(block, out)) note(badB.crlf, where);
      }
    }
  }
}
const n = (list) => list.length;
const show = (list) => list.filter(Boolean);

console.log(`\n[RUN] ${corpusFocuses} focuses in ${Object.keys(ROOTS).length} corpora`);
if (!corpusFocuses) {
  console.log("  SKIPPED — no installed corpus; the fixtures above still ran");
} else {
  console.log(`\n[RUN A] ${hiddenFocuses} focuses with ${hiddenSections} prerequisite / mutually_exclusive sections that do not open their line, ${hiddenIds} ids in them`);
  if (!hiddenFocuses) {
    console.log("  SKIPPED — no installed corpus has a second section on one line any more; the fixtures above still ran");
  } else {
    rec("A: the reader sees every section, flat, grouped, and mutually exclusive", n(badA.reader) === 0, show(badA.reader));
    rec("A: an edit that changes nothing keeps every AND/OR shape and every exclusion", n(badA.noop) === 0, show(badA.noop));
    rec("A: unlinking any hidden id removes it and keeps the rest", n(badA.unlink) === 0, show(badA.unlink));
    rec("A: deleting any hidden id removes every reference to it, and only those", n(badA.del) === 0, show(badA.del));
    rec("A: renaming any hidden id renames every reference to it, in place", n(badA.rename) === 0, show(badA.rename));
    rec("A: no rewrite adds a stray \\r or a bare LF", n(badA.crlf) === 0, show(badA.crlf));
  }

  console.log(`\n[RUN B] ${condCases} condition sections the line-anchored reader got wrong: ${condNested} beside a nested same-named key, ${condMidLine} not opening their line`);
  if (!condCases) {
    console.log("  SKIPPED — no installed corpus has a nested or same-line condition section; F7 and F9 above still ran");
  } else {
    rec("B: the sidebar shows the focus's own section, wherever it sits on its line", n(badB.reader) === 0, show(badB.reader));
    rec("B: an edit leaves exactly one, and every nested same-named key", n(badB.edit) === 0, show(badB.edit));
    rec("B: no condition edit adds a stray \\r or a bare LF", n(badB.crlf) === 0, show(badB.crlf));
  }
}

console.log(`\n=== a second section on one line is seen: ${checks} checks, ${fails.length} failed ===`);
if (fails.length) { fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
