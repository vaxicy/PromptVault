/**
 * Storage Module - Handles all Chrome storage operations
 * Uses Chrome Storage Local API
 */

// Idempotency guard: check window property (survives re-injection)
if (typeof window.PromptVaultStorage === 'undefined') {
  window.PromptVaultStorage = (() => {
  const STORAGE_KEY = 'promptvault_data';

  // Default data structure
  const defaultData = {
    prompts: [],
    tags: [],
    trash: [],
    // Ordered prompt chains, see getSeries() / saveSeries() below
    series: [],
    folders: [
      { id: 'default', name: 'Default', color: '#808080' }
    ],
    settings: {
      darkMode: true,
      defaultFolder: 'default',
      locale: 'zh',
      showBadge: true,
      sortMode: 'smart',
      autoTopAfterUse: true,
      insertTopAfterUse: true,
      groupSortMode: 'folderName',
      // Opt-in: when false, deleting removes the prompt permanently
      enableTrash: false,
      // Opt-in: auto-click the ChatGPT send button right after inserting
      autoSendAfterInsert: false,
      // Drag-and-drop reordering in every sort mode ("smart" always allows it)
      enableDragSort: true
    }
  };

  let warnedInvalidContext = false;

  function cloneData(data) {
    return JSON.parse(JSON.stringify(data));
  }

  function isExtensionContextError(error) {
    return String(error?.message || error || '').includes('Extension context invalidated');
  }

  /** Is the extension context still valid in this page? */
  function isContextAlive() {
    try {
      return Boolean(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id);
    } catch (error) {
      return false;
    }
  }

  function hasStorageAccess() {
    try {
      return Boolean(
        typeof chrome !== 'undefined' &&
        chrome.runtime?.id &&
        chrome.storage?.local
      );
    } catch (error) {
      return false;
    }
  }

  function warnInvalidContextOnce(error) {
    if (warnedInvalidContext) return;
    warnedInvalidContext = true;
    console.warn('[PromptVault] Extension context is no longer available. Please refresh the page.', error);
  }

  async function storageGet(key) {
    if (!hasStorageAccess()) return {};

    try {
      return await chrome.storage.local.get(key);
    } catch (error) {
      if (isExtensionContextError(error)) {
        warnInvalidContextOnce(error);
        return {};
      }
      throw error;
    }
  }

  async function storageSet(value) {
    if (!hasStorageAccess()) return false;

    try {
      await chrome.storage.local.set(value);
      return true;
    } catch (error) {
      if (isExtensionContextError(error)) {
        warnInvalidContextOnce(error);
        return false;
      }
      throw error;
    }
  }

  /**
   * Initialize storage with default data if not exists
   */
  async function init() {
    const data = await storageGet(STORAGE_KEY);
    if (!data[STORAGE_KEY]) {
      await storageSet({ [STORAGE_KEY]: cloneData(defaultData) });
      return cloneData(defaultData);
    }
    return data[STORAGE_KEY];
  }

  /**
   * Get all data from storage
   */
  async function getAll() {
    const data = await storageGet(STORAGE_KEY);
    return data[STORAGE_KEY] || cloneData(defaultData);
  }

  // Every settings write is a read-modify-write of the whole data object. Two
  // overlapping calls each read the *old* copy, so the later write silently
  // reverts whatever the earlier one added — that is how a scratch list could
  // disappear after a reload. All such mutations go through this queue.
  let mutationChain = Promise.resolve();

  function mutateData(mutator) {
    const task = mutationChain.then(async () => {
      const data = await getAll();
      const result = mutator(data);
      await saveAll(data);
      return result;
    });
    mutationChain = task.catch(() => {});
    return task;
  }

  /**
   * Save all data to storage
   */
  async function saveAll(data) {
    await storageSet({ [STORAGE_KEY]: data });
  }

  /**
   * Get all prompts
   */
  async function getPrompts() {
    const data = await getAll();
    return data.prompts || [];
  }

  /**
   * Get a single prompt by ID
   */
  async function getPrompt(id) {
    const prompts = await getPrompts();
    return prompts.find(p => p.id === id);
  }

  /**
   * Save a prompt (create or update)
   */
  async function savePrompt(prompt) {
    const data = await getAll();
    const index = data.prompts.findIndex(p => p.id === prompt.id);

    if (index >= 0) {
      data.prompts[index] = prompt;
    } else {
      prompt.id = generateId();
      prompt.createdAt = Date.now();
      prompt.updatedAt = Date.now();
      // New prompts land on top of the manual order once one exists.
      const orders = data.prompts
        .map(p => p.sortOrder)
        .filter(v => Number.isFinite(v));
      if (orders.length) prompt.sortOrder = Math.min(...orders) - 1;
      data.prompts.push(prompt);
    }

    await saveAll(data);
    return prompt;
  }

  /**
   * Delete a prompt by ID.
   * When the trash is enabled the prompt is moved to `trash` (recoverable);
   * otherwise it is removed permanently.
   */
  async function deletePrompt(id) {
    const data = await getAll();
    const prompt = data.prompts.find(p => p.id === id);
    if (!prompt) return { trashed: false };

    if (data.settings?.enableTrash === true) {
      if (!data.trash) data.trash = [];
      // Avoid duplicate entries if the same id somehow gets deleted twice
      data.trash = data.trash.filter(t => t.id !== id);
      data.trash.unshift({ ...cloneData(prompt), deletedAt: Date.now() });
      data.prompts = data.prompts.filter(p => p.id !== id);
      // A series keeps its order; the deleted step just disappears from it.
      stripPromptFromSeries(data, id);
      await saveAll(data);
      return { trashed: true };
    }

    data.prompts = data.prompts.filter(p => p.id !== id);
    stripPromptFromSeries(data, id);
    await saveAll(data);
    return { trashed: false };
  }

  /**
   * Get all prompts currently in the trash (newest first).
   */
  async function getTrash() {
    const data = await getAll();
    return data.trash || [];
  }

  /**
   * Restore a trashed prompt back into the prompt list.
   * If its original folder no longer exists, it falls back to 'default'.
   */
  async function restoreFromTrash(id) {
    const data = await getAll();
    const index = (data.trash || []).findIndex(p => p.id === id);
    if (index === -1) return false;

    const item = data.trash[index];
    const restored = cloneData(item);
    delete restored.deletedAt;

    const folderExists = (data.folders || []).some(f => f.id === restored.folder);
    if (!folderExists) restored.folder = 'default';

    data.trash.splice(index, 1);
    if (!data.prompts.some(p => p.id === restored.id)) {
      data.prompts.push(restored);
    }
    await saveAll(data);
    return true;
  }

  /**
   * Permanently remove a single item from the trash.
   */
  async function deleteFromTrash(id) {
    const data = await getAll();
    data.trash = (data.trash || []).filter(p => p.id !== id);
    await saveAll(data);
  }

  /**
   * Empty the entire trash.
   */
  async function emptyTrash() {
    const data = await getAll();
    const count = (data.trash || []).length;
    data.trash = [];
    await saveAll(data);
    return count;
  }

  /**
   * Reorder prompts by ID array (for custom drag-and-drop sort)
   * Assigns sortOrder to each prompt based on position in promptIds
   */
  async function reorderPrompts(promptIds) {
    const data = await getAll();
    promptIds.forEach((id, index) => {
      const prompt = data.prompts.find(p => p.id === id);
      if (prompt) prompt.sortOrder = index;
    });
    await saveAll(data);
  }

  /**
   * Move a prompt to the very front of the manual order.
   * Called after copy/insert so the just-used prompt stays on top even when
   * the list has been reordered by hand.
   */
  async function promotePrompt(id) {
    const data = await getAll();
    const prompt = data.prompts.find(p => p.id === id);
    if (!prompt) return;

    // A series moves as one unit: every member gets the *same* new sortOrder,
    // so the group keeps its place and stays internally ordered by the series.
    const series = (data.series || []).find(s => (s.promptIds || []).includes(id));
    const targets = series
      ? data.prompts.filter(p => (series.promptIds || []).includes(p.id))
      : [prompt];

    const orders = data.prompts
      .map(p => p.sortOrder)
      .filter(v => Number.isFinite(v));
    // Negative values form the promotion stack, always above drag order (0..N).
    const nextOrder = orders.length ? Math.min(...orders) - 1 : -1;
    targets.forEach(p => { p.sortOrder = nextOrder; });
    await saveAll(data);
  }

  /**
   * Re-insert a previously deleted prompt, keeping its id and timestamps so
   * the undo action on the delete toast restores the exact same entry.
   */
  async function restorePrompt(prompt) {
    if (!prompt || !prompt.id) return;
    const data = await getAll();
    if (data.prompts.some(p => p.id === prompt.id)) return;
    data.prompts.push(prompt);
    await saveAll(data);
  }

  /**
   * Toggle pin status of a prompt
   */
  async function togglePin(id) {
    const data = await getAll();
    const prompt = data.prompts.find(p => p.id === id);
    if (!prompt) return null;

    // Pinning one step of a series pins the whole series, otherwise the group
    // would end up half inside the pinned section.
    const pinned = !prompt.pinned;
    const series = (data.series || []).find(s => (s.promptIds || []).includes(id));
    const targets = series
      ? data.prompts.filter(p => (series.promptIds || []).includes(p.id))
      : [prompt];
    const now = Date.now();
    targets.forEach(p => {
      p.pinned = pinned;
      p.updatedAt = now;
    });

    await saveAll(data);
    return prompt;
  }

  /**
   * Record prompt usage (increment count and update lastUsedAt)
   */
  async function recordUsage(id) {
    const data = await getAll();
    const prompt = data.prompts.find(p => p.id === id);
    if (prompt) {
      prompt.usageCount = (prompt.usageCount || 0) + 1;
      prompt.lastUsedAt = Date.now();
      await saveAll(data);
    }
    return prompt;
  }

  /**
   * Normalize search text for lightweight fuzzy matching.
   */
  function normalizeSearchText(value) {
    return String(value || '')
      .toLowerCase()
      .normalize('NFKC')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function getFolderLabel(prompt, folderMap) {
    const folderId = prompt.folder || 'default';
    return folderMap[folderId] || folderId;
  }

  /**
   * Only ascii terms can be pinyin initials, so Chinese queries skip the
   * (relatively costly) conversion entirely.
   */
  function isAsciiQueryTerm(term) {
    return /^[a-z0-9]+$/.test(term);
  }

  /**
   * Pinyin initials for a string: "公司文案" -> "gswa". Latin letters and
   * digits are kept so "公司文案 v2" -> "gswav2". Returns '' when the map is
   * unavailable or the text has no convertible characters.
   */
  function toPinyinInitials(value) {
    const map = typeof window !== 'undefined' ? window.PVPinyinMap : null;
    if (!map) return '';

    const text = String(value || '').toLowerCase();
    let out = '';
    for (const ch of text) {
      const letter = map[ch];
      if (letter) out += letter;
      else if (ch >= 'a' && ch <= 'z') out += ch;
      else if (ch >= '0' && ch <= '9') out += ch;
    }
    return out;
  }

  function parseSearchQuery(query) {
    const tokens = normalizeSearchText(query).match(/"[^"]+"|\S+/g) || [];
    const filters = {
      terms: [],
      folders: [],
      titleTerms: [],
      tags: [],
      pinned: null,
    };

    tokens.forEach(token => {
      const clean = token.replace(/^"|"$/g, '');
      const [rawKey, ...rest] = clean.split(':');
      const value = rest.join(':').trim();
      const key = rawKey.trim();

      if (value && key === 'folder') {
        filters.folders.push(value);
      } else if (value && key === 'title') {
        filters.titleTerms.push(value);
      } else if (value && key === 'tag') {
        filters.tags.push(value);
      } else if (value && key === 'is') {
        if (value === 'pinned' || value === 'favorite') filters.pinned = true;
        if (value === 'unpinned') filters.pinned = false;
      } else {
        filters.terms.push(clean);
      }
    });

    return filters;
  }

  function promptMatchesFilters(prompt, filters, folderLabel) {
    const title = normalizeSearchText(prompt.title);
    const content = normalizeSearchText(prompt.content);
    const folder = normalizeSearchText(folderLabel);
    const tags = (prompt.tags || []).map(t => normalizeSearchText(t));

    if (filters.pinned !== null && Boolean(prompt.pinned) !== filters.pinned) return false;

    const folderMatches = filters.folders.every(term => folder.includes(term));
    if (!folderMatches) return false;

    const titleMatches = filters.titleTerms.every(term => title.includes(term));
    if (!titleMatches) return false;

    const tagMatches = filters.tags.every(term =>
      tags.some(tag => tag.includes(term))
    );
    if (!tagMatches) return false;

    const needsInitials = filters.terms.some(isAsciiQueryTerm);
    const titleInitials = needsInitials ? toPinyinInitials(prompt.title) : '';
    const contentInitials = needsInitials ? toPinyinInitials(prompt.content) : '';

    return filters.terms.every(term =>
      title.includes(term) ||
      content.includes(term) ||
      folder.includes(term) ||
      tags.some(tag => tag.includes(term)) ||
      (isAsciiQueryTerm(term) &&
        (titleInitials.includes(term) || contentInitials.includes(term)))
    );
  }

  function getFieldScore(text, term, weights) {
    if (!term || !text.includes(term)) return 0;
    if (text === term) return weights.exact;
    if (text.startsWith(term)) return weights.prefix;
    return weights.contains;
  }

  function scorePrompt(prompt, filters, folderLabel) {
    const title = normalizeSearchText(prompt.title);
    const content = normalizeSearchText(prompt.content);
    const folder = normalizeSearchText(folderLabel);
    const allTerms = [...filters.terms, ...filters.titleTerms, ...filters.folders];

    const needsInitials = allTerms.some(isAsciiQueryTerm);
    const titleInitials = needsInitials ? toPinyinInitials(prompt.title) : '';
    const contentInitials = needsInitials ? toPinyinInitials(prompt.content) : '';

    let score = 0;
    allTerms.forEach(term => {
      score += getFieldScore(title, term, { exact: 120, prefix: 90, contains: 65 });
      score += getFieldScore(folder, term, { exact: 45, prefix: 35, contains: 25 });
      score += getFieldScore(content, term, { exact: 30, prefix: 22, contains: 12 });

      // Pinyin initials rank below a literal match but still surface results.
      if (isAsciiQueryTerm(term)) {
        score += getFieldScore(titleInitials, term, { exact: 70, prefix: 55, contains: 38 });
        score += getFieldScore(contentInitials, term, { exact: 18, prefix: 14, contains: 8 });
      }
    });

    if (prompt.pinned) score += 18;
    score += Math.min(prompt.usageCount || 0, 20) * 2;

    const lastUsedAt = prompt.lastUsedAt || 0;
    const weekAgo = Date.now() - 7 * 86400000;
    if (lastUsedAt > weekAgo) score += 16;

    return score;
  }

  /**
   * Filter and rank prompt arrays. Used by the popup list and search.
   */
  function filterAndRankPrompts(prompts, query, options = {}) {
    const trimmedQuery = String(query || '').trim();
    const folders = options.folders || [];
    const folderMap = folders.reduce((map, folder) => {
      map[folder.id] = folder.name;
      return map;
    }, { default: 'Default' });

    if (!trimmedQuery) return [...prompts];

    const filters = parseSearchQuery(trimmedQuery);
    return prompts
      .map(prompt => {
        const folderLabel = getFolderLabel(prompt, folderMap);
        if (!promptMatchesFilters(prompt, filters, folderLabel)) return null;
        return {
          prompt,
          score: scorePrompt(prompt, filters, folderLabel),
        };
      })
      .filter(Boolean)
      .sort((a, b) =>
        b.score - a.score ||
        (b.prompt.lastUsedAt || 0) - (a.prompt.lastUsedAt || 0) ||
        (b.prompt.updatedAt || 0) - (a.prompt.updatedAt || 0)
      )
      .map(item => item.prompt);
  }

  /**
   * Search prompts by query
   */
  async function searchPrompts(query) {
    const data = await getAll();
    return filterAndRankPrompts(data.prompts || [], query, { folders: data.folders || [] });
  }

  /**
   * Get prompts by folder
   */
  async function getPromptsByFolder(folderId) {
    const prompts = await getPrompts();
    return prompts.filter(p => p.folder === folderId);
  }

  /**
   * Get all folders
   */
  async function getFolders() {
    const data = await getAll();
    return data.folders || [];
  }

  /**
   * Save a folder (create or update)
   */
  async function saveFolder(folder) {
    const data = await getAll();
    const index = data.folders.findIndex(f => f.id === folder.id);

    if (index >= 0) {
      data.folders[index] = folder;
    } else {
      folder.id = generateId();
      data.folders.push(folder);
    }

    await saveAll(data);
    return folder;
  }

  /**
   * Delete a folder by ID
   */
  async function deleteFolder(id) {
    const data = await getAll();
    data.folders = data.folders.filter(f => f.id !== id);
    // Move prompts to default folder
    data.prompts.forEach(p => {
      if (p.folder === id) {
        p.folder = 'default';
      }
    });
    await saveAll(data);
  }

  // ========== Series (ordered prompt chains) ==========
  //
  // A series is `{ id, name, promptIds: [], createdAt, updatedAt }` stored in
  // `data.series`. The order of promptIds *is* the playback order, so a step
  // never needs its own order field. One prompt may appear in several series.

  /**
   * Steps are `[[promptId, ...], ...]`: each step holds 1..n *alternatives*, and
   * the user picks one when playback reaches it. Legacy series only have a flat
   * `promptIds` list — that becomes one step per prompt.
   */
  function normalizeSeriesSteps(series) {
    let raw = series && Array.isArray(series.steps) ? series.steps : null;
    if (!raw) {
      raw = (series && Array.isArray(series.promptIds) ? series.promptIds : []).map(id => [id]);
    }

    const seen = new Set();
    const steps = [];
    raw.forEach(step => {
      const ids = (Array.isArray(step) ? step : [step])
        .map(id => (typeof id === 'string' ? id.trim() : ''))
        .filter(id => id && !seen.has(id));
      ids.forEach(id => seen.add(id));
      if (ids.length) steps.push(ids);
    });
    return steps;
  }

  function flattenSteps(steps) {
    return (steps || []).reduce((all, step) => all.concat(step), []);
  }

  /** All series, newest first. `steps` is normalised; `promptIds` is derived. */
  async function getSeries() {
    const data = await getAll();
    const list = Array.isArray(data.series) ? data.series.slice() : [];
    return list
      .map(series => {
        const steps = normalizeSeriesSteps(series);
        return { ...series, steps, promptIds: flattenSteps(steps) };
      })
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }

  /**
   * Create or update a series (name + steps). Accepts either `steps` or the
   * legacy flat `promptIds`.
   * Returns the stored series, or null when the name is blank.
   */
  async function saveSeries(series) {
    const data = await getAll();
    if (!Array.isArray(data.series)) data.series = [];

    const name = String(series && series.name != null ? series.name : '').trim();
    if (!name) return null;
    const now = Date.now();
    const steps = normalizeSeriesSteps({ steps: series.steps, promptIds: series.promptIds });

    let target = series.id ? data.series.find(s => s.id === series.id) : null;
    if (target) {
      target.name = name;
      target.steps = steps;
      delete target.promptIds;   // derived from steps now
      target.updatedAt = now;
    } else {
      target = {
        id: series.id || generateId(),
        name,
        steps,
        createdAt: now,
        updatedAt: now,
      };
      data.series.push(target);
    }

    // One prompt, one series: whatever this series claims leaves the others
    claimPromptsForSeries(data, target.id, flattenSteps(steps));
    await saveAll(data);
    return { ...target, steps, promptIds: flattenSteps(steps) };
  }

  // ---- Chinese numerals, only inside an ordinal (第X) ----
  //
  // A bare 一/二 in a sentence ("一起生成三张图") must never be touched, so the
  // scan only accepts 第 + numeral. That keeps this safe by construction.

  const CN_DIGITS = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
  const CN_UNITS = { 十: 10, 百: 100 };

  /** "二十三" -> 23. Returns NaN for anything that is not a clean numeral. */
  function parseChineseNumber(text) {
    let section = 0;
    let digit = 0;
    let sawDigit = false;
    let prevWasDigit = false;

    for (const ch of String(text || '')) {
      if (Object.prototype.hasOwnProperty.call(CN_DIGITS, ch)) {
        if (prevWasDigit) return NaN;      // "一二三" is a digit run, not a number
        digit = CN_DIGITS[ch];
        prevWasDigit = true;
        sawDigit = true;
        continue;
      }
      if (Object.prototype.hasOwnProperty.call(CN_UNITS, ch)) {
        section += (digit || 1) * CN_UNITS[ch];   // "十" alone means ten
        digit = 0;
        prevWasDigit = false;
        sawDigit = true;
        continue;
      }
      return NaN;
    }
    return sawDigit ? section + digit : NaN;
  }

  /** 23 -> "二十三", 100 -> "一百", 101 -> "一百零一". */
  function chineseNumber(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0 || n > 999) return '';
    const numeral = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
    const hundreds = Math.floor(n / 100);
    const tens = Math.floor((n % 100) / 10);
    const ones = n % 10;

    let out = '';
    if (hundreds) {
      out += numeral[hundreds] + '百';
      if (!tens && ones) out += '零';
    }
    if (tens) out += (tens === 1 && !hundreds) ? '十' : numeral[tens] + '十';
    if (ones) out += numeral[ones];
    return out;
  }

  /**
   * Copy helper: bump the trailing number of a line.
   *
   * "给我255的" -> "给我256的", "007" -> "008" (width kept), "第三步" -> "第四步".
   * Numerals inside a decimal, runs longer than 4 digits, and bare Chinese
   * numerals in normal prose are left alone; only 第X counts as an ordinal.
   */
  function bumpTrailingNumber(text) {
    const source = String(text == null ? '' : text);
    const candidates = [];

    // Arabic: 1–4 digit integers that are not part of a decimal
    const arabicRe = /\d+/g;
    let m;
    while ((m = arabicRe.exec(source)) !== null) {
      const digits = m[0];
      if (digits.length < 1 || digits.length > 4) continue;
      const before = source[m.index - 1];
      const after = source[m.index + digits.length];
      if (before === '.' || after === '.') continue;
      candidates.push({ start: m.index, length: digits.length, chinese: false, value: Number(digits) });
    }

    // Chinese ordinals only: 第 + numeral
    const ordinalRe = /第([零一二两三四五六七八九十百]+)/g;
    while ((m = ordinalRe.exec(source)) !== null) {
      const value = parseChineseNumber(m[1]);
      if (!Number.isFinite(value) || value <= 0) continue;
      candidates.push({ start: m.index + 1, length: m[1].length, chinese: true, value });
    }

    if (!candidates.length) return source;

    // The rightmost candidate wins, same as the old "last number" behaviour
    candidates.sort((a, b) => a.start - b.start);
    const last = candidates[candidates.length - 1];
    const next = last.value + 1;

    const replacement = last.chinese
      ? chineseNumber(next)
      : String(next).padStart(last.length, '0');
    if (!replacement) return source;      // e.g. 第九百九十九步 -> out of range

    return source.slice(0, last.start) + replacement + source.slice(last.start + last.length);
  }

  // ========== Scratch run (temporary, one-off list) ==========
  //
  // A throwaway queue of prompts and/or raw text, executed once through the
  // in-page panel and then discarded. NOT a series: no name, no grouping.

  function normalizeScratchItems(items) {
    if (!Array.isArray(items)) return [];
    const out = [];
    items.forEach(item => {
      if (!item || typeof item !== 'object') return;
      if (typeof item.promptId === 'string' && item.promptId.trim()) {
        out.push({ promptId: item.promptId.trim() });
        return;
      }
      if (typeof item.text === 'string' && item.text.trim()) {
        out.push({ text: item.text });
      }
    });
    return out;
  }

  // ========== Scratch lists (their own storage key) ==========
  //
  // Scratch data used to live inside `settings`, which every caller rewrites as
  // a whole object — two tabs saving at once silently reverted each other and a
  // list could "disappear until you reload". It now has its own key so settings
  // writes can never touch it.

  const SCRATCH_KEY = 'promptvault_scratch';
  const SCRATCH_VERSION = 2;

  function scratchDefaultName(index) {
    const zh = ((navigator.language || 'zh').toLowerCase().startsWith('zh'));
    return zh ? `临时清单${index}` : `Scratch ${index}`;
  }

  function normalizeScratchList(list) {
    if (!list || typeof list !== 'object') return null;
    const id = String(list.id || '').trim();
    if (!id) return null;
    return {
      id,
      name: String(list.name || '').trim().slice(0, 20),
      items: normalizeScratchItems(list.items),
      createdAt: Number(list.createdAt) || Date.now(),
      updatedAt: Number(list.updatedAt) || Date.now(),
    };
  }

  function normalizeScratchState(raw) {
    const lists = [];
    if (raw && Array.isArray(raw.lists)) {
      raw.lists.forEach(list => {
        const clean = normalizeScratchList(list);
        if (clean) lists.push(clean);
      });
    }
    let activeId = raw && typeof raw.activeId === 'string' ? raw.activeId : '';
    if (!lists.some(l => l.id === activeId)) activeId = lists[0] ? lists[0].id : '';
    const runLock = raw && raw.runLock && typeof raw.runLock === 'object' ? raw.runLock : null;
    return { version: SCRATCH_VERSION, lists, activeId, runLock };
  }

  /** Write and read back: another tab may have written in between. */
  async function writeScratchState(next) {
    const payload = { version: SCRATCH_VERSION, lists: next.lists, activeId: next.activeId, runLock: next.runLock || null };
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await storageSet({ [SCRATCH_KEY]: payload });
      const check = await storageGet(SCRATCH_KEY);
      const got = check[SCRATCH_KEY];
      if (got && JSON.stringify(got.lists) === JSON.stringify(payload.lists)
        && (got.activeId || '') === (payload.activeId || '')
        && JSON.stringify(got.runLock || null) === JSON.stringify(payload.runLock || null)) {
        return payload;
      }
    }
    return payload;
  }

  let scratchChain = Promise.resolve();

  /** Read → modify → write, serialised within this tab. */
  function mutateScratch(mutator) {
    const task = scratchChain.then(async () => {
      const current = await readScratchState();
      const draft = { lists: current.lists.map(l => ({ ...l })), activeId: current.activeId, runLock: current.runLock || null };
      mutator(draft);
      const saved = await writeScratchState(draft);
      return saved;
    });
    scratchChain = task.catch(() => {});
    return task;
  }

  async function readScratchState() {
    const raw = (await storageGet(SCRATCH_KEY))[SCRATCH_KEY];
    if (raw && Array.isArray(raw.lists) && raw.lists.length) {
      return normalizeScratchState(raw);
    }
    if (raw && raw.version === SCRATCH_VERSION) {
      // Safety net: every list is gone, but we still hold the last known
      // content. That combination only happens after a lost update, so put the
      // lines back instead of showing an empty editor.
      const backup = raw.backup;
      if (backup && Array.isArray(backup.items) && backup.items.length) {
        console.warn('[PromptVault] scratch lists were empty — restoring the backup');
        const list = {
          id: generateId(),
          name: String(backup.name || '').trim() || scratchDefaultName(1),
          items: normalizeScratchItems(backup.items),
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        const next = { version: SCRATCH_VERSION, lists: [list], activeId: list.id };
        return writeScratchState(next);
      }
      return normalizeScratchState(raw);
    }

    // Migrate the single list that used to live in settings
    const settings = await getSettings();
    const items = normalizeScratchItems(settings && settings.scratchRun);
    const name = String((settings && settings.scratchName) || '').trim();
    if (!items.length && !name) return { version: SCRATCH_VERSION, lists: [], activeId: '' };

    const list = {
      id: generateId(),
      name: name || scratchDefaultName(1),
      items,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const next = { version: SCRATCH_VERSION, lists: [list], activeId: list.id };
    return writeScratchState(next);
  }

  /** All scratch lists, migrated on first read. */
  async function getScratchLists() {
    const state = await readScratchState();
    return state.lists;
  }

  async function getActiveScratchId() {
    const state = await readScratchState();
    return state.activeId;
  }

  async function setActiveScratchId(id) {
    return mutateScratch(draft => {
      if (draft.lists.some(l => l.id === id)) draft.activeId = id;
    });
  }

  async function createScratchList(name) {
    return mutateScratch(draft => {
      const index = draft.lists.length + 1;
      const list = {
        id: generateId(),
        name: String(name || '').trim().slice(0, 20) || scratchDefaultName(index),
        items: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      draft.lists.push(list);
      draft.activeId = list.id;
    }).then(saved => saved.lists.find(l => l.id === saved.activeId) || null);
  }

  async function deleteScratchList(id) {
    return mutateScratch(draft => {
      draft.lists = draft.lists.filter(l => l.id !== id);
      if (draft.activeId === id) draft.activeId = draft.lists[0] ? draft.lists[0].id : '';
      if (!draft.lists.length) delete draft.backup;   // deliberate wipe: no net
    });
  }

  /** Per-tab identity for the cross-tab run lock. */
  function scratchTabId() {
    try {
      let id = sessionStorage.getItem('promptvault-tab-id');
      if (!id) {
        id = generateId();
        sessionStorage.setItem('promptvault-tab-id', id);
      }
      return id;
    } catch (e) {
      return 'tab-' + Math.random().toString(36).slice(2);
    }
  }

  /** Claim a list for this tab. Other tabs will refuse to start it. */
  async function claimScratchRun(listId) {
    if (!listId) return false;
    const tabId = scratchTabId();
    let claimed = false;
    await mutateScratch(draft => {
      const lock = draft.runLock;
      const fresh = lock && Number(lock.at) > Date.now() - 60000;
      if (fresh && lock.tabId !== tabId && lock.listId === listId) return;
      draft.runLock = { listId, tabId, at: Date.now() };
      claimed = true;
    });
    return claimed;
  }

  async function heartbeatScratchRun(listId) {
    if (!listId) return;
    const tabId = scratchTabId();
    await mutateScratch(draft => {
      if (!draft.runLock || draft.runLock.listId !== listId || draft.runLock.tabId !== tabId) return;
      draft.runLock.at = Date.now();
    });
  }

  async function releaseScratchRun(listId) {
    if (!listId) return;
    const tabId = scratchTabId();
    await mutateScratch(draft => {
      if (draft.runLock && draft.runLock.listId === listId && draft.runLock.tabId === tabId) {
        draft.runLock = null;
      }
    });
  }

  async function getScratchRunLock(listId) {
    const state = await readScratchState();
    const lock = state.runLock;
    if (!lock || !Number(lock.at) || Number(lock.at) < Date.now() - 60000) return null;
    if (listId && lock.listId !== listId) return null;
    return lock;
  }

  async function saveScratchItems(listId, items) {
    const clean = normalizeScratchItems(items);
    return mutateScratch(draft => {
      const list = draft.lists.find(l => l.id === listId);
      if (!list) return;
      list.items = clean;
      list.updatedAt = Date.now();
      draft.activeId = listId;
      if (clean.length) {
        draft.backup = { name: list.name, items: clean, at: Date.now() };
      }
    }).then(saved => clean);
  }

  async function saveScratchListName(listId, name) {
    const clean = String(name == null ? '' : name).trim().slice(0, 20);
    return mutateScratch(draft => {
      const list = draft.lists.find(l => l.id === listId);
      if (list) {
        list.name = clean;
        list.updatedAt = Date.now();
      }
    }).then(() => clean);
  }

  // ---- compatibility wrappers: act on the active list ----

  async function getScratchRun() {
    const state = await readScratchState();
    const active = state.lists.find(l => l.id === state.activeId) || state.lists[0];
    return active ? active.items : [];
  }

  async function saveScratchRun(items) {
    const clean = normalizeScratchItems(items);
    const state = await readScratchState();
    const active = state.lists.find(l => l.id === state.activeId) || state.lists[0];
    if (!active) {
      // Nothing to write into yet: create the first list *with* these items
      const list = await createScratchList();
      if (list) await saveScratchItems(list.id, clean);
      return clean;
    }
    await saveScratchItems(active.id, clean);
    return clean;
  }

  async function clearScratchRun() {
    const state = await readScratchState();
    const active = state.lists.find(l => l.id === state.activeId) || state.lists[0];
    if (!active) return null;
    await saveScratchItems(active.id, []);
    return null;
  }

  async function getScratchName() {
    const state = await readScratchState();
    const active = state.lists.find(l => l.id === state.activeId) || state.lists[0];
    return active ? active.name : '';
  }

  async function saveScratchName(name) {
    const state = await readScratchState();
    const active = state.lists.find(l => l.id === state.activeId) || state.lists[0];
    if (!active) return '';
    return saveScratchListName(active.id, name);
  }

  /** Hide or unhide one prompt. Hidden prompts stay in storage. */
  async function setPromptHidden(id, hidden) {
    return mutateData(data => {
      const prompt = (data.prompts || []).find(p => p.id === id);
      if (!prompt) return null;
      if (hidden) {
        prompt.hidden = true;
        prompt.hiddenAt = Date.now();
      } else {
        delete prompt.hidden;
        delete prompt.hiddenAt;
      }
      return prompt;
    });
  }

  /** Hide or unhide several prompts at once (batch mode). */
  async function setPromptsHidden(ids, hidden) {
    const wanted = new Set((ids || []).filter(Boolean));
    if (!wanted.size) return 0;
    return mutateData(data => {
      let changed = 0;
      (data.prompts || []).forEach(prompt => {
        if (!wanted.has(prompt.id)) return;
        changed += 1;
        if (hidden) {
          prompt.hidden = true;
          prompt.hiddenAt = Date.now();
        } else {
          delete prompt.hidden;
          delete prompt.hiddenAt;
        }
      });
      return changed;
    });
  }

  /**
   * Show / hide a series in the in-page run panel. Deliberately does NOT touch
   * updatedAt: toggling this must not reshuffle the series list.
   */
  async function setSeriesRunList(seriesId, enabled) {
    const data = await getAll();
    const series = (data.series || []).find(s => s.id === seriesId);
    if (!series) return false;
    series.inRunList = Boolean(enabled);
    await saveAll(data);
    return true;
  }

  /** Delete a series by id. Returns true when something was removed. */
  async function deleteSeries(id) {
    const data = await getAll();
    const before = (data.series || []).length;
    data.series = (data.series || []).filter(s => s.id !== id);
    if (data.series.length === before) return false;
    await saveAll(data);
    return true;
  }

  /**
   * Replace the ordered steps of a series. Unknown prompt ids are dropped and
   * duplicates collapsed, so a stale UI can never corrupt the chain.
   */
  /**
   * Replace the ordered steps of a series. Unknown prompt ids are dropped and
   * duplicates collapsed, so a stale UI can never corrupt the chain.
   */
  async function setSeriesSteps(seriesId, steps) {
    const data = await getAll();
    const series = (data.series || []).find(s => s.id === seriesId);
    if (!series) return { ok: false, reason: 'missing' };

    const known = new Set((data.prompts || []).map(p => p.id));
    const next = normalizeSeriesSteps({ steps })
      .map(step => step.filter(id => known.has(id)))
      .filter(step => step.length);

    series.steps = next;
    delete series.promptIds;
    series.updatedAt = Date.now();
    claimPromptsForSeries(data, seriesId, flattenSteps(next));
    await saveAll(data);
    return { ok: true, series: { ...series, steps: next, promptIds: flattenSteps(next) } };
  }

  /** Legacy helper: every id becomes a step of its own. */
  async function setSeriesPrompts(seriesId, promptIds) {
    const ids = Array.isArray(promptIds) ? promptIds : [];
    return setSeriesSteps(seriesId, ids.map(id => [id]));
  }

  /** Drop a prompt id from every series (used when a prompt is deleted). */
  function stripPromptFromSeries(data, promptId) {
    (data.series || []).forEach(series => {
      const steps = normalizeSeriesSteps(series)
        .map(step => step.filter(id => id !== promptId))
        .filter(step => step.length);
      series.steps = steps;
      delete series.promptIds;
    });
  }

  /**
   * A prompt belongs to at most ONE series, so claiming ids for a series means
   * removing them from every other series (the "move" semantics in the UI).
   */
  function claimPromptsForSeries(data, keepSeriesId, ids) {
    const claimed = new Set(ids || []);
    (data.series || []).forEach(series => {
      if (series.id === keepSeriesId) return;
      const steps = normalizeSeriesSteps(series)
        .map(step => step.filter(id => !claimed.has(id)))
        .filter(step => step.length);
      series.steps = steps;
      delete series.promptIds;
    });
  }

  /**
   * One-off repair for legacy data where a prompt ended up in several series.
   * The newest series keeps the step; older ones lose it. Idempotent.
   * Returns how many duplicate steps were removed.
   */
  async function normalizeSeriesOwnership() {
    const data = await getAll();
    const list = Array.isArray(data.series) ? data.series.slice() : [];
    if (!list.length) return 0;

    const ordered = list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const claimed = new Set();
    let removed = 0;

    ordered.forEach(series => {
      const kept = [];
      normalizeSeriesSteps(series).forEach(step => {
        const ids = step.filter(id => {
          if (claimed.has(id)) {
            removed += 1;
            return false;
          }
          claimed.add(id);
          return true;
        });
        if (ids.length) kept.push(ids);
      });
      series.steps = kept;
      delete series.promptIds;
    });

    if (removed) await saveAll(data);
    return removed;
  }

  /**
   * Move a prompt into a series (or out of every series when seriesId is empty).
   */
  async function setPromptSeries(promptId, seriesId) {
    const data = await getAll();
    const prompt = (data.prompts || []).find(p => p.id === promptId);
    if (!prompt) return false;

    (data.series || []).forEach(series => {
      const steps = normalizeSeriesSteps(series)
        .map(step => step.filter(id => id !== promptId))
        .filter(step => step.length);
      series.steps = steps;
      delete series.promptIds;
    });

    if (seriesId) {
      const target = (data.series || []).find(s => s.id === seriesId);
      if (!target) return false;
      const steps = normalizeSeriesSteps(target);
      steps.push([promptId]);   // its own step, not an alternative
      target.steps = steps;
      delete target.promptIds;
      target.updatedAt = Date.now();
    }

    await saveAll(data);
    return true;
  }

  /**
   * Series whose name matches a query — plain substring, plus pinyin initials
   * for ASCII queries, mirroring how prompts are searched.
   */
  async function searchSeries(query) {
    const q = normalizeSearchText(query);
    if (!q) return [];

    const ascii = isAsciiQueryTerm(q);
    const list = await getSeries();
    return list.filter(series => {
      const name = normalizeSearchText(series.name);
      if (!name) return false;
      if (name.includes(q)) return true;
      if (!ascii) return false;
      const initials = toPinyinInitials(series.name);
      return Boolean(initials) && initials.includes(q);
    });
  }

  /**
   * Export all data as JSON
   */
  async function exportData() {
    return await getAll();
  }

  /**
   * Import data from JSON
   */
  async function importData(jsonData) {
    // Merge with existing data
    const existing = await getAll();

    // Merge prompts
    if (jsonData.prompts) {
      jsonData.prompts.forEach(newPrompt => {
        const existingIndex = existing.prompts.findIndex(p => p.id === newPrompt.id);
        if (existingIndex >= 0) {
          existing.prompts[existingIndex] = newPrompt;
        } else {
          existing.prompts.push(newPrompt);
        }
      });
    }

    // Merge folders
    if (jsonData.folders) {
      jsonData.folders.forEach(newFolder => {
        const existingIndex = existing.folders.findIndex(f => f.id === newFolder.id);
        if (existingIndex >= 0) {
          existing.folders[existingIndex] = newFolder;
        } else {
          existing.folders.push(newFolder);
        }
      });
    }

    // Merge series (chains of prompt ids) the same way
    if (Array.isArray(jsonData.series)) {
      if (!Array.isArray(existing.series)) existing.series = [];
      jsonData.series.forEach(newSeries => {
        if (!newSeries || !newSeries.id) return;
        const existingIndex = existing.series.findIndex(s => s.id === newSeries.id);
        if (existingIndex >= 0) {
          existing.series[existingIndex] = newSeries;
        } else {
          existing.series.push(newSeries);
        }
      });
    }

    await saveAll(existing);
    return existing;
  }

  /**
   * Get settings
   */
  async function getSettings() {
    const data = await getAll();
    return data.settings || defaultData.settings;
  }

  // Legacy sidebar settings removed in v1.2.0 — stripped on save to keep stored data clean
  const LEGACY_SIDEBAR_SETTING_KEYS = [
    'enableSidebar',
    'sidebarCloseOnOutside',
    'sidebarCardClickAction'
  ];

  /**
   * Save settings
   */
  async function saveSettings(settings) {
    return mutateData(data => {
      const merged = { ...data.settings, ...settings };
      LEGACY_SIDEBAR_SETTING_KEYS.forEach(key => delete merged[key]);
      data.settings = merged;
      return merged;
    });
  }

  // ========== Variable keyword presets ==========
  //
  // {{variable}} placeholders can be filled from saved keywords. Keywords live
  // on the prompt itself (`prompt.variablePresets`), so every prompt keeps its
  // own set: { variableName: [keyword, ...] }.
  //
  // No per-variable cap: the dialog scrolls the chip row instead of refusing
  // input.
  //
  // Older builds kept a single global map in `settings.variablePresets`; a
  // prompt without its own map still falls back to it, so keywords typed back
  // then are not lost. The fallback stops as soon as the prompt stores its own
  // list (even an empty one).

  function normalizePresetList(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const result = [];
    list.forEach(item => {
      const value = String(item == null ? '' : item).trim();
      // '' is a valid keyword: it means "leave this variable empty"
      if (seen.has(value)) return;
      seen.add(value);
      result.push(value);
    });
    return result;
  }

  function normalizePresetMap(stored) {
    const presets = {};
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return presets;
    Object.keys(stored).forEach(name => {
      const list = normalizePresetList(stored[name]);
      if (list.length) presets[name] = list;
    });
    return presets;
  }

  /**
   * Keyword presets of a single prompt, keyed by variable name.
   * Always a plain object of non-empty string arrays (junk is dropped).
   * Falls back to the legacy global map until the prompt saves its own.
   */
  async function getVariablePresets(promptId) {
    const data = await getAll();
    const prompt = (data.prompts || []).find(p => p.id === promptId);
    const own = prompt ? prompt.variablePresets : null;
    if (own && typeof own === 'object' && !Array.isArray(own)) return normalizePresetMap(own);
    return normalizePresetMap(data.settings && data.settings.variablePresets);
  }

  /**
   * Persist a preset map onto the prompt. Writes the prompt record directly so
   * editing keywords never bumps updatedAt / reorders the "recently updated" list.
   */
  async function savePromptPresets(promptId, presets) {
    const data = await getAll();
    const prompt = (data.prompts || []).find(p => p.id === promptId);
    if (!prompt) return false;
    prompt.variablePresets = presets;
    await saveAll(data);
    return true;
  }

  /** Current presets plus a guard that the prompt still exists. */
  async function presetContext(promptId) {
    const prompt = await getPrompt(promptId);
    if (!prompt) return null;
    return { prompt, presets: await getVariablePresets(promptId) };
  }

  // ========== Remembered variable values ==========
  //
  // The last value typed for each {{variable}} is remembered *per prompt*, so
  // two prompts that both use {{数量}} never leak values into each other.

  /** Values the user last filled in for this prompt, keyed by variable name. */
  async function getVariableValues(promptId) {
    const data = await getAll();
    const prompt = (data.prompts || []).find(p => p.id === promptId);
    const stored = prompt && prompt.variableValues;
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};

    const values = {};
    Object.keys(stored).forEach(name => {
      const value = String(stored[name] == null ? '' : stored[name]);
      if (value !== '') values[name] = value;
    });
    return values;
  }

  /**
   * Merge the values just used into the prompt. A blank value forgets that
   * variable. Does not touch updatedAt (filling a form is not an edit).
   */
  async function saveVariableValues(promptId, values) {
    const data = await getAll();
    const prompt = (data.prompts || []).find(p => p.id === promptId);
    if (!prompt) return false;

    const merged = { ...(prompt.variableValues || {}) };
    Object.entries(values || {}).forEach(([name, value]) => {
      const text = String(value == null ? '' : value);
      if (text === '') delete merged[name];
      else merged[name] = text;
    });

    prompt.variableValues = merged;
    await saveAll(data);
    return true;
  }

  /**
   * Save a keyword for a variable of one prompt.
   * Returns { ok, reason, value, presets } — reason: invalid | exists | full | missing
   */
  async function addVariablePreset(promptId, name, value) {
    const key = String(name == null ? '' : name).trim();
    const text = String(value == null ? '' : value).trim();
    const context = await presetContext(promptId);
    if (!context) return { ok: false, reason: 'missing', presets: {} };

    const { presets } = context;
    // Only the variable name is required — an empty value is a keyword that
    // fills nothing (the variable is then dropped from the final text).
    if (!key) return { ok: false, reason: 'invalid', presets };

    const list = (presets[key] || []).slice();
    if (list.includes(text)) return { ok: false, reason: 'exists', presets };

    list.push(text);
    presets[key] = list;
    await savePromptPresets(promptId, presets);
    return { ok: true, reason: '', value: text, presets };
  }

  /**
   * Overwrite a keyword in place (keeps its position in the list).
   * Returns { ok, reason, value, presets } — reason: invalid | missing | exists
   */
  async function updateVariablePreset(promptId, name, oldValue, newValue) {
    const key = String(name == null ? '' : name).trim();
    const from = String(oldValue == null ? '' : oldValue).trim();
    const to = String(newValue == null ? '' : newValue).trim();
    const context = await presetContext(promptId);
    if (!context) return { ok: false, reason: 'missing', presets: {} };

    const { presets } = context;
    // Same rule as add: an empty target is allowed (turns the keyword into "blank")
    if (!key) return { ok: false, reason: 'invalid', presets };

    const list = (presets[key] || []).slice();
    const index = list.indexOf(from);
    if (index === -1) return { ok: false, reason: 'missing', presets };
    if (to !== from && list.includes(to)) return { ok: false, reason: 'exists', presets };

    list[index] = to;
    presets[key] = list;
    await savePromptPresets(promptId, presets);
    return { ok: true, reason: '', value: to, presets };
  }

  /**
   * Reorder the keywords of one variable (drag-and-drop).
   * Returns { ok, reason, presets } — reason: invalid | missing | mismatch
   */
  async function reorderVariablePresets(promptId, name, orderedValues) {
    const key = String(name == null ? '' : name).trim();
    const context = await presetContext(promptId);
    if (!context) return { ok: false, reason: 'missing', presets: {} };

    const { presets } = context;
    const current = (presets[key] || []).slice();
    if (!key) return { ok: false, reason: 'invalid', presets };
    if (!Array.isArray(orderedValues)) return { ok: false, reason: 'invalid', presets };

    // Keep only values we still know about, in the order the user dropped them…
    const next = [];
    orderedValues.forEach(value => {
      const text = String(value == null ? '' : value).trim();
      if (current.includes(text) && !next.includes(text)) next.push(text);
    });
    // …then append anything the caller missed, so a stale UI can never lose keywords.
    current.forEach(value => {
      if (!next.includes(value)) next.push(value);
    });
    if (next.length !== current.length) return { ok: false, reason: 'mismatch', presets };

    presets[key] = next;
    await savePromptPresets(promptId, presets);
    return { ok: true, reason: '', presets };
  }

  /**
   * Remove a keyword; the variable key is dropped with its last keyword.
   * The (possibly empty) map is still written, so the legacy fallback ends here
   * and deleted keywords do not come back.
   * Returns { ok, reason, presets } — reason: invalid | missing
   */
  async function removeVariablePreset(promptId, name, value) {
    const key = String(name == null ? '' : name).trim();
    const text = String(value == null ? '' : value).trim();
    const context = await presetContext(promptId);
    if (!context) return { ok: false, reason: 'missing', presets: {} };

    const { presets } = context;
    // A blank keyword can be removed too — only the variable name is required
    if (!key) return { ok: false, reason: 'invalid', presets };

    const list = (presets[key] || []).slice();
    const index = list.indexOf(text);
    if (index === -1) return { ok: false, reason: 'missing', presets };

    list.splice(index, 1);
    if (list.length) presets[key] = list;
    else delete presets[key];
    await savePromptPresets(promptId, presets);
    return { ok: true, reason: '', presets };
  }

  /**
   * Get all existing tags with usage count
   * Returns [{tag, count}] sorted by count desc
   */
  async function getAllTags() {
    const data = await getAll();
    const tagCount = {};
    (data.tags || []).forEach(t => {
      const key = normalizeSearchText(t);
      if (!key || tagCount[key]) return;
      tagCount[key] = { tag: t, key, count: 0 };
    });
    (data.prompts || []).forEach(p => {
      (p.tags || []).forEach(t => {
        const key = normalizeSearchText(t);
        if (!tagCount[key]) tagCount[key] = { tag: t, key, count: 0 };
        tagCount[key].count++;
      });
    });
    return Object.values(tagCount).sort((a, b) => b.count - a.count);
  }

  /**
   * Create a reusable tag, even before it is used by a prompt.
   */
  async function createTag(tagName) {
    const name = String(tagName || '').trim();
    const key = normalizeSearchText(name);
    if (!key) return { created: false };

    const data = await getAll();
    if (!data.tags) data.tags = [];

    const existsInRegistry = data.tags.some(tag => normalizeSearchText(tag) === key);
    const existsInPrompts = (data.prompts || []).some(prompt =>
      (prompt.tags || []).some(tag => normalizeSearchText(tag) === key)
    );

    if (!existsInRegistry) {
      data.tags.push(name);
      await saveAll(data);
    }

    return { created: !existsInRegistry && !existsInPrompts };
  }

  /**
   * Rename a tag everywhere it is used.
   */
  async function renameTag(oldTag, newTag) {
    const oldKey = normalizeSearchText(oldTag);
    const newName = String(newTag || '').trim();
    const newKey = normalizeSearchText(newName);
    if (!oldKey || !newKey) return { updated: 0 };

    const data = await getAll();
    if (!data.tags) data.tags = [];
    let updated = 0;

    let registryUpdated = false;
    if (data.tags.some(tag => normalizeSearchText(tag) === oldKey)) {
      const nextTags = [];
      data.tags.forEach(tag => {
        const candidate = normalizeSearchText(tag) === oldKey ? newName : tag;
        if (!nextTags.some(existing => normalizeSearchText(existing) === normalizeSearchText(candidate))) {
          nextTags.push(candidate);
        }
      });
      data.tags = nextTags;
      registryUpdated = true;
    }

    (data.prompts || []).forEach(prompt => {
      const tags = prompt.tags || [];
      if (!tags.some(tag => normalizeSearchText(tag) === oldKey)) return;

      const nextTags = [];
      tags.forEach(tag => {
        const candidate = normalizeSearchText(tag) === oldKey ? newName : tag;
        if (!nextTags.some(existing => normalizeSearchText(existing) === normalizeSearchText(candidate))) {
          nextTags.push(candidate);
        }
      });

      prompt.tags = nextTags;
      prompt.updatedAt = Date.now();
      updated++;
    });

    if (updated > 0 || registryUpdated) await saveAll(data);
    return { updated, registryUpdated };
  }

  /**
   * Remove a tag from every prompt.
   */
  async function deleteTag(tagName) {
    const key = normalizeSearchText(tagName);
    if (!key) return { updated: 0 };

    const data = await getAll();
    if (!data.tags) data.tags = [];
    let updated = 0;

    const nextRegistryTags = data.tags.filter(tag => normalizeSearchText(tag) !== key);
    const registryUpdated = nextRegistryTags.length !== data.tags.length;
    data.tags = nextRegistryTags;

    (data.prompts || []).forEach(prompt => {
      const tags = prompt.tags || [];
      const nextTags = tags.filter(tag => normalizeSearchText(tag) !== key);
      if (nextTags.length === tags.length) return;

      prompt.tags = nextTags;
      prompt.updatedAt = Date.now();
      updated++;
    });

    if (updated > 0 || registryUpdated) await saveAll(data);
    return { updated, registryUpdated };
  }

  /**
   * Generate unique ID
   */
  function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
  }

  /**
   * Get recent usage (last 20)
   */
  async function getRecentUsage() {
    const data = await getAll();
    return (data.recentUsage || []).slice(0, 20);
  }

  /**
   * Add a prompt to recent usage by promptId
   */
  async function addRecentUsage(promptId) {
    const data = await getAll();
    if (!data.recentUsage) data.recentUsage = [];

    const usage = {
      promptId: promptId,
      timestamp: Date.now(),
    };

    data.recentUsage.unshift(usage);
    data.recentUsage = data.recentUsage.slice(0, 20);

    // Also update prompt usageCount and lastUsedAt
    const prompt = data.prompts.find(p => p.id === promptId);
    if (prompt) {
      prompt.usageCount = (prompt.usageCount || 0) + 1;
      prompt.lastUsedAt = Date.now();
    }

    await saveAll(data);
  }

  // Public API
  return {
    init,
    getAll,
    getPrompts,
    getPrompt,
    savePrompt,
    deletePrompt,
    getTrash,
    restoreFromTrash,
    deleteFromTrash,
    emptyTrash,
    togglePin,
    reorderPrompts,
    promotePrompt,
    restorePrompt,
    recordUsage,
    searchPrompts,
    filterAndRankPrompts,
    parseSearchQuery,
    getPromptsByFolder,
    getFolders,
    saveFolder,
    deleteFolder,
    getSeries,
    saveSeries,
    deleteSeries,
    setSeriesRunList,
    bumpTrailingNumber,
    isContextAlive,
    setPromptHidden,
    setPromptsHidden,
    getScratchName,
    saveScratchName,
    getScratchLists,
    getActiveScratchId,
    setActiveScratchId,
    createScratchList,
    deleteScratchList,
    saveScratchItems,
    saveScratchListName,
    claimScratchRun,
    heartbeatScratchRun,
    releaseScratchRun,
    getScratchRunLock,
    getScratchRun,
    saveScratchRun,
    clearScratchRun,
    setSeriesPrompts,
    setSeriesSteps,
    setPromptSeries,
    searchSeries,
    normalizeSeriesOwnership,
    exportData,
    importData,
    getSettings,
    saveSettings,
    getVariablePresets,
    getVariableValues,
    saveVariableValues,
    addVariablePreset,
    updateVariablePreset,
    removeVariablePreset,
    reorderVariablePresets,
    generateId,
    getRecentUsage,
    addRecentUsage,
    getAllTags,
    createTag,
    renameTag,
    deleteTag,
  };
})();
} // end idempotency guard

// Ensure `Storage` is available as a global variable in the isolated world
// Using `var` so it survives re-injection and is accessible to other scripts
var Storage = window.PromptVaultStorage;
