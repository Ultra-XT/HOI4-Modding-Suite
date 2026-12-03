// #a-lowercased-tech-icon-is-never-registered — A PICTURE UPLOADED FOR A TECH WHOSE ID HAS CAPITALS NEVER REACHED THE GAME.
//
// HOI4 draws a technology's research-tree picture from the sprite GFX_<techId>_medium, matching the name case-sensitively.
// upload-gfx lowercases the name it makes, so a picture uploaded for `Vgt_Mixed_Case` is declared as
// GFX_vgt_mixed_case_medium, and Research stores that as the tech's icon. registerTechIconSprites (behind every Research
// save and behind Fix Tech Icons) then aliases GFX_<techId>_medium/_small/_large to the picture, except for a tech whose
// icon IS its own sprite name: and it tested that case-insensitively, so it took GFX_vgt_mixed_case_medium for
// GFX_Vgt_Mixed_Case_medium and skipped it. Nothing defined the name the game looks up, and the game drew the placeholder.
// Fix Tech Icons answered {registered: 0, skipped: 1} and the page said "No tech icons to register yet. Pick a picture
// on a tech first" to someone who just had. Millennium Dawn ships mixed-case tech ids (Anti_Air_0, early_APC).
//
// Now only the tech's own name as written counts as its own, and the answer counts each tech it left out under its
// reason (skippedOwn, skippedUnresolved), which the page's message now says. Pinned through the real requests, sent as
// public/research.js sends them: the upload, the catalogue, save-batch with the tech's icon set from the upload's
// spriteName, and Fix Tech Icons; then the page's own message function, cut from public/research.js and run on those
// answers.
//
// #a-tech-without-a-picture-is-not-its-own-picture — the tech's own name is also what Research stores for a tech that was
// never given a picture: the form fills the icon box with GFX_<id>_medium, syncForm writes it back, and save-batch keeps
// it in editor_tech_icons.json. Counted as "its own sprite" whatever was declared, two techs saved that way made Fix Tech
// Icons say "Skipped 2 techs already named by their own sprite … so there was nothing to add", where it used to say
// "Pick a picture on a tech first": they had no picture and kept the placeholder. Now a tech's own name counts as its own
// picture only when some file declares that sprite (skippedOwn); without one it is skippedNoPicture, which on its own
// gets the "Pick a picture" guidance again and beside a registered picture a line of its own.
//
// Binds port 0 (the OS picks it), so it claims none. Its app data (testlib-own-app-data.js, loaded first), home, game
// user folder, Documents, mods folder and an empty Workshop are temp folders of its own, the game is a stand-in folder
// (this needs only the mod's own technologies), and its back-out control is compiled in memory, so no patched copy of
// server.js is written into the tree.
"use strict";
require("./testlib-own-app-data.js"); // FIRST: before anything of Nova's decides where its app data is
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const Module = require("module");
const { stripJsComments, maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "nova-techpic-"));
const ENV = fs.mkdtempSync(path.join(os.tmpdir(), "nova-techpic-env-"));
const STAND_IN = path.join(ENV, "game");
Object.assign(process.env, {
  HOI4_MODS_ROOT: ROOT,
  NOVA_HOME_DIR: path.join(ENV, "home"), HOI4_USER_DIR: path.join(ENV, "hoi4-user"), NOVA_DOCUMENTS_DIR: path.join(ENV, "Documents"),
  HOI4_WORKSHOP_ROOT: path.join(ENV, "workshop"), HOI4_ROOT: STAND_IN, NOVA_TEST_GAME_DETECTION: "off",
});
for (const d of ["home", "hoi4-user", "Documents", "workshop", "game"]) fs.mkdirSync(path.join(ENV, d), { recursive: true });
fs.writeFileSync(path.join(STAND_IN, "hoi4.exe"), "a stand-in, not the game");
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

// A back-out control: server.js with `pairs` applied, compiled in memory beside the real one, in the file's own line endings.
function controlApp(pairs) {
  const file = path.join(__dirname, "server.js");
  const raw = fs.readFileSync(file, "utf8");
  const wasCrlf = raw.includes("\r\n");
  let out = wasCrlf ? raw.replace(/\r\n/g, "\n") : raw;
  for (const [from, to] of pairs) {
    if (!out.includes(from)) return { error: "anchor missing: " + from.slice(0, 90) };
    if (out.split(from).length !== 2) return { error: "anchor not unique: " + from.slice(0, 90) };
    out = out.replace(from, () => to);
  }
  const m = new Module(file, module);
  m.filename = file;
  m.paths = Module._nodeModulePaths(__dirname);
  try { m._compile(wasCrlf ? out.replace(/\n/g, "\r\n") : out, file); } catch (e) { return { error: String(e && e.message) }; }
  return { createApp: m.exports.createApp };
}

let seq = 0;
function mkMod(techIds) {
  const dir = path.join(ROOT, "m" + (++seq));
  fs.mkdirSync(path.join(dir, "common", "technologies"), { recursive: true });
  fs.writeFileSync(path.join(dir, "descriptor.mod"), 'name="m"\nsupported_version="1.20.*"\n', "utf8");
  fs.writeFileSync(path.join(dir, "common", "technologies", "vgt_techs.txt"), ["technologies = {",
    ...techIds.map((id, i) => `\t${id} = {\n\t\tresearch_cost = 1\n\t\tfolder = { name = infantry_folder position = { x = ${i * 2} y = 0 } }\n\t}`), "}", ""].join("\n"), "utf8");
  return dir;
}

// Every sprite a mod's .gfx files declare: its name as written, its texturefile, and the file declaring it.
function spriteList(dir) {
  const out = [];
  const idir = path.join(dir, "interface");
  let files = [];
  try { files = fs.readdirSync(idir).filter((f) => /\.gfx$/i.test(f)).sort(); } catch (_) { return out; }
  for (const f of files) {
    const t = fs.readFileSync(path.join(idir, f), "utf8").replace(/#[^\n]*/g, "");
    const re = /name\s*=\s*"([^"]+)"[\s\S]*?texturefile\s*=\s*"([^"]+)"/g;
    let m;
    while ((m = re.exec(t))) out.push({ name: m[1], tex: m[2], file: f });
  }
  return out;
}
// …by name, the first declaration of each.
function modSprites(dir) {
  const out = new Map();
  for (const s of spriteList(dir)) if (!out.has(s.name)) out.set(s.name, s);
  return out;
}

function serve(app) {
  return new Promise((resolve, reject) => {
    const s = app.listen(0, "127.0.0.1", () => {
      const base = `http://127.0.0.1:${s.address().port}`;
      const json = async (r) => ({ s: r.status, b: await r.json().catch(() => ({})) });
      const post = (u, b) => fetch(base + u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then(json);
      resolve({
        // EXACTLY the form public/research.js's techIconUpload handler posts.
        upload: async (dir, techId, png) => {
          const fd = new FormData();
          fd.append("image", new Blob([png], { type: "image/png" }), "picture.png");
          fd.append("name", techId);
          fd.append("type", "technology");
          fd.append("modPath", dir);
          return json(await fetch(base + "/api/upload-gfx", { method: "POST", body: fd }));
        },
        catalog: (dir) => fetch(`${base}/api/technologies/catalog?modPath=${encodeURIComponent(dir)}`).then(json),
        // public/research.js saveAllChanges' body for the techs edited (their iconKey set from the upload, as syncForm does).
        save: (dir, technologies, customTabs) => post("/api/technologies/save-batch", {
          technologies, equipments: {}, customTabs: customTabs || [], modPath: dir, countryTag: null, countryTechIds: null, deletions: [], newTechIds: [],
        }),
        // EXACTLY the body of the Fix Tech Icons button.
        fix: (dir) => post("/api/research/fix-tech-icons", { modPath: dir }),
        stop: () => { try { s.closeAllConnections(); } catch (_) {} s.close(); },
      });
    });
    s.on("error", reject);
  });
}

// Upload a picture for each tech, then save them with that picture, exactly as the page does it.
async function pictureAndSave(api, dir, ids, png) {
  const sprite = {};
  for (const id of ids) {
    const r = await api.upload(dir, id, png);
    sprite[id] = r.b.spriteName;
    if (r.s !== 200 || !r.b.spriteName) return { error: `upload for ${id}: ${JSON.stringify(r.b)}` };
  }
  const cat = await api.catalog(dir);
  const techs = (cat.b.technologies || []).filter((t) => t.isMod && ids.includes(t.id));
  if (techs.length !== ids.length) return { error: `the catalogue has ${techs.length} of ${ids.length}: ${JSON.stringify((cat.b.technologies || []).map((t) => t.id))}` };
  for (const t of techs) t.iconKey = sprite[t.id];
  const saved = await api.save(dir, techs, cat.b.customTabs);
  return { sprite, saved };
}

// The icon box's default for a tech that has no icon, read off the form's own code (public/research.js fills
// #techIconId with it, and syncForm writes the box back into tech.iconKey): a function of the tech, or null.
function formIconDefault() {
  const code = stripJsComments(fs.readFileSync(path.join(__dirname, "public", "research.js"), "utf8"));
  const m = /const iconKey = tech\.iconKey \|\| `([^`]*)`;\s*document\.getElementById\("techIconId"\)\.value = iconKey;/.exec(code);
  const back = /techAfterRename\.iconKey = document\.getElementById\("techIconId"\)\.value\.trim\(\);/.test(code);
  if (!m || !back || !m[1].includes("${tech.id}")) return null;
  return (t) => m[1].replace("${tech.id}", () => t.id);
}

// Upload a picture for each tech in `pictured`, then save those and the techs in `bare` as the page does: an uploaded
// tech's icon is the upload's spriteName, a tech given none carries the icon box's default.
async function saveAsThePageDoes(api, dir, pictured, bare, png, boxDefault) {
  const sprite = {};
  for (const id of pictured) {
    const r = await api.upload(dir, id, png);
    if (r.s !== 200 || !r.b.spriteName) return { error: `upload for ${id}: ${JSON.stringify(r.b)}` };
    sprite[id] = r.b.spriteName;
  }
  const ids = [...pictured, ...bare];
  const cat = await api.catalog(dir);
  const techs = (cat.b.technologies || []).filter((t) => t.isMod && ids.includes(t.id));
  if (techs.length !== ids.length) return { error: `the catalogue has ${techs.length} of ${ids.length}: ${JSON.stringify((cat.b.technologies || []).map((t) => t.id))}` };
  for (const t of techs) t.iconKey = sprite[t.id] || t.iconKey || boxDefault(t);
  return { saved: await api.save(dir, techs, cat.b.customTabs) };
}

// The page's own message for a Fix Tech Icons answer: cut from public/research.js and run in a context of its own.
function pageMessageFn() {
  const src = fs.readFileSync(path.join(__dirname, "public", "research.js"), "utf8");
  const lit = maskJsLiterals(src);
  const at = lit.indexOf("function fixTechIconsMessage(");
  if (at === -1) return { error: "public/research.js has no function fixTechIconsMessage" };
  const body = jsBodyAt(lit, at);
  if (!body) return { error: "fixTechIconsMessage has no body" };
  try {
    return { fn: vm.runInNewContext(`(${src.slice(at, body[1] + 1)})`, {}) };
  } catch (e) { return { error: String(e && e.message) }; }
}

(async () => {
  let api = null;
  try {
    const { Jimp } = require("jimp");
    const png = await new Jimp({ width: 64, height: 64, color: 0x3366ccff }).getBuffer("image/png");
    api = await serve(createApp());

    console.log("\n[the bug] a picture for `Vgt_Mixed_Case` is registered under the name the game looks up");
    const dir = mkMod(["Vgt_Mixed_Case", "vgt_lower"]);
    const r = await pictureAndSave(api, dir, ["Vgt_Mixed_Case", "vgt_lower"], png);
    rec("the uploads and the save went through", !r.error && r.saved.s === 200 && r.saved.b.ok === true, r.error || r.saved.b);
    rec("…the upload names its sprite in lower case (what makes this bug)", !r.error && r.sprite.Vgt_Mixed_Case === "GFX_vgt_mixed_case_medium", r.sprite);
    let sprites = modSprites(dir);
    // The upload's own declaration of its picture.
    const own = spriteList(dir).find((s) => s.name === "GFX_vgt_mixed_case_medium" && /^custom_technology_/.test(s.file));
    for (const suf of ["_medium", "_small", "_large"]) {
      const s = sprites.get(`GFX_Vgt_Mixed_Case${suf}`);
      rec(`⭐ GFX_Vgt_Mixed_Case${suf} is declared, exactly in that case`, !!s, [...sprites.keys()]);
      rec(`…pointing at the uploaded picture`, !!s && !!own && s.tex === own.tex && fs.existsSync(path.join(dir, s.tex)), { s, own });
    }
    rec("…in Nova's own nova_tech_icons.gfx", (sprites.get("GFX_Vgt_Mixed_Case_medium") || {}).file === "nova_tech_icons.gfx", sprites.get("GFX_Vgt_Mixed_Case_medium"));
    rec("an all-lower-case id's picture is already its own sprite: nova_tech_icons.gfx does not declare it again",
      sprites.has("GFX_vgt_lower_medium") && !spriteList(dir).some((s) => s.file === "nova_tech_icons.gfx" && /^GFX_vgt_lower_/.test(s.name)), spriteList(dir));

    const fixed = await api.fix(dir);
    rec("⭐ Fix Tech Icons registers the mixed-case tech, and says why it skipped the other",
      fixed.s === 200 && fixed.b.registered === 1 && fixed.b.skipped === 1 && fixed.b.skippedOwn === 1 && fixed.b.skippedUnresolved === 0 && fixed.b.assigned === 2, fixed.b);
    sprites = modSprites(dir);
    rec("…and the file it rebuilds still declares the three names", ["_medium", "_small", "_large"].every((suf) => sprites.has(`GFX_Vgt_Mixed_Case${suf}`)), [...sprites.keys()]);

    console.log("\n[the other answers] a picture Nova cannot find, nothing picked, and a nova_tech_icons.gfx Nova did not write");
    const dir2 = mkMod(["Vgt_Gone"]);
    const cat2 = await api.catalog(dir2);
    const gone = (cat2.b.technologies || []).filter((t) => t.isMod && t.id === "Vgt_Gone");
    if (gone[0]) gone[0].iconKey = "GFX_vgt_gone_medium"; // a sprite no file declares: the mod that had it is not loaded
    const s2 = await api.save(dir2, gone, cat2.b.customTabs);
    const lost = await api.fix(dir2);
    rec("a picture whose sprite is declared nowhere is counted as not found, not as the tech's own",
      s2.s === 200 && lost.b.registered === 0 && lost.b.skippedUnresolved === 1 && lost.b.skippedOwn === 0, { save: s2.b, fix: lost.b });
    const dir3 = mkMod(["Vgt_None"]);
    const none = await api.fix(dir3);
    rec("a mod where no tech was given a picture answers nothing assigned", none.b.registered === 0 && none.b.assigned === 0 && none.b.skipped === 0, none.b);
    const dir4 = mkMod(["Vgt_Theirs"]);
    const r4 = await pictureAndSave(api, dir4, ["Vgt_Theirs"], png);
    fs.writeFileSync(path.join(dir4, "interface", "nova_tech_icons.gfx"), "spriteTypes = {\n}\n", "utf8");
    const theirs = await api.fix(dir4);
    rec("a nova_tech_icons.gfx Nova did not write is left alone, and the answer says so",
      !r4.error && theirs.b.foreignFile === true && fs.readFileSync(path.join(dir4, "interface", "nova_tech_icons.gfx"), "utf8") === "spriteTypes = {\n}\n", { r4: r4.error, fix: theirs.b });

    console.log("\n[the page] what Fix Tech Icons says about each of those answers");
    const page = pageMessageFn();
    if (page.error) rec("the page's message function could be read", false, page.error);
    else {
      const say = (b) => String(page.fn(b));
      const m1 = say(fixed.b);
      rec("registered: says how many, and that one was skipped and why", /^Registered icons for 1 tech\./.test(m1) && /Skipped 1 tech that already has its own picture/.test(m1), m1);
      const m2 = say(lost.b);
      rec("⭐ nothing registered, a picture not found: says so, and NOT \"Pick a picture on a tech first\"",
        /Skipped 1 tech whose picture Nova couldn't find/.test(m2) && !/Pick a picture/.test(m2), m2);
      const m3 = say(none.b);
      rec("nothing assigned: still tells the modder to pick a picture first", /^No tech icons to register yet\./.test(m3) && /Pick a picture on a tech first/.test(m3), m3);
      const m4 = say(theirs.b);
      rec("a file Nova did not write: says it was left as it is", /didn't write, so Nova left it as it is/.test(m4), m4);
      rec("…and the old answer to the bug's own case (registered 0, skipped 1, kept) no longer says \"Pick a picture\"",
        !/Pick a picture/.test(say({ ok: true, registered: 0, skipped: 1, skippedOwn: 0, skippedUnresolved: 1, keptUnresolved: true, assigned: 1 })), "");
    }
    // …and the button shows that message: the handler's only alert on success.
    {
      const code = stripJsComments(fs.readFileSync(path.join(__dirname, "public", "research.js"), "utf8"));
      const h = code.indexOf('fixIconsBtn.addEventListener("click"');
      const handler = h === -1 ? "" : code.slice(h, code.indexOf("fixIconsBtn.textContent = original", h));
      rec("the Fix Tech Icons button alerts the message function's answer", /nbAlert\(fixTechIconsMessage\(data\)\)/.test(handler), handler.slice(0, 400));
      rec("…and the old fixed text lives only in that function now", (code.match(/No tech icons to register yet/g) || []).length === 1, (code.match(/No tech icons to register yet/g) || []).length);
    }
    const sayPage = (b) => (page.fn ? String(page.fn(b)) : "(the page's message function could not be read)");

    console.log("\n[a tech saved without a picture] Research stores its own GFX_<id>_medium for it, and Fix Tech Icons says to pick one");
    const boxDefault = formIconDefault();
    rec("the form's icon box defaults to the tech's own sprite name, and the save takes the box's value", !!boxDefault && boxDefault({ id: "Vgt_X" }) === "GFX_Vgt_X_medium", "");
    if (boxDefault) {
      const dir5 = mkMod(["vgt_plain", "Vgt_Bare_Case"]);
      const r5 = await saveAsThePageDoes(api, dir5, [], ["vgt_plain", "Vgt_Bare_Case"], png, boxDefault);
      let side5 = null;
      try { side5 = JSON.parse(fs.readFileSync(path.join(dir5, "editor_tech_icons.json"), "utf8")); } catch (_) {}
      rec("…two techs saved without a picture: the sidecar holds the box's default for both (what makes this case)",
        !r5.error && r5.saved.s === 200 && !!side5 && ["vgt_plain", "Vgt_Bare_Case"].every((id) => side5[id] === boxDefault({ id })), { r5: r5.error || r5.saved.b, side5 });
      const bare = await api.fix(dir5);
      rec("⭐ Fix Tech Icons counts them as having no picture, not as their own picture",
        bare.s === 200 && bare.b.registered === 0 && bare.b.skippedNoPicture === 2 && bare.b.skippedOwn === 0 && bare.b.skippedUnresolved === 0 && bare.b.skipped === 2 && bare.b.assigned === 2, bare.b);
      rec("…and declares no sprite for them", !spriteList(dir5).length, spriteList(dir5));
      const m5 = sayPage(bare.b);
      rec("⭐ …and the page tells the modder to pick a picture first, as before, and NOT that they have one",
        /^No tech icons to register yet\./.test(m5) && /Pick a picture on a tech first/.test(m5) && !/own (picture|sprite)/.test(m5), m5);

      const dir6 = mkMod(["Vgt_Pictured", "vgt_own", "vgt_plain"]);
      const r6 = await saveAsThePageDoes(api, dir6, ["Vgt_Pictured", "vgt_own"], ["vgt_plain"], png, boxDefault);
      const mixed = await api.fix(dir6);
      rec("a picture, a tech's own uploaded picture and a tech with none: each counted under its own reason",
        !r6.error && r6.saved.b.ok === true && mixed.b.registered === 1 && mixed.b.skippedOwn === 1 && mixed.b.skippedNoPicture === 1 && mixed.b.skippedUnresolved === 0 && mixed.b.skipped === 2,
        { r6: r6.error || r6.saved.b, fix: mixed.b });
      const m6 = sayPage(mixed.b);
      rec("…and the page says all three",
        /^Registered icons for 1 tech\./.test(m6) && /Skipped 1 tech that already has its own picture/.test(m6) && /\b1 tech has no picture yet, so it keeps the default placeholder\./.test(m6), m6);
      const m7 = sayPage({ ok: true, registered: 0, skipped: 4, skippedOwn: 0, skippedNoPicture: 3, skippedUnresolved: 1, assigned: 4 });
      rec("…a picture not found beside techs with none: both said, in the plural, and no \"Pick a picture first\" over the lost one",
        /^No tech icons were registered\./.test(m7) && /Skipped 1 tech whose picture Nova couldn't find/.test(m7) && /\b3 techs have no picture yet, so they keep the default placeholder\./.test(m7) && !/Pick a picture/.test(m7), m7);
    }
    api.stop(); api = null;

    console.log("\n[back-out] with the case-insensitive test back, the mixed-case picture is skipped again");
    {
      const built = controlApp([[
        "    if ([\"_small\", \"_medium\", \"_large\"].some((suf) => String(iconKey) === `GFX_${techId}${suf}`)) {\n",
        "    if (new RegExp(`^gfx_${techId}_(small|medium|large)$`, \"i\").test(String(iconKey))) {\n"]]);
      if (built.error) rec("the control patched cleanly", false, built.error);
      else {
        const capi = await serve(built.createApp());
        try {
          const cdir = mkMod(["Vgt_Mixed_Case", "vgt_lower"]);
          const cr = await pictureAndSave(capi, cdir, ["Vgt_Mixed_Case", "vgt_lower"], png);
          const cs = modSprites(cdir);
          rec("…the control still uploads and saves (it is not just broken)", !cr.error && cr.saved.b.ok === true && cs.has("GFX_vgt_mixed_case_medium"), cr.error || cr.saved.b);
          rec("…and GFX_Vgt_Mixed_Case_medium is declared nowhere", !cs.has("GFX_Vgt_Mixed_Case_medium"), [...cs.keys()]);
          const cf = await capi.fix(cdir);
          rec("…and Fix Tech Icons registers nothing", cf.b.registered === 0, cf.b);
        } finally { capi.stop(); }
      }
    }

    console.log("\n[back-out] with a tech's own name always counted as its own picture, techs given none are told they have one");
    {
      const built = controlApp([["      if (resolveTex(iconKey)) skippedOwn++; else skippedNoPicture++;", "      skippedOwn++;"]]);
      if (built.error) rec("the control patched cleanly", false, built.error);
      else if (!boxDefault) rec("the control has the form's icon default to save with", false, "");
      else {
        const capi = await serve(built.createApp());
        try {
          const cdir = mkMod(["vgt_plain", "Vgt_Bare_Case"]);
          const cr = await saveAsThePageDoes(capi, cdir, [], ["vgt_plain", "Vgt_Bare_Case"], png, boxDefault);
          const cf = await capi.fix(cdir);
          rec("…the control still saves (it is not just broken)", !cr.error && cr.saved.b.ok === true, cr.error || cr.saved.b);
          rec("…and counts both techs as their own picture", cf.b.skippedOwn === 2 && !cf.b.skippedNoPicture, cf.b);
          const cm = sayPage(cf.b);
          rec("…and the page then says they already have their own picture, not to pick one", /own picture/.test(cm) && !/Pick a picture/.test(cm), cm);
        } finally { capi.stop(); }
      }
    }

    if (fails.length) { console.log(""); fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
    console.log(`\n=== a tech picture for a mixed-case id is registered: ${checks} checks, ${fails.length} failed ===`);
  } catch (e) {
    console.error("HARNESS ERROR", e && e.stack ? e.stack.split("\n").slice(0, 8).join("\n") : e);
    process.exitCode = 1;
  } finally {
    try { if (api) api.stop(); } catch (_) {}
    try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (_) {}
    try { fs.rmSync(ENV, { recursive: true, force: true }); } catch (_) {}
  }
})();
