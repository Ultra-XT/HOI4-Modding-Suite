// #mio-save-rebuilds-designer-twin — SAVING A COMPANY WROTE A SECOND COPY OF AN IDEA, AND WIPED THE HAND EDITS IN ITS OWN.
//
// The Companies editor always asks for the "works without Arms Against Tyranny" twin: a legacy `designer = yes` idea of
// the same id in common/ideas/nova_companies.txt. The duplicate-id guard looks at organization ids only, so:
//   (a) saving a company whose id is already a designer idea somewhere the game loads (Millennium Dawn ships every
//       company in both forms; GRE_eas_materiel_manufacturer is in its zz_defence_companies.txt) wrote a second
//       definition, which the game reports as "Duplicate idea" and resolves by keeping one copy — and said ok;
//   (b) every save rebuilt the twin from the company, so `traits = { … }` or `modifier = { … }` added to it by hand were
//       deleted at the next save of that company.
// Now the twin is skipped, with the reason in the response and on the page, when another file in the mod, a dependency
// or the base game defines the idea (a file shadowed at the same path does not load, so it does not count); and an
// existing twin has only the sections the company owns rewritten (allowed, research_bonus).
//
// The request is the editor's own (public/mio-editor.js save(): writeIdeaFallback is always true).
// Binds port 0 (the OS picks it), so it claims none. Every write stays in this test's own temp folder: its app data,
// home, game user folder, Documents, mods folder, an empty Workshop and a stand-in game folder (HOI4_ROOT).
// Run: node test-a-company-designer-twin-is-never-a-second-idea.js
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { maskJsComments } = require("./testlib-strip-comments.js");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-miotwin-"));
const APP = path.join(ROOT, "appdata");
const GAME = path.join(ROOT, "game");
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(ROOT, "home"),
  HOI4_USER_DIR: path.join(ROOT, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(ROOT, "Documents"),
  HOI4_MODS_ROOT: path.join(ROOT, "mods"), HOI4_WORKSHOP_ROOT: path.join(ROOT, "workshop"),
  HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off",
});
for (const d of ["appdata", "home", "hoi4-user", "Documents", "mods", "workshop", "game"]) fs.mkdirSync(path.join(ROOT, d), { recursive: true });
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const server = require("./server.js");

const fails = [];
let checks = 0;
function rec(label, cond, detail) {
  checks++;
  if (cond) console.log("  ok   " + label);
  else {
    const why = String(JSON.stringify(detail === undefined ? "" : detail)).slice(0, 400); // one line: the runner shows only the tail
    fails.push(label + "  -> " + why);
    console.log("  FAIL " + label + "  -> " + why);
  }
}

const MODS = process.env.HOI4_MODS_ROOT;
const posix = (p) => p.split(path.sep).join("/");
const w = (abs, text) => { fs.mkdirSync(path.dirname(abs), { recursive: true }); fs.writeFileSync(abs, text); };
function mkMod(folder, name, deps) {
  const dir = path.join(MODS, folder);
  const depLines = deps && deps.length ? `dependencies={\n${deps.map((d) => `\t"${d}"`).join("\n")}\n}\n` : "";
  w(path.join(dir, "descriptor.mod"), `name="${name}"\nsupported_version="1.20.*"\n${depLines}`);
  w(path.join(MODS, `${folder}.mod`), `name="${name}"\npath="${posix(dir)}"\nsupported_version="1.20.*"\n${depLines}`);
  return dir;
}
const designerIdea = (cat, id) => `ideas = {\n\t${cat} = {\n\t\tdesigner = yes\n\t\t${id} = {\n\t\t\tpicture = generic_tank_manufacturer_1\n\t\t\tallowed = { original_tag = GER }\n\t\t\tresearch_bonus = { CAT_armor = 0.155 }\n\t\t\ttraits = { tank_manufacturer }\n\t\t}\n\t}\n}\n`;

// The base game, a base mod and an add-on over it, each defining a designer idea the add-on then makes a company of.
w(path.join(GAME, "common", "ideas", "game_ideas.txt"), designerIdea("tank_manufacturer", "VGT_game_tank_manufacturer"));
const BASE = mkMod("vgt_base", "VGT Base");
w(path.join(BASE, "common", "ideas", "base_ideas.txt"), designerIdea("tank_manufacturer", "VGT_base_tank_manufacturer"));
// …and one the add-on SHADOWS: it ships a file at the same path, so the base mod's copy never loads.
w(path.join(BASE, "common", "ideas", "shadowed.txt"), designerIdea("tank_manufacturer", "VGT_shadowed_tank_manufacturer"));
const MOD = mkMod("vgt_addon", "VGT Addon", ["VGT Base"]);
w(path.join(MOD, "common", "ideas", "shadowed.txt"), "ideas = {\n}\n");
w(path.join(MOD, "common", "ideas", "zz_defence_companies.txt"), designerIdea("materiel_manufacturer", "VGT_thales_materiel_manufacturer"));
const TWIN = path.join(MOD, "common", "ideas", "nova_companies.txt");

// A brand-new company, as the editor's save() posts it (no loadedId yet, so no previousId).
const newBody = (id, over) => Object.assign({
  modPath: MOD, id, name: "Works " + id.slice(4, 10), desc: "", allowedTag: "GER", icon: "", fileName: "nova_mio.txt",
  equipmentType: ["mio_cat_eq_all_medium_tank"], researchCategories: ["CAT_armor"], include: [],
  initial: { equipmentBonus: {}, productionBonus: {} },
  traits: [{ token: id + "_t", name: "Trait", x: 0, y: 0, relativeTo: "", icon: "", parents: [], equipmentBonus: { reliability: 0.05 }, productionBonus: {} }],
  writeIdeaFallback: true, companyType: "tank_manufacturer", previousId: "",
}, over || {});
const twinDefines = (id) => fs.existsSync(TWIN) && new RegExp(`(^|\\s)${id}\\s*=\\s*\\{`).test(fs.readFileSync(TWIN, "utf8"));

const srv = server.createApp().listen(0, "127.0.0.1", async () => {
  const PORT = srv.address().port;
  const post = (u, b) => fetch(`http://127.0.0.1:${PORT}${u}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json());
  try {
    // ── (a) an idea the game already loads: no twin, and the response says why ─────────────────────────────────
    for (const [label, id, cat, where] of [
      ["the mod's own zz_defence_companies.txt", "VGT_thales_materiel_manufacturer", "materiel_manufacturer", "zz_defence_companies.txt"],
      ["the base mod's base_ideas.txt", "VGT_base_tank_manufacturer", "tank_manufacturer", "VGT Base"],
      ["the base game's game_ideas.txt", "VGT_game_tank_manufacturer", "tank_manufacturer", "the base game"],
    ]) {
      console.log(`\n[a company whose id is already an idea in ${label}]`);
      const r = await post("/api/mio", newBody(id, { companyType: cat }));
      rec("the company is saved", r && r.ok, r);
      rec(`⭐ no second definition of ${id} is written into nova_companies.txt`, !twinDefines(id), fs.existsSync(TWIN) ? fs.readFileSync(TWIN, "utf8").slice(0, 400) : "(no file)");
      const fb = (r && r.ideaFallback) || {};
      rec(`…and the response says it was skipped, and where the idea is (${where})`, fb.ok === false && fb.skipped === true && String(fb.reason || "").includes(where), fb);
    }

    // ── a file the add-on shadows at the same path does not load, so it is no reason to skip ────────────────────
    console.log("\n[a company whose id is defined only in a base-mod file the add-on replaces at the same path]");
    {
      const r = await post("/api/mio", newBody("VGT_shadowed_tank_manufacturer"));
      rec("the company is saved, with its twin", r && r.ok && r.ideaFallback && r.ideaFallback.ok === true, r && r.ideaFallback);
      rec("…which nova_companies.txt now defines", twinDefines("VGT_shadowed_tank_manufacturer"), "");
    }

    // ── (b) an existing twin keeps what was written into it by hand ──────────────────────────────────────────────
    console.log("\n[a twin edited by hand, then the company saved again]");
    {
      const id = "VGT_hand_tank_manufacturer";
      const r1 = await post("/api/mio", newBody(id));
      rec("the first save writes the twin (the control: nothing else defines it)", r1 && r1.ok && r1.ideaFallback && r1.ideaFallback.ok === true && twinDefines(id), r1 && r1.ideaFallback);
      let t = fs.readFileSync(TWIN, "utf8");
      const open = new RegExp(`(^|\\n)([ \\t]*)${id}[ \\t]*=[ \\t]*\\{[^\\n]*\\n`).exec(t);
      rec("PRECONDITION: the twin's block is found", !!open, t.slice(0, 600));
      if (open) {
        const ind = open[2] + "\t";
        const at = open.index + open[0].length;
        t = t.slice(0, at) + `${ind}# hand-added\n${ind}traits = { my_hand_trait }\n${ind}modifier = { political_power_gain = 0.05 }\n` + t.slice(at);
        t = t.replace(/(\n[ \t]*cost[ \t]*=[ \t]*)150\b/, (_m, head) => head + "120");
        fs.writeFileSync(TWIN, t);
      }
      rec("PRECONDITION: the hand edits are in the file", /traits = \{ my_hand_trait \}/.test(t) && /cost = 120/.test(t), t.slice(0, 800));
      const r2 = await post("/api/mio", newBody(id, { allowedTag: "ITA", researchCategories: ["CAT_armor", "CAT_artillery"] }));
      rec("the second save goes through, with the twin", r2 && r2.ok && r2.ideaFallback && r2.ideaFallback.ok === true, r2);
      const all = fs.readFileSync(TWIN, "utf8");
      // This twin's own block (the file holds the other companies' twins too).
      const after = (() => {
        const m = new RegExp(`(^|\\s)${id}\\s*=\\s*\\{`).exec(all);
        if (!m) return "";
        let d = 0;
        for (let k = all.indexOf("{", m.index); k < all.length; k++) {
          if (all[k] === "{") d++;
          else if (all[k] === "}" && --d === 0) return all.slice(m.index, k + 1);
        }
        return "";
      })();
      rec("⭐ the hand-added traits survive", /traits = \{ my_hand_trait \}/.test(after), after);
      rec("⭐ …and the hand-added modifier", /modifier = \{ political_power_gain = 0\.05 \}/.test(after), after);
      rec("…and the note above them", /# hand-added\r?\n[ \t]*traits = \{ my_hand_trait \}/.test(after), after);
      rec("…and the cost the modder set", /\bcost = 120\b/.test(after) && !/\bcost = 150\b/.test(after), after);
      rec("…while the gate the company owns follows the company (GER -> ITA)", /original_tag = ITA/.test(after) && !/original_tag = GER/.test(after), after);
      rec("…and so does its research bonus", /CAT_artillery = 0\.10/.test(after), after);
      rec("…and the twin is still defined once", (all.match(new RegExp(`(^|\\s)${id}\\s*=\\s*\\{`, "g")) || []).length === 1, all);
    }

    // ── a twin an earlier save wrote, for an idea another file now defines: named, never deleted ─────────────────
    console.log("\n[a company saved before, whose id another of the mod's files now defines as an idea]");
    {
      const id = "VGT_later_tank_manufacturer";
      const r1 = await post("/api/mio", newBody(id));
      rec("the first save writes the twin", r1 && r1.ok && r1.ideaFallback && r1.ideaFallback.ok === true && twinDefines(id), r1 && r1.ideaFallback);
      w(path.join(MOD, "common", "ideas", "later_companies.txt"), designerIdea("tank_manufacturer", id));
      const r2 = await post("/api/mio", newBody(id));
      const fb = (r2 && r2.ideaFallback) || {};
      rec("the next save skips the twin, naming the other file", fb.skipped === true && /later_companies\.txt/.test(fb.reason || ""), fb);
      rec("…says the earlier copy is still in nova_companies.txt", /earlier save wrote into common\/ideas\/nova_companies\.txt/.test(fb.reason || ""), fb);
      rec("…and leaves that copy alone (one of the two may carry edits)", twinDefines(id), "");
    }

    // ── the page says why ────────────────────────────────────────────────────────────────────────────────────────
    console.log("\n[the Companies editor's status line]");
    {
      const code = maskJsComments(fs.readFileSync(path.join(__dirname, "public", "mio-editor.js"), "utf8"));
      rec("the status line shows the server's reason when the twin was skipped", /ideaFallback\.skipped/.test(code) && /ideaFallback\.reason/.test(code), "");
    }
  } catch (e) {
    rec("the run finished without an exception", false, e && e.stack);
  } finally {
    try { srv.closeAllConnections(); } catch (_) {}
    srv.close();
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
    console.log(`\ntest-a-company-designer-twin-is-never-a-second-idea: ${checks - fails.length}/${checks} checks passed`);
    if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
  }
});
srv.on("error", (e) => { console.error("listen error:", e.message); process.exit(1); });
