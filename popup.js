document.getElementById('capture-btn').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  try {
    await chrome.tabs.sendMessage(tab.id, { action: 'startSelect' });
  } catch {
    // Content script not yet injected (e.g. freshly opened tab) — inject manually
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
    await chrome.tabs.sendMessage(tab.id, { action: 'startSelect' });
  }

  window.close();
});
