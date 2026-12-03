// #mio-trait-delete-grafts-onto-the-next — DELETING A COMPANY TRAIT GAVE ITS SCRIPT TO THE NEXT ONE, AND POINTED EVERY
// REFERENCE TO IT AT THE NEXT ONE.
//
// The editor sends no per-trait previous token, so the writer tells a renamed trait by POSITION: a trait whose token is
// not on disk, standing where a trait now gone used to stand, is taken to be that trait renamed — its un-modelled script
// is put back on it and every reference to the old token follows. Deleting a trait with the editor's "× remove" moves
// the next trait up into the deleted one's place, and when that next trait had nothing of its own to keep, it was taken
// for the deleted one renamed: it gained the deleted trait's `mutually_exclusive = { … }`, and the next trait's
// `all_parents = { <deleted> }` and another's `mutually_exclusive = { <deleted> }` were rewritten to name it, which
// changes the tree in game. The Save said it had saved. 1.0.8's release branch did this already for a trait with
// un-modelled script; keeping the notes inside a trait (#mio-trait-notes-dropped) made a trait with only a note one too.
//
// A rename is a token gone from the block AND a token new to it. The token of a trait that moved up is not new.
// Each surviving trait is compared, byte for byte, with a no-edit save of the same company; a rename is checked
// alongside, so the guard cannot pass by never renaming anything.
//
// Binds port 0 (the OS picks it), so it claims none. Every write stays in this test's own temp folder: its app data,
// home, game user folder, Documents, mods folder, an empty Workshop and a stand-in game folder (HOI4_ROOT).
// Run: node test-a-deleted-company-trait-moves-nothing-onto-the-next.js
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-miotraitdel-"));
const APP = path.join(ROOT, "appdata");
const GAME = path.join(ROOT, "game");
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(ROOT, "home"),
  HOI4_USER_DIR: path.join(ROOT, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(ROOT, "Documents"),
  HOI4_MODS_ROOT: path.join(ROOT, "mods"), HOI4_WORKSHOP_ROOT: path.join(ROOT, "workshop"),
  HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off",
});
for (const d of ["appdata", "home", "hoi4-user", "Documents", "mods", "workshop", "game"]) fs.mkdirSync(path.join(ROOT, d), { recursive: true });
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const server = require("./server.js");
const M = require("./testlib-mio-client.js");

const fails = [];
let checks = 0;
function rec(label, cond, detail) {
  checks++;
  if (cond) console.log("  ok   " + label);
  else {
    const why = String(JSON.stringify(detail === undefined ? "" : detail)).slice(0, 400);
    fails.push(label + "  -> " + why); // the runner shows only the tail, so the summary carries the detail
    console.log("  FAIL " + label + "  -> " + why);
  }
}
rec("PRECONDITION: the page's inferType, isTok and rowsFromObj are in hand", M.pageOk, Object.keys(M.page));

const MODS = process.env.HOI4_MODS_ROOT;
const MOD = path.join(MODS, "miotraitdel");
const ORG_DIR = path.join(MOD, "common", "military_industrial_organization", "organizations");
fs.mkdirSync(ORG_DIR, { recursive: true });
fs.writeFileSync(path.join(MOD, "descriptor.mod"), 'name="miotraitdel"\nsupported_version="1.20.*"\n');
fs.writeFileSync(path.join(MODS, "miotraitdel.mod"), `name="miotraitdel"\npath="${MOD.split(path.sep).join("/")}"\nsupported_version="1.20.*"\n`);

const trait = (token, x, extra) => [
  "\ttrait = {",
  `\t\ttoken = ${token}${extra && extra.tokenNote ? " " + extra.tokenNote : ""}`,
  `\t\tname = ${token}`,
  `\t\tposition = { x = ${x} y = 0 }`,
  ...((extra && extra.lines) || []).map((l) => "\t\t" + l),
  "\t\tequipment_bonus = {",
  "\t\t\treliability = 0.05",
  "\t\t}",
  "\t}",
];
const company = (id, traits) => [
  `${id} = {`,
  "\ticon = GFX_idea_generic_tank_manufacturer_1",
  "\tallowed = { original_tag = GER }",
  "\tequipment_type = { mio_cat_eq_all_medium_tank }",
  "\tresearch_categories = { CAT_armor }",
  ...traits.flat(),
  "}",
  "",
].join("\n");
// The deleted trait carries script of its own (the shape release-1.0.8 already grafted), a trait with only a note on its
// token line (the shape keeping the notes added), and one in the middle of the tree. The trait after each is PLAIN: it
// has nothing of its own to keep, which is what let the positional guess take it.
const CASES = [
  {
    title: "a trait with script of its own, ahead of a plain one", id: "VGT_script_organization", file: "script.txt", del: "vgt_a",
    text: company("VGT_script_organization", [
      trait("vgt_a", 0, { lines: ["mutually_exclusive = { vgt_z }"] }),
      trait("vgt_b", 1),
      trait("vgt_c", 2, { lines: ["all_parents = { vgt_a }"] }),
      trait("vgt_z", 3, { lines: ["mutually_exclusive = { vgt_a }"] }),
    ]),
  },
  {
    title: "a trait whose only extra is a note on its token line, ahead of a plain one", id: "VGT_note_organization", file: "note.txt", del: "vgn_a",
    text: company("VGT_note_organization", [
      trait("vgn_a", 0, { tokenNote: "# a note on the first trait" }),
      trait("vgn_b", 1),
      trait("vgn_c", 2, { lines: ["all_parents = { vgn_a }"] }),
    ]),
  },
  {
    title: "a trait in the middle, with script of its own, ahead of a plain one", id: "VGT_middle_organization", file: "middle.txt", del: "vgm_b",
    text: company("VGT_middle_organization", [
      trait("vgm_a", 0),
      trait("vgm_b", 1, { lines: ["ai_will_do = { factor = 7 }", "available = { has_tech = basic_light_tank }"] }),
      trait("vgm_c", 2),
      trait("vgm_d", 3, { lines: ["any_parent = { vgm_b }"] }),
    ]),
  },
];
for (const c of CASES) fs.writeFileSync(path.join(ORG_DIR, c.file), c.text);

// Each `trait = { … }` block of a written company, by its token: from a `\ttrait = {` line to the next `\t}` line.
function traitBlocks(text) {
  const out = new Map();
  const lines = String(text).replace(/\r/g, "").split("\n");
  for (let i = 0; i < lines.length; i++) {
    if (!/^\ttrait = \{/.test(lines[i])) continue;
    let j = i + 1;
    while (j < lines.length && !/^\t\}/.test(lines[j])) j++;
    const block = lines.slice(i, j + 1).join("\n");
    const tok = (/\btoken = ([^\s#]+)/.exec(block) || [])[1] || `#${i}`;
    out.set(tok, block);
    i = j;
  }
  return out;
}

const srv = server.createApp().listen(0, "127.0.0.1", async () => {
  const PORT = srv.address().port;
  const get = (u) => fetch(`http://127.0.0.1:${PORT}${u}`).then((r) => r.json());
  const post = (u, b) => fetch(`http://127.0.0.1:${PORT}${u}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json());
  // What the editor sends: /api/mio/detail into the draft, then save(); `change` stands in for the form.
  const save = async (id, change) => {
    const j = await get(`/api/mio/detail?id=${encodeURIComponent(id)}&modPath=${encodeURIComponent(MOD)}`);
    if (!j || !j.ok) return { ok: false, error: "detail: " + (j && j.error) };
    const body = M.editorBody(j, MOD);
    if (change) change(body);
    return post("/api/mio", body);
  };
  try {
    for (const c of CASES) {
      const abs = path.join(ORG_DIR, c.file);
      console.log(`\n[${c.title}: ${c.del} deleted with "× remove", then Save]`);
      let r = await save(c.id);
      rec("a no-edit Save went through (the baseline)", r && r.ok, r);
      const baseline = traitBlocks(fs.readFileSync(abs, "utf8"));
      rec("PRECONDITION: the baseline holds the trait to delete", baseline.has(c.del), [...baseline.keys()]);
      r = await save(c.id, (body) => { body.traits = body.traits.filter((t) => t.token !== c.del); }); // the trait's × button: d.traits.splice
      rec("the Save with the trait removed went through", r && r.ok, r);
      const after = traitBlocks(fs.readFileSync(abs, "utf8"));
      rec("the deleted trait is gone", !after.has(c.del) && after.size === baseline.size - 1, [...after.keys()]);
      const changed = [...baseline.keys()].filter((t) => t !== c.del && after.get(t) !== baseline.get(t));
      rec("⭐ every other trait is exactly what a no-edit save writes: nothing of the deleted one moved onto the next, and no reference was renamed",
        changed.length === 0, changed.map((t) => ({ trait: t, was: baseline.get(t), now: after.get(t) || "(missing)" })));
      const refs = [...after.values()].join("\n").match(new RegExp(`\\b${c.del}\\b`, "g")) || [];
      const refsBefore = [...baseline.entries()].filter(([t]) => t !== c.del).map(([, b]) => b).join("\n").match(new RegExp(`\\b${c.del}\\b`, "g")) || [];
      rec("…and the references to the deleted trait still name it, as the modder left them", refs.length === refsBefore.length && refsBefore.length > 0, { before: refsBefore.length, after: refs.length });
    }

    // ── the control: a RENAME still carries the trait's script and moves its references ────────────────────────────
    console.log("\n[the control: vgt_a renamed to vgt_a2 in the first company, then Save]");
    {
      const c = CASES[0];
      const abs = path.join(ORG_DIR, c.file);
      fs.writeFileSync(abs, c.text);
      let r = await save(c.id);
      rec("a no-edit Save went through (the baseline)", r && r.ok, r);
      const baseline = traitBlocks(fs.readFileSync(abs, "utf8"));
      r = await save(c.id, (body) => { body.traits = body.traits.map((t) => (t.token === "vgt_a" ? { ...t, token: "vgt_a2" } : t)); });
      rec("the Save with the trait renamed went through", r && r.ok, r);
      const after = traitBlocks(fs.readFileSync(abs, "utf8"));
      const renamed = (b) => b.replace(/\bvgt_a\b/g, "vgt_a2");
      const expect = new Map([...baseline.entries()].map(([t, b]) => [t === "vgt_a" ? "vgt_a2" : t, renamed(b)]));
      const a2 = after.get("vgt_a2") || "";
      rec("⭐ the renamed trait keeps its own script (mutually_exclusive = { vgt_z })", /\n\t\tmutually_exclusive = \{ vgt_z \}\n/.test(a2) && !after.has("vgt_a"), { now: a2 || "(missing)", tokens: [...after.keys()] });
      const otherDiff = ["vgt_b", "vgt_c", "vgt_z"].filter((t) => after.get(t) !== expect.get(t));
      rec("⭐ …and every reference to it follows the rename, while the plain trait is untouched", otherDiff.length === 0,
        otherDiff.map((t) => ({ trait: t, was: expect.get(t), now: after.get(t) || "(missing)" })));
    }
  } catch (e) {
    rec("the run finished without an exception", false, e && e.stack);
  } finally {
    try { srv.closeAllConnections(); } catch (_) {}
    srv.close();
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
    console.log(`\ntest-a-deleted-company-trait-moves-nothing-onto-the-next: ${checks - fails.length}/${checks} checks passed`);
    if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exitCode = 1; }
  }
});
srv.on("error", (e) => { console.error("listen error:", e.message); process.exit(1); });
