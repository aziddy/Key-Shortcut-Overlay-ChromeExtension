const DEFAULT_SETTINGS = { autoShow: false, position: "bottom-right" };

const state = {
  shortcuts: {},
  settings: { ...DEFAULT_SETTINGS },
  selected: null
};

const el = {
  hotkeyHint: document.getElementById("hotkey-hint"),
  domainList: document.getElementById("domain-list"),
  addDomain: document.getElementById("add-domain"),
  emptyAdd: document.getElementById("empty-add"),
  globalAutoshow: document.getElementById("global-autoshow"),
  globalPosition: document.getElementById("global-position"),
  changeHotkey: document.getElementById("change-hotkey"),
  exportBtn: document.getElementById("export-btn"),
  importBtn: document.getElementById("import-btn"),
  importFile: document.getElementById("import-file"),

  emptyState: document.getElementById("empty-state"),
  editor: document.getElementById("editor"),
  fieldPattern: document.getElementById("field-pattern"),
  fieldMatchtype: document.getElementById("field-matchtype"),
  fieldLabel: document.getElementById("field-label"),
  fieldAutoshow: document.getElementById("field-autoshow"),
  matchHint: document.getElementById("match-hint"),
  shortcutRows: document.getElementById("shortcut-rows"),
  addShortcut: document.getElementById("add-shortcut"),
  deleteDomain: document.getElementById("delete-domain"),
  saveStatus: document.getElementById("save-status")
};

/* ---------- persistence ---------- */

let saveTimer = null;
let internalWrite = false;

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(persist, 250);
}

async function persist() {
  saveTimer = null;
  internalWrite = true;
  try {
    await chrome.storage.sync.set({
      shortcuts: state.shortcuts,
      settings: state.settings
    });
    flashSaved();
  } catch (e) {
    console.error("Save failed:", e);
    flashStatus("Save failed", true);
  } finally {
    setTimeout(() => { internalWrite = false; }, 50);
  }
}

function flashSaved() {
  el.saveStatus.textContent = "Saved";
  el.saveStatus.classList.add("show", "saved");
  setTimeout(() => el.saveStatus.classList.remove("show"), 900);
}
function flashStatus(msg, isError) {
  el.saveStatus.textContent = msg;
  el.saveStatus.classList.toggle("saved", !isError);
  el.saveStatus.classList.add("show");
  setTimeout(() => el.saveStatus.classList.remove("show"), 1200);
}

/* ---------- rendering ---------- */

function renderSidebar() {
  el.domainList.innerHTML = "";
  const entries = Object.entries(state.shortcuts);
  if (!entries.length) {
    const empty = document.createElement("div");
    empty.className = "domain-empty";
    empty.textContent = "No domains yet";
    el.domainList.appendChild(empty);
    return;
  }
  entries.sort(([a], [b]) => a.localeCompare(b));
  for (const [pattern, entry] of entries) {
    const row = document.createElement("div");
    row.className = "domain-row";
    if (pattern === state.selected) row.classList.add("active");
    row.setAttribute("role", "option");
    row.setAttribute("tabindex", "0");

    const lbl = document.createElement("div");
    lbl.className = "d-label";
    lbl.textContent = entry.label || pattern;

    const sub = document.createElement("div");
    sub.className = "d-sub";
    const n = Array.isArray(entry.shortcuts) ? entry.shortcuts.length : 0;
    sub.textContent = `${pattern} · ${n} shortcut${n === 1 ? "" : "s"}`;

    row.appendChild(lbl);
    row.appendChild(sub);
    row.addEventListener("click", () => selectDomain(pattern));
    row.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        selectDomain(pattern);
      }
    });
    el.domainList.appendChild(row);
  }
}

function renderGlobalSettings() {
  el.globalAutoshow.checked = !!state.settings.autoShow;
  el.globalPosition.value = state.settings.position || "bottom-right";
}

function updateMatchHint() {
  const type = el.fieldMatchtype.value;
  const pattern = el.fieldPattern.value.trim();
  el.matchHint.classList.remove("error");
  if (type === "exact") {
    el.matchHint.textContent = `Matches only hosts equal to "${pattern || "—"}"`;
  } else if (type === "suffix") {
    el.matchHint.textContent = `Matches "${pattern || "—"}" and any subdomain of it`;
  } else if (type === "regex") {
    try {
      new RegExp(pattern);
      el.matchHint.textContent = pattern ? `Valid regex — tested against hostname` : `Enter a regex pattern`;
    } catch (e) {
      el.matchHint.textContent = `Invalid regex: ${e.message}`;
      el.matchHint.classList.add("error");
    }
  }
}

function renderEditor() {
  if (!state.selected || !state.shortcuts[state.selected]) {
    el.editor.hidden = true;
    el.emptyState.hidden = false;
    return;
  }
  el.emptyState.hidden = true;
  el.editor.hidden = false;

  const entry = state.shortcuts[state.selected];
  el.fieldPattern.value = state.selected;
  el.fieldMatchtype.value = entry.matchType || "suffix";
  el.fieldLabel.value = entry.label || "";
  el.fieldAutoshow.checked = !!entry.autoShow;
  updateMatchHint();
  renderShortcutRows();
}

function renderShortcutRows() {
  const entry = state.shortcuts[state.selected];
  el.shortcutRows.innerHTML = "";
  const list = Array.isArray(entry.shortcuts) ? entry.shortcuts : [];
  if (!list.length) {
    const empty = document.createElement("div");
    empty.className = "shortcut-empty";
    empty.textContent = 'No shortcuts yet — click "Add shortcut" to create one.';
    el.shortcutRows.appendChild(empty);
    return;
  }
  list.forEach((item, idx) => {
    const row = document.createElement("div");
    row.className = "shortcut-row";

    const keys = document.createElement("input");
    keys.type = "text";
    keys.placeholder = "e.g. Ctrl+K or g p";
    keys.value = item.keys || "";
    keys.dataset.kind = "keys";
    keys.addEventListener("input", () => {
      entry.shortcuts[idx].keys = keys.value;
      scheduleSave();
    });

    const desc = document.createElement("input");
    desc.type = "text";
    desc.placeholder = "Description";
    desc.value = item.desc || "";
    desc.dataset.kind = "desc";
    desc.addEventListener("input", () => {
      entry.shortcuts[idx].desc = desc.value;
      scheduleSave();
      const sidebarRow = el.domainList.querySelector(".domain-row.active .d-sub");
      if (sidebarRow) {
        const n = entry.shortcuts.length;
        sidebarRow.textContent = `${state.selected} · ${n} shortcut${n === 1 ? "" : "s"}`;
      }
    });

    const del = document.createElement("button");
    del.type = "button";
    del.className = "delete";
    del.setAttribute("aria-label", "Delete shortcut");
    del.textContent = "×";
    del.addEventListener("click", () => {
      entry.shortcuts.splice(idx, 1);
      renderShortcutRows();
      renderSidebar();
      scheduleSave();
    });

    row.appendChild(keys);
    row.appendChild(desc);
    row.appendChild(del);
    el.shortcutRows.appendChild(row);
  });
}

/* ---------- actions ---------- */

function selectDomain(pattern) {
  state.selected = pattern;
  renderSidebar();
  renderEditor();
}

function uniquePattern(base) {
  if (!state.shortcuts[base]) return base;
  let i = 2;
  while (state.shortcuts[`${base}-${i}`]) i++;
  return `${base}-${i}`;
}

function addDomain() {
  const pattern = uniquePattern("example.com");
  state.shortcuts[pattern] = {
    label: "",
    matchType: "suffix",
    shortcuts: []
  };
  state.selected = pattern;
  renderSidebar();
  renderEditor();
  el.fieldPattern.focus();
  el.fieldPattern.select();
  scheduleSave();
}

function addShortcut() {
  if (!state.selected) return;
  const entry = state.shortcuts[state.selected];
  if (!Array.isArray(entry.shortcuts)) entry.shortcuts = [];
  entry.shortcuts.push({ keys: "", desc: "" });
  renderShortcutRows();
  renderSidebar();
  scheduleSave();
  const rows = el.shortcutRows.querySelectorAll(".shortcut-row input[data-kind=keys]");
  rows[rows.length - 1]?.focus();
}

function deleteDomain() {
  if (!state.selected) return;
  const ok = confirm(`Delete "${state.selected}" and all its shortcuts? This cannot be undone.`);
  if (!ok) return;
  delete state.shortcuts[state.selected];
  state.selected = null;
  renderSidebar();
  renderEditor();
  scheduleSave();
}

function renamePattern(newPattern) {
  const oldPattern = state.selected;
  if (!oldPattern || newPattern === oldPattern) return;
  if (!newPattern) {
    flashStatus("Pattern cannot be empty", true);
    el.fieldPattern.value = oldPattern;
    return;
  }
  if (state.shortcuts[newPattern]) {
    alert(`A domain with pattern "${newPattern}" already exists.`);
    el.fieldPattern.value = oldPattern;
    return;
  }
  const entry = state.shortcuts[oldPattern];
  const reordered = {};
  for (const [k, v] of Object.entries(state.shortcuts)) {
    reordered[k === oldPattern ? newPattern : k] = v;
  }
  state.shortcuts = reordered;
  if (!state.shortcuts[newPattern]) state.shortcuts[newPattern] = entry;
  state.selected = newPattern;
  renderSidebar();
  scheduleSave();
}

/* ---------- import / export ---------- */

function exportConfig() {
  const payload = {
    shortcuts: state.shortcuts,
    settings: state.settings,
    exportedAt: new Date().toISOString()
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  a.download = `shortcut-overlay-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
  a.href = url;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 200);
}

function importConfig(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      if (!parsed || typeof parsed !== "object" || typeof parsed.shortcuts !== "object") {
        throw new Error("Not a valid Shortcut Overlay export");
      }
      const ok = confirm("Replace your current configuration with the imported file? This cannot be undone.");
      if (!ok) return;
      state.shortcuts = parsed.shortcuts || {};
      state.settings = { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) };
      state.selected = Object.keys(state.shortcuts)[0] || null;
      renderSidebar();
      renderGlobalSettings();
      renderEditor();
      scheduleSave();
    } catch (e) {
      alert(`Import failed: ${e.message}`);
    }
  };
  reader.readAsText(file);
}

/* ---------- hotkey hint ---------- */

async function loadHotkeyHint() {
  try {
    const commands = await chrome.commands.getAll();
    const cmd = commands.find((c) => c.name === "toggle-overlay");
    el.hotkeyHint.textContent = cmd?.shortcut
      ? `Toggle: ${cmd.shortcut}`
      : "Toggle: (not set — click below)";
  } catch {
    el.hotkeyHint.textContent = "Toggle: —";
  }
}

/* ---------- init ---------- */

async function init() {
  const data = await chrome.storage.sync.get(["shortcuts", "settings"]);
  state.shortcuts = data.shortcuts || {};
  state.settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
  const keys = Object.keys(state.shortcuts);
  state.selected = keys[0] || null;

  renderSidebar();
  renderGlobalSettings();
  renderEditor();
  loadHotkeyHint();

  // sidebar actions
  el.addDomain.addEventListener("click", addDomain);
  el.emptyAdd.addEventListener("click", addDomain);

  el.globalAutoshow.addEventListener("change", () => {
    state.settings.autoShow = el.globalAutoshow.checked;
    scheduleSave();
  });
  el.globalPosition.addEventListener("change", () => {
    state.settings.position = el.globalPosition.value;
    scheduleSave();
  });
  el.changeHotkey.addEventListener("click", (e) => {
    e.preventDefault();
    chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
  });

  el.exportBtn.addEventListener("click", exportConfig);
  el.importBtn.addEventListener("click", () => el.importFile.click());
  el.importFile.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (file) importConfig(file);
    e.target.value = "";
  });

  // editor fields
  el.fieldPattern.addEventListener("change", () => {
    const val = el.fieldPattern.value.trim();
    renamePattern(val);
    updateMatchHint();
  });
  el.fieldPattern.addEventListener("input", updateMatchHint);

  el.fieldMatchtype.addEventListener("change", () => {
    if (!state.selected) return;
    state.shortcuts[state.selected].matchType = el.fieldMatchtype.value;
    updateMatchHint();
    scheduleSave();
  });

  el.fieldLabel.addEventListener("input", () => {
    if (!state.selected) return;
    state.shortcuts[state.selected].label = el.fieldLabel.value;
    const sidebarRow = el.domainList.querySelector(".domain-row.active .d-label");
    if (sidebarRow) sidebarRow.textContent = el.fieldLabel.value || state.selected;
    scheduleSave();
  });

  el.fieldAutoshow.addEventListener("change", () => {
    if (!state.selected) return;
    state.shortcuts[state.selected].autoShow = el.fieldAutoshow.checked;
    scheduleSave();
  });

  el.addShortcut.addEventListener("click", addShortcut);
  el.deleteDomain.addEventListener("click", deleteDomain);

  // live update across tabs
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync" || internalWrite) return;
    let rerender = false;
    if (changes.shortcuts) {
      state.shortcuts = changes.shortcuts.newValue || {};
      if (state.selected && !state.shortcuts[state.selected]) state.selected = null;
      rerender = true;
    }
    if (changes.settings) {
      state.settings = { ...DEFAULT_SETTINGS, ...(changes.settings.newValue || {}) };
      renderGlobalSettings();
    }
    if (rerender) {
      renderSidebar();
      renderEditor();
    }
  });
}

init();
