// ⛔ #a-lower-layer-file-is-viewed-not-adopted — OPENING A TREE FROM ANOTHER LAYER MUST NOT MAKE THAT LAYER THE MOD YOU EDIT.
//
// POST /api/load makes the folder of the file it opens the session's mod (setActiveRoot(detectModRootFromFocusPath(path))), and
// every page that falls back to getActiveRoot() then reads and WRITES that folder. The focus page is about to show a country
// the tree the game gives it, and for an add-on over Millennium Dawn that is MD's generic tree: opening it made MD the mod
// every other page wrote into. `keepRoot: true` opens the file and leaves the session's mod alone; without it, nothing changes.
//
// The session's mod is observed by its effect, as test-vanilla-load-keeps-active-mod.js does: /api/events/list with no modPath
// falls back to it and only reads, so a marker event only one fixture mod owns says which mod the session is on.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-keeproot-"));
const GAME = path.join(ROOT, "game");
const MODS = path.join(ROOT, "mods");
fs.mkdirSync(path.join(GAME, "common", "national_focus"), { recursive: true });
fs.mkdirSync(MODS, { recursive: true });
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "not really an exe");   // what resolveHoi4GameRoot looks for
process.env.HOI4_ROOT = GAME;
process.env.HOI4_MODS_ROOT = MODS;
const { createApp } = require("./server.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600)));
  if (!ok) fails.push(label);
};

const toPosix = (p) => p.split(path.sep).join("/");
function makeMod(slug, marker, deps) {
  const dir = path.join(MODS, slug);
  fs.mkdirSync(path.join(dir, "common", "national_focus"), { recursive: true });
  fs.mkdirSync(path.join(dir, "events"), { recursive: true });
  const dep = deps ? `dependencies = {\n\t"${deps}"\n}\n` : "";
  fs.writeFileSync(path.join(dir, "descriptor.mod"), `name="${slug}"\nsupported_version="1.*"\n${dep}`);
  fs.writeFileSync(path.join(MODS, `${slug}.mod`), `name="${slug}"\npath="${toPosix(dir)}"\nsupported_version="1.*"\n${dep}`);
  const tree = path.join(dir, "common", "national_focus", `${slug}_tree.txt`);
  fs.writeFileSync(tree, `focus_tree = {\n\tid = ${slug}_tree\n\tcountry = { factor = 1 }\n\tfocus = {\n\t\tid = ${slug}_focus\n\t\tx = 0\n\t\ty = 0\n\t\tcost = 10\n\t}\n}\n`);
  fs.writeFileSync(path.join(dir, "events", "marker.txt"),
    `add_namespace = ${marker}\n\ncountry_event = {\n\tid = ${marker}.1\n\ttitle = ${marker}.1.t\n\tdesc = ${marker}.1.d\n\tis_triggered_only = yes\n\toption = { name = ${marker}.1.a }\n}\n`);
  return { dir, tree, marker };
}
// The base mod an add-on is built on, and the add-on — the shape the focus page meets: the add-on is the mod being edited, and
// the tree it shows a country lives in the base mod.
const BASE = makeMod("basemod", "nova_base_ns");
const ADDON = makeMod("addonmod", "nova_addon_ns", "basemod");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  let srv = null;
  try {
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const post = (u, b) => fetch(base + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) })
      .then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    // ⚠️ /api/load answers 429 to a second load within 120 ms, and a 429 never reaches setActiveRoot — every "the mod did not
    // move" check would pass without the endpoint having run. Wait, and check each load answered 200 with the file's text.
    const load = async (p, extra) => { await sleep(220); return post("/api/load", Object.assign({ path: p }, extra || {})); };
    const session = async () => {
      const t = JSON.stringify(await fetch(`${base}/api/events/list`).then((r) => r.json()).catch(() => ({})));
      return { base: t.includes(BASE.marker), addon: t.includes(ADDON.marker) };
    };
    const opened = (r, file) => r.status === 200 && r.body && r.body.content === fs.readFileSync(file, "utf8");

    console.log("\n[CONTROL] opening the add-on's own tree makes the add-on the session's mod");
    let r = await load(ADDON.tree);
    rec("the add-on's tree opens", opened(r, ADDON.tree), r);
    let s = await session();
    rec("…and the session is on the add-on (its marker, not the base mod's)", s.addon && !s.base, s);

    console.log("\n[THE FIX] the base mod's tree opened with keepRoot leaves the add-on the session's mod");
    r = await load(BASE.tree, { keepRoot: true });
    rec("the base mod's tree opens with keepRoot: true", opened(r, BASE.tree), r);
    s = await session();
    rec("…and the session is still on the add-on", s.addon && !s.base, s);

    r = await load(BASE.tree, { keepRoot: "true" });
    rec("keepRoot sent as the string \"true\" opens it too", opened(r, BASE.tree), r);
    s = await session();
    rec("…and leaves the session where it was", s.addon && !s.base, s);

    console.log("\n[CONTROL] without keepRoot, opening the base mod's tree still moves the session, as it always did");
    // ⭐ The fix must not work by switching the mechanism off: the Load button follows the user between mods.
    r = await load(BASE.tree, { keepRoot: false });
    rec("the base mod's tree opens with keepRoot: false", opened(r, BASE.tree), r);
    s = await session();
    rec("…and the session followed it to the base mod", s.base && !s.addon, s);

    r = await load(ADDON.tree, { keepRoot: true });
    rec("the add-on's tree opened with keepRoot", opened(r, ADDON.tree), r);
    s = await session();
    rec("…leaves the session on the base mod: keepRoot never adopts, whichever mod the file is in", s.base && !s.addon, s);

    r = await load(ADDON.tree);
    s = await session();
    rec("and a plain open takes it back to the add-on", opened(r, ADDON.tree) && s.addon && !s.base, { r: r.status, s });
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    try { if (srv) { srv.closeAllConnections(); srv.close(); } } catch (_) {}
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
