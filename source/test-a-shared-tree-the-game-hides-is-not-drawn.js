// ⛔ #a-shared-tree-the-game-hides — A `shared_focus = ROOT` LINE IS NOT A BRANCH FOR EVERY COUNTRY ON THE TREE.
//
// The game includes the ROOT'S BRANCH — the root and the shared or joint focuses whose prerequisite chain reaches it — and only
// for a country the root's `allow_branch` admits. Nova drew every definition of the root's FILE for every country, and did not
// find `joint_focus = {` roots at all: Millennium Dawn's generic tree links nine roots (three of them joint), and Bhutan was
// shown 245 shared focuses, the whole of six files, where the game shows it none. What this pins:
//   1. judgeAllowBranch (pure): tag / original_tag, OR, AND, NOT (which is NOR), always, has_dlc, scripted triggers (a cycle
//      and a chain too deep are "maybe"), country flags and global arrays by where they are set, and "maybe" for what depends
//      on the game — "no" only when every path is a definite no;
//   2. /api/focus/shared?tag=: the branches a country can see, drawn; one it cannot, listed and not drawn; a maybe drawn and
//      marked; a joint root found; the second root of a two-root file not drawn because the first is linked;
//   3. /api/focus/shared-available lists ROOTS (two for a two-root file) with the verdict, externalPrereq and placedRelativeTo;
//      /api/focus/shared-reach counts who of a tree's countries each linked root reaches;
//   4. linking warns before it writes (dryRun) and when it writes, with facts only;
//   5. a dotted id is escaped: unlinking `A.B` never touches `AxB`, on the server and in the page's staged edit;
//   6. a CRLF shared-tree file reads like any other.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-shared-hides-"));
const GAME = path.join(ROOT, "game");
const MODS = path.join(ROOT, "mods");
for (const d of [GAME, MODS]) fs.mkdirSync(d, { recursive: true });
process.env.HOI4_ROOT = GAME;
process.env.HOI4_MODS_ROOT = MODS;
const write = (dir, files) => {
  for (const [rel, body] of Object.entries(files)) {
    const p = path.join(dir, ...rel.split("/"));
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, body);
  }
  return dir;
};
write(GAME, {
  "hoi4.exe": "not really an exe",
  "common/country_tags/00_countries.txt": ["GER", "BHU", "BEL", "HOL", "LUX", "NEP"].map((t) => `${t} = "countries/${t}.txt"`).join("\n") + "\n",
});
const S = require("./server.js");
const { createApp, judgeAllowBranch, buildAllowBranchIndex, setSharedFocusConnection, parseSharedFocusReferences } = S;
const { stripJsComments } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700)));
  if (!ok) fails.push(label);
};

// ── 1. The judge ──────────────────────────────────────────────────────────────────────────────────────────────────
console.log("1. judgeAllowBranch, on script files held in memory");
{
  const deep = Array.from({ length: 21 }, (_, i) => (i < 20 ? `deep_${i} = { deep_${i + 1} = yes }` : "deep_20 = { tag = GER }")).join("\n");
  const ctx = buildAllowBranchIndex({
    files: [
      { rel: "common/scripted_triggers/t.txt", text: `is_benelux = { OR = { tag = BEL tag = HOL tag = LUX } }\nloops_a = { loops_b = yes }\nloops_b = { loops_a = yes }\n${deep}\n` },
      { rel: "common/scripted_effects/fx.txt", text: "give_club = { set_country_flag = fx_flag }\n" },
      { rel: "history/countries/AAA - Aland.txt", text: "capital = 1\nset_country_flag = au_member\nadd_to_array = { global.club = THIS }\n" },
      { rel: "history/countries/BBB - Bbb.txt", text: "capital = 1\n" },
      { rel: "history/countries/EEE - Eee.txt", text: "capital = 1\ngive_club = yes\n" },
      { rel: "common/on_actions/x.txt", text: "on_actions = {\n\ton_startup = {\n\t\teffect = {\n\t\t\tCCC = { set_country_flag = startup_flag }\n\t\t\tadd_to_array = { array = global.lit value = DDD }\n\t\t}\n\t}\n}\n" },
      { rel: "events/e.txt", text: "country_event = {\n\tid = e.1\n\toption = { name = e.1.a set_country_flag = event_flag }\n}\n" },
    ],
  });
  const J = (block, tag) => judgeAllowBranch(block, tag, ctx);
  const is = (block, tag, v) => { const r = J(block, tag); return r.verdict === v ? true : r; };
  const t = (label, block, tag, v) => { const r = is(block, tag, v); rec(`${label}: ${tag} → ${v}`, r === true, r); };
  t("no allow_branch at all", null, "GER", "yes");
  t("an empty one", "allow_branch = { }", "GER", "yes");
  t("tag = GER", "{ tag = GER }", "GER", "yes");
  t("tag = GER", "{ tag = GER }", "FRA", "no");
  rec("…and why says it names only other countries", /names only other countries — GER — not FRA/.test(J("{ tag = GER }", "FRA").why), J("{ tag = GER }", "FRA"));
  t("original_tag = GER", "original_tag = GER", "GER", "yes");
  t("OR = { tag = GER tag = FRA }", "OR = { tag = GER tag = FRA }", "FRA", "yes");
  t("OR = { tag = GER tag = FRA }", "OR = { tag = GER tag = FRA }", "ITA", "no");
  t("NOT is NOR: NOT = { tag = GER tag = FRA }", "NOT = { tag = GER tag = FRA }", "FRA", "no");
  t("NOT is NOR: NOT = { tag = GER tag = FRA }", "NOT = { tag = GER tag = FRA }", "ITA", "yes");
  t("an implicit AND", "tag = GER always = no", "GER", "no");
  t("always = yes", "always = yes", "ITA", "yes");
  t("has_dlc (owned, as the tree scoring assumes)", 'has_dlc = "La Resistance"', "ITA", "yes");
  t("a scripted trigger", "is_benelux = yes", "BEL", "yes");
  t("a scripted trigger", "is_benelux = yes", "GER", "no");
  t("a scripted trigger = no", "is_benelux = no", "GER", "yes");
  t("a scripted trigger that calls itself", "loops_a = yes", "GER", "maybe");
  t("a chain of scripted triggers deeper than the judge follows", "deep_0 = yes", "GER", "maybe");
  t("…and the same chain entered six levels from its end", "deep_14 = yes", "GER", "yes");
  t("a country flag set in AAA's history", "has_country_flag = au_member", "AAA", "yes");
  t("a country flag set in AAA's history", "has_country_flag = au_member", "BBB", "no");
  rec("…and why says it is never set for BBB", /never set for BBB/.test(J("has_country_flag = au_member", "BBB").why), J("has_country_flag = au_member", "BBB"));
  t("a flag set inside CCC = { } in on_startup", "has_country_flag = startup_flag", "CCC", "yes");
  t("a flag set inside CCC = { } in on_startup", "has_country_flag = startup_flag", "BBB", "no");
  t("a flag set by an event's option (it can happen in the game)", "has_country_flag = event_flag", "BBB", "maybe");
  t("a flag set nowhere", "has_country_flag = nowhere_flag", "BBB", "no");
  t("a flag set by a scripted effect EEE's history calls", "has_country_flag = fx_flag", "EEE", "yes");
  t("a flag set by a scripted effect EEE's history calls", "has_country_flag = fx_flag", "BBB", "no");
  t("a global array AAA's history puts THIS in", "is_in_array = { global.club = THIS }", "AAA", "yes");
  t("a global array AAA's history puts THIS in", "is_in_array = { global.club = THIS }", "BBB", "no");
  t("a global array on_startup puts DDD in by name", "is_in_array = { array = global.lit value = THIS }", "DDD", "yes");
  t("a global array on_startup puts DDD in by name", "is_in_array = { array = global.lit value = THIS }", "BBB", "no");
  t("a global flag (it depends on the game)", "has_global_flag = some_game_rule", "GER", "maybe");
  rec("…and why says what it waits for", /depends on the game: the global flag some_game_rule/.test(J("has_global_flag = some_game_rule", "GER").why), J("has_global_flag = some_game_rule", "GER"));
  t("a definite no beats a maybe in an AND", "tag = GER has_global_flag = x", "FRA", "no");
  t("a maybe in an AND with a yes", "tag = GER has_global_flag = x", "GER", "maybe");
  t("a trigger the judge does not read", "has_idea = foo", "GER", "maybe");
  rec("with no index at all, a flag is a maybe, never a no", judgeAllowBranch("has_country_flag = au_member", "BBB", {}).verdict === "maybe", judgeAllowBranch("has_country_flag = au_member", "BBB", {}));
}

// ── The fixture mod for 2-6 ───────────────────────────────────────────────────────────────────────────────────────
const crlf = (s) => s.replace(/\r\n/g, "\n").replace(/\n/g, "\r\n");
const sf = (id, extra = "", kw = "shared_focus") => `${kw} = {\n\tid = ${id}\n\tx = 0\n\ty = 0\n\tcost = 10\n${extra}}\n`;
const child = (id, parent, kw) => sf(id, `\trelative_position_id = ${parent}\n\tprerequisite = { focus = ${parent} }\n`, kw);
const MOD = write(path.join(MODS, "sharedmod"), {
  "descriptor.mod": 'name="Shared Mod"\nsupported_version="1.*"\n',
  "common/national_focus/generic.txt": "focus_tree = {\n\tid = generic_focus\n\tcountry = { factor = 1 }\n\tdefault = yes\n"
    + ["R_GER_ONLY", "R_FREE", "R_TWO_A", "J_BNL", "R_MAYBE", "R_FLAG"].map((r) => `\tshared_focus = ${r}\n`).join("")
    + "\tfocus = {\n\t\tid = gen_one\n\t\tx = 0\n\t\ty = 0\n\t\tcost = 10\n\t}\n}\n",
  "common/national_focus/germany.txt": "focus_tree = {\n\tid = german_focus\n\tcountry = { factor = 0 modifier = { add = 10 tag = GER } }\n\tdefault = no\n"
    + "\tfocus = {\n\t\tid = ger_own_focus\n\t\tx = 0\n\t\ty = 0\n\t\tcost = 10\n\t}\n}\n",
  "common/national_focus/shared_ger.txt": sf("R_GER_ONLY", "\tallow_branch = { tag = GER }\n") + child("R_GER_ONLY_2", "R_GER_ONLY"),
  "common/national_focus/shared_free.txt": sf("R_FREE") + child("R_FREE_2", "R_FREE"),
  "common/national_focus/shared_two.txt": sf("R_TWO_A") + child("R_TWO_A_2", "R_TWO_A") + sf("R_TWO_B") + child("R_TWO_B_2", "R_TWO_B"),
  "common/national_focus/joint_bnl.txt": sf("J_BNL", "\tallow_branch = { OR = { tag = BEL tag = HOL tag = LUX } }\n", "joint_focus")
    + child("J_BNL_2", "J_BNL", "joint_focus") + sf("J_OTHER", "", "joint_focus"),
  "common/national_focus/shared_maybe.txt": sf("R_MAYBE", "\tallow_branch = { has_global_flag = some_game_rule }\n"),
  // (e) a CRLF source
  "common/national_focus/shared_flag.txt": crlf(sf("R_FLAG", "\tallow_branch = {\n\t\thas_country_flag = club_flag\n\t}\n") + child("R_FLAG_2", "R_FLAG")),
  "common/national_focus/shared_ext.txt": sf("R_EXT", "\tprerequisite = { focus = ger_own_focus }\n") + sf("R_PLACED")
    + sf("R_PLACED_2", "\trelative_position_id = R_FREE_2\n\tprerequisite = { focus = R_PLACED }\n"),
  "common/national_focus/shared_dots.txt": sf("A.B") + sf("AxB"),
  "history/countries/BHU - Bhutan.txt": "capital = 1\nset_country_flag = club_flag\n",
});

(async () => {
  let srv = null;
  try {
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const get = (u) => fetch(base + u).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const post = (u, b) => fetch(base + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) })
      .then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const enc = encodeURIComponent;
    const GEN = "common/national_focus/generic.txt", GERT = "common/national_focus/germany.txt";
    const shared = async (tag) => (await get(`/api/focus/shared?modPath=${enc(MOD)}&relPath=${enc(GEN)}&treeId=generic_focus${tag ? "&tag=" + tag : ""}`)).body || {};
    const ids = (r) => new Set((r.focuses || []).map((f) => f.id));
    const verdictOf = (r, id) => ((r.roots || []).find((x) => x.rootId === id) || {}).verdict;

    console.log("\n2. /api/focus/shared, for Bhutan, Germany and Belgium on the generic tree");
    const bhu = await shared("BHU");
    rec("the endpoint answers, judged for BHU", bhu.ok === true && bhu.judged === true && bhu.tag === "BHU", bhu);
    rec("every link is listed as a root, with its verdict",
      ["R_GER_ONLY:no", "R_FREE:yes", "R_TWO_A:yes", "J_BNL:no", "R_MAYBE:maybe", "R_FLAG:yes"].every((p) => verdictOf(bhu, p.split(":")[0]) === p.split(":")[1]),
      (bhu.roots || []).map((r) => `${r.rootId}:${r.verdict}`));
    const B = ids(bhu);
    rec("a branch the game hides from BHU is not drawn (R_GER_ONLY, its child, the Benelux joint branch)",
      !B.has("R_GER_ONLY") && !B.has("R_GER_ONLY_2") && !B.has("J_BNL") && !B.has("J_BNL_2"), [...B]);
    rec("the branches BHU sees are drawn whole: root and child", ["R_FREE", "R_FREE_2", "R_TWO_A", "R_TWO_A_2", "R_FLAG", "R_FLAG_2"].every((x) => B.has(x)), [...B]);
    rec("the second root of a two-root file is not drawn: only R_TWO_A is linked", !B.has("R_TWO_B") && !B.has("R_TWO_B_2"), [...B]);
    const mb = (bhu.focuses || []).find((f) => f.id === "R_MAYBE") || {};
    rec("a maybe branch is drawn, marked, with what it waits for", mb.maybe === true && /some_game_rule/.test(mb.why || ""), mb);
    rec("a yes branch is not marked", !((bhu.focuses || []).find((f) => f.id === "R_FREE") || {}).maybe);
    rec("the CRLF file's branch is read like any other (R_FLAG, set for BHU in its history)", verdictOf(bhu, "R_FLAG") === "yes" && B.has("R_FLAG_2"));
    const ger = await shared("GER");
    rec("for GER: its own-tag branch is drawn, and the flag it never has hides R_FLAG",
      ids(ger).has("R_GER_ONLY") && ids(ger).has("R_GER_ONLY_2") && verdictOf(ger, "R_FLAG") === "no" && !ids(ger).has("R_FLAG"), (ger.roots || []).map((r) => `${r.rootId}:${r.verdict}`));
    const bel = await shared("BEL");
    const jb = (bel.focuses || []).find((f) => f.id === "J_BNL") || {};
    rec("for BEL: the joint root is found and drawn, marked joint, with its child", jb.joint === true && ids(bel).has("J_BNL_2") && verdictOf(bel, "J_BNL") === "yes", jb);
    const none = await shared("");
    rec("asked for no country, nothing is judged and every linked branch is drawn", none.judged === false && ["R_GER_ONLY_2", "J_BNL_2", "R_MAYBE", "R_FLAG_2", "R_TWO_A_2"].every((x) => ids(none).has(x)), [...ids(none)]);
    rec("…but still only the branch: R_TWO_B is not linked", !ids(none).has("R_TWO_B"), [...ids(none)]);

    console.log("\n3. /api/focus/shared-available and /api/focus/shared-reach");
    const av = (await get(`/api/focus/shared-available?modPath=${enc(MOD)}&tag=BHU`)).body || {};
    const R = new Map((av.roots || []).map((r) => [r.rootId, r]));
    rec("one entry per ROOT: the two-root file offers two", R.has("R_TWO_A") && R.has("R_TWO_B") && R.get("R_TWO_A").file === "shared_two.txt" && R.get("R_TWO_B").file === "shared_two.txt", [...R.keys()]);
    rec("…a branch's members are not offered as roots", !R.has("R_TWO_A_2") && !R.has("J_BNL_2") && !R.has("R_PLACED_2"), [...R.keys()]);
    rec("…each with its branch's size", R.get("R_TWO_A").focusCount === 2 && R.get("R_TWO_A").count === 2 && R.get("R_MAYBE").focusCount === 1, R.get("R_TWO_A"));
    rec("…the joint roots marked joint", R.get("J_BNL") && R.get("J_BNL").joint === true && R.get("J_OTHER") && R.get("J_OTHER").joint === true && R.get("R_FREE").joint === false);
    rec("…the verdicts for BHU", R.get("R_GER_ONLY").verdict === "no" && R.get("R_FLAG").verdict === "yes" && R.get("R_MAYBE").verdict === "maybe", [...R.values()].map((r) => `${r.rootId}:${r.verdict}`));
    rec("…externalPrereq: R_EXT's first focus needs a focus of a country's tree", R.get("R_EXT").externalPrereq === true && R.get("R_FREE").externalPrereq === false, R.get("R_EXT"));
    rec("…placedRelativeTo: R_PLACED's branch sits next to R_FREE's", JSON.stringify(R.get("R_PLACED").placedRelativeTo) === '["R_FREE"]' && R.get("R_FREE").placedRelativeTo.length === 0, R.get("R_PLACED"));
    rec("…and the dotted ids are two roots", R.has("A.B") && R.has("AxB"));
    rec("groups is the same list, for the page as it is", JSON.stringify(av.groups) === JSON.stringify(av.roots));
    const reach = (await get(`/api/focus/shared-reach?modPath=${enc(MOD)}&relPath=${enc(GEN)}&treeId=generic_focus`)).body || {};
    const RR = new Map((reach.roots || []).map((r) => [r.rootId, r]));
    rec("shared-reach: the countries that start with the generic tree (not GER, which has its own)",
      JSON.stringify([...(reach.countries || [])].sort()) === JSON.stringify(["BEL", "BHU", "HOL", "LUX", "NEP"]), reach);
    rec("…the Benelux joint branch reaches BEL, HOL and LUX", RR.get("J_BNL") && JSON.stringify(RR.get("J_BNL").yes.sort()) === '["BEL","HOL","LUX"]' && RR.get("J_BNL").no.length === 2, RR.get("J_BNL"));
    rec("…the flag branch reaches BHU alone, and the German one none of them",
      RR.get("R_FLAG") && JSON.stringify(RR.get("R_FLAG").yes) === '["BHU"]' && RR.get("R_GER_ONLY") && RR.get("R_GER_ONLY").yes.length === 0 && RR.get("R_GER_ONLY").no.length === 5, [RR.get("R_FLAG"), RR.get("R_GER_ONLY")]);
    rec("…the maybe one is a maybe for all five, once in whys", RR.get("R_MAYBE") && RR.get("R_MAYBE").maybe.length === 5 && RR.get("R_MAYBE").whys.length === 1, RR.get("R_MAYBE"));

    console.log("\n4. linking warns, before it writes and when it writes");
    const link = (relPath, sharedId, extra) => post("/api/focus/shared-connection", Object.assign({ modPath: MOD, relPath, sharedId, enabled: true }, extra || {}));
    const fileOf = (rel) => fs.readFileSync(path.join(MOD, ...rel.split("/")), "utf8");
    const gerBefore = fileOf(GERT);
    let r = await link(GERT, "R_FLAG", { dryRun: true });
    rec("dryRun: the hidden branch is named, for GER (the one country its tree names)",
      r.status === 200 && r.body && r.body.dryRun === true && r.body.changed === true && /hides this shared tree for GER: the country flag club_flag is never set for GER/.test(r.body.warning), r.body);
    rec("…and nothing was written", fileOf(GERT) === gerBefore);
    r = await link(GERT, "R_EXT", { dryRun: true });
    rec("a first focus needing ger_own_focus is no problem in GER's tree, which has it", r.body && !/can never be taken/.test(r.body.warning || ""), r.body);
    r = await link(GEN, "R_EXT", { dryRun: true });
    rec("…but in the generic tree it can never be taken, and says so", r.body && /needs ger_own_focus first, which this tree does not have/.test(r.body.warning || ""), r.body);
    r = await link(GERT, "R_PLACED", { dryRun: true });
    rec("a branch placed next to a shared tree this tree does not link is named", r.body && /placed next to the shared tree R_FREE/.test(r.body.warning || ""), r.body);
    r = await link(GEN, "R_PLACED", { dryRun: true });
    rec("…and not where that shared tree is linked", r.body && !/placed next to/.test(r.body.warning || ""), r.body);
    r = await link(GEN, "J_OTHER", { dryRun: true });
    rec("a joint branch going into the default tree is named", r.body && /joint branch, and this is the default tree/.test(r.body.warning || ""), r.body);
    r = await link(GERT, "J_OTHER", { dryRun: true });
    rec("…and not into a country's tree", r.body && !/joint branch/.test(r.body.warning || ""), r.body);
    r = await link(GERT, "R_FREE", { dryRun: true });
    rec("a branch with nothing against it carries no warning", r.body && r.body.warning === "" && Array.isArray(r.body.warnings) && r.body.warnings.length === 0, r.body);
    r = await link(GERT, "R_FLAG");
    rec("linked for real: written, with the same warning", r.status === 200 && r.body && r.body.changed === true && /hides this shared tree for GER/.test(r.body.warning || "")
      && parseSharedFocusReferences(fileOf(GERT)).includes("R_FLAG"), r.body);

    console.log("\n5. a dotted id is escaped");
    {
      const T = "focus_tree = {\n\tid = t\n\tcountry = { factor = 0 }\n\tshared_focus = AxB\n\tfocus = { id = o x = 0 y = 0 }\n}\n";
      rec("unlinking A.B leaves AxB's line alone", setSharedFocusConnection(T, { sharedId: "A.B", enabled: false }) === T);
      const both = setSharedFocusConnection(T, { sharedId: "A.B", enabled: true });
      rec("linking A.B beside AxB adds it", JSON.stringify(parseSharedFocusReferences(both)) === '["AxB","A.B"]', parseSharedFocusReferences(both));
      const off = setSharedFocusConnection(both, { sharedId: "A.B", enabled: false });
      rec("…and unlinking it removes A.B, not AxB", JSON.stringify(parseSharedFocusReferences(off)) === '["AxB"]', parseSharedFocusReferences(off));
      // The page stages the same edit for its next save of the tree: the pattern it builds, from public/app.js's own code.
      const code = stripJsComments(fs.readFileSync(path.join(__dirname, "public", "app.js"), "utf8"));
      const at = code.indexOf('pendingTreeHeaderEdits.set("shared_focus:" + sharedId');
      const fnAt = code.lastIndexOf("async function cfSaveSharedConnection", at);
      const decl = at === -1 || fnAt === -1 ? null : /const idPattern = ([^\n;]+);/.exec(code.slice(fnAt, at));
      const matchExpr = at === -1 ? null : /match:\s*([^\n]+?),\s*\n/.exec(code.slice(at));
      rec("the page's staged edit builds its pattern from an escaped id", !!decl && !!matchExpr && /\bidPattern\b/.test(matchExpr[1]) && !/\+\s*sharedId\s*\+/.test(matchExpr[1]), { decl: decl && decl[1], match: matchExpr && matchExpr[1] });
      if (decl && matchExpr) {
        const pattern = new Function("idPattern", "sharedId", "return " + matchExpr[1])(new Function("sharedId", "return " + decl[1])("A.B"), "A.B");
        const re = new RegExp(pattern);
        rec("…which matches the A.B line and not AxB's", re.test("\n\tshared_focus = A.B\n") && !re.test("\n\tshared_focus = AxB\n") && !re.test("\n\tshared_focus = A.Bc\n"), pattern);
      }
    }
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    try { if (srv) { srv.closeAllConnections(); srv.close(); } } catch (_) {}
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
