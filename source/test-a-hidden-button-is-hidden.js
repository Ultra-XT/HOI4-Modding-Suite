// ⛔ #a-hidden-button-is-hidden — A BUTTON THE CODE HIDES IS HIDDEN, ON EVERY PAGE, IN A REAL BROWSER'S CASCADE.
//
// styles.css gives every .btn and .ch-btn `display: inline-flex !important` (research.html repeats it on its own page). An
// !important rule outranks a declaration in the element's style attribute that is not itself !important, and any author rule
// outranks the browser's own [hidden] rule. So `el.style.display = "none"`, a shipped style="display:none" and `el.hidden =
// true` did nothing to a button, and four buttons the pages hide were always on screen (triage 1.0.8, measured in Chromium):
//   research.html   #techRevokeBtn  "Remove": offered for a tech the country does not have; the click copied the base game's
//                                   whole history file into the mod (#remove-tech-copies-the-base-file) and said "✓ Removed"
//   research.html   #staleGuiBtn    "⚠ Layout file": its alert listed stale layout files when there were none
//   characters.html #recruitRemoveBtn  "Remove": the server wrote nothing and the page said "✓ Removed from TAG"
//   country-setup.html #csSeedNameListBtn  "Give it a name pool": stayed on screen as a disabled "Adding…" after it had worked
// and next door, the focus menu's "Remove prerequisite" (index.html #menuPrerequisiteRemoveBtn, an .effects-menu-btn whose
// `display: block` beats [hidden]) was offered on a focus with no prerequisite. Only `.is-hidden` (the red Delete buttons'
// class) won, and that was found once already, for those buttons alone.
//
// Here headless Chromium renders every page that loads styles.css — DERIVED from public/*.html, never listed — from a copy with
// its scripts taken out, beside a copy of the real styles.css, and holds on each page:
//   0. the trap is armed: the shared !important rule is in force (a .btn with style="display: block" is inline-flex), or the
//      checks below would pass on a page whose stylesheet never loaded;
//   1. every .btn / .ch-btn in the markup, and one of each made here, computes display none after el.style.display = "none",
//      and again after el.hidden = true;
//   2. every element the markup ships hidden (the hidden attribute, or an inline display:none) computes none;
//   3. a show still shows: el.style.display = "" gives the made-here .btn / .ch-btn inline-flex, and every button in the markup
//      the display it would have without the declaration; and no button the markup leaves visible is hidden — nothing is
//      over-hidden.
// No server, no port; every file it writes is in its own mkdtemp folder. Without playwright or its Chromium it says SKIPPED.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { pathToFileURL } = require("url");

let chromium;
try { ({ chromium } = require("playwright")); } catch (_) {
  console.log("⚠ SKIPPED — playwright is not installed here: no page was rendered, so no hidden button was checked");
  process.exit(0);
}

const PUB = path.join(__dirname, "public");
const fails = [];
let checks = 0;
function rec(label, cond, detail) {
  checks++;
  if (cond) console.log("  ok   " + label);
  else {
    fails.push(label);
    console.log("  FAIL " + label + (detail === undefined ? "" : "  -> " + String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700)));
  }
}

// The pages: every public/*.html whose stylesheet <link> names styles.css (comments taken out first, so a page that only
// mentions the file in a comment is not one of them).
const PAGES = fs.readdirSync(PUB).filter((f) => f.endsWith(".html")).sort().filter((f) => {
  const html = fs.readFileSync(path.join(PUB, f), "utf8").replace(/<!--[\s\S]*?-->/g, "");
  return [...html.matchAll(/<link\b[^>]*>/gi)].some((m) => /\brel\s*=\s*["']?stylesheet/i.test(m[0]) && /\bhref\s*=\s*["'][^"']*\bstyles\.css(?:[?#][^"']*)?["']/i.test(m[0]));
});

const T = fs.mkdtempSync(path.join(os.tmpdir(), "nova-hidden-btn-"));
// A page with no scripts: what the markup and the stylesheets say, before any code runs.
for (const f of PAGES) {
  const html = fs.readFileSync(path.join(PUB, f), "utf8").replace(/<script\b[\s\S]*?<\/script\s*>/gi, "");
  fs.writeFileSync(path.join(T, f), html);
}
fs.copyFileSync(path.join(PUB, "styles.css"), path.join(T, "styles.css"));

/** Runs in the page. Every probe is undone before the next one, so each sees the page as it shipped. */
function probePage() {
  const cs = (el) => getComputedStyle(el).display;
  const name = (el) => `<${el.tagName.toLowerCase()}${el.id ? " #" + el.id : ""} class="${el.getAttribute("class") || ""}">`;
  const isBtn = (el) => el.classList.contains("btn") || el.classList.contains("ch-btn");
  // Shipped hidden: read before this function adds anything.
  const shippedHidden = [...document.querySelectorAll("body *")].filter((el) => el.hidden || el.style.display === "none")
    .map((el) => ({ el, how: el.hidden ? "the hidden attribute" : `style="${el.getAttribute("style")}"` }));
  const markupBtns = [...document.querySelectorAll(".btn, .ch-btn")];
  const box = document.createElement("div");
  box.setAttribute("style", "display: block");
  document.body.appendChild(box);
  const make = (cls, style) => {
    const b = document.createElement("button");
    b.className = cls;
    if (style) b.setAttribute("style", style);
    b.textContent = "probe";
    box.appendChild(b);
    return b;
  };
  const armed = { btn: cs(make("btn", "display: block")), chBtn: cs(make("ch-btn", "display: block")) };
  const made = [make("btn"), make("ch-btn")];
  const out = { armed, btnCount: markupBtns.length, hiddenCount: shippedHidden.length, styleDefeated: [], hiddenDefeated: [],
    shippedShown: [], madeShown: [], overHidden: [] };
  for (const el of [...markupBtns, ...made]) {
    const isMade = made.includes(el);
    const keepStyle = el.getAttribute("style"), keepHidden = el.hidden;
    const restore = () => { if (keepStyle === null) el.removeAttribute("style"); else el.setAttribute("style", keepStyle); el.hidden = keepHidden; };
    const shipped = cs(el);
    el.style.display = "none";
    const byStyle = cs(el);
    restore();
    el.hidden = true;
    const byHidden = cs(el);
    restore();
    // The pages' own show: take the inline declaration away again (an element hidden some other way stays as it is).
    el.style.display = "";
    const shown = cs(el);
    restore();
    const who = isMade ? `a .${el.className} made here` : name(el);
    if (byStyle !== "none") out.styleDefeated.push(`${who} is ${byStyle}`);
    if (byHidden !== "none") out.hiddenDefeated.push(`${who} is ${byHidden}`);
    if (isMade) { if (shown !== "inline-flex") out.madeShown.push(`${who} is ${shown}`); continue; }
    const hiddenOtherwise = el.hidden || el.classList.contains("is-hidden");
    const markupHides = hiddenOtherwise || el.style.display === "none";
    if (shipped === "none" && !markupHides) out.overHidden.push(`${who} is none, and nothing in the markup hides it`);
    if (shipped !== "none" && shown !== shipped) out.overHidden.push(`${who} shipped ${shipped}, shown ${shown}`);
    if (shipped === "none" && !hiddenOtherwise && shown === "none") out.overHidden.push(`${who} shipped hidden by its style, still none once that is gone`);
  }
  for (const { el, how } of shippedHidden) {
    const d = cs(el);
    if (d !== "none") out.shippedShown.push(`${name(el)} ships ${how} and is ${d}${isBtn(el) ? " (a button)" : ""}`);
  }
  return out;
}

(async () => {
  let browser = null;
  try {
    console.log(`\n0. the pages: every public/*.html that loads styles.css (${PAGES.length}: ${PAGES.join(", ")})`);
    rec("there are pages to render", PAGES.length > 0, PAGES);
    try { browser = await chromium.launch(); } catch (e) {
      console.log("⚠ SKIPPED — playwright's Chromium would not start here (" + String((e && e.message) || e).split("\n")[0].slice(0, 160) +
        "): no page was rendered, so no hidden button was checked");
      return;
    }
    const page = await (await browser.newContext()).newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String((e && e.message) || e).slice(0, 200)));
    for (const f of PAGES) {
      console.log(`\n${f}`);
      await page.goto(pathToFileURL(path.join(T, f)).href, { waitUntil: "load" });
      const r = await page.evaluate(probePage);
      console.log(`     ${r.btnCount} buttons in the markup, ${r.hiddenCount} elements shipped hidden`);
      rec(`${f}: the trap is armed — the shared rule's !important beats an inline display on a .btn and a .ch-btn (inline-flex)`,
        r.armed.btn === "inline-flex" && r.armed.chBtn === "inline-flex", r.armed);
      rec(`${f}: ⭐ every .btn / .ch-btn is hidden by el.style.display = "none"`, r.styleDefeated.length === 0, r.styleDefeated);
      rec(`${f}: ⭐ …and by el.hidden = true`, r.hiddenDefeated.length === 0, r.hiddenDefeated);
      rec(`${f}: ⭐ every element the markup ships hidden is hidden`, r.shippedShown.length === 0, r.shippedShown);
      rec(`${f}: a show still shows — el.style.display = "" gives a .btn / .ch-btn inline-flex`, r.madeShown.length === 0, r.madeShown);
      rec(`${f}: …and every button in the markup the display it has without the declaration, and none that the markup leaves visible is hidden`,
        r.overHidden.length === 0, r.overHidden);
    }
    rec("no page threw while it was rendered", errors.length === 0, errors);
  } catch (e) {
    rec("the test ran", false, (e && e.stack) || String(e));
  } finally {
    try { if (browser) await browser.close(); } catch (_) {}
    try { fs.rmSync(T, { recursive: true, force: true, maxRetries: 3 }); } catch (_) {}
    console.log(`\n=== a hidden button is hidden: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
  }
})();
