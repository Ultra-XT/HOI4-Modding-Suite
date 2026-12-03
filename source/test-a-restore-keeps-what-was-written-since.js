// ↩ Restore country keeps what was written since the removal. ⛔ #a-restore-keeps-what-was-written-since (bug pass 4, WTS-1)
//
// THE DEFECT (reproduced by two skeptics with the page's own requests, on a copy of the base game and of a Millennium Dawn add-on):
// restoreCountry wrote each state block the removal archived back VERBATIM and never compared it with the block there now. Remove LUX
// (land to BEL), a Save raising a victory point and adding factories in state 8, then Restore LUX: the whole mod hashed after the
// restore exactly as before the removal — the Save's edit gone, the answer {ok:true}, and the check after it silent. A province moved
// into state 8 since was left in no state (FATAL land_not_in_state), one moved out was in two states, and on a world generated since,
// the old block went over a new state whose provinces it named as sea.
//
// THE FIX. Each archived block's state is asked first, by removeCountryFromStateBlock — the one transform deleteCountry writes:
//   · still what the removal wrote (or what Nova 1.0.6 / 1.0.7 wrote, without the controller hand-over) → the archived block goes back
//     verbatim, so a Restore with nothing done since leaves the mod byte for byte as before the removal (section 1, the control);
//   · written since, on some of the same provinces → only the country's own owner, controller and core lines go back into the block as
//     it is now, every other line kept, and the answer names the state (keptChangesIn; one given to another country since: ownerLeftIn);
//   · on none of the provinces it had (the map replaced, the id given to another state since) → nothing is written there; failedStates
//     names it with that reason, and the removal is kept.
//
// Driven through the requests the page sends — Remove { modPath, tag, reassignTo }, a Save's set-state { stateId, nameKey, fields },
// move-province { provinceId, toStateId }, merge-state { sourceStateId, targetStateId } and create-state { name, owner } each as
// flushMapSaves posts it (the body with modPath, under one X-Nova-Map-Save id), Restore { modPath, tag } — over testlib-two-layer-map.js's
// small game, whose states are given cores, a controller line, victory points and buildings. Twin mods: the one removed, edited and
// restored must hash exactly as its twin that only had the same edit.
// Back-out control: restoreCountry writing s.originalBlock whatever the block holds now (`() => orig`) — sections 2-5 fail.
//
// THE REVIEW OF THE FIX (sections 8-10). (1) Where nobody was given the land the removal leaves no undated owner, and the splice wrote the
// first `owner =` it found — a date's: 152-Upper Austria left nobody's on day one with its Anschluss rewritten to AUS. Now the owner is the
// start owner, and T's lines go back where the archived block had them (putTagLinesBackInPlace), so the real shapes — a blank line opening
// the history, the owner after the victory points, the core last — hash as their twins. (2) Remove country's regexes matched inside
// comments: 463-Alaska's `#add_core_of = USA` took the victory_points line after it into the comment. A match touching a comment is left
// alone now; the raw form stays Restore's 1.0.7 candidate, so an archive 1.0.7 made still goes back verbatim and repairs the state.
// Back-outs: the splice's owner without `start` and nothing put back in place — section 8 fails (the date's owner rewritten, no undated
// owner); nothing put back in place alone — section 8's twin checks fail; the removal's regexes raw again — section 9 fails; no 1.0.7
// candidate — sections 6 and 10 fail.
// Binds port 0 only; every write is inside this test's own temp folders.
// Run: node run-tests.js test-a-restore-keeps-what-was-written-since
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
// every folder Nova could write into is this test's own, set before server.js loads (it reads them as it loads)
const SANDBOX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-restore-keeps-sandbox-"));
for (const [k, sub] of [["NOVA_APP_DATA_DIR", "appdata"], ["APPDATA", "appdata"], ["XDG_CONFIG_HOME", "appdata"], ["NOVA_HOME_DIR", "home"],
  ["HOI4_USER_DIR", "hoi4-user"], ["NOVA_DOCUMENTS_DIR", "Documents"], ["HOI4_WORKSHOP_ROOT", "workshop"]]) {
  process.env[k] = path.join(SANDBOX, sub);
  fs.mkdirSync(process.env[k], { recursive: true });
}
const lib = require("./testlib-two-layer-map.js");
const P = require("./testlib-map-page.js");
const { maskJsComments, maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label);
};

// The small game: AAA owns states 1 and 2 (state 2 with its core, the controller line naming it, victory points and a building), CCC owns 3.
const world = lib.makeWorld("restore-keeps");
const stateText = (id, provs, owner, extra = "") => `state = {\n\tid = ${id}\n\tname = "STATE_${id}"\n\tmanpower = 1000\n\tstate_category = rural\n\tprovinces = { ${provs} }\n`
  + `\thistory = {\n\t\towner = ${owner}\n\t\tadd_core_of = ${owner}\n${extra}\t}\n}\n`;
const S1 = stateText(1, "4", "AAA", "\t\tvictory_points = { 4 1 }\n");
const S2 = stateText(2, "2 5", "AAA", "\t\tcontroller = AAA\n\t\tvictory_points = { 2 3 }\n\t\tbuildings = {\n\t\t\tinfrastructure = 2\n\t\t}\n");
const S3 = stateText(3, "3", "CCC");
lib.write(world.GAME, {
  "history/states/1-A.txt": S1, "history/states/2-B.txt": S2, "history/states/3-C.txt": S3,
  "history/countries/AAA - Aland.txt": "capital = 2\n", "history/countries/BBB - Bland.txt": "capital = 3\n", "history/countries/CCC - Cland.txt": "capital = 3\n",
});
const { createApp } = require("./server.js");
const md = require("./map-data.js");

// lib.tree without an on-access scanner's own "<NAME>.TXT.tmp" (testlib-two-layer-map.js's tree() tells that story)
const treeOf = (d) => {
  const out = {};
  const walk = (x) => {
    let es = []; try { es = fs.readdirSync(x, { withFileTypes: true }); } catch (_) { return; }
    for (const e of es) {
      const p = path.join(x, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (/\.tmp$/i.test(e.name)) continue;
      let bytes; try { bytes = fs.readFileSync(p); } catch (err) { if (err && err.code === "ENOENT") continue; throw err; }
      out[path.relative(d, p).replace(/\\/g, "/")] = crypto.createHash("sha1").update(bytes).digest("hex");
    }
  };
  walk(d);
  return out;
};
const same = (a, b) => JSON.stringify(lib.written(a, b)) === "[]";
/** Two twin mods' trees, the descriptor aside (each names its own mod). */
const twins = (y, x) => { const strip = (t) => { const o = Object.assign({}, t); delete o["descriptor.mod"]; return o; }; return same(strip(y), strip(x)); };
const twinDiff = (y, x) => lib.written(y, x).filter((k) => k !== "descriptor.mod");
const read = (p) => { try { return fs.readFileSync(p, "utf8"); } catch (_) { return null; } };
const stateFile = (mod, f) => path.join(mod, "history", "states", f);
/** The mod's state files that declare `id`, and each one's provinces. */
const declaring = (mod, id) => {
  const dir = path.join(mod, "history", "states");
  let names = []; try { names = fs.readdirSync(dir).filter((f) => /\.txt$/i.test(f)); } catch (_) { names = []; }
  return names.map((f) => ({ f, s: md.parseStatesText(fs.readFileSync(path.join(dir, f), "utf8")).find((x) => x.id === id) })).filter((x) => x.s).map((x) => ({ file: x.f, provinces: x.s.provinces }));
};
const fatalIn = (v) => { const labels = require("./public/map-rule-labels.js"); return [...new Set(((v && v.problems) || []).filter((p) => labels.isFatalRule(p.rule)).map((p) => p.rule))].sort(); };

(async () => {
  let srv = null;
  try {
    console.log("0. What the page sends");
    {
      const M = P.MASKED;
      rec("Remove country: POST /api/map/delete-country { modPath, tag, reassignTo }", /fetch\("\/api\/map\/delete-country", \{ method: "POST", headers: \{ "Content-Type": "application\/json" \}, body: JSON\.stringify\(\{ modPath: modPath\(\), tag, reassignTo \}\) \}\)/.test(M));
      rec("Restore: POST /api/map/restore-country { modPath, tag }", /fetch\("\/api\/map\/restore-country", \{ method: "POST", headers: \{ "Content-Type": "application\/json" \}, body: JSON\.stringify\(\{ modPath: modPath\(\), tag \}\) \}\)/.test(M));
      rec("the state panel queues set-state { stateId, nameKey, fields }", /queueWrite\("\/api\/map\/set-state", \{ stateId: sid, nameKey, fields \}\)/.test(M));
      rec("…a province moved queues move-province { provinceId, toStateId }", /queueWrite\("\/api\/map\/move-province", \{ provinceId, toStateId \}/.test(M));
      rec("…a merge queues merge-state { sourceStateId, targetStateId }, a new state create-state { name: \"\", owner }",
        /queueWrite\("\/api\/map\/merge-state", \{ sourceStateId: sourceSid, targetStateId: targetSid \}/.test(M) && /queueWrite\("\/api\/map\/create-state", \{ name: "", owner \}/.test(M));
      rec("…and flushMapSaves posts each with modPath, under the Save's X-Nova-Map-Save id",
        /const body = Object\.assign\(\{\}, w\.body, \{ modPath: modPath\(\) \}\);/.test(M) && /const saveHeaders = \{ "Content-Type": "application\/json", "X-Nova-Map-Save": saveRunId \};/.test(M));
    }
    srv = await lib.startServer(createApp);
    let n = 0;
    const newSave = () => `keeps${++n}${Date.now().toString(36)}`;
    const send = (save, ep, body, mod) => fetch(`${srv.base}${ep}`, {
      method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, save ? { "X-Nova-Map-Save": save } : {}),
      body: JSON.stringify(Object.assign({}, body, { modPath: mod })),
    }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));
    const remove = (mod, reassignTo) => send(null, "/api/map/delete-country", { tag: "AAA", reassignTo }, mod);
    const restore = (mod) => send(null, "/api/map/restore-country", { tag: "AAA" }, mod);
    // a Save that raises state 2's victory point at 2, adds one at 5 and a factory (the panel sends what changed: the VP list, the building)
    const editState2 = (mod) => send(newSave(), "/api/map/set-state", { stateId: 2, nameKey: "STATE_2", fields: { victoryPoints: [{ province: 2, value: 5 }, { province: 5, value: 1 }], buildings: { industrial_complex: 4 } } }, mod);

    console.log("\n1. THE CONTROL: Remove, then Restore with nothing done since — the mod byte for byte as before the removal");
    for (const to of ["BBB", ""]) {
      const mod = world.mod(`control ${to || "nobody"}`, {});
      const t0 = treeOf(mod);
      const del = await remove(mod, to), back = await restore(mod);
      rec(`land to ${to || "nobody"}: Remove and Restore answered ok`, del.body.ok === true && back.body.ok === true && back.body.statesRestored === 2, [del.body, back.body]);
      rec(`⭐⭐ …and the mod is byte for byte as before the removal, with nothing named as changed since`, same(t0, treeOf(mod)) && !back.body.keptChangesIn && !back.body.failedStates, [lib.written(t0, treeOf(mod)), back.body]);
    }

    console.log("\n2. ⭐⭐⭐ A Save edited one of its states after the removal: Restore gives the state back and keeps the edit");
    for (const to of ["BBB", ""]) {
      const X = world.mod(`edited ${to || "nobody"}`, {}), Y = world.mod(`twin ${to || "nobody"}`, {});
      const del = await remove(X, to);
      const edX = await editState2(X), edY = await editState2(Y);
      rec(`land to ${to || "nobody"}: THE CONTROL: the removal and both Saves answered ok`, del.body.ok && edX.body.ok && edY.body.ok, [del.body, edX.body, edY.body]);
      const back = await restore(X);
      const two = read(stateFile(X, "2-B.txt")) || "";
      rec("THE CONTROL: the restore answered ok, with both states AAA's again", back.body.ok === true && back.body.statesRestored === 2, back.body);
      rec("⭐⭐⭐ the Save's edit is still there: victory point 2 raised to 5, the new one at 5, the factory", /victory_points = \{\s*2 5\s*\}/.test(two) && /victory_points = \{\s*5 1\s*\}/.test(two) && /industrial_complex = 4/.test(two), two);
      rec("⭐⭐⭐ …and AAA's own lines are back: owner, core and the controller line", /\towner = AAA\n/.test(two) && /\tadd_core_of = AAA\n/.test(two) && /\tcontroller = AAA\n/.test(two), two);
      rec("⭐⭐⭐ the mod hashes EXACTLY as its twin that only had the same Save: Restore undid the removal and nothing else", twins(treeOf(Y), treeOf(X)), { differ: twinDiff(treeOf(Y), treeOf(X)), x: two, y: read(stateFile(Y, "2-B.txt")) });
      rec("⭐⭐ the answer names the state written since (keptChangesIn) and nothing as failed", JSON.stringify(back.body.keptChangesIn) === "[2]" && !back.body.failedStates && !!back.body.archivedTo, back.body);
      // (bug pass 5) …and which of AAA's lines went back there, as the file shows: all three
      rec("⭐⭐ …and which of AAA's lines went back there (linesPutBack): owner, controller and core, as the file shows",
        JSON.stringify(back.body.linesPutBack) === JSON.stringify([{ id: 2, owner: true, controller: true, core: true }]), back.body.linesPutBack);
    }

    console.log("\n3. ⭐⭐⭐ A province moved into one of its states after the removal stays in that state");
    {
      // states: 1 = { 5 } AAA, 2 = { 2 } AAA, 3 = { 3 4 } CCC; after the removal a Save moves CCC's province 4 into state 1
      const files = { "history/states/1-A.txt": stateText(1, "5", "AAA"), "history/states/2-B.txt": stateText(2, "2", "AAA"), "history/states/3-C.txt": stateText(3, "3 4", "CCC") };
      const X = world.mod("moved in", files), Y = world.mod("moved in twin", files);
      const v0 = await srv.validate(X);
      await remove(X, "BBB");
      const mvX = await send(newSave(), "/api/map/move-province", { provinceId: 4, toStateId: 1 }, X);
      const mvY = await send(newSave(), "/api/map/move-province", { provinceId: 4, toStateId: 1 }, Y);
      rec("THE CONTROL: both moves answered ok, and province 4 is in state 1 alone", mvX.body.ok && mvY.body.ok && JSON.stringify(declaring(X, 1)[0].provinces) === "[5,4]", [mvX.body, declaring(X, 1)]);
      const back = await restore(X);
      rec("THE CONTROL: the restore answered ok", back.body.ok === true, back.body);
      rec("⭐⭐⭐ province 4 is still in state 1 — the archived block, which listed only province 5, did not go over it", JSON.stringify(declaring(X, 1).map((d) => d.provinces)) === "[[5,4]]", declaring(X, 1));
      rec("⭐⭐⭐ …and the mod hashes exactly as its twin that only had the move", twins(treeOf(Y), treeOf(X)), twinDiff(treeOf(Y), treeOf(X)));
      const v1 = await srv.validate(X);
      rec("⭐⭐ no problem Save stops for that the map did not have before the removal (land_not_in_state was the one)", fatalIn(v1).every((r) => fatalIn(v0).includes(r)), { before: fatalIn(v0), after: fatalIn(v1) });
      rec("THE CONTROL: …and the twin, which only had the move, has none either", fatalIn(await srv.validate(Y)).every((r) => fatalIn(v0).includes(r)), fatalIn(await srv.validate(Y)));
      rec("⭐⭐ the answer names state 1 as written since", JSON.stringify(back.body.keptChangesIn) === "[1]", back.body);
    }
    {
      // states: 1 = { 4 5 } AAA, 2 = { 2 } AAA, 3 = { 3 } CCC; after the removal a Save moves AAA's province 4 out, into CCC's state 3
      const files = { "history/states/1-A.txt": stateText(1, "4 5", "AAA"), "history/states/2-B.txt": stateText(2, "2", "AAA"), "history/states/3-C.txt": stateText(3, "3", "CCC") };
      const X = world.mod("moved out", files), Y = world.mod("moved out twin", files);
      await remove(X, "BBB");
      await send(newSave(), "/api/map/move-province", { provinceId: 4, toStateId: 3 }, X);
      await send(newSave(), "/api/map/move-province", { provinceId: 4, toStateId: 3 }, Y);
      const back = await restore(X);
      const in4 = [1, 3].filter((id) => declaring(X, id).some((d) => d.provinces.includes(4)));
      rec("⭐⭐⭐ a province moved OUT of one of its states since is in one state, the one it was moved to", back.body.ok === true && JSON.stringify(in4) === "[3]", { in4, back: back.body });
      rec("⭐⭐⭐ …and the mod hashes exactly as its twin that only had the move", twins(treeOf(Y), treeOf(X)), twinDiff(treeOf(Y), treeOf(X)));
    }

    console.log("\n4. ⭐⭐⭐ The state's id was given to another state since: nothing is written there, it is named, the removal is kept");
    {
      // states: 1 = { 4 } AAA, 2 = { 2 5 } CCC, 3 = { 3 } AAA. After the removal a Save merges state 3 into 2 and makes a new state, which
      // takes the free id 3, from province 5: state 3 now holds none of the provinces AAA's state 3 had
      // (the mod replaces history/states, as a merge needs to take a state away for good, and BBB and CCC are given capitals off state 3:
      // a merge refuses to take a capital's state away)
      const files = { "descriptor.mod": 'name="id reused"\nsupported_version="1.*"\nreplace_path="history/states"\n',
        "history/states/1-A.txt": stateText(1, "4", "AAA"), "history/states/2-B.txt": stateText(2, "2 5", "CCC"), "history/states/3-C.txt": stateText(3, "3", "AAA"),
        "history/countries/BBB - Bland.txt": "capital = 1\n", "history/countries/CCC - Cland.txt": "capital = 2\n" };
      const X = world.mod("id reused", files);
      await remove(X, "BBB");
      const save = newSave();
      const mg = await send(save, "/api/map/merge-state", { sourceStateId: 3, targetStateId: 2 }, X);
      const cs = await send(save, "/api/map/create-state", { name: "", owner: "CCC" }, X);
      const mv = await send(save, "/api/map/move-province", { provinceId: 5, toStateId: cs.body.id }, X);
      rec("THE CONTROL: the merge, the new state and the move answered ok, the new state took id 3 and holds province 5 alone",
        mg.body.ok && cs.body.ok && cs.body.id === 3 && mv.body.ok && JSON.stringify(declaring(X, 3).map((d) => d.provinces)) === "[[5]]", [mg.body, cs.body, mv.body, declaring(X, 3)]);
      const t3 = read(path.join(X, "history", "states", declaring(X, 3)[0].file));
      const back = await restore(X);
      const r = back.body || {};
      rec("THE CONTROL: the restore answered ok, and state 1 is AAA's again", r.ok === true && r.statesRestored === 1 && /owner = AAA/.test(read(stateFile(X, "1-A.txt")) || ""), r);
      rec("⭐⭐⭐ the new state 3 is not written over: its file is byte for byte as the Save left it", read(path.join(X, "history", "states", declaring(X, 3)[0].file)) === t3, read(path.join(X, "history", "states", declaring(X, 3)[0].file)));
      rec("⭐⭐⭐ …it is named in failedStates with the reason", (r.failedStates || []).some((f) => f.id === 3 && f.replaced === true && /none of its provinces/.test(f.error)), r.failedStates);
      rec("⭐⭐ …the warning says so in words of its own, and that the removal was kept",
        /State 3 holds none of the provinces it held when AAA was removed/.test(String(r.warning || "")) && /KEPT/.test(String(r.warning || "")) && !/once those states exist/.test(String(r.warning || "")), r.warning);
      rec("⭐⭐ …and the archive is still where Restore looks", fs.existsSync(path.join(md.removedCountriesDir(X), "AAA.json")) && !r.archivedTo, r.archivedTo);
    }

    console.log("\n5. A state given to another country since keeps that owner; the page's line says what Restore did");
    {
      const X = world.mod("given away since", {});
      await remove(X, "BBB");
      const gv = await send(newSave(), "/api/map/set-state", { stateId: 1, nameKey: "STATE_1", fields: { owner: "CCC" } }, X);
      const back = await restore(X);
      const one = read(stateFile(X, "1-A.txt")) || "";
      rec("THE CONTROL: the Save giving state 1 to CCC and the restore answered ok", gv.body.ok && back.body.ok, [gv.body, back.body]);
      rec("⭐⭐⭐ state 1 stays CCC's, and AAA's core is back on it", /\towner = CCC\n/.test(one) && /add_core_of = AAA/.test(one) && !/owner = AAA/.test(one), one);
      rec("⭐⭐ the answer says so (ownerLeftIn), and counts only state 2 as given back", JSON.stringify(back.body.ownerLeftIn) === JSON.stringify([{ id: 1, owner: "CCC" }]) && back.body.statesRestored === 1, back.body);
      const note = P.runPage(["function countryRestoreNote("]).sb.countryRestoreNote;
      // (bug pass 5, a follow-up — the note is built from what Restore did, linesPutBack, not one sentence for every state. This check said
      // "put back only AAA's owner and core lines" for 2 and 8 with nothing in the answer saying which lines went back: it moves with the fix.)
      rec("⭐⭐ the answer says AAA's core went back into state 1 though CCC keeps it (linesPutBack)",
        JSON.stringify(back.body.linesPutBack) === JSON.stringify([{ id: 1, owner: false, controller: false, core: true }]), back.body.linesPutBack);
      rec("⭐⭐ …and the Restore line says so, from that answer",
        note(back.body) === " State 1 went to CCC after AAA was removed, so Nova left its owner as it is and put back only AAA's core line.", note(back.body));
      const said = note({ tag: "AAA", keptChangesIn: [2, 8, 9], ownerLeftIn: [{ id: 1, owner: "CCC" }], linesLeftOut: [{ id: 350, lines: 1 }],
        linesPutBack: [{ id: 2, owner: true, controller: true, core: true }, { id: 8, owner: false, controller: false, core: true }, { id: 9, owner: true, controller: true, core: true }, { id: 1, owner: false, controller: false, core: false }] });
      rec("⭐ the Restore line's note (countryRestoreNote, the page's own) names each of them, by the lines that went back",
        said === " States 2, 9 had changed since AAA was removed, so Nova put back only AAA's owner, controller and core lines there and kept everything else as you left it."
          + " State 8 had changed since AAA was removed, so Nova put back only AAA's core line there and kept everything else as you left it."
          + " State 1 went to CCC after AAA was removed, so Nova left its owner as it is."
          + " In state 350, 1 line naming AAA inside a date or a condition was not put back: add it by hand if you want it.", said);
      rec("…and a state written since that the answer says nothing more of is said to have had AAA's own lines put back",
        note({ tag: "AAA", keptChangesIn: [4] }) === " State 4 had changed since AAA was removed, so Nova put back only AAA's own lines there and kept everything else as you left it.", note({ tag: "AAA", keptChangesIn: [4] }));
      rec("THE CONTROL: an answer with none of them adds nothing", note({ tag: "AAA", statesRestored: 2 }) === "", note({ tag: "AAA", statesRestored: 2 }));
      rec("⭐ the Restore click's line carries that note, after the held-state note and before the warning",
        /Restored \$\{r\.tag\} \(\$\{r\.statesRestored\} state\(s\)\)\.\$\{countryHeldNote\(r\)\}\$\{countryRestoreNote\(r\)\}\$\{r\.warning \? " " \+ r\.warning : ""\}/.test(P.MASKED));
    }

    console.log("\n5b. (bug pass 5) The Restore line names the lines that went back, as the file shows them");
    {
      // land to nobody; then a Save gives state 2 back to AAA by its Owner box and raises a victory point, so AAA owns it again but has no core there
      const X = world.mod("owner given back since", {});
      await remove(X, "");
      const gv = await send(newSave(), "/api/map/set-state", { stateId: 2, nameKey: "STATE_2", fields: { owner: "AAA", victoryPoints: [{ province: 2, value: 5 }] } }, X);
      const before = read(stateFile(X, "2-B.txt")) || "";
      const back = await restore(X);
      const after = read(stateFile(X, "2-B.txt")) || "";
      const cameBack = (re) => re.test(after) && !re.test(before);
      const shown = { owner: cameBack(/\towner = AAA\r?\n/), controller: cameBack(/\tcontroller = AAA\r?\n/), core: cameBack(/\tadd_core_of = AAA\r?\n/) };
      rec("THE CONTROL: the Save gave state 2 back to AAA, and Restore answered ok with state 2 written since", gv.body.ok && back.body.ok === true && JSON.stringify(back.body.keptChangesIn) === "[2]", [gv.body, back.body]);
      rec("THE CONTROL: the core is what went back: AAA owned state 2 already", shown.core && !shown.owner, { shown, before, after });
      rec("⭐⭐ the answer's linesPutBack is what the file shows went back", JSON.stringify(back.body.linesPutBack) === JSON.stringify([{ id: 2, ...shown }]), [back.body.linesPutBack, shown]);
      const say = P.runPage(["function countryRestoreNote("]).sb.countryRestoreNote(back.body);
      rec("⭐⭐ …and the Restore line does not say AAA's owner line was put back", /State 2 had changed since AAA was removed, so Nova put back only AAA's (?:controller and )?core line(?:s)? there/.test(say) && !/owner/.test(say), say);
    }

    console.log("\n6. An archive Nova 1.0.7 made (its removal left the controller line naming the country) is still known as untouched");
    {
      const X = world.mod("removed by 1.0.7", {});
      const t0 = treeOf(X);
      await remove(X, "BBB");
      // 1.0.7's removal set the owner's token alone: put back the controller line this removal handed to BBB, as 1.0.7 left it
      const p = stateFile(X, "2-B.txt"), now = read(p);
      fs.writeFileSync(p, now.replace("\tcontroller = BBB\n", "\tcontroller = AAA\n"));
      rec("THE CONTROL: the file now holds what 1.0.7's removal wrote", /owner = BBB/.test(read(p)) && /controller = AAA/.test(read(p)) && !/add_core_of = AAA/.test(read(p)), read(p));
      const back = await restore(X);
      rec("⭐⭐ the restore puts the archived block back verbatim: the mod byte for byte as before the removal, nothing named as changed since",
        back.body.ok === true && same(t0, treeOf(X)) && !back.body.keptChangesIn, [back.body, lib.written(t0, treeOf(X))]);
    }

    console.log("\n7. One transform: what Remove writes is what Restore asks — derived from map-data.js, comments masked");
    {
      const src = fs.readFileSync(path.join(__dirname, "map-data.js"), "utf8");
      const code = maskJsComments(src), lit = maskJsLiterals(src);
      const bodyOf = (name) => { const at = code.indexOf(`function ${name}(`); const span = at > 0 ? jsBodyAt(lit, at) : null; return span ? code.slice(span[0], span[1] + 1) : ""; };
      const del = bodyOf("deleteCountry"), rst = bodyOf("restoreCountry");
      rec("both bodies were found (or the checks below prove nothing)", del.length > 3000 && rst.length > 3000, { del: del.length, rst: rst.length });
      rec("⭐ Remove country's state edit is removeCountryFromStateBlock, and it keeps no owner or core regex of its own",
        /editStateBlock\(\{ modRoot, gameRoot, dependencyRoots, stateId: s\.id \}, \(block\) => \{[\s\S]{0,1500}?removeCountryFromStateBlock\(block, T, RT\)/.test(del) && !/add_core_of\\\\s\*=/.test(del), del.slice(del.indexOf("ownedStates) {"), del.indexOf("ownedStates) {") + 400));
      rec("⭐ Restore asks the same transform of the archived block, and its 1.0.7 form", /removeCountryFromStateBlock\(orig, T, RT\)/.test(rst) && /removeCountryFromStateBlock\(orig, T, RT, true\)/.test(rst));
      // (review of WTS-1) …and the owner it puts back is the start owner: never the first `owner =` it finds, which is a date's
      const back = bodyOf("putRemovedCountryBack");
      rec("⭐ Restore puts the owner back as the start owner (setOwnerInStateBlock with start: true), after the lines it put back in place",
        /putTagLinesBackInPlace\(cur, orig, left, T, RT,/.test(back) && /setOwnerInStateBlock\(b, was\.owner\.value, \{ found: \(\) => orig, start: true \}\)/.test(back), back.slice(0, 600));
    }

    // ⛔ (review of WTS-1) — THE UNDATED OWNER, NEVER A DATE'S. Vanilla's 152-Upper Austria is `owner = AUS` with a `1938.3.12 = { owner = GER
    // controller = GER add_core_of = GER }`. Removed with the land to nobody (the dialog's default) it has no undated owner left, and a Save
    // since sent Restore down the splice path, where setOwnerInStateBlock wrote the first `owner =` it found: the date's. Measured with the
    // page's requests: AUS's state left nobody's on day one, the Anschluss rewritten to AUS, the answer ok and the page's line saying AUS's
    // owner line was back. The fixtures below are shaped like the real states: Upper Austria (a blank line opens its history, a date's owner
    // of another country), Sudetenland (owner and core AFTER its victory points, a 1938.9.30 owner), Poland (its core LAST, after the
    // buildings). One Save edits each — after the owner, before it, and between the owner and the core — and the mod must hash as its twin.
    const dated = (date) => `\t\t${date} = {\n\t\t\towner = CCC\n\t\t\tcontroller = CCC\n\t\t\tadd_core_of = CCC\n\t\t}\n`;
    const head = (id, provs) => `state = {\n\tid = ${id}\n\tname = "STATE_${id}"\n\tmanpower = 1000\n\tstate_category = rural\n\tprovinces = { ${provs} }\n`;
    const upper = (ownerLine = "\t\towner = AAA\n") => head(1, "4") + `\thistory = {\n\n${ownerLine}\t\tadd_core_of = AAA\n\n\t\tvictory_points = {\n\t\t\t4 1\n\t\t}\n\n${dated("1938.3.12")}\t}\n}\n`;
    const SUDETEN = head(2, "2") + `\thistory = {\n\t\tvictory_points = {\n\t\t\t2 3\n\t\t}\n\n\t\towner = AAA\n\t\tadd_core_of = AAA\n\n\t\tbuildings = {\n\t\t\tinfrastructure = 2\n\t\t}\n\n${dated("1938.9.30")}\t}\n}\n`;
    const POLAND = head(4, "5") + `\thistory = {\n\t\towner = AAA\n\t\tvictory_points = {\n\t\t\t5 1\n\t\t}\n\t\tbuildings = {\n\t\t\tinfrastructure = 2\n\t\t}\n\t\tadd_core_of = AAA\n\t}\n}\n`;
    const shaped = { "history/states/1-A.txt": upper(), "history/states/2-B.txt": SUDETEN, "history/states/4-D.txt": POLAND };
    const undatedOwner = (text) => { const b = (md.findStateBlockById(String(text || ""), 1) || {}).block || ""; const h = md.historyHoldersAt(b); return h && h.owner ? h.owner.value : ""; };
    // one Save, its writes posted one after another as flushMapSaves posts them
    const saveShaped = async (mod) => {
      const save = newSave(), out = [];
      out.push(await send(save, "/api/map/set-state", { stateId: 1, nameKey: "STATE_1", fields: { victoryPoints: [{ province: 4, value: 5 }] } }, mod));
      out.push(await send(save, "/api/map/set-state", { stateId: 2, nameKey: "STATE_2", fields: { victoryPoints: [{ province: 2, value: 7 }] } }, mod));
      out.push(await send(save, "/api/map/set-state", { stateId: 4, nameKey: "STATE_4", fields: { buildings: { infrastructure: 4 } } }, mod));
      return out;
    };

    console.log("\n8. ⭐⭐⭐ A state with a date's owner of another country, edited since: its undated owner comes back, the date is not touched");
    for (const to of ["", "BBB"]) {
      const X = world.mod(`dated ${to || "nobody"}`, shaped), Y = world.mod(`dated twin ${to || "nobody"}`, shaped);
      const v0 = await srv.validate(X);
      const del = await remove(X, to);
      const sx = await saveShaped(X), sy = await saveShaped(Y);
      rec(`land to ${to || "nobody"}: THE CONTROL: the removal and both Saves answered ok, and the removal left state 1 ${to ? "BBB's" : "with no undated owner"}`,
        del.body.ok === true && sx.concat(sy).every((r) => r.body.ok === true) && undatedOwner(read(stateFile(X, "1-A.txt"))) === to, [del.body, sx.map((r) => r.body), read(stateFile(X, "1-A.txt"))]);
      const back = await restore(X);
      const one = read(stateFile(X, "1-A.txt")) || "";
      rec("THE CONTROL: the restore answered ok, all three states AAA's again", back.body.ok === true && back.body.statesRestored === 3, back.body);
      rec("⭐⭐⭐ state 1's UNDATED owner is AAA again", undatedOwner(one) === "AAA", one);
      rec("⭐⭐⭐ …and its 1938.3.12 block is byte for byte as written: CCC's owner, controller and core", one.includes(dated("1938.3.12")) && !/1938\.3\.12 = \{\s*owner = AAA/.test(one), one);
      rec("⭐⭐⭐ the mod hashes EXACTLY as its twin that only had the Save: each line back where it stood (owner after a blank line, after the victory points, the core after the buildings)",
        twins(treeOf(Y), treeOf(X)), { differ: twinDiff(treeOf(Y), treeOf(X)), x: one, y: read(stateFile(Y, "1-A.txt")), x2: read(stateFile(X, "2-B.txt")), x4: read(stateFile(X, "4-D.txt")) });
      rec("⭐⭐ the answer names the three states written since, and no line as left out", JSON.stringify((back.body.keptChangesIn || []).slice().sort((a, b) => a - b)) === "[1,2,4]" && !back.body.linesLeftOut && !back.body.ownerLeftIn && !back.body.failedStates, back.body);
      const v1 = await srv.validate(X);
      rec("⭐ no problem Save stops for that the map did not have before the removal", fatalIn(v1).every((r) => fatalIn(v0).includes(r)), { before: fatalIn(v0), after: fatalIn(v1) });
    }
    {
      // where the owner's line cannot go back in place (a comment shares it, so the removal left the comment), it goes first in the history:
      // still the undated one, the date untouched
      const X = world.mod("dated owner with a comment", Object.assign({}, shaped, { "history/states/1-A.txt": upper("\t\towner = AAA # the start\n") }));
      await remove(X, "");
      await send(newSave(), "/api/map/set-state", { stateId: 1, nameKey: "STATE_1", fields: { victoryPoints: [{ province: 4, value: 5 }] } }, X);
      const back = await restore(X);
      const one = read(stateFile(X, "1-A.txt")) || "";
      rec("THE CONTROL: the restore answered ok", back.body.ok === true, back.body);
      rec("⭐⭐⭐ an owner line that cannot go back where it stood still goes back UNDATED, first in the history, and the date is untouched",
        undatedOwner(one) === "AAA" && /history = \{\r?\n\t\towner = AAA\r?\n/.test(one) && one.includes(dated("1938.3.12")) && /# the start/.test(one) && /4 5/.test(one), one);
    }

    // ⛔ #a-removal-leaves-the-comments-alone (review of WTS-1) — Remove country's two raw regexes matched inside comments: vanilla's 463-Alaska
    // has `#add_core_of = USA` right above a `victory_points = {`, and removing USA took the comment's text AND its line break, so the
    // victory_points line joined the comment — its brace opened in a comment and closed in code. Map Errors went FATAL at once, and once the
    // state was saved since, Restore's splice path kept the damage.
    // (in Alaska's own order: the history first and the provinces after it, so a brace the comment swallows closes the state before them)
    const ALASKA = "state = {\n\tid = 1\n\tname = \"STATE_1\"\n\n\thistory = {\n\t\towner = AAA\n\t\tbuildings = {\n\t\t\tinfrastructure = 1\n\t\t}\n\t\t#add_core_of = AAA\n\t\tvictory_points = {\n\t\t\t4 1\n\t\t}\n\t}\n\n\tprovinces = { 4 }\n\tmanpower = 1000\n\tstate_category = rural\n}\n";
    const braces = (t) => { let d = 0; for (const c of String(t).replace(/#[^\n]*/g, "")) { if (c === "{") d++; else if (c === "}") d--; } return d; };

    console.log("\n9. ⭐⭐⭐ A commented-out line of the country's: Remove leaves the comment and the line after it as they were");
    for (const to of ["BBB", ""]) {
      const X = world.mod(`commented core ${to || "nobody"}`, { "history/states/1-A.txt": ALASKA });
      const t0 = treeOf(X), v0 = await srv.validate(X);
      const del = await remove(X, to);
      const one = read(stateFile(X, "1-A.txt")) || "";
      rec(`land to ${to || "nobody"}: THE CONTROL: the removal answered ok and took AAA's owner`, del.body.ok === true && !/^\s*owner = AAA/m.test(one), [del.body, one]);
      rec("⭐⭐⭐ the commented `#add_core_of = AAA` and the victory_points line after it are as they were", /\t\t#add_core_of = AAA\n\t\tvictory_points = \{\n\t\t\t4 1\n\t\t\}/.test(one), one);
      rec("⭐⭐ …and the file's braces still balance", braces(one) === 0, braces(one));
      const v1 = await srv.validate(X);
      rec("⭐⭐ no problem Save stops for that the map did not have before the removal", fatalIn(v1).every((r) => fatalIn(v0).includes(r)), { before: fatalIn(v0), after: fatalIn(v1) });
      const back = await restore(X);
      rec("THE CONTROL: Restore with nothing done since leaves the mod byte for byte as before the removal", back.body.ok === true && same(t0, treeOf(X)) && !back.body.keptChangesIn, [back.body, lib.written(t0, treeOf(X))]);
    }
    {
      const X = world.mod("commented core edited", { "history/states/1-A.txt": ALASKA }), Y = world.mod("commented core twin", { "history/states/1-A.txt": ALASKA });
      await remove(X, "BBB");
      for (const m of [X, Y]) await send(newSave(), "/api/map/set-state", { stateId: 1, nameKey: "STATE_1", fields: { manpower: 4242 } }, m);
      const back = await restore(X);
      rec("⭐⭐ …and saved since, Restore gives it back with the edit and nothing else: the mod hashes as its twin", back.body.ok === true && twins(treeOf(Y), treeOf(X)), { back: back.body, differ: twinDiff(treeOf(Y), treeOf(X)), x: read(stateFile(X, "1-A.txt")) });
    }

    console.log("\n10. An archive Nova 1.0.7 made of such a state (its raw removal broke the comment) is still known as untouched, and Restore repairs it");
    {
      const X = world.mod("commented core by 1.0.7", { "history/states/1-A.txt": ALASKA });
      const t0 = treeOf(X);
      await remove(X, "BBB");
      // what 1.0.6 and 1.0.7 wrote: the first owner outside comments set to BBB, then every `add_core_of = AAA` removed RAW — the comment's
      // text and its line break with it
      const by107 = ALASKA.replace(/((?:^|[^A-Za-z0-9_])owner\s*=\s*)AAA/, "$1BBB").replace(/[ \t]*add_core_of\s*=\s*AAA\b[ \t]*\r?\n?/ig, "");
      fs.writeFileSync(stateFile(X, "1-A.txt"), by107);
      rec("THE CONTROL: the file now holds what 1.0.7's removal wrote: the victory_points line pulled into the comment, the braces unbalanced",
        /\t\t#\t\tvictory_points = \{/.test(read(stateFile(X, "1-A.txt"))) && braces(read(stateFile(X, "1-A.txt"))) !== 0, read(stateFile(X, "1-A.txt")));
      const back = await restore(X);
      rec("⭐⭐ Restore puts the archived block back verbatim: the mod byte for byte as before the removal, the comment and its braces whole",
        back.body.ok === true && same(t0, treeOf(X)) && !back.body.keptChangesIn, [back.body, lib.written(t0, treeOf(X)), read(stateFile(X, "1-A.txt"))]);
    }
  } catch (e) {
    rec("harness threw: " + (e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : e), false);
  } finally {
    if (srv) srv.close();
    world.cleanup();
    try { fs.rmSync(SANDBOX, { recursive: true, force: true }); } catch (_) {}
    console.log(`\n=== Restore country keeps what was written since the removal: ${checks} checks, ${fails.length} failed ===`);
    fails.forEach((f) => console.log("   FAILED: " + f));
    process.exitCode = fails.length ? 1 : 0;
  }
})();
