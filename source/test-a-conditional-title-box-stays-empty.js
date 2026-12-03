// ⛔ #a-conditional-title-box-stays-empty — AN EVENT WHOSE TITLE OR DESCRIPTION IS CONDITIONAL SHOWS AN EMPTY BOX, AND A
// TEXT TYPED THERE IS NOT CLAIMED AS SAVED.
//
// Some events write their title or description as several `title = { text = KEY trigger = { … } }` blocks. The save
// keeps those blocks exactly as they are and never writes the box (there is no one key to write it to), and the page's
// own note says the box stays empty for that form. It did not: /api/events/list falls back to the `<id>.t` / `<id>.d`
// keys for its `title` and `description` (the cards and the Decisions and Focus pickers read them), and the page filled
// the boxes from those. The base game's aat_news.100 showed "Yet another puppet of [GER.GetLeader] joins the war..." as
// its description — its fourth option's button text, key aat_news.100.d. An edit typed there was dropped, and the page
// said "Successfully saved … and generated English localizations!" with no .yml written anywhere.
//
// Pinned, with the requests the page sends:
//   1. the page leaves the Title / Description box empty for an event with conditional branches, and fills it as before
//      otherwise (the load lines cut out of public/events.js and run);
//   2. the list still carries `title` and `description` for every event, as its other readers expect;
//   3. Save with no edit sends the empty boxes: no localisation written, nothing said; a text typed into the empty box is
//      not written either, and the reply says so (refWarning naming the branch keys, textNotSaved), and the page then
//      does not claim the localisation was generated; a plain title still writes its localisation; a title written as
//      quoted text in the event file, whose box the page fills from the `<id>.t` key, says nothing on a Save with no edit
//      (no cry wolf) and names the file when something was typed over it;
//   4. ⧉ Duplicate (#a-duplicated-conditional-event-keeps-its-text): a copy has no blocks of its own to keep, and with its
//      boxes empty it was saved as `title = <copy>.t` with no localisation, so the game showed the key while the page said
//      it had generated the localisation. The Duplicate's lines, cut out of public/events.js and run, fill the empty boxes
//      with the text the preview shows (the branch HOI4 falls back to), and Save writes it as the copy's localisation; a
//      box the author typed into, and a plain event's copy, are as before;
//   5. back-outs: the old load lines fill the box, server.js compiled in memory without the note says nothing, and
//      without its check of what the page loaded it speaks on that Save with no edit; the Duplicate without its fill
//      leaves the copy's boxes empty, and the copy is saved pointing at keys no localisation has.
//
// Hermetic: no game folder; every write is in this test's own temp folders. Port 0.
"use strict";
const { dir: APP_DATA } = require("./testlib-own-app-data.js"); // FIRST: before anything of Nova's decides where its app data is
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const Module = require("module");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-condtitle-"));
const ENV = fs.mkdtempSync(path.join(os.tmpdir(), "nova-condtitle-env-"));
const GAME = path.join(ENV, "game");
Object.assign(process.env, {
  HOI4_MODS_ROOT: ROOT,
  NOVA_HOME_DIR: path.join(ENV, "home"), HOI4_USER_DIR: path.join(ENV, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(ENV, "Documents"),
  HOI4_WORKSHOP_ROOT: path.join(ENV, "workshop"), HOI4_ROOT: GAME, NOVA_TEST_GAME_DETECTION: "off", GEMINI_API_KEY: "",
});
for (const d of ["home", "hoi4-user", "Documents", "workshop", "game"]) fs.mkdirSync(path.join(ENV, d), { recursive: true });
fs.writeFileSync(path.join(GAME, "hoi4.exe"), "a stand-in, not the game");
const { createApp } = require("./server.js");

const fails = [];
let checks = 0;
function rec(label, cond, detail) {
  checks++;
  if (cond) console.log("  ok   " + label);
  else {
    fails.push(label);
    console.log("  FAIL " + label + "  -> " + String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900));
  }
}

// ── The page's own lines, out of public/events.js ───────────────────────────────────────────────────────────────────
const EV = fs.readFileSync(path.join(__dirname, "public", "events.js"), "utf8").replace(/\r\n/g, "\n");
// Cut between two lines the load has always had on either side of the boxes, so whatever fills them now is what runs.
const LOAD_AFTER = '            document.getElementById("eventType").value = evt.type || "country_event";\n';
const LOAD_BEFORE = "            // A `desc = { text = KEY trigger = { … } }` block has no single key, so the box above is empty\n";
const OLD_LOAD = '            document.getElementById("eventTitle").value = unescapeLocForEdit(evt.title || "");\n'
  + '            document.getElementById("eventDescription").value = unescapeLocForEdit(evt.description || "");\n';
const loadLines = (() => {
  const a = EV.indexOf(LOAD_AFTER), b = EV.indexOf(LOAD_BEFORE);
  if (a === -1 || b < a || EV.split(LOAD_AFTER).length !== 2 || EV.split(LOAD_BEFORE).length !== 2) return "";
  const cut = EV.slice(a + LOAD_AFTER.length, b);
  return /getElementById\("eventTitle"\)\.value =/.test(cut) && /getElementById\("eventDescription"\)\.value =/.test(cut) ? cut : "";
})();
const unescapeSrc = (() => {
  const at = EV.indexOf("function unescapeLocForEdit");
  if (at === -1) return "";
  const open = EV.indexOf("{", at);
  for (let i = open, d = 0; i < EV.length; i++) { if (EV[i] === "{") d++; else if (EV[i] === "}" && --d === 0) return EV.slice(at, i + 1); }
  return "";
})();
// What the boxes hold after the page loads `evt`.
function boxesFor(lines, evt) {
  const els = { eventTitle: { value: "" }, eventDescription: { value: "" } };
  const ctx = { evt, document: { getElementById: (id) => els[id] } };
  vm.createContext(ctx);
  vm.runInContext(unescapeSrc + "\n" + lines, ctx);
  return { title: els.eventTitle.value, description: els.eventDescription.value };
}
// The save's reply, and what the page tells the modder: its own if / else, cut out by its braces.
const ALERT_FROM = "        if (wantsGlobalDate) {\n";
const alertSrc = (() => {
  const at = EV.indexOf(ALERT_FROM);
  if (at === -1 || EV.split(ALERT_FROM).length !== 2) return "";
  let i = EV.indexOf("{", at), d = 0, end = -1;
  for (; i < EV.length; i++) {
    if (EV[i] === "{") d++;
    else if (EV[i] === "}" && --d === 0) {
      const rest = EV.slice(i + 1);
      const m = /^\s*else\b/.exec(rest);
      if (!m) { end = i + 1; break; }
      i += m[0].length;
    }
  }
  return end === -1 ? "" : EV.slice(at, end);
})();
function pageSays(data) {
  const said = [];
  const ctx = { data, ownerWarn: "", wantsGlobalDate: false, fireDate: {}, nbAlert: (m) => said.push(m) };
  vm.createContext(ctx);
  vm.runInContext(alertSrc, ctx);
  return said.join("\n");
}
// ⧉ Duplicate: its lines after it repoints the option keys, up to where it deselects the card, which is what it does to the
// boxes; and the same lines without the fill, which is the Duplicate as it was.
const DUP_AFTER = "        if (v.startsWith(oldOptPrefix)) el.value = newOptPrefix + v.slice(oldOptPrefix.length);\n      });\n";
const DUP_BEFORE = "      // It's now a NEW, unsaved event: drop the active selection + hide Delete until it's saved.\n";
const dupLines = (() => {
  const a = EV.indexOf(DUP_AFTER), b = EV.indexOf(DUP_BEFORE);
  if (a === -1 || b < a || EV.split(DUP_AFTER).length !== 2 || EV.split(DUP_BEFORE).length !== 2) return "";
  const cut = EV.slice(a + DUP_AFTER.length, b);
  return /getElementById\("eventTitle"\)/.test(cut) && /\(copy\)/.test(cut) ? cut : "";
})();
const FILL_FROM = '      [["eventTitle", loadedConditionalTitle], ["eventDescription", loadedConditionalDesc]].forEach(';
const FILL_TO = "      loadedConditionalDesc = null;\n";
const oldDupLines = (() => {
  const a = dupLines.indexOf(FILL_FROM), b = dupLines.indexOf(FILL_TO);
  if (a === -1 || b < a || dupLines.split(FILL_FROM).length !== 2 || dupLines.split(FILL_TO).length !== 2) return "";
  return dupLines.slice(0, a) + dupLines.slice(b + FILL_TO.length);
})();
// What the boxes hold after ⧉ Duplicate on `evt` opened with `boxes`, and whether the page still holds its branches.
function duplicateFrom(lines, evt, boxes) {
  const els = { eventTitle: { value: boxes.title }, eventDescription: { value: boxes.description } };
  const ctx = {
    document: { getElementById: (id) => els[id] },
    loadedConditionalTitle: evt.conditionalTitle || null, loadedConditionalDesc: evt.conditionalDesc || null,
  };
  vm.createContext(ctx);
  vm.runInContext(unescapeSrc + "\n" + lines, ctx);
  return { title: els.eventTitle.value, description: els.eventDescription.value, keepsBranches: !!(ctx.loadedConditionalTitle || ctx.loadedConditionalDesc) };
}

// ── Fixtures: aat_news.100's shape, and a plain event beside it ─────────────────────────────────────────────────────
const MOD = path.join(ROOT, "condtitle");
const put = (rel, body) => { const p = path.join(MOD, ...rel.split("/")); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body, "utf8"); return p; };
put("descriptor.mod", 'name="Conditional Title"\nsupported_version="1.*"\n');
const EVENT_FILE = put("events/nua_news.txt", [
  "add_namespace = nua_news",
  "",
  "news_event = {",
  "\tid = nua_news.100",
  "\ttitle = {",
  "\t\ttext = nua_news.100.t",
  "\t\ttrigger = { has_global_flag = nua_flag }",
  "\t}",
  "\ttitle = {",
  "\t\ttext = nua_news.100.t.2",
  "\t}",
  "\tdesc = {",
  "\t\ttext = nua_news.100.desc",
  "\t\ttrigger = { has_global_flag = nua_flag }",
  "\t}",
  "\tdesc = {",
  "\t\ttext = nua_news.100.desc.2",
  "\t}",
  "\tis_triggered_only = yes",
  ...["a", "b", "c", "d"].flatMap((l) => ["\toption = {", `\t\tname = nua_news.100.${l}`, "\t}"]),
  "}",
  "",
  "country_event = {",
  "\tid = nua_news.1",
  "\ttitle = nua_news.1.t",
  "\tdesc = nua_news.1.d",
  "\tis_triggered_only = yes",
  "\toption = {",
  "\t\tname = nua_news.1.a",
  "\t}",
  "}",
  "",
  // A title written as text in the event file, which the save keeps as it is too, beside an `<id>.t` key it does not use.
  "country_event = {",
  "\tid = nua_news.2",
  "\ttitle = \"A Literal Title\"",
  "\tdesc = nua_news.2.d",
  "\tis_triggered_only = yes",
  "\toption = {",
  "\t\tname = nua_news.2.a",
  "\t}",
  "}",
  "",
].join("\n"));
const LOC_FILE = put("localisation/english/nua_news_l_english.yml", "﻿l_english:\n" + [
  ' nua_news.100.t:0 "The Continuation War"',
  ' nua_news.100.t.2:0 "The Winter War Again"',
  ' nua_news.100.desc:0 "What the first branch says."',
  ' nua_news.100.desc.2:0 "What the second branch says."',
  ' nua_news.100.a:0 "First"',
  ' nua_news.100.b:0 "Second"',
  ' nua_news.100.c:0 "Third"',
  ' nua_news.100.d:0 "Yet another puppet joins the war..."',
  ' nua_news.1.t:0 "A Plain Title"',
  ' nua_news.1.d:0 "A plain description."',
  ' nua_news.1.a:0 "OK"',
  ' nua_news.2.t:0 "An Orphan Title"',
  ' nua_news.2.d:0 "A description."',
  ' nua_news.2.a:0 "OK"',
].join("\n") + "\n");
const locState = () => {
  const out = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else out.push(p + "=" + fs.readFileSync(p, "latin1")); } };
  walk(path.join(MOD, "localisation"));
  return out.sort().join("\n");
};

function serve(app) {
  return new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve({ base: `http://127.0.0.1:${s.address().port}`, close: () => new Promise((r) => { try { s.closeAllConnections(); } catch (_) {} s.close(r); }) }));
  });
}
function controlApp(pairs) {
  const file = path.join(__dirname, "server.js");
  const raw = fs.readFileSync(file, "utf8");
  const wasCrlf = raw.includes("\r\n");
  let out = wasCrlf ? raw.replace(/\r\n/g, "\n") : raw;
  for (const [from, to] of pairs) {
    if (out.split(from).length !== 2) return { error: "anchor not found exactly once: " + from.slice(0, 90) };
    out = out.replace(from, () => to);
  }
  const m = new Module(file, module);
  m.filename = file;
  m.paths = Module._nodeModulePaths(__dirname);
  try { m._compile(wasCrlf ? out.replace(/\n/g, "\r\n") : out, file); } catch (e) { return { error: String(e && e.message) }; }
  return { createApp: m.exports.createApp };
}
// The save as it was: a skipped box went unmentioned.
const OLD_SERVER = [["        if (!stmts.length || !String(text || \"\").trim()) continue;", "        continue;"]];
// …and the note without its check of what the page loaded, which then spoke on a Save that changed nothing.
const NO_LOADED_CHECK = [["        if (loadedAs.some((v) => locTextUnchanged(v, text, { resolve: evShown }))) continue;\n", ""]];

// The body public/events.js sends for `evt` with the boxes as the page filled them (or as edited).
function eventBody(evt, boxes) {
  const idSplit = /^(.+)\.([^.]+)$/.exec(String(evt.fullId || ""));
  const namespace = idSplit[1], id = idSplit[2];
  return {
    modPath: MOD, namespace, id, type: evt.type || "country_event",
    title: String(boxes.title || "").trim(), description: String(boxes.description || "").trim(),
    picture: String(evt.picture || "").trim(), triggeredOnly: evt.triggeredOnly === "yes" ? "yes" : "no",
    hidden: evt.hidden === "yes" ? "yes" : "no", fireOnce: evt.fireOnce === "yes" ? "yes" : "no", major: evt.major === "yes" ? "yes" : "no",
    mtthDays: parseInt(evt.mtthDays || 0, 10) || 0, trigger: String(evt.trigger || "").trim(), immediate: String(evt.immediate || "").trim(),
    after: String(evt.after || "").trim(), timeoutDays: parseInt(evt.timeoutDays || 0, 10) || 0,
    options: (evt.options || []).map((opt) => ({
      name: String(opt.name || "").trim() || `${namespace}.${id}.a`, title: String(opt.title || "").trim(), script: String(opt.script || "").trim(),
      aiChance: (opt.aiChance != null && opt.aiChance !== "") ? Number(opt.aiChance) : null, trigger: String(opt.trigger || "").trim(),
    })),
  };
}

(async () => {
  rec("the page's load lines, unescapeLocForEdit and save message were cut out of public/events.js", !!loadLines && !!unescapeSrc && !!alertSrc,
    { loadLines: !!loadLines, unescapeSrc: !!unescapeSrc, alertSrc: !!alertSrc });
  const live = await serve(createApp());
  const ctl = controlApp(OLD_SERVER);
  if (ctl.error) rec("back-out control compiles", false, ctl.error);
  const old = ctl.error ? null : await serve(ctl.createApp());
  try {
    const list = async (base) => new Map((((await (await fetch(`${base}/api/events/list?modPath=${encodeURIComponent(MOD)}`)).json()) || {}).events || []).map((e) => [e.fullId, e]));
    const save = async (base, body) => {
      const r = await fetch(base + "/api/events/save", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      return { status: r.status, body: await r.json().catch(() => ({})) };
    };

    console.log("\n[1] the list, and the boxes the page fills from it");
    const evs = await list(live.base);
    const cond = evs.get("nua_news.100"), plain = evs.get("nua_news.1");
    rec("the list carries both events", !!cond && !!plain, [...evs.keys()]);
    rec("…the conditional one with its branches", cond && cond.titleBranches.length === 2 && cond.descBranches.length === 2, cond && { t: cond.titleBranches, d: cond.descBranches });
    rec("CONTROL: …and `title` / `description` as before, for the cards and pickers that read them",
      cond && cond.title === "The Continuation War" && cond.description === "Yet another puppet joins the war...", cond && { title: cond.title, description: cond.description });
    const boxes = boxesFor(loadLines, cond);
    rec("⭐ the Title and Description boxes are empty for the conditional event", boxes.title === "" && boxes.description === "", boxes);
    const pboxes = boxesFor(loadLines, plain);
    rec("…and filled as always for a plain one", pboxes.title === "A Plain Title" && pboxes.description === "A plain description.", pboxes);
    const oldBoxes = boxesFor(OLD_LOAD.replace(/^/, ""), cond);
    rec("BACK-OUT: the old load lines put the fourth option's text in the Description box (the check above bites)",
      oldBoxes.description === "Yet another puppet joins the war..." && oldBoxes.title === "The Continuation War", oldBoxes);

    console.log("\n[2] Save with no edit, and with a text typed into the empty box");
    {
      const locBefore = locState();
      const evBefore = fs.readFileSync(EVENT_FILE, "utf8");
      const r = await save(live.base, eventBody(cond, boxes));
      rec("a Save with no edit answers ok, with nothing to say about the boxes", r.status === 200 && r.body.ok && !(r.body.textNotSaved || []).length && !/box was not saved/.test(r.body.refWarning || ""), r.body);
      rec("…writes no localisation", locState() === locBefore);
      rec("…and the page says it saved", /Successfully saved/.test(pageSays(r.body)), pageSays(r.body));
      const t = await save(live.base, eventBody(cond, { title: "My new title", description: "" }));
      rec("a title typed into the empty box: the save answers ok", t.status === 200 && t.body.ok, t.body);
      rec("⭐ …and says the box was not saved, naming the branch keys to edit", /Title box was not saved/.test(t.body.refWarning || "")
        && /nua_news\.100\.t, nua_news\.100\.t\.2/.test(t.body.refWarning || ""), t.body.refWarning);
      rec("…with textNotSaved naming the box", JSON.stringify(t.body.textNotSaved) === '["title"]', t.body.textNotSaved);
      rec("…writes no localisation", locState() === locBefore);
      rec("…and keeps both title blocks", (fs.readFileSync(EVENT_FILE, "utf8").match(/text = nua_news\.100\.t(\.2)?\b/g) || []).length === 2);
      const said = pageSays(t.body);
      rec("⭐ …and the page does not claim it generated the localisation", !/generated English localizations/.test(said) && /not the title you typed/.test(said), said);
      const d = await save(live.base, eventBody(cond, { title: "", description: "My new desc" }));
      rec("the same for the description, naming its keys", /Description box was not saved/.test(d.body.refWarning || "")
        && /nua_news\.100\.desc, nua_news\.100\.desc\.2/.test(d.body.refWarning || "") && JSON.stringify(d.body.textNotSaved) === '["description"]', d.body);
      rec("CONTROL: the event's own text was not changed by any of it", fs.readFileSync(EVENT_FILE, "utf8").replace(/\s+/g, " ").includes("text = nua_news.100.desc.2")
        && evBefore.includes("nua_news.100.desc.2"));
      const p = await save(live.base, eventBody(plain, { title: "A Plain Title, edited", description: pboxes.description }));
      rec("CONTROL: a plain event's edited title is written to its localisation, with nothing said",
        p.status === 200 && /nua_news\.1\.t:0 "A Plain Title, edited"/.test(fs.readFileSync(LOC_FILE, "utf8")) && !(p.body.textNotSaved || []).length && !/box was not saved/.test(p.body.refWarning || ""), p.body);
      rec("…and the page says it generated the localisation", /generated English localizations/.test(pageSays(p.body)));

      // A title written as quoted text in the event file has no branches, so the page fills the box from the `<id>.t` key the
      // list falls back to, and the save keeps the text as it is. That box coming back as loaded is no edit.
      const lit = evs.get("nua_news.2");
      const lboxes = lit ? boxesFor(loadLines, lit) : {};
      rec("a title written as text: the page fills the box from the `<id>.t` key the list falls back to", lboxes.title === "An Orphan Title", lboxes);
      const l = lit ? await save(live.base, eventBody(lit, lboxes)) : { body: {} };
      rec("⭐ …and a Save with no edit says nothing about it", l.status === 200 && !(l.body.textNotSaved || []).length && !/box was not saved/.test(l.body.refWarning || ""), l.body);
      rec("…and the page says it saved", /Successfully saved/.test(pageSays(l.body)), pageSays(l.body));
      const lt = lit ? await save(live.base, eventBody(lit, { title: "Typed over it", description: lboxes.description })) : { body: {} };
      rec("…while a text typed over it is answered with a note naming the file, not keys", /Title box was not saved/.test(lt.body.refWarning || "")
        && /text of its own/.test(lt.body.refWarning || "") && /nua_news\.txt/.test(lt.body.refWarning || "") && !/its key/.test(lt.body.refWarning || ""), lt.body.refWarning);
      rec("…and the event keeps its own title", /title = "A Literal Title"/.test(fs.readFileSync(EVENT_FILE, "utf8")) && !/Typed over it/.test(locState()));
      const ctl2 = controlApp(NO_LOADED_CHECK);
      if (ctl2.error) rec("back-out control (no loaded-text check) compiles", false, ctl2.error);
      else {
        const s2 = await serve(ctl2.createApp());
        try {
          const o2 = await save(s2.base, eventBody(lit, lboxes));
          rec("BACK-OUT: without the loaded-text check, that Save with no edit is told its box was not saved (the check above bites)",
            /Title box was not saved/.test(o2.body.refWarning || ""), o2.body);
        } finally { await s2.close(); }
      }
      if (old) {
        const o = await save(old.base, eventBody(cond, { title: "My new title", description: "" }));
        rec("BACK-OUT: without the note the same save says nothing (the checks above bite)", o.status === 200 && !/box was not saved/.test(o.body.refWarning || "") && !(o.body.textNotSaved || []).length, o.body);
        rec("BACK-OUT: …and the page claims the localisation", /generated English localizations/.test(pageSays(o.body)), pageSays(o.body));
      }
    }

    console.log("\n[3] ⧉ Duplicate the conditional event, then Save the copy (#a-duplicated-conditional-event-keeps-its-text)");
    {
      rec("the Duplicate's lines, with and without the fill, were cut out of public/events.js", !!dupLines && !!oldDupLines, { dupLines: !!dupLines, oldDupLines: !!oldDupLines });
      const evText = () => fs.readdirSync(path.join(MOD, "events")).map((f) => fs.readFileSync(path.join(MOD, "events", f), "utf8")).join("\n");
      // The copy as the page sends it: the new id, and the option keys the Duplicate repointed.
      const copyOf = (evt, copyFull) => {
        const from = evt.fullId + ".", to = copyFull + ".";
        return { ...evt, fullId: copyFull, options: (evt.options || []).map((o) => ({ ...o, name: String(o.name || "").startsWith(from) ? to + String(o.name).slice(from.length) : o.name })) };
      };
      const keyLines = (text, id) => text.split("\n").filter((l) => l.includes(id));
      const dup = duplicateFrom(dupLines, cond, boxes);
      rec("⭐ the copy's Title and Description boxes hold the text the preview shows, the branch HOI4 falls back to",
        dup.title === "The Winter War Again (copy)" && dup.description === "What the second branch says.", dup);
      rec("…and the page stops previewing the original's branches, which the copy does not have", dup.keepsBranches === false, dup);
      const typed = duplicateFrom(dupLines, cond, { title: "My own title", description: "" });
      rec("…a box the author typed into keeps their text, and the empty one beside it is filled", typed.title === "My own title (copy)" && typed.description === "What the second branch says.", typed);
      const pdup = duplicateFrom(dupLines, plain, pboxes);
      rec("CONTROL: a plain event's copy is as before", pdup.title === "A Plain Title (copy)" && pdup.description === "A plain description.", pdup);

      const r = await save(live.base, eventBody(copyOf(cond, "nua_news.101"), dup));
      const loc = locState(), ev = evText();
      rec("Save of the copy answers ok", r.status === 200 && r.body.ok, r.body);
      rec("⭐ …and writes that text as the copy's localisation",
        loc.includes('nua_news.101.t:0 "The Winter War Again (copy)"') && loc.includes('nua_news.101.d:0 "What the second branch says."'), keyLines(loc, "nua_news.101"));
      rec("…which the copy's title and desc point at", /id = nua_news\.101\s[\s\S]*?title = nua_news\.101\.t\s[\s\S]*?desc = nua_news\.101\.d\s/.test(ev), keyLines(ev, "nua_news.101"));
      rec("…so the page is right that it generated the localisation", /generated English localizations/.test(pageSays(r.body)), pageSays(r.body));
      rec("CONTROL: the original keeps its four branch blocks",
        ["nua_news.100.t", "nua_news.100.t.2", "nua_news.100.desc", "nua_news.100.desc.2"].every((k) => new RegExp("text = " + k.replace(/\./g, "\\.") + "\\s").test(ev)), keyLines(ev, "nua_news.100"));

      if (oldDupLines) {
        const odup = duplicateFrom(oldDupLines, cond, boxes);
        rec("BACK-OUT: the old Duplicate leaves the copy's boxes empty (the checks above bite)", odup.title === "" && odup.description === "", odup);
        const o = await save(live.base, eventBody(copyOf(cond, "nua_news.102"), odup));
        const oloc = locState(), oev = evText();
        rec("BACK-OUT: …and the copy is saved pointing at keys no localisation has",
          o.status === 200 && /id = nua_news\.102\s[\s\S]*?title = nua_news\.102\.t\s/.test(oev) && !/nua_news\.102\.[td]:/.test(oloc),
          { body: o.body, ev: keyLines(oev, "nua_news.102"), loc: keyLines(oloc, "nua_news.102") });
        rec("BACK-OUT: …while the page says it generated the localisation", /generated English localizations/.test(pageSays(o.body)), pageSays(o.body));
      }
    }
  } catch (e) {
    rec("HARNESS", false, e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e));
  } finally {
    await live.close();
    if (old) await old.close();
    for (const d of [ROOT, ENV]) { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 3 }); } catch (_) { /* temp */ } }
  }
  console.log(`\n${checks - fails.length}/${checks} checks passed`);
  if (fails.length) { console.log("FAILED:\n  " + fails.join("\n  ")); process.exit(1); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
