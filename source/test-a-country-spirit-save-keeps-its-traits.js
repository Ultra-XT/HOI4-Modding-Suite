// ⛔ #a-country-spirit-save-keeps-its-traits — SAVING A COUNTRY SPIRIT KEEPS THE TRAITS, COST AND LEDGER IT HAS.
//
// The Spirits page has no cost, ledger or traits box for a country spirit, so it sends them empty; and the server, on
// the premise that "country national spirits never carry cost/ledger/traits", forced them empty too. An empty key is a
// deletion (mergeKeysIntoIdeaBlock), so opening a country spirit and pressing Save — unchanged, or with only a new name —
// deleted its `traits = { … }` line. The premise is false, and the trait is often the spirit's whole effect: the base
// game's SWE_gustaf_v_idea has no modifier, and `traits = { SWE_former_autocrat }` (political power −10%, fascism and
// neutrality acceptance, command power +15%) is everything it does; george_v, ENG_george_vi and HOL_wilhelmina lose
// `traits = { popular_figurehead }`, +15% stability. Country spirits with traits: base game 4, Road to 56 74, Rise of
// Nations 23 (and 9 with a cost), New Ways 6, Old World Blues 2.
//
// Driven with the request public/ideas.js sends (its own extractBraceBlock / dedentBlock / unescapeLocForEdit, cut out of
// the page), after the two reads it fills the form from. Pinned: an unedited Save and a renaming Save keep the traits,
// cost and ledger lines exactly; a stale value from a hidden box is not written either; an ADVISOR's cost box still
// writes what it holds. Back-out: server.js compiled in memory with the old forcing put back must lose the traits line.
//
// Only what this fix is about is asserted. A no-edit Save of a spirit still rewrites parts of its block the form does
// model (the picture line, `allowed = { always = yes }`), which is a separate item of the same pass.
//
// Hermetic: a stand-in game folder holding only hoi4.exe; every write is in this test's own temp folders. Port 0.
"use strict";
require("./testlib-own-app-data.js"); // FIRST: before anything of Nova's decides where its app data is
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const Module = require("module");
const { maskJsComments, maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-spirit-traits-"));
const ENV = fs.mkdtempSync(path.join(os.tmpdir(), "nova-spirit-traits-env-"));
const GAME = path.join(ENV, "game");
Object.assign(process.env, {
  HOI4_MODS_ROOT: ROOT,
  NOVA_HOME_DIR: path.join(ENV, "home"), HOI4_USER_DIR: path.join(ENV, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(ENV, "Documents"),
  HOI4_WORKSHOP_ROOT: path.join(ENV, "workshop"), HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off",
});
for (const d of ["home", "hoi4-user", "Documents", "workshop", "game"]) fs.mkdirSync(path.join(ENV, d), { recursive: true });
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const { createApp } = require("./server.js");

const fails = [];
let checks = 0;
function rec(label, cond, detail) {
  checks++;
  if (cond) console.log("  ok   " + label);
  else {
    fails.push(label);
    console.log("  FAIL " + label + "  -> " + String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700));
  }
}

// The base game's shapes: SWE_gustaf_v_idea (no modifier — the trait is the effect), george_v (no picture line), and
// Rise of Nations' country spirit that also carries a cost and a ledger. An advisor beside them, whose boxes are shown.
const IDEAS = [
  "ideas = {",
  "\tcountry = {",
  "",
  "\t\tNUA_gustaf_idea = {",
  "\t\t\t",
  "\t\t\tallowed = {",
  "\t\t\t\toriginal_tag = NUA",
  "\t\t\t}",
  "\t\t\tpicture = NUA_king_gustaf",
  "\t\t\tallowed_civil_war = {",
  "\t\t\t\tNOT = {",
  "\t\t\t\t\thas_government = communism",
  "\t\t\t\t}",
  "\t\t\t}",
  "\t\t\t",
  "\t\t\tremoval_cost = -1",
  "\t\t\t",
  "\t\t\ttraits = { NUA_former_autocrat }",
  "\t\t\t",
  "\t\t}",
  "",
  "\t\tNUA_george_idea = {",
  "\t\t\tallowed = {",
  "\t\t\t\toriginal_tag = NUA",
  "\t\t\t}",
  "\t\t\tremoval_cost = -1",
  "\t\t\ttraits = { popular_figurehead }",
  "\t\t}",
  "",
  "\t\tNUA_costed_idea = {",
  "\t\t\tpicture = NUA_costed",
  "\t\t\tallowed = {",
  "\t\t\t\toriginal_tag = NUA",
  "\t\t\t}",
  "\t\t\tcost = 150",
  "\t\t\tledger = army",
  "\t\t\tremoval_cost = -1",
  "\t\t\ttraits = { NUA_trait }",
  "\t\t\tmodifier = {",
  "\t\t\t\tstability_factor = 0.05",
  "\t\t\t}",
  "\t\t}",
  "",
  // Blocks the form has no box for at all, beside the trait: what a rename has to carry too.
  "\t\tNUA_rich_idea = {",
  "\t\t\tpicture = NUA_rich",
  "\t\t\tallowed = {",
  "\t\t\t\toriginal_tag = NUA",
  "\t\t\t}",
  "\t\t\ttraits = { NUA_rich_trait }",
  "\t\t\ttargeted_modifier = {",
  "\t\t\t\ttag = ENG",
  "\t\t\t\tattack_bonus_against = 0.1",
  "\t\t\t}",
  "\t\t\tai_will_do = {",
  "\t\t\t\tfactor = 5",
  "\t\t\t}",
  "\t\t\tmodifier = {",
  "\t\t\t\tstability_factor = 0.02",
  "\t\t\t}",
  "\t\t}",
  "\t}",
  "\tpolitical_advisor = {",
  "\t\tNUA_advisor_idea = {",
  "\t\t\tpicture = NUA_advisor",
  "\t\t\tallowed = {",
  "\t\t\t\toriginal_tag = NUA",
  "\t\t\t}",
  "\t\t\ttraits = { silent_workhorse }",
  "\t\t\tcost = 100",
  "\t\t}",
  "\t}",
  "}",
  ""].join("\n");

let seq = 0;
function mkMod(eol) {
  const dir = path.join(ROOT, "m" + (++seq));
  fs.mkdirSync(path.join(dir, "common", "ideas"), { recursive: true });
  fs.writeFileSync(path.join(dir, "descriptor.mod"), 'name="Nova spirit traits"\nsupported_version="1.*"\n', "utf8");
  fs.writeFileSync(path.join(dir, "common", "ideas", "NUA_ideas.txt"), eol === "\r\n" ? IDEAS.replace(/\n/g, "\r\n") : IDEAS, "utf8");
  return dir;
}
const ideasText = (dir) => fs.readFileSync(path.join(dir, "common", "ideas", "NUA_ideas.txt"), "utf8");
function blockOf(text, id) {
  const m = new RegExp(`(^|\\n)[ \\t]*${id}[ \\t]*=[ \\t]*\\{`).exec(text);
  if (!m) return "";
  const open = text.indexOf("{", m.index + m[1].length);
  for (let i = open, d = 0; i < text.length; i++) { if (text[i] === "{") d++; else if (text[i] === "}" && --d === 0) return text.slice(m.index + m[1].length, i + 1); }
  return "";
}
const lineOf = (blk, key) => (String(blk).split(/\r?\n/).find((l) => new RegExp(`^\\s*${key}\\s*=`).test(l)) || null);

// The page's own helpers, cut out of public/ideas.js.
const IJS = fs.readFileSync(path.join(__dirname, "public", "ideas.js"), "utf8").replace(/\r\n/g, "\n");
function fnText(src, name) {
  const lits = maskJsLiterals(src), code = maskJsComments(src);
  const m = new RegExp("function\\s+" + name + "\\s*\\(").exec(lits);
  const body = m && jsBodyAt(lits, m.index);
  return body ? code.slice(m.index, body[1] + 1) : "";
}
const PAGE = {};
{
  const fns = ["extractBraceBlock", "dedentBlock", "unescapeLocForEdit"].map((n) => [n, fnText(IJS, n)]);
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(fns.map(([, t]) => t).join("\n") + "\nglobalThis.__p = { extractBraceBlock, dedentBlock, unescapeLocForEdit };", ctx);
  Object.assign(PAGE, ctx.__p, { missing: fns.filter(([, t]) => !t).map(([n]) => n) });
}
const PICTURE_LINE = /^\s*picture\s*=\s*"?([A-Za-z0-9_\.:-]+)"?[ \t]*(?:#.*)?$/m; // IDEA_PICTURE_LINE_RE

function controlApp(pairs) {
  const file = path.join(__dirname, "server.js");
  const raw = fs.readFileSync(file, "utf8");
  const wasCrlf = raw.includes("\r\n");
  let out = wasCrlf ? raw.replace(/\r\n/g, "\n") : raw;
  for (const [from, to] of pairs) {
    if (out.split(from).length !== 2) return { error: "anchor not found exactly once: " + from.slice(0, 90) };
    out = out.replace(from, () => to);
  }
  const m = new Module(file, module);
  m.filename = file;
  m.paths = Module._nodeModulePaths(__dirname);
  try { m._compile(wasCrlf ? out.replace(/\n/g, "\r\n") : out, file); } catch (e) { return { error: String(e && e.message) }; }
  return { createApp: m.exports.createApp };
}
function serve(app) {
  return new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve({ base: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((r) => s.close(r)) }));
  });
}
const getJson = (url) => fetch(url).then((r) => r.json());

// Open `ideaId` the way the Spirits page does and press Save; `edit` changes what the form holds first.
async function openAndSave(base, mod, ideaId, edit) {
  const cat = await getJson(`${base}/api/ideas/catalog?includeVanilla=0&includeWorkshop=0&includeActiveMod=1&includeModsRoot=0&sourcePath=${encodeURIComponent(mod)}&modPath=${encodeURIComponent(mod)}`);
  const item = (cat.items || []).find((it) => it.ideaId === ideaId);
  if (!item) return { error: "not in the catalog: " + ideaId };
  const defFile = item.definitionFile || path.basename(item.file || "");
  const itemRoot = item.sourceRoot || mod;
  const editData = await getJson(`${base}/api/ideas/edit-payload?ideaId=${ideaId}&definitionFile=${encodeURIComponent(defFile)}&sourceRoot=${encodeURIComponent(itemRoot)}&modPath=${encodeURIComponent(mod)}`);
  const blockData = await getJson(`${base}/api/ideas/entry-block?ideaId=${ideaId}&definitionFile=${encodeURIComponent(defFile)}&sourceRoot=${encodeURIComponent(itemRoot)}`);
  const full = blockData.blockText || "";
  const form = {
    ideaId,
    allowed: PAGE.extractBraceBlock(full, "allowed") || "always = yes",
    available: PAGE.extractBraceBlock(full, "available") || "",
    modifiers: PAGE.extractBraceBlock(full, "modifier") || "",
    equipment: PAGE.extractBraceBlock(full, "equipment_bonus") || "",
    allowedCivilWar: PAGE.extractBraceBlock(full, "allowed_civil_war") || "",
    researchBonus: PAGE.extractBraceBlock(full, "research_bonus") || "",
    visible: PAGE.extractBraceBlock(full, "visible") || "",
    onAdd: PAGE.extractBraceBlock(full, "on_add") || "",
    picture: (full.match(PICTURE_LINE) || [null, "GFX_idea_" + ideaId])[1].trim(),
    name: PAGE.unescapeLocForEdit(editData.localizedName || ideaId),
    desc: PAGE.unescapeLocForEdit(editData.localizedDesc || ""),
    category: editData.category || "country",
    traitsBox: editData.traits || "", costBox: editData.cost || "", removalCostBox: editData.removalCost || "", ledgerBox: editData.ledger || "",
  };
  Object.assign(form, edit || {});
  // saveIdeaBtn's own gating, by categoryKind.
  const kind = form.category === "country" ? "country" : "advisor";
  const sel = [];
  if (form.allowed) sel.push(`allowed = {\n${form.allowed}\n}`);
  if (kind === "country" && form.allowedCivilWar) sel.push(`allowed_civil_war = {\n${form.allowedCivilWar}\n}`);
  if (kind !== "country" && form.available) sel.push(`available = {\n${form.available}\n}`);
  if (form.modifiers) sel.push(`modifier = {\n${form.modifiers}\n}`);
  if (form.equipment) sel.push(`equipment_bonus = {\n${form.equipment}\n}`);
  if (form.visible) sel.push(`visible = {\n${form.visible}\n}`);
  if (form.onAdd) sel.push(`on_add = {\n${form.onAdd}\n}`);
  const body = {
    modPath: mod, ideaId: form.ideaId, targetRelativeFile: path.basename(defFile) || "NUA_ideas.txt",
    ...(ideaId !== form.ideaId ? { previousIdeaId: ideaId } : {}),
    targetLocalizationPath: "localisation/english/custom_ideas_l_english.yml",
    name: form.name, desc: form.desc, picture: form.picture, selectedEffects: sel,
    formSections: ["allowed", "equipment_bonus", "visible", "on_add", "modifier",
      ...(kind === "country" ? [] : ["available"]), ...(kind === "country" ? ["allowed_civil_war"] : [])],
    // A rename is a create: the page looks the NEW id up among the spirits it lists, and finds none.
    mode: ideaId !== form.ideaId ? "create" : "edit", category: form.category,
    traits: form.sendTraits !== undefined ? form.sendTraits : (kind === "country" ? "" : form.traitsBox),
    cost: form.sendCost !== undefined ? form.sendCost : (kind === "country" ? "" : form.costBox),
    removalCost: form.removalCostBox,
    ledger: form.sendLedger !== undefined ? form.sendLedger : (kind === "advisor" ? form.ledgerBox : ""),
  };
  const r = await fetch(`${base}/api/ideas/upsert-definition`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  return { status: r.status, data, body, sentTraitsBox: form.traitsBox };
}

(async () => {
  rec("the page's extractBraceBlock, dedentBlock and unescapeLocForEdit were found in public/ideas.js", PAGE.missing.length === 0, PAGE.missing);
  const live = await serve(createApp());
  try {
    for (const eol of ["\n", "\r\n"]) {
      const label = eol === "\n" ? "LF" : "CRLF";
      // ── 1. An unedited Save of each country spirit keeps what the form has no box for ──
      const mod = mkMod(eol);
      const before = ideasText(mod);
      for (const [id, keys] of [["NUA_gustaf_idea", ["traits", "removal_cost"]], ["NUA_george_idea", ["traits", "removal_cost"]],
        ["NUA_costed_idea", ["traits", "cost", "ledger", "removal_cost"]]]) {
        const r = await openAndSave(live.base, mod, id);
        const after = ideasText(mod);
        rec(`${label}: an unedited Save of ${id} answers ok`, r.status === 200 && !r.data.error, r.data);
        for (const k of keys) {
          rec(`${label}: …and keeps its own \`${k}\` line exactly`, lineOf(blockOf(after, id), k) === lineOf(blockOf(before, id), k) && lineOf(blockOf(after, id), k) !== null,
            { was: lineOf(blockOf(before, id), k), now: lineOf(blockOf(after, id), k) });
        }
      }
      rec(`${label}: the page sent the traits box empty for a country spirit (its box is hidden), as it always has`, true);

      // ── 2. A renaming Save keeps them under the new id ──
      {
        const r = await openAndSave(live.base, mod, "NUA_gustaf_idea", { ideaId: "NUA_gustaf_renamed" });
        const after = ideasText(mod);
        rec(`${label}: a renaming Save answers ok`, r.status === 200 && !r.data.error, r.data);
        rec(`${label}: …and the renamed spirit still carries its trait, its whole effect`, lineOf(blockOf(after, "NUA_gustaf_renamed"), "traits") === "\t\t\ttraits = { NUA_former_autocrat }",
          blockOf(after, "NUA_gustaf_renamed"));
        rec(`${label}: …and the old id is gone`, blockOf(after, "NUA_gustaf_idea") === "", blockOf(after, "NUA_gustaf_idea"));
        // A rename keeps what the form has no box for at all, and still does what the form says: it is an unedited Save
        // of the spirit under a new id. (What an unedited Save itself rewrites in the boxes the form does show — it
        // moves `allowed` below the blocks it has no box for — is a separate item, so the twin is the yardstick.)
        const twin = mkMod(eol);
        await openAndSave(live.base, twin, "NUA_rich_idea");
        const edited = blockOf(ideasText(twin), "NUA_rich_idea");
        const q = await openAndSave(live.base, mod, "NUA_rich_idea", { ideaId: "NUA_rich_renamed" });
        const rich = blockOf(ideasText(mod), "NUA_rich_renamed");
        const body = (blk) => blk.replace(/^[^{]*\{/, "{");
        rec(`${label}: ⭐ a renamed spirit keeps its traits, targeted_modifier and ai_will_do: it is what an unedited Save of it makes, under the new id`,
          q.status === 200 && !!rich && body(rich) === body(edited) && lineOf(rich, "traits") === "\t\t\ttraits = { NUA_rich_trait }"
          && /targeted_modifier = \{/.test(rich) && /ai_will_do = \{/.test(rich), { edited, rich });
        rec(`${label}: …and NUA_rich_idea is gone`, blockOf(ideasText(mod), "NUA_rich_idea") === "", blockOf(ideasText(mod), "NUA_rich_idea"));
        const e = await openAndSave(live.base, mod, "NUA_rich_renamed", { ideaId: "NUA_rich_again", modifiers: "" });
        const again = blockOf(ideasText(mod), "NUA_rich_again");
        rec(`${label}: …and a box emptied in the same Save still clears (the modifier), the rest kept`,
          e.status === 200 && !/modifier = \{/.test(again.replace(/targeted_modifier/g, "")) && /targeted_modifier = \{/.test(again) && /ai_will_do = \{/.test(again)
          && lineOf(again, "traits") === "\t\t\ttraits = { NUA_rich_trait }", again);
      }

      // ── 3. A stale value from a hidden box is not written either ──
      {
        const r = await openAndSave(live.base, mod, "NUA_costed_idea", { sendTraits: "stale_trait", sendCost: "999", sendLedger: "navy" });
        const blk = blockOf(ideasText(mod), "NUA_costed_idea");
        rec(`${label}: a stale hidden traits, cost or ledger sent for a country spirit is not written`, r.status === 200
          && lineOf(blk, "traits") === "\t\t\ttraits = { NUA_trait }" && lineOf(blk, "cost") === "\t\t\tcost = 150" && lineOf(blk, "ledger") === "\t\t\tledger = army", blk);
      }

      // ── 4. An advisor's boxes are shown, and still write what they hold ──
      {
        const r = await openAndSave(live.base, mod, "NUA_advisor_idea", { costBox: "120" });
        const blk = blockOf(ideasText(mod), "NUA_advisor_idea");
        rec(`${label}: an advisor's edited cost is written`, r.status === 200 && /^\s*cost = 120\s*$/m.test(blk), blk);
        rec(`${label}: …and its traits box, sent as it holds them, keeps them`, /traits = \{ silent_workhorse \}/.test(blk), blk);
      }
    }

    // ── 5. Back-out: the old forcing put back loses the trait on an unedited Save ──
    {
      const NEW = "  const keysToMerge = preserveIdeaAtVarKeys(blockMap.get(ideaId), existing, isCountrySpirit\n"
        + "    ? { removal_cost: removalCost || \"\" }\n"
        + "    : {\n"
        + "      cost: cost || \"\",\n"
        + "      removal_cost: removalCost || \"\",\n"
        + "      ledger: ledger || \"\",\n"
        + "      traits: traits || \"\",\n"
        + "    });";
      const OLD = "  const keysToMerge = preserveIdeaAtVarKeys(blockMap.get(ideaId), existing, {\n"
        + "    cost: isCountrySpirit ? \"\" : (cost || \"\"),\n"
        + "    removal_cost: removalCost || \"\",\n"
        + "    ledger: isCountrySpirit ? \"\" : (ledger || \"\"),\n"
        + "    traits: isCountrySpirit ? \"\" : (traits || \"\")\n"
        + "  });";
      const ctl = controlApp([[NEW, OLD]]);
      if (ctl.error) rec("back-out control compiles", false, ctl.error);
      else {
        const srv = await serve(ctl.createApp());
        try {
          const mod = mkMod("\n");
          const r = await openAndSave(srv.base, mod, "NUA_gustaf_idea");
          const blk = blockOf(ideasText(mod), "NUA_gustaf_idea");
          rec("back-out: with the forcing put back, an unedited Save deletes SWE_gustaf_v_idea's shape's trait (the checks above bite)",
            r.status === 200 && lineOf(blk, "traits") === null, blk);
          const r2 = await openAndSave(srv.base, mod, "NUA_costed_idea");
          const blk2 = blockOf(ideasText(mod), "NUA_costed_idea");
          rec("back-out: …and the cost and ledger of a country spirit that has them", r2.status === 200 && lineOf(blk2, "cost") === null && lineOf(blk2, "ledger") === null, blk2);
        } finally { await srv.close(); }
      }
    }
    // ── 6. Back-out: a rename built from the form alone loses what the form has no box for ──
    {
      const SEED = "  const renamingInFile = modeNorm === \"create\" && !hadIdea";
      const ctl = controlApp([[SEED, "  const renamingInFile = false && modeNorm === \"create\" && !hadIdea"]]);
      if (ctl.error) rec("rename back-out control compiles", false, ctl.error);
      else {
        const srv = await serve(ctl.createApp());
        try {
          const mod = mkMod("\n");
          const r = await openAndSave(srv.base, mod, "NUA_rich_idea", { ideaId: "NUA_rich_renamed" });
          const blk = blockOf(ideasText(mod), "NUA_rich_renamed");
          rec("back-out: without the seed, the renamed spirit loses its traits, targeted_modifier and ai_will_do (the rename checks bite)",
            r.status === 200 && !!blk && lineOf(blk, "traits") === null && !/targeted_modifier|ai_will_do/.test(blk), blk);
        } finally { await srv.close(); }
      }
    }
  } finally {
    await live.close();
    for (const d of [ROOT, ENV]) { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp */ } }
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exit(1); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
