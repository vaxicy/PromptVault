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
    const POLL_MS = 150;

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
      function geminiButton(re) {
    const voice = /(voice|audio|mic\b|speak|dictat|语音|麦克风|听写|朗读|use microphone|语音输入)/i;
    for (const el of document.querySelectorAll('button')) {
      if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') continue;
      const parts = [
        el.getAttribute('aria-label') || '',
        el.title || '',
        el.getAttribute('data-testid') || '',
        el.getAttribute('mattooltip') || '',
      ];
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
      const label = parts.join(' ');
      if (voice.test(label)) continue;
      if (re.test(label)) return el;
    }
    return null;
  }

  function geminiSendButton() {
    if (window.UniversalInsert && typeof window.UniversalInsert.findSendButton === 'function') {
      const found = window.UniversalInsert.findSendButton();
      if (found) return found;
    }
    return geminiButton(/(send|发送|submit|提交)/i);
  }

  function geminiStopButton() {
    return geminiButton(/(stop|停止|中止|终止)/i);
  }

const ADAPTERS = [
      {
        id: 'chatgpt',
        test: (host) => hostMatches(/(^|\.)chatgpt\.com$|(^|\.)chat\.openai\.com$/, host),
        // Same resolver the panel uses: `#prompt-textarea` may be a hidden
        // helper node, and writing there leaves the composer empty.
        input: () =>
          (window.UniversalInsert && UniversalInsert.resolveEditor
            ? UniversalInsert.resolveEditor(document.getElementById('promptvault-panel-host'))
            : null) ||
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
        // One button, two states: it is the send button when idle and turns
        // into the stop button while generating. Read its aria-label/testid.
        composer: () => {
          const explicit =
            document.querySelector('#composer-submit-button') ||
            document.querySelector('button[data-testid="send-button"]') ||
            document.querySelector('button[data-testid="stop-button"]');
          if (explicit) return explicit;

          // The composer button shares a utility class with the voice button,
          // so match on the accessible name instead of the class alone.
          const buttons = document.querySelectorAll('button[aria-label], button[class*="size-token-button-composer"]');
          for (const el of buttons) {
            const label = String(el.getAttribute('aria-label') || '');
            if (/(voice|audio|mic|语音|听写|dictat)/i.test(label)) continue;
            if (/(send|stop|发送|停止|中止)/i.test(label)) return el;
          }
          return null;
        },
        lastMessage: () => lastOf(document.querySelectorAll('[data-message-author-role="assistant"]')),
      },
      {
        id: 'claude',
        test: (host) => hostMatches(/(^|\.)claude\.ai$/, host),
        input: () => (window.UniversalInsert && UniversalInsert.resolveEditor
            ? UniversalInsert.resolveEditor(document.getElementById('promptvault-panel-host'))
            : null) ||
          document.querySelector('div[contenteditable="true"].ProseMirror') ||
          document.querySelector('div[contenteditable="true"]'),
        send: () => document.querySelector('button[aria-label*="Send"]'),
        stop: () => document.querySelector('button[aria-label*="Stop"]'),
        lastMessage: () => lastOf(document.querySelectorAll('[data-is-streaming], .font-claude-message')),
      },
      {
        id: 'gemini',
        test: (host) => hostMatches(/(^|\.)gemini\.google\.com$/, host),
        input: () => (window.UniversalInsert && UniversalInsert.resolveEditor
            ? UniversalInsert.resolveEditor(document.getElementById('promptvault-panel-host'))
            : null) ||
          document.querySelector('div[contenteditable="true"][role="textbox"]') ||
          document.querySelector('textarea[aria-label*="prompt" i]') ||
          document.querySelector('div.ql-editor[contenteditable="true"]'),
        send: () => geminiSendButton(),
        stop: () => geminiStopButton(),
        composer: () => geminiStopButton() || geminiSendButton(),
        lastMessage: () => lastOf(document.querySelectorAll(
          'model-response, message-content, [data-testid*="response"], .response-container'
        )),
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
      skipWait: false,   // set by the panel's "next now" button
      stepIndex: 0,
      stepTotal: 0,
      adapterId: 'generic',
      phase: '',
      phaseStartedAt: 0,
      timeoutMs: 0,
    };

    function isEditableEmpty(el) {
      if (!el) return true;
      if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') return !el.value.trim();
      return !String(el.innerText || el.textContent || '').trim();
    }

    async function insertStep(adapter, text) {
      // skipAutoSend: the runner sends explicitly, otherwise the global opt-in
      // would fire a send as well and the prompt would go out twice.
      const attempt = () => {
        const input = adapter.input();
        if (!input) return false;
        try {
          input.focus();
        } catch (e) { /* ignore */ }
        // Target the editor explicitly: the panel button is the focused element
        // when the run starts, and insertText() would start from that instead.
        if (typeof UniversalInsert.insertTextInto === 'function') {
          return Boolean(UniversalInsert.insertTextInto(input, text, { skipAutoSend: true }));
        }
        return Boolean(UniversalInsert.insertText(text, { skipAutoSend: true }));
      };

      const waitForText = async () => {
        // React may settle asynchronously; give it up to a second
        for (let i = 0; i < 20; i += 1) {
          if (!isEditableEmpty(adapter.input())) return true;
          await sleep(50);
        }
        return false;
      };

      // Always give the editor a moment: some of them render a tick later even
      // when the write itself was rejected.
      attempt();
      if (await waitForText()) return true;

      // Editors occasionally swallow the first write (selection lost to the
      // panel button) — one clean retry, then give up instead of sending.
      attempt();
      if (await waitForText()) return true;
      return false;
    }

    function pressEnter(el) {
      const opts = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
      el.dispatchEvent(new KeyboardEvent('keydown', opts));
      el.dispatchEvent(new KeyboardEvent('keypress', opts));
      el.dispatchEvent(new KeyboardEvent('keyup', opts));
    }

    // ---- composer button: the most reliable signal on ChatGPT ----
    // While generating, the composer button *becomes* the stop button (same
    // element, different icon/label). Watching that one button is far more
    // robust than hunting for a separate "stop" node, which no longer exists.
    const STOP_LABEL = /(stop|停止|中止|终止)/i;
    const SEND_LABEL = /(send|发送)/i;

    function composerButtonNode(adapter) {
      if (!adapter.composer) return null;
      try {
        return adapter.composer();
      } catch (e) {
        return null;
      }
    }

    function isButtonDisabled(el) {
      return Boolean(el.disabled) || el.getAttribute('aria-disabled') === 'true';
    }

    /**
     * 'send' (idle, sendable) | 'stop' (generating) | 'none' (no composer
     * button at all — ChatGPT shows the mic button once the box is empty).
     * A "send" button that is disabled means the site is still busy.
     */
    function composerState(adapter) {
      const el = composerButtonNode(adapter);
      if (!el) return 'none';
      const probe = `${el.getAttribute('aria-label') || el.title || ''} ${el.getAttribute('data-testid') || ''}`;
      if (STOP_LABEL.test(probe)) return 'stop';
      if (SEND_LABEL.test(probe)) return isButtonDisabled(el) ? 'stop' : 'send';

      // Unreadable label: fall back to the site's separate stop button, then to
      // the disabled state of the composer button itself.
      if (adapter.stop && adapter.stop()) return 'stop';
      return isButtonDisabled(el) ? 'stop' : 'send';
    }

    function clickComposer(adapter) {
      const el = composerButtonNode(adapter);
      if (!el || isButtonDisabled(el)) return false;
      // Only click when the button really means "send"; an empty composer shows
      // the mic button, and clicking that opens voice input instead.
      if (composerState(adapter) !== 'send') return false;
      el.click();
      return true;
    }

    /** Poll until the composer button reaches `want`. 'skipped' when the user asks. */
    async function waitForComposer(adapter, want, timeoutMs) {
      const startedAt = Date.now();
      while (Date.now() - startedAt < timeoutMs) {
        if (state.aborted) return 'aborted';
        if (state.skipWait) {
          state.skipWait = false;
          return 'skipped';
        }
        if (composerState(adapter) === want) return 'ok';
        await sleep(POLL_MS);
      }
      return 'timeout';
    }

    /** Has the composer been submitted? Either "generating" started or it emptied. */
    async function leftComposer(adapter, timeoutMs) {
      const startedAt = Date.now();
      while (Date.now() - startedAt < timeoutMs) {
        await sleep(120);
        if (adapter.stop && adapter.stop()) return true;
        if (isEditableEmpty(adapter.input())) return true;
      }
      return false;
    }

    /**
     * Send the current composer content.
     *
     * ChatGPT path: wait for the button to read "send", click it, then wait for
     * it to flip to "stop" — that flip is the proof the message went out.
     * Other sites: poll a send button / press Enter, then confirm by the legacy
     * signals (generating started, or the composer emptied).
     */
    async function sendStep(adapter, opts) {
      // Nothing in the composer means the insert did not land: never click
      // anything at that point (a blind click hits the mic button).
      if (adapter.composer && isEditableEmpty(adapter.input())) return false;

      if (adapter.composer) {
        const ready = await waitForComposer(adapter, 'send', opts.sendReadyMs || 3000);
        if (ready === 'aborted') return false;

        let clicked = clickComposer(adapter);
        if (!clicked && window.UniversalInsert && typeof UniversalInsert.sendWhenReady === 'function') {
          clicked = await UniversalInsert.sendWhenReady(2000, 100);
        }

        let started = await waitForComposer(adapter, 'stop', opts.startMs || 8000);
        if (started === 'ok') return true;

        // A very fast answer can already be back to "send"; an emptied composer
        // still proves the message was submitted.
        if (isEditableEmpty(adapter.input())) return true;

        // React occasionally drops the first click — try once more.
        clickComposer(adapter);
        started = await waitForComposer(adapter, 'stop', opts.retryStartMs || 6000);
        if (started === 'ok') return true;
        if (isEditableEmpty(adapter.input())) return true;

        // Last resort: submit with Enter (some builds only react to the key)
        const input = adapter.input();
        if (input) pressEnter(input);
        return leftComposer(adapter, 2000);
      }

      const clickOnce = () => {
        const btn = (adapter.send ? adapter.send() : null) ||
          (window.UniversalInsert && UniversalInsert.findSendButton
            ? UniversalInsert.findSendButton()
            : null);
        if (!btn || isButtonDisabled(btn)) return false;
        btn.click();
        return true;
      };

      let clicked = false;
      if (window.UniversalInsert && typeof UniversalInsert.sendWhenReady === 'function') {
        clicked = await UniversalInsert.sendWhenReady(2500, 100);
      }
      if (!clicked) clicked = clickOnce();

      // Fallback: Enter key on the composer (some editors only submit that way)
      if (!clicked) {
        const input = adapter.input();
        if (input) pressEnter(input);
      }

      if (await leftComposer(adapter, 3000)) return true;

      if (window.UniversalInsert && typeof UniversalInsert.sendWhenReady === 'function') {
        await UniversalInsert.sendWhenReady(1500, 100);
      } else {
        clickOnce();
      }
      return leftComposer(adapter, 3000);
    }

    /** Wait until the user sends the step manually (auto-send off). */
    async function waitForManualSend(adapter, opts) {
      if (adapter.composer) {
        // The user presses send → the button flips to "stop"
        const started = await waitForComposer(adapter, 'stop', opts.stepTimeoutMs);
        return started === 'ok';
      }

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
     * Text-quiescence fallback, used only when the site gives us no composer
     * state to watch.
     */
    async function waitForTextReply(adapter, opts) {
      const t0 = Date.now();
      const startText = snapshot(adapter.lastMessage());
      let lastText = startText;
      let lastChange = Date.now();
      let sawStop = false;
      let sawProgress = false;

      while (Date.now() - t0 < opts.stepTimeoutMs) {
        if (state.aborted) return 'aborted';
        if (state.skipWait) {
          state.skipWait = false;
          return 'done';
        }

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
     * Wait for the current answer to finish.
     * ChatGPT: the composer button returning to "send" is the signal.
     */
    async function waitForFinish(adapter, opts) {
      if (!adapter.composer) return waitForTextReply(adapter, opts);

      const startedAt = Date.now();
      let idlePolls = 0;

      while (Date.now() - startedAt < opts.stepTimeoutMs) {
        if (state.aborted) return 'aborted';
        if (state.skipWait) {
          state.skipWait = false;
          return 'done';
        }

        // "stop" means still generating. Anything else — the send button back,
        // or the mic button because the composer is empty — means it finished.
        if (composerState(adapter) === 'stop') {
          idlePolls = 0;
        } else {
          idlePolls += 1;
          if (idlePolls >= 2) {
            await sleep(opts.finishBufferMs || 120);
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
        // Every emitted phase is a sign of life; the panel uses this timestamp
        // for its stuck-run watchdog and its countdown.
        state.phaseStartedAt = Date.now();
        state.phase = payload.phase || (payload.type === 'step' ? state.phase : state.phase);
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
      state.phaseStartedAt = Date.now();
      state.timeoutMs = opts.stepTimeoutMs;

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

          // Try the send button when the user allowed it; when no usable button
          // exists (or auto-send is off) fall back to waiting for the user
          // instead of failing the whole run.
          let sent = false;
          if (opts.autoSend) {
            emit({ type: 'step', index: i, total: steps.length, phase: 'send' });
            sent = await sendStep(adapter, opts);
          }
          if (!sent) {
            if (state.aborted) break;
            emit({ type: 'step', index: i, total: steps.length, phase: 'manual-send' });
            sent = await waitForManualSend(adapter, opts);
            if (!sent) {
              failed = true;
              emit({ type: 'error', index: i, message: 'send-failed' });
              break;
            }
          }

          if (opts.waitForReply) {
            emit({ type: 'step', index: i, total: steps.length, phase: 'wait' });
            const result = await waitForFinish(adapter, opts);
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
      state.skipWait = false;
    }

    /** Don't wait for the answer any more: move to the next step immediately. */
    function skipWait() {
      if (state.running) state.skipWait = true;
    }

    return {
      run,
      pause,
      resume,
      stop,
      skipWait,
      isRunning: () => state.running,
      isPaused: () => state.paused,
      current: () => ({ index: state.stepIndex, total: state.stepTotal }),
      adapterId: () => state.adapterId,
      // Escape hatch for a run that is wedged in a wait/pause with no live
      // event. Clearing the flags lets the panel continue without a reload.
      reset: () => {
        state.running = false;
        state.paused = false;
        state.aborted = true;
        state.skipWait = false;
        state.stepIndex = 0;
        state.stepTotal = 0;
        state.phase = '';
        state.phaseStartedAt = 0;
        state.timeoutMs = 0;
      },
      phase: () => ({
        phase: state.phase || '',
        elapsedMs: state.phaseStartedAt ? Date.now() - state.phaseStartedAt : 0,
        timeoutMs: state.timeoutMs || 0,
      }),
    };
  })();
}

// eslint-disable-next-line no-unused-vars
var PromptVaultSeriesRunner = window.PromptVaultSeriesRunner;
