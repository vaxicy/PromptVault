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
    // Stamped into the panel header: if the running copy does not show this,
    // Chrome is loading a different build (store copy, old folder, stale reload).
    const PANEL_BUILD = 'panel-6 (1.4.7)';

    const CHATGPT_HOST_RE = /(chatgpt\.com|chat\.openai\.com|openai\.com)$/i;
    const GEMINI_HOST_RE = /(^|\.)gemini\.google\.com$/i;

    /**
     * Is this a ChatGPT page?
     *
     * The hostname alone is not reliable: the same UI also shows up behind
     * proxies and regional domains, and there the DOM is the only signal.
     * Checked again on every mount, not just once at script load.
     */
    function isChatGptPage() {
      try {
        const host = String(location.hostname || '').toLowerCase();
        if (CHATGPT_HOST_RE.test(host)) return true;
        if (host.includes('chatgpt') || host.includes('openai')) return true;
        // ChatGPT's composer / conversation turns — works on mirrors too
        return Boolean(document.querySelector(
          '#prompt-textarea, [data-message-author-role], [data-testid^="conversation-turn"]'
        ));
      } catch (e) {
        return false;
      }
    }

    function isGeminiPage() {
      try {
        const host = String(location.hostname || '').toLowerCase();
        if (GEMINI_HOST_RE.test(host)) return true;
        if (host.includes('gemini') && host.includes('google')) return true;
        return Boolean(document.querySelector(
          'model-response, message-content, div[contenteditable="true"][role="textbox"]'
        )) && host.includes('google');
      } catch (e) {
        return false;
      }
    }

    function isSupportedPage() {
      return isChatGptPage() || isGeminiPage();
    }

    /** Single source of truth for whether the in-page panel may appear. */
    function isPanelAllowed() {
      const mode = state.automation && state.automation.injectMode;
      if (mode === 'chatgpt') return isChatGptPage();
      if (mode === 'gemini') return isGeminiPage();
      if (mode === 'supported') return isSupportedPage();
      return true;   // 'all' and any legacy value
    }

    let canAutoSend = isSupportedPage();   // used for the auto-send status log

    const STR = {
      zh: {
        title: '系列',
        empty: '执行列表是空的',
        emptyHint: '在扩展的「系列」页点「＋ 执行列表」，加入后才会显示在这里',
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
        phaseWait: '等待回复完成中',
        phasePause: '准备下一步…',
        startRun: '准备中…',
        stepDone: '这一步完成',
        done: '系列已完成',
        stopped: '已停止',
        errInsert: '插入失败，已暂停',
        errSend: '没能发送出去，已暂停',
        errTimeout: '等待超时，已暂停',
        scratch: '临时清单',
        scratchNew: '＋ 新建临时清单',
        scratchEmpty: '清单是空的',
        scratchEmptyHint: '点下面的「＋ 添加一条」，直接写这一条要发的内容',
        scratchRowPlaceholder: '这一条要发的内容…',
        scratchDuplicate: '复制这一条',
        scratchInsert: '插入这一条',
        scratchInsertSend: '插入并发送',
        insertBusy: '正在执行，先停止再插入',
        scratchNewRow: '＋ 添加一条',
        startFromPrefix: '从第',
        startFromSuffix: '条开始',
        scratchList: '执行清单',
        back: '返回',
        clear: '清空',
        deleteScratch: '删除清单',
        scratchRename: '重命名清单',
        scratchRowHint: '点击进入，添加或编辑条目',
        scratchNewHint: '新建一份空清单，可以改名',
        scratchRunHint: '按顺序执行这个清单',
        discardHint: '不保存并返回',
        save: '保存',
        deleteConfirm: '确认删除',
        deleteConfirmHint: '再点一次清空整个清单',
        skip: '立即下一步',
        detail: '详情',
        detailText: '这一条的内容（可编辑）',
        detailOpen: '点开查看全文',
        missing: '（提示词已删除）',
        scratchDone: '临时清单已完成（已清空）',
        scratchDoneKept: '临时清单已完成',
        switchLang: '切换到英文',
        bannerStale: '扩展已更新，当前页面需要刷新后才生效',
        reloadPage: '刷新页面',
        errRunStart: '执行没能启动，请刷新页面后重试',
        runnerMissing: '执行脚本未加载，请刷新页面',
        stuckHint: '看起来卡住了，可强制结束并重置',
        forceStop: '强制结束',
        waitTimeoutHint: '最长等待 {0} 分钟，超时会提示',
        busyOtherTab: '另一个标签页正在执行',
      },
      en: {
        title: 'Series',
        empty: 'Your run list is empty',
        emptyHint: 'In the extension, open Series and press "+ Run list" — only those show up here',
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
        phaseWait: 'Waiting for the reply',
        phasePause: 'Preparing next step…',
        startRun: 'Starting…',
        stepDone: 'Step done',
        done: 'Series finished',
        stopped: 'Stopped',
        errInsert: 'Insert failed — paused',
        errSend: 'Could not send — paused',
        errTimeout: 'Timed out — paused',
        scratch: 'Scratch list',
        scratchNew: '+ New scratch list',
        scratchEmpty: 'Nothing here yet',
        scratchEmptyHint: 'Press "+ Add a line" below and type what to send',
        scratchRowPlaceholder: 'What this step should send…',
        scratchDuplicate: 'Duplicate this line',
        scratchInsert: 'Insert this line',
        scratchInsertSend: 'Insert and send',
        insertBusy: 'A run is in progress — stop it first',
        scratchNewRow: '+ Add a line',
        startFromPrefix: 'Start from',
        startFromSuffix: '',
        scratchList: 'Run list',
        back: 'Back',
        clear: 'Clear',
        deleteScratch: 'Delete list',
        scratchRename: 'Rename list',
        scratchRowHint: 'Click to open and edit the lines',
        scratchNewHint: 'Create an empty list you can rename',
        scratchRunHint: 'Run this list in order',
        discardHint: 'Discard and go back',
        save: 'Save',
        deleteConfirm: 'Confirm',
        deleteConfirmHint: 'Tap again to clear the whole list',
        skip: 'Next now',
        detail: 'Detail',
        detailText: 'This line (editable)',
        detailOpen: 'Tap to see the whole prompt',
        missing: '(prompt deleted)',
        scratchDone: 'Scratch list finished (cleared)',
        scratchDoneKept: 'Scratch list finished',
        switchLang: 'Switch to Chinese',
        bannerStale: 'The extension was updated — reload this page to continue',
        reloadPage: 'Reload page',
        errRunStart: 'The run could not start — reload the page and try again',
        runnerMissing: 'The runner script is missing — reload the page',
        stuckHint: 'This run looks stuck. Force stop to reset it.',
        forceStop: 'Force stop',
        waitTimeoutHint: 'Waits up to {0} minutes, then reports a timeout',
        busyOtherTab: 'Running in another tab',
      },
    };

    // The UI language follows settings.locale (the extension's own setting),
    // so the panel and the popup never disagree. Falls back to the browser.
    const detectLocale = () => ((navigator.language || 'zh').toLowerCase().startsWith('zh') ? 'zh' : 'en');
    let lang = detectLocale();
    let localeWritten = false;
    function setLang(value) {
      const next = String(value || '').toLowerCase();
      lang = next ? (next.startsWith('zh') ? 'zh' : 'en') : detectLocale();
    }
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
      detailIndex: null,   // which scratch entry the detail view shows
      canSkip: false,      // the run is waiting for a reply
      stepSource: [],      // step index → the scratch entry it came from
      scratchConfirmId: '', // first tap on a list row's delete
      startFrom: 1,         // which line the next run starts at
      runFrom: 1,           // where the current run started
      scratchLists: [],     // every scratch list, newest state from storage
      activeListId: '',     // which one the editor / run view works on
      scratchName: '',      // name of the active list
      renamingScratch: false,
      scratchQuery: '',
      runKind: 'series',   // 'series' | 'scratch'
      runTitle: '',
      // Mirrors settings.automation (the settings dialog is the source of truth)
      automation: {
        panel: true,
        autoSend: true,
        waitForReply: true,
        clearScratchAfterRun: true,
        stepTimeoutMin: 3,
        injectMode: 'all',   // 'all' | 'chatgpt' | 'gemini' | 'supported'
        autoIncrementCopy: true,
        showScratchCount: true,
        scratchAutoSave: true,
        removeAfterInsert: true,
      },
      autoSend: true,
      waitReply: true,
      position: { right: 18, bottom: 96 },
      status: '',
      progress: '',
      canPause: false,
      paused: false,
      lastRunEventAt: 0,   // watchdog heartbeat
      stuck: false,
      waiting: false,     // only the reply-wait phase gets animated dots
      busyInTab: '',       // another tab is running this list
      runMonitor: null,     // watchdog interval
      runLockListId: '',    // list claimed for the running list
    };

    let host = null;
    let root = null;
    let panel = null;
    let body = null;
    let tip = null;
    let banner = null;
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
        display: flex; align-items: center; gap: 6px;
        cursor: grab; user-select: none; touch-action: none;
        height: 40px; padding: 0 12px;
        border-bottom: 1px solid #eee;
        font-size: 12px; font-weight: 600;
      }
      /* One style for every header glyph (back / close) */
      .pv-panel.is-dragging .pv-head { cursor: grabbing; }
      .pv-tip {
        position: fixed; z-index: 2147483600; max-width: 240px; padding: 5px 8px;
        border-radius: 6px; background: rgba(20,20,20,.96); color: #fff;
        font-size: 11px; line-height: 1.45; font-weight: 400;
        box-shadow: 0 6px 18px rgba(0,0,0,.28); pointer-events: none;
        opacity: 0; transition: opacity .12s ease;
      }
      .pv-tip.is-on { opacity: 1; }
      .pv-lang {
        flex-shrink: 0; min-width: 26px; height: 24px; padding: 0 6px;
        border: none; border-radius: 6px; background: transparent;
        color: #888; font-family: inherit; font-size: 11px; font-weight: 600;
        line-height: 1; cursor: pointer;
      }
      .pv-lang:hover { color: #111; background: rgba(128,128,128,.14); }
      .pv-banner {
        display: flex; align-items: center; gap: 8px; padding: 7px 12px;
        background: #fff8e1; color: #8a6d3b; border-bottom: 1px solid #ffe7a3;
        font-size: 11px; line-height: 1.4;
      }
      .pv-banner.hidden { display: none; }
      .pv-banner-text { flex: 1; min-width: 0; }
      .pv-banner-btn {
        flex-shrink: 0; padding: 3px 8px; border: 1px solid #e0c97f; border-radius: 6px;
        background: #fff; color: #8a6d3b; font-family: inherit; font-size: 11px;
        cursor: pointer; white-space: nowrap;
      }
      .pv-icon-btn {
        display: inline-flex; align-items: center; justify-content: center;
        width: 24px; height: 24px; padding: 0; flex-shrink: 0;
        border: none; border-radius: 6px; background: transparent;
        color: #888; cursor: pointer;
      }
      .pv-icon-btn:hover { background: rgba(128, 128, 128, 0.16); color: #111; }
      .pv-icon-btn.is-off { display: none; }
      .pv-icon-btn svg { display: block; }
      .pv-title {
        flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis;
        white-space: nowrap; line-height: 24px;   /* = icon height, so the text centres with them */
      }
      .pv-detail-title { font-size: 12px; font-weight: 600; margin-bottom: 6px; }
      .pv-detail-body {
        margin: 0; padding: 8px; max-height: 320px; overflow: auto;
        border: 1px solid #eee; border-radius: 6px; background: rgba(128,128,128,0.06);
        font-family: inherit; font-size: 11px; line-height: 1.55;
        white-space: pre-wrap; word-break: break-word;
        scrollbar-width: none; -ms-overflow-style: none;
      }
      .pv-detail-body::-webkit-scrollbar { width: 0; height: 0; }
      .pv-detail-edit {
        width: 100%; padding: 8px; box-sizing: border-box;
        border: 1px solid #ddd; border-radius: 6px; background: #fff; color: #111;
        font-family: inherit; font-size: 11px; line-height: 1.55;
        resize: vertical; overflow: auto;
        scrollbar-width: none; -ms-overflow-style: none;
      }
      .pv-detail-edit::-webkit-scrollbar { width: 0; height: 0; }
      .pv-srow-title[data-action] { cursor: pointer; }
      .pv-srow-title[data-action]:hover { text-decoration: underline; }
      .pv-body { padding: 8px 12px; overflow-y: auto; }
      .pv-row {
        display: flex; width: 100%; align-items: center; justify-content: space-between;
        gap: 8px; padding: 8px 10px; margin-bottom: 6px; border: 1px solid #e6e6e6;
        border-radius: 8px; background: #fff; font-size: 12px; text-align: left;
        cursor: pointer; color: #111;
      }
      .pv-row:hover { border-color: #111; }
      .pv-row.is-picked { border-color: #111; box-shadow: inset 0 0 0 1px #111; }
      .pv-row span { color: #888; flex-shrink: 0; }
      .pv-empty { padding: 12px 0; font-size: 12px; color: #999; line-height: 1.5; }
      .pv-empty span { display: block; margin-top: 6px; font-size: 11px; color: #aaa; }
      .pv-scratch-row { cursor: default; align-items: center; }
      /* Wide enough for its label: .pv-mini is a fixed 22px icon square */
      .pv-row-btn {
        flex-shrink: 0; padding: 3px 10px; border: 1px solid #ddd; border-radius: 6px;
        background: #fff; color: #111; font-family: inherit; font-size: 11px;
        line-height: 1.2; white-space: nowrap; cursor: pointer;
      }
      .pv-row-btn:hover { border-color: #111; }
      .pv-mini {
        display: inline-flex; align-items: center; justify-content: center;
        width: 20px; height: 20px; padding: 0;
        border: 1px solid #ddd; background: #fff; color: #111; border-radius: 6px;
        font-size: 11px; line-height: 1; cursor: pointer; font-family: inherit;
      }
      .pv-mini:hover { border-color: #111; }
      /* Scrolls without any visible bar */
      .pv-sub {
        display: flex; align-items: baseline; justify-content: space-between;
        margin: 10px 0 6px; font-size: 11px; line-height: 1; color: #999;
      }
      .pv-slist {
        max-height: 150px; overflow-y: auto;
        scrollbar-width: none; -ms-overflow-style: none;
      }
      .pv-slist::-webkit-scrollbar { width: 0; height: 0; }
      .pv-srow {
        display: flex; align-items: center; gap: 6px; padding: 7px 10px;
        border: 1px solid #eee; border-radius: 8px; margin-bottom: 6px; font-size: 11px;
      }
      /* A row that holds a textarea grows with the text → align to the top */
      .pv-srow.is-text { align-items: flex-start; }
      .pv-srow-idx { width: 16px; text-align: center; color: #999; flex-shrink: 0; line-height: 16px; }
      .pv-srow-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 16px; }
      .pv-srow-edit {
        flex: 1; min-width: 0; min-height: 34px; padding: 3px 4px; border: none;
        background: transparent; color: inherit; resize: none; overflow: hidden;
        font-family: inherit; font-size: 11px; line-height: 1.45;
      }
      .pv-srow-edit:focus { outline: none; }
      .pv-srow-tools { display: flex; align-items: center; gap: 2px; }
      .pv-srow.is-text .pv-srow-tools { padding-top: 2px; }
      .pv-mini svg { display: block; }
      .pv-mini:disabled { opacity: .4; cursor: default; }
      .pv-btn:disabled { opacity: .45; cursor: default; }
      .pv-del { color: #999; }
      .pv-del:hover { color: #111; }
      .pv-row-tools { display: flex; align-items: center; gap: 6px; }
      .pv-scratch-name { cursor: pointer; }
      .pv-scratch-name:hover { text-decoration: underline; }
      .pv-name-input {
        flex: 1; min-width: 0; padding: 2px 6px; border: 1px solid #ddd; border-radius: 6px;
        background: #fff; color: #111; font-family: inherit; font-size: 12px; font-weight: 600;
      }
      .pv-name-input:focus { outline: none; border-color: #111; }
      .pv-row-del.is-confirming {
        width: auto; padding: 0 8px; border-color: #e5484d; color: #e5484d;
      }
      .pv-row-del-text { font-size: 11px; white-space: nowrap; }
      .pv-sub-action {
        border: none; background: none; padding: 0; color: #999;
        font-family: inherit; font-size: 11px; line-height: 1; cursor: pointer;
      }
      .pv-sub-action:hover { color: #111; }
      .pv-run-title { font-size: 11px; color: #888; margin-bottom: 4px; }
      .pv-from {
        display: flex; align-items: center; gap: 6px;
        font-size: 11px; color: #888; margin-bottom: 8px;
      }
      .pv-from-select {
        height: 24px; padding: 0 4px; border: 1px solid #ddd; border-radius: 6px;
        background: #fff; color: #111; font-family: inherit; font-size: 11px;
        cursor: pointer;
      }
      .pv-from-select:disabled { opacity: .45; cursor: default; }
      .pv-add-line {
        width: 100%; min-height: 30px; margin-bottom: 8px;
        border: 1px dashed #ccc; border-radius: 8px; background: transparent;
        color: #777; font-family: inherit; font-size: 11px; cursor: pointer;
      }
      .pv-add-line:hover { color: #111; border-color: #111; }
      .pv-foot { border-top: 1px solid #eee; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; }
      .pv-note { font-size: 11px; color: #a26a00; line-height: 1.4; }
      .pv-status.is-waiting::after {
        content: ' ···';
        color: #aaa;
        letter-spacing: 2px;
        animation: pv-breathe 1.8s ease-in-out infinite;
      }
      @keyframes pv-breathe {
        0%, 100% { opacity: .25; }
        50% { opacity: .9; }
      }
      .pv-btn.danger { color: #c0392b; border-color: #e4b6b0; }
      .pv-warn { font-size: 11px; color: #a26a00; line-height: 1.4; }
      .pv-actions { display: flex; gap: 8px; }
      .pv-btn {
        flex: 1; min-height: 32px; padding: 0 10px; border-radius: 8px; border: 1px solid #ddd;
        background: #fff; color: #111; font-size: 12px; font-weight: 600; cursor: pointer;
        display: inline-flex; align-items: center; justify-content: center;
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
        .pv-add-line { border-color: #3a3a3a; color: #9a9a9a; }
        .pv-from-select { background: #232323; color: #f2f2f2; border-color: #3a3a3a; }
        .pv-add-line:hover { border-color: #f2f2f2; color: #f2f2f2; }
        .pv-btn.primary { background: #f2f2f2; color: #111; border-color: #f2f2f2; }
        .pv-status { color: #ddd; }
        .pv-mini { background: #232323; color: #f2f2f2; border-color: #3a3a3a; }
        .pv-row-btn { background: #232323; color: #f2f2f2; border-color: #3a3a3a; }
        .pv-srow { border-color: #2c2c2c; }
        .pv-icon-btn:hover { background: rgba(255, 255, 255, 0.14); color: #f2f2f2; }
        .pv-detail-body { border-color: #2c2c2c; background: #232323; }
        .pv-detail-edit { background: #232323; color: #f2f2f2; border-color: #3a3a3a; }
        .pv-lang:hover { background: rgba(255, 255, 255, 0.14); color: #f2f2f2; }
        .pv-banner { background: #3a3320; color: #f0d9a0; border-color: #5a4c25; }
        .pv-banner-btn { background: #2b2b2b; color: #f0d9a0; border-color: #5a4c25; }
      }
    `;

    function el(tag, className, html) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (html != null) node.innerHTML = html;
      return node;
    }

    async function loadData() {
      const [seriesList, prompts, lists] = await Promise.all([
        Storage.getSeries(),
        Storage.getPrompts(),
        Storage.getScratchLists(),
      ]);
      // Only series explicitly added to the run list live in this panel
      state.series = seriesList.filter(s => s.inRunList && (s.steps || []).length);
      state.prompts = new Map(prompts.map(p => [p.id, p]));

      state.scratchLists = lists;
      if (!lists.some(l => l.id === state.activeListId)) {
        state.activeListId = lists[0] ? lists[0].id : '';
      }
      const active = lists.find(l => l.id === state.activeListId) || null;
      if (!scratchDirty) {
        state.scratch = active ? active.items.slice() : [];
        state.scratchName = active ? active.name : '';
      }
    }

    /** Read the automation settings and mirror them into the panel state. */
    async function loadAutomation() {
      const settings = await Storage.getSettings();
      const a = (settings && settings.automation) || {};

      if (settings && settings.locale) {
        setLang(settings.locale);
      } else if (!localeWritten) {
        // First run: agree on the browser language so both sides match
        localeWritten = true;
        try { Storage.saveSettings({ locale: lang }); } catch (err) { /* ignore */ }
      }
      state.automation = {
        panel: a.panel !== false,
        autoSend: a.autoSend !== false,
        waitForReply: a.waitForReply !== false,
        clearScratchAfterRun: a.clearScratchAfterRun !== false,
        stepTimeoutMin: Number(a.stepTimeoutMin) || 3,
        injectMode: (a.injectMode === 'chatgpt' || a.injectMode === 'gemini'
          || a.injectMode === 'supported') ? a.injectMode : 'all',
        autoIncrementCopy: a.autoIncrementCopy !== false,
        showScratchCount: a.showScratchCount !== false,
        scratchAutoSave: a.scratchAutoSave !== false,
        removeAfterInsert: a.removeAfterInsert !== false,
      };
      canAutoSend = isSupportedPage();
      state.autoSend = state.automation.autoSend;
      state.waitReply = state.automation.waitForReply;
      console.info('[PromptVault] panel build', PANEL_BUILD, '| auto-send:', state.automation.autoSend, '| host:', location.hostname);
      if (!canAutoSend) {
        console.info('[PromptVault] auto-send unavailable on', location.hostname || location.href);
      }
      return state.automation;
    }

    function saveAutomation() {
      try {
        Storage.saveSettings({ automation: state.automation });
      } catch (err) {
        console.warn('[PromptVault] automation save failed:', err);
      }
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

    // Glyph characters (× ↑ ↓) sit off-centre inside a square button because of
    // font metrics; small inline SVGs are geometry, so they centre exactly.
    // One geometry for all four glyphs: 10px span inside the 24 viewBox, stroke
    // 2 at 13px. A "+" drawn edge-to-edge reads much heavier than an arrow, so
    // every shape is pulled in to the same optical box.
    // One optical family: arrows are the reference (span 10, stroke 2).
    // Symbols are drawn *smaller and lighter* because at equal numbers a
    // diagonal (×) covers ~1.4x the line length of a straight stroke and reads
    // much heavier — that is why × looked jarring before.
    const icon = (body, width, strokeWidth) =>
      `<svg width="${width}" height="${width}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
    const ICONS = {
      up: icon('<polyline points="7 14.5 12 9 17 14.5"></polyline>', 13, 2),
      down: icon('<polyline points="7 9.5 12 15 17 9.5"></polyline>', 13, 2),
      insert: icon('<line x1="12" y1="4.5" x2="12" y2="12.5"></line><polyline points="8.5 9 12 12.5 15.5 9"></polyline><line x1="5.5" y1="16.5" x2="18.5" y2="16.5"></line>', 13, 2),
      plus: icon('<line x1="12" y1="7.5" x2="12" y2="16.5"></line><line x1="7.5" y1="12" x2="16.5" y2="12"></line>', 13, 1.9),
      edit: icon('<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"></path>', 13, 1.8),
      close: icon('<line x1="8.8" y1="8.8" x2="15.2" y2="15.2"></line><line x1="15.2" y1="8.8" x2="8.8" y2="15.2"></line>', 13, 1.9),
    };

    /** Header (title + back affordance) is shared by every view. */
    function syncHeader(title, showBack) {
      const titleEl = root.querySelector('.pv-title');
      if (titleEl) titleEl.textContent = title;
      const backEl = root.querySelector('.pv-back');
      if (backEl) backEl.classList.toggle('is-off', !showBack);
      const langBtn = root.querySelector('.pv-lang');
      if (langBtn) {
        langBtn.textContent = lang === 'zh' ? 'EN' : '中';
        langBtn.setAttribute('data-tip', T('switchLang'));
      }
    }

    function renderList() {
      state.view = 'list';
      syncHeader(T('title'), false);

      const lists = state.scratchLists || [];
      if (state.scratchConfirmId && !lists.some(l => l.id === state.scratchConfirmId)) {
        state.scratchConfirmId = '';
      }
      const showCount = state.automation.showScratchCount;
      const scratchRows = lists.map(list => {
        const confirming = state.scratchConfirmId === list.id;
        const renaming = state.renamingScratch && state.activeListId === list.id;
        const busy = state.busyInTab === list.id;
        const label = (list.name || T('scratch')) +
          (showCount ? ` · ${list.items.length}` : '') +
          (busy ? ` · ${T('busyOtherTab')}` : '');
        return `<div class="pv-row pv-scratch-row">
             ${renaming
               ? `<input class="pv-name-input" data-role="scratch-name" data-list="${escapeHtml(list.id)}"
                         maxlength="20" value="${escapeHtml(list.name)}"
                         placeholder="${escapeHtml(T('scratch'))}">`
               : `<b class="pv-scratch-name" data-action="scratch-open" data-list="${escapeHtml(list.id)}"
                     data-tip="${escapeHtml(T('scratchRowHint'))}">${escapeHtml(label)}</b>`}
             <span class="pv-row-tools">
               <button class="pv-row-btn" data-action="scratch-run-saved" data-list="${escapeHtml(list.id)}"
                       data-tip="${escapeHtml(busy ? T('busyOtherTab') : T('scratchRunHint'))}" ${busy ? 'disabled' : ''}>${escapeHtml(T('start'))}</button>
               <button class="pv-mini" data-action="scratch-rename" data-list="${escapeHtml(list.id)}"
                       data-tip="${escapeHtml(T('scratchRename'))}">${ICONS.edit}</button>
               <button class="pv-mini pv-row-del${confirming ? ' is-confirming' : ''}"
                       data-action="scratch-delete" data-list="${escapeHtml(list.id)}"
                       data-tip="${escapeHtml(confirming ? T('deleteConfirmHint') : T('deleteScratch'))}">${
                 confirming ? `<span class="pv-row-del-text">${escapeHtml(T('deleteConfirm'))}</span>` : ICONS.close
               }</button>
             </span>
           </div>`;
      }).join('');

      let rows = '';
      if (state.series.length) {
        rows = state.series.map(series => `
            <button class="pv-row${series.id === state.picked ? ' is-picked' : ''}"
                    data-action="pick" data-id="${escapeHtml(series.id)}">
              <b>${escapeHtml(series.name)}</b>
              <span>${escapeHtml(T('steps', (series.steps || []).length))}</span>
            </button>`).join('');
      } else if (!lists.length) {
        rows = `<div class="pv-empty">${escapeHtml(T('empty'))}<span>${escapeHtml(T('emptyHint'))}</span></div>`;
      }

      body.innerHTML = scratchRows + rows;

      const nameInput = body.querySelector('[data-role="scratch-name"]');
      if (nameInput) {
        nameInput.focus();
        nameInput.select();
        let settled = false;
        const listId = nameInput.dataset.list || state.activeListId;
        const finish = (save) => {
          if (settled) return;
          settled = true;
          if (save) {
            const name = nameInput.value.trim().slice(0, 20);
            state.scratchLists = state.scratchLists.map(l => (l.id === listId ? { ...l, name } : l));
            if (listId === state.activeListId) state.scratchName = name;
            Storage.saveScratchListName(listId, name);
          }
          state.renamingScratch = false;
          renderList();
        };
        nameInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); finish(true); }
          else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
        });
        nameInput.addEventListener('blur', () => finish(true));
      }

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
        ${warn}
        <div class="pv-actions">
          <button class="pv-btn" data-action="scratch-create"
                  data-tip="${escapeHtml(T('scratchNewHint'))}">${escapeHtml(T('scratchNew'))}</button>
          ${picked ? `<button class="pv-btn primary" data-action="start">${escapeHtml(T('start'))}</button>` : ''}
        </div>`;
    }

    /** The temporary list: hand-written lines, edited in place. */
    function renderScratch() {
      state.view = 'scratch';
      state.detailIndex = null;
      syncHeader(state.scratchName || T('scratch'), true);
      const backBtn = root.querySelector('.pv-back');
      if (backBtn) {
        backBtn.setAttribute('data-tip', state.automation.scratchAutoSave ? T('back') : T('discardHint'));
      }

      const tools = (index) => `
        <span class="pv-srow-tools">
          <button class="pv-mini" data-action="scratch-insert" data-index="${index}"
                  data-tip="${escapeHtml(insertLabel())}"
                  ${scratchItemUsable(index) ? '' : 'disabled'}>${ICONS.insert}</button>
          <button class="pv-mini" data-action="scratch-duplicate" data-index="${index}"
                  data-tip="${escapeHtml(T('scratchDuplicate'))}">${ICONS.plus}</button>
          <button class="pv-mini" data-action="scratch-up" data-index="${index}">${ICONS.up}</button>
          <button class="pv-mini" data-action="scratch-down" data-index="${index}">${ICONS.down}</button>
          <button class="pv-mini pv-del" data-action="scratch-remove" data-index="${index}">${ICONS.close}</button>
        </span>`;

      const rows = state.scratch.length
        ? state.scratch.map((item, index) => {
            if (typeof item.text === 'string') {
              return `<div class="pv-srow is-text">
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
              <span class="pv-srow-title" data-action="scratch-open-item" data-index="${index}"
                    data-tip="${escapeHtml(T('detailOpen'))}">${escapeHtml(label)}</span>
              ${tools(index)}
            </div>`;
          }).join('')
        : `<div class="pv-empty">${escapeHtml(T('scratchEmpty'))}<span>${escapeHtml(T('scratchEmptyHint'))}</span></div>`;

      body.innerHTML = `
        <div class="pv-sub">
          <span>${escapeHtml(T('scratchList'))} · ${state.scratch.length}</span>
          <button class="pv-sub-action" data-action="scratch-clear">${escapeHtml(T('clear'))}</button>
        </div>
        <div class="pv-slist">${rows}</div>`;

      const manual = !state.automation.scratchAutoSave;
      const total = state.scratch.length;
      const from = Math.min(Math.max(1, state.startFrom || 1), Math.max(1, total));
      state.startFrom = from;
      const fromOptions = Array.from({ length: total }, (_, i) => i + 1)
        .map(n => `<option value="${n}"${n === from ? ' selected' : ''}>${n}</option>`)
        .join('');
      foot.innerHTML = `
        <div class="pv-from">
          <span>${escapeHtml(T('startFromPrefix'))}</span>
          <select class="pv-from-select" ${total ? '' : 'disabled'}>${fromOptions}</select>
          <span>${escapeHtml(T('startFromSuffix'))}</span>
        </div>
        <button class="pv-add-line" data-action="scratch-new">${escapeHtml(T('scratchNewRow'))}</button>
        <div class="pv-actions">
          ${manual
            ? `<button class="pv-btn" data-action="scratch-save">${escapeHtml(T('save'))}</button>`
            : `<button class="pv-btn" data-action="back">${escapeHtml(T('back'))}</button>`}
          <button class="pv-btn primary" data-action="scratch-start"
                  ${scratchUsable() ? '' : 'disabled'}>${escapeHtml(T('start'))}</button>
        </div>`;

      body.querySelectorAll('.pv-srow-edit').forEach(growPanelTextarea);
    }

    /** Read (and edit, for hand-written lines) one entry in full. */
    function renderDetail() {
      state.view = 'detail';
      const item = state.scratch[state.detailIndex];
      if (!item) {
        renderScratch();
        return;
      }
      syncHeader(T('detail'), true);

      if (typeof item.text === 'string') {
        body.innerHTML = `
          <div class="pv-detail-title">${escapeHtml(T('detailText'))}</div>
          <textarea class="pv-detail-edit" data-detail-index="${state.detailIndex}"
                    placeholder="${escapeHtml(T('scratchRowPlaceholder'))}">${escapeHtml(item.text)}</textarea>`;
        const area = body.querySelector('.pv-detail-edit');
        if (area) {
          area.style.height = Math.min(320, Math.max(96, area.scrollHeight)) + 'px';
          area.focus();
        }
      } else {
        const prompt = state.prompts.get(item.promptId);
        body.innerHTML = `
          <div class="pv-detail-title">${escapeHtml(prompt ? prompt.title : T('missing'))}</div>
          <pre class="pv-detail-body">${escapeHtml(prompt ? prompt.content : '')}</pre>`;
      }

      foot.innerHTML = `
        <div class="pv-actions">
          <button class="pv-btn" data-action="back">${escapeHtml(T('back'))}</button>
          <button class="pv-btn primary" data-action="scratch-insert"
                  ${scratchItemUsable(state.detailIndex) ? '' : 'disabled'}>${escapeHtml(insertLabel())}</button>
        </div>`;
    }

    /** Is there anything worth inserting in this line? */
    function scratchItemUsable(index) {
      const item = state.scratch[index];
      if (!item) return false;
      if (typeof item.text === 'string') return Boolean(item.text.trim());
      return Boolean(state.prompts.get(item.promptId));
    }

    /** "Insert" or "insert and send", depending on the automation setting. */
    function insertLabel() {
      return state.automation.autoSend ? T('scratchInsertSend') : T('scratchInsert');
    }

    /**
     * The page's composer.
     *
     * `#prompt-textarea` is not always the node that accepts input (some builds
     * keep a transparent helper over it), and writing into that one "succeeds"
     * while the real composer stays empty. Every candidate is therefore checked
     * for visible *and* writable, and the contenteditable form field comes first.
     */
    function resolveEditor() {
      // One resolver for both paths (panel + runner), so they can never
      // disagree about which node is the composer.
      if (window.UniversalInsert && UniversalInsert.resolveEditor) {
        return UniversalInsert.resolveEditor(host);
      }

      const usable = (el) => {
        if (!el) return false;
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
          if (host && host.contains(el)) continue;   // never our own input
          if (usable(el)) return el;
        }
      }
      const fallback = UniversalInsert.findVisibleInput ? UniversalInsert.findVisibleInput() : null;
      return fallback && usable(fallback) ? fallback : null;
    }

    /** Text currently inside an editor. */
    function editorText(el) {
      if (!el) return '';
      if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') return String(el.value || '');
      return String(el.innerText || el.textContent || '');
    }

    /** Does the editor really hold what we just inserted? */
    function editorHas(el, text) {
      const probe = String(text).replace(/\s+/g, ' ').trim().slice(0, 24);
      if (!probe) return true;
      return editorText(el).replace(/\s+/g, ' ').includes(probe);
    }

    /** Enter still submits on editors that expose no usable send button. */
    function pressEnter(el) {
      if (!el) return;
      ['keydown', 'keypress', 'keyup'].forEach(type => {
        el.dispatchEvent(new KeyboardEvent(type, {
          key: 'Enter', code: 'Enter', keyCode: 13, which: 13,
          bubbles: true, cancelable: true,
        }));
      });
    }

    /**
     * Insert one line into the page's composer (and send it when auto-send is
     * on). The write is verified against the editor itself: reporting success
     * while the composer stayed empty was the reason a click could look like it
     * did nothing at all.
     */
    async function insertScratchItem(index) {
      if (!Number.isInteger(index)) return;
      if (!Storage.isContextAlive()) { showContextBanner(); return; }
      const item = state.scratch[index];
      if (!item) return;

      const runner = window.PromptVaultSeriesRunner;
      if (runner && runner.isRunning()) {
        UniversalInsert.showToast(T('insertBusy'), 'error');
        return;
      }

      let text = '';
      if (typeof item.text === 'string') {
        text = item.text;
      } else {
        const prompt = state.prompts.get(item.promptId) || await Storage.getPrompt(item.promptId);
        if (!prompt) {
          UniversalInsert.showToast(T('missing'), 'error');
          return;
        }
        const values = await Storage.getVariableValues(prompt.id);
        text = applyVars(prompt.content, values);
      }
      if (!String(text).trim()) return;

      // Focus must leave the panel, otherwise the insert helper starts from
      // the panel's own button instead of the composer.
      try { if (root && root.activeElement) root.activeElement.blur(); } catch (err) { /* ignore */ }

      const write = () => {
        const target = resolveEditor();
        if (!target) return null;
        console.log('[PromptVault] insert target:', target);
        const done = typeof UniversalInsert.insertTextInto === 'function'
          ? UniversalInsert.insertTextInto(target, text, { skipAutoSend: true })
          : UniversalInsert.insertText(text, { skipAutoSend: true });
        return done ? target : null;
      };

      const settle = () => new Promise(resolve => setTimeout(resolve, 150));

      let editor = write();
      if (editor && !editorHas(editor, text)) {
        await settle();
      }
      if (!editor || !editorHas(editor, text)) {
        editor = write();          // one clean retry: React can drop the first write
        if (editor) await settle();
      }
      if (!editor || !editorHas(editor, text)) {
        UniversalInsert.showToast(T('errInsert'), 'error');
        console.warn('[PromptVault] insert did not land on', editor);
        return;                    // keep the line so nothing is lost
      }

      try { editor.focus({ preventScroll: true }); } catch (err) { /* ignore */ }

      // Confirmed in the composer: drop the line right away (the send round
      // trip used to keep it on screen for up to 3 more seconds).
      if (state.automation.removeAfterInsert) {
        const at = state.scratch.indexOf(item);
        if (at !== -1) {
          state.scratch.splice(at, 1);
          commitScratch();
          renderScratch();
        }
      }

      if (state.automation.autoSend) {
        let sent = false;
        if (typeof UniversalInsert.sendWhenReady === 'function') {
          sent = await UniversalInsert.sendWhenReady(3000, 100);
        }
        if (!sent) {
          pressEnter(editor);
          console.warn('[PromptVault] no send button found; pressed Enter instead');
        }
      }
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
      syncHeader(state.runTitle || T('title'), false);
      const runner = window.PromptVaultSeriesRunner;
      // The runner is the source of truth for pause; the local copy can go
      // stale if a tab was backgrounded or the panel re-mounted mid-run.
      if (runner && runner.isRunning()) {
        state.paused = Boolean(runner.isPaused());
      }

      const minutes = Math.max(1, state.automation.stepTimeoutMin || 3);
      const waiting = Boolean(state.waiting && runner && runner.isRunning());

      body.innerHTML = `<div class="pv-status${waiting ? ' is-waiting' : ''}"
          data-tip="${escapeHtml(T('waitTimeoutHint', minutes))}">${escapeHtml(state.status)}</div>
        ${state.stuck ? `<div class="pv-warn">${escapeHtml(T('stuckHint'))}</div>` : ''}`;

      const pauseLabel = state.paused ? T('resume') : T('pause');
      foot.innerHTML = `
        <div class="pv-progress">${escapeHtml(state.progress)}</div>
        <div class="pv-actions">
          ${state.canPause
            ? `<button class="pv-btn" data-action="toggle-pause">${escapeHtml(pauseLabel)}</button>`
            : `<button class="pv-btn" data-action="back-to-list">${escapeHtml(T('back'))}</button>`}
          ${state.canPause && state.canSkip
            ? `<button class="pv-btn" data-action="skip-wait">${escapeHtml(T('skip'))}</button>`
            : ''}
          ${state.canPause
            ? `<button class="pv-btn" data-action="stop">${escapeHtml(T('stop'))}</button>`
            : ''}
          ${state.stuck ? `<button class="pv-btn danger" data-action="force-stop">${escapeHtml(T('forceStop'))}</button>` : ''}
        </div>`;
    }

    function render() {
      if (state.view === 'run') renderRun();
      else if (state.view === 'detail') renderDetail();
      else if (state.view === 'scratch') renderScratch();
      else renderList();
      placePanel();   // the panel's height changes with its content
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
      const minutes = Math.max(1, state.automation.stepTimeoutMin || 3);
      return {
        autoSend: state.automation.autoSend,
        waitForReply: state.automation.waitForReply,
        settleMs: 1200,
        // image generation can take minutes; the user picks 3 / 5 / 10
        stepTimeoutMs: minutes * 60000,
      };
    }

    /** Fill {{variables}} from what this prompt remembered (missing → blank). */
    function applyVars(content, values) {
      return String(content || '').replace(VAR_RE, (match, name) => {
        const key = String(name).trim();
        return Object.prototype.hasOwnProperty.call(values || {}, key) ? values[key] : '';
      });
    }

    // While the user is typing, the in-memory list is newer than storage. Any
    // reload (navigation, storage event) must not overwrite it, and leaving the
    // view must flush the pending write first — otherwise edits are lost.
    let scratchDirty = false;
    let scratchSaveTimer = null;

    async function persistScratch() {
      scratchDirty = false;
      if (!state.activeListId) {
        // Nothing to write into yet (first edit before any list exists):
        // create one instead of silently dropping the user's text.
        const list = await Storage.createScratchList();
        if (!list) return;
        state.activeListId = list.id;
        state.scratchName = list.name;
        if (!state.scratchLists.some(l => l.id === list.id)) {
          state.scratchLists.push({ ...list, items: [] });
        }
      }
      // Keep the in-memory list index in step so the row's count is right
      state.scratchLists = state.scratchLists.map(list => (list.id === state.activeListId
        ? { ...list, items: state.scratch.slice(), name: state.scratchName }
        : list));
      try {
        Storage.saveScratchItems(state.activeListId, state.scratch);
        Storage.saveScratchListName(state.activeListId, state.scratchName);
      } catch (err) {
        console.warn('[PromptVault] scratch save failed:', err);
      }
    }

    /** Write now in auto mode; in manual mode just remember there are edits. */
    function commitScratch() {
      if (state.automation.scratchAutoSave) persistScratch();
      else scratchDirty = true;
    }

    /** Throw away unsaved edits and take the stored list again. */
    async function discardScratch() {
      if (scratchSaveTimer) {
        clearTimeout(scratchSaveTimer);
        scratchSaveTimer = null;
      }
      scratchDirty = false;
      await loadData();
    }

    function persistScratchSoon() {
      scratchDirty = true;
      if (!state.automation.scratchAutoSave) return;   // manual: wait for 「保存」
      if (scratchSaveTimer) clearTimeout(scratchSaveTimer);
      scratchSaveTimer = setTimeout(() => {
        scratchSaveTimer = null;
        persistScratch();
      }, 350);
    }

    /** Write pending edits right now (before navigating away or starting a run). */
    function flushScratch() {
      if (!scratchDirty) return;
      if (scratchSaveTimer) {
        clearTimeout(scratchSaveTimer);
        scratchSaveTimer = null;
      }
      persistScratch();
    }

    /** Run the temporary list (prompts + raw text, no variables in raw text). */
    async function runScratchItems(items) {
      if (!Storage.isContextAlive()) { showContextBanner(); return; }
      if (state.busyInTab === state.activeListId) {
        UniversalInsert.showToast(T('busyOtherTab'), 'error');
        return;
      }
      try {
        const claimed = await Storage.claimScratchRun(state.activeListId);
        state.runLockListId = claimed ? state.activeListId : '';
        if (!claimed) {
          state.busyInTab = state.activeListId;
          UniversalInsert.showToast(T('busyOtherTab'), 'error');
          render();
          return;
        }
        await runScratchItemsInner(items);
      } catch (err) {
        Storage.releaseScratchRun(state.runLockListId || state.activeListId);
        console.error('[PromptVault] run failed to start:', err);
        UniversalInsert.showToast(T('errRunStart'), 'error');
        showContextBanner();
      }
    }

    async function runScratchItemsInner(items) {
      flushScratch();
      const entries = Array.isArray(items) ? items.slice() : [];
      if (!entries.length) return;

      const prompts = new Map((await Storage.getPrompts()).map(p => [p.id, p]));
      const steps = [];
      // Which scratch entry each step came from: a deleted prompt is skipped,
      // so the two indexes drift apart — remember the source explicitly and
      // consume items by identity (never by position).
      const stepSource = [];
      for (const entry of entries) {
        if (entry && entry.promptId) {
          const prompt = prompts.get(entry.promptId);
          if (!prompt) continue;
          const values = await Storage.getVariableValues(prompt.id);
          steps.push({ title: prompt.title, content: applyVars(prompt.content, values) });
          stepSource.push(entry);
        } else if (entry && entry.text) {
          steps.push({ title: entry.text.slice(0, 24), content: entry.text });
          stepSource.push(entry);
        }
      }
      if (!steps.length) return;
      state.stepSource = stepSource;

      // Focus must leave the panel, otherwise the editor never gets it back
      try { if (root && root.activeElement) root.activeElement.blur(); } catch (e) { /* ignore */ }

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
      state.stepSource = [];
      state.runKind = 'series';
      state.runTitle = '';
    }

    async function startRun() {
      if (!Storage.isContextAlive()) { showContextBanner(); return; }
      try {
        await startRunInner();
      } catch (err) {
        console.error('[PromptVault] run failed to start:', err);
        UniversalInsert.showToast(T('errRunStart'), 'error');
        showContextBanner();
      }
    }

    async function startRunInner() {
      const series = state.series.find(s => s.id === state.picked);
      if (!series) return;

      // Remembered values fill the {{variables}}; unknown ones are left blank
      const prompts = buildSteps(series);
      await Promise.all(prompts.map(async prompt => {
        prompt.__values = await Storage.getVariableValues(prompt.id);
      }));

      const steps = prompts.map(prompt => ({ title: prompt.title, content: resolveContent(prompt) }));
      if (!steps.length) return;

      try { if (root && root.activeElement) root.activeElement.blur(); } catch (e) { /* ignore */ }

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
      state.lastRunEventAt = Date.now();
      state.stuck = false;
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
          state.canSkip = event.phase === 'wait';
          state.waiting = event.phase === 'wait';
          setRunStatus(phase, progress);
          break;
        }
        case 'step-done': {
          state.waiting = false;
          state.canSkip = false;
          // Only consume the finished line when auto-clearing is on. With it
          // off the list must survive the run, otherwise unchecking the setting
          // had no visible effect (each step quietly removed its own line).
          if (state.runKind === 'scratch' && state.automation.clearScratchAfterRun) {
            const source = state.stepSource[index];
            const at = source ? state.scratch.indexOf(source) : -1;
            if (at !== -1) {
              state.scratch.splice(at, 1);
              persistScratch();
            }
          }
          setRunStatus(T('stepDone'), progress);
          break;
        }
        case 'done':
          state.waiting = false;
          Storage.releaseScratchRun(state.runLockListId || state.activeListId);
          state.canSkip = false;
          state.canPause = false;
          // Auto-clear on: leftovers (skipped lines) go too. Off: keep them all.
          if (state.runKind === 'scratch') {
            // Lines above the start point were never executed: keep them
            if (state.automation.clearScratchAfterRun && state.runFrom <= 1) {
              state.scratch = [];
              Storage.clearScratchRun();
              setRunStatus(T('scratchDone'), '');
            } else {
              setRunStatus(T('scratchDoneKept'), '');
            }
          } else {
            setRunStatus(T('done'), '');
          }
          break;
        case 'stopped':
          state.waiting = false;
          Storage.releaseScratchRun(state.runLockListId || state.activeListId);
          state.canSkip = false;
          state.canPause = false;
          setRunStatus(T('stopped'), '');
          break;
        case 'error': {
          state.waiting = false;
          Storage.releaseScratchRun(state.runLockListId || state.activeListId);
          state.canSkip = false;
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
      if (action === 'start') {
        if (!runner) {
          UniversalInsert.showToast(T('runnerMissing'), 'error');
          showContextBanner();
          return;
        }
        if (!runner.isRunning()) startRun();
        return;
      }

      // ---- scratch list ----
      if (action === 'scratch-open') {
        if (runner && runner.isRunning()) return;
        const listId = target.dataset.list || state.activeListId;
        panel.classList.remove('hidden');
        state.activeListId = listId;
        state.startFrom = 1;   // every open starts at the top again
        // Manual mode: reopening always starts from what was saved
        const ready = state.automation.scratchAutoSave
          ? Storage.setActiveScratchId(listId).then(() => loadData())
          : discardScratch();
        ready.then(() => renderScratch());
        return;
      }
      if (action === 'scratch-create') {
        if (runner && runner.isRunning()) return;
        panel.classList.remove('hidden');
        state.startFrom = 1;
        Storage.createScratchList().then(list => {
          if (list) state.activeListId = list.id;
          return loadData();
        }).then(() => renderScratch());
        return;
      }
      if (action === 'back') {
        // One level up: detail → scratch, scratch → list
        if (state.view === 'detail') {
          state.detailIndex = null;
          renderScratch();
          return;
        }
        if (state.view === 'scratch') {
          if (state.automation.scratchAutoSave) {
            flushScratch();
            renderList();
          } else {
            discardScratch().then(() => renderList());
          }
        }
        return;
      }
      if (action === 'back-to-list') {
        if (runner && runner.isRunning()) return;
        loadData().then(() => renderList());
        return;
      }
      if (action === 'scratch-open-item') {
        const index = Number(target.dataset.index);
        if (!Number.isInteger(index)) return;
        state.detailIndex = index;
        renderDetail();
        return;
      }
      if (action === 'skip-wait') {
        if (runner) runner.skipWait();
        return;
      }
      if (action === 'scratch-new') {
        state.scratch.push({ text: '' });
        commitScratch();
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
      if (action === 'scratch-insert') {
        const raw = target.dataset.index;
        const index = raw === undefined ? state.detailIndex : Number(raw);
        insertScratchItem(index);
        return;
      }
      if (action === 'scratch-duplicate') {
        const i = Number(target.dataset.index);
        const item = state.scratch[i];
        if (!item) return;
        // Same content one row below, so the next line can be edited in place
        // (with the trailing number bumped when that option is on)
        let copy;
        if (typeof item.text === 'string') {
          const text = state.automation.autoIncrementCopy
            ? Storage.bumpTrailingNumber(item.text)
            : item.text;
          copy = { text };
        } else {
          copy = { promptId: item.promptId };
        }
        state.scratch.splice(i + 1, 0, copy);
        commitScratch();
        renderScratch();
        const next = body.querySelector(`.pv-srow-edit[data-text-index="${i + 1}"]`);
        if (next) {
          next.focus();
          next.select();
          next.scrollIntoView({ block: 'nearest' });
        }
        return;
      }
      if (action === 'scratch-remove') {
        state.scratch.splice(Number(target.dataset.index), 1);
        commitScratch();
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
        commitScratch();
        renderScratch();
        return;
      }
      if (action === 'scratch-clear') {
        state.scratch = [];
        state.scratchConfirmId = '';
        persistScratch();   // 清空 is explicit: always write
        renderScratch();
        return;
      }
      if (action === 'scratch-save') {
        flushScratch();
        renderList();
        return;
      }
      if (action === 'scratch-rename') {
        state.activeListId = target.dataset.list || state.activeListId;
        state.renamingScratch = true;
        renderList();
        return;
      }
      if (action === 'scratch-delete') {
        // Two taps: the first arms that row, the second deletes the list
        const listId = target.dataset.list || state.activeListId;
        if (state.scratchConfirmId !== listId) {
          state.scratchConfirmId = listId;
          renderList();
          return;
        }
        if (runner && runner.isRunning()) runner.stop();
        state.scratchConfirmId = '';
        Storage.deleteScratchList(listId).then(() => loadData()).then(() => renderList());
        return;
      }
      if (action === 'scratch-start' || action === 'scratch-run-saved') {
        if (!runner) {
          UniversalInsert.showToast(T('runnerMissing'), 'error');
          showContextBanner();
          return;
        }
        if (runner.isRunning()) return;
        const listId = target.dataset.list || state.activeListId;
        const list = state.scratchLists.find(l => l.id === listId);
        if (list) {
          state.activeListId = list.id;
          state.scratch = list.items.slice();
          state.scratchName = list.name;
        }
        // "Start from line N" only applies when the run is launched from the
        // editor; launching from the list row always starts at the top.
        const fromEditor = state.view === 'scratch';
        const from = fromEditor
          ? Math.min(Math.max(1, state.startFrom || 1), Math.max(1, state.scratch.length))
          : 1;
        const items = from > 1 ? state.scratch.slice(from - 1) : state.scratch.slice();
        if (!items.length) return;
        state.runFrom = from;
        runScratchItems(items);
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
      if (action === 'force-stop') {
        forceStopRun('stuckStopped');
        return;
      }
      if (action === 'toggle-lang') {
        const next = lang === 'zh' ? 'en' : 'zh';
        setLang(next);
        try { Storage.saveSettings({ locale: next }); } catch (err) { /* ignore */ }
        render();
        return;
      }
      if (action === 'reload-page') {
        location.reload();
        return;
      }
      if (action === 'close') {
        if (state.automation.scratchAutoSave) flushScratch();
        else if (scratchDirty) discardScratch();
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

    const BALL_SIZE = 40;
    const EDGE_GAP = 8;

    /** Keep the ball fully inside the viewport (dragging used to push it off). */
    function clampPosition() {
      const vw = window.innerWidth || 0;
      const vh = window.innerHeight || 0;
      const maxRight = Math.max(EDGE_GAP, vw - BALL_SIZE - EDGE_GAP);
      const maxBottom = Math.max(EDGE_GAP, vh - BALL_SIZE - EDGE_GAP);
      state.position.right = Math.min(Math.max(EDGE_GAP, state.position.right), maxRight);
      state.position.bottom = Math.min(Math.max(EDGE_GAP, state.position.bottom), maxBottom);
      return state.position;
    }

    function saveOptions() {
      Storage.saveSettings({
        insertPanel: {
          right: state.position.right,
          bottom: state.position.bottom,
        },
      });
    }

    function applyPosition() {
      const ball = root.querySelector('.pv-ball');
      if (!ball) return;
      clampPosition();
      ball.style.right = state.position.right + 'px';
      ball.style.bottom = state.position.bottom + 'px';
      placePanel();
    }

    function placePanel() {
      if (!panel) return;
      clampPosition();

      const gap = 8;
      const ball = BALL_SIZE;
      const margin = EDGE_GAP;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      // Horizontal: never let the 300px panel hang off the left edge
      const width = panel.offsetWidth || 300;
      const maxRight = Math.max(margin, vw - width - margin);
      state.position.right = Math.min(Math.max(margin, state.position.right), maxRight);
      panel.style.right = state.position.right + 'px';

      const yBottom = vh - state.position.bottom;
      const yTop = yBottom - ball;
      const h = panel.offsetHeight || 300;

      const roomAbove = yTop - gap - margin;
      const roomBelow = vh - margin - yBottom - gap;

      if (h <= roomAbove) {
        // Above the ball, hugging it
        panel.style.maxHeight = '';
        panel.style.top = 'auto';
        panel.style.bottom = (state.position.bottom + ball + gap) + 'px';
      } else if (h <= roomBelow) {
        // Below the ball when there is no headroom
        panel.style.maxHeight = '';
        panel.style.bottom = 'auto';
        panel.style.top = (yBottom + gap) + 'px';
      } else {
        // Neither side fits: pin to the top and cap the height so it scrolls
        panel.style.bottom = 'auto';
        panel.style.top = margin + 'px';
        panel.style.maxHeight = Math.max(140, vh - margin * 2) + 'px';
      }
    }

    /**
     * Move the ball *and* the panel together from `handle`.
     *
     * The ball is not the only grab point any more: the panel header works too,
     * which is what people reach for once the panel is open.
     *
     * @param {Element} handle element that receives the gesture
     * @param {{ ignore?: (target: Element) => boolean, onTap?: () => void }} options
     */
    function makeDraggable(handle, options) {
      const opts = options || {};
      const ignore = opts.ignore || (() => false);
      let startX = 0;
      let startY = 0;
      let moved = false;
      let dragging = false;

      const stop = () => {
        dragging = false;
        if (panel) panel.classList.remove('is-dragging');
      };

      handle.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        if (ignore(e.target)) return;
        dragging = true;
        moved = false;
        startX = e.clientX;
        startY = e.clientY;
        try { handle.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        if (panel) panel.classList.add('is-dragging');
      });

      handle.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (!moved && Math.abs(dx) + Math.abs(dy) < 5) return;
        moved = true;
        state.position.right -= dx;
        state.position.bottom -= dy;
        clampPosition();
        startX = e.clientX;
        startY = e.clientY;
        applyPosition();
      });

      handle.addEventListener('pointerup', (e) => {
        if (!dragging) return;
        stop();
        try { handle.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        if (moved) {
          saveOptions();
          return;
        }
        if (typeof opts.onTap === 'function') opts.onTap();
      });

      handle.addEventListener('pointercancel', stop);
    }

    /** Surface an action failure instead of swallowing it. */
    /** The page's content script is orphaned (extension reloaded): tell the user. */
    function showContextBanner() {
      if (!banner || !panel) return;
      panel.classList.remove('hidden');
      const text = banner.querySelector('.pv-banner-text');
      const btn = banner.querySelector('.pv-banner-btn');
      if (text) text.textContent = T('bannerStale');
      if (btn) btn.textContent = T('reloadPage');
      banner.classList.remove('hidden');
    }

    function reportActionError(err) {
      console.error('[PromptVault] action failed:', err);
      const message = err && err.message ? err.message : String(err);
      if (/Extension context invalidated/i.test(message)) showContextBanner();
      if (window.UniversalInsert && UniversalInsert.showToast) {
        UniversalInsert.showToast(message, 'error');
      }
    }

    /** Recover a run whose events stopped arriving (e.g. paused out of sync). */
    function forceStopRun(reason) {
      const runner = window.PromptVaultSeriesRunner;
      if (!runner) return;
      runner.stop();
      // `stop()` only asks the loop to end; if it is parked in a wait with no
      // live event, `reset()` clears the flags so a reload is not required.
      setTimeout(() => {
        if (runner.isRunning() && typeof runner.reset === 'function') runner.reset();
        Storage.releaseScratchRun(state.runLockListId || state.activeListId);
        state.runLockListId = '';
        state.canPause = false;
        state.canSkip = false;
        state.stuck = false;
        state.paused = false;
        setRunStatus(T(reason || 'stopped'), '');
      }, 800);
    }

    /** Single timer for the watchdog, pause resync and the countdown. */
    function startRunMonitor() {
      if (state.runMonitor) return;
      state.runMonitor = setInterval(() => {
        const runner = window.PromptVaultSeriesRunner;
        if (!panel || !runner || !runner.isRunning()) return;
        if (!state.lastRunEventAt) {
          state.lastRunEventAt = Date.now();
          state.runKind = state.runKind || 'series';
          state.runTitle = state.runTitle || T('title');
        }

        // If the runner thinks it is paused but the UI does not, the internal
        // `waitWhilePaused()` loop would wait forever.
        if (runner.isPaused() && !state.paused && state.view === 'run') {
          renderRun();
        }

        if (state.view !== 'run') {
          state.runKind = state.runKind || 'series';
          state.runTitle = state.runTitle || T('title');
          state.canPause = true;
          state.status = T('startRun');
          state.progress = T('progress', 1, Math.max(1, (runner.current() || {}).total || 1));
          state.view = 'run';
          panel.classList.remove('hidden');
          render();
        }

        if (state.runKind === 'scratch' && state.activeListId) {
          Storage.heartbeatScratchRun(state.activeListId);
        }
        const minutes = Math.max(1, state.automation.stepTimeoutMin || 3);
        const since = state.lastRunEventAt || Date.now();
        if (runner.isPaused()) {
          state.lastRunEventAt = Date.now();   // a deliberate pause is not a hang
        } else if (Date.now() - since > minutes * 60000 + 30000) {
          if (!state.stuck) {
            state.stuck = true;
            console.warn('[PromptVault] no run event for a while — offering a reset');
            render();
          }
        } else if (state.status) {
          renderRun();   // refresh the countdown without a full re-render
        }
      }, 5000);
    }

    async function mount() {
      if (host) return;
      await loadAutomation();
      if (!state.automation.panel) return;   // disabled in Settings
      if (!isPanelAllowed()) return;

      // The composer may render a moment after the extension boots: re-check
      // once so auto-send is not permanently disabled on a slow page.
      setTimeout(() => {
        if (canAutoSend || !isSupportedPage()) return;
        canAutoSend = true;
        state.autoSend = state.automation.autoSend;
        if (panel && !panel.classList.contains('hidden') && state.view === 'list') renderList();
      }, 1500);
      host = document.createElement('div');
      host.id = 'promptvault-panel-host';
      host.style.all = 'initial';
      root = host.attachShadow({ mode: 'open' });

      const style = document.createElement('style');
      style.textContent = STYLE;

      const ball = el('div', 'pv-ball', '▶');
      ball.setAttribute('role', 'button');
      ball.setAttribute('data-tip', T('title'));

      panel = el('div', 'pv-panel hidden');
      panel.innerHTML = `
        <div class="pv-head">
          <button class="pv-icon-btn pv-back is-off" data-action="back">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="15 18 9 12 15 6"></polyline>
            </svg>
          </button>
          <span class="pv-title">${escapeHtml(T('title'))}</span>
          <button class="pv-lang" data-action="toggle-lang"></button>
          <button class="pv-icon-btn pv-x" data-action="close">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
              <line x1="6" y1="6" x2="18" y2="18"></line>
              <line x1="18" y1="6" x2="6" y2="18"></line>
            </svg>
          </button>
        </div>`;

      // Custom tooltip: the native one is styled by the OS and looks foreign
      tip = el('div', 'pv-tip');
      root.appendChild(tip);

      let tipTimer = null;
      let tipTarget = null;

      const hideTip = () => {
        if (tipTimer) { clearTimeout(tipTimer); tipTimer = null; }
        tipTarget = null;
        tip.classList.remove('is-on');
      };

      const showTip = (target) => {
        const text = target.getAttribute('data-tip');
        if (!text) return;
        tipTarget = target;
        tip.textContent = text;
        tip.classList.add('is-on');

        const rect = target.getBoundingClientRect();
        const box = tip.getBoundingClientRect();
        let left = Math.min(Math.max(8, rect.left), window.innerWidth - box.width - 8);
        let top = rect.bottom + 6;
        if (top + box.height > window.innerHeight - 8) top = rect.top - box.height - 6;
        top = Math.min(Math.max(8, top), window.innerHeight - box.height - 8);
        tip.style.left = left + 'px';
        tip.style.top = top + 'px';
      };

      const tipOwner = (node) => (node && node.closest ? node.closest('[data-tip]') : null);

      root.addEventListener('mouseover', (e) => {
        const target = tipOwner(e.target);
        if (!target || target === tipTarget) return;
        if (tipTimer) clearTimeout(tipTimer);
        tipTimer = setTimeout(() => showTip(target), 220);
      });
      root.addEventListener('mouseout', (e) => {
        const target = tipOwner(e.target);
        if (!target) return;
        if (e.relatedTarget && target.contains(e.relatedTarget)) return;
        hideTip();
      });
      root.addEventListener('pointerdown', hideTip);
      root.addEventListener('change', (e) => {
        if (!e.target.classList.contains('pv-from-select')) return;
        state.startFrom = Number(e.target.value) || 1;
      });

      // Pending edits (350ms debounce) used to be lost when the tab closed.
      // Flush on the way out — pagehide fires for close/reload/back.
      window.addEventListener('pagehide', () => {
        flushScratch();
        const activeRunner = window.PromptVaultSeriesRunner;
        if (activeRunner && activeRunner.isRunning()) Storage.releaseScratchRun(state.runLockListId || state.activeListId);
        state.runLockListId = '';
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) flushScratch();
      });
      window.addEventListener('scroll', hideTip, true);

      // Rotation / zoom / sidebar resize all change the viewport
      window.addEventListener('resize', () => {
        clampPosition();
        const ballEl = root && root.querySelector('.pv-ball');
        if (ballEl) {
          ballEl.style.right = state.position.right + 'px';
          ballEl.style.bottom = state.position.bottom + 'px';
        }
        placePanel();
      });

      // Stale-context banner: only shown when the extension was reloaded
      banner = el('div', 'pv-banner hidden');
      banner.innerHTML = `<span class="pv-banner-text"></span>
        <button class="pv-banner-btn" data-action="reload-page"></button>`;

      body = el('div', 'pv-body');
      foot = el('div', 'pv-foot');
      panel.appendChild(banner);
      panel.appendChild(body);
      panel.appendChild(foot);

      root.appendChild(style);
      root.appendChild(panel);
      // Dragging the panel header moves the whole widget as well
      const head = panel.querySelector('.pv-head');
      if (head) {
        makeDraggable(head, { ignore: (target) => Boolean(target && target.closest('button')) });
      }

      // The runner comes from another content script: if it is missing, the
      // page was loaded before an extension update and needs a refresh.
      if (!window.PromptVaultSeriesRunner) showContextBanner();

      root.appendChild(ball);
      root.appendChild(tip);   // last child: never painted under the panel
      document.documentElement.appendChild(host);

      root.addEventListener('click', (e) => {
        const target = e.target.closest('[data-action]');
        if (!target) return;
        // Checkboxes are handled by `change`, otherwise the state flips twice
        if (target.tagName === 'INPUT') return;
        e.preventDefault();
        // A thrown error used to make the button look "dead" with no feedback
        try {
          const ret = onAction(target.dataset.action, target);
          if (ret && typeof ret.catch === 'function') ret.catch(reportActionError);
        } catch (err) {
          reportActionError(err);
        }
      });
      // Editing a scratch line (inline or in the detail view) writes back to
      // storage, debounced.
      root.addEventListener('input', (e) => {
        const inline = e.target.closest('.pv-srow-edit');
        const detail = e.target.closest('.pv-detail-edit');
        if (!inline && !detail) return;
        const index = Number(inline ? inline.dataset.textIndex : detail.dataset.detailIndex);
        if (!Number.isInteger(index) || !state.scratch[index]) return;
        state.scratch[index].text = (inline || detail).value;
        if (inline) growPanelTextarea(inline);
        persistScratchSoon();
      });

      makeDraggable(ball, { onTap: () => onAction('open') });
      // Rescue hatch: if the ball ever ends up somewhere unreachable, a
      // double click puts it back in the corner.
      ball.addEventListener('dblclick', (e) => {
        e.preventDefault();
        e.stopPropagation();
        state.position = { right: 18, bottom: 96 };
        clampPosition();
        applyPosition();
        saveOptions();
      });
      applyPosition();

      const settings = await Storage.getSettings();
      const saved = settings && settings.insertPanel;
      if (saved) {
        state.autoSend = saved.autoSend !== false;
        state.waitReply = saved.waitReply !== false;
        if (typeof saved.right === 'number') state.position.right = saved.right;
        if (typeof saved.bottom === 'number') state.position.bottom = saved.bottom;
        applyPosition();
      }

      await loadData();
      render();
      startRunMonitor();
    }

    // The popup's "Run on page" button asks us to start the scratch list
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((message, sender, respond) => {
        if (!message || message.action !== 'runScratch') return;
        (async () => {
          if (!host) await mount();
          if (!state.automation.panel || !panel) {
            respond({ ok: false, reason: 'disabled' });
            return;
          }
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
          state.runFrom = 1;   // launched from the popup: always the whole list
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

        const beforeLang = lang;
        Storage.getScratchRunLock(state.activeListId).then(lock => {
          let ownId = '';
          try { ownId = sessionStorage.getItem('promptvault-tab-id') || ''; } catch (e) { /* ignore */ }
          state.busyInTab = lock && lock.tabId !== ownId ? lock.listId : '';
        }).catch(() => {});
        loadAutomation().then(automation => {
          if (lang !== beforeLang && panel && !panel.classList.contains('hidden')) {
            render();
          }
          const runner = window.PromptVaultSeriesRunner;

          // Master switch off, or narrowed to one site: drop the panel here
          const shouldHide = !automation.panel || !isPanelAllowed();
          if (shouldHide) {
            if (runner && runner.isRunning()) runner.stop();
            if (host) {
              host.remove();
              host = null;
              root = null;
              panel = null;
              body = null;
              foot = null;
            }
            return;
          }

          if (runner && runner.isRunning()) return;
          loadData().then(() => {
            if (panel && !panel.classList.contains('hidden') && state.view === 'list') render();
          });
        });
      });
    }

    document.addEventListener('keydown', (e) => {
      if (!e.altKey || !e.shiftKey) return;
      // e.code is layout independent: Alt+Shift+S yields "ß" on some layouts
      if (e.code !== 'KeyS' && String(e.key).toLowerCase() !== 's') return;
      e.preventDefault();
      if (state.automation && (state.automation.panel === false || !isPanelAllowed())) return;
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