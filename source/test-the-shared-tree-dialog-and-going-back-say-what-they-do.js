// ⛔ #a-shared-tree-dialog-says-what-it-changes #back-to-generic-waits-for-save #a-tree-from-below-offers-a-copy — THE FOCUS PAGE'S
// 🔗 SHARED TREE DIALOG, "+ NEW TREE > 🌐 GENERIC TREE", THE READ-ONLY BANNER AND THE EMPTY TREE, IN THE OWNER'S WORDS.
//
// public/focus-tree-picker.js decides everything these say; app.js only renders it. Here it is fed the server's REAL answers
// (GET /api/focus/tree-list, /api/focus/shared?tag=, /api/focus/shared-reach, /api/focus/country-own-tree/preview and
// …/unassign-preview, POST /api/focus/shared-connection with dryRun) for an add-on over a Millennium Dawn-shaped mod in the Steam
// Workshop (testlib-a-country-view-fixture.js), and held to the contract (DESIGN-v2 C3-C6):
//   C3 — "⚙ Manage" is 🔗 Shared tree. On the 🌐 generic entry: "Linked to the generic tree: offered to the N countries that use it;
//        each shared tree's own conditions decide which of them see it", each shared tree "reaches N of them"; Link and Unlink change
//        the generic file, and a country given its own tree before is not changed. On a country's view: "Linked to Bhutan's tree",
//        and Link / Unlink first give the country its own tree, that shared tree ticked or not, as asked (one the tree does not link
//        at all is linked to the new tree once it is made). Link asks first when the server has warnings.
//   C4 — "+ New Tree" on a country's own tree: "🌐 Generic tree — Bhutan starts with the generic tree again. Its own tree stays in
//        your mod, unused, and you can give it back later." or "New tree"; nothing is written until Save.
//   C5 — a tree from a layer below says why it cannot be saved, in the server's words, and offers "Use your own copy in your mod".
//   C6 — a country no tree reaches is offered "+ New Tree"; a shared focus's card says what is true (no "click Load and open that
//        shared tree on its own": a file of shared focuses opens as an empty tree).
// Every word names countries by name ("Bhutan (BHU)") and files by name, and never calls a tree several countries start with
// "shared".
"use strict";
const fs = require("fs");
const path = require("path");
const { makeCountryViewFixture } = require("./testlib-a-country-view-fixture.js");
const FX = makeCountryViewFixture({ dependencyIn: "workshop" });
// a shared tree of the add-on's own whose first focus needs a focus no tree has: linking it is one the server warns about
const NEEDS = "SH_needs";
fs.mkdirSync(path.join(FX.ADDON, "common", "national_focus"), { recursive: true });
fs.writeFileSync(path.join(FX.ADDON, "common", "national_focus", "my_shared.txt"),
  `shared_focus = {\r\n\tid = ${NEEDS}\r\n\tprerequisite = { focus = nowhere_focus }\r\n\tx = 9\r\n\ty = 4\r\n\tcost = 5\r\n}\r\n`);
const { createApp } = require("./server.js");
const FTP = require("./public/focus-tree-picker.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  const why = ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900);
  console.log((ok ? "  ok   " : "  FAIL ") + label + why);
  if (!ok) fails.push(label + why);
};
const MOD = "My Addon";
const nameOf = (id) => ({ SH_bel: "Benelux Union", GCC_root: "Gulf Council" })[id] || "";   // the fixture's localisation of the roots
const nameOfTag = (t) => FX.TAGS[t] || t;

(async () => {
  let srv = null;
  try {
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const get = (u, q) => fetch(base + u + "?" + new URLSearchParams(q)).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const post = (u, b) => fetch(base + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const listNow = async () => (await get("/api/focus/tree-list", { modPath: FX.ADDON })).body;
    let list = await listNow();
    rec("(the harness) the list answers for the add-on", list && list.ok && list.generic.length === 1, list && list.error);
    let rows = FTP.rowsOf(list);
    const row = (key) => rows.find((r) => r.key === key) || null;
    const gen = rows.find((r) => r.group === "generic").entry;
    const bhu = row("country:BHU").entry;
    const usedBy = gen.usedBy;
    rec("(the harness) the generic tree is used by several countries, Bhutan among them", usedBy > 1 && bhu.kind === "generic", { usedBy, kind: bhu.kind });

    console.log("\nC5. a tree from a layer below: why, and the copy");
    // (a Workshop base mod here: held as a mod yours depends on, #a-workshop-download-is-the-users-to-edit)
    rec("(the harness) the 🌐 generic tree is read-only here, a tree of the mod yours depends on", /the mod yours depends on/.test(gen.readOnly || ""), gen.readOnly);
    const ro = FTP.readOnlyBannerWords(gen, gen.readOnly, { canCopy: true, modName: MOD });
    rec("the banner leads with why, in the server's own words", ro.lead === FTP.readOnlyWords(gen.readOnly) && /the mod yours depends on/.test(ro.lead), ro.lead);
    rec("…and offers \"Use your own copy in your mod\"", ro.button === "Use your own copy in your mod", ro.button);
    rec("…saying what the copy is: the file, the mod, the same place, and what the game then loads",
      ro.after === `Nova copies ${gen.fileName} into ${MOD}, at the same place (${gen.relPath}). The game then loads your copy instead of ${gen.sourceName}'s, and later updates to ${gen.sourceName}'s ${gen.fileName} do not reach it.`, ro.after);
    rec("…and once it is made, where it is", ro.done === `${gen.fileName} is in ${MOD} now (${gen.relPath}): edit it here. The game loads your copy instead of ${gen.sourceName}'s, and later updates to ${gen.sourceName}'s ${gen.fileName} do not reach it.`, ro.done);
    rec("a tree no copy is offered for: no button", FTP.readOnlyBannerWords(gen, gen.readOnly, { canCopy: false, modName: MOD }).button === "", null);
    const baseWords = FTP.readOnlyBannerWords(Object.assign({}, gen, { layer: "base" }), "In the base game", { canCopy: true, modName: MOD });
    rec("a base game's file: \"the base game's\", and game updates", /instead of the base game's, and later game updates to that file do not reach it\.$/.test(baseWords.after), baseWords.after);

    console.log("\nC3. 🔗 Shared tree on the 🌐 generic entry");
    const gw = FTP.sharedTreeDialogWords(gen, { list, countryView: false, modName: MOD });
    rec("its scope is the generic tree, and Link adds to \"the generic tree\"", gw.scope === "generic" && gw.target === "the generic tree", gw);
    rec("the heading: offered to the countries that use it; each shared tree's own conditions decide",
      gw.heading === `Linked to the generic tree: offered to the ${usedBy} countries that use it; each shared tree's own conditions decide which of them see it`, gw.heading);
    rec("…what Link and Unlink change: the generic tree, so every country that uses it; a country given its own tree before is not changed",
      /changes the generic tree, so every country that uses it/.test(gw.intro) && /A country given its own tree before keeps the shared trees its own tree links/.test(gw.intro), gw.intro);
    const reach = (await get("/api/focus/shared-reach", { modPath: FX.ADDON, relPath: gen.relPath, treeId: gen.treeId })).body;
    rec("(the harness) shared-reach answers for every shared tree the generic tree links", reach && reach.ok && reach.roots.length === gen.links.length && reach.countries.length === usedBy, reach && (reach.error || reach.roots.length));
    for (const r of reach.roots) {
      const w = FTP.reachOfWords(r, nameOfTag);
      const names = (tags) => FTP.listWords(tags.map(nameOfTag), 4);
      const want = !r.yes.length && !r.maybe.length ? "reaches none of them"
        : !r.yes.length ? `may reach ${r.maybe.length} of them${r.maybe.length <= 4 ? ` (${names(r.maybe)})` : ""}: that depends on the game`
          : `reaches ${r.yes.length} of them${r.yes.length <= 4 ? ` (${names(r.yes)})` : ""}${r.maybe.length ? `, and ${r.maybe.length} more may: that depends on the game` : ""}`;
      rec(`${r.rootId}: "${w}"`, w === want, { want, r: { yes: r.yes, maybe: r.maybe, no: r.no } });
    }
    const bel = reach.roots.find((r) => r.rootId === "SH_bel");
    rec("…naming the countries by name: Benelux Union reaches Belgium, of all the countries that use the generic tree", FTP.reachOfWords(bel, nameOfTag) === "reaches 1 of them (Belgium)", FTP.reachOfWords(bel, nameOfTag));
    rec("a shared tree no file declares: said so", FTP.reachOfWords({ rootId: "SH_gone", found: false }, nameOfTag) === "no shared tree with this id loads with this mod", null);
    rec("a link made: every country that uses it gets it where its own conditions let them; a country with its own tree before is not changed",
      FTP.sharedLinkDoneWords(gw, "Benelux Union (SH_bel, 2 focuses)", true, usedBy) === `Linked Benelux Union (SH_bel, 2 focuses) to the generic tree: the ${usedBy} countries that use it get it where its own conditions let them. A country given its own tree before is not changed.`,
      FTP.sharedLinkDoneWords(gw, "Benelux Union (SH_bel, 2 focuses)", true, usedBy));
    rec("…and one taken away", FTP.sharedLinkDoneWords(gw, "SH_hol (1 focus)", false, usedBy) === `Unlinked SH_hol (1 focus) from the generic tree: none of the ${usedBy} countries that use it get it now. A country given its own tree before is not changed.`,
      FTP.sharedLinkDoneWords(gw, "SH_hol (1 focus)", false, usedBy));
    rec("a shared tree by its name when the page knows it, and its size", FTP.rootLabel({ rootId: "SH_bel", focusCount: 2 }, nameOf) === "Benelux Union (SH_bel, 2 focuses)"
      && FTP.rootLabel({ rootId: "SH_hol", focusCount: 1 }, nameOf) === "SH_hol (1 focus)" && FTP.rootLabel({ rootId: "SH_x" }, nameOf) === "SH_x", null);

    console.log("\nC3. 🔗 Shared tree on Bhutan's view");
    const bw = FTP.sharedTreeDialogWords(bhu, { list, countryView: true, modName: MOD });
    rec("its scope is Bhutan's view, and a link lands in \"Bhutan's own tree\"", bw.scope === "countryView" && bw.name === "Bhutan" && bw.target === "Bhutan's own tree", bw);
    rec("the title and heading name Bhutan", bw.title === "🔗 Shared trees of Bhutan (BHU)" && bw.heading === "Linked to Bhutan's tree", [bw.title, bw.heading]);
    rec("…and say that Link and Unlink first give Bhutan its own tree, and change only that one",
      bw.intro === `Bhutan uses the generic tree (${bhu.treeId}). Linking or unlinking a shared tree here first gives Bhutan its own tree, and changes only that one: the generic tree and the ${usedBy} countries that use it stay as they are.`, bw.intro);
    const judged = (await get("/api/focus/shared", { modPath: FX.ADDON, relPath: bhu.relPath, treeId: bhu.treeId, tag: "BHU" })).body;
    rec("(the harness) Bhutan's shared trees are judged", judged && judged.judged && judged.roots.length === gen.links.length, judged && judged.error);
    for (const r of judged.roots) {
      const w = FTP.verdictWords(r.verdict, r.why, "Bhutan");
      const want = r.verdict === "yes" ? "reaches Bhutan" : r.verdict === "no" ? `does not reach Bhutan: ${r.why}` : "";
      if (r.verdict === "maybe") {
        const m = /^depends on the game: (.+)$/.exec(r.why);
        rec(`${r.rootId} (maybe): "${w}" — that it depends on the game, and on what`, !!m && w === `may reach Bhutan: that depends on the game (${m[1]})`, { w, why: r.why });
      } else rec(`${r.rootId} (${r.verdict}): "${w}"`, w === want, { w, want });
    }
    const avail = (await get("/api/focus/shared-available", { modPath: FX.ADDON, tag: "BHU" })).body;
    const flag = avail.roots.find((g) => g.rootId === "SH_flag");
    rec("an offer to link reads by its name and what it does for Bhutan", FTP.availableRootWords(flag, bw, nameOf) === "SH_flag (1 focus) — may reach Bhutan: that depends on the game", FTP.availableRootWords(flag, bw, nameOf));
    rec("…and on the generic entry, by its name alone", FTP.availableRootWords(flag, gw, nameOf) === "SH_flag (1 focus)", FTP.availableRootWords(flag, gw, nameOf));

    console.log("\nC3. Link and Unlink on Bhutan's view: the confirm says what was asked");
    const pv = async (tag) => (await get("/api/focus/country-own-tree/preview", { modPath: FX.ADDON, tag })).body;
    const pBhu = await pv("BHU");
    const branch = (id) => (pBhu.branches || []).find((b) => b.rootId === id);
    rec("(the harness) the preview judges every shared tree the generic tree links", gen.links.every((id) => !!branch(id)), (pBhu.branches || []).map((b) => b.rootId));
    const notLinked = avail.roots.map((g) => g.rootId).find((id) => !gen.links.includes(id) && id === "GCC_root");
    rec("(the harness) a shared tree the generic tree does not link loads with the mod (GCC_root)", !!notLinked, avail.roots.map((g) => g.rootId));
    let w = FTP.giveOwnTreeWords(pBhu, MOD, nameOf, { link: "SH_flag" });
    rec("Link of a shared tree that may reach Bhutan: ticked, as asked", w.choices.find((c) => c.rootId === "SH_flag").checked === true && w.asked && w.asked.rootId === "SH_flag" && !w.asked.keep && !w.asked.after
      && w.asked.text === "SH_flag (1 focus) is ticked below, as you asked: Bhutan's own tree links it.", w.asked);
    w = FTP.giveOwnTreeWords(pBhu, MOD, nameOf, { link: "SH_bel" });
    rec("Link of one that does not reach Bhutan: kept, saying it does not reach Bhutan, and why", w.asked && w.asked.keep === true && !w.choices.some((c) => c.rootId === "SH_bel")
      && w.asked.text === `Benelux Union (SH_bel, 2 focuses) is linked to Bhutan's own tree, as you asked, although it does not reach Bhutan: ${branch("SH_bel").why}.`, w.asked);
    w = FTP.giveOwnTreeWords(pBhu, MOD, nameOf, { link: notLinked, focusCount: avail.roots.find((g) => g.rootId === notLinked).focusCount });
    rec("Link of one the generic tree does not link: linked to the new tree once it is made, the generic tree as it is", w.asked && w.asked.after === true && w.asked.keep === false
      && w.asked.text === "Then Nova links Gulf Council (GCC_root, 2 focuses) to Bhutan's own tree, as you asked. The generic tree does not link it, and stays as it is.", w.asked);
    w = FTP.giveOwnTreeWords(pBhu, MOD, nameOf, { unlink: "SH_flag" });
    rec("Unlink: unticked, as asked", w.choices.find((c) => c.rootId === "SH_flag").checked === false && w.asked && w.asked.text === "SH_flag (1 focus) is not linked to Bhutan's own tree, as you asked.", w.asked);
    const pQat = await pv("QAT");
    const qat = FTP.giveOwnTreeWords(pQat, MOD, nameOf, { unlink: "GCC_root" });
    const forcedNote = String(((pQat.forcedRoots || []).find((f) => f.rootId === "GCC_root") || {}).note || "");
    rec("(the harness) the server keeps GCC_root in Qatar's copy, saying why", /^GCC_root stays linked: .+\.$/.test(forcedNote), pQat.forcedRoots);
    rec("Unlink of a shared tree a focus of the copy needs: it cannot be left out, and why, in the server's words",
      !!qat.asked && qat.asked.text === `Gulf Council (GCC_root, 2 focuses) cannot be left out of Qatar's own tree: ${forcedNote.replace(/^GCC_root stays linked: /, "")}`, { asked: qat.asked, forcedNote });
    const qatLink = FTP.giveOwnTreeWords(pQat, MOD, nameOf, { link: "GCC_root" });
    rec("…and its Link: it stays linked whatever is ticked", !!qatLink.asked && qatLink.asked.text === `Gulf Council (GCC_root, 2 focuses) stays linked to Qatar's own tree whatever you tick: ${forcedNote.replace(/^GCC_root stays linked: /, "")}`, qatLink.asked);
    rec("no ask: no asked line, the choices as the server keeps them", FTP.giveOwnTreeWords(pBhu, MOD, nameOf).asked === null, null);

    console.log("\nC3. Link asks first when the server has warnings");
    const copied = await post("/api/focus/copy-into-mod", { modPath: FX.ADDON, relPath: gen.relPath });
    rec("(the harness) the generic tree is copied into the add-on", copied.body && copied.body.ok, copied.body);
    const dry = await post("/api/focus/shared-connection", { modPath: FX.ADDON, relPath: gen.relPath, treeId: gen.treeId, sharedId: NEEDS, enabled: true, dryRun: true });
    rec("(the harness) the dry run of linking a shared tree whose first focus needs a missing one has a warning, and wrote nothing",
      dry.body && dry.body.ok && dry.body.dryRun && dry.body.changed === true && dry.body.warnings.length > 0 && !/SH_needs/.test(fs.readFileSync(path.join(FX.ADDON, ...gen.relPath.split("/")), "utf8")), dry.body);
    const ask = FTP.sharedLinkAskWords(gw, `${NEEDS} (1 focus)`, dry.body.warnings);
    rec("the question: \"Link this shared tree?\", with each of the server's warnings, and \"Link it\"", ask.title === "Link this shared tree?" && ask.yes === "Link it"
      && ask.message === `Before ${NEEDS} (1 focus) is linked to the generic tree:\n\n${dry.body.warnings.map((x) => `• ${x}`).join("\n")}\n\nLink it anyway?`, ask);

    console.log("\nC4. \"+ New Tree\" on Bhutan's own tree: the generic tree again, or a new tree");
    const split = await post("/api/focus/country-own-tree", { modPath: FX.ADDON, tag: "BHU", keep: [], reuse: false });
    rec("(the harness) Bhutan is given its own tree", split.body && split.body.ok, split.body);
    list = await listNow(); rows = FTP.rowsOf(list);
    const own = row("country:BHU").entry;
    rec("(the harness) the list says so", own.kind === "own" && own.fileName === "BHU_focus.txt", own);
    const reading = FTP.backToGenericChooserWords(own, null, "");
    rec("while it reads, the generic choice waits, and says what it reads", reading.generic.disabled && reading.generic.why === "Reading what Bhutan starts with without its own tree…" && reading.title === "New tree for Bhutan (BHU)", reading);
    const up = async (tag, relPath) => (await get("/api/focus/country-own-tree/unassign-preview", { modPath: FX.ADDON, tag, relPath })).body;
    let pre = await up("BHU", own.relPath);
    rec("(the harness) the preview answers, giving what Bhutan starts with then: the generic tree", pre && pre.ok && pre.after && pre.after.kind === "generic", pre);
    let cw = FTP.backToGenericChooserWords(own, pre, "");
    rec("\"🌐 Generic tree — Bhutan starts with the generic tree again. Its own tree stays in your mod, unused, and you can give it back later.\"",
      cw.generic.label === "🌐 Generic tree" && cw.generic.text === "Bhutan starts with the generic tree again. Its own tree stays in your mod, unused, and you can give it back later." && !cw.generic.disabled && !cw.generic.why, cw.generic);
    rec("…\"New tree\" beside it", cw.newTree.label === "New tree" && /Nova adds a new tree to your mod/.test(cw.newTree.text), cw.newTree);
    rec("…and no file of the mod names Bhutan's own tree yet: no list of them", cw.refsHeading === "" && cw.refs.length === 0, cw);
    // an event of the add-on that names a focus of Bhutan's own tree
    const ownText = fs.readFileSync(path.join(FX.ADDON, ...own.relPath.split("/")), "utf8");
    const ownFocus = (/focus\s*=\s*\{\s*id\s*=\s*([A-Za-z0-9_]+)/.exec(ownText) || [])[1];
    fs.mkdirSync(path.join(FX.ADDON, "events"), { recursive: true });
    fs.writeFileSync(path.join(FX.ADDON, "events", "bhutan.txt"), `country_event = {\r\n\tid = bhu.1\r\n\ttrigger = { has_completed_focus = ${ownFocus} }\r\n}\r\n`);
    pre = await up("BHU", own.relPath);
    cw = FTP.backToGenericChooserWords(own, pre, "");
    rec("a file of the mod that names a focus of it: listed, with the ids, and what that means", cw.refs.length === 1 && cw.refs[0] === `events/bhutan.txt (${ownFocus})`
      && cw.refsHeading === "A file of your mod names Bhutan's own tree or its focuses, and stays as it is: with the generic tree, Bhutan no longer has those focuses.", cw);
    const refused = FTP.backToGenericChooserWords(own, null, "Bhutan's own tree is in a mod Nova may not write.");
    rec("a refusal is shown as it comes, and the generic choice cannot be taken", refused.generic.disabled && refused.generic.why === "Bhutan's own tree is in a mod Nova may not write.", refused.generic);
    const none = FTP.backToGenericChooserWords(own, Object.assign({}, pre, { after: { kind: "none" } }), "");
    rec("a country that would start with no tree at all: the generic choice cannot be taken, and why", none.generic.disabled && /would start with no focus tree at all/.test(none.generic.why), none.generic);
    // the page carries the list entry's novaCopy on pendingUnassign (#going-back-replaces-a-hand-written-rule): the split above made
    // Nova's own copy, the one tree ✂ Give gives back as it was, so these are the words for it
    rec("(the harness) the list says Bhutan's own tree is Nova's copy", own.novaCopy === true, own);
    const pw = FTP.pendingUnassignWords({ tag: "BHU", name: "Bhutan", relPath: own.relPath, afterEntry: Object.assign({}, pre.after), novaCopy: own.novaCopy, ruleDlc: pre.ruleDlc }, list, null);
    rec("waiting for Save: \"Bhutan (BHU) goes back to the generic tree when you Save.\", [Save], [Keep its own tree]", pw.lead === "Bhutan (BHU) goes back to the generic tree when you Save." && pw.save === "Save" && pw.keep === "Keep its own tree", pw);
    rec("…what is on the screen: the tree Bhutan will start with, as it will see it", pw.detail === `You are seeing ${pre.after.treeId} (${pre.after.fileName}) as Bhutan will:`, pw.detail);
    rec("…and that its own tree stays, unused, and nothing is written until Save", pw.after === "Its own tree, BHU_focus.txt, stays in your mod, unused. Nothing is written until you Save.", pw.after);
    rec("…once saved, where its own tree is, and how to have it back", pw.done === "Bhutan starts with the generic tree again. Its own tree, BHU_focus.txt, stays in your mod, unused: you find it under “Trees no country starts with”, and ✂ Give Bhutan its own tree offers it back.", pw.done);
    rec("…kept, or cancelled by an edit: nothing was written", /^Bhutan keeps its own tree \(BHU_focus\.txt\)\. Nothing was written\.$/.test(pw.kept) && /an edit cancels going back to the generic tree, and nothing was written/.test(pw.cancelledByEdit), [pw.kept, pw.cancelledByEdit]);
    const qsplit = await post("/api/focus/country-own-tree", { modPath: FX.ADDON, tag: "QAT", keep: [], reuse: false });
    list = await listNow(); rows = FTP.rowsOf(list);
    const qown = row("country:QAT").entry;
    const qpre = await up("QAT", qown.relPath);
    const qcw = FTP.backToGenericChooserWords(qown, qpre, "");
    const gulfOthers = (qpre.after && qpre.after.sameTreeAs) || [];
    rec("(the harness) Qatar, given its own tree, would start with its group tree again", qsplit.body && qsplit.body.ok && qpre.after && qpre.after.kind === "group" && gulfOthers.length === 1, qpre.after);
    rec("a group tree: named, and how many other countries have it", qcw.generic.label === `🌐 ${qpre.after.treeId}` && qcw.generic.text === `Qatar starts with ${qpre.after.treeId} again, the same tree as 1 other country. Its own tree stays in your mod, unused, and you can give it back later.`, qcw.generic);
    const qpw = FTP.pendingUnassignWords({ tag: "QAT", name: "Qatar", relPath: qown.relPath, afterEntry: Object.assign({}, qpre.after), novaCopy: qown.novaCopy, ruleDlc: qpre.ruleDlc }, list, null);
    rec("…and waiting for Save names it", qpw.lead === `Qatar (QAT) goes back to ${qpre.after.treeId} when you Save.`, qpw.lead);

    console.log("\nC6. a country no tree reaches, and a shared focus's card");
    const nt = FTP.noTreeWords({ tag: "NEP", name: "Nepal", kind: "none" }, "Lonely", "NEP_focus.txt");
    rec("\"Nepal (NEP) has no focus tree\", why, and what + New Tree makes, where", nt.title === "Nepal (NEP) has no focus tree" && nt.yes === "+ New Tree"
      && nt.message === "In the game Nepal starts with no focus tree: no tree's rule picks it, and there is no generic tree to fall back to.\n\nNova can add an empty tree for Nepal to Lonely (NEP_focus.txt) and give it to Nepal.", nt);
    const belEntry = row("country:BEL").entry;
    const belShared = (await get("/api/focus/shared", { modPath: FX.ADDON, relPath: belEntry.relPath, treeId: belEntry.treeId, tag: "BEL" })).body;
    const child = (belShared.focuses || []).find((x) => x.rootId === "SH_bel" && x.id !== "SH_bel");
    rec("(the harness) Belgium's view draws a focus of the Benelux Union, with its root and file", !!child && !!child.sharedFile, belShared.focuses);
    const card = FTP.sharedFocusInfoWords(child, nameOf("SH_bel"));
    rec("the card names the shared tree and its file", card.startsWith(`From the shared tree “Benelux Union” (SH_bel), in ${path.basename(child.sharedFile)}.`), card);
    rec("…says what Nova does with it, and where to change which shared trees a tree links", /read-only: it does not edit them\. To change which shared trees this tree links, use 🔗 Shared tree\.$/.test(card), card);
    rec("…and never sends the modder to Load the shared tree's file (it opens as an empty tree)", !/Load|on its own/.test(card), card);

    console.log("\nwords");
    const all = [gw, bw].flatMap((x) => [x.title, x.heading, x.intro]).concat([ro.lead, ro.after, cw.generic.text, qcw.generic.text, pw.lead, pw.detail, pw.after, pw.done, nt.title, nt.message]);
    rec("none calls a tree several countries start with \"a shared tree\" (the generic tree is \"the generic tree\")", all.every((s) => !/\b(?:the|a) shared (?:generic )?tree for\b|\bshared generic\b|\bfallback\b/i.test(s)), all.filter((s) => /shared generic|fallback/i.test(s)));
  } catch (e) {
    rec("the test ran to its end", false, e && e.stack);
  } finally {
    if (srv) { try { srv.closeAllConnections(); } catch (_) {} srv.close(); }
    try { fs.rmSync(FX.ROOT, { recursive: true, force: true }); } catch (_) {}
    console.log(`\n=== the 🔗 dialog, + New Tree > Generic, the read-only banner and the empty tree say what they do: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
  }
})();
