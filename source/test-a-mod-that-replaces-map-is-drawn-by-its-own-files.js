// #a-replaced-map-folder-is-drawn-by-its-own-files — THE MAP PAGE'S PICTURE AND COUNTRY SETUP'S MINIMAP ARE DRAWN FROM THE
// provinces.bmp THAT LOADS FOR THE MOD: ITS OWN, ELSE THE LAYER BELOW'S, AND NONE UNDER ITS OWN replace_path="map".
//
// THE DEFECT (RPM-D, the 1.0.8 triage). GET /api/map/provinces-bmp (servedProvincesBmp, which also gives the model answer the
// provincesBmpVersion the page puts on the picture's URL) and GET /api/map/country-thumb each hand-rolled the lookup [the mod, its
// dependencies last-declared first, the base game] and heard no replace_path at all. Measured at 8cb806bb: a mod whose own descriptor
// says replace_path="map", which ships a definition.csv and no provinces.bmp, was served the base game's bitmap (HTTP 200, the same
// bytes), which HOI4 does not load under that line and Map Errors names as missing; the page drew the base game's shapes against the
// mod's own definition. The model draws its world by mapData.provincesBmpSource, which hears the mod's own line and a dependency's
// (buildMapModel's worldBitmap); both routes now ask it.
//
// HOW THIS HOLDS IT. 1: the same mod WITH the line and WITHOUT it (the control: there the base game's file loads, and is served),
// through the requests the pages make: the model (public/map.js load()), the picture at the URL it builds from the model's
// provincesBmpVersion, and Country Setup's minimap (public/country-setup.js updateMiniMap). 2: a mod WITH the line that ships its own
// bitmap is served its own; an add-on is served what loads beneath it, and nothing where its dependency's own line hides the base
// game's and the dependency ships none, as the model draws it. 3: derived from server.js with comments masked: both routes ask
// servedProvincesBmp, it asks mapData.provincesBmpSource for a mod, and no other code in server.js builds a provinces.bmp path.
"use strict";

require("./testlib-own-app-data.js");   // before safe-write.js loads: this process keeps its app data to itself
const fs = require("fs");
const path = require("path");
const lib = require("./testlib-two-layer-map.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600)));
  if (!ok) fails.push(label);
};

const W = lib.makeWorld("replmap-drawn");   // HOI4_ROOT, HOI4_MODS_ROOT and NOVA_HOME_DIR in its own temp folder
for (const [k, sub] of [["HOI4_USER_DIR", "hoi4-user"], ["NOVA_DOCUMENTS_DIR", "Documents"], ["HOI4_WORKSHOP_ROOT", "workshop"]]) {
  process.env[k] = path.join(W.ROOT, sub);
  fs.mkdirSync(process.env[k], { recursive: true });
}
const { createApp } = require("./server.js");
const { maskJsComments, maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");

const GAME_BMP = fs.readFileSync(path.join(W.GAME, "map", "provinces.bmp"));
// a bitmap of the mod's own: the base game's layout with a wider sea, so its bytes are not the base game's
const OWN_BMP = lib.bmp24(256, 256, (x, y) => lib.COL[y < 80 ? 1 : lib.provAt(x, y)]);
const STATE = lib.st(1, "2 3 4 5");   // owner AAA
const descriptor = (name, lines, deps = []) => `name="${name}"\nsupported_version="1.*"\n${lines.map((l) => `replace_path="${l}"\n`).join("")}`
  + (deps.length ? `dependencies={\n${deps.map((d) => `\t"${d}"`).join("\n")}\n}\n` : "");
/** The same files twice: WITH replace_path="map" (and history/states), and WITHOUT it (history/states only). */
const twins = (name, files) => ({
  withLine: W.mod(name + " (replaces map)", { "descriptor.mod": descriptor(name + " (replaces map)", ["map", "history/states"]), ...files }),
  without: W.mod(name + " (keeps map)", { "descriptor.mod": descriptor(name + " (keeps map)", ["history/states"]), ...files }),
});

let S = null;
// the requests the pages make: public/map.js load() fetches the model, then the picture at the URL it builds from the model's
// provincesBmpVersion; public/country-setup.js updateMiniMap asks for the minimap with URLSearchParams({ tag }) and modPath
const get = (url) => fetch(S.base + url).then(async (r) => ({ status: r.status, type: String(r.headers.get("content-type") || ""), bytes: Buffer.from(await r.arrayBuffer()) }));
const errorOf = (x) => { try { return String(JSON.parse(x.bytes.toString("utf8")).error || ""); } catch (_) { return ""; } };
const modelOf = (mod) => fetch(`${S.base}/api/map/model?modPath=${encodeURIComponent(mod)}`).then((r) => r.json());
const pictureOf = (mod, m) => get(`/api/map/provinces-bmp?modPath=${encodeURIComponent(mod)}&v=${encodeURIComponent((m && m.provincesBmpVersion) || "")}`);
const thumbOf = (mod, tag) => { const qs = new URLSearchParams({ tag }); qs.set("modPath", mod); return get("/api/map/country-thumb?" + qs.toString()); };
const shown = (x) => ({ status: x.status, type: x.type, bytes: x.bytes.length, sameAsBaseGame: x.bytes.equals(GAME_BMP), error: errorOf(x) });

(async () => {
  try {
    S = await lib.startServer(createApp);

    console.log("=== 1. a mod that ships definition.csv and no provinces.bmp, with the line and without it ===");
    {
      const { withLine, without } = twins("Has no bitmap", { "map/definition.csv": lib.DEF(), "history/states/1-All.txt": STATE });
      const m = await modelOf(withLine);
      rec("WITH the line: the model answered, and AAA owns land in it", !!m && m.ok === true && Object.values(m.provinceOwner || {}).includes("AAA"), m && (m.error || m.counts));
      rec("⭐⭐ …and gives the picture no version, for no provinces.bmp loads", m && m.provincesBmpVersion === "", m && m.provincesBmpVersion);
      const p = await pictureOf(withLine, m);
      rec("⭐⭐⭐ …and the picture is refused: the base game's bitmap, which the line hides, is not served", p.status === 404 && !p.bytes.equals(GAME_BMP) && /provinces\.bmp not found/.test(errorOf(p)), shown(p));
      const t = await thumbOf(withLine, "AAA");
      rec("⭐⭐⭐ …nor drawn into Country Setup's minimap of a country that owns land there", t.status === 404 && /provinces\.bmp not found/.test(errorOf(t)), shown(t));

      const m2 = await modelOf(without);
      rec("THE CONTROL, WITHOUT the line: the model gives the picture a version", !!m2 && m2.ok === true && typeof m2.provincesBmpVersion === "string" && m2.provincesBmpVersion.startsWith(GAME_BMP.length + "-"), m2 && m2.provincesBmpVersion);
      const p2 = await pictureOf(without, m2);
      rec("⭐⭐ …and the picture is the base game's bitmap, which loads beneath it", p2.status === 200 && /image\/bmp/.test(p2.type) && p2.bytes.equals(GAME_BMP), shown(p2));
      const t2 = await thumbOf(without, "AAA");
      rec("⭐⭐ …and the minimap is drawn from it", t2.status === 200 && /image\/png/.test(t2.type) && t2.bytes.length > 100, shown(t2));
    }

    console.log("\n=== 2. what is served is what loads: the mod's own bitmap, else the layer below's ===");
    {
      const own = W.mod("Ships its bitmap (replaces map)", { "descriptor.mod": descriptor("Ships its bitmap (replaces map)", ["map", "history/states"]),
        "map/provinces.bmp": OWN_BMP, "map/definition.csv": lib.DEF(), "history/states/1-All.txt": STATE });
      const m = await modelOf(own);
      const p = await pictureOf(own, m);
      rec("WITH the line and a provinces.bmp of its own: the picture is the mod's own file", p.status === 200 && p.bytes.equals(OWN_BMP), shown(p));
      const t = await thumbOf(own, "AAA");
      rec("…and the minimap is drawn", t.status === 200 && /image\/png/.test(t.type), shown(t));

      // an add-on is served what loads beneath it: a dependency's bitmap over the base game's, and none where the dependency's own
      // replace_path="map" hides the base game's and it ships none of its own (the model's world, provincesBmpSource, is drawn the same way)
      W.mod("Draws a map", { "descriptor.mod": descriptor("Draws a map", []), "map/provinces.bmp": OWN_BMP, "map/definition.csv": lib.DEF() });
      W.mod("Hides the map", { "descriptor.mod": descriptor("Hides the map", ["map"]), "map/definition.csv": lib.DEF() });
      const overDraws = W.mod("Over a drawn map", { "descriptor.mod": descriptor("Over a drawn map", [], ["Draws a map"]) });
      const overHides = W.mod("Over a hidden map", { "descriptor.mod": descriptor("Over a hidden map", [], ["Hides the map"]) });
      const pd = await pictureOf(overDraws, await modelOf(overDraws));
      rec("an add-on over a dependency that draws its own map is served the dependency's bitmap", pd.status === 200 && pd.bytes.equals(OWN_BMP), shown(pd));
      const mh = await modelOf(overHides);
      const ph = await pictureOf(overHides, mh);
      rec("⭐⭐ an add-on over a dependency whose own line hides the base game's map, and which ships no bitmap, is served none", mh && mh.provincesBmpVersion === "" && ph.status === 404 && !ph.bytes.equals(GAME_BMP), { version: mh && mh.provincesBmpVersion, ...shown(ph) });
    }

    console.log("\n=== 3. derived from server.js, comments masked ===");
    {
      const SERVER = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
      const SCODE = maskJsComments(SERVER), SLIT = maskJsLiterals(SERVER);
      const fnAt = SLIT.search(/^[ \t]*function\s+servedProvincesBmp\s*\(/m);
      const fnBody = fnAt < 0 ? null : jsBodyAt(SLIT, fnAt);
      const fnCode = fnBody ? SCODE.slice(fnBody[0], fnBody[1] + 1) : "";
      rec("servedProvincesBmp was found, and asks mapData.provincesBmpSource for the mod's bitmap", !!fnBody && /\bmapData\.provincesBmpSource\(\s*\{\s*modRoot\s*:\s*activeModRoot\b/.test(fnCode), fnCode.slice(0, 400));
      const routeCode = (verb, route) => { const at = SCODE.indexOf(`app.${verb}("${route}"`); const b = at < 0 ? null : jsBodyAt(SLIT, at); return b ? SCODE.slice(b[0], b[1] + 1) : ""; };
      const pic = routeCode("get", "/api/map/provinces-bmp"), thumb = routeCode("get", "/api/map/country-thumb");
      rec("⭐⭐ the picture's route and the minimap's both ask servedProvincesBmp", /\bservedProvincesBmp\(\s*modRoot\s*\)/.test(pic) && /\bservedProvincesBmp\(\s*modRoot\s*\)/.test(thumb), { pic: pic.length, thumb: thumb.length });
      // every provinces.bmp path server.js's own code builds: inside servedProvincesBmp only (its no-mod branch: the base game's own)
      const at = [];
      for (const x of SCODE.matchAll(/["'`]provinces\.bmp["'`]/g)) at.push(x.index);
      const outside = at.filter((i) => !fnBody || i < fnBody[0] || i > fnBody[1]).map((i) => SERVER.slice(SERVER.lastIndexOf("\n", i) + 1, SERVER.indexOf("\n", i)).trim().slice(0, 160));
      rec(`⭐⭐ …and no other code in server.js builds a provinces.bmp path to look one up by hand (${at.length} in all)`, at.length >= 1 && outside.length === 0, outside);
    }
  } catch (e) {
    rec("the run finished without throwing", false, e && (e.stack || e.message || String(e)));
  } finally {
    if (S) S.close();
    W.cleanup();
  }
  console.log(`\n=== a mod that replaces map/ is drawn by its own files: ${checks} checks, ${fails.length} failed ===`);
  for (const f of fails) console.log("   FAILED: " + f);
  process.exit(fails.length ? 1 : 0);
})();
