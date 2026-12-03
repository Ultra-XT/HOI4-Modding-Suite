// ⛔ #a-country-named-by-another-countrys-name — EVERY COUNTRY IS LISTED BY A NAME THE GAME GIVES IT, AND FOUND BY EVERY ONE.
//
// The owner: "most people will search for their country name". The game names a country by its ruling party — <TAG>_<ideology
// group> when the localisation has that key, else <TAG> — and, while a cosmetic tag is set, by that tag's names first. The country
// list took the bare <TAG> name whatever layer gave it, so on Millennium Dawn it called MAL (Mali in Millennium Dawn's own files)
// "Malaysia", the base game's name for that tag, and MAY "Maya": a search for Malaysia found Mali. Pinned, on layered fixtures (the
// base game; a Millennium Dawn-shaped mod that replaces history/countries, starts in 2000 and adds a fifth ideology group; an add-on
// over it), through GET /api/countries/catalog, GET /api/focus/tree-list and the focus page's search (public/focus-tree-picker.js,
// with nova-combo.js's filter):
//   1. a bare name only a LOWER layer gives is not the label when the mod names the tag itself for every group the game loads: MAL
//      is Mali, MAY is Malaysia — and a lower layer's name the game never shows is no name of the country at all; but a mod that
//      names only SOME of them, which leaves the game showing the lower layer's names under the rest, gave the tag to nobody: one
//      renaming only GER_fascism ("Greater German Reich") still lists Germany as Germany (#a-renamed-ideology-keeps-the-name);
//   2. on the base game alone NO label moves: each is the name it always had (its bare name, else its first group's), worked out
//      here from the fixture's own localisation; the name the game shows at the start stands beside it (German Reich, Abkhazia);
//   3. the ruling party is the one its history sets BY THE START: in a dated block on or before it (the bookmark's date carries an
//      hour), past a quoted key ("SOV" = {…}), and not one set in a block after it; none set by then is no start name at all;
//   4. a cosmetic tag with names comes first; one with none (a flag-only tag) leaves the country's own; § codes never reach a name;
//   5. the search: every name finds its country, the start name ranks it first — of two countries listed by one name too — and a
//      whole name comes before a part of one; "Malaysia" ranks Malaysia first and never finds Mali;
//   6. a name key one layer's files give two texts (Rise of Nations' WLL_democratic), in two files or in one: the game shows one of
//      them, so both find the country — and a replace/ file's text, which is the one shown, takes the others away
//      (#a-name-defined-twice-is-found-by-both).
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-country-names-"));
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
const ideologies = (gs) => "ideologies = {\n" + gs.map((g) => `\t${g} = {\n\t\ttypes = { ${g}_x = { } }\n\t}\n`).join("") + "}\n";
const TAGS = ["GER", "ABK", "MAL", "MAY", "SPR", "UAE"];
const G4 = ["democratic", "communism", "fascism", "neutrality"];
const BASE_LOC = {
  GER: "Germany", GER_fascism: "German Reich", GER_democratic: "German Republic", GER_neutrality: "German Empire", GER_communism: "German Democratic Republic",
  ABK_democratic: "Abkhazia", ABK_neutrality: "Abkhaz Military Authority", ABK_fascism: "Orthodox State of Abkhazia", ABK_communism: "Abkhaz Independent Commune",
  MAL: "Malaysia", MAY: "Maya", SPR: "Spain", SPR_fascism: "Spanish State", UAE: "Arab Emirates",
};
write(GAME, {
  "hoi4.exe": "not really an exe",
  "common/country_tags/00_countries.txt": TAGS.map((t) => `${t} = "countries/${t}.txt"`).join("\n") + "\n",
  "common/ideologies/00_ideologies.txt": ideologies(G4),
  "common/bookmarks/the_gathering_storm.txt": "bookmarks = {\n\tbookmark = {\n\t\tname = GATHERING_STORM_NAME\n\t\tdate = 1936.1.1.12\n\t\t\"GER\" = { history = GER_GATHERING_STORM_DESC }\n\t\tdefault = yes\n\t}\n}\n",
  "common/national_focus/generic.txt": "focus_tree = {\n\tid = generic_focus\n\tcountry = { factor = 1 }\n\tdefault = yes\n\tfocus = {\n\t\tid = gen_a\n\t\tx = 0\n\t\ty = 0\n\t\tcost = 10\n\t}\n}\n",
  "history/countries/GER - Germany.txt": "capital = 64\nset_politics = {\n\truling_party = fascism\n\tlast_election = \"1933.3.5\"\n}\n",
  "history/countries/ABK - Abkhazia.txt": "capital = 1\nset_politics = {\n\truling_party = democratic\n}\n",
  "history/countries/MAL - Malaysia.txt": "capital = 1\nset_politics = {\n\truling_party = neutrality\n}\n",
  "history/countries/MAY - Maya.txt": "capital = 1\nset_politics = {\n\truling_party = neutrality\n}\n",
  "localisation/english/countries_l_english.yml": loc(BASE_LOC),
});
const mod = (folder, name, files, deps = []) => write(path.join(MODS, folder), {
  "descriptor.mod": `name="${name}"\nsupported_version="1.*"\n` + (deps.length ? `dependencies={\n${deps.map((d) => `\t"${d}"`).join("\n")}\n}\n` : ""),
  ...files,
});
const PLAIN = mod("plain", "Plain", {});
// a mod on the base game that renames ONE of Germany's names, and nothing else
const RENAMED = mod("renamed", "Renamed", { "localisation/english/renamed_l_english.yml": loc({ GER_fascism: "Greater German Reich" }) });
// Millennium Dawn's shape: history/countries replaced, five ideology groups, its own names for the base game's tags, and a 2000 start
// (the base game's 1936 bookmark replaced by an empty file of the same name, as Millennium Dawn's 37-byte the_gathering_storm.txt is)
const G5 = ["democratic", "communism", "fascism", "neutrality", "nationalist"];
const all5 = (tag, name, over = {}) => Object.fromEntries(G5.map((g) => [`${tag}_${g}`, over[g] || name]));
const DAWN = mod("dawn", "Dawn", {
  "common/ideologies/00_ideologies.txt": ideologies(G5),
  "common/bookmarks/the_gathering_storm.txt": "\n",
  "common/bookmarks/blitzkrieg.txt": "bookmarks = {\n\tbookmark = {\n\t\tname = \"DAWN\"\n\t\t\"JAP\" = {\n\t\t\thistory = \"JAP_DESC\"\n\t\t}\n\t\tdate = 2000.1.1.12\n\t\tdefault = yes\n\t}\n}\n",
  // the ruling party inside the start's dated block, behind a quoted key that once made the split read 175 lines as one string, and
  // another set in a block AFTER the start, which a game of this mod has not reached
  "history/countries/GER - Germany.txt": "capital = 64\n2000.1.1 = {\n\t\"SOV\" = { add_opinion_modifier = { target = GER modifier = x } }\n\tset_politics = {\n\t\truling_party = democratic\n\t\tlast_election = \"1998.9.27\"\n\t}\n}\n2017.1.1 = {\n\tset_politics = {\n\t\truling_party = nationalist\n\t}\n}\n",
  "history/countries/ABK - Abkhazia.txt": "capital = 1\nset_politics = {\n\truling_party = democratic\n}\n",
  "history/countries/MAL - Mali.txt": "capital = 1\n2000.1.1 = {\n\tset_politics = {\n\t\truling_party = neutrality\n\t}\n}\n",
  "history/countries/MAY - Malaysia.txt": "capital = 1\n2000.1.1 = {\n\tset_politics = {\n\t\truling_party = neutrality\n\t}\n}\n",
  // a cosmetic tag with names of its own, and a flag-only one (no localisation)
  "history/countries/SPR - Spain.txt": "capital = 1\n2000.1.1 = {\n\tset_cosmetic_tag = SPR_MON\n\tset_politics = {\n\t\truling_party = neutrality\n\t}\n}\n",
  "history/countries/UAE - Emirates.txt": "capital = 1\n2000.1.1 = {\n\tset_cosmetic_tag = UAE_AUTH\n\tset_politics = {\n\t\truling_party = democratic\n\t}\n}\n",
  // MAY's neutrality and democratic names again, in a file that sorts before the one below (the engine keeps the first it loads, Nova
  // the last) — and its democratic name a third time in replace/, which the game shows whatever the others say
  "localisation/english/AAA_dawn_extra_l_english.yml": loc({ MAY_neutrality: "Federation of Malaya", MAY_democratic: "Malayan Union" }),
  "localisation/english/replace/dawn_replace_l_english.yml": loc({ MAY_democratic: "Malaysian Federation" }),
  // GER's communist name twice in ONE file, as Rise of Nations' countries_l_english.yml gives RUS_communism two texts: Nova keeps the
  // last, the game shows the first
  "localisation/english/dawn_zz_twice_l_english.yml": `${BOM}l_english:\n GER_communism:0 "Socialist Republic of Germany"\n GER_communism:0 "German Socialist Republic"\n`,
  "localisation/english/dawn_countries_l_english.yml": loc({
    ...all5("MAL", "Mali", { democratic: "Republic of Mali" }),
    ...all5("MAY", "Malaysia"),
    GER_nationalist: "German National State",
    SPR_MON_neutrality: "Kingdom of Spain",
    UAE_democratic: "§YUnited Arab Emirates§!", UAE_neutrality: "Trucial States",
  }),
});
const ADDON = mod("addon", "Addon", {}, ["Dawn"]);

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
// the name each country always had in Nova's lists, worked out from the base game fixture's own localisation (never typed here):
// its bare name, else the first of its neutrality, democratic, fascism and communism names, else its tag
const oldLabel = (t) => BASE_LOC[t] || ["neutrality", "democratic", "fascism", "communism"].map((g) => BASE_LOC[`${t}_${g}`]).find(Boolean) || t;

(async () => {
  let srv = null;
  try {
    srv = await new Promise((resolve, reject) => { const s = S.createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const get = (u, q) => fetch(base + u + "?" + new URLSearchParams(q)).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const catalog = async (m) => new Map(((await get("/api/countries/catalog", { modPath: m })).body || []).map((c) => [c.tag, c]));

    console.log("\n1, 3, 4. the catalogue of the add-on over Dawn");
    const A = await catalog(ADDON);
    const a = (t) => A.get(t) || {};
    rec("MAL, which Dawn's own files name: Mali — not the base game's bare \"Malaysia\"", a("MAL").displayName === "Mali", a("MAL"));
    rec("…and \"Malaysia\" is no name of it: every group Dawn loads has a MAL name, so the game never shows the base game's", !(a("MAL").names || []).includes("Malaysia") && a("MAL").shownName !== "Malaysia", a("MAL"));
    rec("…and the name the game shows it by at the start is given though it is its list name too (Mali): the search ranks a country first by it",
      a("MAL").shownName === "Mali", a("MAL"));
    rec("…its other name the game can show is one of its names (Republic of Mali)", (a("MAL").names || []).includes("Republic of Mali"), a("MAL"));
    rec("MAY: Malaysia, not the base game's \"Maya\"", a("MAY").displayName === "Malaysia" && !(a("MAY").names || []).includes("Maya"), a("MAY"));
    rec("GER: its bare name and the start name are one layer's: Germany, shown at the start as German Republic — the ruling party of Dawn's 2000.1.1 block, past a quoted key",
      a("GER").displayName === "Germany" && a("GER").shownName === "German Republic", a("GER"));
    rec("…not the party of its 2017.1.1 block, after the start (2000.1.1.12) — which stays a name the game can show it by", a("GER").shownName !== "German National State" && (a("GER").names || []).includes("German National State"), a("GER"));
    // Dawn names SPR for none of its groups and UAE for two of its five: the game still shows the base game's names under the rest, so
    // each keeps its own name in the list, the name the game shows at the start beside it (#a-renamed-ideology-keeps-the-name)
    rec("SPR: a cosmetic tag with a name of its own, set at the start: shown as Kingdom of Spain, listed as Spain — the base game's names, which the game still shows under every other party",
      a("SPR").displayName === "Spain" && a("SPR").shownName === "Kingdom of Spain" && (a("SPR").names || []).includes("Kingdom of Spain") && (a("SPR").names || []).includes("Spanish State"), a("SPR"));
    rec("UAE: a flag-only cosmetic tag leaves its own names — shown at the start as United Arab Emirates (the § codes gone), and Trucial States another of its names",
      a("UAE").shownName === "United Arab Emirates" && (a("UAE").names || []).includes("United Arab Emirates") && (a("UAE").names || []).includes("Trucial States"), a("UAE"));
    rec("…and listed by its bare name, Arab Emirates, which the game still shows for a party Dawn gives no UAE name", a("UAE").displayName === "Arab Emirates", a("UAE"));
    rec("no § and no $ in any name the catalogue gives", [...A.values()].every((c) => ![c.displayName, c.shownName, ...(c.names || [])].some((n) => /[§$]/.test(String(n || "")))), [...A.values()]);

    console.log("\n2. the catalogue over the base game alone: no label moves");
    const P = await catalog(PLAIN);
    const p = (t) => P.get(t) || {};
    const moved = TAGS.filter((t) => p(t).displayName !== oldLabel(t)).map((t) => `${t}: ${oldLabel(t)} -> ${p(t).displayName}`);
    rec(`every one of the ${TAGS.length} countries keeps the name it always had`, P.size === TAGS.length && moved.length === 0, moved.length ? moved : [...P.keys()]);
    rec("GER: Germany, as before, with German Reich (its ruling party's name) beside it, and its other names", p("GER").displayName === "Germany" && p("GER").shownName === "German Reich"
      && ["German Republic", "German Empire", "German Democratic Republic"].every((x) => (p("GER").names || []).includes(x)), p("GER"));
    rec("ABK, no bare name: the name it always had (Abkhaz Military Authority, its first group's), the name the game shows at the start beside it (Abkhazia, its democratic history's)",
      p("ABK").displayName === "Abkhaz Military Authority" && p("ABK").shownName === "Abkhazia", p("ABK"));
    rec("a country with no history sets no party: no start name (UAE: Arab Emirates alone)", p("UAE").displayName === "Arab Emirates" && p("UAE").shownName === "", p("UAE"));

    console.log("\n1. a mod on the base game that renames only GER_fascism (#a-renamed-ideology-keeps-the-name)");
    const R = await catalog(RENAMED);
    const r = (t) => R.get(t) || {};
    rec("GER is still Germany in the list, shown at the start (fascist) by the mod's Greater German Reich", r("GER").displayName === "Germany" && r("GER").shownName === "Greater German Reich", r("GER"));
    rec("…its other names are the base game's the game still shows, and the base game's German Reich, which the mod's name hides, is none of them",
      ["German Republic", "German Empire", "German Democratic Republic", "Greater German Reich"].every((x) => (r("GER").names || []).includes(x)) && !(r("GER").names || []).includes("German Reich"), r("GER"));
    const rmoved = TAGS.filter((t) => r(t).displayName !== oldLabel(t)).map((t) => `${t}: ${oldLabel(t)} -> ${r(t).displayName}`);
    rec("…and no country's list name moves", R.size === TAGS.length && rmoved.length === 0, rmoved.length ? rmoved : [...R.keys()]);
    const rrows = FTP.rowsOf((await get("/api/focus/tree-list", { modPath: RENAMED })).body || {});
    const rcombo = (q) => rrows.filter((x) => [x.label, x.hint, x.search].some((s) => String(s || "").toLowerCase().includes(q.toLowerCase()))).map((x) => [x, FTP.rankRow(q, x)]).sort((x, y) => x[1] - y[1]).map(([x]) => x);
    rec("the focus page lists it as Germany, and \"germany\" and \"Greater German Reich\" both find it first",
      (rrows.find((x) => x.entry && x.entry.tag === "GER") || {}).label === "Germany (GER)" && ["germany", "Greater German Reich"].every((q) => { const h = rcombo(q); return h.length && h[0].entry && h[0].entry.tag === "GER"; }),
      rrows.filter((x) => x.entry && x.entry.tag === "GER").map((x) => [x.label, x.hint]));

    console.log("\n5. the focus page's search");
    const listOf = async (m) => (await get("/api/focus/tree-list", { modPath: m })).body || {};
    const list = await listOf(ADDON);
    const row = (t) => (list.countries || []).find((c) => c.tag === t) || {};
    rec("the list's rows carry the catalogue's names", row("MAL").name === "Mali" && row("GER").shownName === "German Republic" && Array.isArray(row("UAE").names) && row("UAE").names.includes("Trucial States"), [row("MAL"), row("GER"), row("UAE")]);
    // nova-combo.js's own filter: the label, the hint, or `s` (what app.js gives it: the row's search text) holds what is typed
    const comboOf = (rows) => (q) => rows.map((r, i) => [r, i]).filter(([r]) => [r.label, r.hint, r.search].some((x) => String(x || "").toLowerCase().includes(q.toLowerCase())))
      .map(([r, i]) => [r, i, FTP.rankRow(q, r)]).sort((x, y) => x[2] - y[2] || x[1] - y[1]).map(([r]) => r);
    const rows = FTP.rowsOf(list);
    const combo = comboOf(rows);
    const first = (q, c = combo) => { const h = c(q); return h.length && h[0].entry ? h[0].entry.tag : ""; };
    rec("\"Malaysia\": Malaysia (MAY) first, and Mali is not found at all", first("Malaysia") === "MAY" && !combo("Malaysia").some((r) => r.entry && r.entry.tag === "MAL"), combo("Malaysia").map((r) => r.label));
    rec("\"Mali\": Mali (MAL) first", first("Mali") === "MAL", combo("Mali").map((r) => r.label));
    rec("\"German Republic\", the name the game shows at the start: Germany first", first("German Republic") === "GER", combo("German Republic").map((r) => r.label));
    rec("\"Trucial States\", another name the game can show: finds the United Arab Emirates", first("Trucial States") === "UAE", combo("Trucial States").map((r) => r.label));
    for (const [what, L, c] of [["the add-on over Dawn", list, combo], ["the base game", await listOf(PLAIN), null]]) {
      const cc = c || comboOf(FTP.rowsOf(L));
      const notFound = [], notFirst = [];
      for (const e of L.countries || []) {
        for (const n of [e.name, e.shownName, ...(e.names || [])].filter(Boolean)) if (!cc(n).some((r) => r.entry && r.entry.tag === e.tag)) notFound.push(`${e.tag}: ${n}`);
        // the name it is listed by, and the one the game shows it by at the start, put it first (no other country in these fixtures has either)
        for (const n of [e.name, e.shownName].filter(Boolean)) if (first(n, cc) !== e.tag) notFirst.push(`${e.tag}: ${n} -> ${first(n, cc)}`);
      }
      rec(`${what}: every name of every country finds that country`, notFound.length === 0 && (L.countries || []).length === TAGS.length, notFound.length ? notFound : (L.countries || []).length);
      rec(`${what}: its list name and its start name rank it first`, notFirst.length === 0, notFirst);
    }
    console.log("\n6. a name key one layer gives two texts");
    rec("MAY keeps the name Nova reads (Malaysia), and the other text of MAY_neutrality is one of its names: Federation of Malaya",
      a("MAY").displayName === "Malaysia" && (a("MAY").names || []).includes("Federation of Malaya"), a("MAY"));
    rec("…and \"Federation of Malaya\" finds Malaysia (MAY) first", first("Federation of Malaya") === "MAY", combo("Federation of Malaya").map((r) => r.label));
    rec("a key ONE file gives twice: both texts are names of the country, the one Nova keeps (German Socialist Republic) and the one before it (Socialist Republic of Germany), which the game shows",
      ["German Socialist Republic", "Socialist Republic of Germany"].every((x) => (a("GER").names || []).includes(x)), a("GER"));
    rec('…and "Socialist Republic of Germany" finds Germany (GER) first', first("Socialist Republic of Germany") === "GER", combo("Socialist Republic of Germany").map((r) => r.label));
    rec("a replace/ file's text is the one shown: Malaysian Federation is a name, the Malayan Union it overrides is none",
      (a("MAY").names || []).includes("Malaysian Federation") && !(a("MAY").names || []).includes("Malayan Union") && !combo("Malayan Union").length, a("MAY"));
    rec("typed in the box and left: \"German Republic\" picks Germany, \"Trucial States\" the Emirates", (FTP.resolveTyped("German Republic", rows).row || {}).key === "country:GER" && (FTP.resolveTyped("Trucial States", rows).row || {}).key === "country:UAE",
      [FTP.resolveTyped("German Republic", rows), FTP.resolveTyped("Trucial States", rows)].map((x) => x.row ? x.row.key : x));
    const comboSrc = stripJsComments(fs.readFileSync(path.join(__dirname, "public", "nova-combo.js"), "utf8"));
    const appSrc = stripJsComments(fs.readFileSync(path.join(__dirname, "public", "app.js"), "utf8"));
    rec("(the page) nova-combo.js filters on an option's `s` too, and the focus page gives it the row's search text",
      /String\(o\.s \|\| ""\)\.toLowerCase\(\)\.includes\(q\)/.test(comboSrc) && /NovaCombo\.attach\(countryTreeSelectEl, \(\) => focusTreeListRows\.map\(\(r\) => \(\{ v: r\.label, t: r\.hint, s: r\.search/.test(appSrc), "");

    console.log("\n1, 3. (the rule itself)");
    const one = S.countryNamesShown({ tag: "MAL", layers: [{ MAL_neutrality: "Mali", MAL_democratic: "Republic of Mali", MAL_fascism: "Mali" }, { MAL: "Malaysia" }], groups: ["neutrality", "democratic", "fascism"], rulingParty: "neutrality" });
    rec("the mod names the tag for every group the game loads: the lower layer's bare name is never shown — label Mali, and Malaysia no name of it", one.label === "Mali" && !one.names.includes("Malaysia") && one.names.includes("Republic of Mali"), one);
    const lrows = FTP.rowsOf({ countries: [
      { key: "country:MAL", tag: "MAL", name: one.label, shownName: one.shown, names: one.names, kind: "none" },
      { key: "country:MAY", tag: "MAY", name: "Malaysia", shownName: "", names: [], kind: "none" },
    ] });
    rec("…and \"Malaysia\" finds Malaysia (MAY), never Mali", first("Malaysia", comboOf(lrows)) === "MAY" && !comboOf(lrows)("Malaysia").some((x) => x.entry && x.entry.tag === "MAL"), lrows.map((x) => [x.label, FTP.rankRow("Malaysia", x)]));
    // #a-renamed-ideology-keeps-the-name — a group the mod has no name for shows the lower layer's bare name, so the mod gave the tag to
    // nobody: the bare name stays the label, the start name beside it
    const part = S.countryNamesShown({ tag: "MAL", layers: [{ MAL_neutrality: "Mali", MAL_democratic: "Mali" }, { MAL: "Malaysia" }], groups: ["neutrality", "democratic", "fascism"], rulingParty: "neutrality" });
    rec("a group the mod has no name for (fascism) lets the lower layer's bare name be shown: label Malaysia, Mali the start name", part.label === "Malaysia" && part.shown === "Mali" && part.names.includes("Mali"), part);
    const BASE_GER = Object.fromEntries(Object.entries(BASE_LOC).filter(([k]) => /^GER(_|$)/.test(k)));
    const ren = S.countryNamesShown({ tag: "GER", layers: [{ GER_fascism: "Greater German Reich" }, BASE_GER], groups: G4, rulingParty: "fascism" });
    rec("a mod renaming only GER_fascism: label Germany, Greater German Reich the start name, the base game's other names still names, its German Reich none",
      ren.label === "Germany" && ren.shown === "Greater German Reich" && ["German Republic", "German Empire", "German Democratic Republic"].every((x) => ren.names.includes(x)) && !ren.names.includes("German Reich"), ren);
    const ren2 = S.countryNamesShown({ tag: "GER", layers: [{ GER_fascism: "Greater German Reich", GER_democratic: "Free Germany", GER_neutrality: "German Realm", GER_communism: "German Commune" }, BASE_GER], groups: G4, rulingParty: "fascism" });
    rec("…and one renaming every one of them: Greater German Reich, the base game's Germany shown under none", ren2.label === "Greater German Reich" && !ren2.names.includes("Germany"), ren2);
    // Millennium Dawn's Taliban (TAL) starts as "Islamic Emirate of Afghanistan", which is also one of Afghanistan's (AFG) other names,
    // and both are listed as "Afghanistan": ranked by the label alone the two tie, and AFG, earlier in the list, came first
    const q = "Islamic Emirate of Afghanistan";
    const trows = FTP.rowsOf({ countries: [
      { key: "country:AFG", tag: "AFG", name: "Afghanistan", shownName: "", names: [q, "Republic of Afghanistan"], kind: "none" },
      { key: "country:TAL", tag: "TAL", name: "Afghanistan", shownName: q, names: [], kind: "none" },
    ] });
    rec("the name a country is shown by at the start ranks it first: \"Islamic Emirate of Afghanistan\" is TAL's, before AFG, which only has it among its other names",
      FTP.rankRow(q, trows[1]) < FTP.rankRow(q, trows[0]) && first(q, comboOf(trows)) === "TAL", trows.map((r) => [r.label, FTP.rankRow(q, r)]));
    // two countries listed by one name (Rise of Nations lists GER and FRG both as "German Empire"): the one the game shows by it at the
    // start comes first — and a whole name before a part of one (Rise of Nations' "India", one of IND's names, which RAJ's only starts)
    const grows = FTP.rowsOf({ countries: [
      { key: "country:FRG", tag: "FRG", name: "German Empire", shownName: "Federal Republic of Germany", names: [], kind: "none" },
      { key: "country:GER", tag: "GER", name: "German Empire", shownName: "German Empire", names: ["German Reich"], kind: "none" },
      { key: "country:RAJ", tag: "RAJ", name: "Indian Empire", shownName: "Indian Empire", names: ["Republic of India"], kind: "none" },
      { key: "country:IND", tag: "IND", name: "Republic of India", shownName: "Republic of India", names: ["India"], kind: "none" },
    ] });
    const gcombo = comboOf(grows);
    rec("\"German Empire\": GER, which the game shows by it at the start, before FRG, listed by that name too",
      first("German Empire", gcombo) === "GER", gcombo("German Empire").map((r) => [r.label, FTP.rankRow("German Empire", r)]));
    rec("\"India\": India (IND), one of whose names it is, before the Indian Empire, whose name only starts with it",
      first("India", gcombo) === "IND", gcombo("India").map((r) => [r.label, FTP.rankRow("India", r)]));
    const two = S.countryNamesShown({ tag: "WLL", layers: [{ WLL_democratic: "Kingdom of Wallonia", WLL_neutrality: "Kingdom of Wallonia" }],
      alternates: [new Map([["WLL_democratic", ["Walloon Republic"]]])], groups: ["neutrality", "democratic"], rulingParty: "democratic" });
    rec("(the rule) a key's other text in its layer is a name: Walloon Republic, beside Kingdom of Wallonia", two.label === "Kingdom of Wallonia" && two.names.includes("Walloon Republic"), two);
    const sik = S.countryNamesShown({ tag: "SIK", layers: [all5("SIK", "Xinjiang Clique", { communism: "Xinjiang Soviet" }), { SIK: "Sinkiang" }], groups: G5, rulingParty: "" });
    rec("no ruling party by the start: no start name, and the mod's own name rather than the lower layer's bare one, which the game never shows", sik.shown === "" && sik.label === "Xinjiang Clique" && sik.names.includes("Xinjiang Soviet") && !sik.names.includes("Sinkiang"), sik);
    const sikPart = S.countryNamesShown({ tag: "SIK", layers: [{ SIK_communism: "Xinjiang Clique" }, { SIK: "Sinkiang" }], groups: G5, rulingParty: "" });
    rec("…and a mod naming it for one group of five: the bare name the game shows under the other four (Sinkiang), the mod's beside it", sikPart.shown === "" && sikPart.label === "Sinkiang" && sikPart.names.includes("Xinjiang Clique"), sikPart);
    const st = S.historyStartState("capital = 1\n\"USA\" = { set_politics = { ruling_party = fascism } }\n1999.12.31 = { set_politics = { ruling_party = communism } }\n2000.1.1.13 = { set_politics = { ruling_party = fascism } }\n", S.historyDateKey("2000.1.1.12"));
    rec("historyStartState: a party in another country's quoted block is not this one's; a block one hour after the start does not run",
      st.rulingParty === "communism", st);
    // a quoted country block AFTER the country's own set_politics, undated and inside the start's dated block: read as a key, it is the
    // other country's; read as a string, the braces after it were stray and its set_politics this country's
    const qk = S.historyStartState("set_politics = { ruling_party = democratic }\n\"USA\" = { set_politics = { ruling_party = fascism } }\n", S.historyDateKey("2000.1.1.12"));
    const qd = S.historyStartState("set_politics = { ruling_party = democratic }\n2000.1.1 = {\n\tset_politics = { ruling_party = neutrality }\n\t\"SOV\" = { set_politics = { ruling_party = communism } }\n}\n", S.historyDateKey("2000.1.1.12"));
    rec("historyStartState: a quoted block after the country's own set_politics is another country's (\"USA\" = { … } after democratic; \"SOV\" = { … } after neutrality, in the 2000.1.1 block)",
      qk.rulingParty === "democratic" && qd.rulingParty === "neutrality", [qk, qd]);
    // (the disk cache) the catalogue is saved beside a schema stamp, and a catalogue saved under v8 gave no start name equal to the
    // label and none of the texts one file gives a key twice, and one saved under v9 calls a country by a renamed party's name;
    // scoped to the country catalogue, as test-country-name-rename-visible.js is
    const sv = stripJsComments(fs.readFileSync(path.join(__dirname, "server.js"), "utf8"));
    const cacheAt = sv.search(/ICON_CACHE_DIR, .countrycatalog_/);
    const stamps = [...(cacheAt === -1 ? "" : sv.slice(0, cacheAt)).matchAll(/fingerprintParts\.unshift\("schema:v(\d+)-[\w-]+"\)/g)];
    const stampV = stamps.length ? Number(stamps[stamps.length - 1][1]) : 0;
    rec("(the disk cache) the country catalogue's schema stamp is past v9, so a catalogue saved under it is built again", stampV >= 10, stampV);
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    try { if (srv) { srv.closeAllConnections(); srv.close(); } } catch (_) {}
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
