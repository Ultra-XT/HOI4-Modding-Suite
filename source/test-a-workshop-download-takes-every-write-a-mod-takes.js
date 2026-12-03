// A Steam Workshop download the modder picks takes every write their own mod takes, from the routes that write without safeModWrite too.
// ⛔ #a-workshop-download-is-the-users-to-edit (the owner, 2026-12-03)
//
// 1.0.7 refused every write into a Workshop download (#nova-wrote-into-a-workshop-download, 8f4500a3), and because ~100 write routes
// write WITHOUT safeModWrite ("a .dds copied in, an asset upload"), the refusal sat in the mod-root gate (checkActiveRootNotGameRoot),
// in the flag import, which asks neither gate, and in the Events page's own GET, which "heals" an older Nova's event window with raw fs
// calls; this file pinned all three, and the world run's own refusal. The owner: a Workshop download the modder picks is theirs to edit,
// and what a Steam update later does to it is theirs to weigh. So each of those routes now does in a Workshop download what it does in
// the modder's own mod — and this file pins that no one of them keeps a refusal the others dropped:
//   🗞 Apply newspaper style copies the newspaper in (POST /api/events/apply-newspaper-style, the body events.js sends), its Remove
//      takes Nova's files out again, and the author's own art beside them is left as it was;
//   🌍 Generate a world's plan is not refused as a Workshop download (POST /api/map/prepare-world { dryRun: true });
//   the flag import writes its flag (POST /api/flags/import-custom-image, the body app.js sends);
//   opening the Events page heals an older Nova's event window there as in any mod (GET /api/events/newspaper-styles?modPath=).
"use strict";

const fs = require("fs");
const path = require("path");
const lib = require("./testlib-two-layer-map.js");
const { maskJsComments } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)));
  if (!ok) fails.push(label);
};

// The world and the decoy Workshop exist BEFORE server.js is required: it decides its roots while it loads.
const world = lib.makeWorld("ws-copied-in");
const WS = path.join(world.ROOT, "steam", "steamapps", "workshop", "content", "394360");
fs.mkdirSync(WS, { recursive: true });
process.env.HOI4_WORKSHOP_ROOT = WS;
const DDS = (tag) => Buffer.concat([Buffer.from("DDS "), Buffer.alloc(124, 0), Buffer.from(tag)]);
// the base game's newspaper, which source "vanilla" copies from
for (const n of ["event_news_bg.dds", "event_option_entry.dds", "event_button_minimize.dds"]) {
  const f = path.join(world.GAME, "gfx", "interface", n);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, DDS("vanilla " + n));
}
// a Workshop item an earlier visit already left Nova's newspaper files in (Rise of Nations' shape), beside the author's own art
const ITEM = path.join(WS, "2624254320");
lib.write(ITEM, {
  "descriptor.mod": 'name="A Workshop Mod"\nsupported_version="1.*"\n',
  "history/states/1-A.txt": lib.st(1, "4"),
  "interface/nova_newspaper.gfx": "spriteTypes = {\n}\n",
});
for (const [n, tag] of [["event_news_bg.dds", "the author's own art"], ["nova_event_news_bg.dds", "an earlier visit"]]) {
  const f = path.join(ITEM, "gfx", "interface", n);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, DDS(tag));
}
const OWN = world.mod("My Own Mod", { "history/states/1-A.txt": lib.st(1, "4") });
// …and the author's own flag beside it: the flag import takes out a same-stem .png when it writes its .tga files
fs.mkdirSync(path.join(ITEM, "gfx", "flags"), { recursive: true });
fs.writeFileSync(path.join(ITEM, "gfx", "flags", "TST.png"), Buffer.from("\x89PNG the author's own flag"));
// a 4x2 uncompressed true-colour TGA (type 2, 24 bpp, top-left origin): what the flag import accepts as its source
const TGA = path.join(world.ROOT, "source-flag.tga");
{
  const w = 4, h = 2, head = Buffer.alloc(18, 0);
  head[2] = 2; head.writeUInt16LE(w, 12); head.writeUInt16LE(h, 14); head[16] = 24; head[17] = 0x20;
  const px = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) { px[i * 3] = 40; px[i * 3 + 1] = 120; px[i * 3 + 2] = 200; }
  fs.writeFileSync(TGA, Buffer.concat([head, px]));
}

// a second Workshop item an OLDER Nova left its legacy event window in: the override with the button deleted, and the item's own
// eventwindow.gui rewritten in place by Nova, the author's file kept beside it as .nova-orig. Opening the Events page asks GET
// /api/events/newspaper-styles?modPath=, which "heals" exactly this shape — with a raw copy over the item's file and a delete.
const MARK = "# Nova-managed event window";
const LEGACY = {
  "descriptor.mod": 'name="Another Workshop Mod"\nsupported_version="1.*"\n',
  "interface/zz_nova_eventwindow.gui": `${MARK}\nguiTypes = {\n\tcontainerWindowType = {\n\t\tname = "top_Window"\n\t}\n}\n`,
  "interface/eventwindow.gui": `${MARK}\nguiTypes = {\n\tcontainerWindowType = {\n\t\tname = "top_Window"\n\t}\n}\n`,
  "interface/eventwindow.gui.nova-orig": `guiTypes = {\n\tcontainerWindowType = {\n\t\tname = "top_Window"\n\t\t# the author's own event window\n\t\tbuttonType = { name = "btn_minimize" }\n\t}\n}\n`,
};
const ITEM2 = path.join(WS, "2000000002");
lib.write(ITEM2, LEGACY);
const OWN2 = world.mod("My Own Mod Two", LEGACY);

const { createApp } = require("./server.js");
const SERVER = maskJsComments(fs.readFileSync(path.join(__dirname, "server.js"), "utf8"));
const bodyOf = (src, sig) => {
  const at = src.indexOf(sig);
  if (at < 0) return "";
  let d = 0;
  for (let i = src.indexOf("{", at); i < src.length; i++) {
    if (src[i] === "{") d++;
    else if (src[i] === "}") { d--; if (d === 0) return src.slice(at, i + 1); }
  }
  return "";
};

(async () => {
  let srv = null;
  try {
    console.log("0. The mod-root gate, as the source has it");
    const gate = bodyOf(SERVER, "function checkActiveRootNotGameRoot(");
    rec("⭐⭐ checkActiveRootNotGameRoot judges no mod by the Workshop content roots", gate.length > 0 && !/Workshop/.test(gate), gate.slice(0, 300));

    srv = await lib.startServer(createApp);
    // events.js applyNewspaperStyle: JSON.stringify({ modPath: getModPath(), source })
    const apply = (modPath, source) => srv.post("/api/events/apply-newspaper-style", { source }, modPath);
    const authorsArt = path.join(ITEM, "gfx", "interface", "event_news_bg.dds");
    const novas = path.join(ITEM, "gfx", "interface", "nova_event_news_bg.dds");

    console.log("\n1. 🗞 Apply newspaper style, on the Workshop download the modder picked");
    const a = await apply(ITEM, "vanilla");
    rec("⭐⭐⭐ it goes through and copies the newspaper in",
      a.status === 200 && a.body.ok === true && fs.existsSync(novas) && fs.readFileSync(novas).equals(DDS("vanilla event_news_bg.dds")), a);
    rec("⭐⭐ …and the author's own art beside it is as it was", fs.readFileSync(authorsArt).equals(DDS("the author's own art")));
    const r = await apply(ITEM, "remove");
    rec("⭐⭐⭐ its Remove takes Nova's newspaper out again", r.status === 200 && r.body.removed === true && !fs.existsSync(novas), r);
    rec("⭐⭐ …and leaves the author's own art", fs.readFileSync(authorsArt).equals(DDS("the author's own art")));

    console.log("\n2. 🌍 Generate a world asks of a Workshop download only what it asks of any mod");
    const w = await srv.post("/api/map/prepare-world", { dryRun: true }, ITEM);   // map.js: { modPath: modPath(), dryRun: true }
    const wOwn = await srv.post("/api/map/prepare-world", { dryRun: true }, OWN);
    rec("⭐⭐ its plan is not refused as a Workshop download", w.body.refused !== "workshop" && !/Steam Workshop download/.test(String(w.body.error || "")), w);
    rec("⭐ …and answers as it answers the modder's own mod", w.status === wOwn.status && String(w.body.refused || "") === String(wOwn.body.refused || ""),
      { workshop: [w.status, w.body.refused], own: [wOwn.status, wOwn.body.refused] });

    console.log("\n3. THE CONTROL: the modder's own mod");
    const c = await apply(OWN, "vanilla");
    const copied = path.join(OWN, "gfx", "interface", "nova_event_news_bg.dds");
    rec("⭐⭐⭐ the same apply on the modder's own mod goes through and copies the newspaper in",
      c.status === 200 && c.body.ok === true && fs.existsSync(copied) && fs.readFileSync(copied).equals(DDS("vanilla event_news_bg.dds")), c);
    const cr = await apply(OWN, "remove");
    rec("⭐ …and its Remove takes it out again", cr.status === 200 && cr.body.removed === true && !fs.existsSync(copied), cr);

    console.log("\n4. The flag import (it writes with fs.promises.writeFile)");
    // public/app.js: JSON.stringify({ stem, sourcePath: importPath, modRoot: getActiveModPath() })
    const flag = (modRoot) => srv.post("/api/flags/import-custom-image", { stem: "TST", sourcePath: TGA, modRoot });
    const f = await flag(ITEM);
    rec("⭐⭐⭐ a flag imported into the Workshop download is written", f.status === 200 && fs.existsSync(path.join(ITEM, "gfx", "flags", "TST.tga")), f);
    const fo = await flag(OWN);
    rec("THE CONTROL: the same import into the modder's own mod writes its flag", fo.status === 200 && fs.existsSync(path.join(OWN, "gfx", "flags", "TST.tga")), fo);

    console.log("\n5. Opening the Events page heals an older Nova's event window in a Workshop download as in any mod");
    // events.js loadNewspaperStyleDisplay: fetch(`/api/events/newspaper-styles?modPath=${encodeURIComponent(getModPath())}`)
    const styles = (mod) => fetch(`${srv.base}/api/events/newspaper-styles?modPath=${encodeURIComponent(mod)}`).then(async (x) => ({ status: x.status, body: await x.json().catch(() => ({})) }));
    const healed = (mod) => /the author's own event window/.test(fs.readFileSync(path.join(mod, "interface", "eventwindow.gui"), "utf8"))
      && !fs.existsSync(path.join(mod, "interface", "eventwindow.gui.nova-orig"));
    const g = await styles(ITEM2);
    rec("⭐⭐⭐ the page's request heals the legacy window there: the author's file is back, the .nova-orig gone",
      g.status === 200 && g.body.healedEventWindow === true && healed(ITEM2), g.body);
    const go = await styles(OWN2);
    rec("THE CONTROL: on the modder's own mod the same request heals it the same way", go.status === 200 && go.body.healedEventWindow === true && healed(OWN2), go.body);
  } catch (e) {
    console.error("HARNESS ERROR", e && e.stack ? e.stack.split("\n").slice(0, 12).join("\n") : e);
    fails.push("harness error");
  } finally {
    if (srv) srv.close();
    world.cleanup();
  }
  console.log(`\n=== a Workshop download takes every write a mod takes: ${checks} checks, ${fails.length} failed ===`);
  if (fails.length) { fails.forEach((x) => console.log("   FAILED: " + x)); process.exitCode = 1; }
  else if (checks < 13) { console.log("   too few checks ran"); process.exitCode = 1; }
})();
