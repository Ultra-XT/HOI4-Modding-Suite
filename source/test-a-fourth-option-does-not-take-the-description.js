// ⛔ #a-fourth-option-took-the-description — AN EVENT'S OPTIONS ARE NEVER NAMED AFTER ITS OWN TITLE OR DESCRIPTION KEY.
//
// The Events maker names its own keys `<id>.t` (title) and `<id>.d` (description), and names an option whose name box is
// empty with the next free letter: `<id>.a`, `<id>.b`, `<id>.c`, … — and `.d`. The page sends every blank option box as
// `<id>.a`, so the server renames the repeats, and the fourth one became `<id>.d`. Its button text was then written under
// the description's key, over the description: the save said it saved, and in game the event's text read "Four".
//
// A Duplicate reached the same key another way. Vanilla's AAT_norway.1 has a fourth option NAMED `.d`, beside
// `desc = AAT_norway.1.desc`; Duplicate repoints the option names at the copy's id, and the copy, new to the file, gets the
// maker's own `.d` as its description key. So the copy's fourth option and its description shared one key.
//
// The two keys are now reserved before any option is named, so a generated or carried-over name skips to the next letter.
// An option name the file ALREADY holds for this event keeps it (the author's choice, #event-duplicate-option-name-collides):
// the event the Duplicate was made from keeps its `.d` option, and saves without touching its localisation.
//
// Bodies are what public/events.js sends: the list fills the boxes, Save reads them back trimmed, a blank option name box is
// sent as `<id>.a`, and Duplicate rewrites the option keys to the copy's id and sends no previousEventId.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

// Every folder Nova writes to is this test's own, set BEFORE server.js loads, which reads them as it loads.
const SBX = fs.mkdtempSync(path.join(os.tmpdir(), "nova-fourth-option-"));
const APP = path.join(SBX, "appdata"), MODS = path.join(SBX, "mods");
for (const d of [APP, MODS, path.join(SBX, "home"), path.join(SBX, "hoi4-user"), path.join(SBX, "Documents"), path.join(SBX, "workshop")]) fs.mkdirSync(d, { recursive: true });
Object.assign(process.env, {
  APPDATA: APP, XDG_CONFIG_HOME: APP, NOVA_APP_DATA_DIR: APP, NOVA_HOME_DIR: path.join(SBX, "home"),
  HOI4_USER_DIR: path.join(SBX, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(SBX, "Documents"), HOI4_MODS_ROOT: MODS,
  HOI4_WORKSHOP_ROOT: path.join(SBX, "workshop"), HOI4_ROOT: "", NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
const S = require("./server.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 500)));
  if (!ok) fails.push(label);
};

const BOM = String.fromCharCode(0xfeff);
const MOD = path.join(MODS, "fourth");
const put = (rel, body) => { const p = path.join(MOD, ...rel.split("/")); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body, "utf8"); return p; };
put("descriptor.mod", 'name="Fourth Option"\nsupported_version="1.16.*"\n');
put("events/nor_events.txt", [
  "add_namespace = nor",
  "",
  "country_event = {",
  "\tid = nor.1",
  "\ttitle = nor.1.t",
  "\tdesc = nor.1.desc",
  "\tis_triggered_only = yes",
  ...["a", "b", "c", "d"].flatMap((l) => ["\toption = {", `\t\tname = nor.1.${l}`, "\t}"]),
  "}",
  "",
].join("\n"));
const NOR = put("localisation/english/nor_l_english.yml", BOM + [
  "l_english:",
  ' nor.1.t:0 "The Norwegian Question"',
  ' nor.1.desc:0 "What the event says."',
  ' nor.1.a:0 "First"',
  ' nor.1.b:0 "Second"',
  ' nor.1.c:0 "Third"',
  ' nor.1.d:0 "Fourth"',
  "",
].join("\n"));

// public/events.js's own unescapeLocForEdit, out of the shipped file.
const evUnescape = (() => {
  const src = fs.readFileSync(path.join(__dirname, "public", "events.js"), "utf8").split(/\r?\n/);
  const start = src.findIndex((l) => l.includes("function unescapeLocForEdit"));
  let depth = 0, end = -1;
  for (let i = start; i < src.length; i++) {
    for (const c of src[i]) { if (c === "{") depth++; else if (c === "}") depth--; }
    if (i > start && depth === 0) { end = i; break; }
  }
  return eval("(" + src.slice(start, end + 1).join("\n") + ")");
})();
function eventBody(evt) {
  const idSplit = /^(.+)\.([^.]+)$/.exec(String(evt.fullId || ""));
  const namespace = idSplit[1], id = idSplit[2];
  return {
    modPath: MOD, namespace, id, type: evt.type || "country_event",
    title: evUnescape(evt.title || "").trim(), description: evUnescape(evt.description || "").trim(),
    picture: String(evt.picture || "").trim(), triggeredOnly: evt.triggeredOnly === "yes" ? "yes" : "no",
    hidden: evt.hidden === "yes" ? "yes" : "no", fireOnce: evt.fireOnce === "yes" ? "yes" : "no", major: evt.major === "yes" ? "yes" : "no",
    mtthDays: parseInt(evt.mtthDays || 0, 10) || 0, trigger: String(evt.trigger || "").trim(), immediate: String(evt.immediate || "").trim(),
    after: String(evt.after || "").trim(), timeoutDays: parseInt(evt.timeoutDays || 0, 10) || 0,
    options: (evt.options || []).map((opt) => ({
      name: String(opt.name || "").trim() || `${namespace}.${id}.a`,
      title: String(evUnescape(opt.title || "")).trim(), script: String(opt.script || "").trim(),
      aiChance: (opt.aiChance != null && opt.aiChance !== "") ? Number(opt.aiChance) : null, trigger: String(opt.trigger || "").trim(),
    })),
  };
}
// Every definition of `key` in the mod's localisation, as the text between the quotes.
const LOCDIR = path.join(MOD, "localisation");
function valuesOf(key) {
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      const txt = fs.readFileSync(p, "utf8");
      for (const m of txt.matchAll(S.locLineRegExp(key, "gm"))) out.push(m[0].slice(m[1].length + 1, m[0].length - m[2].length - 1));
    }
  };
  walk(LOCDIR);
  return out;
}
const hash = (p) => crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex");

const server = S.createApp().listen(0, "127.0.0.1", async () => {
  const base = `http://127.0.0.1:${server.address().port}`;
  const list = async () => new Map((((await (await fetch(`${base}/api/events/list?modPath=${encodeURIComponent(MOD)}`)).json()) || {}).events || []).map((e) => [e.fullId, e]));
  const save = async (body) => {
    const r = await fetch(base + "/api/events/save", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  const optionNames = (evt) => (evt && evt.options ? evt.options.map((o) => o.name) : null);
  try {
    let ev = await list();
    const nor1 = ev.get("nor.1");
    if (!nor1) throw new Error("fixture event nor.1 missing");
    rec("precondition: the event's fourth option is named `.d`, beside a `.desc` description", JSON.stringify(optionNames(nor1)) === JSON.stringify(["nor.1.a", "nor.1.b", "nor.1.c", "nor.1.d"]) && nor1.description === "What the event says.", [optionNames(nor1), nor1.description]);

    console.log("\n[the event the file already holds] keeps its `.d` option");
    const norBefore = hash(NOR);
    let r = await save(eventBody(nor1));
    rec("its plain save succeeds", r.status === 200 && r.body && !r.body.error, r.body);
    ev = await list();
    rec("its options keep their names, `.d` included", JSON.stringify(optionNames(ev.get("nor.1"))) === JSON.stringify(["nor.1.a", "nor.1.b", "nor.1.c", "nor.1.d"]), optionNames(ev.get("nor.1")));
    rec("…and its localisation file is untouched", hash(NOR) === norBefore, fs.readFileSync(NOR, "utf8"));

    console.log("\n[Duplicate] the copy's fourth option does not take the copy's description key");
    const dup = eventBody(ev.get("nor.1"));
    dup.id = "2";
    dup.title = dup.title.replace(/\s*\(copy\)\s*$/i, "") + " (copy)";
    dup.options = dup.options.map((o) => ({ ...o, name: o.name.startsWith("nor.1.") ? "nor.2." + o.name.slice("nor.1.".length) : o.name }));
    rec("precondition: the Duplicate's body carries a `nor.2.d` option and no previousEventId", dup.options.some((o) => o.name === "nor.2.d") && !("previousEventId" in dup), dup.options.map((o) => o.name));
    r = await save(dup);
    rec("the copy saves", r.status === 200 && r.body && !r.body.error, r.body);
    ev = await list();
    const nor2 = ev.get("nor.2");
    rec("the copy's options skip the description's key", !!nor2 && JSON.stringify(optionNames(nor2)) === JSON.stringify(["nor.2.a", "nor.2.b", "nor.2.c", "nor.2.e"]), optionNames(nor2));
    rec("the copy's description is the description", JSON.stringify(valuesOf("nor.2.d")) === JSON.stringify(["What the event says."]) && nor2 && nor2.description === "What the event says.", [valuesOf("nor.2.d"), nor2 && nor2.description]);
    rec("…and its fourth button reads its own text under its own key", JSON.stringify(valuesOf("nor.2.e")) === JSON.stringify(["Fourth"]), valuesOf("nor.2.e"));
    rec("the original is still as it was", hash(NOR) === norBefore && JSON.stringify(optionNames(ev.get("nor.1"))) === JSON.stringify(["nor.1.a", "nor.1.b", "nor.1.c", "nor.1.d"]), optionNames(ev.get("nor.1")));

    console.log("\n[a new event] four options with blank name boxes");
    r = await save({
      modPath: MOD, namespace: "nor", id: "3", type: "country_event", title: "Three", description: "Its words",
      picture: "", triggeredOnly: "yes", hidden: "no", fireOnce: "no", major: "no", mtthDays: 0, trigger: "", immediate: "", after: "", timeoutDays: 0,
      options: ["One", "Two", "Three", "Four"].map((t) => ({ name: "nor.3.a", title: t, script: "", aiChance: null, trigger: "" })),
    });
    rec("the new event saves", r.status === 200 && r.body && !r.body.error, r.body);
    ev = await list();
    const nor3 = ev.get("nor.3");
    rec("its options are a, b, c and e: never `.d`", !!nor3 && JSON.stringify(optionNames(nor3)) === JSON.stringify(["nor.3.a", "nor.3.b", "nor.3.c", "nor.3.e"]), optionNames(nor3));
    rec("its description survived the fourth option", JSON.stringify(valuesOf("nor.3.d")) === JSON.stringify(["Its words"]), valuesOf("nor.3.d"));
    rec("…and each button has its own text", ["One", "Two", "Three", "Four"].every((t, i) => JSON.stringify(valuesOf(`nor.3.${"abce"[i]}`)) === JSON.stringify([t])),
      ["a", "b", "c", "e"].map((l) => valuesOf(`nor.3.${l}`)));
    rec("no option took the title's key either", JSON.stringify(valuesOf("nor.3.t")) === JSON.stringify(["Three"]), valuesOf("nor.3.t"));
  } catch (e) {
    console.error("HARNESS ERROR", e && e.stack ? e.stack.split("\n").slice(0, 8).join("\n") : e);
    fails.push("harness");
  } finally {
    try { server.closeAllConnections(); } catch (_) {}
    server.close();
    try { fs.rmSync(SBX, { recursive: true, force: true }); } catch (_) {}
    console.log(`\n=== a fourth option does not take the description: ${checks} checks, ${fails.length} failed ===`);
    if (fails.length) { fails.forEach((f) => console.log("   FAILED: " + f)); process.exitCode = 1; }
    if (checks < 14) { console.log(`   too few checks (${checks})`); process.exitCode = 1; }
  }
});
server.on("error", (e) => { console.error("listen error:", e.message); process.exitCode = 1; });
