// ⛔ #a-bom-click-took-two-backups — ONE "🩹 ADD THE BOM" CLICK TAKES ONE BACKUP OF THE FILE IT RE-SAVES.
//
// Mod Health's card fix for a localisation file with no BOM (POST /api/modhealth/fix, rule loc_missing_bom) copied the file into
// the backup pool itself (backupExisting, reason ai-autofix-bom) and then wrote it with writeUtf8BomFile, which backs it up again
// through safeModWrite: two copies of the same bytes, 10 to 17 ms apart, per click, in a pool that keeps the newest 200. So every
// click pushed one more older backup of the modder's work out of the pool. The UTF-16 branch did the same. Its sibling, the
// missing-name card, was fixed the same way for 1.0.8 (test-a-card-fix-does-not-decode-a-legacy-localisation-file.js).
//
// Through the requests the Mod Health page sends (public/modhealth.js): GET /api/mod/index?fresh=1&modPath=, then the card's
// POST /api/modhealth/fix { modPath, problem, apiKey }, with the row exactly as the scan gave it.
//   · a UTF-8 file with no BOM: re-saved with one, and nothing else changed; exactly ONE backup of it, byte-identical to what was
//     there, and the one the answer names;
//   · a UTF-16 file: converted, every character kept; exactly ONE backup, holding the UTF-16 bytes, named by the answer;
//   · a second click on the same card changes nothing and takes no backup;
//   · ⭐ the copy kept is the WRITER'S, under the name it always had: a pool name spells out the file's whole path, NTFS allows 255
//     characters in one name, and a longer reason ("ai-autofix-bom", the route's own copy's) gives a longer name. In a mod folder
//     deep enough that the writer's name is exactly 255 characters (the folder's length is derived, not typed), that copy is still
//     taken, for a UTF-8 file and a UTF-16 one. Keeping the route's copy instead cost those clicks their only backup.
// Binds port 0. Its app data, mods folder, home, game user folder, Documents, an empty Workshop and a stand-in game folder are
// temp folders of its own.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-bom1-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game");
for (const d of [APP, MODS, GAME, path.join(SBX, "workshop"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "home")]) {
  fs.mkdirSync(d, { recursive: true });
}
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"),
  HOI4_MODS_ROOT: MODS, HOI4_ROOT: GAME, HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"),
  NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
const { createApp } = require("./server.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 400)));
  if (!ok) fails.push(label);
};
const W = (root, rel, body) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body); return p; };
const BACKUPS = path.join(APP, "NovaModdingSuite", "backups");
const backupsOf = (fileName) => { try { return fs.readdirSync(BACKUPS).filter((n) => n.endsWith("__" + fileName)); } catch (_) { return []; } };

// "Brésil", CRLF, no BOM: the shape a file saved by a Windows editor has. And the same text as UTF-16 LE with its BOM.
const UTF8_BYTES = Buffer.from("l_english:\r\n bom1_a:0 \"Brésil\"\r\n", "utf8");
const UTF16_BYTES = Buffer.concat([Buffer.from([0xFF, 0xFE]), Buffer.from("l_english:\r\n bom1_b:0 \"Brésil\"\r\n", "utf16le")]);

(async () => {
  const server = await new Promise((res, rej) => { const s = createApp().listen(0, "127.0.0.1", () => res(s)); s.on("error", rej); });
  const BASE = "http://127.0.0.1:" + server.address().port;
  const post = async (ep, body) => (await fetch(BASE + ep, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
  const scan = async (root) => (await (await fetch(BASE + "/api/mod/index?fresh=1&modPath=" + encodeURIComponent(root))).json()).problems || [];
  try {
    const root = path.join(MODS, "bom1");
    W(root, "descriptor.mod", 'version="1.0"\nname="bom1"\nsupported_version="1.20.*"\n');
    W(MODS, "bom1.mod", `version="1.0"\nname="bom1"\nsupported_version="1.20.*"\npath="${root.replace(/\\/g, "/")}"\n`);
    const utf8File = W(root, "localisation/english/bom1_plain_l_english.yml", UTF8_BYTES);
    const utf16File = W(root, "localisation/english/bom1_wide_l_english.yml", UTF16_BYTES);
    const rows = (await scan(root)).filter((p) => p.rule === "loc_missing_bom");
    const rowFor = (name) => rows.find((p) => String(p.file).endsWith(name));
    rec("the scan reports both files as missing their BOM", !!rowFor("bom1_plain_l_english.yml") && !!rowFor("bom1_wide_l_english.yml"), rows);

    for (const [label, file, name, original, check] of [
      ["a UTF-8 file with no BOM", utf8File, "bom1_plain_l_english.yml", UTF8_BYTES,
        (after) => after.length === UTF8_BYTES.length + 3 && after[0] === 0xEF && after[1] === 0xBB && after[2] === 0xBF && after.slice(3).equals(UTF8_BYTES)],
      ["a UTF-16 file", utf16File, "bom1_wide_l_english.yml", UTF16_BYTES,
        (after) => after[0] === 0xEF && after[1] === 0xBB && after[2] === 0xBF && after.toString("utf8").includes("bom1_b:0 \"Brésil\"")],
    ]) {
      console.log(`\n-- ${label} --`);
      const problem = rowFor(name);
      if (!problem) continue;
      const r = await post("/api/modhealth/fix", { modPath: root, problem, apiKey: "" });
      rec("the card's fix is done", r.ok === true && r.mode === "bom", r);
      const after = fs.readFileSync(file);
      rec("…the file is UTF-8 with a BOM, its text kept", check(after), after.toString("hex").slice(0, 80));
      const taken = backupsOf(name);
      rec("⭐⭐ exactly ONE backup of the file was taken for the one click", taken.length === 1, taken);
      if (taken.length >= 1) {
        const bp = path.join(BACKUPS, taken[0]);
        rec("…byte-identical to what was there before the click", fs.readFileSync(bp).equals(original), fs.readFileSync(bp).toString("hex").slice(0, 80));
        rec("…and it is the one the answer names", path.resolve(String(r.backupPath || "")) === path.resolve(bp), { named: r.backupPath, found: bp });
      }
      const again = await post("/api/modhealth/fix", { modPath: root, problem, apiKey: "" });
      rec("a second click answers that the file already has its BOM", again.ok === true && /already has a UTF-8 BOM/.test(String(again.summary || "")), again);
      rec("…and changes nothing, taking no backup", fs.readFileSync(file).equals(after) && backupsOf(name).length === 1, backupsOf(name));
    }

    console.log("\n-- a mod folder deep enough that the writer's own backup name is 255 characters: the click still takes its one copy --");
    {
      // The folder's length is DERIVED, from the pool's own naming (buildBackupPath, as test-generate-land-keeps-a-copy-of-every-file-
      // it-changes.js derives its own): the shortest folder for which the writer's name for these files reaches 255 characters, the most
      // NTFS allows in one name. The route's own copy's reason is two characters longer, so its name is one the disk refuses.
      const { buildBackupPath } = require("./safe-write.js");
      const nameOf = (abs, reason) => path.basename(buildBackupPath(abs, reason)).length;
      const DEEP_FILES = [["deep_l_english.yml", UTF8_BYTES], ["wide_l_english.yml", UTF16_BYTES]];   // names of one length
      const relOf = (name) => "localisation/english/" + name;
      let L = 1;
      while (L < 400 && nameOf(path.join(MODS, "d".repeat(L), relOf(DEEP_FILES[0][0])), "localisation") < 255) L++;
      const deep = path.join(MODS, "d".repeat(L));
      rec(`THE CONTROL: in a mod folder of ${L} characters the writer's backup name is exactly 255 characters, and the route's own copy's is longer`,
        DEEP_FILES.every(([n]) => nameOf(path.join(deep, relOf(n)), "localisation") === 255 && nameOf(path.join(deep, relOf(n)), "ai-autofix-bom") > 255), L);
      W(deep, "descriptor.mod", 'version="1.0"\nname="deep"\nsupported_version="1.20.*"\n');
      for (const [n, bytes] of DEEP_FILES) W(deep, relOf(n), bytes);
      const deepRows = (await scan(deep)).filter((p) => p.rule === "loc_missing_bom");
      for (const [n, bytes] of DEEP_FILES) {
        const problem = deepRows.find((p) => String(p.file).endsWith(n));
        const r = problem ? await post("/api/modhealth/fix", { modPath: deep, problem, apiKey: "" }) : { error: "no BOM row for " + n };
        rec(`${n}: the card's fix is done`, r.ok === true && r.mode === "bom", r);
        const taken = backupsOf(n);
        rec(`⭐⭐ ${n}: the click took its ONE backup, byte-identical, the one the answer names`,
          taken.length === 1 && fs.readFileSync(path.join(BACKUPS, taken[0])).equals(bytes)
            && path.resolve(String(r.backupPath || "")) === path.resolve(path.join(BACKUPS, taken[0])), { taken, named: r.backupPath });
      }
    }
  } catch (e) {
    console.error(e);
    fails.push("threw: " + e.message);
  } finally {
    try { server.closeAllConnections(); } catch (_) { /* older node */ }
    server.close();
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp: left to the OS */ }
  }
  if (fails.length) fails.forEach((f) => console.log("   FAILED: " + f));
  console.log("\n" + (fails.length ? "FAILED " + fails.length + "/" + checks : "PASSED " + checks + "/" + checks));
  process.exitCode = fails.length || checks < 20 ? 1 : 0;
})();
