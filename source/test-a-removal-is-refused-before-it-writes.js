// 🏳 Remove country is refused before it writes when a file it must change is read-only, and a removal a write stops part-way says what
// it already did. ⛔ #a-removal-is-refused-before-it-writes (bug pass 5, MW-2)
//
// THE DEFECT (reproduced with the page's own requests on a copy of Hearts of Minecraft): with history/states/113-State_113.txt read-only,
// Remove SN7 (land to nobody) answered 400 "Couldn't write 113-State_113.txt — the file is read-only or in use by another program.
// Nothing was changed. … try again." But deleteCountry had already written its archive and edited 104-State_104.txt: SN7's owner and core
// lines were gone, and SN7 was on the restorable list with 4 states. The retry the message asked for set that archive aside and archived
// SN7 again with 3 states, so Restore brought back 113, 48 and 90 and left 104 with no owner and no core, saying nothing.
//
// THE FIX (map-data.js deleteCountry):
//   · before the archive or any file is written, each state file of the mod's own whose block the removal changes, and each history file
//     of the mod's own its stub goes over, is asked (fs.accessSync W_OK sees Windows' read-only flag); a read-only one refuses the
//     removal by name, and "Nothing was changed" is true (sections 1 and 2);
//   · a write that still fails part-way (a file another program has open passes that check) answers what was already done: the file it
//     stopped at, the states that already lost the country, and that it is on the restorable list, to Restore before trying again — never
//     "Nothing was changed" (section 3);
//   · a write that fails before anything in the mod was written puts the archive back as it was: this removal's set aside in replaced/
//     (never deleted), an earlier removal back where Restore reads it, so "Nothing was changed" is true there too (section 4);
//   · the page reads the removed list again after a failed Remove, so the Restore the answer asks for is there (section 0);
//   · stopped after a history stub only, the answer's capitalised first clause no longer starts with the stub's path ("History/countries/
//     QQQ - Qland.txt already holds…", a folder no mod has): "Nova's empty placeholder is already in history/countries/…" (section 4b);
//   · a removal that stopped part-way (the answer carries stoppedAt) reloads the map as a finished removal does, so the map shows the
//     states that already lost the country; the dialog closes and the answer is alerted whole as a stop. A refused Remove (nothing
//     written) still leaves the map alone and the dialog open (section 0b, with the page's own handler; section 3 runs it on the real
//     stopped answer). #a-stopped-removal-shows-what-it-wrote
//
// Driven through the request the page sends — Remove { modPath, tag, reassignTo }, Restore { modPath, tag } and the removed list
// (public/map.js) — over testlib-two-layer-map.js's small game, with the mod owning its three state files; hashing the whole mod.
// A file another program has open is stood in for by safe-write's own write gate (configure({ assertWritable })), which sets the
// read-only flag on a later file as the removal's first write goes through, so safeModWrite's own refusal is what stops it.
// Back-out controls: without the check, section 1 fails (104's shape: the first state written, the archive listed, "Nothing was changed"
// said); without the part-way answer, section 3 fails ("Nothing was changed" passed up, no states named); without the put-back, section
// 4 fails (the second removal listed with no states, the first one set aside); without the refresh, section 0 fails; without the
// stopped-part-way reload, section 0b and section 3's page check fail (no reload, the dialog left open, "Remove failed:" alerted).
// Binds port 0 only; every write is inside this test's own temp folders.
// Run: node run-tests.js test-a-removal-is-refused-before-it-writes
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
// every folder Nova could write into is this test's own, set before server.js loads (it reads them as it loads)
const SANDBOX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-removal-refused-sandbox-"));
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

// The small game: AAA owns states 1, 2 and 3; each country has its history file in the game. The mods below own the three state files.
const world = lib.makeWorld("removal-refused");
const stateText = (id, provs, owner) => `state = {\n\tid = ${id}\n\tname = "STATE_${id}"\n\tmanpower = 1000\n\tstate_category = rural\n\tprovinces = { ${provs} }\n`
  + `\thistory = {\n\t\towner = ${owner}\n\t\tadd_core_of = ${owner}\n\t}\n}\n`;
const STATES = { "history/states/1-A.txt": stateText(1, "4", "AAA"), "history/states/2-B.txt": stateText(2, "2 5", "AAA"), "history/states/3-C.txt": stateText(3, "3", "AAA") };
lib.write(world.GAME, {
  ...STATES,
  "history/countries/AAA - Aland.txt": "capital = 2\n", "history/countries/BBB - Bland.txt": "capital = 3\n",
});
const { createApp } = require("./server.js");
const md = require("./map-data.js");
const safeWrite = require("./safe-write.js");

const tree = (d) => lib.tree(d);
const same = (a, b) => JSON.stringify(lib.written(a, b)) === "[]";
const readOnlyFiles = [];
const setReadOnly = (p) => { fs.chmodSync(p, 0o444); readOnlyFiles.push(p); };
const clearReadOnly = (p) => { try { fs.chmodSync(p, 0o666); } catch (_) {} };
const backups = () => { try { return fs.readdirSync(safeWrite.BACKUP_DIR).length; } catch (_) { return 0; } };
const storeHas = (mod, rel) => fs.existsSync(path.join(md.removedCountriesDir(mod), ...rel.split("/")));
const inReplaced = (mod) => { try { return fs.readdirSync(path.join(md.removedCountriesDir(mod), "replaced")); } catch (_) { return []; } };
/** The state files the removal edits, in the order it edits them: the states the model gives AAA, as deleteCountry reads them. */
const editOrder = (mod) => md.buildMapModel({ modRoot: mod, gameRoot: world.GAME, dependencyRoots: [] }).states
  .filter((s) => String(s.owner || "").toUpperCase() === "AAA").map((s) => ({ id: s.id, file: Object.keys(STATES).find((k) => new RegExp(`^history/states/${s.id}-`).test(k)) }));

(async () => {
  let srv = null;
  try {
    console.log("0. What the page sends, and what it does after a failed Remove");
    {
      const M = P.MASKED;
      rec("Remove country: POST /api/map/delete-country { modPath, tag, reassignTo }", /fetch\("\/api\/map\/delete-country", \{ method: "POST", headers: \{ "Content-Type": "application\/json" \}, body: JSON\.stringify\(\{ modPath: modPath\(\), tag, reassignTo \}\) \}\)/.test(M));
      rec("Restore: POST /api/map/restore-country { modPath, tag }", /fetch\("\/api\/map\/restore-country", \{ method: "POST", headers: \{ "Content-Type": "application\/json" \}, body: JSON\.stringify\(\{ modPath: modPath\(\), tag \}\) \}\)/.test(M));
      rec("…and the removed list: GET /api/map/removed-countries?modPath", /fetch\(`\/api\/map\/removed-countries\?modPath=\$\{encodeURIComponent\(modPath\(\)\)\}`\)/.test(M));
      rec("⭐ a failed Remove alerts its answer and reads the removed list again, in the same dialog",
        /if \(!r \|\| !r\.ok\) \{ nbAlert\("Remove failed: " \+ \(\(r && r\.error\) \|\| "unknown"\)\); btn\.disabled = false; btn\.textContent = "Remove country"; refreshRemoved\(\); return; \}/.test(M));
      rec("…and refreshRemoved is the dialog's own list reader (declared inside openCountriesModal)",
        (() => { const s = M.indexOf("function openCountriesModal("); const e = M.indexOf("\n  }\n", s); const r = M.indexOf("async function refreshRemoved(", s); return s > 0 && r > s && r < e; })());
    }
    // ⛔ #a-stopped-removal-shows-what-it-wrote — the dialog's Remove click, run as the page's own code (testlib-map-page lifts
    // openCountriesModal out of public/map.js) on a given answer: what it alerts, whether the dialog closes, how often it reads the
    // restorable list, whether it reloads the map and with which line, and whether Remove is offered again.
    const clickRemove = async (answer) => {
      const els = {}, alerts = [], reloads = [], lists = [], removed = [];
      const $ = (id) => els[id] || (els[id] = P.element());
      const doc = { getElementById: $, createElement: (t) => P.element(t), body: { appendChild() {}, removeChild: (x) => removed.push(x) },
        addEventListener() {}, removeEventListener() {} };
      const fetchStub = async (url, opts) => {
        if (opts && opts.method === "POST") return { json: async () => answer };
        lists.push(String(url));
        return { json: async () => ({ countries: [] }) };
      };
      const { sb } = P.runPage(["function openCountriesModal("], {
        $, document: doc, fetch: fetchStub, nbAlert: (m, t) => alerts.push({ m: String(m), t }), modPath: () => "C:/mods/probe",
        model: { states: [{ id: 1, owner: "AAA" }, { id: 2, owner: "AAA" }, { id: 3, owner: "BBB" }], countryColors: { AAA: [1, 2, 3], BBB: [4, 5, 6] } },
        reloadAfterImmediateWrite: async (line, opts) => { reloads.push({ line: String(line), opts }); },
      });
      sb.openCountriesModal();
      await P.settle(20);
      $("ccRemoveTag").value = "AAA";
      $("ccReassign").value = "";
      await $("ccRemoveBtn").listeners.click[0]();
      await P.settle(20);
      return { alerts, reloads, listReads: lists.length, closed: removed.length > 0, offeredAgain: els.ccRemoveBtn.disabled === false };
    };

    console.log("\n0b. ⭐⭐⭐ The dialog's Remove, run as the page's code: a removal that stopped part-way reloads the map, as a finished one does");
    {
      const STOPPED = { ok: false, tag: "AAA", reassignedTo: null, stoppedAt: "history/states/3-C.txt", statesChanged: 2, capitalRemoved: false,
        error: "Nova stopped part-way through removing AAA, at history/states/3-C.txt: Couldn't write 3-C.txt — the file is read-only or in use by another program. States 1 and 2 have already lost AAA. AAA is on the restorable list: Restore it in 🏳 Manage countries before you try again." };
      const s = await clickRemove(STOPPED);
      rec("⭐⭐⭐ stopped part-way: the map is read again, through the check a Save ends with, with the answer as its line",
        s.reloads.length === 1 && s.reloads[0].line === "✗ " + STOPPED.error && !!s.reloads[0].opts && s.reloads[0].opts.afterSave === true, s.reloads);
      rec("⭐⭐ …the dialog closes, so Remove is not offered again for the country the answer says to Restore first", s.closed && !s.offeredAgain, s);
      rec("⭐ …and the answer is alerted whole, titled as a stop", s.alerts.length === 1 && s.alerts[0].m === STOPPED.error && s.alerts[0].t === "Remove stopped part-way", s.alerts);
      const REFUSED = { ok: false, readOnly: ["history/states/3-C.txt"],
        error: "history/states/3-C.txt is read-only, and removing AAA would change it. Nothing was changed. Untick Read-only in the file's Properties (right-click it in File Explorer) and try again." };
      const f = await clickRemove(REFUSED);
      rec("THE CONTROL: a removal refused before it wrote reloads nothing, stays in its dialog with Remove offered, and reads the list again",
        f.reloads.length === 0 && !f.closed && f.offeredAgain && f.listReads === 2 && f.alerts.length === 1 && f.alerts[0].m === "Remove failed: " + REFUSED.error, f);
      const DONE = { ok: true, tag: "AAA", reassignedTo: null, statesChanged: 3, capitalRemoved: true, snapshot: "AAA.json" };
      const d = await clickRemove(DONE);
      rec("THE CONTROL: a finished removal closes the dialog and reloads the map with its line, as before",
        d.closed && d.reloads.length === 1 && d.reloads[0].line.startsWith("Removed AAA (3 state(s)).") && d.reloads[0].opts.afterSave === true && d.alerts.length === 0, d);
    }

    srv = await lib.startServer(createApp);
    const send = (ep, body, mod) => fetch(`${srv.base}${ep}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({}, body, { modPath: mod })),
    }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));
    const remove = (mod) => send("/api/map/delete-country", { tag: "AAA", reassignTo: "" }, mod);
    const restore = (mod) => send("/api/map/restore-country", { tag: "AAA" }, mod);
    const removedList = (mod) => fetch(`${srv.base}/api/map/removed-countries?modPath=${encodeURIComponent(mod)}`).then((r) => r.json()).then((d) => ((d && d.countries) || []).map((c) => ({ tag: c.tag, stateCount: c.stateCount, when: c.when })));

    console.log("\n1. ⭐⭐⭐ A state file of the mod's own is read-only: the removal is refused by name before anything is written");
    {
      const X = world.mod("one state read-only", STATES);
      const order = editOrder(X);
      rec("THE CONTROL: the removal edits all three states, the read-only one last", order.length === 3 && order.every((o) => o.file), order);
      const last = order[order.length - 1];
      const ro = path.join(X, ...last.file.split("/"));
      const t0 = tree(X);
      const b0 = backups();
      setReadOnly(ro);
      const r = await remove(X);
      const err = String((r.body && r.body.error) || "");
      rec("⭐⭐⭐ the removal is refused (400, ok:false), naming the file and saying it is read-only",
        r.status === 400 && r.body.ok === false && err.startsWith(`${last.file} is read-only, and removing AAA would change it. Nothing was changed.`) && /Untick Read-only/.test(err), r.body);
      rec("⭐⭐⭐ …and nothing was changed: the mod is byte for byte as it was", same(t0, tree(X)), lib.written(t0, tree(X)));
      rec("⭐⭐⭐ …AAA is not on the restorable list, and the store holds no archive of it", (await removedList(X)).length === 0 && !storeHas(X, "AAA.json") && inReplaced(X).length === 0, await removedList(X));
      rec("⭐ …and no backup was taken", backups() === b0, { before: b0, after: backups() });
      clearReadOnly(ro);
      const r2 = await remove(X);
      rec("THE CONTROL: once the flag is cleared, Remove takes all three states", r2.body.ok === true && r2.body.statesChanged === 3, r2.body);
      const back = await restore(X);
      rec("⭐⭐ …and Restore brings the mod back byte for byte", back.body.ok === true && back.body.statesRestored === 3 && same(t0, tree(X)), [back.body, lib.written(t0, tree(X))]);

      const Y = world.mod("two states read-only", STATES);
      const y0 = tree(Y);
      for (const o of order.slice(0, 2)) setReadOnly(path.join(Y, ...o.file.split("/")));
      const ry = await remove(Y);
      rec("⭐ two read-only files are both named, and nothing was changed",
        ry.status === 400 && String(ry.body.error || "").startsWith(`${order[0].file}, ${order[1].file} are read-only, and removing AAA would change them. Nothing was changed.`) && same(y0, tree(Y)) && (await removedList(Y)).length === 0, ry.body);
      for (const o of order.slice(0, 2)) clearReadOnly(path.join(Y, ...o.file.split("/")));
    }

    console.log("\n2. ⭐⭐ The mod's own history file is read-only: refused by name, nothing changed");
    {
      const HIST = "history/countries/AAA - Aland.txt";
      const X = world.mod("history read-only", { ...STATES, [HIST]: "capital = 2\nset_research_slots = 3\n" });
      const t0 = tree(X);
      const ro = path.join(X, ...HIST.split("/"));
      setReadOnly(ro);
      const r = await remove(X);
      rec("⭐⭐ refused, naming the history file", r.status === 400 && String(r.body.error || "").startsWith(`${HIST} is read-only, and removing AAA would change it. Nothing was changed.`), r.body);
      rec("⭐⭐ …the mod byte for byte as it was, and nothing on the restorable list", same(t0, tree(X)) && (await removedList(X)).length === 0 && !storeHas(X, "AAA.json"), lib.written(t0, tree(X)));
      clearReadOnly(ro);
      // a read-only file the removal does not write refuses nothing: another country's history in the mod
      const OTHER = "history/countries/BBB - Bland.txt";
      const Z = world.mod("another country's file read-only", { ...STATES, [OTHER]: "capital = 3\n" });
      const other = path.join(Z, ...OTHER.split("/"));
      setReadOnly(other);
      const z0 = tree(Z);
      const rz = await remove(Z);
      rec("THE CONTROL: a read-only file the removal does not write (BBB's history) does not stop it, and stays as it was",
        rz.body.ok === true && rz.body.statesChanged === 3 && z0[OTHER] === tree(Z)[OTHER], rz.body);
      clearReadOnly(other);
    }

    // ── from here a hook stands in for a file another program holds: safe-write's write gate, which server.js also sets, is replaced ──
    const flipAt = (whenWriting, thenReadOnly) => {
      let done = false;
      safeWrite.configure({ assertWritable: (p) => { if (!done && path.resolve(p) === path.resolve(whenWriting)) { done = true; setReadOnly(thenReadOnly); } } });
    };
    const noHook = () => safeWrite.configure({ assertWritable: () => {} });

    console.log("\n3. ⭐⭐⭐ A write that fails part-way (the file was writable when asked) says what was already done, never 'Nothing was changed'");
    {
      const X = world.mod("held part-way", STATES);
      const order = editOrder(X);
      const first = path.join(X, ...order[0].file.split("/")), last = path.join(X, ...order[2].file.split("/"));
      const t0 = tree(X);
      flipAt(first, last);
      const r = await remove(X);
      noHook();
      const err = String((r.body && r.body.error) || "");
      rec("THE CONTROL: the removal got past the check and stopped at the third state's file (400, ok:false)", r.status === 400 && r.body.ok === false && r.body.stoppedAt === order[2].file, r.body);
      rec("⭐⭐⭐ the answer never says 'Nothing was changed'", !/Nothing was changed/i.test(err), err);
      rec("⭐⭐⭐ …it names the file it stopped at and why", err.startsWith(`Nova stopped part-way through removing AAA, at ${order[2].file}: Couldn't write ${path.basename(order[2].file)} — the file is read-only or in use by another program.`), err);
      rec("⭐⭐⭐ …the states that already lost AAA, by id", err.includes(`States ${order[0].id} and ${order[1].id} have already lost AAA.`), err);
      rec("⭐⭐⭐ …and that AAA is on the restorable list, to Restore before trying again", err.endsWith("AAA is on the restorable list: Restore it in 🏳 Manage countries before you try again."), err);
      const changed = lib.written(t0, tree(X));
      rec("THE CONTROL: those two state files are what changed, and only they", JSON.stringify(changed) === JSON.stringify([order[0].file, order[1].file].sort()), changed);
      const listed = await removedList(X);
      rec("⭐⭐ AAA IS on the restorable list, with all three states", listed.length === 1 && listed[0].tag === "AAA" && listed[0].stateCount === 3, listed);
      // ⛔ #a-stopped-removal-shows-what-it-wrote — the page's own Remove click on this very answer: the map is read again
      const pg = await clickRemove(r.body);
      rec("⭐⭐⭐ the page, given this answer, closes the dialog and reloads the map with it", pg.closed && pg.reloads.length === 1 && pg.reloads[0].line === "✗ " + err, pg);
      clearReadOnly(last);
      const back = await restore(X);
      rec("⭐⭐⭐ Restore, as the answer says, brings the mod back byte for byte", back.body.ok === true && same(t0, tree(X)), [back.body, lib.written(t0, tree(X))]);
      rec("…and AAA is off the list", (await removedList(X)).length === 0, await removedList(X));
    }

    console.log("\n4. ⭐⭐ A write that fails before anything in the mod was written puts the archive back: 'Nothing was changed' is true");
    {
      const X = world.mod("held at once", STATES);
      const t0 = tree(X);
      const first = await remove(X);
      rec("THE CONTROL: a first removal of AAA takes its three states", first.body.ok === true && first.body.statesChanged === 3, first.body);
      const t1 = tree(X);
      const was = await removedList(X);
      // a second removal: AAA holds no state now, and its history in the mod is the first removal's stub — the one file this writes
      const stub = path.join(X, "history", "countries", "AAA - Aland.txt");
      flipAt(stub, stub);
      const r = await remove(X);
      noHook();
      const err = String((r.body && r.body.error) || "");
      rec("THE CONTROL: the second removal was stopped at its one write (400, ok:false)", r.status === 400 && r.body.ok === false, r.body);
      rec("⭐⭐ …it says Nothing was changed, and that is true: the mod byte for byte as after the first removal",
        /^Couldn't write AAA - Aland\.txt — the file is read-only or in use by another program\. Nothing was changed\./.test(err) && same(t1, tree(X)), [err, lib.written(t1, tree(X))]);
      const now = await removedList(X);
      rec("⭐⭐⭐ the restorable list is as it was: the FIRST removal, its three states, under its own time",
        now.length === 1 && was.length === 1 && now[0].stateCount === 3 && now[0].when === was[0].when, { was, now });
      rec("⭐ …and the second one's archive is set aside in replaced/, not deleted", inReplaced(X).filter((n) => /^AAA-.+-not-removed\.json$/.test(n)).length === 1, inReplaced(X));
      clearReadOnly(stub);
      const back = await restore(X);
      rec("⭐⭐⭐ Restore brings back all three states and the history: the mod byte for byte as before any removal",
        back.body.ok === true && back.body.statesRestored === 3 && same(t0, tree(X)), [back.body, lib.written(t0, tree(X))]);
    }

    console.log("\n4b. ⭐ Stopped after a history stub only: the answer's sentence does not start with a capitalised path");
    {
      // a country with no state of its own and two history files in the mod: the first stub lands, the second write is stopped.
      // The answer capitalised its first clause, which was then the stub's path: "History/countries/QQQ - Qland.txt already holds…",
      // a folder no mod has. (Review of the map group's MW-2, probeC.)
      const H1 = "history/countries/QQQ - Qland.txt", H2 = "history/countries/QQQ.txt";
      const X = world.mod("held after a stub", { ...STATES, [H1]: "capital = 2\nset_research_slots = 3\n", [H2]: "set_stability = 0.5\n" });
      const t0 = tree(X);
      const abs = [H1, H2].map((h) => path.resolve(X, ...h.split("/")));
      let firstWritten = "";
      safeWrite.configure({ assertWritable: (p) => {
        const r = path.resolve(p);
        if (!firstWritten && abs.includes(r)) { firstWritten = r; setReadOnly(abs.find((a) => a !== r)); }
      } });
      const r = await send("/api/map/delete-country", { tag: "QQQ", reassignTo: "" }, X);
      noHook();
      const err = String((r.body && r.body.error) || "");
      const stubbed = firstWritten ? `history/countries/${path.basename(firstWritten)}` : "?";
      const stopped = [H1, H2].find((h) => h !== stubbed);
      rec("THE CONTROL: the removal stopped at the second history file, after the first stub landed and no state changed",
        r.status === 400 && r.body.stoppedAt === stopped && r.body.statesChanged === 0 && JSON.stringify(lib.written(t0, tree(X))) === JSON.stringify([stubbed]), [r.body, lib.written(t0, tree(X))]);
      rec("⭐⭐ the answer says where the placeholder is without starting a sentence with its path",
        err.includes(`removing QQQ, at ${stopped}: Couldn't write ${path.basename(stopped)} — the file is read-only or in use by another program. Nova's empty placeholder is already in ${stubbed}. QQQ is on the restorable list`), err);
      rec("⭐⭐ …and no \"History/…\": the folder is history/", !/History\//.test(err), err);
      clearReadOnly(abs.find((a) => a !== firstWritten));
      const back = await send("/api/map/restore-country", { tag: "QQQ" }, X);
      rec("THE CONTROL: Restore brings the mod back byte for byte", back.body.ok === true && same(t0, tree(X)), [back.body, lib.written(t0, tree(X))]);
    }

    console.log("\n5. deleteCountry asks every file before its first write: derived from map-data.js, comments masked");
    {
      const src = fs.readFileSync(path.join(__dirname, "map-data.js"), "utf8");
      const code = maskJsComments(src), lit = maskJsLiterals(src);
      const at = code.indexOf("function deleteCountry(");
      const span = at > 0 ? jsBodyAt(lit, at) : null;
      const body = span ? code.slice(span[0], span[1] + 1) : "";
      rec("deleteCountry's body was found (or the checks below prove nothing)", body.length > 3000, body.length);
      const ask = body.indexOf("fs.accessSync("), archive = body.indexOf("fs.writeFileSync(path.join(snapDir"), firstEdit = body.indexOf("editStateBlock(");
      rec("⭐ the W_OK check comes before the archive is written and before the first edit", ask > 0 && archive > ask && firstEdit > ask, { ask, archive, firstEdit });
      rec("⭐ …and every edit and stub write is inside the try whose catch answers part-way", /try \{[\s\S]*editStateBlock\([\s\S]*safeModWrite\(path\.join\(modCountryDir, h\.file\), stub, "map-deleteCountry"\)[\s\S]*\} catch \(e\) \{\s*return stoppedPartWay\(e\);\s*\}/.test(body));
    }
  } catch (e) {
    rec("harness threw: " + (e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : e), false);
  } finally {
    try { safeWrite.configure({ assertWritable: () => {} }); } catch (_) {}
    for (const p of readOnlyFiles) clearReadOnly(p);
    if (srv) srv.close();
    world.cleanup();
    try { fs.rmSync(SANDBOX, { recursive: true, force: true }); } catch (_) {}
    console.log(`\n=== Remove country is refused before it writes: ${checks} checks, ${fails.length} failed ===`);
    fails.forEach((f) => console.log("   FAILED: " + f));
    process.exitCode = fails.length ? 1 : 0;
  }
})();
