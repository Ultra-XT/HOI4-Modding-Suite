// ⛔ #one-id-twice-in-one-file — A FILE THAT DEFINES ONE ID TWICE IS NOT WRITTEN BY THAT ID.
//
// A modder copies an event (or a decision, a character…) in a text editor to start a new one, and the copy still has the old
// id. The page lists both cards, and each writer found its block by the id alone. Reproduced on a scratch mod through the pages,
// at 0c3f520a: events/dup.txt holds two `id = dup.1` blocks ("First block" with add_political_power = 11, "Second block" with
// add_stability = 0.22) and a bystander dup.2. Opening the second card and pressing Save with no edit wrote its option over
// the first block's and the text "First block" was gone; renaming it to dup.5 removed BOTH blocks and wrote one; Delete took
// both. Decisions: a Save on the second vgt_dd card put its cost and effect into the first; a rename deleted the first and kept
// the copy, saying "the old definition was removed, so it isn't defined twice"; Delete removed the first. Every answer was a
// success.
//
// Now each writer counts the blocks holding the id before its first write, with the reader it writes with, and when a file has
// more than one it writes nothing, takes no backup, and names the id, the file and each line. What this pins, through the
// requests public/events.js and public/decisions.js send (their bodies copied off the pages' own fetch calls):
//   · events: Save, rename (either the old or the new id twice) and Delete on a file holding an id twice are refused, the
//     file and its localisation byte-identical and no backup taken;
//   · decisions: Save, rename and Delete the same way, including a category the file declares twice with the decision in both;
//   · THE CONTROLS: an id the file defines once is saved, renamed and deleted as before, beside the duplicate and in a file of
//     its own; the same id in two FILES is still deleted from the one named (#event-wrong-file-targeted); the same decision id
//     in two categories, and a category declared twice holding the decision once, are saved as before.
// Binds port 0, so it claims none. Every folder Nova writes to is this test's own mkdtemp sandbox.
// Run: node run-tests.js one-id-twice-in-one-file
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-one-id-twice-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game");
for (const d of [APP, MODS, GAME, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "workshop")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"), HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const { createApp } = require("./server.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  const why = ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700);
  console.log((ok ? "  ok   " : "  FAIL ") + label + why);
  // The runner shows a failing file's last lines only, so the summary carries the detail.
  if (!ok) fails.push(label + why);
};
const BOM = String.fromCharCode(0xfeff);
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, "utf8"); };
const walk = (d, out = []) => { let e = []; try { e = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return out; } for (const x of e) { const p = path.join(d, x.name); if (x.isDirectory()) walk(p, out); else out.push(p); } return out; };
const backups = () => walk(path.join(APP, "NovaModdingSuite", "backups")).length;
// Every file of a mod, relative path -> bytes, to show a refusal changed nothing anywhere in it.
const snap = (mod) => Object.fromEntries(walk(mod).map((p) => [path.relative(mod, p).replace(/\\/g, "/"), fs.readFileSync(p).toString("hex")]));
const sameSnap = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const DESC = (name) => `version="1.0"\nname="${name}"\nsupported_version="1.*"\n`;
function mkMod(folder, files) {
  const dir = path.join(MODS, folder);
  put(path.join(dir, "descriptor.mod"), DESC(folder));
  put(path.join(MODS, folder + ".mod"), DESC(folder) + `path="${dir.replace(/\\/g, "/")}"\n`);
  for (const [rel, text] of Object.entries(files)) put(path.join(dir, ...rel.split("/")), text);
  return dir;
}

// ── Events: two blocks with the id dup.1, told apart by their title key and their option; a bystander dup.2 ─────────────────
const EV = (id, titleKey, effect) => `country_event = {\n\tid = ${id}\n\ttitle = ${titleKey}\n\tdesc = dup.1.d\n\tis_triggered_only = yes\n\n\toption = {\n\t\tname = ${id}.a\n\t\t${effect}\n\t}\n}\n`;
const DUP_EVENTS = {
  "events/dup.txt": "add_namespace = dup\n\n" +
    "# block A: the first dup.1\n" + EV("dup.1", "dup.1.t", "add_political_power = 11") + "\n" +
    "# block B: the second dup.1\n" + EV("dup.1", "dup.1.tb", "add_stability = 0.22") + "\n" +
    "# bystander\n" + EV("dup.2", "dup.2.t", "add_war_support = 0.33"),
  "localisation/english/dup_l_english.yml": BOM + "l_english:\n" +
    ' dup.1.t:0 "First block"\n dup.1.tb:0 "Second block"\n dup.1.d:0 "Shared desc"\n dup.1.a:0 "Ok"\n dup.2.t:0 "Bystander"\n dup.2.a:0 "Fine"\n',
};
// What public/events.js posts for a card: every box the page has, as it read them off the event.
const evBody = (mod, over) => Object.assign({
  modPath: mod, namespace: "dup", id: "1", type: "country_event", title: "Second block", description: "Shared desc", picture: "",
  triggeredOnly: "yes", hidden: "no", fireOnce: "no", major: "no", mtthDays: 0, trigger: "", immediate: "", after: "", timeoutDays: 0,
  options: [{ name: "dup.1.a", title: "Ok", script: "add_stability = 0.22", aiChance: null, trigger: "" }],
}, over);

// ── Decisions: a category holding vgt_dd twice (cost 11 and 22) and a bystander vgt_other ─────────────────────────────────────
const DEC = (id, cost, eff) => `\t${id} = {\n\t\tcost = ${cost}\n\t\tcomplete_effect = {\n\t\t\t${eff}\n\t\t}\n\t}\n`;
const DUP_DECISIONS = {
  "common/decisions/categories/vgt_categories.txt": "vgt_category = {\n}\nvgt_other_category = {\n}\n",
  "common/decisions/vgt_decisions.txt": "vgt_category = {\n" +
    "\t# first vgt_dd\n" + DEC("vgt_dd", 11, "add_political_power = 11") +
    "\t# second vgt_dd (a copy being made into a new decision)\n" + DEC("vgt_dd", 22, "add_stability = 0.22") +
    "\t# bystander\n" + DEC("vgt_other", 33, "add_war_support = 0.33") + "}\n",
  "localisation/english/vgt_l_english.yml": BOM + "l_english:\n" +
    ' vgt_category:0 "Vgt Matters"\n vgt_dd:0 "Shared title"\n vgt_other:0 "Bystander"\n vgt_one:0 "Once"\n',
};
// What public/decisions.js posts for a card (the page's own body, read off a real Save of the second vgt_dd card).
const decBody = (mod, over) => Object.assign({
  modPath: mod, categoryId: "vgt_category", id: "vgt_dd", fileName: "vgt_decisions.txt", categoryIcon: "",
  previousId: "vgt_dd", previousCategoryId: "vgt_category", name: "Shared title", loadedName: "Shared title",
  cost: "22", icon: "", days: "0", fireOnce: "no", available: "", modifier: "", effect: "add_stability = 0.22", decisionType: "normal",
  scope: "country", cooldown: "0", targetTrigger: "", removeEffect: "", activation: "", cancelTrigger: "", selectableMission: "",
  cancelEffect: "", targetRootTrigger: "", targetArray: "", aiHintPpCost: "", fixedRandomSeed: "", targetNonExisting: "",
  targetsDynamic: "", isGood: "no", visible: "", allowed: "", aiWillDo: "", priority: "", cancelIfNotVisible: "",
  customCostText: "", customCostTrigger: "", targetedModifier: "", removeTrigger: "", onMapMode: "", highlightStates: "",
}, over);

// ── Characters: dupc.txt holds TST_dup twice (a political advisor costing 100, then a theorist copy costing 150) ────────────
const CHAR = (token, slot, cost) => `\t${token} = {\n\t\tname = ${token}\n\t\tadvisor = {\n\t\t\tslot = ${slot}\n\t\t\tidea_token = ${token}\n\t\t\tcost = ${cost}\n\t\t\tallowed = { original_tag = TST }\n\t\t}\n\t}\n`;
const DUP_CHARACTERS = {
  "common/characters/dupc.txt": "characters = {\n\t# first TST_dup\n" + CHAR("TST_dup", "political_advisor", 100) +
    "\t# second TST_dup (a copy being made into a new character)\n" + CHAR("TST_dup", "theorist", 150) + CHAR("TST_other", "political_advisor", 50) + "}\n",
  "common/characters/other.txt": "characters = {\n}\n",
  "localisation/english/tst_l_english.yml": BOM + 'l_english:\n TST_dup:0 "Doppel Ganger"\n TST_other:0 "Other Guy"\n',
};
// What public/characters.js posts: loadChar() fills the form from the card's record, collect() reads it back.
const charBody = (mod, c, over) => Object.assign({
  modPath: mod, token: c.token, name: c.name && c.name !== c.token ? c.name : "", gender: c.gender === "female" ? "female" : "", file: "dupc.txt",
  portraitCivLarge: c.portraitCivLarge || "", portraitCivSmall: c.portraitCivSmall || "", portraitArmyLarge: c.portraitArmyLarge || "",
  portraitArmySmall: c.portraitArmySmall || "", portraitNavyLarge: c.portraitNavyLarge || "", portraitNavySmall: c.portraitNavySmall || "",
  roleLeader: !!c.roleLeader, leaderIdeology: c.leaderIdeology || "", leaderExpire: c.leaderExpire || "", leaderTraits: c.leaderTraits || "",
  roleAdvisor: !!c.roleAdvisor, advisorSlot: c.advisorSlot || "political_advisor", advisorCost: c.advisorCost || "", advisorLedger: c.advisorLedger || "",
  advisorIdeaToken: c.advisorIdeaToken || "", advisorTraits: c.advisorTraits || "", roleGeneral: !!c.roleGeneral, generalType: c.generalType || "corps_commander",
  loadedRoles: { leader: !!c.roleLeader, advisor: !!c.roleAdvisor, generalType: c.roleGeneral ? (c.generalType || "corps_commander") : null },
  genSkill: c.genSkill || "", genAttack: c.genAttack || "", genDefense: c.genDefense || "", genPlanning: c.genPlanning || "",
  genLogistics: c.genLogistics || "", generalTraits: c.generalTraits || "",
}, over);

// ── Spirits: dupi.txt holds TST_spirit twice in `country` (stability 0.1, then a copy with political power 0.2) ─────────────
const SPIRIT = (id, line) => `\t\t${id} = {\n\t\t\tpicture = generic_infantry_bonus\n\t\t\tmodifier = {\n\t\t\t\t${line}\n\t\t\t}\n\t\t}\n`;
const DUP_SPIRITS = {
  "common/ideas/dupi.txt": "ideas = {\n\tcountry = {\n\t\t# first TST_spirit\n" + SPIRIT("TST_spirit", "stability_factor = 0.1") +
    "\t\t# second TST_spirit (a copy being made into a new spirit)\n" + SPIRIT("TST_spirit", "political_power_factor = 0.2") +
    SPIRIT("TST_other", "war_support_factor = 0.3") + "\t}\n}\n",
  "common/ideas/other.txt": "ideas = {\n\tcountry = {\n\t}\n}\n",
  "localisation/english/tst_l_english.yml": BOM + 'l_english:\n TST_spirit:0 "Doppel Spirit"\n TST_spirit_desc:0 "Twice over"\n TST_other:0 "Other"\n',
};
// What public/ideas.js posts for a national spirit (country kind); a rename's id is new, so it goes as a create.
const spiritBody = (mod, over) => Object.assign({
  modPath: mod, ideaId: "TST_spirit", targetRelativeFile: "dupi.txt", targetLocalizationPath: "localisation/english/custom_ideas_l_english.yml",
  name: "Doppel Spirit", desc: "Twice over", picture: "generic_infantry_bonus", selectedEffects: ["modifier = {\nstability_factor = 0.1\n}"],
  formSections: ["allowed", "equipment_bonus", "visible", "on_add", "modifier", "allowed_civil_war"],
  mode: "edit", category: "country", traits: "", cost: "", removalCost: "", ledger: "",
}, over);

// ── Companies: dupm.txt holds TST_mio_organization twice (infantry, then an artillery copy) ─────────────────────────────────
const ORG = (id, eq) => `${id} = {\n\tallowed = { original_tag = TST }\n\ticon = GFX_idea_generic_infantry_company\n\tequipment_type = { ${eq} }\n\tinitial_trait = {\n\t\tname = ${id}_initial\n\t\tequipment_bonus = { reliability = 0.05 }\n\t}\n}\n`;
const DUP_ORGS = {
  "common/military_industrial_organization/organizations/dupm.txt": "# first\n" + ORG("TST_mio_organization", "infantry_equipment") +
    "\n# second (a copy being made into a new company)\n" + ORG("TST_mio_organization", "artillery_equipment") + "\n" + ORG("TST_other_organization", "support_equipment"),
  "localisation/english/tst_l_english.yml": BOM + 'l_english:\n TST_mio_organization:0 "Doppel Works"\n TST_mio_organization_desc:0 "Twice"\n TST_other_organization:0 "Other Works"\n',
};
// What public/mio-editor.js posts; previousId is the id the company was loaded under.
const orgBody = (mod, over) => Object.assign({
  modPath: mod, id: "TST_mio_organization", name: "Doppel Works", desc: "Twice", allowedTag: "TST", icon: "GFX_idea_generic_infantry_company",
  fileName: "dupm.txt", equipmentType: ["infantry_equipment"], researchCategories: [], include: [],
  initial: { equipmentBonus: { reliability: 0.05 }, productionBonus: {} }, traits: [], writeIdeaFallback: false, companyType: "",
  previousId: "TST_mio_organization",
}, over);

(async () => {
  const server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
  const BASE = "http://127.0.0.1:" + server.address().port;
  const post = async (ep, body) => {
    const r = await fetch(BASE + ep, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    let j = null; try { j = await r.json(); } catch (_) { j = null; }
    return { status: r.status, body: j || {} };
  };
  // One refusal: the answer is an error naming the id, the file and each line; the mod is byte-identical; no backup was taken.
  // The lines are read off the fixture — the line each block opens on — never typed in. The company route answers a refusal
  // with 200 and ok:false, as it answers every refusal (`status`).
  const refused = async (label, mod, ep, body, { id, file, at, status = 400 }) => {
    const text = fs.readFileSync(path.join(mod, ...file.split("/")), "utf8");
    const lines = [...text.matchAll(at)].map((m) => text.slice(0, m.index).split("\n").length);
    if (lines.length < 2) throw new Error(`fixture for "${label}" does not hold ${id} twice`);
    const before = snap(mod), b0 = backups();
    const r = await post(ep, body);
    const msg = String(r.body.error || "");
    rec(`⭐⭐⭐ ${label}: refused, not reported as done`, r.status === status && !r.body.ok && !!msg, r);
    rec(`…the answer names ${id}, ${file} and lines ${lines.join(" and ")}`,
      msg.includes(id) && msg.includes(file) && lines.every((n) => new RegExp(`\\b${n}\\b`).test(msg)), msg);
    rec("…and says to give one of them a new id by hand", /new id by hand/.test(msg) && /nothing was (saved|deleted)/.test(msg), msg);
    rec("⭐⭐⭐ …every file of the mod is byte-identical", sameSnap(before, snap(mod)));
    rec("…and no backup was taken", backups() === b0, { before: b0, after: backups() });
    return r;
  };
  try {
    console.log("\n1. events: a file holding dup.1 twice");
    {
      const mod = mkMod("ev_save", DUP_EVENTS);
      await refused("a Save with no edit on the second card", mod, "/api/events/save", evBody(mod), { id: "dup.1", file: "events/dup.txt", at: /^country_event = \{\n\tid = dup\.1\n/gm });
      const ren = mkMod("ev_rename", DUP_EVENTS);
      await refused("renaming the second card to dup.5", ren, "/api/events/save", evBody(ren, { id: "5", previousEventId: "dup.1" }),
        { id: "dup.1", file: "events/dup.txt", at: /^country_event = \{\n\tid = dup\.1\n/gm });
      const del = mkMod("ev_delete", DUP_EVENTS);
      await refused("Delete on the second card", del, "/api/events/delete-definition", { modPath: del, eventId: "dup.1", fileName: "dup.txt" },
        { id: "dup.1", file: "events/dup.txt", at: /^country_event = \{\n\tid = dup\.1\n/gm });
      // A rename onto… no: a rename FROM the bystander dup.2 onto the id the file holds twice is refused by #rename-onto-existing-id
      // already; a rename of dup.2 to a FREE id is the control below. And three copies say how many.
      const three = mkMod("ev_three", { ...DUP_EVENTS, "events/dup.txt": DUP_EVENTS["events/dup.txt"] + "\n" + EV("dup.1", "dup.1.tc", "add_manpower = 3") });
      await refused("a Save on a file holding dup.1 three times", three, "/api/events/save", evBody(three), { id: "dup.1", file: "events/dup.txt", at: /^country_event = \{\n\tid = dup\.1\n/gm });
      const r3 = await post("/api/events/save", evBody(three));
      rec("…which it counts", /3 times/.test(String(r3.body.error || "")), r3.body.error);
    }

    console.log("\n2. THE CONTROLS: an event the file defines once is saved, renamed and deleted as before");
    {
      // The bystander dup.2, in the same file as the two dup.1 blocks: its writer touches only its own block.
      const mod = mkMod("ev_ctl", DUP_EVENTS);
      const dupBlocks = (t) => t.slice(0, t.indexOf("# bystander"));
      const before = fs.readFileSync(path.join(mod, "events", "dup.txt"), "utf8");
      const s = await post("/api/events/save", evBody(mod, { id: "2", title: "Bystander", description: "Shared desc",
        options: [{ name: "dup.2.a", title: "Fine", script: "add_war_support = 0.33", aiChance: null, trigger: "" }] }));
      rec("a Save of dup.2 beside the duplicate is done", s.status === 200 && s.body.ok === true, s);
      const after = fs.readFileSync(path.join(mod, "events", "dup.txt"), "utf8");
      rec("…and the two dup.1 blocks are byte-identical", dupBlocks(after) === dupBlocks(before), after);
      const again = fs.readFileSync(path.join(mod, "events", "dup.txt"));
      const s2 = await post("/api/events/save", evBody(mod, { id: "2", title: "Bystander", description: "Shared desc",
        options: [{ name: "dup.2.a", title: "Fine", script: "add_war_support = 0.33", aiChance: null, trigger: "" }] }));
      rec("…a second Save with no edit is done too, and writes nothing", s2.body.ok === true && fs.readFileSync(path.join(mod, "events", "dup.txt")).equals(again), s2);
      const rn = await post("/api/events/save", evBody(mod, { id: "6", previousEventId: "dup.2", title: "Bystander", description: "Shared desc",
        options: [{ name: "dup.2.a", title: "Fine", script: "add_war_support = 0.33", aiChance: null, trigger: "" }] }));
      const t = fs.readFileSync(path.join(mod, "events", "dup.txt"), "utf8");
      rec("renaming dup.2 to dup.6 is done", rn.status === 200 && rn.body.renamedFrom === "dup.2", rn);
      rec("…dup.6 is defined, dup.2 is not, and the dup.1 blocks are as they were",
        /\bid = dup\.6\b/.test(t) && !/\bid = dup\.2\b/.test(t) && dupBlocks(t) === dupBlocks(before), t);
      const dl = await post("/api/events/delete-definition", { modPath: mod, eventId: "dup.6", fileName: "dup.txt" });
      const t2 = fs.readFileSync(path.join(mod, "events", "dup.txt"), "utf8");
      rec("deleting dup.6 is done, and only its block goes", dl.status === 200 && dl.body.ok === true && !/dup\.6/.test(t2) && dupBlocks(t2) === dupBlocks(before), dl);

      // The same id in two FILES, once in each: the delete acts on the file named and says the other still defines it.
      const two = mkMod("ev_two_files", {
        "events/a_first.txt": "add_namespace = twin\n\n" + EV("twin.1", "twin.1.t", "add_political_power = 1"),
        "events/b_second.txt": "add_namespace = twin\n\n" + EV("twin.1", "twin.1.t", "add_political_power = 2") + "\n" + EV("twin.2", "twin.2.t", "add_political_power = 3"),
      });
      const firstBefore = fs.readFileSync(path.join(two, "events", "a_first.txt"));
      const d2 = await post("/api/events/delete-definition", { modPath: two, eventId: "twin.1", fileName: "b_second.txt" });
      rec("the same id in two files is still deleted from the file named", d2.status === 200 && d2.body.deletedFromFile === "b_second.txt"
        && !/twin\.1\b/.test(fs.readFileSync(path.join(two, "events", "b_second.txt"), "utf8")), d2);
      rec("…the other file is byte-identical, and the answer names it", fs.readFileSync(path.join(two, "events", "a_first.txt")).equals(firstBefore)
        && (d2.body.remainingDefinitionFiles || []).includes("a_first.txt"), d2.body);
    }

    console.log("\n3. decisions: a category holding vgt_dd twice");
    {
      const mod = mkMod("dec_save", DUP_DECISIONS);
      await refused("a Save with no edit on the second card", mod, "/api/decisions/save", decBody(mod),
        { id: "vgt_dd", file: "common/decisions/vgt_decisions.txt", at: /^\tvgt_dd = \{/gm });
      const ren = mkMod("dec_rename", DUP_DECISIONS);
      await refused("renaming the second card to vgt_dd2", ren, "/api/decisions/save", decBody(ren, { id: "vgt_dd2" }),
        { id: "vgt_dd", file: "common/decisions/vgt_decisions.txt", at: /^\tvgt_dd = \{/gm });
      const del = mkMod("dec_delete", DUP_DECISIONS);
      await refused("Delete on the second card", del, "/api/decisions/delete-definition",
        { modPath: del, categoryId: "vgt_category", decisionId: "vgt_dd", fileName: "vgt_decisions.txt" },
        { id: "vgt_dd", file: "common/decisions/vgt_decisions.txt", at: /^\tvgt_dd = \{/gm });
      // A category the file declares twice (the base game's CZE.txt shape), the decision in both: counted across both blocks.
      const split = mkMod("dec_split", {
        ...DUP_DECISIONS,
        "common/decisions/vgt_decisions.txt": "vgt_category = {\n" + DEC("vgt_dd", 11, "add_political_power = 11") + "}\n\n" +
          "vgt_category = {\n" + DEC("vgt_dd", 22, "add_stability = 0.22") + "}\n",
      });
      await refused("a Save where the decision sits in two blocks of its category", split, "/api/decisions/save", decBody(split),
        { id: "vgt_dd", file: "common/decisions/vgt_decisions.txt", at: /^\tvgt_dd = \{/gm });
    }

    console.log("\n4. THE CONTROLS: a decision the file holds once is saved, renamed and deleted as before");
    {
      const mod = mkMod("dec_ctl", DUP_DECISIONS);
      const file = path.join(mod, "common", "decisions", "vgt_decisions.txt");
      const dupPart = (t) => t.slice(0, t.indexOf("\t# bystander"));
      const before = fs.readFileSync(file, "utf8");
      const body = (over) => decBody(mod, Object.assign({ id: "vgt_other", previousId: "vgt_other", name: "Bystander", loadedName: "Bystander",
        cost: "33", effect: "add_war_support = 0.33" }, over));
      const s = await post("/api/decisions/save", body({}));
      rec("a Save of vgt_other beside the duplicate is done", s.status === 200 && s.body.ok === true, s);
      rec("…and the two vgt_dd blocks are byte-identical", dupPart(fs.readFileSync(file, "utf8")) === dupPart(before), fs.readFileSync(file, "utf8"));
      const c1 = await post("/api/decisions/save", body({ cost: "44" }));
      rec("…an edit to its cost is written into its own block", c1.body.ok === true && /vgt_other = \{\s*cost = 44/.test(fs.readFileSync(file, "utf8"))
        && dupPart(fs.readFileSync(file, "utf8")) === dupPart(before), fs.readFileSync(file, "utf8"));
      const rn = await post("/api/decisions/save", body({ id: "vgt_other2", cost: "44" }));
      const t = fs.readFileSync(file, "utf8");
      rec("renaming vgt_other to vgt_other2 is done", rn.status === 200 && rn.body.ok === true && /\bvgt_other2 = \{/.test(t) && !/\bvgt_other = \{/.test(t), rn);
      rec("…and the vgt_dd blocks are as they were", dupPart(t) === dupPart(before), t);
      const dl = await post("/api/decisions/delete-definition", { modPath: mod, categoryId: "vgt_category", decisionId: "vgt_other2", fileName: "vgt_decisions.txt" });
      const t2 = fs.readFileSync(file, "utf8");
      rec("deleting vgt_other2 is done, and only its block goes", dl.status === 200 && dl.body.ok === true && !/vgt_other2/.test(t2) && dupPart(t2) === dupPart(before), dl);

      // The same decision id in two CATEGORIES of one file: the writer is aimed by category, so the save is not refused.
      const cats = mkMod("dec_two_cats", {
        ...DUP_DECISIONS,
        "common/decisions/vgt_decisions.txt": "vgt_category = {\n" + DEC("vgt_one", 11, "add_political_power = 11") + "}\n\n" +
          "vgt_other_category = {\n" + DEC("vgt_one", 22, "add_stability = 0.22") + "}\n",
      });
      const cf = path.join(cats, "common", "decisions", "vgt_decisions.txt");
      const otherCat = (t) => t.slice(t.indexOf("vgt_other_category"));
      const cb = fs.readFileSync(cf, "utf8");
      const s2 = await post("/api/decisions/save", decBody(cats, { id: "vgt_one", previousId: "vgt_one", name: "Once", loadedName: "Once", cost: "15", effect: "add_political_power = 11" }));
      rec("the same id in another category of the file: the Save is done", s2.status === 200 && s2.body.ok === true, s2);
      rec("…in its own category, the other category's block byte-identical",
        /vgt_category = \{\s*\tvgt_one = \{\s*cost = 15/.test(fs.readFileSync(cf, "utf8")) && otherCat(fs.readFileSync(cf, "utf8")) === otherCat(cb), fs.readFileSync(cf, "utf8"));

      // A category declared twice, holding the decision ONCE (in its second block): saved where it is, as before.
      const once = mkMod("dec_split_once", {
        ...DUP_DECISIONS,
        "common/decisions/vgt_decisions.txt": "vgt_category = {\n" + DEC("vgt_first", 11, "add_political_power = 11") + "}\n\n" +
          "vgt_category = {\n" + DEC("vgt_one", 22, "add_stability = 0.22") + "}\n",
      });
      const of = path.join(once, "common", "decisions", "vgt_decisions.txt");
      const s3 = await post("/api/decisions/save", decBody(once, { id: "vgt_one", previousId: "vgt_one", name: "Once", loadedName: "Once", cost: "25", effect: "add_stability = 0.22" }));
      const ot = fs.readFileSync(of, "utf8");
      rec("a category declared twice holding the decision once: the Save is done, in the second block",
        s3.body.ok === true && (ot.match(/vgt_one = \{/g) || []).length === 1 && ot.indexOf("cost = 25") > ot.lastIndexOf("vgt_category = {"), ot);
    }

    console.log("\n5. characters: a file holding TST_dup twice — and the controls");
    {
      // The card the page opens is the SECOND TST_dup the list returns: its own fields, from its own block.
      const cards = async (mod) => {
        const j = await (await fetch(`${BASE}/api/characters/list?modPath=${encodeURIComponent(mod)}`)).json();
        const f = (j.files || []).find((x) => x.file === "dupc.txt");
        return f ? f.characters : [];
      };
      const AT = { id: "TST_dup", file: "common/characters/dupc.txt", at: /^\tTST_dup = \{/gm };
      const s = mkMod("ch_save", DUP_CHARACTERS);
      const listed = (await cards(s)).filter((c) => c.token === "TST_dup");
      rec("the list shows two TST_dup cards (the shape the writers had to guess between)", listed.length === 2 && listed[1].advisorCost === "150", listed.map((c) => c.advisorCost));
      await refused("a character Save with no edit on the second card", s, "/api/characters/save", charBody(s, listed[1]), AT);
      const r = mkMod("ch_rename", DUP_CHARACTERS);
      await refused("renaming the second card to TST_dup2", r, "/api/characters/save",
        charBody(r, (await cards(r)).filter((c) => c.token === "TST_dup")[1], { token: "TST_dup2", previousToken: "TST_dup", previousFile: "dupc.txt" }), AT);
      const m = mkMod("ch_move", DUP_CHARACTERS);
      await refused("moving the second card to other.txt", m, "/api/characters/save",
        charBody(m, (await cards(m)).filter((c) => c.token === "TST_dup")[1], { file: "other.txt", previousToken: "TST_dup", previousFile: "dupc.txt" }), AT);
      const d = mkMod("ch_delete", DUP_CHARACTERS);
      await refused("Delete on the character", d, "/api/characters/delete", { modPath: d, token: "TST_dup", file: "dupc.txt" }, AT);

      // THE CONTROLS: TST_other, once in the same file, is saved, edited, renamed and deleted as before.
      const c = mkMod("ch_ctl", DUP_CHARACTERS);
      const file = path.join(c, "common", "characters", "dupc.txt");
      const dupPart = (t) => t.slice(0, t.indexOf("\tTST_other") === -1 ? t.indexOf("}\n", t.lastIndexOf("TST_dup")) : t.indexOf("\tTST_other"));
      const before = fs.readFileSync(file, "utf8");
      const other = (await cards(c)).find((x) => x.token === "TST_other");
      const b0 = backups();
      const s0 = await post("/api/characters/save", charBody(c, other));
      rec("a Save with no edit of TST_other, beside the duplicate, is done and writes nothing", s0.status === 200 && s0.body.ok === true
        && fs.readFileSync(file, "utf8") === before && backups() === b0, s0);
      const s1 = await post("/api/characters/save", charBody(c, other, { advisorCost: "60" }));
      const t1 = fs.readFileSync(file, "utf8");
      rec("…an edit to its cost lands in its own block, the TST_dup blocks byte-identical",
        s1.body.ok === true && /TST_other = \{[\s\S]*cost = 60/.test(t1) && dupPart(t1) === dupPart(before), t1);
      const rn = await post("/api/characters/save", charBody(c, other, { advisorCost: "60", token: "TST_other2", previousToken: "TST_other", previousFile: "dupc.txt" }));
      const t2 = fs.readFileSync(file, "utf8");
      rec("renaming TST_other to TST_other2 is done", rn.status === 200 && rn.body.ok === true && /\tTST_other2 = \{/.test(t2) && !/\tTST_other = \{/.test(t2), rn);
      rec("…and the TST_dup blocks are as they were", dupPart(t2) === dupPart(before), t2);
      const dl = await post("/api/characters/delete", { modPath: c, token: "TST_other2", file: "dupc.txt" });
      const t3 = fs.readFileSync(file, "utf8");
      rec("deleting TST_other2 is done, and only its block goes", dl.status === 200 && dl.body.ok === true && !/TST_other2/.test(t3)
        && (t3.match(/\tTST_dup = \{/g) || []).length === 2 && t3.includes("cost = 100") && t3.includes("cost = 150"), dl);
    }

    console.log("\n6. spirits: a file holding TST_spirit twice — and the controls");
    {
      const AT = { id: "TST_spirit", file: "common/ideas/dupi.txt", at: /^\t\tTST_spirit = \{/gm };
      const r = mkMod("sp_rename", DUP_SPIRITS);
      await refused("renaming the spirit to TST_spirit2", r, "/api/ideas/upsert-definition",
        spiritBody(r, { ideaId: "TST_spirit2", previousIdeaId: "TST_spirit", mode: "create" }), AT);
      const m = mkMod("sp_move", DUP_SPIRITS);
      await refused("moving the spirit to other.txt", m, "/api/ideas/upsert-definition",
        spiritBody(m, { targetRelativeFile: "other.txt", previousRelativeFile: "dupi.txt" }), AT);
      const d = mkMod("sp_delete", DUP_SPIRITS);
      await refused("Delete on the spirit", d, "/api/ideas/delete-definition", { modPath: d, ideaId: "TST_spirit", targetRelativeFile: "dupi.txt" }, AT);

      // THE CONTROLS. A Save of the spirit itself is not refused: the list shows the first block and the writer edits that one.
      const c = mkMod("sp_ctl", DUP_SPIRITS);
      const file = path.join(c, "common", "ideas", "dupi.txt");
      const before = fs.readFileSync(file, "utf8");
      const dupPart = (t) => t.slice(0, t.indexOf("TST_other") === -1 ? t.length : t.lastIndexOf("\n", t.indexOf("TST_other")));
      const b0 = backups();
      const s0 = await post("/api/ideas/upsert-definition", spiritBody(c));
      rec("a Save with no edit of the spirit itself is done and writes nothing, as before", s0.status === 200 && s0.body.ok === true
        && fs.readFileSync(file, "utf8") === before && backups() === b0, s0);
      const rn = await post("/api/ideas/upsert-definition", spiritBody(c, { ideaId: "TST_other2", previousIdeaId: "TST_other", mode: "create", name: "Other", desc: "",
        selectedEffects: ["modifier = {\nwar_support_factor = 0.3\n}"] }));
      const t1 = fs.readFileSync(file, "utf8");
      rec("renaming TST_other (once in the file) to TST_other2 is done", rn.status === 200 && rn.body.ok === true && /\tTST_other2 = \{/.test(t1) && !/\tTST_other = \{/.test(t1), rn);
      rec("…and both TST_spirit blocks are still there, as they were", (t1.match(/\t\tTST_spirit = \{/g) || []).length === 2
        && t1.includes("stability_factor = 0.1") && t1.includes("political_power_factor = 0.2"), t1);
      const dl = await post("/api/ideas/delete-definition", { modPath: c, ideaId: "TST_other2", targetRelativeFile: "dupi.txt" });
      const t2 = fs.readFileSync(file, "utf8");
      rec("deleting TST_other2 is done, and only its block goes", dl.status === 200 && dl.body.ok === true && !/TST_other2 = /.test(t2)
        && (t2.match(/\t\tTST_spirit = \{/g) || []).length === 2 && dupPart(t2).includes("political_power_factor = 0.2"), dl);
    }

    console.log("\n7. companies: a file holding TST_mio_organization twice — and the controls");
    {
      const AT = { id: "TST_mio_organization", file: "common/military_industrial_organization/organizations/dupm.txt", at: /^TST_mio_organization = \{/gm, status: 200 };
      const r = mkMod("mio_rename", DUP_ORGS);
      await refused("renaming the company to TST_mio2_organization", r, "/api/mio", orgBody(r, { id: "TST_mio2_organization" }), AT);
      const c = mkMod("mio_ctl", DUP_ORGS);
      const file = path.join(c, "common", "military_industrial_organization", "organizations", "dupm.txt");
      const rn = await post("/api/mio", orgBody(c, { id: "TST_other2_organization", previousId: "TST_other_organization", name: "Other Works", desc: "",
        equipmentType: ["support_equipment"] }));
      const t1 = fs.readFileSync(file, "utf8");
      rec("renaming TST_other_organization (once in the file) is done", rn.body.ok === true && rn.body.renamedFrom === "TST_other_organization"
        && /^TST_other2_organization = \{/m.test(t1) && !/^TST_other_organization = \{/m.test(t1), rn.body);
      rec("…and both TST_mio_organization blocks are still there, as they were", (t1.match(/^TST_mio_organization = \{/gm) || []).length === 2
        && t1.includes("infantry_equipment") && t1.includes("artillery_equipment"), t1);
      const sv = await post("/api/mio", orgBody(c));
      rec("a Save of the company under its own id is not refused (the page loads and writes the first block)", sv.body.ok === true, sv.body);
    }
  } catch (e) {
    console.error(e);
    fails.push("threw: " + e.message);
  } finally {
    try { server.closeAllConnections(); } catch (_) { /* older node */ }
    server.close();
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp: left to the OS */ }
  }
  if (fails.length) fails.forEach((f) => console.log("   FAILED: " + f));
  console.log("\n" + (fails.length ? "FAILED " + fails.length + "/" + checks : "PASSED " + checks + "/" + checks));
  // Every check above runs on every pass (none is conditional), so fewer means a section stopped early.
  if (checks < 111) console.log(`only ${checks} checks ran, expected 111`);
  process.exitCode = fails.length || checks < 111 ? 1 : 0;
})();
