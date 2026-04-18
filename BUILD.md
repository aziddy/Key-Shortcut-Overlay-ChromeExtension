# Shortcut Overlay — Build Plan

A Chrome extension (Manifest V3) that displays a translucent, per-domain keyboard shortcut cheat sheet overlay on any website. Users define their own shortcut lists per domain through a settings page

## Goals

- User configures shortcut lists for specific domains (e.g. `github.com`, `linear.app`)
- When the user visits a matching domain, a translucent overlay can be toggled to show the shortcuts for that site
- Toggle via keyboard hotkey (default **Ctrl+Shift+K** / **Cmd+Shift+K**), or optionally auto-show on page load
- Settings synced across Chrome profiles via `chrome.storage.sync`
- Overlay immune to host-page CSS interference

## Non-goals (v1)

- Do not auto-scrape a site's actual shortcuts, user defines them manually
- Do not intercept or trigger the shortcuts, this is display-only
- No cloud sync beyond what `chrome.storage.sync` provides
- No per-user accounts or sharing features

## Architecture

Four runtime pieces:

1. **Manifest V3 config** declares permissions, content script injection, options page, toolbar action, and keyboard command
2. **Service worker (`background.js`)** listens for the keyboard command and toolbar click, relays toggle messages to the active tab's content script, opens options on first install
3. **Content script (`content.js`)** runs on every page, reads storage, matches the current hostname against user's patterns, injects a Shadow DOM overlay when toggled or auto-shown, re-renders on storage changes
4. **Options page (`options.html` + `options.js` + `options.css`)** full-tab settings UI to CRUD domains and shortcuts, plus global settings, import/export

## Data model

Stored in `chrome.storage.sync` under two keys:

```json
{
  "shortcuts": {
    "github.com": {
      "label": "GitHub",
      "matchType": "suffix",
      "autoShow": false,
      "shortcuts": [
        { "keys": "g p", "desc": "Go to pull requests" },
        { "keys": "Ctrl+K", "desc": "Open command palette" }
      ]
    }
  },
  "settings": {
    "autoShow": false,
    "position": "bottom-right"
  }
}
```

Field notes:

- `matchType` is one of `"exact"`, `"suffix"`, `"regex"` (default `"suffix"`)
- `autoShow` at the entry level is optional, falls back to `settings.autoShow`
- `position` is one of `"bottom-right"`, `"bottom-left"`, `"top-right"`, `"top-left"`
- `keys` syntax: `+` joins a combo (`Ctrl+K`), whitespace separates a sequence (`g p` means g then p)
- The map key is the pattern itself, so renaming a domain means re-keying

## File structure

```
shortcut-overlay/
├── manifest.json
├── background.js
├── content.js
├── options.html
├── options.css
├── options.js
├── icon16.png
├── icon48.png
├── icon128.png
└── README.md
```

## Component specs

### `manifest.json`

- `manifest_version: 3`
- Permissions: `storage`, `activeTab`
- Host permissions: `<all_urls>`
- Service worker: `background.js`
- Content script: `content.js`, matches `<all_urls>`, `run_at: document_idle`, `all_frames: false`
- `options_ui` opens in a tab
- `action` with title only, no popup, click is handled in background
- `commands.toggle-overlay` with suggested `Ctrl+Shift+K` / `Cmd+Shift+K`

### `background.js`

Responsibilities:

- On `chrome.commands.onCommand("toggle-overlay")`: look up active tab, send `{ type: "toggle-overlay" }` message to its content script, swallow errors (some pages reject messages)
- On `chrome.action.onClicked`: open the options page
- On `chrome.runtime.onInstalled` with `reason === "install"`: seed empty config, open options page

### `content.js`

Runs as an IIFE on every page. Must:

1. Read `shortcuts` and `settings` from storage
2. Find best-matching entry for `location.hostname` (see match logic below)
3. If a match exists **and** auto-show is enabled (per-entry or global), render immediately
4. Listen for `{ type: "toggle-overlay" }` messages from background, toggle visibility
5. Listen for `chrome.storage.onChanged` and re-render if visible, so options-page edits are live
6. Render via closed Shadow DOM to isolate CSS

#### Match logic

```
For each pattern in shortcuts:
  matchType = entry.matchType || "suffix"
  exact:   hostname === pattern
  suffix:  hostname === pattern OR hostname.endsWith("." + pattern)
  regex:   new RegExp(pattern).test(hostname), wrap in try/catch

Collect all matches, sort by pattern length descending, return first
```

Longest pattern wins so `mail.google.com` can override `google.com`

#### Overlay DOM

- Outer host `<div>` appended to `document.documentElement`, fixed position, `z-index: 2147483647`, `pointer-events: none`, `all: initial`
- Attach a **closed** Shadow root, everything rendered inside
- Inner panel positioned via `data-pos` attribute, styled via `:host` + class selectors in a `<style>` tag
- Panel has: header (label + close button), rows of `(description, keys)` pairs, empty-state message
- Keys rendering: split on whitespace for sequences, split each chord on `+` for combos, each key becomes a `<kbd>` with a `then` or `+` separator between them
- Animation: slide-up fade-in on show

#### Overlay styling

- `background: rgba(18,18,22,0.78)` + `backdrop-filter: blur(14px) saturate(160%)`
- White text, subtle border (`rgba(255,255,255,0.08)`), rounded corners, deep shadow
- `<kbd>` caps: `rgba(255,255,255,0.08)` bg, monospace, small padding, 1px border
- Position switches via `data-pos` attribute handling `top/bottom` + `left/right` (20px offset)

### Options page

#### Layout

Two-column grid: sidebar (280px) + main content

**Sidebar** contains:
- Brand block (logo mark + name + current hotkey hint from `chrome.commands.getAll()`)
- Domains section: scrollable list with `+` button, each row shows label and shortcut count, click to select, active state highlighted
- Global settings section: auto-show toggle, default position dropdown, "Change keyboard shortcut" link that opens `chrome://extensions/shortcuts`
- Footer: Export and Import buttons

**Main** contains either:
- Empty state (no domain selected): centered icon + prompt to add a domain, OR
- Editor for selected domain with these fields:
  - Domain pattern (text input, renames the storage key on change)
  - Match type (select: suffix/exact/regex) with a dynamic hint line that validates regex or explains suffix/exact behavior
  - Label (text input, shown in overlay header)
  - Auto-show on this domain (checkbox, per-domain override)
  - Shortcuts list: each row has keys input + description input + delete button, plus "Add shortcut" button
  - Legend explaining `Ctrl+K` vs `g p` syntax
  - Danger zone: Delete domain button with confirmation

#### Behavior

- All edits are **live**: `input` events queue a debounced save (~250ms) to `chrome.storage.sync`
- Renaming a pattern: re-key the map, update `state.selected`, re-render sidebar and editor
- Save status indicator flashes "Saved" briefly after each write
- Export: downloads `shortcut-overlay-YYYY-MM-DD.json` with full config
- Import: file picker → confirm dialog → replace config → save and re-render
- Hotkey hint in sidebar reads from `chrome.commands.getAll()` so it stays accurate if the user rebinds it

#### Styling

- Light theme primary, dark theme via `@media (prefers-color-scheme: dark)` using CSS custom properties
- Accent color indigo (`#4f46e5`)
- System font stack, 14px base
- Inputs have focus ring (3px soft accent color)
- Follows a settings-panel aesthetic: subtle borders, rounded `8px` inputs, `12px` cards

## Key behaviors summary

| Trigger | Outcome |
|---|---|
| User installs extension | Options page opens, empty config seeded |
| User clicks toolbar icon | Options page opens |
| User presses Ctrl+Shift+K on a matching page | Overlay toggles visibility |
| User presses Ctrl+Shift+K on a non-matching page | Nothing visible happens (no overlay to show) |
| User edits shortcut in options while tab is open | Overlay live-updates via `storage.onChanged` |
| User visits page with per-domain auto-show | Overlay appears on page load |
| User visits `chrome://` page | Content script does not run, hotkey is a no-op |

## Edge cases and gotchas

- **Closed Shadow DOM is mandatory**, host sites like Notion or Linear aggressively restyle any element they detect
- Always set `pointer-events: none` on the outer host and `pointer-events: auto` only on the panel, otherwise the overlay blocks clicks on the page
- `chrome.tabs.sendMessage` throws on pages without a content script (chrome://, Web Store, PDF viewer), always `.catch(() => {})`
- `chrome.storage.sync` has an 8KB per-item quota, shortcuts object could hit this with many domains, consider splitting per-domain keys if it ever matters (unlikely in practice)
- Some sites have very strict CSP, inline `<style>` inside Shadow DOM still works because it's scoped to the shadow tree, not the document
- Do not set `all: unset` on the host, use `all: initial` so positioning still works
- When renaming a domain key, handle the case where the new name already exists, show an alert and revert
- Regex match type should wrap in try/catch, invalid regex should not crash matching for other domains

## Suggested build order

1. Manifest + background worker + empty content script stub (verify install + hotkey reaches content script)
2. Storage schema + minimal content script that reads storage and console-logs matches
3. Options page: sidebar list + add domain + basic editor (pattern, label, shortcuts list) + save
4. Content script overlay rendering with Shadow DOM, wire up toggle message
5. Options page polish: match type, auto-show, global settings, import/export, hotkey hint
6. Styling pass: dark mode, focus rings, animations
7. Icons (3 sizes) and README

## Future enhancements (not v1)

- Drag-to-reorder shortcuts in the editor
- Live overlay preview pane in options page
- Search/filter box in the sidebar when domain count grows
- Shortcut categories/groups with section headers in the overlay
- Sharing: export a single domain's shortcuts to a URL or gist
- Keyboard navigation of the options page itself