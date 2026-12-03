// test-an-emptied-event-editor-saves-nothing.js — ⛔ #an-emptied-event-editor-says-so
//
// On a switch of the header's mod, the Event maker empties its editor (clearEventEditorForModSwitch) but left the status line as the
// event just left had it ("Loaded p2_ev.1!"), over an empty form. Save then went through: splitAiEventId fills two empty boxes in as
// custom_events.1, so a blank event custom_events.1, and a localisation file for it, were written into the mod now chosen, under
// "Successfully saved … and generated English localizations!". The check meant to stop it ("Namespace and Event ID are required.")
// came after the split, and never saw empty boxes.
// Now the status says what the Decisions, Spirit and Character makers say, and Save with both boxes empty writes nothing and says so.
// Pinned through public/events.js in headless Chromium: A's event opened, the header switched to B (no events of its own), Save.
// Every folder is this test's own mkdtemp sandbox, and the server listens on a port the system picks.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-emptied-event-editor-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game"), WS = path.join(SBX, "workshop");
for (const d of [APP, MODS, GAME, WS, path.join(SBX, "hoi4-user"), path.join(SBX, "home"), path.join(SBX, "Documents")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"), HOI4_USER_DIR: path.join(SBX, "hoi4-user"),
  NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS, HOI4_WORKSHOP_ROOT: WS, HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
{ const log = console.log; console.log = (...a) => { if (typeof a[0] === "string" && a[0].startsWith("[API REQUEST]")) return; log(...a); }; }
const { createApp } = require("./server.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  const said = ok || detail === undefined ? "" : (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700);
  console.log((ok ? "  ok   " : "  FAIL ") + label + (said ? "   " + said : ""));
  if (!ok) fails.push(label + (said ? "   -> " + said.slice(0, 400) : ""));
};
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, "utf8"); };
const mkMod = (folder, name, files) => {
  const dir = path.join(MODS, folder);
  const desc = `version="1.0"\nname="${name}"\nsupported_version="1.*"\n`;
  put(path.join(dir, "descriptor.mod"), desc);
  put(path.join(MODS, folder + ".mod"), desc + `path="${dir.replace(/\\/g, "/")}"\n`);
  for (const [rel, text] of Object.entries(files)) put(path.join(dir, ...rel.split("/")), text);
  return dir;
};
const A = mkMod("emptied_a", "Emptied A", {
  "events/p2_ev.txt": "add_namespace = p2_ev\n\ncountry_event = {\n\tid = p2_ev.1\n\ttitle = p2_ev.1.t\n\tdesc = p2_ev.1.d\n\tis_triggered_only = yes\n\toption = {\n\t\tname = p2_ev.1.a\n\t}\n}\n",
  "localisation/english/p2_ev_l_english.yml": '﻿l_english:\n p2_ev.1.t:0 "A\'s Event"\n p2_ev.1.d:0 "Only A has it."\n p2_ev.1.a:0 "Fine"\n',
});
const B = mkMod("emptied_b", "Emptied B", { "common/ideas/b_ideas.txt": "ideas = {\n}\n" });
// every file and folder under a mod, with each file's hash
const snap = (dir) => {
  const out = new Map();
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { out.set(path.relative(dir, p) + "/", "dir"); walk(p); } else out.set(path.relative(dir, p), crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex")); } };
  walk(dir); return out;
};
const changes = (a, b) => { const o = []; for (const [k, v] of a) if (!b.has(k)) o.push("-" + k); else if (b.get(k) !== v) o.push("~" + k); for (const k of b.keys()) if (!a.has(k)) o.push("+" + k); return o; };

(async () => {
  let chromium = null;
  try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
  if (!chromium) { rec("playwright is here to drive the page (SKIPPED otherwise — that is not a pass)", false); console.log(`\n${checks - fails.length}/${checks} checks passed`); process.exit(1); }
  const srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
  const base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
    await ctx.addInitScript((m) => {
      try {
        if (!localStorage.getItem("activeModPath")) localStorage.setItem("activeModPath", m);
        localStorage.setItem("nova_seen_welcome", "1"); localStorage.setItem("hoi4_help_dismissed", "1");
        localStorage.setItem("nova_startup_backup_warning_seen", "1"); sessionStorage.setItem("novaBackupWarnShown", "1");
      } catch (_) {}
      window.__said = [];
      window.nbAlert = (msg) => { window.__said.push(String(msg)); };
    }, A);
    await ctx.route("**/*", (route) => {
      const u = route.request().url();
      if (!u.startsWith(base + "/")) return route.abort();
      if (u.includes("/api/update-check")) return route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":false}' });
      return route.continue().catch(() => {});
    });
    const page = await ctx.newPage();
    const errors = [], posts = [];
    page.on("pageerror", (e) => errors.push(String((e && e.message) || e).slice(0, 200)));
    page.on("dialog", (d) => d.dismiss().catch(() => {}));
    page.on("request", (r) => { if (r.method() === "POST" && r.url().startsWith(base)) posts.push(r.url().slice(base.length).split("?")[0]); });
    await page.goto(`${base}/events.html`, { waitUntil: "load" });
    await page.waitForFunction(() => [...document.querySelectorAll(".category-title")].some((t) => /p2_ev\.txt/.test(t.textContent))
      || [...document.querySelectorAll(".event-item-card")].some((c) => /p2_ev\.1/.test(c.textContent)), null, { timeout: 60000 });
    await page.evaluate(() => {
      if ([...document.querySelectorAll(".event-item-card")].some((c) => /p2_ev\.1/.test(c.textContent))) return;
      const t = [...document.querySelectorAll(".category-title")].find((x) => /p2_ev\.txt/.test(x.textContent)); if (t) t.click();
    });
    await page.waitForFunction(() => [...document.querySelectorAll(".event-item-card")].some((c) => /p2_ev\.1/.test(c.textContent)), null, { timeout: 30000 });
    await page.evaluate(() => [...document.querySelectorAll(".event-item-card")].find((c) => /p2_ev\.1/.test(c.textContent)).click());
    await page.waitForFunction(() => document.getElementById("eventId").value === "1" && /Loaded p2_ev\.1/.test(document.getElementById("aiStatus").textContent), null, { timeout: 30000 });
    const state = () => page.evaluate(() => ({ status: document.getElementById("aiStatus").textContent, color: document.getElementById("aiStatus").style.color,
      ns: document.getElementById("eventNamespace").value, id: document.getElementById("eventId").value, title: document.getElementById("eventTitle").value }));
    rec("(the harness) A's event p2_ev.1 is open", (await state()).ns === "p2_ev", await state());

    // the header's mod switched to B
    const sw = await page.evaluate((want) => {
      const n = (p) => String(p || "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
      const sel = document.getElementById("headerModSelector");
      const o = sel && [...sel.options].find((x) => n(x.value) === want);
      if (!o) return false;
      sel.value = o.value; sel.dispatchEvent(new Event("change", { bubbles: true })); return true;
    }, B.replace(/\\/g, "/").toLowerCase());
    rec("(the harness) the header lists B and switched to it", sw);
    await page.waitForFunction(() => document.getElementById("eventNamespace").value === "" && document.getElementById("eventId").value === "", null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const s1 = await state();
    rec("⭐ the status says to pick an event, as the other makers do, not \"Loaded p2_ev.1!\"", s1.status === "Pick an event from the list, or create a new one." && /139,\s*148,\s*158|#8b949e/i.test(s1.color), s1);
    rec("…over an emptied editor", s1.ns === "" && s1.id === "" && s1.title === "", s1);

    const a0 = snap(A), b0 = snap(B);
    posts.length = 0;
    await page.evaluate(() => { window.__said.length = 0; });
    await page.click("#saveEventBtn");
    await page.waitForTimeout(2500);
    const said = await page.evaluate(() => window.__said.slice());
    rec("⭐ Save with no event open posts nothing", posts.length === 0, posts);
    rec("…and says why", said.length === 1 && said[0] === "Namespace and Event ID are required.", said);
    rec("⭐ B is byte-identical: no custom_events.txt, no localisation file", changes(b0, snap(B)).length === 0, changes(b0, snap(B)));
    rec("…and so is A", changes(a0, snap(A)).length === 0, changes(a0, snap(A)));
    rec("no page error", errors.length === 0, errors);
    await ctx.close();
  } catch (e) {
    rec("the test ran to its end", false, String((e && e.stack) || e).split("\n").slice(0, 4).join(" | "));
  } finally {
    try { await browser.close(); } catch (_) {}
    try { srv.closeAllConnections(); } catch (_) {}
    srv.close();
    try { fs.rmSync(SBX, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
