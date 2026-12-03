// #newspaper-style-no-backup — APPLY NEWSPAPER STYLE, AND ITS REMOVE, TOOK THE NEWSPAPER BACKGROUND WITH NO COPY KEPT.
//
// Events > Newspaper Style keeps the mod's newspaper background in gfx/interface/nova_event_news_bg.dds. Three requests touch it:
//
//   POST /api/events/upload-newspaper        writes a picture of the modder's own into it, and backs up what was there first
//   POST /api/events/apply-newspaper-style   copies a style's background over it (fs.copyFileSync), and backed up nothing
//     …with the source "remove"              the picker's "Remove override": deletes it, and backed up nothing
//
// Measured with the requests the page sends (at 8cb806bb, and here with the new lines taken out): Upload newspaper wrote the picture
// as a 528x595 DDS; Apply style "vanilla" then answered 200 and replaced it with the game's bytes, and no backup held the picture. The
// page does not offer the upload yet ("Upload your own… (soon)", and it tells the modder to use a style), so a picture of the modder's
// own in that file is one they put there by hand, and a click of Apply or of Remove override destroyed it. Both now back the file up
// first, as Upload newspaper does.
//
// The requests are the page's: the keys and fields are read off public/events.js's fetch() calls, the style's id off the list the page
// asks for, and a field the page sends that this test does not fails it. The store asked is this test's own (its own app data).
// Binds port 0 (the OS picks it), so it claims none. Run: node test-a-newspaper-style-keeps-the-picture-it-replaces.js
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { maskJsComments, maskJsLiterals } = require("./testlib-strip-comments.js");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-paperkeep-"));
// This test's own app data (so the backup store below is its alone), home, game user folder and Documents; its own mods folder,
// an empty Workshop, and a small game of its own: hoi4.exe (what makes a folder the game) and the newspaper art the style
// "vanilla" copies from.
const APP = path.join(ROOT, "appdata");
const GAME = path.join(ROOT, "game");
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(ROOT, "home"),
  HOI4_USER_DIR: path.join(ROOT, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(ROOT, "Documents"),
  HOI4_MODS_ROOT: path.join(ROOT, "mods"), HOI4_WORKSHOP_ROOT: path.join(ROOT, "workshop"), HOI4_ROOT: GAME,
  NOVA_TEST_GAME_DETECTION: "off",
});
for (const d of ["appdata", "home", "hoi4-user", "Documents", "mods", "workshop", "game"]) fs.mkdirSync(path.join(ROOT, d), { recursive: true });
const put = (file, bytes) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, bytes); return file; };
put(path.join(GAME, "hoi4.exe"), "not really an exe");
// A DDS header, then bytes of its own, so a backup of one file can be told from a backup of another.
const DDS = (tag) => Buffer.concat([Buffer.from("DDS "), Buffer.alloc(124, 0), Buffer.from(tag)]);
const VANILLA = {};
for (const n of ["event_news_bg.dds", "event_option_entry.dds", "event_button_minimize.dds"]) {
  VANILLA[n] = DDS("the base game's " + n);
  put(path.join(GAME, "gfx", "interface", n), VANILLA[n]);
}

const server = require("./server.js");
const safeWrite = require("./safe-write.js");
const { Jimp } = require("jimp");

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
// A run that stops early is not a pass: the checks run in the server's listen callback.
const MIN_CHECKS = 31;
let finished = false;
process.on("exit", () => {
  if (finished && checks >= MIN_CHECKS) return;
  console.log(`   FAILED: only ${checks} of at least ${MIN_CHECKS} checks ran${finished ? "" : ", and the run did not reach its end"}`);
  process.exitCode = 1;
});

const BACKUP_DIR = safeWrite.BACKUP_DIR;
const MODS = process.env.HOI4_MODS_ROOT;
const posix = (p) => p.split(path.sep).join("/");
const inside = (p, dir) => !!p && path.resolve(p).toLowerCase().startsWith(path.resolve(dir).toLowerCase() + path.sep);
function mkMod(name) {
  const dir = path.join(MODS, name);
  put(path.join(dir, "descriptor.mod"), `name="${name}"\nsupported_version="1.*"\n`);
  put(path.join(MODS, `${name}.mod`), `name="${name}"\npath="${posix(dir)}"\nsupported_version="1.*"\n`);
  return dir;
}
const backupNames = () => { try { return fs.readdirSync(BACKUP_DIR); } catch (_) { return []; } };
// Every file of the backup store that holds exactly these bytes.
const backupsHolding = (bytes) => backupNames().filter((n) => { try { return fs.readFileSync(path.join(BACKUP_DIR, n)).equals(bytes); } catch (_) { return false; } });
// The background's own backups: Upload newspaper's reason, which the new lines use too (the .gfx's is "newspaper-gfx").
const bgBackups = () => backupNames().filter((n) => n.includes("__newspaper__")).length;
// Is this the newspaper background as Upload newspaper writes one: a DDS of the 528x595 the newspaper needs, 32 bits a pixel?
const isPaper = (buf) => buf.length === 128 + 528 * 595 * 4 && buf.toString("latin1", 0, 4) === "DDS " && buf.readUInt32LE(12) === 595 && buf.readUInt32LE(16) === 528;

// ── the requests, as the page sends them ─────────────────────────────────────────────────────────────────────────────────────
// Read in the comment-masked text, parentheses counted in the literal-masked one (same length), so a bracket inside a string or a
// comment is not the code's. The fetch() call's own parentheses bound the search.
const pageOf = (rel) => { const raw = fs.readFileSync(path.join(__dirname, "public", rel), "utf8"); return { m: maskJsComments(raw), code: maskJsLiterals(raw) }; };
const closeOf = (code, open) => { let d = 0; for (let i = open; i < code.length; i++) { if (code[i] === "(") d++; else if (code[i] === ")") { d--; if (!d) return i; } } return -1; };
function fetchCalls(P, route) {
  const out = [];
  const needle = `fetch("${route}"`;
  for (let at = P.m.indexOf(needle); at !== -1; at = P.m.indexOf(needle, at + 1)) {
    const open = at + "fetch".length, close = closeOf(P.code, open);
    out.push({ at, call: close === -1 ? "" : P.m.slice(at, close + 1) });
  }
  return out;
}
// The keys of the object a fetch() posts as JSON.stringify({ … }).
function jsonBodyKeys(P, route) {
  return fetchCalls(P, route).map(({ at, call }) => {
    const rel = call.indexOf("body: JSON.stringify(");
    if (rel === -1) return null;
    const b = at + rel;
    let i = P.code.indexOf("{", b), depth = 0, token = "";
    const keys = [];
    for (; i < P.code.length; i++) {
      const c = P.code[i];
      if (c === "{" || c === "(" || c === "[") { depth++; if (depth === 1) token = ""; continue; }
      if (c === "}" || c === ")" || c === "]") { depth--; if (depth === 0) break; continue; }
      if (depth !== 1) continue;
      if (c === ":" || c === ",") { const k = token.trim(); if (/^[A-Za-z_$][\w$]*$/.test(k)) keys.push(k); token = c === "," ? "" : "\u0000"; continue; }
      if (token !== "\u0000") token += c;
    }
    const tail = token.trim();
    if (/^[A-Za-z_$][\w$]*$/.test(tail)) keys.push(tail);   // a shorthand last key
    return [...new Set(keys)].sort();
  });
}
// The fields of the FormData a fetch() posts as `body: <name>`: every <name>.append("field", …) after `new FormData()` and before the call.
function formDataFields(P, route) {
  return fetchCalls(P, route).map(({ at, call }) => {
    const v = /\bbody:\s*([A-Za-z_$][\w$]*)\s*[,}]/.exec(call);
    if (!v) return null;
    const made = P.m.lastIndexOf(`${v[1]} = new FormData()`, at);
    if (made === -1) return null;
    const between = P.m.slice(made, at);
    return [...new Set([...between.matchAll(new RegExp(`\\b${v[1]}\\.append\\(\\s*"([^"]+)"`, "g"))].map((m) => m[1]))].sort();
  });
}
const APPLY = "/api/events/apply-newspaper-style", UPLOAD = "/api/events/upload-newspaper";
const EVENTS = pageOf("events.js");
const APPLY_SITES = jsonBodyKeys(EVENTS, APPLY);
const UPLOAD_SITES = formDataFields(EVENTS, UPLOAD);
console.log("\n[the requests are the page's]");
rec(`PRECONDITION: public/events.js posts JSON to ${APPLY} from one place, and its keys can be read (${JSON.stringify(APPLY_SITES)})`,
  APPLY_SITES.length === 1 && Array.isArray(APPLY_SITES[0]) && APPLY_SITES[0].includes("modPath") && APPLY_SITES[0].includes("source"), APPLY_SITES);
rec(`PRECONDITION: public/events.js posts a FormData to ${UPLOAD} from one place, and its fields can be read (${JSON.stringify(UPLOAD_SITES)})`,
  UPLOAD_SITES.length === 1 && Array.isArray(UPLOAD_SITES[0]) && UPLOAD_SITES[0].includes("image") && UPLOAD_SITES[0].includes("modPath"), UPLOAD_SITES);
rec("PRECONDITION: the picker's Remove override is the same request, with the source \"remove\" (applyNewspaperStyle(\"remove\"))",
  /\bapplyNewspaperStyle\(\s*"remove"\s*\)/.test(EVENTS.m));
const LIST_CALL = "fetch(`/api/events/newspaper-styles?modPath=${encodeURIComponent(getModPath())}`)";
rec("PRECONDITION: the styles the picker offers come from GET /api/events/newspaper-styles?modPath=, which this test asks too", EVENTS.m.includes(LIST_CALL));
const sameKeys = (want, have) => JSON.stringify([...want].sort()) === JSON.stringify([...have].sort());

// ── the fixture ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const MOD = mkMod("papermod");
const BG = path.join(MOD, "gfx", "interface", "nova_event_news_bg.dds");
const PROBE = put(path.join(ROOT, "probe", "probe.bin"), Buffer.from("a file of this test's own, backed up directly"));

console.log("\n[preconditions]");
rec("PRECONDITION: the backup store is this test's own", !!BACKUP_DIR && inside(BACKUP_DIR, ROOT), { BACKUP_DIR, ROOT });
rec("PRECONDITION: the mod has no newspaper background yet, and the store is empty", !fs.existsSync(BG) && backupNames().length === 0, backupNames());

const srv = server.createApp().listen(0, "127.0.0.1", async () => {
  const BASE = `http://127.0.0.1:${srv.address().port}`;
  const answer = async (r) => { const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch (_) { json = { unparsed: text.slice(0, 300) }; } return { status: r.status, body: json }; };
  // events.js applyNewspaperStyle: JSON.stringify({ modPath: getModPath(), source: source })
  const apply = async (source) => {
    const body = { modPath: MOD, source };
    rec(`the ${APPLY} request carries exactly the page's keys (${(APPLY_SITES[0] || []).join(", ")})`, sameKeys(APPLY_SITES[0] || [], Object.keys(body)), { page: APPLY_SITES[0], test: Object.keys(body) });
    return answer(await fetch(BASE + APPLY, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
  };
  // events.js: fd.append("image", fileInput.files[0]); fd.append("modPath", getModPath())
  const upload = async (png) => {
    const fields = { image: [new Blob([png], { type: "image/png" }), "paper.png"], modPath: [MOD] };
    rec(`the ${UPLOAD} request carries exactly the page's fields (${(UPLOAD_SITES[0] || []).join(", ")})`, sameKeys(UPLOAD_SITES[0] || [], Object.keys(fields)), { page: UPLOAD_SITES[0], test: Object.keys(fields) });
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.append(k, ...v);
    return answer(await fetch(BASE + UPLOAD, { method: "POST", body: fd }));
  };
  // A picture of its own for each seed: 24x20, every pixel different.
  const pngOf = (s) => {
    const w = 24, h = 20, data = Buffer.alloc(w * h * 4);
    for (let i = 0; i < w * h; i++) { data[i * 4] = (i * 5 + s * 40) & 255; data[i * 4 + 1] = (i * 11 + s * 7) & 255; data[i * 4 + 2] = (s * 90 + i) & 255; data[i * 4 + 3] = 255; }
    return new Jimp({ width: w, height: h, data }).getBuffer("image/png");
  };
  try {
    console.log("\n[control] the store this test reads does show a backup when one is taken");
    {
      const bp = safeWrite.backupAssetBeforeOverwrite(PROBE, "probe");
      const held = backupsHolding(fs.readFileSync(PROBE));
      rec("CONTROL: a backup taken directly is in the store, under the name it answered", !!bp && held.length === 1 && path.join(BACKUP_DIR, held[0]) === bp, { bp, held });
    }

    // The id the page sends for the base game's newspaper, off the list it shows.
    const list = await answer(await fetch(`${BASE}/api/events/newspaper-styles?modPath=${encodeURIComponent(MOD)}`));
    const VANILLA_ID = ((list.body && list.body.styles) || []).map((s) => s && s.id).find((id) => id === "vanilla") || "";
    rec("PRECONDITION: the list the picker shows offers the base game's newspaper, under the id \"vanilla\"", list.status === 200 && VANILLA_ID === "vanilla", list);

    console.log("\n[1] Upload newspaper puts a picture of the modder's own into the background");
    let U = Buffer.alloc(0);
    {
      const r = await upload(await pngOf(1));
      rec("the upload succeeded", r.status === 200 && r.body.ok === true && r.body.source === "upload", r);
      if (fs.existsSync(BG)) U = fs.readFileSync(BG);
      rec("…and the background is that picture, as the 528x595 DDS the newspaper needs", isPaper(U), { bytes: U.length });
      rec("…which no backup holds yet", backupsHolding(U).length === 0);
    }

    console.log("\n[2] Apply newspaper style \"vanilla\" over that picture");
    {
      const before = bgBackups();
      const r = await apply(VANILLA_ID);
      rec("the style applied", r.status === 200 && r.body.ok === true && r.body.source === "vanilla", r);
      rec("…and the background is now the base game's", fs.readFileSync(BG).equals(VANILLA["event_news_bg.dds"]));
      const held = backupsHolding(U);
      rec("⭐ …and the picture it replaced is in the backup store, byte for byte, once", held.length === 1, { held, backups: backupNames().length });
      rec("…taken by this apply, under the newspaper's reason", bgBackups() === before + 1 && held.length === 1 && held[0].includes("__newspaper__"), { before, after: bgBackups(), held });
    }

    console.log("\n[3] CONTROL: Upload newspaper's own backup, of the base game's background it replaces");
    {
      const r = await upload(await pngOf(2));
      rec("the upload succeeded", r.status === 200 && r.body.ok === true, r);
      rec("CONTROL: the base game's background it replaced is in the store, byte for byte, once", backupsHolding(VANILLA["event_news_bg.dds"]).length === 1, backupsHolding(VANILLA["event_news_bg.dds"]));
    }

    console.log("\n[4] a picture the modder put into the background by hand, then a style applied over it");
    {
      // The page does not offer the upload yet, so this is the way a picture of the modder's own gets into the file today.
      const H = DDS("a newspaper the modder made and put here by hand");
      put(BG, H);
      const r = await apply(VANILLA_ID);
      rec("the style applied", r.status === 200 && r.body.ok === true, r);
      rec("⭐ …and the picture it replaced is in the backup store, byte for byte, once", backupsHolding(H).length === 1, backupsHolding(H));
    }

    console.log("\n[5] Remove override, over a picture the modder put there by hand");
    {
      const H2 = DDS("another newspaper the modder made and put here by hand");
      put(BG, H2);
      const before = bgBackups();
      const r = await apply("remove");
      rec("the override is removed", r.status === 200 && r.body.ok === true && r.body.removed === true, r);
      rec("…and the background is gone from the mod", !fs.existsSync(BG));
      const held = backupsHolding(H2);
      rec("⭐ …and the picture it deleted is in the backup store, byte for byte, once", held.length === 1, { held, backups: backupNames().length });
      rec("…taken by the Remove, under the newspaper's reason", bgBackups() === before + 1 && held.length === 1 && held[0].includes("__newspaper__"), { before, after: bgBackups(), held });
    }

    console.log("\n[6] CONTROL: Remove override with no background left");
    {
      const before = backupNames().length;
      const r = await apply("remove");
      rec("the override is reported removed", r.status === 200 && r.body.ok === true && r.body.removed === true, r);
      rec("CONTROL: …and with nothing there to keep, nothing was put into the store", backupNames().length === before, { before, after: backupNames().length });
    }

    console.log(`\n=== a newspaper style keeps the picture it replaces: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
    finished = true;
  } catch (e) {
    console.error("HARNESS ERROR", e && e.stack ? e.stack.split("\n").slice(0, 8).join("\n") : e);
    process.exitCode = 1;
  } finally {
    try { srv.closeAllConnections(); } catch (_) {}
    srv.close();
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) { /* this test's own scratch folder */ }
  }
});
srv.on("error", (e) => { console.error("listen error:", e.message); process.exitCode = 1; });
