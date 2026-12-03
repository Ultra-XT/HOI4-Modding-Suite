// ⛔ #a-joint-focus-id-is-taken — A JOINT FOCUS'S ID IS A FOCUS ID LIKE ANY OTHER: A COPY NEVER TAKES ONE, AND THE ID CHECK SEES IT.
//
// HOI4 keeps one of two focuses that share an id, and a joint_focus (the base game's and Millennium Dawn's joint branches) has a
// focus id like the rest. The split and Copy Generic Tree pick names no layer has from every focus, shared focus and joint focus id
// of every layer (focusFileDefinedIds); /api/focus/all-ids, which the focus editor asks before it takes a new id, read focus and
// shared_focus blocks only. What this pins:
//   1. the split of Bhutan picks BHU_2_ ids when a joint focus in the base game is already BHU_gen_a;
//   2. Copy Generic Tree passes over a prefix whose first id a joint focus has;
//   3. /api/focus/all-ids lists joint focus ids: the mod's under `mine`, a lower layer's under `inherited`.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-joint-ids-"));
const GAME = path.join(ROOT, "game");
const MODS = path.join(ROOT, "mods");
const WORKSHOP = path.join(ROOT, "workshop", "content", "394360");
for (const d of [GAME, MODS, WORKSHOP]) fs.mkdirSync(d, { recursive: true });
process.env.HOI4_ROOT = GAME;
process.env.HOI4_MODS_ROOT = MODS;
process.env.HOI4_WORKSHOP_ROOT = WORKSHOP;
const write = (dir, files) => {
  for (const [rel, body] of Object.entries(files)) {
    const p = path.join(dir, ...rel.split("/"));
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, body);
  }
  return dir;
};
const joint = (id, y) => `joint_focus = {\n\tid = ${id}\n\tallow_branch = { tag = NEP }\n\tx = 0\n\ty = ${y}\n\tcost = 5\n}\n`;
write(GAME, {
  "hoi4.exe": "not really an exe",
  "common/country_tags/00_countries.txt": ["BHU", "NEP"].map((t) => `${t} = "countries/${t}.txt"`).join("\n") + "\n",
  "common/national_focus/generic.txt": "focus_tree = {\n\tid = generic_focus\n\tcountry = { factor = 1 }\n\tdefault = yes\n\tfocus = {\n\t\tid = gen_a\n\t\tx = 0\n\t\ty = 0\n\t\tcost = 10\n\t}\n}\n",
  // joint focuses whose ids are the first names a split of Bhutan and Copy Generic Tree in the mod "jointy" would make
  "common/national_focus/joint.txt": joint("BHU_gen_a", 3) + joint("jointy_gen_a", 4),
});
const M = write(path.join(MODS, "jointy"), {
  "descriptor.mod": `name="Jointy"\nsupported_version="1.*"\n`,
  "common/national_focus/mine.txt": joint("jointy_own_joint", 5),
});

const { createApp } = require("./server.js");
let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label);
};

(async () => {
  let srv = null;
  try {
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const get = (u, q) => fetch(base + u + "?" + new URLSearchParams(q)).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const post = (u, b) => fetch(base + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));

    console.log("\n1. the split");
    const pv = (await get("/api/focus/country-own-tree/preview", { modPath: M, tag: "BHU" })).body || {};
    rec("Bhutan's copy takes BHU_2_ ids: a joint focus is BHU_gen_a", pv.ok && pv.target && pv.target.prefix === "BHU_2_", pv.target || pv);
    const dry = (await post("/api/focus/country-own-tree", { modPath: M, tag: "BHU", keep: [], dryRun: true })).body || {};
    const t = ((dry.files || []).find((x) => /national_focus/.test(x.relPath)) || {}).text || "";
    rec("…and what it would write has id = BHU_2_gen_a, not BHU_gen_a", /id = BHU_2_gen_a\b/.test(t) && !/id = BHU_gen_a\b/.test(t), t.slice(0, 300));

    console.log("\n2. Copy Generic Tree");
    const cg = (await post("/api/mod/copy-generic-focus-tree", { modPath: M })).body || {};
    const ct = cg.focusTreePath && fs.existsSync(cg.focusTreePath) ? fs.readFileSync(cg.focusTreePath, "utf8") : "";
    rec("it passes over the prefix jointy_, whose gen_a a joint focus has", cg.ok === true && /\tid = jointy_focus_tree_gen_a\b/.test(ct) && !/\tid = jointy_gen_a\b/.test(ct), { cg: cg.error || cg.ok, text: ct.slice(0, 300) });

    console.log("\n3. /api/focus/all-ids");
    const ids = (await get("/api/focus/all-ids", { modPath: M })).body || {};
    rec("the mod's joint focus is under mine", ids.ok && ids.mine && ids.mine.jointy_own_joint === "mine.txt", ids.mine);
    rec("the base game's joint focuses are under inherited", ids.inherited && ids.inherited.BHU_gen_a === "joint.txt" && ids.inherited.jointy_gen_a === "joint.txt", ids.inherited);
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    try { if (srv) { srv.closeAllConnections(); srv.close(); } } catch (_) {}
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
