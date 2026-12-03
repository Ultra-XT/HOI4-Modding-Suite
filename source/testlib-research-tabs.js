// Shared harness for the research-tab tests: test-an-icon-edit-leaves-a-base-tab-alone.js, test-a-new-tab-icon-reaches-the-button.js,
// test-a-deleted-tab-moves-its-techs-only-into-a-tab-the-game-has.js, test-a-research-name-reaches-past-a-replace-folder.js,
// test-a-label-rename-never-garbles-a-legacy-file.js and test-a-small-portrait-is-written-small.js.
//
// ⚠️ NOT NAMED test-*.js ON PURPOSE — run-tests.js runs test-*.js, and this is not one.
//
// sandbox(prefix) makes one mkdtemp folder holding the app data, home, HOI4 user folder, Documents and mods root, and sets every
// one of them in process.env: call it BEFORE requiring server.js, which reads them as it loads. The base game and the Workshop are
// read where they are installed and never written; every mod a test makes is inside its own sandbox.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const GAME = "D:/SteamLibrary/steamapps/common/Hearts of Iron IV";
const WORKSHOP = "D:/SteamLibrary/steamapps/workshop/content/394360";
const MD_DIR = path.join(WORKSHOP, "2777392649");
const OWB_DIR = path.join(WORKSHOP, "2265420196");

function sandbox(prefix) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const dirs = {
    appdata: path.join(root, "appdata"), home: path.join(root, "home"), user: path.join(root, "hoi4-user"),
    docs: path.join(root, "docs"), mods: path.join(root, "mods"),
  };
  for (const d of Object.values(dirs)) fs.mkdirSync(d, { recursive: true });
  Object.assign(process.env, {
    APPDATA: dirs.appdata, XDG_CONFIG_HOME: dirs.appdata, NOVA_APP_DATA_DIR: dirs.appdata, NOVA_HOME_DIR: dirs.home,
    HOI4_USER_DIR: dirs.user, NOVA_DOCUMENTS_DIR: dirs.docs, HOI4_MODS_ROOT: dirs.mods,
    HOI4_WORKSHOP_ROOT: WORKSHOP, HOI4_ROOT: GAME, GEMINI_API_KEY: "",
  });
  // This test's own temp folder, and nothing else.
  process.on("exit", () => { try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp: left to the OS */ } });
  return { root, ...dirs };
}

/** A mod folder plus its launcher .mod file in `mods`, depending on the mods NAMED in `deps` (as the launcher names them). */
function makeMod(mods, name, deps = []) {
  const dir = path.join(mods, name);
  const dl = deps.length ? `dependencies={\n${deps.map((d) => `\t"${d}"`).join("\n")}\n}\n` : "";
  const desc = `version="1.0"\nname="${name}"\nsupported_version="1.*"\n${dl}`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "descriptor.mod"), desc);
  fs.writeFileSync(path.join(mods, `${name}.mod`), desc + `path="${dir.split(path.sep).join("/")}"\n`);
  return dir;
}

/** The name a mod's descriptor gives it — what a dependency line names. "" when unreadable. */
function modName(dir) {
  try { const m = /^\s*name\s*=\s*"([^"]+)"/m.exec(fs.readFileSync(path.join(dir, "descriptor.mod"), "utf8")); return m ? m[1] : ""; } catch (_) { return ""; }
}

/** An installed Workshop mod, as the launcher lists it: ugc_<id>.mod in the mods folder — its descriptor, then its path — so every
 *  resolver finds it the way it finds it on a modder's machine. The Workshop folder is only pointed at. Returns its name. */
function workshopMod(mods, dir) {
  const name = modName(dir);
  if (!name) return "";
  const id = path.basename(dir);
  const file = path.join(mods, `ugc_${id}.mod`);
  if (!fs.existsSync(file)) {
    const desc = fs.readFileSync(path.join(dir, "descriptor.mod"), "utf8").replace(/\s*$/, "\n");
    fs.writeFileSync(file, `${desc}path="${dir.split(path.sep).join("/")}"\nremote_file_id="${id}"\n`);
  }
  return name;
}

/** The test's own server on a port the OS picks, and the three ways the pages talk to it. */
async function startServer(createApp) {
  const server = await new Promise((resolve) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const answer = async (r) => { const t = await r.text(); let body; try { body = JSON.parse(t); } catch (_) { body = { raw: t.slice(0, 300) }; } return { status: r.status, body }; };
  return {
    base,
    get: async (u, q = {}) => answer(await fetch(base + u + (Object.keys(q).length ? `?${new URLSearchParams(q)}` : ""))),
    post: async (u, body) => answer(await fetch(base + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })),
    // multipart, fields in the order given, as the pages append them
    form: async (u, entries) => {
      const fd = new FormData();
      for (const [k, v] of entries) { if (v instanceof Blob) fd.append(k, v, "upload.png"); else fd.append(k, v); }
      return answer(await fetch(base + u, { method: "POST", body: fd }));
    },
    close: async () => { try { server.closeAllConnections && server.closeAllConnections(); } catch (_) {} await new Promise((r) => server.close(r)); },
  };
}

async function png(width = 400, height = 300, color = 0x3388ccff) {
  const { Jimp } = require("jimp");
  return new Blob([await new Jimp({ width, height, color }).getBuffer("image/png")], { type: "image/png" });
}

/** Every file under `root`, hashed: relative path → sha1. */
function snapDir(root) {
  const out = {};
  (function walk(d) {
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
    for (const e of ents) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out[path.relative(root, p).split(path.sep).join("/")] = crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex");
    }
  })(root);
  return out;
}
/** What changed between two snapDir()s: { changed, appeared, vanished }, each a list of relative paths. */
function diffSnap(a, b) {
  const out = { changed: [], appeared: [], vanished: [] };
  for (const k of Object.keys(b)) { if (!(k in a)) out.appeared.push(k); else if (a[k] !== b[k]) out.changed.push(k); }
  for (const k of Object.keys(a)) if (!(k in b)) out.vanished.push(k);
  return out;
}
const noChange = (d) => !d.changed.length && !d.appeared.length && !d.vanished.length;

/** How many files sit under a `backups` folder anywhere in the app data. */
function backupsCount(appdata) {
  let n = 0;
  (function walk(d, inBackups) {
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
    for (const e of ents) {
      if (e.isDirectory()) walk(path.join(d, e.name), inBackups || /^backups?$/i.test(e.name));
      else if (inBackups) n++;
    }
  })(appdata, false);
  return n;
}

/** `text` with every # comment (outside a quoted string) blanked to spaces, lengths and line breaks kept. */
function maskPdxComments(text) {
  const s = String(text || "");
  let out = "", inQ = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "\n") { inQ = false; out += c; continue; }
    if (!inQ && c === "#") { const nl = s.indexOf("\n", i); const end = nl === -1 ? s.length : nl; out += s.slice(i, end).replace(/[^\r]/g, " "); i = end - 1; continue; }
    if (c === '"') inQ = !inQ;
    out += c;
  }
  return out;
}
const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The GUI block whose own name is `name`, from the start of the line that opens it to its closing brace; null when none. */
function guiBlock(text, name) {
  const mask = maskPdxComments(text);
  const re = new RegExp(`\\bname\\s*=\\s*"?${escRe(name)}"?(?=[\\s}])`, "g");
  let m;
  while ((m = re.exec(mask))) {
    let d = 0, i = m.index - 1;
    for (; i >= 0; i--) { const c = mask[i]; if (c === "}") d++; else if (c === "{") { if (d === 0) break; d--; } }
    if (i < 0) continue;
    let e = i, dd = 0;
    for (; e < mask.length; e++) { const c = mask[e]; if (c === "{") dd++; else if (c === "}") { dd--; if (!dd) break; } }
    return text.slice(mask.lastIndexOf("\n", i) + 1, e + 1);
  }
  return null;
}

/** The research screen's tab buttons, in folder_tabs order: { name, folder, sprite, text }. */
function tabButtons(guiText) {
  const tabs = guiBlock(guiText, "folder_tabs");
  if (!tabs) return [];
  const mask = maskPdxComments(tabs);
  const out = [];
  const re = /buttonType\s*=\s*\{/g;
  let m;
  while ((m = re.exec(mask))) {
    const open = mask.indexOf("{", m.index);
    let d = 0, e = open;
    for (; e < mask.length; e++) { if (mask[e] === "{") d++; else if (mask[e] === "}") { d--; if (!d) break; } }
    const body = mask.slice(open, e + 1);
    const nm = /\bname\s*=\s*"?([A-Za-z0-9_]+)"?/.exec(body);
    const sp = /\bquadTextureSprite\s*=\s*"?([A-Za-z0-9_]+)"?/.exec(body);
    if (nm) out.push({ name: nm[1], folder: nm[1].replace(/_tab$/, ""), sprite: sp ? sp[1] : "", text: tabs.slice(m.index, e + 1) });
    re.lastIndex = e;
  }
  return out;
}

/** The technology_folders a root's own common/technology_tags files declare: folder key → its top-level ledger ("" for none). */
function technologyFolders(root) {
  const out = new Map();
  let files = [];
  try { files = fs.readdirSync(path.join(root, "common", "technology_tags")).filter((f) => f.toLowerCase().endsWith(".txt")).sort(); } catch (_) { return out; }
  for (const f of files) {
    const t = maskPdxComments(fs.readFileSync(path.join(root, "common", "technology_tags", f), "utf8"));
    const m = /technology_folders\s*=\s*\{/.exec(t);
    if (!m) continue;
    const open = t.indexOf("{", m.index);
    let d = 0, close = -1;
    for (let j = open; j < t.length; j++) { if (t[j] === "{") d++; else if (t[j] === "}") { d--; if (!d) { close = j; break; } } }
    if (close === -1) continue;
    const body = t.slice(open + 1, close);
    const re = /([A-Za-z0-9_]+)\s*=\s*\{/g;
    let k;
    while ((k = re.exec(body))) {
      const o2 = body.indexOf("{", k.index);
      let dd = 0, c2 = -1;
      for (let j = o2; j < body.length; j++) { if (body[j] === "{") dd++; else if (body[j] === "}") { dd--; if (!dd) { c2 = j; break; } } }
      if (c2 === -1) break;
      // the ledger at the entry's own depth, not one inside `available = { … }`
      const inner = body.slice(o2 + 1, c2);
      let ledger = "", depth = 0;
      const lr = /[{}]|\bledger\s*=\s*"?([A-Za-z_]+)"?/g;
      let x;
      while ((x = lr.exec(inner))) { if (x[0] === "{") depth++; else if (x[0] === "}") depth--; else if (depth === 0 && !ledger) ledger = x[1].toLowerCase(); }
      if (!out.has(k[1])) out.set(k[1], ledger);
      re.lastIndex = c2 + 1;
    }
  }
  return out;
}

/** Every .gfx under root/interface that defines a sprite named `sprite` (relative paths). */
function filesDefiningSprite(root, sprite) {
  const hits = [];
  const re = new RegExp(`\\bname\\s*=\\s*"?${escRe(sprite)}"?(?=[\\s}])`, "i");
  (function walk(d) {
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
    for (const e of ents) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.gfx$/i.test(e.name) && re.test(maskPdxComments(fs.readFileSync(p, "latin1")))) hits.push(path.relative(root, p).split(path.sep).join("/"));
    }
  })(path.join(root, "interface"));
  return hits;
}

/** Every .yml under root/localisation that defines `key` (relative paths). */
function locFilesDefining(root, key) {
  const hits = [];
  const re = new RegExp(`^[ \\t\\uFEFF]*${escRe(key)}:\\d*[ \\t]*"`, "m");
  (function walk(d) {
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
    for (const e of ents) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.yml$/i.test(e.name) && re.test(fs.readFileSync(p, "utf8"))) hits.push(path.relative(root, p).split(path.sep).join("/"));
    }
  })(path.join(root, "localisation"));
  return hits;
}

/** Lines that differ between two texts of the same line count (null when the counts differ): [{ line, a, b }]. */
function differingLines(a, b) {
  const A = String(a).split(/\r?\n/), B = String(b).split(/\r?\n/);
  if (A.length !== B.length) return null;
  const out = [];
  for (let i = 0; i < A.length; i++) if (A[i] !== B[i]) out.push({ line: i + 1, a: A[i], b: B[i] });
  return out;
}

/** rec(label, ok, detail) and finish(): the detail is printed again at the end, where a runner shows a failing file's tail. */
function checks(title) {
  let n = 0;
  const fails = [];
  const show = (d) => (d === undefined ? "" : (typeof d === "string" ? d : JSON.stringify(d)).slice(0, 700));
  return {
    rec(label, ok, detail) {
      n++;
      console.log((ok ? "  ok   " : "  FAIL ") + label + (ok ? "" : `   ${show(detail)}`));
      if (!ok) fails.push(`${label}   ${show(detail)}`);
      return !!ok;
    },
    finish() {
      console.log(`\n=== ${title}: ${n} checks, ${fails.length} failed ===`);
      if (fails.length) { for (const f of fails) console.log(`   FAILED: ${f}`); process.exitCode = 1; }
    },
  };
}

module.exports = {
  GAME, WORKSHOP, MD_DIR, OWB_DIR, sandbox, makeMod, modName, workshopMod, startServer, png, snapDir, diffSnap, noChange, backupsCount,
  maskPdxComments, guiBlock, tabButtons, technologyFolders, filesDefiningSprite, locFilesDefining, differingLines, checks,
};
