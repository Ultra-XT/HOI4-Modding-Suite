// ⛔ #a-rename-takes-one-backup-per-file — A RENAME WRITES EACH LOCALISATION FILE ONCE, WITH ONE BACKUP.
//
// A rename moves several keys to the new id in every language (#a-rename-moves-its-localisation): an event's title, its
// description and each option; a decision's, a character's, a spirit's or a company's name and its _desc. Each key went through
// its own pass over localisation/, which rewrote every file holding it, so each file was written once PER KEY, and each write
// kept a backup. Nova keeps only its newest 200 backups. Measured at fd43801b on a sandboxed server, through the Events page:
// renaming nepal.1 to nepal.40 in a copy of Millennium Dawn's Nepal events (ten languages) took 42 backups, four of each
// language file and two of the events file, pushing that many older backups of real work out of the pool.
//
// moveModLocKeys now walks localisation/ once, applies the pairs in order to each file's text (the same line pattern, and the
// same "does the file already define the new key" test, asked of the text as the pairs before it left it), and writes each
// changed file once. What this pins:
//   · the BYTES are those of the chain of single moves it replaces — the test's own copy of the single move as it stood at
//     fd43801b, run pair by pair on a twin of the fixture: every file byte for byte, through a tree with CRLF, LF and mixed
//     files, a BOM and none, a file already holding a new key, a copy, a key that is a prefix of another (ev.1 / ev.10), a key
//     moved twice in one batch, a replace/ folder and a file that is not UTF-8 (left alone by both);
//   · ONE backup of each file the batch changed, none of a file it did not;
//   · through each rename the pages send (bodies read off public/events.js, decisions.js, ideas.js, characters.js and
//     mio-editor.js): an event with two options, a decision, a spirit, a character and a company, each in three languages —
//     every language file is backed up once, and its keys are under the new id.
// Binds port 0, so it claims none. Every folder Nova writes to is this test's own mkdtemp sandbox.
// Run: node run-tests.js a-rename-takes-one-backup-per-file
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-one-backup-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game");
for (const d of [APP, MODS, GAME, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "workshop")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"), HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const { createApp, moveModLocKeys, locLineRegExp } = require("./server.js");
const safeWrite = require("./safe-write.js"); // the instance server.js configured: the module cache hands back the same one

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  const why = ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700);
  console.log((ok ? "  ok   " : "  FAIL ") + label + why);
  if (!ok) fails.push(label + why);
};
const BOM = String.fromCharCode(0xfeff);
const noBom = (s) => (s.startsWith(BOM) ? s.slice(1) : s);
const put = (file, data) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data); };
const walk = (d, out = []) => { let e = []; try { e = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return out; } for (const x of e) { const p = path.join(d, x.name); if (x.isDirectory()) walk(p, out); else out.push(p); } return out; };
const rel = (root, p) => path.relative(root, p).split(path.sep).join("/");
// The backups of one file: the pool names each after the file's whole path (safe-write.js buildBackupPath, a temp file's absolute).
const BACKUP_DIR = path.join(APP, "NovaModdingSuite", "backups");
const backupsOf = (abs) => { const tail = path.resolve(abs).replace(/[\\/:]/g, "__"); return walk(BACKUP_DIR).filter((p) => path.basename(p).endsWith(tail)).length; };
const ymlsOf = (mod) => walk(path.join(mod, "localisation")).filter((p) => /\.yml$/i.test(p));

// ── The single move as it stood at fd43801b (server.js moveModLocKey), frozen here as the reference the batch must equal. Its
// helpers as they stood too: escapeRegExpForIdeaScan, readLocalizationTextForStrip (without its skip note) and writeUtf8BomFile
// (one leading BOM off, the BOM put back, written through safeModWrite as localisation).
const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const readForStrip = (p) => { let buf; try { buf = fs.readFileSync(p); } catch (_) { return null; } const t = buf.toString("utf8"); return Buffer.from(t, "utf8").equals(buf) ? t : null; };
const writeBom = (p, content) => safeWrite.safeModWrite(p, BOM + noBom(String(content || "")), "localisation");
function singleMoveAsItWas(modRoot, fromKey, toKey, opts) {
  const copy = !!(opts && opts.copy);
  const locRoot = path.join(modRoot, "localisation");
  if (!fromKey || !toKey || fromKey === toKey || !fs.existsSync(locRoot)) return [];
  const lineRe = new RegExp(`^([ \\t]*)${escRe(fromKey)}(:\\d*[ \\t]*".*"[ \\t]*(?:#[^\\n]*)?)$(\\r?\\n)?`, "gm");
  const changed = [];
  const step = (dir) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
    for (const ent of entries) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) { step(p); continue; }
      if (!/\.yml$/i.test(ent.name)) continue;
      const txt = readForStrip(p);
      if (txt === null || !txt.includes(fromKey)) continue;
      const body = noBom(txt);
      const hasTo = locLineRegExp(toKey).test(body);
      lineRe.lastIndex = 0;
      const eol = body.indexOf("\r\n") !== -1 ? "\r\n" : "\n";
      const next = body.replace(lineRe, (m, indent, restOf, nl) => {
        if (hasTo) return copy ? m : "";
        const line = `${indent}${toKey}${restOf}`;
        return copy ? `${m}${nl ? "" : eol}${line}${nl || ""}` : `${line}${nl || ""}`;
      });
      if (next === body) continue;
      try { writeBom(p, next); changed.push(p); } catch (_) {}
    }
  };
  step(locRoot);
  return changed;
}

// ── A localisation tree with every shape the batch has to get right ───────────────────────────────────────────────────────────
const crlf = (lines) => lines.join("\r\n") + "\r\n";
const lf = (lines) => lines.join("\n") + "\n";
const TREE = {
  // BOM, CRLF; a comment, a version digit, a TAB indent; ev.10.t must not move with ev.1.t
  "english/ev_l_english.yml": BOM + crlf(["l_english:", " # the ev events", " ev.1.t:0 \"First\" # a note", " ev.1.d:1 \"It happens.\"",
    "\tev.1.a:0 \"Fine\"", " ev.1.b:0 \"No\"", " ev.10.t:0 \"Tenth\"", " ev.2.b:0 \"Second's no\""]),
  // BOM, LF, no line break at its end, keys in another order
  "french/ev_l_french.yml": BOM + ["l_french:", " ev.1.b:0 \"Non\"", " ev.1.a:0 \"Bien\"", " ev.1.t:0 \"Premier\"", " ev.1.d:0 \"Ça arrive.\""].join("\n"),
  // no BOM, CRLF; ev.5.t is already defined here, so the move of ev.1.t takes the old line out
  "german/ev_l_german.yml": crlf(["l_german:", " ev.5.t:0 \"Schon da\"", " ev.1.t:0 \"Erstens\"", " ev.1.a:0 \"Gut\""]),
  // a file mixing CRLF and LF, its copied last line without a line break
  "italian/ev_l_italian.yml": BOM + "l_italian:\r\n ev.1.t:0 \"Primo\"\n ev.1.a:0 \"Bene\"",
  // only the second pair touches this file
  "spanish/ev_l_spanish.yml": BOM + lf(["l_spanish:", " ev.1.d:0 \"Sucede.\""]),
  // a replace/ folder is walked too
  "english/replace/ev_replace_l_english.yml": BOM + lf(["l_english:", " ev.1.t:0 \"First, replaced\""]),
  // a file that is not UTF-8 (Windows-1252 é): both leave it alone
  "polish/ev_l_polish.yml": Buffer.concat([Buffer.from("l_polish:\n ev.1.t:0 \"Premi"), Buffer.from([0xe9]), Buffer.from("re\"\n")]),
  // a file holding none of the keys
  "russian/other_l_russian.yml": BOM + lf(["l_russian:", " something_else:0 \"x\""]),
};
const PAIRS = [
  { from: "ev.1.t", to: "ev.5.t", copy: false },
  { from: "ev.1.d", to: "ev.5.d", copy: false },
  { from: "ev.1.a", to: "ev.5.a", copy: true },
  { from: "ev.1.b", to: "ev.2.b", copy: false },   // ev.2.b is already in the English file: its ev.1.b line goes
  { from: "ev.2.b", to: "ev.3.b", copy: false },   // …and the key a pair above just wrote moves on again
];
const asWritten = (r) => (Buffer.isBuffer(TREE[r]) ? TREE[r] : Buffer.from(TREE[r], "utf8"));
function mkTree(name) {
  const root = path.join(SBX, "unit", name);
  for (const [r, data] of Object.entries(TREE)) put(path.join(root, "localisation", ...r.split("/")), data);
  return root;
}

const DESC = (name) => `version="1.0"\nname="${name}"\nsupported_version="1.*"\n`;
function mkMod(folder, files) {
  const dir = path.join(MODS, folder);
  put(path.join(dir, "descriptor.mod"), DESC(folder));
  put(path.join(MODS, folder + ".mod"), DESC(folder) + `path="${dir.split(path.sep).join("/")}"\n`);
  for (const [r, text] of Object.entries(files)) put(path.join(dir, ...r.split("/")), text);
  return dir;
}
// Three languages of the same keys: English CRLF with a BOM, French LF with a BOM, German LF without one.
const LANGS = (keys) => ({
  english: BOM + crlf(["l_english:", ...keys.map(([k, v]) => ` ${k}:0 "${v}"`)]),
  french: BOM + lf(["l_french:", ...keys.map(([k, v]) => ` ${k}:0 "${v} (fr)"`)]),
  german: lf(["l_german:", ...keys.map(([k, v]) => ` ${k}:0 "${v} (de)"`)]),
});
const locFiles = (stem, keys) => Object.fromEntries(Object.entries(LANGS(keys)).map(([l, t]) => [`localisation/${l}/${stem}_l_${l}.yml`, t]));

(async () => {
  const server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
  const BASE = "http://127.0.0.1:" + server.address().port;
  const post = async (ep, body) => {
    const r = await fetch(BASE + ep, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    let j = null; try { j = await r.json(); } catch (_) { j = null; }
    return { status: r.status, body: j || {} };
  };
  // A rename through a route: every .yml of the mod is backed up exactly once, and holds `to` keys, not `from` keys.
  const judge = async (label, mod, ep, body, moved) => {
    const files = ymlsOf(mod);
    const before = Object.fromEntries(files.map((p) => [p, backupsOf(p)]));
    const r = await post(ep, body);
    rec(`${label}: the rename is done`, (r.status === 200 && r.body.ok !== false && !r.body.error), r);
    for (const p of files) {
      const t = fs.readFileSync(p, "utf8");
      rec(`${label}: …${rel(mod, p)} was backed up ONCE`, backupsOf(p) - before[p] === 1, { backups: backupsOf(p) - before[p] });
      rec(`${label}: …and holds ${moved.map((m) => m[1]).join(", ")}, not ${moved.map((m) => m[0]).join(", ")}`,
        moved.every(([from, to]) => locLineRegExp(to).test(t) && !locLineRegExp(from).test(t)), t);
    }
  };
  try {
    console.log("\n1. the batch writes the bytes the chain of single moves wrote, and backs each file up once");
    {
      const chainRoot = mkTree("chain"), batchRoot = mkTree("batch");
      const chainBk0 = Object.fromEntries(walk(chainRoot).map((p) => [rel(chainRoot, p), backupsOf(p)]));
      for (const p of PAIRS) singleMoveAsItWas(chainRoot, p.from, p.to, { copy: p.copy });
      const bk0 = Object.fromEntries(walk(batchRoot).map((p) => [rel(batchRoot, p), backupsOf(p)]));
      const wrote = moveModLocKeys(batchRoot, PAIRS);
      let chainBackups = 0, changedCount = 0;
      for (const r of Object.keys(TREE)) {
        const name = "localisation/" + r;
        const a = fs.readFileSync(path.join(chainRoot, ...name.split("/"))), b = fs.readFileSync(path.join(batchRoot, ...name.split("/")));
        rec(`${name}: byte for byte what the chain of single moves wrote`, a.equals(b), { chain: a.toString("utf8"), batch: b.toString("utf8") });
        const changed = !b.equals(asWritten(r));
        if (changed) changedCount++;
        const n = backupsOf(path.join(batchRoot, ...name.split("/"))) - bk0[name];
        rec(`${name}: …${changed ? "changed, and backed up ONCE" : "unchanged, and not backed up"}`, n === (changed ? 1 : 0), { backups: n });
        chainBackups += backupsOf(path.join(chainRoot, ...name.split("/"))) - chainBk0[name];
      }
      rec("…it answers with each file it wrote, once", wrote.length === changedCount && new Set(wrote).size === wrote.length, wrote.map((p) => rel(batchRoot, p)));
      rec(`…where the chain kept ${chainBackups} backups, the batch kept ${changedCount}`, chainBackups > changedCount, { chainBackups, changedCount });
      // The fixture says what it is meant to say: the shapes above are really in play.
      const en = fs.readFileSync(path.join(batchRoot, "localisation", "english", "ev_l_english.yml"), "utf8");
      rec("the fixture moves what it claims: ev.10.t stays, ev.1.a is copied below itself, ev.1.b's line went, ev.2.b moved on to ev.3.b",
        en.includes(" ev.10.t:0 \"Tenth\"") && en.includes("\tev.1.a:0 \"Fine\"\r\n\tev.5.a:0 \"Fine\"\r\n") && !/ev\.1\.b/.test(en)
          && en.includes(" ev.3.b:0 \"Second's no\"") && !/ev\.2\.b/.test(en) && en.includes(" ev.5.t:0 \"First\" # a note\r\n"), en);
      rec("…the German file, which had ev.5.t, lost the ev.1.t line", !/ev\.1\.t/.test(fs.readFileSync(path.join(batchRoot, "localisation", "german", "ev_l_german.yml"), "utf8")));
      rec("…the mixed file kept both its endings, and its copied last line came below it in CRLF",
        fs.readFileSync(path.join(batchRoot, "localisation", "italian", "ev_l_italian.yml"), "utf8") === BOM + "l_italian:\r\n ev.5.t:0 \"Primo\"\n ev.1.a:0 \"Bene\"\r\n ev.5.a:0 \"Bene\"");
      rec("…and the file that is not UTF-8 is byte-identical", fs.readFileSync(path.join(batchRoot, "localisation", "polish", "ev_l_polish.yml")).equals(TREE["polish/ev_l_polish.yml"]));
      rec("an empty batch, or pairs that name nothing, write nothing", moveModLocKeys(batchRoot, []).length === 0 && moveModLocKeys(batchRoot, [{ from: "nope", to: "nada" }, { from: "x", to: "x" }]).length === 0);
    }

    console.log("\n2. an event renamed through the page's save: each language file is backed up once");
    {
      const mod = mkMod("ev_rename", {
        "events/rn.txt": lf(["add_namespace = rn", "", "country_event = {", "\tid = rn.1", "\ttitle = rn.1.t", "\tdesc = rn.1.d", "\tis_triggered_only = yes",
          "\toption = {", "\t\tname = rn.1.a", "\t\tadd_political_power = 10", "\t}", "\toption = {", "\t\tname = rn.1.b", "\t\tadd_stability = 0.1", "\t}", "}"]),
        ...locFiles("rn", [["rn.1.t", "Renamed"], ["rn.1.d", "It is renamed."], ["rn.1.a", "Yes"], ["rn.1.b", "No"]]),
      });
      // public/events.js save(): every box of the page, with the rename's previous id.
      await judge("event rn.1 -> rn.40", mod, "/api/events/save", {
        modPath: mod, namespace: "rn", id: "40", previousEventId: "rn.1", type: "country_event", title: "Renamed", description: "It is renamed.",
        picture: "", triggeredOnly: "yes", hidden: "no", fireOnce: "no", major: "no", mtthDays: 0, trigger: "", immediate: "", after: "", timeoutDays: 0,
        options: [{ name: "rn.1.a", title: "Yes", script: "add_political_power = 10", aiChance: null, trigger: "" },
          { name: "rn.1.b", title: "No", script: "add_stability = 0.1", aiChance: null, trigger: "" }],
      }, [["rn.1.t", "rn.40.t"], ["rn.1.d", "rn.40.d"], ["rn.1.a", "rn.40.a"], ["rn.1.b", "rn.40.b"]]);
    }

    console.log("\n3. a decision renamed through the page's save");
    {
      const mod = mkMod("dec_rename", {
        "common/decisions/categories/rn_categories.txt": lf(["rn_cat = {", "}"]),
        "common/decisions/rn_decisions.txt": lf(["rn_cat = {", "\trn_dec = {", "\t\tcost = 50", "\t\tcomplete_effect = {", "\t\t\tadd_political_power = 1", "\t\t}", "\t}", "}"]),
        ...locFiles("rn_dec", [["rn_cat", "RN"], ["rn_dec", "Hire"], ["rn_dec_desc", "Stand up a detail."]]),
      });
      // public/decisions.js save(): the body the page sends, with the id it was loaded under.
      await judge("decision rn_dec -> rn_dec_two", mod, "/api/decisions/save", {
        modPath: mod, categoryId: "rn_cat", id: "rn_dec_two", fileName: "rn_decisions.txt", categoryIcon: "", previousId: "rn_dec", previousCategoryId: "rn_cat",
        name: "Hire", loadedName: "Hire", cost: "50", icon: "", days: "0", fireOnce: "no", available: "", modifier: "", effect: "add_political_power = 1",
        decisionType: "normal", scope: "country", cooldown: "0", targetTrigger: "", removeEffect: "", activation: "", cancelTrigger: "", selectableMission: "",
        cancelEffect: "", targetRootTrigger: "", targetArray: "", aiHintPpCost: "", fixedRandomSeed: "", targetNonExisting: "", targetsDynamic: "", isGood: "no",
        visible: "", allowed: "", aiWillDo: "", priority: "", cancelIfNotVisible: "", customCostText: "", customCostTrigger: "", targetedModifier: "",
        removeTrigger: "", onMapMode: "", highlightStates: "",
      }, [["rn_dec", "rn_dec_two"], ["rn_dec_desc", "rn_dec_two_desc"]]);
    }

    console.log("\n4. a spirit renamed through the Spirits page's save");
    {
      const mod = mkMod("sp_rename", {
        "common/ideas/rn_ideas.txt": lf(["ideas = {", "\tcountry = {", "\t\tRN_unity = {", "\t\t\tpicture = generic_morale_bonus", "\t\t\tmodifier = {",
          "\t\t\t\tstability_factor = 0.05", "\t\t\t}", "\t\t}", "\t}", "}"]),
        ...locFiles("rn_ideas", [["RN_unity", "Unity"], ["RN_unity_desc", "Together."]]),
      });
      // public/ideas.js: a rename's id is new to the list, so it goes as a create, naming the id it renames.
      await judge("spirit RN_unity -> RN_unity_two", mod, "/api/ideas/upsert-definition", {
        modPath: mod, ideaId: "RN_unity_two", previousIdeaId: "RN_unity", targetRelativeFile: "rn_ideas.txt",
        targetLocalizationPath: "localisation/english/custom_ideas_l_english.yml", name: "Unity", desc: "Together.", picture: "generic_morale_bonus",
        selectedEffects: ["modifier = {\nstability_factor = 0.05\n}"], formSections: ["allowed", "equipment_bonus", "visible", "on_add", "modifier", "allowed_civil_war"],
        mode: "create", category: "country", traits: "", cost: "", removalCost: "", ledger: "",
      }, [["RN_unity", "RN_unity_two"], ["RN_unity_desc", "RN_unity_two_desc"]]);
    }

    console.log("\n5. a character renamed through the Characters page's save");
    {
      const mod = mkMod("ch_rename", {
        "common/characters/RNC.txt": lf(["characters = {", "\tRNC_john = {", "\t\tname = RNC_john", "\t\tadvisor = {", "\t\t\tslot = political_advisor",
          "\t\t\tidea_token = RNC_john", "\t\t\tcost = 100", "\t\t}", "\t}", "}"]),
        ...locFiles("rn_characters", [["RNC_john", "John Example"], ["RNC_john_desc", "A man of parts."]]),
      });
      // public/characters.js collect(), for the card as loadChar() fills it, with the token typed anew.
      await judge("character RNC_john -> RNC_johnny", mod, "/api/characters/save", {
        modPath: mod, token: "RNC_johnny", previousToken: "RNC_john", previousFile: "RNC.txt", name: "John Example", gender: "", file: "RNC.txt",
        portraitCivLarge: "", portraitCivSmall: "", portraitArmyLarge: "", portraitArmySmall: "", portraitNavyLarge: "", portraitNavySmall: "",
        roleLeader: false, leaderIdeology: "", leaderExpire: "", leaderTraits: "", roleAdvisor: true, advisorSlot: "political_advisor", advisorCost: "100",
        advisorLedger: "", advisorIdeaToken: "RNC_john", advisorTraits: "", roleGeneral: false, generalType: "corps_commander",
        loadedRoles: { leader: false, advisor: true, generalType: null }, genSkill: "", genAttack: "", genDefense: "", genPlanning: "", genLogistics: "", generalTraits: "",
      }, [["RNC_john", "RNC_johnny"], ["RNC_john_desc", "RNC_johnny_desc"]]);
    }

    console.log("\n6. a company renamed through the company editor's save");
    {
      const mod = mkMod("mio_rename", {
        "common/military_industrial_organization/organizations/rn_orgs.txt": lf(["RN_works_organization = {", "\tallowed = { original_tag = TST }",
          "\ticon = GFX_idea_generic_infantry_company", "\tequipment_type = { infantry_equipment }", "\tinitial_trait = {", "\t\tname = RN_works_organization_initial",
          "\t\tequipment_bonus = { reliability = 0.05 }", "\t}", "}"]),
        ...locFiles("rn_mio", [["RN_works_organization", "Works"], ["RN_works_organization_desc", "Makes things."], ["RN_works_organization_initial", "Standard"]]),
      });
      // public/mio-editor.js save(); its English name is written again afterwards (upsertMioLoc), so only the other languages say
      // what the move alone did: each backed up once, where it was three times.
      const files = ymlsOf(mod).filter((p) => !/english/.test(p));
      const before = Object.fromEntries(files.map((p) => [p, backupsOf(p)]));
      const r = await post("/api/mio", {
        modPath: mod, id: "RN_plant_organization", name: "Works", desc: "Makes things.", allowedTag: "TST", icon: "GFX_idea_generic_infantry_company",
        fileName: "rn_orgs.txt", equipmentType: ["infantry_equipment"], researchCategories: [], include: [],
        initial: { equipmentBonus: { reliability: 0.05 }, productionBonus: {} }, traits: [], writeIdeaFallback: false, companyType: "",
        previousId: "RN_works_organization",
      });
      rec("company RN_works_organization -> RN_plant_organization: the rename is done", r.body.ok === true && r.body.renamedFrom === "RN_works_organization", r.body);
      for (const p of files) {
        const t = fs.readFileSync(p, "utf8");
        rec(`…${rel(mod, p)} was backed up ONCE`, backupsOf(p) - before[p] === 1, { backups: backupsOf(p) - before[p] });
        rec(`…and holds the name, the description and the starting trait under the new id`,
          ["", "_desc", "_initial"].every((s) => locLineRegExp("RN_plant_organization" + s).test(t) && !locLineRegExp("RN_works_organization" + s).test(t)), t);
      }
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
  const MIN = 56;
  if (checks < MIN) console.log(`only ${checks} checks ran, expected ${MIN}`);
  process.exitCode = fails.length || checks < MIN ? 1 : 0;
})();
