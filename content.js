/* Save to Playlist Search for YT: adds a filter box to the "Save to..." panel. */
(() => {
  "use strict";

  // Rows in the current UI (view-model components) and the older Polymer UI.
  const ROW_SEL = "toggleable-list-item-view-model, ytd-playlist-add-to-option-renderer";
  const TITLE_SEL = [
    ".yt-list-item-view-model__title",
    ".yt-list-item-view-model-wiz__title",
    "[class*='list-item-view-model'][class*='__title']",
    "yt-formatted-string#label",
    "#label",
  ].join(", ");
  const THUMB_SEL = "img, yt-collection-thumbnail-view-model, yt-thumbnail-view-model, yt-image";

  const states = new Map(); // list element -> state

  const SVG_NS = "http://www.w3.org/2000/svg";
  const SEARCH_PATH =
    "M10 2a8 8 0 0 1 6.32 12.9l5.39 5.4-1.41 1.41-5.4-5.39A8 8 0 1 1 10 2Zm0 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z";

  function searchIcon() {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "ytps-icon");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", SEARCH_PATH);
    svg.appendChild(path);
    return svg;
  }

  /**
   * YouTube closes the panel on clicks it doesn't recognise as its own. Stop pointer events that
   * start in the search box at the window, before any of YouTube's listeners see them. The browser's
   * own behaviour (placing the caret, selecting text) is unaffected.
   */
  function guardPointer(e) {
    if (!e.composedPath().some((n) => n.classList && n.classList.contains("ytps-wrap"))) return;
    e.stopImmediatePropagation();
    // Pressing the icon or padding must not take focus away from the input.
    if (e.type === "mousedown" && !e.target.classList.contains("ytps-input")) e.preventDefault();
  }
  ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "auxclick", "touchstart", "touchend"].forEach(
    (t) => window.addEventListener(t, guardPointer, true)
  );

  /** Find every "Save to..." playlist list currently in the page. */
  function findLists() {
    const found = [];
    // Older UI.
    document.querySelectorAll("ytd-add-to-playlist-renderer #playlists").forEach((el) => found.push(el));
    // Current UI: a list whose rows are toggleable items with playlist thumbnails.
    document.querySelectorAll("yt-list-view-model").forEach((list) => {
      const row = list.querySelector("toggleable-list-item-view-model");
      if (row && row.querySelector(THUMB_SEL)) found.push(list);
    });
    return found;
  }

  /** Insert above the list's scroll container so the box stays put while scrolling. */
  function findAnchor(list) {
    let el = list;
    for (let i = 0; i < 4 && el.parentElement; i++) {
      const oy = getComputedStyle(el).overflowY;
      if (oy === "auto" || oy === "scroll") return el;
      el = el.parentElement;
    }
    return list;
  }

  function rowTitle(row) {
    const t = row.querySelector(TITLE_SEL);
    const text = (t && t.textContent) || row.getAttribute("aria-label") || row.textContent || "";
    return text.trim().toLowerCase();
  }

  /** The element to hide for a row: its outermost wrapper that holds only that row. */
  function hideTarget(row, list) {
    let el = row;
    while (
      el.parentElement &&
      el.parentElement !== list &&
      el.parentElement.querySelectorAll(ROW_SEL).length === 1
    ) {
      el = el.parentElement;
    }
    return el;
  }

  function visibleRows(state) {
    return [...state.list.querySelectorAll(ROW_SEL)].filter(
      (r) => !hideTarget(r, state.list).classList.contains("ytps-hidden")
    );
  }

  /**
   * YouTube sizes the Save panel to its content but doesn't grow it back after
   * the content shrinks. So while a search is active, pin the list area to the
   * height it had unfiltered: the panel keeps its size and never gets stuck small.
   */
  function lockHeight(state, locked) {
    const anchor = state.anchor;
    if (!anchor) return;
    if (locked && state.savedMinHeight === undefined) {
      state.savedMinHeight = anchor.style.minHeight;
      anchor.style.minHeight = `${anchor.getBoundingClientRect().height}px`;
    } else if (!locked && state.savedMinHeight !== undefined) {
      anchor.style.minHeight = state.savedMinHeight;
      state.savedMinHeight = undefined;
    }
  }

  const px = (v) => parseFloat(v) || 0;

  /**
   * The element that gives the panel its rounded corners. On live YouTube the
   * grey background is drawn by yt-contextual-sheet-layout (no radius), and the
   * corners come from yt-sheet-view-model around it, which has the radius and
   * clips its contents (overflow: auto). Fallback: nearest rounded ancestor.
   */
  function findSurface(list) {
    const sheet = list.closest("yt-sheet-view-model");
    if (sheet) return sheet;
    for (let el = list.parentElement; el && el !== document.body; el = el.parentElement) {
      if (px(getComputedStyle(el).borderTopLeftRadius) > 0) return el;
    }
    return null;
  }

  /** The lowest button below the list: YouTube's "+ New playlist". */
  function findFooterButton(state, surface) {
    const marked = surface.querySelector(".ytps-footer-btn");
    if (marked) return marked;
    let best = null;
    let bestBottom = -Infinity;
    for (const el of surface.querySelectorAll("button")) {
      if (state.anchor.contains(el) || state.wrap.contains(el) || !el.offsetHeight) continue;
      const bottom = el.getBoundingClientRect().bottom;
      if (bottom > bestBottom) {
        best = el;
        bestBottom = bottom;
      }
    }
    return best;
  }

  /**
   * Mark the panel and its "+ New playlist" button so content.css can restyle
   * them: panel corners, button shape, and the footer's side inset. All sizes
   * live in content.css; nothing is measured here.
   */
  function shapePanel(state) {
    const surface = findSurface(state.list);
    if (!surface || !surface.offsetWidth) return false;
    if (!surface.classList.contains("ytps-panel")) surface.classList.add("ytps-panel");
    const button = findFooterButton(state, surface);
    if (!button) return false; // retry until the footer has rendered
    if (!button.classList.contains("ytps-footer-btn")) button.classList.add("ytps-footer-btn");
    return true;
  }

  /** Undo sizePanel's change to the list area. */
  function unsizePanel(state) {
    if (state.anchor && state.savedMaxHeight !== undefined) {
      state.anchor.style.maxHeight = state.savedMaxHeight;
      state.savedMaxHeight = undefined;
    }
  }

  /**
   * Let the panel grow to a 3:4 (width:height) shape so more playlists show
   * without scrolling. It only raises the list's height limit: with few
   * playlists the panel stays as short as its content. Capped to the window.
   */
  function sizePanel(state) {
    const anchor = state.anchor;
    unsizePanel(state);
    const oy = getComputedStyle(anchor).overflowY;
    if (oy !== "auto" && oy !== "scroll") return; // no scroll area to resize
    const panel = anchor.closest("tp-yt-iron-dropdown") || anchor.parentElement;
    if (!panel) return;

    // offset* sizes ignore the panel's opening animation (a transform).
    const target = Math.min(Math.round((panel.offsetWidth * 4) / 3), window.innerHeight - 32);
    const extra = target - panel.offsetHeight;
    if (extra <= 0) return;
    state.savedMaxHeight = anchor.style.maxHeight;
    anchor.style.maxHeight = `${anchor.offsetHeight + extra}px`;

    // Ask YouTube's dropdown to re-measure and reposition itself on screen.
    try {
      const page = panel.wrappedJSObject || panel;
      if (typeof page.refit === "function") page.refit();
    } catch (e) {
      /* not a dropdown with refit(); the size change still applies */
    }
  }

  function applyFilter(state) {
    const q = state.input.value.trim().toLowerCase();
    // Measure before hiding any rows, while the list is still full height.
    lockHeight(state, Boolean(q));
    let shown = 0;
    const rows = state.list.querySelectorAll(ROW_SEL);
    rows.forEach((row) => {
      const match = !q || rowTitle(row).includes(q);
      if (match) shown++;
      const target = hideTarget(row, state.list);
      if (target.classList.contains("ytps-hidden") === match) target.classList.toggle("ytps-hidden", !match);
    });
    const showEmpty = Boolean(q) && rows.length > 0 && shown === 0;
    if (state.empty.classList.contains("ytps-hidden") === showEmpty) {
      state.empty.classList.toggle("ytps-hidden", !showEmpty);
    }
  }

  function buildUI(state) {
    const wrap = document.createElement("div");
    wrap.className = "ytps-wrap";
    const field = document.createElement("label");
    field.className = "ytps-field";
    field.appendChild(searchIcon());
    const input = document.createElement("input");
    input.className = "ytps-input";
    input.type = "search";
    input.placeholder = "Search playlists";
    input.setAttribute("aria-label", "Search playlists");
    input.autocomplete = "off";
    input.spellcheck = false;
    field.appendChild(input);
    wrap.appendChild(field);

    const empty = document.createElement("div");
    empty.className = "ytps-empty ytps-hidden";
    empty.textContent = "No playlists match";
    wrap.appendChild(empty);

    input.addEventListener("input", () => applyFilter(state));

    // Keep keystrokes away from YouTube's keyboard shortcuts.
    const isolate = (e) => {
      if (e.key === "Escape") {
        if (input.value) {
          input.value = "";
          applyFilter(state);
          e.preventDefault();
          e.stopImmediatePropagation();
        }
        return; // empty box: let Escape close the panel as usual
      }
      if (e.type === "keydown" && e.key === "Enter") {
        e.preventDefault();
        const rows = visibleRows(state);
        if (input.value.trim() && rows.length === 1) {
          (rows[0].querySelector("button, [role='button'], a") || rows[0]).click();
        }
      }
      e.stopImmediatePropagation();
    };
    ["keydown", "keypress", "keyup"].forEach((t) => input.addEventListener(t, isolate));

    state.wrap = wrap;
    state.input = input;
    state.empty = empty;
  }

  function isShown(el) {
    return el.isConnected && el.getClientRects().length > 0;
  }

  function scan() {
    for (const [list, state] of states) {
      if (!list.isConnected) {
        state.wrap.remove();
        states.delete(list);
      }
    }

    for (const list of findLists()) {
      let state = states.get(list);
      if (!state) {
        state = { list, visible: false };
        buildUI(state);
        states.set(list, state);
      }
      const shown = isShown(list);
      if (!shown) {
        // Closed panels stay in the DOM; skip work until they show again.
        state.visible = false;
        continue;
      }

      const anchor = findAnchor(list);
      if (state.anchor !== anchor) {
        lockHeight(state, false);
        unsizePanel(state);
        state.anchor = anchor;
        state.visible = false; // size the new list area below
      }
      if (state.wrap.nextElementSibling !== anchor) {
        anchor.parentNode.insertBefore(state.wrap, anchor);
      }

      if (!state.visible) {
        // Panel (re)opened: start with an empty filter.
        state.input.value = "";
        state.input.focus({ preventScroll: true });
        state.visible = true;
        applyFilter(state); // clears any pinned height before measuring
        sizePanel(state);
        state.shaped = shapePanel(state);
        continue;
      }
      applyFilter(state);
      if (!state.shaped) state.shaped = shapePanel(state);
    }
  }

  let pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      scan();
    });
  }

  new MutationObserver(schedule).observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["style", "hidden", "aria-hidden", "opened"],
  });
  // Backup for reopenings that cause no observed mutation.
  document.addEventListener("click", () => setTimeout(schedule, 250), true);
  schedule();
})();
