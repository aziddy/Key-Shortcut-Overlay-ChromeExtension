const DEFAULT_SETTINGS = {
  autoShow: false,
  position: "bottom-right"
};

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === "install") {
    const existing = await chrome.storage.sync.get(["shortcuts", "settings"]);
    const seed = {};
    if (!existing.shortcuts) seed.shortcuts = {};
    if (!existing.settings) seed.settings = DEFAULT_SETTINGS;
    if (Object.keys(seed).length) await chrome.storage.sync.set(seed);
    chrome.runtime.openOptionsPage();
  }
});

chrome.action.onClicked.addListener(() => {
  chrome.runtime.openOptionsPage();
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "toggle-overlay") return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  chrome.tabs.sendMessage(tab.id, { type: "toggle-overlay" }).catch(() => {});
});
