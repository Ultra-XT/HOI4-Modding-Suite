// ⛔ #a-state-given-away-is-held-by-its-new-owner — A STATE GIVEN TO ANOTHER COUNTRY IS HELD BY THAT COUNTRY, NOT BY THE ONE THAT LOST IT.
//
// In state history `owner` hands a state over, owner and control, and `controller` then says who holds it (stateControllerAtDate). The base
// game's West Banat (764) writes both undated: `owner = YUG`, `controller = YUG`. Given to Hungary — the Owner box, 🖌 Paint owner / Give to,
// or ✖ Remove country Yugoslavia with its land to Hungary — the writers rewrote the owner alone: the map showed Hungary's land, Save said it
// changed, and on day one Yugoslavia held the state, an occupation nobody asked for; after Remove country, a country just removed held it.
// Map Errors and the card said nothing. Now:
//   1. a depth-0 `controller = <the old owner>` names the new owner — the token alone, its line, indent and comment as they were; a dated
//      block's controller is left as written; the Save's answer says so (`controllerFollowed`); a state given to the owner it has writes nothing;
//   2. painted away and back in one Save, the copy goes back out as before (the line went there and back with the owner);
//   3. a controller naming ANOTHER country is an occupation the author wrote, and stays (Millennium Dawn starts 225 SSU's held by SUD and 308
//      DRC's held by RWA); given to its occupier and back in one Save it ends on the text beneath again, so no copy is left;
//   3b. (review of the fix) given away and back in ONE Save, a state ends on the text the SAVE FOUND, not the text beneath the mod: a mod that
//      owns its states (replace_path), an add-on's own copy ending the occupation (comment kept), and a chain through a third country;
//   4. the state panel's Owner does the same, and its "— none —" takes the line out with the owner;
//   5. Remove country: the line names the country given the land, or goes with the owner when nobody is given it; Restore puts it back;
//   5b. (review of the fix) …and a state the removed country held WITHOUT owning it (MD's SUD in SSU's 225) is handed over the same way,
//      counted apart (heldNotOwned); Restore puts it back, or leaves one changed after the removal and names it (heldLeft);
//   6. the page: the Save line says it once per state, as the Save left it, and Remove country's line says it;
//   7. the real files, read-only, when installed: EVERY state whose history an installed map (the base game, each Workshop mod shipping
//      history/states) writes with an undated controller — found by reading the files, never listed — given away, given to its occupier,
//      given back in one Save and given to the owner it has; and Remove country on the base game's own case, with Restore.
// Driven through the endpoints with the bodies the page sends (set-owner { stateId, owner }, set-state { stateId, nameKey, fields },
// delete-country { tag, reassignTo }, restore-country { tag }, each with modPath; a Save's writes under one X-Nova-Map-Save id), on
// testlib-two-layer-map.js's small game with its state files given controller lines. Binds port 0 only; section 7 writes only into mods of
// its own under the OS temp folder, and reads the installed game and Workshop folders.
// Run: node run-tests.js test-a-state-given-away-is-held-by-its-new-owner
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
// every folder Nova could write into is this test's own, set before server.js loads (it reads them as it loads)
const SANDBOX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-held-sandbox-"));
for (const [k, sub] of [["NOVA_APP_DATA_DIR", "appdata"], ["APPDATA", "appdata"], ["XDG_CONFIG_HOME", "appdata"], ["NOVA_HOME_DIR", "home"],
  ["HOI4_USER_DIR", "hoi4-user"], ["NOVA_DOCUMENTS_DIR", "Documents"], ["HOI4_WORKSHOP_ROOT", "workshop"]]) {
  process.env[k] = path.join(SANDBOX, sub);
  fs.mkdirSync(process.env[k], { recursive: true });
}
const lib = require("./testlib-two-layer-map.js");
const T = require("./testlib-map-page.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 700)));
  if (!ok) fails.push(label);
};

// the small game, its states given who holds them: 2 held by its owner (with a comment, and a later bookmark's occupation in a dated
// block), 3 owned by AAA and held by BBB (Millennium Dawn's 225 shape), 1 with no controller line at all
const world = lib.makeWorld("given-away-held");
const S2 = "state = {\n\tid = 2\n\tname = \"STATE_2\"\n\tmanpower = 1000\n\tstate_category = rural\n\tprovinces = { 2 5 }\n\thistory = {\n\t\towner = AAA\n"
  + "\t\tcontroller = AAA # the owner holds it\n\t\tadd_core_of = AAA\n\t\t1939.1.1 = {\n\t\t\tcontroller = BBB\n\t\t}\n\t}\n}\n";
const S3 = "state = {\n\tid = 3\n\tname = \"STATE_3\"\n\tmanpower = 1000\n\tstate_category = rural\n\tprovinces = { 3 }\n\thistory = {\n\t\towner = AAA\n"
  + "\t\tset_variable = { x = 1 }\n\t\tcontroller = BBB\n\t\tadd_core_of = AAA\n\t}\n}\n";
lib.write(world.GAME, { "history/states/2-B.txt": S2, "history/states/3-C.txt": S3, "history/countries/AAA - Aland.txt": "capital = 2\n", "history/countries/BBB - Bland.txt": "capital = 1\n" });
const { createApp } = require("./server.js");
const md = require("./map-data.js");
const sw = require("./safe-write.js");
const modState = (mod, f) => path.join(mod, "history", "states", f);
const read = (p) => { try { return fs.readFileSync(p, "utf8"); } catch (_) { return null; } };
// lib.tree (every file → its sha1), without the on-access scanner's own "<NAME>.TXT.tmp" that testlib-two-layer-map.js's tree() describes:
// it appears beside a file written twice in a few milliseconds (a give-and-back does exactly that), and can be locked (EBUSY) or gone by
// the time it is read. It is not Nova's: Nova's own temporary is "<file>.tmp-<pid>-<stamp>", renamed over before the write returns.
const crypto = require("crypto");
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
const holders = (text) => {   // the depth-0 owner and last controller of a state's history, by the game's own judge and by the text
  return { owner: (/^\t\towner = (\w+)/m.exec(text || "") || [])[1] || "", controller: md.stateControllerAtDate(text || ""), at1939: md.stateControllerAtDate(text || "", "1939.1.1") };
};

(async () => {
  let srv = null;
  try {
    console.log("0. What the page sends");
    {
      const MAP = T.MASKED;
      rec("a paint: queueWrite('/api/map/set-owner', { stateId: sid, owner: tag }, …)", /queueWrite\("\/api\/map\/set-owner", \{ stateId: sid, owner: tag \}/.test(MAP));
      rec("the state panel's Owner: queueWrite('/api/map/set-state', { stateId: sid, nameKey, fields })", /queueWrite\("\/api\/map\/set-state", \{ stateId: sid, nameKey, fields \}\)/.test(MAP));
      rec("Remove country: POST /api/map/delete-country { modPath, tag, reassignTo }", /fetch\("\/api\/map\/delete-country", \{ method: "POST", headers: \{ "Content-Type": "application\/json" \}, body: JSON\.stringify\(\{ modPath: modPath\(\), tag, reassignTo \}\) \}\)/.test(MAP));
      rec("Restore: POST /api/map/restore-country { modPath, tag }", /fetch\("\/api\/map\/restore-country", \{ method: "POST", headers: \{ "Content-Type": "application\/json" \}, body: JSON\.stringify\(\{ modPath: modPath\(\), tag \}\) \}\)/.test(MAP));
    }
    srv = await lib.startServer(createApp);
    let n = 0;
    const newSave = () => `heldby${++n}${Date.now().toString(36)}`;
    const send = (save, ep, body, mod) => fetch(`${srv.base}${ep}`, {
      method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, save ? { "X-Nova-Map-Save": save } : {}),
      body: JSON.stringify(Object.assign({}, body, { modPath: mod })),
    }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));
    const paint = (save, mod, stateId, owner) => send(save, "/api/map/set-owner", { stateId, owner }, mod);
    const panel = (save, mod, stateId, fields) => send(save, "/api/map/set-state", { stateId, nameKey: `STATE_${stateId}`, fields }, mod);

    console.log("\n1. ⭐⭐⭐ A state its owner holds, given away: the controller line names the new owner");
    {
      const mod = world.mod("given away", {});
      const r = await paint(newSave(), mod, 2, "CCC");
      const t = read(modState(mod, "2-B.txt"));
      rec("(the paint is answered ok and copies 2-B.txt in)", r.status === 200 && r.body.ok && r.body.changed && !!t, r.body);
      rec("⭐⭐⭐ the file is the base game's with two tokens changed — the owner and the undated controller — its comment, indent and dated block as they were",
        t === S2.replace("\t\towner = AAA\n", "\t\towner = CCC\n").replace("\t\tcontroller = AAA # the owner holds it", "\t\tcontroller = CCC # the owner holds it"), t);
      const h = holders(t);
      rec("⭐⭐⭐ the game's own judge: CCC holds the state at the start, and the 1939 block's occupation by BBB is left as written", h.owner === "CCC" && h.controller === "CCC" && h.at1939 === "BBB", h);
      rec("⭐⭐ the answer says the controller line followed the owner, for the Save line", r.body.controllerFollowed && r.body.controllerFollowed.stateId === 2 && r.body.controllerFollowed.from === "AAA" && r.body.controllerFollowed.to === "CCC", r.body.controllerFollowed);
    }
    {
      const mod = world.mod("no controller line", {});
      const r = await paint(newSave(), mod, 1, "CCC");
      rec("THE CONTROL: a state with no controller line changes its owner alone and says nothing of a controller", r.body.ok && !r.body.controllerFollowed && /owner = CCC/.test(read(modState(mod, "1-A.txt")) || "") && !/controller/.test(read(modState(mod, "1-A.txt")) || ""), r.body);
    }
    {
      const mod = world.mod("given to its own owner", {});
      const t0 = treeOf(mod), a0 = treeOf(sw.BACKUP_DIR);
      const r = await paint(newSave(), mod, 2, "AAA");
      rec("⭐⭐ a state given to the owner it has (and holds): nothing changes, nothing is written, no backup is taken",
        r.body.ok && !r.body.changed && !r.body.controllerFollowed && JSON.stringify(lib.written(t0, treeOf(mod))) === "[]" && JSON.stringify(lib.written(a0, treeOf(sw.BACKUP_DIR))) === "[]", [r.body, lib.written(t0, treeOf(mod)), lib.written(a0, treeOf(sw.BACKUP_DIR))]);
    }

    console.log("\n2. ⭐⭐ Painted away and back in ONE Save: no copy is left");
    {
      const mod = world.mod("away and back", {});
      const t0 = treeOf(mod), save = newSave();
      const a = await paint(save, mod, 2, "CCC"), b = await paint(save, mod, 2, "AAA");
      rec("⭐⭐ both answered ok, and the mod is byte for byte as it was", a.body.ok && b.body.ok && JSON.stringify(lib.written(t0, treeOf(mod))) === "[]", [a.body, b.body, lib.written(t0, treeOf(mod))]);
    }

    console.log("\n3. ⭐⭐⭐ A state held by ANOTHER country (an occupation the author wrote) keeps its controller");
    {
      const mod = world.mod("occupied, to its occupier", {});
      const r = await paint(newSave(), mod, 3, "BBB");
      const t = read(modState(mod, "3-C.txt"));
      rec("⭐⭐ given to its occupier: only the owner changes, and the occupier now owns what it holds", t === S3.replace("\t\towner = AAA\n", "\t\towner = BBB\n") && !r.body.controllerFollowed, [t, r.body]);
    }
    {
      const mod = world.mod("occupied, to another", {});
      const r = await paint(newSave(), mod, 3, "CCC");
      const t = read(modState(mod, "3-C.txt"));
      rec("⭐⭐ given to a third country: the occupation is left as the author wrote it (BBB still holds it)", t === S3.replace("\t\towner = AAA\n", "\t\towner = CCC\n") && holders(t).controller === "BBB" && !r.body.controllerFollowed, [t, r.body]);
    }
    {
      const mod = world.mod("occupied, there and back", {});
      const t0 = treeOf(mod), save = newSave();
      const a = await paint(save, mod, 3, "BBB"), b = await paint(save, mod, 3, "AAA");
      rec("⭐⭐⭐ given to its occupier and back in ONE Save: the occupation beneath comes back and no copy is left", a.body.ok && b.body.ok && JSON.stringify(lib.written(t0, treeOf(mod))) === "[]" && !b.body.controllerFollowed, [b.body, lib.written(t0, treeOf(mod))]);
    }
    {
      const mod = world.mod("occupied, then on", {});
      await paint(newSave(), mod, 3, "BBB");
      const r = await paint(newSave(), mod, 3, "CCC");
      const t = read(modState(mod, "3-C.txt"));
      rec("⭐ given to its occupier in one Save and on to a third country in the next: the occupier gave it away, so CCC holds it", holders(t).owner === "CCC" && holders(t).controller === "CCC" && r.body.controllerFollowed && r.body.controllerFollowed.from === "BBB", [t, r.body]);
    }

    console.log("\n3b. ⭐⭐⭐ Given away and back in ONE Save, a state ends on the text the SAVE FOUND (review of the fix: it was the text beneath the mod)");
    {
      // a mod that owns its states, replace_path = "history/states" (Millennium Dawn itself, or a fork of it): nothing is beneath it
      const mod = world.mod("owns its states", { "history/states/1-A.txt": read(path.join(world.GAME, "history", "states", "1-A.txt")), "history/states/2-B.txt": S2, "history/states/3-C.txt": S3 });
      fs.appendFileSync(path.join(mod, "descriptor.mod"), 'replace_path = "history/states"\n');
      const t0 = treeOf(mod), save = newSave();
      const a = await paint(save, mod, 3, "BBB"), b = await paint(save, mod, 3, "AAA");
      rec("⭐⭐⭐ a mod's own occupied state, given to its occupier and back in one Save: byte for byte as it was, the occupation as the author wrote it",
        a.body.ok && b.body.ok && read(modState(mod, "3-C.txt")) === S3 && JSON.stringify(lib.written(t0, treeOf(mod))) === "[]" && !b.body.controllerFollowed, [a.body, b.body, read(modState(mod, "3-C.txt"))]);
      const save2 = newSave();
      const c = await panel(save2, mod, 3, { owner: "BBB" }), d = await panel(save2, mod, 3, { owner: "AAA" });
      rec("⭐⭐ …and the same through the state panel's Owner", c.body.ok && d.body.ok && read(modState(mod, "3-C.txt")) === S3, [c.body, d.body, read(modState(mod, "3-C.txt"))]);
      const e = await paint(newSave(), mod, 3, "BBB"), f = await paint(newSave(), mod, 3, "AAA");
      const t = read(modState(mod, "3-C.txt"));
      rec("⭐ …given to its occupier in one Save and back in the NEXT: what the first Save wrote is the state's text, BBB's and held by it, so the line follows the owner, and the answer says so",
        e.body.ok && holders(t).owner === "AAA" && holders(t).controller === "AAA" && f.body.controllerFollowed && f.body.controllerFollowed.from === "BBB" && f.body.controllerFollowed.to === "AAA", [t, f.body]);
    }
    {
      // an add-on's OWN copy of the state, ending the occupation beneath it: the copy's line, not the text beneath, is the one to keep
      const OWN = S3.replace("\t\tcontroller = BBB\n", "\t\tcontroller = AAA # the add-on ends the war\n");
      for (const saves of [1, 2]) {
        const mod = world.mod(`ends the war, ${saves}`, { "history/states/3-C.txt": OWN });
        const t0 = treeOf(mod);
        const s1 = newSave(), s2 = saves === 1 ? s1 : newSave();
        const a = await paint(s1, mod, 3, "BBB"), b = await paint(s2, mod, 3, "AAA");
        rec(`⭐⭐⭐ an add-on's own copy that ends the occupation (controller = AAA, and its comment), given to BBB and back in ${saves === 1 ? "one Save" : "two Saves"}: byte for byte as the add-on wrote it`,
          a.body.ok && b.body.ok && read(modState(mod, "3-C.txt")) === OWN && JSON.stringify(lib.written(t0, treeOf(mod))) === "[]", [a.body, b.body, read(modState(mod, "3-C.txt"))]);
      }
    }
    {
      // no copy in the mod: given to its occupier, passed on to a third country, and back to its owner, all in one Save
      const mod = world.mod("occupied, passed on and back", {});
      const t0 = treeOf(mod), save = newSave();
      const a = await paint(save, mod, 3, "BBB"), b = await paint(save, mod, 3, "CCC"), c = await paint(save, mod, 3, "AAA");
      rec("⭐⭐⭐ an occupied state given to its occupier, on to a third country and back to its owner in one Save: the occupation the Save found comes back, and no copy is left",
        a.body.ok && b.body.ok && c.body.ok && JSON.stringify(lib.written(t0, treeOf(mod))) === "[]", [a.body, b.body, c.body, lib.written(t0, treeOf(mod))]);
      rec("⭐ …and the last answer says the line went back to the occupier the Save found, which the page's note reads as no change",
        c.body.controllerFollowed && c.body.controllerFollowed.from === "CCC" && c.body.controllerFollowed.to === "BBB", c.body.controllerFollowed);
    }
    {
      const mod = world.mod("held by its owner, passed on and back", {});
      const t0 = treeOf(mod), save = newSave();
      const a = await paint(save, mod, 2, "CCC"), b = await paint(save, mod, 2, "DDD"), c = await paint(save, mod, 2, "AAA");
      rec("⭐⭐ a state its owner holds, passed through two countries and back in one Save: no copy is left", a.body.ok && b.body.ok && c.body.ok && JSON.stringify(lib.written(t0, treeOf(mod))) === "[]", [c.body, lib.written(t0, treeOf(mod))]);
    }

    console.log("\n4. ⭐⭐ The state panel's Owner, and its \"— none —\"");
    {
      const mod = world.mod("panel owner", {});
      const r = await panel(newSave(), mod, 2, { owner: "CCC" });
      const t = read(modState(mod, "2-B.txt"));
      rec("⭐⭐ the Owner box hands the controller line over as a paint does, and says so", holders(t).controller === "CCC" && holders(t).at1939 === "BBB" && r.body.controllerFollowed && r.body.controllerFollowed.to === "CCC", [t, r.body]);
    }
    {
      const mod = world.mod("panel none", {});
      const r = await panel(newSave(), mod, 2, { clearOwner: true });
      const t = read(modState(mod, "2-B.txt"));
      rec("⭐⭐ \"— none —\" takes the undated controller line out with the owner: the statement alone, its comment left on its line",
        t === S2.replace("\t\towner = AAA\n", "").replace("\t\tcontroller = AAA # the owner holds it", "\t\t# the owner holds it"), t);
      rec("⭐ …so nobody holds the unowned state at the start, the 1939 block's occupation still written, and the answer says so", holders(t).controller === "" && holders(t).at1939 === "BBB" && r.body.controllerFollowed && r.body.controllerFollowed.to === "", [holders(t), r.body]);
    }

    console.log("\n5. ⭐⭐⭐ Remove country, with its land given away and with nobody given it; Restore");
    {
      const mod = world.mod("remove to CCC", {});
      const t0 = treeOf(mod);
      const r = await send(null, "/api/map/delete-country", { tag: "AAA", reassignTo: "CCC" }, mod);
      const t2 = read(modState(mod, "2-B.txt")), t3 = read(modState(mod, "3-C.txt"));
      rec("(Remove country AAA, land to CCC, is answered ok)", r.status === 200 && r.body.ok, r.body);
      rec("⭐⭐⭐ the state AAA held is held by CCC, the token alone", t2 === S2.replace("\t\towner = AAA\n", "\t\towner = CCC\n").replace("\t\tcontroller = AAA # the owner holds it", "\t\tcontroller = CCC # the owner holds it").replace("\t\tadd_core_of = AAA\n", ""), t2);
      rec("⭐⭐ …and the one BBB held stays BBB's to hold", holders(t3).owner === "CCC" && holders(t3).controller === "BBB", t3);
      rec("⭐ …and the answer counts the controller lines that followed", r.body.controllersFollowed === 1, r.body);
      const back = await send(null, "/api/map/restore-country", { tag: "AAA" }, mod);
      rec("⭐⭐⭐ Restore puts it all back: the mod is byte for byte as it was before the removal", back.body.ok && JSON.stringify(lib.written(t0, treeOf(mod)).filter((k) => /^history\/states\//.test(k))) === "[]", [back.body, lib.written(t0, treeOf(mod))]);
    }
    {
      const mod = world.mod("remove to nobody", {});
      const r = await send(null, "/api/map/delete-country", { tag: "AAA", reassignTo: "" }, mod);
      const t2 = read(modState(mod, "2-B.txt")), t3 = read(modState(mod, "3-C.txt"));
      rec("⭐⭐⭐ with nobody given the land, AAA's controller line goes with its owner line: AAA holds nothing at the start", r.body.ok && !/owner = AAA/.test(t2) && holders(t2).controller === "" && holders(t2).at1939 === "BBB", t2);
      rec("⭐⭐ …and BBB's occupation of the other state is left", holders(t3).controller === "BBB" && !/owner = AAA/.test(t3), t3);
      rec("THE CONTROL: AAA held no state it did not own, so the answer counts none", !r.body.heldNotOwned, r.body);
    }

    console.log("\n5b. ⭐⭐⭐ Remove country of a country holding ANOTHER's state (review of the fix): it holds it no longer; Restore puts it back");
    {
      // BBB owns no state here (its capital line names AAA's state 1) and holds AAA's state 3 at the start, as SUD holds SSU's 225 in MD
      const mod = world.mod("remove the occupier, land to CCC", {});
      const t0 = treeOf(mod);
      const r = await send(null, "/api/map/delete-country", { tag: "BBB", reassignTo: "CCC" }, mod);
      const t3 = read(modState(mod, "3-C.txt"));
      rec("(Remove country BBB, its land to CCC, is answered ok)", r.status === 200 && r.body.ok, r.body);
      rec("⭐⭐⭐ the state BBB held is held by CCC now, the token alone, AAA still its owner", t3 === S3.replace("\t\tcontroller = BBB\n", "\t\tcontroller = CCC\n") && holders(t3).controller === "CCC", t3);
      rec("⭐⭐ …a dated block naming BBB is left as written: state 2 is not copied in", read(modState(mod, "2-B.txt")) === null, read(modState(mod, "2-B.txt")));
      rec("⭐ …and the answer counts it apart from BBB's own states", r.body.heldNotOwned === 1 && !r.body.controllersFollowed && r.body.statesChanged === 0, r.body);
      const back = await send(null, "/api/map/restore-country", { tag: "BBB" }, mod);
      rec("⭐⭐⭐ Restore puts it back: history/states byte for byte as before the removal, and the answer says BBB holds the state again",
        back.body.ok && back.body.heldRestored === 1 && !back.body.heldLeft && JSON.stringify(lib.written(t0, treeOf(mod)).filter((k) => /^history\/states\//.test(k))) === "[]", [back.body, lib.written(t0, treeOf(mod))]);
    }
    {
      const mod = world.mod("remove the occupier, land to nobody", {});
      const t0 = treeOf(mod);
      const r = await send(null, "/api/map/delete-country", { tag: "BBB", reassignTo: "" }, mod);
      const t3 = read(modState(mod, "3-C.txt"));
      rec("⭐⭐⭐ with nobody given the land, the line BBB held AAA's state by goes, the statement alone: AAA holds its own state at the start",
        r.body.ok && t3 === S3.replace("\t\tcontroller = BBB\n", "") && holders(t3).controller === "AAA" && r.body.heldNotOwned === 1, [t3, r.body]);
      const back = await send(null, "/api/map/restore-country", { tag: "BBB" }, mod);
      rec("⭐⭐⭐ …and Restore puts it back byte for byte", back.body.ok && back.body.heldRestored === 1 && JSON.stringify(lib.written(t0, treeOf(mod)).filter((k) => /^history\/states\//.test(k))) === "[]", [back.body, lib.written(t0, treeOf(mod))]);
    }
    {
      const mod = world.mod("the occupier's state changed after the removal", {});
      const r = await send(null, "/api/map/delete-country", { tag: "BBB", reassignTo: "" }, mod);
      const p = await panel(newSave(), mod, 3, { owner: "CCC" });   // the modder gives AAA's state to CCC after the removal
      const changed = read(modState(mod, "3-C.txt"));
      const back = await send(null, "/api/map/restore-country", { tag: "BBB" }, mod);
      rec("⭐⭐ a state BBB held without owning it, changed after the removal: Restore leaves it as the modder left it, and names it (heldLeft)",
        r.body.ok && p.body.ok && back.body.ok && /owner = CCC/.test(changed || "") && read(modState(mod, "3-C.txt")) === changed && JSON.stringify(back.body.heldLeft) === "[3]" && !back.body.heldRestored,
        [back.body, read(modState(mod, "3-C.txt"))]);
    }

    console.log("\n6. ⭐⭐ The page says it on the Save line, once per state, as the Save left it");
    {
      const MAP = T.MAP, MASKED = T.MASKED;
      const grab = (needle, endNeedle) => { const s = MASKED.indexOf(needle); if (s < 0) return ""; const e = MASKED.indexOf(endNeedle, s); return e < 0 ? "" : MAP.slice(s, e + endNeedle.length); };
      const FLUSH = grab("async function flushMapSaves", "} finally { if (btn) btn.disabled = false; updateSaveButton(); }\n  }");
      const GATE = grab("async function mapCrashGate", "\n  }"), MARK = grab("function markSaveBoundary", "\n  }");
      const HELPERS = ["function blankAdjacencyNote", "function controllerFollowedNote", "function firstLandNote", "function adoptFirstLand", "function capitalTownNotes", "function adoptCapitalTown"].map((x) => grab(x, "\n  }"));
      const fieldsMatch = /const STATE_ID_FIELDS = \[([^\]]*)\]/.exec(MASKED);
      const STATE_ID_FIELDS = fieldsMatch ? [...fieldsMatch[1].matchAll(/"([A-Za-z]+)"/g)].map((m) => m[1]) : [];
      const labels = require("./public/map-rule-labels.js");
      const save = async (writes, answers) => {
        let status = "";
        const queue = answers.slice();
        const sb = {
          console, JSON, encodeURIComponent,
          pendingWrites: writes.slice(), paintDiff: new Map(), statusEl: { style: {} }, stateById: new Map([[764, { id: 764, name: "West Banat" }]]), model: { states: [] }, provinceToOwner: {},
          stagedRiverEdits: [], undoStack: [], redoStack: [], historyLabels: [], saveGeneration: 0, baseImageData: null, baseImageDataPristine: null,
          setStatus: (s) => { status = String(s); }, setMapDirty: () => {}, updateSaveButton: () => {}, modPath: () => "D:/fixture",
          isVanillaTarget: () => false, problemsPanelOpen: () => false, refreshProblems: () => {}, renderCheckpoints: () => {},
          buildPidGrid: () => {}, computeCentroids: () => {}, recolorAll: () => {}, draw: () => {}, loadRiversOverlay: () => {},
          orphanedQueuedWrites: () => [], emptyNewStateWrites: () => [], stateFormDirty: () => false, stateFormBaseline: null,
          stageStateWrite: () => {}, remapQueuedStateId: () => {}, remapLocalStateId: () => {}, provincesBmpNote: () => "", riversPaintNote: () => "", heightmapNote: () => "", STATE_ID_FIELDS,
          adoptMergeRegions: () => {}, openMapErrorsModal: () => {}, saveMapBackup: () => {}, updateUndoButtons: () => {},
          rebuildStagedRiversFromPending: () => {}, $: () => null, window: { NovaMapRuleLabels: labels },
          fetch: async (url) => {
            const u = String(url).split("?")[0];
            const ans = u === "/api/map/validate" ? { ok: true, errors: 0, warnings: 0, problems: [] } : (queue.shift() || { ok: true, changed: true });
            return { ok: true, status: 200, json: async () => ans, clone() { return this; } };
          },
        };
        sb.globalThis = sb;
        vm.createContext(sb);
        vm.runInContext(`${MARK}\n${GATE}\n${HELPERS.join("\n")}\n${FLUSH}\nglobalThis.__run = flushMapSaves;`, sb);
        await sb.__run();
        return status;
      };
      rec("THE CONTROL: flushMapSaves and controllerFollowedNote were lifted", FLUSH.length > 500 && HELPERS[1].length > 100, [FLUSH.length, HELPERS[1].length]);
      const own = (sid, owner) => ({ url: "/api/map/set-owner", body: { stateId: sid, owner }, meta: {} });
      const followed = (from, to) => ({ ok: true, changed: true, controllerFollowed: { stateId: 764, from, to } });
      const one = await save([own(764, "HUN")], [followed("YUG", "HUN")]);
      rec("⭐⭐⭐ a state given away: the line says the controller now names the new owner, by the state's name", /West Banat \(state 764\): its history also named YUG as the country holding it \(controller = YUG\), so that line names HUN now as well, and HUN holds the state at the start/.test(one), one.slice(0, 700));
      const back = await save([own(764, "HUN"), own(764, "YUG")], [followed("YUG", "HUN"), followed("HUN", "YUG")]);
      rec("⭐⭐ painted away and back in one Save: nothing is said of a controller", /Saved 2 changes/.test(back) && !/controller =/.test(back), back.slice(0, 600));
      const on = await save([own(764, "HUN"), own(764, "ROM")], [followed("YUG", "HUN"), followed("HUN", "ROM")]);
      rec("⭐⭐ passed on to a third country: said once, from the controller the Save found to the one it left", (on.match(/controller = YUG/g) || []).length === 1 && /names ROM now as well/.test(on) && !/names HUN now/.test(on), on.slice(0, 700));
      const none = await save([{ url: "/api/map/set-state", body: { stateId: 764, nameKey: "STATE_764", fields: { clearOwner: true } }, meta: {} }], [followed("YUG", "")]);
      rec("⭐ \"— none —\": the line says the controller went with the owner", /that line went with the owner, so YUG no longer holds the state at the start/.test(none), none.slice(0, 600));
      const plain = await save([own(764, "HUN")], [{ ok: true, changed: true }]);
      rec("THE CONTROL: a write that moved no controller line says nothing of one", /Saved 1 change/.test(plain) && !/controller =/.test(plain), plain.slice(0, 400));
      // ✖ Remove country's and Restore's own lines: the handlers' templates end with countryHeldNote(r), lifted here and run on answers
      rec("⭐ Remove country's line and Restore's line end with what was done to the lines naming the country as the holder (countryHeldNote)",
        /Removed \$\{r\.tag\}[^`]*\$\{countryHeldNote\(r\)\}/.test(MASKED) && /Restored \$\{r\.tag\}[^`]*\$\{countryHeldNote\(r\)\}/.test(MASKED));
      const NOTE = grab("function countryHeldNote", "\n  }");
      const nb = { console, Number, String, Array };
      vm.createContext(nb);
      try { vm.runInContext(`${NOTE}\nglobalThis.__note = countryHeldNote;`, nb); } catch (_) { /* the control below says so */ }
      const note = (r) => (typeof nb.__note === "function" ? String(nb.__note(r)) : "");
      rec("THE CONTROL: countryHeldNote was lifted", NOTE.length > 300 && typeof nb.__note === "function", NOTE.length);
      const ownNote = note({ tag: "YUG", reassignedTo: "HUN", controllersFollowed: 1 });
      rec("⭐ Remove country: its own states whose line named it (r.controllersFollowed)", ownNote === " In 1 of them its history also named YUG as the country holding the state (controller = YUG): that line names HUN now, so YUG holds none of its land at the start.", ownNote);
      const toEth = note({ tag: "SUD", reassignedTo: "ETH", heldNotOwned: 1 });
      rec("⭐⭐ …and another country's state it held (r.heldNotOwned), handed to the country given the land", toEth === " SUD also held 1 state another country owns (controller = SUD): that line names ETH now, so ETH holds it at the start.", toEth);
      const toNobody = note({ tag: "SUD", reassignedTo: null, heldNotOwned: 2 });
      rec("⭐⭐ …or gone, with nobody given the land", toNobody === " SUD also held 2 states another country owns (controller = SUD): that line went, so their owners hold them at the start.", toNobody);
      const restored = note({ tag: "SUD", heldRestored: 1, heldLeft: [308] });
      rec("⭐ Restore: held again (r.heldRestored), and one left as it was changed after the removal (r.heldLeft)",
        restored === " SUD holds 1 state another country owns again, as before the removal (controller = SUD). State 308, which SUD held without owning, changed after the removal, so Nova left it as it is: SUD does not hold it at the start.", restored);
      rec("THE CONTROL: an answer that moved no such line adds nothing", note({ tag: "AAA", statesChanged: 3 }) === "" && note({ tag: "AAA", statesRestored: 2 }) === "", [note({ tag: "AAA", statesChanged: 3 })]);
    }

    console.log("\n7. ⭐⭐⭐ The real files, read-only: every state an installed map writes with an undated controller");
    {
      const STEAM = "D:/SteamLibrary/steamapps";
      const GAME = path.join(STEAM, "common", "Hearts of Iron IV"), WS = path.join(STEAM, "workshop", "content", "394360");
      const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-held-real-"));
      const POOL = sw.BACKUP_DIR;   // the backup pool: a Save run also keeps a record in app data, which is not a backup
      let k = 0;
      const newMod = (name) => { const m = path.join(ROOT, "m" + (++k)); fs.mkdirSync(m, { recursive: true }); fs.writeFileSync(path.join(m, "descriptor.mod"), `name="${name}"\n`); return m; };
      const inOneSave = (mod, fn) => { const run = sw.beginSaveRun({ dir: path.join(ROOT, "runs", "r" + (++k)), root: mod }); const was = sw.useSaveRun(run); try { return fn(); } finally { sw.useSaveRun(was); } };
      // a text with tokens replaced at offsets [at, end) — the copy the writer should leave, from the block the game keeps
      const spliced = (text, edits) => edits.slice().sort((a, b) => b.at - a.at).reduce((t, e) => t.slice(0, e.at) + e.to + t.slice(e.end), text);
      // every installed layer that ships history/states: the base game, and each Workshop mod over it
      const layers = [];
      if (fs.existsSync(path.join(GAME, "history", "states"))) layers.push({ name: "the base game", root: GAME, deps: [] });
      let ws = []; try { ws = fs.readdirSync(WS).sort(); } catch (_) { ws = []; }
      for (const id of ws) {
        const r = path.join(WS, id);
        if (!fs.existsSync(path.join(r, "history", "states")) || !fs.existsSync(path.join(GAME, "history", "states"))) continue;
        layers.push({ name: (/^\s*name\s*=\s*"([^"]*)"/m.exec(read(path.join(r, "descriptor.mod")) || "") || [])[1] || id, root: r, deps: [r] });
      }
      // the states a layer's own files write with an undated controller, and every undated owner it names (a third country is picked from these)
      const casesIn = (root) => {
        const dir = path.join(root, "history", "states"), ids = new Set(), owners = new Set();
        for (const f of fs.readdirSync(dir).filter((x) => /\.txt$/i.test(x)).sort()) {
          const text = read(path.join(dir, f)) || "";
          for (const m of text.replace(/#[^\n\r]*/g, (c) => " ".repeat(c.length)).matchAll(/(?:^|[^A-Za-z0-9_])id\s*=\s*(\d+)/g)) {
            const b = md.findStateBlockById(text, +m[1]);
            const h = b && md.historyHoldersAt(b.block);
            if (!h || !h.owner) continue;
            owners.add(h.owner.value.toUpperCase());
            if (h.controller) ids.add(+m[1]);
          }
        }
        return { ids: [...ids].sort((a, b) => a - b), owners: [...owners].sort() };
      };
      let measured = 0, occupied = 0, removal = null;
      try {
        if (!layers.length) console.log("  SKIP the real files: no Hearts of Iron IV install with history/states at " + GAME);
        for (const L of layers) {
          const roots = { gameRoot: GAME, dependencyRoots: L.deps };
          const found = casesIn(L.root);
          console.log(`  ..   ${L.name}: ${found.ids.length} state(s) with an undated controller${found.ids.length ? " (" + found.ids.join(", ") + ")" : ""}`);
          for (const id of found.ids) {
            const keep = md.stateFileTheGameKeeps({ modRoot: newMod("probe"), ...roots }, id);
            const h = keep && keep.found ? md.historyHoldersAt(keep.found.block) : null;
            if (!h || !h.owner || !h.controller) { console.log(`  ..   ${L.name} ${id}: the block the game keeps names no undated controller`); continue; }
            const O = h.owner.value.toUpperCase(), C = h.controller.value.toUpperCase(), X = found.owners.find((t) => t !== O && t !== C);
            const at = keep.found.start, tok = (x, to) => ({ at: at + x.at, end: at + x.end, to });
            const label = `${L.name} ${id} (${keep.file}: owner ${O}, controller ${C})`;
            measured++;
            if (O === C) {
              const mod = newMod("away");
              const r = inOneSave(mod, () => md.writeStateOwner({ modRoot: mod, ...roots, stateId: id, newOwner: X }));
              const t = read(modState(mod, keep.file));
              rec(`⭐⭐⭐ ${label}, given to ${X}: the copy is the file with exactly the owner and controller tokens changed, and ${X} holds it at the start`,
                t === spliced(keep.text, [tok(h.owner, X), tok(h.controller, X)]) && md.stateControllerAtDate(md.findStateBlockById(t || "", id).block) === X
                && r.controllerFollowed && r.controllerFollowed.from === O && r.controllerFollowed.to === X, r);
              if (!removal && L.root === GAME) removal = { id, O, X, file: keep.file };
            } else {
              occupied++;
              for (const to of [C, X]) {
                const mod = newMod("occupied");
                const r = inOneSave(mod, () => md.writeStateOwner({ modRoot: mod, ...roots, stateId: id, newOwner: to }));
                const t = read(modState(mod, keep.file));
                rec(`⭐⭐⭐ ${label}, occupied, given to ${to === C ? "its occupier" : "a third country"} ${to}: only the owner token changes, the occupation as written`,
                  t === spliced(keep.text, [tok(h.owner, to)]) && md.stateControllerAtDate(md.findStateBlockById(t || "", id).block) === C && !r.controllerFollowed, r);
              }
              // (review of the fix) a give-and-back in one Save ends on the text the SAVE found, whoever's file it is:
              // the layer's own file in a mod that owns its states (replace_path = "history/states": Millennium Dawn itself, or a fork of it)
              const fork = newMod("fork");
              fs.appendFileSync(path.join(fork, "descriptor.mod"), 'replace_path = "history/states"\n');
              fs.mkdirSync(path.join(fork, "history", "states"), { recursive: true });
              fs.writeFileSync(modState(fork, keep.file), keep.text);
              inOneSave(fork, () => { md.writeStateOwner({ modRoot: fork, gameRoot: GAME, dependencyRoots: [], stateId: id, newOwner: C }); md.writeStateOwner({ modRoot: fork, gameRoot: GAME, dependencyRoots: [], stateId: id, newOwner: O }); });
              rec(`⭐⭐⭐ ${label}, the mod's OWN file (replace_path), given to ${C} and back to ${O} in one Save: byte for byte as it was`, read(modState(fork, keep.file)) === keep.text, read(modState(fork, keep.file)));
              // an add-on's own copy that ends the occupation, its line with a comment where the line has nothing after the value
              const rest = keep.text.slice(at + h.controller.end).split(/\r?\n/)[0];
              const own = spliced(keep.text, [tok(h.controller, O + (/^[ \t]*$/.test(rest) ? " # the add-on ends the war" : ""))]);
              const addon = newMod("addon");
              fs.mkdirSync(path.join(addon, "history", "states"), { recursive: true });
              fs.writeFileSync(modState(addon, keep.file), own);
              inOneSave(addon, () => { md.writeStateOwner({ modRoot: addon, ...roots, stateId: id, newOwner: C }); md.writeStateOwner({ modRoot: addon, ...roots, stateId: id, newOwner: O }); });
              rec(`⭐⭐⭐ ${label}, an add-on's own copy ending the occupation (controller = ${O}), given to ${C} and back in one Save: byte for byte as the add-on wrote it`, read(modState(addon, keep.file)) === own, read(modState(addon, keep.file)));
              // passed on through a third country and back to its owner in one Save, with no copy in the mod
              const chain = newMod("chain");
              inOneSave(chain, () => { for (const to of [C, X, O]) md.writeStateOwner({ modRoot: chain, ...roots, stateId: id, newOwner: to }); });
              rec(`⭐⭐⭐ ${label}, given to ${C}, on to ${X} and back to ${O} in one Save: the occupation comes back, so no copy is left`, !fs.existsSync(modState(chain, keep.file)), read(modState(chain, keep.file)));
              // ✖ Remove country of the occupier, which holds this state without owning it: nobody holds it for C any more; Restore puts it back
              const rm = newMod("remove-occupier");
              const r0 = treeOf(rm);
              const del = md.deleteCountry({ modRoot: rm, ...roots, tag: C, reassignTo: "" });
              const rk = md.stateFileTheGameKeeps({ modRoot: rm, ...roots }, id);
              const rh = rk && rk.found ? md.historyHoldersAt(rk.found.block) : null;
              // the block expected: the base block with the controller's own line taken out, when the statement is alone on its line
              const cs = at + h.controller.start, ls = keep.text.lastIndexOf("\n", cs - 1) + 1, le0 = keep.text.indexOf("\n", at + h.controller.end);
              const le = le0 === -1 ? keep.text.length : le0 + 1;
              const alone = /^[ \t]*controller\s*=\s*[A-Za-z0-9_]+[ \t]*\r?\n?$/.test(keep.text.slice(ls, le));
              const want = alone ? (md.findStateBlockById(keep.text.slice(0, ls) + keep.text.slice(le), id) || {}).block : null;
              rec(`⭐⭐⭐ ${label}: Remove country ${C} with nobody given the land: its line goes${alone ? ", that line alone" : ""}, and ${O} holds its own state at the start`,
                del.ok && del.heldNotOwned >= 1 && !!rk && rk.inMod && !!rh && !!rh.owner && rh.owner.value.toUpperCase() === O && !rh.controller && md.stateControllerAtDate(rk.found.block) === O
                  && (!alone || rk.found.block === want), { ok: del.ok, heldNotOwned: del.heldNotOwned, holders: rh && { owner: rh.owner && rh.owner.value, controller: rh.controller && rh.controller.value } });
              const rb = md.restoreCountry({ modRoot: rm, ...roots, tag: C });
              rec(`⭐⭐⭐ ${label}: …and Restore ${C} leaves history/states byte for byte as it was`, rb && rb.ok && rb.heldRestored >= 1 && JSON.stringify(lib.written(r0, treeOf(rm)).filter((x) => /^history\/states\//.test(x))) === "[]", [rb && rb.ok, rb && rb.heldRestored, lib.written(r0, treeOf(rm)).filter((x) => /^history\/states\//.test(x)).slice(0, 5)]);
            }
            const there = O === C ? X : C;
            const mod2 = newMod("back");
            inOneSave(mod2, () => { md.writeStateOwner({ modRoot: mod2, ...roots, stateId: id, newOwner: there }); md.writeStateOwner({ modRoot: mod2, ...roots, stateId: id, newOwner: O }); });
            rec(`⭐⭐⭐ ${label}, given to ${there} and back to ${O} in one Save: the text beneath again, so no copy is left`, !fs.existsSync(modState(mod2, keep.file)), read(modState(mod2, keep.file)));
            const mod3 = newMod("same");
            const t0 = treeOf(mod3), a0 = treeOf(POOL);
            const same = inOneSave(mod3, () => md.writeStateOwner({ modRoot: mod3, ...roots, stateId: id, newOwner: O }));
            rec(`⭐⭐ ${label}, given to ${O}, the owner it has: nothing written, no backup`, same && !same.changed && JSON.stringify(lib.written(t0, treeOf(mod3))) === "[]" && JSON.stringify(lib.written(a0, treeOf(POOL))) === "[]", [same, lib.written(t0, treeOf(mod3)), lib.written(a0, treeOf(POOL))]);
          }
        }
        if (layers.length && !occupied) console.log("  SKIP the occupied real states: no installed map starts a state held by a country other than its owner");
        // ✖ Remove country on the base game's own case: the land to a third country, then Restore; and with nobody given the land
        if (!removal) { if (layers.length) console.log("  SKIP Remove country on a real file: the base game names no state held by its owner undated"); }
        else {
          const roots = { gameRoot: GAME, dependencyRoots: [] };
          const mod = newMod("remove");
          const t0 = treeOf(mod);
          const r = md.deleteCountry({ modRoot: mod, ...roots, tag: removal.O, reassignTo: removal.X });
          const t = read(modState(mod, removal.file)) || "";
          const blk = (md.findStateBlockById(t, removal.id) || {}).block || "";
          rec(`⭐⭐⭐ the base game: Remove country ${removal.O}, its land to ${removal.X}: state ${removal.id} is ${removal.X}'s and held by ${removal.X} at the start`,
            r.ok && md.stateControllerAtDate(blk) === removal.X && ((md.historyHoldersAt(blk) || {}).owner || {}).value === removal.X && r.controllersFollowed >= 1, { ok: r.ok, controllersFollowed: r.controllersFollowed, held: md.stateControllerAtDate(blk) });
          const back = md.restoreCountry({ modRoot: mod, ...roots, tag: removal.O });
          rec(`⭐⭐⭐ …and Restore ${removal.O} leaves history/states byte for byte as it was`, back && back.ok && JSON.stringify(lib.written(t0, treeOf(mod)).filter((x) => /^history\/states\//.test(x))) === "[]", [back && back.ok, lib.written(t0, treeOf(mod)).filter((x) => /^history\/states\//.test(x)).slice(0, 5)]);
          const mod2 = newMod("remove-nobody");
          const r2 = md.deleteCountry({ modRoot: mod2, ...roots, tag: removal.O, reassignTo: "" });
          const blk2 = (md.findStateBlockById(read(modState(mod2, removal.file)) || "", removal.id) || {}).block || "";
          const h2 = md.historyHoldersAt(blk2);
          rec(`⭐⭐ the base game: Remove country ${removal.O} with nobody given the land: state ${removal.id} has neither its owner nor its controller line, and nobody holds it`,
            r2.ok && h2 && !h2.owner && !h2.controller && md.stateControllerAtDate(blk2) === "", h2);
        }
      } finally { try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) { /* this test's own temp */ } }
      console.log(`  ..   (${measured} real state(s) measured across ${layers.length} installed layer(s), ${occupied} of them occupied)`);
    }
  } catch (e) {
    rec("harness threw: " + (e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : e), false);
  } finally {
    if (srv) srv.close();
    world.cleanup();
    try { fs.rmSync(SANDBOX, { recursive: true, force: true }); } catch (_) { /* this test's own temp */ }
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exit(1); }
  process.exit(0);
})();
