/**
 * Popup smoke test (dev only, not packaged).
 *
 *   node scripts/smoke-popup.js
 *
 * Boots the real popup.js inside a fake DOM with seeded data and checks that
 * the list / series tab actually render. It exists because a `let` declared
 * below the first `renderAll()` throws a TDZ error, which left the whole panel
 * blank with nothing in the UI to explain why — a failure mode with zero
 * signal otherwise.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtmlText = (s) => String(s).replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);

/** Just enough DOM for popup.js: elements, classList, textContent/innerHTML. */
function makeEl(tag = 'div') {
  const el = {
    tagName: String(tag).toUpperCase(), nodeType: 1,
    id: '', className: '', value: '',
    placeholder: '', disabled: false, checked: false, selectedIndex: 0,
    options: [], selectedOptions: [], length: 0,
    dataset: {}, style: {}, children: [], parentNode: null, isConnected: true,
    classList: {
      _s: new Set(),
      add(...c) { c.forEach((x) => this._s.add(x)); },
      remove(...c) { c.forEach((x) => this._s.delete(x)); },
      toggle(c, f) {
        const next = f === undefined ? !this._s.has(c) : !!f;
        if (next) this._s.add(c); else this._s.delete(c);
        return next;
      },
      contains(c) { return this._s.has(c); },
    },
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
    appendChild(c) { this.children.push(c); if (c) c.parentNode = this; return c; },
    insertBefore(c) { this.children.push(c); return c; },
    removeChild() {}, remove() {}, replaceChild() {}, replaceWith() {},
    setAttribute() {}, removeAttribute() {}, getAttribute() { return null; },
    querySelector() { return makeEl(); }, querySelectorAll() { return []; },
    closest() { return null; }, contains() { return false; },
    focus() {}, blur() {}, click() {}, scrollIntoView() {}, select() {},
    getBoundingClientRect() { return { top: 0, left: 0, width: 120, height: 24, bottom: 24, right: 120 }; },
    cloneNode() { return makeEl(tag); }, insertAdjacentHTML() {}, after() {}, before() {},
    setSelectionRange() {},
  };

  // escapeHtml() sets textContent and reads innerHTML — mirror that behaviour
  let html = '';
  let text = '';
  Object.defineProperty(el, 'innerHTML', {
    get() { return html; },
    set(v) { html = String(v); },
    configurable: true,
  });
  Object.defineProperty(el, 'textContent', {
    get() { return text; },
    set(v) { text = String(v); html = escapeHtmlText(text); },
    configurable: true,
  });

  return el;
}

function seedData(displayMode, sortMode) {
  return {
    prompts: [
      { id: 'p1', title: '根据风格 生成', content: '第{{数字}}种风格', folder: 'default', tags: [], pinned: false, usageCount: 3, lastUsedAt: 10, createdAt: 1, updatedAt: 1, sortOrder: 0 },
      { id: 'p2', title: '直接生成图', content: '直接生成图片', folder: 'default', tags: [], pinned: false, usageCount: 1, lastUsedAt: 5, createdAt: 1, updatedAt: 1, sortOrder: 1 },
      { id: 'p3', title: '写标题描述', content: '写标题', folder: 'default', tags: [], pinned: false, usageCount: 0, createdAt: 1, updatedAt: 1, sortOrder: 2 },
    ],
    tags: [], trash: [], recentUsage: [],
    // step 2 has two alternatives: the branch case
    series: [{ id: 's1', name: 'homedecor 出图', steps: [['p1'], ['p2', 'p3']], createdAt: 1, updatedAt: 2 }],
    folders: [{ id: 'default', name: 'Default', color: '#808080' }],
    settings: { locale: 'zh', darkMode: false, displayMode, sortMode, groupSortMode: 'folderName', enableTrash: false },
  };
}

function runScenario({ displayMode = 'list', sortMode = 'smart', query = '' }) {
  const byId = new Map();
  const bySelector = new Map();
  const getById = (id) => {
    if (!byId.has(id)) {
      const el = makeEl('div');
      el.id = id;
      byId.set(id, el);
      if (id === 'search-input') el.value = query;
    }
    return byId.get(id);
  };
  const getBySelector = (sel) => {
    if (!bySelector.has(sel)) bySelector.set(sel, makeEl('div'));
    return bySelector.get(sel);
  };

  const document = {
    getElementById: getById,
    querySelector: getBySelector,
    querySelectorAll: () => [],
    createElement: (tag) => makeEl(tag),
    addEventListener() {}, removeEventListener() {},
    body: makeEl('body'), documentElement: makeEl('html'),
    activeElement: null, execCommand() {},
  };

  const store = { promptvault_data: seedData(displayMode, sortMode) };
  const sandbox = {
    console,
    setTimeout, clearTimeout, setInterval, clearInterval,
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    navigator: { clipboard: { writeText: async () => {} }, language: 'zh-CN' },
    CSS: { escape: (s) => String(s).replace(/[^\w-]/g, (c) => '\\' + c) },
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
    Blob: function () {},
    FileReader: function () { this.readAsText = () => {}; },
    MutationObserver: function () { this.observe = () => {}; this.disconnect = () => {}; },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    document,
    alert() {}, confirm() { return false; }, prompt() { return null; },
    chrome: {
      runtime: { id: 'test', getManifest: () => ({ version: '0.0.0' }), sendMessage() {}, onMessage: { addListener() {} } },
      storage: {
        local: {
          get: async (key) => ({ [key]: store[key] }),
          set: async (obj) => { Object.assign(store, obj); },
        },
        onChanged: { addListener() {} },
      },
      tabs: { query: async () => [{ id: 1 }], sendMessage: async () => ({ success: true }) },
      scripting: { executeScript: async () => [{ result: { success: true } }] },
      contextMenus: { create() {}, removeAll() {} },
      action: { setBadgeText() {} },
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;

  vm.createContext(sandbox);
  let failure = null;

  try {
    ['i18n.js', 'pinyin-map.js', 'storage.js', 'popup.js'].forEach((file) => {
      vm.runInContext(read(file), sandbox, { filename: file });
    });
  } catch (err) {
    failure = err;
  }

  return new Promise((resolve) => setTimeout(() => {
    resolve({
      failure,
      listHtml: String(byId.get('prompts-list')?.innerHTML || ''),
      seriesHtml: String(byId.get('series-list')?.innerHTML || ''),
    });
  }, 250));
}

(async () => {
  const results = [];
  const add = (cond, msg) => results.push([Boolean(cond), msg]);

  const list = await runScenario({});
  add(!list.failure, 'list mode boots' + (list.failure ? ' :: ' + list.failure.stack : ''));
  add(list.listHtml.includes('prompt-card'), 'list mode renders cards');
  add(list.listHtml.includes('is-series'), 'list mode marks series cards');
  add(list.listHtml.includes('prompt-card-series'), 'list mode shows the series badge');
  const first = list.listHtml.indexOf('根据风格 生成');
  const second = list.listHtml.indexOf('直接生成图');
  add(first > -1 && second > first, 'list mode keeps series order');
  add(list.seriesHtml.includes('series-card'), 'series tab renders');
  add(list.seriesHtml.includes('data-run-toggle'), 'series card has a run-list toggle');

  // The editor was split into two renderers; a leftover reference to the other
  // list's container would only blow up when the modal opens, so guard it here.
  const src = read('popup.js');
  const stepsFn = src.slice(src.indexOf('function renderSeriesSteps()'), src.indexOf('function renderSeriesAvailable()'));
  add(!stepsFn.includes('availableEl'), 'renderSeriesSteps does not touch the available list');
  add(list.listHtml.includes('2/2 · B'), 'branch alternative gets an A/B badge');
  add(list.seriesHtml.includes('2 步 · 3 条'), 'series card counts steps and prompts');
  add(list.listHtml.includes('series-first') && list.listHtml.includes('series-last'),
    'series block marks its first and last visible step');
  add(list.seriesHtml.includes('>使用</button>'), 'series card shows the "使用" action label');

  const grouped = await runScenario({ displayMode: 'grouped' });
  add(!grouped.failure, 'grouped mode boots' + (grouped.failure ? ' :: ' + grouped.failure.stack : ''));
  add(grouped.listHtml.includes('folder-group'), 'grouped mode renders the folder block');
  add(grouped.listHtml.includes('prompt-card-series'), 'grouped mode shows the series badge');

  const search = await runScenario({ query: 'homedecor' });
  add(!search.failure, 'series search boots' + (search.failure ? ' :: ' + search.failure.stack : ''));
  add(search.listHtml.includes('根据风格 生成') && search.listHtml.includes('直接生成图'),
    'series name search pulls in every step');
  add(search.listHtml.includes('prompt-card-series'), 'search results keep the series badge');

  let ok = true;
  results.forEach(([cond, msg]) => {
    console.log((cond ? '  ok   - ' : '  FAIL - ') + msg);
    if (!cond) ok = false;
  });
  console.log(ok ? 'ALL POPUP SMOKE CHECKS PASSED' : 'SMOKE CHECKS FAILED');
  process.exitCode = ok ? 0 : 1;
})();
