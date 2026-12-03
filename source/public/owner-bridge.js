"use strict";
/*
 * Shared "start the game with this for one / several / no countries" bridge, used by the Decision and
 * Spirit makers (and reusable elsewhere). It renders an owner picker + removable country chips + a
 * status line INTO a host element, loads the item's existing owners from /api/history/item-countries,
 * and writes them via /api/history/set-startup on save (unwiring any the user removed).
 * For a spirit it also shows, locked, the countries whose history grants it at game start somewhere these
 * chips do not edit (`alsoAtStart`); those are never owners, so a save never writes them.
 *
 * Usage:
 *   const bridge = NovaOwnerBridge.attach({
 *     host: "decisionOwnerBridge", itemType: "decision",
 *     title: "Activate this decision at game start for…", applyVerb: "activate",
 *     getModPath: () => localStorage.getItem("activeModPath") || "",
 *   });
 *   bridge.load(itemId);   // when an item is opened (shows its current owner countries)
 *   bridge.clear();        // when starting a fresh item
 *   await bridge.sync(itemId, renamedFrom); // after the item is saved (writes owners into the game); renamedFrom: the
 *                                           // id the save renamed it from, or nothing when it was not a rename
 *   bridge.repopulate();   // after the active mod changes (refresh the picker list)
 */
(function () {
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }

  function attach(opts) {
    const host = typeof opts.host === "string" ? document.getElementById(opts.host) : opts.host;
    if (!host) return { load() {}, clear() {}, sync() {}, owners: () => new Set(), repopulate() {} };
    const itemType = opts.itemType;
    const applyVerb = opts.applyVerb || "apply";
    const getModPath = opts.getModPath || (() => localStorage.getItem("activeModPath") || "");

    host.innerHTML = `
      <label style="margin:0; font-weight:500; display:block; margin-bottom:6px;">${esc(opts.title || "Start the game with this for…")}</label>
      <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
        <select class="ob-picker" style="padding:5px; background:#0d1117; border:1px solid #30363d; color:#c9d1d9; border-radius:4px; font-size:12px; min-width:220px; flex:1 1 220px;"></select>
        <button type="button" class="ob-add" style="padding:5px 10px; font-size:12px; cursor:pointer; background:#1f2937; border:1px solid #374151; color:#c9d1d9; border-radius:4px;">+ Add country</button>
      </div>
      <div class="ob-chips" style="display:flex; gap:6px; flex-wrap:wrap; margin-top:8px;"></div>
      <div class="ob-elsewhere" style="display:none; gap:6px; flex-wrap:wrap; margin-top:8px; max-height:140px; overflow-y:auto;"></div>
      <div class="ob-status" style="font-size:12px; min-height:16px; color:#8b949e; margin-top:6px;"></div>`;

    const picker = host.querySelector(".ob-picker");
    const addBtn = host.querySelector(".ob-add");
    const chipsEl = host.querySelector(".ob-chips");
    const elsewhereEl = host.querySelector(".ob-elsewhere");
    const statusEl = host.querySelector(".ob-status");
    let owners = new Set();
    let loaded = new Set(); // what was wired when we loaded (so removals get unwired on save)
    // ⛔ #a-duplicated-event-is-fired-by-its-chips — …and the item id `loaded` was read for: what is on disk for THAT id.
    // ✨ AI generate (on both pages) makes the form a new item and keeps the open one's chips.
    let loadedFor = null;
    // #owner-chips-miss-dated-grants — the countries whose history ALSO grants this at game start, written where these
    // chips do not edit it: inside or after a dated block, as `add_ideas = X`, behind a condition, or in a history file
    // the mod inherits. The chips said no country had the spirit, and turning one of these on wrote a second grant. They
    // are drawn locked and never go into `owners` or `loaded`, so sync() never diffs or posts them.
    let startsElsewhere = [], startsMaybe = [], inheritedFrom = new Set();

    function setStatus(msg, color) { statusEl.textContent = msg || ""; statusEl.style.color = color || "#8b949e"; }
    function defaultStatus() {
      if (owners.has("__ALL__")) { setStatus(`Saving will ${applyVerb} this for EVERY country at game start.`); return; }
      const n = owners.size;
      setStatus(n ? `Saving will ${applyVerb} this for ${n} countr${n === 1 ? "y" : "ies"} at game start.` : "");
    }
    function lockedChip(tag, maybe) {
      const chip = document.createElement("span");
      chip.className = "ob-locked";
      chip.dataset.tag = tag;
      chip.style.cssText = "display:inline-flex; align-items:center; gap:4px; border:1px dashed #30363d; border-radius:12px; padding:2px 10px; font-size:12px; color:#8b949e;";
      const where = inheritedFrom.has(tag)
        ? "a history file this mod inherits (the base game's or a dependency's)"
        : "this mod's history file, outside the add_ideas = { … } before the first dated block, which is all these chips edit";
      chip.title = `${tag} is given this at game start${maybe ? " only if a condition Nova cannot judge holds" : ""}, in ${where}. Nova shows it but does not change it here.`;
      chip.textContent = `🔒 ${tag}${maybe ? " (maybe)" : ""}`;
      return chip;
    }
    function renderElsewhere() {
      // A "maybe" country the user has added as an owner is drawn once, as the owner.
      const sure = startsElsewhere.filter((tag) => !owners.has(tag));
      const maybe = startsMaybe.filter((tag) => !owners.has(tag));
      elsewhereEl.innerHTML = "";
      elsewhereEl.style.display = sure.length || maybe.length ? "flex" : "none";
      if (!sure.length && !maybe.length) return;
      // An idea a whole mod hands out is hundreds of these (Millennium Dawn's no_currency_backing: 392), so the box
      // scrolls and the note counts them.
      const n = sure.length + maybe.length;
      const note = document.createElement("span");
      note.style.cssText = "flex-basis:100%; color:#8b949e; font-size:12px;";
      note.textContent = `Also given at game start (${n}), written in ${n === 1 ? "this country's" : "these countries'"} history where these chips do not edit it. Nova shows ${n === 1 ? "it" : "them"} but does not change ${n === 1 ? "it" : "them"} here:`;
      elsewhereEl.appendChild(note);
      sure.forEach((tag) => elsewhereEl.appendChild(lockedChip(tag, false)));
      maybe.forEach((tag) => elsewhereEl.appendChild(lockedChip(tag, true)));
    }
    function renderChips() {
      chipsEl.innerHTML = "";
      renderElsewhere();
      if (!owners.size) {
        if (!startsElsewhere.length && !startsMaybe.length) chipsEl.innerHTML = `<span style="color:#6e7681; font-size:12px;">No countries yet — pick one above and click “Add country”.</span>`;
        return;
      }
      [...owners].sort().forEach((tag) => {
        const chip = document.createElement("span");
        chip.style.cssText = "display:inline-flex; align-items:center; gap:5px; background:#1f2937; border:1px solid #30363d; border-radius:12px; padding:2px 6px 2px 10px; font-size:12px; color:#c9d1d9;";
        const chipLabel = tag === "__ALL__" ? "🌍 All countries" : tag;
        chip.innerHTML = `${esc(chipLabel)} <button type="button" title="Remove" style="background:transparent; border:none; color:#f85149; cursor:pointer; font-weight:bold; font-size:14px; line-height:1; padding:0 2px;">&times;</button>`;
        chip.querySelector("button").addEventListener("click", () => { owners.delete(tag); renderChips(); defaultStatus(); });
        chipsEl.appendChild(chip);
      });
    }
    async function populate() {
      if (window.NovaCountryPicker) { try { await window.NovaCountryPicker.populate(picker, { modPath: getModPath(), includeAll: true, all: true }); } catch (_e) {} }
    }
    addBtn.addEventListener("click", () => {
      const raw = (picker.value || "").trim();
      const tag = raw === "__ALL__" ? "__ALL__" : raw.toUpperCase();
      if (!tag) { setStatus("Pick a country from the list first.", "#e8a849"); return; }
      if (owners.has(tag)) { setStatus(tag === "__ALL__" ? "Already set to every country." : `${tag} is already in the list.`, "#e8a849"); return; }
      // #owner-chips-miss-dated-grants — set-startup cannot see that grant. Turning the country on here wrote a second one
      // where it edits (Germany's sour_loser: line 441, beside its own after the 1939.1.1 block), and for a history the mod
      // inherits it copied the whole file into the mod first.
      if (startsElsewhere.includes(tag)) { setStatus(`${tag} is already given this at game start — it is written in its history file, where these chips do not edit it.`, "#e8a849"); return; }
      // "All countries" is exclusive: choosing it clears specific tags; choosing a specific tag clears it.
      if (tag === "__ALL__") { owners = new Set(["__ALL__"]); }
      else { owners.delete("__ALL__"); owners.add(tag); }
      renderChips(); defaultStatus();
    });

    // ⛔ #a-mod-switch-carries-the-open-item-into-the-next-mod — the newest load or clear wins. The owners of an item
    // opened just before the mod changed (or before another item was opened) used to arrive after the page had
    // cleared the chips, and a Save then granted them in the mod now selected.
    let loadGen = 0;
    async function load(itemId) {
      if (!itemId) { clear(); return; }
      const myGen = ++loadGen;
      try {
        const d = await (await fetch(`/api/history/item-countries?itemType=${encodeURIComponent(itemType)}&itemId=${encodeURIComponent(itemId)}&modPath=${encodeURIComponent(getModPath())}`)).json();
        if (myGen !== loadGen) return;
        const tags = (d && d.tags) || [];
        if (d && d.all) { owners = new Set(["__ALL__"]); loaded = new Set(["__ALL__"]); }
        else { owners = new Set(tags); loaded = new Set(tags); }
        loadedFor = itemId; // #a-duplicated-event-is-fired-by-its-chips
        // Beside the owners, never among them.
        const also = (d && d.alsoAtStart) || {};
        const lockedOnly = (list) => (Array.isArray(list) ? list : []).filter((tag) => !tags.includes(tag));
        startsElsewhere = lockedOnly(also.granted);
        startsMaybe = lockedOnly(also.maybe);
        inheritedFrom = new Set(lockedOnly(also.inherited));
      } catch (_e) {
        if (myGen !== loadGen) return;
        owners = new Set(); loaded = new Set(); loadedFor = null; startsElsewhere = []; startsMaybe = []; inheritedFrom = new Set();
      }
      renderChips(); defaultStatus();
    }
    function clear() { loadGen++; owners = new Set(); loaded = new Set(); loadedFor = null; startsElsewhere = []; startsMaybe = []; inheritedFrom = new Set(); renderChips(); setStatus(""); }
    // `renamedFrom`: the id this Save renamed the item from, when it was a rename.
    async function sync(itemId, renamedFrom) {
      if (!itemId) return { failed: [] };
      // #owner-write-refused-in-silence — THIS USED TO SWALLOW EVERY REFUSAL.
      //
      // Each call below was a bare fetch wrapped in `catch (_e) {}`, and a fetch RESOLVES on a 400 — so the
      // catch never even ran and a write the server refused was indistinguishable from one it performed.
      // The server refuses here for reasons the user can act on: no mod selected, the vanilla install is
      // read-only, or the item type cannot be granted this way. All of them were silent, and `loaded` was
      // then set to `owners` regardless, so the chips kept showing owners that are not on disk.
      const post = async (url, body) => {
        const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        let data = null;
        try { data = await r.json(); } catch (_e) {}
        if (!r.ok || (data && data.error)) throw new Error((data && data.error) || `The server answered ${r.status}.`);
        return data;
      };
      const failed = [];
      const attempt = async (who, run) => {
        try { await run(); return true; } catch (e) { failed.push({ who, error: (e && e.message) || String(e) }); return false; }
      };
      // ⛔ #a-duplicated-event-is-fired-by-its-chips — `loaded` is what is on disk for loadedFor, not for this id. An item
      // generated over an open one keeps that one's chips, and no history grants the new id yet: against the old id's
      // owners there was nothing to post, while the status line said the Save would grant it. Each chip is an owner to
      // add, as every chip was before the diff below. A rename re-points the grants itself (renameStartupIdeaGrants,
      // renameDecisionRefsEverywhere), so its owners still hold. ⧉ Duplicate clears the chips on both pages.
      if (loadedFor !== itemId && !(renamedFrom && loadedFor === renamedFrom)) loaded = new Set();
      const wasAll = loaded.has("__ALL__"), isAll = owners.has("__ALL__");
      // Toggle the single on_startup → every_country grant when "All countries" is turned on/off.
      const allAdded = (isAll && !wasAll) ? await attempt("All countries", () => post("/api/history/set-startup-all", { itemId, itemType, active: true, modPath: getModPath() })) : true;
      const allRemoved = (!isAll && wasAll) ? await attempt("All countries", () => post("/api/history/set-startup-all", { itemId, itemType, active: false, modPath: getModPath() })) : true;
      // Per-country writes (skip the __ALL__ sentinel). Switching TO all unwires any loaded specific tags.
      const writes = [];
      if (!isAll) {
        // ⛔ #a-spirit-save-grants-only-what-changed — only what changed: an owner that was not wired when the item loaded.
        // This sent every chip on every Save, and for a spirit the base game grants inside `if = { limit = { has_dlc = … } }`
        // the writer, which edits only the first top-level add_ideas, found none there and wrote a new one with no
        // condition: a Save that changed nothing gave Sweden SWE_gustaf_v_idea without Arms Against Tyranny. Country
        // Setup's flushStagedStartup already sends only the difference. A rename re-points the grants itself on the
        // server (renameStartupIdeaGrants, renameDecisionRefsEverywhere), so nothing needs re-sending for it.
        owners.forEach((tag) => { if (tag !== "__ALL__" && !loaded.has(tag)) writes.push({ tag, active: true }); });
        loaded.forEach((tag) => { if (tag !== "__ALL__" && !owners.has(tag)) writes.push({ tag, active: false }); });
      } else {
        loaded.forEach((tag) => { if (tag !== "__ALL__") writes.push({ tag, active: false }); });
      }
      const failedTags = new Map(); // tag -> the active flag we could not write
      for (const w of writes) {
        const ok = await attempt(w.tag, () => post("/api/history/set-startup", { tag: w.tag, itemId, itemType, active: w.active, modPath: getModPath() }));
        if (!ok) failedTags.set(w.tag, w.active);
      }
      // `loaded` is what we believe is ON DISK, and it is what the next sync diffs against. Record what
      // actually happened: an owner we failed to ADD is not there, and one we failed to REMOVE still is.
      const nowLoaded = new Set(owners);
      for (const [tag, wanted] of failedTags) { if (wanted) nowLoaded.delete(tag); else nowLoaded.add(tag); }
      if (!allAdded) nowLoaded.delete("__ALL__");
      if (!allRemoved) nowLoaded.add("__ALL__");
      loaded = nowLoaded;
      loadedFor = itemId; // #a-duplicated-event-is-fired-by-its-chips — they now describe the id just saved
      if (failed.length) {
        // Say it where the user is already looking, and leave it up rather than letting defaultStatus
        // overwrite it with a reassuring count.
        const first = failed[0];
        setStatus(`⚠ ${failed.length} owner setting${failed.length === 1 ? "" : "s"} could not be written — ${first.who}: ${first.error}`, "#f0a44e");
      }
      return { failed };
    }

    populate();
    renderChips();
    return { load, clear, sync, owners: () => owners, repopulate: populate };
  }

  window.NovaOwnerBridge = { attach };
})();
