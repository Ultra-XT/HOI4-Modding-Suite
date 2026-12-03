// A country removed with 🏳 Manage countries follows its mod to another folder: at the new path Restore lists it and brings it back, a
// copy of the folder lists it too, and removing it again while the stub of its first removal is still in force archives the country,
// not the stub.
// ⛔ #a-removed-country-follows-its-mod (1.0.8)
//
// THE DEFECT (1.0.7, driven on this fixture). Remove country keeps its archive in Nova's store for the mod,
// ~/.nova/removed_countries/<folder>_<sha1 of the PATH> (map-data.js removedCountriesDir, _novaModScopedDir), and that key must not
// change: every store already on disk would vanish. So:
//   (1) after the mod's folder was moved, the restorable list was [] while the archive sat under the old key, and Generate land, which
//       reads the same list, no longer kept the country removed (test-a-generated-world-leaves-a-removed-country-removed.js, (h));
//   (2) a copy of the folder listed nothing either;
//   (3) a country removed again while the stub of its first removal was still in force (given land back by a paint, which leaves its
//       history files alone) had the first archive set aside in replaced/, where the list does not look, and the new archive's history
//       was the stub: Restore answered ok and brought back "# BBB removed by Nova Modding Suite on …", with no capital. (Auto-fix and Set
//       capital, once the paint is saved, and 1.0.7's Generate land over a moved mod write a capital line into the stub; such a file is
//       the country's history now, and is archived as is.)
//
// THE FIX (map-data.js). What travels with the mod is the stub deleteCountry writes over each of the country's history files, whose
// first line names the removal exactly: its tag and the archive's `when`. listRemovedCountries finds a removal its own store does not
// hold by that pair, in any of Nova's removal stores (another folder's <TAG>.json, one set aside in replaced/, one retired in
// restored/), for a stub still in force: a file of nothing but comments. restoreCountry COPIES that archive into this mod's own store
// and restores from the copy, so the archive it found stays where it is, whole. deleteCountry, given a stub in force, archives the
// history, capital and name the stub's removal archived, in place of the stub. The store key is unchanged.
//   …and (7) that copy leaves the archive live in the store of the folder the removal was made in, so with the mod back in that folder
// (moved back, or a copy that restored it put in its place) a country that stands again was listed, and Restore put its old state
// blocks back over what was written since. An archive whose removal no history file of the mod names any more, and whose twin is retired
// in another store's restored/, is neither listed nor restored again (removalRestoredElsewhere); when the stub names a later removal made
// elsewhere, that one is listed and restored, and the archive kept here is set aside in replaced/.
//
// In-process on map-data.js; binds no port. Every folder Nova keeps anything in is this test's own temp folder.
"use strict";

require("./testlib-own-app-data.js");   // first: Nova's app data (the backups safeModWrite takes) is a temp folder of this process's own
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-removed-follows-"));
for (const d of ["home", "hoi4-user", "Documents", "mods", "game"]) fs.mkdirSync(path.join(ROOT, d), { recursive: true });
process.env.NOVA_HOME_DIR = path.join(ROOT, "home");
process.env.HOI4_USER_DIR = path.join(ROOT, "hoi4-user");
process.env.NOVA_DOCUMENTS_DIR = path.join(ROOT, "Documents");
process.env.HOI4_MODS_ROOT = path.join(ROOT, "mods");
process.env.NOVA_TEST_GAME_DETECTION = "off";
delete process.env.HOI4_ROOT;
const md = require("./map-data.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700)));
  if (!ok) fails.push(label);
};

// ── the fixture: three one-state countries on a four-province map the mod owns whole ──────────────────────────────────────────────
const GAME = path.join(ROOT, "game");   // an empty game: the mod replaces everything it loads
const mk = (p, c) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, c); return p; };
const bmp24 = (width, height, pixelFn) => {
  const rowSize = (width * 3 + 3) & ~3, imageSize = rowSize * height, buf = Buffer.alloc(54 + imageSize);
  buf.write("BM", 0, "ascii"); buf.writeUInt32LE(54 + imageSize, 2); buf.writeUInt32LE(54, 10); buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(width, 18); buf.writeInt32LE(height, 22); buf.writeUInt16LE(1, 26); buf.writeUInt16LE(24, 28); buf.writeUInt32LE(0, 30); buf.writeUInt32LE(imageSize, 34);
  for (let y = 0; y < height; y++) { let off = 54 + (height - 1 - y) * rowSize; for (let x = 0; x < width; x++) { const [r, g, b] = pixelFn(x, y); buf[off++] = b; buf[off++] = g; buf[off++] = r; } }
  return buf;
};
const STRIPE = [[200, 0, 0], [0, 200, 0], [0, 0, 200], [200, 200, 0]];
const st = (id, provs, owner) => `state = {\n\tid = ${id}\n\tname = "STATE_${id}"\n\tstate_category = rural\n\tprovinces = { ${provs} }\n\thistory = {\n\t\towner = ${owner}\n\t\tadd_core_of = ${owner}\n\t\tvictory_points = { ${provs.split(" ")[0]} 1 }\n\t}\n}\n`;
const CAPITAL = { AAA: 1, BBB: 2, CCC: 3 };
function buildMod(name) {
  const dir = path.join(ROOT, "mods", name);
  mk(path.join(dir, "descriptor.mod"), `name="${name}"\nreplace_path="history/states"\nreplace_path="history/countries"\nreplace_path="map"\n`);
  mk(path.join(dir, "map", "provinces.bmp"), bmp24(64, 16, (x) => STRIPE[Math.floor(x / 16)]));
  mk(path.join(dir, "map", "definition.csv"), ["0;0;0;0;land;false;unknown;0;", "1;200;0;0;land;false;plains;3;", "2;0;200;0;land;false;plains;3;", "3;0;0;200;land;false;plains;3;", "4;200;200;0;land;false;plains;3;"].join("\r\n") + "\r\n");
  mk(path.join(dir, "map", "buildings.txt"), "1;arms_factory;8.00;9.60;8.00;0.00;0\n");
  mk(path.join(dir, "history", "states", "1-Alpha.txt"), st(1, "1 2", "AAA"));
  mk(path.join(dir, "history", "states", "2-Beta.txt"), st(2, "3", "BBB"));
  mk(path.join(dir, "history", "states", "3-Gamma.txt"), st(3, "4", "CCC"));
  mk(path.join(dir, "common", "country_tags", "00_countries.txt"), 'AAA = "countries/A.txt"\nBBB = "countries/B.txt"\nCCC = "countries/C.txt"\n');
  for (const t of Object.keys(CAPITAL)) mk(path.join(dir, "history", "countries", `${t} - ${t}land.txt`), `capital = ${CAPITAL[t]}\nset_politics = { ruling_party = neutrality }\n`);
  return dir;
}

const read = (p) => { try { return fs.readFileSync(p, "utf8"); } catch (_) { return ""; } };
const bytes = (p) => { try { return fs.readFileSync(p); } catch (_) { return null; } };
const same = (a, b) => !!a && !!b && Buffer.compare(a, b) === 0;
const samePath = (a, b) => !!a && !!b && path.resolve(String(a)).toLowerCase() === path.resolve(String(b)).toLowerCase();
const store = (mod) => md.removedCountriesDir(mod);
const listed = (mod) => md.listRemovedCountries({ modRoot: mod });
const tags = (mod) => JSON.stringify(listed(mod).map((c) => c.tag).sort());
const row = (mod, t) => listed(mod).find((c) => c.tag === t) || null;
const hist = (mod, t = "BBB") => path.join(mod, "history", "countries", `${t} - ${t}land.txt`);
const ownerOf = (mod, file) => (/owner\s*=\s*(\w+)/.exec(read(path.join(mod, "history", "states", file))) || [])[1] || "";
// The archives in one of a store's folders: Nova's own names only (every archive Nova keeps there is a .json, and its readers take
// nothing else). The on-access scanner on this machine (tree() in testlib-two-layer-map.js describes it) sometimes leaves a
// short-lived "<NAME>.JSON.tmp" beside a file just renamed in or out; a bare listing counted it, and 7e failed about once in a hundred
// runs (measured 2026-11-28; the name was gone when the folder was read again a moment later). Such a name also sorts ahead of its archive.
const archivesIn = (dir) => { try { return fs.readdirSync(dir).filter((n) => /\.json$/i.test(n)).sort(); } catch (_) { return []; } };
const restoredIn = (mod) => archivesIn(path.join(store(mod), "restored"));
const isStub = (text) => /^# BBB removed by Nova Modding Suite on \S+\.\r?$/m.test(text);
const hasCapital2 = (text) => /^capital = 2\r?$/m.test(text);
const remove = (mod, tag = "BBB") => md.deleteCountry({ modRoot: mod, gameRoot: GAME, dependencyRoots: [], tag, reassignTo: "" });
const restore = (mod, tag = "BBB") => md.restoreCountry({ modRoot: mod, gameRoot: GAME, dependencyRoots: [], tag });
const moveTo = (from, rel) => { const to = path.join(ROOT, "mods", ...rel.split("/")); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.renameSync(from, to); return to; };

try {
  console.log("1. ⛔ The mod's folder MOVED after a country was removed: the new path lists it");
  const A = buildMod("moved_mod");
  const d = remove(A);
  rec("the fixture: BBB removed at the folder it was removed in, its stub written, one state changed", d.ok === true && d.statesChanged === 1 && isStub(read(hist(A))), d);
  // the store is this test's own (NOVA_HOME_DIR above), never a real ~/.nova: stop before anything else is written
  if (!path.resolve(store(A)).toLowerCase().startsWith(path.resolve(ROOT).toLowerCase() + path.sep)) throw new Error("the removal store is not this test's own: " + store(A));
  const archiveA = path.join(store(A), "BBB.json"), archiveBytes = bytes(archiveA);
  rec("CONTROL: there it is listed from its own store (no foundElsewhere)", tags(A) === '["BBB"]' && row(A, "BBB").foundElsewhere === undefined, listed(A));
  const A2 = moveTo(A, "moved/moved_mod");
  rec("the fixture: the new path has a store key of its own, which holds nothing", !samePath(store(A2), store(A)) && !fs.existsSync(store(A2)), { old: store(A), now: store(A2) });
  const r2 = row(A2, "BBB");
  rec("⭐⭐⭐ the restorable list at the new path names BBB", tags(A2) === '["BBB"]', listed(A2));
  rec("⭐⭐ …found again by its stub: the archive that removal made, its time and its state", !!r2 && samePath(r2.foundElsewhere, archiveA)
    && r2.when === JSON.parse(archiveBytes.toString("utf8")).when && r2.stateCount === 1 && r2.name === "BBBland", r2);
  rec("⭐⭐ …and reading the list wrote nothing: no store at the new path, the archive byte for byte as it was", !fs.existsSync(store(A2)) && same(bytes(archiveA), archiveBytes));

  console.log("\n2. ⛔ Restore at the new path brings it back from a COPY: the archive it was found as stays where it is, whole");
  const rr = restore(A2);
  rec("the restore answers ok, 1 state restored", rr.ok === true && rr.statesRestored === 1 && !rr.failedStates, rr);
  rec("⭐⭐⭐ BBB's own history is back: capital = 2", hasCapital2(read(hist(A2))) && !isStub(read(hist(A2))), read(hist(A2)).slice(0, 160));
  rec("⭐⭐ …and state 2 is BBB's again", ownerOf(A2, "2-Beta.txt") === "BBB", ownerOf(A2, "2-Beta.txt"));
  rec("⭐⭐⭐ the archive it was found as is still there, byte for byte (copied, never moved)", same(bytes(archiveA), archiveBytes));
  const kept = restoredIn(A2);
  rec("⭐⭐ …and the copy it restored from is retired into restored/ in the new path's own store, byte for byte",
    kept.length === 1 && kept[0].startsWith("BBB-") && same(bytes(path.join(store(A2), "restored", kept[0])), archiveBytes), kept);
  rec("…the answer says where it was found", samePath(rr.foundElsewhere, archiveA), rr.foundElsewhere);
  rec("…and BBB is off the list at the new path", tags(A2) === "[]", listed(A2));

  console.log("\n3. ⛔ A COPY of the folder, the original kept: both list it, and a restore in the copy leaves the original's archive alone");
  const C = buildMod("copied_mod");
  const dc = remove(C);
  rec("the fixture: BBB removed in the original", dc.ok === true && dc.statesChanged === 1, dc);
  const archiveC = path.join(store(C), "BBB.json"), archiveCBytes = bytes(archiveC);
  const C2 = path.join(ROOT, "mods", "copied_mod_copy");
  fs.cpSync(C, C2, { recursive: true });
  const C3 = path.join(ROOT, "mods", "copied_mod_second_copy");
  fs.cpSync(C, C3, { recursive: true });
  rec("⭐⭐⭐ the copy lists BBB, found by its stub", tags(C2) === '["BBB"]' && samePath(row(C2, "BBB").foundElsewhere, archiveC), listed(C2));
  rec("⭐ …and the original still lists it as its own", tags(C) === '["BBB"]' && row(C, "BBB").foundElsewhere === undefined, listed(C));
  const rc = restore(C2);
  rec("the restore in the copy answers ok, 1 state restored", rc.ok === true && rc.statesRestored === 1, rc);
  rec("⭐⭐⭐ the copy has BBB's history back: capital = 2", hasCapital2(read(hist(C2))), read(hist(C2)).slice(0, 160));
  rec("⭐⭐⭐ …and the original's archive is where it was, byte for byte", same(bytes(archiveC), archiveCBytes));
  rec("⭐⭐ …the original still lists BBB, its stub untouched", tags(C) === '["BBB"]' && isStub(read(hist(C))), listed(C));
  const ro = restore(C);
  rec("⭐⭐ …and restores it from its own archive", ro.ok === true && ro.statesRestored === 1 && ro.foundElsewhere === undefined && hasCapital2(read(hist(C))), ro);
  // the original's archive is retired into its restored/ now; a second copy, made before, still holds the stub
  const retired = restoredIn(C).map((f) => path.join(store(C), "restored", f));
  rec("the fixture: the original's archive is retired into its own restored/, byte for byte", retired.length === 1 && same(bytes(retired[0]), archiveCBytes), restoredIn(C));
  // (found in the original's restored/ or the first copy's, whichever store sorts first: both hold that removal's archive, byte for byte)
  const r3row = row(C3, "BBB");
  rec("⭐⭐⭐ a second copy still lists BBB, found in a restored/ folder, the removal's archive byte for byte", tags(C3) === '["BBB"]' && !!r3row
    && /\/restored\//.test(String(r3row.foundElsewhere)) && same(bytes(r3row.foundElsewhere), archiveCBytes), listed(C3));
  const r3 = restore(C3);
  rec("⭐⭐ …restores it, capital = 2", r3.ok === true && r3.statesRestored === 1 && hasCapital2(read(hist(C3))), r3);
  rec("⭐⭐ …and the original's retired archive stays where it is, byte for byte", same(bytes(retired[0]), archiveCBytes) && restoredIn(C).length === 1, restoredIn(C));

  console.log("\n4. ⛔ Removed AGAIN at its own path while the stub of the first removal is still in force: the country is archived, not the stub");
  const R = buildMod("removed_twice");
  const d1 = remove(R);
  rec("the fixture: a first removal", d1.ok === true && d1.statesChanged === 1, d1);
  const first = bytes(path.join(store(R), "BBB.json"));
  // BBB is given state 2 back by hand (a paint does the same: it leaves the history files alone)
  fs.writeFileSync(path.join(R, "history", "states", "2-Beta.txt"), st(2, "3", "BBB"));
  rec("the fixture: BBB owns state 2 again, and its history file is still the stub", ownerOf(R, "2-Beta.txt") === "BBB" && isStub(read(hist(R))));
  const d2 = remove(R);
  rec("the second removal answers ok, and sets the first archive aside, byte for byte", d2.ok === true && d2.statesChanged === 1 && !!d2.earlierSetAside && same(bytes(d2.earlierSetAside), first), d2);
  let second = null; try { second = JSON.parse(read(path.join(store(R), "BBB.json"))); } catch (_) { second = null; }
  const sh = (second && second.countryHistory) || [];
  rec("⭐⭐⭐ the new archive holds BBB's history, capital = 2, not the stub", sh.length === 1 && hasCapital2(sh[0].content) && !isStub(sh[0].content) && sh[0].file === "BBB - BBBland.txt", sh);
  rec("⭐⭐ …with its capital and name", !!second && second.capital === 2 && second.name === "BBBland", second && { capital: second.capital, name: second.name });
  rec("⭐ …and the answer says whose history it carried: the first archive, where it is now", samePath(d2.historyFrom, d2.earlierSetAside), { historyFrom: d2.historyFrom, aside: d2.earlierSetAside });
  const r4 = restore(R);
  rec("the restore answers ok, 1 state restored", r4.ok === true && r4.statesRestored === 1, r4);
  rec("⭐⭐⭐ Restore brings back BBB's history, capital = 2", hasCapital2(read(hist(R))) && !isStub(read(hist(R))), read(hist(R)).slice(0, 160));
  rec("⭐⭐ …with state 2 BBB's", ownerOf(R, "2-Beta.txt") === "BBB", ownerOf(R, "2-Beta.txt"));
  rec("…BBB is off the list", tags(R) === "[]", listed(R));
  rec("…and the first archive is still kept under replaced/, byte for byte", same(bytes(d2.earlierSetAside), first));

  console.log("\n5. ⛔ What 1.0.7 left after a second removal and a Restore: the first archive set aside, its stub back in force, nothing listed");
  const L = buildMod("left_by_an_older_nova");
  const dl = remove(L);
  rec("the fixture: a removal", dl.ok === true, dl);
  // 1.0.7's second removal set the first archive aside in replaced/, and its Restore wrote back the stub the second archive held: the
  // stub of the FIRST removal in force, its archive in replaced/, and nothing at <TAG>.json
  fs.mkdirSync(path.join(store(L), "replaced"), { recursive: true });
  const aside = path.join(store(L), "replaced", "BBB-2026-11-26T23-55-55-549Z.json");
  fs.renameSync(path.join(store(L), "BBB.json"), aside);
  const asideBytes = bytes(aside);
  rec("⭐⭐⭐ the list names BBB again, found in replaced/", tags(L) === '["BBB"]' && samePath(row(L, "BBB").foundElsewhere, aside), listed(L));
  const rl = restore(L);
  rec("⭐⭐⭐ Restore brings back BBB's history, capital = 2", rl.ok === true && hasCapital2(read(hist(L))) && ownerOf(L, "2-Beta.txt") === "BBB", { rl, hist: read(hist(L)).slice(0, 120) });
  rec("⭐⭐ …and the archive set aside is still there, byte for byte", same(bytes(aside), asideBytes));

  console.log("\n6. ⭐⭐ Never a row the stub does not name");
  const D = buildMod("decoys");
  const db = remove(D), dcc = remove(D, "CCC");
  rec("the fixture: BBB and CCC removed", db.ok === true && dcc.ok === true && tags(D) === '["BBB","CCC"]', listed(D));
  const D2 = moveTo(D, "moved/decoys");
  rec("the fixture: after a move both are found again", tags(D2) === '["BBB","CCC"]', listed(D2));
  // CCC's stub edited into a country again (a capital line under the comments), and BBB's stub naming a removal at another time
  fs.appendFileSync(hist(D2, "CCC"), "capital = 3\n");
  fs.writeFileSync(hist(D2), read(hist(D2)).replace(/ on \S+\.(\r?\n)/, " on 2020-01-01T00:00:00.000Z.$1"));
  rec("⭐⭐⭐ a stub a capital was written into since is not listed (the country stands again), nor one naming a removal no archive holds",
    tags(D2) === "[]", listed(D2));
  const N = buildMod("never_removed");
  rec("CONTROL: a mod nothing was removed from lists nothing", tags(N) === "[]", listed(N));
  rec("CONTROL: …and a Restore there finds nothing to restore, and writes nothing", restore(N).ok === false && !fs.existsSync(store(N)), restore(N));

  console.log("\n7. ⛔ Restored THROUGH ANOTHER FOLDER, the mod then back in the folder it was removed in: the country stands, so it is not listed");
  const state2 = (mod) => read(path.join(mod, "history", "states", "2-Beta.txt"));
  const town = st(2, "3", "BBB").replace("state_category = rural", "state_category = town");
  // 7a. moved away, restored there, moved back
  const B = buildMod("restored_away");
  rec("the fixture: BBB removed", remove(B).ok === true);
  const archiveB = path.join(store(B), "BBB.json"), archiveBBytes = bytes(archiveB);
  const B2 = moveTo(B, "away/restored_away");
  const rb = restore(B2);
  rec("the fixture: moved away and restored there, from the removal found again", rb.ok === true && rb.statesRestored === 1 && samePath(rb.foundElsewhere, archiveB), rb);
  fs.writeFileSync(path.join(B2, "history", "states", "2-Beta.txt"), town);   // an edit made after the restore
  const Bback = moveTo(B2, "restored_away");
  const histB = bytes(hist(Bback));
  rec("the fixture: back in the folder it was removed in, BBB stands (capital = 2, state 2 BBB's), and that folder's store still holds the removal's archive",
    samePath(Bback, B) && hasCapital2(read(hist(Bback))) && ownerOf(Bback, "2-Beta.txt") === "BBB" && same(bytes(archiveB), archiveBBytes));
  rec("⭐⭐⭐ the restorable list there names nothing", tags(Bback) === "[]", listed(Bback));
  const rbb = restore(Bback);
  rec("⭐⭐⭐ a Restore there is refused: it was restored already, through another folder", rbb.ok === false && /restored already, through another folder/.test(String(rbb.error)), rbb);
  rec("⭐⭐⭐ …and changes nothing: state 2 keeps the edit made since, and the history and the archive are byte for byte as they were",
    /state_category = town/.test(state2(Bback)) && same(bytes(hist(Bback)), histB) && same(bytes(archiveB), archiveBBytes) && restoredIn(Bback).length === 0,
    { state2: state2(Bback).slice(0, 120), restored: restoredIn(Bback) });

  // 7b. a copy beside it restored BBB, and the copy was put in the original's place (the original kept under another name)
  const K = buildMod("restored_in_a_copy");
  rec("the fixture: BBB removed", remove(K).ok === true);
  const archiveK = path.join(store(K), "BBB.json"), archiveKBytes = bytes(archiveK);
  const K2 = path.join(ROOT, "mods", "restored_in_a_copy_copy");
  fs.cpSync(K, K2, { recursive: true });
  rec("the fixture: the copy restores BBB", restore(K2).ok === true && hasCapital2(read(hist(K2))));
  const Kold = moveTo(K, "restored_in_a_copy_original");
  const Kback = moveTo(K2, "restored_in_a_copy");
  rec("⭐⭐⭐ the copy in the original's place lists nothing", samePath(Kback, K) && tags(Kback) === "[]", listed(Kback));
  const rkb = restore(Kback);
  rec("⭐⭐ …and a Restore there is refused, the archive byte for byte as it was", rkb.ok === false && same(bytes(archiveK), archiveKBytes), rkb);
  rec("CONTROL: the original, its stub still in force, still lists BBB in the folder it was moved to", tags(Kold) === '["BBB"]' && isStub(read(hist(Kold))), listed(Kold));

  // 7c. moved away, restored there, edited and removed AGAIN there, moved back: the stub names the later removal
  const E = buildMod("removed_again_away");
  rec("the fixture: BBB removed", remove(E).ok === true);
  const archiveE = path.join(store(E), "BBB.json"), archiveEBytes = bytes(archiveE);
  const E2 = moveTo(E, "away/removed_again_away");
  rec("the fixture: moved away and restored there", restore(E2).ok === true);
  fs.writeFileSync(path.join(E2, "history", "states", "2-Beta.txt"), town);
  const e2 = remove(E2);
  const laterE = path.join(store(E2), "BBB.json"), laterBytes = bytes(laterE);
  let laterWhen = ""; try { laterWhen = JSON.parse(read(laterE)).when; } catch (_) { laterWhen = ""; }
  const Eback = moveTo(E2, "removed_again_away");
  rec("the fixture: back in the first folder, its stub names the later removal, and that folder's store still holds the first",
    e2.ok === true && !!laterWhen && samePath(Eback, E) && read(hist(Eback)).includes(`# BBB removed by Nova Modding Suite on ${laterWhen}.`) && same(bytes(archiveE), archiveEBytes), { e2, laterWhen });
  const re7 = row(Eback, "BBB");
  rec("⭐⭐⭐ the list names BBB once: the LATER removal, found in the store of the folder it was made in",
    tags(Eback) === '["BBB"]' && !!re7 && re7.when === laterWhen && samePath(re7.foundElsewhere, laterE), listed(Eback));
  const rE = restore(Eback);
  rec("the restore answers ok, 1 state restored", rE.ok === true && rE.statesRestored === 1 && !rE.failedStates, rE);
  rec("⭐⭐⭐ …from the later removal: state 2 is BBB's as it stood when removed again (town), and the history has capital = 2",
    ownerOf(Eback, "2-Beta.txt") === "BBB" && /state_category = town/.test(state2(Eback)) && hasCapital2(read(hist(Eback))) && !isStub(read(hist(Eback))),
    { state2: state2(Eback).slice(0, 120), hist: read(hist(Eback)).slice(0, 80) });
  rec("⭐⭐ the archive that folder kept for the first removal is set aside in its replaced/, byte for byte",
    !!rE.earlierSetAside && /\/replaced\//.test(rE.earlierSetAside) && same(bytes(rE.earlierSetAside), archiveEBytes) && !fs.existsSync(archiveE), rE.earlierSetAside);
  rec("⭐⭐ …the later removal's archive is where it was, byte for byte, and the copy restored from is retired in this folder's restored/",
    same(bytes(laterE), laterBytes) && restoredIn(Eback).length === 1 && same(bytes(path.join(store(Eback), "restored", restoredIn(Eback)[0])), laterBytes), restoredIn(Eback));
  rec("…and BBB is off the list", tags(Eback) === "[]", listed(Eback));

  // 7e. the same, but the later removal cannot be copied in: what was set aside goes back under its own name, and nothing is changed
  const G = buildMod("copy_fails");
  rec("the fixture: BBB removed", remove(G).ok === true);
  const archiveG = path.join(store(G), "BBB.json"), archiveGBytes = bytes(archiveG);
  const G2 = moveTo(G, "away/copy_fails");
  rec("the fixture: moved away, restored there, edited and removed again there", restore(G2).ok === true
    && (fs.writeFileSync(path.join(G2, "history", "states", "2-Beta.txt"), town), remove(G2).ok === true));
  const Gback = moveTo(G2, "copy_fails");
  const histG = bytes(hist(Gback)), state2G = bytes(path.join(Gback, "history", "states", "2-Beta.txt"));
  const realCopy = fs.copyFileSync;
  let rG = null;
  fs.copyFileSync = function (from, to) {
    if (samePath(to, archiveG)) { const e = new Error("injected: no space left on the device"); e.code = "ENOSPC"; throw e; }
    return realCopy.apply(fs, arguments);
  };
  try { rG = restore(Gback); } finally { fs.copyFileSync = realCopy; }
  const asideLeft = archivesIn(path.join(store(Gback), "replaced"));
  rec("the restore answers ok:false: the later removal could not be copied in", !!rG && rG.ok === false && /could not copy it into its store/.test(String(rG.error)), rG);
  rec("⭐⭐⭐ …the archive this folder keeps is back under its own name, byte for byte, and nothing is left set aside",
    same(bytes(archiveG), archiveGBytes) && asideLeft.length === 0, { asideLeft });
  rec("⭐⭐ …the mod is as it was (the stub, state 2), and the list still names the later removal",
    same(bytes(hist(Gback)), histG) && same(bytes(path.join(Gback, "history", "states", "2-Beta.txt")), state2G) && tags(Gback) === '["BBB"]' && !!row(Gback, "BBB").foundElsewhere, listed(Gback));

  // 7d. what keeps its row, as before
  const X = buildMod("stub_written_into");
  rec("the fixture: BBB removed", remove(X).ok === true);
  const X2 = path.join(ROOT, "mods", "stub_written_into_copy");
  fs.cpSync(X, X2, { recursive: true });
  rec("the fixture: a copy restored BBB", restore(X2).ok === true);
  fs.appendFileSync(hist(X), "capital = 2\n");
  rec("⭐⭐ CONTROL: a stub still naming the removal, a line written into it since, keeps its row though a copy restored it", tags(X) === '["BBB"]', listed(X));
  const Y = buildMod("restored_by_hand");
  rec("the fixture: BBB removed", remove(Y).ok === true);
  fs.writeFileSync(hist(Y), "capital = 2\nset_politics = { ruling_party = neutrality }\n");
  rec("⭐⭐ CONTROL: a history put back by hand, with no restore of that removal anywhere, keeps its row", tags(Y) === '["BBB"]', listed(Y));
  const Z = buildMod("no_history");
  fs.unlinkSync(hist(Z, "CCC"));   // a file of this test's own fixture
  const dz = remove(Z, "CCC");
  const twinDir = path.join(store(path.join(ROOT, "mods", "another_folder")), "restored");
  fs.mkdirSync(twinDir, { recursive: true });
  fs.copyFileSync(path.join(store(Z), "CCC.json"), path.join(twinDir, "CCC-2026-11-28T00-00-00-000Z.json"));
  rec("⭐⭐ CONTROL: a removal that wrote no stub (the country had no history file) keeps its row, though its twin is retired in another store",
    dz.ok === true && dz.capitalRemoved === false && tags(Z) === '["CCC"]', { dz, listed: listed(Z) });
} catch (e) {
  console.error("HARNESS ERROR", e && e.stack ? e.stack.split("\n").slice(0, 10).join("\n") : e);
  fails.push("harness error");
} finally {
  try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) { /* scratch fixtures only — never a mod directory (⛔ CLAUDE.md #1) */ }
}
console.log(`\n=== a removed country follows its mod to another folder: ${checks} checks, ${fails.length} failed ===`);
if (fails.length) { fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
else if (checks < 70) { console.log("   too few checks ran"); process.exitCode = 1; }
