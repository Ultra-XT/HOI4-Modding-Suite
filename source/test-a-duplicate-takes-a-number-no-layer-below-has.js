// ⛔ #duplicate-reuses-an-inherited-event-id — DUPLICATE (AND SAVE'S NUMBER FIX-UP) MINT AN ID THAT IS FREE IN THE GAME, AND A SAVE
// ONTO AN ID A LAYER BELOW ALREADY DEFINES SAYS SO.
//
// An add-on modder over Millennium Dawn duplicated their own arab_spring.2. The page offered arab_spring.3 ("Copy ready as
// arab_spring.3 … the original is untouched"), Save answered 200 with no note, and the add-on then defined arab_spring.3 a second
// time: Millennium Dawn's 00_arab_spring.txt already does, and the game keeps one event per id. uniqueEventLocalId counted only
// the mod's own events (/api/events/list without includeInherited), and /api/events/save never asked the layers below.
//
// Pinned here, in a sandbox of the test's own (a decoy game, a base mod, an add-on that depends on it):
//   1. GET /api/events/ids answers every id the game loads with the add-on — exactly the ids of the inherited list, which is the
//      picker's answer, so the two can never disagree — and the add-on's own list (what Duplicate used to count) does not;
//   2. the real Events page (public/events.js in headless Chromium): Duplicate offers the next number free across the whole load
//      order, and Save's fix-up of a non-numeric id does the same; and the base game's read-only files picked while either waits
//      for the ids leave its button locked, as the page's other write buttons are;
//   3. POST /api/events/save, with the body the page sends, onto an id the base mod or the base game defines answers a note
//      naming that file and the next free number — for a new event and for a rename — and no note for a free id, for the mod's
//      own id, or for an id whose only definition is in a file the mod's own file of that name hides (in any letter case).
// Every folder is in the test's own mkdtemp sandbox, and every request goes to this test's own server, on a port the system
// picks. Without playwright the page half cannot run, and the test fails rather than pass on the server half alone.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

// Every folder Nova reads or writes is this test's own, set BEFORE server.js loads, which reads them as it loads.
const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-dup-free-id-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), USER = path.join(SBX, "hoi4-user");
const STEAM = path.join(SBX, "steam", "steamapps");
const GAME = path.join(STEAM, "common", "Hearts of Iron IV");
const WS = path.join(STEAM, "workshop", "content", "394360");
for (const d of [APP, MODS, USER, GAME, WS, path.join(SBX, "home"), path.join(SBX, "Documents")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: USER, NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"),
  HOI4_MODS_ROOT: MODS, HOI4_WORKSHOP_ROOT: WS, HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
const { createApp } = require("./server.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 500)));
  if (!ok) fails.push(label);
};
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, "utf8"); };
const fwd = (p) => p.replace(/\\/g, "/");
const event = (id) => `country_event = {\n\tid = ${id}\n\ttitle = ${id}.t\n\tdesc = ${id}.d\n\tis_triggered_only = yes\n\toption = { name = ${id}.a }\n}\n`;
const eventsFile = (ns, nums) => `add_namespace = ${ns}\n\n` + nums.map((n) => event(`${ns}.${n}`)).join("\n");

// ── the fixture: what each layer defines, and the numbers the test expects are derived from these lists ─────────────────────
const BASE_NUMS = [0, 1, 3, 4, 5, 6, 7, 8, 9];   // the base mod's dupns events: a gap at 2, which the add-on owns
const OWN_NUMS = [2];
const GAME_NUMS = [1, 2, 3];                    // the base game's vgame events
const freeAfter = (...lists) => Math.max(...lists.flat()) + 1;   // uniqueEventLocalId: the namespace's highest number + 1

fs.writeFileSync(path.join(GAME, "hoi4.exe"), "not really an exe");
put(path.join(GAME, "events", "vgame_events.txt"), eventsFile("vgame", GAME_NUMS));

const BASE = path.join(MODS, "dupbase");
put(path.join(BASE, "descriptor.mod"), 'version="1.0"\nname="Dup Base"\nsupported_version="1.*"\n');
put(path.join(MODS, "dupbase.mod"), `version="1.0"\nname="Dup Base"\nsupported_version="1.*"\npath="${fwd(BASE)}"\n`);
put(path.join(BASE, "events", "00_dupns.txt"), eventsFile("dupns", BASE_NUMS));
// A file the add-on's own file of the SAME name replaces wholesale, and one it hides by a name differing only in letter case.
put(path.join(BASE, "events", "same_name.txt"), eventsFile("shadowns", [1]));
put(path.join(BASE, "events", "Case_Name.txt"), eventsFile("casens", [1]));

const ADDON = path.join(MODS, "dupaddon");
const dep = 'dependencies={\n\t"Dup Base"\n}\n';
put(path.join(ADDON, "descriptor.mod"), `version="1.0"\nname="Dup Addon"\n${dep}supported_version="1.*"\n`);
put(path.join(MODS, "dupaddon.mod"), `version="1.0"\nname="Dup Addon"\n${dep}supported_version="1.*"\npath="${fwd(ADDON)}"\n`);
put(path.join(ADDON, "events", "dupns_own.txt"), eventsFile("dupns", OWN_NUMS));
put(path.join(ADDON, "events", "same_name.txt"), eventsFile("shadowns", [50]));
put(path.join(ADDON, "events", "case_name.txt"), eventsFile("casens", [50]));
put(path.join(ADDON, "localisation", "english", "dupaddon_l_english.yml"),
  "﻿l_english:\n dupns.2.t:0 \"Own two\"\n dupns.2.d:0 \"Own two desc\"\n dupns.2.a:0 \"OK\"\n");

// The body public/events.js's Save handler sends (its fetch("/api/events/save") call): a new event carries no previousEventId.
const saveBody = (namespace, id, extra) => Object.assign({
  modPath: ADDON, namespace, id: String(id), type: "country_event", title: `Saved ${namespace}.${id}`, description: "A description.",
  picture: "GFX_report_event_generic_read_write", triggeredOnly: "yes", hidden: "no", fireOnce: "no", major: "no", mtthDays: 0,
  trigger: "", immediate: "", after: "", timeoutDays: 0,
  options: [{ name: `${namespace}.${id}.a`, title: "OK", script: "", aiChance: null, trigger: "" }],
}, extra || {});

let server = null, browser = null;
(async () => {
  try {
    server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
    const BASEURL = "http://127.0.0.1:" + server.address().port;
    const getJson = (u) => fetch(BASEURL + u).then((r) => r.json());
    const save = (body) => fetch(BASEURL + "/api/events/save", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(async (r) => ({ status: r.status, d: await r.json().catch(() => ({})) }));
    const A = encodeURIComponent(ADDON);

    console.log("\n1. the ids of the whole load order, and only those");
    const own = ((await getJson(`/api/events/list?modPath=${A}`)).events || []).map((e) => e.fullId);
    const inherited = ((await getJson(`/api/events/list?modPath=${A}&includeInherited=1`)).events || []).map((e) => e.fullId);
    const idsAnswer = await getJson(`/api/events/ids?modPath=${A}`);
    const ids = Array.isArray(idsAnswer.ids) ? idsAnswer.ids : [];
    rec("(control) the add-on's own list, what Duplicate counted, does not hold the base mod's dupns.3",
      own.includes("dupns.2") && !own.includes("dupns.3"), own);
    rec("(control) the inherited list does hold it, and the base game's vgame.1", inherited.includes("dupns.3") && inherited.includes("vgame.1"), inherited);
    rec("GET /api/events/ids answers ids", ids.length > 0, idsAnswer);
    rec("…exactly the inherited list's ids (the picker's answer), no more and no fewer",
      ids.length === new Set(inherited).size && inherited.every((x) => ids.includes(x)), { ids: [...ids].sort(), inherited: [...new Set(inherited)].sort() });
    rec("…which leaves out an event in a base file the add-on's own file of that name replaces", !ids.includes("shadowns.1") && ids.includes("shadowns.50"), ids.filter((x) => /^shadowns\./.test(x)));

    console.log("\n2. the real Events page mints a number free in the game");
    const pageSaved = [];   // the dupns numbers the page's own save wrote, which the notes below count as taken
    let chromium = null;
    try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
    if (!chromium) rec("playwright is here to drive the page (SKIPPED otherwise — that is not a pass)", false);
    else {
      browser = await chromium.launch();
      const openEvents = async () => {
        const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
        await ctx.addInitScript((mod) => { try { localStorage.setItem("activeModPath", mod); sessionStorage.setItem("novaBackupWarnShown", "1"); } catch (_) {} }, ADDON);
        await ctx.route("**/api/update-check", (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":false}' }));
        const page = await ctx.newPage();
        const errors = [];
        page.on("pageerror", (e) => errors.push(String((e && e.message) || e).slice(0, 200)));
        page.on("dialog", (d) => d.dismiss().catch(() => {}));
        await page.goto(BASEURL + "/events.html", { waitUntil: "load" });
        return { ctx, page, errors };
      };
      const field = (page, id) => page.evaluate((i) => (document.getElementById(i) || {}).value || "", id);

      // Duplicate: open the add-on's dupns.2 (filtering the sidebar opens its folder), then press ⧉ Duplicate.
      {
        const { ctx, page, errors } = await openEvents();
        await page.waitForFunction(() => document.getElementById("eventsListSearch") && document.querySelector("#eventsList .category-container"), null, { timeout: 30000 }).catch(() => {});
        await page.fill("#eventsListSearch", "dupns.2");
        await page.waitForFunction(() => [...document.querySelectorAll(".event-item-card .event-card-id")].some((e) => e.textContent.trim() === "dupns.2"), null, { timeout: 15000 }).catch(() => {});
        await page.evaluate(() => { const c = [...document.querySelectorAll(".event-item-card")].find((e) => (e.querySelector(".event-card-id") || {}).textContent.trim() === "dupns.2"); if (c) c.click(); });
        await page.waitForFunction(() => document.getElementById("eventId").value === "2" && document.getElementById("eventNamespace").value === "dupns", null, { timeout: 15000 }).catch(() => {});
        rec("(the page opened the add-on's dupns.2)", (await field(page, "eventNamespace")) === "dupns" && (await field(page, "eventId")) === "2",
          { ns: await field(page, "eventNamespace"), id: await field(page, "eventId"), errors });
        await page.evaluate(() => document.getElementById("duplicateEventBtn").click());
        await page.waitForFunction(() => document.getElementById("eventId").value !== "2", null, { timeout: 30000 }).catch(() => {});
        const copyId = await field(page, "eventId");
        const want = String(freeAfter(BASE_NUMS, OWN_NUMS));
        rec(`Duplicate offers dupns.${want}: the next number free across the base mod and the add-on`, copyId === want, { copyId, want, errors });
        rec("…not a number the base mod already defines (counting the add-on alone gave dupns.3)", !BASE_NUMS.includes(Number(copyId)), copyId);
        const said = await page.evaluate(() => ((document.getElementById("novaInfoModalOverlay") || {}).innerText || ""));
        rec("…and the confirmation names that copy", said.includes(`dupns.${copyId}`), said.slice(0, 300));
        rec("…with the button back to itself", await page.evaluate(() => { const b = document.getElementById("duplicateEventBtn"); return !b.disabled && /Duplicate/.test(b.textContent); }), null);
        await ctx.close();
      }

      // Save's fix-up: a new event (id new_event_<n>) in namespace dupns is saved under the next free number, not under 3.
      {
        const { ctx, page, errors } = await openEvents();
        const sent = [];
        page.on("request", (r) => { if (r.method() === "POST" && /\/api\/events\/save$/.test(r.url())) { try { sent.push(JSON.parse(r.postData() || "{}")); } catch (_) {} } });
        await page.waitForFunction(() => document.querySelector("#eventsList .category-container"), null, { timeout: 30000 }).catch(() => {});
        await page.evaluate(() => document.getElementById("newEventBtn").click());
        await page.waitForFunction(() => /^new_event_/.test(document.getElementById("eventId").value), null, { timeout: 10000 }).catch(() => {});
        await page.fill("#eventNamespace", "dupns");
        await page.evaluate(() => document.getElementById("saveEventBtn").click());
        for (let i = 0; i < 150 && !sent.length; i++) await page.waitForTimeout(100);
        await page.waitForFunction(() => document.getElementById("saveEventBtn").textContent === "Save Event" && !document.getElementById("saveEventBtn").disabled, null, { timeout: 30000 }).catch(() => {});
        const want = String(freeAfter(BASE_NUMS, OWN_NUMS));
        rec(`Save turns a new event's id into dupns.${want}, free across the load order`, sent.length === 1 && sent[0].namespace === "dupns" && sent[0].id === want,
          { sent: sent.map((b) => b.namespace + "." + b.id), errors });
        for (const b of sent) if (b.namespace === "dupns" && /^\d+$/.test(String(b.id))) pageSaved.push(Number(b.id));
        const onDisk = fs.readFileSync(path.join(ADDON, "events", "dupns_own.txt"), "utf8") + (fs.existsSync(path.join(ADDON, "events", "dupns.txt")) ? fs.readFileSync(path.join(ADDON, "events", "dupns.txt"), "utf8") : "");
        rec("…and that is the id written, with no second dupns.3 in the add-on", new RegExp(`id = dupns\\.${want}\\b`).test(onDisk) && !/id = dupns\.3\b/.test(onDisk), onDisk.slice(0, 600));
        await ctx.close();
      }

      // A mod switch while Duplicate, or Save's fix-up, waits for the ids. The base game's files are read-only here ("Allow editing
      // vanilla game files" is off), so picking them locks the page's write buttons. The lock passes over a button that is already
      // disabled, and the wait ended by enabling its own, which was then left open on the base game's files. The ids answer is held
      // here until the switch has happened. Either way nothing is sent and no copy is made, since the switch clears the form.
      const WRITE_BTNS = ((/const EV_WRITE_BTN_IDS = \[([^\]]*)\]/.exec(fs.readFileSync(path.join(__dirname, "public", "events.js"), "utf8")) || [])[1] || "")
        .split(",").map((s) => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean);   // the buttons the page's lock covers
      const raceAgainstASwitch = async (btnId, start) => {
        const { ctx, page, errors } = await openEvents();
        let release = () => {}, asked = false;
        const held = new Promise((r) => { release = r; });
        await ctx.route("**/api/events/ids**", async (r) => { asked = true; await held; try { await r.continue(); } catch (_) {} });
        const sent = [];
        page.on("request", (r) => { if (r.method() === "POST" && /\/api\/events\/save$/.test(r.url())) sent.push(r.url()); });
        await page.waitForFunction(() => document.getElementById("eventsListSearch") && document.querySelector("#eventsList .category-container"), null, { timeout: 30000 }).catch(() => {});
        await start(page);
        for (let i = 0; i < 100 && !asked; i++) await page.waitForTimeout(100);
        const switched = await page.evaluate(() => {
          const sel = document.getElementById("headerModSelector");
          const o = sel && [...sel.options].find((x) => x.dataset.vanilla === "1");
          if (!o) return false;
          sel.value = o.value; sel.dispatchEvent(new Event("change"));
          return true;
        });
        await page.waitForTimeout(500);
        const lockOf = (ids) => page.evaluate((list) => list.map((id) => {
          const b = document.getElementById(id);
          return b ? { id, disabled: b.disabled, locked: b.dataset.vanillaLocked === "1" } : { id, missing: true };
        }), ids);
        const others = (await lockOf(WRITE_BTNS.filter((id) => id !== btnId))).filter((b) => !b.missing);
        release();
        await page.waitForTimeout(1000);
        const [mine] = await lockOf([btnId]);
        const form = await page.evaluate(() => ({ ns: document.getElementById("eventNamespace").value, id: document.getElementById("eventId").value }));
        await ctx.close();
        return { asked, switched, others, mine, form, sent, errors };
      };
      {
        const r = await raceAgainstASwitch("duplicateEventBtn", async (page) => {
          await page.fill("#eventsListSearch", "dupns.2");
          await page.waitForFunction(() => [...document.querySelectorAll(".event-item-card .event-card-id")].some((e) => e.textContent.trim() === "dupns.2"), null, { timeout: 15000 }).catch(() => {});
          await page.evaluate(() => { const c = [...document.querySelectorAll(".event-item-card")].find((e) => (e.querySelector(".event-card-id") || {}).textContent.trim() === "dupns.2"); if (c) c.click(); });
          await page.waitForFunction(() => document.getElementById("eventId").value === "2", null, { timeout: 15000 }).catch(() => {});
          await page.evaluate(() => document.getElementById("duplicateEventBtn").click());
        });
        rec(`(Duplicate was waiting for the ids when the base game's files were picked, which locked the other write buttons of ${WRITE_BTNS.join(", ")})`,
          r.asked && r.switched && r.others.length >= 2 && r.others.every((b) => b.disabled && b.locked), r);
        rec("⭐ …and once its wait ends, Duplicate is locked as well, not handed back open", !!r.mine && r.mine.disabled === true && r.mine.locked === true, r.mine);
        rec("…with no copy made for the mod the page left", r.form.id === "", r.form);
      }
      {
        const r = await raceAgainstASwitch("saveEventBtn", async (page) => {
          await page.evaluate(() => document.getElementById("newEventBtn").click());
          await page.waitForFunction(() => /^new_event_/.test(document.getElementById("eventId").value), null, { timeout: 10000 }).catch(() => {});
          await page.evaluate(() => document.getElementById("saveEventBtn").click());
        });
        rec("(Save's fix-up was waiting for the ids when the base game's files were picked, which locked the other write buttons)",
          r.asked && r.switched && r.others.length >= 2 && r.others.every((b) => b.disabled && b.locked), r);
        rec("⭐ …and once its wait ends, Save is locked as well", !!r.mine && r.mine.disabled === true && r.mine.locked === true, r.mine);
        rec("…and nothing was sent to save", r.sent.length === 0, r.sent);
      }
    }

    console.log("\n3. a save onto an id a layer below defines says so, naming the file");
    const noted = (r) => String((r && r.d && r.d.refWarning) || "");
    const r1 = await save(saveBody("dupns", 3));
    rec("a new event dupns.3 (the base mod's) saves", r1.status === 200 && r1.d.ok === true, r1);
    const freeNow = freeAfter(BASE_NUMS, OWN_NUMS, pageSaved);   // the page's save above took one
    rec("…with a note naming the base mod's file", /dupns\.3 is already an event in Dup Base \(events\/00_dupns\.txt\)/.test(noted(r1)), noted(r1));
    rec(`…and the next free number, dupns.${freeNow}`, noted(r1).includes(`dupns.${freeNow} is free`), noted(r1));
    const r2 = await save(saveBody("vgame", 2));
    rec("a new event vgame.2 (the base game's) is noted as the base game's", r2.status === 200 && /vgame\.2 is already an event in the base game \(events\/vgame_events\.txt\)/.test(noted(r2)), noted(r2));
    rec(`…free: vgame.${freeAfter(GAME_NUMS)}`, noted(r2).includes(`vgame.${freeAfter(GAME_NUMS)} is free`), noted(r2));
    const r3 = await save(saveBody("dupns", 40));
    rec("an id no layer defines (dupns.40) gets no such note", r3.status === 200 && !/already an event/.test(noted(r3)), noted(r3));
    const r4 = await save(saveBody("dupns", 2, { title: "Own two, edited" }));
    rec("re-saving the add-on's own dupns.2 gets none", r4.status === 200 && !/already an event/.test(noted(r4)), noted(r4));
    const r5 = await save(saveBody("dupns", 4, { previousEventId: "dupns.40" }));
    rec("a rename of dupns.40 onto the base mod's dupns.4 is noted too", r5.status === 200 && r5.d.renamedFrom === "dupns.40"
      && /dupns\.4 is already an event in Dup Base \(events\/00_dupns\.txt\)/.test(noted(r5)), { renamedFrom: r5.d.renamedFrom, note: noted(r5) });
    const r6 = await save(saveBody("shadowns", 1));
    rec("an id defined only in a base file the add-on's same-named file replaces is no clash", r6.status === 200 && !/already an event/.test(noted(r6)), noted(r6));
    const r7 = await save(saveBody("casens", 1));
    rec("…nor one in a base file the add-on's file hides by a name differing only in letter case", r7.status === 200 && !/already an event/.test(noted(r7)), noted(r7));

    console.log(`\n=== duplicate takes a number no layer below has: ${checks - fails.length}/${checks} ===`);
    if (fails.length) { fails.forEach((f) => console.log("   FAILED: " + f)); process.exitCode = 1; }
    if (checks < 20) { console.log(`   only ${checks} checks ran`); process.exitCode = 1; }
  } catch (e) {
    console.error("HARNESS ERROR", e && e.stack ? e.stack.split("\n").slice(0, 8).join("\n") : e);
    process.exitCode = 1;
  } finally {
    try { if (browser) await browser.close(); } catch (_) {}
    try { if (server) { server.closeAllConnections(); server.close(); } } catch (_) {}
    try { fs.rmSync(SBX, { recursive: true, force: true }); } catch (_) {}
  }
})();
