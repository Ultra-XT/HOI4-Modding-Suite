// The Companies (MIO) editor's own request, for tests: what public/mio-editor.js loadCompanyNow() puts in the draft and
// save() posts, field for field. The page's inferType, isTok and rowsFromObj are lifted out of the page itself, so a
// change to them is a change here. Plus the comparisons the MIO round-trip tests use: a comment CAPTION MAP (each note
// -> the key on its own line, or on the next code line), a code-token multiset, and the file's top-level blocks.
"use strict";
const fs = require("fs");
const path = require("path");
const { maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");

const MIO_JS = fs.readFileSync(path.join(__dirname, "public", "mio-editor.js"), "utf8");
const MIO_CODE = maskJsLiterals(MIO_JS);
function pageFunction(name) {
  const at = MIO_CODE.indexOf(`function ${name}(`);
  if (at === -1) return null;
  const body = jsBodyAt(MIO_CODE, at);
  return body ? MIO_JS.slice(at, body[1] + 1) : null;
}
const pageVar = (name) => { const m = new RegExp(`^[ \\t]*var ${name} = function[^\\r\\n]*;`, "m").exec(MIO_JS); return m ? m[0] : null; };
// eslint-disable-next-line no-new-func
const page = new Function(`${pageFunction("inferType")}\n${pageVar("isTok")}\n${pageVar("rowsFromObj")}\nreturn { inferType, isTok, rowsFromObj };`)();
const pageOk = typeof page.inferType === "function" && typeof page.isTok === "function" && typeof page.rowsFromObj === "function";

// `j` is /api/mio/detail's answer. `edit` changes the draft the way the form would (e.g. { id: "new_id" } is a rename:
// the page keeps loadedId, so previousId is the id the company was opened with).
function editorBody(j, modPath, edit) {
  const { inferType, isTok, rowsFromObj } = page;
  const d = { companyType: inferType(j.equipmentType, j.id + " " + (j.name || "")), id: j.id, loadedId: j.id, name: j.name || j.id, desc: j.desc || "", allowedTag: j.allowedTag || "", icon: j.icon || "", file: j.file || "nova_mio.txt",
    eq: (j.equipmentType || []).slice(), tech: (j.researchCategories || []).slice(), include: (j.include || []).slice(),
    initEq: rowsFromObj(j.initial && j.initial.equipmentBonus), initProd: rowsFromObj(j.initial && j.initial.productionBonus),
    traits: (j.traits || []).map((t, i) => ({ token: t.token, name: t.name || t.token, x: t.x || 0, y: (t.y != null ? t.y : i), relativeTo: t.relativeTo || "", icon: t.icon || "", parents: (t.parents || []).slice(),
      eq: rowsFromObj(t.equipmentBonus).length ? rowsFromObj(t.equipmentBonus) : [{ k: "", v: "" }], prod: rowsFromObj(t.productionBonus) })) };
  Object.assign(d, edit || {});
  const rowsToObj = (arr) => { const o = {}; (arr || []).forEach((r) => { const k = (r.k || "").trim(); if (isTok(k) && r.v !== "" && !isNaN(Number(r.v))) o[k] = Number(r.v); }); return o; };
  return {
    modPath, id: d.id.trim(), name: d.name.trim() || d.id.trim(), desc: (d.desc || "").trim(),
    allowedTag: (d.allowedTag || "").trim(), icon: (d.icon || "").trim(), fileName: (d.file || "nova_mio.txt").trim() || "nova_mio.txt",
    equipmentType: d.eq.slice(), researchCategories: d.tech.slice(), include: (d.include || []).slice(),
    initial: { equipmentBonus: rowsToObj(d.initEq), productionBonus: rowsToObj(d.initProd) },
    traits: (d.traits || []).map((tr) => ({ token: (tr.token || "").trim(), name: (tr.name || "").trim(), x: Number(tr.x) || 0, y: Number(tr.y) || 0, relativeTo: (tr.relativeTo || "").trim(), icon: (tr.icon || "").trim(), parents: (tr.parents || []).slice(), equipmentBonus: rowsToObj(tr.eq), productionBonus: rowsToObj(tr.prod) })).filter((tr) => tr.token),
    writeIdeaFallback: true, companyType: d.companyType, // the editor's default (mio-editor.js), and no host turns it off
    previousId: (d.loadedId || "").trim(),
  };
}

function splitLine(line) {
  let inStr = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') inStr = !inStr;
    else if (line[i] === "#" && !inStr) return { code: line.slice(0, i), note: line.slice(i).trim() };
  }
  return { code: line, note: "" };
}
const keyOf = (code) => { const m = /([A-Za-z0-9_.\-]+)\s*=/.exec(code); return m ? m[1] : code.trim(); };
// Sorted, so two maps compare as multisets: a note that moved to another key is a loss AND a gain.
function captionMap(text) {
  const lines = String(text).replace(/\r/g, "").split("\n");
  const out = [];
  lines.forEach((ln, i) => {
    const { code, note } = splitLine(ln);
    if (!note) return;
    if (code.trim()) { out.push(`trail ${note} -> ${keyOf(code)}`); return; }
    let next = "<end>";
    for (let j = i + 1; j < lines.length; j++) { const n = splitLine(lines[j]).code.trim(); if (n) { next = keyOf(n); break; } }
    out.push(`lead ${note} -> ${next}`);
  });
  return out.sort();
}
const codeTokens = (text) => String(text).replace(/\r/g, "").split("\n").flatMap((ln) => splitLine(ln).code.match(/[{}=]|[^\s{}=]+/g) || []).sort();
// What `a` has that `b` has not, and the other way round, counted.
function multisetDiff(a, b) {
  const n = new Map();
  for (const x of a) n.set(x, (n.get(x) || 0) + 1);
  for (const x of b) n.set(x, (n.get(x) || 0) - 1);
  const lost = [], gained = [];
  for (const [k, v] of n) { for (let i = 0; i < v; i++) lost.push(k); for (let i = 0; i < -v; i++) gained.push(k); }
  return { lost, gained };
}
// The file's top-level `<id> = { … }` blocks, by brace depth on a copy with comments and strings blanked.
function topBlocks(text) {
  const s = String(text);
  let mask = "";
  for (let i = 0, inS = false, inC = false; i < s.length; i++) {
    const c = s[i];
    if (inC) { mask += c === "\n" ? "\n" : " "; if (c === "\n") inC = false; continue; }
    if (inS) { mask += c === "\n" ? "\n" : " "; if (c === '"') inS = false; continue; }
    if (c === "#") { inC = true; mask += " "; continue; }
    if (c === '"') { inS = true; mask += " "; continue; }
    mask += c;
  }
  const out = [];
  const re = /([^\s{}=#"]+)\s*=\s*\{/g;
  let depth = 0, from = 0, m;
  while ((m = re.exec(mask)) !== null) {
    for (let k = from; k < m.index; k++) { if (mask[k] === "{") depth++; else if (mask[k] === "}") depth--; }
    from = m.index;
    if (depth !== 0) continue;
    const open = mask.indexOf("{", m.index);
    let d = 0, close = -1;
    for (let k = open; k < mask.length; k++) { if (mask[k] === "{") d++; else if (mask[k] === "}") { d--; if (d === 0) { close = k; break; } } }
    if (close < 0) break;
    out.push({ id: m[1], start: m.index, text: s.slice(m.index, close + 1) });
    from = close + 1;
    re.lastIndex = close + 1;
  }
  return out;
}
const loneLf = (t) => { let n = 0; for (let k = 0; k < t.length; k++) if (t[k] === "\n" && t[k - 1] !== "\r") n++; return n; };

module.exports = { page, pageOk, editorBody, captionMap, codeTokens, multisetDiff, topBlocks, loneLf };
