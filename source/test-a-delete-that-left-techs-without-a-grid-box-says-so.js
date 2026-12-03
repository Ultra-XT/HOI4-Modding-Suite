// ⛔ #a-delete-that-left-techs-without-a-grid-box-says-so — DELETE TAB SAYS SO WHEN THE TECHNOLOGIES IT MOVED GOT NO GRID BOX.
//
// delete-custom-folder moves a deleted tab's technologies into a tab the game has (#delete-tab-rehomes-into-a-missing-folder) and
// gives them grid boxes there through addGridboxesForNewTechs, which can decline ("folder has no gridbox to anchor on"). Since
// wave 4 the answer carries that reason as gridboxSkipped, but the page never read it: a delete that left the moved technologies
// without a grid box, which the game needs to draw a technology ("Found no grid box"), looked like a full success. Now the page
// says so, naming the tab they went to and the reason; a delete with nothing skipped says nothing, as before.
//
// Pinned through the real page (public/research.js in headless Chromium, on the installed base game, every request the page's
// own). The skip itself is the server's (its own tests make it); here the delete's real answer is taken from the server and given
// gridboxSkipped, so what is pinned is what the page does with it. The base game is only read; every folder written is this
// test's own mkdtemp sandbox.
"use strict";
const fs = require("fs");
const path = require("path");
const T = require("./testlib-research-tabs.js");

if (!fs.existsSync(path.join(T.GAME, "common", "technology_tags", "00_technology.txt"))) {
  console.log("SKIPPED — the base game is not installed here, so there is no research screen to delete a tab from");
  process.exit(0);
}
const S = T.sandbox("nova-delete-notice-");
const { createApp } = require("./server.js");
const C = T.checks("a delete that left techs without a grid box says so");
const SKIP_REASON = "folder has no gridbox to anchor on";

async function openPage(ctx, base) {
  const page = await ctx.newPage();
  const errors = [], posts = [];
  page.on("pageerror", (e) => errors.push(String((e && e.message) || e).slice(0, 200)));
  page.on("dialog", (d) => d.dismiss().catch(() => {}));
  page.on("request", (r) => {
    if (r.method() !== "POST" || !r.url().startsWith(base)) return;
    const p = { path: r.url().slice(base.length).split("?")[0], status: null, answer: null };
    posts.push(p);
    r.__p = p;
  });
  page.on("response", async (resp) => {
    const r = resp.request();
    if (r.__p) { try { r.__p.answer = await resp.json(); } catch (_) { r.__p.answer = null; } r.__p.status = resp.status(); }
  });
  await page.goto(`${base}/research.html`, { waitUntil: "load" });
  const tabs = () => page.$$eval(".folder-tab", (els) => els.map((e) => e.textContent.trim()));
  const said = () => page.evaluate(() => window.__said.slice());
  const waitFor = async (test, ms = 90000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { if (await test()) return true; await page.waitForTimeout(250); }
    return false;
  };
  const ready = await waitFor(async () => { const t = await tabs(); return t.includes("+ Custom Tab") && t.some((x) => /Engineering/.test(x)); });
  const createTab = async (name) => {
    const s0 = (await said()).length, p0 = posts.length;
    await page.evaluate(() => { const b = [...document.querySelectorAll(".folder-tab")].find((e) => e.textContent.trim() === "+ Custom Tab"); b.click(); });
    await page.fill("#customTabNameInput", name);
    await page.evaluate(() => document.getElementById("confirmCustomTabBtn").click());
    await waitFor(async () => (await said()).length > s0 && posts.slice(p0).every((p) => p.status !== null), 60000);
    await page.evaluate(() => { const m = document.getElementById("customTabModal"); if (m) m.style.display = "none"; });
    return { said: (await said()).slice(s0), posts: posts.slice(p0) };
  };
  // The tab's ✕, then the confirm's Delete; done when delete-custom-folder is answered and the strip is drawn again.
  const deleteTab = async (label) => {
    const s0 = (await said()).length, p0 = posts.length;
    const clicked = await page.evaluate((l) => {
      const t = [...document.querySelectorAll(".folder-tab")].find((e) => e.textContent.trim().startsWith(l));
      const x = t && t.querySelector(".delete-tab-btn");
      if (!x) return false;
      x.click();
      return true;
    }, label);
    const confirmed = clicked && await waitFor(async () => page.evaluate(() => !!document.getElementById("novaConfirmYes")), 10000);
    if (confirmed) {
      await page.evaluate(() => document.getElementById("novaConfirmYes").click());
      await waitFor(async () => posts.slice(p0).some((p) => p.path === "/api/research/delete-custom-folder" && p.status !== null), 60000);
      await waitFor(async () => !(await tabs()).some((t) => t.startsWith(label)), 10000);
      await page.waitForTimeout(500);
    }
    return { clicked, confirmed, said: (await said()).slice(s0), posts: posts.slice(p0) };
  };
  return { page, errors, posts, ready, tabs, said, createTab, deleteTab, close: () => page.close() };
}

(async () => {
  let chromium = null;
  try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
  if (!chromium) {
    C.rec("playwright is here to drive the page", false);
    C.finish();
    return;
  }
  const app = await T.startServer(createApp);
  const browser = await chromium.launch();
  try {
    const mod = T.makeMod(S.mods, "Delete Notice");
    const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
    await ctx.addInitScript((m) => {
      try {
        localStorage.setItem("activeModPath", m);
        localStorage.setItem("nova_seen_welcome", "1");
        localStorage.setItem("hoi4_help_dismissed", "1");
        localStorage.setItem("nova_startup_backup_warning_seen", "1");
        sessionStorage.setItem("novaBackupWarnShown", "1");
      } catch (_) {}
      window.__said = [];
      window.showNovaInfoModal = (title, body) => { window.__said.push({ title: String(title), body: String(body) }); };
    }, mod);
    await ctx.route("**/api/update-check**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":false}' }));
    // The delete's answer, as the server gives it; with `skip` on, as the server gives it when addGridboxesForNewTechs declined.
    let skip = false;
    await ctx.route("**/api/research/delete-custom-folder", async (route) => {
      const resp = await route.fetch();
      let body = null;
      try { body = await resp.json(); } catch (_) { body = null; }
      if (skip && body && body.ok) Object.assign(body, { rehomedTo: body.rehomedTo || "infantry_folder", rehomedGridboxes: 0, gridboxSkipped: SKIP_REASON });
      await route.fulfill({ response: resp, json: body });
    });
    const P = await openPage(ctx, app.base);
    C.rec("the research page draws the base game's tabs", P.ready, await P.tabs());

    console.log("1. A delete whose moved technologies got no grid box");
    const made = await P.createTab("Probe Notice One");
    C.rec("a tab is made", made.said.length === 1 && made.said[0].title === "Tab created", made.said);
    skip = true;
    const del = await P.deleteTab("Probe Notice One");
    const delPost = del.posts.find((p) => p.path === "/api/research/delete-custom-folder") || {};
    C.rec("✕ and Delete delete it, and the answer carries gridboxSkipped", del.confirmed && delPost.status === 200 && !!delPost.answer && delPost.answer.gridboxSkipped === SKIP_REASON, delPost);
    const note = del.said[0] || {};
    C.rec("⭐ the page says so: one message, after the delete", del.said.length === 1, del.said);
    C.rec("⭐ …saying the moved technologies have no grid box in the tab they went to, so the game may not draw them, and why",
      /grid ?box/i.test(note.body || "") && /may not draw/.test(note.body || "") && (note.body || "").includes(SKIP_REASON) && /Infantry|infantry_folder/.test(note.body || ""), note);
    C.rec("…and the tab is gone from the strip", !(await P.tabs()).some((t) => t.startsWith("Probe Notice One")), await P.tabs());

    console.log("\n2. CONTROL: a delete with nothing skipped says nothing, as before");
    skip = false;
    const made2 = await P.createTab("Probe Notice Two");
    C.rec("a second tab is made", made2.said.length === 1 && made2.said[0].title === "Tab created", made2.said);
    const del2 = await P.deleteTab("Probe Notice Two");
    const delPost2 = del2.posts.find((p) => p.path === "/api/research/delete-custom-folder") || {};
    C.rec("CONTROL: it is deleted, with no gridboxSkipped in the answer", del2.confirmed && delPost2.status === 200 && !!delPost2.answer && delPost2.answer.ok === true && !delPost2.answer.gridboxSkipped, delPost2);
    C.rec("CONTROL: …and the page says nothing", del2.said.length === 0, del2.said);
    C.rec("…with no script error on the page", P.errors.length === 0, P.errors);
    await P.close();
    await ctx.close();
  } catch (err) {
    C.rec("the harness ran to the end", false, err && err.stack ? err.stack.split("\n").slice(0, 6).join(" | ") : String(err));
  } finally {
    try { await browser.close(); } catch (_) {}
    await app.close();
    C.finish();
  }
})();
