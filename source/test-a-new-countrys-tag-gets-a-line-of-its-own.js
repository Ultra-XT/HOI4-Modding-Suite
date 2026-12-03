// #raw-write-skips-the-lock-retry — A NEW COUNTRY'S TAG WAS GLUED ONTO THE LAST LINE OF THE MOD'S TAGS FILE, AND NOTHING KEPT THE FILE.
//
// POST /api/countries/create (Country Setup's "Create country") registered the tag with
//
//     fs.appendFileSync(tagsFile, `${tag} = "countries/${defFileName}"\n`, "utf8");
//
// into common/country_tags/custom_countries.txt — the one write of the route that did not go through safeModWrite, while the two
// files written after it did. Measured at 8cb806bb with the body public/country-setup.js sends: a file whose last line is the comment
// `# QQZ = "countries/QQZ.txt"` and has no newline came out `# QQZ = "countries/QQZ.txt"CCC = "countries/LandCCC.txt"` — the new tag
// INSIDE the comment, so the game never registers it — while the create answered 200 "created successfully" and the catalog listed
// the country (it also counts a tag with a history file). An all-CRLF file came out with a lone LF in it, and no backup of the file
// was taken in any case. 11 of the 29 country_tags files installed on the owner's machine end without a newline (the base game's
// 00_countries.txt among them), and 16 of the 29 are entirely CRLF.
//
// Now the line is written through safeModWrite (a backup of the file, then a temporary file renamed over it), on a line of its own,
// in the file's own line ending, and the bytes the file already had are kept exactly: it is added to as bytes, as the append did.
//
// The request is the page's: its keys are read off public/country-setup.js's fetch(), and a key the page sends that this test does
// not fails it. The backup store asked is this test's own (its own app data). Binds port 0 (the OS picks it), so it claims none.
// Run: node test-a-new-countrys-tag-gets-a-line-of-its-own.js
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { maskJsComments, maskJsLiterals } = require("./testlib-strip-comments.js");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-tagline-"));
// This test's own app data (so the backup store below is its alone), home, game user folder and Documents; its own mods folder,
// an empty Workshop, and a small game of its own: hoi4.exe (what makes a folder the game) and the state the new countries take.
const APP = path.join(ROOT, "appdata");
const GAME = path.join(ROOT, "game");
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(ROOT, "home"),
  HOI4_USER_DIR: path.join(ROOT, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(ROOT, "Documents"),
  HOI4_MODS_ROOT: path.join(ROOT, "mods"), HOI4_WORKSHOP_ROOT: path.join(ROOT, "workshop"), HOI4_ROOT: GAME,
  NOVA_TEST_GAME_DETECTION: "off",
});
for (const d of ["appdata", "home", "hoi4-user", "Documents", "mods", "workshop"]) fs.mkdirSync(path.join(ROOT, d), { recursive: true });
const put = (file, bytes) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, bytes); return file; };
put(path.join(GAME, "hoi4.exe"), "not really an exe");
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
// A run that stops early is not a pass: the checks below run in the server's listen callback, so a process that exits before it
// has run them all would otherwise end with exit code 0.
const MIN_CHECKS = 34;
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
function mkMod(name, tagsFileBytes) {
  const dir = path.join(MODS, name);
  put(path.join(dir, "descriptor.mod"), `name="${name}"\nsupported_version="1.*"\n`);
  put(path.join(MODS, `${name}.mod`), `name="${name}"\npath="${posix(dir)}"\nsupported_version="1.*"\n`);
  if (tagsFileBytes != null) put(tagsFileOf(dir), tagsFileBytes);
  return dir;
}
const tagsFileOf = (dir) => path.join(dir, "common", "country_tags", "custom_countries.txt");
const backupNames = () => { try { return fs.readdirSync(BACKUP_DIR); } catch (_) { return []; } };
// Every file of the backup store that holds exactly these bytes.
const backupsHolding = (bytes) => backupNames().filter((n) => { try { return fs.readFileSync(path.join(BACKUP_DIR, n)).equals(bytes); } catch (_) { return false; } });
const tagBackups = () => backupNames().filter((n) => n.includes("__country-tags__")).length;
// Counted from bytes: a CRLF, and an LF with no CR before it.
const endings = (buf) => { let crlf = 0, lone = 0; for (let i = 0; i < buf.length; i++) if (buf[i] === 0x0a) { if (i > 0 && buf[i - 1] === 0x0d) crlf++; else lone++; } return { crlf, lone }; };
// What the game reads of a tags file: every `TAG = "path"` outside a # comment.
const registered = (buf) => buf.toString("latin1").split(/\r?\n/).map((l) => l.replace(/#.*$/, "")).map((l) => /^\s*([A-Za-z0-9]{3})\s*=\s*"([^"]*)"\s*$/.exec(l)).filter(Boolean).map((m) => m[1]);

// ── the request, as the page sends it ─────────────────────────────────────────────────────────────────────────────────────
// The keys of the object public/country-setup.js's fetch() of the route posts: found in the comment-masked text, braces counted in
// the literal-masked one (same length), so a `,` or `:` inside a string is not read as the code's. One key set per call site.
const PAGE_RAW = fs.readFileSync(path.join(__dirname, "public", "country-setup.js"), "utf8");
const PAGE = maskJsComments(PAGE_RAW), PAGE_CODE = maskJsLiterals(PAGE_RAW);
function clientBodyKeys(route) {
  const sites = [];
  const needle = `fetch("${route}"`;
  for (let at = PAGE.indexOf(needle); at !== -1; at = PAGE.indexOf(needle, at + 1)) {
    const b = PAGE.indexOf("body: JSON.stringify(", at);
    if (b === -1 || b - at > 600) { sites.push(null); continue; }
    let i = PAGE_CODE.indexOf("{", b), depth = 0, keys = [], token = "";
    for (; i < PAGE_CODE.length; i++) {
      const c = PAGE_CODE[i];
      if (c === "{" || c === "(" || c === "[") { depth++; if (depth === 1) token = ""; continue; }
      if (c === "}" || c === ")" || c === "]") { depth--; if (depth === 0) break; continue; }
      if (depth !== 1) continue;
      if (c === ":" || c === ",") { const k = token.trim(); if (/^[A-Za-z_$][\w$]*$/.test(k)) keys.push(k); token = c === "," ? "" : "\u0000"; continue; }
      if (token !== "\u0000") token += c;
    }
    const tail = token.trim();
    if (/^[A-Za-z_$][\w$]*$/.test(tail)) keys.push(tail);   // a shorthand last key
    sites.push([...new Set(keys)].sort());
  }
  return sites;
}
const ROUTE = "/api/countries/create";
const SITES = clientBodyKeys(ROUTE);
console.log("\n[the request is the page's]");
rec(`PRECONDITION: public/country-setup.js posts to ${ROUTE} from one place, with a body whose keys can be read (${JSON.stringify(SITES)})`,
  SITES.length === 1 && Array.isArray(SITES[0]) && SITES[0].length >= 5 && SITES[0].includes("tag") && SITES[0].includes("modPath"), SITES);
const PAGE_KEYS = SITES[0] || [];
function asThePageSends(body) {
  const have = Object.keys(body).sort();
  rec(`the request carries exactly the page's keys (${PAGE_KEYS.join(", ")})`, JSON.stringify(PAGE_KEYS) === JSON.stringify(have), { page: PAGE_KEYS, test: have });
  return body;
}
// country-setup.js: { modPath: mod, tag, name, color, graphicalCulture, capitalStateId } — the colour as "r g b" text, the culture from
// its <select>, the capital a number.
const bodyFor = (modPath, tag, name) => asThePageSends({ modPath, tag, name, color: "120 40 60", graphicalCulture: "western_european_gfx", capitalStateId: 1 });

// ── the fixtures: each mod's tags file is its own bytes, so a backup of one can be told from a backup of another ──────────────────
const A_OLD = Buffer.from('QQA = "countries/QQA.txt"\n# QQZ = "countries/QQZ.txt"', "utf8");          // last line a comment, no final newline
const B_OLD = Buffer.from('QQB = "countries/QQB.txt"\r\nQQC = "countries/QQC.txt"\r\n', "utf8");       // entirely CRLF
const B2_OLD = Buffer.from('QQD = "countries/QQD.txt"\r\nQQE = "countries/QQE.txt"', "utf8");          // entirely CRLF, no final newline
// a UTF-8 BOM, then a comment holding a byte that is not UTF-8 (Latin-1 é, as an editor saving in Windows-1252 writes it), no final newline
const D_OLD = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from("# Pas de Calais, d", "latin1"), Buffer.from([0xe9]), Buffer.from('partement\nQQF = "countries/QQF.txt"', "latin1")]);
const MOD_A = mkMod("tags_comment_last", A_OLD);
const MOD_B = mkMod("tags_crlf", B_OLD);
const MOD_B2 = mkMod("tags_crlf_no_final_newline", B2_OLD);
const MOD_C = mkMod("tags_none", null);
const MOD_D = mkMod("tags_bom_latin1", D_OLD);
const PROBE = put(path.join(ROOT, "probe", "probe.bin"), Buffer.from("a file of this test's own, backed up directly"));

console.log("\n[preconditions]");
rec("PRECONDITION: the backup store is this test's own", !!BACKUP_DIR && inside(BACKUP_DIR, ROOT), { BACKUP_DIR, ROOT });
rec("PRECONDITION: no backup holds any fixture tags file yet", [A_OLD, B_OLD, B2_OLD, D_OLD].every((b) => backupsHolding(b).length === 0), backupNames().length);
rec("PRECONDITION: the fixture with the Latin-1 byte is not valid UTF-8 (so a decode would change it)", !D_OLD.equals(Buffer.from(D_OLD.toString("utf8"), "utf8")));

const srv = server.createApp().listen(0, "127.0.0.1", async () => {
  const PORT = srv.address().port;
  const post = async (url, body) => {
    const r = await fetch(`http://127.0.0.1:${PORT}${url}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const text = await r.text();
    let json = null;
    try { json = JSON.parse(text); } catch (_) { json = { unparsed: text.slice(0, 300) }; }
    return { status: r.status, body: json };
  };
  const create = (modPath, tag, name) => post(ROUTE, bodyFor(modPath, tag, name));
  // The line the create added, read off the file: [the bytes before it, the line, its ending].
  const NEW_LINE = (tag) => new RegExp(`^${tag} = "countries/[^"\\r\\n]+"(\\r?\\n)$`);
  try {
    console.log("\n[control] the store this test reads does show a backup when one is taken");
    {
      const bp = safeWrite.backupAssetBeforeOverwrite(PROBE, "probe");
      const held = backupsHolding(fs.readFileSync(PROBE));
      rec("CONTROL: a backup taken directly is in the store, under the name it answered", !!bp && held.length === 1 && path.join(BACKUP_DIR, held[0]) === bp, { bp, held });
    }

    console.log("\n[a] the file's last line is a comment with no newline after it");
    {
      const before = tagBackups();
      const r = await create(MOD_A, "CCC", "Cccland");
      rec("the create succeeded", r.status === 200 && r.body.ok === true, r);
      const after = fs.readFileSync(tagsFileOf(MOD_A));
      rec("the file's old bytes are all still there, unchanged, at its start", after.slice(0, A_OLD.length).equals(A_OLD), after.toString("utf8"));
      const rest = after.slice(A_OLD.length).toString("utf8");
      rec("⭐ the new tag is on a line of its own: a newline ends the comment, then the tag's line", rest[0] === "\n" && NEW_LINE("CCC").test(rest.slice(1)), JSON.stringify(after.toString("utf8")));
      rec("⭐ …so the game registers it, and the tag above it, and the comment stays a comment", JSON.stringify(registered(after)) === JSON.stringify(["QQA", "CCC"]), registered(after));
      const held = backupsHolding(A_OLD);
      rec("⭐ the file as it was is in the backup store, byte for byte, once", held.length === 1, { held, backups: backupNames().length });
      rec("…taken by this write, under its reason (country-tags)", tagBackups() === before + 1 && held.length === 1 && held[0].includes("__country-tags__"), { before, after: tagBackups(), held });
    }

    console.log("\n[b] a file written entirely in CRLF");
    {
      const r = await create(MOD_B, "DDD", "Dddland");
      rec("the create succeeded", r.status === 200 && r.body.ok === true, r);
      const after = fs.readFileSync(tagsFileOf(MOD_B));
      const e = endings(after);
      rec("⭐ the file is still entirely CRLF: the new line ends in CRLF too", e.crlf === 3 && e.lone === 0, e);
      rec("…the old bytes are unchanged at its start, and the new line follows them", after.slice(0, B_OLD.length).equals(B_OLD) && NEW_LINE("DDD").test(after.slice(B_OLD.length).toString("utf8")), JSON.stringify(after.toString("utf8")));
      rec("⭐ the file as it was is in the backup store, byte for byte, once", backupsHolding(B_OLD).length === 1, backupsHolding(B_OLD));
    }

    console.log("\n[b2] entirely CRLF, and no newline at its end (the base game's own shape)");
    {
      const r = await create(MOD_B2, "EEE", "Eeeland");
      rec("the create succeeded", r.status === 200 && r.body.ok === true, r);
      const after = fs.readFileSync(tagsFileOf(MOD_B2));
      const e = endings(after);
      const rest = after.slice(B2_OLD.length).toString("utf8");
      rec("⭐ its last line is ended in CRLF, the new line follows on its own, and the file is still entirely CRLF",
        after.slice(0, B2_OLD.length).equals(B2_OLD) && rest.startsWith("\r\n") && NEW_LINE("EEE").test(rest.slice(2)) && e.crlf === 3 && e.lone === 0, { e, text: JSON.stringify(after.toString("utf8")) });
      rec("…the game registers all three tags", JSON.stringify(registered(after)) === JSON.stringify(["QQD", "QQE", "EEE"]), registered(after));
      rec("the file as it was is in the backup store, byte for byte, once", backupsHolding(B2_OLD).length === 1, backupsHolding(B2_OLD));
    }

    console.log("\n[d] a BOM, and a byte that is not UTF-8 in a comment");
    {
      const r = await create(MOD_D, "FFF", "Fffland");
      rec("the create succeeded", r.status === 200 && r.body.ok === true, r);
      const after = fs.readFileSync(tagsFileOf(MOD_D));
      rec("⭐ every byte the file had is kept exactly — the BOM and the Latin-1 é too: nothing was decoded and written back",
        after.slice(0, D_OLD.length).equals(D_OLD), { start: after.slice(0, 40).toString("hex"), was: D_OLD.slice(0, 40).toString("hex") });
      const rest = after.slice(D_OLD.length).toString("utf8");
      rec("…and the new tag is on a line of its own after them", rest[0] === "\n" && NEW_LINE("FFF").test(rest.slice(1)), JSON.stringify(rest));
      rec("the file as it was is in the backup store, byte for byte, once", backupsHolding(D_OLD).length === 1, backupsHolding(D_OLD));
    }

    console.log("\n[c] CONTROL: a mod with no tags file yet");
    {
      const before = tagBackups();
      const r = await create(MOD_C, "GGG", "Gggland");
      rec("the create succeeded", r.status === 200 && r.body.ok === true, r);
      const after = fs.readFileSync(tagsFileOf(MOD_C));
      rec("the new file holds exactly the one line, ended in LF", NEW_LINE("GGG").test(after.toString("utf8")) && endings(after).lone === 1 && endings(after).crlf === 0, JSON.stringify(after.toString("utf8")));
      rec("…and there was nothing to back up, so no backup of a tags file was taken", tagBackups() === before, { before, after: tagBackups() });
    }

    console.log("\n[the same tag again] refused, and the file is left as it is");
    {
      const was = fs.readFileSync(tagsFileOf(MOD_A));
      const r = await create(MOD_A, "CCC", "Cccland Two");
      rec("a second create of a tag the mod has is refused", r.status === 400 && /already exists/.test(String(r.body.error)), r);
      rec("…and the tags file is byte for byte as it was", fs.readFileSync(tagsFileOf(MOD_A)).equals(was));
    }

    console.log(`\n=== a new country's tag gets a line of its own: ${checks} checks, ${fails.length} failed ===`);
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
