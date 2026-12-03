// 🛟 Restore baseline stopped by an open file leaves nothing in the mod, and says what to do. ⛔ #a-restore-baseline-stopped-by-an-open-file
// (bug pass 4, WTS-3)
//
// THE DEFECT (reproduced by two skeptics on Windows, a PowerShell process holding map/buildings.txt open with FileShare.Read): restoreMapBaseline
// copies the baseline's folder into the mod as <dir>.nova-restoring, then renames the live folder aside. A file held open refuses that rename;
// the throw reached the catch at the end, which answered 400 {"ok":false,"error":"EPERM: operation not permitted, rename '…\map' ->
// '…\map.nova-previous'"} and left map.nova-restoring/ in the mod — a whole copy of the baseline's map folder (3.2 MB of the base game's,
// hundreds of MB on a custom map), which the next Workshop upload carries and only another Restore took out. The page said "Restore failed:
// EPERM …" and nothing of an open file, a folder left behind, or what to do.
//
// THE FIX. The swap has its own try: refused, the staged copy leaves the mod by the move a leftover takes (Nova's baseline_restores store,
// unfinished-restore/<dir>), and the answer is refused:"held" in words — the folder, that a program has a file in it open, to close it and
// Restore again, and, when it is so, that nothing in the mod was changed. A staged copy that cannot be moved out either is named where it is.
// A copy that fails part-way is taken out of the mod the same way. Nothing is ever deleted.
//
// THE FOLLOW-UPS (bug pass 5). "A program has a file in it open" alone is kept for EBUSY, the one code only an open file gives: Windows
// refuses the rename of a read-only or protected folder with the EPERM or EACCES an open file inside it also gives, so those words add "or
// the folder is read-only" (section 1 MOVED with that fix: it pinned the open-file words alone for EPERM; section 1b pins EBUSY's). And a
// copy, or a swap in, that fails while its staged copy cannot be moved out either now says where that copy is (sections 5 and 6): the
// error was thrown bare to the catch at the end, which answered it alone, and the copy left in the mod went unsaid.
// Back-out controls: `code === "EBUSY"` made `true` fails section 1, made `false` fails section 1b; `throw withStagedLeft(e)` made
// `throw e` in the copy's catch fails section 5, in the swap in's catch section 6.
//
// Driven through the page's own requests (POST /api/map/save-baseline and /api/map/restore-baseline, each { modPath }), with the one rename
// Windows refuses for an open file refused here the same way (fs.renameSync of the live folder aside throws EPERM), over
// testlib-two-layer-map.js's small game; the mod is hashed whole before and after, and the page's own helpers say the line.
// Back-out control: let the refused swap throw as before (`throw e;` ahead of the new handling) — sections 1-3 fail: the staged copy is in
// the mod, the answer is the bare EPERM.
// Binds port 0 only; every write is inside this test's own temp folders.
// Run: node run-tests.js test-a-restore-baseline-stopped-by-an-open-file
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
// every folder Nova could write into is this test's own, set before server.js loads (it reads them as it loads)
const SANDBOX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-restore-held-sandbox-"));
for (const [k, sub] of [["NOVA_APP_DATA_DIR", "appdata"], ["APPDATA", "appdata"], ["XDG_CONFIG_HOME", "appdata"], ["NOVA_HOME_DIR", "home"],
  ["HOI4_USER_DIR", "hoi4-user"], ["NOVA_DOCUMENTS_DIR", "Documents"], ["HOI4_WORKSHOP_ROOT", "workshop"]]) {
  process.env[k] = path.join(SANDBOX, sub);
  fs.mkdirSync(process.env[k], { recursive: true });
}
const lib = require("./testlib-two-layer-map.js");
const P = require("./testlib-map-page.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label);
};

const world = lib.makeWorld("restore-held");   // (sets NOVA_HOME_DIR to its own home: the baseline and Nova's stores live under it)
const { createApp } = require("./server.js");

const treeOf = (d) => {
  const out = {};
  const walk = (x) => {
    let es = []; try { es = fs.readdirSync(x, { withFileTypes: true }); } catch (_) { return; }
    for (const e of es) {
      const p = path.join(x, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (/\.tmp$/i.test(e.name)) continue;   // an on-access scanner's own "<NAME>.TXT.tmp" (testlib-two-layer-map.js's tree() tells that story)
      let bytes; try { bytes = fs.readFileSync(p); } catch (err) { if (err && err.code === "ENOENT") continue; throw err; }
      out[path.relative(d, p).replace(/\\/g, "/")] = crypto.createHash("sha1").update(bytes).digest("hex");
    }
  };
  walk(d);
  return out;
};
const same = (a, b) => JSON.stringify(lib.written(a, b)) === "[]";
const DIRS = ["map", path.join("history", "states"), path.join("history", "countries"), path.join("history", "units")];
const scratchLeft = (root) => DIRS.flatMap((d) => [".nova-restoring", ".nova-previous"].map((s) => path.join(root, d + s))).filter((p) => fs.existsSync(p));
const inside = (dir, p) => { const r = path.relative(path.resolve(dir), path.resolve(p)); return !!r && !r.startsWith("..") && !path.isAbsolute(r); };
const STORE = () => path.join(process.env.NOVA_HOME_DIR, ".nova", "baseline_restores");
/** Every folder `unfinished-restore/<dir>` under Nova's baseline_restores store for `mod`, newest last. */
const unfinished = (dir) => {
  const out = [];
  let mods = []; try { mods = fs.readdirSync(STORE()); } catch (_) { return out; }
  for (const m of mods) {
    let stamps = []; try { stamps = fs.readdirSync(path.join(STORE(), m)).sort(); } catch (_) { continue; }
    for (const s of stamps) { const p = path.join(STORE(), m, s, "unfinished-restore", dir); if (fs.existsSync(p)) out.push(p); }
  }
  return out;
};
const wait = (ms) => { const t = Date.now() + ms; while (Date.now() < t) { /* a store's stamp is per millisecond */ } };

(async () => {
  let srv = null;
  const real = { renameSync: fs.renameSync, cpSync: fs.cpSync };
  // a program holding a file in `folder` open: Windows refuses to rename the folder (EPERM), and so does this
  // (heldCode "EBUSY": what Windows answers for a file held open with no sharing at all, the one code a read-only folder never gives)
  let held = [], heldCode = "EPERM";
  const HELD_SAID = { EPERM: ["EPERM: operation not permitted", -4048], EBUSY: ["EBUSY: resource busy or locked", -4082] };
  fs.renameSync = function (from, to) {
    if (held.some((h) => path.resolve(String(from)) === path.resolve(h))) { const [said, errno] = HELD_SAID[heldCode]; const e = new Error(`${said}, rename '${from}' -> '${to}'`); e.code = heldCode; e.errno = errno; e.syscall = "rename"; throw e; }
    return real.renameSync.apply(this, arguments);
  };
  try {
    console.log("0. What the page sends");
    rec("💾 Save baseline: POST /api/map/save-baseline { modPath }", /fetch\("\/api\/map\/save-baseline", \{ method: "POST", headers: \{ "Content-Type": "application\/json" \}, body: JSON\.stringify\(\{ modPath: modPath\(\) \}\) \}\)/.test(P.MASKED));
    rec("🛟 Restore baseline: POST /api/map/restore-baseline { modPath }", /fetch\("\/api\/map\/restore-baseline", \{ method: "POST", headers: \{ "Content-Type": "application\/json" \}, body: JSON\.stringify\(\{ modPath: modPath\(\) \}\) \}\)/.test(P.MASKED));
    rec("…and an answer that changed nothing reads \"Restore failed: \" and its error",
      /if \(!r \|\| \(!r\.ok && !stopped\)\) \{\s*setStatus\("Restore failed: " \+ \(\(r && r\.error\) \|\| "unknown"\) \+ \(r \? replacedMovedNote\(r\.replacedMovedTo, r\.replacedLeftInMod, r\.leftoversMovedTo\) : ""\)\);/.test(P.MASKED));
    const page = P.runPage(["function baselineRestoreStoppedNote(", "function replacedMovedNote("]).sb;
    /** The status line the page's own 🛟 Restore handler writes for answer `r` (stopped part-way, or "Restore failed: …"). */
    const lineFor = (r) => { const stopped = r && !r.ok ? page.baselineRestoreStoppedNote(r) : ""; return stopped || ("Restore failed: " + ((r && r.error) || "unknown") + page.replacedMovedNote(r.replacedMovedTo, r.replacedLeftInMod, r.leftoversMovedTo)); };

    srv = await lib.startServer(createApp);
    const send = (ep, mod) => fetch(`${srv.base}${ep}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ modPath: mod }) })
      .then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));
    // a mod that owns its map's buildings and its states
    const files = { "map/buildings.txt": lib.BUILD.join("\n") + "\n", "map/definition.csv": lib.DEF(), ...lib.GAME_STATES };
    const edit = (mod) => fs.appendFileSync(path.join(mod, "map", "buildings.txt"), "4;air_base;192.00;9.50;155.00;0.00;0\n");

    console.log("\n1. ⭐⭐⭐ A program holds a file in map/ open: the restore stops, leaves nothing in the mod, and says what to do");
    {
      const X = world.mod("held map", files);
      const sv = await send("/api/map/save-baseline", X);
      rec("THE CONTROL: the baseline was saved, with map/ in it", sv.body.ok === true && (sv.body.dirs || []).includes("map"), sv.body);
      edit(X);
      const t0 = treeOf(X);
      held = [path.join(X, "map")];
      const rs = await send("/api/map/restore-baseline", X);
      held = [];
      const r = rs.body || {};
      rec("THE CONTROL: the restore was refused (400), as the swap was", rs.status === 400 && r.ok === false, rs);
      rec("⭐⭐⭐ no copy of the baseline's map is left in the mod: no map.nova-restoring/, nothing else", scratchLeft(X).length === 0, scratchLeft(X));
      rec("⭐⭐⭐ …the mod is byte for byte as it was before the click: the edit made since the baseline is still there", same(t0, treeOf(X)), lib.written(t0, treeOf(X)));
      const kept = unfinished("map");
      rec("⭐⭐ the staged copy went into Nova's store for the mod (unfinished-restore/map), outside the mod, whole — never deleted",
        kept.length === 1 && !inside(X, kept[0]) && same(treeOf(path.join(sv.body.baselinePath, "map")), treeOf(kept[0])), kept);
      rec("⭐⭐ the answer is refused:\"held\", naming nothing as restored or moved", r.refused === "held" && !r.restored && !r.replacedMovedTo && !r.movedAside, r);
      // (bug pass 5, MOVED with the follow-up: Windows answers EPERM for a read-only or protected folder too, so the words name both; EBUSY,
      // which only a file held open gives, keeps the open file's words alone — section 1b)
      rec("⭐⭐ …in words: the folder, that a program has a file in it open or the folder is read-only, what to do, and that nothing in the mod changed",
        r.error === "Nova could not move your mod's map/ folder aside to put the baseline's in its place (EPERM): a program has a file in it open (an editor, an image viewer, Hearts of Iron IV), or the folder is read-only. Close the program, or make the folder writable, and 🛟 Restore again. Nothing in your mod was changed.", r.error);
      const line = lineFor(r);
      rec("⭐ the page's line is \"Restore failed: \" and those words", line === "Restore failed: " + r.error, line);
      wait(5);
      const again = await send("/api/map/restore-baseline", X);
      rec("⭐⭐ once the file is let go, Restore again finishes, with no leftover of the first click to clear",
        again.body.ok === true && (again.body.restored || []).includes("map") && !again.body.leftoversMovedTo && scratchLeft(X).length === 0, again.body);
      rec("THE CONTROL: …and map/ is the baseline's now, the edit moved out of the mod into the store",
        same(treeOf(path.join(sv.body.baselinePath, "map")), treeOf(path.join(X, "map"))) && (again.body.replacedMovedTo || []).some((m) => m.dir === "map" && /4;air_base/.test(fs.readFileSync(path.join(m.to, "buildings.txt"), "utf8"))), again.body.replacedMovedTo);
    }

    console.log("\n1b. ⭐⭐ The folder is refused with EBUSY, which only a file held open gives: the words are the open file's, and only those");
    {
      const X = world.mod("busy map", files);
      const sv = await send("/api/map/save-baseline", X);
      edit(X);
      const t0 = treeOf(X);
      held = [path.join(X, "map")]; heldCode = "EBUSY";
      const rs = await send("/api/map/restore-baseline", X);
      held = []; heldCode = "EPERM";
      const r = rs.body || {};
      rec("THE CONTROL: the baseline was saved, and the restore was refused:\"held\", nothing left in the mod and nothing changed",
        sv.body.ok === true && rs.status === 400 && r.refused === "held" && scratchLeft(X).length === 0 && same(t0, treeOf(X)), { rs, left: scratchLeft(X) });
      rec("⭐⭐ the words name EBUSY and the open file alone — not a read-only folder, which never answers EBUSY",
        r.error === "Nova could not move your mod's map/ folder aside to put the baseline's in its place (EBUSY): a program has a file in it open (an editor, an image viewer, Hearts of Iron IV). Close it and 🛟 Restore again. Nothing in your mod was changed.", r.error);
    }

    console.log("\n2. ⭐⭐ The second folder is held, after map/ was put back: the words do not claim nothing changed, and the page says it stopped part-way");
    {
      const X = world.mod("held states", files);
      const sv = await send("/api/map/save-baseline", X);
      rec("THE CONTROL: the baseline was saved, with map/ and history/states/ in it", sv.body.ok === true && ["map", path.join("history", "states")].every((d) => (sv.body.dirs || []).includes(d)), sv.body);
      edit(X);
      held = [path.join(X, "history", "states")];
      const rs = await send("/api/map/restore-baseline", X);
      held = [];
      const r = rs.body || {};
      rec("THE CONTROL: refused:\"held\", with map/ already restored and its old folder moved to the store", r.ok === false && r.refused === "held" && JSON.stringify(r.restored) === '["map"]' && (r.replacedMovedTo || []).some((m) => m.dir === "map"), r);
      rec("⭐⭐⭐ no scratch folder is left in the mod", scratchLeft(X).length === 0, scratchLeft(X));
      rec("⭐⭐ the words name history/states/, and do not say nothing changed — map/ did",
        /^Nova could not move your mod's history\/states\/ folder aside to put the baseline's in its place \(EPERM\): a program has a file in it open/.test(String(r.error)) && !/Nothing in your mod was changed/.test(String(r.error)), r.error);
      const line = lineFor(r);
      rec("⭐ the page says the restore stopped part-way, with those words, and that map/ was already put back",
        line.startsWith("⚠ 🛟 Restore baseline stopped part-way: Nova could not move your mod's history/states/ folder aside") && /already put back your mod's map\//.test(line), line);
      rec("…and the staged copy of history/states is in the store", unfinished(path.join("history", "states")).length >= 1, unfinished(path.join("history", "states")));
    }

    console.log("\n3. ⭐⭐ The staged copy cannot be moved out either: it is named where it is, and the next Restore takes it");
    {
      const X = world.mod("held twice", files);
      const sv = await send("/api/map/save-baseline", X);
      edit(X);
      const t0 = treeOf(X);
      held = [path.join(X, "map"), path.join(X, "map.nova-restoring")];
      const rs = await send("/api/map/restore-baseline", X);
      held = [];
      const r = rs.body || {};
      rec("THE CONTROL: refused:\"held\"", sv.body.ok === true && r.ok === false && r.refused === "held", r);
      rec("⭐⭐ the words say the baseline's copy is still in the mod, where, and that the next Restore moves it out — not that nothing changed",
        /The baseline's copy of map\/ is still in your mod, at map\.nova-restoring\/ \(EPERM: operation not permitted, rename /.test(String(r.error)) && /the next 🛟 Restore moves it out\.$/.test(String(r.error)) && !/Nothing in your mod was changed/.test(String(r.error)), r.error);
      rec("THE CONTROL: …and it is there, the mod's own map untouched", fs.existsSync(path.join(X, "map.nova-restoring")) && JSON.stringify(lib.written(t0, treeOf(X)).filter((k) => !k.startsWith("map.nova-restoring/"))) === "[]", lib.written(t0, treeOf(X)));
      wait(5);
      const again = await send("/api/map/restore-baseline", X);
      rec("⭐⭐ the next Restore moves it out before it begins (leftoversMovedTo) and finishes",
        again.body.ok === true && (again.body.leftoversMovedTo || []).some((l) => l.was === "map.nova-restoring" && /unfinished-restore/.test(l.to)) && scratchLeft(X).length === 0, again.body);
    }

    console.log("\n4. A copy that fails part-way is taken out of the mod too");
    {
      const X = world.mod("copy fails", files);
      const sv = await send("/api/map/save-baseline", X);
      edit(X);
      const t0 = treeOf(X);
      fs.cpSync = function (from, to) {
        if (path.resolve(String(to)) === path.resolve(path.join(X, "map.nova-restoring"))) {
          fs.mkdirSync(String(to), { recursive: true });
          fs.copyFileSync(path.join(String(from), "buildings.txt"), path.join(String(to), "buildings.txt"));   // half a copy, then the disk is full
          const e = new Error("ENOSPC: no space left on device, copyfile"); e.code = "ENOSPC"; throw e;
        }
        return real.cpSync.apply(this, arguments);
      };
      const rs = await send("/api/map/restore-baseline", X);
      fs.cpSync = real.cpSync;
      rec("THE CONTROL: the restore failed on the copy", sv.body.ok === true && rs.body.ok === false && /ENOSPC/.test(String(rs.body.error)), rs.body);
      rec("⭐⭐ the half-made copy is not left in the mod, and the mod is byte for byte as it was", scratchLeft(X).length === 0 && same(t0, treeOf(X)), { left: scratchLeft(X), written: lib.written(t0, treeOf(X)) });
      rec("THE CONTROL: …and the answer does not say a copy is left in the mod, for none is", !/is still in your mod/.test(String(rs.body.error)), rs.body.error);
    }

    // (bug pass 5, a follow-up: these two threw the bare error to the catch at the end, which answered it alone — the copy left in the mod
    // went unsaid, though the next Restore did take it)
    /** The staged copy is still in `X` and nothing else of the mod changed since `t0`. */
    const onlyStagedLeft = (X, t0) => fs.existsSync(path.join(X, "map.nova-restoring")) && !fs.existsSync(path.join(X, "map.nova-previous"))
      && JSON.stringify(lib.written(t0, treeOf(X)).filter((k) => !k.startsWith("map.nova-restoring/"))) === "[]";
    const SAYS_STAGED_LEFT = /\. The baseline's copy of map\/ is still in your mod, at map\.nova-restoring\/ \(EPERM: operation not permitted, rename .*\); the next 🛟 Restore moves it out\.$/;
    const nextRestoreTakesIt = (b) => b.ok === true && (b.leftoversMovedTo || []).some((l) => l.was === "map.nova-restoring" && /unfinished-restore/.test(l.to));

    console.log("\n5. ⭐⭐ A copy that fails part-way, whose half-made copy cannot be moved out either: the answer says where it is, and the next Restore takes it");
    {
      const X = world.mod("copy fails held", files);
      const sv = await send("/api/map/save-baseline", X);
      edit(X);
      const t0 = treeOf(X);
      const stagedAt = path.join(X, "map.nova-restoring");
      fs.cpSync = function (from, to) {
        if (path.resolve(String(to)) === path.resolve(stagedAt)) {
          fs.mkdirSync(String(to), { recursive: true });
          fs.copyFileSync(path.join(String(from), "buildings.txt"), path.join(String(to), "buildings.txt"));   // half a copy, then the disk is full
          const e = new Error("ENOSPC: no space left on device, copyfile"); e.code = "ENOSPC"; throw e;
        }
        return real.cpSync.apply(this, arguments);
      };
      held = [stagedAt];
      const rs = await send("/api/map/restore-baseline", X);
      held = [];
      fs.cpSync = real.cpSync;
      const r = rs.body || {};
      rec("THE CONTROL: the restore failed on the copy, and the half-made copy is still in the mod (its move out was refused), nothing else changed",
        sv.body.ok === true && r.ok === false && /^ENOSPC: no space left on device, copyfile/.test(String(r.error)) && onlyStagedLeft(X, t0), { r, written: lib.written(t0, treeOf(X)) });
      rec("⭐⭐ the answer says the baseline's copy is still in the mod, where, why it could not be moved, and that the next Restore moves it out",
        /^ENOSPC: no space left on device, copyfile\. The baseline's copy/.test(String(r.error)) && SAYS_STAGED_LEFT.test(String(r.error)), r.error);
      const line = lineFor(r);
      rec("⭐ …and so does the page's line", line === "Restore failed: " + r.error && /is still in your mod, at map\.nova-restoring\//.test(line), line);
      wait(5);
      const again = await send("/api/map/restore-baseline", X);
      rec("THE CONTROL: the next Restore moves it out before it begins (leftoversMovedTo), and finishes", nextRestoreTakesIt(again.body) && scratchLeft(X).length === 0, again.body);
    }

    console.log("\n6. ⭐⭐ The swap in is refused, and the staged copy cannot be moved out either: the mod's folder is put back, and the answer says where the copy is");
    {
      const X = world.mod("swap in held", files);
      const sv = await send("/api/map/save-baseline", X);
      edit(X);
      const t0 = treeOf(X);
      held = [path.join(X, "map.nova-restoring")];   // the mod's map/ moves aside; the baseline's copy does not move in, nor out
      const rs = await send("/api/map/restore-baseline", X);
      held = [];
      const r = rs.body || {};
      rec("THE CONTROL: the swap in was refused, the mod's own map/ is back under its name, untouched, and the staged copy is still in the mod",
        sv.body.ok === true && r.ok === false && /^EPERM: operation not permitted, rename '[^']*map\.nova-restoring' -> '[^']*map'/.test(String(r.error)) && onlyStagedLeft(X, t0),
        { r, written: lib.written(t0, treeOf(X)) });
      rec("⭐⭐ the answer says the baseline's copy is still in the mod, where, why it could not be moved, and that the next Restore moves it out",
        SAYS_STAGED_LEFT.test(String(r.error)), r.error);
      wait(5);
      const again = await send("/api/map/restore-baseline", X);
      rec("THE CONTROL: the next Restore moves it out before it begins (leftoversMovedTo), and finishes", nextRestoreTakesIt(again.body) && scratchLeft(X).length === 0, again.body);
    }
  } catch (e) {
    rec("harness threw: " + (e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : e), false);
  } finally {
    fs.renameSync = real.renameSync;
    fs.cpSync = real.cpSync;
    if (srv) srv.close();
    world.cleanup();
    try { fs.rmSync(SANDBOX, { recursive: true, force: true }); } catch (_) {}
    console.log(`\n=== Restore baseline stopped by an open file: ${checks} checks, ${fails.length} failed ===`);
    fails.forEach((f) => console.log("   FAILED: " + f));
    process.exitCode = fails.length ? 1 : 0;
  }
})();
