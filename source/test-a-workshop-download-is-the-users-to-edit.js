// A Steam Workshop download the modder picks is theirs to edit: the shared write gate lets every writer into it, as into any mod.
// ⛔ #a-workshop-download-is-the-users-to-edit (the owner, 2026-12-03)
//
// THE DECISION. 1.0.7 refused every write into a Workshop download (#nova-wrote-into-a-workshop-download, 8f4500a3): Nova had left
// files in Workshop items nobody had chosen to edit — ✨ New country's output and a colors.txt.bak in The Road to 56, newspaper-style
// files in Rise of Nations — and a fresh page then landed in a Workshop download by itself. Those causes have their own fixes (a fresh
// page never lands in a Workshop download, #first-run-lands-on-a-workshop-download; no backup copy is left inside a mod), and the
// refusal went on to stop the modder who DID pick a Workshop mod to edit. The owner: what a Steam update later does to it is the
// modder's to weigh, not a reason to refuse. So the gate no longer asks, and Home's badge says Steam may put the author's files back.
//
// What stays: a Workshop download BELOW the working mod (an add-on's base mod) is a layer like any other. The makers write into the
// working mod, so an add-on's Save is written into the add-on and leaves its Workshop base byte-for-byte as it was.
//
// Driven three ways: the gate itself (server.js assertModWritablePath), safe-write.js's safeModWrite (every writer's one door, as
// server.js configures it), and the state panel's own request (stageStateWrite's set-state body, as flushMapSaves posts it).
"use strict";

const fs = require("fs");
const path = require("path");
const lib = require("./testlib-two-layer-map.js");
const { maskJsComments } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label);
};

// The world and the decoy Workshop exist BEFORE server.js is required: it decides its roots while it loads.
const world = lib.makeWorld("ws-edit");
const WS = path.join(world.ROOT, "steam", "steamapps", "workshop", "content", "394360");
fs.mkdirSync(WS, { recursive: true });
process.env.HOI4_WORKSHOP_ROOT = WS;
const ITEM = path.join(WS, "820260968");
lib.write(ITEM, {
  "descriptor.mod": 'name="A Workshop Mod"\nsupported_version="1.*"\n',
  "history/states/1-A.txt": lib.st(1, "4"),
  "common/countries/colors.txt": "AAA = {\n\tcolor = rgb { 10 20 30 }\n}\n",
});
const OWN = world.mod("My Own Mod", { "history/states/1-A.txt": lib.st(1, "4") });
// an add-on built on the Workshop download, with no state file of its own: its Save copies the base's file into the add-on
const ADDON = world.mod("An Add-on", {}, ["A Workshop Mod"]);

const SW = require("./safe-write.js");
const server = require("./server.js");
const { createApp, assertModWritablePath } = server;
const SERVER = maskJsComments(fs.readFileSync(path.join(__dirname, "server.js"), "utf8"));
const SAFE = maskJsComments(fs.readFileSync(path.join(__dirname, "safe-write.js"), "utf8"));
const bodyOf = (src, sig) => {
  const at = src.indexOf(sig);
  if (at < 0) return "";
  let d = 0;
  for (let i = src.indexOf("{", at); i < src.length; i++) {
    if (src[i] === "{") d++;
    else if (src[i] === "}") { d--; if (d === 0) return src.slice(at, i + 1); }
  }
  return "";
};
const refusalOf = (fn) => { try { fn(); return ""; } catch (e) { return String((e && e.message) || e); } };

(async () => {
  let srv = null;
  try {
    console.log("0. The gate, as the source has it");
    const gate = bodyOf(SERVER, "function assertModWritablePath(");
    rec("⭐ assertModWritablePath judges no path by the Workshop content roots", gate.length > 0 && !/workshopContentRoots|Workshop/.test(gate), gate);
    rec("⭐ …and no other writer refuses one: nothing in server.js refuses a write as a Workshop download",
      !/Steam Workshop download, which is its author's/.test(SERVER) && !/refuse\("workshop"/.test(SERVER));
    const write = bodyOf(SAFE, "function safeModWrite(");
    rec("safeModWrite still asks the gate (cfg.assertWritable) before it backs up or writes anything",
      /^function safeModWrite\([^)]*\) \{\s*assertNotStrayWrite\(absPath\);\s*cfg\.assertWritable\(absPath\);/.test(write), write.slice(0, 200));
    rec("…and server.js hands it this gate", /safeWrite\.configure\(\{[\s\S]{0,80}assertWritable: assertModWritablePath,/.test(SERVER));

    console.log("\n1. The gate itself");
    const inItem = path.join(ITEM, "common", "country_tags", "zz_nova_countries.txt");
    const why = refusalOf(() => assertModWritablePath(inItem));
    rec("⭐⭐⭐ a file inside a Workshop download is not refused", why === "", why);
    rec("THE CONTROL: the modder's own mod folder is not refused either", refusalOf(() => assertModWritablePath(path.join(OWN, "history", "states", "1-A.txt"))) === "");
    rec("THE CONTROL: the game's own folder still is (Allow editing vanilla game files is off)",
      refusalOf(() => assertModWritablePath(path.join(world.GAME, "history", "states", "1-A.txt"))) !== "");

    console.log("\n2. safeModWrite, the one door every writer uses");
    const fresh = path.join(ITEM, "common", "names", "nova_TSL_names.txt");
    fs.mkdirSync(path.dirname(fresh), { recursive: true });   // (safeModWrite writes into a folder its caller made)
    const swWhy = refusalOf(() => SW.safeModWrite(fresh, "TSL = {}\n", "test"));
    rec("⭐⭐⭐ a new file into the Workshop download is written", swWhy === "" && fs.existsSync(fresh) && fs.readFileSync(fresh, "utf8") === "TSL = {}\n", swWhy);
    const colors = path.join(ITEM, "common", "countries", "colors.txt");
    const colorsBefore = fs.readFileSync(colors, "utf8");
    const colorsAfter = colorsBefore + "Z00 = {\n\tcolor = rgb { 1 2 3 }\n}\n";
    const owWhy = refusalOf(() => SW.safeModWrite(colors, colorsAfter, "test"));
    rec("⭐⭐⭐ overwriting one of its files is written", owWhy === "" && fs.readFileSync(colors, "utf8") === colorsAfter, owWhy);
    rec("⭐⭐ …and no .bak or temp file was left beside it (the backup goes to Nova's own store)",
      fs.readdirSync(path.dirname(colors)).join("|") === "colors.txt", fs.readdirSync(path.dirname(colors)));

    console.log("\n3. The state panel's own Save, aimed at the Workshop download");
    srv = await lib.startServer(createApp);
    const stateFile = path.join(ITEM, "history", "states", "1-A.txt");
    const r = await srv.post("/api/map/set-state", { stateId: 1, nameKey: "STATE_1", fields: { manpower: 777 } }, ITEM);
    rec("⭐⭐⭐ the Save is written into the Workshop download the modder picked",
      r.body.ok === true && /manpower\s*=\s*777/.test(fs.readFileSync(stateFile, "utf8")), { res: r.body, file: fs.readFileSync(stateFile, "utf8") });
    const ownBefore = fs.readFileSync(path.join(OWN, "history", "states", "1-A.txt"), "utf8");
    const c = await srv.post("/api/map/set-state", { stateId: 1, nameKey: "STATE_1", fields: { manpower: 777 } }, OWN);
    const ownAfter = fs.readFileSync(path.join(OWN, "history", "states", "1-A.txt"), "utf8");
    rec("THE CONTROL: the same Save on the modder's own mod is written", c.body.ok === true && ownAfter !== ownBefore && /manpower\s*=\s*777/.test(ownAfter), { res: c.body, ownAfter });

    console.log("\n4. A Workshop download BELOW the working mod is a layer, not the mod being edited");
    const below = lib.tree(ITEM);
    const a = await srv.post("/api/map/set-state", { stateId: 1, nameKey: "STATE_1", fields: { manpower: 555 } }, ADDON);
    const addonState = path.join(ADDON, "history", "states", "1-A.txt");
    rec("⭐⭐⭐ an add-on's Save is written into the add-on",
      a.body.ok === true && fs.existsSync(addonState) && /manpower\s*=\s*555/.test(fs.readFileSync(addonState, "utf8")), { res: a.body });
    rec("⭐⭐⭐ …and its Workshop base mod is byte-for-byte as it was", lib.written(below, lib.tree(ITEM)).length === 0, lib.written(below, lib.tree(ITEM)));
  } catch (e) {
    console.error("HARNESS ERROR", e && e.stack ? e.stack.split("\n").slice(0, 12).join("\n") : e);
    fails.push("harness error");
  } finally {
    if (srv) srv.close();
    world.cleanup();
  }
  console.log(`\n=== a Workshop download is the modder's to edit: ${checks} checks, ${fails.length} failed ===`);
  if (fails.length) { fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
  else if (checks < 12) { console.log("   too few checks ran"); process.exitCode = 1; }
})();
