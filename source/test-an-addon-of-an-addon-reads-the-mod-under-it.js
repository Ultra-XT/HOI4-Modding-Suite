// ⛔ #an-addon-of-an-addon-reads-the-mod-under-it — AN ADD-ON BUILT ON ANOTHER ADD-ON COPIES THE RESEARCH SCREEN THE GAME SHOWS
// UNDER IT, AND MOD HEALTH SAYS WHICH MOD ITS DESCRIPTOR SHOULD LIST.
//
// HOI4 loads every mod of the playset and uses `dependencies` only to order them, so an add-on that names only "Hellenic
// Ascendancy" runs on Millennium Dawn, which Hellenic Ascendancy names. Nova read only the names the descriptor lists: over a
// middle mod that ships no research GUI, a new research tab copied the BASE GAME's countrytechtreeview.gui into the add-on
// (measured by the review: vanilla's file plus Nova's block), where the game would have shown Millennium Dawn's screen, and
// that copy then overrides it. Mod Health listed the add-on's references into Millennium Dawn as broken, with no row saying why.
//
// What this pins, through the requests the pages send, over stand-in GUIs that each carry a marker naming the mod they belong
// to — each of the three research paths that copy a screen into a mod that has none, on a fresh set of mods each:
//   research.js's new tab, POST /api/research/create-custom-folder { folderKey, ledger, tabDdsPath, modPath, name };
//   its tab reorder, POST /api/research/reorder-tabs { modPath, order }, which built its list by hand;
//   its background upload, POST /api/research/set-folder-background (form: image, modPath, folder, spriteKey), whose reset
//   of the folder's background copies a screen in, and built its list by hand too:
//   · A → B → C, B with no research GUI: A gets C's;
//   · the Hellenic Ascendancy shape, B shipping its own: A gets B's, not C's (a dependencies-first walk would copy C's);
//   · an add-on listing both C and a B that ships one gets B's, which the game puts on top of C's;
//   · an add-on directly on C gets C's, and a mod with no dependencies the base game's (the controls);
//   · B without the C it depends on: refused, naming C as B's, and nothing written (the upload itself still succeeds, and copies
//     no screen in);
//   · a dependency cycle ends;
//   · B naming C under two names, one of them installed (the shape of md_realism_overhaul, which names Millennium Dawn under its
//     old name as well, and refused every copy once that name counted as missing): A gets C's, or B's when B ships one, and an
//     add-on listing that B and C as well (what the Mod Health row asks for) gets C's;
//   · B naming SEVERAL installed mods (Nikos Modpack's shape: a load-order list of total conversions, which the playset chooses
//     from): not followed, so the base game's, as release-1.0.8 did, rather than the first of them, and not refused;
//   · Mod Health (GET /api/mod/index?fresh=1&modPath=): A over B gets a dependency_not_listed row naming C and B, saying to add
//     C, above the broken reference it explains, without claiming B needs C in the playset; over the two-names B, one row for
//     C and none for the other name; an add-on that lists C gets none, nor one over the modpack; and a mod under it that names
//     it back is never put forward as its own dependency;
//   · every site that throws the refusal passes whose dependency each missing name is (derived from server.js).
// Binds port 0; its app data (testlib-own-app-data.js, first), mods folder, home, game user folder, Documents, an empty Workshop
// and a stand-in game folder are temp folders of its own.
"use strict";
require("./testlib-own-app-data.js"); // FIRST: before anything of Nova's decides where its app data is
const fs = require("fs");
const os = require("os");
const path = require("path");
const zlib = require("zlib");

const ENV = fs.mkdtempSync(path.join(os.tmpdir(), "nova-addon-chain-"));
const MODS = path.join(ENV, "mods");
const GAME = path.join(ENV, "game");
Object.assign(process.env, {
  HOI4_MODS_ROOT: MODS, NOVA_HOME_DIR: path.join(ENV, "home"), HOI4_USER_DIR: path.join(ENV, "hoi4-user"),
  NOVA_DOCUMENTS_DIR: path.join(ENV, "Documents"), HOI4_WORKSHOP_ROOT: path.join(ENV, "workshop"), HOI4_ROOT: GAME,
  NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
for (const d of [MODS, GAME, "home", "hoi4-user", "Documents", "workshop"]) fs.mkdirSync(path.isAbsolute(d) ? d : path.join(ENV, d), { recursive: true });
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const { createApp } = require("./server.js");
const { stripJsComments } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (detail === undefined ? "" : "   " + (typeof detail === "string" ? detail.slice(0, 300) : JSON.stringify(detail).slice(0, 300))));
  if (!ok) fails.push(label);
};
const W = (root, rel, body) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body, "utf8"); };
// The least research GUI the three paths edit: a folder_tabs strip with one tab, and that folder's container with a background
// the upload's reset moves (off its place, so the reset changes it). The marker says whose copy it is.
const GUI = (marker) => "guiTypes = {\n\tcontainerWindowType = {\n\t\tname = \"countrytechtreeview\"\n"
  + "\t\tcontainerWindowType = {\n\t\t\tname = \"folder_tabs\"\n"
  + "\t\t\tbuttonType = {\n\t\t\t\tname = \"infantry_folder_tab\"\n\t\t\t\tposition = { x = 0 y = 0 }\n\t\t\t}\n"
  + "\t\t}\n"
  + "\t\tcontainerWindowType = {\n\t\t\tname = \"infantry_folder\"\n"
  + "\t\t\ticonType = {\n\t\t\t\tname = \"infantry_bg\"\n\t\t\t\tspriteType = \"GFX_infantry_techtree_bg\"\n"
  + "\t\t\t\tposition = { x = 155 y = 210 }\n\t\t\t\tscale = 0.1\n\t\t\t}\n"
  + "\t\t}\n\t}\n}\n# GUI_OF_" + marker + "\n";
const MARKERS = ["GAME", "C", "B_SCREEN", "B_ALT", "OTHER"];
const mkMod = (folder, name, deps, gui) => {
  const dir = path.join(MODS, folder);
  const depBlock = deps && deps.length ? `dependencies={\n${deps.map((d) => `\t"${d}"\n`).join("")}}\n` : "";
  W(dir, "descriptor.mod", `version="1"\nname="${name}"\n${depBlock}supported_version="1.20.*"\n`);
  W(MODS, folder + ".mod", `version="1"\nname="${name}"\n${depBlock}path="${dir.replace(/\\/g, "/")}"\n`);
  if (gui) W(dir, "interface/countrytechtreeview.gui", GUI(gui));
  return dir;
};
const guiOf = (dir) => { const p = path.join(dir, "interface", "countrytechtreeview.gui"); return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : ""; };
const copiedFrom = (dir) => { const t = guiOf(dir); const hit = MARKERS.filter((m) => t.includes("# GUI_OF_" + m + "\n")); return hit.length === 1 ? hit[0] : hit.join("+") || "nothing"; };
// The mods on top, made afresh for each path, since each copies a screen in only when the mod has none.
const tops = (tag) => {
  const A = mkMod("top_over_middle_" + tag, "Top Over Middle " + tag, ["Chain Middle"]);
  W(A, "common/national_focus/f.txt", "focus_tree = {\n\tid = t\n\tcountry = { factor = 1 }\n"
    + "\tfocus = {\n\t\tid = top_focus\n\t\ticon = GFX_a\n\t\tx = 1\n\t\ty = 1\n\t\tcost = 1\n\t\tcompletion_reward = { add_ideas = c_idea }\n\t}\n}\n");
  return {
    A,
    overScreen: mkMod("top_over_screen_" + tag, "Top Over Screen " + tag, ["Chain Middle With Screen"]),
    both: mkMod("top_lists_both_" + tag, "Top Lists Both " + tag, ["Chain Base", "Chain Middle With Screen"]),
    direct: mkMod("top_direct_" + tag, "Top Direct " + tag, ["Chain Base"]),
    solo: mkMod("top_alone_" + tag, "Top Alone " + tag, []),
    orphan: mkMod("top_over_orphan_" + tag, "Top Over Orphan " + tag, ["Chain Middle Without Base"]),
    cyc: mkMod("top_over_cycle_" + tag, "Top Over Cycle " + tag, ["Cycle One"]),
    altNames: mkMod("top_over_two_names_" + tag, "Top Over Two Names " + tag, ["Chain Middle Two Names"]),
    altScreen: mkMod("top_over_two_names_screen_" + tag, "Top Over Two Names Screen " + tag, ["Chain Middle Two Names With Screen"]),
    bothAlt: mkMod("top_lists_two_names_and_c_" + tag, "Top Lists Two Names And C " + tag, ["Chain Middle Two Names", "Chain Base"]),
    modpack: mkMod("top_over_modpack_" + tag, "Top Over Modpack " + tag, ["Chain Modpack"]),
  };
};
// A 4x4 PNG, as test-folder-background-side-effects.js makes one: the upload reads it, then writes its own .dds.
function makePng() {
  const t = [];
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = t[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (ty, d) => {
    const l = Buffer.alloc(4); l.writeUInt32BE(d.length);
    const td = Buffer.concat([Buffer.from(ty, "ascii"), d]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td));
    return Buffer.concat([l, td, c]);
  };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(4, 0); ih.writeUInt32BE(4, 4); ih[8] = 8; ih[9] = 6;
  const raw = Buffer.concat(Array.from({ length: 4 }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(16, 200)])));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ih), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0)),
  ]);
}

let server;
(async () => {
  try {
    W(GAME, "interface/countrytechtreeview.gui", GUI("GAME"));
    const C = mkMod("chain_base", "Chain Base", [], "C");
    W(C, "common/ideas/c.txt", "ideas = {\n\tcountry = {\n\t\tc_idea = { removal_cost = -1 }\n\t}\n}\n");
    mkMod("chain_middle", "Chain Middle", ["Chain Base"]);                                 // B: no research GUI
    mkMod("chain_middle_screen", "Chain Middle With Screen", ["Chain Base"], "B_SCREEN");   // B, the Hellenic Ascendancy shape
    mkMod("chain_middle_alone", "Chain Middle Without Base", ["Chain Base Not Installed"]);
    mkMod("cycle_one", "Cycle One", ["Cycle Two"]);
    mkMod("cycle_two", "Cycle Two", ["Cycle One"]);
    // md_realism_overhaul's shape: C under its name and under an old one nothing installed answers to; without and with a GUI.
    mkMod("chain_middle_two_names", "Chain Middle Two Names", ["Chain Base", "Chain Base Under Its Old Name"]);
    mkMod("chain_middle_two_names_screen", "Chain Middle Two Names With Screen", ["Chain Base", "Chain Base Under Its Old Name"], "B_ALT");
    // Nikos Modpack's shape: a list to load after whichever of them the playset holds, two of them installed, both with a GUI.
    mkMod("other_base", "Other Base", [], "OTHER");
    mkMod("chain_modpack", "Chain Modpack", ["Modpack Entry Not Installed", "Chain Base", "Other Base", "Another Entry Not Installed"]);

    server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
    const BASE = "http://127.0.0.1:" + server.address().port;
    const post = async (route, body) => {
      const r = await fetch(BASE + route, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      return { status: r.status, body: await r.json() };
    };
    const paths = [
      // research.js, the new-tab dialog's request (no icon uploaded, so tabDdsPath is "")
      ["a new research tab", (modPath) => post("/api/research/create-custom-folder", { folderKey: "probe_folder", ledger: "army", tabDdsPath: "", modPath, name: "Probe" })],
      // research.js, the tab strip's drop: the folder keys in the order shown
      ["a tab reorder", (modPath) => post("/api/research/reorder-tabs", { modPath, order: ["infantry_folder"] })],
      // research.js setFolderBackgroundImage: the picture, the mod, the folder shown, and its background sprite
      ["a background upload", async (modPath) => {
        const fd = new FormData();
        fd.append("image", new Blob([makePng()], { type: "image/png" }), "bg.png");
        fd.append("modPath", modPath);
        fd.append("folder", "infantry_folder");
        fd.append("spriteKey", "GFX_infantry_techtree_bg");
        const r = await fetch(BASE + "/api/research/set-folder-background", { method: "POST", body: fd });
        return { status: r.status, body: await r.json() };
      }],
    ];
    let modHealthTops = null;
    for (const [what, send] of paths) {
      console.log(`\n-- ${what} copies the research screen the game shows under the mod --`);
      const m = tops(what.replace(/\W+/g, "_"));
      if (!modHealthTops) modHealthTops = m;
      const okBody = (r) => r.status === 200 && !r.body.error && r.body.ok !== false;
      for (const [label, dir, want] of [
        ["⭐ A over B over C, B with no research GUI: C's", m.A, "C"],
        ["⭐ the Hellenic Ascendancy shape, B with its own: B's, not C's", m.overScreen, "B_SCREEN"],
        ["⭐ listing both C and a B that ships one: B's, which the game puts on top", m.both, "B_SCREEN"],
        ["THE CONTROL: directly on C: C's", m.direct, "C"],
        ["THE CONTROL: no dependencies: the base game's", m.solo, "GAME"],
        ["a dependency cycle ends, and with no GUI in it: the base game's", m.cyc, "GAME"],
        ["⭐ over a B naming C under two names, one not installed, B with no GUI: C's", m.altNames, "C"],
        ["⭐ …that B shipping its own: B's", m.altScreen, "B_ALT"],
        ["⭐ …listing that B and C, as the Mod Health row asks: C's", m.bothAlt, "C"],
        ["⭐ over a mod naming several installed mods (a modpack's list): the base game's, as before, not the first of them", m.modpack, "GAME"],
      ]) {
        const r = await send(dir);
        rec(`${what}: ${label}`, okBody(r) && copiedFrom(dir) === want, { status: r.status, error: r.body.error, copiedFrom: copiedFrom(dir) });
      }
      const r = await send(m.orphan);
      if (what === "a background upload") {
        rec(`⭐ ${what}: B without the C it depends on: the picture is still taken`, okBody(r), { status: r.status, error: r.body.error });
      } else {
        const err = String(r.body.error || "");
        rec(`⭐ ${what}: B without the C it depends on: refused, naming C`, r.status === 400 && /Chain Base Not Installed/.test(err), r);
        // The add-on's descriptor names B, not C: the refusal says whose dependency C is.
        rec(`…as B's dependency, not this mod's`, /"Chain Middle Without Base" depends on "Chain Base Not Installed"/.test(err)
          && !/This mod depends on "Chain Base Not Installed"/.test(err), err);
      }
      rec(`…and no research screen is copied in`, guiOf(m.orphan) === "", copiedFrom(m.orphan));
    }

    console.log("\n-- the tab strip the page shows before any copy starts from the same screen --");
    for (const [label, folder, deps, file] of [
      ["⭐ over the two-names B: C's strip, and nothing called missing", "strip_over_two_names", ["Chain Middle Two Names"], path.join(MODS, "chain_base", "interface", "countrytechtreeview.gui")],
      ["…over the modpack: the base game's, as before", "strip_over_modpack", ["Chain Modpack"], path.join(GAME, "interface", "countrytechtreeview.gui")],
    ]) {
      // research.js loadTabStripOrder: GET /api/research/tab-order?modPath=, on a fresh add-on that owns no research GUI
      const top = mkMod(folder, "Top " + folder, deps);
      const j = await (await fetch(BASE + "/api/research/tab-order?modPath=" + encodeURIComponent(top))).json();
      rec(label, j.ok === true && j.ownsGui === false && path.resolve(String(j.guiPath || "")) === path.resolve(file)
        && (j.slots || []).length > 0 && !(j.missingBaseMods || []).length, j);
    }

    console.log("\n-- Mod Health says which mod the descriptor should list --");
    {
      const j = await (await fetch(BASE + "/api/mod/index?fresh=1&modPath=" + encodeURIComponent(modHealthTops.A))).json();
      const rows = (j.problems || []).filter((p) => p.rule === "dependency_not_listed");
      rec("⭐ A over B gets a row naming C", rows.length === 1 && rows[0].entityId === "Chain Base" && rows[0].via === "Chain Middle", rows.map((p) => [p.entityId, p.via]));
      rec("…telling the modder to add it to descriptor.mod", !!rows[0] && rows[0].file === "descriptor.mod" && /Add "Chain Base" to the dependencies in descriptor\.mod/.test(rows[0].message), rows[0] && rows[0].message);
      // A list the playset chooses from is no proof B needs C in it: the row does not claim it.
      rec("…without claiming B needs C in the playset", !!rows[0] && !/needs it in the playset/.test(rows[0].message), rows[0] && rows[0].message);
      const broken = (j.problems || []).filter((p) => p.rule === "broken_reference").map((p) => p.refId);
      const rowAt = (j.problems || []).findIndex((p) => p.rule === "dependency_not_listed");
      const brokenAt = (j.problems || []).findIndex((p) => p.rule === "broken_reference");
      rec("…above the broken reference it explains", broken.includes("c_idea") && rowAt !== -1 && rowAt < brokenAt,
        (j.problems || []).map((p) => p.rule));
      rec("…and it is counted", !!j.counts && j.counts.warnings === (j.problems || []).filter((p) => p.severity === "warning").length, j.counts);
    }
    for (const [label, dir] of [["THE CONTROL: an add-on that lists C gets no such row", modHealthTops.both], ["…nor one directly on C", modHealthTops.direct],
      ["⭐ …nor one over a modpack, whose list would have the modder add every total conversion in it", modHealthTops.modpack]]) {
      const j = await (await fetch(BASE + "/api/mod/index?fresh=1&modPath=" + encodeURIComponent(dir))).json();
      const rows = (j.problems || []).filter((p) => p.rule === "dependency_not_listed");
      rec(label, rows.length === 0, rows.map((p) => [p.entityId, p.via]));
    }
    {
      const j = await (await fetch(BASE + "/api/mod/index?fresh=1&modPath=" + encodeURIComponent(modHealthTops.altNames))).json();
      const deps = (j.problems || []).filter((p) => /^dependency_/.test(p.rule));
      rec("⭐ over the two-names B: one row, for C", deps.length === 1 && deps[0].rule === "dependency_not_listed"
        && deps[0].entityId === "Chain Base" && deps[0].via === "Chain Middle Two Names", deps.map((p) => [p.rule, p.entityId, p.via]));
    }
    {
      // A mod under this one that names this one back: the row must never tell a mod to depend on itself. The mod under it
      // also names C, which this one does not list, so the row for C is still there.
      const top = mkMod("self_top", "Self Top", ["Self Middle"]);
      mkMod("self_middle", "Self Middle", ["Self Top", "Chain Base"]);
      const j = await (await fetch(BASE + "/api/mod/index?fresh=1&modPath=" + encodeURIComponent(top))).json();
      const rows = (j.problems || []).filter((p) => p.rule === "dependency_not_listed");
      rec("⭐ a mod under it that names it back: no row asks the mod to list itself", !rows.some((p) => p.entityId === "Self Top"), rows.map((p) => [p.entityId, p.via]));
      rec("…while the mod it does not list still gets one", rows.length === 1 && rows[0].entityId === "Chain Base" && rows[0].via === "Self Middle", rows.map((p) => [p.entityId, p.via]));
    }

    console.log("\n-- every refusal says whose dependency a missing mod is --");
    {
      // DERIVED from server.js, comments stripped: a site that throws the refusal without missingUnder says "This mod depends on"
      // a mod the add-on's descriptor never names.
      const SERVER = stripJsComments(fs.readFileSync(path.join(__dirname, "server.js"), "utf8"));
      const calls = (SERVER.match(/\bbaseModMissingError\(/g) || []).length - (SERVER.match(/\bfunction baseModMissingError\(/g) || []).length;
      const passing = (SERVER.match(/\bbaseModMissingError\(missingBaseMods, [^;\n]*, missingUnder\)/g) || []).length;
      rec("every site that throws the refusal passes missingUnder", calls > 0 && passing === calls, passing + " of " + calls);
    }
  } catch (e) {
    console.error(e);
    fails.push("threw: " + e.message);
  } finally {
    if (server) { try { server.closeAllConnections(); } catch (_) { /* older node */ } server.close(); }
    try { fs.rmSync(ENV, { recursive: true, force: true }); } catch (_) { /* temp: left to the OS */ }
    for (const f of fails) console.log("   FAILED: " + f);
    console.log("\n" + (fails.length ? "FAILED " + fails.length + "/" + checks : "PASSED " + checks + "/" + checks));
    process.exitCode = fails.length ? 1 : 0;
    setTimeout(() => process.exit(process.exitCode), 300).unref();
  }
})();
