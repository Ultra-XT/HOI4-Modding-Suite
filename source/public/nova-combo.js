// ── Nova's real dropdown, shared by every maker ───────────────────────────────────────────────────
//
// A native <datalist> renders an OS popup Nova cannot style, size or scroll. On a big mod the lists are
// long — 588 equipment entries, ~29.5k 3D models, and the focus editor's country picker carries every tag
// the game loads (364 in vanilla, 385 in Millennium Dawn) — so the popup runs off the bottom of the window
// with nothing to scroll. That was reported twice: once for the Military maker, and again for the focus
// editor's "Which Country Uses This Tree" dialog.
//
// The first report was fixed inside army.js, and the comment there even said the panel had a hard
// max-height "so it can never bleed off-screen again" — but it lived in ONE page's script, so index.html,
// characters.html, country-setup.html and research.html kept the native popup and kept the bug. This file
// is that same widget, moved out whole so there is one implementation and every page gets it.
//
// It is a drop-in: existing `<input list="…">` markup is untouched and the <datalist> stays as the data
// source, it just stops being the popup. Free text still stands — several of these inputs must accept a
// value that is not in the list (you invent your own module categories), which is why this is not a
// <select>. Loading it on a page with no `input[list]` does nothing. #combo
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // ── A real dropdown ───────────────────────────────────────────────────────────────────────────────
  // Native <datalist> renders an OS popup Nova cannot style, size or scroll. On MD the equipment list is
  // 588 entries and the stat list ~30 — both spill off the screen with no scrollbar, which is what "the
  // lists bleed" was. A plain <select> is the wrong replacement: several of these inputs must still accept
  // FREE TEXT (you invent your own module categories), and a select can't. So: keep the input, replace the
  // popup with a styled, searchable, scrollable panel. Type to filter, click or ↑↓+Enter to pick, and
  // whatever you type still stands. The panel is position:FIXED off the input's rect, so no ancestor's
  // overflow can clip it — which is why it works inside the scrolling editor panes. #combo
  let _comboPanel = null, _comboInput = null, _comboIdx = -1, _placeCombo = null;
  let _comboCloses = 0;   // how many times the panel was closed (a pick, Escape, a press outside it): a reopen scheduled before must not undo one
  function closeCombo() { _comboCloses++; if (_comboPanel) _comboPanel.remove(); _comboPanel = null; _comboInput = null; _comboIdx = -1; _placeCombo = null; }
  const closeIfOutside = (e) => { if (_comboPanel && !_comboPanel.contains(e.target) && e.target !== _comboInput) closeCombo(); };
  document.addEventListener("mousedown", closeIfOutside);
  // #combo-stays-open-over-the-canvas — a press on something that cancels its pointerdown (the focus tree's canvas does, to drag)
  // sends no mousedown at all, so the panel stayed open over the canvas, still filtered, under the box that kept the focus. Every
  // press is a pointerdown first, and the capture phase sees it before anything below can cancel it.
  document.addEventListener("pointerdown", closeIfOutside, true);
  window.addEventListener("resize", closeCombo);
  // THE PANEL WAS KILLING ITSELF (#combo-scroll-self-dismiss). This was an unconditional
  // `closeCombo` in the CAPTURE phase on window, so it saw scroll events from ANY element — including the
  // panel's own `overflow-y: auto` box. One wheel-tick over the list destroyed it, and the ↑↓ handler's
  // own scrollIntoView did the same at the tenth row. Every one of the 16 upgraded inputs on this page was
  // affected, and the long ones (ship types ~588 entries, 3D models ~29.5k) can only be used by scrolling.
  //
  // A scroll INSIDE the panel is not a reason to dismiss it. And a scroll outside is not either: the panel
  // is position:fixed off the input's rect, so the honest response is to move it back onto the input —
  // which is what a native select does — rather than vanish. It only closes if the input has actually left
  // the viewport, where a fixed panel would otherwise float detached from its box.
  window.addEventListener("scroll", (e) => {
    if (!_comboPanel) return;
    const t = e.target;
    if (t === _comboPanel || (t && t.nodeType === 1 && _comboPanel.contains(t))) return; // its own scrollbar
    const r = _comboInput && _comboInput.getBoundingClientRect();
    if (!r || r.bottom < 0 || r.top > window.innerHeight) { closeCombo(); return; }
    if (_placeCombo) _placeCombo();
  }, true);
  // options: array of "value" strings, or { v, t } for value + a right-aligned hint (e.g. its display name); `s`, when given, is more
  // text an option is found by and that is not drawn (the focus page: every other name the game can show for a country).
  // opts (a caller's, all optional; leaving them out is the widget every maker had):
  //   cap               how many rows to draw (default 400, then "keep typing"); the focus page's tree picker draws them all
  //   emptyText         what an empty match says (a string, or a function asked at each render)
  //   rank(q, option)   orders what matches (lower first; ties keep the list's order)
  //   selectAllOnFocus  focusing the box selects what is in it, so typing replaces it
  //   enterPicksFirst   Enter with nothing highlighted takes the first match (only once something is typed)
  //   panelClass        an extra class on the panel while it is this input's; panelMinWidth  its least width in px
  // #generic-tree-list — the focus page's search box over every country of a mod (393 on Millennium Dawn) needs all five.
  function novaCombo(input, options, opts) {
    if (!input || input._novaCombo) return;
    const copts = opts || {};
    const rowCap = Number.isFinite(copts.cap) && copts.cap > 0 ? Math.floor(copts.cap) : 400;
    input._novaCombo = true;
    input.removeAttribute("list");            // kill the native popup
    input.setAttribute("autocomplete", "off");
    const norm = () => (typeof options === "function" ? options() : options || []).map((o) => (typeof o === "string" ? { v: o, t: "" } : o)).filter((o) => o && o.v != null);
    // `_picking` stops the panel from reopening on top of the choice just made. Selecting fires `input` so
    // the page's own listeners run, and this widget listens for `input` too — so the panel closed and then
    // immediately reopened showing the one value now in the box, which reads as the click not having taken.
    let _picking = false;
    const pick = (v) => {
      _picking = true;
      input.value = v;
      closeCombo();
      try {
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      } finally { _picking = false; }
    };
    // `filtered` only once the user actually types. Opening a field that already holds a value must show
    // the WHOLE list — otherwise clicking a filled box filters to the one thing already in it and you can
    // never see the alternatives, which is exactly the trap the variant picker fell into.
    let _filteredNow = false;   // the panel shows a match for typed text (not the whole list)
    const render = (filtered) => {
      const q = filtered ? String(input.value || "").toLowerCase().trim() : "";
      _filteredNow = !!q;
      input._novaComboFiltered = !!filtered;
      const all = norm();
      let list = q ? all.filter((o) => String(o.v).toLowerCase().includes(q) || String(o.t || "").toLowerCase().includes(q) || String(o.s || "").toLowerCase().includes(q)) : all;
      if (q && typeof copts.rank === "function") {
        list = list.map((x, i) => [x, i, Number(copts.rank(q, x)) || 0]).sort((a, b) => a[2] - b[2] || a[1] - b[1]).map((x) => x[0]);
      }
      const emptyText = typeof copts.emptyText === "function" ? copts.emptyText() : (copts.emptyText || "No match — what you type is still used.");
      if (!_comboPanel) { _comboPanel = document.createElement("div"); }
      _comboPanel.className = "nova-combo" + (copts.panelClass ? " " + copts.panelClass : "");   // one panel, every input's
      // #combo-modal — THE PANEL HAS TO LIVE INSIDE THE MODAL, NOT BESIDE IT.
      //
      // A <dialog> opened with showModal() does two things to the rest of the document: it paints above it
      // (the dialog is in the browser's TOP LAYER, which beats every z-index) and it makes it INERT. So a
      // panel appended to <body> while a modal is open is both buried and dead — it is positioned, sized and
      // scrollable, and the user can neither see nor click it. Painting it in the top layer as a popover
      // fixes only the first half; inertness follows the DOM tree, so the clicks still went nowhere.
      //
      // Appending it into the dialog puts it inside the non-inert subtree and inside the top-layer paint, and
      // z-index 9999 lifts it above the dialog's own content. position:fixed still resolves against the
      // viewport — the dialog is not a containing block for it (no transform/filter/contain ancestor), which
      // is also why the dialog's `overflow: hidden` does not clip it.
      //
      // This is why the widget looked correct for as long as it lived in army.js: not one input on that page
      // sits inside a modal, so neither half of this could show up.
      const dlgHost = input.closest("dialog");
      const host = dlgHost && dlgHost.matches(":modal") ? dlgHost : document.body;
      if (_comboPanel.parentElement !== host) host.appendChild(_comboPanel);
      _comboInput = input;
      _comboPanel.innerHTML = list.length
        ? list.slice(0, rowCap).map((o, i) => `<button type="button" class="nc-opt${i === _comboIdx ? " on" : ""}" data-v="${esc(o.v)}"><span class="nc-v">${esc(o.v)}</span>${o.t ? `<span class="nc-t">${esc(o.t)}</span>` : ""}</button>`).join("")
          + (list.length > rowCap ? `<div class="nc-more">${list.length - rowCap} more — keep typing to narrow</div>` : "")
        : `<div class="nc-more">${esc(emptyText)}</div>`;
      // Placement is its own step so an outer scroll can re-run it and keep the panel glued to its input,
      // instead of the panel being destroyed. #combo-scroll-self-dismiss
      place();
      _comboPanel.querySelectorAll(".nc-opt").forEach((b) => b.addEventListener("mousedown", (e) => { e.preventDefault(); pick(b.dataset.v); }));
    };
    function place() {
      if (!_comboPanel || !_comboInput) return;
      const r = _comboInput.getBoundingClientRect();
      const minW = Math.max(180, Number(copts.panelMinWidth) || 0);
      let left = Math.round(r.left);
      let width = Math.min(Math.max(minW, Math.round(r.width)), Math.max(180, window.innerWidth - left - 8));
      // #a-wide-panel-moves-left — a caller that asks for a least width gets it near the window's right edge too: the panel moves
      // left (never past the window's own edge) instead of shrinking below it. The focus page's tree list sits right of the middle of
      // the toolbar, and squeezed to the room on its right it cut the hint of 404 of Millennium Dawn's 405 rows (the tree, its file,
      // whether it can be saved). Pickers that ask for no least width keep their old placement.
      if (copts.panelMinWidth && width < minW) {
        width = Math.min(minW, Math.max(180, window.innerWidth - 16));
        left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
      }
      _comboPanel.style.left = left + "px";
      _comboPanel.style.width = width + "px";
      // Put it wherever there's more room, and CAP it to the room that's actually there. A fixed flip
      // threshold isn't enough: with, say, 220px below, it wouldn't flip yet a 264px panel still overhangs.
      // Sizing to the space is the only version that can never run off an edge.
      // Measure the room from the SAME rounded offset the panel is actually positioned at. Sizing from the
      // raw fractional rect while rounding the offset up made the panel overhang by the difference — with an
      // input whose bottom is 207.5 the offset became 212 but the height was still computed from 207.5, so
      // the panel ended half a pixel past the window edge and clipped its own last row. Round first, then
      // subtract, and the two can never disagree.
      const MAXH = 264, GAP = 4;
      const topPx = Math.round(r.bottom + GAP);                        // if placed below
      const botPx = Math.round(window.innerHeight - r.top + GAP);      // if placed above
      const below = window.innerHeight - topPx - GAP;
      const above = window.innerHeight - botPx - GAP;
      const useAbove = above > below && below < MAXH;
      // The 96px floor keeps the panel usable when neither side has much room; clamp it to the window so
      // that floor can never itself become the thing that pushes the panel off-screen.
      const room = Math.max(96, Math.min(MAXH, useAbove ? above : below));
      _comboPanel.style.maxHeight = Math.min(room, window.innerHeight - GAP * 2) + "px";
      if (useAbove) { _comboPanel.style.top = "auto"; _comboPanel.style.bottom = botPx + "px"; }
      else { _comboPanel.style.bottom = "auto"; _comboPanel.style.top = topPx + "px"; }
      _placeCombo = place;
    }
    input._novaComboRender = render;
    // selectAllOnFocus: the click that focuses the box would put the caret where it landed and undo the selection, so the
    // mouseup of that one click is held back — only that one (a later click places the caret as usual).
    let _justFocused = false, _justFocusedTimer = 0;
    input.addEventListener("focus", () => {
      _comboIdx = -1; render(false);   // show everything
      if (!copts.selectAllOnFocus) return;
      try { input.select(); } catch (_) {}
      _justFocused = true;
      clearTimeout(_justFocusedTimer);
      _justFocusedTimer = setTimeout(() => { _justFocused = false; }, 500);
    });
    input.addEventListener("mouseup", (e) => { if (_justFocused) { _justFocused = false; e.preventDefault(); } });
    input.addEventListener("blur", () => { _justFocused = false; });
    // A DISMISSED PANEL LEFT THE BOX DEAD. The panel only opened on `focus`, and after any dismissal the
    // input still HELD focus — so clicking the same box fired no focus event and nothing happened. That is
    // the "I can't click on anything" half of the report: not the click failing, but there being nothing
    // left to click into. Reopen on mousedown when this input has no panel of its own.
    input.addEventListener("mousedown", () => {
      if (_comboPanel && _comboInput === input) return; // already open — let the normal dismiss logic run
      _comboIdx = -1;
      // after focus/dismiss handlers have settled — and only if nothing happened meanwhile: the panel closed since the press (a
      // pick: the whole list came back over the choice just made, when the typing and the Enter beat this timer; or a press on the
      // focus tree's canvas, which keeps the box focused: a busy page runs input before timers, and the list came back over the
      // focus just clicked), a panel the focus already opened, or the focus gone elsewhere. #combo-reopens-after-a-pick
      const closesAtPress = _comboCloses;
      setTimeout(() => {
        if (_comboCloses !== closesAtPress || (_comboPanel && _comboInput === input) || document.activeElement !== input) return;
        render(false);
      }, 0);
    });
    input.addEventListener("input", () => { if (_picking) return; _comboIdx = -1; render(true); });    // now narrow it
    input.addEventListener("keydown", (e) => {
      _justFocused = false;
      if (e.key === "Escape") { closeCombo(); return; }
      if (!_comboPanel || _comboInput !== input) return;
      const opts = [..._comboPanel.querySelectorAll(".nc-opt")];
      if (!opts.length) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        _comboIdx = e.key === "ArrowDown" ? Math.min(opts.length - 1, _comboIdx + 1) : Math.max(0, _comboIdx - 1);
        opts.forEach((o, i) => o.classList.toggle("on", i === _comboIdx));
        const on = opts[_comboIdx]; if (on) on.scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter" && _comboIdx >= 0) { e.preventDefault(); pick(opts[_comboIdx].dataset.v); }
      else if (e.key === "Enter" && copts.enterPicksFirst && _filteredNow) { e.preventDefault(); pick(opts[0].dataset.v); }
    });
  }
  // Re-draw an open panel from its options (a page whose list arrived while the panel was open).
  function refreshCombo(input) {
    if (_comboPanel && _comboInput === input && typeof input._novaComboRender === "function") input._novaComboRender(!!input._novaComboFiltered);
  }
  // Convert every `<input list="…">` to the real dropdown, reading its <datalist> for options. Existing
  // markup keeps working untouched — the datalist stays as the data source, it just stops being the popup.
  // Resolve it by ID at OPEN time, not now: these panels re-render constantly and a captured element goes
  // stale the moment its parent's innerHTML is rewritten.
  function upgradeCombos(root) {
    (root || document).querySelectorAll("input[list]").forEach((inp) => {
      const listId = inp.getAttribute("list");
      if (!listId || !document.getElementById(listId)) return;
      novaCombo(inp, () => {
        const dl = document.getElementById(listId);
        return dl ? [...dl.querySelectorAll("option")].map((o) => ({ v: o.value, t: o.textContent || o.label || "" })) : [];
      });
    });
  }
  // Upgrade as they APPEAR. Nine render functions emit these inputs and more will follow; hooking each call
  // site guarantees the next one gets forgotten. One observer, rAF-debounced, and novaCombo is idempotent.
  // setTimeout, not requestAnimationFrame: rAF is paused while the tab isn't painting, which would leave
  // the native popups in place on a backgrounded tab until it was focused again.
  let _comboScan = 0;
  function scheduleComboScan() {
    if (_comboScan) return;
    _comboScan = setTimeout(() => { _comboScan = 0; try { upgradeCombos(document); } catch (_) {} }, 0);
  }
  new MutationObserver(scheduleComboScan).observe(document.documentElement, { childList: true, subtree: true });
  scheduleComboScan();

  // Exposed so a page that renders inputs outside the observer's reach can force a pass, and so a maker
  // can dismiss the panel when it tears down a dialog. `attach(input, options, opts)` upgrades one input with a caller's
  // options (no <datalist>); `refresh(input)` re-draws its panel if it is open.
  window.NovaCombo = { upgrade: upgradeCombos, close: closeCombo, attach: novaCombo, refresh: refreshCombo };
})();
