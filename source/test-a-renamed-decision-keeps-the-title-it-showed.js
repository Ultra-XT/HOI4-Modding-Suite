// ⛔ #a-renamed-decision-keeps-the-title-it-showed — A DECISION RENAMED WITH ITS TITLE BOX UNTOUCHED KEEPS THE TITLE THE PAGE SHOWED.
//
// A Save whose title box still says what the page loaded writes no title over a key that already has text
// (#a-decision-title-fixed-outside-nova-is-not-written-back): the file may have been corrected in another editor while the page
// was open. That gate asked about the key the save writes, and on a rename that is the NEW id's key, which is not the one the page
// loaded. Where the rename moved the mod's own title line onto it (#a-rename-moves-its-localisation) that is right: the moved line
// is the loaded title, or the correction made to it since. But a decision whose title the mod does not own (it is inherited from
// the base game or a base mod) has nothing to move, and when a lower layer already gives the new id's key a text of its own, the
// gate found that text and wrote nothing: the renamed decision silently took the lower layer's text, where 1.0.7 wrote the title
// the page showed. Now, on a rename that changes the title key, the gate holds only when the rename moved the mod's own title line
// to the new key; otherwise the shown title is written, as it always was.
//
// The saves are the Decisions page's own (Playwright), on a mod over a stand-in base game whose English localisation names both
// ids. What this pins:
//   · ⭐ a decision with an inherited title, renamed onto an id the base game localises otherwise: the mod's English files now give
//     the new id the title the page showed, and the decision block carries the new id;
//   · CONTROL: a decision whose title the mod owns, renamed after its title was corrected outside Nova with the page open: the
//     corrected line moves to the new id and the stale title the page loaded is not written over it (the gate still holds);
//   · CONTROL: an inherited title renamed onto an id nothing localises: the shown title is written (as before);
//   · CONTROL: a plain Save of the inherited-title decision that changes only its cost writes no title (as before).
// Binds port 0, so it claims none. Every folder Nova writes to is this test's own mkdtemp sandbox.
// Run: node run-tests.js a-renamed-decision-keeps-the-title
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-dec-rename-title-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game");
for (const d of [APP, MODS, GAME, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "workshop")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"), HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const BOM = String.fromCharCode(0xfeff);
const crlf = (lines) => lines.join("\r\n") + "\r\n";
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, "utf8"); };
// The stand-in base game localises the inherited decision, and an id a rename lands on, with a text of its own.
put(path.join(GAME, "localisation", "english", "vgt_base_l_english.yml"),
  BOM + crlf(["l_english:", " vgt_dec_inh:0 \"Inherited Title\"", " vgt_dec_taken:0 \"Base Game Text\""]));
const { createApp } = require("./server.js");
{
  const realLog = console.log;
  console.log = (...a) => { if (typeof a[0] === "string" && a[0].startsWith("[API REQUEST]")) return; realLog(...a); };
}

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label + (detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 400)));
};
const read = (file) => fs.readFileSync(file, "utf8");
const DESC = (name) => `version="1.0"\nname="${name}"\nsupported_version="1.*"\n`;
const OWN_YML = (one) => BOM + crlf(["l_english:", ` vgt_dec_one:0 "${one}"`]);
function mkMod(folder) {
  const dir = path.join(MODS, folder);
  put(path.join(dir, "descriptor.mod"), DESC(folder));
  put(path.join(MODS, folder + ".mod"), DESC(folder) + `path="${dir.replace(/\\/g, "/")}"\n`);
  put(path.join(dir, "common", "decisions", "vgt_decisions.txt"), crlf([
    "vgt_cat = {",
    ...["vgt_dec_one", "vgt_dec_inh"].flatMap((id) => [`\t${id} = {`, "\t\tcost = 50", "\t\tcomplete_effect = {", "\t\t\tadd_political_power = 1", "\t\t}", "\t}"]),
    "}",
  ]));
  put(path.join(dir, "common", "decisions", "categories", "vgt_cat.txt"), crlf(["vgt_cat = {", "\ticon = GFX_decision_category_generic", "}"]));
  // The mod owns vgt_dec_one's title; vgt_dec_inh's is the base game's.
  put(path.join(dir, "localisation", "english", "vgt_decisions_l_english.yml"), OWN_YML("Old Title"));
  return dir;
}
const ymlOf = (mod) => path.join(mod, "localisation", "english", "vgt_decisions_l_english.yml");
// Every English line the mod's own files give `key`, across its files: what the game reads from the mod for it.
const modLines = (mod, key) => {
  const dir = path.join(mod, "localisation", "english");
  let out = [];
  for (const f of fs.readdirSync(dir)) {
    out = out.concat(read(path.join(dir, f)).split(/\r?\n/).filter((l) => new RegExp(`^\\s*${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:\\d*\\s*"`).test(l)).map((l) => l.trim()));
  }
  return out;
};
const decisionsText = (mod) => read(path.join(mod, "common", "decisions", "vgt_decisions.txt"));
const costOf = (mod, id) => { const m = new RegExp(`\\b${id}\\s*=\\s*\\{[^]*?\\bcost\\s*=\\s*(\\d+)`).exec(decisionsText(mod)); return m ? m[1] : null; };

function serve(app) {
  return new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve({ base: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((r) => { try { s.closeAllConnections(); } catch (_) {} s.close(r); }) }));
  });
}

// The Decisions page: open it on the mod, click the decision, run `between` (an outside edit), fill the boxes, Save.
// (The harness of test-a-decision-title-fixed-outside-nova-is-not-written-back.js.)
async function pageSave(browser, base, mod, id, edits, between) {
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
  const settle = async (quietMs = 600, maxMs = 25000) => {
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
    await page.goto(`${base}/decisions.html`, { waitUntil: "load" });
    await settle();
    await page.waitForSelector("#decisionsListSearch", { timeout: 30000 });
    await page.fill("#decisionsListSearch", id);
    await page.dispatchEvent("#decisionsListSearch", "input");
    await settle();
    const clickCard = (v) => {
      const cards = [...document.querySelectorAll(".decision-item")];
      const hit = cards.find((c) => ((c.querySelector(".f") || {}).textContent || "").trim() === v) || cards.find((c) => (c.textContent || "").trim() === v);
      if (!hit) return cards.map((c) => (c.textContent || "").trim().slice(0, 40));
      let el = hit.parentElement;
      while (el) { if (el.style && el.style.display === "none") el.style.display = "block"; el = el.parentElement; }
      hit.click();
      return true;
    };
    let clicked = await page.evaluate(clickCard, id);
    if (clicked !== true) { await page.waitForTimeout(1500); clicked = await page.evaluate(clickCard, id); }
    if (clicked !== true) return { status: null, answer: null, errors, note: `no card for ${id}: ${JSON.stringify(clicked).slice(0, 300)}` };
    await page.waitForFunction((v) => document.getElementById("decisionId").value === v, id, { timeout: 20000 });
    await settle();
    const shownName = await page.inputValue("#decisionName");
    if (between) await between();
    for (const [sel, value] of edits) {
      await page.fill(sel, value);
      await page.dispatchEvent(sel, "input");
    }
    await settle(300);
    const before = posts.length;
    await page.evaluate(() => document.getElementById("saveDecisionBtn").click());
    const t0 = Date.now();
    const sent = () => posts.slice(before).find((p) => p.path === "/api/decisions/save" && p.status !== null);
    while (!sent() && Date.now() - t0 < 60000) await page.waitForTimeout(100);
    await settle();
    const s = sent();
    let body = null; try { body = s ? JSON.parse(s.body) : null; } catch (_) { body = null; }
    return { status: s ? s.status : null, answer: s ? s.answer : null, body, shownName, errors };
  } finally {
    await ctx.close();
  }
}
const okAnswer = (r) => r.status === 200 && !!(r.answer && (r.answer.ok || r.answer.success));
const show = (r) => ({ status: r.status, answer: r.answer, shownName: r.shownName, sent: r.body && { id: r.body.id, previousId: r.body.previousId, name: r.body.name, loadedName: r.body.loadedName }, note: r.note, errors: r.errors });

(async () => {
  const live = await serve(createApp());
  const base = live.base;
  let browser = null;
  try {
    let chromium = null;
    try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
    if (!chromium) { rec("playwright is here to drive the Decisions page (NOT RUN otherwise — that is not a pass)", false); return; }
    browser = await chromium.launch();

    console.log("\n[1] an inherited title, renamed onto an id the base game localises otherwise, the title box untouched");
    {
      const mod = mkMod("dec-inh-taken");
      const r = await pageSave(browser, base, mod, "vgt_dec_inh", [["#decisionId", "vgt_dec_taken"]]);
      rec("the form showed the inherited \"Inherited Title\", sent it as loaded with the rename, and the save answered ok",
        r.shownName === "Inherited Title" && okAnswer(r) && !!r.body && r.body.loadedName === "Inherited Title" && r.body.previousId === "vgt_dec_inh"
          && r.body.id === "vgt_dec_taken", show(r));
      rec("the decision block carries the new id", /\bvgt_dec_taken\s*=\s*\{/.test(decisionsText(mod)) && !/\bvgt_dec_inh\s*=\s*\{/.test(decisionsText(mod)), decisionsText(mod));
      const lines = modLines(mod, "vgt_dec_taken");
      rec("⭐ …and the mod gives vgt_dec_taken the title the page showed, not the base game's \"Base Game Text\"",
        lines.length === 1 && lines[0] === "vgt_dec_taken:0 \"Inherited Title\"", lines);
    }

    console.log("\n[2] CONTROL: an owned title corrected outside Nova while the page was open, then renamed with the title box untouched");
    {
      const mod = mkMod("dec-own-moved");
      const r = await pageSave(browser, base, mod, "vgt_dec_one", [["#decisionId", "vgt_dec_one_b"]], async () => { put(ymlOf(mod), OWN_YML("Typo fixed by hand")); });
      rec("the form showed \"Old Title\" and the rename answered ok", r.shownName === "Old Title" && okAnswer(r) && !!r.body && r.body.loadedName === "Old Title", show(r));
      const lines = modLines(mod, "vgt_dec_one_b");
      rec("CONTROL: the corrected line moved to the new id, and the stale title the page loaded is not written over it",
        lines.length === 1 && lines[0] === "vgt_dec_one_b:0 \"Typo fixed by hand\"" && modLines(mod, "vgt_dec_one").length === 0 && !read(ymlOf(mod)).includes("Old Title"),
        { lines, yml: read(ymlOf(mod)) });
    }

    console.log("\n[3] CONTROL: an inherited title renamed onto an id nothing localises");
    {
      const mod = mkMod("dec-inh-free");
      const r = await pageSave(browser, base, mod, "vgt_dec_inh", [["#decisionId", "vgt_dec_fresh"]]);
      rec("the rename answered ok", okAnswer(r) && r.shownName === "Inherited Title", show(r));
      const lines = modLines(mod, "vgt_dec_fresh");
      rec("CONTROL: the mod gives vgt_dec_fresh the title the page showed, as before", lines.length === 1 && lines[0] === "vgt_dec_fresh:0 \"Inherited Title\"", lines);
    }

    console.log("\n[4] CONTROL: a plain Save of the inherited-title decision that changes only its cost");
    {
      const mod = mkMod("dec-inh-plain");
      const ymlBefore = read(ymlOf(mod));
      const r = await pageSave(browser, base, mod, "vgt_dec_inh", [["#decisionCost", "70"]]);
      rec("the save answered ok, and the cost was written", okAnswer(r) && costOf(mod, "vgt_dec_inh") === "70", { ...show(r), cost: costOf(mod, "vgt_dec_inh") });
      rec("CONTROL: no title is written for it: the mod's English files are as they were, with no vgt_dec_inh line",
        read(ymlOf(mod)) === ymlBefore && fs.readdirSync(path.join(mod, "localisation", "english")).length === 1 && modLines(mod, "vgt_dec_inh").length === 0,
        { files: fs.readdirSync(path.join(mod, "localisation", "english")), yml: read(ymlOf(mod)) });
    }
  } catch (e) {
    rec("HARNESS", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    await live.close();
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp */ }
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exit(1); }
  if (checks < 9) { console.log(`only ${checks} checks ran — expected at least 9`); process.exit(1); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
