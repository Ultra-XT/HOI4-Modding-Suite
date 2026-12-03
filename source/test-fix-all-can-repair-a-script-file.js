// ⛔ #the-fix-tier-could-only-touch-localisation — EVERY DETERMINISTIC FIX WROTE A .yml, AND THE BATCH
// RUNNER REJECTED ANYTHING ELSE OUTRIGHT WITH "No localisation file to fix."
//
// That made the tier structurally incapable of repairing a script file, however single-answer the repair
// was — the limit was the plumbing, not the judgement.
//
// add_namespace is the safest possible case to open that path with. An event id is
// `<namespace>.<number>`; HOI4 will not register the event at all unless its file declares
// `add_namespace = <namespace>`; and the namespace is DERIVED from the id the author already wrote, so
// there is nothing for Nova to choose. Mod Health reported this as an ERROR and could do nothing about it.
//
// The write goes through safeModWrite, which backs the file up and matches its existing line endings, so no
// new write path is introduced (test-mod-writes-have-one-owner.js still holds).
//
// Corpus count is 1, which is why this was previously judged not worth the work. It is here for a different
// reason: it is the first non-localisation fix, and the plumbing it opens is the point.
"use strict";

// #a-bare-test-run-writes-into-the-real-app-data — FIRST: run bare, the server this starts inherits the sandbox.
require("./safe-write.js");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const PORT = Number(process.env.NOVA_TEST_PORT || 53689);

let pass = 0, fail = 0;
const failed = [];   // named again at the end: the runner shows only the last lines of a failing file
const ok = (c, m, x) => {
  if (c) { pass++; console.log("  ok   " + m); }
  else { fail++; failed.push(m); console.log("  FAIL " + m + (x !== undefined ? "   -> " + JSON.stringify(x).slice(0, 300) : "")); }
};
const roots = [];
const mkMod = (files) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "nova-nsfix-"));
  roots.push(root);
  const W = (rel, body) => {
    const p = path.join(root, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, body, "utf8");
  };
  W("descriptor.mod", 'version="1.0"\nname="NS Fix"\nsupported_version="1.17.*"\n');
  for (const [rel, body] of Object.entries(files)) W(rel, body);
  return root;
};
const EV = (ns, n) => `country_event = {
	id = ${ns}.${n}
	title = ${ns}.${n}.t
	desc = ${ns}.${n}.d
	is_triggered_only = yes
	option = { name = ${ns}.${n}.a }
}
`;

const appdata = fs.mkdtempSync(path.join(os.tmpdir(), "nova-nsfix-appdata-"));
roots.push(appdata);
// GEMINI_API_KEY empty: the card's request below must never reach a model, even when the code under test sends it to the AI path
const srv = spawn(process.execPath, [path.join(__dirname, "server.js")], {
  env: { ...process.env, PORT: String(PORT), APPDATA: appdata, GEMINI_API_KEY: "" },
  stdio: ["ignore", "pipe", "pipe"],
});
srv.stdout.on("data", () => {}); srv.stderr.on("data", () => {});

const scan = async (root) => (await fetch(`http://127.0.0.1:${PORT}/api/mod/index?fresh=1&modPath=${encodeURIComponent(root)}`)).json();
const fixAll = async (root, problems) => (await fetch(`http://127.0.0.1:${PORT}/api/modhealth/fix-batch`, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ modPath: root, problems }),
})).json();
// what the card's own Auto-fix sends (modhealth.js's click handler): { modPath, problem, apiKey: <stored key> } — none stored, so ""
const fixOne = async (root, problem) => (await fetch(`http://127.0.0.1:${PORT}/api/modhealth/fix`, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ modPath: root, problem, apiKey: "" }),
})).json();
const nsProblems = (j) => (j.problems || []).filter((p) => p.rule === "event_namespace_undeclared");
const BOM = String.fromCharCode(0xFEFF);
const backupsDir = () => path.join(appdata, "NovaModdingSuite", "backups");
const backupsOf = (root, base) => { try { return fs.readdirSync(backupsDir()).filter((b) => b.includes(path.basename(root)) && b.endsWith("__" + base)); } catch (_) { return []; } };

(async () => {
  try {
    let up = false;
    for (let i = 0; i < 120; i++) {
      try { await fetch(`http://127.0.0.1:${PORT}/`); up = true; break; } catch (_) { await new Promise((r) => setTimeout(r, 250)); }
    }
    if (!up) { ok(false, "server came up on " + PORT); return; }

    console.log("\n-- an event whose namespace was never declared --");
    {
      const root = mkMod({ "events/a.txt": "﻿" + EV("zz_undeclared", 1) + EV("zz_undeclared", 2) });
      const before = nsProblems(await scan(root));
      ok(before.length >= 1, "the undeclared namespace is reported", before.length);

      const res = await fixAll(root, before);
      ok(!res.error, "the batch does not reject a .txt out of hand", res.error);
      ok((res.fixed || 0) >= 1, "…it reports the repair", { fixed: res.fixed, failed: res.failed });
      ok((res.filesWritten || 0) >= 1, "…and counts the script file it wrote", res.filesWritten);

      const txt = fs.readFileSync(path.join(root, "events", "a.txt"), "utf8");
      ok(/(^|\n)add_namespace = zz_undeclared(\r?\n)/.test(txt.replace(/^﻿/, "")),
        "the declaration is in the file", txt.slice(0, 60));
      ok(txt.charCodeAt(0) === 0xFEFF, "…the file's BOM is preserved");
      ok(/country_event = \{/.test(txt) && /id = zz_undeclared\.1/.test(txt), "…and the events are untouched");
      ok(nsProblems(await scan(root)).length === 0, "…so a rescan reports nothing");
    }

    console.log("\n-- one file needing TWO namespaces gets both, once each --");
    {
      const root = mkMod({ "events/b.txt": EV("ns_one", 1) + EV("ns_two", 5) + EV("ns_one", 2) });
      const before = nsProblems(await scan(root));
      ok(before.length >= 2, "both namespaces are reported", before.length);
      await fixAll(root, before);
      const txt = fs.readFileSync(path.join(root, "events", "b.txt"), "utf8");
      ok((txt.match(/add_namespace = ns_one/g) || []).length === 1, "ns_one declared exactly once",
        (txt.match(/add_namespace = ns_one/g) || []).length);
      ok((txt.match(/add_namespace = ns_two/g) || []).length === 1, "ns_two declared exactly once",
        (txt.match(/add_namespace = ns_two/g) || []).length);
      ok(nsProblems(await scan(root)).length === 0, "…and nothing is left undeclared");
    }

    console.log("\n-- a namespace the file ALREADY declares is not declared twice --");
    {
      const root = mkMod({ "events/c.txt": "add_namespace = ns_have\n\n" + EV("ns_have", 1) + EV("ns_missing", 2) });
      const before = nsProblems(await scan(root));
      ok(before.length === 1 && before[0].entityId.startsWith("ns_missing"),
        "only the genuinely missing one is reported", before.map((p) => p.entityId));
      await fixAll(root, before);
      const txt = fs.readFileSync(path.join(root, "events", "c.txt"), "utf8");
      ok((txt.match(/add_namespace = ns_have/g) || []).length === 1, "the existing declaration is not duplicated",
        (txt.match(/add_namespace = ns_have/g) || []).length);
      ok((txt.match(/add_namespace = ns_missing/g) || []).length === 1, "…and the missing one is added");
    }

    console.log("\n-- an existing declaration is recognised however it is written --");
    {
      // The "is it already declared?" test has to survive the shapes real files use: a trailing comment
      // after the declaration, CRLF endings, and odd spacing. Getting this wrong adds a second
      // add_namespace line — harmless to HOI4, but it is Nova editing a file that needed no edit.
      for (const [label, head] of [
        ["a trailing comment", "add_namespace = ns_have # the crisis chain\n\n"],
        ["CRLF endings", "add_namespace = ns_have\r\n\r\n"],
        ["no spaces around =", "add_namespace=ns_have\n\n"],
        ["leading tab", "\tadd_namespace = ns_have\n\n"],
      ]) {
        const root = mkMod({ "events/f.txt": head + EV("ns_have", 1) + EV("ns_missing", 2) });
        const before = nsProblems(await scan(root));
        await fixAll(root, before);
        const txt = fs.readFileSync(path.join(root, "events", "f.txt"), "utf8");
        const n = (txt.match(/add_namespace\s*=\s*ns_have/g) || []).length;
        ok(n === 1, `${label}: the existing declaration is not duplicated`, { count: n, head });
      }
    }

    console.log("\n-- an author's header comment stays first --");
    {
      const root = mkMod({ "events/d.txt": "# Written by someone, 1936\n# Do not reorder.\n\n" + EV("ns_after", 1) });
      await fixAll(root, nsProblems(await scan(root)));
      const lines = fs.readFileSync(path.join(root, "events", "d.txt"), "utf8").replace(/^﻿/, "").split(/\r?\n/);
      ok(lines[0].startsWith("# Written by someone"), "the comment block is still the first thing in the file", lines[0]);
      ok(lines.some((l) => l === "add_namespace = ns_after"), "…and the declaration went in after it", lines.slice(0, 6));
      const declAt = lines.findIndex((l) => l === "add_namespace = ns_after");
      const evAt = lines.findIndex((l) => /country_event/.test(l));
      ok(declAt > 1 && declAt < evAt, "…before the first event, where HOI4 wants it", { declAt, evAt });
    }

    console.log("\n-- the BUTTON has to offer it, not just the endpoint --");
    {
      // The server pass runs for anything posted to it; what decides whether "Fix all" ever posts this rule
      // is the client's tier. Miss that and the endpoint can repair a problem the UI never sends it — the
      // #deterministic-tier-typed-in-four-places failure in a new costume.
      const src = fs.readFileSync(path.join(__dirname, "public", "modhealth.js"), "utf8");
      const blk = src.slice(src.indexOf("const DETERMINISTIC_FIXES = {"));
      const tier = blk.slice(blk.indexOf("{"), blk.indexOf("\n  };") + 4);
      ok(/event_namespace_undeclared\s*:\s*true/.test(tier),
        "event_namespace_undeclared is in the client's deterministic tier", tier.slice(0, 160));
      // …and the card's dialog says what the repair does. It ADDS a line, and the generic "Re-save <file>?" is consent to something
      // else (#confirm-names-the-wrong-file). The ternary's first matching branch wins, so this one must come before the generic one.
      const { stripJsComments } = require("./testlib-strip-comments.js");
      const code = stripJsComments(src);
      const cAt = code.indexOf("const confirmMsg"), cEnd = code.indexOf("if (!confirm(confirmMsg))", cAt);
      const confirmBlock = cAt >= 0 && cEnd > cAt ? code.slice(cAt, cEnd) : "";
      const nsAt = confirmBlock.indexOf('problem.rule === "event_namespace_undeclared"');
      const genericAt = confirmBlock.indexOf('Re-save "${problem.file}"');
      ok(nsAt > 0 && genericAt > nsAt, "⭐ the card's confirm has a branch of its own for the rule, ahead of the generic re-save", { nsAt, genericAt });
      const nsBranch = nsAt > 0 && genericAt > nsAt ? confirmBlock.slice(nsAt, genericAt) : "";
      ok(/add_namespace = \$\{/.test(nsBranch) && /\$\{problem\.file\}/.test(nsBranch), "…naming the line it adds and the file it adds it to", nsBranch.slice(0, 200));
    }

    console.log("\n-- ⭐⭐⭐ the CARD's own Auto-fix repairs it too, with no AI (#the-namespace-card-went-to-the-ai) --");
    {
      // The card posted to /api/modhealth/fix, which had no branch for this rule and fell through to the AI path: "No Gemini API key
      // found" without a key, the file unchanged — and with a key stored, the whole events file sent to an online model. "Fix all"
      // shows only for two fixable problems or more, so in a mod with just this one problem the card was the only way.
      // CRLF, a BOM and a header comment, as a file saved on Windows usually is.
      const ORIGINAL = BOM + "# Header note\r\n\r\n" + EV("zz_card", 1).replace(/\n/g, "\r\n");
      const root = mkMod({ "events/card.txt": ORIGINAL });
      const file = path.join(root, "events", "card.txt");
      const before = nsProblems(await scan(root));
      ok(before.length === 1, "the one undeclared namespace is reported", before.map((p) => p.entityId));
      const bytesBefore = fs.readFileSync(file);
      const res = before.length ? await fixOne(root, before[0]) : {};
      ok(res.ok === true && !res.error, "⭐⭐⭐ the card's request is repaired, not sent to the AI", res);
      ok(res.mode === "add_namespace" && res.file === "events/card.txt", "…by the add_namespace repair, in the event's own file", { mode: res.mode, file: res.file });
      ok(/add_namespace = zz_card/.test(String(res.summary || "")), "…and the answer says what it added", res.summary);
      const txt = fs.readFileSync(file, "utf8");
      ok((txt.match(/add_namespace = zz_card/g) || []).length === 1, "the declaration is in the file exactly once", txt.slice(0, 80));
      ok(txt.startsWith(BOM + "# Header note"), "…after the BOM and the header comment, which stay first", JSON.stringify(txt.slice(0, 30)));
      ok(!/[^\r]\n/.test(txt), "…and every line keeps its CRLF ending", JSON.stringify(txt));
      ok(txt.endsWith(EV("zz_card", 1).replace(/\n/g, "\r\n")), "…and the event is untouched");
      const taken = backupsOf(root, "card.txt");
      ok(taken.length === 1 && fs.readFileSync(path.join(backupsDir(), taken[0])).equals(bytesBefore),
        "…after one backup of the file, byte-identical to what was there", taken);
      ok(nsProblems(await scan(root)).length === 0, "…so a rescan reports nothing");
      const again = before.length ? await fixOne(root, before[0]) : {};
      ok(again.ok === true && (again.namespaces || []).length === 0, "replaying the click adds nothing", again);
      ok((fs.readFileSync(file, "utf8").match(/add_namespace = zz_card/g) || []).length === 1 && backupsOf(root, "card.txt").length === 1,
        "…the file still declares it once, and no second backup was taken", backupsOf(root, "card.txt"));
    }

    console.log("\n-- an events file that is not UTF-8 is refused, by the card and by Fix all, and left byte for byte --");
    {
      // A Windows-1252 comment: 0xC9 and 0xE9 are É and é there, and not UTF-8. The pass read the file as utf8, so each came back as
      // U+FFFD and was written that way to add one line — the comment's accents lost for good. It is refused instead.
      const LEGACY = Buffer.concat([Buffer.from("# \xC9v\xE9nements de la crise\r\n\r\n", "latin1"), Buffer.from(EV("zz_legacy", 1).replace(/\n/g, "\r\n"), "utf8")]);
      const root = mkMod({});
      const file = path.join(root, "events", "legacy.txt");
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, LEGACY);
      ok(!Buffer.from(LEGACY.toString("utf8"), "utf8").equals(LEGACY), "THE CONTROL: the file really is not UTF-8");
      const before = nsProblems(await scan(root));
      ok(before.length === 1, "its undeclared namespace is reported", before.map((p) => p.entityId));
      const one = before.length ? await fixOne(root, before[0]) : {};
      ok(!one.ok && /not valid UTF-8/.test(String(one.error || "")), "⭐⭐ the card refuses it, saying why", one);
      ok(fs.readFileSync(file).equals(LEGACY), "…and the file is byte-identical");
      const all = before.length ? await fixAll(root, before) : {};
      const row = (all.results || []).find((r) => r.rule === "event_namespace_undeclared") || {};
      ok(!row.ok && /not valid UTF-8/.test(String(row.error || "")), "⭐⭐ Fix all refuses it too", all);
      ok(fs.readFileSync(file).equals(LEGACY) && backupsOf(root, "legacy.txt").length === 0, "…and it is still byte-identical, with nothing written", backupsOf(root, "legacy.txt"));
    }

    console.log("\n-- ⭐⭐ a namespace with a dot in it, by the card and by Fix all (#a-namespace-may-have-dots) --");
    {
      // The base game declares `add_namespace = MUN_czech.news`, and an event id splits on its LAST dot, so `zz_my.mod.5` is the
      // namespace "zz_my.mod". The repair refused every such id with "No event file and namespace to derive the declaration from."
      const root = mkMod({ "events/dotted.txt": EV("zz_my.mod", 5) });
      const file = path.join(root, "events", "dotted.txt");
      const before = nsProblems(await scan(root));
      ok(before.length === 1 && before[0].entityId === "zz_my.mod.5", "the dotted id is reported", before.map((p) => p.entityId));
      const res = before.length ? await fixOne(root, before[0]) : {};
      ok(res.ok === true && !res.error && (res.namespaces || [])[0] === "zz_my.mod", "⭐⭐ the card's request adds its namespace", res);
      const txt = fs.readFileSync(file, "utf8");
      ok((txt.match(/^add_namespace = zz_my\.mod$/gm) || []).length === 1, "…once, in the event's own file", txt.slice(0, 80));
      ok(nsProblems(await scan(root)).length === 0, "…so a rescan reports nothing");
    }
    {
      // Fix all, on a file that declares a namespace one character away. Unescaped, the dot in "zz_party.coalition" matched the X of
      // `add_namespace = zz_partyXcoalition`, so the pass took the namespace for declared, wrote nothing, and called it fixed.
      const DECOY = "add_namespace = zz_partyXcoalition\n\n";
      const root = mkMod({ "events/coalition.txt": DECOY + EV("zz_party.coalition", 1) + EV("zz_party.coalition", 2) });
      const file = path.join(root, "events", "coalition.txt");
      const before = nsProblems(await scan(root));
      ok(before.length === 2 && before.every((p) => p.entityId.startsWith("zz_party.coalition.")),
        "both dotted ids are reported: the decoy declares neither", before.map((p) => p.entityId));
      const all = before.length ? await fixAll(root, before) : {};
      const rows = (all.results || []).filter((r) => r.rule === "event_namespace_undeclared");
      ok(rows.length === 2 && rows.every((r) => r.ok === true), "⭐⭐ Fix all repairs both", all);
      const txt = fs.readFileSync(file, "utf8");
      ok((txt.match(/^add_namespace = zz_party\.coalition$/gm) || []).length === 1,
        "⭐ …by writing the one declaration, though a namespace a dot away is declared", txt.slice(0, 120));
      ok(txt.indexOf(DECOY) !== -1, "…and the decoy's line stays as it was");
      ok(nsProblems(await scan(root)).length === 0, "…so a rescan reports nothing");
    }

    console.log("\n-- the file is backed up first, like every other fix --");
    {
      const root = mkMod({ "events/e.txt": EV("ns_backup", 1) });
      await fixAll(root, nsProblems(await scan(root)));
      let backups = [];
      try { backups = fs.readdirSync(path.join(appdata, "NovaModdingSuite", "backups")); } catch (_) {}
      ok(backups.some((b) => /e\.txt/i.test(b) || /add-namespace/i.test(b)),
        "a backup of the script file exists", backups.slice(-3));
    }
  } catch (e) {
    ok(false, "threw: " + e.message + "\n" + e.stack);
  } finally {
    try { srv.kill(); } catch (_) {}
    setTimeout(() => { try { srv.kill("SIGKILL"); } catch (_) {} }, 800);
    for (const r of roots) { try { fs.rmSync(r, { recursive: true, force: true }); } catch (_) { /* scratch only */ } }
    for (const m of failed) console.log("   FAILED: " + m);
    console.log("\n" + (fail ? "FAILED " + fail + "/" + (pass + fail) : "PASSED " + pass + "/" + pass));
    process.exitCode = fail ? 1 : 0;
    setTimeout(() => process.exit(fail ? 1 : 0), 1200);
  }
})();
