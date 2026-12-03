// ⛔ #legacy-encoded-loc-clobbered (set-label-text) — RENAMING A RESEARCH SECTION LABEL NEVER REWRITES A FILE IN ANOTHER ENCODING.
//
// A research section label the mod already defines is edited in place in every one of the mod's files that defines it. That
// branch read each file as UTF-8 and wrote it back as UTF-8, so a Windows-1252 file came back with every accented character
// in it — on lines the rename never touched — turned into "�", and the answer was ok. Every other loc writer reads through
// readLocalizationTextForWrite, which refuses a file that is not UTF-8 with a plain message; this branch never adopted it. Now
// every file the rename would rewrite is read through it before any is written, so a second, legacy file cannot leave the
// first already rewritten: the refusal writes nothing and takes no backup.
//
// Request as research.js's Save Changes sends it: set-label-text { modPath, key, value }.
"use strict";
const fs = require("fs");
const path = require("path");
const T = require("./testlib-research-tabs.js");

const S = T.sandbox("nova-label-legacy-loc-");
const { createApp } = require("./server.js");
const C = T.checks("a label rename never garbles a legacy file");

(async () => {
  const app = await T.startServer(createApp);
  try {
    const mod = T.makeMod(S.mods, "Legacy Label");
    const dir = path.join(mod, "localisation", "english");
    fs.mkdirSync(dir, { recursive: true });
    const legacy = path.join(dir, "my_labels_l_english.yml");
    // Windows-1252: é is the single byte 0xE9, which is not UTF-8.
    const LEGACY_BYTES = Buffer.from("l_english:\n MY_SECTION_LABEL:0 \"Old\"\n MY_CAFE:0 \"Caf\xe9 cr\xe8me\"\n", "latin1");
    fs.writeFileSync(legacy, LEGACY_BYTES);

    console.log("1. The only file defining the label is Windows-1252");
    let before = T.snapDir(mod), b0 = T.backupsCount(S.appdata);
    let r = await app.post("/api/research/set-label-text", { modPath: mod, key: "MY_SECTION_LABEL", value: "New" });
    C.rec("the rename is refused", r.status === 400 && r.body.ok === false, r.body);
    C.rec("…in plain words that name the file and say how to fix it", /my_labels_l_english\.yml/.test(r.body.error || "") && /UTF-8/.test(r.body.error || ""), r.body.error);
    C.rec("…and the file is byte-identical, nothing else written, nothing backed up",
      fs.readFileSync(legacy).equals(LEGACY_BYTES) && T.noChange(T.diffSnap(before, T.snapDir(mod))) && T.backupsCount(S.appdata) === b0,
      { diff: T.diffSnap(before, T.snapDir(mod)), backups: T.backupsCount(S.appdata) - b0 });

    console.log("\n2. A UTF-8 file and the Windows-1252 one both define it: the first is not rewritten either");
    const utf = path.join(dir, "aaa_labels_l_english.yml");
    fs.writeFileSync(utf, "﻿l_english:\n MY_SECTION_LABEL:0 \"Old\"\n");
    const utfBytes = fs.readFileSync(utf);
    before = T.snapDir(mod); b0 = T.backupsCount(S.appdata);
    r = await app.post("/api/research/set-label-text", { modPath: mod, key: "MY_SECTION_LABEL", value: "New" });
    C.rec("the rename is refused", r.status === 400 && /my_labels_l_english\.yml/.test(r.body.error || ""), r.body);
    C.rec("…and neither file changed, nothing backed up",
      fs.readFileSync(utf).equals(utfBytes) && fs.readFileSync(legacy).equals(LEGACY_BYTES) && T.noChange(T.diffSnap(before, T.snapDir(mod))) && T.backupsCount(S.appdata) === b0,
      { diff: T.diffSnap(before, T.snapDir(mod)), backups: T.backupsCount(S.appdata) - b0 });

    console.log("\n3. ⭐ CONTROL: re-saved as UTF-8, the same rename goes through and keeps every other line");
    fs.writeFileSync(legacy, "﻿" + LEGACY_BYTES.toString("latin1"), "utf8");
    r = await app.post("/api/research/set-label-text", { modPath: mod, key: "MY_SECTION_LABEL", value: "New" });
    const text = fs.readFileSync(legacy, "utf8");
    C.rec("the rename answers ok and edits both files", r.status === 200 && r.body.ok === true && (r.body.files || []).length === 2, r.body);
    C.rec("…the label is renamed and the accented line is intact", /MY_SECTION_LABEL:0 "New"/.test(text) && text.includes("MY_CAFE:0 \"Café crème\"") && !text.includes("�"), text);
  } catch (err) {
    C.rec("the harness ran to the end", false, err && err.stack ? err.stack.split("\n").slice(0, 6).join(" | ") : String(err));
  } finally {
    await app.close();
    C.finish();
  }
})();
