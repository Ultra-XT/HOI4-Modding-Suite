// ⛔ #a-copy-says-the-day-it-was-made — A TREE COPY'S MARKER LINE CARRIES TODAY'S DATE ON THE MODDER'S CLOCK, NOT UTC'S.
//
// Both markers (a country's own copy, and Copy Generic Tree's) were dated with toISOString, the UTC date: a copy made at 00:16 local
// time in a zone two hours ahead of UTC said "made" the day before. This runs in a time zone chosen so that, at the moment it runs,
// the local date and the UTC date differ (14 hours ahead of UTC from 10:00 UTC, 11 hours behind before then), and checks that the
// zone took hold, so the check below cannot pass by the two dates being the same.
"use strict";
const utcHour = new Date().getUTCHours();
const ZONE = utcHour >= 10 ? { tz: "Pacific/Kiritimati", offset: -840 } : { tz: "Pacific/Pago_Pago", offset: 660 };
process.env.TZ = ZONE.tz;
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-copy-date-"));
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
write(GAME, {
  "hoi4.exe": "not really an exe",
  "common/country_tags/00_countries.txt": "BHU = \"countries/BHU.txt\"\nNEP = \"countries/NEP.txt\"\n",
  "common/national_focus/generic.txt": "focus_tree = {\n\tid = generic_focus\n\tcountry = { factor = 1 }\n\tdefault = yes\n\tfocus = {\n\t\tid = gen_a\n\t\tx = 0\n\t\ty = 0\n\t\tcost = 10\n\t}\n}\n",
});
const M = write(path.join(MODS, "dated"), { "descriptor.mod": `name="Dated"\nsupported_version="1.*"\n` });

const { createApp } = require("./server.js");
let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label);
};
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const madeOn = (line) => ((/, made (\d{4}-\d{2}-\d{2})\b/.exec(String(line || "")) || [])[1] || "");

(async () => {
  let srv = null;
  try {
    const now = new Date();
    rec(`the time zone took hold (${ZONE.tz})`, now.getTimezoneOffset() === ZONE.offset, { offset: now.getTimezoneOffset(), want: ZONE.offset });
    rec("…and today on this clock is not today in UTC", ymd(now) !== now.toISOString().slice(0, 10), { local: ymd(now), utc: now.toISOString().slice(0, 10) });
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const post = (u, b) => fetch(base + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const before = ymd(new Date());
    const dry = (await post("/api/focus/country-own-tree", { modPath: M, tag: "BHU", keep: [], dryRun: true })).body || {};
    const tree = (dry.files || []).find((x) => /national_focus/.test(x.relPath)) || {};
    const cg = (await post("/api/mod/copy-generic-focus-tree", { modPath: M })).body || {};
    const after = ymd(new Date());
    const cgFirst = cg.focusTreePath && fs.existsSync(cg.focusTreePath) ? fs.readFileSync(cg.focusTreePath, "utf8").split(/\r?\n/)[0] : "";
    const today = (d) => d === before || d === after;
    rec("a country's own copy: its marker says today, on the local clock", today(madeOn(String(tree.text || "").split(/\r?\n/)[0])), { line: String(tree.text || "").split(/\r?\n/)[0], before, after });
    rec("Copy Generic Tree: its marker says today, on the local clock", cg.ok === true && today(madeOn(cgFirst)), { cg: cg.error || cg.ok, line: cgFirst, before, after });
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    try { if (srv) { srv.closeAllConnections(); srv.close(); } } catch (_) {}
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
