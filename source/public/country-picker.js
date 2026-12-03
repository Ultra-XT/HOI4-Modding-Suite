"use strict";
/*
 * Shared country picker for the "Start game with this … for country:" selectors in the
 * Event, Decision, and National Spirit makers. One place so all three behave identically.
 *
 * Why this exists: a user can create a custom country that REUSES a vanilla tag (their own
 * GER vs vanilla GER). The raw 3-letter tag can't tell them apart, so this renders the
 * country NAME plus a "(Your Mod)" / "(Vanilla)" badge, groups the mod's own countries
 * first, and explicitly marks a collision (a tag that is both mod-defined AND in vanilla).
 *
 * The backend (/api/countries/catalog) already resolves tags collision-safely and returns
 * { tag, displayName, isMod, inVanilla, modCustomized, inBaseMod, isDependency } per country; this is purely the
 * presentation layer. modCustomized = the mod ships its own history setup for an otherwise-vanilla country (e.g. LUX);
 * inBaseMod = a mod this one depends on declares the tag; isDependency = only such a mod does, and this one gives it no
 * history of its own (a base mod's country, listed with the mod's own).
 *
 * Exposes window.NovaCountryPicker.populate(selectEl, { modPath, keepValue }).
 */
(function () {
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }

  // Label for one country option. Examples:
  //   "Germany (GER) — Your Mod"         (mod-defined, also in vanilla → a reused tag)
  //   "Atlantis (ATL) — Your Mod (new)"  (mod-defined, not in vanilla → brand-new tag)
  //   "Germany (GER) — Vanilla"          (plain vanilla country)
  //   "Abkhazia (ABK) — Base mod"        (declared only by a mod yours depends on, e.g. Millennium Dawn for an add-on)
  function labelFor(c) {
    const name = c.displayName || c.name || c.tag;
    const namePart = name && name.toUpperCase() !== String(c.tag).toUpperCase()
      ? `${name} (${c.tag})`
      : String(c.tag);
    let badge;
    if (c.modCustomized) badge = "Your Mod";                       // your mod ships its own setup for this country (e.g. customizing LUX)
    // isMod is true for a base mod's countries too (they are listed with yours on purpose), so it cannot say whose
    // they are: an add-on over Millennium Dawn showed every one of MD's countries as "Your Mod". #a-base-mods-country-is-not-yours
    else if (c.isDependency) badge = "Base mod";
    else if (c.isMod && c.inVanilla) badge = "Your Mod · reuses vanilla tag"; // a brand-new custom country that collides with a vanilla tag
    else if (c.isMod) badge = "Your Mod";
    else badge = "Vanilla";
    return `${namePart} — ${badge}`;
  }

  // ⛔ #a-late-catalogue-lands-on-the-next-mod — which call is the current one for each <select>, the load-generation pattern of the
  // makers' own loads (ideaLoadGen, owner-bridge's loadGen). Two quick switches of "Active mod" (A, then B, then C) asked for B's
  // catalogue and then C's; a big mod's answer comes seconds later, so B's landed last and the picker listed B's countries under C:
  // measured on Characters' "Add to country", 468 rows of an add-on over Millennium Dawn under a mod with none of them.
  const populateSeq = new WeakMap();

  /**
   * Populate a <select> with the country catalog for the given mod.
   * A call that a later call for the same <select> has superseded (the page asked for another mod's countries since) neither
   * fills the select nor settles: what its caller does next (a blank first row, a selection, emptying the list when the
   * catalogue is empty) is for an answer that is no longer the page's, and the later call does its own.
   * @param {HTMLSelectElement} sel
   * @param {{ modPath?: string, keepValue?: boolean }} [opts]
   * @returns {Promise<Array>} the catalog list (possibly empty)
   */
  async function populate(sel, opts) {
    if (!sel) return [];
    const my = (populateSeq.get(sel) || 0) + 1;
    populateSeq.set(sel, my);
    const superseded = () => populateSeq.get(sel) !== my;
    const options = opts || {};
    const prev = options.keepValue === false ? "" : sel.value;
    let list = [];
    try {
      const url = "/api/countries/catalog" +
        (options.modPath ? "?modPath=" + encodeURIComponent(options.modPath) : "");
      const res = await fetch(url);
      const data = await res.json();
      list = Array.isArray(data) ? data : (data && data.countries) || [];
    } catch (e) {
      if (superseded()) return new Promise(() => {});
      console.error("[country-picker] failed to load catalog:", e);
      return [];
    }
    if (superseded()) return new Promise(() => {}); // #a-late-catalogue-lands-on-the-next-mod
    if (!list.length) return [];

    // This picker exists to attach the mod's OWN content (spirits, decisions, events, characters,
    // research locks) to countries, so it lists ONLY the mod's own countries — the mod's defined tags
    // PLUS dependency countries (e.g. Millennium Dawn's, for an add-on) PLUS any vanilla country the mod
    // customizes (it gets a history file → isMod). Dumping the 400+ untouched vanilla countries was pure
    // noise (the user only has ~1 of them). A vanilla-only workspace (no mod countries) still shows all
    // so the picker isn't empty.
    const byTag = (a, b) => String(a.tag).localeCompare(String(b.tag));
    const mod = list.filter((c) => c.isMod).sort(byTag);
    const rest = list.filter((c) => !c.isMod).sort(byTag);
    const opt = (c) => `<option value="${esc(c.tag)}">${esc(labelFor(c))}</option>`;
    const modGroup = modGroupLabel(mod);
    let html = "";
    if (options.all) {
      // COMPLETE list (opt-in): every tag the mod will know about — the mod's own countries first,
      // then all remaining vanilla/dependency ones. Nothing hidden. Used where the user must be able to
      // target ANY country (e.g. the equipment designer's owner, loading any country's army). #completelist
      if (mod.length) html += `<optgroup label="${modGroup}">${mod.map(opt).join("")}</optgroup>`;
      if (rest.length) html += `<optgroup label="${mod.length ? "All other countries" : "All countries"}">${rest.map(opt).join("")}</optgroup>`;
      if (!html) html = list.slice().sort(byTag).map(opt).join("");
    } else if (mod.length) {
      html = `<optgroup label="${modGroup}">${mod.map(opt).join("")}</optgroup>`;
    } else {
      // No mod countries (vanilla-only workspace): fall back to the full list so it isn't empty.
      html = list.slice().sort(byTag).map(opt).join("");
    }
    // "All countries" sentinel (opt-in via includeAll): applies the item to EVERY country via one
    // on_startup → every_country effect instead of listing 461 tags. First option so it's easy to pick.
    const allOpt = options.includeAll ? `<option value="__ALL__">🌍 All countries (everyone)</option>` : "";
    sel.innerHTML = allOpt + html;

    // Restore prior selection if it still exists; otherwise leave the browser default.
    if (prev) {
      const has = Array.prototype.some.call(sel.options, (o) => o.value === prev);
      if (has) sel.value = prev;
    }
    return list;
  }

  // ⛔ #a-base-mods-countries-are-not-yours — the group is named for what it holds. A base mod's countries are listed with the
  // mod's own on purpose (isMod), so in an add-on that adds none of its own every row read "— Base mod" under a heading that
  // said "Your mod's countries": 465 of the 468 rows in an add-on over Millennium Dawn. Research's "Limit to one country" list
  // (public/research.js, populateTechCountryLock) names its group by the same rule.
  function modGroupLabel(rows) {
    const own = (rows || []).filter((c) => !c.isDependency).length;
    if (own === (rows || []).length) return "Your mod's countries";
    return own === 0 ? "Base mod's countries" : "Your mod's and base mod's countries";
  }

  window.NovaCountryPicker = { populate, labelFor, modGroupLabel };
})();
