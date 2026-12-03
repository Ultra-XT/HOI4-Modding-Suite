// ⛔ #event-picture-repick-does-nothing — A PICTURE PICKED A SECOND TIME IS UPLOADED A SECOND TIME, ON EVERY PAGE THAT UPLOADS ONE.
//
// Chromium fires no `change` when a file input is given the file it already holds. The Decisions page clears its picker after
// every upload, success or failure, and says why (public/decisions.js); the Events page never did, and neither did the spirit
// picture (ideas.js), the tech icon (research.js) or the company icon (mio-editor.js). So picking the same picture again — to
// retry after a failed conversion, or to give the next event the same art — sent nothing and said nothing, and on the Events page
// the line under the picture still read the earlier "Successfully converted to DDS & .gfx generated!", from an upload made for
// another event.
//
// Here headless Chromium opens each page that uploads a picture, against this test's own server, with the upload request
// answered by the test (nothing is converted or written): the picture is picked three times, the same file each time; the
// first answer is a failure and the next a success, so the picker is seen cleared after both. On the Events page the upload line
// then goes back to its resting text when another event is loaded, and when New Event is pressed.
// The pages are DERIVED: every public/*.js that sends /api/upload-gfx must be in PICKERS below, driven or excused with a reason
// the test re-checks, so a new upload site cannot be added without being held to this. Every folder is in this test's mkdtemp
// sandbox; the server listens on a port the system picks.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-repick-"));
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
const { maskJsComments } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 500)));
  if (!ok) fails.push(label);
};
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, "utf8"); };
const PUB = path.join(__dirname, "public");
const code = (f) => maskJsComments(fs.readFileSync(path.join(PUB, f), "utf8"));

// ── every page that uploads a picture: driven in the browser, or excused with a reason checked below ──────────────────────
const PICKERS = {
  "events.js":      { page: "events.html", input: "#eventPictureUpload" },
  "decisions.js":   { page: "decisions.html", input: "#decisionPictureUpload" },   // the fix next door, held to it as well
  "ideas.js":       { page: "ideas.html", input: "#ideaPictureUpload" },
  "mio-editor.js":  { page: "ideas.html?mode=designers", input: "#mioPicUpload" },  // the company editor, mounted in company mode
  "research.js":    { page: "research.html", input: "#techIconUpload" },          // (its tab-icon field is a form field, sent on Create)
  "characters.js":  { excused: "its opener clears the picker before the file dialog opens (triggerPortraitUpload)",
                      still: () => /function triggerPortraitUpload\([^)]*\)\s*\{[^}]*portraitFileInput\.value\s*=\s*""\s*;[^}]*portraitFileInput\.click\(\)/.test(code("characters.js")) },
  "app.js":         { excused: "the focus page clears its picker in a finally, on every path (focusIconUploadInput)",
                      still: () => /finally\s*\{\s*focusIconUploadInput\.value\s*=\s*""\s*;\s*\}/.test(code("app.js")) },
};

const MOD = path.join(MODS, "picmod");
put(path.join(MOD, "descriptor.mod"), 'version="1.0"\nname="Pic Mod"\nsupported_version="1.*"\n');
put(path.join(MODS, "picmod.mod"), `version="1.0"\nname="Pic Mod"\nsupported_version="1.*"\npath="${MOD.replace(/\\/g, "/")}"\n`);
put(path.join(MOD, "events", "picns.txt"), "add_namespace = picns\n\n" + [1, 2].map((n) =>
  `country_event = {\n\tid = picns.${n}\n\ttitle = picns.${n}.t\n\tdesc = picns.${n}.d\n\tis_triggered_only = yes\n\toption = { name = picns.${n}.a }\n}\n`).join("\n"));
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "not really an exe");
const PNG = path.join(SBX, "red.png");
fs.writeFileSync(PNG, Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c4944415408d763f8cfc000000301010018dd8db00000000049454e44ae426082", "hex"));
// The Events page's upload line at rest, as events.html ships it.
const IDLE = ((/<span id="uploadStatus"[^>]*>([^<]*)<\/span>/.exec(fs.readFileSync(path.join(PUB, "events.html"), "utf8")) || [])[1] || "").trim();

/** Resolves once nothing the page asked for has been out for `quietMs` (its listeners are wired by then). */
function quiet(page, quietMs = 800, maxMs = 8000) {
  return new Promise((resolve) => {
    const out = new Set();
    let last = Date.now();
    const on = (r) => { out.add(r); last = Date.now(); };
    const off = (r) => { out.delete(r); last = Date.now(); };
    page.on("request", on); page.on("requestfinished", off); page.on("requestfailed", off);
    const t0 = Date.now();
    const tick = setInterval(() => {
      if ((out.size === 0 && Date.now() - last >= quietMs) || Date.now() - t0 > maxMs) {
        clearInterval(tick);
        page.off("request", on); page.off("requestfinished", off); page.off("requestfailed", off);
        resolve(out.size === 0);
      }
    }, 100);
  });
}

let server = null, browser = null;
(async () => {
  try {
    console.log("\n0. the pages are every one that uploads a picture");
    const senders = fs.readdirSync(PUB).filter((f) => f.endsWith(".js") && /fetch\(\s*["'`]\/api\/upload-gfx["'`]/.test(code(f))).sort();
    rec(`(${senders.length} public/*.js send /api/upload-gfx: ${senders.join(", ")})`, senders.length >= 5, senders);
    const unlisted = senders.filter((f) => !PICKERS[f]);
    rec("every one of them is in PICKERS — a new upload site is held to this too", unlisted.length === 0, unlisted);
    const stale = Object.keys(PICKERS).filter((f) => !senders.includes(f));
    rec("…and PICKERS names none that no longer uploads", stale.length === 0, stale);
    for (const [f, p] of Object.entries(PICKERS)) if (p.excused) rec(`${f} is excused because ${p.excused} — and it still does`, !!p.still(), f);

    let chromium = null;
    try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
    if (!chromium) { rec("playwright is here to drive the pages (without it nothing below ran — that is not a pass)", false); process.exitCode = 1; return; }

    server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
    const BASEURL = "http://127.0.0.1:" + server.address().port;
    browser = await chromium.launch();

    for (const [file, p] of Object.entries(PICKERS)) {
      if (p.excused) continue;
      console.log(`\n${file} — ${p.page}, ${p.input}`);
      const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
      await ctx.addInitScript((mod) => { try { localStorage.setItem("activeModPath", mod); sessionStorage.setItem("novaBackupWarnShown", "1"); } catch (_) {} }, MOD);
      await ctx.route("**/api/update-check", (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":false}' }));
      const uploads = [];
      // The upload is answered here: a failure first, then a success, in the shape /api/upload-gfx answers. Nothing is written.
      await ctx.route("**/api/upload-gfx", (r) => {
        uploads.push(r.request().method());
        const body = uploads.length === 1 ? { error: "This test refuses the first picture." } : { success: true, spriteName: "GFX_repick_test", ddsPath: "", overwrote: false };
        return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
      });
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(String((e && e.message) || e).slice(0, 160)));
      page.on("dialog", (d) => d.dismiss().catch(() => {}));
      const settled = quiet(page);
      await page.goto(BASEURL + "/" + p.page, { waitUntil: "load" });
      await settled;
      const there = await page.waitForSelector(p.input, { state: "attached", timeout: 20000 }).then(() => true, () => false);
      rec(`(the page has ${p.input})`, there, errors);
      if (!there) { await ctx.close(); continue; }
      const pick = async (n) => {
        await page.setInputFiles(p.input, PNG);
        for (let i = 0; i < 80 && uploads.length < n; i++) await page.waitForTimeout(100);
        await page.waitForTimeout(250);   // the page's answer to the reply lands before the next pick
        return uploads.length;
      };
      rec("the first pick sends the picture", (await pick(1)) === 1, { uploads: uploads.length, errors });
      rec("⭐ the same picture picked again after a failed upload is sent again", (await pick(2)) === 2, { uploads: uploads.length, errors });
      rec("⭐ …and again after a successful one", (await pick(3)) === 3, { uploads: uploads.length, errors });
      rec("…the picker is left empty for the next pick", (await page.evaluate((s) => document.querySelector(s).value, p.input)) === "", null);

      if (file === "events.js") {
        // The upload line belongs to the event it was made for: another event, and New Event, put it back to rest.
        const status = () => page.evaluate(() => ((document.getElementById("uploadStatus") || {}).textContent || "").trim());
        rec("(the upload line says the last upload worked)", /Successfully converted/.test(await status()), await status());
        rec(`(events.html's resting text was read: "${IDLE}")`, IDLE.length > 10, IDLE);
        await page.fill("#eventsListSearch", "picns.2");
        await page.waitForFunction(() => [...document.querySelectorAll(".event-item-card .event-card-id")].some((e) => e.textContent.trim() === "picns.2"), null, { timeout: 15000 }).catch(() => {});
        await page.evaluate(() => { const c = [...document.querySelectorAll(".event-item-card")].find((e) => (e.querySelector(".event-card-id") || {}).textContent.trim() === "picns.2"); if (c) c.click(); });
        await page.waitForFunction(() => document.getElementById("eventId").value === "2", null, { timeout: 15000 }).catch(() => {});
        rec("(another event, picns.2, is loaded)", (await page.evaluate(() => document.getElementById("eventId").value)) === "2", errors);
        rec("⭐ loading another event puts the upload line back to rest", (await status()) === IDLE, await status());
        await pick(4);
        rec("(an upload for this event says it worked)", uploads.length === 4 && /Successfully converted/.test(await status()), { uploads: uploads.length, status: await status() });
        // The upload changed the picture box, so New Event first asks whether to discard that, as it should; say yes.
        await page.evaluate(() => document.getElementById("newEventBtn").click());
        await page.waitForFunction(() => /^new_event_/.test(document.getElementById("eventId").value)
          || [...document.querySelectorAll("button")].some((b) => /\(discard\)/.test(b.textContent)), null, { timeout: 10000 }).catch(() => {});
        await page.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => /\(discard\)/.test(x.textContent)); if (b) b.click(); });
        await page.waitForFunction(() => /^new_event_/.test(document.getElementById("eventId").value), null, { timeout: 10000 }).catch(() => {});
        rec("(New Event made a fresh draft)", /^new_event_/.test(await page.evaluate(() => document.getElementById("eventId").value)), null);
        rec("⭐ …and so does New Event", (await status()) === IDLE, await status());
      }
      rec("(no script error on the page)", errors.length === 0, errors);
      await ctx.close();
    }

    console.log(`\n=== the same picture picked twice is sent twice: ${checks - fails.length}/${checks} ===`);
    if (fails.length) { fails.forEach((f) => console.log("   FAILED: " + f)); process.exitCode = 1; }
    if (checks < 30) { console.log(`   only ${checks} checks ran`); process.exitCode = 1; }
  } catch (e) {
    console.error("HARNESS ERROR", e && e.stack ? e.stack.split("\n").slice(0, 8).join("\n") : e);
    process.exitCode = 1;
  } finally {
    try { if (browser) await browser.close(); } catch (_) {}
    try { if (server) { server.closeAllConnections(); server.close(); } } catch (_) {}
    try { fs.rmSync(SBX, { recursive: true, force: true }); } catch (_) {}
  }
})();
