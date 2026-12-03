// test-a-late-catalogue-does-not-land-on-the-next-mod.js — ⛔ #a-late-catalogue-lands-on-the-next-mod
//
// public/country-picker.js fills every "countries" <select> of the makers (Characters' "Add to country", the owner chips of Spirits,
// Events and Decisions, Research's lock, the Army pages) from /api/countries/catalog?modPath=<mod>. Two quick switches of "Active
// mod" asked for B's catalogue and then C's; an add-on over Millennium Dawn answers seconds later, so B's answer landed last and the
// picker listed B's countries under C (measured on Characters: 468 rows, 206 tags only Millennium Dawn has, 177 of C's 439 missing).
// Now a call a later call for the same <select> has superseded neither fills the select nor settles, so its caller's next step (a
// blank first row, a selection, emptying the list on an empty answer) does not run for it either; the later call fills as before.
// The module runs as the pages load it (a window, fetch), in a vm, with every answer released by hand.
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  const said = ok || detail === undefined ? "" : (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600);
  console.log((ok ? "  ok   " : "  FAIL ") + label + (said ? "   " + said : ""));
  if (!ok) fails.push(label + (said ? "   -> " + said.slice(0, 300) : ""));
};

const SRC = fs.readFileSync(path.join(__dirname, "public", "country-picker.js"), "utf8");
// A <select> as populate uses it: innerHTML in, options and value out.
function fakeSelect() {
  let html = "", value = "";
  const sel = {
    get innerHTML() { return html; },
    set innerHTML(v) { html = String(v); const vals = [...html.matchAll(/<option value="([^"]*)"/g)].map((m) => m[1]); value = vals[0] || ""; },
    get options() { return [...html.matchAll(/<option value="([^"]*)"/g)].map((m) => ({ value: m[1] })); },
    get value() { return value; },
    set value(v) { value = String(v); },
  };
  return sel;
}
// fetch whose answers wait until release(modPath) — the order the answers come in is the test's
function harness() {
  const waiting = new Map();
  const ctx = { console: { error: () => {}, log: () => {} }, window: {} };
  ctx.fetch = (url) => new Promise((resolve) => {
    const mod = decodeURIComponent((String(url).split("modPath=")[1] || ""));
    waiting.set(mod, () => resolve({ json: async () => CATALOGUES[mod] || [] }));
  });
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  return { P: ctx.window.NovaCountryPicker, release: async (mod) => { const r = waiting.get(mod); waiting.delete(mod); if (r) r(); await new Promise((x) => setTimeout(x, 20)); } };
}
const row = (tag, isMod) => ({ tag, displayName: tag, isMod, inVanilla: !isMod });
const CATALOGUES = {
  "C:/mods/B": [row("BBA", true), row("BBB", true), row("GER", false)],
  "C:/mods/C": [row("CCA", true), row("GER", false)],
  "C:/mods/E": [],
};
const tagsIn = (sel) => sel.options.map((o) => o.value).filter(Boolean).sort();
const settled = (p) => Promise.race([p.then(() => "settled", () => "settled"), new Promise((r) => setTimeout(() => r("pending"), 150))]);

(async () => {
  {
    console.log("\n1. B asked for, then C; C answers first, B last (the bug)");
    const { P, release } = harness();
    rec("(the harness) the module loads as the pages load it", !!(P && P.populate));
    const sel = fakeSelect();
    const follow = [];
    const pB = P.populate(sel, { modPath: "C:/mods/B", all: true }).then((l) => { follow.push("B"); return l; });
    const pC = P.populate(sel, { modPath: "C:/mods/C", all: true }).then((l) => { follow.push("C"); return l; });
    await release("C:/mods/C");
    rec("C's answer fills the picker", JSON.stringify(tagsIn(sel)) === JSON.stringify(["CCA", "GER"]), tagsIn(sel));
    await release("C:/mods/B");
    rec("⭐ B's answer, coming after C's, leaves C's countries in the picker", JSON.stringify(tagsIn(sel)) === JSON.stringify(["CCA", "GER"]), tagsIn(sel));
    rec("⭐ …and its caller's next step does not run for it (its promise does not settle)", await settled(pB) === "pending" && JSON.stringify(follow) === JSON.stringify(["C"]), { follow, pB: await settled(pB) });
    rec("C's call settles with C's list", await settled(pC) === "settled" && (await pC).length === 2, await settled(pC));
  }
  {
    console.log("\n2. the answers in the order asked (the control): each fills in turn");
    const { P, release } = harness();
    const sel = fakeSelect();
    const pB = P.populate(sel, { modPath: "C:/mods/B", all: true });
    await release("C:/mods/B");
    rec("B's answer, before C was asked for, fills the picker", JSON.stringify(tagsIn(sel)) === JSON.stringify(["BBA", "BBB", "GER"]) && await settled(pB) === "settled", tagsIn(sel));
    const pC = P.populate(sel, { modPath: "C:/mods/C", all: true });
    await release("C:/mods/C");
    rec("…then C's", JSON.stringify(tagsIn(sel)) === JSON.stringify(["CCA", "GER"]) && await settled(pC) === "settled", tagsIn(sel));
  }
  {
    console.log("\n3. an empty answer for a mod left behind does not reach the caller that empties the list on one (Characters)");
    const { P, release } = harness();
    const sel = fakeSelect();
    // recruitRepopulate's shape: an empty catalogue empties the picker
    const repopulate = (mod) => P.populate(sel, { modPath: mod, all: true, keepValue: false }).then((list) => { if (!list || !list.length) sel.innerHTML = ""; });
    repopulate("C:/mods/E");
    const pC = repopulate("C:/mods/C");
    await release("C:/mods/C");
    await release("C:/mods/E");
    rec("⭐ C's countries stay: E's empty answer, left behind, did not empty them", JSON.stringify(tagsIn(sel)) === JSON.stringify(["CCA", "GER"]) && await settled(pC) === "settled", tagsIn(sel));
  }
  {
    console.log("\n4. two pickers are two sequences");
    const { P, release } = harness();
    const s1 = fakeSelect(), s2 = fakeSelect();
    const p1 = P.populate(s1, { modPath: "C:/mods/B", all: true });
    const p2 = P.populate(s2, { modPath: "C:/mods/C", all: true });
    await release("C:/mods/C");
    await release("C:/mods/B");
    rec("a call for another <select> supersedes nothing", JSON.stringify(tagsIn(s1)) === JSON.stringify(["BBA", "BBB", "GER"]) && JSON.stringify(tagsIn(s2)) === JSON.stringify(["CCA", "GER"])
      && await settled(p1) === "settled" && await settled(p2) === "settled", { s1: tagsIn(s1), s2: tagsIn(s2) });
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
