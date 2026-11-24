/**
  * Bhasha Deep: Native In-Place Chrome Extension Background Service Worker (Manifest V3)
  * Handles batch text node translation requests, caching, and CORS proxy routing to Bhasha Deep Backend API.
  */

const DEFAULT_API_ENDPOINT = 'https://ais-dev-gwcrx7i52zezoifa6fhk42-133730254343.asia-east1.run.app/api/v1/extension/translate-batch';

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({
    extensionEnabled: true,
    targetScript: 'deva',
    apiEndpoint: DEFAULT_API_ENDPOINT
  });
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'TRANSLATE_BATCH') {
    handleBatchTranslation(request.texts, request.domain || 'general')
      .then(results => sendResponse({ success: true, results }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true; // Keep message channel open for async response
  }
});

async function handleBatchTranslation(texts, domain) {
  if (!Array.isArray(texts) || texts.length === 0) return [];

  const storage = await chrome.storage.local.get(['apiEndpoint', 'targetScript', 'extensionEnabled']);
  if (storage.extensionEnabled === false) {
    return texts.map((t, i) => ({ index: i, original: t, translated: t }));
  }

  const endpoint = storage.apiEndpoint || DEFAULT_API_ENDPOINT;
  const targetScript = storage.targetScript || 'deva';

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        texts,
        targetScript,
        domain
      })
    });

    if (!response.ok) {
      throw new Error(`Server translation failed with status ${response.status}`);
    }

    const data = await response.json();
    if (data.success && Array.isArray(data.results)) {
      return data.results;
    } else {
      throw new Error(data.error || 'Invalid batch translation response structure');
    }
  } catch (err) {
    console.error('[BhashaDeep Extension] Batch translation error:', err);
    // Fallback: return original texts so page never breaks
    return texts.map((t, i) => ({ index: i, original: t, translated: t }));
  }
}
