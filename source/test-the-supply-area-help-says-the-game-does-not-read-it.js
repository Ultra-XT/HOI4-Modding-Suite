// The Map editor's "Supply area" row says what the game does with it: nothing. #the-supply-area-help-says-the-game-does-not-read-it
//
// THE DEFECT (bug pass 3, map-regions-checks F2, on c10c4afc; the text dates from 6057133c, 2026-06-06). The row shows on every
// state of a vanilla- or Millennium-Dawn-based mod (the base game ships a placeholder map/supplyareas/1-SupplyArea.txt), and its ⓘ
// said: "A group of STATES that share supply from a central hub. It sets how many troops the area can support before they start
// suffering attrition. Advanced and optional — only matters if you care about logistics tuning." HOI4 has not read
// map/supplyareas since 1.11: hoi4.exe 1.20.0.0 (56,556,664 bytes) holds "supplyareas", "supply_area" and "SupplyArea" zero
// times, in ASCII and UTF-16 (both skeptics measured it), and Nova itself said so in three places — the validator's
// supply_area_split_regions message, the Auto-fix summary, and CHANGELOG.md. A modder reassigning states, or making new areas with
// the ✛ button, for a logistics change in game got none, and may have skipped the hubs and railways that do govern supply.
//
// WHAT THIS PINS, all of it read out of the files, nothing typed in but the two element ids:
//   · the ⓘ of #miSupplyRow and the title of its ✛ (#miSupplyNew) say the game does not read map/supplyareas, and since which
//     version — the version the validator's own message and the Map editor's Auto-fix summary give (derived from map-data.js and
//     public/map.js, comments masked, so the three cannot drift);
//   · neither promises an in-game effect (troops supported, attrition, logistics);
//   · ⭐ the controls the ⓘ sends the modder to are real Map editor tools: each emoji-and-name pair it names is a class="map-tool"
//     button's own icon and name in public/map.html (#a-validator-must-name-a-control-that-exists — "the Supply view" once was not);
//   · THE CONTROL: the row itself, its dropdown and its two buttons are still there (e2e-map-supplyarea-rename.js drives them).
//   · (bug pass 5) the ✛'s title also names the write its route makes into the mod's localisation (the area's name), read off
//     server.js's create-supplyarea handler, instead of saying it changes "only" Nova's view and the supplyareas files.
// THE BACK-OUT, run on this fix: the old text back fails 6 checks; the ✛'s "changes only" title back fails 1.
"use strict";

const fs = require("fs");
const path = require("path");
const { maskJsComments } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const rec = (label, ok, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + label + (ok || detail == null ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 600)));
  if (!ok) fails.push(label);
};

const HTML = fs.readFileSync(path.join(__dirname, "public", "map.html"), "utf8");
const MAPJS = maskJsComments(fs.readFileSync(path.join(__dirname, "public", "map.js"), "utf8"));
const MAPDATA = maskJsComments(fs.readFileSync(path.join(__dirname, "map-data.js"), "utf8"));
const decode = (s) => String(s).replace(/&#10;/g, "\n").replace(/&quot;/g, "\"").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
/** The opening tag of the element with this id, and one of its attributes, decoded the way the browser hands it to the page. */
const tagOf = (id) => { const m = new RegExp(`<[a-z]+\\b[^>]*\\bid="${id}"[^>]*>`).exec(HTML); return m ? m[0] : ""; };
const attr = (tag, name) => { const m = new RegExp(`\\b${name}="([^"]*)"`).exec(tag); return m ? decode(m[1]) : null; };

// The row's ⓘ is the .mi-help span inside #miSupplyRow, before its dropdown.
const rowAt = HTML.indexOf('id="miSupplyRow"');
const rowEnd = rowAt < 0 ? -1 : HTML.indexOf('id="miSupplySel"', rowAt);
const rowHtml = rowAt < 0 || rowEnd < 0 ? "" : HTML.slice(rowAt, rowEnd);
const helpTag = (/<span class="mi-help"[^>]*>/.exec(rowHtml) || [""])[0];
const help = attr(helpTag, "data-help") || "";
const newTitle = attr(tagOf("miSupplyNew"), "title") || "";

// The version the game stopped reading the folder, as Nova's own validator and Auto-fix summary state it.
const validatorVersion = (/HOI4 no longer reads map\/supplyareas — supply areas were replaced by supply hubs and railways in (\d+\.\d+)/.exec(MAPDATA) || [])[1] || "";
const summaryVersion = (/HOI4 has not read map\/supplyareas since (\d+\.\d+)/.exec(MAPJS) || [])[1] || "";

// The Map editor's tools: each class="map-tool" button's own icon and name.
const tools = [];
for (const m of HTML.matchAll(/<button\b[^>]*\bclass="map-tool"[^>]*>\s*<span class="tool-ico">([^<]*)<\/span>\s*<span class="tool-name">([^<]*)<\/span>/g)) tools.push(decode(m[1]).trim() + " " + decode(m[2]).trim());

console.log("0. THE CONTROLS: what this reads is there");
rec("the Supply area row is there, with its dropdown and its ✎ and ✛ buttons",
  rowAt > 0 && /id="miSupplySel"/.test(HTML) && !!tagOf("miSupplyRename") && !!tagOf("miSupplyNew"), { rowAt });
rec("…and its ⓘ carries a help text", help.length > 40, helpTag);
rec("the validator and the Auto-fix summary each name the version HOI4 stopped reading map/supplyareas, and agree",
  /^\d+\.\d+$/.test(validatorVersion) && validatorVersion === summaryVersion, { validatorVersion, summaryVersion });
rec("the Map editor's tools were read out of map.html", tools.length >= 10 && tools.includes("🏭 Supply hub"), tools);

console.log("\n1. ⭐⭐⭐ The ⓘ says what the game does with a supply area");
rec("⭐⭐⭐ it says HOI4 has not read map/supplyareas since the version the validator names",
  help.includes(`HOI4 has not read map/supplyareas since ${validatorVersion}`), help);
rec("⭐⭐⭐ …that the game ignores what is assigned here", /changes only Nova's supply-area view/.test(help) && /the game ignores/.test(help), help);
rec("⭐⭐⭐ …and promises no effect in game", !/attrition|troops|logistics|support/i.test(help), help);
// each icon the ⓘ shows, with the tool name that follows it when there is one (else the words that follow, which fail the check)
const named = [...help.matchAll(/\p{Extended_Pictographic}️?/gu)].map((m) => { const rest = help.slice(m.index); return tools.find((t) => rest.startsWith(t)) || rest.slice(0, 20); });
rec("⭐⭐ it sends the modder to the hubs and railways by the tools that make them", named.length >= 2, { named, help });
rec("⭐⭐ …and every control it names is a Map editor tool, by its own icon and name", named.length >= 2 && named.every((n) => tools.includes(n)), { named, tools });

console.log("\n2. ⭐⭐ The ✛ that makes a new area says the same");
rec("⭐⭐ its title says the game has not read map/supplyareas since that version, and ignores the files",
  newTitle.includes(`HOI4 has not read map/supplyareas since ${validatorVersion}`) && /the game ignores/.test(newTitle), newTitle);
rec("…and still says what the button does", /^Create a new, empty supply area/.test(newTitle), newTitle);
// (bug pass 5, a follow-up — the ✛ said it "changes only Nova's supply-area view and the map/supplyareas files", but the route it posts
// to also writes the area's name into the mod's localisation. Read off server.js's create-supplyarea handler, comments masked.)
const SERVER = maskJsComments(fs.readFileSync(path.join(__dirname, "server.js"), "utf8"));
const routeAt = SERVER.indexOf('app.post("/api/map/create-supplyarea"');
const routeBody = routeAt < 0 ? "" : SERVER.slice(routeAt, SERVER.indexOf("\n  app.", routeAt + 10));
const writesName = /writeMapEntityLocName\(/.test(routeBody);
rec("THE CONTROL: the ✛ posts to create-supplyarea, whose handler writes the new area's name into localisation",
  /fetch\("\/api\/map\/create-supplyarea"/.test(MAPJS) && writesName, routeBody.slice(0, 200));
rec("⭐⭐ …so the ✛'s title says it writes the area's name into localisation too, and not that it changes \"only\" Nova's view and files",
  !/changes only/.test(newTitle) && /name in your mod's localisation/.test(newTitle), newTitle);

console.log(`\n=== the supply area help says the game does not read it: ${checks} checks, ${fails.length} failed ===`);
if (fails.length) { fails.forEach((f) => console.log("   FAILED: " + f)); process.exitCode = 1; }
if (checks < 11) { console.log("   too few checks ran"); process.exitCode = 1; }
