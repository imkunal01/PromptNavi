chrome.action.onClicked.addListener(async (tab) => {
  if (!tab?.id) return;
  try {
    await chrome.tabs.sendMessage(tab.id, {
      type: "TOGGLE_PROMPT_NAV"
    });
  } catch (err) {
    // If content script was not injected yet, inject it on demand
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["content.js"]
      });
    } catch {
      // ignore
    }
  }
});

