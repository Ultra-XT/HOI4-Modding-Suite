// ⛔ #a-namesake-on-the-map-comes-first — OF THE COUNTRIES ONE NAME LISTS, THE ONE ON THE MAP COMES FIRST, AND EACH SAYS WHICH IT IS.
//
// The base game lists DDR, GER and WGR all as "Germany" (their bare names). The focus page's search ranked the three alike and kept
// A to Z, so "germany" put East Germany first: Enter opened its view of the generic tree, the banner offered "✂ Give Germany its own
// tree", and an edit there offered to write DDR_focus.txt to a modder who meant Germany. Pinned on a base-game fixture, and on a mod
// over it that renames one of Germany's names (which once took GER's list name away: #a-renamed-ideology-keeps-the-name), through
// GET /api/focus/tree-list and the page's own search (public/focus-tree-picker.js's rows and rank, with nova-combo.js's filter):
//   1. each country says whether it holds a state when the game starts (holdsStates): an owner its states' history names;
//   2. of rows one search ranks alike, a country that holds a state comes first, then one with a tree of its own, then the rest:
//      "germany" finds GER first; "prussia" the Prussia with its own tree before the one on the generic tree (first A to Z);
//      "livonia" the Livonia on the map before the one with its own tree (first A to Z); and no rank moves past another;
//   3. a namesake's hint opens on the name it starts with; a country whose name no other has gets no such words;
//   4. the banner's ✂ button names the tag of a namesake ("✂ Give Germany (DDR) its own tree"), as the confirm's title does, and of
//      no other country; so do the banner's other lines ("You are seeing it as Germany (DDR) does") and the words for giving a
//      country back to the generic tree;
//   5. (the page) the box ranks with rankRow, and nova-combo.js orders what matches by it, then by the list.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-namesakes-"));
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
const loc = (pairs) => `${BOM}l_english:\n` + Object.entries(pairs).map(([k, v]) => ` ${k}:0 "${v}"\n`).join("");
const G4 = ["democratic", "communism", "fascism", "neutrality"];
const focus = (id) => `\tfocus = {\n\t\tid = ${id}\n\t\tx = 0\n\t\ty = 0\n\t\tcost = 10\n\t}\n`;
const ownTree = (tag) => `focus_tree = {\n\tid = ${tag.toLowerCase()}_focus\n\tcountry = { factor = 0 modifier = { add = 10 tag = ${tag} } }\n\tdefault = no\n${focus(tag.toLowerCase() + "_a")}}\n`;

// The countries: names (the bare one and those of the groups the game loads), the party their history sets, their own tree, their
// states. Everything the checks expect of the list is worked out from here.
const COUNTRIES = {
  // …its democratic name is West Germany's start name too: a name a country starts with ranks it before one that holds a state
  GER: { names: { "": "Germany", fascism: "German Reich", democratic: "Federal Republic of Germany" }, party: "fascism", own: true, states: [1] },
  DDR: { names: { "": "Germany", communism: "German Democratic Republic" }, party: "communism" },
  WGR: { names: { "": "Germany", democratic: "Federal Republic of Germany" }, party: "democratic" },
  PRE: { names: { "": "Prussia" } },                    // on the generic tree, no state: first A to Z
  PRU: { names: { "": "Prussia" }, own: true },         // a tree of its own, no state
  LVA: { names: { "": "Livonia" }, own: true },         // a tree of its own, no state: first A to Z
  LVN: { names: { "": "Livonia" }, states: [2] },       // a state, on the generic tree
  BHU: { names: { "": "Bhutan", neutrality: "Kingdom of Bhutan" }, party: "neutrality", states: [3] },   // a name no other has
};
const TAGS = Object.keys(COUNTRIES);
const files = {
  "hoi4.exe": "not really an exe",
  "common/country_tags/00_countries.txt": TAGS.map((t) => `${t} = "countries/${t}.txt"`).join("\n") + "\n",
  "common/ideologies/00_ideologies.txt": "ideologies = {\n" + G4.map((g) => `\t${g} = {\n\t\ttypes = { ${g}_x = { } }\n\t}\n`).join("") + "}\n",
  "common/bookmarks/the_gathering_storm.txt": "bookmarks = {\n\tbookmark = {\n\t\tname = GATHERING_STORM_NAME\n\t\tdate = 1936.1.1.12\n\t\tdefault = yes\n\t}\n}\n",
  "common/national_focus/generic.txt": `focus_tree = {\n\tid = generic_focus\n\tcountry = { factor = 1 }\n\tdefault = yes\n${focus("gen_a")}}\n`,
  "localisation/english/countries_l_english.yml": loc(Object.fromEntries(TAGS.flatMap((t) => Object.entries(COUNTRIES[t].names).map(([g, n]) => [g ? `${t}_${g}` : t, n])))),
};
for (const t of TAGS) {
  const c = COUNTRIES[t];
  if (c.own) files[`common/national_focus/${t.toLowerCase()}.txt`] = ownTree(t);
  if (c.party) files[`history/countries/${t} - ${c.names[""]}.txt`] = `capital = 1\nset_politics = {\n\truling_party = ${c.party}\n}\n`;
  for (const id of c.states || []) {
    files[`history/states/${id}-State${id}.txt`] = `state = {\n\tid = ${id}\n\tname = "STATE_${id}"\n\thistory = {\n\t\towner = ${t}\n\t\tadd_core_of = ${t}\n\t}\n\tprovinces = { ${id} }\n\tmanpower = 1000\n\tstate_category = town\n}\n`;
  }
}
write(GAME, files);
const mod = (folder, name, modFiles) => write(path.join(MODS, folder), { "descriptor.mod": `name="${name}"\nsupported_version="1.*"\n`, ...modFiles });
const PLAIN = mod("plain", "Plain", {});
// a mod on the base game that renames ONE of Germany's names, and nothing else
const RENAMED = mod("renamed", "Renamed", { "localisation/english/renamed_l_english.yml": loc({ GER_fascism: "Greater German Reich" }) });

const S = require("./server.js");
const FTP = require("./public/focus-tree-picker.js");
const { stripJsComments } = require("./testlib-strip-comments.js");
let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label + (detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600)));
};
// nova-combo.js's own filter and order (part 5 holds the page to it): the label, the hint or the row's search text holds what is
// typed; ranked by rankRow, then by the list's order
const comboOf = (rows) => (q) => rows.map((r, i) => [r, i]).filter(([r]) => [r.label, r.hint, r.search].some((x) => String(x || "").toLowerCase().includes(q.toLowerCase())))
  .map(([r, i]) => [r, i, FTP.rankRow(q, r)]).sort((x, y) => x[2] - y[2] || x[1] - y[1]).map(([r]) => r);
const tagsOf = (rs) => rs.filter((r) => r.entry && r.entry.tag).map((r) => r.entry.tag);
// the countries the fixture lists under each name
const byName = new Map();
for (const t of TAGS) { const n = COUNTRIES[t].names[""]; if (!byName.has(n)) byName.set(n, []); byName.get(n).push(t); }
const namesakes = new Set([...byName.values()].filter((ts) => ts.length > 1).flat());
const holders = new Set(TAGS.filter((t) => (COUNTRIES[t].states || []).length));

(async () => {
  let srv = null;
  try {
    srv = await new Promise((resolve, reject) => { const s = S.createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const get = (u, q) => fetch(base + u + "?" + new URLSearchParams(q)).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const listOf = async (m) => (await get("/api/focus/tree-list", { modPath: m })).body || {};

    console.log("\n1. who holds a state when the game starts");
    const list = await listOf(PLAIN);
    const countries = list.countries || [];
    const c = (t) => countries.find((x) => x.tag === t) || {};
    rec("(the harness) the list has every country of the fixture", countries.length === TAGS.length && TAGS.every((t) => c(t).tag === t), countries.map((x) => x.tag));
    rec("(the harness) the three Germanys have their own names, and start with their own: GER its tree, DDR and WGR the generic tree",
      ["GER", "DDR", "WGR"].every((t) => c(t).name === "Germany") && c("GER").kind === "own" && c("DDR").kind === "generic" && c("WGR").kind === "generic"
        && c("DDR").shownName === COUNTRIES.DDR.names.communism && c("GER").shownName === COUNTRIES.GER.names.fascism, ["GER", "DDR", "WGR"].map((t) => [t, c(t).name, c(t).kind, c(t).shownName]));
    const wrongHold = TAGS.filter((t) => c(t).holdsStates !== holders.has(t));
    rec(`every country says whether it holds a state: ${[...holders].join(", ")} do, the rest do not`, wrongHold.length === 0 && countries.every((x) => typeof x.holdsStates === "boolean"),
      wrongHold.map((t) => [t, c(t).holdsStates]));

    console.log("\n2. of countries one search ranks alike, the one on the map first");
    const rows = FTP.rowsOf(list);
    const combo = comboOf(rows);
    rec("(the harness) A to Z puts East Germany first of the three, the generic-tree Prussia and the own-tree Livonia first of theirs",
      tagsOf(rows).filter((t) => byName.get("Germany").includes(t))[0] === "DDR" && tagsOf(rows).filter((t) => byName.get("Prussia").includes(t))[0] === "PRE"
        && tagsOf(rows).filter((t) => byName.get("Livonia").includes(t))[0] === "LVA", tagsOf(rows));
    rec("\"germany\": Germany (GER) first, the country that holds a state — then East and West Germany, A to Z",
      tagsOf(combo("germany")).join() === "GER,DDR,WGR", combo("germany").map((r) => [r.label, FTP.rankRow("germany", r)]));
    rec("\"prussia\": of two with no state, the one with a tree of its own (PRU) first", tagsOf(combo("prussia"))[0] === "PRU", combo("prussia").map((r) => [r.label, FTP.rankRow("prussia", r)]));
    rec("\"livonia\": the one that holds a state (LVN) before the one with a tree of its own", tagsOf(combo("livonia"))[0] === "LVN", combo("livonia").map((r) => [r.label, FTP.rankRow("livonia", r)]));
    const frg = tagsOf(combo(COUNTRIES.WGR.names.democratic));
    rec("no rank moves past another: the name a country starts with puts it before one that holds a state and has that name too (\"Federal Republic of Germany\": WGR, then GER), and a tag its country (\"wgr\")",
      frg.join() === "WGR,GER" && tagsOf(combo("wgr"))[0] === "WGR", [frg, tagsOf(combo("wgr"))]);
    rec("Enter picks the first row: \"germany\" + Enter opens Germany (GER)", (combo("germany")[0] || {}).key === "country:GER", (combo("germany")[0] || {}).key);
    const rlist = await listOf(RENAMED);
    const rcombo = comboOf(FTP.rowsOf(rlist));
    rec("a mod renaming only GER_fascism: Germany is still \"Germany (GER)\", and \"germany\" finds it first",
      (FTP.rowsOf(rlist).find((r) => r.entry && r.entry.tag === "GER") || {}).label === "Germany (GER)" && tagsOf(rcombo("germany"))[0] === "GER",
      rcombo("germany").map((r) => [r.label, FTP.rankRow("germany", r)]));

    console.log("\n3. which is which, in the hint");
    const row = (t) => rows.find((r) => r.entry && r.entry.tag === t) || {};
    const startOf = (t) => { const k = COUNTRIES[t].party; return k ? COUNTRIES[t].names[k] || "" : ""; };
    const opensOnStart = TAGS.filter((t) => namesakes.has(t) && startOf(t)).filter((t) => !row(t).hint.startsWith(`${startOf(t)} · `));
    rec("a namesake's hint opens on the name it starts with (Germany (DDR): \"German Democratic Republic · generic tree · …\")",
      opensOnStart.length === 0 && TAGS.some((t) => namesakes.has(t) && startOf(t)), opensOnStart.map((t) => [t, row(t).hint]));
    const startless = TAGS.filter((t) => namesakes.has(t) && !startOf(t)).filter((t) => !/^(generic tree|own tree) · /.test(row(t).hint));
    rec("…one with no start name keeps the hint it had", startless.length === 0, startless.map((t) => [t, row(t).hint]));
    rec("a name no other country has: no start name in its hint (Bhutan, though it starts as the Kingdom of Bhutan)",
      !row("BHU").hint.includes(COUNTRIES.BHU.names.neutrality) && /^generic tree · /.test(row("BHU").hint), row("BHU").hint);

    console.log("\n4. the ✂ button names the tag of a namesake");
    const banner = (t) => FTP.countryViewBanner(c(t), list, null);
    rec("East Germany's view: \"✂ Give Germany (DDR) its own tree\"", banner("DDR").button === "✂ Give Germany (DDR) its own tree", banner("DDR").button);
    rec("Bhutan's view: \"✂ Give Bhutan its own tree\", as it always was", banner("BHU").button === "✂ Give Bhutan its own tree", banner("BHU").button);
    // the banner's other lines name it the same way: "You are seeing it as Germany does" pointed at Germany (GER)
    const groupOf = (t) => FTP.countryViewBanner(Object.assign({}, c(t), { kind: "group", sameTreeAs: ["GER"] }), list, null);
    rec("…and its other lines too: \"You are seeing it as Germany (DDR) does\", \"Editing it here gives Germany (DDR) a tree of its own\"",
      banner("DDR").seen.startsWith("You are seeing it as Germany (DDR) does: ") && groupOf("DDR").seen.startsWith("You are seeing it as Germany (DDR) does: ")
        && groupOf("DDR").after === "Editing it here gives Germany (DDR) a tree of its own; the others keep this one.", [banner("DDR").seen, groupOf("DDR").seen, groupOf("DDR").after]);
    rec("…while Bhutan's say \"Bhutan\", as they always did",
      banner("BHU").seen.startsWith("You are seeing it as Bhutan does: ") && groupOf("BHU").after === "Editing it here gives Bhutan a tree of its own; the others keep this one.", [banner("BHU").seen, groupOf("BHU").after]);
    // a tree Nova made for the country (novaCopy, as the page carries it): only such a tree is offered back (#going-back-replaces-a-hand-written-rule)
    const back = (t) => FTP.pendingUnassignWords({ tag: t, name: c(t).name, relPath: `common/national_focus/${t}_focus.txt`, afterEntry: list.generic[0], novaCopy: true }, list, null).done;
    rec("going back to the generic tree says which button gives it back: \"✂ Give Prussia (PRU) its own tree\", and \"✂ Give Bhutan its own tree\"",
      back("PRU").endsWith("✂ Give Prussia (PRU) its own tree offers it back.") && back("BHU").endsWith("✂ Give Bhutan its own tree offers it back."), [back("PRU"), back("BHU")]);

    console.log("\n5. the page");
    const appSrc = stripJsComments(fs.readFileSync(path.join(__dirname, "public", "app.js"), "utf8"));
    const comboSrc = stripJsComments(fs.readFileSync(path.join(__dirname, "public", "nova-combo.js"), "utf8"));
    rec("the box ranks its rows with rankRow", /NovaCombo\.attach\(countryTreeSelectEl,[\s\S]{0,900}?rank: \(q, o\) => \(FTP && o && o\.row \? FTP\.rankRow\(q, o\.row\) : 0\)/.test(appSrc), "");
    rec("…and nova-combo.js orders what matches by the rank, then by the list", /\.sort\(\(a, b\) => a\[2\] - b\[2\] \|\| a\[1\] - b\[1\]\)/.test(comboSrc), "");
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    try { if (srv) { srv.closeAllConnections(); srv.close(); } } catch (_) {}
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
