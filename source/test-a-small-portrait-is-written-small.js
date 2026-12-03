// ⛔ #a-small-portrait-written-large — A CHARACTER'S SMALL PORTRAIT IS WRITTEN AT THE SMALL-PORTRAIT SIZE.
//
// The Characters page uploads all four portrait slots with type "character", and upload-gfx sized every one 156x210, the large
// portrait. The two small slots (Civilian Small, Army Small) are what HOI4 draws as the advisor icon — at native size, with no
// scale, in a 74px-tall entry — so a 156x210 texture came out about 2.4x too wide and 3x too tall. The page now says which slot
// with slot = "small", and those are written at 65x67, the size the base game's own small portraits have (measured here, from
// the textures its characters name); the large slots stay 156x210, and file and sprite names do not change.
//
// Requests as characters.js sends them: image, name = <token>_<the slot's input id>, type "character", slot "small" for the
// two small slots only, modPath.
"use strict";
const fs = require("fs");
const path = require("path");
const T = require("./testlib-research-tabs.js");

const S = T.sandbox("nova-small-portrait-");
const { createApp } = require("./server.js");
const { stripJsComments } = require("./testlib-strip-comments.js");
const C = T.checks("a small portrait is written small");

const ddsSize = (file) => { const b = fs.readFileSync(file); return b.slice(0, 4).toString("latin1") === "DDS " ? `${b.readUInt32LE(16)}x${b.readUInt32LE(12)}` : "not a dds"; };
function filesUnder(dir, re, out = []) {
  let ents = [];
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return out; }
  for (const e of ents) { const p = path.join(dir, e.name); if (e.isDirectory()) filesUnder(p, re, out); else if (re.test(e.name)) out.push(p); }
  return out;
}
// The size most of the base game's small portraits have: every `small = …` a character names, through its sprite to the texture,
// read from the texture's own header. null when the game is not installed.
function baseSmallPortraitSize() {
  if (!fs.existsSync(path.join(T.GAME, "common", "characters"))) return null;
  const tex = new Map();
  for (const f of filesUnder(path.join(T.GAME, "interface"), /\.gfx$/i)) {
    for (const m of T.maskPdxComments(fs.readFileSync(f, "latin1")).matchAll(/\bname\s*=\s*"?([A-Za-z0-9_.\-]+)"?\s+texturefile\s*=\s*"([^"]+)"/gi)) tex.set(m[1], m[2]);
  }
  const counts = new Map();
  const head = Buffer.alloc(20);
  for (const f of filesUnder(path.join(T.GAME, "common", "characters"), /\.txt$/i)) {
    for (const m of T.maskPdxComments(fs.readFileSync(f, "latin1")).matchAll(/\bsmall\s*=\s*"?([^"\s}]+)"?/g)) {
      const t = /\.dds$/i.test(m[1]) ? m[1] : tex.get(m[1]);
      if (!t || !/\.dds$/i.test(t)) continue;
      let fd;
      try { fd = fs.openSync(path.join(T.GAME, t), "r"); fs.readSync(fd, head, 0, 20, 0); } catch (_) { continue; } finally { if (fd !== undefined) fs.closeSync(fd); }
      if (head.slice(0, 4).toString("latin1") !== "DDS ") continue;
      const k = `${head.readUInt32LE(16)}x${head.readUInt32LE(12)}`;
      counts.set(k, (counts.get(k) || 0) + 1);
    }
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  const [size, n] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] || [null, 0];
  return { size, n, total };
}

(async () => {
  const app = await T.startServer(createApp);
  try {
    console.log("1. The page names the small slots, and only those");
    const html = fs.readFileSync(path.join(__dirname, "public", "characters.html"), "utf8");
    const slots = [...html.matchAll(/<input[^>]*\bid="(p[A-Za-z]+(?:Small|Large))"/g)].map((m) => m[1]);
    const small = slots.filter((s) => /Small$/.test(s)), large = slots.filter((s) => /Large$/.test(s));
    C.rec("characters.html has small and large portrait slots", small.length >= 1 && large.length >= 1, slots);
    const JS = stripJsComments(fs.readFileSync(path.join(__dirname, "public", "characters.js"), "utf8"));
    const stmt = (JS.split("\n").find((l) => /formData\.append\("slot", "small"\)/.test(l)) || "");
    const named = [...stmt.matchAll(/activePortraitTargetInput === "([A-Za-z]+)"/g)].map((m) => m[1]).sort();
    C.rec("characters.js sends slot \"small\" for exactly the small slots", JSON.stringify(named) === JSON.stringify(small.slice().sort()), { named, small });

    console.log("\n2. What the base game's small portraits measure");
    const base = baseSmallPortraitSize();
    const SMALL = base ? base.size : "65x67";
    if (base) C.rec(`most of the base game's small portraits are ${base.size} (${base.n} of ${base.total})`, base.n * 2 > base.total, base);
    else console.log("  (the base game is not installed here: 65x67 is taken as given)");

    console.log("\n3. Each slot uploaded as the page uploads it");
    const mod = T.makeMod(S.mods, "Portrait Probe");
    for (const slot of [...small, ...large]) {
      const entries = [["image", await T.png(600, 400, 0xcc2222ff)], ["name", `nova_probe_char_${slot}`], ["type", "character"]];
      if (small.includes(slot)) entries.push(["slot", "small"]);
      entries.push(["modPath", mod]);
      const r = await app.form("/api/upload-gfx", entries);
      const dds = filesUnder(mod, new RegExp(`^nova_probe_char_${slot}\\.dds$`, "i"))[0];
      const want = small.includes(slot) ? SMALL : "156x210";
      C.rec(`${slot}: written at ${want}`, r.status === 200 && !!dds && ddsSize(dds) === want, { status: r.status, body: r.body, size: dds ? ddsSize(dds) : "no .dds" });
      C.rec(`${slot}: its sprite name is the one it always had`, r.body.spriteName === `GFX_portrait_nova_probe_char_${slot.toLowerCase()}`, r.body.spriteName);
    }
    const r = await app.form("/api/upload-gfx", [["image", await T.png(600, 400)], ["name", "nova_probe_char_noslot"], ["type", "character"], ["modPath", mod]]);
    const dds = filesUnder(mod, /^nova_probe_char_noslot\.dds$/i)[0];
    C.rec("a character upload that names no slot is sized as before, 156x210", r.status === 200 && !!dds && ddsSize(dds) === "156x210", dds ? ddsSize(dds) : r.body);
  } catch (err) {
    C.rec("the harness ran to the end", false, err && err.stack ? err.stack.split("\n").slice(0, 6).join(" | ") : String(err));
  } finally {
    await app.close();
    C.finish();
  }
})();
