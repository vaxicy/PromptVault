/**
 * PromptVault Universal Insert Engine
 * Inserts text into any input field on any webpage.
 * Supports: textarea, input, contenteditable
 * Compatible with: React, Vue, Gmail, Notion, LinkedIn, etc.
 */

// Idempotency guard: check window property (survives re-injection)
if (typeof window.PromptVaultUniversalInsert === 'undefined') {
  window.PromptVaultUniversalInsert = (() => {
  const TOAST_DURATION = 2500;

  /**
   * Get the currently active/focused element.
   * Handles Shadow DOM and nested active elements.
   */
  function getActiveElement() {
    let el = document.activeElement;
    if (!el) return null;

    // Traverse Shadow DOM
    while (el && el.shadowRoot && el.shadowRoot.activeElement) {
      el = el.shadowRoot.activeElement;
    }

    return el;
  }

  /**
   * Find any visible input element on the page (fallback).
   */
  /**
   * The page's composer, checked for "visible and writable".
   *
   * `#prompt-textarea` is not always the editable node (some builds keep a
   * hidden helper beside it); writing into that one reports success while the
   * real composer stays empty. Every candidate is therefore verified.
   */
  function resolveEditor(exclude) {
    const isUsable = (el) => {
      if (!el) return false;
      if (exclude && (el === exclude || exclude.contains(el))) return false;
      const rect = el.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return false;
      const style = window.getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none') return false;
      if (Number(style.opacity) === 0) return false;
      if (el.getAttribute('aria-hidden') === 'true') return false;
      if (el.disabled) return false;
      if (el.tagName === 'TEXTAREA' && el.readOnly) return false;
      return el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'INPUT';
    };

    const candidates = [
      'form div[contenteditable="true"]',
      'div[contenteditable="true"][role="textbox"]',
      '.ProseMirror[contenteditable="true"]',
      '#prompt-textarea',
      'textarea:not([readonly])',
    ];
    for (const selector of candidates) {
      for (const el of document.querySelectorAll(selector)) {
        if (isUsable(el)) return el;
      }
    }
    const fallback = findVisibleInput();
    return fallback && isUsable(fallback) ? fallback : null;
  }

  function findVisibleInput() {
    const selectors = [
      'textarea:not([hidden]):not([style*="display: none"])',
      'input[type="text"]:not([hidden])',
      'input[type="search"]:not([hidden])',
      '[contenteditable="true"]:not([hidden])',
      '[role="textbox"]:not([hidden])',
      'iframe', // Gmail uses iframes
    ];

    for (const selector of selectors) {
      const elements = document.querySelectorAll(selector);
      for (const el of elements) {
        if (isVisible(el)) return el;
      }
    }

    return null;
  }

  /**
   * Check if an element is visible.
   */
  function isVisible(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return (
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      style.opacity !== '0' &&
      rect.width > 0 &&
      rect.height > 0
    );
  }

  /** Plain text of an input / textarea / contenteditable. */
  function textOf(el) {
    if (!el) return '';
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') return String(el.value || '');
    return String(el.innerText || el.textContent || '');
  }

  /**
   * Did `text` really land in `el`? Editors normalise whitespace and turn
   * newlines into paragraphs, so compare the first few characters after
   * collapsing whitespace instead of the whole string.
   */
  function insertedOk(el, before, text) {
    const after = textOf(el);
    if (after.length <= before.length) return false;
    const probe = String(text).replace(/\s+/g, ' ').trim().slice(0, 24);
    if (!probe) return true;
    return after.replace(/\s+/g, ' ').includes(probe);
  }

  /** Put the caret at the end of a contenteditable (execCommand needs it there). */
  function placeCaretAtEnd(element) {
    try {
      const selection = window.getSelection();
      if (!selection) return false;
      const range = document.createRange();
      range.selectNodeContents(element);
      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
      return true;
    } catch (e) {
      return false;
    }
  }

  function fireInput(element, text) {
    try {
      element.dispatchEvent(new InputEvent('input', {
        bubbles: true,
        inputType: 'insertText',
        data: text,
      }));
    } catch (e) {
      element.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  /**
   * Insert text into a contenteditable element.
   *
   * Three strategies, each verified — execCommand silently does nothing when
   * the selection is outside the editor (which is exactly what happens after
   * clicking a button in the panel), and the old code returned success anyway.
   *
   * @returns {boolean} whether the text is really in the element now
   */
  function insertIntoContentEditable(element, text) {
    const before = textOf(element);

    try { element.focus(); } catch (e) { /* ignore */ }
    placeCaretAtEnd(element);

    // 1) execCommand: the most faithful path, editors see a real input event
    if (document.execCommand) {
      try {
        document.execCommand('insertText', false, text);
      } catch (e) { /* fall through */ }
      if (insertedOk(element, before, text)) return true;
    }

    // 2) beforeinput event (ProseMirror and friends listen to this)
    try {
      placeCaretAtEnd(element);
      const event = new InputEvent('beforeinput', {
        bubbles: true,
        cancelable: true,
        inputType: 'insertText',
        data: text,
      });
      const notPrevented = element.dispatchEvent(event);
      if (notPrevented && insertedOk(element, before, text)) return true;
    } catch (e) { /* ignore */ }

    // 3) direct DOM write + input event (last resort; React may revert it)
    try {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(element);
      range.collapse(false);
      range.deleteContents();
      const node = document.createTextNode(text);
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
      fireInput(element, text);
      return insertedOk(element, before, text);
    } catch (e) {
      return false;
    }
  }

  /**
   * Insert text into a textarea or input element.
   * Handles React/Vue controlled components by dispatching proper events.
   */
  function insertIntoInput(element, text) {
    const before = String(element.value || '');
    element.focus();

    const start = element.selectionStart;
    const end = element.selectionEnd;
    const value = element.value || '';

    // Insert text at cursor position
    const newValue = value.substring(0, start) + text + value.substring(end);

    // For React/Vue: use native setter to bypass controlled component issues
    const nativeSetter = Object.getOwnPropertyDescriptor(
      element.tagName === 'TEXTAREA'
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype,
      'value'
    )?.set;

    if (nativeSetter) {
      nativeSetter.call(element, newValue);
    } else {
      element.value = newValue;
    }

    // Move cursor to end of inserted text
    const newCursorPos = start + text.length;
    element.setSelectionRange(newCursorPos, newCursorPos);

    // Dispatch events to trigger React/Vue state updates
    element.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));

    return insertedOk(element, before, text);
  }

  /**
   * Insert text into an iframe (e.g., Gmail compose).
   * Note: only works for same-origin iframes.
   */
  function insertIntoIframe(iframe, text) {
    try {
      const doc = iframe.contentDocument || iframe.contentWindow.document;
      if (!doc) return false;

      const activeEl = doc.activeElement;
      if (activeEl && (activeEl.isContentEditable || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'INPUT')) {
        if (activeEl.isContentEditable) {
          insertIntoContentEditable(activeEl, text);
        } else {
          insertIntoInput(activeEl, text);
        }
        return true;
      }

      // Try to find an input in the iframe
      const inputs = doc.querySelectorAll('textarea, [contenteditable="true"], input[type="text"]');
      for (const input of inputs) {
        if (isVisible(input)) {
          if (input.isContentEditable) {
            insertIntoContentEditable(input, text);
          } else {
            insertIntoInput(input, text);
          }
          return true;
        }
      }
    } catch (e) {
      // Cross-origin iframe, cannot access
      console.warn('[PromptVault] Cannot access iframe:', e.message);
    }
    return false;
  }

  /**
   * Main entry point: insert text into the currently active element.
   * @returns {boolean} success
   */
  function insertText(text, options) {
    if (!text) return false;
    // Series runner drives insert → send itself, so it opts out of the global
    // "auto send after insert" behaviour to avoid sending twice.
    const opts = options || {};

    const activeEl = getActiveElement();

    if (!activeEl) {
      showToast(i18n.t('toast_no_input'), 'error');
      return false;
    }

    try {
      if (activeEl.tagName === 'IFRAME') {
        if (insertIntoIframe(activeEl, text)) {
          recordUsage(text);
          showToast(i18n.t('toast_inserted'));
          if (!opts.skipAutoSend) maybeAutoSend();
          return true;
        }
      }

      let landed = false;

      if (activeEl.isContentEditable) {
        landed = insertIntoContentEditable(activeEl, text);
      } else if (activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'INPUT') {
        landed = insertIntoInput(activeEl, text);
      } else {
        // Element is not an input — try to find one
        const fallback = findVisibleInput();
        if (fallback) {
          if (fallback.isContentEditable) {
            landed = insertIntoContentEditable(fallback, text);
          } else if (fallback.tagName === 'IFRAME') {
            landed = insertIntoIframe(fallback, text);
          } else {
            landed = insertIntoInput(fallback, text);
          }
        }
      }

      if (!landed) {
        // Never claim success here: the series runner would click Send on an
        // empty composer, which on ChatGPT hits the microphone button.
        showToast(i18n.t('toast_insert_failed'), 'error');
        return false;
      }

      recordUsage(text);
      showToast(i18n.t('toast_inserted'));
      if (!opts.skipAutoSend) maybeAutoSend();
      return true;
    } catch (err) {
      console.error('[PromptVault] Insert failed:', err);
      showToast(i18n.t('toast_insert_failed'), 'error');
      return false;
    }
  }

  /**
   * Insert into a *specific* element, ignoring what happens to be focused.
   *
   * The in-page panel used to go through insertText(), which starts from
   * document.activeElement — after clicking a button inside the panel that is
   * the panel's own button, so the fallback search could pick a different box
   * (sidebar search, share dialog…) and the text never reached the composer.
   *
   * @returns {boolean} whether the text really landed
   */
  function insertTextInto(element, text, options) {
    if (!text || !element) return false;
    const opts = options || {};

    let landed = false;
    try {
      if (element.tagName === 'IFRAME') {
        landed = insertIntoIframe(element, text);
      } else if (element.isContentEditable) {
        landed = insertIntoContentEditable(element, text);
      } else if (element.tagName === 'TEXTAREA' || element.tagName === 'INPUT') {
        landed = insertIntoInput(element, text);
      }
    } catch (err) {
      console.error('[PromptVault] Insert failed:', err);
      landed = false;
    }

    if (!landed) {
      showToast(i18n.t('toast_insert_failed'), 'error');
      return false;
    }

    recordUsage(text);
    showToast(i18n.t('toast_inserted'));
    if (!opts.skipAutoSend) maybeAutoSend();
    return true;
  }

  /**
   * Record prompt usage to Chrome storage.
   */
  function recordUsage(promptContent) {
    try {
      const usage = {
        content: promptContent.substring(0, 100),
        timestamp: Date.now(),
      };

      chrome.storage.local.get('promptvault_data', (data) => {
        const store = data.promptvault_data || {};
        if (!store.recentUsage) store.recentUsage = [];
        store.recentUsage.unshift(usage);
        store.recentUsage = store.recentUsage.slice(0, 20); // Keep last 20
        chrome.storage.local.set({ promptvault_data: store });
      });
    } catch (e) {
      console.warn('[PromptVault] Failed to record usage:', e);
    }
  }

  /**
   * ------------------------------------------------------------------
   * ChatGPT auto-send (opt-in)
   * ------------------------------------------------------------------
   * After a successful insert on chatgpt.com, click the composer's send
   * button. Disabled by default; enabled via settings.autoSendAfterInsert.
   */
  const CHATGPT_HOSTS = ['chatgpt.com', 'chat.openai.com'];
  const GEMINI_HOSTS = ['gemini.google.com'];

  function matchesHost(host, hosts) {
    return hosts.some((h) => host === h || host.endsWith('.' + h));
  }

  function isChatGPTPage() {
    return matchesHost(location.hostname, CHATGPT_HOSTS);
  }

  /** Sites where "insert then auto-send" is supported. */
  function isAutoSendPage() {
    const host = location.hostname;
    return matchesHost(host, CHATGPT_HOSTS) || matchesHost(host, GEMINI_HOSTS);
  }

  // Ordered from most to least specific; the last one covers the current
  // composer button markup (class "size-token-button-composer").
  const SEND_BUTTON_SELECTORS = [
    '#composer-submit-button',
    'button[data-testid="send-button"]',
    'button[aria-label="Send message"]',
    'button[aria-label="发送消息"]',
    'button[aria-label*="Send"]',
    'button[aria-label="发送"]',
    'button[aria-label*="发送"]',
    'button[mattooltip*="Send"]',
    'button[mattooltip*="发送"]',
    'form button[type="submit"]',
    // Current ChatGPT composer markup uses this utility class on the button.
    // Keep the `button` prefix so a wrapping div cannot be matched by accident.
    'button[class*="size-token-button-composer"]',
    // Gemini's Angular Material button contains this touch target; the class
    // alone is not enough, but the semantic fallback below verifies the label.
    'button:has(.mat-mdc-button-touch-target)',
  ];

  function isButtonUsable(el) {
    if (!el || !isVisible(el)) return false;
    if (el.disabled) return false;
    if (el.getAttribute('aria-disabled') === 'true') return false;
    return true;
  }

  // The composer's send button and its voice/mic button share the same utility
  // class, so the class-based selector must never be trusted on its own —
  // otherwise "send" clicks the microphone and opens voice input.
  const VOICE_LABEL_RE = /(voice|audio|mic\b|speak|dictat|语音|麦克风|听写|朗读|use microphone|语音输入)/i;
  const SEND_LABEL_RE = /(send|发送|submit|提交)/i;

  function buttonLabel(el) {
    const parts = [
      el.getAttribute('aria-label') || '',
      el.title || '',
      el.getAttribute('data-testid') || '',
      el.getAttribute('mattooltip') || '',
    ];
    // Gemini keeps the useful name on an inner icon/touch element.
    el.querySelectorAll('[aria-label],[title],[data-testid],[mattooltip],[ng-reflect-icon],[data-mat-icon-name],[icon]')
      .forEach(child => {
        parts.push(child.getAttribute('aria-label') || '');
        parts.push(child.title || '');
        parts.push(child.getAttribute('data-testid') || '');
        parts.push(child.getAttribute('mattooltip') || '');
        parts.push(child.getAttribute('ng-reflect-icon') || '');
        parts.push(child.getAttribute('data-mat-icon-name') || '');
        parts.push(child.getAttribute('icon') || '');
      });
    return parts.join(' ');
  }

  /** Semantic fallback for composers whose send button has no stable id. */
  function findSemanticComposerButton() {
    const buttons = document.querySelectorAll('button');
    for (const el of buttons) {
      if (!isButtonUsable(el)) continue;
      const label = buttonLabel(el);
      if (VOICE_LABEL_RE.test(label)) continue;
      if (!SEND_LABEL_RE.test(label)) continue;
      const inComposer = el.closest(
        'form, [class*="composer"], [class*="prompt"], [class*="input-area"], [class*="chat-panel"]'
      );
      if (!inComposer && !el.querySelector('.mat-mdc-button-touch-target')) continue;
      return el;
    }
    return null;
  }

  function findSendButton() {
    for (const selector of SEND_BUTTON_SELECTORS) {
      let nodes;
      try {
        nodes = document.querySelectorAll(selector);
      } catch (e) {
        continue;
      }
      for (const el of nodes) {
        if (!isButtonUsable(el)) continue;
        const label = buttonLabel(el);
        if (VOICE_LABEL_RE.test(label)) continue;   // mic / voice input
        // Class-only matches are ambiguous: require send wording
        if (selector.includes('size-token-button-composer') && !SEND_LABEL_RE.test(label)) continue;
        return el;
      }
    }
    return findSemanticComposerButton();
  }

  /**
   * Poll for the send button, then click it. React re-enables the button a
   * tick after the editor state updates, so a single synchronous lookup is
   * not enough. Gives up quietly after `timeout` ms.
   */
  function clickSendButtonWhenReady(timeout = 1500, interval = 100) {
    const startedAt = Date.now();

    const attempt = () => {
      const button = findSendButton();
      if (button) {
        button.click();
        return;
      }
      if (Date.now() - startedAt >= timeout) return;
      setTimeout(attempt, interval);
    };

    attempt();
  }

  /**
   * Awaitable version of clickSendButtonWhenReady: polls until the composer's
   * send button is actually clickable (React re-enables it a tick later) and
   * clicks it. Resolves true when a click was issued.
   *
   * The series runner uses this too — a single synchronous lookup misses the
   * button on the current ChatGPT markup.
   */
  function sendWhenReady(timeout = 3000, interval = 100) {
    return new Promise((resolve) => {
      const startedAt = Date.now();

      const attempt = () => {
        const button = findSendButton();
        if (button) {
          button.click();
          resolve(true);
          return;
        }
        if (Date.now() - startedAt >= timeout) {
          resolve(false);
          return;
        }
        setTimeout(attempt, interval);
      };

      attempt();
    });
  }

  /**
   * Read the opt-in flag and trigger the auto-send. Never throws: a failed
   * auto-send must not break the insert that already succeeded.
   */
  function maybeAutoSend() {
    if (!isAutoSendPage()) return;

    let hasAccess = false;
    try {
      hasAccess = Boolean(
        typeof chrome !== 'undefined' && chrome.runtime?.id && chrome.storage?.local
      );
    } catch (e) {
      hasAccess = false;
    }
    if (!hasAccess) return;

    try {
      chrome.storage.local.get('promptvault_data', (data) => {
        if (chrome.runtime.lastError) return;
        const settings = data && data.promptvault_data && data.promptvault_data.settings;
        if (!settings) return;
        // The old "insert then send" checkbox and the panel's "auto send" switch
        // now both enable this behaviour. The screenshot case had only the
        // panel switch on, so popup insertions looked like they ignored it.
        const automation = settings.automation || {};
        const enabled = settings.autoSendAfterInsert === true || automation.autoSend === true;
        if (!enabled) return;
        clickSendButtonWhenReady();
      });
    } catch (e) {
      console.warn('[PromptVault] Auto-send skipped:', e);
    }
  }

  /**
   * Show a toast notification on the page.
   */
  function showToast(message, type = 'success') {
    // Remove existing toast
    const existing = document.getElementById('pv-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'pv-toast';
    toast.textContent = message;
    toast.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: ${type === 'error' ? '#ef4444' : '#10b981'};
      color: white;
      padding: 10px 20px;
      border-radius: 8px;
      box-shadow: 0 4px 20px rgba(0,0,0,0.3);
      z-index: 2147483647;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-size: 14px;
      animation: pv-toast-in 0.3s ease;
      pointer-events: none;
    `;

    // Add animation keyframes (once)
    if (!document.getElementById('pv-toast-styles')) {
      const style = document.createElement('style');
      style.id = 'pv-toast-styles';
      style.textContent = `
        @keyframes pv-toast-in {
          from { opacity: 0; transform: translateX(100px); }
          to { opacity: 1; transform: translateX(0); }
        }
      `;
      document.head.appendChild(style);
    }

    document.body.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, TOAST_DURATION);
  }

  /**
   * Copy text to clipboard (fallback for when insert fails).
   */
  function copyToClipboard(text) {
    return navigator.clipboard.writeText(text).then(() => {
      showToast(i18n.t('toast_copied'));
    }).catch(() => {
      // Fallback
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
      showToast('已复制到剪贴板');
    });
  }

  // Public API
  return {
    insertText,
    insertTextInto,
    resolveEditor,
    findSendButton,
    sendWhenReady,
    findSendButton,
    getActiveElement,
    findVisibleInput,
    copyToClipboard,
    showToast,
  };
})();
} // end idempotency guard

// Ensure `UniversalInsert` is available as a global variable in the isolated world
// Using `var` so it survives re-injection and is accessible to other scripts
var UniversalInsert = window.PromptVaultUniversalInsert;
