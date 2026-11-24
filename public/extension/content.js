/**
  * Bhasha Deep: Native In-Place DOM Translator Content Script
  * Architecture:
  * - TreeWalker extraction of visible text nodes (ignoring script, style, svg, input, etc.)
  * - Batch processing (35 nodes per batch)
  * - Safe DOM mutation via node.nodeValue (zero innerHTML overwrite, preserving React/Angular/Vue event listeners)
  * - MutationObserver for dynamic infinite scroll and AJAX page updates
  * - Subtle top-bar progress indicator
  */

(function () {
  'use strict';

  let isTranslating = false;
  let translatedNodesMap = new WeakMap(); // Tracks already translated nodes to prevent re-translation
  let pendingNodesQueue = [];
  let observer = null;
  let loaderEl = null;

  const IGNORED_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'CODE', 'PRE', 
    'INPUT', 'TEXTAREA', 'SELECT', 'OPTION', 'CANVAS', 'AUDIO', 'VIDEO'
  ]);

  function initUI() {
    if (loaderEl) return;
    loaderEl = document.createElement('div');
    loaderEl.id = 'bhasha-deep-translator-loader';
    loaderEl.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px;">
        <div class="bhasha-spinner"></div>
        <span>Bhasha Deep: Translating to Santali...</span>
      </div>
    `;
    const style = document.createElement('style');
    style.textContent = `
      #bhasha-deep-translator-loader {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        height: 3px;
        background: linear-gradient(90deg, #06b6d4, #10b981, #3b82f6);
        z-index: 2147483647;
        box-shadow: 0 2px 10px rgba(6, 182, 212, 0.4);
        transition: opacity 0.3s ease;
      }
      #bhasha-deep-translator-loader.active {
        height: 32px;
        background: #0f172a;
        color: #38bdf8;
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 12px;
        font-weight: 600;
        padding: 0 16px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        border-bottom: 1px solid rgba(56, 189, 248, 0.3);
      }
      .bhasha-spinner {
        width: 14px;
        height: 14px;
        border: 2px solid rgba(56, 189, 248, 0.3);
        border-top-color: #38bdf8;
        border-radius: 50%;
        animation: bhasha-spin 0.8s linear infinite;
      }
      @keyframes bhasha-spin {
        to { transform: rotate(360deg); }
      }
    `;
    document.head.appendChild(style);
    document.body.appendChild(loaderEl);
  }

  function showLoader(active) {
    if (!loaderEl) initUI();
    if (active) {
      loaderEl.classList.add('active');
    } else {
      loaderEl.classList.remove('active');
    }
  }

  function isValidTextNode(node) {
    if (!node || node.nodeType !== Node.TEXT_NODE) return false;
    const text = node.nodeValue.trim();
    if (!text || text.length < 2) return false;
    // Ignore pure numbers, symbols, or code
    if (/^[\d\s\p{P}]+$/u.test(text)) return false;

    let parent = node.parentNode;
    if (!parent || !parent.tagName) return false;

    if (IGNORED_TAGS.has(parent.tagName.toUpperCase())) return false;
    if (parent.isContentEditable) return false;

    // Check if inside hidden element
    const style = window.getComputedStyle(parent);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return false;
    }

    if (translatedNodesMap.has(node)) return false;

    return true;
  }

  function extractVisibleTextNodes(root = document.body) {
    const textNodes = [];
    if (!root) return textNodes;

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        return isValidTextNode(node) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });

    let currentNode;
    while ((currentNode = walker.nextNode())) {
      textNodes.push(currentNode);
    }

    return textNodes;
  }

  async function processQueue() {
    if (isTranslating || pendingNodesQueue.length === 0) return;
    isTranslating = true;
    showLoader(true);

    const batchSize = 35;
    const nodesBatch = pendingNodesQueue.splice(0, batchSize);
    const textsBatch = nodesBatch.map(n => n.nodeValue.trim());

    try {
      const response = await chrome.runtime.sendMessage({
        action: 'TRANSLATE_BATCH',
        texts: textsBatch,
        domain: window.location.hostname
      });

      if (response && response.success && Array.isArray(response.results)) {
        response.results.forEach((res) => {
          const idx = res.index;
          const translatedText = res.deva || res.translated;
          if (idx !== undefined && nodesBatch[idx] && translatedText) {
            const node = nodesBatch[idx];
            // Safe node.nodeValue mutation preserving event listeners and layout
            node.nodeValue = translatedText;
            translatedNodesMap.set(node, true);
          }
        });
      }
    } catch (err) {
      console.error('[BhashaDeep Extension] Translation batch error:', err);
    } finally {
      isTranslating = false;
      showLoader(false);
      if (pendingNodesQueue.length > 0) {
        setTimeout(processQueue, 120);
      }
    }
  }

  function queueNewNodes(nodes) {
    for (const node of nodes) {
      if (!translatedNodesMap.has(node) && !pendingNodesQueue.includes(node)) {
        pendingNodesQueue.push(node);
      }
    }
    processQueue();
  }

  function scanAndTranslate() {
    chrome.storage.local.get(['extensionEnabled'], (data) => {
      if (data.extensionEnabled === false) return;
      const nodes = extractVisibleTextNodes(document.body);
      queueNewNodes(nodes);
    });
  }

  function setupMutationObserver() {
    if (observer) return;
    let timeoutId = null;

    observer = new MutationObserver((mutations) => {
      let hasNewText = false;
      const newlyAddedNodes = [];

      for (const mutation of mutations) {
        if (mutation.addedNodes && mutation.addedNodes.length > 0) {
          for (const node of mutation.addedNodes) {
            if (node.nodeType === Node.ELEMENT_NODE || node.nodeType === Node.TEXT_NODE) {
              const extracted = extractVisibleTextNodes(node);
              if (extracted.length > 0) {
                newlyAddedNodes.push(...extracted);
                hasNewText = true;
              }
            }
          }
        }
      }

      if (hasNewText && newlyAddedNodes.length > 0) {
        if (timeoutId) clearTimeout(timeoutId);
        timeoutId = setTimeout(() => {
          queueNewNodes(newlyAddedNodes);
        }, 400); // Debounce AJAX/infinite scroll mutations
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  // Initialize on load
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      initUI();
      scanAndTranslate();
      setupMutationObserver();
    });
  } else {
    initUI();
    scanAndTranslate();
    setupMutationObserver();
  }

  // Listen for toggle messages from popup
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'TOGGLE_TRANSLATION') {
      if (request.enabled) {
        scanAndTranslate();
        setupMutationObserver();
      } else {
        if (observer) {
          observer.disconnect();
          observer = null;
        }
        if (loaderEl) showLoader(false);
      }
      sendResponse({ success: true });
    }
  });

})();
