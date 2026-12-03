// ↩ Restore country never deletes a history file written into since the removal. ⛔ #a-restore-keeps-what-was-written-since (bug pass 4, WTS-2)
//
// THE DEFECT (reproduced with the page's own requests): Remove country writes a comment-only stub over each of the country's history
// files, so it starts landless. Country Setup knows nothing of a removed country and saves into that stub like any history file: Remove
// LUX, then Save Details with stability 55 % wrote `set_stability = 0.55` into history/countries/LUX - Luxembourg.txt. Restore LUX then
// unlinked that file unread — `else { try { fs.unlinkSync(p); } catch (_) {} }` for a file the base game ships — with no backup and no
// word: afterwards 'set_stability = 0.55' was in no file anywhere. A history file the mod itself owned was written over the same way.
//
// THE FIX. Restore reads each file first:
//   · the stub THIS removal wrote, still in force (removalNamedByStub: its tag and the archive's `when`, nothing but comments) is backed
//     up and removed, as deleteState removes a file — a Restore with nothing done since still leaves the mod byte for byte (section 1);
//   · anything else is the modder's: it leaves the mod by a MOVE into Nova's store for the mod, beside the archive this Restore retires
//     (removed_countries/restored/<TAG>-<time>-<file>), copied and compared before it goes (_moveFileOutOfMod); the answer names it
//     (historyKept: [{ file, to }]) and so does the Restore line (sections 2 and 3);
//   · a file that cannot be taken out stays where it is, whole, with no second copy left in the store; the answer names it
//     (historyStuck), the warning says so, and the removal is kept for another Restore (section 4).
//
// Driven through the requests the pages send — Remove { modPath, tag, reassignTo } and Restore { modPath, tag } (public/map.js), Country
// Setup's GET /api/history/country-details?tag&modPath and POST /api/history/save-country-details { tag, modPath, details }
// (public/country-setup.js), its body built as saveCountryDetails builds it — over testlib-two-layer-map.js's small game, hashing the
// whole mod before the removal and after the restore.
// Back-out control: the stub removal unlinking whatever the file holds (`} else if (now != null) {`, no backup) — sections 2 and 4
// fail, the saved line in no file anywhere; and a mod's own file written over unmoved (no moveOut) — section 3 fails.
// Binds port 0 only; every write is inside this test's own temp folders.
// Run: node run-tests.js test-a-restore-moves-out-a-history-written-since
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
// every folder Nova could write into is this test's own, set before server.js loads (it reads them as it loads)
const SANDBOX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-restore-history-sandbox-"));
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

// The small game: AAA owns states 1 and 2, CCC owns 3; each country has its history file in the game.
const world = lib.makeWorld("restore-history");
const stateText = (id, provs, owner) => `state = {\n\tid = ${id}\n\tname = "STATE_${id}"\n\tmanpower = 1000\n\tstate_category = rural\n\tprovinces = { ${provs} }\n`
  + `\thistory = {\n\t\towner = ${owner}\n\t\tadd_core_of = ${owner}\n\t}\n}\n`;
lib.write(world.GAME, {
  "history/states/1-A.txt": stateText(1, "4", "AAA"), "history/states/2-B.txt": stateText(2, "2 5", "AAA"), "history/states/3-C.txt": stateText(3, "3", "CCC"),
  "history/countries/AAA - Aland.txt": "capital = 2\n", "history/countries/BBB - Bland.txt": "capital = 3\n", "history/countries/CCC - Cland.txt": "capital = 3\n",
});
const { createApp } = require("./server.js");
const md = require("./map-data.js");
const { BACKUP_DIR } = require("./safe-write.js");

const HIST = "AAA - Aland.txt", REL = `history/countries/${HIST}`;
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
const readBytes = (p) => { try { return fs.readFileSync(p); } catch (_) { return null; } };
const histIn = (mod) => path.join(mod, "history", "countries", HIST);
const inside = (dir, p) => { const r = path.relative(path.resolve(dir), path.resolve(p)); return !!r && !r.startsWith("..") && !path.isAbsolute(r); };
/** Every file under `dir` whose text holds `needle`. */
const filesHolding = (dir, needle) => {
  const out = [];
  const walk = (x) => {
    // Only a file that vanished between the listing and the read is forgiven (ENOENT); any other error is the test's to see.
    let es = []; try { es = fs.readdirSync(x, { withFileTypes: true }); } catch (er) { if (er && er.code === "ENOENT") return; throw er; }
    for (const e of es) {
      const p = path.join(x, e.name);
      if (e.isDirectory()) walk(p);
      else { let t = ""; try { t = fs.readFileSync(p, "utf8"); } catch (er) { if (er && er.code === "ENOENT") continue; throw er; } if (t.includes(needle)) out.push(p); }
    }
  };
  walk(dir);
  return out;
};
/** The backups Nova made of `abs` for `reason` (safe-write's names: <time>__<reason>__<the file's path, separators as __>). */
const backupsOf = (abs, reason) => {
  const tail = "__" + path.resolve(abs).replace(/[\\/:]/g, "__");
  let names = []; try { names = fs.readdirSync(BACKUP_DIR); } catch (_) { names = []; }
  return names.filter((n) => n.includes(`__${reason}__`) && n.endsWith(tail)).map((n) => path.join(BACKUP_DIR, n));
};
/** What a file in restored/ of the mod's removal store holds, by name: the history files Restore moved out of the mod. */
const movedOut = (mod) => { let n = []; try { n = fs.readdirSync(path.join(md.removedCountriesDir(mod), "restored")); } catch (_) { n = []; } return n.filter((x) => x.endsWith(`-${HIST}`)); };

(async () => {
  let srv = null;
  const realUnlink = fs.unlinkSync;
  try {
    console.log("0. What the pages send");
    {
      const M = P.MASKED;
      rec("Remove country: POST /api/map/delete-country { modPath, tag, reassignTo }", /fetch\("\/api\/map\/delete-country", \{ method: "POST", headers: \{ "Content-Type": "application\/json" \}, body: JSON\.stringify\(\{ modPath: modPath\(\), tag, reassignTo \}\) \}\)/.test(M));
      rec("Restore: POST /api/map/restore-country { modPath, tag }", /fetch\("\/api\/map\/restore-country", \{ method: "POST", headers: \{ "Content-Type": "application\/json" \}, body: JSON\.stringify\(\{ modPath: modPath\(\), tag \}\) \}\)/.test(M));
      rec("…and the removed list: GET /api/map/removed-countries?modPath", /fetch\(`\/api\/map\/removed-countries\?modPath=\$\{encodeURIComponent\(modPath\(\)\)\}`\)/.test(M));
      const CS = maskJsComments(fs.readFileSync(path.join(__dirname, "public", "country-setup.js"), "utf8"));
      rec("Country Setup loads a country: GET /api/history/country-details?tag&modPath",
        /const qs = new URLSearchParams\(\{ tag \}\);\s*if \(mod\) qs\.set\("modPath", mod\);\s*const resp = await fetch\(`\/api\/history\/country-details\?\$\{qs\}`\);/.test(CS));
      rec("…and Save Details posts { tag, modPath, details }",
        /fetch\("\/api\/history\/save-country-details", \{\s*method: "POST",\s*headers: \{ "Content-Type": "application\/json" \},\s*body: JSON\.stringify\(\{\s*tag: selectedTag,\s*modPath: mod,\s*details\s*\}\)/.test(CS));
      // #a-rounded-stat-box-is-not-an-edit — through statPercentToSend, which also sends null for a box still showing the
      // country's own value as it was filled (test-a-rounded-stat-box-is-not-an-edit.js holds that half).
      rec("…with the stability box sent as a fraction once typed, and null while it shows a default",
        /stability: statPercentToSend\(csStability\),/.test(CS)
          && /function statPercentToSend\(el\) \{\s*if \(!el \|\| !el\.value \|\| el\.dataset\.csDefault === "1"\) return null;[^}]*return parseFloat\(el\.value\) \/ 100;\s*\}/.test(CS)
          && /researchSlots: \(csResearchSlots\.value && csResearchSlots\.dataset\.csDefault !== "1"\)/.test(CS)
          && /electionFrequency: csElectionFrequency\.value \? parseInt\(csElectionFrequency\.value\) : 48/.test(CS));
    }
    srv = await lib.startServer(createApp);
    const send = (ep, body, mod) => fetch(`${srv.base}${ep}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({}, body, { modPath: mod })),
    }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));
    const remove = (mod) => send("/api/map/delete-country", { tag: "AAA", reassignTo: "BBB" }, mod);
    const restore = (mod) => send("/api/map/restore-country", { tag: "AAA" }, mod);
    const removedList = (mod) => fetch(`${srv.base}/api/map/removed-countries?modPath=${encodeURIComponent(mod)}`).then((r) => r.json()).then((d) => ((d && d.countries) || []).map((c) => c.tag));
    const details = (mod) => fetch(`${srv.base}/api/history/country-details?${new URLSearchParams({ tag: "AAA", modPath: mod })}`).then((r) => r.json());
    // Save Details with the stability box typed to `pct`, the body saveCountryDetails builds after loadCountryDetails filled the panel:
    // every other stat box still showing its default (null), the politics boxes as loaded (or the panel's reset), and one popularity
    // box per ideology — the page's four fallback ones, as this small game defines none — each as loaded or 0, neutrality given the 100
    const saveDetails = async (mod, pct) => {
      const got = await details(mod);
      const d = (got && got.details) || {};
      const pol = d.politics || {}, pops = d.popularities || {};
      const body = {
        researchSlots: null, stability: pct / 100, warSupport: null, convoys: d.convoys != null ? parseInt(d.convoys, 10) : null,
        politics: { rulingParty: pol.rulingParty || "neutrality", electionsAllowed: pol.electionsAllowed || "no", lastElection: String(pol.lastElection || "").trim(),
          electionFrequency: pol.electionFrequency != null ? parseInt(pol.electionFrequency, 10) : 48 },
        popularities: { democratic: +(pops.democratic || 0), fascism: +(pops.fascism || 0), communism: +(pops.communism || 0), neutrality: pops.neutrality != null ? +pops.neutrality : 100 },
      };
      return { got, saved: await send("/api/history/save-country-details", { tag: "AAA", details: body }, mod) };
    };
    // a file another program holds open: unlinking it answers EBUSY, as Windows does
    let heldOpen = "";
    fs.unlinkSync = function (p, ...rest) {
      if (heldOpen && path.resolve(String(p)) === path.resolve(heldOpen)) { const e = new Error(`EBUSY: resource busy or locked, unlink '${p}'`); e.code = "EBUSY"; e.errno = -4082; e.syscall = "unlink"; throw e; }
      return realUnlink.call(this, p, ...rest);
    };

    console.log("\n1. THE CONTROL: Remove, then Restore with nothing done since — the stub goes, backed up, and the mod is byte for byte as before");
    {
      const mod = world.mod("control", {});
      const t0 = treeOf(mod);
      const del = await remove(mod);
      const stub = readBytes(histIn(mod));
      // the stub deleteCountry writes: comments only, the first naming the tag and the time of the removal
      const isStub = (t) => /^# AAA removed by Nova Modding Suite on \S+\.\r?$/m.test(t) && t.split(/\r?\n/).every((l) => !l.trim() || l.trim().startsWith("#"));
      rec("THE CONTROL: the removal wrote its stub over AAA's history, naming this removal", del.body.ok === true && !!stub && isStub(String(stub)), [del.body, String(stub)]);
      const back = await restore(mod);
      rec("the restore answered ok, both states back", back.body.ok === true && back.body.statesRestored === 2, back.body);
      rec("⭐⭐ the mod is byte for byte as before the removal, with no history file named as moved out", same(t0, treeOf(mod)) && !back.body.historyKept && !back.body.historyStuck && !back.body.warning, [lib.written(t0, treeOf(mod)), back.body]);
      const bk = backupsOf(histIn(mod), "map-restoreCountry");
      rec("⭐ …and the stub it took out is backed up first, byte for byte, as deleteState backs a file up", bk.length === 1 && !!stub && Buffer.compare(readBytes(bk[0]), stub) === 0, bk);
      rec("…and nothing of the history file went into the removal store", movedOut(mod).length === 0, movedOut(mod));
    }

    console.log("\n2. ⭐⭐⭐ Country Setup saved into the stub after the removal: Restore MOVES that file out of the mod, never deletes it");
    let note = null;
    {
      const X = world.mod("written since", {});
      const t0 = treeOf(X);
      await remove(X);
      const { got, saved } = await saveDetails(X, 55);
      const written = readBytes(histIn(X));
      rec("THE CONTROL: Country Setup read the stub as the mod's file, and its Save answered ok", got && got.inMod === true && saved.body.ok === true, [got, saved.body]);
      rec("THE CONTROL: …and the Save wrote set_stability = 0.55 into the stub", !!written && /set_stability = 0\.55/.test(String(written)), String(written));
      const back = await restore(X);
      const r = back.body || {};
      rec("THE CONTROL: the restore answered ok, both states back", r.ok === true && r.statesRestored === 2, r);
      const kept = Array.isArray(r.historyKept) ? r.historyKept : [];
      rec("⭐⭐⭐ the answer names the file it moved out of the mod (historyKept)", kept.length === 1 && kept[0].file === REL && typeof kept[0].to === "string", r);
      const to = kept.length ? kept[0].to : "";
      rec("⭐⭐⭐ …and the file is there, byte for byte what the Save wrote", !!to && !!written && Buffer.compare(readBytes(to) || Buffer.alloc(0), written) === 0, { to, there: String(readBytes(to)) });
      // (the sandbox holds Nova's app data and backups, the world the game, the mods and Nova's stores)
      const holding = filesHolding(SANDBOX, "set_stability = 0.55").concat(filesHolding(world.ROOT, "set_stability = 0.55")).map((p) => path.resolve(p));
      rec("⭐⭐⭐ …which is the only place 'set_stability = 0.55' is now: not lost, and not left in the mod",
        !!to && holding.length === 1 && holding[0] === path.resolve(to), holding);
      const store = md.removedCountriesDir(X);
      rec("⭐⭐ …in Nova's store for the mod, outside the mod, beside the archive this restore retired, under the same time",
        !!to && inside(path.join(store, "restored"), to) && !inside(X, to) && !!r.archivedTo
          && path.basename(to) === path.basename(r.archivedTo).replace(/\.json$/, `-${HIST}`), { to, archivedTo: r.archivedTo });
      rec("⭐⭐⭐ the mod is byte for byte as before the removal: the game's file shows through again", same(t0, treeOf(X)) && !fs.existsSync(histIn(X)), lib.written(t0, treeOf(X)));
      const after = await details(X);
      rec("⭐⭐ …so Country Setup reads AAA's history from the game again, capital 2", after && after.inMod === false && after.details && String(after.details.capital) === "2", after);
      rec("⭐ the removal is retired: AAA is off the removed list (a .txt beside the archives does not trouble the list)", !(await removedList(X)).includes("AAA") && !md.listRemovedCountries({ modRoot: X }).some((c) => c.tag === "AAA"), await removedList(X));
      rec("…and nothing was said to go wrong", !r.historyStuck && !r.warning && !r.failedStates, r);
      note = r;
    }

    console.log("\n3. ⭐⭐⭐ A history file the mod owned, written into since: the original goes back and the Save's file is moved out first");
    {
      const own = "capital = 1\nset_research_slots = 3\n";
      const C = world.mod("own history, nothing since", { [REL]: own });
      const c0 = treeOf(C);
      await remove(C);
      const cb = await restore(C);
      rec("THE CONTROL: with nothing done since, the mod is byte for byte as before the removal and nothing is moved out",
        cb.body.ok === true && same(c0, treeOf(C)) && !cb.body.historyKept && movedOut(C).length === 0, [cb.body, lib.written(c0, treeOf(C))]);
      const X = world.mod("own history, written since", { [REL]: own });
      const t0 = treeOf(X);
      await remove(X);
      const { saved } = await saveDetails(X, 55);
      const written = readBytes(histIn(X));
      rec("THE CONTROL: the Save wrote set_stability = 0.55 into the stub over the mod's own file", saved.body.ok === true && /set_stability = 0\.55/.test(String(written)) && /removed by Nova Modding Suite/.test(String(written)), String(written));
      const back = await restore(X);
      const r = back.body || {};
      const kept = Array.isArray(r.historyKept) ? r.historyKept : [];
      rec("⭐⭐⭐ the mod's own history is back as it was: the mod is byte for byte as before the removal", r.ok === true && same(t0, treeOf(X)) && String(readBytes(histIn(X))) === own, [r, lib.written(t0, treeOf(X)), String(readBytes(histIn(X)))]);
      rec("⭐⭐⭐ …and the file the Save wrote was moved out first, byte for byte, and named", kept.length === 1 && kept[0].file === REL
        && Buffer.compare(readBytes(kept[0].to) || Buffer.alloc(0), written) === 0 && !inside(X, kept[0].to), r);
    }

    console.log("\n4. ⭐⭐ A history file Restore cannot take out (another program has it open) stays, whole, and the removal is kept");
    {
      const X = world.mod("held open", {});
      const t0 = treeOf(X);
      await remove(X);
      await saveDetails(X, 55);
      const written = readBytes(histIn(X));
      heldOpen = histIn(X);
      const back = await restore(X);
      heldOpen = "";
      const r = back.body || {};
      rec("THE CONTROL: the restore answered ok, both states back", r.ok === true && r.statesRestored === 2, r);
      rec("⭐⭐⭐ the file is still in the mod, byte for byte what the Save wrote", !!written && Buffer.compare(readBytes(histIn(X)) || Buffer.alloc(0), written) === 0, String(readBytes(histIn(X))));
      rec("⭐⭐ …with no second copy of it left in Nova's store", movedOut(X).length === 0, movedOut(X));
      rec("⭐⭐ the answer names it (historyStuck) with the reason, and nothing as moved out",
        Array.isArray(r.historyStuck) && r.historyStuck.length === 1 && r.historyStuck[0].file === REL && /EBUSY/.test(r.historyStuck[0].error) && !r.historyKept, r);
      rec("⭐⭐ …the warning says what it left, what that means, and that the removal was kept",
        /Nova could not take history\/countries\/AAA - Aland\.txt out of your mod \(EBUSY/.test(String(r.warning || "")) && /AAA starts with what that file says, not the history it had before the removal/.test(String(r.warning || ""))
          && /KEPT so you can try again — restoring AAA again is safe/.test(String(r.warning || "")), r.warning);
      rec("⭐⭐ …and the removal is still where Restore looks", !r.archivedTo && fs.existsSync(path.join(md.removedCountriesDir(X), "AAA.json")) && (await removedList(X)).includes("AAA"), r.archivedTo);
      const again = await restore(X);
      const a = again.body || {};
      rec("⭐⭐ once the file is let go, Restore again finishes: the file moved out and named, the removal retired",
        a.ok === true && Array.isArray(a.historyKept) && a.historyKept.length === 1 && Buffer.compare(readBytes(a.historyKept[0].to) || Buffer.alloc(0), written) === 0 && !!a.archivedTo && !a.warning, a);
      rec("⭐⭐ …and the mod is byte for byte as before the removal", same(t0, treeOf(X)), lib.written(t0, treeOf(X)));

      const Y = world.mod("stub held open", {});
      const y0 = treeOf(Y);
      await remove(Y);
      const stub = readBytes(histIn(Y));
      heldOpen = histIn(Y);
      const b2 = await restore(Y);
      heldOpen = "";
      const s = b2.body || {};
      rec("⭐⭐ this removal's own stub held open: it stays, it is named, the removal kept",
        s.ok === true && Array.isArray(s.historyStuck) && s.historyStuck.length === 1 && /EBUSY/.test(s.historyStuck[0].error) && Buffer.compare(readBytes(histIn(Y)) || Buffer.alloc(0), stub) === 0
          && fs.existsSync(path.join(md.removedCountriesDir(Y), "AAA.json")) && /KEPT/.test(String(s.warning || "")), s);
      const b3 = await restore(Y);
      rec("…and Restore again takes it out, the mod byte for byte as before the removal", b3.body.ok === true && !b3.body.historyStuck && !!b3.body.archivedTo && same(y0, treeOf(Y)), [b3.body, lib.written(y0, treeOf(Y))]);
    }

    console.log("\n5. The Restore line names where the file went");
    {
      const say = P.runPage(["function countryRestoreNote("]).sb.countryRestoreNote;
      const to = note && Array.isArray(note.historyKept) && note.historyKept[0] ? note.historyKept[0].to : "C:/store/restored/AAA-t-AAA - Aland.txt";
      const said = say({ tag: "AAA", historyKept: [{ file: REL, to }] });
      rec("⭐ countryRestoreNote (the page's own) says the file was MOVED out of the mod, not deleted, and where to",
        said === ` ${REL} had been written into since AAA was removed, so Nova MOVED it out of your mod (not deleted), to ${to}: AAA starts with the history it had before the removal.`, said);
      rec("THE CONTROL: an answer with none adds nothing", say({ tag: "AAA", statesRestored: 2 }) === "", say({ tag: "AAA", statesRestored: 2 }));
      rec("…and the Restore click's line carries that note",
        /Restored \$\{r\.tag\} \(\$\{r\.statesRestored\} state\(s\)\)\.\$\{countryHeldNote\(r\)\}\$\{countryRestoreNote\(r\)\}\$\{r\.warning \? " " \+ r\.warning : ""\}/.test(P.MASKED));
    }

    console.log("\n6. Restore deletes a history file only after reading it: derived from map-data.js, comments masked");
    {
      const src = fs.readFileSync(path.join(__dirname, "map-data.js"), "utf8");
      const code = maskJsComments(src), lit = maskJsLiterals(src);
      const at = code.indexOf("function restoreCountry(");
      const span = at > 0 ? jsBodyAt(lit, at) : null;
      const body = span ? code.slice(span[0], span[1] + 1) : "";
      rec("restoreCountry's body was found (or the checks below prove nothing)", body.length > 5000, body.length);
      const unlinks = body.match(/fs\.unlinkSync\(p\)/g) || [];
      rec("⭐ it unlinks a history file in one place", unlinks.length === 1, unlinks.length);
      rec("⭐ …only for the stub this very removal wrote, and only after backing it up",
        /const ours = !!named && named\.tag === T && named\.when === snap\.when;/.test(body)
          && /\} else if \(ours\) \{\s*backupAssetBeforeOverwrite\(p, "map-restoreCountry"\);\s*try \{ fs\.unlinkSync\(p\); \}/.test(body));
      rec("⭐ …and anything else leaves the mod through _moveFileOutOfMod, into the removal store's restored/ folder",
        /_moveFileOutOfMod\(modRoot, rel, "removed_countries", \{ stamp: "restored", as: `\$\{T\}-\$\{restoreStamp\}-\$\{h\.file\}` \}\)/.test(body) && !/rmSync\(/.test(body));
    }
  } catch (e) {
    rec("harness threw: " + (e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : e), false);
  } finally {
    fs.unlinkSync = realUnlink;
    if (srv) srv.close();
    world.cleanup();
    try { fs.rmSync(SANDBOX, { recursive: true, force: true }); } catch (_) {}
    console.log(`\n=== Restore country moves out a history file written since: ${checks} checks, ${fails.length} failed ===`);
    fails.forEach((f) => console.log("   FAILED: " + f));
    process.exitCode = fails.length ? 1 : 0;
  }
})();
