// ⛔ #a-valid-loc-file-is-not-rewritten — PICKING A VALID LOCALISATION FILE LEAVES IT EXACTLY AS IT WAS.
//
// The focus editor's "pick a localisation file" sends the chosen file to /api/localization/validate, which repairs a missing
// `l_english:` header and otherwise leaves the file alone. It decided "otherwise" by comparing the repaired text with what it
// read, and ensureOrRepairLocalizationHeader strips the BOM from what it returns. A valid file has a BOM (HOI4 requires one),
// so the two never compared equal: every pick rewrote the file unchanged and filed one more backup of it into the capped
// backup pool, each pick pushing an older backup of the modder's real work out. /api/localization/create, given a file that
// already exists, made the same comparison. Both now compare without the BOM on both sides.
//
// Sent as the page sends it: { path } (the absolute path the picker returned, no modPath, so the active mod is the root) for
// validate; { path, modPath } for create, which is how its callers reach it. A file that really lacks its header is still
// repaired, BOM and all: that is the control that the endpoint still writes when it should.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");

// Every folder Nova writes to is this test's own, set BEFORE server.js loads, which reads them as it loads.
const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-valid-loc-untouched-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods");
for (const d of [APP, MODS, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "workshop")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"), HOI4_ROOT: "", NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
const S = require("./server.js");
const { BACKUP_DIR } = require("./safe-write.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 500)));
  if (!ok) fails.push(label);
};

const BOM = String.fromCharCode(0xfeff);
const MOD = path.join(MODS, "validloc");
const ENG = path.join(MOD, "localisation", "english");
fs.mkdirSync(ENG, { recursive: true });
fs.writeFileSync(path.join(MOD, "descriptor.mod"), 'name="Valid Loc"\nsupported_version="1.16.*"\n', "utf8");
const FILES = {
  "valid_lf_l_english.yml": BOM + 'l_english:\n FOC_a:0 "Alpha"\n FOC_a_desc:0 "Its words"\n',
  "valid_crlf_l_english.yml": BOM + 'l_english:\r\n FOC_b:0 "Beta"\r\n',
  "valid_banner_l_english.yml": BOM + '# A banner the author wrote\r\n# second line\r\nl_english:\r\n FOC_c:0 "Gamma"\r\n',
};
for (const [n, body] of Object.entries(FILES)) fs.writeFileSync(path.join(ENG, n), body, "utf8");
const HEADLESS = path.join(ENG, "headless_l_english.yml");
fs.writeFileSync(HEADLESS, BOM + ' FOC_d:0 "Delta"\n', "utf8");
const backupsOf = (name) => (fs.existsSync(BACKUP_DIR) ? fs.readdirSync(BACKUP_DIR).filter((n) => n.endsWith(name)).length : 0);

S.setActiveRoot(MOD); // the picker's request carries no modPath: the endpoint reads the active mod
const server = S.createApp().listen(0, "127.0.0.1", async () => {
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = async (u, body) => {
    const r = await fetch(base + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  try {
    for (const name of Object.keys(FILES)) {
      const abs = path.join(ENG, name);
      console.log(`\n[${name}] picked twice, then created over`);
      const bytes = fs.readFileSync(abs);
      const mtime = fs.statSync(abs).mtimeMs;
      for (const n of [1, 2]) {
        const r = await post("/api/localization/validate", { path: abs });
        rec(`pick ${n}: validate answers ok with the file's path`, r.status === 200 && r.body && r.body.ok && path.resolve(r.body.path) === path.resolve(abs), r.body);
      }
      const c = await post("/api/localization/create", { path: `localisation/english/${name}`, modPath: MOD });
      rec("create over the existing file answers ok", c.status === 200 && c.body && c.body.ok, c.body);
      rec("the file is byte-identical", fs.readFileSync(abs).equals(bytes), JSON.stringify(fs.readFileSync(abs, "utf8").slice(0, 80)));
      rec("…was not rewritten", fs.statSync(abs).mtimeMs === mtime, [mtime, fs.statSync(abs).mtimeMs]);
      rec("…and no backup of it was filed", backupsOf(name) === 0, backupsOf(name));
    }

    console.log("\n[control] a file with no header is still repaired");
    const r = await post("/api/localization/validate", { path: HEADLESS });
    rec("validate answers ok", r.status === 200 && r.body && r.body.ok, r.body);
    const fixed = fs.readFileSync(HEADLESS, "utf8");
    rec("the header was added, BOM first", fixed.startsWith(BOM + "l_english:"), JSON.stringify(fixed.slice(0, 40)));
    rec("…its key kept", fixed.includes(' FOC_d:0 "Delta"'), JSON.stringify(fixed));
    rec("…and the repair was backed up first", backupsOf("headless_l_english.yml") === 1, backupsOf("headless_l_english.yml"));
    const again = fs.readFileSync(HEADLESS);
    await post("/api/localization/validate", { path: HEADLESS });
    rec("picking the repaired file again changes nothing", fs.readFileSync(HEADLESS).equals(again) && backupsOf("headless_l_english.yml") === 1,
      backupsOf("headless_l_english.yml"));
  } catch (e) {
    console.error("HARNESS ERROR", e && e.stack ? e.stack.split("\n").slice(0, 8).join("\n") : e);
    fails.push("harness");
  } finally {
    try { server.closeAllConnections(); } catch (_) {}
    server.close();
    try { fs.rmSync(SBX, { recursive: true, force: true }); } catch (_) {}
    console.log(`\n=== a valid loc file is not rewritten: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((f) => console.log("   FAILED: " + f)); process.exitCode = 1; }
    if (checks < 20) { console.log(`   too few checks (${checks})`); process.exitCode = 1; }
  }
});
server.on("error", (e) => { console.error("listen error:", e.message); process.exitCode = 1; });
