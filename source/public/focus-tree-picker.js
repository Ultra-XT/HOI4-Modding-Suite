// 🌐 THE FOCUS PAGE'S TREE PICKER, AND WHAT IT SAYS ABOUT A COUNTRY'S TREE. #generic-tree-list
//
// The owner: "most people will search for their country name, to edit the country tree". The picker lists every country that
// loads with the working mod (GET /api/focus/tree-list), the generic tree(s) countries fall back to, and the trees no country
// starts with, as rows of a search box. A row is tracked by its entry KEY, never by its file: 266 of Millennium Dawn's
// countries start with one file. Everything the picker, the country-view banner, the shared-tree toolbar note and the
// "give it its own tree" confirm SAY is decided here, so a test can feed this module the server's real answers; app.js renders.
// UMD: window.NovaFocusTreePicker in the browser, module.exports in node.
//
// Words (the owner's rule): a tree several countries start with is "the generic tree" or "the same tree as N other countries",
// never "shared" — a "shared tree" is a 🔗 branch (a shared_focus / joint_focus root a tree links).
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory();
  else root.NovaFocusTreePicker = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /** "Bhutan (BHU)", or the tag alone when the country has no name of its own. */
  const who = (name, tag) => (name && name !== tag ? `${name} (${tag})` : String(tag || ""));
  const plural = (n, one, many) => (n === 1 ? one : many);
  const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
  const baseName = (p) => String(p || "").split(/[\\/]/).pop();
  /** "A", "A and B", "A, B and C", "A, B, C and 4 more" */
  function listWords(items, max = 4) {
    const xs = (items || []).filter(Boolean);
    if (xs.length <= 1) return xs.join("");
    if (xs.length <= max) return `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
    return `${xs.slice(0, max).join(", ")} and ${xs.length - max} more`;
  }

  /** Where an entry's file is, for its hint: your mod, or the layer it comes from, and read-only when it cannot be saved here. */
  function whereWords(e, opts = {}) {
    if (!e || !e.file) return "";
    if (e.layer === "mod") return "★ your mod";
    const src = e.sourceName || (e.layer === "base" ? "base game" : "a mod yours builds on");
    return e.readOnly && !opts.noReadOnly ? `${src} · read-only` : src;
  }

  /** Is this country entry opened in COUNTRY VIEW (its tree as that country sees it; editing it gives it its own)? */
  const isCountryView = (e) => !!(e && e.tag && (e.kind === "generic" || e.kind === "group") && e.file);

  function countryHint(c) {
    const t = c.treeId || "";
    switch (c.kind) {
      // a country view is not "read-only": editing it gives the country its own tree in your mod
      case "generic": return [`generic tree · ${t}`, whereWords(c, { noReadOnly: true })];
      case "group": {
        const n = (c.sameTreeAs || []).length;
        return [`same tree as ${n} other ${plural(n, "country", "countries")} · ${t}`, whereWords(c, { noReadOnly: true })];
      }
      case "own": return [`own tree · ${t} · ${c.fileName}`, whereWords(c)];
      case "loaded": return [`its history loads ${t} · ${c.fileName}`, whereWords(c)];
      default: return ["no tree"];
    }
  }

  /**
   * The picker's rows, in the order the owner asked for: the 🌐 generic tree(s), the trees no country starts with, then every
   * country A-Z (the server sorts them by name). Each row: { key, label, hint, group, entry }. Labels are unique — what the
   * search box holds IS the choice — so a label that repeats gets its file's path after it.
   */
  function rowsOf(list) {
    const L = list || {};
    const names = new Map((L.countries || []).map((c) => [c.tag, c.name || c.tag]));
    const rows = [];
    for (const g of L.generic || []) {
      rows.push({ key: g.key, group: "generic", entry: g, label: `🌐 Generic tree — ${g.treeId} (${g.fileName})`,
        hint: [`used by ${g.usedBy} ${plural(g.usedBy, "country", "countries")}`, whereWords(g)].filter(Boolean).join(" · ") });
    }
    for (const o of L.others || []) {
      const copy = o.novaCopyOf ? `Nova's copy for ${who(names.get(o.novaCopyOf), o.novaCopyOf)}, given back` : "no country starts with it";
      rows.push({ key: o.key, group: "others", entry: o, label: `${o.treeId} (${o.fileName})`, hint: [copy, whereWords(o)].filter(Boolean).join(" · ") });
    }
    // `search`: every other name the game can show for the country (the server's shownName and names), which the box finds it by
    // and does not show — the owner: "most people will search for their country name". #a-country-named-by-another-countrys-name
    // ⛔ #a-namesake-on-the-map-comes-first — of countries the list names alike, the hint says which is which, as nothing else in the
    // row did: it opens on the name each starts with (Germany (DDR): "German Democratic Republic · generic tree · …").
    const namesakes = namesakeTags(L);
    for (const c of L.countries || []) {
      const start = namesakes.has(c.tag) && c.shownName && c.shownName !== c.name ? c.shownName : "";
      rows.push({ key: c.key, group: "country", entry: c, label: who(c.name, c.tag), hint: [start, ...countryHint(c)].filter(Boolean).join(" · "),
        search: otherNamesOf(c).join("\n") });
    }
    const seen = new Map();
    for (const r of rows) seen.set(r.label, (seen.get(r.label) || 0) + 1);
    for (const r of rows) if (seen.get(r.label) > 1) r.label = `${r.label} — ${r.entry.relPath || r.entry.tag || r.key}`;
    return rows;
  }

  /** ⛔ #a-namesake-on-the-map-comes-first — the tags of the countries the list names alike (two or more under one name, whatever its
   *  capital letters): the base game lists DDR, GER and WGR all as "Germany". */
  function namesakeTags(list) {
    const by = new Map();
    for (const c of (list && list.countries) || []) {
      const n = String(c.name || c.tag || "").trim().toLowerCase();
      if (!by.has(n)) by.set(n, []);
      by.get(n).push(c.tag);
    }
    const out = new Set();
    for (const tags of by.values()) if (tags.length > 1) for (const t of tags) out.add(t);
    return out;
  }
  /** The name a "Give … its own tree" button gives a country: its tag beside its name when another country is listed by that name
   *  too ("Germany (DDR)"), as the confirm's title always does; else its name. #a-namesake-on-the-map-comes-first */
  function giveName(e, list) {
    const name = (e && (e.name || e.tag)) || "";
    return e && e.tag && namesakeTags(list).has(e.tag) ? who(e.name, e.tag) : name;
  }

  /** What the box shows for the open tree: its row's label, else (a file the list has no row for) the tree id and file. */
  function labelOf(entry, rows) {
    if (!entry) return "";
    const row = (rows || []).find((r) => r.key === entry.key);
    if (row) return row.label;
    if (entry.treeId && entry.fileName) return `${entry.treeId} (${entry.fileName})`;
    return entry.fileName || baseName(entry.file);
  }

  /** A country entry's other names, as the server gives them: the one the game shows it by at the start (shownName, which may be
   *  its list name too), then every other name the game can show for it (names). */
  function otherNamesOf(e) {
    const out = [];
    for (const n of [e && e.shownName, ...(e && Array.isArray(e.names) ? e.names : [])]) { const s = String(n || "").trim(); if (s && !out.includes(s)) out.push(s); }
    return out;
  }
  /**
   * How a row ranks for what is typed (lower first): 0 the tag itself; 1 the name the game shows the country by at the start being
   * it; 2 the country's name (or the row's label) being it; 3 another name the game can show for it being it; 4 the label or the
   * start name starting with it; 5 another name starting with it; 6 the label or the start name holding it; 7 another name holding
   * it; 8 only the hint. So of two countries listed by one name, the one the game shows by it at the start comes first (Rise of
   * Nations lists GER and FRG both as "German Empire"; GER starts as it), and a whole name comes before a part of one ("India", one
   * of India's names, before the Indian Empire, whose name only starts with it). A name only a lower layer gives, which the mod has
   * given another country, is no name of it at all (the server leaves it out), so a search for "Malaysia" on Millennium Dawn ranks
   * its Malaysia, never Mali. #a-country-named-by-another-countrys-name
   * ⛔ #a-namesake-on-the-map-comes-first — and of rows that rank alike, a country that holds a state when the game starts (the
   * server's holdsStates) comes first, then one with a tree of its own, then the rest (tieOf: a fraction, so it never moves a row past
   * another rank). The base game lists DDR, GER and WGR all as "Germany", and A to Z put East Germany first: Enter opened its view of
   * the generic tree, and an edit there offered to give East Germany a tree of its own, to a modder who meant Germany.
   */
  function rankRow(q, r) {
    const s = String(q || "").trim().toLowerCase();
    if (!s || !r) return 0;
    return rankTier(s, r) + tieOf(r);
  }
  /** A tie between rows of one rank (lower first): 0 a country that holds a state at the start, 0.25 one with a tree of its own (its
   *  own, the one its history loads, or one it starts with beside other countries), 0.5 any other country; 0 a row that is no country. */
  function tieOf(r) {
    if (!r || r.group !== "country") return 0;
    const e = r.entry || {};
    if (e.holdsStates) return 0;
    return e.kind === "own" || e.kind === "loaded" || e.kind === "group" ? 0.25 : 0.5;
  }
  /** rankRow's rank, a whole number from 0 to 8, for what is typed (`q`) and a row. */
  function rankTier(q, r) {
    const s = String(q || "").trim().toLowerCase();
    if (!s || !r) return 0;
    const e = r.entry || {};
    const tag = e.tag ? String(e.tag).toLowerCase() : "";
    const label = String(r.label || "").toLowerCase();
    const plain = r.group === "country" && e.name ? String(e.name).toLowerCase() : "";
    const shown = r.group === "country" && e.shownName ? String(e.shownName).toLowerCase() : "";
    const others = r.group === "country" && Array.isArray(e.names) ? e.names.map((n) => String(n).toLowerCase()).filter((n) => n !== shown) : [];
    if (tag && tag === s) return 0;
    if (shown && shown === s) return 1;
    if (label === s || (plain && plain === s)) return 2;
    if (others.includes(s)) return 3;
    if (label.startsWith(s) || (shown && shown.startsWith(s))) return 4;
    if (others.some((n) => n.startsWith(s))) return 5;
    if (label.includes(s) || (shown && shown.includes(s))) return 6;
    if (others.some((n) => n.includes(s))) return 7;
    return 8;
  }
  /** The search box's own filter (nova-combo.js): the label, the hint or another name of the country holds what is typed. */
  const matches = (q, r) => {
    const s = String(q || "").trim().toLowerCase();
    return !s || String(r.label).toLowerCase().includes(s) || String(r.hint).toLowerCase().includes(s) || String(r.search || "").toLowerCase().includes(s);
  };

  /**
   * What the text in the box picks (C1): the row whose label it is; else the one row it matches; else the one country whose tag it
   * is; else nothing — { row } | { none: true, count } | { empty: true }. The page restores the loaded entry's label on nothing.
   */
  function resolveTyped(text, rows) {
    const t = String(text == null ? "" : text).trim();
    if (!t) return { empty: true };
    const rs = rows || [];
    const exact = rs.find((r) => r.label === t) || rs.find((r) => r.label.toLowerCase() === t.toLowerCase());
    if (exact) return { row: exact };
    // the one country this is the name of, as the list or the game names it at the start (#a-country-named-by-another-countrys-name)
    const lower = t.toLowerCase();
    const byName = rs.filter((r) => r.group === "country" && r.entry && [r.entry.name, r.entry.shownName].some((n) => n && String(n).toLowerCase() === lower));
    if (byName.length === 1) return { row: byName[0] };
    const hits = rs.filter((r) => matches(t, r));
    if (hits.length === 1) return { row: hits[0] };
    const byTag = rs.filter((r) => r.entry && r.entry.tag && r.entry.tag.toLowerCase() === t.toLowerCase());
    if (byTag.length === 1) return { row: byTag[0] };
    return { none: true, count: hits.length };
  }

  const normPath = (p) => String(p || "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();

  /**
   * The entry a file opened some other way (Load, ?file=, the remembered tree, a copy just made) is, for what the page draws
   * and allows: the one country whose own tree it is; else the 🌐 generic entry; else a tree no country starts with; else, for
   * a tree several countries start with, a TREE entry naming them (nobody's view: it draws no shared tree, like the generic
   * entry). Never a country view — that is only ever picked. null when the list does not know the file.
   */
  function entryForFile(list, file, treeId) {
    const L = list || {};
    const f = normPath(file);
    if (!f) return null;
    const same = (e) => e && e.file && normPath(e.file) === f && (!treeId || !e.treeId || e.treeId === treeId);
    const own = (L.countries || []).filter((c) => same(c) && (c.kind === "own" || c.kind === "loaded"));
    if (own.length === 1) return own[0];
    const gen = (L.generic || []).find(same);
    if (gen) return gen;
    const other = (L.others || []).find(same);
    if (other) return other;
    const group = (L.countries || []).filter((c) => same(c) && (c.kind === "group" || c.kind === "own" || c.kind === "loaded"));
    if (group.length) {
      const g = group[0];
      return { key: `tree:${g.treeId}|${g.relPath}`, treeId: g.treeId, relPath: g.relPath, file: g.file, fileName: g.fileName, layer: g.layer,
        sourceName: g.sourceName, readOnly: g.readOnly, startedBy: group.map((c) => c.tag) };
    }
    return null;
  }

  /** The 🌐 generic entry a country's tree is (same tree id and file), or null. */
  function genericEntryOf(list, entry) {
    if (!entry) return null;
    return ((list && list.generic) || []).find((g) => g.treeId === entry.treeId && normPath(g.relPath) === normPath(entry.relPath)) || null;
  }

  /**
   * Which shared trees (🔗 branches) to draw for the open tree, and for which country (C2): a country's view — and a country's
   * own tree — asks for that country (`tag`), and the server draws only the branches its conditions let it see; a tree several
   * countries start with (the 🌐 generic entry, or such a tree opened by file) draws none (the owner: "what will it be linked
   * to? … nothing"); a tree no country starts with draws every branch it links, as it always did.
   */
  function sharedViewOf(entry) {
    if (!entry) return { tag: "", draw: true, scope: "file" };
    if (entry.tag && entry.kind && entry.kind !== "none") return { tag: entry.tag, draw: true, scope: "country", name: entry.name || entry.tag };
    if (String(entry.key || "").startsWith("generic:")) return { tag: "", draw: false, scope: "generic", usedBy: entry.usedBy || 0 };
    if (Array.isArray(entry.startedBy) && entry.startedBy.length) return { tag: "", draw: false, scope: "several", usedBy: entry.startedBy.length };
    return { tag: "", draw: true, scope: "file" };
  }

  /**
   * "This tree can't be changed here: <why>." — the reason as the server words it, capitals and all (#a-reason-keeps-its-words): it
   * was lowercased to run on after the colon, and Millennium Dawn's, the commonest, read "steam Workshop download".
   */
  function readOnlyWords(reason) {
    const why = String(reason || "").trim().replace(/[.\s]+$/, "");
    return `This tree can't be changed here: ${why}.`;
  }

  /** Counts of what /api/focus/shared?tag= judged: { total, yes, maybe, no }. */
  function judgedCounts(roots) {
    const out = { total: 0, yes: 0, maybe: 0, no: 0 };
    for (const r of roots || []) { out.total++; if (r.verdict === "yes" || r.verdict === "maybe" || r.verdict === "no") out[r.verdict]++; }
    return out;
  }

  /** The note beside the 🔗 controls in the toolbar: what is hidden (and faded) for a country, or what a generic tree links. */
  function sharedToolbarWords(view, counts, linkCount) {
    if (!view) return "";
    if (view.scope === "generic" || view.scope === "several") {
      const n = linkCount || 0;
      if (!n) return "";
      const what = view.scope === "generic" ? "the generic tree" : "this tree";
      return `${n} shared ${plural(n, "tree", "trees")} linked to ${what}, not drawn here: ${n === 1 ? "it reaches" : "each reaches"} only the countries ${n === 1 ? "its" : "its own"} conditions allow. Pick a country to see the ones it gets.`;
    }
    if (view.scope !== "country" || !counts) return "";
    const parts = [];
    if (counts.no) parts.push(`${counts.no} shared ${plural(counts.no, "tree", "trees")} hidden: ${plural(counts.no, "its", "their")} conditions leave ${view.name} out`);
    if (counts.maybe) parts.push(`${counts.maybe} shown faded: whether ${view.name} gets ${plural(counts.maybe, "it", "them")} depends on the game`);
    return parts.join(" · ");
  }

  /**
   * "0 of its 9 shared trees reach Bhutan." — or, before the server has judged them, that it is reading. linkCount null: the
   * number of links is not known yet (a group tree's entry does not carry them).
   */
  function reachWords(name, counts, linkCount, treeWord) {
    if (!counts) {
      if (linkCount === 0) return `${treeWord} links no shared trees.`;
      if (linkCount == null) return `reading which shared trees reach ${name}…`;
      return `reading which of its ${linkCount} shared ${plural(linkCount, "tree reaches", "trees reach")} ${name}…`;
    }
    const n = counts.total;
    if (!n) return `${treeWord} links no shared trees.`;
    if (n === 1) {
      const v = counts.yes ? "reaches" : counts.maybe ? "may reach" : "does not reach";
      return `its one shared tree ${v} ${name}${!counts.yes && counts.maybe ? ": that depends on the game" : ""}.`;
    }
    let s = `${counts.yes} of its ${n} shared ${plural(n, "tree", "trees")} ${counts.yes === 1 ? "reaches" : "reach"} ${name}`;
    if (counts.maybe) s += `, and ${counts.maybe} more may: that depends on the game`;
    return s + ".";
  }

  /**
   * The country-view banner (C2), as plain words in parts the page puts together (and escapes):
   * { lead, detail, seen, button, after }.
   */
  function countryViewBanner(entry, list, counts) {
    // #a-namesake-on-the-map-comes-first — of countries the list names alike, the banner's other lines name this one by its tag too,
    // as its ✂ button does: "You are seeing it as Germany does" pointed at Germany (GER) from East Germany's view
    const name = giveName(entry, list);
    const where = `${entry.treeId} in ${entry.fileName}`;
    const gen = genericEntryOf(list, entry);
    const tagNames = new Map(((list && list.countries) || []).map((c) => [c.tag, who(c.name, c.tag)]));
    if (entry.kind === "group") {
      const others = (entry.sameTreeAs || []).map((t) => tagNames.get(t) || t);
      return {
        lead: `${who(entry.name, entry.tag)} has the same tree as ${others.length} other ${plural(others.length, "country", "countries")}`,
        detail: `(${listWords(others, 5)}; ${where}).`,
        seen: `You are seeing it as ${name} does: ${reachWords(name, counts, null, "its tree")}`,
        button: `✂ Give ${giveName(entry, list)} its own tree`,
        after: `Editing it here gives ${name} a tree of its own; the others keep this one.`,
      };
    }
    const usedBy = gen ? gen.usedBy : 0;
    return {
      lead: `${who(entry.name, entry.tag)} uses the generic tree`,
      detail: `(${where}${usedBy ? `, used by ${usedBy} ${plural(usedBy, "country", "countries")}` : ""}).`,
      seen: `You are seeing it as ${name} does: ${reachWords(name, counts, gen ? (gen.links || []).length : null, "the generic tree")}`,
      button: `✂ Give ${giveName(entry, list)} its own tree`,
      after: "To change the generic tree for every country, pick 🌐 Generic tree in the list.",
    };
  }

  /**
   * The confirm the first edit in country view opens (C2), built from GET /api/focus/country-own-tree/preview: one sentence, the
   * shared trees that reach the country as choices (unticked — the owner: "nothing" — except when the tree has no focuses of its
   * own: then the server's keepByDefault), the ones a focus of the copy needs (kept, with their note, not a choice), the notes.
   * nameOf(id): a focus id's name in the game's words, when the page knows it.
   * ask (C3): the 🔗 Shared tree dialog's Link or Unlink that opened the confirm — { link: rootId } ticks that shared tree (one the
   * tree links that does not reach the country is kept anyway, and said so; one it does not link at all is linked to the new tree
   * once it is made: `asked.after`), { unlink: rootId } leaves it unticked (one a focus of the copy needs cannot be left out).
   */
  function giveOwnTreeWords(preview, modName, nameOf, ask) {
    const p = preview || {};
    const name = p.name || p.tag;
    const src = p.source || {};
    const target = p.target || {};
    const group = p.kind === "group";
    const treeWord = group ? `the tree ${src.treeId}` : "the generic tree";
    const forced = new Map((p.forcedRoots || []).map((f) => [f.rootId, f]));
    const keepDefault = new Set(p.keepByDefault || []);
    const branches = p.branches || [];
    const linkId = ask && ask.link ? String(ask.link) : "";
    const unlinkId = ask && ask.unlink ? String(ask.unlink) : "";
    const named = (id) => { const n = typeof nameOf === "function" ? String(nameOf(id) || "") : ""; return n && n !== id ? n : ""; };
    const choices = branches.filter((b) => (b.verdict === "yes" || b.verdict === "maybe") && !forced.has(b.rootId)).map((b) => {
      const shown = named(b.rootId);
      return {
        rootId: b.rootId,
        checked: b.rootId === linkId ? true : b.rootId === unlinkId ? false : keepDefault.has(b.rootId),
        label: `${shown ? `${shown} (${b.rootId}` : `${b.rootId} (`}${shown ? ", " : ""}${b.focusCount} ${plural(b.focusCount, "focus", "focuses")})`,
        reach: b.verdict === "yes" ? `reaches ${name}${b.joint ? " (joint focuses, taken with other countries)" : ""}` : verdictWords("maybe", b.why, name),
        joint: !!b.joint,
      };
    });
    const none = branches.length
      ? (choices.length || forced.size ? "" : `None of the ${branches.length} shared ${plural(branches.length, "tree", "trees")} ${treeWord} links ${branches.length === 1 ? "reaches" : "reach"} ${name}, so its own tree links none.`)
      : `${cap(treeWord)} links no shared trees.`;
    const fileName = baseName(target.relPath);
    const folder = String(target.relPath || "").split("/").slice(0, -1).join("/");
    const mod = modName || "your mod";
    // What the 🔗 Link or Unlink that opened this confirm asked, said where the modder looks first.
    let asked = null;
    const askedId = linkId || unlinkId;
    if (askedId) {
      const b = branches.find((x) => x.rootId === askedId) || null;
      const label = rootLabel(b || { rootId: askedId, focusCount: ask && ask.focusCount }, (id) => named(id));
      // the server's note reads "<root> stays linked: <why>." — the why, after the label that already names the root
      const forcedWhy = (id) => {
        const n = String((forced.get(id) || {}).note || "").trim();
        const at = n.indexOf("stays linked: ");
        const why = (at >= 0 ? n.slice(at + "stays linked: ".length) : n).replace(/[.\s]+$/, "");
        return why || "a focus of its own tree needs it";
      };
      if (linkId && forced.has(linkId)) {
        asked = { rootId: linkId, keep: false, after: false, text: `${label} stays linked to ${name}'s own tree whatever you tick: ${forcedWhy(linkId)}.` };
      } else if (linkId && choices.some((c) => c.rootId === linkId)) {
        asked = { rootId: linkId, keep: false, after: false, text: `${label} is ticked below, as you asked: ${name}'s own tree links it.` };
      } else if (linkId && b) {
        asked = { rootId: linkId, keep: true, after: false, text: `${label} is linked to ${name}'s own tree, as you asked, although it ${verdictWords(b.verdict, b.why, name)}.` };
      } else if (linkId) {
        asked = { rootId: linkId, keep: false, after: true, text: `Then Nova links ${label} to ${name}'s own tree, as you asked. ${cap(treeWord)} does not link it, and stays as it is.` };
      } else if (forced.has(unlinkId)) {
        asked = { rootId: unlinkId, keep: false, after: false, text: `${label} cannot be left out of ${name}'s own tree: ${forcedWhy(unlinkId)}.` };
      } else {
        asked = { rootId: unlinkId, keep: false, after: false, text: `${label} is not linked to ${name}'s own tree, as you asked.` };
      }
    }
    return {
      asked,
      title: `Give ${who(p.name, p.tag)} its own tree?`,
      sentence: `Nova adds ${fileName}${folder ? ` (in ${folder})` : ""} to ${mod}: a copy of ${src.treeId} that only ${name} uses, so ${group ? `the other countries with ${src.treeId} keep it` : "every other country keeps the generic tree"} as it is.`,
      primary: `Give ${name} its own tree`,
      reuse: p.reuse ? {
        relPath: p.reuse.relPath,
        label: `Give ${name} back ${baseName(p.reuse.relPath)}, the tree Nova made for it before, instead of a new copy`,
        sentence: `Nova gives ${name} back ${baseName(p.reuse.relPath)} (${p.reuse.treeId}), the tree it made for ${name} before and you gave back to ${treeWord}. Only that file changes: it names ${name} again.`,
      } : null,
      choicesHeading: choices.length || none ? `Shared trees that reach ${name}` : "",
      choicesHint: "Tick the ones its own tree should keep. You can link more later.",
      choices,
      none,
      keptHeading: choices.length ? "Stays linked whatever you tick" : "Stays linked",
      // #a-kept-tree-reads-by-its-name — the server's note opens on the root's id ("GCC_the_gcc stays linked: …"); a choice above
      // reads by its name, so a kept one does too when the page knows it, as the server's own joint-focus note does
      kept: [...forced.values()].map((f) => {
        const note = String(f.note || "");
        const shown = named(f.rootId);
        return shown && note.startsWith(`${f.rootId} `) ? `“${shown}” (${f.rootId})${note.slice(f.rootId.length)}` : note;
      }).filter(Boolean),
      notesHeading: "Good to know",
      notes: (p.notes || []).map((n) => n.text).filter(Boolean),
      after: `Then make your change again in ${name}'s own tree.`,
      done: (file) => `${name} now has its own tree in ${baseName(file || target.relPath)}. Make your change again here.`,
      readOnly: p.readOnly || "",
    };
  }

  // ── 🔗 SHARED TREE (C3) ────────────────────────────────────────────────────────────────────────────────────────────────────
  // The toolbar's 🔗 Shared tree (it was "⚙ Manage") opens a dialog of the shared trees (roots) the open tree links, and the ones it
  // could. What it says depends on what the tree IS: the 🌐 generic tree (Link/Unlink change it for every country that uses it), a
  // country's view of the generic tree or a group tree (Link/Unlink first give that country its own tree, and change only that one),
  // a country's own tree, or a tree no country starts with.

  /** A shared tree (a root) by its name in the game's words when the page knows it: "Benelux Union (SH_bel, 2 focuses)". */
  function rootLabel(root, nameOf) {
    const id = String((root && root.rootId) || "");
    const n = root && root.focusCount != null && root.focusCount !== "" ? Number(root.focusCount) : NaN;
    const shown = typeof nameOf === "function" ? String(nameOf(id) || "").trim() : "";
    const count = Number.isFinite(n) ? `${n} ${plural(n, "focus", "focuses")}` : "";
    if (shown && shown !== id) return `${shown} (${[id, count].filter(Boolean).join(", ")})`;
    return count ? `${id} (${count})` : id;
  }

  /** What a shared tree does for one country, by the judge's verdict: "reaches Bhutan", "may reach Bhutan: …", "does not reach …". */
  function verdictWords(verdict, why, name) {
    const w = String(why || "").trim().replace(/[.\s]+$/, "");
    if (verdict === "yes") return `reaches ${name}`;
    if (verdict === "maybe") {
      // the judge says "depends on the game: the global flag X": "may reach Bhutan: that depends on the game (the global flag X)"
      const m = /^depends on the game(?::\s*(.*))?$/i.exec(w);
      if (!w) return `may reach ${name}: that depends on the game`;
      return m ? `may reach ${name}: that depends on the game${m[1] ? ` (${m[1]})` : ""}` : `may reach ${name}: ${w}`;
    }
    if (verdict === "no") return `does not reach ${name}${w ? `: ${w}` : ""}`;
    return "";
  }

  /**
   * "reaches 2 of them (Belgium and Luxembourg), and 37 more may: that depends on the game" — one root of GET /api/focus/shared-reach,
   * for the countries the tree is used by. nameOfTag(tag): a country's name.
   */
  function reachOfWords(r, nameOfTag) {
    if (!r) return "";
    if (r.found === false) return "no shared tree with this id loads with this mod";
    const yes = r.yes || [], maybe = r.maybe || [];
    const names = (tags) => listWords(tags.map((t) => (typeof nameOfTag === "function" ? nameOfTag(t) : t)), 4);
    if (!yes.length && !maybe.length) return "reaches none of them";
    if (!yes.length) return `may reach ${maybe.length} of them${maybe.length <= 4 ? ` (${names(maybe)})` : ""}: that depends on the game`;
    let s = `reaches ${yes.length} of them${yes.length <= 4 ? ` (${names(yes)})` : ""}`;
    if (maybe.length) s += `, and ${maybe.length} more may: that depends on the game`;
    return s;
  }

  /**
   * The 🔗 Shared tree dialog's words for the open tree (C3). entry: its list entry (or null); opts: { list, countryView (bool),
   * readOnly (why its file cannot be saved here, or ""), modName }. → { scope, name, title, heading, intro, linkHeading,
   * noneLinked, noneAvailable, target (what Link adds to, in words) }. scope: "countryView" | "generic" | "several" | "country" | "file".
   */
  function sharedTreeDialogWords(entry, opts = {}) {
    const list = opts.list || null;
    const view = sharedViewOf(entry);
    const linkHeading = "Link a shared tree";
    const noneAvailable = `No other shared tree loads with ${opts.modName || "your mod"}.`;
    if (opts.countryView && entry && entry.tag) {
      const name = entry.name || entry.tag;
      const group = entry.kind === "group";
      const gen = genericEntryOf(list, entry);
      const n = (entry.sameTreeAs || []).length;
      const has = group ? `${entry.treeId}, the tree it has with ${n} other ${plural(n, "country", "countries")}` : `the generic tree (${entry.treeId})`;
      const others = group ? "the other countries with that tree keep it as it is"
        : `the generic tree${gen && gen.usedBy ? ` and the ${gen.usedBy} ${plural(gen.usedBy, "country", "countries")} that use it` : ""} stay as they are`;
      return {
        scope: "countryView", name, title: `🔗 Shared trees of ${who(entry.name, entry.tag)}`, heading: `Linked to ${name}'s tree`,
        intro: `${name} uses ${has}. Linking or unlinking a shared tree here first gives ${name} its own tree, and changes only that one: ${others}.`,
        linkHeading, noneLinked: `No shared tree is linked to ${name}'s tree.`, noneAvailable, target: `${name}'s own tree`,
      };
    }
    if (view.scope === "generic") {
      const usedBy = view.usedBy || 0;
      return {
        scope: "generic", name: "", title: "🔗 Shared trees of the generic tree",
        heading: `Linked to the generic tree: offered to the ${usedBy} ${plural(usedBy, "country", "countries")} that use${usedBy === 1 ? "s" : ""} it; each shared tree's own conditions decide which of them see it`,
        intro: `Linking or unlinking here changes the generic tree, so every country that uses it. A country given its own tree before keeps the shared trees its own tree links.`,
        linkHeading, noneLinked: "No shared tree is linked to the generic tree.", noneAvailable, target: "the generic tree",
      };
    }
    if (view.scope === "several") {
      const usedBy = view.usedBy || 0;
      return {
        scope: "several", name: "", title: `🔗 Shared trees of ${entry.treeId}`,
        heading: `Linked to this tree: offered to the ${usedBy} ${plural(usedBy, "country", "countries")} that start with it; each shared tree's own conditions decide which of them see it`,
        intro: `Linking or unlinking here changes ${entry.treeId}, so every country that starts with it.`,
        linkHeading, noneLinked: "No shared tree is linked to this tree.", noneAvailable, target: "this tree",
      };
    }
    if (view.scope === "country") {
      const name = view.name || entry.tag;
      return {
        scope: "country", name, title: `🔗 Shared trees of ${who(entry.name, entry.tag)}`, heading: `Linked to ${name}'s tree`,
        intro: `Linking or unlinking here changes ${name}'s own tree (${entry.fileName || baseName(entry.file)}).`,
        linkHeading, noneLinked: `No shared tree is linked to ${name}'s tree.`, noneAvailable, target: `${name}'s tree`,
      };
    }
    const id = entry && entry.treeId ? entry.treeId : "";
    return {
      scope: "file", name: "", title: id ? `🔗 Shared trees of ${id}` : "🔗 Shared trees", heading: "Linked to this tree",
      intro: id ? `No country starts with ${id}: a shared tree linked here reaches a country once one starts with it.` : "",
      linkHeading, noneLinked: "No shared tree is linked to this tree.", noneAvailable, target: "this tree",
    };
  }

  /** An option of the dialog's "Link a shared tree" list: the shared tree, and for one country whether it reaches it. */
  function availableRootWords(root, words, nameOf) {
    const label = rootLabel(root, nameOf);
    if ((words.scope === "countryView" || words.scope === "country") && root && root.verdict) return `${label} — ${verdictWords(root.verdict, "", words.name)}`;
    return label;
  }

  /** The question Link asks when the server has warnings for it (POST /api/focus/shared-connection dryRun): { title, message, yes }. */
  function sharedLinkAskWords(words, label, warnings) {
    const ws = (warnings || []).map((w) => String(w || "").trim()).filter(Boolean);
    return {
      title: "Link this shared tree?",
      message: `Before ${label} is linked to ${words.target}:\n\n${ws.map((w) => `• ${w}`).join("\n")}\n\nLink it anyway?`,
      yes: "Link it",
    };
  }

  /** What the status line says once a link is made or taken away. usedBy: the countries the generic tree (or the tree) is used by. */
  function sharedLinkDoneWords(words, label, enabled, usedBy) {
    const n = usedBy || 0;
    if (words.scope === "generic") {
      return enabled
        ? `Linked ${label} to the generic tree: the ${n} ${plural(n, "country", "countries")} that use it get it where its own conditions let them. A country given its own tree before is not changed.`
        : `Unlinked ${label} from the generic tree: none of the ${n} ${plural(n, "country", "countries")} that use it get it now. A country given its own tree before is not changed.`;
    }
    if (words.scope === "several") {
      return enabled ? `Linked ${label} to this tree: the ${n} ${plural(n, "country", "countries")} that start with it get it where its own conditions let them.`
        : `Unlinked ${label} from this tree: none of the ${n} ${plural(n, "country", "countries")} that start with it get it now.`;
    }
    return enabled ? `Linked ${label} to ${words.target}.` : `Unlinked ${label} from ${words.target}.`;
  }

  // ── ⏪ BACK TO GENERIC (C4) ────────────────────────────────────────────────────────────────────────────────────────────────
  // + New Tree, while a country's own tree in the working mod is open, asks first: the generic tree again, or a new tree. Nothing is
  // written until Save; then only the tree's country block changes (it names nobody), and the tree stays in the mod, unused.

  /** The file names a list of references gives, with the ids each names: "events/BHU.txt (BHU_army_effort and BHU_navy_effort)". */
  function referenceWords(refs) {
    return (refs || []).map((r) => `${r.relPath}${r.ids && r.ids.length ? ` (${listWords(r.ids, 3)})` : ""}`);
  }

  /**
   * The chooser + New Tree shows for a country's own tree (C4). entry: the open tree's entry (its country); preview: GET
   * /api/focus/country-own-tree/unassign-preview's answer, null while it is read; refused: its error, "" when there is none.
   * → { title, generic: { label, text, disabled, why }, refsHeading, refs, more, newTree: { label, text } }
   */
  function backToGenericChooserWords(entry, preview, refused) {
    const name = (entry && (entry.name || entry.tag)) || "";
    const fileName = (preview && baseName(preview.relPath)) || (entry && entry.fileName) || "";
    const after = preview && preview.after;
    // #going-back-replaces-a-hand-written-rule — only a tree Nova made (the list's novaCopy) can be given back as it was
    const keeps = (what) => entry && entry.novaCopy
      ? `${what} stays in your mod, unused, and you can give it back later.`
      : `${what} stays in your mod, unused, but ${replacedRuleWords(preview && preview.ruleDlc)}: Nova backs the file up first, into its own backups folder.`;
    let label = "🌐 Generic tree";
    let text = `${name} starts with the generic tree again. ${keeps("Its own tree")}`;
    let disabled = !!refused || !preview;
    let why = refused ? String(refused) : (!preview ? `Reading what ${name} starts with without its own tree…` : "");
    if (after && after.kind === "group") {
      const n = (after.sameTreeAs || []).length;
      label = `🌐 ${after.treeId}`;
      text = `${name} starts with ${after.treeId} again, the same tree as ${n} other ${plural(n, "country", "countries")}. ${keeps("Its own tree")}`;
    } else if (after && after.kind === "own") {
      label = `${after.treeId}`;
      text = `${name} starts with its other tree, ${after.treeId} (${after.fileName}). ${keeps("The tree open now")}`;
    } else if (after && after.kind === "none") {
      disabled = true;
      why = `Without ${fileName || "its own tree"}, ${name} would start with no focus tree at all: no other tree's rule picks it, and there is no generic tree to fall back to.`;
    }
    const refs = preview ? referenceWords(preview.references) : [];
    return {
      title: `New tree for ${who(entry && entry.name, entry && entry.tag)}`,
      generic: { label, text, disabled, why },
      refsHeading: refs.length ? `${refs.length === 1 ? "A file" : `${refs.length}${preview && preview.moreReferences ? "+" : ""} files`} of your mod name${refs.length === 1 ? "s" : ""} ${name}'s own tree or its focuses, and stay${refs.length === 1 ? "s" : ""} as ${refs.length === 1 ? "it is" : "they are"}: with the generic tree, ${name} no longer has those focuses.` : "",
      refs,
      newTree: { label: "New tree", text: "Nova adds a new tree to your mod, copied from the generic tree, for you to give to a country." },
    };
  }

  // ⛔ #going-back-replaces-a-hand-written-rule — WHAT SAVE DOES TO THE RULE OF A TREE NOVA DID NOT MAKE. Going back writes the tree's
  // country rule as `country = { factor = 0 }`, whatever it said. For a hand-written tree that rule is often the most careful part of
  // it (50 of the base game's 59 one-country rules check a has_dlc, measured 2026-12-02), and ✂ Give never brings it back: it
  // reuses only Nova's own copies (the list's novaCopy), and makes a new copy of the generic tree for any other. These words promised
  // "you can give it back later" and "✂ Give … offers it back" of every tree. For a tree Nova did not make they now say what becomes
  // of its rule, naming a has_dlc it checks (the preview's ruleDlc), and that the file is backed up first; Nova's own copies keep
  // their words. What is written is unchanged.
  /** "its country rule, which checks has_dlc = "La Resistance", becomes country = { factor = 0 }" (dlc: the names, or none). */
  function replacedRuleWords(dlc) {
    const checks = (Array.isArray(dlc) ? dlc : []).filter(Boolean).map((d) => `has_dlc = "${d}"`);
    return `its country rule${checks.length ? `, which checks ${listWords(checks, 3)},` : ""} becomes country = { factor = 0 }`;
  }

  /**
   * The banner while going back to the generic tree waits for Save (C4): { lead, detail, seen, save, keep, after, saveTitle, … }.
   * p: the page's pendingUnassign, whose novaCopy (the list entry's) says whether Nova made the tree, and ruleDlc (the preview's) the
   * DLC its rule checks.
   */
  function pendingUnassignWords(p, list, counts) {
    const name = p.name || p.tag;
    const a = p.afterEntry || {};
    const generic = !a.kind || a.kind === "generic";
    const gen = genericEntryOf(list, a);
    const links = gen ? (gen.links || []).length : null;
    const file = baseName(p.relPath);
    const madeByNova = !!p.novaCopy;   // #going-back-replaces-a-hand-written-rule
    // ⛔ #going-back-names-the-tree-it-goes-back-to — the tree Save gives the country, in the lead's words: the generic tree, or by id
    // its group's tree or another tree that names it. The Save button said "the generic tree" under a lead naming another.
    const back = generic ? "the generic tree" : a.treeId;
    return {
      lead: `${who(p.name, p.tag)} goes back to ${back} when you Save.`,
      back,
      detail: a.treeId ? `You are seeing ${a.treeId} (${a.fileName || baseName(a.file)}) as ${name} will:` : "",
      seen: a.treeId ? reachWords(name, counts, generic ? links : null, generic ? "the generic tree" : "its tree") : "",
      save: "Save",
      keep: "Keep its own tree",
      saveTitle: madeByNova
        ? `Save gives ${name} ${back} back. Its own tree stays in your mod, unused.`
        : `Save gives ${name} ${back} back. Its own tree stays in your mod, unused, but ${replacedRuleWords(p.ruleDlc)}: Nova backs the file up first.`,
      after: madeByNova
        ? `Its own tree, ${file}, stays in your mod, unused. Nothing is written until you Save.`
        : `Its own tree, ${file}, stays in your mod, unused, but ${replacedRuleWords(p.ruleDlc)}: Nova backs the file up first, into its own backups folder. Nothing is written until you Save.`,
      done: madeByNova
        ? `${name} starts with ${back} again. Its own tree, ${file}, stays in your mod, unused: you find it under “Trees no country starts with”, and ✂ Give ${giveName(p, list)} its own tree offers it back.`
        : `${name} starts with ${back} again. Its own tree, ${file}, stays in your mod, unused: you find it under “Trees no country starts with”. Its country rule is now country = { factor = 0 }, and the file as it was is in Nova's backups folder, until newer backups push it out.`,
      kept: `${name} keeps its own tree (${baseName(p.relPath)}). Nothing was written.`,
      cancelledByEdit: `${name} keeps its own tree (${baseName(p.relPath)}): an edit cancels going back to ${back}, and nothing was written. Make your change in its own tree.`,
      // ⛔ #a-cancelled-wait-names-what-cancelled-it — a Link or Unlink in 🔗 Shared tree is an edit too, and the words name it: the
      // status said "an edit cancels going back to the generic tree" after a click on Link, which no modder reads as "your Link".
      cancelledByLink: (label, link) => {
        const shared = String(label || "").trim() || "a shared tree";
        return link
          ? `Linking ${shared} cancelled going back to ${back}: ${name} keeps its own tree (${baseName(p.relPath)}), and nothing was written, the link included. Link it again to add it to ${name}'s own tree.`
          : `Unlinking ${shared} cancelled going back to ${back}: ${name} keeps its own tree (${baseName(p.relPath)}), and nothing was written, the unlink included. Unlink it again to take it out of ${name}'s own tree.`;
      },
    };
  }

  // ── 🔒 A TREE FROM A LAYER BELOW, AND A COUNTRY WITH NO TREE (C5, C6) ─────────────────────────────────────────────────────────

  /**
   * The banner on a tree this page cannot save (C5): why, and — when the file is in a layer below the working mod and that mod can
   * take a copy (opts.canCopy) — the button that copies it into the working mod at the same place. → { lead, button, after, done }
   */
  function readOnlyBannerWords(entry, reason, opts = {}) {
    const e = entry || {};
    const fileName = e.fileName || baseName(e.file);
    const base = e.layer === "base";
    const srcs = base ? "the base game's" : `${e.sourceName || "that mod"}'s`;
    const updates = base ? "game updates to that file" : `updates to ${srcs} ${fileName}`;
    const mod = opts.modName || "your mod";
    return {
      lead: readOnlyWords(reason),
      button: opts.canCopy ? "Use your own copy in your mod" : "",
      after: opts.canCopy ? `Nova copies ${fileName} into ${mod}, at the same place (${e.relPath}). The game then loads your copy instead of ${srcs}, and later ${updates} do not reach it.` : "",
      done: `${fileName} is in ${mod} now (${e.relPath}): edit it here. The game loads your copy instead of ${srcs}, and later ${updates} do not reach it.`,
    };
  }

  /** The offer for a country no tree reaches (C6): { title, message, yes }. fileName: the empty tree's file. */
  function noTreeWords(entry, modName, fileName) {
    const name = (entry && (entry.name || entry.tag)) || "";
    return {
      title: `${who(entry && entry.name, entry && entry.tag)} has no focus tree`,
      message: `In the game ${name} starts with no focus tree: no tree's rule picks it, and there is no generic tree to fall back to.\n\nNova can add an empty tree for ${name} to ${modName || "your mod"} (${fileName}) and give it to ${name}.`,
      yes: "+ New Tree",
    };
  }

  /** The read-only card of a shared focus (C6): which shared tree it belongs to, and where that is. rootName: the root's own name. */
  function sharedFocusInfoWords(f, rootName) {
    const root = String((f && f.rootId) || "");
    const file = baseName(f && f.sharedFile) || "its file";
    const tree = root ? (rootName && rootName !== root ? `“${rootName}” (${root})` : root) : "";
    return `${tree ? `From the shared tree ${tree}, in ${file}.` : `From ${file}.`} Nova shows shared trees here as the game adds them to this tree, read-only: it does not edit them. To change which shared trees this tree links, use 🔗 Shared tree.`;
  }

  return { who, listWords, whereWords, isCountryView, rowsOf, labelOf, rankRow, resolveTyped, entryForFile, genericEntryOf, sharedViewOf,
    readOnlyWords, judgedCounts, sharedToolbarWords, reachWords, countryViewBanner, giveOwnTreeWords,
    rootLabel, verdictWords, reachOfWords, sharedTreeDialogWords, availableRootWords, sharedLinkAskWords, sharedLinkDoneWords,
    referenceWords, backToGenericChooserWords, pendingUnassignWords, readOnlyBannerWords, noTreeWords, sharedFocusInfoWords };
});
