/**
  * Bhasha Deep Extension Popup Controller
  */

document.addEventListener('DOMContentLoaded', () => {
  const toggleInput = document.getElementById('toggleEnabled');

  chrome.storage.local.get(['extensionEnabled'], (data) => {
    toggleInput.checked = data.extensionEnabled !== false;
  });

  toggleInput.addEventListener('change', () => {
    const enabled = toggleInput.checked;
    chrome.storage.local.set({ extensionEnabled: enabled }, () => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0] && tabs[0].id) {
          chrome.tabs.sendMessage(tabs[0].id, {
            action: 'TOGGLE_TRANSLATION',
            enabled: enabled
          }).catch(() => {});
        }
      });
    });
  });
});
