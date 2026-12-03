// #flag-upload-no-backup — A FLAG UPLOAD REPLACED A COUNTRY'S OWN FLAGS, AND NOTHING KEPT THE ONES IT HAD.
//
// Two routes write a whole HOI4 flag set — gfx/flags/<stem>.tga, medium/ and small/, each with the four ideology variants — and both
// wrote every file with fs.promises.writeFile, over whatever the mod already had of that name:
//
//   /api/flags/upload-country-flag   Country Setup's "Set as flag" (a PNG/JPG upload), through writeHoi4FlagSetForStem
//   /api/flags/import-custom-image   the focus tree's custom flag for a cosmetic tag (a .tga on disk), with its own copy of the loop
//
// Measured at 8cb806bb with the requests the pages send: an upload for ZZA over the mod's own ZZA.tga, ZZA_fascism.tga and
// ZZA_communism.tga at all three sizes answered "wrote 15 files" — all 9 replaced, 0 held by any backup — and an import of stem MYSTEM
// over 6 of the mod's own files replaced 6 and backed up none. What a set replaces is often the modder's own work: each of the base
// game's 69 tags that ship a base flag beside ideology flags has an ideology flag that differs from it, and so do 216 of Rise of
// Nations' 223. An upload replaced them all with one picture.
//
// Now both write through safeModWrite (which takes a Buffer as it is): every flag replaced is in Nova's backups first, byte for byte,
// and a file that already holds the bytes being written is left alone, so setting the same picture again takes no backup at all.
// And a set that cannot write one of its files (read-only, or held by another program) says how many of its files it had already
// written, instead of passing on safeModWrite's "Nothing was changed.", which is said of that one file and is not true of the set.
// One kind of flag is replaced with no copy in the backup pool: Nova's own placeholder, one flat colour in Nova's own encoding, which
// Create country writes (15 files) for the flag upload to replace. A copy of each would push 15 of the modder's real backups out of
// the 200-file pool for every new country given a flag. A flat flag in any other encoding is the modder's, and is backed up.
// And a set copies each picture it replaces into the pool once (#a-flag-set-pools-a-picture-once). A set writes one picture to five
// files at each size, so every try at a flag after the first put 15 copies of 3 pictures into the pool, and by a new country's
// fifteenth try the pool held nothing but flag copies. A flag with the same bytes as one the set has copied is held by that copy,
// under the first file's name; and a copy the pool could not take (a name past 255 characters) does not count, so the next file with
// those bytes is copied. So a try at another picture still takes 3 places in the pool, one copy of each picture it replaces, and
// once the pool is full each try pushes 3 older backups out of it (measured with the page's request: 154 of 199 earlier backups
// left after 16 tries).
//
// The requests are the pages': the upload's FormData fields are read off public/country-setup.js, the import's JSON keys off
// public/app.js (which never sends mirrorTag), and a field the page sends that this test does not fails it. sharp is REQUIRED: both
// routes need it, and a test that skipped without it would read as a pass. The store asked is this test's own (its own app data).
// Binds port 0 (the OS picks it), so it claims none. Run: node test-a-flag-upload-keeps-the-flags-it-replaces.js
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { maskJsComments, maskJsLiterals } = require("./testlib-strip-comments.js");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-flagkeep-"));
// This test's own app data (so the backup store below is its alone), home, game user folder and Documents; its own mods folder,
// an empty Workshop, and a small game of its own: hoi4.exe (what makes a folder the game), the base game's four ideologies (which
// name the placeholder flags a new country is given) and the state a new country takes.
const APP = path.join(ROOT, "appdata");
const GAME = path.join(ROOT, "game");
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(ROOT, "home"),
  HOI4_USER_DIR: path.join(ROOT, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(ROOT, "Documents"),
  HOI4_MODS_ROOT: path.join(ROOT, "mods"), HOI4_WORKSHOP_ROOT: path.join(ROOT, "workshop"), HOI4_ROOT: GAME,
  NOVA_TEST_GAME_DETECTION: "off",
});
for (const d of ["appdata", "home", "hoi4-user", "Documents", "mods", "workshop", "game", "src"]) fs.mkdirSync(path.join(ROOT, d), { recursive: true });
const put = (file, bytes) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, bytes); return file; };
put(path.join(GAME, "hoi4.exe"), "not really an exe");
put(path.join(GAME, "common", "ideologies", "00_ideologies.txt"),
  "ideologies = {\n" + ["democratic", "communism", "fascism", "neutrality"].map((i) => `\t${i} = {\n\t\ttypes = {\n\t\t}\n\t}\n`).join("") + "}\n");
put(path.join(GAME, "history", "states", "1-A.txt"), "state = {\n\tid = 1\n\tname = \"STATE_1\"\n\tmanpower = 1000\n\tstate_category = rural\n\tprovinces = { 4 }\n\thistory = {\n\t\towner = AAA\n\t}\n}\n");
put(path.join(GAME, "common", "country_tags", "00_countries.txt"), "AAA = \"countries/AAA.txt\"\n");
put(path.join(GAME, "common", "countries", "AAA.txt"), "graphical_culture = western_european_gfx\ncolor = { 1 2 3 }\n");

const server = require("./server.js");
const safeWrite = require("./safe-write.js");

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
const MIN_CHECKS = 63;
let finished = false;
process.on("exit", () => {
  if (finished && checks >= MIN_CHECKS) return;
  console.log(`   FAILED: only ${checks} of at least ${MIN_CHECKS} checks ran${finished ? "" : ", and the run did not reach its end"}`);
  process.exitCode = 1;
});

let sharp = null;
try { sharp = require("sharp"); } catch (_) { sharp = null; }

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
const backupsFor = (reason) => backupNames().filter((n) => n.includes(`__${reason}__`)).length;

// The sizes and names the game asks for (server.js HOI4_FLAG_SIZE_PRESETS, HOI4_FLAG_IDEOLOGY_SUFFIXES).
const SIZES = [["", 82, 52], ["medium", 41, 26], ["small", 10, 7]];
const IDEOLOGIES = ["communism", "democratic", "fascism", "neutrality"];
// A real flag: uncompressed true colour (type 2), every pixel its own colour from the seed, so no two fixture files share bytes.
// Written the ways shipping mods write them: 32 bpp from the top-left corner (Nova's own encoding, and The Road to 56's), 32 bpp from
// the bottom-left (the base game's), and 24 bpp.
function tga(w, h, seed, { bpp = 32, topLeft = true } = {}) {
  const head = Buffer.alloc(18, 0);
  head[2] = 2; head.writeUInt16LE(w, 12); head.writeUInt16LE(h, 14); head[16] = bpp; head[17] = (topLeft ? 0x20 : 0) | (bpp === 32 ? 8 : 0);
  const n = bpp / 8, px = Buffer.alloc(w * h * n);
  for (let i = 0; i < w * h; i++) {
    px[i * n] = (i * 7 + seed * 31) & 255; px[i * n + 1] = (i * 13 + seed * 17) & 255; px[i * n + 2] = (seed * 53 + (i >> 3)) & 255;
    if (n === 4) px[i * n + 3] = 255;
  }
  return Buffer.concat([head, px]);
}
const flagFile = (mod, sub, name) => path.join(mod, "gfx", "flags", ...(sub ? [sub] : []), name);
// Is this a flag as the uploader writes one: type 2, 32 bpp, top-left, the size the slot asks for, and nothing else in the file?
const isWrittenFlag = (buf, w, h) => buf.length === 18 + w * h * 4 && buf[2] === 2 && buf[16] === 32 && buf[17] === 0x28 && buf.readUInt16LE(12) === w && buf.readUInt16LE(14) === h;

// ── the requests, as the pages send them ─────────────────────────────────────────────────────────────────────────────────────
// Read in the comment-masked text, parentheses counted in the literal-masked one (same length), so a bracket inside a string or a
// comment is not the code's. The fetch() call's own parentheses bound the search, so the comment block app.js keeps between the
// call's keys cannot push the body out of reach.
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
const UPLOAD = "/api/flags/upload-country-flag", IMPORT = "/api/flags/import-custom-image";
const UPLOAD_SITES = formDataFields(pageOf("country-setup.js"), UPLOAD);
const IMPORT_SITES = jsonBodyKeys(pageOf("app.js"), IMPORT);
console.log("\n[the requests are the pages']");
rec(`PRECONDITION: public/country-setup.js posts a FormData to ${UPLOAD} from one place, and its fields can be read (${JSON.stringify(UPLOAD_SITES)})`,
  UPLOAD_SITES.length === 1 && Array.isArray(UPLOAD_SITES[0]) && UPLOAD_SITES[0].includes("image") && UPLOAD_SITES[0].includes("tag"), UPLOAD_SITES);
rec(`PRECONDITION: public/app.js posts JSON to ${IMPORT} from one place, and its keys can be read (${JSON.stringify(IMPORT_SITES)})`,
  IMPORT_SITES.length === 1 && Array.isArray(IMPORT_SITES[0]) && IMPORT_SITES[0].includes("stem") && IMPORT_SITES[0].includes("sourcePath"), IMPORT_SITES);
rec("PRECONDITION: no page sends mirrorTag, so this test does not either", !fs.readdirSync(path.join(__dirname, "public")).filter((f) => /\.(js|html)$/.test(f))
  .some((f) => fs.readFileSync(path.join(__dirname, "public", f), "utf8").includes("mirrorTag")));
// …and Country Setup's Create country, which gives the new country the placeholder flags its flag upload then replaces
const CREATE = "/api/countries/create";
const CREATE_SITES = jsonBodyKeys(pageOf("country-setup.js"), CREATE);
rec(`PRECONDITION: public/country-setup.js posts JSON to ${CREATE} from one place, and its keys can be read (${JSON.stringify(CREATE_SITES)})`,
  CREATE_SITES.length === 1 && Array.isArray(CREATE_SITES[0]) && CREATE_SITES[0].includes("tag") && CREATE_SITES[0].includes("capitalStateId"), CREATE_SITES);
const sameKeys = (want, have) => JSON.stringify([...want].sort()) === JSON.stringify([...have].sort());

// ── the fixture: a mod with flags of its own ──────────────────────────────────────────────────────────────────────────────────
const MOD = mkMod("flagmod");
const OWN = {};   // rel path under gfx/flags -> the bytes the mod had
let seed = 1;
for (const [sub, w, h] of SIZES) {
  for (const [name, enc] of [["ZZA.tga", { bpp: 32, topLeft: true }], ["ZZA_fascism.tga", { bpp: 32, topLeft: false }], ["ZZA_communism.tga", { bpp: 24, topLeft: true }],
    ["MYSTEM.tga", { bpp: 32, topLeft: false }], ["MYSTEM_democratic.tga", { bpp: 32, topLeft: true }]]) {
    const bytes = tga(w, h, seed++, enc);
    OWN[(sub ? sub + "/" : "") + name] = bytes;
    put(flagFile(MOD, sub, name), bytes);
  }
}
const ownOf = (stem) => Object.keys(OWN).filter((k) => path.posix.basename(k).startsWith(stem + ".") || path.posix.basename(k).startsWith(stem + "_"));
// the focus tree's import takes a .tga on disk: 4x2, true colour, 24 bpp, top-left
const SRC_TGA = put(path.join(ROOT, "src", "cosmetic.tga"), tga(4, 2, 99, { bpp: 24, topLeft: true }));
const SRC_TGA2 = put(path.join(ROOT, "src", "cosmetic2.tga"), tga(4, 2, 98, { bpp: 24, topLeft: true }));   // another picture
const PROBE = put(path.join(ROOT, "src", "probe.bin"), Buffer.from("a file of this test's own, backed up directly"));

console.log("\n[preconditions]");
rec("PRECONDITION: sharp is installed — both routes need it, and without it this test must fail, not skip", !!sharp);
rec("PRECONDITION: the backup store is this test's own", !!BACKUP_DIR && inside(BACKUP_DIR, ROOT), { BACKUP_DIR, ROOT });
rec("PRECONDITION: every fixture flag has bytes of its own, and no backup holds any of them yet",
  new Set(Object.values(OWN).map((b) => b.toString("base64"))).size === Object.keys(OWN).length && Object.values(OWN).every((b) => backupsHolding(b).length === 0), Object.keys(OWN).length);

const srv = server.createApp().listen(0, "127.0.0.1", async () => {
  const BASE = `http://127.0.0.1:${srv.address().port}`;
  const answer = async (r) => { const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch (_) { json = { unparsed: text.slice(0, 300) }; } return { status: r.status, body: json }; };
  // country-setup.js: fd.append("image", f); fd.append("tag", selectedTag); fd.append("modPath", modPath)
  const upload = async (tag, png, mod = MOD) => {
    const fields = { image: [new Blob([png], { type: "image/png" }), "flag.png"], tag: [tag], modPath: [mod] };
    rec(`the ${UPLOAD} request carries exactly the page's fields (${(UPLOAD_SITES[0] || []).join(", ")})`, sameKeys(UPLOAD_SITES[0] || [], Object.keys(fields)), { page: UPLOAD_SITES[0], test: Object.keys(fields) });
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.append(k, ...v);
    return answer(await fetch(BASE + UPLOAD, { method: "POST", body: fd }));
  };
  // app.js: JSON.stringify({ stem, sourcePath: importPath, modRoot: getActiveModPath() })
  const importFlag = async (stem, src = SRC_TGA) => {
    const body = { stem, sourcePath: src, modRoot: MOD };
    rec(`the ${IMPORT} request carries exactly the page's keys (${(IMPORT_SITES[0] || []).join(", ")})`, sameKeys(IMPORT_SITES[0] || [], Object.keys(body)), { page: IMPORT_SITES[0], test: Object.keys(body) });
    return answer(await fetch(BASE + IMPORT, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
  };
  // country-setup.js: { modPath: mod, tag, name, color, graphicalCulture, capitalStateId }
  const createCountry = async (tag, name) => {
    const body = { modPath: MOD, tag, name, color: "120 40 60", graphicalCulture: "western_european_gfx", capitalStateId: 1 };
    rec(`the ${CREATE} request carries exactly the page's keys (${(CREATE_SITES[0] || []).join(", ")})`, sameKeys(CREATE_SITES[0] || [], Object.keys(body)), { page: CREATE_SITES[0], test: Object.keys(body) });
    return answer(await fetch(BASE + CREATE, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
  };
  // One flat colour, every pixel the same: what a placeholder is, in any encoding.
  const isFlat = (buf) => { if (buf.length < 22 || buf[2] !== 2) return false; const n = buf[16] / 8, p0 = 18 + buf[0]; for (let o = p0 + n; o + n <= buf.length; o += n) for (let k = 0; k < n; k++) if (buf[o + k] !== buf[p0 + k]) return false; return true; };
  // A picture of its own for each seed, not one flat colour: 16x12, every pixel different.
  const pngOf = (s) => { const w = 16, h = 12, raw = Buffer.alloc(w * h * 4); for (let i = 0; i < w * h; i++) { raw[i * 4] = (i * 5 + s * 40) & 255; raw[i * 4 + 1] = (i * 11 + s * 7) & 255; raw[i * 4 + 2] = (s * 90 + i) & 255; raw[i * 4 + 3] = 255; } return sharp(raw, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer(); };
  try {
    if (!sharp) throw new Error("sharp is not installed: nothing below can run");

    console.log("\n[control] the store this test reads does show a backup when one is taken");
    {
      const bp = safeWrite.backupAssetBeforeOverwrite(PROBE, "probe");
      const held = backupsHolding(fs.readFileSync(PROBE));
      rec("CONTROL: a backup taken directly is in the store, under the name it answered", !!bp && held.length === 1 && path.join(BACKUP_DIR, held[0]) === bp, { bp, held });
    }

    console.log("\n[1] Country Setup's flag upload, over the country's own flags");
    const PNG1 = await pngOf(1), PNG2 = await pngOf(2);
    {
      const before = backupsFor("flag-upload");
      const r = await upload("ZZA", PNG1);
      rec("the upload succeeded and wrote the whole set (3 sizes x the base flag and 4 ideologies)", r.status === 200 && r.body.ok === true && Array.isArray(r.body.written) && r.body.written.length === 15, r);
      const mine = ownOf("ZZA");
      const replaced = mine.filter((k) => { const [sub, ...rest] = k.includes("/") ? k.split("/") : ["", k]; const size = SIZES.find((s) => s[0] === sub); return isWrittenFlag(fs.readFileSync(flagFile(MOD, sub, rest.join("/"))), size[1], size[2]); });
      rec(`every one of the mod's ${mine.length} ZZA flags is now a flag as the uploader writes it, at its slot's size`, mine.length === 9 && replaced.length === 9, { mine: mine.length, replaced: replaced.length });
      const held = mine.filter((k) => backupsHolding(OWN[k]).length === 1);
      rec("⭐ …and the store holds each of the 9 it replaced, byte for byte, once", held.length === 9, { held: held.length, missing: mine.filter((k) => !held.includes(k)) });
      rec("…taken by the upload, under its reason (flag-upload): one per flag replaced, none for the 6 it created", backupsFor("flag-upload") === before + 9, { before, after: backupsFor("flag-upload") });
    }

    console.log("\n[3] the same picture again: every file already holds it");
    {
      const before = backupNames().length;
      const r = await upload("ZZA", PNG1);
      rec("the upload succeeded", r.status === 200 && r.body.ok === true && r.body.written.length === 15, r);
      rec("⭐ …and took no backup: a flag that already holds the bytes being written is left alone", backupNames().length === before, { before, after: backupNames().length });
    }

    console.log("\n[5] a different picture over the set Nova wrote: what it replaces is still kept, one copy of each picture");
    {
      const was = {};
      for (const [sub] of SIZES) for (const n of ["ZZA", ...IDEOLOGIES.map((i) => `ZZA_${i}`)]) was[`${sub}/${n}`] = fs.readFileSync(flagFile(MOD, sub, n + ".tga"));
      rec("PRECONDITION: the set Nova wrote is one picture at each size, in all five of its files there",
        SIZES.every(([sub]) => Object.keys(was).filter((k) => k.startsWith(sub + "/")).every((k) => was[k].equals(was[`${sub}/ZZA`]))) && new Set(Object.values(was).map((b) => b.toString("base64"))).size === 3);
      const had = new Set(backupNames());
      const before = backupsFor("flag-upload");
      const r = await upload("ZZA", PNG2);
      rec("the upload succeeded", r.status === 200 && r.body.ok === true && r.body.written.length === 15, r);
      const taken = backupNames().filter((n) => !had.has(n));
      rec("each of the 15 files it replaced is held, byte for byte, by a backup this upload took",
        Object.values(was).every((b) => taken.some((n) => fs.readFileSync(path.join(BACKUP_DIR, n)).equals(b))), taken);
      rec("⭐ …and it took one copy of each of the 3 pictures, not one per file: a try at another flag takes 3 places in the backup pool, not 15",
        taken.length === 3 && backupsFor("flag-upload") === before + 3, { before, after: backupsFor("flag-upload"), taken });
      rec("…each under the name of the set's first file that had it: the bare flag, at each size",
        SIZES.every(([sub]) => taken.some((n) => n.endsWith(`__${sub || "flags"}__ZZA.tga`))), taken);
    }

    console.log("\n[2] the focus tree's custom flag import, over the mod's own flags of that stem");
    {
      const before = backupsFor("flag-import");
      const r = await importFlag("MYSTEM");
      rec("the import succeeded and wrote the whole set", r.status === 200 && r.body.ok === true && Array.isArray(r.body.written) && r.body.written.length === 15, r);
      const mine = ownOf("MYSTEM");
      const held = mine.filter((k) => backupsHolding(OWN[k]).length === 1);
      rec("⭐ the store holds each of the 6 it replaced, byte for byte, once", mine.length === 6 && held.length === 6, { mine: mine.length, held: held.length, missing: mine.filter((k) => !held.includes(k)) });
      rec("…taken by the import, under its reason (flag-import): one per flag replaced", backupsFor("flag-import") === before + 6, { before, after: backupsFor("flag-import") });
      const again = await importFlag("MYSTEM");
      rec("…and importing the same picture again takes no backup", again.status === 200 && again.body.ok === true && backupsFor("flag-import") === before + 6, { again: again.body.error, after: backupsFor("flag-import") });
      // the importer keeps its own copy of the loop, so it is asked on its own: another picture over the set it wrote
      const was = SIZES.map(([sub]) => fs.readFileSync(flagFile(MOD, sub, "MYSTEM.tga")));
      const other = await importFlag("MYSTEM", SRC_TGA2);
      rec("⭐ …and another picture over the set it wrote takes one copy of each of the 3 pictures it replaces, not one per file",
        other.status === 200 && other.body.ok === true && backupsFor("flag-import") === before + 6 + 3 && was.every((b) => backupsHolding(b).length === 1),
        { other: other.body.error, after: backupsFor("flag-import"), held: was.map((b) => backupsHolding(b).length) });
    }

    console.log("\n[4] CONTROL: a country with no flags yet");
    {
      const before = backupNames().length;
      const r = await upload("ZZN", PNG1);
      rec("the upload succeeded and wrote 15 files", r.status === 200 && r.body.ok === true && r.body.written.length === 15, r);
      rec("…every one of them there, as the uploader writes a flag", SIZES.every(([sub, w, h]) => ["ZZN", ...IDEOLOGIES.map((i) => `ZZN_${i}`)].every((n) => isWrittenFlag(fs.readFileSync(flagFile(MOD, sub, n + ".tga")), w, h))));
      rec("…and there was nothing to replace, so no backup was taken", backupNames().length === before, { before, after: backupNames().length });
    }

    console.log("\n[6] a set that stops partway says how far it got");
    {
      // ZZB has flags of its own at main size, and the fourth file the set writes there — ZZB_fascism.tga, after ZZB.tga, _communism
      // and _democratic — is read-only. CONTROL: ZZC's first file is read-only, so its set stops before it has written anything.
      const B = {};
      for (const [n, s] of [["ZZB.tga", 201], ["ZZB_communism.tga", 202], ["ZZB_democratic.tga", 203], ["ZZB_fascism.tga", 204]]) B[n] = put(flagFile(MOD, "", n), tga(82, 52, s));
      const C = put(flagFile(MOD, "", "ZZC.tga"), tga(82, 52, 205));
      const OLD = {};
      for (const n of Object.keys(B)) OLD[n] = fs.readFileSync(B[n]);
      const OLD_C = fs.readFileSync(C);
      const before = ["ZZB.tga", "ZZB_communism.tga", "ZZB_democratic.tga"];
      fs.chmodSync(B["ZZB_fascism.tga"], 0o444);
      fs.chmodSync(C, 0o444);
      try {
        const r = await upload("ZZB", PNG1);
        const err = String((r.body && r.body.error) || "");
        rec("an upload that cannot write one file of the set is refused, naming that file", r.status === 400 && /ZZB_fascism\.tga/.test(err) && /read-only or in use/.test(err), r);
        rec("⭐ …and says how far it got: the 3 files before it already hold the new picture", /The 3 flag files before it in this set already hold the new picture/.test(err), err);
        rec("⭐ …and does not say that nothing was changed, which is not true of the set", !/Nothing was (?:changed|written)/.test(err), err);
        rec("…which is what the disk says: those 3 hold the new flag, and the read-only one is as it was",
          before.every((n) => isWrittenFlag(fs.readFileSync(B[n]), 82, 52) && !fs.readFileSync(B[n]).equals(OLD[n])) && fs.readFileSync(B["ZZB_fascism.tga"]).equals(OLD["ZZB_fascism.tga"]));
        rec("…and the store holds each of the 3 it replaced", before.every((n) => backupsHolding(OLD[n]).length === 1), before.map((n) => backupsHolding(OLD[n]).length));
        const c = await upload("ZZC", PNG1);
        const cerr = String((c.body && c.body.error) || "");
        rec("CONTROL: refused at the set's first file, the refusal is safeModWrite's own and says nothing was changed, which is true",
          c.status === 400 && /ZZC\.tga/.test(cerr) && /Nothing was changed/.test(cerr) && !/before it in this set/.test(cerr), c);
        rec("CONTROL: …and nothing of that set was written", fs.readFileSync(C).equals(OLD_C) && !SIZES.some(([sub]) => fs.existsSync(flagFile(MOD, sub, "ZZC_communism.tga"))));
      } finally {
        for (const f of [B["ZZB_fascism.tga"], C]) { try { fs.chmodSync(f, 0o666); } catch (_) { /* the cleanup below says if it cannot */ } }
      }
    }

    console.log("\n[7] a new country's first flag replaces Nova's own placeholders, and puts none of them into the backup pool");
    {
      // Country Setup's Create country gives the country a placeholder flag of one flat colour, named for each ideology the game has
      // (four here) and bare, at the three sizes: the 15 files the flag upload exists to replace.
      const made = await createCountry("ZZP", "Placeholdia");
      rec("the country is made, with its placeholder flags", made.status === 200 && made.body.ok === true && made.body.flagFiles === 15, made);
      const names = SIZES.flatMap(([sub, w, h]) => ["ZZP", ...IDEOLOGIES.map((i) => `ZZP_${i}`)].map((n) => [flagFile(MOD, sub, n + ".tga"), w, h]));
      rec("…all 15 one flat colour, written as Nova writes a flag", names.every(([f, w, h]) => isWrittenFlag(fs.readFileSync(f), w, h) && isFlat(fs.readFileSync(f))));
      const before = backupsFor("flag-upload");
      const r = await upload("ZZP", PNG1);
      rec("the upload succeeded and wrote the whole set", r.status === 200 && r.body.ok === true && r.body.written.length === 15, r);
      rec("…every placeholder replaced by the picture", names.every(([f, w, h]) => isWrittenFlag(fs.readFileSync(f), w, h) && !isFlat(fs.readFileSync(f))));
      rec("⭐ …and not one of the 15 placeholders was copied into the backup pool", backupsFor("flag-upload") === before, { before, after: backupsFor("flag-upload") });

      // CONTROL: a flag of one flat colour that Nova did not write — in the base game's encoding, from the bottom-left corner, the way
      // it ships a plain red Oman — is the modder's, and is backed up like any other.
      const flatRed = (w, h, bpp, topLeft) => { const b = tga(w, h, 0, { bpp, topLeft }); for (let o = 18; o < b.length; o += bpp / 8) { b[o] = 0; b[o + 1] = 0; b[o + 2] = 255; if (bpp === 32) b[o + 3] = 255; } return b; };
      const OMA = { main: put(flagFile(MOD, "", "ZZO_neutrality.tga"), flatRed(82, 52, 32, false)), small: put(flagFile(MOD, "small", "ZZO.tga"), flatRed(10, 7, 24, true)) };
      const OLD_OMA = { main: fs.readFileSync(OMA.main), small: fs.readFileSync(OMA.small) };
      rec("CONTROL (fixture): both are one flat colour", isFlat(OLD_OMA.main) && isFlat(OLD_OMA.small));
      const before2 = backupsFor("flag-upload");
      const o = await upload("ZZO", PNG1);
      rec("CONTROL: the upload over them succeeded", o.status === 200 && o.body.ok === true, o);
      rec("⭐ CONTROL: …and each flat flag Nova did not write is in the store, byte for byte", backupsHolding(OLD_OMA.main).length === 1 && backupsHolding(OLD_OMA.small).length === 1 && backupsFor("flag-upload") === before2 + 2,
        { main: backupsHolding(OLD_OMA.main).length, small: backupsHolding(OLD_OMA.small).length, before2, after: backupsFor("flag-upload") });
    }

    console.log("\n[8] the mod's own flags, two of them one picture: every picture is kept, the shared one once");
    {
      // ZZE at main size: its bare flag and its neutrality flag are the same picture, and its fascism flag is a picture of its own.
      const SAME = tga(82, 52, 301), FASC = tga(82, 52, 302);
      put(flagFile(MOD, "", "ZZE.tga"), SAME); put(flagFile(MOD, "", "ZZE_neutrality.tga"), SAME); put(flagFile(MOD, "", "ZZE_fascism.tga"), FASC);
      const had = new Set(backupNames());
      const r = await upload("ZZE", PNG1);
      rec("the upload succeeded and wrote the whole set", r.status === 200 && r.body.ok === true && r.body.written.length === 15, r);
      const taken = backupNames().filter((n) => !had.has(n));
      const holding = (b) => taken.filter((n) => fs.readFileSync(path.join(BACKUP_DIR, n)).equals(b));
      rec("every picture it replaced is held, byte for byte: the one two flags shared, and the fascism flag",
        holding(SAME).length >= 1 && holding(FASC).length >= 1, { same: holding(SAME), fascism: holding(FASC) });
      rec("⭐ …in 2 copies for 3 flags: the shared picture once, under the name of the first file that had it, the bare flag",
        taken.length === 2 && holding(SAME).length === 1 && holding(SAME)[0].endsWith("__flags__ZZE.tga") && holding(FASC).length === 1 && holding(FASC)[0].endsWith("__flags__ZZE_fascism.tga"), taken);
    }

    console.log("\n[9] a copy the pool cannot take does not count: the next flag with those bytes is copied");
    {
      // A mod whose folder name makes the pool's name for ZZD_democratic.tga (a temp file's whole path, spelled out) 256 characters,
      // one past what a file name may have, and the name for ZZD_fascism.tga, the next file the set writes, 253. The two flags are one
      // picture, and the country has no other flags. Measured from safe-write.js's own buildBackupPath, so the names are the server's.
      const poolNameLength = (file) => path.basename(safeWrite.buildBackupPath(file, "flag-upload")).length;
      const modNamed = (k) => "long-mod-".padEnd(k, "x");
      const at = (modName, name) => path.join(MODS, modName, "gfx", "flags", name);
      const k = 256 - (poolNameLength(at(modNamed(9), "ZZD_democratic.tga")) - 9);
      const LONG = modNamed(k);
      rec("PRECONDITION: the pool's name for ZZD_democratic.tga is 256 characters long, and for ZZD_fascism.tga 253",
        k >= 9 && k <= 200 && poolNameLength(at(LONG, "ZZD_democratic.tga")) === 256 && poolNameLength(at(LONG, "ZZD_fascism.tga")) === 253,
        { k, democratic: poolNameLength(at(LONG, "ZZD_democratic.tga")), fascism: poolNameLength(at(LONG, "ZZD_fascism.tga")) });
      const LONG_MOD = mkMod(LONG);
      const PIC = tga(82, 52, 401);
      put(flagFile(LONG_MOD, "", "ZZD_democratic.tga"), PIC); put(flagFile(LONG_MOD, "", "ZZD_fascism.tga"), PIC);
      const had = new Set(backupNames());
      const r = await upload("ZZD", PNG1, LONG_MOD);
      rec("the upload succeeded and wrote the whole set", r.status === 200 && r.body.ok === true && r.body.written.length === 15, r);
      const taken = backupNames().filter((n) => !had.has(n));
      rec("PRECONDITION (seen): the pool could not take ZZD_democratic.tga's copy", !taken.some((n) => n.endsWith("__ZZD_democratic.tga")), taken);
      rec("⭐ …and the picture is still held, by ZZD_fascism.tga's copy: the copy that was not taken did not stand in for it",
        taken.length === 1 && taken[0].endsWith("__ZZD_fascism.tga") && fs.readFileSync(path.join(BACKUP_DIR, taken[0])).equals(PIC), taken);
    }

    console.log(`\n=== a flag upload keeps the flags it replaces: ${checks} checks, ${fails.length} failed ===`);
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
