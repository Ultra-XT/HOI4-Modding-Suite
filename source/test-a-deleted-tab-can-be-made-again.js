// ⛔ #a-deleted-tab-stays-taken — A RESEARCH TAB DELETED IN A SESSION CAN BE MADE AGAIN IN THAT SESSION.
//
// + Custom Tab refuses a name whose folder the game's layers already declare (#create-tab-takes-over-a-base-tab), on the page and
// before anything is uploaded, against gui-layout's allFolders as the page read it when it loaded. Deleting a tab never took its
// folder off that copy, so a tab that was on the strip when the page opened (made and saved in an earlier session), deleted and
// then made again under its own name, was refused with "That tab already exists … select it and use ✎ Edit Tab", about a tab that
// was no longer there, until the page was reloaded; the server would have made it, and 1.0.7 did. Delete Tab's other load-time
// fact, where a deleted tab's technologies go (gui-layout's rehomeFolder), went stale the same way. Now delete-custom-folder answers
// both as they are after the delete (stillDeclared, rehomeFolder), create-custom-folder answers rehomeFolder, and the page takes
// them; stillDeclared is computed by the same function as + Custom Tab's refusal on the server, researchFolderKeysDeclared.
//
// Pinned through the real page (public/research.js in headless Chromium, on the installed base game, every request the page's own)
// and through the server's answers. Every folder written is this test's own mkdtemp sandbox; the base game is only read.
"use strict";
const fs = require("fs");
const path = require("path");
const T = require("./testlib-research-tabs.js");

if (!fs.existsSync(path.join(T.GAME, "common", "technology_tags", "00_technology.txt"))) {
  console.log("SKIPPED — the base game is not installed here, so there is no research screen to make a tab on");
  process.exit(0);
}
const S = T.sandbox("nova-deleted-tab-again-");
const { createApp } = require("./server.js");
const { stripJsComments } = require("./testlib-strip-comments.js");
const C = T.checks("a deleted tab can be made again");

const read = (p) => { try { return fs.readFileSync(p, "utf8"); } catch (_) { return null; } };
const FOLDER = "probe_space_tech_folder";
const NAME = "Probe Space Tech";
// `text` without the brace block that opens at `start` (a technology_folders entry).
function withoutBlock(text, start) {
  let d = 0, e = text.indexOf("{", start);
  for (; e < text.length; e++) { if (text[e] === "{") d++; else if (text[e] === "}") { d--; if (!d) break; } }
  return text.slice(0, start) + text.slice(e + 1);
}

// One page on `mod`, in `ctx` (one browser profile, so its localStorage carries over to the next page as the app's does). Every
// POST and its answer is recorded, and every message the page gives (showNovaInfoModal, which nbAlert also calls) is recorded
// instead of drawn.
async function openPage(ctx, base) {
  const page = await ctx.newPage();
  const errors = [], posts = [];
  page.on("pageerror", (e) => errors.push(String((e && e.message) || e).slice(0, 200)));
  page.on("dialog", (d) => d.dismiss().catch(() => {}));
  page.on("request", (r) => {
    if (r.method() !== "POST" || !r.url().startsWith(base)) return;
    const p = { path: r.url().slice(base.length).split("?")[0], body: r.postData(), status: null, answer: null };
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
  // The strip is drawn once the game's tabs and the mod's custom ones are read.
  const waitFor = async (test, ms = 90000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { if (await test()) return true; await page.waitForTimeout(250); }
    return false;
  };
  const ready = await waitFor(async () => { const t = await tabs(); return t.includes("+ Custom Tab") && t.some((x) => /Engineering/.test(x)); });
  // + Custom Tab, typed the way a modder types it; done when the page has said something (made, refused or failed) and the
  // create-custom-folder it may have sent is answered.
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
    }
    return { clicked, confirmed, said: (await said()).slice(s0), posts: posts.slice(p0) };
  };
  return { page, errors, posts, ready, tabs, said, createTab, deleteTab, close: () => page.close() };
}

(async () => {
  let chromium = null;
  try { ({ chromium } = require("playwright")); } catch (_) { chromium = null; }
  if (!chromium) {
    // Without a browser the page cannot run, and that is not a pass.
    C.rec("playwright is here to drive the page", false);
    C.finish();
    return;
  }
  const app = await T.startServer(createApp);
  const browser = await chromium.launch();
  try {
    console.log("1. A tab made on the page, and saved, in an earlier session");
    const mod = T.makeMod(S.mods, "Delete Then Make Again");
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

    const A = await openPage(ctx, app.base);
    C.rec("the research page draws the base game's tabs", A.ready, await A.tabs());
    const made = await A.createTab(NAME);
    const madePost = made.posts.find((p) => p.path === "/api/research/create-custom-folder") || {};
    C.rec(`+ Custom Tab "${NAME}" is sent as a new tab and made`,
      madePost.status === 200 && !!madePost.answer && madePost.answer.ok === true && JSON.parse(madePost.body || "{}").create === true, madePost);
    C.rec("…and the page says it was made, and that the mod now has its own research screen (it had none)",
      made.said.length === 1 && made.said[0].title === "Tab created" && /own research screen \(countrytechtreeview\.gui\)/.test(made.said[0].body), made.said);
    // What Save Changes writes: save-batch puts the page's customTabs into editor_custom_tabs.json, as JSON.stringify(customTabs, null, 2).
    const held = await A.page.evaluate(() => window.customTabs);
    fs.writeFileSync(path.join(mod, "editor_custom_tabs.json"), JSON.stringify(held, null, 2), "utf8");
    C.rec("the page holds the new tab as one of the mod's own", Array.isArray(held) && held.some((t) => t.folder === FOLDER && !t.discovered), held);
    C.rec("…with no script error on the page", A.errors.length === 0, A.errors);
    await A.close();

    console.log("\n2. The next session: delete that tab, then make it again under the same name");
    const gl0 = await app.get("/api/research/gui-layout", { modPath: mod });
    C.rec("the folder list the page reads when it loads holds the tab's folder", (gl0.body.allFolders || []).includes(FOLDER), gl0.body.allFolders);
    const B = await openPage(ctx, app.base);
    C.rec("the strip shows the tab with its ✕", B.ready && (await B.tabs()).some((t) => t.startsWith(NAME) && /×/.test(t)), await B.tabs());
    const del = await B.deleteTab(NAME);
    const delPost = del.posts.find((p) => p.path === "/api/research/delete-custom-folder") || {};
    C.rec("✕ and Delete delete it", del.clicked && del.confirmed && delPost.status === 200 && !!delPost.answer && delPost.answer.ok === true, { del: { ...del, posts: undefined }, delPost });
    C.rec("…the answer says no layer declares the folder now, and where Delete Tab moves technologies now",
      !!delPost.answer && delPost.answer.stillDeclared === false && delPost.answer.rehomeFolder === "infantry_folder", delPost.answer);
    C.rec("…and the tab is gone from the strip", !(await B.tabs()).some((t) => t.startsWith(NAME)), await B.tabs());
    const again = await B.createTab(NAME);
    const againPost = again.posts.find((p) => p.path === "/api/research/create-custom-folder") || {};
    C.rec(`⭐ + Custom Tab "${NAME}" again is sent to the server, not refused on the page`, !!againPost.path, again);
    C.rec("⭐ …and the tab is made again", againPost.status === 200 && !!againPost.answer && againPost.answer.ok === true
      && again.said.length === 1 && again.said[0].title === "Tab created", { said: again.said, answer: againPost.answer });
    C.rec("…without saying the research screen was copied: the mod has its own since step 1", again.said.length === 1 && !/own research screen/.test(again.said[0].body), again.said);
    C.rec("…and it is on the strip again", (await B.tabs()).some((t) => t.startsWith(NAME)), await B.tabs());
    C.rec("…and declared in the mod again", T.technologyFolders(mod).has(FOLDER), [...T.technologyFolders(mod).keys()]);
    // ⭐ CONTROL: the refusal itself still works, for the tab made just now and for a tab the base game has.
    const third = await B.createTab(NAME);
    C.rec(`CONTROL: + Custom Tab "${NAME}" a third time is refused on the page, and nothing is sent`,
      third.posts.length === 0 && third.said.length === 1 && third.said[0].title === "That tab already exists", third);
    // Its words depend on whether the strip draws naval_folder: with Man the Guns ticked (the page's default) the strip's Naval tab
    // is mtgnavalfolder, and the refusal says naval_folder is taken but hidden (#a-taken-tab-name-the-page-does-not-draw, pinned by
    // test-a-taken-tab-name-says-what-the-page-can-do.js). This control is about the refusal itself.
    const naval = await B.createTab("Naval");
    C.rec("CONTROL: + Custom Tab \"Naval\" (the base game's naval_folder) is refused on the page, and nothing is sent",
      naval.posts.length === 0 && naval.said.length === 1 && ["That tab already exists", "That name is taken"].includes(naval.said[0].title)
        && naval.said[0].body.includes("“naval_folder”"), naval);
    C.rec("…with no script error on the page", B.errors.length === 0, B.errors);
    await B.close();
    await ctx.close();

    console.log("\n3. What the delete answers is what the server does next");
    const m3 = T.makeMod(S.mods, "Delete Answer Probe");
    let r = await app.post("/api/research/create-custom-folder", { folderKey: FOLDER, ledger: "army", tabDdsPath: "", modPath: m3, name: NAME, create: true });
    C.rec("a tab is made", r.status === 200 && r.body.ok === true, r.body);
    r = await app.post("/api/research/delete-custom-folder", { folderKey: FOLDER, modPath: m3 });
    const gl3 = await app.get("/api/research/gui-layout", { modPath: m3 });
    C.rec("deleted, it is answered as no longer declared, and gui-layout no longer lists it",
      r.status === 200 && r.body.stillDeclared === false && !(gl3.body.allFolders || []).includes(FOLDER), { answer: r.body, listed: (gl3.body.allFolders || []).includes(FOLDER) });
    r = await app.post("/api/research/create-custom-folder", { folderKey: FOLDER, ledger: "army", tabDdsPath: "", modPath: m3, name: NAME, create: true });
    C.rec("…and the server makes it again", r.status === 200 && r.body.ok === true, r.body);
    // ⭐ CONTROL: a folder still declared after the delete is answered so, and is still refused. Nova's file naming it twice is the
    // one way a Nova-made folder outlives its delete (removeTechnologyFolderDef takes the first entry).
    const zz = path.join(m3, "common", "technology_tags", "zz_nova_custom_folders.txt");
    const zzText = read(zz) || "";
    const at = zzText.search(new RegExp(`\\b${FOLDER}\\s*=\\s*\\{`));
    if (C.rec("Nova's file declares the folder", at !== -1, zzText)) {
      let d = 0, e = zzText.indexOf("{", at);
      for (; e < zzText.length; e++) { if (zzText[e] === "{") d++; else if (zzText[e] === "}") { d--; if (!d) break; } }
      const entry = zzText.slice(at, e + 1);
      fs.writeFileSync(zz, zzText.slice(0, e + 1) + "\n\t" + entry + zzText.slice(e + 1));
      r = await app.post("/api/research/delete-custom-folder", { folderKey: FOLDER, modPath: m3 });
      const gl3b = await app.get("/api/research/gui-layout", { modPath: m3 });
      C.rec("CONTROL: a folder Nova's file declares twice is answered as still declared after one delete, as gui-layout lists it",
        r.status === 200 && r.body.stillDeclared === true && (gl3b.body.allFolders || []).includes(FOLDER), { answer: r.body, listed: (gl3b.body.allFolders || []).includes(FOLDER) });
      r = await app.post("/api/research/create-custom-folder", { folderKey: FOLDER, ledger: "army", tabDdsPath: "", modPath: m3, name: NAME, create: true });
      C.rec("CONTROL: …and + Custom Tab is still refused it", r.status === 400 && /Edit Tab/.test(String(r.body.error || "")), r.body);
    }

    console.log("\n4. Where Delete Tab moves technologies follows a tab made in the session");
    // A mod whose technology_tags replace the base game's 00_technology.txt and declare no infantry_folder (Old World Blues' shape):
    // a tab the modder makes there called "Infantry" is infantry_folder, and is where a deleted tab's technologies go from then on.
    const m4 = T.makeMod(S.mods, "No Infantry Below");
    const VAN_TAGS = read(path.join(T.GAME, "common", "technology_tags", "00_technology.txt"));
    const inf = VAN_TAGS.search(/\binfantry_folder\s*=\s*\{/);
    C.rec("the base game declares infantry_folder in 00_technology.txt", inf !== -1);
    fs.mkdirSync(path.join(m4, "common", "technology_tags"), { recursive: true });
    fs.writeFileSync(path.join(m4, "common", "technology_tags", "00_technology.txt"), withoutBlock(VAN_TAGS, inf));
    const rf = async () => (await app.get("/api/research/gui-layout", { modPath: m4 })).body.rehomeFolder;
    C.rec("gui-layout: nowhere to move technologies", (await rf()) === "", await rf());
    r = await app.post("/api/research/create-custom-folder", { folderKey: "nova_probe_other_folder", ledger: "army", tabDdsPath: "", modPath: m4, name: "Probe Other", create: true });
    C.rec("CONTROL: another new tab there answers nowhere, as gui-layout does", r.status === 200 && r.body.rehomeFolder === "" && (await rf()) === "", r.body);
    r = await app.post("/api/research/create-custom-folder", { folderKey: "infantry_folder", ledger: "army", tabDdsPath: "", modPath: m4, name: "Infantry", create: true });
    const after = await rf();
    C.rec("+ Custom Tab \"Infantry\" there is made, and answers infantry_folder as where they go now, as gui-layout does",
      r.status === 200 && r.body.rehomeFolder === "infantry_folder" && after === "infantry_folder", { answer: r.body, gui: after });
    r = await app.post("/api/research/delete-custom-folder", { folderKey: "nova_probe_other_folder", modPath: m4 });
    C.rec("deleting the other tab answers the same, as gui-layout does", r.status === 200 && r.body.rehomeFolder === "infantry_folder" && (await rf()) === "infantry_folder", r.body);

    console.log("\n5. The page takes those answers; the server's refusal and its answer are one list");
    const RJS = stripJsComments(read(path.join(__dirname, "public", "research.js")));
    const del0 = RJS.indexOf('fetch("/api/research/delete-custom-folder"');
    const delOk = RJS.slice(del0, RJS.indexOf("customTabs = customTabs.filter(t => t.key !== tabKey);", del0));
    C.rec("Delete Tab drops the folder from the page's list only when the server says nothing declares it now",
      /if \(data\.stillDeclared === false && Array\.isArray\(guiAllFolders\)\) guiAllFolders = guiAllFolders\.filter\(\(f\) => f !== deletedFolder\);/.test(delOk), delOk.length);
    C.rec("…and takes where technologies go now", /if \(typeof data\.rehomeFolder === "string"\) guiRehomeFolder = data\.rehomeFolder;/.test(delOk));
    const cr0 = RJS.indexOf("JSON.stringify({ folderKey: folder, ledger, tabDdsPath, modPath, name, create: true })");
    const crOk = RJS.slice(cr0, RJS.indexOf("customTabs.push({ name, key, folder, layout, ledger });", cr0));
    C.rec("+ Custom Tab takes where technologies go now", /if \(typeof data\.rehomeFolder === "string"\) guiRehomeFolder = data\.rehomeFolder;/.test(crOk), crOk.length);
    const SJS = stripJsComments(read(path.join(__dirname, "server.js")));
    const cAt = SJS.indexOf('app.post("/api/research/create-custom-folder"'), dAt = SJS.indexOf('app.post("/api/research/delete-custom-folder"');
    const createSrc = SJS.slice(cAt, SJS.indexOf("app.post(", cAt + 10)), deleteSrc = SJS.slice(dAt, SJS.indexOf("app.post(", dAt + 10));
    C.rec("create-custom-folder refuses `create: true` on researchFolderKeysDeclared, and delete-custom-folder answers from it",
      /const declared = researchFolderKeysDeclared\(modRoot, gameRoot\);/.test(createSrc) && /stillDeclared = researchFolderKeysDeclared\(modRoot, resolveHoi4GameRoot\(\)\)\.includes\(folderKey\);/.test(deleteSrc));
  } catch (err) {
    C.rec("the harness ran to the end", false, err && err.stack ? err.stack.split("\n").slice(0, 6).join(" | ") : String(err));
  } finally {
    try { await browser.close(); } catch (_) {}
    await app.close();
    C.finish();
  }
})();
