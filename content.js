(() => {
  const HOST_ID = "__shortcut_overlay_host__";
  const DEFAULT_SETTINGS = { autoShow: false, position: "bottom-right" };

  let state = {
    shortcuts: {},
    settings: { ...DEFAULT_SETTINGS },
    visible: false,
    hostEl: null,
    shadow: null
  };

  function matchEntry(hostname, shortcuts) {
    const matches = [];
    for (const [pattern, entry] of Object.entries(shortcuts || {})) {
      const type = entry.matchType || "suffix";
      let hit = false;
      if (type === "exact") {
        hit = hostname === pattern;
      } else if (type === "regex") {
        try {
          hit = new RegExp(pattern).test(hostname);
        } catch {
          hit = false;
        }
      } else {
        hit = hostname === pattern || hostname.endsWith("." + pattern);
      }
      if (hit) matches.push({ pattern, entry });
    }
    matches.sort((a, b) => b.pattern.length - a.pattern.length);
    return matches[0] || null;
  }

  function resolveAutoShow(match, settings) {
    if (!match) return false;
    if (typeof match.entry.autoShow === "boolean") return match.entry.autoShow;
    return !!settings.autoShow;
  }

  function renderKeys(keyString) {
    const sequence = keyString.trim().split(/\s+/).filter(Boolean);
    const frag = document.createDocumentFragment();
    sequence.forEach((chord, seqIdx) => {
      if (seqIdx > 0) {
        const then = document.createElement("span");
        then.className = "sep then";
        then.textContent = "then";
        frag.appendChild(then);
      }
      const chordKeys = chord.split("+").filter(Boolean);
      chordKeys.forEach((key, i) => {
        if (i > 0) {
          const plus = document.createElement("span");
          plus.className = "sep plus";
          plus.textContent = "+";
          frag.appendChild(plus);
        }
        const kbd = document.createElement("kbd");
        kbd.textContent = key;
        frag.appendChild(kbd);
      });
    });
    return frag;
  }

  const STYLE = `
    :host { all: initial; }
    .panel {
      position: fixed;
      max-width: 360px;
      min-width: 240px;
      pointer-events: auto;
      background: rgba(18, 18, 22, 0.78);
      -webkit-backdrop-filter: blur(14px) saturate(160%);
      backdrop-filter: blur(14px) saturate(160%);
      color: #f5f5f7;
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 12px;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.45);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 13px;
      line-height: 1.4;
      padding: 12px 14px;
      animation: so-in 140ms ease-out;
      box-sizing: border-box;
    }
    @keyframes so-in {
      from { opacity: 0; transform: translateY(6px); }
      to { opacity: 1; transform: translateY(0); }
    }
    .panel[data-pos="bottom-right"] { right: 20px; bottom: 20px; }
    .panel[data-pos="bottom-left"]  { left: 20px;  bottom: 20px; }
    .panel[data-pos="top-right"]    { right: 20px; top: 20px; }
    .panel[data-pos="top-left"]     { left: 20px;  top: 20px; }

    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 10px;
    }
    .title {
      font-weight: 600;
      font-size: 12px;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: rgba(255, 255, 255, 0.7);
    }
    .close {
      all: unset;
      cursor: pointer;
      width: 20px;
      height: 20px;
      border-radius: 4px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: rgba(255, 255, 255, 0.6);
      font-size: 16px;
      line-height: 1;
    }
    .close:hover { background: rgba(255, 255, 255, 0.08); color: #fff; }

    .rows { display: flex; flex-direction: column; gap: 6px; }
    .row {
      display: grid;
      grid-template-columns: 1fr auto;
      align-items: center;
      gap: 12px;
      padding: 4px 0;
    }
    .desc { color: rgba(255, 255, 255, 0.9); word-break: break-word; }
    .keys { display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap; justify-content: flex-end; }

    kbd {
      display: inline-block;
      padding: 2px 6px;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-bottom-color: rgba(255, 255, 255, 0.18);
      border-radius: 5px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11px;
      color: #fff;
      line-height: 1.2;
      min-width: 18px;
      text-align: center;
    }
    .sep {
      font-size: 10px;
      color: rgba(255, 255, 255, 0.45);
      padding: 0 2px;
    }
    .sep.then { font-style: italic; }

    .empty {
      color: rgba(255, 255, 255, 0.55);
      font-style: italic;
      padding: 4px 0;
    }
  `;

  function ensureHost() {
    if (state.hostEl && document.documentElement.contains(state.hostEl)) return;
    const host = document.createElement("div");
    host.id = HOST_ID;
    host.style.cssText = [
      "all: initial",
      "position: fixed",
      "top: 0",
      "left: 0",
      "width: 0",
      "height: 0",
      "pointer-events: none",
      "z-index: 2147483647"
    ].join(";");
    const shadow = host.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = STYLE;
    shadow.appendChild(style);
    document.documentElement.appendChild(host);
    state.hostEl = host;
    state.shadow = shadow;
  }

  function removePanel() {
    if (!state.shadow) return;
    const existing = state.shadow.querySelector(".panel");
    if (existing) existing.remove();
  }

  function renderOverlay() {
    const hostname = location.hostname;
    const match = matchEntry(hostname, state.shortcuts);
    if (!match) {
      removePanel();
      return;
    }
    ensureHost();
    removePanel();

    const panel = document.createElement("div");
    panel.className = "panel";
    const pos = state.settings.position || "bottom-right";
    panel.setAttribute("data-pos", pos);

    const header = document.createElement("div");
    header.className = "header";
    const title = document.createElement("div");
    title.className = "title";
    title.textContent = match.entry.label || match.pattern;
    const close = document.createElement("button");
    close.className = "close";
    close.type = "button";
    close.setAttribute("aria-label", "Hide overlay");
    close.textContent = "×";
    close.addEventListener("click", () => setVisible(false));
    header.appendChild(title);
    header.appendChild(close);
    panel.appendChild(header);

    const rows = document.createElement("div");
    rows.className = "rows";
    const list = Array.isArray(match.entry.shortcuts) ? match.entry.shortcuts : [];
    if (!list.length) {
      const empty = document.createElement("div");
      empty.className = "empty";
      empty.textContent = "No shortcuts configured for this site yet.";
      rows.appendChild(empty);
    } else {
      for (const item of list) {
        const row = document.createElement("div");
        row.className = "row";
        const desc = document.createElement("div");
        desc.className = "desc";
        desc.textContent = item.desc || "";
        const keys = document.createElement("div");
        keys.className = "keys";
        keys.appendChild(renderKeys(item.keys || ""));
        row.appendChild(desc);
        row.appendChild(keys);
        rows.appendChild(row);
      }
    }
    panel.appendChild(rows);

    state.shadow.appendChild(panel);
  }

  function setVisible(v) {
    state.visible = v;
    if (v) renderOverlay();
    else removePanel();
  }

  async function loadAndMaybeAutoShow() {
    const data = await chrome.storage.sync.get(["shortcuts", "settings"]);
    state.shortcuts = data.shortcuts || {};
    state.settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
    const match = matchEntry(location.hostname, state.shortcuts);
    if (match && resolveAutoShow(match, state.settings)) {
      setVisible(true);
    }
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.type === "toggle-overlay") {
      const match = matchEntry(location.hostname, state.shortcuts);
      if (!match) {
        sendResponse?.({ ok: true, matched: false });
        return;
      }
      setVisible(!state.visible);
      sendResponse?.({ ok: true, matched: true, visible: state.visible });
    }
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    if (changes.shortcuts) state.shortcuts = changes.shortcuts.newValue || {};
    if (changes.settings) state.settings = { ...DEFAULT_SETTINGS, ...(changes.settings.newValue || {}) };
    if (state.visible) renderOverlay();
  });

  loadAndMaybeAutoShow();
})();
