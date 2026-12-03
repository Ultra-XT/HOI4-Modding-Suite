// ⛔ #generic-tree-list #country-view — THE FOCUS PAGE'S COUNTRY LIST, AND WHAT IT SAYS ABOUT A COUNTRY'S TREE, IN THE OWNER'S WORDS.
//
// The owner: "most people will search for their country name, to edit the country tree". public/focus-tree-picker.js decides
// everything the picker, the country-view banner, the shared-tree toolbar note and the "give it its own tree" confirm SAY; app.js
// only renders it. Here it is fed the server's REAL answers (GET /api/focus/tree-list, /api/focus/shared?tag=,
// /api/focus/country-own-tree/preview) for an add-on over a Millennium Dawn-shaped mod (testlib-a-country-view-fixture.js), and
// held to the contract (DESIGN-v2 C1, C2):
//   rows     — the 🌐 generic tree(s), then the trees no country starts with, then every country of the list exactly once, A-Z;
//              labels unique (what the box holds IS the choice); each hint says what tree the country gets and whose file it is
//   typing   — the exact label, else the one row it matches, else the one country whose tag it is; several or none pick nothing
//   by file  — a file opened another way is the country whose own tree it is, the 🌐 entry, a tree no country starts with, or a
//              tree several countries start with (drawn for nobody) — never a country view, which is only ever picked
//   view     — a country on the generic tree or a group tree is a country view; shared trees are asked for WITH its tag; the
//              🌐 entry (and a tree several countries start with) draws none
//   words    — "Bhutan (BHU)"; "uses the generic tree" / "has the same tree as N other countries", NEVER "shared" for a tree
//              several countries start with; "N of its M shared trees reach …"; the toolbar counts what is hidden
//   confirm  — one sentence naming the file and the mod; the shared trees that reach the country as choices, UNticked (the
//              owner: "nothing"), the ones a focus of the copy needs kept with their note, never as a choice — by name when the
//              page knows it, as a choice reads; the notes.
//   held     — a tree the page cannot save says why in the server's own words ("Steam Workshop download", never "steam …").
"use strict";
const { makeCountryViewFixture } = require("./testlib-a-country-view-fixture.js");
const FX = makeCountryViewFixture({ dependencyIn: "workshop" });
const { createApp } = require("./server.js");
const FTP = require("./public/focus-tree-picker.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700)));
  if (!ok) fails.push(label);
};

(async () => {
  let srv = null;
  try {
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const get = (u, q) => fetch(base + u + "?" + new URLSearchParams(q)).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const list = (await get("/api/focus/tree-list", { modPath: FX.ADDON })).body;
    rec("the list answers for the add-on", list && list.ok, list);
    const rows = FTP.rowsOf(list);

    console.log("\nC1. the rows");
    const order = rows.map((r) => r.group);
    const firstCountry = order.indexOf("country");
    rec("the 🌐 generic tree comes first", order[0] === "generic" && list.generic.length === 1, order.slice(0, 4));
    rec("…then the trees no country starts with (MD's dummy default among them)", order.slice(1, firstCountry).every((g) => g === "others")
      && rows.some((r) => r.group === "others" && r.entry.treeId === "dummy_generic_focus"), order.slice(0, firstCountry + 1));
    rec("…then the countries, and nothing after them", order.slice(firstCountry).every((g) => g === "country"), order);
    const countryRows = rows.filter((r) => r.group === "country");
    rec("every country of the list is a row, once", countryRows.length === list.countries.length
      && new Set(countryRows.map((r) => r.key)).size === list.countries.length, { rows: countryRows.length, list: list.countries.length });
    rec("…A-Z by name, as the server sorts them", countryRows.map((r) => r.entry.name).join("|") === list.countries.map((c) => c.name).join("|"), countryRows.map((r) => r.entry.name));
    rec("no dynamic tag is offered", !rows.some((r) => r.entry.tag === "D01"), rows.map((r) => r.entry.tag));
    rec("labels are unique (the box's text IS the choice)", new Set(rows.map((r) => r.label)).size === rows.length, rows.map((r) => r.label));
    const row = (tag) => rows.find((r) => r.key === `country:${tag}`);
    rec("a country reads \"Bhutan (BHU)\"", row("BHU") && row("BHU").label === "Bhutan (BHU)", row("BHU") && row("BHU").label);
    rec("…its hint: the generic tree and where it comes from", row("BHU") && /^generic tree · generic_focus · Modern Day$/.test(row("BHU").hint), row("BHU") && row("BHU").hint);
    rec("a group tree's country: \"same tree as 1 other country\"", row("QAT") && /^same tree as 1 other country · gulf_focus/.test(row("QAT").hint), row("QAT") && row("QAT").hint);
    rec("a country's own tree in a layer below: its file, and read-only", row("GER") && /^own tree · german_focus · germany\.txt · Modern Day · read-only$/.test(row("GER").hint), row("GER") && row("GER").hint);
    const gen = rows.find((r) => r.group === "generic");
    rec("the 🌐 row names the tree, its file and how many countries use it", gen && gen.label === "🌐 Generic tree — generic_focus (00_generic.txt)"
      && new RegExp(`^used by ${list.generic[0].usedBy} countries · Modern Day · read-only$`).test(gen.hint), gen);
    rec("no row calls a tree several countries start with \"shared\"", rows.every((r) => !/shared/i.test(r.label + " " + r.hint)), rows.filter((r) => /shared/i.test(r.label + r.hint)).map((r) => r.label + " | " + r.hint));

    console.log("\nC1. what typing picks");
    const pick = (t) => FTP.resolveTyped(t, rows);
    rec("the exact label", pick("Bhutan (BHU)").row && pick("Bhutan (BHU)").row.key === "country:BHU", pick("Bhutan (BHU)"));
    rec("one row that matches", pick("bhut").row && pick("bhut").row.key === "country:BHU", pick("bhut"));
    rec("a tag", pick("ger").row && pick("ger").row.key === "country:GER", pick("ger"));
    rec("several matches pick nothing", pick("generic").none === true && pick("generic").count > 1, pick("generic"));
    rec("no match picks nothing", pick("zzzz").none === true && pick("zzzz").count === 0, pick("zzzz"));
    rec("an empty box picks nothing", pick("   ").empty === true, pick("   "));
    const ranked = rows.filter((r) => /qat/i.test(r.label + r.hint)).sort((a, b) => FTP.rankRow("qat", a) - FTP.rankRow("qat", b));
    rec("typing a tag puts that country first", ranked[0] && ranked[0].key === "country:QAT", ranked.map((r) => r.key));

    console.log("\nC2. which entries are a country view, and what each draws");
    rec("a country on the generic tree is a country view", FTP.isCountryView(row("BHU").entry), row("BHU").entry);
    rec("a country on a group tree is a country view", FTP.isCountryView(row("QAT").entry), row("QAT").entry);
    rec("a country's own tree is not", !FTP.isCountryView(row("GER").entry), row("GER").entry);
    rec("the 🌐 entry is not", !FTP.isCountryView(gen.entry), gen.entry);
    const v = (e) => FTP.sharedViewOf(e);
    rec("a country view asks for its shared trees WITH its tag", v(row("BHU").entry).tag === "BHU" && v(row("BHU").entry).draw === true, v(row("BHU").entry));
    rec("…and so does a country's own tree", v(row("GER").entry).tag === "GER", v(row("GER").entry));
    rec("the 🌐 entry draws no shared tree", v(gen.entry).draw === false && v(gen.entry).scope === "generic", v(gen.entry));

    console.log("\nC2. a file opened some other way");
    const byFile = (file, treeId) => FTP.entryForFile(list, file, treeId);
    rec("a country's own tree file is that country", (byFile(FX.files.germany, "german_focus") || {}).key === "country:GER", byFile(FX.files.germany));
    rec("the generic file is the 🌐 entry, not one of its countries", (byFile(FX.files.generic, "generic_focus") || {}).key === gen.key, byFile(FX.files.generic));
    const gulf = byFile(FX.files.gulf, "gulf_focus") || {};
    rec("a group tree's file is the tree, naming its countries", /^tree:gulf_focus\|/.test(gulf.key || "") && (gulf.startedBy || []).sort().join() === "QAT,UAE", gulf);
    rec("…which draws no shared tree (it is nobody's view)", v(gulf).draw === false, v(gulf));
    rec("…and none of these is a country view", ![FX.files.germany, FX.files.generic, FX.files.gulf].some((p) => FTP.isCountryView(byFile(p))), null);
    rec("a file the list does not know is nothing", byFile(FX.files.shared) === null, byFile(FX.files.shared));

    console.log("\nC2. the banner and the toolbar, from /api/focus/shared?tag=");
    const sharedFor = async (e) => (await get("/api/focus/shared", { modPath: FX.ADDON, relPath: e.relPath, treeId: e.treeId, tag: e.tag })).body;
    const bhuShared = await sharedFor(row("BHU").entry);
    const bhuCounts = FTP.judgedCounts(bhuShared.roots);
    rec("Bhutan: none of the 3 shared trees reaches it, one may", bhuCounts.total === 3 && bhuCounts.yes === 0 && bhuCounts.maybe === 1 && bhuCounts.no === 2, bhuCounts);
    const b = FTP.countryViewBanner(row("BHU").entry, list, bhuCounts);
    rec("the banner: \"Bhutan (BHU) uses the generic tree\"", b.lead === "Bhutan (BHU) uses the generic tree", b.lead);
    rec("…naming the tree, its file and how many countries use it", b.detail === `(generic_focus in 00_generic.txt, used by ${list.generic[0].usedBy} countries).`, b.detail);
    rec("…what reaches Bhutan", /^You are seeing it as Bhutan does: 0 of its 3 shared trees reach Bhutan, and 1 more may: that depends on the game\.$/.test(b.seen), b.seen);
    rec("…the button", b.button === "✂ Give Bhutan its own tree", b.button);
    rec("…and how to change the generic tree for everyone", /pick 🌐 Generic tree in the list/.test(b.after), b.after);
    rec("before the shared trees are judged it says it is reading", /reading which of its 3 shared trees reach Bhutan/.test(FTP.countryViewBanner(row("BHU").entry, list, null).seen), FTP.countryViewBanner(row("BHU").entry, list, null).seen);
    const note = FTP.sharedToolbarWords(v(row("BHU").entry), bhuCounts, 3);
    rec("the toolbar counts what is hidden, and what is faded", note === "2 shared trees hidden: their conditions leave Bhutan out · 1 shown faded: whether Bhutan gets it depends on the game", note);
    rec("the faded one is drawn and marked, the hidden ones are not drawn",
      bhuShared.focuses.length > 0 && bhuShared.focuses.every((x) => x.maybe === true && x.rootId === "SH_flag"), bhuShared.focuses.map((x) => [x.id, x.rootId, x.maybe]));
    const belShared = await sharedFor(row("BEL").entry);
    rec("Belgium: its own branch is drawn, whole", ["SH_bel", "SH_bel_child"].every((id) => belShared.focuses.some((x) => x.id === id && !x.maybe)), belShared.focuses.map((x) => x.id));
    const qb = FTP.countryViewBanner(row("QAT").entry, list, FTP.judgedCounts((await sharedFor(row("QAT").entry)).roots));
    rec("a group tree: \"Qatar (QAT) has the same tree as 1 other country\", naming it", qb.lead === "Qatar (QAT) has the same tree as 1 other country"
      && /United Arab Emirates \(UAE\); gulf_focus in gulf\.txt/.test(qb.detail), qb);
    rec("…its one shared tree reaches Qatar", /its one shared tree reaches Qatar\.$/.test(qb.seen), qb.seen);
    rec("no banner calls the tree several countries start with \"shared\"", ![b.lead, b.detail, qb.lead, qb.detail].some((s) => /shared/i.test(s)), [b, qb]);
    rec("the 🌐 entry's toolbar: how many are linked, and that each reaches only whom its conditions allow",
      /^3 shared trees linked to the generic tree, not drawn here: each reaches only the countries its own conditions allow\./.test(FTP.sharedToolbarWords(v(gen.entry), null, 3)), FTP.sharedToolbarWords(v(gen.entry), null, 3));

    console.log("\nC2. the confirm, from /api/focus/country-own-tree/preview");
    const pv = async (tag) => (await get("/api/focus/country-own-tree/preview", { modPath: FX.ADDON, tag })).body;
    const bhu = FTP.giveOwnTreeWords(await pv("BHU"), "My Addon", () => "");
    rec("the title and the ONE primary button", bhu.title === "Give Bhutan (BHU) its own tree?" && bhu.primary === "Give Bhutan its own tree", [bhu.title, bhu.primary]);
    rec("one sentence: the file, the mod, and that every other country keeps the generic tree",
      bhu.sentence === "Nova adds BHU_focus.txt (in common/national_focus) to My Addon: a copy of generic_focus that only Bhutan uses, so every other country keeps the generic tree as it is.", bhu.sentence);
    rec("the shared tree that may reach Bhutan is a choice, UNticked", bhu.choices.length === 1 && bhu.choices[0].rootId === "SH_flag" && bhu.choices[0].checked === false, bhu.choices);
    rec("…saying why it only may", /^may reach Bhutan: /.test(bhu.choices[0].reach), bhu.choices[0].reach);
    rec("the ones that do not reach Bhutan are not offered", !bhu.choices.some((c) => c.rootId === "SH_bel" || c.rootId === "SH_hol"), bhu.choices);
    rec("…the notes come with it", bhu.notes.some((n) => /does not follow later changes to the generic tree, including Modern Day updates/.test(n)), bhu.notes);
    rec("…and what comes after", bhu.after === "Then make your change again in Bhutan's own tree." && bhu.done("C:/x/common/national_focus/BHU_focus.txt") === "Bhutan now has its own tree in BHU_focus.txt. Make your change again here.", [bhu.after, bhu.done("x/BHU_focus.txt")]);
    const named = FTP.giveOwnTreeWords(await pv("BEL"), "My Addon", (id) => ({ SH_bel: "Benelux Union" })[id] || id);
    const belChoice = named.choices.find((c) => c.rootId === "SH_bel") || {};
    rec("a choice reads by its name when the page knows it", belChoice.label === "Benelux Union (SH_bel, 2 focuses)" && belChoice.checked === false && belChoice.reach === "reaches Belgium", belChoice);
    const qat = FTP.giveOwnTreeWords(await pv("QAT"), "My Addon", () => "");
    rec("Qatar: the shared tree its own focus needs is KEPT, with its note — never a choice",
      qat.kept.length === 1 && /^GCC_root stays linked: 1 of Qatar's focuses needs focuses from it\.$/.test(qat.kept[0]) && !qat.choices.some((c) => c.rootId === "GCC_root"), qat);
    rec("…and with nothing to tick there is no empty heading", qat.choicesHeading === "" && qat.keptHeading === "Stays linked", [qat.choicesHeading, qat.keptHeading]);
    // #a-kept-tree-reads-by-its-name — with the names the page has (GET /api/localization for the add-on, as fetchLocalizationMap asks),
    // the kept shared tree reads by its name, as a choice does
    const locNames = ((await get("/api/localization", { modPath: FX.ADDON })).body || {}).names || {};
    const gccName = locNames.GCC_root || "";
    rec("(the harness) the add-on's names include the kept shared tree's", !!gccName && gccName !== "GCC_root", gccName);
    const qatNamed = FTP.giveOwnTreeWords(await pv("QAT"), "My Addon", (id) => locNames[id] || id);
    rec("…by its name when the page knows it: “<name>” (GCC_root) stays linked",
      qatNamed.kept.length === 1 && qatNamed.kept[0] === `“${gccName}” (GCC_root) stays linked: 1 of Qatar's focuses needs focuses from it.`, qatNamed.kept);

    console.log("\nC2. a tree this page cannot save says why, in the reason's own words");
    // #a-reason-keeps-its-words — the 🌐 generic tree here is a Workshop base mod's, held as a mod yours depends on: the reason begins
    // with a capital and names the mod (#a-workshop-download-is-the-users-to-edit)
    const wsReason = String(gen.entry.readOnly || "");
    rec("(the harness) the 🌐 entry is read-only, as a tree of the mod yours depends on", /^In Modern Day, the mod yours depends on\./.test(wsReason), wsReason);
    rec("\"This tree can't be changed here: \" and the reason, its capitals kept",
      FTP.readOnlyWords(wsReason) === `This tree can't be changed here: ${wsReason.replace(/[.\s]+$/, "")}.`, FTP.readOnlyWords(wsReason));
    rec("…one closing full stop, never two", FTP.readOnlyWords("In Modern Day, the mod yours depends on. Use your own copy.") === "This tree can't be changed here: In Modern Day, the mod yours depends on. Use your own copy.", FTP.readOnlyWords("In Modern Day, the mod yours depends on. Use your own copy."));
    rec("…its sentence says the others keep the tree", /so the other countries with gulf_focus keep it as it is\.$/.test(qat.sentence), qat.sentence);
    const ger = await get("/api/focus/country-own-tree/preview", { modPath: FX.ADDON, tag: "GER" });
    rec("a country with its own tree has no confirm (the server refuses, in words)", ger.status === 400 && /already has its own tree/.test(ger.body.error), ger.body);
  } catch (e) {
    rec("the test ran to its end", false, e && e.stack);
  } finally {
    if (srv) { try { srv.closeAllConnections(); } catch (_) {} srv.close(); }
    try { require("fs").rmSync(FX.ROOT, { recursive: true, force: true }); } catch (_) {}   // this test's own temp folder
    console.log(`\n=== the focus tree picker says what each tree is: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
  }
})();
