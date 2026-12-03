// ⛔ #an-event-is-named-by-its-own-id — AN EVENT IS NAMED BY THE `id =` AT THE TOP LEVEL OF ITS OWN BLOCK.
//
// An event may fire another before its own id line. Old World Blues' nf_brotherhood_expeditions.701 opens with
// `immediate = { log = "…" country_event = {id = nf_brotherhood_expeditions.702 days = 45} }` and only then says `id = …701`.
// Every reader took the FIRST `id =` in the block's raw text, so .701 was read as a second .702: the Events list showed two
// .702 cards and no .701, deleting .702 deleted .701 with it, deleting .701 answered "isn't defined", a Save of .702 wrote
// .702's block over .701's, the triggers panel dropped .701 as "itself", and Mod Health indexed .702 twice. 4 of Old World
// Blues' 7,030 event blocks; none in the base game, Millennium Dawn, The Road to 56, Rise of Nations, Novum Vexillum or Hearts of
// Minecraft. And the home-file finder cut every line at its first `#`, quoted or not, so `log = "… #conversion" }` lost its
// closing brace and 29 more Old World Blues events (nf_white_legs.txt, nf_reno.txt, lac_conquest_events.txt) had no home file:
// Delete answered "Couldn't find the file that defines nf_whitelegs.14" and a Save wrote a second copy into a new file. The
// all-countries grant read an event's type the same way, so a state event fired on lines of its own by an earlier country event
// was taken for a country event and granted to every country.
//
// Pinned on a fixture that always runs (one LF file, one CRLF file), through the server with the pages' own requests:
//   [1] the list, [2] Mod Health's event index, [3] the triggers panel, [4]-[6] Delete, [7] the all-countries grant's refusal,
//   [8] Save on the Events page itself (Playwright), and [9] on Old World Blues' own two files when they are installed
//   (read-only, copied into this test's sandbox).
// Binds port 0, so it claims none. Every folder Nova writes to is this test's own mkdtemp sandbox.
// Run: node run-tests.js an-event-is-named-by-its-own-id
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-event-own-id-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game");
for (const d of [APP, MODS, GAME, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "workshop")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"), HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const { createApp } = require("./server.js");
const { scanEvents } = require("./mod-index.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700)));
  if (!ok) fails.push(label);
};
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, "utf8"); };
const read = (file) => fs.readFileSync(file, "utf8");
const lf = (lines) => lines.join("\n") + "\n";
const crlf = (lines) => lines.join("\r\n") + "\r\n";
const sorted = (a) => [...a].sort();
const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

// ── The test's own reader, written apart from Nova's: comments and quoted strings blanked (same length), the top-level event
// blocks of a file, and the `id =` at depth 1 of each.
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
function eventBlocks(text) {
  const m = mask(text);
  const KW = /(country_event|news_event|state_event|unit_leader_event|operative_leader_event)\s*=\s*\{/y;
  const ID = /id\s*=\s*([A-Za-z0-9_.]+)/y;
  const out = [];
  let depth = 0;
  for (let i = 0; i < m.length; i++) {
    const c = m[i];
    if (c === "{") { depth++; continue; }
    if (c === "}") { depth--; continue; }
    if (depth !== 0 || (i > 0 && /[A-Za-z0-9_]/.test(m[i - 1]))) continue;
    KW.lastIndex = i;
    const k = KW.exec(m);
    if (!k) continue;
    const open = KW.lastIndex - 1;
    let d = 0, close = -1, id = "";
    for (let j = open; j < m.length; j++) {
      if (m[j] === "{") d++;
      else if (m[j] === "}") { d--; if (d === 0) { close = j; break; } }
      else if (d === 1 && !id && m[j] === "i" && !/[A-Za-z0-9_.]/.test(m[j - 1])) { ID.lastIndex = j; const h = ID.exec(m); if (h) id = h[1]; }
    }
    if (close === -1) break;
    out.push({ id, type: k[1], start: i, end: close, text: text.slice(i, close + 1) });
    i = close;
  }
  return out;
}
const idsOf = (file) => eventBlocks(read(file)).map((b) => b.id);
const blockOf = (file, id) => (eventBlocks(read(file)).find((b) => b.id === id) || {}).text || "";

// ── The fixture ───────────────────────────────────────────────────────────────────────────────────────────────────────────
// ownid_events.txt (LF): .3 fires .2 above its own id line, as Old World Blues' .701 fires .702; .1 fires .2 from an option.
// own_logs.txt (CRLF): a namespace that is not the file's name (nf_whitelegs in nf_white_legs.txt), and a `#` inside the
// quoted log line above each id. own_states.txt: a state event that an earlier country event fires on lines of their own.
const FILES = {
  "events/ownid_events.txt": lf([
    "add_namespace = ownid",
    "",
    "country_event = {",
    "\tid = ownid.1",
    "\ttitle = ownid.1.t",
    "\tdesc = ownid.1.d",
    "\tis_triggered_only = yes",
    "\toption = {",
    "\t\tname = ownid.1.a",
    "\t\tcountry_event = { id = ownid.2 days = 3 }",
    "\t}",
    "}",
    "",
    "#Fires .2 before it says its own id",
    "country_event = {",
    "\timmediate = { log = \"[GetDateText]: [Root.GetName]: event ownid.3\" country_event = {id = ownid.2 days = 45} }",
    "\tid = ownid.3",
    "\ttitle = ownid.3.t",
    "\tdesc = ownid.3.d",
    "\tis_triggered_only = yes",
    "\toption = {",
    "\t\tname = ownid.3.a",
    "\t\tadd_political_power = 25",
    "\t}",
    "}",
    "",
    "country_event = {",
    "\tid = ownid.2",
    "\ttitle = ownid.2.t",
    "\tdesc = ownid.2.d",
    "\tis_triggered_only = yes",
    "\toption = {",
    "\t\tname = ownid.2.a",
    "\t\tai_chance = {",
    "\t\t\tbase = 10",
    "\t\t\tmodifier = { factor = 2 has_war = yes }",
    "\t\t}",
    "\t\tadd_political_power = 10",
    "\t}",
    "}",
  ]),
  "events/own_logs.txt": crlf([
    "add_namespace = ownlog",
    "",
    "country_event = {",
    "\timmediate = { log = \"[GetDateText]: [Root.GetName]: event ownlog.1 #conversion\" }",
    "\tid = ownlog.1 #conversion",
    "\ttitle = ownlog.1.t",
    "\tdesc = ownlog.1.d",
    "\tis_triggered_only = yes",
    "\toption = {",
    "\t\tname = ownlog.1.a",
    "\t}",
    "}",
    "country_event = {",
    "\timmediate = { log = \"[GetDateText]: [Root.GetName]: event ownlog.2 # Manpower event\" }",
    "\tid = ownlog.2",
    "\ttitle = ownlog.2.t",
    "\tdesc = ownlog.2.d",
    "\tis_triggered_only = yes",
    "\toption = {",
    "\t\tname = ownlog.2.a",
    "\t}",
    "}",
  ]),
  "events/own_states.txt": lf([
    "add_namespace = ownst",
    "",
    "country_event = {",
    "\tid = ownst.5",
    "\ttitle = ownst.5.t",
    "\tis_triggered_only = yes",
    "\timmediate = {",
    "\t\trandom_owned_state = {",
    "\t\t\tstate_event = {",
    "\t\t\t\tid = ownst.4",
    "\t\t\t\tdays = 1",
    "\t\t\t}",
    "\t\t}",
    "\t}",
    "\toption = {",
    "\t\tname = ownst.5.a",
    "\t}",
    "}",
    "",
    "state_event = {",
    "\tid = ownst.4",
    "\ttitle = ownst.4.t",
    "\tis_triggered_only = yes",
    "\toption = {",
    "\t\tname = ownst.4.a",
    "\t}",
    "}",
  ]),
  "localisation/english/ownid_l_english.yml": "\uFEFFl_english:\n" + [
    ["ownid.1", "One"], ["ownid.2", "Two"], ["ownid.3", "Three"], ["ownlog.1", "Log One"], ["ownlog.2", "Log Two"], ["ownst.4", "Four"], ["ownst.5", "Five"],
  ].map(([id, n]) => ` ${id}.t:0 "${n}"\n ${id}.d:0 "${n} happens."\n ${id}.a:0 "Fine"`).join("\n") + "\n",
};
const ALL_IDS = ["ownid.1", "ownid.3", "ownid.2", "ownlog.1", "ownlog.2", "ownst.5", "ownst.4"];
function mkMod(folder, files = FILES) {
  const dir = path.join(MODS, folder);
  const desc = `version="1.0"\nname="${folder}"\nsupported_version="1.*"\n`;
  put(path.join(dir, "descriptor.mod"), desc);
  put(path.join(MODS, folder + ".mod"), desc + `path="${dir.replace(/\\/g, "/")}"\n`);
  for (const [rel, text] of Object.entries(files)) put(path.join(dir, ...rel.split("/")), text);
  return dir;
}

function serve(app) {
  return new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve({ base: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((r) => { try { s.closeAllConnections(); } catch (_) {} s.close(r); }) }));
  });
}
async function post(base, route, body) {
  const r = await fetch(base + route, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch (_) {}
  return { status: r.status, body: j };
}
async function get(base, route) {
  const r = await fetch(base + route);
  let j = null; try { j = await r.json(); } catch (_) {}
  return { status: r.status, body: j };
}
// public/events.js: the list (956), the triggers panel (392), Delete (2440), the all-countries grant (489).
const listOf = async (base, mod) => ((await get(base, `/api/events/list?modPath=${encodeURIComponent(mod)}`)).body || {}).events || [];
const triggersOf = async (base, mod, id) => (await get(base, `/api/events/triggers?id=${encodeURIComponent(id)}&modPath=${encodeURIComponent(mod)}`)).body || {};
const del = (base, mod, eventId, fileName) => post(base, "/api/events/delete-definition", { modPath: mod, eventId, fileName: fileName || undefined });

// ── The Events page's own Save (as test-a-no-edit-save-writes-nothing.js drives it) ─────────────────────────────────────
async function pageSave(browser, base, mod, id) {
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
  const settle = async (quietMs = 500, maxMs = 20000) => {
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
    await page.goto(`${base}/events.html`, { waitUntil: "load" });
    await settle();
    await page.waitForFunction(() => document.getElementById("eventsListSearch") && document.querySelector("#eventsList .category-container"), null, { timeout: 30000 });
    await page.fill("#eventsListSearch", id);
    await page.waitForFunction((v) => [...document.querySelectorAll(".event-item-card .event-card-id")].some((e) => e.textContent.trim() === v), id, { timeout: 15000 });
    await page.evaluate((v) => { const c = [...document.querySelectorAll(".event-item-card")].find((e) => (e.querySelector(".event-card-id") || {}).textContent.trim() === v); if (c) c.click(); }, id);
    await page.waitForFunction((v) => `${document.getElementById("eventNamespace").value}.${document.getElementById("eventId").value}` === v, id, { timeout: 15000 });
    await settle();
    const before = posts.length;
    await page.evaluate(() => document.getElementById("saveEventBtn").click());
    const t0 = Date.now();
    const sent = () => posts.slice(before).find((p) => p.path === "/api/events/save" && p.status !== null);
    while (!sent() && Date.now() - t0 < 60000) await page.waitForTimeout(100);
    await page.waitForFunction(() => document.getElementById("saveEventBtn").textContent.trim() === "Save Event" && !document.getElementById("saveEventBtn").disabled, null, { timeout: 60000 }).catch(() => {});
    await settle();
    const s = sent();
    return { status: s ? s.status : null, answer: s ? s.answer : null, errors };
  } finally {
    await ctx.close();
  }
}

let owbRan = false;
(async () => {
  const live = await serve(createApp());
  const base = live.base;
  let browser = null;
  try {
    console.log("\n[0] the fixture as this test reads it");
    {
      const mod = mkMod("own-read");
      const got = [].concat(...Object.keys(FILES).filter((r) => r.startsWith("events/")).map((r) => idsOf(path.join(mod, ...r.split("/")))));
      rec("the test's own reader finds the seven events by their own ids", same(got, ALL_IDS), got);
    }

    console.log("\n[1] the Events list names each block by its own id");
    {
      const mod = mkMod("own-list");
      const ev = await listOf(base, mod);
      const ids = ev.map((e) => e.fullId);
      rec("⭐ the list holds ownid.3 (which fires ownid.2 above its own id line), and ownid.2 once", same(ids, ALL_IDS), ids);
      const e3 = ev.find((e) => e.fullId === "ownid.3");
      rec("…and ownid.3's card is its own event: its title and option", !!e3 && e3.title === "Three" && (e3.options || []).some((o) => o.name === "ownid.3.a"), e3 && { title: e3.title, options: e3.options });
    }

    console.log("\n[2] Mod Health's event index");
    {
      const mod = mkMod("own-health");
      const ids = scanEvents(mod).map((e) => e.id);
      rec("⭐ scanEvents indexes each block once by its own id (no ownid.2 twice for duplicate_id to report)", same(ids, ALL_IDS), ids);
    }

    console.log("\n[3] the triggers panel");
    {
      const mod = mkMod("own-triggers");
      const t = await triggersOf(base, mod, "ownid.2");
      const evs = (t.events || []).map((e) => e.event);
      rec("⭐ what fires ownid.2: ownid.3 (its log line fires it above its own id) and ownid.1", same(evs, ["ownid.1", "ownid.3"]), t);
    }

    console.log("\n[4] Delete ownid.2: only its own block goes");
    {
      const mod = mkMod("own-del2");
      const f = path.join(mod, "events", "ownid_events.txt");
      const b1 = blockOf(f, "ownid.1"), b3 = blockOf(f, "ownid.3");
      const r = await del(base, mod, "ownid.2", "ownid_events.txt");
      rec("the delete answers ok", r.status === 200 && !!(r.body && r.body.ok), r);
      const ids = idsOf(f);
      rec("⭐ ownid.3 and ownid.1 are still defined, ownid.2 is not", same(ids, ["ownid.1", "ownid.3"]), ids);
      rec("…and their blocks are byte-identical", read(f).includes(b3) && read(f).includes(b1));
    }

    console.log("\n[5] Delete ownid.3 (whose first `id =` is ownid.2's)");
    {
      const mod = mkMod("own-del3");
      const f = path.join(mod, "events", "ownid_events.txt");
      const b1 = blockOf(f, "ownid.1"), b2 = blockOf(f, "ownid.2");
      const r = await del(base, mod, "ownid.3", "ownid_events.txt");
      rec("⭐ the delete answers ok", r.status === 200 && !!(r.body && r.body.ok), r);
      const ids = idsOf(f);
      rec("…ownid.3 is gone and ownid.1, ownid.2 stay", same(ids, ["ownid.1", "ownid.2"]), ids);
      rec("…with their blocks byte-identical", read(f).includes(b1) && read(f).includes(b2));
    }

    console.log("\n[6] Delete ownlog.1 (a `#` inside the quoted log line above its id, in a file not named for its namespace)");
    {
      const mod = mkMod("own-dellog");
      const f = path.join(mod, "events", "own_logs.txt");
      const b2 = blockOf(f, "ownlog.2");
      const r = await del(base, mod, "ownlog.1", "own_logs.txt");
      rec("⭐ the delete finds the file that defines ownlog.1 and answers ok", r.status === 200 && !!(r.body && r.body.ok) && r.body.deletedFromFile === "own_logs.txt", r);
      const ids = idsOf(f);
      rec("…ownlog.1 is gone, ownlog.2 stays byte-identical", same(ids, ["ownlog.2"]) && read(f).includes(b2), ids);
      const t = read(f);
      rec("…and the CRLF file has no LF-only line break", !/(^|[^\r])\n/.test(t));
    }

    console.log("\n[7] the all-countries grant reads a state event's type from its own block");
    {
      const mod = mkMod("own-grant");
      const allFile = path.join(mod, "common", "on_actions", "zz_nova_all_countries.txt");
      const r4 = await post(base, "/api/history/set-startup-all", { itemId: "ownst.4", itemType: "event", active: true, eventDays: 0, eventHours: 0, modPath: mod });
      rec("⭐ granting the state event ownst.4 to every country is refused as a state_event (ownst.5 fires it on lines of their own first)",
        r4.status === 400 && /is a state_event/.test((r4.body && r4.body.error) || ""), r4);
      const written = fs.readdirSync(mod, { recursive: true }).filter((p) => /all_countries/i.test(String(p)));
      rec("…and nothing was written", written.length === 0, written);
      const r5 = await post(base, "/api/history/set-startup-all", { itemId: "ownst.5", itemType: "event", active: true, eventDays: 0, eventHours: 0, modPath: mod });
      rec("CONTROL: the country event ownst.5 is granted, into Nova's all-countries file", r5.status === 200 && !!(r5.body && r5.body.ok) && fs.existsSync(allFile) && /ownst\.5/.test(read(allFile)), r5);
    }

    console.log("\n[8] Save on the Events page");
    let chromium = null;
    try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
    if (!chromium) rec("playwright is here to drive the Events page (NOT RUN otherwise — that is not a pass)", false);
    else {
      browser = await chromium.launch();
      {
        const mod = mkMod("own-save2");
        const f = path.join(mod, "events", "ownid_events.txt");
        const b3 = blockOf(f, "ownid.3"), b1 = blockOf(f, "ownid.1");
        const s = await pageSave(browser, base, mod, "ownid.2");
        rec("the page saved ownid.2 and the save answered ok", s.status === 200 && !!(s.answer && s.answer.ok), s);
        const ids = idsOf(f);
        rec("⭐ the file still defines ownid.1, ownid.3 and ownid.2, each once", same(ids, ["ownid.1", "ownid.3", "ownid.2"]), ids);
        rec("⭐ …ownid.3's block is byte-identical (a Save of ownid.2 does not write over it)", read(f).includes(b3) && read(f).includes(b1));
        rec("…and ownid.2's block took nothing of ownid.3's (no log line of ownid.3 spliced into it)", !/ownid\.3/.test(blockOf(f, "ownid.2")), blockOf(f, "ownid.2"));
        // The option weights are read from the block too (extractOnDiskOptionAiChance): read from ownid.3's, ownid.2.a matched
        // nothing there and its own ai_chance lost its modifier.
        rec("⭐ …and ownid.2's option keeps its own ai_chance, modifier and all", /modifier = \{ factor = 2 has_war = yes \}/.test(blockOf(f, "ownid.2")), blockOf(f, "ownid.2"));
      }
      {
        const mod = mkMod("own-savelog");
        const dir = path.join(mod, "events");
        const filesBefore = sorted(fs.readdirSync(dir));
        const f = path.join(dir, "own_logs.txt");
        const b1 = blockOf(f, "ownlog.1");
        const s = await pageSave(browser, base, mod, "ownlog.2");
        rec("the page saved ownlog.2 and the save answered ok", s.status === 200 && !!(s.answer && s.answer.ok), s);
        rec("⭐ …into own_logs.txt, the file that defines it", !!(s.answer && s.answer.eventPath) && path.basename(s.answer.eventPath) === "own_logs.txt", s.answer);
        const filesAfter = sorted(fs.readdirSync(dir));
        rec("⭐ …and no second copy in a new file", JSON.stringify(filesAfter) === JSON.stringify(filesBefore), { filesBefore, filesAfter });
        rec("…own_logs.txt defines ownlog.1 and ownlog.2 once each, ownlog.1 byte-identical", same(idsOf(f), ["ownlog.1", "ownlog.2"]) && read(f).includes(b1), idsOf(f));
      }
    }

    console.log("\n[9] Old World Blues' own files, when installed (read-only, copied into the sandbox)");
    const OWB = "D:/SteamLibrary/steamapps/workshop/content/394360/2265420196";
    if (fs.existsSync(path.join(OWB, "events", "nf_brotherhood.txt")) && fs.existsSync(path.join(OWB, "events", "nf_white_legs.txt"))) {
      owbRan = true;
      const copy = (folder) => mkMod(folder, {
        "events/nf_brotherhood.txt": read(path.join(OWB, "events", "nf_brotherhood.txt")),
        "events/nf_white_legs.txt": read(path.join(OWB, "events", "nf_white_legs.txt")),
      });
      const mod = copy("owb-list");
      const ids = (await listOf(base, mod)).map((e) => e.fullId);
      const n = (id) => ids.filter((x) => x === id).length;
      const want = ["nf_brotherhood_expeditions.701", "nf_brotherhood_expeditions.702", "nf_brotherhood_expeditions.1306", "nf_brotherhood_expeditions.1307", "nf_brotherhood_expeditions.1308"];
      rec("⭐ the list holds .701, .702, .1306, .1307 and .1308 once each", want.every((id) => n(id) === 1), want.map((id) => `${id} x${n(id)}`));
      const mine = [].concat(idsOf(path.join(mod, "events", "nf_brotherhood.txt")), idsOf(path.join(mod, "events", "nf_white_legs.txt")));
      rec("…and the same ids as this test's own reader, block for block", same(ids, mine), { list: ids.length, mine: mine.length });
      const dupes = [...new Set(scanEvents(mod).map((e) => e.id).filter((id, i, a) => a.indexOf(id) !== i))];
      rec("Mod Health indexes no id of the two files twice", dupes.length === 0, dupes);
      {
        const m2 = copy("owb-del702");
        const f = path.join(m2, "events", "nf_brotherhood.txt");
        const b701 = blockOf(f, "nf_brotherhood_expeditions.701");
        const before = idsOf(f);
        const r = await del(base, m2, "nf_brotherhood_expeditions.702", "nf_brotherhood.txt");
        const after = idsOf(f);
        rec("⭐ deleting .702 takes .702 alone: .701's block stays byte-identical",
          r.status === 200 && after.length === before.length - 1 && !after.includes("nf_brotherhood_expeditions.702") && read(f).includes(b701), { status: r.status, body: r.body, before: before.length, after: after.length });
      }
      {
        const m3 = copy("owb-del701");
        const f = path.join(m3, "events", "nf_brotherhood.txt");
        const before = idsOf(f);
        const r = await del(base, m3, "nf_brotherhood_expeditions.701", "nf_brotherhood.txt");
        const after = idsOf(f);
        rec("⭐ deleting .701 works and takes .701 alone", r.status === 200 && after.length === before.length - 1 && !after.includes("nf_brotherhood_expeditions.701") && after.includes("nf_brotherhood_expeditions.702"), { status: r.status, body: r.body });
      }
      {
        const m4 = copy("owb-delwl14");
        const f = path.join(m4, "events", "nf_white_legs.txt");
        const before = idsOf(f);
        const r = await del(base, m4, "nf_whitelegs.14", "nf_white_legs.txt");
        const after = idsOf(f);
        rec("⭐ deleting nf_whitelegs.14 finds nf_white_legs.txt and takes .14 alone", r.status === 200 && after.length === before.length - 1 && !after.includes("nf_whitelegs.14"), { status: r.status, body: r.body });
      }
    } else console.log("  (Old World Blues is not installed here: its half is not run; the fixture half above is the guard)");
  } catch (e) {
    rec("HARNESS", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    await live.close();
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp */ }
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  const MIN = owbRan ? 32 : 26;
  if (checks < MIN) { console.log(`only ${checks} checks ran — expected at least ${MIN}`); process.exit(1); }
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exit(1); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
