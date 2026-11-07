/**
 * PromptVault Series Runner
 *
 * Drives a series inside the page: insert → send → wait for the answer → next.
 * Runs in the content-script world, so it can read the page DOM.
 *
 * The hard part is knowing when the assistant finished. We use three layers:
 *   1. the site's "stop generating" button (reliable while it exists),
 *   2. text quiescence of the last assistant message (fallback),
 *   3. a per-step timeout so a stuck run cannot loop forever.
 */
if (typeof window.PromptVaultSeriesRunner === 'undefined') {
  window.PromptVaultSeriesRunner = (() => {
    const POLL_MS = 250;

    const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

    function lastOf(list) {
      return list && list.length ? list[list.length - 1] : null;
    }

    function snapshot(node) {
      if (!node) return '';
      return String(node.innerText || node.textContent || '').trim();
    }

    function hostMatches(re, host) {
      return re.test(host || '');
    }

    // Site adapters. Each returns the *current* element (they are re-queryable,
    // because the composer is often re-rendered).
    const ADAPTERS = [
      {
        id: 'chatgpt',
        test: (host) => hostMatches(/(^|\.)chatgpt\.com$|(^|\.)chat\.openai\.com$/, host),
        input: () =>
          document.querySelector('#prompt-textarea') ||
          document.querySelector('div.ProseMirror[contenteditable="true"]') ||
          document.querySelector('textarea[data-id]'),
        send: () =>
          document.querySelector('[data-testid="send-button"]') ||
          document.querySelector('#composer-submit-button') ||
          document.querySelector('button[aria-label*="Send"]'),
        stop: () =>
          document.querySelector('[data-testid="stop-button"]') ||
          document.querySelector('button[aria-label*="Stop"]') ||
          document.querySelector('#composer-submit-button[aria-label*="Stop"]'),
        lastMessage: () => lastOf(document.querySelectorAll('[data-message-author-role="assistant"]')),
      },
      {
        id: 'claude',
        test: (host) => hostMatches(/(^|\.)claude\.ai$/, host),
        input: () => document.querySelector('div[contenteditable="true"].ProseMirror') ||
          document.querySelector('div[contenteditable="true"]'),
        send: () => document.querySelector('button[aria-label*="Send"]'),
        stop: () => document.querySelector('button[aria-label*="Stop"]'),
        lastMessage: () => lastOf(document.querySelectorAll('[data-is-streaming], .font-claude-message')),
      },
      {
        id: 'gemini',
        test: (host) => hostMatches(/(^|\.)gemini\.google\.com$/, host),
        input: () => document.querySelector('div.ql-editor[contenteditable="true"]'),
        send: () => document.querySelector('button.send-button') ||
          document.querySelector('button[aria-label*="Send"]'),
        stop: () => document.querySelector('button[aria-label*="Stop"]'),
        lastMessage: () => lastOf(document.querySelectorAll('model-response, message-content')),
      },
      {
        id: 'generic',
        test: () => true,
        input: () => (window.UniversalInsert && UniversalInsert.findVisibleInput()) || document.activeElement,
        send: () => document.querySelector('button[aria-label*="Send"], button[type="submit"]'),
        stop: () => null,
        lastMessage: () => lastOf(document.querySelectorAll('[data-message-author-role="assistant"], .markdown, article')),
      },
    ];

    function pickAdapter() {
      const host = location.hostname;
      return ADAPTERS.find(a => a.test(host)) || ADAPTERS[ADAPTERS.length - 1];
    }

    const state = {
      running: false,
      aborted: false,
      paused: false,
      stepIndex: 0,
      stepTotal: 0,
      adapterId: 'generic',
    };

    function isEditableEmpty(el) {
      if (!el) return true;
      if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') return !el.value.trim();
      return !String(el.innerText || el.textContent || '').trim();
    }

    async function insertStep(adapter, text) {
      const input = adapter.input();
      if (!input) return false;
      try {
        input.focus();
      } catch (e) { /* ignore */ }

      // skipAutoSend: the runner sends explicitly, otherwise the global opt-in
      // would fire a send as well and the prompt would go out twice.
      const ok = UniversalInsert.insertText(text, { skipAutoSend: true });
      if (!ok) return false;

      // Wait until the composer really shows the text (React may settle async)
      for (let i = 0; i < 20; i += 1) {
        if (!isEditableEmpty(adapter.input())) return true;
        await sleep(50);
      }
      return !isEditableEmpty(adapter.input());
    }

    function pressEnter(el) {
      const opts = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
      el.dispatchEvent(new KeyboardEvent('keydown', opts));
      el.dispatchEvent(new KeyboardEvent('keypress', opts));
      el.dispatchEvent(new KeyboardEvent('keyup', opts));
    }

    /** Click the site's send button; returns true when a send was triggered. */
    async function sendStep(adapter) {
      const btn = adapter.send ? adapter.send() : null;
      if (btn && !btn.disabled && btn.getAttribute('aria-disabled') !== 'true') {
        btn.click();
      } else {
        const input = adapter.input();
        if (!input) return false;
        pressEnter(input);
      }

      // Confirm it left the composer (or the site switched to "generating")
      for (let i = 0; i < 24; i += 1) {
        await sleep(120);
        if (adapter.stop && adapter.stop()) return true;
        if (isEditableEmpty(adapter.input())) return true;
      }
      return false;
    }

    /** Wait until the user sends the step manually (auto-send off). */
    async function waitForManualSend(adapter, opts) {
      const t0 = Date.now();
      while (Date.now() - t0 < opts.stepTimeoutMs) {
        if (state.aborted) return false;
        if (adapter.stop && adapter.stop()) return true;
        if (isEditableEmpty(adapter.input())) return true;
        await sleep(POLL_MS);
      }
      return false;
    }

    async function waitWhilePaused() {
      while (state.paused && !state.aborted) await sleep(200);
    }

    /**
     * Resolve when the current answer is done.
     * Returns 'done' | 'timeout' | 'aborted'.
     */
    async function waitForReply(adapter, opts) {
      const t0 = Date.now();
      const startText = snapshot(adapter.lastMessage());
      let lastText = startText;
      let lastChange = Date.now();
      let sawStop = false;
      let sawProgress = false;

      while (Date.now() - t0 < opts.stepTimeoutMs) {
        if (state.aborted) return 'aborted';

        const stopBtn = adapter.stop ? adapter.stop() : null;
        if (stopBtn) {
          sawStop = true;
          sawProgress = true;
          lastChange = Date.now();
        }

        const text = snapshot(adapter.lastMessage());
        if (text !== lastText) {
          lastText = text;
          lastChange = Date.now();
          if (text !== startText) sawProgress = true;
        }

        const idleFor = Date.now() - lastChange;
        const quiet = idleFor >= opts.settleMs;

        // Done = no stop button, text stopped changing, and something appeared.
        // `sawProgress` can be false when the answer arrived faster than the
        // first poll — in that case a longer quiet window is the fallback.
        if (!stopBtn && quiet && text) {
          const trusted = sawProgress || idleFor >= opts.settleMs * 2;
          if (trusted) {
            // Unknown sites have no stop button, so give them one extra grace round
            if (!sawStop && idleFor < opts.settleMs + POLL_MS * 4) {
              await sleep(POLL_MS);
              continue;
            }
            return 'done';
          }
        }

        await sleep(POLL_MS);
      }
      return 'timeout';
    }

    /**
     * Run a series. `steps` = [{ title, content }].
     * `onEvent` receives { type, index, total, phase?, message? }.
     */
    async function run({ steps, options, onEvent }) {
      if (state.running) return { ok: false, reason: 'busy' };
      if (!Array.isArray(steps) || !steps.length) return { ok: false, reason: 'empty' };

      const adapter = pickAdapter();
      const emit = (payload) => {
        try { onEvent && onEvent(payload); } catch (e) { /* never break the run */ }
      };
      const opts = {
        settleMs: 1200,
        stepTimeoutMs: 180000,
        autoSend: true,
        waitForReply: true,
        ...(options || {}),
      };

      state.running = true;
      state.aborted = false;
      state.paused = false;
      state.adapterId = adapter.id;
      state.stepTotal = steps.length;

      emit({ type: 'start', total: steps.length, adapter: adapter.id });
      let failed = false;

      try {
        for (let i = 0; i < steps.length; i += 1) {
          if (state.aborted) break;
          await waitWhilePaused();
          if (state.aborted) break;

          state.stepIndex = i;
          emit({ type: 'step', index: i, total: steps.length, phase: 'insert' });

          const inserted = await insertStep(adapter, steps[i].content);
          if (!inserted) {
            failed = true;
            emit({ type: 'error', index: i, message: 'insert-failed' });
            break;
          }

          if (opts.autoSend) {
            emit({ type: 'step', index: i, total: steps.length, phase: 'send' });
            const sent = await sendStep(adapter);
            if (!sent) {
              failed = true;
              emit({ type: 'error', index: i, message: 'send-failed' });
              break;
            }
          } else {
            emit({ type: 'step', index: i, total: steps.length, phase: 'manual-send' });
            const sent = await waitForManualSend(adapter, opts);
            if (!sent) {
              failed = true;
              emit({ type: 'error', index: i, message: 'send-failed' });
              break;
            }
          }

          if (opts.waitForReply) {
            emit({ type: 'step', index: i, total: steps.length, phase: 'wait' });
            const result = await waitForReply(adapter, opts);
            if (result === 'aborted') break;
            if (result === 'timeout') {
              failed = true;
              emit({ type: 'error', index: i, message: 'timeout' });
              break;
            }
          } else {
            emit({ type: 'step', index: i, total: steps.length, phase: 'pause' });
            await sleep(1500);
          }

          emit({ type: 'step-done', index: i, total: steps.length });
        }

        // Only a clean finish reports "done"; errors already emitted their own
        // event, and the panel must not show both "timeout" and "finished".
        if (!failed) {
          emit({ type: state.aborted ? 'stopped' : 'done', total: steps.length });
        }
        return { ok: !failed && !state.aborted, aborted: state.aborted, failed };
      } catch (err) {
        emit({ type: 'error', message: err && err.message ? err.message : 'unknown' });
        return { ok: false, reason: 'error', error: err };
      } finally {
        state.running = false;
        state.paused = false;
      }
    }

    function pause() {
      if (state.running) state.paused = true;
      return state.paused;
    }

    function resume() {
      state.paused = false;
      return state.paused;
    }

    function stop() {
      state.aborted = true;
      state.paused = false;
    }

    return {
      run,
      pause,
      resume,
      stop,
      isRunning: () => state.running,
      isPaused: () => state.paused,
      current: () => ({ index: state.stepIndex, total: state.stepTotal }),
      adapterId: () => state.adapterId,
    };
  })();
}

// eslint-disable-next-line no-unused-vars
var PromptVaultSeriesRunner = window.PromptVaultSeriesRunner;
