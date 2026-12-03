// ⛔ #a-shared-tree-dialog-says-what-it-changes #back-to-generic-waits-for-save #a-tree-from-below-offers-a-copy — THE FOCUS PAGE'S
// 🔗 SHARED TREE, "+ NEW TREE > 🌐 GENERIC TREE" AND "USE YOUR OWN COPY", USED THE WAY A MODDER USES THEM, EVERY WRITE BYTE-CHECKED.
//
// DESIGN-v2 C3, C4, C5 and the info card of C6, on an add-on over a Millennium Dawn-shaped mod (testlib-a-country-view-fixture.js;
// the dependency a LOCAL mod, a folder a write that got past the page WOULD reach), headless Chromium on index.html:
//   A. the add-on has no tree of its own: the card says to search for the country. The 🌐 generic tree is the dependency's: the
//      banner says why it cannot be saved and offers "Use your own copy in your mod"; its 🔗 dialog says what each shared tree
//      reaches, and offers nothing that writes. The copy: the add-on gets the dependency's file byte for byte, and nothing else.
//   B. 🔗 on the add-on's copy: Unlink takes out exactly its line; Link asks first when the server warns (Cancel writes nothing),
//      and then adds exactly its line. Only the add-on's copy of the generic tree changes.
//   C. Bhutan's view: Link of a shared tree the generic tree does not link gives Bhutan its own tree and links it THERE, never in
//      the generic tree. Nepal's view: Unlink opens the confirm saying so; Cancel writes nothing.
//   D. Bhutan's own tree, + New Tree: "🌐 Generic tree" shows the tree Bhutan will start with and writes nothing; Keep its own tree,
//      an edit, take it back; Save gives the own tree back: only its country block changes, and it is listed under the trees no
//      country starts with.
//   E. Bhutan's own tree again: the confirm gives back the same file, which names Bhutan again.
//   F. A shared focus's card says what is true.
// Without playwright or its Chromium it says SKIPPED.
"use strict";
let chromium;
try { ({ chromium } = require("playwright")); } catch (_) {
  console.log("⚠ SKIPPED — playwright is not installed here: no page was driven, so neither the 🔗 dialog nor going back to the generic tree was checked");
  process.exit(0);
}
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { makeCountryViewFixture } = require("./testlib-a-country-view-fixture.js");
const FX = makeCountryViewFixture({ dependencyIn: "mods" });
// a shared tree of the add-on's own whose first focus needs a focus no tree has: the server warns before it is linked
const NEEDS = "SH_needs";
fs.mkdirSync(path.join(FX.ADDON, "common", "national_focus"), { recursive: true });
fs.writeFileSync(path.join(FX.ADDON, "common", "national_focus", "my_shared.txt"),
  `shared_focus = {\r\n\tid = ${NEEDS}\r\n\tprerequisite = { focus = nowhere_focus }\r\n\tx = 9\r\n\ty = 4\r\n\tcost = 5\r\n}\r\n`);
// this test's own app data (inside its temp folder), before server.js decides where backups and caches go
const APPDATA = path.join(FX.ROOT, "appdata");
fs.mkdirSync(APPDATA, { recursive: true });
process.env.APPDATA = APPDATA;
process.env.XDG_CONFIG_HOME = APPDATA;
const { createApp } = require("./server.js");
const FTP = require("./public/focus-tree-picker.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  // one line each: the runner shows a failing file's last twelve lines
  const why = ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).replace(/\s+/g, " ").slice(0, 900);
  console.log((ok ? "  ok   " : "  FAIL ") + label + why);
  if (!ok) fails.push(label + why);
};
const same = (a, b) => !!a && !!b && path.resolve(String(a)).toLowerCase() === path.resolve(String(b)).toLowerCase();
const NF = (dir, name) => path.join(dir, "common", "national_focus", name);
const GENERIC_REL = path.relative(FX.DEP, FX.files.generic).replace(/\\/g, "/");
const MINE = path.join(FX.ADDON, ...GENERIC_REL.split("/"));     // the add-on's copy of the generic tree, once made
const OWN = NF(FX.ADDON, "BHU_focus.txt");
const rel = (p) => path.relative(FX.ROOT, p);
const read = (p) => fs.readFileSync(p, "utf8");

/** Every file under the fixture but its app data: bytes and modification time. */
function snapshot() {
  const out = new Map();
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (p === APPDATA) continue;
      if (e.isDirectory()) walk(p);
      else out.set(path.relative(FX.ROOT, p), crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex") + "@" + fs.statSync(p).mtimeMs);
    }
  };
  walk(FX.ROOT);
  return out;
}
function changesBetween(a, b) {
  const out = [];
  for (const [k, v] of a) if (!b.has(k)) out.push("removed " + k); else if (b.get(k) !== v) out.push("changed " + k);
  for (const k of b.keys()) if (!a.has(k)) out.push("added " + k);
  return out.sort();
}
/** A tree's text with its country block taken out (balanced braces; the fixture has no braces in comments or strings). */
function withoutCountryBlock(text) {
  const m = /\n\tcountry\s*=\s*\{/.exec(text);
  if (!m) return text;
  let depth = 0, i = m.index + m[0].length - 1;
  for (; i < text.length; i++) { if (text[i] === "{") depth++; else if (text[i] === "}" && --depth === 0) break; }
  return text.slice(0, m.index) + text.slice(i + 1);
}
const countryBlockOf = (text) => { const w = withoutCountryBlock(text); return text.length === w.length ? "" : text.slice(text.indexOf("\n\tcountry") + 1, text.indexOf("\n\tcountry") + 1 + text.length - w.length); };

(async () => {
  let srv = null, browser = null;
  try {
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    try { browser = await chromium.launch(); } catch (e) {
      console.log("⚠ SKIPPED — playwright's Chromium would not start here: no page was driven, so neither the 🔗 dialog nor going back to the generic tree was checked (" + String(e && e.message || e).split("\n")[0] + ")");
      return;
    }
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
    await ctx.addInitScript((mod) => {
      try {
        if (!sessionStorage.getItem("stGuard")) {
          localStorage.setItem("activeModPath", mod);
          localStorage.setItem("nova_seen_welcome", "1");
          localStorage.setItem("hoi4_help_dismissed", "1");
          sessionStorage.setItem("novaBackupWarnShown", "1");
          sessionStorage.setItem("stGuard", "1");
        }
      } catch (_) {}
    }, FX.ADDON);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e && e.message || e).slice(0, 300)));
    page.on("dialog", (d) => { errors.push("a native dialog: " + d.message().slice(0, 200)); d.dismiss().catch(() => {}); });
    // every write the page asks for (a POST that is not a read), and the dry runs of a link with what the server answered
    const posts = [], dryRuns = [];
    const inFlight = new Set();
    let lastNet = Date.now();
    page.on("request", (r) => {
      inFlight.add(r);
      lastNet = Date.now();
      if (r.method() !== "POST") return;
      const p = r.url().split("?")[0].replace(base, "");
      if (/^\/api\/(load|icons\/batch|focus\/restore-base-icons)$/.test(p)) return;
      let body = {};
      try { body = JSON.parse(r.postData() || "{}"); } catch (_) { body = { unreadable: true }; }
      if (body.dryRun === true) return;
      posts.push({ p, body });
    });
    page.on("response", async (res) => {
      const r = res.request();
      if (r.method() !== "POST" || !/\/api\/focus\/shared-connection$/.test(r.url())) return;
      let body = {};
      try { body = JSON.parse(r.postData() || "{}"); } catch (_) {}
      if (body.dryRun === true) dryRuns.push({ body, answer: await res.json().catch(() => null) });
    });
    const done = (r) => { inFlight.delete(r); lastNet = Date.now(); };
    page.on("requestfinished", done);
    page.on("requestfailed", done);
    const settle = async (quietMs = 600, maxMs = 60000) => {
      const t0 = Date.now();
      for (;;) {
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))).catch(() => {});
        const busy = await page.evaluate(() => !!(loadInFlight || saveInFlight || heldRollbackRunning || giveOwnTreeOpening || renderFocusQueued || copyIntoModInFlight || focusTreeListFetch)).catch(() => false);
        if (!busy && inFlight.size === 0 && Date.now() - lastNet >= quietMs) return true;
        if (Date.now() - t0 > maxMs) return false;
        await page.waitForTimeout(100);
      }
    };
    const view = () => page.evaluate(() => {
      const b = document.getElementById("treeViewBanner");
      return {
        key: loadedTreeEntry && loadedTreeEntry.key, kind: loadedTreeEntry && loadedTreeEntry.kind, countryView: countryView ? countryView.tag : "",
        readOnly: loadedTreeReadOnly || "", file: loadedPath, dirty, pending: pendingUnassign ? pendingUnassign.tag : "",
        status: document.getElementById("statusText").textContent,
        banner: b && !b.hidden ? b.innerText.replace(/\s+/g, " ").trim() : "", bannerClass: b ? b.className : "",
        save: document.getElementById("saveBtn").disabled ? "disabled" : "enabled",
      };
    });
    const pick = async (text, keyPrefix) => {
      const box = page.locator("#countryTreeSelect");
      await box.click();
      await box.fill(text);
      await page.keyboard.press("Enter");
      await page.waitForFunction((k) => !loadInFlight && loadedTreeEntry && String(loadedTreeEntry.key).startsWith(k), keyPrefix, { timeout: 60000 });
      await page.evaluate(() => { try { NovaCombo.close(); } catch (_) {} document.getElementById("countryTreeSelect").blur(); });
      await page.waitForFunction(() => !sharedWaitingForList && (!countryView || countryViewSharedCounts), null, { timeout: 60000 }).catch(() => {});
      await settle();
      return view();
    };
    /** Open the 🔗 Shared tree dialog and wait until it has read what it shows. */
    const openShared = async () => {
      await page.click("#sharedFocusToolbarGroup [data-sf-manage]");
      await page.waitForFunction(() => { const o = document.getElementById("sfManagerOverlay"); return !!o && !o.querySelector(".sf-dialog-wait"); }, null, { timeout: 60000 });
      return page.evaluate(() => {
        const o = document.getElementById("sfManagerOverlay");
        const t = (s) => { const x = o.querySelector(s); return x ? x.textContent.replace(/\s+/g, " ").trim() : ""; };
        return {
          title: t("#sfManagerTitle"), intro: t("[data-sf-intro]"), held: t("[data-sf-held]"), copy: !!o.querySelector("[data-sf-copy]"),
          headings: [...o.querySelectorAll(".sf-dialog-heading")].map((h) => h.textContent.trim()),
          rows: [...o.querySelectorAll("[data-sf-root]")].map((r) => ({ id: r.getAttribute("data-sf-root"), name: (r.querySelector(".sf-dialog-row-name") || {}).textContent || "", reach: (r.querySelector(".sf-dialog-row-reach") || {}).textContent || "", disabled: !!(r.querySelector("[data-sf-disable]") || {}).disabled })),
          options: [...o.querySelectorAll("#sfAddSelect option")].map((x) => ({ id: x.value, text: x.textContent })),
          linkDisabled: !!(o.querySelector("[data-sf-add]") || {}).disabled,
        };
      });
    };
    const closeShared = () => page.evaluate(() => { const x = document.querySelector("#sfManagerOverlay [data-sf-x]"); if (x) x.click(); });
    const confirmText = () => page.evaluate(() => { const o = document.getElementById("novaConfirmModalOverlay"); return o ? o.innerText.replace(/\s+/g, " ").trim() : ""; });
    const waitConfirm = () => page.waitForSelector("#novaConfirmModalOverlay", { timeout: 30000 });
    const giveOwnText = async () => {
      await page.waitForFunction(() => document.getElementById("giveOwnTreeDialog").open, null, { timeout: 20000 });
      await page.waitForFunction(() => !document.getElementById("giveOwnTreeApplyBtn").disabled || /cannot|could not/i.test(document.getElementById("giveOwnTreeBody").textContent), null, { timeout: 60000 });
      return page.evaluate(() => document.getElementById("giveOwnTreeDialog").innerText.replace(/\s+/g, " ").trim());
    };
    const listNow = async () => (await (await fetch(`${base}/api/focus/tree-list?modPath=${encodeURIComponent(FX.ADDON)}`)).json());
    const posted = (from) => posts.slice(from).map((x) => x.p);

    await page.goto(base + "/index.html", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => typeof focusTreeList !== "undefined" && focusTreeList && focusTreeList.countries && !loadInFlight, null, { timeout: 120000 });
    await settle(1200);

    console.log("\nA. the add-on, with no tree of its own");
    const card = await page.evaluate(() => { const o = document.getElementById("emptyTreeOverlay"); return o ? o.innerText.replace(/\s+/g, " ").trim() : ""; });
    rec("the card says the mod has no tree of its own, and to search for the country: Nova gives it its own tree when it is edited",
      /Your mod has no focus tree of its own yet/.test(card) && /Search for your country in the box above — Nova gives it its own tree when you edit it\./.test(card), card);
    await page.evaluate(() => { for (const d of document.querySelectorAll("dialog[open]")) d.close(); });
    const list0 = await listNow();
    const gen0 = list0.generic[0];
    const usedBy0 = gen0.usedBy;
    let disk = snapshot();
    let v = await pick("Generic tree", "generic:");
    rec("(the harness) the 🌐 generic tree opens, from the dependency, read-only here", same(v.file, FX.files.generic) && /depends on/.test(v.readOnly), v);
    rec("the banner says why it cannot be saved here, from the start, in the server's words", v.banner.startsWith(FTP.readOnlyWords(gen0.readOnly)) && /tree-view-banner--held/.test(v.bannerClass), v.banner);
    const copyBtn = await page.evaluate(() => { const b = document.querySelector("#treeViewBanner [data-copy-into-mod]"); return b ? b.textContent : ""; });
    rec("…and offers \"Use your own copy in your mod\", saying what it does", copyBtn === "Use your own copy in your mod" && v.banner.includes(`Nova copies ${gen0.fileName} into My Addon, at the same place (${gen0.relPath}).`), { copyBtn, banner: v.banner });
    let d = await openShared();
    const gw = FTP.sharedTreeDialogWords(Object.assign({ key: `generic:${gen0.treeId}|${gen0.relPath}` }, gen0), { list: list0, countryView: false, modName: "My Addon" });
    rec("🔗 Shared tree: \"Linked to the generic tree: offered to the N countries that use it; each shared tree's own conditions decide…\"", d.headings[0] === gw.heading && d.title === gw.title, { headings: d.headings, want: gw.heading });
    const reach0 = await (await fetch(`${base}/api/focus/shared-reach?${new URLSearchParams({ modPath: FX.ADDON, relPath: gen0.relPath, treeId: gen0.treeId })}`)).json();
    const nameOfTag = (t) => (list0.countries.find((c) => c.tag === t) || {}).name || t;
    rec("…every shared tree it links is a row, saying what it reaches of them", d.rows.length === gen0.links.length && d.rows.every((r) => r.reach === FTP.reachOfWords(reach0.roots.find((x) => x.rootId === r.id), nameOfTag)), d.rows);
    rec("…Benelux Union reaches Belgium, of them all", (d.rows.find((r) => r.id === "SH_bel") || {}).reach === "reaches 1 of them (Belgium)", d.rows.find((r) => r.id === "SH_bel"));
    rec("…why it cannot link or unlink here, and the copy offered", /can't be changed here/.test(d.held) && /Linking and unlinking would change that file/.test(d.held) && d.copy, { held: d.held, copy: d.copy });
    rec("…its Unlink and Link disabled", d.rows.length > 0 && d.rows.every((r) => r.disabled) && d.linkDisabled, { rows: d.rows.map((r) => r.disabled), link: d.linkDisabled });
    await closeShared();
    await settle();
    rec("nothing written by looking", changesBetween(disk, snapshot()).length === 0, changesBetween(disk, snapshot()));
    let p0 = posts.length;
    const depBytes = fs.readFileSync(FX.files.generic);
    await page.click("#treeViewBanner [data-copy-into-mod]");
    await page.waitForFunction((f) => !loadInFlight && !copyIntoModInFlight && loadedPath && loadedPath.replace(/\\/g, "/").toLowerCase() === f, MINE.replace(/\\/g, "/").toLowerCase(), { timeout: 60000 });
    await settle();
    v = await view();
    let changed = changesBetween(disk, snapshot());
    rec("Use your own copy: the add-on gets the dependency's file at the same place, byte for byte, and nothing else changes",
      changed.length === 1 && changed[0] === "added " + rel(MINE) && fs.readFileSync(MINE).equals(depBytes), changed);
    rec("…asked once, of the working mod, for that relative path", posted(p0).join() === "/api/focus/copy-into-mod" && same(posts[p0].body.modPath, FX.ADDON) && posts[p0].body.relPath === gen0.relPath, posts.slice(p0));
    rec("…the page on the add-on's copy, editable: no banner, saying where the copy is", same(v.file, MINE) && !v.readOnly && !v.banner && v.status === FTP.readOnlyBannerWords(gen0, gen0.readOnly, { canCopy: true, modName: "My Addon" }).done, v);
    const list1 = await listNow();
    rec("…and the list's 🌐 generic tree is the add-on's now", same(list1.generic[0].file, MINE) && !list1.generic[0].readOnly && list1.generic[0].usedBy === usedBy0, list1.generic[0]);

    console.log("\nB. 🔗 on the add-on's copy of the generic tree");
    d = await openShared();
    rec("(the harness) its Unlink and Link can be pressed now", d.rows.length > 0 && !d.rows.some((r) => r.disabled) && !d.held, d);
    disk = snapshot();
    let before = read(MINE);
    p0 = posts.length;
    await page.click('#sfManagerOverlay [data-sf-disable="SH_flag"]');
    await settle();
    v = await view();
    changed = changesBetween(disk, snapshot());
    rec("Unlink SH_flag: only the add-on's copy changes", changed.length === 1 && changed[0] === "changed " + rel(MINE), changed);
    rec("…and in it only that line goes", read(MINE) === before.replace(/^\tshared_focus = SH_flag\r\n/m, "") && /\tshared_focus = SH_flag\r\n/.test(before), read(MINE));
    rec("…saying every country that uses the generic tree loses it, and a country given its own tree before is not changed",
      v.status === FTP.sharedLinkDoneWords(gw, "SH_flag (1 focus)", false, usedBy0), { status: v.status, want: FTP.sharedLinkDoneWords(gw, "SH_flag (1 focus)", false, usedBy0) });
    rec("…one write, to the open file", posted(p0).join() === "/api/focus/shared-connection" && posts[p0].body.relPath === gen0.relPath && posts[p0].body.enabled === false, posts.slice(p0));
    d = await openShared();
    rec("(the harness) the add-on's own shared tree can be linked", d.options.some((o) => o.id === NEEDS), d.options);
    disk = snapshot();
    before = read(MINE);
    p0 = posts.length;
    let dr0 = dryRuns.length;
    await page.selectOption("#sfAddSelect", NEEDS);
    await page.click("#sfManagerOverlay [data-sf-add]");
    await waitConfirm();
    let asked = await confirmText();
    await settle();
    const warned = dryRuns.slice(dr0).map((x) => x.answer && x.answer.warnings).find((w) => Array.isArray(w) && w.length) || [];
    rec("Link of a shared tree whose first focus needs one this tree lacks: asked first, with the server's warning", warned.length > 0 && /^Link this shared tree\?/.test(asked) && warned.every((w) => asked.includes(w)) && /Link it$/.test(asked), { asked, warned });
    rec("…the question asked of the server wrote nothing", changesBetween(disk, snapshot()).length === 0 && posts.length === p0, changesBetween(disk, snapshot()));
    await page.waitForTimeout(600);   // the write-note surface shows a note 60 ms after a reply
    const infoOverQuestion = await page.evaluate(() => { const o = document.getElementById("novaInfoModalOverlay"); return o ? o.innerText.replace(/\s+/g, " ").trim() : ""; });
    rec("…and no \"Saved — with a note\" over the question (the dry run saved nothing)", !infoOverQuestion, infoOverQuestion);
    await page.click('#novaConfirmModalOverlay [data-act="cancel"]');
    await settle();
    v = await view();
    rec("Cancel: nothing written, and it says so", changesBetween(disk, snapshot()).length === 0 && posts.length === p0 && v.status === `${NEEDS} (1 focus) was not linked: nothing was written.`, { status: v.status, changed: changesBetween(disk, snapshot()) });
    await openShared();
    await page.selectOption("#sfAddSelect", NEEDS);
    await page.click("#sfManagerOverlay [data-sf-add]");
    await waitConfirm();
    await page.click('#novaConfirmModalOverlay [data-act="ok"]');
    await settle();
    v = await view();
    changed = changesBetween(disk, snapshot());
    rec("Link it: only the add-on's copy changes", changed.length === 1 && changed[0] === "changed " + rel(MINE), changed);
    rec("…and in it only its line comes", read(MINE).replace(new RegExp(`^\\tshared_focus = ${NEEDS}\\r\\n`, "m"), "") === before && read(MINE) !== before, read(MINE));
    rec("…saying so", v.status === FTP.sharedLinkDoneWords(gw, `${NEEDS} (1 focus)`, true, usedBy0), v.status);
    await page.waitForTimeout(600);
    const infoAfterYes = await page.evaluate(() => { const o = document.getElementById("novaInfoModalOverlay"); return o ? o.innerText.replace(/\s+/g, " ").trim() : ""; });
    rec("…and the warning the modder said yes to does not come again as \"Saved — with a note\"", !infoAfterYes, infoAfterYes);
    const genCopy = fs.readFileSync(MINE);

    console.log("\nC. Bhutan's view: a link lands in Bhutan's own tree, never the generic one");
    v = await pick("Bhutan (BHU)", "country:BHU");
    rec("(the harness) Bhutan's view of the add-on's generic tree", v.countryView === "BHU" && same(v.file, MINE), v);
    d = await openShared();
    rec("🔗: \"Linked to Bhutan's tree\", and that a link or unlink first gives Bhutan its own tree", d.headings[0] === "Linked to Bhutan's tree"
      && /Linking or unlinking a shared tree here first gives Bhutan its own tree, and changes only that one/.test(d.intro), { headings: d.headings, intro: d.intro });
    rec("…each linked shared tree saying whether it reaches Bhutan", d.rows.length > 0 && d.rows.every((r) => /^(reaches|may reach|does not reach) Bhutan/.test(r.reach)), d.rows);
    rec("(the harness) SH_flag, which the generic tree no longer links, can be linked", d.options.some((o) => o.id === "SH_flag"), d.options);
    disk = snapshot();
    p0 = posts.length;
    await page.selectOption("#sfAddSelect", "SH_flag");
    await page.click("#sfManagerOverlay [data-sf-add]");
    const confirm1 = await giveOwnText();
    rec("Link opens \"Give Bhutan (BHU) its own tree?\", saying the link goes to Bhutan's own tree and the generic tree stays as it is",
      /^Give Bhutan \(BHU\) its own tree\?/.test(confirm1) && confirm1.includes("🔗 Then Nova links SH_flag (1 focus) to Bhutan's own tree, as you asked. The generic tree does not link it, and stays as it is."), confirm1);
    rec("…nothing written yet", changesBetween(disk, snapshot()).length === 0, changesBetween(disk, snapshot()));
    await page.click("#giveOwnTreeApplyBtn");
    await page.waitForFunction(() => !document.getElementById("giveOwnTreeDialog").open && !loadInFlight && loadedTreeEntry && loadedTreeEntry.kind === "own", null, { timeout: 60000 });
    await settle(1000);
    v = await view();
    changed = changesBetween(disk, snapshot());
    rec("Bhutan's own tree is in the add-on, and it links SH_flag", fs.existsSync(OWN) && /^\tshared_focus = SH_flag\r?$/m.test(read(OWN)), fs.existsSync(OWN) ? read(OWN).split(/\r?\n/).filter((l) => /shared_focus/.test(l)) : "no file");
    rec("…the generic tree, the dependency and the game untouched: every change is a file added to the add-on",
      fs.readFileSync(MINE).equals(genCopy) && changed.length > 0 && changed.every((c) => c.startsWith("added " + rel(FX.ADDON) + path.sep)) && changed.includes("added " + rel(OWN)), changed);
    rec("…the split, then one link, of Bhutan's own tree", posted(p0).join() === "/api/focus/country-own-tree,/api/focus/shared-connection"
      && posts[p0 + 1].body.relPath === "common/national_focus/BHU_focus.txt" && posts[p0 + 1].body.sharedId === "SH_flag" && posts[p0 + 1].body.enabled === true, posts.slice(p0));
    rec("…the page on it, saying both", v.key === "country:BHU" && v.kind === "own" && same(v.file, OWN) && /^Bhutan now has its own tree in BHU_focus\.txt\. Linked SH_flag/.test(v.status), v);
    v = await pick("Nepal (NEP)", "country:NEP");
    d = await openShared();
    disk = snapshot();
    p0 = posts.length;
    await page.click('#sfManagerOverlay [data-sf-disable="SH_bel"]');
    const confirm2 = await giveOwnText();
    rec("Nepal's view, Unlink of Benelux Union: the confirm says Nepal's own tree will not link it", /^Give Nepal \(NEP\) its own tree\?/.test(confirm2)
      && confirm2.includes("🔗 Benelux Union (SH_bel, 2 focuses) is not linked to Nepal's own tree, as you asked."), confirm2);
    await page.click("#giveOwnTreeCancelBtn");
    await page.waitForFunction(() => !document.getElementById("giveOwnTreeDialog").open && !heldRollbackRunning, null, { timeout: 20000 });
    await settle();
    v = await view();
    rec("…Cancel: nothing written, Nepal's view as it was", changesBetween(disk, snapshot()).length === 0 && posts.length === p0 && v.countryView === "NEP" && same(v.file, MINE) && !v.dirty, { v, changed: changesBetween(disk, snapshot()) });

    console.log("\nD. Bhutan's own tree, + New Tree: the generic tree again, saved by Save");
    v = await pick("Bhutan (BHU)", "country:BHU");
    rec("(the harness) Bhutan's own tree is open", v.kind === "own" && same(v.file, OWN), v);
    const toGeneric = async () => {
      await page.click("#newFocusTreeBtn");
      await page.waitForFunction(() => document.getElementById("newTreeChooserDialog").open, null, { timeout: 20000 });
      await page.waitForFunction(() => { const g = document.querySelector("[data-ntc-generic]"); return !!g && !g.disabled; }, null, { timeout: 60000 });
      const t = await page.evaluate(() => document.getElementById("newTreeChooserDialog").innerText.replace(/\s+/g, " ").trim());
      await page.click("[data-ntc-generic]");
      await page.waitForFunction(() => !loadInFlight && !!pendingUnassign, null, { timeout: 60000 });
      await settle();
      return t;
    };
    disk = snapshot();
    const ownBefore = read(OWN);
    p0 = posts.length;
    const chooser = await toGeneric();
    rec("+ New Tree asks: \"🌐 Generic tree — Bhutan starts with the generic tree again. Its own tree stays in your mod, unused, and you can give it back later.\" or \"New tree\"",
      /^New tree for Bhutan \(BHU\)/.test(chooser) && chooser.includes("🌐 Generic tree Bhutan starts with the generic tree again. Its own tree stays in your mod, unused, and you can give it back later.") && chooser.includes("New tree Nova adds a new tree to your mod"), chooser);
    v = await view();
    rec("🌐 Generic tree: the page shows the tree Bhutan will start with, as Bhutan will see it", v.pending === "BHU" && v.countryView === "BHU" && same(v.file, MINE), v);
    rec("…the banner: Bhutan goes back to the generic tree when you Save; its own tree stays, unused", /tree-view-banner--pending/.test(v.bannerClass)
      && v.banner.startsWith("Bhutan (BHU) goes back to the generic tree when you Save.") && v.banner.includes("Its own tree, BHU_focus.txt, stays in your mod, unused. Nothing is written until you Save.") && /Save Keep its own tree$/.test(v.banner), v.banner);
    rec("…Save can be pressed, and nothing is written yet", v.save === "enabled" && changesBetween(disk, snapshot()).length === 0 && posts.length === p0, { save: v.save, changed: changesBetween(disk, snapshot()), posts: posts.slice(p0) });
    await page.click("#treeViewBanner [data-unassign-keep]");
    await page.waitForFunction(() => !loadInFlight && !pendingUnassign && loadedTreeEntry && loadedTreeEntry.kind === "own", null, { timeout: 60000 });
    await settle();
    v = await view();
    rec("Keep its own tree: Bhutan's own tree again, nothing written", same(v.file, OWN) && v.status === "Bhutan keeps its own tree (BHU_focus.txt). Nothing was written." && changesBetween(disk, snapshot()).length === 0, { v, changed: changesBetween(disk, snapshot()) });
    await toGeneric();
    const fid = await page.evaluate(() => parsed.focuses[1].id);
    await page.evaluate((id) => { selectedIds.clear(); selectedIds.add(id); openSidebarForSelection(); renderFocuses(); }, fid);
    await settle();
    await page.locator("#sb-focus-cost").fill("33");
    await page.locator("#sb-focus-cost").dispatchEvent("input");
    await page.waitForFunction(() => !loadInFlight && !pendingUnassign && loadedTreeEntry && loadedTreeEntry.kind === "own", null, { timeout: 60000 });
    await settle();
    v = await view();
    rec("an edit while it waits: going back is cancelled, Bhutan's own tree opens again, nothing written",
      same(v.file, OWN) && !v.dirty && /an edit cancels going back to the generic tree, and nothing was written/.test(v.status) && changesBetween(disk, snapshot()).length === 0 && posts.length === p0, { v, changed: changesBetween(disk, snapshot()) });
    await toGeneric();
    await page.click("#saveBtn");
    await page.waitForFunction(() => !saveInFlight && !loadInFlight && !pendingUnassign && countryView && countryView.tag === "BHU", null, { timeout: 60000 });
    await settle(1000);
    v = await view();
    changed = changesBetween(disk, snapshot());
    const ownAfter = read(OWN);
    rec("Save: only Bhutan's own tree changes", changed.length === 1 && changed[0] === "changed " + rel(OWN), changed);
    rec("…and in it only its country block, which names nobody now", withoutCountryBlock(ownAfter) === withoutCountryBlock(ownBefore) && /factor\s*=\s*0/.test(countryBlockOf(ownAfter)) && !/BHU/.test(countryBlockOf(ownAfter)) && /BHU/.test(countryBlockOf(ownBefore)),
      { before: countryBlockOf(ownBefore), after: countryBlockOf(ownAfter) });
    rec("…one write: the unassign, never a save of the tree on the screen", posted(p0).join() === "/api/focus/country-own-tree/unassign" && posts[p0].body.tag === "BHU" && posts[p0].body.relPath === "common/national_focus/BHU_focus.txt" && same(posts[p0].body.modPath, FX.ADDON), posts.slice(p0));
    const list2 = await listNow();
    const bhu2 = list2.countries.find((c) => c.tag === "BHU");
    rec("Bhutan starts with the generic tree again, and its own tree is listed under the trees no country starts with",
      bhu2.kind === "generic" && same(bhu2.file, MINE) && list2.others.some((o) => o.treeId === "BHU_focus" && same(o.file, OWN)), { bhu2, others: list2.others.map((o) => o.treeId) });
    rec("…the page: Bhutan's view of it, saying where its own tree is and how to have it back", v.countryView === "BHU" && same(v.file, MINE) && !v.pending
      && v.status === "Bhutan starts with the generic tree again. Its own tree, BHU_focus.txt, stays in your mod, unused: you find it under “Trees no country starts with”, and ✂ Give Bhutan its own tree offers it back.", v);

    console.log("\nE. Bhutan's own tree again: the same file");
    disk = snapshot();
    p0 = posts.length;
    await page.click("#treeViewBanner [data-give-own-tree]");
    const confirm3 = await giveOwnText();
    const reuse = await page.evaluate(() => { const r = document.querySelector("[data-gotd-reuse]"); return r ? r.checked : null; });
    rec("the confirm gives back BHU_focus.txt, ticked", reuse === true && /Nova gives Bhutan back BHU_focus\.txt \(BHU_focus\)/.test(confirm3), confirm3);
    await page.click("#giveOwnTreeApplyBtn");
    await page.waitForFunction(() => !document.getElementById("giveOwnTreeDialog").open && !loadInFlight && loadedTreeEntry && loadedTreeEntry.kind === "own", null, { timeout: 60000 });
    await settle();
    v = await view();
    changed = changesBetween(disk, snapshot());
    const ownAgain = read(OWN);
    rec("only Bhutan's own tree changes, its country block naming Bhutan again", changed.length === 1 && changed[0] === "changed " + rel(OWN) && withoutCountryBlock(ownAgain) === withoutCountryBlock(ownAfter) && /BHU/.test(countryBlockOf(ownAgain)), { changed, block: countryBlockOf(ownAgain) });
    rec("…the page on it", same(v.file, OWN) && v.key === "country:BHU" && v.kind === "own", v);

    console.log("\nF. a shared focus's card");
    v = await pick("Belgium (BEL)", "country:BEL");
    const cardText = await page.evaluate(() => {
      const n = [...document.querySelectorAll(".node--shared")].find((x) => x.getBoundingClientRect().width > 0);
      if (!n) return null;
      n.click();
      const c = document.getElementById("sharedFocusInfoCard");
      const t = c ? (c.querySelector("[data-sf-info-note]") || {}).textContent : "";
      if (c) c.remove();
      return t;
    });
    rec("a shared focus's card says which shared tree it is from, and that Nova does not edit it", !!cardText && /^🔒 From the shared tree (?:“[^”]+” \(SH_[A-Za-z_]+\)|SH_[A-Za-z_]+), in [^ ]+\.txt\. Nova shows shared trees here as the game adds them to this tree, read-only: it does not edit them\. To change which shared trees this tree links, use 🔗 Shared tree\.$/.test(cardText.trim()), cardText);
    rec("…and does not send the modder to Load the shared tree's file", !!cardText && !/Load|on its own/.test(cardText), cardText);
    rec("no page error, no native dialog", errors.length === 0, errors);
  } catch (e) {
    // what was on the page when it stopped: a message box over it, the status line
    let seen = "";
    try {
      seen = await browser.contexts()[0].pages()[0].evaluate(() => ["novaInfoModalOverlay", "novaConfirmModalOverlay", "sfManagerOverlay"]
        .map((id) => { const o = document.getElementById(id); return o ? `#${id}: ${o.innerText}` : ""; }).filter(Boolean)
        .concat(`status: ${document.getElementById("statusText").textContent}`).join(" | "));
    } catch (_) {}
    const lines = String(e && e.message || e).split("\n");
    const blocked = (lines.find((l) => /intercepts|not enabled|not visible/.test(l)) || "").trim();
    rec("the test ran to its end", false, `${lines[0]}${blocked ? ` (${blocked})` : ""} — after ${checks} checks; the page: ${seen}`);
  } finally {
    try { if (browser) await browser.close(); } catch (_) {}
    if (srv) { try { srv.closeAllConnections(); } catch (_) {} srv.close(); }
    try { fs.rmSync(FX.ROOT, { recursive: true, force: true }); } catch (_) {}
    console.log(`\n=== shared trees and going back, in use: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
  }
})();
