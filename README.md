# Shortcut Overlay

A Chrome extension (Manifest V3) that displays a translucent, per-domain keyboard shortcut cheat sheet overlay on any website. You define the shortcut lists yourself, one per domain, through a full-tab settings page.

## Install (unpacked)

1. Open `chrome://extensions`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked**
4. Select this repo's root directory
5. The options page opens automatically on first install — add your first domain there

## Usage

- Toggle the overlay on any matching page with **Ctrl+Shift+K** (Windows/Linux) or **⌘+Shift+K** (macOS)
- Click the toolbar icon to open Settings
- Rebind the hotkey at `chrome://extensions/shortcuts`

## Shortcut syntax

- **Combo** — join with `+`: `Ctrl+K`, `Cmd+Shift+P`
- **Sequence** — separate with a space: `g p` means press `g`, then `p`

## Match types

- **Suffix** (default) — `github.com` matches `github.com` and every subdomain (e.g. `gist.github.com`)
- **Exact** — host must equal the pattern exactly
- **Regex** — pattern is compiled as a `RegExp` and tested against `location.hostname`; an invalid regex is ignored (other domains still match)

If multiple patterns match, the **longest pattern wins**, so `mail.google.com` can override a more general `google.com` entry.

## Settings

- **Auto-show** — global or per-domain; the overlay appears on page load when enabled
- **Position** — four corners (bottom-right, bottom-left, top-right, top-left)
- **Import / Export** — JSON file, one-click backup or migration to another profile
- Settings sync across Chrome profiles signed into the same account via `chrome.storage.sync`

## File layout

```
manifest.json   MV3 manifest
background.js   service worker (commands, action, install seed)
content.js      hostname matcher + closed Shadow DOM overlay
options.html    settings UI
options.css     light + dark theme
options.js      options page logic
icon16.png      toolbar/store icons
icon48.png
icon128.png
BUILD.md        design spec (kept for reference)
```

## Notes

- The overlay renders inside a **closed Shadow DOM** with `all: initial`, so host-page CSS cannot bleed in
- The outer host is `pointer-events: none`; only the overlay panel catches clicks
- `chrome://` pages, the Chrome Web Store, and PDF viewers don't run the content script — the hotkey is a silent no-op there

This is v1 — display only. The extension does not intercept or trigger shortcuts, it just shows what you've defined.
