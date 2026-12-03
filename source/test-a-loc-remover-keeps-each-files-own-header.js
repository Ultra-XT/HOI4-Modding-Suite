// ⛔ #a-loc-remover-gave-a-translation-an-english-header — TAKING A KEY OUT OF A TRANSLATION CHANGES THAT KEY'S LINE AND NOTHING ELSE.
//
// removeEventLocalizationLines (an event's Save sweep, its delete and its rename) and removeIdeaLocalizationLines (a spirit's
// delete and rename) ran every file they changed through ensureOrRepairLocalizationHeader, which knows only `l_english:`. So
// every translation holding one of the keys came back opening with `l_english:` above its own `l_french:`: deleting Millennium
// Dawn's nepal.1 (on a copy) did it to all nine of its translations, and deleting the spirit NEP_National_Unity_Campaign did it
// again. Their key pattern began `^\s*`, which under the m flag also starts between the \r and \n of a CRLF line break and took
// the blank lines above the key with it; a file-wide `\n{3,}` collapse then rewrote every run of blank lines in the file, and on
// a CRLF file left lone carriage returns where a blank line had been (The Road to 56's ADR_l_english.yml, deleting andorra.1:
// ` #events\r\r\r\r\r\n`). removeExactKeyLocalizationLines, the decision and character remover, learnt all of this in 1.0.7
// (#loc-remove-gave-a-translation-an-english-header, #loc-remove-touched-the-line-above); these two never adopted it.
//
// Pinned here:
//   1. the two removers, called directly on a fixture in three languages (one CRLF): only the key lines go, each with its own
//      line break; the header, the blank lines and the line endings stay; a file nothing is taken out of is not written;
//   2. through the server with the pages' own payloads: the Events page's delete and the Spirits page's delete;
//   3. on real files when they are installed (read-only, copied into this test's sandbox): Millennium Dawn's Nepal events and
//      spirits in all their languages, and The Road to 56's Andorra events (CRLF). The fixture half always runs.
// Binds port 0, so it claims none. Every folder Nova writes to is this test's own mkdtemp sandbox.
// Run: node test-a-loc-remover-keeps-each-files-own-header.js
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-locremover-header-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods"), GAME = path.join(SBX, "game");
for (const d of [APP, MODS, GAME, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "workshop")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"), HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const S = require("./server.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600)));
  if (!ok) fails.push(label);
};
const BOM = "\uFEFF";
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, "utf8"); };
const read = (file) => fs.readFileSync(file, "utf8");
const sha = (file) => crypto.createHash("sha1").update(fs.readFileSync(file)).digest("hex");
const stamp = (file) => ({ sha: sha(file), mtimeMs: fs.statSync(file).mtimeMs });
const walk = (d, out = []) => { let e = []; try { e = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return out; } for (const x of e) { const p = path.join(d, x.name); if (x.isDirectory()) walk(p, out); else out.push(p); } return out; };
const backups = () => walk(APP).filter((p) => /[\\/]backups[\\/]/i.test(p)).length;
const loneCr = (t) => (t.match(/\r(?!\n)/g) || []).length;
const loneLf = (t) => (t.match(/(^|[^\r])\n/g) || []).length;
// `text` with every line whose key is in `keys` taken out, each with its own line break, and nothing else changed \u2014 and a file
// that did not end with a line break still does not, when its last line was one of them.
const without = (text, keys) => {
  let out = text.split(/(?<=\n)/).filter((line) => {
    const m = /^[ \t]*([^\s:#"]+):\d*[ \t]*"/.exec(line.replace(/^\uFEFF/, ""));
    return !(m && keys.includes(m[1]));
  }).join("");
  if (!/\n$/.test(text)) out = out.replace(/\r?\n$/, "");
  return out;
};
const firstLine = (t) => t.replace(/^\uFEFF/, "").split(/\r?\n/)[0];
function mkMod(folder) {
  const dir = path.join(MODS, folder);
  const desc = `version="1.0"\nname="${folder}"\nsupported_version="1.*"\n`;
  put(path.join(dir, "descriptor.mod"), desc);
  put(path.join(MODS, folder + ".mod"), desc + `path="${dir.replace(/\\/g, "/")}"\n`);
  return dir;
}
function serve(app) {
  return new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve({ base: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((r) => { try { s.closeAllConnections(); } catch (_) {} s.close(r); }) }));
  });
}
async function post(base, route, body) {
  const r = await fetch(base + route, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch (_) {}
  return { status: r.status, body: j };
}

// ── The fixture: one event and one spirit, named in English (LF), French (LF) and Russian (CRLF, its keys between blank
// lines, the last key on the file's last line with no line break after it), and a German file that names neither.
const EV = "lrh.1", SP = "LRH_spirit";
const EV_KEYS = [`${EV}.t`, `${EV}.d`, `${EV}.a`, `${EV}.b`];
const SP_KEYS = [SP, `${SP}_desc`];
function fixture(folder) {
  const dir = mkMod(folder);
  put(path.join(dir, "events", "lrh_events.txt"), [
    "add_namespace = lrh", "",
    "country_event = {", `\tid = ${EV}`, `\ttitle = ${EV}.t`, `\tdesc = ${EV}.d`, "\tis_triggered_only = yes",
    `\toption = {\n\t\tname = ${EV}.a\n\t}`, `\toption = {\n\t\tname = ${EV}.b\n\t}`, "}", "",
    "country_event = {", "\tid = lrh.2", "\ttitle = lrh.2.t", "\tis_triggered_only = yes", "\toption = {\n\t\tname = lrh.2.a\n\t}", "}", "",
  ].join("\n"));
  put(path.join(dir, "common", "ideas", "lrh_ideas.txt"), `ideas = {\n\tcountry = {\n\t\t${SP} = {\n\t\t\tmodifier = { stability_factor = 0.1 }\n\t\t}\n\t\tLRH_other = {\n\t\t\tmodifier = { war_support_factor = 0.1 }\n\t\t}\n\t}\n}\n`);
  const files = {
    english: { rel: "localisation/english/lrh_l_english.yml", text: BOM + [
      "l_english:", " # events", ` ${EV}.t:0 "Title"`, ` ${EV}.d:0 "Description" # the long one`, ` ${EV}.a:0 "Yes"`, ` ${EV}.b: "No"`,
      ' lrh.2.t:0 "Two"', ' lrh.2.a:0 "Fine"', "", " # spirits", ` ${SP}:0 "Spirit"`, ` ${SP}_desc:0 "Spirit text"`, ' LRH_other:0 "Other"', "",
    ].join("\n") },
    french: { rel: "localisation/french/lrh_l_french.yml", text: BOM + [
      "l_french:", ` ${EV}.t:0 "Titre"`, ` ${EV}.d:0 "Description"`, "", ` ${EV}.a:0 "Oui"`, ` ${EV}.b:0 "Non"`, ' lrh.2.t:0 "Deux"',
      ` ${SP}:0 "Esprit"`, ` ${SP}_desc:0 "Texte"`, ' LRH_other:0 "Autre"', "",
    ].join("\n") },
    russian: { rel: "localisation/russian/lrh_l_russian.yml", text: BOM + [
      "l_russian:", " #events", "", ` ${EV}.t:0 "Заголовок"`, ` ${EV}.d:0 "Описание"`, "", "", ` ${EV}.a:0 "Да"`, ' lrh.2.t:0 "Два"', "",
      ` ${SP}_desc:0 "Текст"`, ' LRH_other:0 "Другой"', ` ${EV}.b:0 "Нет"`,
    ].join("\r\n") },
    german: { rel: "localisation/german/lrh_l_german.yml", text: BOM + ["l_german:", ' lrh.2.t:0 "Zwei"', ' LRH_other:0 "Andere"', ""].join("\n") },
  };
  for (const f of Object.values(files)) put(path.join(dir, ...f.rel.split("/")), f.text);
  return { dir, files };
}
// Every language file is the original with exactly `keys` taken out (or untouched when it named none), its own header first.
function checkLanguages(label, dir, files, keys, before) {
  for (const [lang, f] of Object.entries(files)) {
    const abs = path.join(dir, ...f.rel.split("/"));
    const now = read(abs);
    const want = without(f.text, keys);
    rec(`${label} ${lang}: only the key lines are gone, each with its own line break`, now === want, { now: JSON.stringify(now), want: JSON.stringify(want) });
    rec(`${label} ${lang}: …it still opens with its own header (${firstLine(f.text)})`, firstLine(now) === firstLine(f.text), firstLine(now));
    if (/\r\n/.test(f.text)) rec(`${label} ${lang}: …and is CRLF only, with no lone carriage return`, loneCr(now) === 0 && loneLf(now) === 0, { loneCr: loneCr(now), loneLf: loneLf(now) });
    if (want === f.text && before) rec(`${label} ${lang}: ⭐ a file it takes nothing out of is not written`, JSON.stringify(stamp(abs)) === JSON.stringify(before[lang]), { before: before[lang], now: stamp(abs) });
  }
}
const stamps = (dir, files) => Object.fromEntries(Object.entries(files).map(([l, f]) => [l, stamp(path.join(dir, ...f.rel.split("/")))]));

(async () => {
  let live = null;
  try {
    console.log("\n[1] the event remover, called directly");
    {
      const { dir, files } = fixture("direct-event");
      const before = stamps(dir, files);
      const b0 = backups();
      const kept = S.removeEventLocalizationLines(dir, EV, new Set(EV_KEYS));
      rec("⭐ with every key kept, it writes no file", Array.isArray(kept) && kept.length === 0, kept);
      rec("…and keeps no backup", backups() === b0, backups() - b0);
      checkLanguages("[keep all]", dir, files, [], before);
      const changed = S.removeEventLocalizationLines(dir, EV, new Set([`${EV}.b`]));
      rec("with one key kept, it changes the three files that name the others", changed.length === 3, changed.map((p) => path.basename(p)));
      checkLanguages("[remove]", dir, files, [`${EV}.t`, `${EV}.d`, `${EV}.a`], before);
    }

    console.log("\n[2] the spirit remover, called directly");
    {
      const { dir, files } = fixture("direct-spirit");
      const before = stamps(dir, files);
      const de = path.join(dir, ...files.german.rel.split("/"));
      rec("⭐ on a file that does not name it, it answers false and writes nothing", S.removeIdeaLocalizationLines(de, SP) === false && JSON.stringify(stamp(de)) === JSON.stringify(before.german), stamp(de));
      for (const lang of ["english", "french", "russian"]) {
        rec(`on the ${lang} file it answers true`, S.removeIdeaLocalizationLines(path.join(dir, ...files[lang].rel.split("/")), SP) === true);
      }
      checkLanguages("[spirit]", dir, files, SP_KEYS, before);
    }

    live = await serve(S.createApp());
    console.log("\n[3] through the server, with the pages' own payloads");
    {
      const { dir, files } = fixture("page-event");
      const before = stamps(dir, files);
      // public/events.js: { modPath: getModPath(), eventId: fullId, fileName: loadedEventFileName || undefined }
      const r = await post(live.base, "/api/events/delete-definition", { modPath: dir, eventId: EV, fileName: "lrh_events.txt" });
      rec("the Events page's delete answers ok", r.status === 200 && r.body && r.body.ok, r);
      rec("…and counts the three files it took lines out of", r.body && r.body.removedLocalizationFiles === 3, r.body && r.body.removedLocalizationFiles);
      checkLanguages("[event delete]", dir, files, EV_KEYS, before);
    }
    {
      const { dir, files } = fixture("page-spirit");
      const before = stamps(dir, files);
      // public/ideas.js: { modPath: getModPath(), ideaId, targetRelativeFile }
      const r = await post(live.base, "/api/ideas/delete-definition", { modPath: dir, ideaId: SP, targetRelativeFile: "lrh_ideas.txt" });
      rec("the Spirits page's delete answers ok", r.status === 200 && r.body && r.body.ok, r);
      checkLanguages("[spirit delete]", dir, files, SP_KEYS, before);
    }

    console.log("\n[4] real files, when they are installed (read-only, copied into the sandbox)");
    const MD = "D:/SteamLibrary/steamapps/workshop/content/394360/2777392649";
    const R56 = "D:/SteamLibrary/steamapps/workshop/content/394360/820260968";
    if (fs.existsSync(path.join(MD, "events", "Nepal.txt"))) {
      const langs = fs.readdirSync(path.join(MD, "localisation")).filter((l) => fs.existsSync(path.join(MD, "localisation", l, `MD_nepal_events_l_${l}.yml`)));
      for (const [what, run, keys] of [
        ["deleting MD's nepal.1", (dir) => post(live.base, "/api/events/delete-definition", { modPath: dir, eventId: "nepal.1", fileName: "Nepal.txt" }), ["nepal.1.t", "nepal.1.d", "nepal.1.a", "nepal.1.b"]],
        ["deleting MD's spirit NEP_National_Unity_Campaign", (dir) => post(live.base, "/api/ideas/delete-definition", { modPath: dir, ideaId: "NEP_National_Unity_Campaign", targetRelativeFile: "nepal.txt" }), ["NEP_National_Unity_Campaign", "NEP_National_Unity_Campaign_desc"]],
      ]) {
        const dir = mkMod("md-" + keys[0].replace(/\W/g, ""));
        put(path.join(dir, "events", "Nepal.txt"), read(path.join(MD, "events", "Nepal.txt")));
        put(path.join(dir, "common", "ideas", "nepal.txt"), read(path.join(MD, "common", "ideas", "nepal.txt")));
        const orig = {};
        for (const l of langs) {
          const rel = `localisation/${l}/MD_nepal_events_l_${l}.yml`;
          fs.mkdirSync(path.join(dir, "localisation", l), { recursive: true });
          fs.copyFileSync(path.join(MD, ...rel.split("/")), path.join(dir, ...rel.split("/")));
          orig[l] = { rel, text: read(path.join(dir, ...rel.split("/"))) };
        }
        const r = await run(dir);
        rec(`${what} (on a copy) answers ok`, r.status === 200 && r.body && r.body.ok, r);
        rec(`…the copy names it in ${langs.length} languages`, langs.length >= 10, langs);
        let headersKept = 0, exact = 0;
        for (const l of langs) {
          const now = read(path.join(dir, ...orig[l].rel.split("/")));
          if (firstLine(now) === firstLine(orig[l].text)) headersKept++;
          if (now === without(orig[l].text, keys)) exact++;
        }
        rec(`${what}: ⭐ every one of the ${langs.length} files still opens with its own header`, headersKept === langs.length, `${headersKept}/${langs.length}`);
        rec(`${what}: ⭐ …and lost exactly the key lines, nothing else`, exact === langs.length, `${exact}/${langs.length}`);
      }
    } else console.log("  (Millennium Dawn is not installed here: its half is not run; the fixture half above is the guard)");
    if (fs.existsSync(path.join(R56, "events", "Andorra.txt"))) {
      const dir = mkMod("r56-andorra");
      put(path.join(dir, "events", "Andorra.txt"), read(path.join(R56, "events", "Andorra.txt")));
      const rel = "localisation/english/ADR_l_english.yml";
      fs.mkdirSync(path.join(dir, "localisation", "english"), { recursive: true });
      fs.copyFileSync(path.join(R56, ...rel.split("/")), path.join(dir, ...rel.split("/")));
      const was = read(path.join(dir, ...rel.split("/")));
      const r = await post(live.base, "/api/events/delete-definition", { modPath: dir, eventId: "andorra.1", fileName: "Andorra.txt" });
      const now = read(path.join(dir, ...rel.split("/")));
      rec("deleting R56's andorra.1 (on a copy) answers ok", r.status === 200 && r.body && r.body.ok, r);
      rec("…its loc file was CRLF throughout", /\r\n/.test(was) && loneLf(was) === 0 && loneCr(was) === 0);
      rec("⭐ …and still is, with no lone carriage return", loneCr(now) === 0 && loneLf(now) === 0, { loneCr: loneCr(now), loneLf: loneLf(now) });
      rec("⭐ …and lost exactly andorra.1's four lines, the blank lines kept", now === without(was, ["andorra.1.t", "andorra.1.d", "andorra.1.a", "andorra.1.b"]), JSON.stringify(now.slice(0, 400)));
    } else console.log("  (The Road to 56 is not installed here: its half is not run)");
  } catch (e) {
    rec("HARNESS", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    if (live) await live.close();
    try { fs.rmSync(SBX, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp */ }
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exit(1); }
  if (checks < 60) { console.log(`too few checks (${checks})`); process.exit(1); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
