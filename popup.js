const toggle = document.getElementById('upload-toggle');

// Load saved toggle state
const savedState = localStorage.getItem('syncToServer');
if (savedState !== null) {
  toggle.checked = savedState === 'true';
}

// Save toggle state on change
toggle.addEventListener('change', () => {
  localStorage.setItem('syncToServer', toggle.checked);
});

document.getElementById('capture-btn').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const syncToServer = toggle.checked;

  const sendMessage = async () => {
    await chrome.tabs.sendMessage(tab.id, { 
      action: 'startSelect', 
      syncToServer 
    });
  };

  try {
    await sendMessage();
  } catch {
    // Content script not yet injected (e.g. freshly opened tab) — inject manually
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
    await sendMessage();
  }

  window.close();
});
