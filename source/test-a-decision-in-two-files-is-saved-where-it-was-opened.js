// ⛔ #a-decision-in-two-files-is-saved-where-it-was-opened — A DECISION DEFINED ONCE IN EACH OF TWO FILES IS SAVED WHERE THE
// MODDER OPENED IT.
//
// THE DEFECT (driven on the real Decisions page with its own requests, in a sandbox, at d9708234): a mod defines fw_two once in
// fw_two_a.txt (cost 20) and once in fw_two_b.txt (cost 21), both in fw_cat. Opening the card under fw_two_b.txt and saving cost 25
// sent fileName "fw_two_a.txt" (homeFileFor answered the first file holding the id), so a's copy took the 25 and b's stayed 21; the
// page then selected a's card again. Renaming the card under fw_two_b.txt to fw_two_x removed a's copy, wrote fw_two_x from a's keys,
// and left the copy the modder had opened in b untouched. Delete aimed at a's copy the same way (it sends homeFileFor too).
//
// THE FIX (public/decisions.js, server.js /api/decisions/save):
//   · the card click records its file in loadedIdentity, and homeFileFor answers that file when the id and the category are the
//     opened card's and the list shows the id in it; with no identity, a new id or a stale file it answers as before;
//   · the Save sends that file as previousFileName, and the rename asks it first for the old copy (findDecisionHomeFile's hint, used
//     only when that file defines the id); an older client that sends none is asked with fileName, as before;
//   · a Save keeps the file it wrote in loadedIdentity, and the card the list selects again is the one in that file.
// What this pins:
//   1. the page's homeFileFor, lifted: the opened card's file; null identity, a renamed id and a stale file answer as before;
//   2. through the requests public/decisions.js sends (fileName from the lifted homeFileFor over the server's own list):
//      Save, rename and Delete on the card under rv_two_b.txt act on b's copy, and rv_two_a.txt is byte-identical (Save, Delete)
//      or keeps its own rv_two block unchanged (rename: the new id goes where a rename has always written it, the file the
//      category is first listed in, and it carries b's own keys);
//   3. the list, lifted renderDecisionsList: after a Save it selects the card in the file the Save wrote, and the first card with
//      the id when no listed file holds both (so a card is always selected);
//   4. the wiring no lift reaches, on comment-masked source: the card click records cat.fileName, the Save sends previousFileName,
//      and a Save keeps the file it wrote.
//   CONTROLS: rv_one, defined once (in b only), is saved, renamed and deleted exactly as before.
// Binds port 0 only; every folder Nova writes to is this test's own mkdtemp sandbox.
// Run: node run-tests.js a-decision-in-two-files
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-decision-two-files-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game");
for (const d of [APP, MODS, GAME, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "workshop")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"), HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const { createApp } = require("./server.js");
const P = require("./testlib-map-page.js");
const { maskJsComments } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  const why = ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700);
  console.log((ok ? "  ok   " : "  FAIL ") + label + why);
  if (!ok) fails.push(label);   // the detail is printed above; the runner shows the last lines only, so the summary stays one line each
};
const BOM = String.fromCharCode(0xfeff);
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, "utf8"); };
const DESC = (name) => `version="1.0"\nname="${name}"\nsupported_version="1.*"\n`;

// ── The fixture: rv_two once in each file; rv_one (the control) once, in b. b's copies carry a key the form does not model, so a
// copy that moved says which file it came from. ─────────────────────────────────────────────────────────────────────────────────
const A_TEXT = "rv_cat = {\n\t# a's copy\n\trv_two = {\n\t\ticon = generic_decision\n\t\tcost = 20\n" +
  "\t\tcomplete_effect = {\n\t\t\tadd_political_power = 1\n\t\t}\n\t}\n}\n";
const B_TEXT = "rv_cat = {\n\trv_two = {\n\t\ticon = generic_decision\n\t\tcost = 21\n\t\twar_with_on_remove = BBB\n" +
  "\t\tcomplete_effect = {\n\t\t\tadd_political_power = 2\n\t\t}\n\t}\n" +
  "\trv_one = {\n\t\ticon = generic_decision\n\t\tcost = 5\n\t\twar_with_on_remove = CCC\n" +
  "\t\tcomplete_effect = {\n\t\t\tadd_stability = 0.05\n\t\t}\n\t}\n}\n";
function mkMod(folder) {
  const dir = path.join(MODS, folder);
  put(path.join(dir, "descriptor.mod"), DESC(folder));
  put(path.join(MODS, folder + ".mod"), DESC(folder) + `path="${dir.replace(/\\/g, "/")}"\n`);
  put(path.join(dir, "common", "decisions", "categories", "rv_categories.txt"), "rv_cat = {\n}\n");
  put(path.join(dir, "common", "decisions", "rv_two_a.txt"), A_TEXT);
  put(path.join(dir, "common", "decisions", "rv_two_b.txt"), B_TEXT);
  put(path.join(dir, "localisation", "english", "rv_l_english.yml"),
    BOM + 'l_english:\n rv_cat:0 "RV Matters"\n rv_two:0 "Two Homes"\n rv_one:0 "One Home"\n');
  return dir;
}
const readDec = (mod, f) => { try { return fs.readFileSync(path.join(mod, "common", "decisions", f), "utf8"); } catch (_) { return null; } };
const decFiles = (mod) => fs.readdirSync(path.join(mod, "common", "decisions")).filter((f) => /\.txt$/i.test(f));
// The block `\t<id> = { … }` of a category, by its braces; null when the file has none.
function blockOf(text, id) {
  const m = new RegExp(`^\\t${id} = \\{`, "m").exec(String(text || ""));
  if (!m) return null;
  let depth = 0;
  for (let i = text.indexOf("{", m.index); i < text.length; i++) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}" && --depth === 0) return text.slice(m.index, i + 1);
  }
  return null;
}
const countIn = (text, id) => (String(text || "").match(new RegExp(`^\\t${id} = \\{`, "gm")) || []).length;
const countInMod = (mod, id) => decFiles(mod).reduce((n, f) => n + countIn(readDec(mod, f), id), 0);

// What public/decisions.js posts on Save (the body the F1 test read off a real Save, with this card's values), plus the fields it
// takes from the page: fileName from the lifted homeFileFor, the previous identity from loadedIdentity.
const decBody = (mod, over) => Object.assign({
  modPath: mod, categoryId: "rv_cat", id: "rv_two", fileName: "", categoryIcon: "",
  previousId: "rv_two", previousCategoryId: "rv_cat", previousFileName: "", name: "Two Homes", loadedName: "Two Homes",
  cost: "21", icon: "generic_decision", days: "0", fireOnce: "no", available: "", modifier: "", effect: "add_political_power = 2",
  decisionType: "normal", scope: "country", cooldown: "0", targetTrigger: "", removeEffect: "", activation: "", cancelTrigger: "",
  selectableMission: "", cancelEffect: "", targetRootTrigger: "", targetArray: "", aiHintPpCost: "", fixedRandomSeed: "",
  targetNonExisting: "", targetsDynamic: "", isGood: "no", visible: "", allowed: "", aiWillDo: "", priority: "", cancelIfNotVisible: "",
  customCostText: "", customCostTrigger: "", targetedModifier: "", removeTrigger: "", onMapMode: "", highlightStates: "",
}, over);

// ── The page's own functions, lifted out of public/decisions.js ─────────────────────────────────────────────────────────────────
const DSRC = P.readSource("public", "decisions.js");
const DMASK = maskJsComments(DSRC);
function liftDec(opening) {
  try { return P.liftFrom(DSRC, DMASK, opening, "\n  }", "public/decisions.js"); } catch (e) { rec(`public/decisions.js still has ${opening}`, false, e.message); return ""; }
}
const HOME = liftDec("function homeFileFor(");
// homeFileFor reads two page variables; the sandbox holds them as globals, set per question.
function homeFileFor(categories, identity, categoryId, decisionId) {
  if (!HOME) return "(not lifted)";
  const sb = { allCategories: categories, loadedIdentity: identity };
  vm.createContext(sb);
  vm.runInContext(HOME, sb);
  return sb.homeFileFor(categoryId, decisionId);
}

(async () => {
  const server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
  const BASE = "http://127.0.0.1:" + server.address().port;
  const post = async (ep, body) => {
    const r = await fetch(BASE + ep, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    let j = null; try { j = await r.json(); } catch (_) { j = null; }
    return { status: r.status, body: j || {} };
  };
  // The decision list the page draws its cards from (and homeFileFor reads), as the server answers it for this mod.
  const list = async (mod) => {
    const j = await (await fetch(`${BASE}/api/decisions/list?modPath=${encodeURIComponent(mod)}`)).json();
    return (j && j.categories) || [];
  };
  // loadedIdentity as the card click sets it, for the card of `id` under `file`.
  const opened = (id, file) => ({ id, categoryId: "rv_cat", fileName: file, name: id === "rv_two" ? "Two Homes" : "One Home" });
  try {
    console.log("\n1. the page's homeFileFor answers the file of the card the modder opened");
    {
      const cats = await list(mkMod("w5_list"));
      const files = cats.filter((c) => c.id === "rv_cat").map((c) => c.fileName);
      rec("(the list shows rv_cat in both files, a first)", files.join(",") === "rv_two_a.txt,rv_two_b.txt", files);
      rec("⭐⭐⭐ the card under rv_two_b.txt: rv_two_b.txt", homeFileFor(cats, opened("rv_two", "rv_two_b.txt"), "rv_cat", "rv_two") === "rv_two_b.txt",
        homeFileFor(cats, opened("rv_two", "rv_two_b.txt"), "rv_cat", "rv_two"));
      rec("…the card under rv_two_a.txt: rv_two_a.txt", homeFileFor(cats, opened("rv_two", "rv_two_a.txt"), "rv_cat", "rv_two") === "rv_two_a.txt");
      rec("…no card opened: the first file holding the id, as before", homeFileFor(cats, null, "rv_cat", "rv_two") === "rv_two_a.txt");
      rec("…a renamed id: the file the category is first listed in, as before",
        homeFileFor(cats, opened("rv_two", "rv_two_b.txt"), "rv_cat", "rv_two_x") === "rv_two_a.txt");
      rec("…an identity naming a file the list does not show the id in: the first file holding it, as before",
        homeFileFor(cats, opened("rv_two", "rv_gone.txt"), "rv_cat", "rv_two") === "rv_two_a.txt");
      rec("…an identity from an older page, with no file: as before", homeFileFor(cats, { id: "rv_two", categoryId: "rv_cat" }, "rv_cat", "rv_two") === "rv_two_a.txt");
      rec("…rv_one (defined once, in b): rv_two_b.txt either way",
        homeFileFor(cats, opened("rv_one", "rv_two_b.txt"), "rv_cat", "rv_one") === "rv_two_b.txt" && homeFileFor(cats, null, "rv_cat", "rv_one") === "rv_two_b.txt");
    }

    console.log("\n2a. Save cost 25 on the card under rv_two_b.txt");
    {
      const mod = mkMod("w5_save");
      const cats = await list(mod);
      const id = opened("rv_two", "rv_two_b.txt");
      const r = await post("/api/decisions/save", decBody(mod, { fileName: homeFileFor(cats, id, "rv_cat", "rv_two"), previousFileName: id.fileName, cost: "25" }));
      const a = readDec(mod, "rv_two_a.txt"), b = readDec(mod, "rv_two_b.txt");
      rec("(saved)", r.status === 200 && r.body.ok === true, r);
      rec("⭐⭐⭐ b's copy took the 25, and kept its own key", /\bcost = 25\b/.test(blockOf(b, "rv_two") || "") && /war_with_on_remove = BBB/.test(blockOf(b, "rv_two") || ""), blockOf(b, "rv_two"));
      rec("⭐⭐⭐ rv_two_a.txt is byte-identical", a === A_TEXT, a);
      rec("…and the answer names rv_two_b.txt as written", /rv_two_b\.txt$/.test(String(r.body.decisionPath || "")), r.body.decisionPath);
      rec("…rv_one beside it is untouched", blockOf(b, "rv_one") === blockOf(B_TEXT, "rv_one"), blockOf(b, "rv_one"));
    }

    console.log("\n2b. rename the card under rv_two_b.txt to rv_two_x");
    {
      const mod = mkMod("w5_rename");
      const cats = await list(mod);
      const id = opened("rv_two", "rv_two_b.txt");
      const body = decBody(mod, { id: "rv_two_x", fileName: homeFileFor(cats, id, "rv_cat", "rv_two_x"), previousFileName: id.fileName });
      const r = await post("/api/decisions/save", body);
      const a = readDec(mod, "rv_two_a.txt"), b = readDec(mod, "rv_two_b.txt");
      const x = decFiles(mod).map((f) => blockOf(readDec(mod, f), "rv_two_x")).find(Boolean) || "";
      rec("(renamed)", r.status === 200 && r.body.ok === true && !!r.body.renamedFrom, r);
      rec("⭐⭐⭐ the opened copy is gone from rv_two_b.txt", countIn(b, "rv_two") === 0, b);
      rec("⭐⭐⭐ rv_two_a.txt keeps its own rv_two, unchanged", countIn(a, "rv_two") === 1 && blockOf(a, "rv_two") === blockOf(A_TEXT, "rv_two"), a);
      rec("⭐⭐ rv_two_x is defined once, and carries b's own key (the copy that was opened)", countInMod(mod, "rv_two_x") === 1 && /war_with_on_remove = BBB/.test(x), x);
      rec("…in the file a rename has always written the new id to: the one the category is first listed in",
        body.fileName === "rv_two_a.txt" && countIn(a, "rv_two_x") === 1, { sent: body.fileName });
      rec("…rv_one in b is untouched", blockOf(b, "rv_one") === blockOf(B_TEXT, "rv_one"), b);
    }

    console.log("\n2c. Delete on the card under rv_two_b.txt");
    {
      const mod = mkMod("w5_delete");
      const cats = await list(mod);
      const id = opened("rv_two", "rv_two_b.txt");
      // public/decisions.js's Delete: { modPath, categoryId, decisionId, fileName: homeFileFor(categoryId, id) }, both from loadedIdentity
      const r = await post("/api/decisions/delete-definition", { modPath: mod, categoryId: id.categoryId, decisionId: id.id, fileName: homeFileFor(cats, id, id.categoryId, id.id) });
      const a = readDec(mod, "rv_two_a.txt"), b = readDec(mod, "rv_two_b.txt");
      rec("(deleted)", r.status === 200 && !r.body.error, r);
      rec("⭐⭐⭐ the opened copy is gone from rv_two_b.txt", countIn(b, "rv_two") === 0, b);
      rec("⭐⭐⭐ rv_two_a.txt is byte-identical", a === A_TEXT, a);
    }

    console.log("\n2d. CONTROLS: rv_one, defined once, saves, renames and deletes as before");
    {
      const mod = mkMod("w5_one");
      let cats = await list(mod);
      const one = opened("rv_one", "rv_two_b.txt");
      const oneBody = (over) => decBody(mod, Object.assign({ id: "rv_one", previousId: "rv_one", name: "One Home", loadedName: "One Home",
        cost: "5", effect: "add_stability = 0.05", fileName: homeFileFor(cats, one, "rv_cat", "rv_one"), previousFileName: one.fileName }, over));
      let r = await post("/api/decisions/save", oneBody({ cost: "6" }));
      let a = readDec(mod, "rv_two_a.txt"), b = readDec(mod, "rv_two_b.txt");
      rec("a Save edits it in b, and rv_two_a.txt is byte-identical", r.status === 200 && /\bcost = 6\b/.test(blockOf(b, "rv_one") || "") && a === A_TEXT, { r: r.body, b });
      cats = await list(mod);
      r = await post("/api/decisions/save", oneBody({ id: "rv_one_x", cost: "6", fileName: homeFileFor(cats, one, "rv_cat", "rv_one_x") }));
      a = readDec(mod, "rv_two_a.txt"); b = readDec(mod, "rv_two_b.txt");
      const x = decFiles(mod).map((f) => blockOf(readDec(mod, f), "rv_one_x")).find(Boolean) || "";
      rec("a rename takes it out of b, writes rv_one_x once with its own key, in the category's first file as before",
        r.status === 200 && countIn(b, "rv_one") === 0 && countInMod(mod, "rv_one_x") === 1 && countIn(a, "rv_one_x") === 1 && /war_with_on_remove = CCC/.test(x), { r: r.body, a, b });
      rec("…and leaves both copies of rv_two as they were", blockOf(a, "rv_two") === blockOf(A_TEXT, "rv_two") && blockOf(b, "rv_two") === blockOf(B_TEXT, "rv_two"), { a, b });
      cats = await list(mod);
      const xid = { id: "rv_one_x", categoryId: "rv_cat", fileName: "rv_two_a.txt" };
      r = await post("/api/decisions/delete-definition", { modPath: mod, categoryId: "rv_cat", decisionId: "rv_one_x", fileName: homeFileFor(cats, xid, "rv_cat", "rv_one_x") });
      rec("a Delete takes it, and nothing else", r.status === 200 && countInMod(mod, "rv_one_x") === 0 && countInMod(mod, "rv_two") === 2, r);
    }

    console.log("\n3. after a Save, the list selects the card in the file the Save wrote");
    {
      const code = ["function stripLocDisplayCodes(", "function autoSelectFileIn(", "function renderDecisionsList("].map(liftDec);
      const cats = [
        { id: "rv_cat", fileName: "rv_two_a.txt", decisions: [{ id: "rv_two", name: "Copy in a" }, { id: "rv_one", name: "Only in a" }] },
        { id: "rv_cat", fileName: "rv_two_b.txt", decisions: [{ id: "rv_two", name: "Copy in b" }] },
      ];
      // Which cards the list clicks (it selects a card by clicking it on a timer); the card says which copy it is by its title.
      const selects = (autoSelectId, autoSelectFile) => {
        if (code.some((c) => !c)) return ["(not lifted)"];
        const clicked = [];
        const els = {};
        const mk = (tag) => {
          const el = P.element(tag);
          el.classList = { add() {}, remove() {}, contains() { return false; } };
          el.click = () => clicked.push(String(el.title || el.textContent).split("\n")[0]);
          return el;
        };
        const sb = {
          console, window: {}, activeDraft: null, expandedCategories: new Set(["rv_cat"]), autoSelectId, autoSelectFile,
          escapeHtml: (s) => String(s), getModPath: () => "", nbAlert: () => {}, loadDecisionsList: () => {}, fetch: async () => ({ json: async () => ({}) }),
          setTimeout: (fn) => { fn(); return 0; },
          document: { getElementById: (id) => els[id] || (els[id] = mk("div")), createElement: mk },
        };
        vm.createContext(sb);
        vm.runInContext(code.join("\n"), sb);
        sb.renderDecisionsList(cats, "");
        return clicked;
      };
      const pick = (label, got, want) => rec(label, JSON.stringify(got) === JSON.stringify(want), got);
      pick("⭐⭐⭐ saved into rv_two_b.txt: the card in b, and only it", selects("rv_two", "rv_two_b.txt"), ["Copy in b"]);
      pick("…saved into rv_two_a.txt: the card in a", selects("rv_two", "rv_two_a.txt"), ["Copy in a"]);
      pick("…no file known: the first card with the id, as before", selects("rv_two", ""), ["Copy in a"]);
      pick("…a file the list does not show the id in: the first card with the id, so a card is still selected", selects("rv_two", "rv_gone.txt"), ["Copy in a"]);
      pick("…an id in one file only, with another file named: that card", selects("rv_one", "rv_two_b.txt"), ["Only in a"]);
      pick("…nothing to select: no card", selects(null, "rv_two_b.txt"), []);
    }

    console.log("\n4. the wiring no lift reaches (comment-masked public/decisions.js)");
    {
      rec("⭐⭐ the card click records the card's file in loadedIdentity",
        /loadedIdentity = \(isDraftFolder \|\| dec\.isDraft\) \? null : \{ id: dec\.id, categoryId: cat\.id, fileName: cat\.fileName \|\| "" \};/.test(DMASK));
      rec("⭐⭐ the Save sends that file as previousFileName",
        /previousFileName: loadedIdentity \? \(loadedIdentity\.fileName \|\| ""\) : "",/.test(DMASK));
      rec("⭐⭐ a Save keeps the file it wrote, for the next Save and for the card it selects again",
        /loadedIdentity = \{ id, categoryId, name, fileName: savedFile \};/.test(DMASK) && /autoSelectId = id;\s*autoSelectFile = savedFile;/.test(DMASK));
      rec("…the Delete still sends homeFileFor's answer for the opened card", /decisionId: id,\s*fileName: homeFileFor\(categoryId, id\)/.test(DMASK));
    }
  } catch (e) {
    rec("the test ran to its end", false, e && e.stack);
  } finally {
    try { server.closeAllConnections(); } catch (_) { /* older node */ }
    server.close();
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp: left to the OS */ }
  }
  // Every check above runs on every pass (none is conditional), so fewer means a section stopped early.
  const MIN = 36;
  if (checks < MIN) fails.push(`only ${checks} checks ran, expected ${MIN}`);
  for (const f of fails) console.log("FAILED: " + f);
  console.log(`=== a decision defined in two files is saved where it was opened: ${checks} checks, ${fails.length} failed ===`);
  process.exitCode = fails.length ? 1 : 0;
})();
