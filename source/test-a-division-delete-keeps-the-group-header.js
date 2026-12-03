// #oob-delete-takes-the-group-header + #oob-rebuild-drops-the-blank-lines
// DELETING A DIVISION KEEPS THE HEADER OF ITS GROUP, AND NO EDIT REWRITES THE LAYOUT AROUND IT.
//
// In Army > Divisions the modder removed the first division of an army — in the base game's POL_1936.txt, 4 Dywizja
// Piechoty, the first under `### Armia Pomorze ###` — and saved. The file lost that header and the file-wide
// `######## Sztab Generalny Wojska Polskiego ########` above it, though the army's two other divisions were still
// there, now with no heading; and every later `### Armia X ###` header lost the blank line above it and its trailing
// tab. An edit of one division's experience dropped the same ten blank lines. Found in the 1.0.8 bug pass (M2-2).
// Causes, all in unit-data.js mergeOobBody: a deleted division's comment region was simply never emitted; the rebuilt
// units block joined its statements with bare newlines; and _reindentComments trimmed each comment line both ways.
//
// The rule (decided for 1.0.8): a deleted division's comment region goes to the next surviving division of the same
// units block when that one has none of its own — a group header stays with its group — and is dropped otherwise; the
// blank lines between kept statements are the original ones.
//
// This test drives /api/army and /api/army/save with what the Army page sends (army.js's delete filters the division out
// of S.model.divisions; an edit sets a field and _dirty) and holds, on a file shaped like POL_1936.txt (LF and CRLF):
//   A. CONTROL: a save with no edit is byte-identical;
//   B. deleting the first division of a group removes exactly its lines: both headers now sit above the next division of
//      that group, every blank line and trailing tab elsewhere is as it was;
//   C. an edit of one division's experience changes exactly that line;
//   D. deleting the first division of a group whose next division has its own caption drops the deleted one's header
//      and keeps the caption and the blank line that set the group apart;
//   E. deleting a whole group drops its header and leaves one blank line between the groups around it, not two;
//   F. B in a CRLF file leaves every line CRLF.
// Back-out controls: with the original layout not read (`layout` null) B, C, D and E fail; with _reindentComments
// trimming again B and C fail on the trailing tabs.
// No fixed port (listen(0)); every file is in this test's own mkdtemp folder, the base game a fixture of its own.
"use strict";
require("./testlib-own-app-data.js");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const T = fs.mkdtempSync(path.join(os.tmpdir(), "nova-oob-header-"));
for (const [k, sub] of [["NOVA_HOME_DIR", "home"], ["HOI4_USER_DIR", "hoi4-user"], ["NOVA_DOCUMENTS_DIR", "Documents"],
  ["HOI4_MODS_ROOT", "mods"], ["HOI4_WORKSHOP_ROOT", "workshop"]]) {
  process.env[k] = path.join(T, sub);
  fs.mkdirSync(process.env[k], { recursive: true });
}
const write = (p, text) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p; };
const GAME = path.join(T, "game");
write(path.join(GAME, "hoi4.exe"), "");
process.env.HOI4_ROOT = GAME;
process.env.NOVA_TEST_GAME_DETECTION = "off";
require("./safe-write.js");

const fails = [];
let checks = 0;
function rec(label, cond, detail) {
  checks++;
  if (cond) console.log("  ok   " + label);
  else {
    fails.push(label);
    console.log("  FAIL " + label + (detail === undefined ? "" : "  -> " + String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  }
}
const sha = (p) => crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex");

const div = (n, extra) => [
  `\tdivision = {${n === 1 ? "\t# \"1st\"" : ""}`,
  `\t\tname = "${n}th Infantry"`,
  `\t\tlocation = ${n}`,
  "\t\tdivision_template = \"Infantry\"",
  ...(extra || []),
  "\t}",
];
const D1 = div(1, ["\t\tstart_experience_factor = 0.3"]);
const D2 = div(2, ["\t\tstart_experience_factor = 0.3"]);
const D3 = div(3), D4 = div(4), D5 = div(5);
const LINES = [
  "division_template = {",
  "\tname = \"Infantry\"",
  "\tregiments = {",
  "\t\tinfantry = { x = 0 y = 0 }",
  "\t}",
  "}",
  "",
  "units = {",
  "\t######## General Staff ########",
  "\t### First Army ###\t",
  ...D1,
  ...D2,
  "",
  "\t### Second Army ###\t",
  ...D3,
  "\t# 4th: the reserve",
  ...D4,
  "",
  "\t### Third Army ###",
  ...D5,
  "\t#division = { name = \"6th Infantry\" location = 6 division_template = \"Infantry\" }",
  "}",
  "",
];
const ORIG = LINES.join("\n");
const without = (...blocks) => {
  let s = ORIG;
  for (const b of blocks) s = s.replace(b.join("\n") + "\n", () => "");
  return s;
};

let modN = 0;
function makeMod(eolStr) {
  const dir = path.join(process.env.HOI4_MODS_ROOT, `zzh_${++modN}`);
  write(path.join(dir, "descriptor.mod"), `version="1.0"\nname="ZZH ${modN}"\nsupported_version="1.*"\n`);
  write(path.join(dir, "history", "countries", "ZZH - Headerland.txt"), "capital = 1\noob = \"ZZH_1936\"\n");
  return { dir, abs: write(path.join(dir, "history", "units", "ZZH_1936.txt"), LINES.join(eolStr)) };
}

const { createApp } = require("./server.js");
const server = createApp().listen(0, "127.0.0.1", async () => {
  const BASE = `http://127.0.0.1:${server.address().port}`;
  // One page session: load the army, change the divisions the page holds, post what army.js save() posts.
  const pageSave = async (mod, edit) => {
    const d = await (await fetch(`${BASE}/api/army?modPath=${encodeURIComponent(mod.dir)}&tag=ZZH`)).json();
    let divisions = (d.divisions || []).slice();
    divisions = edit(divisions) || divisions;
    const templates = (d.templates || []).map((t) => ({ name: t.name, regiments: t.regiments, support: t.support, priority: t.priority,
      division_names_group: t.division_names_group || undefined, _origName: t.name, _dirty: false }));
    const r = await fetch(`${BASE}/api/army/save`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ modPath: mod.dir, tag: "ZZH", file: d.file, templates, divisions, baseFingerprint: d.fingerprint || "" }),
    });
    return { status: r.status, body: await r.json().catch(() => null), loaded: d };
  };
  const named = (n) => (x) => x.name === `${n}th Infantry`;
  const drop = (...ns) => (divs) => divs.filter((x) => !ns.some((n) => named(n)(x)));
  try {
    console.log("\n[A] CONTROL: a save with no edit");
    {
      const mod = makeMod("\n");
      const before = sha(mod.abs);
      const r = await pageSave(mod, () => null);
      rec("the page loaded the file and its five divisions", r.loaded && r.loaded.file === "ZZH_1936.txt" && (r.loaded.divisions || []).length === 5, r.loaded);
      rec("the save answers ok", r.status === 200 && r.body && r.body.ok === true, r.body);
      rec("the file is byte-identical", sha(mod.abs) === before, fs.readFileSync(mod.abs, "utf8"));
    }

    console.log("\n[B] deleting the first division of a group");
    {
      const mod = makeMod("\n");
      const r = await pageSave(mod, drop(1));
      rec("the save answers ok, with four divisions", r.status === 200 && r.body && r.body.ok === true && r.body.divisions === 4, r.body);
      const after = fs.readFileSync(mod.abs, "utf8");
      rec("exactly the deleted division's lines are gone", after === without(D1), after);
      rec("both headers sit directly above the next division of the group",
        after.includes("\t######## General Staff ########\n\t### First Army ###\t\n" + D2[0] + "\n"), after);
    }

    console.log("\n[C] editing one division's experience");
    {
      const mod = makeMod("\n");
      const r = await pageSave(mod, (divs) => divs.map((x) => (named(2)(x) ? Object.assign({}, x, { experience: 0.5, _dirty: true }) : x)));
      rec("the save answers ok", r.status === 200 && r.body && r.body.ok === true, r.body);
      const after = fs.readFileSync(mod.abs, "utf8");
      rec("exactly that line changed", after === ORIG.replace(D2.join("\n"), () => D2.join("\n").replace("start_experience_factor = 0.3", "start_experience_factor = 0.5")), after);
    }

    console.log("\n[D] deleting the first division of a group whose next one has its own caption");
    {
      const mod = makeMod("\n");
      const r = await pageSave(mod, drop(3));
      rec("the save answers ok", r.status === 200 && r.body && r.body.ok === true, r.body);
      const after = fs.readFileSync(mod.abs, "utf8");
      const want = ORIG.replace(["\t### Second Army ###\t", ...D3, ""].join("\n"), () => "");
      rec("the deleted division goes with its header; the caption and the blank line before it stay", after === want, after);
    }

    console.log("\n[E] deleting a whole group");
    {
      const mod = makeMod("\n");
      const r = await pageSave(mod, drop(3, 4));
      rec("the save answers ok", r.status === 200 && r.body && r.body.ok === true, r.body);
      const after = fs.readFileSync(mod.abs, "utf8");
      const want = ORIG.replace(["", "\t### Second Army ###\t", ...D3, "\t# 4th: the reserve", ...D4, ""].join("\n"), () => "");
      rec("the group's header goes, and one blank line is left between the groups around it", after === want, after);
    }

    console.log("\n[F] B in a CRLF file");
    {
      const mod = makeMod("\r\n");
      const r = await pageSave(mod, drop(1));
      rec("the save answers ok", r.status === 200 && r.body && r.body.ok === true, r.body);
      const b = fs.readFileSync(mod.abs);
      let crlf = 0, lf = 0;
      for (let i = 0; i < b.length; i++) if (b[i] === 0x0a) { if (i > 0 && b[i - 1] === 0x0d) crlf++; else lf++; }
      rec("every line is still CRLF", lf === 0 && crlf > 20, { crlf, lf });
      rec("…and the file is B's, line for line", b.toString("utf8") === without(D1).replace(/\n/g, "\r\n"), b.toString("utf8"));
    }

    console.log(`\n=== a division delete keeps the group header: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((f) => console.log("   FAILED: " + f)); process.exitCode = 1; }
  } catch (e) {
    console.error("HARNESS ERROR", e && e.stack ? e.stack.split("\n").slice(0, 6).join("\n") : e);
    process.exitCode = 1;
  } finally {
    try { server.closeAllConnections(); } catch (_) {}
    server.close();
    try { fs.rmSync(T, { recursive: true, force: true, maxRetries: 3 }); } catch (_) {}
  }
});
server.on("error", (e) => { console.error("listen error:", e.message); process.exitCode = 1; });
