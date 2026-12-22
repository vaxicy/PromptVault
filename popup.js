/**
 * PromptVault Popup - Main UI Logic (i18n supported)
 * Product positioning: AI Prompt Manager (simple, lightweight)
 */
(async function () {
  'use strict';

  // State
  let currentTab = 'prompts';
  // Must be initialised before the first renderAll(): the card templates read
  // it, and a `let` declared further down would throw a TDZ error there.
  let seriesIndex = new Map();   // promptId -> { seriesId, name, index, total, members }
  // promptId -> start | mid | end | solo, recomputed per render from what is
  // actually visible, so the connector never pokes out of the shown block.
  let seriesEdges = new Map();
  let editingPromptId = null;
  let editingFolderId = null;
  let currentFolderFilter = null;
  let showHiddenOnly = false;   // list shows only hidden prompts
let isBatchMode = false;
  let selectedPromptIds = new Set();
  let recentUsageCollapsed = false;
  let currentSortMode = 'smart'; // smart | updatedAt | createdAt | title | usageCount
  let currentGroupSortMode = 'folderName'; // folderName | recent | updatedAt | usageCount
  let enableDragSort = true; // allow drag-to-reorder in every sort mode
  let displayMode = 'list'; // list | grouped
  let isPromptDragSorting = false;
  let suppressPromptCardClickUntil = 0;
  let currentTags = []; // Current tags being edited
  let allTagsList = []; // [{tag, key, count}]
  let tagModalMode = 'create';
  let tagModalOriginalName = '';
  const PAYPAL_DONATION_URL = 'https://www.paypal.com/ncp/payment/3ZZGQLA3U2GZQ';
  // True while a trash-related confirm dialog is pending, so the generic
  // cancel handler knows to only dismiss the dialog (not every modal)
  let pendingTrashConfirm = false;

  // Settings snapshot (for Apply/Cancel)
  let settingsSnapshot = null;
  function snapshotSettings() {
    return {
      language: document.getElementById('setting-language').value,
      showBadge: document.getElementById('setting-show-badge').checked,
      showRecent: document.getElementById('setting-show-recent').checked,
      autoTopAfterUse: document.getElementById('setting-auto-top')?.checked,
      insertTopAfterUse: document.getElementById('setting-insert-top')?.checked,
      autoSendAfterInsert: document.getElementById('setting-auto-send')?.checked ?? false,
      enableDragSort: document.getElementById('setting-drag-sort')?.checked ?? false,
      defaultFolder: document.getElementById('setting-default-folder').value,
      displayMode: document.getElementById('setting-display-mode').value,
      enableTrash: document.getElementById('setting-enable-trash')?.checked ?? false,
    };
  }

  function setTooltip(element, label, placement = 'top') {
    if (!element || !label) return;
    element.removeAttribute('title');
    element.dataset.tooltip = label;
    element.dataset.tooltipPlacement = placement;
    element.setAttribute('aria-label', label);
  }

  function isGroupedSortMode() {
    return displayMode === 'grouped';
  }

  function getActiveSortMode() {
    return isGroupedSortMode() ? currentGroupSortMode : currentSortMode;
  }

  /**
   * Drag-and-drop reordering.
   * The standalone "custom" sort mode was merged into "smart", which is why
   * smart always allows dragging. The setting widens that to every mode.
   */
  function isDragSortEnabled() {
    if (isBatchMode) return false;
    if (enableDragSort) return true;
    return getActiveSortMode() === 'smart';
  }

  function getSortOptions() {
    if (isGroupedSortMode()) {
      return [
        ['folderName', i18n.t('sort_group_folder')],
        ['recent', i18n.t('sort_group_recent')],
        ['updatedAt', i18n.t('sort_group_updated')],
        ['usageCount', i18n.t('sort_group_usage')],
      ];
    }

    return [
      ['smart', i18n.t('sort_smart')],
      ['updatedAt', i18n.t('sort_updated')],
      ['createdAt', i18n.t('sort_created')],
      ['title', i18n.t('sort_title')],
      ['usageCount', i18n.t('sort_usage')],
    ];
  }

  function updateSortSelectOptions() {
    const sortSelect = document.getElementById('sort-select');
    if (!sortSelect) return;

    sortSelect.innerHTML = getSortOptions()
      .map(([value, label]) => `<option value="${value}">${escapeHtml(label)}</option>`)
      .join('');
    sortSelect.value = getActiveSortMode();
    setTooltip(
      sortSelect,
      i18n.t(isGroupedSortMode() ? 'sort_group_tooltip' : 'sort_list_tooltip'),
      'bottom'
    );
  }

  async function persistSortModes() {
    const settings = await Storage.getSettings();
    settings.sortMode = currentSortMode;
    settings.groupSortMode = currentGroupSortMode;
    await Storage.saveSettings(settings);
  }

  // Initialize
  await i18n.loadLocale();
  applyTranslations();
  await Storage.init();
  // Legacy data may have a prompt in several series; keep only the newest one.
  await Storage.normalizeSeriesOwnership();
  await loadSettings();
  await loadAllTags();
  initTagInput();
  await renderAll();
  updateHiddenButton();

  // Event Listeners
  initEventListeners();

  // Upgrade every native <select> to the custom dropdown
  enhanceAllSelects();

  /**
   * Apply all translations to static DOM elements
   */
  function applyTranslations() {
    // Header
    document.querySelector('.logo').textContent = i18n.t('app_title');

    // Search placeholder
    document.getElementById('search-input').placeholder = i18n.t('search_placeholder');

    // Tab buttons
    const tabLabels = {
      'prompts': i18n.t('tab_prompts'),
      'folders': i18n.t('tab_folders'),
      'tags': i18n.t('tab_tags'),
      'pinned': i18n.t('tab_pinned'),
      'series': i18n.t('tab_series'),
    };
    document.querySelectorAll('.nav-tab').forEach(tab => {
      const key = tab.dataset.tab;
      const svg = tab.querySelector('svg');
      tab.innerHTML = '';
      if (svg) tab.appendChild(svg);
      // No leading space: the flex `gap` already separates icon and label
      tab.appendChild(document.createTextNode(tabLabels[key]));
    });

    // Buttons
    document.getElementById('btn-new-prompt').innerHTML =
      `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
        <line x1="12" y1="5" x2="12" y2="19"></line>
        <line x1="5" y1="12" x2="19" y2="12"></line>
      </svg>`;
    const btnNewPrompt = document.getElementById('btn-new-prompt');
    setTooltip(btnNewPrompt, i18n.t('btn_new_prompt'), 'bottom');
    const btnNewSeries = document.getElementById('btn-new-series');
    if (btnNewSeries) setTooltip(btnNewSeries, i18n.t('series_new'), 'bottom');
    document.getElementById('btn-new-folder').innerHTML =
      `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <line x1="12" y1="5" x2="12" y2="19"></line>
        <line x1="5" y1="12" x2="19" y2="12"></line>
      </svg> ` + i18n.t('btn_new_folder');

    // Settings modal labels
    const defaultFolderLabel = document.querySelector('[for="setting-default-folder"]');
    if (defaultFolderLabel) defaultFolderLabel.textContent = i18n.t('label_default_folder');
    const languageLabel = document.querySelector('[for="setting-language"]');
    if (languageLabel) languageLabel.textContent = i18n.t('label_language');

    document.getElementById('btn-clear-data').textContent = i18n.t('btn_clear_data');

    // Settings modal title
    const settingsTitle = document.querySelector('#settings-modal .modal-header h2');
    if (settingsTitle) settingsTitle.textContent = i18n.t('modal_settings');

    // Settings modal - data management section
    const dataMgmtHeading = document.querySelector('[data-i18n="data_management"]');
    if (dataMgmtHeading) dataMgmtHeading.textContent = i18n.t('data_management');
    const preferencesHeading = document.querySelector('[data-i18n="settings_preferences"]');
    if (preferencesHeading) preferencesHeading.textContent = i18n.t('settings_preferences');
    const importBtnText = document.querySelector('#btn-import span[data-i18n]');
    if (importBtnText) importBtnText.textContent = i18n.t('btn_import');
    const exportBtnText = document.querySelector('#btn-export span[data-i18n]');
    if (exportBtnText) exportBtnText.textContent = i18n.t('btn_export');
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.dataset.i18n;
      const text = i18n.t(key);
      if (text && text !== key) el.textContent = text;
    });
    // Confirm dialog defaults
    document.getElementById('confirm-ok').textContent = i18n.t('btn_confirm');

    // Language selector options
    const langSelect = document.getElementById('setting-language');
    if (langSelect) {
      langSelect.querySelector('[value="zh"]').textContent = i18n.t('lang_zh');
      langSelect.querySelector('[value="en"]').textContent = i18n.t('lang_en');
      langSelect.value = i18n.getLocale();
    }

    // Default folder option
    const defaultOpt = document.querySelector('#prompt-folder option[value="default"]');
    if (defaultOpt) defaultOpt.textContent = i18n.t('folder_uncategorized');
    const settingDefaultOpt = document.querySelector('#setting-default-folder option[value="default"]');
    if (settingDefaultOpt) settingDefaultOpt.textContent = i18n.t('folder_uncategorized');

    // Tab headings
    const h2Folders = document.querySelector('#tab-folders .tab-header h2');
    if (h2Folders) h2Folders.textContent = i18n.t('heading_folders');
    const h2Tags = document.getElementById('heading-tags');
    if (h2Tags) h2Tags.textContent = i18n.t('heading_tags');
    const tagSearchInput = document.getElementById('tag-search-input');
    if (tagSearchInput) tagSearchInput.placeholder = i18n.t('tag_search_placeholder');
    const btnNewTag = document.getElementById('btn-new-tag');
    if (btnNewTag) {
      btnNewTag.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <line x1="12" y1="5" x2="12" y2="19"></line>
          <line x1="5" y1="12" x2="19" y2="12"></line>
        </svg>
        ${i18n.t('btn_new_tag')}`;
    }
    const tagsEmptyTitle = document.getElementById('tags-empty-title');
    if (tagsEmptyTitle) tagsEmptyTitle.textContent = i18n.t('empty_no_tags');
    const tagsEmptyHint = document.getElementById('tags-empty-hint');
    if (tagsEmptyHint) tagsEmptyHint.textContent = i18n.t('empty_tags_hint');
    const h2Pinned = document.getElementById('heading-pinned');
    if (h2Pinned) h2Pinned.textContent = i18n.t('heading_pinned_prompts');

    // Button tooltips
    const btnSettings = document.getElementById('btn-settings');
    setTooltip(btnSettings, i18n.t('settings_title'), 'bottom');
    const btnTheme = document.getElementById('btn-theme');
    updateThemeTooltip(btnTheme);
    updateSortSelectOptions();

    // Settings modal close button
    const settingsCloseBtn = document.querySelector('#settings-modal .modal-cancel');
    if (settingsCloseBtn) settingsCloseBtn.textContent = i18n.t('btn_close');

    // Batch manage button
    const btnBatchManage = document.getElementById('btn-batch-manage');
    if (btnBatchManage) {
      setTooltip(btnBatchManage, i18n.t('btn_batch_manage'), 'bottom');
      btnBatchManage.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="9 11 12 14 22 4"></polyline>
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
        </svg>`;
    }

    // Batch actions bar
    document.getElementById('batch-selected-count').textContent =
      i18n.t('batch_selected_count', 0);
    const emptyNewPromptBtn = document.getElementById('btn-empty-new-prompt');
    if (emptyNewPromptBtn) emptyNewPromptBtn.textContent = i18n.t('empty_action_new_prompt');
    const emptyViewAllBtn = document.getElementById('btn-empty-view-all');
    if (emptyViewAllBtn) emptyViewAllBtn.textContent = i18n.t('empty_action_view_all');
    const batchMoveOpt = document.querySelector('#batch-folder-select option[value=""]');
    if (batchMoveOpt) batchMoveOpt.textContent = i18n.t('batch_move_to_folder');
    const btnBatchMove = document.getElementById('btn-batch-move');
    if (btnBatchMove) btnBatchMove.textContent = i18n.t('btn_batch_move');
    const btnBatchCancel = document.getElementById('btn-batch-cancel');
    if (btnBatchCancel) btnBatchCancel.textContent = i18n.t('btn_batch_cancel');

    // Prompt/Folder modals - static labels
    document.getElementById('prompt-modal-title').textContent = i18n.t('modal_new_prompt');
    document.querySelector('[for="prompt-title"]').textContent = i18n.t('label_title');
    document.getElementById('prompt-title').placeholder = i18n.t('placeholder_title');
    document.querySelector('[for="prompt-content"]').textContent = i18n.t('label_content');
    document.getElementById('prompt-content').placeholder = i18n.t('placeholder_content');
    document.querySelector('[for="prompt-folder"]').textContent = i18n.t('label_folder');
    document.querySelector('#prompt-modal .modal-cancel').textContent = i18n.t('btn_cancel');
    document.getElementById('btn-save-prompt').textContent = i18n.t('btn_save');
    document.querySelector('#tag-modal .modal-cancel').textContent = i18n.t('btn_cancel');
    document.getElementById('btn-save-tag').textContent = i18n.t('btn_save');
    const tagNameLabel = document.getElementById('tag-name-label');
    if (tagNameLabel) tagNameLabel.textContent = i18n.t('label_tag_name');
    const tagNameInput = document.getElementById('tag-name-input');
    if (tagNameInput) tagNameInput.placeholder = i18n.t('placeholder_tag_name');

    document.getElementById('folder-modal-title').textContent = i18n.t('modal_new_folder');
    document.querySelector('[for="folder-name"]').textContent = i18n.t('label_name');
    document.getElementById('folder-name').placeholder = i18n.t('placeholder_folder_name');
    document.querySelector('[for="folder-color"]').textContent = i18n.t('label_color');
    document.querySelector('#folder-modal .modal-cancel').textContent = i18n.t('btn_cancel');
    document.getElementById('btn-save-folder').textContent = i18n.t('btn_save') + ' ' + i18n.t('heading_folders');

    // Confirm dialog
    document.getElementById('confirm-message').textContent = i18n.t('confirm_delete_prompt_msg');
    document.querySelector('#confirm-dialog .modal-cancel').textContent = i18n.t('btn_cancel');

    // Variable guide code samples (not covered by data-i18n since they are
    // copied verbatim by the copy buttons)
    const syntaxCode = document.getElementById('guide-syntax-code');
    if (syntaxCode) syntaxCode.textContent = i18n.t('variable_guide_syntax_code');
    const exampleCode = document.getElementById('guide-example-code');
    if (exampleCode) exampleCode.textContent = i18n.t('variable_guide_example_code');
  }

  /**
   * Initialize all event listeners
   */
  function initEventListeners() {
    // Navigation tabs
    document.querySelectorAll('.nav-tab').forEach(tab => {
      tab.addEventListener('click', () => switchTab(tab.dataset.tab));
    });

    // Search
    const searchInput = document.getElementById('search-input');
    searchInput.addEventListener('input', debounce(handleSearch, 300));
    searchInput.addEventListener('focus', () => renderPrompts());
    searchInput.addEventListener('blur', () => {
      setTimeout(() => renderPrompts(), 120);
    });
    document.getElementById('btn-clear-search').addEventListener('click', () => {
      searchInput.value = '';
      handleSearch();
    });

    document.getElementById('tag-search-input')?.addEventListener('input', () => {
      renderTagsManager();
    });
    document.getElementById('btn-new-tag')?.addEventListener('click', () => {
      createTag();
    });
    document.getElementById('search-context').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-clear-filter]');
      if (!btn) return;

      const type = btn.dataset.clearFilter;
      if (type === 'query') {
        searchInput.value = '';
      } else if (type === 'folder') {
        currentFolderFilter = null;
        updatePromptsHeader();
      }
      handleSearch();
    });

    initPromptEditorEnhancements();
    initExportFormatMenu();
    initTrashControls();
    initVariableGuide();

    // New prompt button
    document.getElementById('btn-new-prompt').addEventListener('click', () => openPromptModal());
    document.getElementById('btn-empty-new-prompt')?.addEventListener('click', () => {
      const query = document.getElementById('search-input').value.trim();
      if (query) {
        document.getElementById('search-input').value = '';
        handleSearch();
      } else if (currentFolderFilter) {
        currentFolderFilter = null;
        updatePromptsHeader();
        renderPrompts();
      } else {
        openPromptModal();
      }
    });
    document.getElementById('btn-empty-view-all')?.addEventListener('click', () => {
      document.getElementById('search-input').value = '';
      currentFolderFilter = null;
      switchTab('prompts');
    });

    // Batch manage button
    document.getElementById('btn-batch-manage').addEventListener('click', toggleBatchMode);
    document.getElementById('btn-show-hidden')?.addEventListener('click', toggleHiddenView);
    document.getElementById('btn-batch-hide')?.addEventListener('click', hideSelectedPrompts);
    document.getElementById('btn-batch-cancel').addEventListener('click', exitBatchMode);
    document.getElementById('btn-batch-move').addEventListener('click', batchMoveToFolder);
    document.getElementById('btn-batch-series')?.addEventListener('click', openBatchSeriesModal);
    document.getElementById('batch-series-list')?.addEventListener('click', async (e) => {
      const pick = e.target.closest('[data-batch-series]');
      if (pick) {
        await addSelectionToSeries(pick.dataset.batchSeries);
        return;
      }
      if (e.target.closest('[data-batch-series-new]')) {
        const preset = [...selectedPromptIds];
        closeAllModals();
        await openSeriesModal(null, preset);
      }
    });
    document.getElementById('batch-folder-select').addEventListener('change', updateBatchMoveButton);
    document.getElementById('btn-batch-select-all').addEventListener('click', toggleSelectAll);

    // New folder button
    document.getElementById('btn-new-folder').addEventListener('click', () => openFolderModal());

    // Series tab: list, editor and playback
    document.getElementById('btn-new-series')?.addEventListener('click', () => openSeriesModal());
    const seriesListEl = document.getElementById('series-list');
    seriesListEl?.addEventListener('click', onSeriesListClick);
    seriesListEl?.addEventListener('dragstart', startSeriesDrag);
    seriesListEl?.addEventListener('dragover', overSeriesDrag);
    seriesListEl?.addEventListener('drop', dropSeriesStep);
    seriesListEl?.addEventListener('dragend', endSeriesDrag);

    document.getElementById('series-steps')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-remove-id]');
      if (!btn) return;
      removeDraftPrompt(btn.dataset.removeId);
      renderSeriesEditor();
    });

    // Drag the rows to reorder the steps without removing and re-adding them
    const seriesStepsEl = document.getElementById('series-steps');
    seriesStepsEl?.addEventListener('dragstart', onSeriesEditDragStart);
    seriesStepsEl?.addEventListener('dragover', onSeriesEditDragOver);
    seriesStepsEl?.addEventListener('drop', onSeriesEditDrop);
    seriesStepsEl?.addEventListener('dragend', endSeriesEditDrag);

    // The "add prompt" list is a drag source too (and a drop target to remove)
    const seriesAvailableEl = document.getElementById('series-available');
    seriesAvailableEl?.addEventListener('dragstart', onSeriesAvailableDragStart);
    seriesAvailableEl?.addEventListener('dragover', onSeriesAvailableDragOver);
    seriesAvailableEl?.addEventListener('drop', onSeriesAvailableDrop);
    seriesAvailableEl?.addEventListener('dragend', endSeriesEditDrag);
    document.getElementById('series-available')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-add-id]');
      if (!btn) return;
      addSeriesDraftPrompt(btn.dataset.addId);
    });

    // Search inside the "add prompts" list. The input lives outside the list,
    // so re-rendering keeps the caret where the user left it.
    document.getElementById('series-prompt-search')?.addEventListener('input', (e) => {
      seriesSearchQuery = e.target.value;
      renderSeriesAvailable();
    });
    document.getElementById('series-prompt-search')?.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      if (!seriesSearchQuery.trim()) return;
      const first = document.querySelector('#series-available [data-add-id]');
      if (first) addSeriesDraftPrompt(first.dataset.addId);
    });
    document.getElementById('btn-series-create-prompt')?.addEventListener('click', () => {
      openPromptModal(null, { fromSeries: true });
    });

    // Scratch run: hand-written lines + a separate library picker
    document.getElementById('btn-scratch')?.addEventListener('click', openScratchModal);
    document.getElementById('btn-scratch-add')?.addEventListener('click', () => addScratchLine(true));
    document.getElementById('btn-scratch-pick')?.addEventListener('click', openScratchPicker);
    document.getElementById('btn-scratch-run')?.addEventListener('click', runScratchOnPage);

    document.getElementById('scratch-list')?.addEventListener('input', (e) => {
      const input = e.target.closest('.scratch-row-input');
      if (!input) return;
      const index = Number(input.dataset.textIndex);
      if (!scratchItems[index]) return;
      scratchItems[index].text = input.value;
      autoGrowScratchTextarea(input);
      const runBtn = document.getElementById('btn-scratch-run');
      if (runBtn) runBtn.disabled = !scratchUsableItems().length;
      commitScratchSoon();
    });

    document.getElementById('scratch-list')?.addEventListener('click', async (e) => {
      const dupBtn = e.target.closest('[data-dup-index]');
      if (dupBtn) {
        const i = Number(dupBtn.dataset.dupIndex);
        const item = scratchItems[i];
        if (!item) return;
        let copy;
        if (typeof item.text === 'string') {
          copy = { text: scratchAutoInc ? Storage.bumpTrailingNumber(item.text) : item.text };
        } else {
          copy = { promptId: item.promptId };
        }
        scratchItems.splice(i + 1, 0, copy);
        renderScratch();
        await commitScratch();
        const next = document.querySelector(`.scratch-row-input[data-text-index="${i + 1}"]`);
        if (next) {
          next.focus();
          next.select();
          next.scrollIntoView({ block: 'nearest' });
        }
        return;
      }
      const removeBtn = e.target.closest('[data-remove-index]');
      if (removeBtn) {
        scratchItems.splice(Number(removeBtn.dataset.removeIndex), 1);
        renderScratch();
        await commitScratch();
        return;
      }
      const moveBtn = e.target.closest('[data-move-index]');
      if (moveBtn) {
        moveScratchItem(Number(moveBtn.dataset.moveIndex), Number(moveBtn.dataset.dir));
      }
    });

    document.getElementById('scratch-picker-search')?.addEventListener('input', renderScratchPicker);

    // The picker is a layer on top of the scratch dialog: closing it must not
    // close the dialog underneath (the generic .modal-close would).
    const closePicker = () => {
      document.getElementById('scratch-picker-modal')?.classList.add('hidden');
      renderScratch();
    };
    document.getElementById('btn-scratch-picker-done')?.addEventListener('click', closePicker);
    document.getElementById('btn-scratch-picker-close')?.addEventListener('click', closePicker);
    document.getElementById('scratch-picker-list')?.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-pick-id]');
      if (!btn || btn.disabled) return;
      scratchItems.push({ promptId: btn.dataset.pickId });
      await commitScratch();
      renderScratchPicker();
      renderScratch();
    });
    document.getElementById('btn-series-save')?.addEventListener('click', saveSeriesFromModal);
    document.getElementById('series-name')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveSeriesFromModal();
      }
    });

    document.getElementById('btn-series-insert')?.addEventListener('click', () => insertSeriesStep());
    document.getElementById('btn-series-next')?.addEventListener('click', () => advanceSeriesPlay());
    document.getElementById('btn-series-copy')?.addEventListener('click', async () => {
      if (!seriesPlay) return;
      const prompt = currentSeriesStep();
      if (!prompt) return;

      const content = await resolvePromptContent(prompt, 'copy');
      // The variable dialog closes every modal — bring playback back first
      if (!seriesPlay) return;
      openModal('series-play-modal');
      if (content === null) return;

      await copyPromptToClipboard(prompt.id, content, false);
      if (seriesPlay) renderSeriesPlay();
    });
    document.getElementById('btn-series-prev')?.addEventListener('click', () => {
      if (!seriesPlay || seriesPlay.index === 0) return;
      seriesPlay.index -= 1;
      seriesPlay.choice = 0;
      seriesPlay.inserted = false;
      renderSeriesPlay();
    });

    // Branch picker inside playback: choose which alternative of this step to use
    document.getElementById('series-play-choices')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-choice]');
      if (!btn || !seriesPlay) return;
      seriesPlay.choice = Number(btn.dataset.choice) || 0;
      seriesPlay.inserted = false;   // a different alternative hasn't been used yet
      renderSeriesPlay();
    });
    document.querySelector('#series-play-modal .modal-close')
      ?.addEventListener('click', () => { seriesPlay = null; });
    document.getElementById('btn-save-tag')?.addEventListener('click', saveTagFromModal);
    document.getElementById('tag-name-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveTagFromModal();
      }
    });

    // Save prompt button
    document.getElementById('btn-save-prompt').addEventListener('click', savePrompt);

    // Save folder button
    document.getElementById('btn-save-folder').addEventListener('click', saveFolder);

    // Import/Export
    document.getElementById('btn-import').addEventListener('click', importData);
    document.getElementById('btn-export').addEventListener('click', exportData);
    // Empty-state onboarding reuses the same import flow
    document.getElementById('btn-empty-import')?.addEventListener('click', importData);

    // Ctrl/Cmd+Z undoes the last destructive edit made in the popup.
    // Inputs and textareas keep their native undo.
    document.addEventListener('keydown', (event) => {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return;
      if (event.key.toLowerCase() !== 'z') return;

      const target = event.target;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }

      event.preventDefault();
      performUndo();
    });

    document.getElementById('btn-open-wechat-support')?.addEventListener('click', openWechatSupport);
    document.getElementById('btn-paypal-support')?.addEventListener('click', openPaypalSupport);

    // Settings - open modal (load values + snapshot)
    document.getElementById('btn-settings').addEventListener('click', async () => {
      openModal('settings-modal');
      await loadSettings();
      settingsSnapshot = snapshotSettings();
    });
    document.getElementById('btn-clear-data').addEventListener('click', clearAllData);

    // Theme toggle
    document.getElementById('btn-theme').addEventListener('click', toggleDarkMode);

    // Settings - Apply
    document.getElementById('btn-settings-apply').addEventListener('click', applySettings);

    // Settings - Cancel
    document.getElementById('btn-settings-cancel').addEventListener('click', () => {
      closeAllModals();
    });

    // Modal close buttons
    document.querySelectorAll('.modal-close').forEach(btn => {
      btn.addEventListener('click', () => closeAllModals());
    });

    // Modal cancel buttons
    document.querySelectorAll('.modal-cancel').forEach(btn => {
      btn.addEventListener('click', () => closeAllModals());
    });

    // Close modals on backdrop click
    document.querySelectorAll('.modal').forEach(modal => {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeAllModals();
      });
    });

    // Toggle recent usage collapse/expand
    const recentToggle = document.getElementById('recent-usage-toggle');
    if (recentToggle) {
      recentToggle.addEventListener('click', () => {
        recentUsageCollapsed = !recentUsageCollapsed;
        renderRecentUsage();
      });
    }

    // Clear all recent usage
    const btnClearRecent = document.getElementById('btn-clear-recent');
    if (btnClearRecent) {
      btnClearRecent.addEventListener('click', async (e) => {
        e.stopPropagation();
        await confirmDelete('clear_recent');
      });
    }

    // Sort select
    const sortSelect = document.getElementById('sort-select');
    if (sortSelect) {
      updateSortSelectOptions();
      sortSelect.addEventListener('change', async () => {
        if (isGroupedSortMode()) {
          currentGroupSortMode = sortSelect.value;
        } else {
          currentSortMode = sortSelect.value;
        }
        await persistSortModes();
        renderPrompts();
      });
    }

  }

  /**
   * Tag Selector - inline tag bar
   */
  async function loadAllTags() {
    allTagsList = await Storage.getAllTags();
  }

  function initTagInput() {
    const tagsInput = document.getElementById('prompt-tags');
    const tagsList = document.getElementById('tags-list');
    const suggestions = document.getElementById('tags-suggestions');

    if (!tagsInput || !tagsList || !suggestions) return;

    document.getElementById('tags-container')?.addEventListener('click', () => {
      tagsInput.focus();
    });

    // Input → filter suggestions
    tagsInput.addEventListener('input', () => {
      renderAvailableTags();
    });

    // Enter → add typed tag
    tagsInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addTagFromInput();
      }
    });

    tagsInput.addEventListener('blur', () => {
      addTagFromInput();
    });

    // Initial render
    renderAvailableTags();
  }

  function renderAvailableTags() {
    const suggestions = document.getElementById('tags-suggestions');
    const tagsInput = document.getElementById('prompt-tags');
    if (!suggestions) return;

    const query = tagsInput ? tagsInput.value.trim().toLowerCase() : '';

    // Filter: not already selected, matches query (if any)
    let filtered = allTagsList.filter(t =>
      (!query || t.key.includes(query))
    );

    if (filtered.length === 0 && !query) {
      // Show all tags when no query
      filtered = allTagsList;
    }

    if (filtered.length === 0) {
      suggestions.innerHTML = '';
      return;
    }

    suggestions.innerHTML = `<span class="tags-suggestions-label">可用标签：</span>` +
      filtered.map(t => {
        const isSelected = currentTags.some(ct => ct.toLowerCase() === t.key);
        const cls = isSelected ? 'tags-suggestion-item selected' : 'tags-suggestion-item';
        const check = isSelected ? ' ✓' : '';
        return `<span class="${cls}" data-tag="${escapeHtml(t.tag)}">${escapeHtml(t.tag)}${check}</span>`;
      }).join('');

    // Click handler
    suggestions.querySelectorAll('.tags-suggestion-item').forEach(el => {
      el.addEventListener('click', () => {
        toggleTag(el.dataset.tag);
      });
    });
  }

  function toggleTag(tagName) {
    const idx = currentTags.findIndex(t => t.toLowerCase() === tagName.toLowerCase());
    if (idx >= 0) {
      currentTags.splice(idx, 1);
    } else {
      // Use original casing from allTagsList
      const existing = allTagsList.find(t => t.key === tagName.toLowerCase());
      currentTags.push(existing ? existing.tag : tagName);
    }
    renderTagsList();
  }

  function addTagFromInput() {
    const tagsInput = document.getElementById('prompt-tags');
    if (!tagsInput) return;
    let tag = tagsInput.value.trim();
    if (!tag) return;

    // Deduplication: check if a tag with the same name (case-insensitive) already exists
    const existing = allTagsList.find(t => t.key === tag.toLowerCase());
    if (existing) {
      tag = existing.tag;
    }

    if (currentTags.some(t => t.toLowerCase() === tag.toLowerCase())) {
      tagsInput.value = '';
      renderAvailableTags();
      return;
    }

    currentTags.push(tag);
    renderTagsList();
    tagsInput.value = '';
    renderAvailableTags();
    tagsInput.focus();
  }

  function renderTagsList() {
    const tagsList = document.getElementById('tags-list');
    if (!tagsList) return;

    tagsList.innerHTML = currentTags.map(tag => `
      <span class="tag-item">
        ${escapeHtml(tag)}
        <span class="tag-remove" data-tag="${escapeHtml(tag)}">×</span>
      </span>
    `).join('');

    // Add remove handlers
    tagsList.querySelectorAll('.tag-remove').forEach(btn => {
      btn.addEventListener('click', () => {
        const tag = btn.dataset.tag;
        currentTags = currentTags.filter(t => t !== tag);
        renderTagsList();
      });
    });

    // Update available tags to reflect selection
    renderAvailableTags();
  }

  function setTags(tags) {
    currentTags = [...(tags || [])];
    renderTagsList();
  }

  /**
   * Get currently visible prompts (respecting folder filter and search)
   */
  async function getVisiblePrompts() {
    let prompts = await getBasePrompts();
    const folders = await Storage.getFolders();
    const query = document.getElementById('search-input').value.trim();
    if (query) {
      prompts = Storage.filterAndRankPrompts(prompts, query, { folders });
    }
    return prompts;
  }

  async function getBasePrompts() {
    let prompts;
    if (currentFolderFilter) {
      prompts = await Storage.getPromptsByFolder(currentFolderFilter);
    } else {
      prompts = await Storage.getPrompts();
    }

    // Hidden prompts live in their own view, so near-duplicates cannot be
    // clicked by accident.
    return prompts.filter(p => (showHiddenOnly ? p.hidden === true : p.hidden !== true));
  }

  /**
   * Toggle select all / deselect all
   */
  async function toggleSelectAll() {
    const prompts = await getVisiblePrompts();
    const allSelected = prompts.length > 0 && prompts.every(p => selectedPromptIds.has(p.id));

    if (allSelected) {
      selectedPromptIds.clear();
    } else {
      prompts.forEach(p => selectedPromptIds.add(p.id));
    }

    updateBatchActionsBar();
    renderPrompts();
  }

  /**
   * Toggle batch mode
   */
  function toggleBatchMode() {
    isBatchMode = !isBatchMode;
    if (isBatchMode) {
      selectedPromptIds.clear();
      document.getElementById('btn-batch-manage').classList.add('active');
      document.getElementById('btn-batch-manage').innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="9 11 12 14 22 4"></polyline>
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
        </svg>`;
    } else {
      exitBatchMode();
    }
    renderPrompts();
  }

  /**
   * Exit batch mode
   */
  function exitBatchMode() {
    isBatchMode = false;
    selectedPromptIds.clear();
    document.getElementById('btn-batch-manage').classList.remove('active');
    document.getElementById('btn-batch-manage').innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <polyline points="9 11 12 14 22 4"></polyline>
        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
      </svg>`;
    document.getElementById('batch-actions-bar').classList.add('hidden');
    renderPrompts();
  }

  /** Hide one prompt (or restore it) and offer a 3-second undo. */
  async function togglePromptHidden(id) {
    const prompts = await Storage.getPrompts();
    const prompt = prompts.find(item => item.id === id);
    if (!prompt) return;
    const hidden = !prompt.hidden;

    await Storage.setPromptHidden(id, hidden);
    await renderPrompts();
    updateHiddenButton();

    showToast(
      hidden ? i18n.t('toast_prompt_hidden') : i18n.t('toast_prompt_restored'),
      'success',
      hidden ? { label: i18n.t('btn_undo'), onClick: () => togglePromptHidden(id) } : null,
    );
  }

  /** Hide every prompt selected in batch mode. */
  async function hideSelectedPrompts() {
    const ids = [...selectedPromptIds];
    if (!ids.length) return;
    await Storage.setPromptsHidden(ids, true);
    exitBatchMode();
    await renderPrompts();
    updateHiddenButton();
    showToast(i18n.t('toast_batch_hidden', ids.length), 'success', {
      label: i18n.t('btn_undo'),
      onClick: async () => {
        await Storage.setPromptsHidden(ids, false);
        await renderPrompts();
        updateHiddenButton();
      },
    });
  }

  /** Keep the "hidden" chip in sync with the stored data. */
  async function updateHiddenButton() {
    const btn = document.getElementById('btn-show-hidden');
    if (!btn) return;
    const prompts = await Storage.getPrompts();
    const count = prompts.filter(item => item.hidden).length;
    const badge = document.getElementById('hidden-count');
    if (badge) badge.textContent = count ? String(count) : '';
    btn.classList.toggle('active', showHiddenOnly);
    btn.classList.toggle('has-items', count > 0);
    btn.disabled = count === 0 && !showHiddenOnly;
  }

  /** Switch between the normal list and the "only hidden" list. */
  async function toggleHiddenView() {
    showHiddenOnly = !showHiddenOnly;
    if (showHiddenOnly && isBatchMode) exitBatchMode();
    await renderPrompts();
    updateHiddenButton();
  }

  /**
   * Toggle prompt selection in batch mode
   */
  function togglePromptSelection(promptId) {
    if (!isBatchMode) return;
    if (selectedPromptIds.has(promptId)) {
      selectedPromptIds.delete(promptId);
    } else {
      selectedPromptIds.add(promptId);
    }
    updateBatchActionsBar();
    renderPrompts(); // Re-render to update checkbox states
  }

  /**
   * Update batch actions bar visibility and count
   */
  async function updateBatchActionsBar() {
    const bar = document.getElementById('batch-actions-bar');
    const countEl = document.getElementById('batch-selected-count');
    const selectAllBtn = document.getElementById('btn-batch-select-all');

    if (isBatchMode) {
      bar.classList.remove('hidden');
      countEl.textContent = i18n.t('batch_selected_count', selectedPromptIds.size);
      countEl.classList.toggle('has-selection', selectedPromptIds.size > 0);

      // Update select all button text
      const prompts = await getVisiblePrompts();
      const allSelected = prompts.length > 0 && prompts.every(p => selectedPromptIds.has(p.id));
      selectAllBtn.textContent = i18n.t(allSelected ? 'btn_deselect_all' : 'btn_select_all');

      // Update folder select options
      updateBatchFolderSelect();
    } else {
      bar.classList.add('hidden');
    }
    updateBatchMoveButton();
  }

  /**
   * Update batch folder select options
   */
  async function updateBatchFolderSelect() {
    const select = document.getElementById('batch-folder-select');
    const folders = await Storage.getFolders();
    const currentVal = select.value;
    select.innerHTML = '<option value="">' + i18n.t('batch_move_to_folder') + '</option>' +
      folders.map(f => {
        const name = f.id === 'default' ? i18n.t('folder_uncategorized') : escapeHtml(f.name);
        return `<option value="${f.id}">${name}</option>`;
      }).join('');
    if ([...select.options].some(o => o.value === currentVal)) {
      select.value = currentVal;
    }
  }

  /**
   * Enable/disable batch move button based on folder selection
   */
  function updateBatchMoveButton() {
    const select = document.getElementById('batch-folder-select');
    const btn = document.getElementById('btn-batch-move');
    const hasSelection = selectedPromptIds.size > 0;
    select.disabled = !hasSelection;
    btn.disabled = !select.value || !hasSelection;
  }

  /**
   * Batch move selected prompts to folder
   */
  async function batchMoveToFolder() {
    const folderId = document.getElementById('batch-folder-select').value;
    if (!folderId || selectedPromptIds.size === 0) return;

    const prompts = await Storage.getPrompts();
    for (const id of selectedPromptIds) {
      const prompt = prompts.find(p => p.id === id);
      if (prompt) {
        prompt.folder = folderId;
        prompt.updatedAt = Date.now();
        await Storage.savePrompt(prompt);
      }
    }

    showToast(i18n.t('batch_moved', selectedPromptIds.size), 'success');
    exitBatchMode();
    renderAll();
  }

  /**
   * Switch active tab
   * @param {string} tabName
   * @param {boolean} preserveFolderFilter - if true, don't reset currentFolderFilter
   */
  function switchTab(tabName, preserveFilter = false) {
    currentTab = tabName;
    if (!preserveFilter) {
      currentFolderFilter = null;
    }

    // Exit batch mode when switching tabs
    if (isBatchMode) {
      exitBatchMode();
    }

    document.querySelectorAll('.nav-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.tab === tabName);
    });

    document.querySelectorAll('.tab-content').forEach(content => {
      content.classList.toggle('active', content.id === `tab-${tabName}`);
    });

    updatePromptsHeader();
    renderAll();
  }

  /**
   * Update prompts tab header to show folder filter breadcrumb
   */
  async function updatePromptsHeader() {
    const wrap = document.getElementById('folder-breadcrumb-wrap');
    if (!wrap) return;

    if (currentFolderFilter) {
      const folders = await Storage.getFolders();
      const folder = folders.find(f => f.id === currentFolderFilter);
      const label = folder && folder.id !== 'default' ? escapeHtml(folder.name) : i18n.t('folder_uncategorized');
      wrap.innerHTML = `<span class="folder-breadcrumb" title="${i18n.t('back_to_all') || 'Back to all'}">&#9664; ${label}</span>`;
      // Click breadcrumb to go back to all prompts
      wrap.querySelector('.folder-breadcrumb').addEventListener('click', () => {
        currentFolderFilter = null;
        updatePromptsHeader();
        renderPrompts();
      });
    } else {
      wrap.innerHTML = '';
    }
  }

  /**
   * Handle search input
   */
  async function handleSearch() {
    const query = document.getElementById('search-input').value.trim();
    const clearBtn = document.getElementById('btn-clear-search');
    clearBtn.classList.toggle('hidden', !query);

    if (query) {
      renderPrompts();
      // Hide recent usage section when searching
      const section = document.getElementById('recent-usage-section');
      if (section) section.classList.add('hidden');
    } else {
      renderAll();
    }
  }

  /**
   * Render all content
   */
  async function renderAll() {
    // Every card renderer reads the series index, so refresh it once up front
    await refreshSeriesIndex();
    await Promise.all([
      renderPrompts(),
      renderFolders(),
      renderTagsManager(),
      renderPinned(),
      renderSeries(),
      renderRecentUsage(),
    ]);
  }

  // Language is shared with the in-page panel: changing it there updates the
  // popup immediately, and vice versa.
  if (chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener(async (changes, area) => {
      if (area !== 'local' || !changes.promptvault_data) return;
      const next = changes.promptvault_data.newValue
        && changes.promptvault_data.newValue.settings
        && changes.promptvault_data.newValue.settings.locale;
      if (!next || next === i18n.getLocale()) return;
      await i18n.setLocale(next);
      applyTranslations();
      await renderAll();
    });
  }

  async function renderTagsManager() {
    const container = document.getElementById('tags-manager-list');
    const empty = document.getElementById('tags-empty');
    if (!container || !empty) return;

    await loadAllTags();
    const query = document.getElementById('tag-search-input')?.value.trim().toLowerCase() || '';
    const tags = allTagsList.filter(item => !query || item.key.includes(query));

    empty.classList.toggle('hidden', tags.length > 0);
    container.innerHTML = tags.map(item => `
      <div class="tag-manager-item" data-tag="${escapeHtml(item.tag)}">
        <button class="tag-manager-name" data-action="filter-tag" type="button">
          <span>${escapeHtml(item.tag)}</span>
          <small>${i18n.t('tag_usage_count', item.count)}</small>
        </button>
        <div class="tag-manager-actions">
          <button class="secondary-btn compact" data-action="rename-tag" type="button">${i18n.t('btn_rename_tag')}</button>
          <button class="danger-btn compact" data-action="delete-tag" type="button">${i18n.t('btn_delete')}</button>
        </div>
      </div>
    `).join('');

    container.querySelectorAll('[data-action]').forEach(button => {
      button.addEventListener('click', async (event) => {
        const item = event.target.closest('.tag-manager-item');
        const tag = item?.dataset.tag;
        if (!tag) return;

        const action = event.currentTarget.dataset.action;
        if (action === 'filter-tag') {
          document.getElementById('search-input').value = `tag:${tag}`;
          switchTab('prompts');
          handleSearch();
        } else if (action === 'rename-tag') {
          renameTag(tag);
        } else if (action === 'delete-tag') {
          await confirmDelete('tag', tag);
        }
      });
    });
  }

  async function renameTag(oldTag) {
    openTagModal('rename', oldTag);
  }

  async function createTag() {
    openTagModal('create');
  }

  function openTagModal(mode, tagName = '') {
    tagModalMode = mode;
    tagModalOriginalName = tagName;

    const title = document.getElementById('tag-modal-title');
    const input = document.getElementById('tag-name-input');
    if (title) title.textContent = i18n.t(mode === 'rename' ? 'prompt_rename_tag' : 'prompt_new_tag');
    if (input) {
      input.value = tagName;
      input.placeholder = i18n.t('placeholder_tag_name');
    }

    openModal('tag-modal');
    setTimeout(() => {
      input?.focus();
      input?.select();
    }, 0);
  }

  async function saveTagFromModal() {
    const input = document.getElementById('tag-name-input');
    const trimmed = input?.value.trim() || '';
    if (!trimmed) {
      showToast(i18n.t('toast_error_tag_name'), 'error');
      input?.focus();
      return;
    }

    if (tagModalMode === 'rename') {
      if (trimmed.toLowerCase() === tagModalOriginalName.toLowerCase()) {
        closeAllModals();
        return;
      }
      await Storage.renameTag(tagModalOriginalName, trimmed);
      showToast(i18n.t('toast_tag_renamed'), 'success');
    } else {
      await Storage.createTag(trimmed);
      const tagSearchInput = document.getElementById('tag-search-input');
      if (tagSearchInput) tagSearchInput.value = '';
      showToast(i18n.t('toast_tag_created'), 'success');
    }

    closeAllModals();
    await renderAll();
  }

  function getSearchTerms(query) {
    if (!query) return [];
    const filters = Storage.parseSearchQuery(query);
    return [...filters.terms, ...filters.titleTerms, ...filters.folders]
      .map(term => term.trim())
      .filter(Boolean)
      .sort((a, b) => b.length - a.length);
  }

  function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function highlightMatches(text, terms) {
    const value = String(text || '');
    if (!terms.length) return escapeHtml(value);

    const pattern = terms.map(escapeRegExp).filter(Boolean).join('|');
    if (!pattern) return escapeHtml(value);

    return value
      .split(new RegExp(`(${pattern})`, 'gi'))
      .map(part => {
        const isMatch = new RegExp(`^(${pattern})$`, 'i').test(part);
        return isMatch
          ? `<mark class="search-highlight">${escapeHtml(part)}</mark>`
          : escapeHtml(part);
      })
      .join('');
  }

  function buildPromptSnippet(content, terms, maxLength = 150) {
    const text = String(content || '').replace(/\s+/g, ' ').trim();
    if (!text || text.length <= maxLength || !terms.length) {
      return text.length > maxLength ? text.substring(0, maxLength) + '...' : text;
    }

    const lowerText = text.toLowerCase();
    const hitIndex = terms
      .map(term => lowerText.indexOf(term.toLowerCase()))
      .filter(index => index >= 0)
      .sort((a, b) => a - b)[0];

    if (hitIndex == null) return text.substring(0, maxLength) + '...';

    const context = Math.floor(maxLength / 2);
    const start = Math.max(0, hitIndex - context);
    const end = Math.min(text.length, start + maxLength);
    const prefix = start > 0 ? '...' : '';
    const suffix = end < text.length ? '...' : '';
    return prefix + text.slice(start, end) + suffix;
  }

  // ========== Variable Guide ==========

  /** Sample prompt used by "Create sample" so users get something runnable. */
  function buildSamplePrompt() {
    return {
      title: i18n.t('variable_sample_title'),
      content: i18n.t('variable_sample_content'),
      folder: 'default',
      tags: []
    };
  }

  /** Create the sample variable prompt and refresh the list. */
  async function createVariableSample() {
    const sample = buildSamplePrompt();
    await Storage.savePrompt(sample);
    await renderAll();
    showToast(i18n.t('toast_sample_created'), 'success');
  }

  /** Hide the guide only, leaving the settings modal underneath open. */
  function closeVariableGuide() {
    const modal = document.getElementById('variable-guide-modal');
    if (modal) modal.classList.add('hidden');
  }

  function openVariableGuide() {
    // Show directly on top of the settings modal (z-index 1100) instead of
    // openModal(), which would close the settings modal underneath.
    const modal = document.getElementById('variable-guide-modal');
    if (!modal) return;
    modal.classList.remove('hidden');

    modal.querySelectorAll('.guide-copy-btn').forEach(btn => {
      // Replace the node each time so we never stack duplicate listeners
      const fresh = btn.cloneNode(true);
      btn.parentNode.replaceChild(fresh, btn);
      fresh.addEventListener('click', async () => {
        const target = document.getElementById(fresh.dataset.copyTarget);
        if (!target) return;
        try {
          await navigator.clipboard.writeText(target.textContent);
          showToast(i18n.t('toast_copied'), 'success');
        } catch (err) {
          console.warn('[PromptVault] Copy failed:', err);
        }
      });
    });
  }

  function initVariableGuide() {
    document.getElementById('btn-variable-guide')?.addEventListener('click', () => openVariableGuide());

    const createSample = async () => {
      await createVariableSample();
      closeAllModals();
    };
    document.getElementById('btn-variable-sample')?.addEventListener('click', createSample);
    document.getElementById('btn-guide-create-sample')?.addEventListener('click', createSample);

    const modal = document.getElementById('variable-guide-modal');

    // The generic .modal-close / .modal-cancel handlers call closeAllModals(),
    // which would also hide the settings modal underneath. Intercept in the
    // capture phase so only the guide closes.
    const closeGuideOnly = (e) => {
      e.stopImmediatePropagation();
      e.preventDefault();
      closeVariableGuide();
    };
    modal?.querySelector('.modal-close')?.addEventListener('click', closeGuideOnly, true);
    modal?.querySelector('.modal-cancel')?.addEventListener('click', closeGuideOnly, true);

    // Esc / backdrop click close the guide only
    modal?.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeVariableGuide();
      }
    });
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) closeVariableGuide();
    });
  }

  // ========== Variable (template placeholder) support ==========
  //
  // Syntax: {{variable name}}
  // When a prompt containing placeholders is copied or inserted, the user is
  // asked to fill in each variable. Empty values are replaced with ''.

  const VARIABLE_PATTERN = /\{\{\s*([^{}]+)\s*\}\}/g;

  function promptHasVariables(prompt) {
    return /\{\{\s*[^{}]+\s*\}\}/.test(prompt.content || '');
  }

  /** Extract unique variable names (trimmed), preserving first-seen order. */
  function extractVariables(content) {
    const names = [];
    const re = new RegExp(VARIABLE_PATTERN.source, 'g');
    let m;
    while ((m = re.exec(content || '')) !== null) {
      const name = m[1].trim();
      if (name && !names.includes(name)) names.push(name);
    }
    return names;
  }

  /**
   * Replace every {{name}} with the matching value.
   * Unfilled variables become empty strings (user chose "leave blank").
   */
  function applyVariables(content, values) {
    return (content || '').replace(VARIABLE_PATTERN, (match, name) => {
      const key = name.trim();
      return values && Object.prototype.hasOwnProperty.call(values, key) ? values[key] : '';
    });
  }

  // Variable values are remembered per prompt (Storage.getVariableValues), so
  // two prompts that both use {{数量}} keep their own numbers.

  /**
   * Show the variable fill-in dialog.
   * `presets` maps a variable name to its saved keywords so every row can offer
   * one-click fill plus add / update / delete of those keywords.
   * Resolves to an object of {name: value} when confirmed, or null when cancelled.
   */
  function openVariableDialog(variableNames, prefills = {}, mode = 'insert', options = {}) {
    // `presets` are this prompt's keyword lists, `promptId` is where changes go
    const { presets = {}, promptId = '' } = options;
    return new Promise((resolve) => {
      const form = document.getElementById('variable-form');
      const modal = document.getElementById('variable-modal');
      const okBtn = document.getElementById('btn-variable-ok');
      const cancelBtn = document.getElementById('btn-variable-cancel');
      const hintEl = document.getElementById('variable-fill-hint');
      const presetsHintEl = document.getElementById('variable-presets-hint');

      // Switch hint and confirm button text by mode (copy vs insert); title stays the same
      if (mode === 'copy') {
        if (hintEl) hintEl.textContent = i18n.t('variable_fill_hint_copy');
        okBtn.textContent = i18n.t('variable_confirm_copy');
      } else {
        if (hintEl) hintEl.textContent = i18n.t('variable_fill_hint');
        okBtn.textContent = i18n.t('variable_confirm');
      }
      if (presetsHintEl) presetsHintEl.textContent = i18n.t('variable_presets_hint');

      form.innerHTML = variableNames.map(name => {
        const value = prefills[name] || '';
        return `
          <div class="form-group variable-group" data-variable-name="${escapeAttr(name)}">
            <label for="var-${escapeAttr(name)}">${escapeHtml(name)}</label>
            <input type="text" id="var-${escapeAttr(name)}" class="variable-input"
                   data-variable="${escapeAttr(name)}" value="${escapeAttr(value)}"
                   placeholder="${escapeHtml(i18n.t('variable_input_placeholder'))}">
            <div class="variable-presets" data-variable="${escapeAttr(name)}"></div>
          </div>`;
      }).join('');

      // Keyword cache + per-row DOM handles: re-rendering a chip row never
      // needs another storage round-trip.
      const keywordsByName = presets && typeof presets === 'object' ? presets : {};
      const activeKeyword = new Map();   // variable name -> last clicked keyword
      const groups = new Map();          // variable name -> { input, list }

      form.querySelectorAll('.variable-group').forEach(groupEl => {
        const name = groupEl.dataset.variableName;
        groups.set(name, {
          input: groupEl.querySelector('.variable-input'),
          list: groupEl.querySelector('.variable-presets')
        });
      });

      const keywordsOf = (name) => (Array.isArray(keywordsByName[name]) ? keywordsByName[name] : []);

      // An empty keyword means "fill nothing"; it needs a readable label so the
      // chip is not an invisible pill.
      const keywordLabel = (keyword) => (keyword === '' ? i18n.t('variable_preset_blank') : keyword);
      const keywordTip = (keyword) => (keyword === ''
        ? i18n.t('variable_preset_blank_tip')
        : i18n.t('variable_preset_fill'));

      const renderPresets = (name) => {
        const group = groups.get(name);
        if (!group) return;
        const active = activeKeyword.get(name);

        group.list.innerHTML = keywordsOf(name).map(keyword => `
          <span class="variable-preset${keyword === active ? ' is-active' : ''}" data-value="${escapeAttr(keyword)}" draggable="true">
            <button type="button" class="variable-preset-chip pv-tip" data-value="${escapeAttr(keyword)}"
                    data-tip="${escapeAttr(keywordTip(keyword))}">${escapeHtml(keywordLabel(keyword))}</button>
            <button type="button" class="variable-preset-update pv-tip" data-value="${escapeAttr(keyword)}"
                    data-tip="${escapeAttr(i18n.t('variable_preset_update_tip'))}">${escapeHtml(i18n.t('variable_preset_update'))}</button>
            <button type="button" class="variable-preset-del pv-tip" data-value="${escapeAttr(keyword)}"
                    data-tip="${escapeAttr(i18n.t('variable_preset_delete'))}">&times;</button>
          </span>`).join('') +
          `<button type="button" class="variable-preset-add" data-variable="${escapeAttr(name)}">${escapeHtml(i18n.t('variable_preset_add'))}</button>`;

        syncPresets(name);
      };

      /** Refresh active / dirty / disabled states without rebuilding the row. */
      const syncPresets = (name) => {
        const group = groups.get(name);
        if (!group) return;
        const typed = group.input.value.trim();
        const active = activeKeyword.get(name);
        const keywords = keywordsOf(name);

        group.list.querySelectorAll('.variable-preset').forEach(wrap => {
          const isActive = wrap.dataset.value === active;
          wrap.classList.toggle('is-active', isActive);
          // Offer "update" only when the row is actually edited into something new
          wrap.classList.toggle('is-dirty', isActive && typed !== '' && typed !== wrap.dataset.value);
        });

        const addBtn = group.list.querySelector('.variable-preset-add');
        // An empty input is allowed: it saves a "blank" keyword
        if (addBtn) addBtn.classList.toggle('is-disabled', keywords.includes(typed));
      };

      const setActiveKeyword = (name, keyword) => {
        // '' is a real keyword (blank), only undefined/null clears the marker
        if (keyword === undefined || keyword === null) activeKeyword.delete(name);
        else activeKeyword.set(name, keyword);
      };

      const presetReasonToast = (reason) => ({
        invalid: 'toast_preset_invalid',
        exists: 'toast_preset_exists',
        missing: 'toast_preset_missing'
      }[reason] || 'toast_preset_failed');

      // Drag state for reordering keywords. `dragState.drop` remembers where the
      // chip would land, so the drop handler doesn't have to re-hit-test.
      let dragState = null;
      let dragEndedAt = 0;

      form.onclick = async (e) => {
        // A drag ends with a click in some browsers — don't fill the input then.
        if (Date.now() - dragEndedAt < 250) return;
        const chip = e.target.closest('.variable-preset-chip');
        const updateBtn = e.target.closest('.variable-preset-update');
        const delBtn = e.target.closest('.variable-preset-del');
        const addBtn = e.target.closest('.variable-preset-add');
        if (!chip && !updateBtn && !delBtn && !addBtn) return;

        const groupEl = e.target.closest('.variable-group');
        const name = groupEl ? groupEl.dataset.variableName : '';
        const group = name ? groups.get(name) : null;
        if (!group) return;
        e.preventDefault();

        if (chip) {
          group.input.value = chip.dataset.value;
          setActiveKeyword(name, chip.dataset.value);
          renderPresets(name);
          group.input.focus();
          return;
        }

        if (addBtn) {
          const result = await Storage.addVariablePreset(promptId, name, group.input.value);
          if (result.ok) {
            keywordsByName[name] = result.presets[name] || [];
            setActiveKeyword(name, result.value);
            showToast(i18n.t('toast_preset_added'), 'success');
          } else {
            showToast(i18n.t(presetReasonToast(result.reason)), 'error');
          }
          renderPresets(name);
          return;
        }

        if (updateBtn) {
          const from = updateBtn.dataset.value;
          const result = await Storage.updateVariablePreset(promptId, name, from, group.input.value);
          if (result.ok) {
            keywordsByName[name] = result.presets[name] || [];
            setActiveKeyword(name, result.value);
            showToast(i18n.t('toast_preset_updated'), 'success');
          } else {
            showToast(i18n.t(presetReasonToast(result.reason)), 'error');
          }
          renderPresets(name);
          return;
        }

        if (delBtn) {
          const value = delBtn.dataset.value;
          const result = await Storage.removeVariablePreset(promptId, name, value);
          if (result.ok) {
            keywordsByName[name] = result.presets[name] || [];
            if (activeKeyword.get(name) === value) setActiveKeyword(name, null);
            showToast(i18n.t('toast_preset_deleted'), 'success');
          } else {
            showToast(i18n.t(presetReasonToast(result.reason)), 'error');
          }
          renderPresets(name);
        }
      };

      form.oninput = (e) => {
        const groupEl = e.target.closest('.variable-group');
        if (groupEl) syncPresets(groupEl.dataset.variableName);
      };

      // ---- drag a keyword chip to reorder it ----------------------------
      const clearDropMarks = () => {
        form.querySelectorAll('.variable-preset.is-drop-before, .variable-preset.is-drop-after')
          .forEach(el => el.classList.remove('is-drop-before', 'is-drop-after'));
      };

      const endDrag = () => {
        dragState = null;
        form.classList.remove('is-reordering');
        clearDropMarks();
        form.querySelectorAll('.is-dragging').forEach(el => el.classList.remove('is-dragging'));
        dragEndedAt = Date.now();
      };

      form.ondragstart = (e) => {
        const chipWrap = e.target.closest('.variable-preset');
        const groupEl = e.target.closest('.variable-group');
        if (!chipWrap || !groupEl) return;
        dragState = { name: groupEl.dataset.variableName, value: chipWrap.dataset.value, drop: null };
        chipWrap.classList.add('is-dragging');
        form.classList.add('is-reordering');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          // Firefox refuses to start a drag without a payload; a blank keyword
          // has an empty value, so give it a stand-in (the drop uses dragState).
          e.dataTransfer.setData('text/plain', chipWrap.dataset.value || 'blank');
        }
      };

      form.ondragover = (e) => {
        if (!dragState) return;
        const groupEl = e.target.closest('.variable-group');
        if (!groupEl || groupEl.dataset.variableName !== dragState.name) return;
        e.preventDefault();   // makes the row a valid drop target
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';

        const target = e.target.closest('.variable-preset');
        clearDropMarks();
        if (target) {
          const rect = target.getBoundingClientRect();
          const after = e.clientX > (rect.left + rect.width / 2);
          target.classList.add(after ? 'is-drop-after' : 'is-drop-before');
          dragState.drop = { value: target.dataset.value, after };
        } else {
          // over the add button / empty space: drop at the end of the row
          dragState.drop = { value: null, after: true };
        }
      };

      form.ondragleave = (e) => {
        const groupEl = e.target.closest('.variable-group');
        if (!groupEl) return;
        if (!groupEl.contains(e.relatedTarget)) clearDropMarks();
      };

      form.ondrop = async (e) => {
        if (!dragState) return;
        const groupEl = e.target.closest('.variable-group');
        if (!groupEl || groupEl.dataset.variableName !== dragState.name) return;
        e.preventDefault();

        const name = dragState.name;
        const moved = dragState.value;
        const drop = dragState.drop || { value: null, after: true };
        const before = keywordsOf(name).slice();
        const from = before.indexOf(moved);

        endDrag();
        if (from === -1) return;

        const order = before.slice();
        order.splice(from, 1);
        let insertAt = order.length;
        if (drop.value) {
          const targetIndex = order.indexOf(drop.value);
          if (targetIndex !== -1) insertAt = drop.after ? targetIndex + 1 : targetIndex;
        }
        order.splice(insertAt, 0, moved);

        // Nothing actually moved — skip the write and the re-render
        if (order.join('\u0000') === before.join('\u0000')) return;

        const result = await Storage.reorderVariablePresets(promptId, name, order);
        if (result.ok) {
          keywordsByName[name] = result.presets[name] || [];
        } else {
          showToast(i18n.t(presetReasonToast(result.reason)), 'error');
        }
        renderPresets(name);
      };

      form.ondragend = () => endDrag();

      const collect = () => {
        const values = {};
        form.querySelectorAll('.variable-input').forEach(input => {
          values[input.dataset.variable] = input.value;
        });
        return values;
      };

      const cleanup = () => {
        okBtn.onclick = null;
        form.onclick = null;
        form.oninput = null;
        form.ondragstart = null;
        form.ondragover = null;
        form.ondragleave = null;
        form.ondrop = null;
        form.ondragend = null;
        form.classList.remove('is-reordering');
        modal.removeEventListener('keydown', onKeydown);
      };

      const onKeydown = (e) => {
        if (e.key === 'Enter' && e.target.classList.contains('variable-input')) {
          e.preventDefault();
          okBtn.click();
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          cleanup();
          closeAllModals();
          resolve(null);
        }
      };

      // Show directly (not via openModal) so the underlying context stays intact
      modal.classList.remove('hidden');
      modal.addEventListener('keydown', onKeydown);

      // Draw each row's keyword chips once the dialog is on screen
      variableNames.forEach(renderPresets);

      const inputs = form.querySelectorAll('.variable-input');
      if (inputs.length) inputs[0].focus();

      okBtn.onclick = () => {
        const values = collect();
        cleanup();
        closeAllModals();
        resolve(values);
      };

      cancelBtn.onclick = () => {
        cleanup();
        closeAllModals();
        resolve(null);
      };
    });
  }

  /**
   * Resolve prompt content: if it has variables, ask the user to fill them.
   * Returns the filled content, or null if the user cancelled.
   */
  async function resolvePromptContent(prompt, mode = 'insert') {
    const names = extractVariables(prompt.content);
    if (names.length === 0) return prompt.content;

    const prefills = {};
    const [remembered, presets] = await Promise.all([
      Storage.getVariableValues(prompt.id),
      Storage.getVariablePresets(prompt.id),
    ]);
    names.forEach(n => {
      if (Object.prototype.hasOwnProperty.call(remembered, n)) prefills[n] = remembered[n];
    });

    const values = await openVariableDialog(names, prefills, mode, {
      presets,
      promptId: prompt.id,
    });
    if (values === null) return null;

    await Storage.saveVariableValues(prompt.id, values);
    return applyVariables(prompt.content, values);
  }

  function renderPromptStatusChips(prompt) {
    return promptHasVariables(prompt)
      ? `<span class="prompt-card-status variable">${i18n.t('card_has_variables')}</span>`
      : '';
  }

  function renderClickHint() {
    return `<span class="prompt-card-click-hint">${i18n.t('card_click_to_copy')}</span>`;
  }

  function showCardCopiedFeedback(promptId) {
    document.querySelectorAll('.prompt-card').forEach(card => {
      if (card.dataset.id !== promptId) return;
      const hint = card.querySelector('.prompt-card-click-hint');
      card.classList.add('copied');
      if (hint) hint.textContent = i18n.t('card_copied');
      setTimeout(() => {
        card.classList.remove('copied');
        if (hint) hint.textContent = i18n.t('card_click_to_copy');
      }, 1000);
    });
  }

  function compareSmartPrompts(a, b) {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;

    return (
      (b.lastUsedAt || 0) - (a.lastUsedAt || 0) ||
      (b.usageCount || 0) - (a.usageCount || 0) ||
      (b.updatedAt || 0) - (a.updatedAt || 0) ||
      (b.createdAt || 0) - (a.createdAt || 0) ||
      String(a.title || '').localeCompare(String(b.title || ''), i18n.getLocale())
    );
  }

  /**
   * Manual order first (drag-and-drop plus copy/insert promotion), then the
   * automatic smart ranking for prompts that were never placed by hand.
   */
  function compareByManualOrder(a, b) {
    const aHasOrder = Number.isFinite(a.sortOrder);
    const bHasOrder = Number.isFinite(b.sortOrder);
    if (aHasOrder && bHasOrder && a.sortOrder !== b.sortOrder) {
      return a.sortOrder - b.sortOrder;
    }
    if (aHasOrder !== bHasOrder) return aHasOrder ? -1 : 1;
    return compareSmartPrompts(a, b);
  }

  function comparePromptsBySortMode(a, b, sortMode) {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    // Manual order (drag-and-drop plus copy/insert promotion) wins in EVERY
    // sort mode, so a dragged or just-used prompt is never re-sorted away.
    const aHasOrder = Number.isFinite(a.sortOrder);
    const bHasOrder = Number.isFinite(b.sortOrder);
    if (aHasOrder && bHasOrder && a.sortOrder !== b.sortOrder) {
      return a.sortOrder - b.sortOrder;
    }
    if (aHasOrder !== bHasOrder) return aHasOrder ? -1 : 1;
    switch (sortMode) {
      case 'smart':
      case 'custom': // legacy value: "custom" was merged into "smart"
        return compareSmartPrompts(a, b);
      case 'recent':
        return (b.lastUsedAt || 0) - (a.lastUsedAt || 0) ||
          (b.updatedAt || 0) - (a.updatedAt || 0);
      case 'updatedAt':
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      case 'createdAt':
        return (b.createdAt || 0) - (a.createdAt || 0);
      case 'title':
        return (a.title || '').localeCompare(b.title || '', i18n.getLocale());
      case 'usageCount':
        return (b.usageCount || 0) - (a.usageCount || 0) ||
          (b.lastUsedAt || 0) - (a.lastUsedAt || 0);
      default:
        return compareSmartPrompts(a, b);
    }
  }

  function comparePromptsByCurrentSort(a, b) {
    return comparePromptsBySortMode(a, b, currentSortMode);
  }

  function getGroupPromptSortMode() {
    switch (currentGroupSortMode) {
      case 'recent':
        return 'recent';
      case 'updatedAt':
        return 'updatedAt';
      case 'usageCount':
        return 'usageCount';
      case 'folderName':
      default:
        // "folderName" is the default group mode and defers to smart, which
        // honours the manual order built up by drag-and-drop.
        return 'smart';
    }
  }

  function getGroupSortMetric(prompts, mode) {
    if (!prompts || prompts.length === 0) return 0;

    switch (mode) {
      case 'recent':
        return Math.max(...prompts.map(p => p.lastUsedAt || 0));
      case 'updatedAt':
        return Math.max(...prompts.map(p => p.updatedAt || 0));
      case 'usageCount':
        return prompts.reduce((sum, p) => sum + (p.usageCount || 0), 0);
      case 'custom':
        return Math.min(...prompts.map(p => Number.isFinite(p.sortOrder) ? p.sortOrder : Number.MAX_SAFE_INTEGER));
      case 'folderName':
      default:
        return 0;
    }
  }

  function tooltipAttrs(label, placement = 'top') {
    const safeLabel = escapeHtml(label);
    return `aria-label="${safeLabel}" data-tooltip="${safeLabel}" data-tooltip-placement="${placement}"`;
  }

  function renderFilterChip(type, label, value) {
    return `
      <span class="search-filter-chip" title="${escapeHtml(value)}">
        <span>${escapeHtml(label)}: ${escapeHtml(value)}</span>
        <button type="button" data-clear-filter="${type}" ${tooltipAttrs(i18n.t('clear_filter'))}>×</button>
      </span>
    `;
  }

  function updateSearchContext(resultCount, query, folders) {
    const context = document.getElementById('search-context');
    if (!context) return;

    const parts = [];
    if (query || currentFolderFilter) {
      parts.push(`<span class="search-result-count">${i18n.t('search_results_count', resultCount)}</span>`);
    }

    if (query) parts.push(renderFilterChip('query', i18n.t('filter_search'), query));
    if (currentFolderFilter) {
      const folder = folders.find(f => f.id === currentFolderFilter);
      const folderName = folder && folder.id !== 'default' ? folder.name : i18n.t('folder_uncategorized');
      parts.push(renderFilterChip('folder', i18n.t('filter_folder'), folderName));
    }

    if (!parts.length && document.activeElement === document.getElementById('search-input')) {
      parts.push(`
        <span class="search-tip">
          ${i18n.t('search_syntax_tip')}
        </span>
      `);
    }

    context.innerHTML = parts.join('');
    context.classList.toggle('hidden', parts.length === 0);
  }

  /**
   * The import button and the shortcut hint only make sense on a genuinely
   * empty list — hide them when the list is empty because of a search/filter.
   */
  function toggleEmptyOnboarding(emptyState, show) {
    const importBtn = emptyState.querySelector('#btn-empty-import');
    if (importBtn) importBtn.classList.toggle('hidden', !show);
    const hint = emptyState.querySelector('.empty-shortcut-hint');
    if (hint) hint.classList.toggle('hidden', !show);
  }

  /**
   * Render prompts list
   */
  async function renderPrompts(prompts = null) {
    const container = document.getElementById('prompts-list');
    const emptyState = document.getElementById('prompts-empty');
    const query = document.getElementById('search-input').value.trim();
    const folders = await Storage.getFolders();
    const searchTerms = getSearchTerms(query);
    await refreshSeriesIndex();

    if (!prompts) {
      prompts = await getBasePrompts();
    }

    if (query) {
      prompts = Storage.filterAndRankPrompts(prompts, query, { folders });
      // A series name may match even when no step text does
      prompts = await augmentWithSeriesMatches(prompts, query);
    }

    if (prompts.length === 0) {
      container.innerHTML = '';
      emptyState.classList.remove('hidden');
      const emptyActionBtn = document.getElementById('btn-empty-new-prompt');
      if (query) {
        emptyState.querySelector('p').textContent = i18n.t('empty_no_search_results');
        emptyState.querySelector('.empty-hint').textContent = i18n.t('empty_search_hint');
        if (emptyActionBtn) emptyActionBtn.textContent = i18n.t('empty_action_clear_search');
      } else if (currentFolderFilter) {
        emptyState.querySelector('p').textContent = i18n.t('empty_no_filtered_prompts');
        emptyState.querySelector('.empty-hint').textContent = i18n.t('empty_filter_hint');
        if (emptyActionBtn) emptyActionBtn.textContent = i18n.t('empty_action_view_all');
      } else {
        emptyState.querySelector('p').textContent = showHiddenOnly ? i18n.t('empty_no_hidden') : i18n.t('empty_no_prompts');
        emptyState.querySelector('.empty-hint').textContent = i18n.t('empty_prompts_hint');
        if (emptyActionBtn) emptyActionBtn.textContent = i18n.t('empty_action_new_prompt');
      }
      toggleEmptyOnboarding(emptyState, !query && !currentFolderFilter);
      document.getElementById('batch-actions-bar').classList.add('hidden');
      return;
    }

    const shouldRenderGrouped = displayMode === 'grouped' && !query && !currentFolderFilter;

    // Sort normally when browsing. Search results keep relevance order from Storage.filterAndRankPrompts.
    if (!query && !shouldRenderGrouped) {
      prompts.sort(comparePromptsByCurrentSort);
    }
    // Series stay adjacent in every mode: the block lands at its best member
    prompts = arrangeBySeries(prompts);

    updateSearchContext(prompts.length, query, folders);

    // Delegate to grouped renderer if in grouped mode
    if (shouldRenderGrouped) {
      await renderPromptsGrouped(container, emptyState, prompts);
      bindSeriesChips(container);
      return;
    }

    emptyState.classList.add('hidden');
    container.innerHTML = prompts.map(prompt => {
      const folder = folders.find(f => f.id === prompt.folder);
      const folderName = folder && folder.id !== 'default' ? escapeHtml(folder.name) : i18n.t('folder_uncategorized');
      const folderColor = folder ? folder.color : '#808080';
      const isSelected = selectedPromptIds.has(prompt.id);
      const titleHtml = highlightMatches(prompt.title, searchTerms);
      const snippetHtml = highlightMatches(buildPromptSnippet(prompt.content, searchTerms), searchTerms);
      const statusChipsHtml = renderPromptStatusChips(prompt);
      const tagsHtml = (prompt.tags && prompt.tags.length > 0)
        ? prompt.tags.map(tag => `<span class="prompt-card-tag" data-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</span>`).join('')
        : '';

      if (isBatchMode) {
        return `
          <div class="prompt-card${seriesCardClass(prompt.id)} ${isSelected ? 'selected' : ''}" data-id="${prompt.id}" data-batch-select="true">
            <div class="batch-checkbox">
              <input type="checkbox" ${isSelected ? 'checked' : ''} data-id="${prompt.id}">
            </div>
            <div class="prompt-card-content">
              <div class="prompt-card-header">
                <div class="prompt-card-title">${titleHtml}</div>
              </div>
              <div class="prompt-card-preview">${snippetHtml}</div>
              <div class="prompt-card-meta">
                ${seriesChipHtml(prompt.id)}
                <span class="prompt-card-folder" style="border-left: 3px solid ${folderColor}">${escapeHtml(folderName)}</span>
                ${statusChipsHtml}
                ${tagsHtml}
              </div>
            </div>
          </div>
        `;
      } else {
        return `
          <div class="prompt-card${seriesCardClass(prompt.id)}" data-id="${prompt.id}">
            <div class="prompt-card-header">
              <div class="prompt-card-title">${titleHtml}</div>
              <div class="prompt-card-actions">
                <button class="prompt-card-action insert" ${tooltipAttrs(i18n.t('btn_insert'))} data-id="${prompt.id}">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                    <line x1="12" y1="3" x2="12" y2="15"></line>
                    <polyline points="6 10 12 16 18 10"></polyline>
                    <line x1="5" y1="20" x2="19" y2="20"></line>
                  </svg>
                </button>
                <button class="prompt-card-action edit" ${tooltipAttrs(i18n.t('btn_edit'))} data-id="${prompt.id}">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                  </svg>
                </button>
                <button class="prompt-card-action pin ${prompt.pinned ? 'active' : ''}" ${tooltipAttrs(i18n.t('btn_pin'))} data-id="${prompt.id}">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="${prompt.pinned ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2">
                    <line x1="12" y1="17" x2="12" y2="22"></line>
                    <path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24z"></path>
                  </svg>
                </button>
                <button class="prompt-card-action hide ${prompt.hidden ? 'active' : ''}" ${tooltipAttrs(prompt.hidden ? i18n.t('btn_restore') : i18n.t('btn_hide'))} data-id="${prompt.id}">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                    ${prompt.hidden
                      ? '<g transform="translate(2.1 2.1) scale(.825)" stroke-width="2.425"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"></path><circle cx="12" cy="12" r="3"></circle></g>'
                      : '<g transform="translate(2.1 2.1) scale(.825)" stroke-width="2.425"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"></path><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path><line x1="1" y1="1" x2="23" y2="23"></line></g>'}
                  </svg>
                </button>
                <button class="prompt-card-action hide ${prompt.hidden ? 'active' : ''}" ${tooltipAttrs(prompt.hidden ? i18n.t('btn_restore') : i18n.t('btn_hide'))} data-id="${prompt.id}">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                  ${prompt.hidden
                    ? '<g transform="translate(2.1 2.1) scale(.825)" stroke-width="2.425"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"></path><circle cx="12" cy="12" r="3"></circle></g>'
                    : '<g transform="translate(2.1 2.1) scale(.825)" stroke-width="2.425"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"></path><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path><line x1="1" y1="1" x2="23" y2="23"></line></g>'}
                </svg>
              </button>
              <button class="prompt-card-action delete" ${tooltipAttrs(i18n.t('btn_delete'))} data-id="${prompt.id}">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="3 6 5 6 21 6"></polyline>
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                  </svg>
                </button>
              </div>
            </div>
            <div class="prompt-card-preview">${snippetHtml}</div>
            <div class="prompt-card-meta">
              ${seriesChipHtml(prompt.id)}
              <span class="prompt-card-folder" style="border-left: 3px solid ${folderColor}">${escapeHtml(folderName)}</span>
              ${statusChipsHtml}
              ${prompt.usageCount > 0 ? `<span class="prompt-card-usage">${i18n.t('usage_stats', prompt.usageCount, formatRelativeTime(prompt.lastUsedAt))}</span>` : ''}
              ${renderClickHint()}
              ${tagsHtml}
            </div>
          </div>
        `;
      }
    }).join('');

    if (isBatchMode) {
      // Batch mode: click card or checkbox to toggle selection
      container.querySelectorAll('.prompt-card').forEach(card => {
        card.addEventListener('click', (e) => {
          const id = card.dataset.id;
          togglePromptSelection(id);
        });
      });
      updateBatchActionsBar();
    } else {
      // Normal mode: existing behavior
      container.querySelectorAll('.prompt-card').forEach(card => {
        card.addEventListener('click', (e) => {
          if (isPromptDragSorting || Date.now() < suppressPromptCardClickUntil) return;
          if (!e.target.closest('.prompt-card-action')) {
            copyPromptToClipboard(card.dataset.id);
          }
        });
      });

      container.querySelectorAll('.prompt-card-action.insert').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          await insertPromptIntoPage(btn.dataset.id);
        });
      });

      container.querySelectorAll('.prompt-card-action.edit').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          openPromptModal(btn.dataset.id);
        });
      });

      container.querySelectorAll('.prompt-card-action.pin').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          await Storage.togglePin(btn.dataset.id);
          renderAll();
        });
      });

            container.querySelectorAll('.prompt-card-action.hide').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          await togglePromptHidden(btn.dataset.id);
        });
      });

container.querySelectorAll('.prompt-card-action.delete').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          confirmDelete('prompt', btn.dataset.id);
        });
      });
    }

    bindSeriesChips(container);

    // Add tag click handlers for filtering
    container.querySelectorAll('.prompt-card-tag').forEach(tag => {
      tag.addEventListener('click', (e) => {
        e.stopPropagation();
        const tagName = tag.dataset.tag;
        if (tagName) {
          const searchInput = document.getElementById('search-input');
          searchInput.value = `tag:${tagName}`;
          handleSearch();
        }
      });
    });

    // Init drag-and-drop if in custom sort mode
    initDragAndDrop(container);
  }

  /**
   * Render prompts grouped by folder
   */
  async function renderPromptsGrouped(container, emptyState, prompts) {
    const folders = await Storage.getFolders();

    // Group prompts by folder
    const groups = {};
    folders.forEach(f => { groups[f.id] = []; });
    // Ensure default folder exists
    if (!groups['default']) groups['default'] = [];
    prompts.forEach(p => {
      const fid = p.folder || 'default';
      if (!groups[fid]) groups[fid] = [];
      groups[fid].push(p);
    });

    const folderMap = folders.reduce((map, folder) => {
      map[folder.id] = folder;
      return map;
    }, {});

    const folderNameForSort = (folderId) => {
      const folder = folderMap[folderId];
      if (!folder || folder.id === 'default') return i18n.t('folder_uncategorized');
      return folder.name || '';
    };

    const compareFolderName = (a, b) => {
      if (a === 'default' && b !== 'default') return -1;
      if (b === 'default' && a !== 'default') return 1;
      return folderNameForSort(a).localeCompare(folderNameForSort(b), i18n.getLocale());
    };

    const folderOrder = Object.keys(groups)
      .filter(fid => groups[fid] && groups[fid].length > 0)
      .sort((a, b) => {
        if (currentGroupSortMode === 'folderName' || currentGroupSortMode === 'custom') {
          return compareFolderName(a, b);
        }

        const aMetric = getGroupSortMetric(groups[a], currentGroupSortMode);
        const bMetric = getGroupSortMetric(groups[b], currentGroupSortMode);
        return bMetric - aMetric || compareFolderName(a, b);
      });

    const hasAny = folderOrder.some(fid => groups[fid] && groups[fid].length > 0);
    if (!hasAny) {
      container.innerHTML = '';
      emptyState.classList.remove('hidden');
      emptyState.querySelector('p').textContent = i18n.t('empty_no_prompts');
      emptyState.querySelector('.empty-hint').textContent = i18n.t('empty_prompts_hint');
      const emptyActionBtn = document.getElementById('btn-empty-new-prompt');
      if (emptyActionBtn) emptyActionBtn.textContent = i18n.t('empty_action_new_prompt');
      toggleEmptyOnboarding(emptyState, true);
      return;
    }

    emptyState.classList.add('hidden');

    container.innerHTML = folderOrder.map(fid => {
      const groupPrompts = groups[fid];
      if (!groupPrompts || groupPrompts.length === 0) return '';
      groupPrompts.sort((a, b) => comparePromptsBySortMode(a, b, getGroupPromptSortMode()));
      // Inside a folder block, a series still stays together
      const orderedGroup = arrangeBySeries(groupPrompts);

      const folder = folderMap[fid];
      const folderName = folder && folder.id !== 'default' ? escapeHtml(folder.name) : i18n.t('folder_uncategorized');
      const folderColor = folder ? folder.color : '#808080';
      const countLabel = i18n.getLocale() === 'zh'
        ? `${groupPrompts.length} 条`
        : `${groupPrompts.length} item${groupPrompts.length === 1 ? '' : 's'}`;

      const cardsHtml = orderedGroup.map(prompt => {
        const isSelected = selectedPromptIds.has(prompt.id);
        const tagsHtml = (prompt.tags && prompt.tags.length > 0)
          ? prompt.tags.map(tag => `<span class="prompt-card-tag" data-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</span>`).join('')
          : '';
        if (isBatchMode) {
          return `
            <div class="prompt-card${seriesCardClass(prompt.id)} ${isSelected ? 'selected' : ''}" data-id="${prompt.id}" data-batch-select="true">
              <div class="batch-checkbox">
                <input type="checkbox" ${isSelected ? 'checked' : ''} data-id="${prompt.id}">
              </div>
              <div class="prompt-card-content">
                <div class="prompt-card-header">
                  <div class="prompt-card-title">${escapeHtml(prompt.title)}</div>
                </div>
                <div class="prompt-card-preview">${escapeHtml((prompt.content || '').substring(0, 150))}${(prompt.content || '').length > 150 ? '...' : ''}</div>
                <div class="prompt-card-meta">
                  ${seriesChipHtml(prompt.id)}
                  ${renderPromptStatusChips(prompt)}
                  ${tagsHtml}
                </div>
              </div>
            </div>
          `;
        } else {
          return `
            <div class="prompt-card${seriesCardClass(prompt.id)}" data-id="${prompt.id}">
              <div class="prompt-card-header">
                <div class="prompt-card-title">${escapeHtml(prompt.title)}</div>
                <div class="prompt-card-actions">
                  <button class="prompt-card-action insert" ${tooltipAttrs(i18n.t('btn_insert'))} data-id="${prompt.id}">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                      <line x1="12" y1="3" x2="12" y2="15"></line>
                      <polyline points="6 10 12 16 18 10"></polyline>
                      <line x1="5" y1="20" x2="19" y2="20"></line>
                    </svg>
                  </button>
                  <button class="prompt-card-action edit" ${tooltipAttrs(i18n.t('btn_edit'))} data-id="${prompt.id}">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                    </svg>
                  </button>
                  <button class="prompt-card-action pin ${prompt.pinned ? 'active' : ''}" ${tooltipAttrs(i18n.t('btn_pin'))} data-id="${prompt.id}">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="${prompt.pinned ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2">
                      <line x1="12" y1="17" x2="12" y2="22"></line>
                      <path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24z"></path>
                    </svg>
                  </button>
                  <button class="prompt-card-action hide ${prompt.hidden ? 'active' : ''}" ${tooltipAttrs(prompt.hidden ? i18n.t('btn_restore') : i18n.t('btn_hide'))} data-id="${prompt.id}">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                      ${prompt.hidden
                        ? '<g transform="translate(2.1 2.1) scale(.825)" stroke-width="2.425"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"></path><circle cx="12" cy="12" r="3"></circle></g>'
                        : '<g transform="translate(2.1 2.1) scale(.825)" stroke-width="2.425"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"></path><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path><line x1="1" y1="1" x2="23" y2="23"></line></g>'}
                    </svg>
                  </button>
                  <button class="prompt-card-action delete" ${tooltipAttrs(i18n.t('btn_delete'))} data-id="${prompt.id}">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <polyline points="3 6 5 6 21 6"></polyline>
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                    </svg>
                  </button>
                </div>
              </div>
              <div class="prompt-card-preview">${escapeHtml((prompt.content || '').substring(0, 150))}${(prompt.content || '').length > 150 ? '...' : ''}</div>
              <div class="prompt-card-meta">
                ${seriesChipHtml(prompt.id)}
                ${renderPromptStatusChips(prompt)}
                ${prompt.usageCount > 0 ? `<span class="prompt-card-usage">${i18n.t('usage_stats', prompt.usageCount, formatRelativeTime(prompt.lastUsedAt))}</span>` : ''}
                ${renderClickHint()}
                ${tagsHtml}
              </div>
            </div>
          `;
        }
    }).join('');

    return `
        <div class="folder-group" data-folder-id="${fid}">
          <div class="folder-group-header" data-folder-id="${fid}">
            <span class="folder-group-arrow">▾</span>
            <span class="folder-group-dot" style="background:${folderColor}"></span>
            <span class="folder-group-name">${folderName}</span>
            <span class="folder-group-line"></span>
            <span class="folder-group-count">${countLabel}</span>
          </div>
          <div class="folder-group-list">
            ${cardsHtml}
          </div>
        </div>
      `;
    }).join('');

    // Attach event listeners (same as list mode)
    if (isBatchMode) {
      container.querySelectorAll('.prompt-card').forEach(card => {
        card.addEventListener('click', (e) => {
          const id = card.dataset.id;
          togglePromptSelection(id);
        });
      });
      updateBatchActionsBar();
    } else {
      container.querySelectorAll('.prompt-card').forEach(card => {
        card.addEventListener('click', (e) => {
          if (isPromptDragSorting || Date.now() < suppressPromptCardClickUntil) return;
          if (!e.target.closest('.prompt-card-action')) {
            copyPromptToClipboard(card.dataset.id);
          }
        });
      });

      container.querySelectorAll('.prompt-card-action.insert').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          await insertPromptIntoPage(btn.dataset.id);
        });
      });

      container.querySelectorAll('.prompt-card-action.edit').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          openPromptModal(btn.dataset.id);
        });
      });

      container.querySelectorAll('.prompt-card-action.pin').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          await Storage.togglePin(btn.dataset.id);
          renderAll();
        });
      });

            container.querySelectorAll('.prompt-card-action.hide').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          await togglePromptHidden(btn.dataset.id);
        });
      });

container.querySelectorAll('.prompt-card-action.delete').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          await confirmDelete('prompt', btn.dataset.id);
        });
      });
    }

    // Add tag click handlers for filtering (grouped view)
    container.querySelectorAll('.prompt-card-tag').forEach(tag => {
      tag.addEventListener('click', (e) => {
        e.stopPropagation();
        const tagName = tag.dataset.tag;
        if (tagName) {
          const searchInput = document.getElementById('search-input');
          searchInput.value = `tag:${tagName}`;
          handleSearch();
        }
      });
    });

    // Folder group collapse/expand
    container.querySelectorAll('.folder-group-header').forEach(header => {
      header.addEventListener('click', () => {
        const group = header.closest('.folder-group');
        const list = group.querySelector('.folder-group-list');
        const arrow = header.querySelector('.folder-group-arrow');
        if (list.classList.contains('hidden')) {
          list.classList.remove('hidden');
          arrow.textContent = '▾';
        } else {
          list.classList.add('hidden');
          arrow.textContent = '▸';
        }
      });
    });

    // Init drag-and-drop if in custom sort mode (per group)
    container.querySelectorAll('.folder-group-list').forEach(list => {
      initDragAndDrop(list);
    });
  }

  /**
   * Initialize drag-and-drop for prompt cards.
   * Enabled in every sort mode when the setting is on; "smart" always allows it.
   */
  function initDragAndDrop(container) {
    if (!container) return;
    if (!isDragSortEnabled()) {
      container.querySelectorAll('.prompt-card').forEach(card => {
        card.removeAttribute('draggable');
        card.classList.remove('draggable-card');
      });
      return;
    }

    const cards = container.querySelectorAll('.prompt-card');
    cards.forEach(card => {
      card.setAttribute('draggable', 'true');
      card.classList.add('draggable-card');

      card.addEventListener('dragstart', (e) => {
        isPromptDragSorting = true;
        suppressPromptCardClickUntil = Date.now() + 500;
        card.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', card.dataset.id);
      });

      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
        container.querySelectorAll('.prompt-card').forEach(c => {
          c.classList.remove('drag-over-top', 'drag-over-bottom');
        });
        suppressPromptCardClickUntil = Date.now() + 300;
        setTimeout(() => {
          isPromptDragSorting = false;
        }, 300);
      });
    });

    // Cards are rebuilt on every render so their listeners are rebound above,
    // but container-level listeners must only be attached once — otherwise
    // they pile up and every drop runs the reorder several times.
    if (container.dataset.pvDragBound === '1') return;
    container.dataset.pvDragBound = '1';

    container.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const draggable = container.querySelector('.dragging');
      const overCard = e.target.closest('.prompt-card');
      const dragMeta = draggable ? seriesIndex.get(draggable.dataset.id) : null;
      const overMeta = overCard ? seriesIndex.get(overCard.dataset.id) : null;

      container.querySelectorAll('.prompt-card').forEach(c => {
        c.classList.remove('drag-over-top', 'drag-over-bottom', 'drag-over-join');
      });

      // Inside its own series the three bands mean: new step above / merge into
      // this step / new step below — same rule as the series editor.
      if (dragMeta && overMeta && overMeta.seriesId === dragMeta.seriesId
          && overCard !== draggable) {
        const zone = dropZoneAt(overCard, e.clientY);
        overCard.classList.add(zone === 'join' ? 'drag-over-join'
          : (zone === 'before' ? 'drag-over-top' : 'drag-over-bottom'));
        return;
      }

      const afterElement = _getDragAfterElement(container, e.clientY);
      if (afterElement && afterElement.element && afterElement.element !== draggable) {
        afterElement.element.classList.add(afterElement.position === 'before' ? 'drag-over-top' : 'drag-over-bottom');
      }
    });

    container.addEventListener('dragleave', (e) => {
      if (!container.contains(e.relatedTarget)) {
        container.querySelectorAll('.prompt-card').forEach(c => {
          c.classList.remove('drag-over-top', 'drag-over-bottom');
        });
      }
    });

    container.addEventListener('drop', async (e) => {
      e.preventDefault();
      const draggedId = e.dataTransfer.getData('text/plain');
      if (!draggedId) return;

      container.querySelectorAll('.prompt-card').forEach(c => {
        c.classList.remove('drag-over-top', 'drag-over-bottom');
      });

      // Move the dragged card in the DOM to the correct position.
      // The `contains()` guard matters: a concurrent re-render can detach the
      // reference node, and insertBefore then throws NotFoundError.
      const draggedCard = container.querySelector(`[data-id="${draggedId}"]`);
      const afterResult = _getDragAfterElement(container, e.clientY);
      const reference = afterResult && afterResult.element;
      const referenceIsUsable = Boolean(reference) &&
        reference !== draggedCard &&
        container.contains(reference);
      const dragMeta = seriesIndex.get(draggedId);

      // Dropped onto a card of its OWN series: the three bands decide whether
      // this becomes an alternative of that step or a step of its own.
      const hovered = e.target.closest('.prompt-card');
      const zoneCard = (hovered && hovered !== draggedCard) ? hovered : reference;
      const refId = zoneCard ? zoneCard.dataset.id : null;
      const refMeta = refId ? seriesIndex.get(refId) : null;

      if (dragMeta && refMeta && refMeta.seriesId === dragMeta.seriesId) {
        const series = (await Storage.getSeries()).find(s => s.id === dragMeta.seriesId);
        if (!series) return;

        const rect = zoneCard.getBoundingClientRect();
        const zone = dropZoneAt(zoneCard, e.clientY);
        const insertAfter = (e.clientY - rect.top) > rect.height / 2;

        const steps = (series.steps || []).map(step => step.slice());
        const before = steps.map(step => step.join(',')).join('|');
        const fromStep = steps.findIndex(step => step.includes(draggedId));
        if (fromStep === -1) return;

        if (steps[fromStep].includes(refId)) {
          // Same step: just re-order the alternatives
          const step = steps[fromStep];
          step.splice(step.indexOf(draggedId), 1);
          const at = step.indexOf(refId);
          step.splice(insertAfter ? at + 1 : at, 0, draggedId);
        } else {
          // Pull it out of its own step first
          const own = steps[fromStep];
          own.splice(own.indexOf(draggedId), 1);
          if (!own.length) steps.splice(fromStep, 1);

          const toStep = steps.findIndex(step => step.includes(refId));
          if (toStep === -1) return;

          if (zone === 'join') {
            const step = steps[toStep];
            const at = step.indexOf(refId);
            step.splice(insertAfter ? at + 1 : at, 0, draggedId);
          } else {
            steps.splice(zone === 'before' ? toStep : toStep + 1, 0, [draggedId]);
          }
        }
        if (steps.map(step => step.join(',')).join('|') === before) return;

        await Storage.setSeriesSteps(series.id, steps);
        await renderAll();
        return;
      }

      if (draggedCard) {
        if (referenceIsUsable) {
          if (afterResult.position === 'before') {
            container.insertBefore(draggedCard, reference);
          } else {
            container.insertBefore(draggedCard, reference.nextSibling);
          }
        } else {
          // Dropped past the last card — land at the end of this group
          container.appendChild(draggedCard);
        }
      }

      // A series drags as one unit: park its remaining members right after the
      // dragged card, in series order, so the group never ends up split.
      if (dragMeta && draggedCard) {
        let anchor = draggedCard;
        dragMeta.members.forEach(id => {
          if (id === draggedId) return;
          const card = container.querySelector(`[data-id="${CSS.escape(id)}"]`);
          if (!card || !container.contains(card)) return;
          container.insertBefore(card, anchor.nextSibling);
          anchor = card;
        });
      }

      // Collect new order from DOM
      const orderedIds = [...container.querySelectorAll('.prompt-card')].map(c => c.dataset.id);

      // Grouped mode: dropping into another group's list also moves the prompt
      // into that folder.
      const targetFolderId = container.closest('.folder-group')?.dataset.folderId;
      const movedPrompt = targetFolderId ? await Storage.getPrompt(draggedId) : null;
      const movesFolder = Boolean(movedPrompt) && movedPrompt.folder !== targetFolderId;

      if (movesFolder) {
        const previousFolder = movedPrompt.folder;
        movedPrompt.folder = targetFolderId;
        await Storage.savePrompt(movedPrompt);

        // Dropping into the wrong group is easy to do by accident, so make it
        // undoable with Ctrl+Z.
        pushUndo({
          label: i18n.t('undo_op_move'),
          undo: async () => {
            const current = await Storage.getPrompt(draggedId);
            if (!current) return;
            current.folder = previousFolder;
            await Storage.savePrompt(current);
          },
        });

        showToast(i18n.t('toast_moved_to_folder'), 'success');
      } else {
        // Same group: persist the new manual order. A cross-group drop skips
        // this so two groups never overwrite each other's sortOrder range.
        await Storage.reorderPrompts(orderedIds);
      }

      // Dragging only persists the new manual order — the chosen sort mode is
      // left untouched, because manual order now takes priority in every mode.
      await renderAll();
    });
  }

  /**
   * Which band of a card the pointer is in: 'before' (top 30%), 'after'
   * (bottom 30%) or 'join' (middle). Used by both the prompt list and the
   * series editor to tell "make a step" from "merge into this step".
   */
  function dropZoneAt(card, clientY) {
    const rect = card.getBoundingClientRect();
    if (!rect.height) return 'join';
    const offset = clientY - rect.top;
    if (offset < rect.height * 0.3) return 'before';
    if (offset > rect.height * 0.7) return 'after';
    return 'join';
  }

  /**
   * Helper: find the element to insert before/after based on mouse Y
   */
  function _getDragAfterElement(container, y) {
    const draggableElements = [...container.querySelectorAll('.prompt-card:not(.dragging)')];
    let closestElement = null;
    let closestOffset = -Infinity;
    let closestPosition = 'before';

    for (const element of draggableElements) {
      const box = element.getBoundingClientRect();
      const offset = y - box.top - box.height / 2;
      if (offset < 0 && offset > closestOffset) {
        closestOffset = offset;
        closestElement = element;
        closestPosition = offset < -box.height / 4 ? 'before' : 'after';
      } else if (offset >= 0 && (closestElement === null || offset < closestOffset || closestOffset < 0)) {
        if (offset >= 0 && offset < box.height / 2) {
          closestOffset = offset;
          closestElement = element;
          closestPosition = 'after';
        }
      }
    }

    // If no closest found, find the last element
    if (!closestElement && draggableElements.length > 0) {
      closestElement = draggableElements[draggableElements.length - 1];
      closestPosition = 'after';
    }

    return { element: closestElement, position: closestPosition };
  }

  /**
   * Render folders list
   */
  async function renderFolders() {
    const container = document.getElementById('folders-list');
    const folders = await Storage.getFolders();
    const prompts = await Storage.getPrompts();

    container.innerHTML = folders.map(folder => {
      const count = prompts.filter(p => p.folder === folder.id).length;
      const folderName = folder.id === 'default' ? i18n.t('folder_uncategorized') : escapeHtml(folder.name);
      const folderColor = folder.color || '#808080';
      return `
        <div class="folder-card" data-id="${folder.id}" style="border-left-color: ${folderColor}">
          <div class="folder-card-left">
            <div class="folder-color-block" style="background: ${folderColor}20;">
              <svg class="folder-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${folderColor}" stroke-width="2">
                <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
              </svg>
            </div>
            <span class="folder-card-name">${folderName}</span>
            <span class="folder-card-count">${count}</span>
          </div>
          <div class="folder-card-actions">
            ${folder.id !== 'default' ? `
              <button class="prompt-card-action edit" ${tooltipAttrs(i18n.t('btn_edit'))} data-id="${folder.id}">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                </svg>
              </button>
              <button class="prompt-card-action delete" ${tooltipAttrs(i18n.t('btn_delete'))} data-id="${folder.id}">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                </svg>
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');

    // Add event listeners
    container.querySelectorAll('.folder-card').forEach(card => {
      card.addEventListener('click', (e) => {
        if (!e.target.closest('.prompt-card-action')) {
          currentFolderFilter = card.dataset.id;
          switchTab('prompts', true);
        }
      });
    });

    container.querySelectorAll('.folder-card .edit').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openFolderModal(btn.dataset.id);
      });
    });

    container.querySelectorAll('.folder-card .delete').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await confirmDelete('folder', btn.dataset.id);
      });
    });

    // Update folder selects
    updateFolderSelects(folders);
  }

  /**
   * Render pinned list (only pinned prompts)
   */
  async function renderPinned() {
    const container = document.getElementById('pinned-list');
    const emptyState = document.getElementById('pinned-empty');
    const prompts = await Storage.getPrompts();
    const pinned = prompts.filter(p => p.pinned && !p.hidden);

    if (pinned.length === 0) {
      container.innerHTML = '';
      emptyState.classList.remove('hidden');
      emptyState.querySelector('p').textContent = i18n.t('empty_no_pinned');
      emptyState.querySelector('.empty-hint').textContent = i18n.t('empty_pinned_hint');
      return;
    }

    emptyState.classList.add('hidden');
    const folders = await Storage.getFolders();

    // Sort pinned by updatedAt descending, then keep series steps adjacent
    pinned.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const ordered = arrangeBySeries(pinned);

    container.innerHTML = ordered.map(prompt => {
      const folder = folders.find(f => f.id === prompt.folder);
      const folderName = folder && folder.id !== 'default' ? escapeHtml(folder.name) : i18n.t('folder_uncategorized');
      const folderColor = folder ? folder.color : '#808080';
      const tagsHtml = (prompt.tags && prompt.tags.length > 0)
        ? prompt.tags.map(tag => `<span class="prompt-card-tag" data-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</span>`).join('')
        : '';

      return `
        <div class="prompt-card${seriesCardClass(prompt.id)}" data-id="${prompt.id}">
          <div class="prompt-card-header">
            <div class="prompt-card-title">${escapeHtml(prompt.title)}</div>
            <div class="prompt-card-actions">
              <button class="prompt-card-action insert" ${tooltipAttrs(i18n.t('btn_insert'))} data-id="${prompt.id}">
                         <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                  <line x1="12" y1="3" x2="12" y2="15"></line>
                  <polyline points="6 10 12 16 18 10"></polyline>
                  <line x1="5" y1="20" x2="19" y2="20"></line>
                </svg>
              </button>
              <button class="prompt-card-action copy" ${tooltipAttrs(i18n.t('btn_copy'))} data-id="${prompt.id}">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                </svg>
              </button>
              <button class="prompt-card-action use" ${tooltipAttrs(i18n.t('btn_use'))} data-id="${prompt.id}">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                </svg>
              </button>
              <button class="prompt-card-action edit" ${tooltipAttrs(i18n.t('btn_edit'))} data-id="${prompt.id}">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                </svg>
              </button>
              <button class="prompt-card-action pin active" ${tooltipAttrs(i18n.t('btn_pin'))} data-id="${prompt.id}">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2">
                  <line x1="12" y1="17" x2="12" y2="22"></line>
                  <path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24z"></path>
                </svg>
              </button>
              <button class="prompt-card-action delete" ${tooltipAttrs(i18n.t('btn_delete'))} data-id="${prompt.id}">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                </svg>
              </button>
            </div>
          </div>
          <div class="prompt-card-preview">${escapeHtml((prompt.content || '').substring(0, 150))}${(prompt.content || '').length > 150 ? '...' : ''}</div>
          <div class="prompt-card-meta">
            ${seriesChipHtml(prompt.id)}
            <span class="prompt-card-folder" style="border-left: 3px solid ${folderColor}">${escapeHtml(folderName)}</span>
            ${renderPromptStatusChips(prompt)}
            ${prompt.usageCount > 0 ? `<span class="prompt-card-usage">${i18n.t('usage_stats', prompt.usageCount, formatRelativeTime(prompt.lastUsedAt))}</span>` : ''}
            ${renderClickHint()}
            ${tagsHtml}
          </div>
        </div>
      `;
    }).join('');

    // Add tag click handlers for filtering (pinned view)
    container.querySelectorAll('.prompt-card-tag').forEach(tag => {
      tag.addEventListener('click', (e) => {
        e.stopPropagation();
        const tagName = tag.dataset.tag;
        if (tagName) {
          const searchInput = document.getElementById('search-input');
          searchInput.value = `tag:${tagName}`;
          handleSearch();
        }
      });
    });

    // Attach event listeners for pinned-list cards
    container.querySelectorAll('.prompt-card').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.prompt-card-tag')) return; // Don't trigger card click when clicking tag
        if (!e.target.closest('.prompt-card-action')) {
          copyPromptToClipboard(card.dataset.id);
        }
      });
    });
    container.querySelectorAll('.prompt-card-action.insert').forEach(btn => {
      btn.addEventListener('click', async (e) => { e.stopPropagation(); await insertPromptIntoPage(btn.dataset.id); });
    });
    container.querySelectorAll('.prompt-card-action.copy').forEach(btn => {
      btn.addEventListener('click', (e) => { e.stopPropagation(); copyPromptToClipboard(btn.dataset.id); });
    });
    container.querySelectorAll('.prompt-card-action.use').forEach(btn => {
      btn.addEventListener('click', (e) => { e.stopPropagation(); copyPromptToClipboard(btn.dataset.id); });
    });
    container.querySelectorAll('.prompt-card-action.edit').forEach(btn => {
      btn.addEventListener('click', (e) => { e.stopPropagation(); openPromptModal(btn.dataset.id); });
    });
    container.querySelectorAll('.prompt-card-action.pin').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await Storage.togglePin(btn.dataset.id);
        renderAll();
      });
    });
          container.querySelectorAll('.prompt-card-action.hide').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          await togglePromptHidden(btn.dataset.id);
        });
      });

container.querySelectorAll('.prompt-card-action.delete').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await confirmDelete('prompt', btn.dataset.id);
      });
    });
  }

  /**
   * Render recent usage section on home page (top 5)
   */
  async function renderRecentUsage() {
    const section = document.getElementById('recent-usage-section');
    const list = document.getElementById('recent-usage-list');
    if (!section || !list) return;

    // Check settings: hide if showRecent is disabled
    const settings = await Storage.getSettings();
    if (settings.showRecent === false) {
      section.classList.add('hidden');
      return;
    }

    // Only show on prompts tab
    if (currentTab !== 'prompts') {
      section.classList.add('hidden');
      return;
    }

    // Check if user collapsed it
    const arrow = section.querySelector('.recent-toggle-arrow');
    if (recentUsageCollapsed) {
      section.classList.add('collapsed');
      if (arrow) arrow.textContent = '▸';
    } else {
      section.classList.remove('collapsed');
      if (arrow) arrow.textContent = '▾';
    }

    const prompts = await Storage.getPrompts();
    const recent = prompts
      .filter(p => p.lastUsedAt > 0 && !p.hidden)
      .sort((a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0))
      .slice(0, 5);

    if (recent.length === 0) {
      section.classList.add('hidden');
      return;
    }

    section.classList.remove('hidden');
    const folders = await Storage.getFolders();
    // Keep series steps next to each other in the quick list too
    const orderedRecent = arrangeBySeries(recent);

    list.innerHTML = orderedRecent.map(prompt => {
      const folder = folders.find(f => f.id === prompt.folder);
      const folderName = folder && folder.id !== 'default' ? escapeHtml(folder.name) : i18n.t('folder_uncategorized');
      const folderColor = folder ? folder.color : '#808080';

      return `
        <div class="recent-usage-item" data-id="${prompt.id}">
          <div class="recent-usage-title">${escapeHtml(prompt.title)}</div>
          <div class="recent-usage-meta">
            <span class="recent-usage-folder" style="border-left: 3px solid ${folderColor}">${folderName}</span>
            <span class="recent-usage-time">${formatRelativeTime(prompt.lastUsedAt)}</span>
            <button class="recent-item-delete" data-id="${prompt.id}" ${tooltipAttrs(i18n.t('btn_delete'))}>×</button>
          </div>
        </div>
      `;
    }).join('');

    // Click to copy (excluding delete button)
    list.querySelectorAll('.recent-usage-item').forEach(item => {
      item.addEventListener('click', (e) => {
        if (e.target.classList.contains('recent-item-delete')) return;
        copyPromptToClipboard(item.dataset.id);
      });
    });

    // Delete single recent item
    list.querySelectorAll('.recent-item-delete').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        deleteRecentItem(btn.dataset.id);
      });
    });
  }

  /**
   * Delete single recent usage item (reset its usage stats)
   */
  async function deleteRecentItem(promptId) {
    const prompt = await Storage.getPrompt(promptId);
    if (!prompt) return;
    prompt.lastUsedAt = 0;
    prompt.usageCount = 0;
    await Storage.savePrompt(prompt);
    showToast(i18n.t('toast_deleted'), 'success');
    await renderAll();
  }

  /**
   * Clear all recent usage (reset all prompts' usage stats)
   */
  async function clearAllRecentUsage() {
    const prompts = await Storage.getPrompts();
    prompts.forEach(p => {
      p.lastUsedAt = 0;
      p.usageCount = 0;
    });
    for (const p of prompts) {
      await Storage.savePrompt(p);
    }
    recentUsageCollapsed = false;
    showToast(i18n.t('toast_cleared'), 'success');
    await renderAll();
  }

  /**
   * Editor enhancements for the prompt modal:
   * - Ctrl/Cmd + Enter saves
   * - Esc closes (warns about unsaved changes)
   * - Tab inserts an indent inside the textarea instead of moving focus
   * - Live character count
   */
  function initPromptEditorEnhancements() {
    const modal = document.getElementById('prompt-modal');
    if (!modal) return;

    const contentEl = document.getElementById('prompt-content');

    // Live character count + variable detection
    contentEl?.addEventListener('input', () => {
      updatePromptContentCount();
      updateEditorVariableHint();
      promptEditorDirty = true;
    });
    ['prompt-title', 'prompt-folder'].forEach(id => {
      document.getElementById(id)?.addEventListener('input', () => {
        promptEditorDirty = true;
      });
    });

    modal.addEventListener('keydown', (e) => {
      // Ctrl/Cmd + Enter → save
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        savePrompt();
        return;
      }

      // Esc → close (with unsaved-changes guard)
      if (e.key === 'Escape') {
        e.preventDefault();
        requestClosePromptModal();
        return;
      }

      // Tab → insert indent inside the content textarea
      if (e.key === 'Tab' && e.target === contentEl) {
        e.preventDefault();
        const start = contentEl.selectionStart;
        const end = contentEl.selectionEnd;
        const value = contentEl.value;
        const indent = '    ';
        contentEl.value = value.substring(0, start) + indent + value.substring(end);
        contentEl.selectionStart = contentEl.selectionEnd = start + indent.length;
        updatePromptContentCount();
        promptEditorDirty = true;
      }
    });

    // Intercept close affordances (cancel button and ×) to guard unsaved changes.
    // Capture phase + stopImmediatePropagation is required because generic
    // `.modal-close` / `.modal-cancel` handlers call closeAllModals() directly.
    const interceptClose = (e) => {
      e.stopImmediatePropagation();
      e.preventDefault();
      requestClosePromptModal();
    };
    modal.querySelector('.modal-cancel')?.addEventListener('click', interceptClose, true);
    modal.querySelector('.modal-close')?.addEventListener('click', interceptClose, true);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        e.stopImmediatePropagation();
        requestClosePromptModal();
      }
    }, true);

    // The confirm dialog's generic cancel handler would also close the editor,
    // so intercept it while a discard confirmation is pending.
    const confirmCancel = document.querySelector('#confirm-dialog .modal-cancel');
    confirmCancel?.addEventListener('click', (e) => {
      if (!pendingDiscardConfirm) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      pendingDiscardConfirm = false;
      document.getElementById('confirm-dialog').classList.add('hidden');
    }, true);
  }

  // Snapshot of the prompt editor when the modal was opened, used to detect
  // unsaved changes (so we can warn before discarding them).
  let promptEditorSnapshot = null;
  let promptEditorDirty = false;
  // True while the "discard changes?" confirm dialog is showing for the editor
  let pendingDiscardConfirm = false;

  function capturePromptEditorSnapshot() {
    promptEditorSnapshot = JSON.stringify({
      title: document.getElementById('prompt-title').value,
      content: document.getElementById('prompt-content').value,
      folder: document.getElementById('prompt-folder').value,
      tags: [...currentTags]
    });
    promptEditorDirty = false;
  }

  function isPromptEditorDirty() {
    if (!promptEditorSnapshot) return false;
    const current = JSON.stringify({
      title: document.getElementById('prompt-title').value,
      content: document.getElementById('prompt-content').value,
      folder: document.getElementById('prompt-folder').value,
      tags: [...currentTags]
    });
    return current !== promptEditorSnapshot;
  }

  function updatePromptContentCount() {
    const el = document.getElementById('prompt-content-count');
    if (!el) return;
    const len = document.getElementById('prompt-content').value.length;
    el.textContent = i18n.t('editor_char_count', len);
  }

  /** Show the variables detected in the editor so the user sees them while writing. */
  function updateEditorVariableHint() {
    const el = document.getElementById('prompt-variable-hint');
    const contentEl = document.getElementById('prompt-content');
    if (!el || !contentEl) return;

    const names = extractVariables(contentEl.value);
    if (names.length === 0) {
      el.classList.add('hidden');
      el.textContent = '';
      return;
    }
    el.textContent = i18n.t('editor_variables_detected', names.length, names.join(' / '));
    el.classList.remove('hidden');
  }

  /**
   * Close the prompt editor, warning first if there are unsaved changes.
   */
  function requestClosePromptModal() {
    const resetEditorState = () => {
      promptEditorSnapshot = null;
      promptEditorDirty = false;
      pendingDiscardConfirm = false;
    };

    if (promptEditorDirty || isPromptEditorDirty()) {
      const title = document.getElementById('confirm-title');
      const message = document.getElementById('confirm-message');
      const okBtn = document.getElementById('confirm-ok');

      title.textContent = i18n.t('confirm_discard_title');
      message.textContent = i18n.t('confirm_discard_msg');

      // Show the confirm dialog WITHOUT openModal(): openModal() calls
      // closeAllModals(), which would hide the editor and lose the user's input
      // even when they choose "cancel".
      pendingDiscardConfirm = true;
      document.getElementById('confirm-dialog').classList.remove('hidden');

      okBtn.onclick = () => {
        closeAllModals();
        resetEditorState();
      };
      return;
    }
    closeAllModals();
    resetEditorState();
  }

  /**
   * Open prompt modal (new or edit)
   */
  async function openPromptModal(promptId = null, options = {}) {
    // Opened from the series editor: the new prompt is appended to the draft
    // and the series modal comes back afterwards.
    const fromSeries = Boolean(options && options.fromSeries) && !promptId;
    pendingSeriesCreate = fromSeries;
    editingPromptId = promptId;
    const title = document.getElementById('prompt-modal-title');

    // Update form labels
    document.querySelector('[for="prompt-title"]').textContent = i18n.t('label_title');
    document.querySelector('[for="prompt-content"]').textContent = i18n.t('label_content');
    document.querySelector('[for="prompt-folder"]').textContent = i18n.t('label_folder');
    document.getElementById('prompt-title').placeholder = i18n.t('placeholder_title');
    document.getElementById('prompt-content').placeholder = i18n.t('placeholder_content');
    document.getElementById('btn-save-prompt').textContent = i18n.t('btn_save');

    // Refresh all tags list
    await loadAllTags();

    if (promptId) {
      title.textContent = i18n.t('modal_edit_prompt');
      const prompt = await Storage.getPrompt(promptId);
      document.getElementById('prompt-title').value = prompt.title;
      document.getElementById('prompt-content').value = prompt.content;
      document.getElementById('prompt-folder').value = prompt.folder || 'default';
      updateEditorVariableHint();
      // Load tags
      setTags(prompt.tags || []);
    } else {
      title.textContent = i18n.t('modal_new_prompt');
      document.getElementById('prompt-title').value = '';
      document.getElementById('prompt-content').value = '';
      // Created from the series editor: inherit the first step's folder
      let presetFolder = 'default';
      if (fromSeries) {
        const firstId = seriesDraftSteps[0] && seriesDraftSteps[0][0];
        const first = seriesPromptCache.find(p => p.id === firstId);
        if (first && first.folder) presetFolder = first.folder;
      }
      document.getElementById('prompt-folder').value = presetFolder;
      updatePromptContentCount();
      updateEditorVariableHint();
      // Clear tags
      setTags([]);
    }

    // Series picker: a prompt belongs to at most one series
    const seriesLabel = document.querySelector('[for="prompt-series"]');
    if (seriesLabel) seriesLabel.textContent = i18n.t('label_series');
    const seriesList = await Storage.getSeries();
    const currentSeries = promptId
      ? seriesList.find(s => (s.promptIds || []).includes(promptId))
      : null;
    await refreshPromptSeriesSelect(currentSeries ? currentSeries.id : '');

    // When created from the series editor, the series is decided there
    const seriesRow = seriesLabel ? seriesLabel.parentElement : null;
    if (seriesRow) seriesRow.style.display = fromSeries ? 'none' : '';

    openModal('prompt-modal');
    // Ensure tag suggestions render immediately when modal opens
    renderAvailableTags();
    updatePromptContentCount();
    capturePromptEditorSnapshot();
    // Focus the title field so the user can start typing immediately
    setTimeout(() => document.getElementById('prompt-title')?.focus(), 0);
  }

  /**
   * Save prompt
   */
  async function savePrompt() {
    addTagFromInput();

    const title = document.getElementById('prompt-title').value.trim();
    const content = document.getElementById('prompt-content').value.trim();
    const folder = document.getElementById('prompt-folder').value;

    if (!title || !content) {
      showToast(i18n.t('toast_error_empty_fields'), 'error');
      return;
    }

    const prompt = {
      id: editingPromptId || Storage.generateId(),
      title,
      content,
      folder,
      tags: [...currentTags], // Save tags
      pinned: false,
      usageCount: 0,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    let previousVersion = null;
    if (editingPromptId) {
      const existing = await Storage.getPrompt(editingPromptId);
      prompt.pinned = existing.pinned || false;
      prompt.usageCount = existing.usageCount || 0;
      prompt.lastUsedAt = existing.lastUsedAt || 0;
      prompt.createdAt = existing.createdAt;
      // savePrompt() replaces the whole record, so anything not copied here is
      // lost on edit — keep the manual order and this prompt's variable keywords.
      if (Number.isFinite(existing.sortOrder)) prompt.sortOrder = existing.sortOrder;
      if (existing.variablePresets) prompt.variablePresets = existing.variablePresets;
      if (existing.variableValues) prompt.variableValues = existing.variableValues;
      // Keep a copy so Ctrl+Z can restore the pre-edit version
      previousVersion = JSON.parse(JSON.stringify(existing));
    }

    await Storage.savePrompt(prompt);

    // Series membership is stored on the series, not the prompt
    const seriesSelect = document.getElementById('prompt-series');
    await Storage.setPromptSeries(prompt.id, seriesSelect ? seriesSelect.value : '');

    if (previousVersion) {
      pushUndo({
        label: i18n.t('undo_op_edit'),
        undo: async () => { await Storage.savePrompt(previousVersion); },
      });
    }

    // Refresh all tags list so new tags appear in dropdown
    await loadAllTags();

    // Created from the series editor: append it there and go back to the series
    if (pendingSeriesCreate) {
      pendingSeriesCreate = false;
      const saved = await Storage.getPrompt(prompt.id);
      if (saved) seriesPromptCache.push(saved);
      seriesDraftSteps.push([prompt.id]);
      closeAllModals();
      await renderAll();
      openModal('series-modal');
      renderSeriesEditor();
      showToast(i18n.t('toast_saved'), 'success');
      return;
    }

    closeAllModals();
    renderAll();
    showToast(editingPromptId ? i18n.t('toast_updated') : i18n.t('toast_saved'), 'success');
  }

  /**
   * Open folder modal
   */
  async function openFolderModal(folderId = null) {
    editingFolderId = folderId;
    const title = document.getElementById('folder-modal-title');

    document.querySelector('[for="folder-name"]').textContent = i18n.t('label_name');
    document.querySelector('[for="folder-color"]').textContent = i18n.t('label_color');
    document.getElementById('folder-name').placeholder = i18n.t('placeholder_folder_name');
    document.getElementById('btn-save-folder').textContent = i18n.t('btn_save');

    if (folderId) {
      title.textContent = i18n.t('modal_edit_folder');
      const folders = await Storage.getFolders();
      const folder = folders.find(f => f.id === folderId);
      document.getElementById('folder-name').value = folder.name;
      document.getElementById('folder-color').value = folder.color;
    } else {
      title.textContent = i18n.t('modal_new_folder');
      document.getElementById('folder-name').value = '';
      document.getElementById('folder-color').value = '#808080';
    }

    openModal('folder-modal');

    // Bind color presets (excluding custom color button)
    document.querySelectorAll('.color-preset:not(.custom-color-btn)').forEach(btn => {
      btn.onclick = () => {
        document.getElementById('folder-color').value = btn.dataset.color;
      };
    });

    // Bind custom color button
    const customColorBtn = document.getElementById('custom-color-btn');
    const customColorInput = document.getElementById('custom-color-input');
    if (customColorBtn && customColorInput) {
      setTooltip(customColorBtn, i18n.t('custom_color'));
      customColorBtn.onclick = () => {
        customColorInput.click();
      };
      customColorInput.onchange = () => {
        document.getElementById('folder-color').value = customColorInput.value;
      };
    }
  }

  async function saveFolder() {
    const name = document.getElementById('folder-name').value.trim();
    const color = document.getElementById('folder-color').value;

    if (!name) {
      showToast(i18n.t('toast_error_folder_name'), 'error');
      return;
    }

    const folder = {
      id: editingFolderId || Storage.generateId(),
      name,
      color
    };

    await Storage.saveFolder(folder);
    closeAllModals();
    renderAll();
    showToast(editingFolderId ? i18n.t('toast_folder_updated') : i18n.t('toast_folder_created'), 'success');
  }

  /**
   * Re-rank the list after a prompt was used (copied or inserted).
   * Smart sort already orders by pinned first, then lastUsedAt — this just
   * re-renders so the just-used prompt visibly moves up.
   */
  async function isAutoTopEnabled(trigger = 'copy') {
    const settings = await Storage.getSettings();
    return trigger === 'insert'
      ? settings.insertTopAfterUse !== false
      : settings.autoTopAfterUse !== false;
  }

  async function refreshAfterUse(trigger = 'copy') {
    if (await isAutoTopEnabled(trigger)) {
      renderPrompts();
    }
  }

  /**
   * Copy prompt to clipboard directly.
   * @param {string} promptId
   * @param {string|null} resolvedContent - already-filled content, to avoid
   *        asking the user twice when this is used as an insert fallback.
   */
  async function copyPromptToClipboard(promptId, resolvedContent = null, skipRecordUsage = false) {
    const prompt = await Storage.getPrompt(promptId);
    if (!prompt) return;

    let content = resolvedContent;
    if (content === null) {
      // Ask the user to fill {{variables}} before copying
      content = await resolvePromptContent(prompt, 'copy');
      if (content === null) return; // user cancelled
    }

    await navigator.clipboard.writeText(content);
    // Record usage (updates lastUsedAt so smart sort puts it on top).
    // skipRecordUsage is set when called as an insert fallback, because
    // insertPromptIntoPage already recorded usage before attempting insert.
    if (!skipRecordUsage) {
      await Storage.recordUsage(promptId);
      // Keep the manual order in sync: the just-copied prompt goes on top
      // (unless the user turned that off in settings).
      if (await isAutoTopEnabled('copy')) await Storage.promotePrompt(promptId);
    }
    showCardCopiedFeedback(promptId);
    showToast(i18n.t('toast_copied'), 'success');
    await refreshAfterUse();
  }

  /**
   * Insert prompt into current page (for AI websites).
   * Falls back to chrome.scripting.executeScript when the content script
   * connection is lost (e.g. after extension update without page refresh).
   * If insert still fails, copies the prompt to clipboard as last resort.
   */
  async function insertPromptIntoPage(promptId) {
    const prompt = await Storage.getPrompt(promptId);
    if (!prompt) return false;

    // Ask the user to fill {{variables}} first, so we only prompt once even
    // if we later fall back to copying.
    const content = await resolvePromptContent(prompt, 'insert');
    if (content === null) return false; // user cancelled

    return insertContentIntoPage(prompt, content);
  }

  /**
   * Insert already-resolved content. Shared by the card button and by series
   * playback, which resolves each step's variables itself.
   * Returns true when the text reached the page (or the clipboard fallback fired).
   */
  async function insertContentIntoPage(prompt, content) {
    const promptId = prompt.id;

    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs[0];
    if (!tab?.id) {
      showToast(i18n.t('toast_error_cannot_insert'), 'error');
      return false;
    }

    // Persist usage BEFORE attempting insert. chrome.tabs.sendMessage is async
    // and the popup may close before the page script returns success, which
    // would drop the persistent lastUsedAt update. Recording up front guarantees
    // the prompt gets promoted even if the popup is dismissed immediately.
    await Storage.recordUsage(promptId);
    // Keep the manual order in sync: the just-inserted prompt goes on top
    // (unless the user turned that off in settings).
    if (await isAutoTopEnabled('insert')) await Storage.promotePrompt(promptId);

    // 1) Fast path: ask the already injected content script to insert
    let sendMessageFailed = false;
    try {
      const response = await chrome.tabs.sendMessage(tab.id, {
        action: 'insertPrompt',
        text: content
      });
      if (response?.success) {
        showToast(i18n.t('toast_inserted'), 'success');
        // Same as copy: re-rank the list so the just-used prompt moves up
        await refreshAfterUse('insert');
        return true;
      }
    } catch (err) {
      // Expected whenever the page was open before an extension reload, or on
      // pages we cannot inject into — the fallback below handles it.
      sendMessageFailed = true;
      console.debug('[PromptVault] sendMessage insert failed:', err?.message || err);
    }

    // 2) Fallback: content script connection lost (e.g. after extension update).
    // `files` and `func` are mutually exclusive in a single executeScript call,
    // so the helpers are injected first and the insert runs right after — both
    // land in the same isolated world, so `UniversalInsert` is visible.
    if (sendMessageFailed) {
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['i18n.js', 'universal-insert.js'],
        });

        const results = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: (text) => {
            if (typeof UniversalInsert !== 'undefined') {
              return { success: UniversalInsert.insertText(text) };
            }
            return { success: false, error: 'UniversalInsert not loaded' };
          },
          args: [content]
        });
        const result = results?.[0]?.result;
        if (result?.success) {
          showToast(i18n.t('toast_inserted'), 'success');
          await refreshAfterUse('insert');
          return true;
        }
      } catch (scriptErr) {
        console.debug('[PromptVault] executeScript fallback failed:', scriptErr);
      }
    }

    // 3) Last resort: copy to clipboard so the user still gets the prompt.
    // Pass the already-filled content so the variable dialog is not shown twice.
    // skipRecordUsage=true because we already recorded usage up front.
    await copyPromptToClipboard(promptId, content, true);
    showToast(i18n.t('toast_fallback_copied'), 'info');
    return true;
  }

  // ========== Series (ordered prompt chains) ==========

  // `seriesIndex` is declared with the other state at the top of this file
  // (see the State block) — declaring it here would leave it in the TDZ during
  // the very first renderAll().

  async function refreshSeriesIndex() {
    const seriesList = await Storage.getSeries();
    seriesIndex = new Map();
    seriesEdges = new Map();
    seriesList.forEach(series => {
      const steps = series.steps || [];
      const members = series.promptIds || [];
      steps.forEach((group, stepIndex) => {
        group.forEach((id, altIndex) => {
          seriesIndex.set(id, {
            seriesId: series.id,
            name: series.name,
            stepIndex,
            altIndex,
            stepSize: group.length,
            total: steps.length,
            members,
          });
        });
      });
    });
    return seriesIndex;
  }

  /** Extra classes that visually glue a series together in the list. */
  function seriesCardClass(promptId) {
    if (!seriesIndex.has(promptId)) return '';
    const edge = seriesEdges.get(promptId);
    let cls = ' is-series';
    if (edge === 'start') cls += ' series-first';
    else if (edge === 'end') cls += ' series-last';
    else if (edge === 'mid') cls += ' series-mid';
    else if (edge === 'solo') cls += ' series-solo';
    return cls;
  }

  function seriesChipHtml(promptId) {
    const meta = seriesIndex.get(promptId);
    if (!meta) return '';
    const position = `${meta.stepIndex + 1}/${meta.total}`;
    const alt = meta.stepSize > 1 ? ` · ${String.fromCharCode(65 + meta.altIndex)}` : '';
    const label = (meta.stepIndex === 0 && meta.altIndex === 0)
      ? `${meta.name} ${position}${alt}`
      : `${position}${alt}`;
    return `<span class="prompt-card-series" data-series-id="${escapeAttr(meta.seriesId)}"
                  ${tooltipAttrs(meta.name)}>${escapeHtml(label)}</span>`;
  }

  /**
   * Pull series members together: the block sits where its best-ranked member
   * lands, and the inside order follows the series, not the sort mode.
   */
  function arrangeBySeries(list) {
    if (!seriesIndex.size) return list;
    const byId = new Map(list.map(p => [p.id, p]));
    const emitted = new Set();
    const out = [];

    list.forEach(prompt => {
      if (emitted.has(prompt.id)) return;
      const meta = seriesIndex.get(prompt.id);
      if (!meta) {
        emitted.add(prompt.id);
        out.push(prompt);
        return;
      }
      const block = [];
      meta.members.forEach(id => {
        const member = byId.get(id);
        if (!member || emitted.has(id)) return;
        emitted.add(id);
        block.push(member);
        out.push(member);
      });
      // Remember where the block starts and ends *in this list*
      block.forEach((member, i) => {
        let edge = 'mid';
        if (block.length === 1) edge = 'solo';
        else if (i === 0) edge = 'start';
        else if (i === block.length - 1) edge = 'end';
        seriesEdges.set(member.id, edge);
      });
      emitted.add(prompt.id);
    });
    return out;
  }

  /**
   * Series-name search: matching series drag all their steps into the results
   * (folder filters are ignored on purpose, otherwise a hit could stay hidden).
   */
  async function augmentWithSeriesMatches(list, query) {
    const matched = await Storage.searchSeries(query);
    if (!matched.length) return list;

    const all = await Storage.getPrompts();
    const byId = new Map(all.map(p => [p.id, p]));
    const present = new Set(list.map(p => p.id));
    const extra = [];

    matched.forEach(series => {
      (series.promptIds || []).forEach(id => {
        const prompt = byId.get(id);
        if (!prompt || present.has(id)) return;
        present.add(id);
        extra.push(prompt);
      });
    });

    return extra.length ? list.concat(extra) : list;
  }

  function bindSeriesChips(container) {
    container.querySelectorAll('.prompt-card-series').forEach(chip => {
      chip.addEventListener('click', (e) => {
        e.stopPropagation();
        focusSeries(chip.dataset.seriesId);
      });
    });
  }

  /** Jump from a card badge to the series it belongs to. */
  async function focusSeries(seriesId) {
    switchTab('series');
    // switchTab() renders in the background — make sure the card exists first
    await renderSeries();
    const card = document.querySelector(`.series-card[data-series-id="${CSS.escape(seriesId)}"]`);
    if (!card) return;
    card.scrollIntoView({ block: 'center', behavior: 'smooth' });
    card.classList.add('is-flash');
    setTimeout(() => card.classList.remove('is-flash'), 1500);
  }

  /** Jump from a series step back to the prompt card. */
  async function focusPromptInList(promptId) {
    switchTab('prompts');
    // switchTab() renders in the background — make sure the card exists first
    await renderPrompts();
    const card = document.querySelector(`#prompts-list .prompt-card[data-id="${CSS.escape(promptId)}"]`);
    if (!card) {
      showToast(i18n.t('series_step_hidden'), 'info');
      return;
    }
    card.scrollIntoView({ block: 'center', behavior: 'smooth' });
    card.classList.add('is-flash');
    setTimeout(() => card.classList.remove('is-flash'), 1500);
  }

  let editingSeriesId = null;
  let seriesDraftSteps = [];  // [[promptId, ...], ...] — a step may hold alternatives
  let seriesSearchQuery = ''; // filter for the "add prompt" list in the editor
  let seriesFolderCache = []; // folders, for the same search ranking as the list
  let pendingSeriesCreate = false; // prompt editor opened from the series editor

  // Scratch run: a throwaway, unnamed list of prompts / raw text. Not a series.
  let scratchItems = [];         // [{ promptId } | { text }]
  let scratchAutoInc = true;     // bump the trailing number when duplicating
  let scratchPrompts = [];       // library prompts, to render picked items
  let scratchFolders = [];
  let scratchPickerPrompts = []; // library prompts inside the picker dialog
  let seriesPromptCache = [];
  let seriesDrag = null;      // { seriesId, promptId, target, after }
  let seriesEditDrag = null;  // { id, target, after } — reordering inside the modal
  let seriesPlay = null;      // { id, name, steps, index, inserted }

  async function renderSeries() {
    const container = document.getElementById('series-list');
    const emptyState = document.getElementById('series-empty');
    if (!container) return;

    const [seriesList, prompts, folders] = await Promise.all([
      Storage.getSeries(),
      Storage.getPrompts(),
      Storage.getFolders(),
    ]);
    const byId = new Map(prompts.map(p => [p.id, p]));
    const folderMap = new Map(folders.map(f => [f.id, f]));
    const folderLabel = (id) => {
      const folder = folderMap.get(id || 'default');
      return folder && folder.id !== 'default' ? folder.name : i18n.t('folder_uncategorized');
    };

    if (!seriesList.length) {
      container.innerHTML = '';
      emptyState?.classList.remove('hidden');
      return;
    }
    emptyState?.classList.add('hidden');

    container.innerHTML = seriesList.map(series => {
      // Each step may hold several alternatives (branches); the badge shows 1A/1B
      const steps = (series.steps || [])
        .map(ids => ids.map(id => byId.get(id)).filter(Boolean))
        .filter(group => group.length);
      const allPrompts = steps.reduce((all, group) => all.concat(group), []);
      // Folder attribution: a series may span folders (the list then can't glue
      // its steps together), so say it out loud instead of leaving users puzzled.
      const names = [...new Set(allPrompts.map(p => folderLabel(p.folder)))];
      const chips = names.slice(0, 2)
        .map(name => `<span class="series-folder-chip">${escapeHtml(name)}</span>`);
      if (names.length > 2) {
        chips.push(`<span class="series-folder-chip">+${names.length - 2}</span>`);
      }
      const folderMeta = chips.join('') + (names.length > 1
        ? `<span class="series-cross-hint">${escapeHtml(i18n.t('series_cross_folders', names.length))}</span>`
        : '');

      const rows = steps.length
        ? steps.map((group, stepIndex) => {
            const isBranch = group.length > 1;
            return group.map((prompt, altIndex) => `
            <li class="series-step${isBranch && altIndex > 0 ? ' is-alternative' : ''}"
                draggable="true" data-prompt-id="${escapeAttr(prompt.id)}"
                data-step-index="${stepIndex}" data-alt-index="${altIndex}">
              <span class="series-step-index">${stepIndex + 1}${isBranch ? String.fromCharCode(65 + altIndex) : ''}</span>
              <span class="series-step-title">${escapeHtml(prompt.title)}</span>
              ${isBranch && altIndex === 0 ? `<span class="series-step-branch">${escapeHtml(i18n.t('series_choose_one', String(group.length)))}</span>` : ''}
              ${promptHasVariables(prompt) ? `<span class="prompt-card-status variable">${escapeHtml(i18n.t('card_has_variables'))}</span>` : ''}
            </li>`).join('');
          }).join('')
        : `<li class="series-step-empty">${escapeHtml(i18n.t('series_no_steps'))}</li>`;

      const countLabel = allPrompts.length > steps.length
        ? i18n.t('series_count_with_alts', String(steps.length), String(allPrompts.length))
        : `${steps.length} ${i18n.t('series_steps_unit')}`;

      return `
        <div class="series-card" data-series-id="${escapeAttr(series.id)}">
          <div class="series-card-head">
            <span class="series-name" title="${escapeHtml(i18n.t('series_rename_hint'))}">${escapeHtml(series.name)}</span>
            <span class="series-count">${escapeHtml(countLabel)}</span>
            <button type="button" class="series-run-toggle${series.inRunList ? ' is-on' : ''}"
                    data-run-toggle="${escapeAttr(series.id)}"
                    title="${escapeHtml(i18n.t('series_run_hint'))}">${escapeHtml(series.inRunList ? i18n.t('series_run_added') : i18n.t('series_run_add'))}</button>
          </div>
          ${folderMeta ? `<div class="series-card-folders">${folderMeta}</div>` : ''}
          <ol class="series-steps">${rows}</ol>
          <div class="series-card-actions">
            <button type="button" class="series-btn series-play">${escapeHtml(i18n.t('series_play'))}</button>
            <button type="button" class="series-btn series-edit">${escapeHtml(i18n.t('series_edit'))}</button>
            <button type="button" class="series-btn danger series-del">${escapeHtml(i18n.t('series_delete'))}</button>
          </div>
        </div>`;
    }).join('');
  }

  async function onSeriesListClick(e) {
    const card = e.target.closest('.series-card');
    if (!card) return;
    const seriesId = card.dataset.seriesId;

    // Clicking a step jumps back to that prompt in the list
    const step = e.target.closest('.series-step');
    if (step) {
      await focusPromptInList(step.dataset.promptId);
      return;
    }

    // Show / hide this series in the in-page run panel
    const runToggle = e.target.closest('[data-run-toggle]');
    if (runToggle) {
      const series = (await Storage.getSeries()).find(s => s.id === runToggle.dataset.runToggle);
      if (series) {
        await Storage.setSeriesRunList(series.id, !series.inRunList);
        await renderSeries();
      }
      return;
    }

    // Click the name to rename in place
    const nameEl = e.target.closest('.series-name');
    if (nameEl) {
      await startSeriesRename(card, nameEl);
      return;
    }

    if (e.target.closest('.series-play')) {
      await startSeries(seriesId);
      return;
    }
    if (e.target.closest('.series-edit')) {
      await openSeriesModal(seriesId);
      return;
    }

    const delBtn = e.target.closest('.series-del');
    if (delBtn) {
      // Two-step inline confirm: no extra modal, no accidental deletes
      if (delBtn.dataset.armed !== '1') {
        delBtn.dataset.armed = '1';
        delBtn.textContent = i18n.t('series_delete_confirm');
        setTimeout(() => {
          if (!delBtn.isConnected) return;
          delBtn.dataset.armed = '0';
          delBtn.textContent = i18n.t('series_delete');
        }, 3000);
        return;
      }
      const snapshot = (await Storage.getSeries()).find(s => s.id === seriesId);
      await Storage.deleteSeries(seriesId);
      await renderSeries();
      showToast(i18n.t('toast_series_deleted'), 'success');

      // Deleting a series is one click away from the two-step confirm, so keep
      // it on the undo stack like every other destructive action.
      if (snapshot) {
        pushUndo({
          label: i18n.t('undo_op_delete_series'),
          undo: async () => {
            await Storage.saveSeries({
              id: snapshot.id,
              name: snapshot.name,
              steps: snapshot.steps || [],
            });
            await renderSeries();
          },
        });
      }
    }
  }

  /** Replace the series name with an input, commit on Enter / blur. */
  async function startSeriesRename(card, nameEl) {
    const series = (await Storage.getSeries()).find(s => s.id === card.dataset.seriesId);
    if (!series) return;

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'series-rename-input';
    input.maxLength = 60;
    input.value = series.name;
    nameEl.replaceWith(input);
    input.focus();
    input.select();

    let settled = false;
    const commit = async (save) => {
      if (settled) return;
      settled = true;
      const value = input.value.trim();
      if (save && value && value !== series.name) {
        await Storage.saveSeries({ id: series.id, name: value, steps: series.steps || [] });
      }
      await renderSeries();
    };

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commit(true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        commit(false);
      }
    });
    input.addEventListener('blur', () => commit(true));
  }

  /** Fill the editor's "series" dropdown (single choice + "none"). */
  async function refreshPromptSeriesSelect(selectedId = '') {
    const select = document.getElementById('prompt-series');
    if (!select) return;
    const seriesList = await Storage.getSeries();
    select.innerHTML =
      `<option value="">${escapeHtml(i18n.t('series_none'))}</option>` +
      seriesList.map(s => `<option value="${escapeAttr(s.id)}">${escapeHtml(s.name)}</option>`).join('');
    select.value = seriesList.some(s => s.id === selectedId) ? selectedId : '';
  }

  async function openSeriesModal(seriesId = null, presetIds = []) {
    editingSeriesId = seriesId || null;
    const [seriesList, prompts, folders] = await Promise.all([
      Storage.getSeries(),
      Storage.getPrompts(),
      Storage.getFolders(),
    ]);
    seriesPromptCache = prompts;
    seriesFolderCache = folders;
    const series = seriesId ? seriesList.find(s => s.id === seriesId) : null;
    seriesDraftSteps = series
      ? (series.steps || []).map(step => step.slice())
      : presetIds.map(id => [id]);

    // Fresh search state for every open (the query is per-editing session)
    seriesSearchQuery = '';
    const searchInput = document.getElementById('series-prompt-search');
    if (searchInput) {
      searchInput.value = '';
      searchInput.placeholder = i18n.t('series_search_placeholder');
    }
    const createBtn = document.getElementById('btn-series-create-prompt');
    if (createBtn) createBtn.textContent = i18n.t('series_create_prompt');

    document.getElementById('series-modal-title').textContent =
      i18n.t(series ? 'series_edit_title' : 'series_new');
    document.getElementById('series-name').value = series ? series.name : '';
    renderSeriesEditor();
    openModal('series-modal');
    setTimeout(() => document.getElementById('series-name')?.focus(), 0);
  }

  /** Flat list of every prompt currently in the draft (all steps, all branches). */
  function seriesDraftFlat() {
    return seriesDraftSteps.reduce((all, step) => all.concat(step), []);
  }

  function findDraftStep(id) {
    return seriesDraftSteps.findIndex(step => step.includes(id));
  }

  /** Append a prompt to the draft as its own step (used by click / Enter). */
  function addSeriesDraftPrompt(id) {
    if (!id) return;
    // A drag also fires a click on the detached row afterwards — never add twice
    if (seriesDraftFlat().includes(id)) return;
    seriesDraftSteps.push([id]);
    renderSeriesEditor();
  }

  function removeDraftPrompt(id) {
    seriesDraftSteps = seriesDraftSteps
      .map(step => step.filter(item => item !== id))
      .filter(step => step.length);
  }

  function renderSeriesEditor() {
    renderSeriesSteps();
    renderSeriesAvailable();
  }

  function renderSeriesSteps() {
    const stepsEl = document.getElementById('series-steps');
    if (!stepsEl) return;
    const byId = new Map(seriesPromptCache.map(p => [p.id, p]));

    const total = seriesDraftSteps.length;
    stepsEl.innerHTML = total
      ? seriesDraftSteps.map((step, stepIndex) => {
          const isBranch = step.length > 1;
          const head = `
            <div class="series-step-group-head">
              <span class="series-step-label">${escapeHtml(i18n.t('series_step_label', String(stepIndex + 1)))}</span>
              ${isBranch ? `<span class="series-step-branch">${escapeHtml(i18n.t('series_choose_one', String(step.length)))}</span>` : ''}
            </div>`;
          const rows = step.map((id, altIndex) => {
            const prompt = byId.get(id);
            return `<div class="series-edit-step" draggable="true" data-prompt-id="${escapeAttr(id)}"
                         data-step-index="${stepIndex}" data-alt-index="${altIndex}">
              <span class="series-step-index">${stepIndex + 1}${isBranch ? String.fromCharCode(65 + altIndex) : ''}</span>
              <span class="series-edit-title">${escapeHtml(prompt ? prompt.title : id)}</span>
              <button type="button" class="series-step-remove" data-remove-id="${escapeAttr(id)}"
                      title="${escapeHtml(i18n.t('series_remove_step'))}">&times;</button>
            </div>`;
          }).join('');
          return `<div class="series-step-group" data-step-index="${stepIndex}">${head}${rows}</div>`;
        }).join('')
      : `<p class="series-edit-empty">${escapeHtml(i18n.t('series_no_steps'))}</p>`;
  }

  /** The "add prompts" list: searchable, and it keeps its query while adding. */
  function renderSeriesAvailable() {
    const availableEl = document.getElementById('series-available');
    if (!availableEl) return;

    const flat = seriesDraftFlat();
    const all = seriesPromptCache.filter(p => !flat.includes(p.id));
    const query = seriesSearchQuery.trim();
    const remaining = query
      ? Storage.filterAndRankPrompts(all, query, { folders: seriesFolderCache })
      : all;

    const meta = i18n.t(
      'series_available_meta',
      String(remaining.length),
      String(seriesPromptCache.length - all.length)
    );

    availableEl.innerHTML =
      `<div class="series-available-meta">${escapeHtml(meta)}</div>` +
      (remaining.length
        ? remaining.map(p => `<button type="button" class="series-available-item" draggable="true" data-add-id="${escapeAttr(p.id)}">
              <span class="series-available-title">${escapeHtml(p.title)}</span>
              <span class="series-available-action">+ ${escapeHtml(i18n.t('series_add_step'))}</span>
            </button>`).join('')
        : `<p class="series-edit-empty">${escapeHtml(query ? i18n.t('series_no_match') : i18n.t('series_no_prompts'))}</p>`);
  }

  // ========== Scratch run (temporary, nothing is saved) ==========
  //
  // Two ways to fill the list: type a line by hand, or pick existing prompts
  // from a separate picker dialog. The picker owns the search box, so nothing
  // competes with the line editor for the same input.

  // Switching lists in the popup only changes which one is active.
  document.addEventListener('DOMContentLoaded', () => {
    const select = document.getElementById('scratch-list-select');
    if (!select) return;
    select.addEventListener('change', async () => {
      await Storage.setActiveScratchId(select.value);
      const [lists, activeId, items] = await Promise.all([
        Storage.getScratchLists(),
        Storage.getActiveScratchId(),
        Storage.getScratchRun(),
      ]);
      scratchItems = items;
      renderScratchListSelect(lists, activeId);
      renderScratch();
    });
  });

  async function openScratchModal() {
    const [prompts, folders, items, settings, lists, activeId] = await Promise.all([
      Storage.getPrompts(),
      Storage.getFolders(),
      Storage.getScratchRun(),
      Storage.getSettings(),
      Storage.getScratchLists(),
      Storage.getActiveScratchId(),
    ]);
    scratchAutoInc = !settings || !settings.automation || settings.automation.autoIncrementCopy !== false;
    scratchPrompts = prompts;
    scratchFolders = folders;
    scratchItems = items;
    renderScratchListSelect(lists, activeId);

    renderScratch();
    openModal('scratch-modal');
    setTimeout(() => {
      const first = document.querySelector('#scratch-list .scratch-row-input');
      if (first) first.focus();
    }, 0);
  }

  /** Fill the list picker: one scratch list per option, active one selected. */
  function renderScratchListSelect(lists, activeId) {
    const select = document.getElementById('scratch-list-select');
    const picker = document.querySelector('.scratch-list-picker');
    if (!select) return;
    if (picker) picker.classList.toggle('hidden', !lists.length);
    select.innerHTML = lists.map(list => {
      const label = `${list.name || i18n.t('scratch_title')} · ${list.items.length}`;
      return `<option value="${list.id}">${label}</option>`;
    }).join('');
    if (activeId) select.value = activeId;

    const active = lists.find(l => l.id === activeId) || lists[0];
    const titleEl = document.querySelector('#scratch-modal .modal-header h2');
    if (titleEl) titleEl.textContent = (active && active.name) || i18n.t('scratch_title');
  }

  /** Items that can actually be sent (a text line or a live prompt). */
  function scratchUsableItems() {
    return scratchItems
      .map(item => {
        if (typeof item.text === 'string') {
          const text = item.text.trim();
          return text ? { text } : null;
        }
        const prompt = scratchPrompts.find(p => p.id === item.promptId);
        return prompt ? { promptId: prompt.id } : null;
      })
      .filter(Boolean);
  }

  function scratchRowActions(index) {
    return `<span class="scratch-row-actions">
      <button type="button" class="scratch-mini" data-dup-index="${index}"
              title="${escapeAttr(i18n.t('scratch_duplicate'))}">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="1.9" stroke-linecap="round" aria-hidden="true">
          <line x1="12" y1="7.5" x2="12" y2="16.5"></line>
          <line x1="7.5" y1="12" x2="16.5" y2="12"></line>
        </svg>
      </button>
      <button type="button" class="scratch-mini" data-move-index="${index}" data-dir="-1"
              title="${escapeAttr(i18n.t('scratch_move_up'))}">↑</button>
      <button type="button" class="scratch-mini" data-move-index="${index}" data-dir="1"
              title="${escapeAttr(i18n.t('scratch_move_down'))}">↓</button>
      <button type="button" class="scratch-item-remove" data-remove-index="${index}">&times;</button>
    </span>`;
  }

  function autoGrowScratchTextarea(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(160, Math.max(38, el.scrollHeight)) + 'px';
  }

  function renderScratch() {
    const list = document.getElementById('scratch-list');
    if (!list) return;

    list.innerHTML = scratchItems.length
      ? scratchItems.map((item, index) => {
          if (typeof item.text === 'string') {
            return `<div class="scratch-row">
              <span class="scratch-row-index">${index + 1}</span>
              <textarea class="scratch-row-input" rows="2" data-text-index="${index}"
                        placeholder="${escapeAttr(i18n.t('scratch_row_placeholder'))}">${escapeHtml(item.text)}</textarea>
              ${scratchRowActions(index)}
            </div>`;
          }
          const prompt = scratchPrompts.find(p => p.id === item.promptId);
          return `<div class="scratch-row is-lib">
            <span class="scratch-row-index">${index + 1}</span>
            <span class="scratch-row-lib">
              <span class="scratch-row-title">${escapeHtml(prompt ? prompt.title : i18n.t('scratch_missing_prompt'))}</span>
              <span class="scratch-item-tag">${escapeHtml(i18n.t('scratch_lib_tag'))}</span>
            </span>
            ${scratchRowActions(index)}
          </div>`;
        }).join('')
      : `<p class="series-edit-empty">${escapeHtml(i18n.t('scratch_empty_new'))}</p>`;

    list.querySelectorAll('.scratch-row-input').forEach(autoGrowScratchTextarea);

    const runBtn = document.getElementById('btn-scratch-run');
    if (runBtn) runBtn.disabled = !scratchUsableItems().length;

  }

  let scratchSaveTimer = null;
  function commitScratchSoon() {
    if (scratchSaveTimer) clearTimeout(scratchSaveTimer);
    scratchSaveTimer = setTimeout(() => {
      scratchSaveTimer = null;
      Storage.saveScratchRun(scratchItems);
    }, 350);
  }

  async function commitScratch() {
    if (scratchSaveTimer) {
      clearTimeout(scratchSaveTimer);
      scratchSaveTimer = null;
    }
    await Storage.saveScratchRun(scratchItems);
  }

  function addScratchLine(focus) {
    scratchItems.push({ text: '' });
    renderScratch();
    if (!focus) return;
    const inputs = document.querySelectorAll('#scratch-list .scratch-row-input');
    const last = inputs[inputs.length - 1];
    if (last) {
      last.focus();
      last.scrollIntoView({ block: 'nearest' });
    }
  }

  function moveScratchItem(index, dir) {
    const to = index + dir;
    if (index < 0 || to < 0 || to >= scratchItems.length) return;
    const moved = scratchItems[index];
    scratchItems[index] = scratchItems[to];
    scratchItems[to] = moved;
    renderScratch();
    commitScratchSoon();
  }

  // ---- picker dialog (library search lives here, not next to the editor) ----
  async function openScratchPicker() {
    scratchPickerPrompts = (await Storage.getPrompts()).filter(p => !p.hidden);
    const search = document.getElementById('scratch-picker-search');
    if (search) {
      search.value = '';
      search.placeholder = i18n.t('scratch_search_placeholder');
    }
    renderScratchPicker();
    openModal('scratch-picker-modal');
  }

  function renderScratchPicker() {
    const list = document.getElementById('scratch-picker-list');
    if (!list) return;

    const query = (document.getElementById('scratch-picker-search')?.value || '').trim();
    const filtered = query
      ? Storage.filterAndRankPrompts(scratchPickerPrompts, query, { folders: scratchFolders })
      : scratchPickerPrompts;
    const picked = new Set(scratchItems.filter(item => item.promptId).map(item => item.promptId));

    list.innerHTML = filtered.length
      ? filtered.map(prompt => `
          <button type="button" class="series-available-item${picked.has(prompt.id) ? ' is-picked' : ''}"
                  data-pick-id="${escapeAttr(prompt.id)}" ${picked.has(prompt.id) ? 'disabled' : ''}>
            <span class="series-available-title">${escapeHtml(prompt.title)}</span>
            <span class="series-available-action">${picked.has(prompt.id)
              ? escapeHtml(i18n.t('scratch_picked'))
              : '+ ' + escapeHtml(i18n.t('scratch_add_item'))}</span>
          </button>`).join('')
      : `<p class="series-edit-empty">${escapeHtml(i18n.t('series_no_match'))}</p>`;

  }

  /** Hand the list to the in-page panel, which runs it right away. */
  async function runScratchOnPage() {
    const items = scratchUsableItems();
    if (!items.length) {
      showToast(i18n.t('scratch_nothing'), 'error');
      return;
    }
    await Storage.saveScratchRun(items);

    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs && tabs[0];
    if (!tab || !tab.id) {
      showToast(i18n.t('scratch_unreachable'), 'error');
      return;
    }
    try {
      const result = await chrome.tabs.sendMessage(tab.id, { action: 'runScratch' });
      if (result && result.ok === false && result.reason === 'disabled') {
        showToast(i18n.t('scratch_panel_off'), 'error');
        return;
      }
      if (result && result.ok === false && result.reason === 'busy') {
        showToast(i18n.t('scratch_busy'), 'error');
        return;
      }
      showToast(i18n.t('scratch_started'), 'success');
      closeAllModals();
    } catch (err) {
      showToast(i18n.t('scratch_unreachable'), 'error');
    }
  }

  // ---- batch mode: drop the selected prompts into a series ----
  async function openBatchSeriesModal() {
    if (!selectedPromptIds.size) return;
    const seriesList = await Storage.getSeries();
    const list = document.getElementById('batch-series-list');
    if (!list) return;

    list.innerHTML = seriesList.length
      ? seriesList.map(series => `
          <button type="button" class="series-available-item" data-batch-series="${escapeAttr(series.id)}">
            <span class="series-available-title">${escapeHtml(series.name)}</span>
            <span class="series-available-action">${(series.steps || []).length} ${escapeHtml(i18n.t('series_steps_unit'))} +</span>
          </button>`).join('')
      : `<button type="button" class="series-available-item" data-batch-series-new="1">
           <span class="series-available-title">${escapeHtml(i18n.t('series_new'))}</span>
           <span class="series-available-action">+</span>
         </button>`;

    openModal('batch-series-modal');
  }

  async function addSelectionToSeries(seriesId) {
    const series = (await Storage.getSeries()).find(s => s.id === seriesId);
    if (!series) return;

    // Keep the list order the user is looking at, not the click order
    const visible = await getVisiblePrompts();
    const picked = visible.filter(p => selectedPromptIds.has(p.id)).map(p => p.id);
    const existing = series.promptIds || [];
    // Selected prompts land as their own steps, never as alternatives
    const steps = (series.steps || []).map(step => step.slice());
    picked.filter(id => !existing.includes(id)).forEach(id => steps.push([id]));

    await Storage.setSeriesSteps(seriesId, steps);
    closeAllModals();
    exitBatchMode();
    await renderAll();
    showToast(i18n.t('batch_series_added', picked.length), 'success');
  }

  // ---- drag steps around inside the editor (the list is vertical) ----
  // `from` says where the row came from: 'steps' (reorder / drag out to remove)
  // or 'available' (drag up to insert at the dropped position).
  function beginSeriesEditDrag(e, source, id) {
    // zone: 'before' | 'join' | 'after' — set by the pointer position on the row
    seriesEditDrag = { id, from: source, target: null, zone: 'join', after: false };
    const row = e.target.closest('.series-edit-step, .series-available-item');
    if (row) row.classList.add('is-dragging');
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', id);
    }
  }

  function onSeriesEditDragStart(e) {
    const step = e.target.closest('.series-edit-step');
    if (!step) return;
    beginSeriesEditDrag(e, 'steps', step.dataset.promptId);
  }

  function onSeriesAvailableDragStart(e) {
    const item = e.target.closest('.series-available-item');
    if (!item) return;
    beginSeriesEditDrag(e, 'available', item.dataset.addId);
  }

  function onSeriesEditDragOver(e) {
    if (!seriesEditDrag) return;
    const container = document.getElementById('series-steps');
    if (!container || !container.contains(e.target)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';

    container.querySelectorAll('.is-drop-before, .is-drop-join, .is-drop-after')
      .forEach(el => el.classList.remove('is-drop-before', 'is-drop-join', 'is-drop-after'));

    const step = e.target.closest('.series-edit-step');
    if (!step) {
      // below the last row -> append as its own step at the end
      seriesEditDrag.target = null;
      seriesEditDrag.zone = 'after';
      seriesEditDrag.after = true;
      return;
    }

    // Three zones on the row: top edge = its own step above, bottom edge = its
    // own step below, the middle = join that step as an alternative.
    const rect = step.getBoundingClientRect();
    const zone = dropZoneAt(step, e.clientY);

    step.classList.add(zone === 'join' ? 'is-drop-join'
      : (zone === 'before' ? 'is-drop-before' : 'is-drop-after'));
    seriesEditDrag.target = step.dataset.promptId;
    seriesEditDrag.zone = zone;
    seriesEditDrag.after = (e.clientY - rect.top) > rect.height / 2;
  }

  function endSeriesEditDrag() {
    seriesEditDrag = null;
    document.querySelectorAll('.series-edit-step.is-dragging, .series-available-item.is-dragging')
      .forEach(el => el.classList.remove('is-dragging'));
    document.querySelectorAll('.is-drop-before, .is-drop-join, .is-drop-after')
      .forEach(el => el.classList.remove('is-drop-before', 'is-drop-join', 'is-drop-after'));
    document.getElementById('series-available')?.classList.remove('is-drop-target');
  }

  function onSeriesEditDrop(e) {
    if (!seriesEditDrag) return;
    e.preventDefault();
    const { id, from, target, zone, after } = seriesEditDrag;
    endSeriesEditDrag();
    if (target === id) return;

    const flat = seriesDraftFlat();
    if (from === 'available' && flat.includes(id)) return;
    if (from === 'steps' && !flat.includes(id)) return;

    // Dropped below every row: its own step at the end
    if (!target) {
      if (from === 'steps') removeDraftPrompt(id);
      seriesDraftSteps.push([id]);
      renderSeriesEditor();
      return;
    }

    const fromStep = from === 'steps' ? findDraftStep(id) : -1;
    const targetStep = findDraftStep(target);
    if (targetStep === -1) return;

    // Same step + middle zone = reorder the alternatives (A/B)
    if (fromStep !== -1 && fromStep === targetStep && zone === 'join') {
      const step = seriesDraftSteps[targetStep];
      step.splice(step.indexOf(id), 1);
      const at = step.indexOf(target);
      step.splice(after ? at + 1 : at, 0, id);
      renderSeriesEditor();
      return;
    }

    if (fromStep !== -1) removeDraftPrompt(id);

    // The removal may have dropped an empty step, so look the target up again
    const targetStepNow = findDraftStep(target);
    if (targetStepNow === -1) return;

    if (zone === 'join') {
      // Middle zone: become another alternative of that step
      const step = seriesDraftSteps[targetStepNow];
      const at = step.indexOf(target);
      step.splice(after ? at + 1 : at, 0, id);
    } else {
      // Top / bottom edge: its own step, above or below that step
      const insertAt = zone === 'before' ? targetStepNow : targetStepNow + 1;
      seriesDraftSteps.splice(insertAt, 0, [id]);
    }
    renderSeriesEditor();
  }

  // ---- dragging a step back onto the list below removes it ----
  function onSeriesAvailableDragOver(e) {
    if (!seriesEditDrag || seriesEditDrag.from !== 'steps') return;
    const container = document.getElementById('series-available');
    if (!container || !container.contains(e.target)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    container.classList.add('is-drop-target');
  }

  function onSeriesAvailableDrop(e) {
    if (!seriesEditDrag || seriesEditDrag.from !== 'steps') return;
    e.preventDefault();
    const id = seriesEditDrag.id;
    endSeriesEditDrag();
    if (!seriesDraftFlat().includes(id)) return;
    removeDraftPrompt(id);
    renderSeriesEditor();
  }

  async function saveSeriesFromModal() {
    const name = document.getElementById('series-name').value.trim();
    if (!name) {
      showToast(i18n.t('toast_series_need_name'), 'error');
      return;
    }
    if (!seriesDraftFlat().length) {
      showToast(i18n.t('toast_series_empty'), 'error');
      return;
    }

    const saved = await Storage.saveSeries({
      id: editingSeriesId || undefined,
      name,
      steps: seriesDraftSteps,
    });
    if (!saved) {
      showToast(i18n.t('toast_series_need_name'), 'error');
      return;
    }

    closeAllModals();
    await renderSeries();
    showToast(i18n.t('toast_series_saved'), 'success');
  }

  // ---- drag a step to reorder it (vertical list, so use clientY) ----
  function startSeriesDrag(e) {
    const step = e.target.closest('.series-step');
    const card = e.target.closest('.series-card');
    if (!step || !card) return;
    seriesDrag = {
      seriesId: card.dataset.seriesId,
      promptId: step.dataset.promptId,
      target: null,
      after: true,
    };
    step.classList.add('is-dragging');
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', step.dataset.promptId);
    }
  }

  function overSeriesDrag(e) {
    if (!seriesDrag) return;
    const card = e.target.closest('.series-card');
    if (!card || card.dataset.seriesId !== seriesDrag.seriesId) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';

    card.querySelectorAll('.is-drop-before, .is-drop-after')
      .forEach(el => el.classList.remove('is-drop-before', 'is-drop-after'));

    const step = e.target.closest('.series-step');
    if (!step) {
      seriesDrag.target = null;
      seriesDrag.after = true;
      return;
    }
    const rect = step.getBoundingClientRect();
    const after = e.clientY > (rect.top + rect.height / 2);
    step.classList.add(after ? 'is-drop-after' : 'is-drop-before');
    seriesDrag.target = step.dataset.promptId;
    seriesDrag.after = after;
  }

  function endSeriesDrag() {
    seriesDrag = null;
    document.querySelectorAll('#series-list .is-dragging')
      .forEach(el => el.classList.remove('is-dragging'));
    document.querySelectorAll('#series-list .is-drop-before, #series-list .is-drop-after')
      .forEach(el => el.classList.remove('is-drop-before', 'is-drop-after'));
  }

  async function dropSeriesStep(e) {
    if (!seriesDrag) return;
    const card = e.target.closest('.series-card');
    if (!card || card.dataset.seriesId !== seriesDrag.seriesId) return;
    e.preventDefault();

    const { seriesId, promptId, target, after } = seriesDrag;
    endSeriesDrag();

    const series = (await Storage.getSeries()).find(s => s.id === seriesId);
    if (!series) return;

    const steps = (series.steps || []).map(step => step.slice());
    const before = steps.map(step => step.join(',')).join('|');
    const fromStep = steps.findIndex(step => step.includes(promptId));
    if (fromStep === -1) return;

    if (!target) {
      // dropped past the last row -> move that step to the end
      const [moved] = steps.splice(fromStep, 1);
      steps.push(moved);
    } else {
      const toStep = steps.findIndex(step => step.includes(target));
      if (toStep === -1) return;

      if (toStep === fromStep) {
        // same step: reorder the alternatives
        const step = steps[fromStep];
        step.splice(step.indexOf(promptId), 1);
        const at = step.indexOf(target);
        step.splice(after ? at + 1 : at, 0, promptId);
      } else {
        // different step: the whole step moves, keeping its alternatives
        const [moved] = steps.splice(fromStep, 1);
        const idx = fromStep < toStep ? toStep - 1 : toStep;
        steps.splice(after ? idx + 1 : idx, 0, moved);
      }
    }

    if (steps.map(step => step.join(',')).join('|') === before) return;

    await Storage.setSeriesSteps(seriesId, steps);
    await renderSeries();
  }

  // ---- playback: one step at a time, the user sends before moving on ----
  async function startSeries(seriesId) {
    const [seriesList, prompts] = await Promise.all([Storage.getSeries(), Storage.getPrompts()]);
    const series = seriesList.find(s => s.id === seriesId);
    if (!series) return;
    const byId = new Map(prompts.map(p => [p.id, p]));
    // Each playback step is the group of alternatives for that position
    const steps = (series.steps || [])
      .map(ids => ids.map(id => byId.get(id)).filter(Boolean))
      .filter(group => group.length);
    if (!steps.length) {
      showToast(i18n.t('toast_series_empty'), 'error');
      return;
    }

    seriesPlay = { id: series.id, name: series.name, steps, index: 0, choice: 0, inserted: false };
    renderSeriesPlay();
    openModal('series-play-modal');
  }

  /** The prompt currently selected in the playback step (honours the branch). */
  function currentSeriesStep() {
    if (!seriesPlay) return null;
    const group = seriesPlay.steps[seriesPlay.index] || [];
    if (!group.length) return null;
    const choice = Math.min(seriesPlay.choice || 0, group.length - 1);
    return group[choice];
  }

  function renderSeriesPlay() {
    if (!seriesPlay) return;
    const { steps, index } = seriesPlay;
    const total = steps.length;
    const group = steps[index] || [];
    const choice = Math.min(seriesPlay.choice || 0, Math.max(0, group.length - 1));
    const prompt = group[choice];
    const isLast = index >= total - 1;

    // Branch picker: only rendered when this step has more than one version
    const choicesEl = document.getElementById('series-play-choices');
    if (choicesEl) {
      const hasChoice = group.length > 1;
      choicesEl.classList.toggle('hidden', !hasChoice);
      choicesEl.innerHTML = hasChoice
        ? `<span class="series-play-choose-label">${escapeHtml(i18n.t('series_play_choose', String(group.length)))}</span>` +
          group.map((item, i) => `<button type="button"
              class="series-play-choice${i === choice ? ' is-active' : ''}" data-choice="${i}">
              ${String.fromCharCode(65 + i)} · ${escapeHtml(item.title)}</button>`).join('')
        : '';
    }

    document.getElementById('series-play-title').textContent = seriesPlay.name;
    document.getElementById('series-play-progress').textContent =
      i18n.t('series_play_progress', String(index + 1), String(total));
    document.getElementById('series-play-step-title').textContent = prompt ? prompt.title : '';
    document.getElementById('series-play-preview').textContent =
      prompt ? String(prompt.content || '').replace(/\s+/g, ' ').slice(0, 140) : '';
    document.getElementById('series-play-note').textContent =
      seriesPlay.inserted ? i18n.t('series_play_note_inserted') : '';

    document.getElementById('btn-series-prev').disabled = index === 0;

    // Navigation is its own button; the last step turns it into "完成"
    document.getElementById('btn-series-next').textContent =
      isLast ? i18n.t('series_play_done') : i18n.t('series_play_next');

    // 插入 never changes label — it is disabled once this step was inserted so
    // the same prompt cannot be sent twice by accident.
    const insertBtn = document.getElementById('btn-series-insert');
    insertBtn.disabled = seriesPlay.inserted;
  }

  function advanceSeriesPlay() {
    if (!seriesPlay) return;
    if (seriesPlay.index >= seriesPlay.steps.length - 1) {
      seriesPlay = null;
      closeAllModals();
      showToast(i18n.t('series_play_finished'), 'success');
      return;
    }
    seriesPlay.index += 1;
    seriesPlay.choice = 0;
    seriesPlay.inserted = false;
    renderSeriesPlay();
  }

  async function insertSeriesStep() {
    if (!seriesPlay) return;
    const prompt = currentSeriesStep();
    if (!prompt) return;

    const content = await resolvePromptContent(prompt, 'insert');

    // The variable dialog resolves through closeAllModals(), which also hides
    // this playback modal — bring it back before touching its DOM.
    if (!seriesPlay) return;
    openModal('series-play-modal');

    if (content === null) return;   // user cancelled the variable dialog
    if (!seriesPlay) return;

    const ok = await insertContentIntoPage(prompt, content);
    if (!seriesPlay) return;

    if (ok) {
      seriesPlay.inserted = true;
      showToast(i18n.t('toast_series_step_inserted', String(seriesPlay.index + 1)), 'success');
    }
    renderSeriesPlay();
  }

  async function confirmDelete(type, id) {
    const title = document.getElementById('confirm-title');
    const message = document.getElementById('confirm-message');
    const okBtn = document.getElementById('confirm-ok');

    // Async, but some call sites don't await it — guard against unhandled rejections
    let trashEnabled = false;
    try {
      trashEnabled = (await Storage.getSettings()).enableTrash === true;
    } catch (err) {
      console.warn('[PromptVault] Could not read trash setting:', err);
    }

    if (type === 'prompt') {
      title.textContent = i18n.t('confirm_delete_prompt');
      message.textContent = trashEnabled
        ? i18n.t('confirm_delete_prompt_msg_trash')
        : i18n.t('confirm_delete_prompt_msg');
    } else if (type === 'folder') {
      title.textContent = i18n.t('confirm_delete_folder');
      message.textContent = i18n.t('confirm_delete_folder_msg');
    } else if (type === 'clear_recent') {
      title.textContent = i18n.t('confirm_clear_recent');
      message.textContent = i18n.t('confirm_clear_recent_msg');
    } else if (type === 'tag') {
      title.textContent = i18n.t('confirm_delete_tag');
      message.textContent = i18n.t('confirm_delete_tag_msg', id);
    }

    openModal('confirm-dialog');

    okBtn.onclick = async () => {
      if (type === 'prompt') {
        // Snapshot before deleting so both the toast button and Ctrl+Z can
        // bring the prompt back.
        const snapshot = await Storage.getPrompt(id);
        const result = await Storage.deletePrompt(id);
        const trashed = Boolean(result?.trashed);

        const undo = snapshot
          ? async () => {
              if (trashed) await Storage.restoreFromTrash(id);
              else await Storage.restorePrompt(snapshot);
              await updateTrashUI();
            }
          : null;

        if (undo) pushUndo({ label: i18n.t('undo_op_delete'), undo });

        showToast(
          i18n.t(trashed ? 'toast_moved_to_trash' : 'toast_deleted'),
          'success',
          undo
            ? {
                label: i18n.t('toast_undo'),
                onClick: async () => {
                  await undo();
                  await renderAll();
                  showToast(i18n.t('toast_restored'), 'success');
                },
              }
            : null
        );
        await updateTrashUI();
      } else if (type === 'folder') {
        await Storage.deleteFolder(id);
        showToast(i18n.t('toast_deleted'), 'success');
      } else if (type === 'clear_recent') {
        await clearAllRecentUsage();
      } else if (type === 'tag') {
        await Storage.deleteTag(id);
        showToast(i18n.t('toast_tag_deleted'), 'success');
      }
      closeAllModals();
      renderAll();
    };
  }

  // ========== Trash (opt-in) ==========

  function escapeAttr(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  /**
   * Show the trash list only when the feature is enabled, and keep the
   * item count badge in sync.
   */
  async function updateTrashUI() {
    const settings = await Storage.getSettings();
    const enabled = settings.enableTrash === true;
    const group = document.getElementById('trash-entry-group');
    if (group) group.hidden = !enabled;

    const trash = await Storage.getTrash();
    const badge = document.getElementById('trash-count-badge');
    if (badge) badge.textContent = String(trash.length);

    const emptyBtn = document.getElementById('btn-empty-trash');
    if (emptyBtn) emptyBtn.disabled = trash.length === 0;
  }

  /**
   * Promise-based confirm dialog used when turning the trash off with items
   * still inside. Returns true when the user accepts.
   */
  function confirmTrashDisable(count) {
    return new Promise((resolve) => {
      const title = document.getElementById('confirm-title');
      const message = document.getElementById('confirm-message');
      const okBtn = document.getElementById('confirm-ok');
      const cancelBtn = document.querySelector('#confirm-dialog .modal-cancel');

      title.textContent = i18n.t('confirm_disable_trash_title');
      message.textContent = i18n.t('confirm_disable_trash_msg', count);

      // openModal() closes other modals, so show the dialog directly to keep
      // the settings modal open underneath.
      pendingTrashConfirm = true;
      document.getElementById('confirm-dialog').classList.remove('hidden');

      const cleanup = () => {
        pendingTrashConfirm = false;
        okBtn.onclick = null;
        cancelBtn?.removeEventListener('click', onCancel, true);
      };

      const onCancel = (e) => {
        if (!pendingTrashConfirm) return;
        e.stopImmediatePropagation();
        e.preventDefault();
        cleanup();
        document.getElementById('confirm-dialog').classList.add('hidden');
        resolve(false);
      };

      cancelBtn?.addEventListener('click', onCancel, true);

      okBtn.onclick = () => {
        cleanup();
        document.getElementById('confirm-dialog').classList.add('hidden');
        resolve(true);
      };
    });
  }

  async function openTrashModal() {
    await renderTrashList();
    openModal('trash-modal');
  }

  async function renderTrashList() {
    const container = document.getElementById('trash-list');
    if (!container) return;

    const trash = await Storage.getTrash();
    const emptyBtn = document.getElementById('btn-empty-trash');
    if (emptyBtn) emptyBtn.disabled = trash.length === 0;

    if (trash.length === 0) {
      container.innerHTML = `
        <div class="trash-empty">
          <p data-i18n="trash_empty">回收站是空的</p>
          <p class="trash-empty-hint" data-i18n="trash_empty_hint">删除的提示词会出现在这里，可随时还原</p>
        </div>`;
      return;
    }

    container.innerHTML = trash.map(item => {
      const deleted = item.deletedAt
        ? new Date(item.deletedAt).toLocaleString()
        : '';
      const preview = (item.content || '').slice(0, 120);
      return `
        <div class="trash-item" data-id="${escapeAttr(item.id)}">
          <div class="trash-item-main">
            <div class="trash-item-title">${escapeHtml(item.title || i18n.t('untitled'))}</div>
            <div class="trash-item-preview">${escapeHtml(preview)}</div>
            <div class="trash-item-meta">${escapeHtml(deleted)}</div>
          </div>
          <div class="trash-item-actions">
            <button class="secondary-btn trash-restore-btn" data-id="${escapeAttr(item.id)}">${escapeHtml(i18n.t('btn_restore'))}</button>
            <button class="danger-btn trash-delete-btn" data-id="${escapeAttr(item.id)}">${escapeHtml(i18n.t('btn_delete_forever'))}</button>
          </div>
        </div>`;
    }).join('');

    container.querySelectorAll('.trash-restore-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await Storage.restoreFromTrash(btn.dataset.id);
        await renderAll();
        await updateTrashUI();
        await renderTrashList();
        showToast(i18n.t('toast_restored'), 'success');
      });
    });

    container.querySelectorAll('.trash-delete-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await Storage.deleteFromTrash(btn.dataset.id);
        await updateTrashUI();
        await renderTrashList();
        showToast(i18n.t('toast_deleted_forever'), 'success');
      });
    });
  }

  async function emptyTrash() {
    const trash = await Storage.getTrash();
    if (trash.length === 0) return;

    const title = document.getElementById('confirm-title');
    const message = document.getElementById('confirm-message');
    const okBtn = document.getElementById('confirm-ok');

    title.textContent = i18n.t('confirm_empty_trash_title');
    message.textContent = i18n.t('confirm_empty_trash_msg', trash.length);

    pendingTrashConfirm = true;
    document.getElementById('confirm-dialog').classList.remove('hidden');

    okBtn.onclick = async () => {
      pendingTrashConfirm = false;
      await Storage.emptyTrash();
      document.getElementById('confirm-dialog').classList.add('hidden');
      await updateTrashUI();
      await renderTrashList();
      showToast(i18n.t('toast_trash_emptied'), 'success');
    };
  }

  function initTrashControls() {
    document.getElementById('btn-open-trash')?.addEventListener('click', () => openTrashModal());
    document.getElementById('btn-empty-trash')?.addEventListener('click', () => emptyTrash());

    // Esc closes the trash modal
    document.getElementById('trash-modal')?.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeAllModals();
      }
    });

    // Reflect enable/disable immediately so the entry appears without a reload
    document.getElementById('setting-enable-trash')?.addEventListener('change', async (e) => {
      const group = document.getElementById('trash-entry-group');
      if (group) group.hidden = !e.target.checked;
      await updateTrashUI();
    });

    // The generic confirm-cancel handler would close every modal; while a trash
    // confirmation is pending we only want to dismiss the confirm dialog.
    const confirmCancel = document.querySelector('#confirm-dialog .modal-cancel');
    confirmCancel?.addEventListener('click', (e) => {
      if (!pendingTrashConfirm) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      pendingTrashConfirm = false;
      document.getElementById('confirm-dialog').classList.add('hidden');
    }, true);
  }

  // Currently selected export format (persisted in memory for the session)
  let currentExportFormat = 'json';

  const EXPORT_FORMATS = {
    json: { ext: 'json', mime: 'application/json;charset=utf-8' },
    md: { ext: 'md', mime: 'text/markdown;charset=utf-8' },
    csv: { ext: 'csv', mime: 'text/csv;charset=utf-8' },
    txt: { ext: 'txt', mime: 'text/plain;charset=utf-8' }
  };

  /** Escape a CSV field (wrap in quotes and double any inner quotes). */
  function csvCell(value) {
    const str = String(value ?? '');
    return `"${str.replace(/"/g, '""')}"`;
  }

  /** Build a Markdown document for all prompts. */
  function buildMarkdown(data) {
    const folderName = (id) => {
      if (!id || id === 'default') return i18n.t('folder_uncategorized');
      return data.folders?.find(f => f.id === id)?.name || i18n.t('folder_uncategorized');
    };
    const lines = [`# ${i18n.t('app_title')}`, '', `> ${i18n.t('export_generated_at')}: ${new Date().toLocaleString()}`, ''];
    (data.prompts || []).forEach((p, i) => {
      lines.push(`## ${i + 1}. ${p.title || i18n.t('untitled')}`);
      if (p.tags?.length) lines.push(`${i18n.t('label_tags')}: ${p.tags.join(', ')}`);
      lines.push(`${i18n.t('label_folder')}: ${folderName(p.folder)}`);
      lines.push('', '```', p.content || '', '```', '');
    });
    return lines.join('\n');
  }

  /** Build a CSV document for all prompts. */
  function buildCsv(data) {
    const folderName = (id) => {
      if (!id || id === 'default') return i18n.t('folder_uncategorized');
      return data.folders?.find(f => f.id === id)?.name || i18n.t('folder_uncategorized');
    };
    const header = ['Title', 'Content', 'Folder', 'Tags', 'UsageCount', 'UpdatedAt'];
    const rows = (data.prompts || []).map(p => [
      p.title || '',
      p.content || '',
      folderName(p.folder),
      (p.tags || []).join('; '),
      p.usageCount || 0,
      p.updatedAt ? new Date(p.updatedAt).toISOString() : ''
    ]);
    // BOM so Excel opens UTF-8 correctly
    return '\uFEFF' + [header, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n');
  }

  /** Build a plain-text document for all prompts. */
  function buildPlainText(data) {
    const folderName = (id) => {
      if (!id || id === 'default') return i18n.t('folder_uncategorized');
      return data.folders?.find(f => f.id === id)?.name || i18n.t('folder_uncategorized');
    };
    const out = (data.prompts || []).map((p, i) => {
      const tags = p.tags?.length ? `\n${i18n.t('label_tags')}: ${p.tags.join(', ')}` : '';
      return `# ${i + 1}. ${p.title || i18n.t('untitled')}\n${i18n.t('label_folder')}: ${folderName(p.folder)}${tags}\n\n${p.content || ''}`;
    });
    return out.join('\n\n---\n\n');
  }

  async function exportData(format = currentExportFormat) {
    const data = await Storage.exportData();
    const meta = EXPORT_FORMATS[format] || EXPORT_FORMATS.json;

    let content;
    if (format === 'json') {
      content = JSON.stringify(data, null, 2);
    } else if (format === 'md') {
      content = buildMarkdown(data);
    } else if (format === 'csv') {
      content = buildCsv(data);
    } else {
      content = buildPlainText(data);
    }

    const blob = new Blob([content], { type: meta.mime });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `promptvault_export_${new Date().toISOString().slice(0, 10)}.${meta.ext}`;
    a.click();

    URL.revokeObjectURL(url);
    showToast(i18n.t('toast_exported'), 'success');
  }

  /**
   * Export format dropdown: opens/closes the menu and applies the selection.
   */
  function initExportFormatMenu() {
    const toggle = document.getElementById('btn-export-format');
    const menu = document.getElementById('export-format-menu');
    if (!toggle || !menu) return;

    const closeMenu = () => {
      menu.classList.add('hidden');
      toggle.setAttribute('aria-expanded', 'false');
    };

    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = menu.classList.contains('hidden');
      menu.classList.toggle('hidden', !willOpen);
      toggle.setAttribute('aria-expanded', String(willOpen));
    });

    menu.querySelectorAll('.export-format-item').forEach(item => {
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        currentExportFormat = item.dataset.format;
        const label = item.querySelector('span[data-i18n]')?.textContent?.trim() || item.dataset.format.toUpperCase();
        document.getElementById('btn-export').title = label;
        closeMenu();
        exportData(currentExportFormat);
      });
    });

    document.addEventListener('click', (e) => {
      if (!menu.classList.contains('hidden') && !menu.contains(e.target) && e.target !== toggle) {
        closeMenu();
      }
    });
  }

  async function importData() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';

    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          const data = JSON.parse(event.target.result);
          await Storage.importData(data);
          renderAll();
          showToast(i18n.t('toast_imported'), 'success');
        } catch (error) {
          showToast(i18n.t('toast_error_invalid_json'), 'error');
        }
      };
      reader.readAsText(file);
    };

    input.click();
  }

  function isPaypalDonationConfigured() {
    return /^https:\/\/.+/i.test(PAYPAL_DONATION_URL) &&
      !PAYPAL_DONATION_URL.includes('PLACEHOLDER');
  }

  function openExternalUrl(url) {
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
      chrome.tabs.create({ url });
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function openPaypalSupport() {
    if (!isPaypalDonationConfigured()) {
      showToast(i18n.t('toast_paypal_coming_soon'), 'info');
      return;
    }
    openExternalUrl(PAYPAL_DONATION_URL);
  }

  function openWechatSupport() {
    openModal('support-modal');
  }

  function updateThemeTooltip(btn = document.getElementById('btn-theme')) {
    if (!btn) return;
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    // In light mode the next click will switch to dark mode, so label accordingly
    setTooltip(btn, i18n.t(isLight ? 'toggle_theme_dark' : 'toggle_theme_light'), 'bottom');
  }

  async function toggleDarkMode() {
    const settings = await Storage.getSettings();
    settings.darkMode = !settings.darkMode;
    await Storage.saveSettings(settings);
    applyTheme(settings.darkMode);
    updateThemeTooltip();
  }

  function applyTheme(darkMode) {
    if (darkMode) {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', 'light');
    }
  }

  async function loadSettings() {
    const settings = await Storage.getSettings();
    applyTheme(settings.darkMode);
    updateThemeTooltip();

    const langSelect = document.getElementById('setting-language');
    if (langSelect) langSelect.value = i18n.getLocale();

    const badgeCheckbox = document.getElementById('setting-show-badge');
    if (badgeCheckbox) badgeCheckbox.checked = settings.showBadge !== false;

    // The standalone "custom" sort mode was merged into "smart": migrate the
    // stored value so the dropdown can still show the active option.
    currentSortMode = settings.sortMode || currentSortMode;
    if (currentSortMode === 'custom') currentSortMode = 'smart';
    currentGroupSortMode = settings.groupSortMode || currentGroupSortMode;
    if (currentGroupSortMode === 'custom') currentGroupSortMode = 'folderName';

    // Load display mode
    displayMode = settings.displayMode || 'list';
    const displayModeSelect = document.getElementById('setting-display-mode');
    if (displayModeSelect) displayModeSelect.value = displayMode;
    updateSortSelectOptions();

    // Load show recent
    const recentCheckbox = document.getElementById('setting-show-recent');
    if (recentCheckbox) recentCheckbox.checked = settings.showRecent !== false;

    // Load auto top after use
    const autoTopCheckbox = document.getElementById('setting-auto-top');
    if (autoTopCheckbox) autoTopCheckbox.checked = settings.autoTopAfterUse !== false;
    const insertTopCheckbox = document.getElementById('setting-insert-top');
    if (insertTopCheckbox) insertTopCheckbox.checked = settings.insertTopAfterUse !== false;

    // Load auto send after insert (opt-in, defaults to false)
    const autoSendCheckbox = document.getElementById('setting-auto-send');
    if (autoSendCheckbox) autoSendCheckbox.checked = settings.autoSendAfterInsert === true;

    // Automation group: in-page panel, its behaviour, and step timeout
    const automation = settings.automation || {};
    const autoPanel = document.getElementById('setting-auto-panel');
    if (autoPanel) autoPanel.checked = automation.panel !== false;
    const autoPanelSend = document.getElementById('setting-auto-send-panel');
    if (autoPanelSend) autoPanelSend.checked = automation.autoSend !== false;
    const autoPanelWait = document.getElementById('setting-auto-wait');
    if (autoPanelWait) autoPanelWait.checked = automation.waitForReply !== false;
    const autoClear = document.getElementById('setting-auto-clear');
    if (autoClear) autoClear.checked = automation.clearScratchAfterRun !== false;
    const removeAfterInsert = document.getElementById('setting-remove-after-insert');
    if (removeAfterInsert) removeAfterInsert.checked = automation.removeAfterInsert !== false;
    const autoSaveBox = document.getElementById('setting-scratch-autosave');
    if (autoSaveBox) autoSaveBox.checked = automation.scratchAutoSave !== false;
    const countBox = document.getElementById('setting-scratch-count');
    if (countBox) countBox.checked = automation.showScratchCount !== false;
    const autoInc = document.getElementById('setting-auto-increment');
    if (autoInc) autoInc.checked = automation.autoIncrementCopy !== false;
    const stepTimeout = document.getElementById('setting-step-timeout');
    if (stepTimeout) stepTimeout.value = String(automation.stepTimeoutMin || 3);
    const injectMode = document.getElementById('setting-inject-mode');
    if (injectMode) {
      const savedMode = automation.injectMode;
      const knownModes = ['all', 'chatgpt', 'gemini', 'supported'];
      injectMode.value = knownModes.includes(savedMode) ? savedMode : 'all';
    }

    // Load drag-to-reorder (defaults to on)
    enableDragSort = settings.enableDragSort !== false;
    const dragSortCheckbox = document.getElementById('setting-drag-sort');
    if (dragSortCheckbox) dragSortCheckbox.checked = enableDragSort;

    // Load trash setting (opt-in, defaults to false)
    const enableTrashCheckbox = document.getElementById('setting-enable-trash');
    if (enableTrashCheckbox) enableTrashCheckbox.checked = settings.enableTrash === true;
    await updateTrashUI();

    // Also populate and select default folder
    await updateFolderSelects(await Storage.getFolders());
    const defaultFolderSelect = document.getElementById('setting-default-folder');
    if (defaultFolderSelect) defaultFolderSelect.value = settings.defaultFolder || 'default';
  }

  /**
   * Apply settings from form (called by Apply button)
   */
  async function applySettings() {
    const settings = await Storage.getSettings();

    const newLang = document.getElementById('setting-language').value;
    const newShowBadge = document.getElementById('setting-show-badge').checked;
    const newShowRecent = document.getElementById('setting-show-recent').checked;
    const newAutoTop = document.getElementById('setting-auto-top')?.checked;
    const newInsertTop = document.getElementById('setting-insert-top')?.checked;
    const newAutoSend = document.getElementById('setting-auto-send')?.checked ?? false;
    const newDragSort = document.getElementById('setting-drag-sort')?.checked ?? false;
    const newDefaultFolder = document.getElementById('setting-default-folder').value;
    const newDisplayMode = document.getElementById('setting-display-mode').value;
    const newEnableTrash = document.getElementById('setting-enable-trash')?.checked ?? false;

    // Automation group (one object, so the whole block is replaced atomically)
    const newAutomation = {
      panel: document.getElementById('setting-auto-panel')?.checked ?? true,
      autoSend: document.getElementById('setting-auto-send-panel')?.checked ?? true,
      waitForReply: document.getElementById('setting-auto-wait')?.checked ?? true,
      clearScratchAfterRun: document.getElementById('setting-auto-clear')?.checked ?? true,
      autoIncrementCopy: document.getElementById('setting-auto-increment')?.checked ?? true,
      showScratchCount: document.getElementById('setting-scratch-count')?.checked ?? true,
      scratchAutoSave: document.getElementById('setting-scratch-autosave')?.checked ?? true,
      removeAfterInsert: document.getElementById('setting-remove-after-insert')?.checked ?? true,
      stepTimeoutMin: Number(document.getElementById('setting-step-timeout')?.value) || 3,
      injectMode: (() => {
        const mode = document.getElementById('setting-inject-mode')?.value;
        return ['all', 'chatgpt', 'gemini', 'supported'].includes(mode) ? mode : 'all';
      })(),
    };

    // Detect what changed
    const langChanged = newLang !== settings.locale;
    const badgeChanged = newShowBadge !== (settings.showBadge !== false);
    const recentChanged = newShowRecent !== (settings.showRecent !== false);
    const displayModeChanged = newDisplayMode !== (settings.displayMode || 'list');
    const trashChanged = newEnableTrash !== (settings.enableTrash === true);
    const dragSortChanged = newDragSort !== (settings.enableDragSort !== false);

    // Turning the trash OFF permanently deletes everything currently in it.
    // Confirm first so we never silently destroy recoverable data.
    if (trashChanged && !newEnableTrash) {
      const trashItems = await Storage.getTrash();
      if (trashItems.length > 0) {
        const confirmed = await confirmTrashDisable(trashItems.length);
        if (!confirmed) {
          // Revert the checkbox and abort applying settings
          const cb = document.getElementById('setting-enable-trash');
          if (cb) cb.checked = true;
          return;
        }
      }
    }

    // Update settings object
    settings.locale = newLang;
    settings.showBadge = newShowBadge;
    settings.showRecent = newShowRecent;
    settings.autoTopAfterUse = newAutoTop;
    settings.insertTopAfterUse = newInsertTop;
    settings.autoSendAfterInsert = newAutoSend;
    settings.enableDragSort = newDragSort;
    settings.defaultFolder = newDefaultFolder;
    settings.displayMode = newDisplayMode;
    settings.enableTrash = newEnableTrash;
    settings.automation = newAutomation;

    await Storage.saveSettings(settings);

    // Apply trash setting change
    if (trashChanged) {
      if (!newEnableTrash) await Storage.emptyTrash();
      await updateTrashUI();
    }

    // Apply language change immediately
    if (langChanged) {
      await i18n.setLocale(newLang);
      applyTranslations();
      await renderAll();
    }

    // Apply display mode change
    if (displayModeChanged) {
      displayMode = newDisplayMode;
      updateSortSelectOptions();
      await renderPrompts();
    }

    // Apply drag-to-reorder change
    if (dragSortChanged) {
      enableDragSort = newDragSort;
      await renderPrompts();
    }

    // Apply show recent change
    if (recentChanged) {
      await renderRecentUsage();
    }

    // Update badge (explicitly wait for background to process)
    if (badgeChanged) {
      chrome.runtime.sendMessage({ action: 'updateBadge' });
    }

    // Update snapshot
    settingsSnapshot = snapshotSettings();

    closeAllModals();
    showToast(i18n.t('toast_settings_applied'), 'success');
  }

  function clearAllData() {
    const title = document.getElementById('confirm-title');
    const message = document.getElementById('confirm-message');
    const okBtn = document.getElementById('confirm-ok');

    title.textContent = i18n.t('confirm_clear_data');
    message.textContent = i18n.t('confirm_clear_data_msg');

    openModal('confirm-dialog');

    okBtn.onclick = async () => {
      await chrome.storage.local.clear();
      await Storage.init();
      closeAllModals();
      renderAll();
      showToast(i18n.t('toast_cleared'), 'success');
    };
  }

  async function updateFolderSelects(folders) {
    const selects = [
      document.getElementById('prompt-folder'),
      document.getElementById('setting-default-folder')
    ];

    selects.forEach(select => {
      if (!select) return;
      const currentValue = select.value;
      select.innerHTML = folders.map(folder => {
        const displayName = folder.id === 'default' ? i18n.t('folder_uncategorized') : escapeHtml(folder.name);
        return `<option value="${folder.id}">${displayName}</option>`;
      }).join('');
      if ([...select.options].some(o => o.value === currentValue)) {
        select.value = currentValue;
      }
    });
  }

  function openModal(modalId) {
    closeAllModals();
    document.getElementById(modalId).classList.remove('hidden');
  }

  function closeAllModals() {
    document.querySelectorAll('.modal').forEach(modal => {
      modal.classList.add('hidden');
    });
    // Reset tags state to prevent tag pollution
    currentTags = [];
    const tagsInput = document.getElementById('prompt-tags');
    if (tagsInput) tagsInput.value = '';
    const suggestions = document.getElementById('tags-suggestions');
    if (suggestions) suggestions.innerHTML = '';
    const tagNameInput = document.getElementById('tag-name-input');
    if (tagNameInput) tagNameInput.value = '';
    tagModalMode = 'create';
    tagModalOriginalName = '';
  }

  /* ------------------------------------------------------------------
   * Undo stack (Ctrl/Cmd+Z)
   * ------------------------------------------------------------------
   * Only destructive edits push entries here: delete and edit. Each entry is
   * { label, undo } where undo() is async and restores the previous state.
   */
  const undoStack = [];
  const UNDO_LIMIT = 20;

  function pushUndo(entry) {
    if (!entry || typeof entry.undo !== 'function') return;
    undoStack.push(entry);
    if (undoStack.length > UNDO_LIMIT) undoStack.shift();
  }

  async function performUndo() {
    const entry = undoStack.pop();
    if (!entry) {
      showToast(i18n.t('toast_nothing_to_undo'), 'info');
      return;
    }

    try {
      await entry.undo();
      await updateTrashUI();
      await renderAll();
      showToast(`${i18n.t('toast_undone')} · ${entry.label}`, 'success');
    } catch (error) {
      console.error('[PromptVault] Undo failed:', error);
      showToast(i18n.t('toast_undo_failed'), 'error');
    }
  }

  let toastTimer = null;

  /**
   * Show a transient toast. Pass `action` ({ label, onClick }) to add an
   * inline button — used for "Undo" right after deleting a prompt.
   */
  function showToast(message, type = 'info', action = null) {
    const toast = document.getElementById('toast');
    clearTimeout(toastTimer);

    toast.textContent = message;
    toast.className = `toast ${type}`;
    toast.classList.remove('hidden');

    if (action && action.label && typeof action.onClick === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-action';
      btn.textContent = action.label;
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        hideToast();
        action.onClick();
      });
      toast.appendChild(btn);
      toast.classList.add('has-action');
    }

    toastTimer = setTimeout(hideToast, action ? 6000 : 3000);
  }

  function hideToast() {
    clearTimeout(toastTimer);
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.classList.add('hidden');
    toast.textContent = '';
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  /**
   * Format timestamp to relative time string
   * @param {number} timestamp - Unix timestamp (ms)
   * @returns {string} relative time string
   */
  function formatRelativeTime(timestamp) {
    if (!timestamp) return '';
    const now = Date.now();
    const diff = now - timestamp;
    const seconds = Math.floor(diff / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (seconds < 60) return i18n.t('time_just_now');
    if (minutes < 60) return i18n.t('time_minutes_ago', minutes);
    if (hours < 24) return i18n.t('time_hours_ago', hours);
    if (days < 7) return i18n.t('time_days_ago', days);
    if (days < 30) return i18n.t('time_weeks_ago', Math.floor(days / 7));
    if (days < 365) return i18n.t('time_months_ago', Math.floor(days / 30));
    return i18n.t('time_years_ago', Math.floor(days / 365));
  }

  /* ------------------------------------------------------------------
   * Custom select
   * ------------------------------------------------------------------
   * Every native <select> stays in the DOM, so existing `.value` reads,
   * `.value` writes and `change` listeners keep working untouched. We only
   * hide it and paint a proxy trigger plus a portal menu on top of it.
   */
  const PV_SELECT_MENU_ID = 'pv-select-menu';
  let pvSelectState = null; // { select, trigger, index }

  function pvSelectContext(select) {
    if (select.id === 'sort-select') return 'compact';
    if (select.closest('.batch-move-group')) return 'batch';
    if (select.closest('#settings-modal')) return 'settings';
    return 'form';
  }

  function enhanceAllSelects(root) {
    const scope = root || document;
    scope.querySelectorAll('select:not([data-pv-select])').forEach(enhanceSelect);
  }

  function enhanceSelect(select) {
    if (!select || select.dataset.pvSelect === 'on') return;
    select.dataset.pvSelect = 'on';

    const wrapper = document.createElement('div');
    wrapper.className = 'pv-select pv-select--' + pvSelectContext(select);

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'pv-select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');

    const label = document.createElement('span');
    label.className = 'pv-select-label';

    const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    arrow.setAttribute('class', 'pv-select-arrow');
    arrow.setAttribute('viewBox', '0 0 12 12');
    arrow.setAttribute('aria-hidden', 'true');
    const arrowLine = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    arrowLine.setAttribute('points', '2.5 4.5 6 8 9.5 4.5');
    arrowLine.setAttribute('fill', 'none');
    arrowLine.setAttribute('stroke', 'currentColor');
    arrowLine.setAttribute('stroke-width', '1.6');
    arrowLine.setAttribute('stroke-linecap', 'round');
    arrowLine.setAttribute('stroke-linejoin', 'round');
    arrow.appendChild(arrowLine);

    trigger.appendChild(label);
    trigger.appendChild(arrow);
    wrapper.appendChild(trigger);

    select.parentNode.insertBefore(wrapper, select);
    select.classList.add('pv-select-native');

    function syncTrigger() {
      const opt = select.options[select.selectedIndex] || null;
      label.textContent = opt ? opt.textContent : '';
      trigger.disabled = select.disabled === true;
      trigger.setAttribute('aria-disabled', select.disabled ? 'true' : 'false');

      // Carry over the custom tooltip the original select carried (if any).
      const tip = select.dataset.tooltip;
      if (tip) {
        trigger.dataset.tooltip = tip;
        trigger.dataset.tooltipPlacement = select.dataset.tooltipPlacement || 'top';
        trigger.removeAttribute('title');
      }
    }

    // Programmatic `select.value = x` emits no `change`, so mirror it here.
    const valueDescriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    if (valueDescriptor && valueDescriptor.get && valueDescriptor.set) {
      Object.defineProperty(select, 'value', {
        configurable: true,
        get() { return valueDescriptor.get.call(this); },
        set(next) {
          valueDescriptor.set.call(this, next);
          syncTrigger();
        },
      });
    }

    // Options get rebuilt (folders, sort modes) and re-translated at runtime.
    const observer = new MutationObserver(() => {
      syncTrigger();
      if (pvSelectState && pvSelectState.select === select) renderSelectMenu();
    });
    observer.observe(select, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['disabled', 'data-tooltip', 'data-tooltip-placement'],
    });

    select.addEventListener('change', syncTrigger);

    trigger.addEventListener('click', (event) => {
      event.stopPropagation();
      if (pvSelectState && pvSelectState.select === select) closeSelectMenu();
      else openSelectMenu(select, trigger);
    });

    trigger.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp' ||
          event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openSelectMenu(select, trigger);
      }
    });

    syncTrigger();
  }

  function ensureSelectMenu() {
    let menu = document.getElementById(PV_SELECT_MENU_ID);
    if (menu) return menu;

    menu = document.createElement('div');
    menu.id = PV_SELECT_MENU_ID;
    menu.className = 'pv-select-menu hidden';
    menu.setAttribute('role', 'listbox');
    menu.tabIndex = -1;

    // Keep focus on the menu so arrow keys work, but never steal the click.
    menu.addEventListener('mousedown', (event) => event.preventDefault());
    menu.addEventListener('click', (event) => {
      const item = event.target.closest('.pv-select-option');
      if (!item || !pvSelectState) return;
      chooseSelectOption(Number(item.dataset.index));
    });
    menu.addEventListener('keydown', onSelectMenuKeydown);

    document.body.appendChild(menu);
    return menu;
  }

  function renderSelectMenu() {
    if (!pvSelectState) return;
    const menu = ensureSelectMenu();
    const { select, index } = pvSelectState;

    menu.textContent = '';
    Array.from(select.options).forEach((opt, i) => {
      const item = document.createElement('div');
      item.className = 'pv-select-option';
      item.dataset.index = String(i);
      item.setAttribute('role', 'option');
      if (i === index) item.classList.add('active');
      if (i === select.selectedIndex) {
        item.classList.add('selected');
        item.setAttribute('aria-selected', 'true');
      }

      const text = document.createElement('span');
      text.className = 'pv-select-option-label';
      text.textContent = opt.textContent;

      const check = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      check.setAttribute('class', 'pv-select-check');
      check.setAttribute('viewBox', '0 0 12 12');
      check.setAttribute('aria-hidden', 'true');
      const mark = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      mark.setAttribute('points', '2 6.5 4.8 9.2 10 3.5');
      mark.setAttribute('fill', 'none');
      mark.setAttribute('stroke', 'currentColor');
      mark.setAttribute('stroke-width', '1.8');
      mark.setAttribute('stroke-linecap', 'round');
      mark.setAttribute('stroke-linejoin', 'round');
      check.appendChild(mark);

      item.appendChild(text);
      item.appendChild(check);
      menu.appendChild(item);
    });
  }

  function positionSelectMenu() {
    if (!pvSelectState) return;
    const menu = document.getElementById(PV_SELECT_MENU_ID);
    if (!menu) return;

    const rect = pvSelectState.trigger.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const gap = 4;
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;

    let top = rect.bottom + gap;
    const roomBelow = viewportH - rect.bottom - gap;
    if (menuRect.height > roomBelow && rect.top - gap - menuRect.height >= 8) {
      top = rect.top - gap - menuRect.height;
    }
    top = Math.max(8, Math.min(top, viewportH - menuRect.height - 8));

    let left = rect.left;
    left = Math.max(8, Math.min(left, viewportW - menuRect.width - 8));

    menu.style.top = Math.round(top) + 'px';
    menu.style.left = Math.round(left) + 'px';
  }

  function scrollSelectOptionIntoView() {
    const menu = document.getElementById(PV_SELECT_MENU_ID);
    if (!menu || !pvSelectState) return;

    const active = menu.querySelector('.pv-select-option.active');
    if (!active) return;

    // Scroll the menu itself only — scrollIntoView would also scroll the
    // popup body behind it.
    const top = active.offsetTop;
    const bottom = top + active.offsetHeight;
    if (top < menu.scrollTop) {
      menu.scrollTop = top;
    } else if (bottom > menu.scrollTop + menu.clientHeight) {
      menu.scrollTop = bottom - menu.clientHeight;
    }
  }

  function refreshSelectActive() {
    const menu = document.getElementById(PV_SELECT_MENU_ID);
    if (!menu || !pvSelectState) return;
    menu.querySelectorAll('.pv-select-option').forEach((el, i) => {
      el.classList.toggle('active', i === pvSelectState.index);
    });
    scrollSelectOptionIntoView();
  }

  function openSelectMenu(select, trigger) {
    if (!select || select.disabled) return;
    closeSelectMenu();

    const menu = ensureSelectMenu();
    pvSelectState = {
      select,
      trigger,
      index: Math.max(0, select.selectedIndex),
    };

    renderSelectMenu();
    menu.style.minWidth = Math.max(120, Math.round(trigger.getBoundingClientRect().width)) + 'px';
    menu.classList.remove('hidden');
    trigger.classList.add('open');
    trigger.setAttribute('aria-expanded', 'true');

    positionSelectMenu();
    requestAnimationFrame(positionSelectMenu);
    scrollSelectOptionIntoView();
    menu.focus({ preventScroll: true });

    document.addEventListener('mousedown', onSelectMenuOutsideClick, true);
    window.addEventListener('resize', closeSelectMenu);
    window.addEventListener('scroll', onSelectScroll, true);
  }

  function closeSelectMenu() {
    const menu = document.getElementById(PV_SELECT_MENU_ID);
    if (menu) menu.classList.add('hidden');

    if (pvSelectState) {
      pvSelectState.trigger.classList.remove('open');
      pvSelectState.trigger.setAttribute('aria-expanded', 'false');
    }
    pvSelectState = null;

    document.removeEventListener('mousedown', onSelectMenuOutsideClick, true);
    window.removeEventListener('resize', closeSelectMenu);
    window.removeEventListener('scroll', onSelectScroll, true);
  }

  function onSelectMenuOutsideClick(event) {
    const menu = document.getElementById(PV_SELECT_MENU_ID);
    if (menu && menu.contains(event.target)) return;
    if (pvSelectState && pvSelectState.trigger.contains(event.target)) return;
    closeSelectMenu();
  }

  // `scroll` does not bubble but still reaches a capture listener on window,
  // so scrolling inside the menu itself would close it. Ignore that case.
  function onSelectScroll(event) {
    const menu = document.getElementById(PV_SELECT_MENU_ID);
    if (menu && (event.target === menu || menu.contains(event.target))) return;
    closeSelectMenu();
  }

  function chooseSelectOption(index) {
    if (!pvSelectState) return;
    const { select, trigger } = pvSelectState;
    const opt = select.options[index];
    if (!opt) return;

    select.value = opt.value;
    select.dispatchEvent(new Event('change', { bubbles: true }));

    closeSelectMenu();
    trigger.focus({ preventScroll: true });
  }

  function onSelectMenuKeydown(event) {
    if (!pvSelectState) return;
    const total = pvSelectState.select.options.length;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      pvSelectState.index = Math.min(total - 1, pvSelectState.index + 1);
      refreshSelectActive();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      pvSelectState.index = Math.max(0, pvSelectState.index - 1);
      refreshSelectActive();
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      chooseSelectOption(pvSelectState.index);
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      closeSelectMenu();
    }
  }

  function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
      const later = () => {
        clearTimeout(timeout);
        func(...args);
      };
      clearTimeout(timeout);
      timeout = setTimeout(later, wait);
    };
  }
})();
