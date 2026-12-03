// ⛔ #a-new-addon-lists-the-mods-its-base-is-built-on — A MOD NOVA CREATES AS AN ADD-ON OF AN ADD-ON LISTS THE MOD UNDER THAT ONE TOO,
// ABOVE IT, AS THE GAME LOADS THEM.
//
// Home's Create a New Mod (and the wizard's two Create buttons) wrote only the mod the modder picked into descriptor.mod. Picked
// "+++Easybuff - Millennium Dawn", the new add-on runs on Millennium Dawn in game, since Easybuff names it, but every page of Nova
// reads only the mods a descriptor lists: Country Setup showed the base game's 1936 Germany, and Save Details copied that file into
// the add-on, where in game it replaces Millennium Dawn's Germany (measured by the triage: 57,916 bytes, capital 64, GER_1936).
// Mod Health's own dependency_not_listed row flagged the descriptor Nova had written seconds earlier.
//
// Now each picked mod is written after the mods it is built on, deepest first, as dependencyChainRoots walks them (one installed
// base per mod, a modpack's list not followed), and only names the modder did not list themselves. BEFORE, not after: Nova layers
// the listed mods in the order listed, the last one on top, so "Easybuff, Millennium Dawn" would put Millennium Dawn's files over
// Easybuff's on every page, where the game puts Easybuff's on top.
//
// What this pins, through the bodies the pages send (home.js { modName, dependencies: [the picked name] }; app.js's wizard
// { modName, displayName, dependencies } and { modName, countryName, countryTag, capitalStateId, color, dependencies }):
//   · over B (built on C, shipping nothing): C is listed above B, in descriptor.mod and in the launcher's .mod; Mod Health has no
//     dependency_not_listed row; the catalog has C's own country, and a country C ships its history for reads C's file, not the
//     base game's (the Easybuff case);
//   · over a B that ships the same history file as C (the Hellenic Ascendancy shape): B's file is read, not C's, which is what the
//     wrong order (B, then C) would show;
//   · deeper (D over B over C): C, B, D;
//   · what the modder listed is kept as listed: [C, B] unchanged, [B, C] not reordered and nothing added, a name in other capitals
//     not given a second spelling;
//   · a B naming C under two names, one not installed: only C's installed name is added;
//   · a modpack (names several installed mods): nothing added; a mod that is not installed: nothing added; no dependencies: no block;
//   · a dependency cycle ends, with the picked mod last;
//   · the wizard's storyline template: C listed above B, and its country's definition file does not take the name of one C ships,
//     which in game would replace C's;
//   · the Mod Health row for a hand-made add-on says to add the mod ABOVE the one it is built under.
// Binds port 0; its app data (testlib-own-app-data.js, first), mods folder, home, game user folder, Documents, an empty Workshop and
// a stand-in game folder are temp folders of its own.
"use strict";
require("./testlib-own-app-data.js"); // FIRST: before anything of Nova's decides where its app data is
const fs = require("fs");
const os = require("os");
const path = require("path");

const ENV = fs.mkdtempSync(path.join(os.tmpdir(), "nova-new-addon-chain-"));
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

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (detail === undefined ? "" : "   " + (typeof detail === "string" ? detail.slice(0, 300) : JSON.stringify(detail).slice(0, 300))));
  if (!ok) fails.push(label);
};
const W = (root, rel, body) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body, "utf8"); };
const mkMod = (folder, name, deps) => {
  const dir = path.join(MODS, folder);
  const depBlock = deps && deps.length ? `dependencies={\n${deps.map((d) => `\t"${d}"\n`).join("")}}\n` : "";
  W(dir, "descriptor.mod", `version="1"\nname="${name}"\n${depBlock}supported_version="1.20.*"\n`);
  W(MODS, folder + ".mod", `version="1"\nname="${name}"\n${depBlock}path="${dir.replace(/\\/g, "/")}"\n`);
  return dir;
};
// The names a descriptor lists, in order, read the way the game reads them: the strings inside dependencies={ }.
const listed = (file) => {
  if (!fs.existsSync(file)) return null;
  const m = /\bdependencies\s*=\s*\{([\s\S]*?)\}/.exec(fs.readFileSync(file, "utf8"));
  return m ? (m[1].match(/"([^"]*)"/g) || []).map((s) => s.slice(1, -1)) : [];
};
const history = (tag, marker, capital) => `capital = ${capital}\nset_politics = {\n\truling_party = neutrality\n\tlast_election = "1936.1.1"\n\telection_frequency = 48\n\telections_allowed = no\n}\n# HISTORY_OF_${marker}\n`;

let server;
(async () => {
  try {
    // The base game: one state (the storyline's capital) and a country of its own, GMC, whose history C ships again.
    W(GAME, "history/states/1-Somewhere.txt", "state = {\n\tid = 1\n\tname = \"STATE_1\"\n\tmanpower = 1000\n\tstate_category = town\n\thistory = {\n\t\towner = GMC\n\t}\n\tprovinces = {\n\t\t1\n\t}\n}\n");
    W(GAME, "common/country_tags/00_countries.txt", "GMC = \"countries/Game Country.txt\"\n");
    W(GAME, "common/countries/Game Country.txt", "graphical_culture = western_european_gfx\ngraphical_culture_2d = western_european_2d\ncolor = { 10 20 30 }\n");
    W(GAME, "history/countries/GMC - Game Country.txt", history("GMC", "GAME", 1));
    // C, the mod at the bottom (Millennium Dawn's place): a country of its own, its own GMC history, a TST history that the
    // Hellenic Ascendancy-shaped B ships too, and a country definition file whose name the storyline will reach for.
    const C = mkMod("chain_base", "Chain Base", []);
    W(C, "common/country_tags/c_countries.txt", "TSC = \"countries/Testland C.txt\"\n");
    W(C, "common/countries/Testland C.txt", "graphical_culture = western_european_gfx\ngraphical_culture_2d = western_european_2d\ncolor = { 40 50 60 }\n");
    W(C, "common/countries/Shared Land.txt", "graphical_culture = western_european_gfx\ngraphical_culture_2d = western_european_2d\ncolor = { 70 80 90 }\n");
    W(C, "history/countries/TSC - Testland C.txt", history("TSC", "C", 1));
    W(C, "history/countries/GMC - Game Country.txt", history("GMC", "C", 1));
    W(C, "history/countries/TST - Shared.txt", history("TST", "C", 1));
    mkMod("chain_middle", "Chain Middle", ["Chain Base"]);                                  // B: Easybuff's place, ships nothing of these
    const BS = mkMod("chain_middle_files", "Chain Middle With Files", ["Chain Base"]);      // B, the Hellenic Ascendancy shape
    W(BS, "history/countries/TST - Shared.txt", history("TST", "B", 1));
    mkMod("chain_top", "Chain Top", ["Chain Middle"]);                                      // D over B over C
    mkMod("chain_middle_two_names", "Chain Middle Two Names", ["Chain Base", "Chain Base Under Its Old Name"]);
    mkMod("other_base", "Other Base", []);
    mkMod("chain_modpack", "Chain Modpack", ["Modpack Entry Not Installed", "Chain Base", "Other Base", "Another Entry Not Installed"]);
    mkMod("cycle_one", "Cycle One", ["Cycle Two"]);
    mkMod("cycle_two", "Cycle Two", ["Cycle One"]);

    server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
    const BASE = "http://127.0.0.1:" + server.address().port;
    const post = async (route, body) => {
      const r = await fetch(BASE + route, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      let j = {};
      try { j = await r.json(); } catch (_) { /* no body */ }
      return { status: r.status, body: j };
    };
    const get = async (route) => (await fetch(BASE + route)).json();
    // home.js's Create: the name typed and the one mod picked (or none).
    const homeCreate = (modName, dependencies) => post("/api/mod/create", { modName, dependencies });
    const made = (r) => r.status === 200 && r.body && r.body.ok === true && !!r.body.modRoot;
    const both = (r) => {
      const local = listed(path.join(r.body.modRoot, "descriptor.mod"));
      // /api/mod/create names the launcher's .mod; the storyline template answers only the slug, and its .mod is <slug>.mod
      // beside the folder, where both routes write it.
      const launcher = listed(r.body.launcherDescriptorPath || path.join(MODS, `${r.body.slug}.mod`));
      return { local, launcher, same: JSON.stringify(local) === JSON.stringify(launcher) };
    };

    console.log("\n-- over B, which is built on C: C is listed above B --");
    let overB;
    {
      const r = await homeCreate("Addon Over Middle", ["Chain Middle"]);
      rec("the mod is made", made(r), r);
      overB = r.body.modRoot;
      const d = both(r);
      rec("⭐ descriptor.mod lists C above B", JSON.stringify(d.local) === JSON.stringify(["Chain Base", "Chain Middle"]), d.local);
      rec("…and so does the launcher's .mod beside the folder", d.same, d);
      const j = await get("/api/mod/index?fresh=1&modPath=" + encodeURIComponent(overB));
      const rows = (j.problems || []).filter((p) => /^dependency_/.test(p.rule));
      rec("⭐ Mod Health has no dependency row for the descriptor Nova just wrote", rows.length === 0, rows.map((p) => [p.rule, p.entityId]));
      const cat = await get("/api/countries/catalog?modPath=" + encodeURIComponent(overB));
      const tags = (Array.isArray(cat) ? cat : (cat.countries || cat.items || [])).map((c) => c && c.tag);
      rec("⭐ the catalog the pickers get has C's own country", tags.includes("TSC"), tags);
      const gmc = await get("/api/history/country-details?tag=GMC&modPath=" + encodeURIComponent(overB));
      rec("⭐ a country whose history C ships reads C's file, not the base game's (the Easybuff case)",
        !!gmc.filePath && path.resolve(gmc.filePath) === path.resolve(path.join(C, "history/countries/GMC - Game Country.txt")), gmc.filePath);
    }

    console.log("\n-- over a B that ships the same history file as C (the Hellenic Ascendancy shape) --");
    {
      const r = await homeCreate("Addon Over Middle With Files", ["Chain Middle With Files"]);
      rec("the mod is made", made(r), r);
      const d = both(r);
      rec("⭐ C above B", JSON.stringify(d.local) === JSON.stringify(["Chain Base", "Chain Middle With Files"]) && d.same, d);
      const tst = await get("/api/history/country-details?tag=TST&modPath=" + encodeURIComponent(r.body.modRoot));
      rec("⭐ B's file is read, as the game loads B over C (C listed after B would show C's)",
        !!tst.filePath && path.resolve(tst.filePath) === path.resolve(path.join(BS, "history/countries/TST - Shared.txt")), tst.filePath);
    }

    console.log("\n-- deeper, and what the modder listed themselves --");
    for (const [label, name, deps, want] of [
      ["⭐ D over B over C: C, B, D", "Addon Over Top", ["Chain Top"], ["Chain Base", "Chain Middle", "Chain Top"]],
      ["THE CONTROL: C and B listed in that order: unchanged", "Addon Lists Both", ["Chain Base", "Chain Middle"], ["Chain Base", "Chain Middle"]],
      ["⭐ B and C listed the other way round: not reordered, nothing added", "Addon Lists Both Backwards", ["Chain Middle", "Chain Base"], ["Chain Middle", "Chain Base"]],
      ["⭐ C listed in other capitals: no second spelling added", "Addon Lists C Lowercase", ["chain base", "Chain Middle"], ["chain base", "Chain Middle"]],
      ["⭐ B naming C under two names, one not installed: only C's installed name", "Addon Over Two Names", ["Chain Middle Two Names"], ["Chain Base", "Chain Middle Two Names"]],
      ["⭐ a modpack (names several installed mods): nothing added", "Addon Over Modpack", ["Chain Modpack"], ["Chain Modpack"]],
      ["a mod that is not installed: nothing added", "Addon Over Missing", ["Not Installed Anywhere"], ["Not Installed Anywhere"]],
      ["THE CONTROL: directly on C: C alone", "Addon Over Base", ["Chain Base"], ["Chain Base"]],
      ["THE CONTROL: no dependencies: no block", "Standalone Mod", [], []],
    ]) {
      const r = await homeCreate(name, deps);
      const d = made(r) ? both(r) : null;
      rec(label, !!d && JSON.stringify(d.local) === JSON.stringify(want) && d.same, d || r);
    }
    {
      const r = await homeCreate("Addon Over Cycle", ["Cycle One"]);
      const d = made(r) ? both(r) : null;
      rec("a dependency cycle ends, with the picked mod last", !!d && d.local[d.local.length - 1] === "Cycle One" && d.same, d || r);
    }

    console.log("\n-- the wizard's two Create buttons --");
    {
      // app.js createModFromWizard: { modName, displayName, dependencies } from the add-on field, split on commas and new lines.
      const r = await post("/api/mod/create", { modName: "Wizard Addon", displayName: "Wizard Addon", dependencies: ["Chain Middle"] });
      const d = made(r) ? both(r) : null;
      rec("⭐ the wizard's Create: C above B", !!d && JSON.stringify(d.local) === JSON.stringify(["Chain Base", "Chain Middle"]) && d.same, d || r);
    }
    {
      // app.js createTemplateFromWizard: the storyline's country is named after a country C ships a definition file for.
      const r = await post("/api/mod/create-template", {
        modName: "Storyline Addon", countryName: "Shared Land", countryTag: "SHL", capitalStateId: 1, color: "120 10 50", dependencies: ["Chain Middle"],
      });
      const d = made(r) ? both(r) : null;
      rec("⭐ the storyline template: C above B", !!d && JSON.stringify(d.local) === JSON.stringify(["Chain Base", "Chain Middle"]) && d.same, d || r);
      const tagsFile = made(r) ? path.join(r.body.modRoot || "", "common", "country_tags", "custom_countries.txt") : "";
      const tagLine = tagsFile && fs.existsSync(tagsFile) ? fs.readFileSync(tagsFile, "utf8") : "";
      rec("⭐ …and its country's file does not take the name of C's, which in game would replace C's",
        /^SHL = "countries\/[^"]+\.txt"/m.test(tagLine) && !/"countries\/Shared Land\.txt"/.test(tagLine), tagLine.trim());
    }

    console.log("\n-- the Mod Health row says where the line goes --");
    {
      const hand = mkMod("hand_made_addon", "Hand Made Addon", ["Chain Middle"]);
      const j = await get("/api/mod/index?fresh=1&modPath=" + encodeURIComponent(hand));
      const rows = (j.problems || []).filter((p) => p.rule === "dependency_not_listed");
      rec("THE CONTROL: a hand-made add-on over B still gets the row", rows.length === 1 && rows[0].entityId === "Chain Base", rows.map((p) => [p.entityId, p.via]));
      rec("⭐ …saying to add C above B", !!rows[0] && /Add "Chain Base" to the dependencies in descriptor\.mod, above "Chain Middle"/.test(rows[0].message), rows[0] && rows[0].message);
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
