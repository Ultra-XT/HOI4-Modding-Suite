// 🗺 Redraw regions does not call a name Nova never wrote "out of date". ⛔ #a-name-nova-never-wrote-is-not-out-of-date (bug pass 4, WTS-4)
//
// THE DEFECT (reproduced by two skeptics with the page's own requests): on a base-game mod that owns a copy of map/definition.csv and has no
// Nova region-names file and no region-name record, the Redraw regions dialog read "148 regions have no name yet…" AND "1,480 region names
// Nova wrote are out of date — a state they are named after was renamed, or a language missed a write". Nova had written none: the
// confirm then ADDED all ten names files. 1,480 = 148 × 10 languages — regionNamePlan's stale loop counted a key with no line anywhere
// (`now == null`) as stale in every language, though `missing` already counts it once, and its own comment defines the count as "the
// names Nova already wrote".
//
// THE FIX. In that loop, a key with no line in Nova's file for the language and none in its English or its record (englishBefore holds
// both) is skipped: it was never written. A name Nova did write and a language then missed is still counted (section 3, the control).
//
// Driven through the page's own requests (POST /api/map/rebuild-regions { modPath, dryRun: true } and { modPath, confirm: true }) over
// testlib-region-rebuild-world.js's small rebuilt world, the base game naming its regions in English and German; the dialog's text is
// the page's own redrawRegionsBody.
// Back-out control: take the new `continue` out — section 1 fails, the dialog again counting every missing name once per language.
// Binds port 0 only; every write is inside this test's own temp folders.
// Run: node run-tests.js test-a-name-nova-never-wrote-is-not-out-of-date
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
// every folder Nova could write into is this test's own, set before server.js loads (it reads them as it loads)
const SANDBOX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-never-wrote-sandbox-"));
for (const [k, sub] of [["NOVA_APP_DATA_DIR", "appdata"], ["APPDATA", "appdata"], ["XDG_CONFIG_HOME", "appdata"], ["NOVA_HOME_DIR", "home"],
  ["HOI4_USER_DIR", "hoi4-user"], ["NOVA_DOCUMENTS_DIR", "Documents"], ["HOI4_WORKSHOP_ROOT", "workshop"]]) {
  process.env[k] = path.join(SANDBOX, sub);
  fs.mkdirSync(process.env[k], { recursive: true });
}
const { makeRegionWorld, treeHash } = require("./testlib-region-rebuild-world.js");
const P = require("./testlib-map-page.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label);
};

// the base game names its regions in English and German; the mod owns its map and states and ships no region file and no names file
const W = makeRegionWorld("never-wrote", { baseLoc: true });   // (sets NOVA_HOME_DIR to its own home: Nova's region-name record lives under it)
process.env.HOI4_ROOT = W.GAME;
process.env.HOI4_MODS_ROOT = path.dirname(W.MOD);
const LANGS = ["english", "german"];
const namesFile = (lang) => path.join(W.MOD, "localisation", lang, "replace", `nova_region_names_l_${lang}.yml`);
const keysIn = (f) => { try { return [...fs.readFileSync(f, "utf8").matchAll(/^[ \t]*([A-Za-z0-9_.\-]+):\d*[ \t]*"/gm)].map((m) => m[1]); } catch (_) { return []; } };
const srv = require("./server.js");

(async () => {
  let server = null;
  try {
    console.log("0. What the page sends");
    rec("the dialog's plan: POST /api/map/rebuild-regions { modPath, dryRun: true }", /fetch\("\/api\/map\/rebuild-regions", \{ method: "POST", headers: \{ "Content-Type": "application\/json" \}, body: JSON\.stringify\(\{ modPath: modPath\(\), dryRun: true \}\) \}\)/.test(P.MASKED));
    rec("…its Redraw button: { modPath, confirm: true }", /fetch\("\/api\/map\/rebuild-regions", \{ method: "POST", headers: \{ "Content-Type": "application\/json" \}, body: JSON\.stringify\(\{ modPath: modPath\(\), confirm: true \}\) \}\)/.test(P.MASKED));
    rec("…and the dialog shows redrawRegionsBody of the plan's summary", /\$\("mapRedrawBody"\)\.innerHTML = redrawRegionsBody\(res\.summary \|\| \{\}\);/.test(P.MASKED));
    const body = P.runPage(["function redrawRegionsBody("]).sb.redrawRegionsBody;

    server = await new Promise((res, rej) => { const s = srv.createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
    const base = `http://127.0.0.1:${server.address().port}`;
    const post = (body) => fetch(base + "/api/map/rebuild-regions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(async (x) => ({ status: x.status, body: await x.json().catch(() => ({})) }));

    console.log("\n1. ⭐⭐⭐ A mod Nova never wrote a region name into: the plan says the names are missing, not out of date");
    let missing = 0;
    {
      rec("THE CONTROL: the mod has no names file of Nova's in any language", LANGS.every((l) => !fs.existsSync(namesFile(l))), LANGS.map(namesFile).filter((f) => fs.existsSync(f)));
      const t0 = treeHash(W.MOD);
      const dry = await post({ modPath: W.MOD, dryRun: true });
      const s = (dry.body && dry.body.summary) || {};
      missing = Number(s.namesMissing) || 0;
      rec("THE CONTROL: the plan answered, has something to write, and counts regions with no name yet", dry.status === 200 && dry.body.ok === true && s.nothingToWrite === false && missing > 0, dry.body);
      rec("⭐⭐⭐ …and counts no name Nova wrote as out of date — it wrote none", !s.namesStale, { namesStale: s.namesStale, namesMissing: s.namesMissing, perLanguage: missing * LANGS.length });
      const text = body(s);
      rec("⭐⭐ the dialog says the regions have no name yet, and nothing of names Nova wrote", /regions? ha(s|ve) no name yet/.test(text) && !/Nova wrote (is|are) out of date/.test(text), text);
      rec("THE CONTROL: the plan wrote nothing", JSON.stringify(treeHash(W.MOD)) === JSON.stringify(t0));
    }

    console.log("\n2. The Redraw button writes the names, and the next plan has nothing to say of them");
    {
      const r = await post({ modPath: W.MOD, confirm: true });
      const rn = (r.body && r.body.regionNames) || {};
      rec("THE CONTROL: the redraw answered ok and wrote the names in both languages", r.status === 200 && r.body.ok === true && rn.written > 0 && LANGS.every((l) => keysIn(namesFile(l)).length > 0), r.body.regionNames || r.body);
      const dry2 = await post({ modPath: W.MOD, dryRun: true });
      const s2 = (dry2.body && dry2.body.summary) || {};
      rec("THE CONTROL: …so the next plan finds no name missing and none out of date", dry2.body.ok === true && !s2.namesMissing && !s2.namesStale, s2);
    }

    console.log("\n3. THE CONTROL: a name Nova DID write and a language then missed is still out of date");
    {
      const en = keysIn(namesFile("english"));
      // the German write failed: Nova's German file holds its header and no line
      fs.writeFileSync(namesFile("german"), "﻿l_german:\n");
      const dry3 = await post({ modPath: W.MOD, dryRun: true });
      const s3 = (dry3.body && dry3.body.summary) || {};
      rec("⭐⭐ every name Nova wrote in English and German lost is counted out of date, once", dry3.body.ok === true && en.length > 0 && s3.namesStale === en.length && s3.nothingToWrite === false, { namesStale: s3.namesStale, english: en.length });
      rec("…and the dialog says so", /Nova wrote (is|are) out of date/.test(body(s3)), body(s3));
    }
  } catch (e) {
    rec("harness threw: " + (e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : e), false);
  } finally {
    if (server) { try { server.closeAllConnections(); } catch (_) {} server.close(); }
    try { fs.rmSync(W.ROOT, { recursive: true, force: true }); } catch (_) {}
    try { fs.rmSync(SANDBOX, { recursive: true, force: true }); } catch (_) {}
    console.log(`\n=== A name Nova never wrote is not out of date: ${checks} checks, ${fails.length} failed ===`);
    fails.forEach((f) => console.log("   FAILED: " + f));
    process.exitCode = fails.length ? 1 : 0;
  }
})();
