// 🖌 A paint, the state panel's Owner and its "— none —" write the owner a state STARTS with: never an owner inside a date.
// ⛔ #a-dated-owner-is-not-the-start-owner (bug pass 4, the review of WTS-1: the sibling of Restore's splice)
//
// THE DEFECT. setOwnerInStateBlock wrote the first `owner =` outside comments anywhere in the block. A shipping state's first owner is its
// undated one (0 of 7,529 states across vanilla, Millennium Dawn, Road to 56, Old World Blues, Novum Vexillum and Rise of Nations have it
// otherwise), but ✖ Remove country with the land given to nobody (the dialog's default) takes the undated owner away and leaves the
// dates: vanilla's 152-Upper Austria keeps only `1938.3.12 = { owner = GER … }`. Measured with the page's own requests on a copy of the
// base game: Remove AUS, then a paint giving 152 to ITA rewrote that line to `owner = ITA` — the Anschluss gone, the state still nobody's
// on day one, the Save ok — and a paint to GER wrote nothing at all (changed:false). The panel's Owner writes through the same function,
// and its "— none —" took the 1938 owner line away instead.
//
// THE FIX. A paint (writeStateOwner) and the panel (setStateFieldsInBlock) ask for the START owner (`start: true`): the undated owner where
// there is one, wherever it stands, and a history with none gets one, first in it. "— none —" (removeOwnerFromStateBlock) takes the
// undated owner, and a history with none has nothing to take. On every other block the write is byte for byte what it was (section 4).
// Remove country's own transform keeps the old question: the first owner is the one it replaces.
//
// Driven through the requests the page sends — Remove { modPath, tag, reassignTo }, a paint's set-owner { stateId, owner } and the panel's
// set-state { stateId, nameKey, fields }, each as flushMapSaves posts it (with modPath, under the Save's X-Nova-Map-Save id) — and the
// model the page draws from (GET /api/map/model?modPath).
// Back-outs: writeStateOwner without `start` — section 1 fails; setStateFieldsInBlock without it — section 2 fails; removeOwnerFromStateBlock
// returning nothing early for a history with no undated owner — section 3 fails; setOwnerInStateBlock ignoring `start` — sections 1, 2, 5.
// Binds port 0 only; every write is inside this test's own temp folders.
// Run: node run-tests.js test-a-dated-owner-is-not-the-start-owner
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
// every folder Nova could write into is this test's own, set before server.js loads (it reads them as it loads)
const SANDBOX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-start-owner-sandbox-"));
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

// The small game: AAA owns states 1 and 2, CCC owns 3. State 1 is shaped like vanilla's 152-Upper Austria: a blank line opens its
// history, AAA's owner and core, a victory point, and a date's owner, controller and core of another country (CCC).
const world = lib.makeWorld("start-owner");
const dated = `\t\t1938.3.12 = {\n\t\t\towner = CCC\n\t\t\tcontroller = CCC\n\t\t\tadd_core_of = CCC\n\t\t}\n`;
const UPPER = `state = {\n\tid = 1\n\tname = "STATE_1"\n\tmanpower = 1000\n\tstate_category = rural\n\tprovinces = { 4 }\n`
  + `\thistory = {\n\n\t\towner = AAA\n\t\tadd_core_of = AAA\n\n\t\tvictory_points = {\n\t\t\t4 1\n\t\t}\n\n${dated}\t}\n}\n`;
const plain = (id, provs, owner) => `state = {\n\tid = ${id}\n\tname = "STATE_${id}"\n\tmanpower = 1000\n\tstate_category = rural\n\tprovinces = { ${provs} }\n`
  + `\thistory = {\n\t\towner = ${owner}\n\t\tadd_core_of = ${owner}\n\t}\n}\n`;
lib.write(world.GAME, {
  "history/states/1-A.txt": UPPER, "history/states/2-B.txt": plain(2, "2 5", "AAA"), "history/states/3-C.txt": plain(3, "3", "CCC"),
  "history/countries/AAA - Aland.txt": "capital = 2\n", "history/countries/BBB - Bland.txt": "capital = 3\n", "history/countries/CCC - Cland.txt": "capital = 3\n",
});
const { createApp } = require("./server.js");
const md = require("./map-data.js");

const read = (p) => { try { return fs.readFileSync(p, "utf8"); } catch (_) { return null; } };
const one = (mod) => read(path.join(mod, "history", "states", "1-A.txt")) || "";
const holders = (text) => md.historyHoldersAt((md.findStateBlockById(String(text || ""), 1) || {}).block || "") || {};
const undatedOwner = (text) => { const h = holders(text); return h.owner ? h.owner.value : ""; };

(async () => {
  let srv = null;
  try {
    console.log("0. What the page sends");
    {
      const M = P.MASKED;
      rec("Remove country: POST /api/map/delete-country { modPath, tag, reassignTo }", /fetch\("\/api\/map\/delete-country", \{ method: "POST", headers: \{ "Content-Type": "application\/json" \}, body: JSON\.stringify\(\{ modPath: modPath\(\), tag, reassignTo \}\) \}\)/.test(M));
      rec("a paint queues set-owner { stateId, owner }", /queueWrite\("\/api\/map\/set-owner", \{ stateId: sid, owner: tag \}/.test(M));
      rec("the state panel queues set-state { stateId, nameKey, fields }, its Owner as fields.owner, or fields.clearOwner for \"— none —\"",
        /queueWrite\("\/api\/map\/set-state", \{ stateId: sid, nameKey, fields \}\)/.test(M) && /if \(now\.owner !== shown\.owner\) \{ if \(now\.owner\) fields\.owner = now\.owner; else fields\.clearOwner = true; \}/.test(M));
      rec("…and flushMapSaves posts each with modPath, under the Save's X-Nova-Map-Save id",
        /const body = Object\.assign\(\{\}, w\.body, \{ modPath: modPath\(\) \}\);/.test(M) && /const saveHeaders = \{ "Content-Type": "application\/json", "X-Nova-Map-Save": saveRunId \};/.test(M));
    }
    srv = await lib.startServer(createApp);
    let n = 0;
    const send = (ep, body, mod, save = true) => fetch(`${srv.base}${ep}`, {
      method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, save ? { "X-Nova-Map-Save": `start${++n}${Date.now().toString(36)}` } : {}),
      body: JSON.stringify(Object.assign({}, body, { modPath: mod })),
    }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));
    const modelOwner = async (mod) => {
      const m = await fetch(`${srv.base}/api/map/model?modPath=${encodeURIComponent(mod)}`).then((r) => r.json()).catch(() => ({}));
      const s = ((m && m.states) || []).find((x) => x.id === 1);
      return s ? String(s.owner || "") : null;
    };
    /** A mod with AAA removed, its land given to nobody: state 1 is left with its 1938.3.12 block and no undated owner. */
    const removed = async (name) => {
      const mod = world.mod(name, {});
      const del = await send("/api/map/delete-country", { tag: "AAA", reassignTo: "" }, mod, false);
      return { mod, del, left: one(mod) };
    };

    console.log("\n1. ⭐⭐⭐ A paint of a state Remove country left with only a date's owner gives it an UNDATED owner, and leaves the date");
    for (const to of ["BBB", "CCC"]) {
      const { mod, del, left } = await removed(`paint ${to}`);
      rec(`paint to ${to}: THE CONTROL: the removal answered ok and left state 1 with no undated owner and its 1938.3.12 block`,
        del.body.ok === true && undatedOwner(left) === "" && left.includes(dated), [del.body, left]);
      const r = await send("/api/map/set-owner", { stateId: 1, owner: to }, mod);
      const now = one(mod);
      rec(`⭐⭐⭐ the paint answered ok and WROTE (${to === "CCC" ? "a paint to the date's own owner used to write nothing at all" : "it used to rewrite the date"})`, r.body.ok === true && r.body.changed === true, r.body);
      rec("⭐⭐⭐ state 1 starts as the paint's: an undated owner, first in its history", undatedOwner(now) === to && /history = \{\r?\n\t\towner = [A-Z]{3}\r?\n/.test(now), now);
      rec("⭐⭐⭐ …and the 1938.3.12 block is byte for byte as written, CCC's", now.includes(dated), now);
      rec("⭐⭐ …and nothing else in the file changed", now.replace(/\r\n/g, "\n") === left.replace(/\r\n/g, "\n").replace("\thistory = {\n", `\thistory = {\n\t\towner = ${to}\n`), { left, now });
      rec("⭐ the map the page draws says the state is the paint's", (await modelOwner(mod)) === to, await modelOwner(mod));
    }

    console.log("\n2. ⭐⭐⭐ The state panel's Owner on such a state: the same");
    {
      const { mod, left } = await removed("panel owner");
      const r = await send("/api/map/set-state", { stateId: 1, nameKey: "STATE_1", fields: { owner: "BBB" } }, mod);
      const now = one(mod);
      rec("THE CONTROL: the panel's Save answered ok", r.body.ok === true, r.body);
      rec("⭐⭐⭐ state 1 starts as BBB's: an undated owner, first in its history, and the 1938.3.12 block as written",
        undatedOwner(now) === "BBB" && now.includes(dated) && now.replace(/\r\n/g, "\n") === left.replace(/\r\n/g, "\n").replace("\thistory = {\n", "\thistory = {\n\t\towner = BBB\n"), { left, now });
    }

    console.log("\n3. ⭐⭐ The panel's \"— none —\" on such a state has nothing undated to take: the date's owner stays");
    {
      const { mod, left } = await removed("panel none");
      const r = await send("/api/map/set-state", { stateId: 1, nameKey: "STATE_1", fields: { clearOwner: true } }, mod);
      rec("THE CONTROL: the panel's Save answered ok", r.body.ok === true, r.body);
      rec("⭐⭐ the file is byte for byte as the removal left it: the 1938.3.12 owner line is still there", one(mod) === left && one(mod).includes(dated), { left, now: one(mod) });
    }

    console.log("\n4. THE CONTROL: on a state whose undated owner comes first (every shipping state), each write is what it always was");
    {
      const a = world.mod("normal paint", {}), b = world.mod("normal panel", {}), c = world.mod("normal none", {});
      const r1 = await send("/api/map/set-owner", { stateId: 1, owner: "BBB" }, a);
      const r2 = await send("/api/map/set-state", { stateId: 1, nameKey: "STATE_1", fields: { owner: "BBB" } }, b);
      const r3 = await send("/api/map/set-state", { stateId: 1, nameKey: "STATE_1", fields: { clearOwner: true } }, c);
      rec("all three answered ok", r1.body.ok && r2.body.ok && r3.body.ok, [r1.body, r2.body, r3.body]);
      rec("⭐⭐ a paint changes the owner's token alone", one(a) === UPPER.replace("\t\towner = AAA\n", "\t\towner = BBB\n"), one(a));
      rec("⭐⭐ the panel's Owner changes the owner's token alone", one(b) === UPPER.replace("\t\towner = AAA\n", "\t\towner = BBB\n"), one(b));
      rec("⭐⭐ the panel's \"— none —\" takes the owner's line alone, the date's untouched", one(c) === UPPER.replace("\t\towner = AAA\n", ""), one(c));
      // …and the start owner and the first owner are one and the same there: the writer with and without `start` agree
      const block = md.findStateBlockById(UPPER, 1).block;
      rec("⭐ setOwnerInStateBlock with and without `start` writes the same block there",
        md.setOwnerInStateBlock(block, "BBB", { start: true }) === md.setOwnerInStateBlock(block, "BBB"), md.setOwnerInStateBlock(block, "BBB", { start: true }));
    }

    console.log("\n5. An undated owner written AFTER a date's (no shipping file has one; a hand edit can): the paint writes the undated one");
    {
      const after = UPPER.replace(`\thistory = {\n\n\t\towner = AAA\n`, `\thistory = {\n\t\t1930.1.1 = {\n\t\t\towner = CCC\n\t\t}\n\t\towner = AAA\n`);
      const mod = world.mod("date first", { "history/states/1-A.txt": after });
      const r = await send("/api/map/set-owner", { stateId: 1, owner: "BBB" }, mod);
      rec("THE CONTROL: the fixture's first `owner =` is the date's, and the paint answered ok", /history = \{\n\t\t1930\.1\.1 = \{\n\t\t\towner = CCC/.test(after) && r.body.ok === true, r.body);
      rec("⭐⭐ the undated owner is BBB's and the 1930.1.1 date still says CCC", one(mod) === after.replace("\t\towner = AAA\n", "\t\towner = BBB\n"), one(mod));
    }

    console.log("\n6. Who asks for the start owner — derived from map-data.js, comments masked");
    {
      const src = fs.readFileSync(path.join(__dirname, "map-data.js"), "utf8");
      const code = maskJsComments(src), lit = maskJsLiterals(src);
      const bodyOf = (name) => { const at = code.indexOf(`function ${name}(`); const span = at > 0 ? jsBodyAt(lit, at) : null; return span ? code.slice(span[0], span[1] + 1) : ""; };
      const paint = bodyOf("writeStateOwner"), panel = bodyOf("setStateFieldsInBlock"), removal = bodyOf("removeCountryFromStateBlock");
      rec("the three bodies were found (or the checks below prove nothing)", paint.length > 300 && panel.length > 300 && removal.length > 300, { paint: paint.length, panel: panel.length, removal: removal.length });
      rec("⭐ a paint asks for the start owner", /setOwnerInStateBlock\(b, tag, \{ found, said, start: true \}\)/.test(paint), paint.slice(0, 900));
      rec("⭐ the panel's Owner asks for the start owner", /setOwnerInStateBlock\(b, String\(fields\.owner\)\.trim\(\), \{[^}]*start: true \}\)/.test(panel), panel.slice(0, 1200));
      rec("⭐ Remove country's transform does not: there the first owner is the one it replaces", /setOwnerInStateBlock\(block, RT\)/.test(removal) && !/start/.test(removal), removal);
    }
  } catch (e) {
    rec("harness threw: " + (e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : e), false);
  } finally {
    if (srv) srv.close();
    world.cleanup();
    try { fs.rmSync(SANDBOX, { recursive: true, force: true }); } catch (_) {}
    console.log(`\n=== A paint and the state panel write the start owner, never a date's: ${checks} checks, ${fails.length} failed ===`);
    fails.forEach((f) => console.log("   FAILED: " + f));
    process.exitCode = fails.length ? 1 : 0;
  }
})();
