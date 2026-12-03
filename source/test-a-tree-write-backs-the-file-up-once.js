// ⛔ #a-tree-write-backs-the-file-up-once — ONE BACKUP PER WRITE: /api/focus/continuous-position AND /api/focus/shared-connection.
//
// Both wrote a backup of the tree file by hand (buildBackupPath + writeFileSync of the text decoded as UTF-8) and then wrote the
// file through safeModWrite, which takes its own copy, byte for byte. Two of the backup pool's places per click, the first of them
// re-encoded (#backup-decoded-and-re-encoded). What this pins, on a fixture mod with its own backup store:
//   each endpoint, writing a change, puts exactly one file into the backup store, and that file is the tree as it was, byte for
//   byte; a request that changes nothing puts in none.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-tree-backup-once-"));
const APP = path.join(ROOT, "appdata");
const env = {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(ROOT, "home"),
  HOI4_ROOT: path.join(ROOT, "game"), HOI4_MODS_ROOT: path.join(ROOT, "mods"), HOI4_WORKSHOP_ROOT: path.join(ROOT, "workshop", "content", "394360"),
};
for (const [k, v] of Object.entries(env)) { process.env[k] = v; fs.mkdirSync(v, { recursive: true }); }
const write = (dir, files) => {
  for (const [rel, body] of Object.entries(files)) {
    const p = path.join(dir, ...rel.split("/"));
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, body);
  }
  return dir;
};
write(env.HOI4_ROOT, {
  "hoi4.exe": "not really an exe",
  "common/country_tags/00_countries.txt": "BHU = \"countries/BHU.txt\"\n",
});
const REL = "common/national_focus/bhu_tree.txt";
// CRLF and a byte that is not valid UTF-8 in a comment: a copy decoded and re-encoded would not be the file as it was
const TREE = Buffer.concat([
  Buffer.from("focus_tree = {\r\n\tid = bhu_tree\r\n\tcountry = { factor = 0 modifier = { add = 10 tag = BHU } }\r\n\tdefault = no\r\n\t# caf", "latin1"),
  Buffer.from([0xe9]),
  Buffer.from("\r\n\tcontinuous_focus_position = { x = 50 y = 1200 }\r\n\tfocus = {\r\n\t\tid = bhu_a\r\n\t\tx = 0\r\n\t\ty = 0\r\n\t\tcost = 10\r\n\t}\r\n}\r\n", "latin1"),
]);
const M = write(path.join(env.HOI4_MODS_ROOT, "once"), {
  "descriptor.mod": `name="Once"\nsupported_version="1.*"\n`,
  [REL]: TREE,
  "common/national_focus/shared.txt": "shared_focus = {\r\n\tid = SH_root\r\n\tx = 0\r\n\ty = 3\r\n\tcost = 5\r\n}\r\n",
});

const safeWrite = require("./safe-write.js");
const { createApp } = require("./server.js");
const BACKUP_DIR = safeWrite.BACKUP_DIR;
let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label);
};
const inside = (p, dir) => !!p && path.resolve(String(p)).toLowerCase().startsWith(path.resolve(dir).toLowerCase() + path.sep);
// every write whose destination is in the backup store, as it is made (two copies in the same millisecond share a name on disk)
const into = [];
for (const fn of ["writeFileSync", "copyFileSync"]) {
  const orig = fs[fn];
  fs[fn] = function (a, b, ...rest) {
    const dest = fn === "copyFileSync" ? b : a;
    if (typeof dest === "string" && inside(dest, BACKUP_DIR)) into.push(dest);
    return orig.call(this, a, b, ...rest);
  };
}
const names = () => { try { return fs.readdirSync(BACKUP_DIR); } catch (_) { return []; } };

(async () => {
  let srv = null;
  try {
    rec("PRECONDITION: the backup store is this test's own", !!BACKUP_DIR && inside(BACKUP_DIR, ROOT), BACKUP_DIR);
    srv = await new Promise((resolve, reject) => { const s = createApp().listen(0, "127.0.0.1", () => resolve(s)); s.on("error", reject); });
    const base = `http://127.0.0.1:${srv.address().port}`;
    const post = (u, b) => fetch(base + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const abs = path.join(M, ...REL.split("/"));
    const once = async (label, url, body) => {
      const was = fs.readFileSync(abs);
      const before = new Set(names());
      into.length = 0;
      const r = await post(url, body);
      const added = names().filter((n) => !before.has(n));
      rec(`${label}: it answers ok and changed the file`, r.status === 200 && r.body && r.body.ok === true && !fs.readFileSync(abs).equals(was), r.body);
      rec(`${label}: one write into the backup store`, into.length === 1, into);
      rec(`${label}: one new backup, the file as it was byte for byte`, added.length === 1 && fs.readFileSync(path.join(BACKUP_DIR, added[0])).equals(was), added);
    };
    console.log("\n/api/focus/continuous-position");
    await once("a position", "/api/focus/continuous-position", { modPath: M, relPath: REL, treeId: "bhu_tree", x: 300, y: 900 });
    console.log("\n/api/focus/shared-connection (what the focus page sends)");
    await once("a link", "/api/focus/shared-connection", { modPath: M, relPath: REL, treeId: "bhu_tree", sharedId: "SH_root", enabled: true });
    into.length = 0;
    const same = await post("/api/focus/shared-connection", { modPath: M, relPath: REL, treeId: "bhu_tree", sharedId: "SH_root", enabled: true });
    rec("the same link again changes nothing and backs up nothing", same.status === 200 && same.body.changed === false && into.length === 0, { body: same.body, into });
  } catch (e) {
    rec("the test ran to the end", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    try { if (srv) { srv.closeAllConnections(); srv.close(); } } catch (_) {}
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
})();
