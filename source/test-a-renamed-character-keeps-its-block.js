// ⛔ #a-renamed-character-is-not-handed-back-under-its-old-name — RENAMING A CHARACTER WHOSE BLOCK DOES NOT NAME ITSELF KEEPS IT.
//
// writeCharacterToFile hands the author's own block back when the rebuild says the same script (#character-keep-comments), and
// since 1.0.8 an unedited character's rebuild says exactly that (#a-character-save-that-changes-nothing-writes-nothing). On a
// RENAME the token is the block's key, outside the script compared, so a character whose block does not name itself (no
// `name = <token>`: Novum Vexillum's USA.txt writes `#name="Vincent Brooks"`) was handed back under its OLD key; the rename's
// cleanup then found that old key and cut the block. Renaming USA_vincent_brooks to USA_vincent_brooks2 on the Characters page
// (on a copy) answered ok and left the mod with neither: 19 lines gone, the character nowhere. 1.0.7 renamed it (the rebuild
// differed then, and wrote `USA_vincent_brooks2 = { name = USA_vincent_brooks2 … }`).
//
// Now a rename that hands the block back hands it back under the NEW key: the author's block, byte for byte, with only its key
// changed. Pinned through the Characters page itself (Playwright) on a fixture in Novum Vexillum's layout (CRLF, `key={`, no
// name line), with a control that has a `name =` line, and on Novum Vexillum's own USA.txt when it is installed (read-only,
// copied into this test's sandbox).
// Binds port 0, so it claims none. Every folder Nova writes to is this test's own mkdtemp sandbox.
// Run: node run-tests.js a-renamed-character-keeps-its-block
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-char-rename-block-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game");
for (const d of [APP, MODS, GAME, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "workshop")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"), HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const { createApp } = require("./server.js");
// The server logs every request; the runner shows only a failing file's last lines, so keep those for the checks.
{
  const realLog = console.log;
  console.log = (...a) => { if (typeof a[0] === "string" && a[0].startsWith("[API REQUEST]")) return; realLog(...a); };
}

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label);
};
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, "utf8"); };
const read = (file) => fs.readFileSync(file, "utf8");
const crlf = (lines) => lines.join("\r\n") + "\r\n";

// The test's own reader: every top-level `key = { … }` inside `characters = { }`, comments and strings blanked for the braces.
function mask(t) {
  const out = t.split("");
  let inS = false, inC = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === "\n") { inC = false; continue; }
    if (inC) { out[i] = " "; continue; }
    if (inS) { if (c !== "\r") out[i] = " "; if (c === '"') inS = false; continue; }
    if (c === "#") { inC = true; out[i] = " "; continue; }
    if (c === '"') { inS = true; out[i] = " "; }
  }
  return out.join("");
}
function characterBlocks(text) {
  const m = mask(text);
  const w = /characters\s*=\s*\{/.exec(m);
  if (!w) return [];
  const out = [];
  let depth = 0, start = -1, key = "";
  for (let i = m.indexOf("{", w.index) + 1; i < m.length; i++) {
    const c = m[i];
    if (c === "{") {
      if (depth === 0) {
        const head = /([^\s={}]+)\s*=\s*$/.exec(m.slice(Math.max(0, i - 200), i));
        key = head ? head[1] : "";
        start = i - (head ? head[0].length : 0);
      }
      depth++;
    } else if (c === "}") {
      if (depth === 0) break;
      depth--;
      if (depth === 0) out.push({ key, text: text.slice(start, i + 1) });
    }
  }
  return out;
}

const DESC = (name) => `version="1.0"\nname="${name}"\nsupported_version="1.*"\n`;
function mkMod(folder, files) {
  const dir = path.join(MODS, folder);
  put(path.join(dir, "descriptor.mod"), DESC(folder));
  put(path.join(MODS, folder + ".mod"), DESC(folder) + `path="${dir.replace(/\\/g, "/")}"\n`);
  for (const [rel, text] of Object.entries(files)) put(path.join(dir, ...rel.split("/")), text);
  return dir;
}
// Novum Vexillum's layout: CRLF, `key={` with no spaces, the name only in a comment.
const NV_LIKE = crlf([
  "characters={",
  "\tRNC_vincent={",
  "\t\t#name=\"Vincent Brooks\"",
  "\t\tportraits={",
  "\t\t\tarmy={",
  "\t\t\t\tlarge=\"gfx/leaders/USA/generals/Vincent_Brooks.dds\"",
  "\t\t\t}",
  "\t\t}",
  "\t\tfield_marshal={",
  "\t\t\tskill=1",
  "\t\t\tattack_skill=1",
  "\t\t\tdefense_skill=1",
  "\t\t\tplanning_skill=1",
  "\t\t\tlogistics_skill=1",
  "\t\t\tlegacy_id=-1",
  "\t\t}",
  "\t}",
  "\tRNC_mark={",
  "\t\tportraits={",
  "\t\t\tarmy={",
  "\t\t\t\tlarge=\"gfx/leaders/USA/generals/Mark_Milley.dds\"",
  "\t\t\t}",
  "\t\t}",
  "\t\tfield_marshal={",
  "\t\t\tskill=2",
  "\t\t\tattack_skill=1",
  "\t\t\tdefense_skill=1",
  "\t\t\tplanning_skill=1",
  "\t\t\tlogistics_skill=1",
  "\t\t\tlegacy_id=-1",
  "\t\t}",
  "\t}",
  "}",
]);
const NAMED = crlf([
  "characters = {",
  "\tRNC_named = {",
  "\t\tname = RNC_named",
  "\t\tcorps_commander = {",
  "\t\t\tskill = 3",
  "\t\t\tattack_skill = 3",
  "\t\t\tdefense_skill = 3",
  "\t\t\tplanning_skill = 2",
  "\t\t\tlogistics_skill = 2",
  "\t\t}",
  "\t}",
  "}",
]);
// A DLC-gated character in the base game's shape: its body inside `instance = { allowed = { has_dlc \u2026 } \u2026 }` blocks.
const DLC = crlf([
  "characters = {",
  "\tRNC_king = {",
  "\t\tinstance = {",
  "\t\t\tallowed = { has_dlc = \"By Blood Alone\" }",
  "\t\t\tname = RNC_king_bba",
  "\t\t\tportraits = {",
  "\t\t\t\tcivilian = {",
  "\t\t\t\t\tlarge = \"gfx/leaders/ITA/Portrait_Italy_Victor_Emmanuel_III.dds\"",
  "\t\t\t\t}",
  "\t\t\t}",
  "\t\t\tcountry_leader = {",
  "\t\t\t\tideology = despotism",
  "\t\t\t\texpire = \"1965.1.1.1\"",
  "\t\t\t\tid = -1",
  "\t\t\t}",
  "\t\t}",
  "\t\tinstance = {",
  "\t\t\tallowed = { NOT = { has_dlc = \"By Blood Alone\" } }",
  "\t\t\tportraits = {",
  "\t\t\t\tcivilian = {",
  "\t\t\t\t\tlarge = \"gfx/leaders/ITA/Portrait_Italy_Victor_Emmanuel_III.dds\"",
  "\t\t\t\t}",
  "\t\t\t}",
  "\t\t\tcountry_leader = {",
  "\t\t\t\tideology = despotism",
  "\t\t\t\texpire = \"1965.1.1.1\"",
  "\t\t\t\tid = -1",
  "\t\t\t}",
  "\t\t}",
  "\t}",
  "}",
]);
const LOC = "\uFEFF" + crlf(["l_english:", " RNC_vincent:0 \"Vincent Brooks\"", " RNC_mark:0 \"Mark Milley\"", " RNC_named:0 \"Named Person\"",
  " RNC_king:0 \"The King\"", " RNC_king_bba:0 \"The King (BBA)\""]);

function serve(app) {
  return new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve({ base: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((r) => { try { s.closeAllConnections(); } catch (_) {} s.close(r); }) }));
  });
}

// The Characters page, as the modder uses it: find the character, click it, type the new token, Save.
async function pageRename(browser, base, mod, fromTok, toTok) {
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
  await ctx.addInitScript((m) => {
    try {
      localStorage.setItem("activeModPath", m);
      localStorage.setItem("nova_seen_welcome", "1");
      localStorage.setItem("hoi4_help_dismissed", "1");
      localStorage.setItem("nova_startup_backup_warning_seen", "1");
      sessionStorage.setItem("novaBackupWarnShown", "1");
      sessionStorage.setItem("novaMapDevWarnShown", "1");
    } catch (_) {}
  }, mod);
  await ctx.route("**/api/update-check**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":false}' }));
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String((e && e.message) || e).slice(0, 200)));
  page.on("dialog", (d) => d.dismiss().catch(() => {}));
  const inflight = new Set();
  const posts = [];
  page.on("request", (r) => {
    if (!r.url().startsWith(base) || /\/api\/mod\/warm-sprites|\/api\/sprites\?/.test(r.url())) return;
    inflight.add(r);
    if (r.method() === "POST") { const p = { path: r.url().slice(base.length).split("?")[0], body: r.postData(), status: null, answer: null }; posts.push(p); r.__p = p; }
  });
  page.on("response", async (resp) => {
    const r = resp.request();
    if (r.__p) { r.__p.status = resp.status(); try { r.__p.answer = await resp.json(); } catch (_) { r.__p.answer = null; } }
  });
  const done = (r) => inflight.delete(r);
  page.on("requestfinished", done);
  page.on("requestfailed", done);
  const settle = async (quietMs = 600, maxMs = 30000) => {
    const t0 = Date.now();
    let quietSince = Date.now();
    while (Date.now() - t0 < maxMs) {
      await page.waitForTimeout(100);
      if (inflight.size) quietSince = Date.now();
      else if (Date.now() - quietSince >= quietMs) return true;
    }
    return false;
  };
  try {
    await page.goto(`${base}/characters.html`, { waitUntil: "load" });
    await settle();
    await page.waitForSelector("#charsListSearch", { timeout: 30000 });
    await page.fill("#charsListSearch", fromTok);
    await page.dispatchEvent("#charsListSearch", "input");
    await settle();
    const clickCard = (v) => {
      const cards = [...document.querySelectorAll(".ch-card")];
      const hit = cards.find((c) => ((c.querySelector(".f") || {}).textContent || "").trim() === v);
      if (!hit) return cards.length;
      let el = hit.parentElement;
      while (el) { if (el.style && el.style.display === "none") el.style.display = "block"; el = el.parentElement; }
      hit.click();
      return true;
    };
    let clicked = await page.evaluate(clickCard, fromTok);
    for (let i = 0; clicked !== true && i < 10; i++) { await page.waitForTimeout(800); clicked = await page.evaluate(clickCard, fromTok); }
    if (clicked !== true) return { status: null, answer: null, errors, note: `no card for ${fromTok} (${clicked} cards)` };
    await page.waitForFunction((v) => document.getElementById("chToken").value === v, fromTok, { timeout: 20000 });
    await settle();
    await page.fill("#chToken", toTok);
    await page.dispatchEvent("#chToken", "input");
    await settle(300);
    const before = posts.length;
    await page.evaluate(() => document.getElementById("saveCharBtn").click());
    const t0 = Date.now();
    const sent = () => posts.slice(before).find((p) => p.path === "/api/characters/save" && p.status !== null);
    while (!sent() && Date.now() - t0 < 60000) await page.waitForTimeout(100);
    await settle();
    const s = sent();
    let body = null; try { body = s ? JSON.parse(s.body) : null; } catch (_) { body = null; }
    return { status: s ? s.status : null, answer: s ? s.answer : null, body, errors };
  } finally {
    await ctx.close();
  }
}

(async () => {
  const live = await serve(createApp());
  const base = live.base;
  let browser = null;
  let nvRan = false;
  try {
    let chromium = null;
    try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
    if (!chromium) { rec("playwright is here to drive the Characters page (NOT RUN otherwise — that is not a pass)", false); return; }
    browser = await chromium.launch();

    console.log("\n[0] the test's own reader");
    {
      const keys = characterBlocks(NV_LIKE).map((b) => b.key);
      rec("it finds RNC_vincent and RNC_mark in the fixture", JSON.stringify(keys) === JSON.stringify(["RNC_vincent", "RNC_mark"]), keys);
    }

    console.log("\n[1] rename a character whose block does not name itself (Novum Vexillum's layout)");
    {
      const mod = mkMod("rnc-nv", { "common/characters/RNC.txt": NV_LIKE, "localisation/english/rnc_l_english.yml": LOC });
      const f = path.join(mod, "common", "characters", "RNC.txt");
      const old = characterBlocks(read(f));
      const r = await pageRename(browser, base, mod, "RNC_vincent", "RNC_vincent_b");
      rec("the page sent the rename and the save answered ok", r.status === 200 && !!(r.answer && r.answer.ok) && !!(r.body && r.body.previousToken === "RNC_vincent"), { status: r.status, answer: r.answer, note: r.note, errors: r.errors });
      const now = characterBlocks(read(f));
      rec("⭐ the file defines RNC_vincent_b and RNC_mark, and no RNC_vincent", JSON.stringify(now.map((b) => b.key)) === JSON.stringify(["RNC_vincent_b", "RNC_mark"]), now.map((b) => b.key));
      const want = "RNC_vincent_b" + old[0].text.slice("RNC_vincent".length);
      rec("⭐ …its block is the author's own, byte for byte, with only its key changed", (now[0] || {}).text === want, { want, got: (now[0] || {}).text });
      rec("…and RNC_mark's block is untouched", (now[1] || {}).text === old[1].text);
      rec("…and the file is still CRLF only", !/(^|[^\r])\n/.test(read(f)));
    }

    console.log("\n[2] CONTROL: rename a character whose block names itself");
    {
      const mod = mkMod("rnc-named", { "common/characters/RNC.txt": NAMED, "localisation/english/rnc_l_english.yml": LOC });
      const f = path.join(mod, "common", "characters", "RNC.txt");
      const r = await pageRename(browser, base, mod, "RNC_named", "RNC_named_b");
      rec("the save answered ok", r.status === 200 && !!(r.answer && r.answer.ok), { status: r.status, answer: r.answer, note: r.note });
      const now = characterBlocks(read(f));
      rec("the file defines RNC_named_b, named by its own new key, and no RNC_named",
        now.length === 1 && now[0].key === "RNC_named_b" && /\bname\s*=\s*RNC_named_b\b/.test(now[0].text), now.map((b) => b.text));
    }

    console.log("\n[3] rename a DLC-gated character (its body in instance blocks)");
    {
      const mod = mkMod("rnc-dlc", { "common/characters/RNC.txt": DLC, "localisation/english/rnc_l_english.yml": LOC });
      const f = path.join(mod, "common", "characters", "RNC.txt");
      const old = characterBlocks(read(f));
      const r = await pageRename(browser, base, mod, "RNC_king", "RNC_king_b");
      rec("the page sent the rename with the variant it edits, and the save answered ok",
        r.status === 200 && !!(r.answer && r.answer.ok) && !!(r.body && r.body.previousToken === "RNC_king" && r.body.instanceIndex === 0), { status: r.status, answer: r.answer, note: r.note, body: r.body && { previousToken: r.body.previousToken, instanceIndex: r.body.instanceIndex } });
      const now = characterBlocks(read(f));
      rec("⭐ the file defines RNC_king_b, and no RNC_king", JSON.stringify(now.map((b) => b.key)) === JSON.stringify(["RNC_king_b"]), now.map((b) => b.key));
      rec("…its block is the author's own with only its key changed: both variants and both has_dlc gates",
        (now[0] || {}).text === "RNC_king_b" + old[0].text.slice("RNC_king".length), { got: (now[0] || {}).text });
    }

    console.log("\n[4] Novum Vexillum's own USA.txt, when installed (read-only, copied into the sandbox)");
    const NV = "D:/SteamLibrary/steamapps/workshop/content/394360/1827273767/common/characters/USA.txt";
    if (fs.existsSync(NV)) {
      nvRan = true;
      const mod = mkMod("rnc-nv-real", { "common/characters/USA.txt": read(NV) });
      const f = path.join(mod, "common", "characters", "USA.txt");
      const old = characterBlocks(read(f));
      const at = old.findIndex((b) => b.key === "USA_vincent_brooks");
      rec("Novum Vexillum's USA.txt still has USA_vincent_brooks", at !== -1, old.length);
      const r = await pageRename(browser, base, mod, "USA_vincent_brooks", "USA_vincent_brooks2");
      rec("the save answered ok", r.status === 200 && !!(r.answer && r.answer.ok), { status: r.status, answer: r.answer, note: r.note });
      const now = characterBlocks(read(f));
      rec("⭐ USA_vincent_brooks2 is defined, once, where USA_vincent_brooks was, and USA_vincent_brooks is not",
        now.length === old.length && (now[at] || {}).key === "USA_vincent_brooks2" && !now.some((b) => b.key === "USA_vincent_brooks"), { before: old.length, after: now.length, at: now[at] && now[at].key });
      rec("…its block is the original with only the key changed, and every other character is untouched",
        now.every((b, i) => (i === at ? b.text === "USA_vincent_brooks2" + old[at].text.slice("USA_vincent_brooks".length) : b.text === old[i].text)));
    } else console.log("  (Novum Vexillum is not installed here: its half is not run; the fixture above is the guard)");
  } catch (e) {
    rec("HARNESS", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    await live.close();
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp */ }
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exit(1); }
  const MIN = nvRan ? 15 : 11;
  if (checks < MIN) { console.log(`only ${checks} checks ran — expected at least ${MIN}`); process.exit(1); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
