/**
 * PromptVault Insert Panel
 *
 * A floating ball + panel inside the page. Pick a series, press start, and the
 * runner drives it step by step (insert → send → wait → next).
 *
 * Kept in a Shadow DOM: site CSS (ChatGPT, Claude, …) is aggressive and would
 * otherwise wreck the panel.
 */
if (typeof window.PromptVaultPanel === 'undefined' && window.top === window.self) {
  window.PromptVaultPanel = (() => {
    const VAR_RE = /\{\{\s*([^{}]+?)\s*\}\}/g;
    const CHATGPT_RE = /(^|\.)chatgpt\.com$|(^|\.)chat\.openai\.com$/;
    const canAutoSend = CHATGPT_RE.test(location.hostname || '');

    const STR = {
      zh: {
        title: '系列',
        empty: '执行列表是空的',
        emptyHint: '在扩展的「系列」页点「＋ 执行列表」，加入后才会显示在这里',
        autoSend: '自动发送',
        waitReply: '等回复完成再发下一条',
        manualNote: '此站点只能手动：插入后自己点发送，回复完成会自动进入下一步',
        start: '开始执行',
        pause: '暂停',
        resume: '继续',
        stop: '停止',
        steps: '{0} 步',
        varsWarn: '{0} 处变量没有存过值，会按留空处理',
        progress: '步骤 {0}/{1}',
        phaseInsert: '插入中…',
        phaseSend: '发送中…',
        phaseManual: '已插入，请点发送',
        phaseWait: '等待回复完成…',
        phasePause: '准备下一步…',
        startRun: '准备中…',
        stepDone: '这一步完成',
        done: '系列已完成',
        stopped: '已停止',
        errInsert: '插入失败，已暂停',
        errSend: '没能发送出去，已暂停',
        errTimeout: '等待超时，已暂停',
        scratch: '临时清单',
        scratchNew: '＋ 临时',
        scratchEmpty: '清单是空的',
        scratchEmptyHint: '点下面的「＋ 添加一条」，直接写这一条要发的内容',
        scratchRowPlaceholder: '这一条要发的内容…',
        scratchNewRow: '＋ 添加一条',
        scratchList: '执行清单',
        scratchBack: '返回',
        scratchDone: '临时清单已完成（已清空）',
      },
      en: {
        title: 'Series',
        empty: 'Your run list is empty',
        emptyHint: 'In the extension, open Series and press "+ Run list" — only those show up here',
        autoSend: 'Send automatically',
        waitReply: 'Wait for the reply, then next',
        manualNote: 'Manual on this site: press send yourself, the next step starts when the reply finishes',
        start: 'Start',
        pause: 'Pause',
        resume: 'Resume',
        stop: 'Stop',
        steps: '{0} steps',
        varsWarn: '{0} variable(s) have no saved value and will be left blank',
        progress: 'Step {0}/{1}',
        phaseInsert: 'Inserting…',
        phaseSend: 'Sending…',
        phaseManual: 'Inserted — press send',
        phaseWait: 'Waiting for the reply…',
        phasePause: 'Preparing next step…',
        startRun: 'Starting…',
        stepDone: 'Step done',
        done: 'Series finished',
        stopped: 'Stopped',
        errInsert: 'Insert failed — paused',
        errSend: 'Could not send — paused',
        errTimeout: 'Timed out — paused',
        scratch: 'Scratch list',
        scratchNew: '+ Scratch',
        scratchEmpty: 'Nothing here yet',
        scratchEmptyHint: 'Press "+ Add a line" below and type what to send',
        scratchRowPlaceholder: 'What this step should send…',
        scratchNewRow: '+ Add a line',
        scratchList: 'Run list',
        scratchBack: 'Back',
        scratchDone: 'Scratch list finished (cleared)',
      },
    };

    const lang = (navigator.language || 'zh').toLowerCase().startsWith('zh') ? 'zh' : 'en';
    const T = (key, ...args) => {
      let text = (STR[lang] && STR[lang][key]) || STR.zh[key] || key;
      args.forEach((arg, i) => {
        text = text.replace(new RegExp('\\{' + i + '\\}', 'g'), String(arg));
      });
      return text;
    };

    const escapeHtml = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));

    const state = {
      view: 'list',        // list | run
      series: [],
      prompts: new Map(),
      picked: '',
      scratch: [],         // temporary list: [{ promptId } | { text }]
      scratchQuery: '',
      runKind: 'series',   // 'series' | 'scratch'
      runTitle: '',
      autoSend: canAutoSend,
      waitReply: true,
      position: { right: 18, bottom: 96 },
      status: '',
      progress: '',
      canPause: false,
      paused: false,
    };

    let host = null;
    let root = null;
    let panel = null;
    let body = null;
    let foot = null;

    const STYLE = `
      :host { all: initial; }
      * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
      .pv-ball {
        position: fixed; z-index: 2147483000; width: 40px; height: 40px;
        border-radius: 50%; background: #111; color: #fff; display: flex;
        align-items: center; justify-content: center; cursor: pointer;
        box-shadow: 0 6px 20px rgba(0,0,0,.28); font-size: 16px; user-select: none;
        transition: transform .15s ease;
      }
      .pv-ball:hover { transform: scale(1.06); }
      .pv-panel {
        position: fixed; z-index: 2147483001; width: 300px; max-height: 70vh;
        display: flex; flex-direction: column; background: #fff; color: #111;
        border: 1px solid #e2e2e2; border-radius: 12px; overflow: hidden;
        box-shadow: 0 12px 40px rgba(0,0,0,.22);
      }
      .pv-panel.hidden { display: none; }
      .pv-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 10px 12px; border-bottom: 1px solid #eee; font-size: 13px; font-weight: 600;
      }
      .pv-x { border: none; background: none; font-size: 18px; line-height: 1; cursor: pointer; color: #888; }
      .pv-body { padding: 8px; overflow-y: auto; }
      .pv-row {
        display: flex; width: 100%; align-items: center; justify-content: space-between;
        gap: 8px; padding: 8px 10px; margin-bottom: 6px; border: 1px solid #e6e6e6;
        border-radius: 8px; background: #fff; font-size: 12px; text-align: left;
        cursor: pointer; color: #111;
      }
      .pv-row:hover { border-color: #111; }
      .pv-row.is-picked { border-color: #111; box-shadow: inset 0 0 0 1px #111; }
      .pv-row span { color: #888; flex-shrink: 0; }
      .pv-empty { padding: 12px 4px; font-size: 12px; color: #999; line-height: 1.5; }
      .pv-empty span { display: block; margin-top: 6px; font-size: 11px; color: #aaa; }
      .pv-scratch-row { cursor: default; align-items: center; }
      .pv-mini {
        border: 1px solid #ddd; background: #fff; color: #111; border-radius: 6px;
        font-size: 11px; padding: 2px 7px; cursor: pointer; font-family: inherit;
      }
      .pv-mini:hover { border-color: #111; }
      .pv-sub { margin: 8px 0 4px; font-size: 10px; color: #999; }
      .pv-slist { max-height: 150px; overflow-y: auto; }
      .pv-srow {
        display: flex; align-items: flex-start; gap: 4px; padding: 3px 4px;
        border: 1px solid #eee; border-radius: 6px; margin-bottom: 4px; font-size: 11px;
      }
      .pv-srow-idx { width: 14px; text-align: center; color: #999; flex-shrink: 0; padding-top: 4px; }
      .pv-srow-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding-top: 3px; }
      .pv-srow-edit {
        flex: 1; min-width: 0; min-height: 34px; padding: 3px 4px; border: none;
        background: transparent; color: inherit; resize: none; overflow: hidden;
        font-family: inherit; font-size: 11px; line-height: 1.45;
      }
      .pv-srow-edit:focus { outline: none; }
      .pv-srow-tools { display: flex; align-items: center; gap: 2px; padding-top: 2px; }
      .pv-run-title { font-size: 11px; color: #888; margin-bottom: 4px; }
      .pv-foot { border-top: 1px solid #eee; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; }
      .pv-opt { display: flex; align-items: center; gap: 6px; font-size: 12px; color: #444; }
      .pv-opt input { margin: 0; }
      .pv-opt.is-off { color: #aaa; }
      .pv-note { font-size: 11px; color: #a26a00; line-height: 1.4; }
      .pv-warn { font-size: 11px; color: #a26a00; line-height: 1.4; }
      .pv-actions { display: flex; gap: 8px; }
      .pv-btn {
        flex: 1; padding: 8px 10px; border-radius: 8px; border: 1px solid #ddd;
        background: #fff; color: #111; font-size: 12px; font-weight: 600; cursor: pointer;
      }
      .pv-btn:hover { border-color: #111; }
      .pv-btn.primary { background: #111; border-color: #111; color: #fff; }
      .pv-btn:disabled { opacity: .45; cursor: default; }
      .pv-status { font-size: 12px; color: #333; line-height: 1.5; }
      .pv-progress { font-size: 11px; color: #888; }
      @media (prefers-color-scheme: dark) {
        .pv-panel { background: #1b1b1b; color: #f2f2f2; border-color: #333; }
        .pv-head, .pv-foot { border-color: #2c2c2c; }
        .pv-row { background: #1b1b1b; color: #f2f2f2; border-color: #333; }
        .pv-row span, .pv-progress, .pv-empty { color: #9a9a9a; }
        .pv-btn { background: #232323; color: #f2f2f2; border-color: #3a3a3a; }
        .pv-btn.primary { background: #f2f2f2; color: #111; border-color: #f2f2f2; }
        .pv-status { color: #ddd; }
        .pv-mini { background: #232323; color: #f2f2f2; border-color: #3a3a3a; }
        .pv-srow { border-color: #2c2c2c; }
      }
    `;

    function el(tag, className, html) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (html != null) node.innerHTML = html;
      return node;
    }

    async function loadData() {
      const [seriesList, prompts, scratch] = await Promise.all([
        Storage.getSeries(),
        Storage.getPrompts(),
        Storage.getScratchRun(),
      ]);
      // Only series explicitly added to the run list live in this panel
      state.series = seriesList.filter(s => s.inRunList && (s.steps || []).length);
      state.prompts = new Map(prompts.map(p => [p.id, p]));
      state.scratch = scratch;
    }

    function resolveContent(prompt) {
      const values = prompt.__values || {};
      return String(prompt.content || '').replace(VAR_RE, (match, name) => {
        const key = String(name).trim();
        return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : '';
      });
    }

    function missingVarCount(prompts) {
      let missing = 0;
      prompts.forEach(prompt => {
        const values = prompt.__values || {};
        const names = new Set();
        let m;
        VAR_RE.lastIndex = 0;
        while ((m = VAR_RE.exec(String(prompt.content || ''))) !== null) names.add(m[1].trim());
        names.forEach(name => {
          if (!Object.prototype.hasOwnProperty.call(values, name)) missing += 1;
        });
      });
      return missing;
    }

    function renderList() {
      state.view = 'list';

      // A filled scratch list always sits on top — it is one tap away from use
      const scratchRow = state.scratch.length
        ? `<div class="pv-row pv-scratch-row">
             <b>${escapeHtml(T('scratch'))} · ${state.scratch.length}</b>
             <button class="pv-mini" data-action="scratch-run-saved">${escapeHtml(T('start'))}</button>
           </div>`
        : '';

      const rows = state.series.length
        ? state.series.map(series => `
            <button class="pv-row${series.id === state.picked ? ' is-picked' : ''}"
                    data-action="pick" data-id="${escapeHtml(series.id)}">
              <b>${escapeHtml(series.name)}</b>
              <span>${escapeHtml(T('steps', (series.steps || []).length))}</span>
            </button>`).join('')
        : `<div class="pv-empty">${escapeHtml(T('empty'))}<span>${escapeHtml(T('emptyHint'))}</span></div>`;

      body.innerHTML = scratchRow + rows;

      const picked = state.series.find(s => s.id === state.picked);
      let warn = '';
      if (picked) {
        const prompts = (picked.steps || []).map(ids => state.prompts.get(ids[0])).filter(Boolean);
        const missing = missingVarCount(prompts);
        if (missing > 0) {
          warn = `<div class="pv-warn">${escapeHtml(T('varsWarn', missing))}</div>`;
        }
      }

      foot.innerHTML = `
        <label class="pv-opt${canAutoSend ? '' : ' is-off'}">
          <input type="checkbox" data-action="opt-autosend" ${state.autoSend ? 'checked' : ''} ${canAutoSend ? '' : 'disabled'}>
          ${escapeHtml(T('autoSend'))}
        </label>
        <label class="pv-opt">
          <input type="checkbox" data-action="opt-wait" ${state.waitReply ? 'checked' : ''}>
          ${escapeHtml(T('waitReply'))}
        </label>
        ${canAutoSend ? '' : `<div class="pv-note">${escapeHtml(T('manualNote'))}</div>`}
        ${warn}
        <div class="pv-actions">
          <button class="pv-btn" data-action="scratch-open">${escapeHtml(T('scratchNew'))}</button>
          <button class="pv-btn primary" data-action="start" ${state.picked ? '' : 'disabled'}>${escapeHtml(T('start'))}</button>
        </div>`;
    }

    /** The temporary list: hand-written lines, edited in place. */
    function renderScratch() {
      state.view = 'scratch';

      const tools = (index) => `
        <span class="pv-srow-tools">
          <button class="pv-mini" data-action="scratch-up" data-index="${index}">↑</button>
          <button class="pv-mini" data-action="scratch-down" data-index="${index}">↓</button>
          <button class="pv-mini" data-action="scratch-remove" data-index="${index}">×</button>
        </span>`;

      const rows = state.scratch.length
        ? state.scratch.map((item, index) => {
            if (typeof item.text === 'string') {
              return `<div class="pv-srow">
                <span class="pv-srow-idx">${index + 1}</span>
                <textarea class="pv-srow-edit" rows="2" data-text-index="${index}"
                          placeholder="${escapeHtml(T('scratchRowPlaceholder'))}">${escapeHtml(item.text)}</textarea>
                ${tools(index)}
              </div>`;
            }
            const prompt = state.prompts.get(item.promptId);
            const label = prompt ? prompt.title : '—';
            return `<div class="pv-srow">
              <span class="pv-srow-idx">${index + 1}</span>
              <span class="pv-srow-title" title="${escapeHtml(label)}">${escapeHtml(label)}</span>
              ${tools(index)}
            </div>`;
          }).join('')
        : `<div class="pv-empty">${escapeHtml(T('scratchEmpty'))}<span>${escapeHtml(T('scratchEmptyHint'))}</span></div>`;

      body.innerHTML = `
        <div class="pv-sub">${escapeHtml(T('scratchList'))} · ${state.scratch.length}</div>
        <div class="pv-slist">${rows}</div>`;

      foot.innerHTML = `
        <button class="pv-btn" data-action="scratch-new">${escapeHtml(T('scratchNewRow'))}</button>
        <div class="pv-actions">
          <button class="pv-btn" data-action="scratch-back">${escapeHtml(T('scratchBack'))}</button>
          <button class="pv-btn primary" data-action="scratch-start"
                  ${scratchUsable() ? '' : 'disabled'}>${escapeHtml(T('start'))}</button>
        </div>`;

      const listEl = body.querySelector('.pv-slist');
      if (listEl && window.PromptVaultScrollbars) window.PromptVaultScrollbars.attach(listEl).refresh();
      body.querySelectorAll('.pv-srow-edit').forEach(growPanelTextarea);
    }

    function growPanelTextarea(el) {
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = Math.min(120, Math.max(34, el.scrollHeight)) + 'px';
    }

    /** At least one line has content (or a prompt that still exists). */
    function scratchUsable() {
      return state.scratch.some(item => {
        if (typeof item.text === 'string') return Boolean(item.text.trim());
        return Boolean(state.prompts.get(item.promptId));
      });
    }

    function renderRun() {
      state.view = 'run';
      body.innerHTML = `${state.runTitle ? `<div class="pv-run-title">${escapeHtml(state.runTitle)}</div>` : ''}
        <div class="pv-status">${escapeHtml(state.status)}</div>`;
      foot.innerHTML = `
        <div class="pv-progress">${escapeHtml(state.progress)}</div>
        <div class="pv-actions">
          ${state.canPause
            ? `<button class="pv-btn" data-action="toggle-pause">${escapeHtml(state.paused ? T('resume') : T('pause'))}</button>`
            : ''}
          <button class="pv-btn" data-action="stop">${escapeHtml(T('stop'))}</button>
        </div>`;
    }

    function render() {
      if (state.view === 'run') renderRun();
      else if (state.view === 'scratch') renderScratch();
      else renderList();
    }

    function setRunStatus(status, progress) {
      state.view = 'run';
      state.status = status;
      if (progress) state.progress = progress;
      render();
    }

    /** Collect the resolved step contents for a series (first alternative wins). */
    function buildSteps(series) {
      const prompts = [];
      (series.steps || []).forEach(ids => {
        const prompt = state.prompts.get(ids[0]);
        if (prompt) prompts.push(prompt);
      });
      return prompts;
    }

    /** Shared options for series and scratch runs. */
    function runOptions() {
      return {
        autoSend: canAutoSend && state.autoSend,
        waitForReply: state.waitReply,
        settleMs: 1200,
        // image generation can take minutes
        stepTimeoutMs: 180000,
      };
    }

    /** Fill {{variables}} from what this prompt remembered (missing → blank). */
    function applyVars(content, values) {
      return String(content || '').replace(VAR_RE, (match, name) => {
        const key = String(name).trim();
        return Object.prototype.hasOwnProperty.call(values || {}, key) ? values[key] : '';
      });
    }

    function persistScratch() {
      try {
        Storage.saveScratchRun(state.scratch);
      } catch (err) {
        console.warn('[PromptVault] scratch save failed:', err);
      }
    }

    let scratchSaveTimer = null;
    function persistScratchSoon() {
      if (scratchSaveTimer) clearTimeout(scratchSaveTimer);
      scratchSaveTimer = setTimeout(() => {
        scratchSaveTimer = null;
        persistScratch();
      }, 350);
    }

    /** Run the temporary list (prompts + raw text, no variables in raw text). */
    async function runScratchItems(items) {
      const entries = Array.isArray(items) ? items.slice() : [];
      if (!entries.length) return;

      const prompts = new Map((await Storage.getPrompts()).map(p => [p.id, p]));
      const steps = [];
      for (const entry of entries) {
        if (entry && entry.promptId) {
          const prompt = prompts.get(entry.promptId);
          if (!prompt) continue;
          const values = await Storage.getVariableValues(prompt.id);
          steps.push({ title: prompt.title, content: applyVars(prompt.content, values) });
        } else if (entry && entry.text) {
          steps.push({ title: entry.text.slice(0, 24), content: entry.text });
        }
      }
      if (!steps.length) return;

      state.runKind = 'scratch';
      state.runTitle = T('scratch');
      state.canPause = true;
      state.paused = false;
      panel.classList.remove('hidden');
      setRunStatus(T('startRun'), T('progress', 1, steps.length));

      await window.PromptVaultSeriesRunner.run({
        steps,
        options: runOptions(),
        onEvent: onRunEvent,
      });

      state.canPause = false;
      state.runKind = 'series';
      state.runTitle = '';
    }

    async function startRun() {
      const series = state.series.find(s => s.id === state.picked);
      if (!series) return;

      // Remembered values fill the {{variables}}; unknown ones are left blank
      const prompts = buildSteps(series);
      await Promise.all(prompts.map(async prompt => {
        prompt.__values = await Storage.getVariableValues(prompt.id);
      }));

      const steps = prompts.map(prompt => ({ title: prompt.title, content: resolveContent(prompt) }));
      if (!steps.length) return;

      state.runKind = 'series';
      state.runTitle = series.name;
      state.canPause = true;
      state.paused = false;
      setRunStatus(T('startRun'), T('progress', 1, steps.length));

      const result = await window.PromptVaultSeriesRunner.run({
        steps,
        options: runOptions(),
        onEvent: onRunEvent,
      });

      state.canPause = false;
      state.runTitle = '';
      if (!result.ok && result.reason === 'busy') {
        setRunStatus(T('errInsert'), '');
      }
    }

    function onRunEvent(event) {
      const index = typeof event.index === 'number' ? event.index : 0;
      const total = event.total || 0;
      const progress = total ? T('progress', Math.min(index + 1, total), total) : '';

      switch (event.type) {
        case 'start':
          setRunStatus(T('startRun'), progress);
          break;
        case 'step': {
          const phase = {
            insert: T('phaseInsert'),
            send: T('phaseSend'),
            'manual-send': T('phaseManual'),
            wait: T('phaseWait'),
            pause: T('phasePause'),
          }[event.phase] || '';
          setRunStatus(phase, progress);
          break;
        }
        case 'step-done':
          setRunStatus(T('stepDone'), progress);
          break;
        case 'done':
          state.canPause = false;
          // A scratch list is used once: clear it so the next run starts fresh
          if (state.runKind === 'scratch') {
            state.scratch = [];
            Storage.clearScratchRun();
            setRunStatus(T('scratchDone'), '');
          } else {
            setRunStatus(T('done'), '');
          }
          break;
        case 'stopped':
          state.canPause = false;
          setRunStatus(T('stopped'), '');
          break;
        case 'error': {
          state.canPause = false;
          const message = {
            'insert-failed': T('errInsert'),
            'send-failed': T('errSend'),
            timeout: T('errTimeout'),
          }[event.message] || String(event.message || '');
          setRunStatus(message, progress);
          break;
        }
        default:
          break;
      }
    }

    function onAction(action, target) {
      const runner = window.PromptVaultSeriesRunner;

      if (action === 'pick') {
        state.picked = target.dataset.id;
        render();
        return;
      }
      if (action === 'opt-autosend') {
        state.autoSend = Boolean(target.checked);
        saveOptions();
        return;
      }
      if (action === 'opt-wait') {
        state.waitReply = Boolean(target.checked);
        saveOptions();
        return;
      }
      if (action === 'start') {
        if (runner && !runner.isRunning()) startRun();
        return;
      }

      // ---- scratch list ----
      if (action === 'scratch-open') {
        if (runner && runner.isRunning()) return;
        panel.classList.remove('hidden');
        loadData().then(() => renderScratch());
        return;
      }
      if (action === 'scratch-back') {
        loadData().then(() => renderList());
        return;
      }
      if (action === 'scratch-new') {
        state.scratch.push({ text: '' });
        persistScratch();
        renderScratch();
        // Focus the row that was just added
        const inputs = body.querySelectorAll('.pv-srow-edit');
        const last = inputs[inputs.length - 1];
        if (last) {
          last.focus();
          last.scrollIntoView({ block: 'nearest' });
        }
        return;
      }
      if (action === 'scratch-remove') {
        state.scratch.splice(Number(target.dataset.index), 1);
        persistScratch();
        renderScratch();
        return;
      }
      if (action === 'scratch-up' || action === 'scratch-down') {
        const i = Number(target.dataset.index);
        const j = action === 'scratch-up' ? i - 1 : i + 1;
        if (i < 0 || j < 0 || j >= state.scratch.length) return;
        const moved = state.scratch[i];
        state.scratch[i] = state.scratch[j];
        state.scratch[j] = moved;
        persistScratch();
        renderScratch();
        return;
      }
      if (action === 'scratch-clear') {
        state.scratch = [];
        persistScratch();
        renderScratch();
        return;
      }
      if (action === 'scratch-start' || action === 'scratch-run-saved') {
        if (runner && !runner.isRunning()) runScratchItems(state.scratch);
        return;
      }
      if (action === 'toggle-pause') {
        if (!runner) return;
        if (runner.isPaused()) {
          runner.resume();
          state.paused = false;
        } else {
          runner.pause();
          state.paused = true;
        }
        render();
        return;
      }
      if (action === 'stop') {
        if (runner) runner.stop();
        return;
      }
      if (action === 'close') {
        panel.classList.add('hidden');
        return;
      }
      if (action === 'open') {
        const wasHidden = panel.classList.contains('hidden');
        panel.classList.toggle('hidden');
        // Reopening after a finished run should land on the list, not the
        // stale progress screen — and the series may have changed since.
        const idle = !runner || !runner.isRunning();
        if (wasHidden && idle) {
          loadData().then(() => {
            state.view = 'list';
            render();
          });
        }
      }
    }

    function saveOptions() {
      Storage.saveSettings({
        insertPanel: {
          autoSend: state.autoSend,
          waitReply: state.waitReply,
          right: state.position.right,
          bottom: state.position.bottom,
        },
      });
    }

    function applyPosition() {
      const ball = root.querySelector('.pv-ball');
      if (!ball) return;
      ball.style.right = state.position.right + 'px';
      ball.style.bottom = state.position.bottom + 'px';
      placePanel();
    }

    function placePanel() {
      if (!panel) return;
      panel.style.right = state.position.right + 'px';
      // open above the ball when there is room
      const spaceBelow = window.innerHeight - state.position.bottom;
      if (spaceBelow < 380) {
        panel.style.bottom = (state.position.bottom + 52) + 'px';
        panel.style.top = 'auto';
      } else {
        panel.style.top = Math.max(12, window.innerHeight - state.position.bottom - 52 - 380) + 'px';
        panel.style.bottom = 'auto';
      }
    }

    function makeDraggable(ball) {
      let startX = 0;
      let startY = 0;
      let moved = false;
      let dragging = false;

      ball.addEventListener('pointerdown', (e) => {
        dragging = true;
        moved = false;
        startX = e.clientX;
        startY = e.clientY;
        ball.setPointerCapture(e.pointerId);
      });

      ball.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (!moved && Math.abs(dx) + Math.abs(dy) < 5) return;
        moved = true;
        state.position.right = Math.max(8, state.position.right - dx);
        state.position.bottom = Math.max(8, state.position.bottom - dy);
        startX = e.clientX;
        startY = e.clientY;
        applyPosition();
      });

      ball.addEventListener('pointerup', (e) => {
        dragging = false;
        try { ball.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        if (moved) {
          saveOptions();
          return;
        }
        onAction('open');
      });
    }

    async function mount() {
      if (host) return;
      host = document.createElement('div');
      host.id = 'promptvault-panel-host';
      host.style.all = 'initial';
      root = host.attachShadow({ mode: 'open' });

      const style = document.createElement('style');
      style.textContent = STYLE;

      const ball = el('div', 'pv-ball', '▶');
      ball.setAttribute('role', 'button');
      ball.title = T('title');

      panel = el('div', 'pv-panel hidden');
      panel.innerHTML = `
        <div class="pv-head"><span>${escapeHtml(T('title'))}</span>
          <button class="pv-x" data-action="close">&times;</button></div>`;

      body = el('div', 'pv-body');
      foot = el('div', 'pv-foot');
      panel.appendChild(body);
      panel.appendChild(foot);

      root.appendChild(style);
      root.appendChild(panel);
      root.appendChild(ball);
      document.documentElement.appendChild(host);

      root.addEventListener('click', (e) => {
        const target = e.target.closest('[data-action]');
        if (!target) return;
        // Checkboxes are handled by `change`, otherwise the state flips twice
        if (target.tagName === 'INPUT') return;
        e.preventDefault();
        onAction(target.dataset.action, target);
      });
      root.addEventListener('change', (e) => {
        const target = e.target.closest('[data-action]');
        if (!target) return;
        if (target.dataset.action === 'opt-autosend' || target.dataset.action === 'opt-wait') {
          onAction(target.dataset.action, target);
        }
      });

      // Editing a scratch line writes straight back to storage (debounced)
      root.addEventListener('input', (e) => {
        const area = e.target.closest('.pv-srow-edit');
        if (!area) return;
        const index = Number(area.dataset.textIndex);
        if (!Number.isInteger(index) || !state.scratch[index]) return;
        state.scratch[index].text = area.value;
        growPanelTextarea(area);
        persistScratchSoon();
      });

      makeDraggable(ball);
      applyPosition();

      const settings = await Storage.getSettings();
      const saved = settings && settings.insertPanel;
      if (saved) {
        state.autoSend = canAutoSend ? saved.autoSend !== false : false;
        state.waitReply = saved.waitReply !== false;
        if (typeof saved.right === 'number') state.position.right = saved.right;
        if (typeof saved.bottom === 'number') state.position.bottom = saved.bottom;
        applyPosition();
      }

      await loadData();
      render();
    }

    // The popup's "Run on page" button asks us to start the scratch list
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((message, sender, respond) => {
        if (!message || message.action !== 'runScratch') return;
        (async () => {
          if (!host) await mount();
          const items = await Storage.getScratchRun();
          if (!items.length) {
            respond({ ok: false, reason: 'empty' });
            return;
          }
          const runner = window.PromptVaultSeriesRunner;
          if (runner && runner.isRunning()) {
            respond({ ok: false, reason: 'busy' });
            return;
          }
          state.scratch = items;
          respond({ ok: true });
          runScratchItems(items);
        })();
        return true;   // async response
      });
    }

    // Keep the run list fresh while the panel is open: adding a series from the
    // popup should show up here without reopening the page.
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local' || !changes.promptvault_data) return;
        const runner = window.PromptVaultSeriesRunner;
        if (runner && runner.isRunning()) return;
        loadData().then(() => {
          if (panel && !panel.classList.contains('hidden') && state.view === 'list') render();
        });
      });
    }

    document.addEventListener('keydown', (e) => {
      if (!e.altKey || !e.shiftKey) return;
      // e.code is layout independent: Alt+Shift+S yields "ß" on some layouts
      if (e.code !== 'KeyS' && String(e.key).toLowerCase() !== 's') return;
      e.preventDefault();
      if (!host) mount();
      else onAction('open');
    });

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', mount, { once: true });
    } else {
      mount();
    }

    return { mount, open: () => onAction('open') };
  })();
}

var PromptVaultPanel = window.PromptVaultPanel;
