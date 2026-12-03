// #a-base-mods-country-is-not-yours
// A COUNTRY THAT ONLY THE BASE MOD DECLARES IS LABELLED "BASE MOD", NOT "YOUR MOD", AND IS NOT CALLED NEW.
//
// In an add-on over another mod, every country picker listed the base mod's countries as "X (TAG) — Your Mod" under
// "Your mod's countries": an add-on over Millennium Dawn offered all 468 of MD's countries that way, though it declares
// none of them. Country Setup marked each of them "✦ NEW — a brand-new country created in this mod" and sorted them
// above the add-on's own new ones. Cause: the catalog's isMod is true for a tag any mod root declares, dependencies
// included, and the labels read ownership off it. isMod stays as it is (the pickers list a base mod's countries on
// purpose, and Country Setup's list filters on it); the catalog now also says inBaseMod (a mod this one depends on
// declares the tag) and isDependency (only such a mod does, and this one gives it no history of its own). Found in the
// 1.0.8 bug pass (M2-4).
//
// On a base mod declaring ZZA and ZZB and an add-on depending on it that declares ZZC and ships a history file for ZZB,
// over a base game declaring GER, this test asks /api/countries/catalog what the pages ask it, then runs the pages' own
// label code (lifted out of public/country-picker.js, public/research.js and public/country-setup.js) on the answer:
//   A. the catalog: ZZA isDependency and still isMod; ZZB (customized here) and ZZC (the add-on's own) are not;
//   B. the shared picker labels ZZA "Base mod", ZZB and ZZC "Your Mod", GER "Vanilla";
//   C. Research's "Limit to one country" picker labels ZZA "Base mod" and ZZB "Your Mod";
//   D. Country Setup lists all three, marks only ZZC "✦ NEW" and lists it first;
//   E. CONTROL: with the base mod itself active, ZZA and ZZB are its own: neither isDependency, both "Your Mod".
// Back-out controls: with isDependency never set A, B and C fail; with the picker's "Base mod" line removed B fails;
// with Research's label as before C fails; with Country Setup asking inVanilla alone D fails.
// No fixed port (listen(0)); every file is in this test's own mkdtemp folder, the base game a fixture of its own.
"use strict";
require("./testlib-own-app-data.js");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const { maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");

const T = fs.mkdtempSync(path.join(os.tmpdir(), "nova-base-country-"));
for (const [k, sub] of [["NOVA_HOME_DIR", "home"], ["HOI4_USER_DIR", "hoi4-user"], ["NOVA_DOCUMENTS_DIR", "Documents"],
  ["HOI4_MODS_ROOT", "mods"], ["HOI4_WORKSHOP_ROOT", "workshop"]]) {
  process.env[k] = path.join(T, sub);
  fs.mkdirSync(process.env[k], { recursive: true });
}
const write = (p, text) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p; };
const GAME = path.join(T, "game");
write(path.join(GAME, "hoi4.exe"), "");
write(path.join(GAME, "common", "country_tags", "00_countries.txt"), "GER = \"countries/Germany.txt\"\n");
process.env.HOI4_ROOT = GAME;
process.env.NOVA_TEST_GAME_DETECTION = "off";
require("./safe-write.js");

const fails = [];
let checks = 0;
function rec(label, cond, detail) {
  checks++;
  if (cond) console.log("  ok   " + label);
  else {
    fails.push(label);
    console.log("  FAIL " + label + (detail === undefined ? "" : "  -> " + String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  }
}

const MODS = process.env.HOI4_MODS_ROOT;
const posix = (p) => p.replace(/\\/g, "/");
function mkMod(slug, name, files, dependsOn) {
  const dir = path.join(MODS, slug);
  write(path.join(dir, "descriptor.mod"), `name="${name}"\nsupported_version="1.*"\n` + (dependsOn ? `dependencies={ "${dependsOn}" }\n` : ""));
  write(path.join(MODS, slug + ".mod"), `name="${name}"\npath="${posix(dir)}"\nsupported_version="1.*"\n`);
  for (const [rel, text] of Object.entries(files)) write(path.join(dir, rel), text);
  return dir;
}
const BASE = mkMod("zzbase", "ZZ Base", {
  "common/country_tags/zz_base.txt": "ZZA = \"countries/Alphaland.txt\"\nZZB = \"countries/Bravoland.txt\"\n",
  "localisation/english/zz_base_l_english.yml": "﻿l_english:\n ZZA:0 \"Alphaland\"\n ZZB:0 \"Bravoland\"\n",
});
const ADDON = mkMod("zzaddon", "ZZ Addon", {
  "common/country_tags/zz_addon.txt": "ZZC = \"countries/Charlieland.txt\"\n",
  "history/countries/ZZB - Bravoland.txt": "capital = 1\n",
}, "ZZ Base");

// The pages' own label code. Each piece is lifted out of its file whole, so a change to it is what runs here.
const pub = (f) => fs.readFileSync(path.join(__dirname, "public", f), "utf8");
function lift(file, name) {
  const src = pub(file);
  const masked = maskJsLiterals(src);
  const at = masked.indexOf(`function ${name}(`);
  if (at === -1) throw new Error(`${file} no longer has function ${name}`);
  const body = jsBodyAt(masked, at);
  if (!body) throw new Error(`could not find the body of ${name} in ${file}`);
  return src.slice(at, body[1] + 1);
}
const pickerWindow = {};
vm.runInNewContext(pub("country-picker.js"), { window: pickerWindow, console, document: {}, fetch: () => Promise.reject(new Error("no fetch")) });
const labelFor = pickerWindow.NovaCountryPicker && pickerWindow.NovaCountryPicker.labelFor;
function researchOptions(countries) {
  const sel = { value: "", innerHTML: "", options: [] };
  const fn = new Function("document", lift("research.js", "populateTechCountryLock") + "\nreturn populateTechCountryLock;")({ getElementById: () => sel });
  fn(countries);
  const out = {};
  const re = /<option value="([^"]*)">([^<]*)<\/option>/g;
  let m;
  while ((m = re.exec(sel.innerHTML))) out[m[1]] = m[2];
  out.__groups = [...sel.innerHTML.matchAll(/<optgroup label="([^"]*)"/g)].map((g) => g[1]);
  return out;
}
function countrySetupRows(countries) {
  const list = { innerHTML: "", children: [], appendChild(el) { this.children.push(el); } };
  const doc = { createElement: () => ({ className: "", innerHTML: "", addEventListener() {} }) };
  const fn = new Function("countrySearch", "countryList", "isSelectedModVanilla", "countries", "selectedTag", "document", "selectCountry",
    lift("country-setup.js", "renderCountryList") + "\nreturn renderCountryList;")(
    { value: "" }, list, () => false, countries, null, doc, () => {});
  fn();
  return list.children.map((el) => ({ tag: (/<span class="cs-tag">([^<]*)<\/span>/.exec(el.innerHTML) || [])[1], isNew: el.innerHTML.includes("✦ NEW") }));
}

const { createApp } = require("./server.js");
const server = createApp().listen(0, "127.0.0.1", async () => {
  const URL0 = `http://127.0.0.1:${server.address().port}`;
  const catalog = async (modPath) => {
    const r = await fetch(`${URL0}/api/countries/catalog?modPath=${encodeURIComponent(modPath)}`);
    const j = await r.json().catch(() => null);
    return Array.isArray(j) ? j : (j && j.countries) || [];
  };
  const byTag = (rows) => Object.fromEntries(rows.map((c) => [c.tag, c]));
  try {
    rec("(harness) the picker's labelFor was lifted", typeof labelFor === "function", Object.keys(pickerWindow));

    const rows = await catalog(ADDON);
    const c = byTag(rows);
    console.log("\n[A] the catalog for the add-on");
    rec("it lists ZZA, ZZB, ZZC and GER", ["ZZA", "ZZB", "ZZC", "GER"].every((t) => c[t]), rows);
    rec("ZZA is the base mod's: isDependency, and still isMod", c.ZZA && c.ZZA.isDependency === true && c.ZZA.isMod === true && c.ZZA.inBaseMod === true, c.ZZA);
    rec("ZZB, which the add-on customizes, is not isDependency (but is inBaseMod)", c.ZZB && c.ZZB.isDependency === false && c.ZZB.modCustomized === true && c.ZZB.inBaseMod === true, c.ZZB);
    rec("ZZC, the add-on's own, is neither", c.ZZC && c.ZZC.isDependency === false && c.ZZC.inBaseMod === false && c.ZZC.isMod === true, c.ZZC);
    rec("GER, the base game's, is neither", c.GER && c.GER.isDependency === false && c.GER.inBaseMod === false && c.GER.isMod === false, c.GER);

    console.log("\n[B] the shared country picker's labels");
    const lab = (t) => (labelFor && c[t] ? labelFor(c[t]) : "");
    rec("ZZA is \"Base mod\"", / — Base mod$/.test(lab("ZZA")) && !/Your Mod/.test(lab("ZZA")), lab("ZZA"));
    rec("ZZB is \"Your Mod\"", / — Your Mod$/.test(lab("ZZB")), lab("ZZB"));
    rec("ZZC is \"Your Mod\"", / — Your Mod$/.test(lab("ZZC")), lab("ZZC"));
    rec("GER is \"Vanilla\"", / — Vanilla$/.test(lab("GER")), lab("GER"));
    // #a-base-mods-countries-are-not-yours — and the group the picker lists them under is named for what it holds.
    const groupLabel = pickerWindow.NovaCountryPicker && pickerWindow.NovaCountryPicker.modGroupLabel;
    const gl = (tags) => (groupLabel ? groupLabel(tags.map((t) => c[t])) : "");
    rec("the group holding ZZA, ZZB and ZZC is named for both", gl(["ZZA", "ZZB", "ZZC"]) === "Your mod's and base mod's countries", gl(["ZZA", "ZZB", "ZZC"]));
    rec("…a group of the base mod's countries alone is the base mod's", gl(["ZZA"]) === "Base mod's countries", gl(["ZZA"]));
    rec("…and a group of the add-on's own is the mod's", gl(["ZZB", "ZZC"]) === "Your mod's countries", gl(["ZZB", "ZZC"]));
    // …through the picker's own populate, fed the catalog the server just gave (its fetch answered with these rows).
    const popWindow = {};
    vm.runInNewContext(pub("country-picker.js"), { window: popWindow, console, document: {}, fetch: async () => ({ json: async () => rows }) });
    for (const all of [false, true]) {
      const sel = { value: "", innerHTML: "", options: [] };
      await popWindow.NovaCountryPicker.populate(sel, { modPath: ADDON, all });
      const groups = [...sel.innerHTML.matchAll(/<optgroup label="([^"]*)"/g)].map((g) => g[1]);
      rec(`the picker${all ? " (complete list)" : ""} lists them under a group named for both`,
        groups[0] === "Your mod's and base mod's countries" && !groups.includes("Your mod's countries"), groups);
    }

    console.log("\n[C] Research's \"Limit to one country\" picker");
    const ro = researchOptions(rows);
    rec("ZZA is \"Base mod\"", / — Base mod$/.test(ro.ZZA || "") && !/Your Mod/.test(ro.ZZA || ""), ro);
    rec("ZZB and ZZC are \"Your Mod\"", / — Your Mod$/.test(ro.ZZB || "") && / — Your Mod$/.test(ro.ZZC || ""), ro);
    rec("…under a group named for both", (ro.__groups || []).includes("Your mod's and base mod's countries") && !(ro.__groups || []).includes("Your mod's countries"), ro.__groups);

    console.log("\n[D] Country Setup's country list");
    const listed = countrySetupRows(rows.map((x) => ({ ...x, name: x.displayName || x.name || x.tag })).filter((x) => x.isMod));
    rec("it lists ZZA, ZZB and ZZC", listed.length === 3 && ["ZZA", "ZZB", "ZZC"].every((t) => listed.some((r) => r.tag === t)), listed);
    rec("only ZZC is marked \"✦ NEW\"", listed.filter((r) => r.isNew).map((r) => r.tag).join(",") === "ZZC", listed);
    rec("…and it comes first", listed[0] && listed[0].tag === "ZZC", listed);

    console.log("\n[E] CONTROL: the base mod itself active");
    const b = byTag(await catalog(BASE));
    rec("ZZA and ZZB are its own: neither isDependency", b.ZZA && b.ZZB && b.ZZA.isDependency === false && b.ZZB.isDependency === false && b.ZZA.isMod === true, [b.ZZA, b.ZZB]);
    rec("…and both are \"Your Mod\"", labelFor && b.ZZA && / — Your Mod$/.test(labelFor(b.ZZA)) && / — Your Mod$/.test(labelFor(b.ZZB)), b.ZZA && labelFor && labelFor(b.ZZA));
    const bg = pickerWindow.NovaCountryPicker && pickerWindow.NovaCountryPicker.modGroupLabel;
    rec("…under \"Your mod's countries\"", bg && b.ZZA && b.ZZB && bg([b.ZZA, b.ZZB]) === "Your mod's countries", bg && b.ZZA && bg([b.ZZA, b.ZZB]));

    console.log(`\n=== a base mod's country is not labelled your mod: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((f) => console.log("   FAILED: " + f)); process.exitCode = 1; }
  } catch (e) {
    console.error("HARNESS ERROR", e && e.stack ? e.stack.split("\n").slice(0, 6).join("\n") : e);
    process.exitCode = 1;
  } finally {
    try { server.closeAllConnections(); } catch (_) {}
    server.close();
    try { fs.rmSync(T, { recursive: true, force: true, maxRetries: 3 }); } catch (_) {}
  }
});
server.on("error", (e) => { console.error("listen error:", e.message); process.exitCode = 1; });
