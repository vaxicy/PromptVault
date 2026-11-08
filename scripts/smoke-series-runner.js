/**
 * Dev-only smoke test for series-runner.js (fake DOM, no browser).
 * Run: node scripts/smoke-series-runner.js
 *
 * It simulates a ChatGPT-like composer so the state machine
 * (insert → send → wait for reply → next) is exercised end to end.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const runnerPath = path.join(__dirname, '..', 'series-runner.js');
const source = fs.readFileSync(runnerPath, 'utf8');

class FakeEl {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this._text = '';
    this.value = '';
    this.disabled = false;
    this.attrs = {};
    this.onClick = null;
    this.dispatched = [];
  }
  get innerText() { return this._text; }
  set innerText(v) { this._text = String(v); }
  get textContent() { return this._text; }
  set textContent(v) { this._text = String(v); }
  focus() {}
  click() { if (this.onClick) this.onClick(); }
  getAttribute(name) { return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null; }
  dispatchEvent(evt) { this.dispatched.push(evt); return true; }
}

function makePage({ answerMs = 260, neverFinish = false, micAfterDone = false } = {}) {
  const page = {
    input: new FakeEl('div'),
    sendBtn: new FakeEl('button'),
    stopBtn: null,
    last: new FakeEl('div'),
    inserts: [],
    sends: 0,
    // ChatGPT swaps in the mic button once the composer is empty
    composerVisible: true,
  };

  page.input.attrs.contenteditable = 'true';

  // ChatGPT's composer button is ONE element that changes label: it reads
  // "send" while idle and "stop" while generating.
  page.sendBtn.attrs['data-testid'] = 'send-button';
  page.sendBtn.attrs['aria-label'] = 'Send message';

  page.sendBtn.onClick = () => {
    page.sends += 1;
    page.input.innerText = '';
    page.stopBtn = new FakeEl('button');       // generation started
    page.stopBtn.attrs['data-testid'] = 'stop-button';
    page.stopBtn.attrs['aria-label'] = 'Stop generating';
    page.sendBtn.attrs['data-testid'] = 'stop-button';
    page.sendBtn.attrs['aria-label'] = 'Stop generating';
    page.last.innerText = '';

    setTimeout(() => { page.last.innerText = 'partial answer'; }, answerMs / 2);
    setTimeout(() => {
      page.last.innerText = 'final answer';
      if (!neverFinish) {
        page.stopBtn = null;                   // generation finished
        if (micAfterDone) {
          page.composerVisible = false;        // empty box → mic button
        } else {
          page.sendBtn.attrs['data-testid'] = 'send-button';
          page.sendBtn.attrs['aria-label'] = 'Send message';
        }
      }
    }, answerMs);
  };

  const doc = {
    querySelector: (sel) => {
      if (sel === '#prompt-textarea') return page.input;
      if (sel.includes('send-button')) return page.composerVisible === false ? null : page.sendBtn;
      if (sel.includes('stop-button')) return page.stopBtn;
      return null;
    },
    querySelectorAll: (sel) => (sel.includes('assistant') && page.last ? [page.last] : []),
  };

  return { page, doc };
}

function runCase({ answerMs, neverFinish, micAfterDone, insertNoop, steps = 2, options = {} }) {
  return new Promise((resolve) => {
    const { page, doc } = makePage({ answerMs, neverFinish, micAfterDone });
    const events = [];
    let inserted = 0;

    const sandbox = {
      console,
      setTimeout,
      clearTimeout,
      KeyboardEvent: class { constructor(type, init) { Object.assign(this, init); this.type = type; } },
      location: { hostname: 'chatgpt.com' },
      document: doc,
      navigator: { language: 'zh-CN' },
      UniversalInsert: {
        insertText: (text) => {
          inserted += 1;
          page.inserts.push(text);
          if (insertNoop) return true;   // claims success, composer stays empty
          page.input.innerText = text;
          // Typing brings the send button back (it is a mic while the box is empty)
          page.composerVisible = true;
          page.sendBtn.attrs['data-testid'] = 'send-button';
          page.sendBtn.attrs['aria-label'] = 'Send message';
          return true;
        },
        findVisibleInput: () => page.input,
      },
    };
    sandbox.window = sandbox;

    vm.createContext(sandbox);
    vm.runInContext(source, sandbox);

    const runner = sandbox.window.PromptVaultSeriesRunner;
    const series = Array.from({ length: steps }, (_, i) => ({ title: `S${i + 1}`, content: `prompt ${i + 1}` }));

    runner.run({
      steps: series,
      options: {
        settleMs: 120,
        stepTimeoutMs: 2000,
        autoSend: true,
        waitForReply: true,
        sendReadyMs: 900,
        startMs: 1500,
        retryStartMs: 800,
        ...options,
      },
      onEvent: (e) => events.push(e),
    }).then((result) => {
      resolve({ page, events, result, inserted, runner });
    });
  });
}

(async () => {
  const results = [];
  const add = (cond, msg) => results.push([cond, msg]);

  // Case 1: two steps, both finish normally
  const a = await runCase({ answerMs: 260 });
  add(a.page.sends === 2, 'sends every step exactly once');
  add(a.page.inserts.length === 2, 'inserts every step exactly once');
  add(a.page.inserts[1] === 'prompt 2', 'inserts in order');
  add(a.events.some(e => e.type === 'done'), 'emits done');
  add(a.events.filter(e => e.type === 'step-done').length === 2, 'emits step-done per step');
  add(a.events.some(e => e.type === 'step' && e.phase === 'wait'), 'waits for the reply');

  // The second insert must happen after the first answer settled
  const firstDoneIndex = a.events.findIndex(e => e.type === 'step-done' && e.index === 0);
  const secondInsertIndex = a.events.findIndex(e => e.type === 'step' && e.index === 1);
  add(firstDoneIndex !== -1 && secondInsertIndex > firstDoneIndex, 'next step starts only after the previous reply');

  // Case 2: never finishes -> timeout error, no second step
  const b = await runCase({ answerMs: 5000, neverFinish: true, options: { stepTimeoutMs: 500 } });
  add(b.page.sends === 1, 'stops after one send when the reply never finishes');
  add(b.events.some(e => e.type === 'error' && e.message === 'timeout'), 'reports a timeout');
  add(!b.events.some(e => e.type === 'done'), 'does not report done on timeout');

  // Case 4: the composer ends up as the mic button (empty box) — still done
  const d = await runCase({ answerMs: 260, micAfterDone: true });
  add(d.page.sends === 2, 'finishes even when the composer turns into the mic button');
  add(d.events.some(e => e.type === 'done'), 'reports done with a mic-only composer');

  // Case 5: insert silently failed -> must not click send (that hit the mic)
  const e = await runCase({ insertNoop: true, steps: 1 });
  add(e.page.sends === 0, 'never clicks send when the composer stayed empty');
  add(e.events.some(ev => ev.type === 'error'), 'reports an error instead of sending');

  // Case 3: autoSend off -> waits for the user, then continues
  const c = await runCase({ answerMs: 260, options: { autoSend: false, waitForReply: false, stepTimeoutMs: 800 } });
  add(c.page.sends === 0, 'does not click send when autoSend is off');
  add(c.events.some(e => e.type === 'error' && e.message === 'send-failed'), 'times out waiting for a manual send');

  let ok = true;
  results.forEach(([cond, msg]) => {
    if (cond) console.log('  ok   - ' + msg);
    else { ok = false; console.log('  FAIL - ' + msg); }
  });
  console.log(ok ? 'ALL SERIES RUNNER CHECKS PASSED' : 'SERIES RUNNER CHECKS FAILED');
  process.exitCode = ok ? 0 : 1;
})();
