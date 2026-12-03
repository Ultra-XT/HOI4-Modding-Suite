// ⛔ #a-reason-names-countries-by-name — A REASON NAMES A COUNTRY AS THE PAGE NAMES IT: "Jordan (JOR)", NEVER BY ITS TAG ALONE.
//
// The 🔗 Shared tree dialog said why a shared tree does not reach a country in the judge's words, and those named countries by
// tag: "does not reach Nepal: its condition names only other countries (JOR, IRQ, … and 5 more), not NEP". A modder reads names.
// What this pins, on a fixture whose countries have names (and one that has none):
//   1. judgeAllowBranch (pure) with opts.who: every country by `who` — the other countries, the country judged, the one a
//      condition leaves out — and a country flag or an array keeps its script name; with no `who`, tags, as before;
//   2. through the page's own requests: GET /api/focus/shared?tag= (the dialog's country view), GET /api/focus/shared-available?tag=
//      (its Link list), and POST /api/focus/shared-connection's dryRun warning (Link asks first) — each country by the catalogue's
//      name and its tag ("Jordan (JOR)"); a country with no name by its tag alone; no tag stands bare outside its parentheses;
//   3. GET /api/focus/shared-reach's reasons keep one entry per reason: the country's own tag as <TAG>, the others by name.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-reason-names-"));
const GAME = path.join(ROOT, "game");
const MODS = path.join(ROOT, "mods");
const WORKSHOP = path.join(ROOT, "workshop", "content", "394360");
for (const d of [GAME, MODS, WORKSHOP]) fs.mkdirSync(d, { recursive: true });
process.env.HOI4_ROOT = GAME;
process.env.HOI4_MODS_ROOT = MODS;
process.env.HOI4_WORKSHOP_ROOT = WORKSHOP;
const write = (dir, files) => {
  for (const [rel, body] of Object.entries(files)) {
    const p = path.join(dir, ...rel.split("/"));
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, body);
  }
  return dir;
};
const BOM = String.fromCharCode(0xfeff);
// XXX has no name anywhere: it is named by its tag
const NAMES = { NEP: "Nepal", JOR: "Jordan", IRQ: "Iraq", GER: "Germany" };
const TAGS = [...Object.keys(NAMES), "XXX"];
write(GAME, {
  "hoi4.exe": "not really an exe",
  "common/country_tags/00_countries.txt": TAGS.map((t) => `${t} = "countries/${t}.txt"`).join("\n") + "\n",
  "localisation/english/countries_l_english.yml": `${BOM}l_english:\n` + Object.entries(NAMES).map(([k, v]) => ` ${k}:0 "${v}"\n`).join(""),
});
const sf = (id, extra = "") => `shared_focus = {\n\tid = ${id}\n\tx = 0\n\ty = 0\n\tcost = 10\n${extra}}\n`;
const ROOTS = {
  R_ARAB: "\tallow_branch = { OR = { tag = JOR tag = IRQ tag = XXX } }\n",   // names only other countries
  R_NOT_NEP: "\tallow_branch = { NOT = { tag = NEP } }\n",                   // leaves the country out
  R_FLAG: "\tallow_branch = { has_country_flag = jor_club }\n",              // a flag only Jordan is given
  R_NOT_GER: "\tallow_branch = { NOT = { tag = GER } }\n",                   // leaves out only another country: a yes
};
const GEN = "common/national_focus/generic.txt";
const MOD = write(path.join(MODS, "reasons"), {
  "descriptor.mod": 'name="Reasons"\nsupported_version="1.*"\n',
  [GEN]: "focus_tree = {\n\tid = generic_focus\n\tcountry = { factor = 1 }\n\tdefault = yes\n"
    + ["R_ARAB", "R_NOT_NEP", "R_NOT_GER"].map((r) => `\tshared_focus = ${r}\n`).join("")
    + "\tfocus = {\n\t\tid = gen_one\n\t\tx = 0\n\t\ty = 0\n\t\tcost = 10\n\t}\n}\n",
  "common/national_focus/shared.txt": Object.entries(ROOTS).map(([id, ab]) => sf(id, ab)).join(""),
  "history/countries/JOR - Jordan.txt": "capital = 1\nset_country_flag = jor_club\n",
});

const S = require("./server.js");
const { createApp, judgeAllowBranch, buildAllowBranchIndex } = S;
let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label + (detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600)));
};
const named = (t) => (NAMES[t] ? `${NAMES[t]} (${t})` : t);
// a tag standing bare: not inside the parentheses after its country's name (XXX, with no name, is bare by right)
const bareTags = (s) => Object.keys(NAMES).filter((t) => new RegExp(`(^|[^(\\w])${t}(?![\\w)])`).test(String(s || "")));

console.log("1. judgeAllowBranch with a namer");
{
  const ctx = buildAllowBranchIndex({ files: [{ rel: "history/countries/JOR - Jordan.txt", text: "capital = 1\nset_country_flag = jor_club\n" }] });
  const J = (id, tag, who) => judgeAllowBranch(ROOTS[id], tag, ctx, who ? { who } : {});
  let j = J("R_ARAB", "NEP", named);
  rec("names only other countries — each by name and tag — not the country judged, by name and tag",
    j.verdict === "no" && j.why === "its condition names only other countries — Jordan (JOR), Iraq (IRQ), XXX — not Nepal (NEP)", j);
  j = J("R_NOT_NEP", "NEP", named);
  rec("leaves the country out: by name", j.verdict === "no" && j.why === "its condition leaves Nepal (NEP) out", j);
  j = J("R_FLAG", "NEP", named);
  rec("a flag keeps its script name; the country is named", j.verdict === "no" && j.why === "the country flag jor_club is never set for Nepal (NEP)", j);
  j = J("R_NOT_GER", "NEP", named);
  rec("leaves out only other countries: by name", j.verdict === "yes" && j.why === "its condition leaves out only other countries: Germany (GER)", j);
  j = J("R_ARAB", "JOR", named);
  rec("names the country itself: by name", j.verdict === "yes" && j.why === "its condition names Jordan (JOR)", j);
  j = J("R_ARAB", "NEP");
  rec("with no namer, tags (every other caller, as before)", j.why === "its condition names only other countries — JOR, IRQ, XXX — not NEP", j);
}

(async () => {
  let srv = null;
  try {
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const get = (u, q) => fetch(base + u + "?" + new URLSearchParams(q)).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const post = (u, b) => fetch(base + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) })
      .then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const whyOf = (roots, id) => String(((roots || []).find((r) => r.rootId === id) || {}).why || "");

    console.log("\n2. the dialog's own requests");
    // what openSharedFocusManager sends: modPath + relPath + treeId + tag (the country view), and modPath + tag (the Link list)
    const sh = (await get("/api/focus/shared", { modPath: MOD, relPath: GEN, treeId: "generic_focus", tag: "NEP" })).body || {};
    rec("/api/focus/shared?tag=NEP answers, judged", sh.ok === true && sh.judged === true, sh);
    const a1 = whyOf(sh.roots, "R_ARAB"), a2 = whyOf(sh.roots, "R_NOT_NEP");
    rec("…its reasons name every country by name and tag", a1.includes("Jordan (JOR), Iraq (IRQ), XXX") && a1.includes("not Nepal (NEP)") && a2.includes("leaves Nepal (NEP) out"), { a1, a2 });
    const av = (await get("/api/focus/shared-available", { modPath: MOD, tag: "NEP" })).body || {};
    rec("/api/focus/shared-available?tag=NEP: the same, for the roots the Link list offers", av.ok === true && whyOf(av.roots, "R_FLAG") === "the country flag jor_club is never set for Nepal (NEP)"
      && whyOf(av.roots, "R_ARAB").includes("Jordan (JOR)"), av.roots);
    const all = [...(sh.roots || []), ...(av.roots || [])].map((r) => r.why).filter(Boolean);
    rec("…and no tag stands bare in any reason", all.length >= 6 && all.every((w) => bareTags(w).length === 0), all.filter((w) => bareTags(w).length));
    // what cfSaveSharedConnection sends first: the write's own body (modPath, relPath, treeId, sharedId, enabled, tag) + dryRun
    const before = fs.readFileSync(path.join(MOD, ...GEN.split("/")), "utf8");
    const dr = await post("/api/focus/shared-connection", { modPath: MOD, relPath: GEN, treeId: "generic_focus", sharedId: "R_FLAG", enabled: true, tag: "NEP", dryRun: true });
    const warn = String((dr.body && dr.body.warning) || "");
    rec("Link's dry run: \"The game hides this shared tree for Nepal (NEP): the country flag jor_club is never set for Nepal (NEP).\"",
      dr.status === 200 && dr.body && dr.body.dryRun === true && /The game hides this shared tree for Nepal \(NEP\): the country flag jor_club is never set for Nepal \(NEP\)\./.test(warn), dr.body);
    rec("…and nothing was written", fs.readFileSync(path.join(MOD, ...GEN.split("/")), "utf8") === before);

    console.log("\n3. /api/focus/shared-reach: one reason, the country's own tag as <TAG>");
    const re = (await get("/api/focus/shared-reach", { modPath: MOD, relPath: GEN, treeId: "generic_focus" })).body || {};
    const arab = ((re.roots || []).find((r) => r.rootId === "R_ARAB") || {});
    const whys = (arab.whys || []).map((w) => String(w.why || ""));
    rec("R_ARAB's reasons: the other countries by name, the one judged as <TAG>", re.ok === true && whys.some((w) => w === "its condition names only other countries — Jordan (JOR), Iraq (IRQ), XXX — not <TAG>"), arab);
    rec("…one entry for every country it does not reach", whys.filter((w) => /names only other countries/.test(w)).length === 1, arab.whys);
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    try { if (srv) { srv.closeAllConnections(); srv.close(); } } catch (_) {}
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
