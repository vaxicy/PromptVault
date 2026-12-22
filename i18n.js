/**
 * PromptVault i18n - Internationalization Support
 * Languages: zh (中文), en (English)
 * 产品定位：AI Prompt Manager（简单、轻量）
 */

// Idempotency guard: check window property (survives re-injection)
if (typeof window.PromptVaultI18n === 'undefined') {
  window.PromptVaultI18n = (() => {
  const translations = {
    zh: {
      // Header
      app_title: 'PromptVault',
      settings_title: '设置',
      toggle_theme: '切换主题',
      toggle_theme_dark: '切换为深色模式',
      toggle_theme_light: '切换为浅色模式',

      // Tabs
      tab_prompts: '提示词',
      tab_folders: '文件夹',
      tab_tags: '标签',
      tab_pinned: '置顶',
      tab_series: '系列',

      // Series (ordered prompt chains)
      series_new: '新建系列',
      series_edit_title: '编辑系列',
      series_name: '系列名称',
      series_steps_title: '步骤（按顺序使用，可拖动排序）',
      series_available_title: '添加提示词',
      series_empty_title: '还没有系列',
      series_empty_hint: '把按顺序使用的提示词串成一个系列，使用时一步一步带你完成',
      series_steps_unit: '步',
      series_play: '使用',
      series_edit: '编辑',
      series_delete: '删除系列',
      series_delete_confirm: '再点一次确认',
      series_add_step: '添加',
      series_remove_step: '从系列移除',
      series_no_prompts: '没有可添加的提示词了',
      series_no_steps: '还没有步骤，从下面挑几条提示词',
      series_play_progress: '步骤 {0}/{1}',
      series_play_prev: '上一步',
      series_play_insert: '插入',
      series_play_next: '下一步',
      series_play_done: '完成',
      series_play_note_inserted: '已插入当前页面，发送后点「下一步」',
      series_play_finished: '系列已完成',
      label_series: '所属系列',
      series_none: '不加入系列',
      series_step_hidden: '这条提示词当前不在列表里（可能被搜索或文件夹筛选隐藏）',
      toast_series_saved: '系列已保存',
      toast_series_deleted: '系列已删除',
      toast_series_need_name: '请先给系列起个名字',
      toast_series_empty: '这个系列还没有步骤',
      toast_series_step_inserted: '第 {0} 步已插入',
      series_rename_hint: '点击改名',
      series_step_label: '步骤 {0}',
      series_drag_hint: '拖到卡片上/下边缘单独成一步，拖到中间则并入这一步（二选一）',
      series_search_placeholder: '搜索提示词…',
      series_create_prompt: '＋ 新建',
      series_no_match: '没有匹配的提示词',
      series_available_meta: '共 {0} 条 · {1} 条已在系列里',
      series_run_add: '＋ 执行列表',
      series_run_added: '✓ 执行列表',
      series_run_hint: '加入执行列表后，才会出现在网页里的执行面板',
      scratch_btn: '临时',
      scratch_title: '临时执行',
      scratch_list_label: '清单',
      scratch_hint: '按顺序插入并发送，不会保存成系列，跑完自动清空',
      scratch_add_row: '＋ 添加一条',
      scratch_pick: '从库里挑',
      scratch_picker_title: '从提示词库添加',
      scratch_picker_done: '完成',
      scratch_search_placeholder: '搜索提示词…',
      scratch_row_placeholder: '这一条要发的内容…（不解析变量）',
      scratch_lib_tag: '库里',
      scratch_picked: '已加入',
      scratch_add_item: '加入',
      scratch_empty_new: '还没有内容：点「＋ 添加一条」直接写，或「从库里挑」',
      scratch_move_up: '上移',
      scratch_duplicate: '复制这一条',
      scratch_move_down: '下移',
      scratch_missing_prompt: '（提示词已删除）',
      scratch_nothing: '先加几条再执行',
      scratch_started: '已在当前页面开始执行',
      scratch_unreachable: '当前页面没法执行，刷新一下页面再试',
      scratch_panel_off: '网页执行面板已关闭，可在「设置 → 自动化」里打开',
      scratch_busy: '当前页面正在执行中，先停止再试',
      series_choose_one: '{0} 选 1',
      series_count_with_alts: '{0} 步 · {1} 条',
      series_play_choose: '这一步有 {0} 个版本，选一个',
      series_cross_folders: '跨 {0} 个文件夹',
      undo_op_delete_series: '删除系列',
      btn_batch_series: '加入系列',
      batch_add_to_series: '加入系列',
      batch_series_hint: '选一个系列，勾选的提示词会按当前顺序追加成它的步骤',
      batch_series_added: '{0} 条已加入系列',

      // Section headings
      heading_all_prompts: '所有提示词',
      heading_folders: '文件夹',
      heading_tags: '标签',
      heading_pinned: '置顶',

      // Search
      search_placeholder: '搜索提示词...',
      tag_search_placeholder: '搜索标签...',
      tag_usage_count: '{0} 个提示词',

      // Buttons
      btn_new_prompt: '新建提示词',
      btn_new_folder: '新建文件夹',
      btn_new_tag: '新增标签',
      btn_import: '导入',
      btn_export: '导出',
      btn_save: '保存',
      btn_cancel: '取消',
      btn_confirm: '确认',
      btn_copy: '复制到剪贴板',
      btn_insert: '插入页面',
      btn_clear_data: '清除所有数据',
      btn_use: '使用',
      btn_edit: '编辑',
      btn_pin: '置顶',
      btn_delete: '删除',
      btn_rename_tag: '重命名',
      btn_close: '关闭',
      card_click_to_copy: '点击复制',
      card_copied: '已复制',
      card_has_variables: '含变量',
      variable_fill_title: '填写变量',
      variable_fill_hint: '填入内容后插入，留空的变量会被移除',
      variable_input_placeholder: '在此输入...',
      variable_confirm: '插入',
      variable_fill_hint_copy: '填完变量后复制到剪贴板，留空的变量会被移除',
      variable_confirm_copy: '复制',
      variable_presets_hint: '点击关键词一键填入，拖动能调整顺序；关键词只属于当前提示词，可随时增删改',
      variable_preset_fill: '一键填入',
      variable_preset_add: '+ 添加关键词',
      variable_preset_blank: '（留空）',
      variable_preset_blank_tip: '留空：填入后这个变量会被移除',
      variable_preset_update: '更新',
      variable_preset_update_tip: '把输入框里的内容存回这个关键词',
      variable_preset_delete: '删除关键词',
      toast_preset_added: '关键词已添加',
      toast_preset_updated: '关键词已更新',
      toast_preset_deleted: '关键词已删除',
      toast_preset_exists: '该关键词已存在',
      toast_preset_invalid: '请先输入内容',
      toast_preset_missing: '关键词不存在，可能已被删除',
      toast_preset_failed: '关键词操作失败',
      editor_variables_detected: '检测到 {0} 个变量：{1}',
      settings_variables: '变量设置',
      settings_variables_desc: '用 {{变量}} 把提示词变成可复用的模板',
      settings_automation: '自动化',
      settings_auto_panel: '在网页右下角显示执行面板',
      settings_auto_panel_hint: '关闭后不再注入圆球，Alt+Shift+S 也不会打开',
      settings_auto_send_panel: '自动发送',
      settings_auto_wait_panel: '等回复完成再自动进入下一步',
      settings_auto_send_panel_hint: 'ChatGPT 和 Gemini 会替你点发送；其它站点由你自己按',
      settings_auto_wait_panel_hint: '所有站点都生效',
      settings_auto_clear: '临时清单执行完自动清空',
      settings_auto_inc: '点「＋」复制时数字自动 +1',
      settings_scratch_count: '在面板里显示清单条数',
      settings_scratch_autosave: '临时清单自动保存',
      settings_remove_after_insert: '插入单条后自动从清单移除',
      settings_remove_after_insert_hint: '点条目上的插入按钮后，这一行就从清单里消失',
      settings_scratch_autosave_hint: '开：边写边存，返回即保存；关：只有点「保存」才写库，返回等于放弃',
      settings_scratch_count_hint: '关掉后只显示清单名字，例如「出图清单」而不是「出图清单 · 3」',
      settings_auto_inc_hint: '例：给我255的 → 给我256的；没有数字就原样复制',
      settings_auto_clear_hint: '关闭后会保留清单，方便再跑一次',
      settings_step_timeout: '每步最长等待',
      settings_inject_mode: '执行面板显示范围',
      settings_inject_all: '所有网站',
      settings_inject_chatgpt: '仅 ChatGPT',
      settings_inject_gemini: '仅 Gemini',
      settings_inject_supported: '仅 ChatGPT 和 Gemini',
      settings_inject_hint: '选「仅 …」时，面板只在对应网站显示；其它网站插入与复制仍然可用',
      settings_step_3: '3 分钟',
      settings_step_5: '5 分钟',
      settings_step_10: '10 分钟',
      settings_context_hint: '若面板点击后没有反应，刷新当前页面即可（扩展更新后需要刷新一次）',
      settings_automation_note: 'ChatGPT 和 Gemini 上可以全自动：插入 → 发送 → 等回复 → 下一条，不用你动手。其它站点每一步需要你按一次发送，它会在回复结束后自动把下一条放进输入框。',
      series_new_btn: '新建',
      btn_variable_guide: '使用教程',
      btn_variable_sample: '创建示例',
      btn_copy_short: '复制',
      btn_got_it: '知道了',
      variable_guide_title: '变量使用教程',
      variable_guide_intro: '变量让你的提示词变成可复用的模板：结构固定，只换几个词。',
      variable_guide_syntax_title: '语法',
      variable_guide_syntax_desc: '用两对花括号包住变量名，变量名可以是中文。',
      variable_guide_syntax_code: '{{变量名}}',
      variable_guide_example_code: '请帮我写一篇关于 {{主题}} 的文章。\n字数约 {{字数}} 字，\n语气要 {{语气}}。',
      variable_guide_example_title: '完整示例',
      variable_guide_steps_title: '使用步骤',
      variable_guide_step1: '新建提示词，在内容里写上 {{主题}} 这样的占位符',
      variable_guide_step2: '保存后，卡片上会出现「含变量」标签',
      variable_guide_step3: '点击复制或插入，会弹出填空框，填完自动替换',
      variable_guide_notes_title: '注意事项',
      variable_guide_note1: '留空的变量会被移除，不会把 {{}} 原样插进去',
      variable_guide_note2: '填过的值会自动记住，下次打开时预填',
      variable_guide_note3: '扩展弹窗和右键菜单两处都支持',
      variable_guide_note4: '常用值可以存成关键词，下次一键填入',
      variable_sample_title: '文章生成模板（示例）',
      variable_sample_content: '请帮我写一篇关于 {{主题}} 的文章。\n字数约 {{字数}} 字，\n语气要 {{语气}}。',
      toast_sample_created: '已创建示例提示词',

      // Labels
      label_title: '提示词名称',
      label_content: '提示词内容',
      label_folder: '文件夹',
      label_tags: '标签',
      untitled: '未命名',
      export_generated_at: '导出时间',
      export_format_json: 'JSON',
      export_format_json_desc: '完整备份',
      export_format_md: 'Markdown',
      export_format_md_desc: '适合 Notion / 语雀',
      export_format_csv: 'CSV',
      export_format_csv_desc: '适合 Excel',
      export_format_txt: '纯文本',
      export_format_txt_desc: '简单可读',
      label_tag_name: '标签名称',
      label_name: '名称',
      label_color: '颜色',
      custom_color: '自定义颜色',
      label_dark_mode: '深色模式',
      label_default_folder: '默认文件夹',
      label_language: '语言',

      // Placeholders
      placeholder_title: '输入提示词名称...',
      placeholder_content: '输入提示词内容...',
      placeholder_folder_name: '输入文件夹名称...',
      placeholder_tag_name: '输入标签名称...',

      // Empty states
      empty_no_prompts: '暂无提示词',
      empty_prompts_hint: '创建你的第一个提示词开始使用',
      empty_no_search_results: '没有找到匹配的提示词',
      empty_search_hint: '试试更短的关键词，或使用 folder: 精准筛选',
      empty_no_filtered_prompts: '当前筛选下没有提示词',
      empty_filter_hint: '返回全部提示词或换一个文件夹',
      empty_no_tags: '暂无标签',
      empty_tags_hint: '点击新增标签，或在提示词里添加标签',
      empty_action_new_prompt: '新建提示词',
      empty_action_clear_search: '清空搜索',
      empty_action_view_all: '查看全部提示词',
      search_results_count: '找到 {0} 个结果',
      filter_search: '搜索',
      filter_folder: '文件夹',
      clear_filter: '清除筛选',
      search_syntax_tip: '支持按关键词、文件夹搜索',
      empty_shortcut_hint: '提示',

      // Shortcut
      shortcut_label: '快捷键',
      shortcut_title: '快捷键',
      shortcut_windows: 'Windows',
      shortcut_mac: 'Mac',
      shortcut_copy: '复制',
      shortcut_copy_tooltip: '复制快捷键',
      shortcut_toast_title: '快捷键已启用',
      shortcut_toast_body: '以后在任何网页按：',

      // Welcome
      welcome_title: '欢迎使用 PromptVault',
      welcome_subtitle: '保存、整理并快速复用你的 AI 提示词',
      welcome_hint: '点击工具栏图标打开，也可以按 Alt+Shift+P',
      welcome_features: '变量一键填入 · 系列逐步使用 · 数据只存本地',
      welcome_any_page: '任何网页输入框',
      welcome_later: '稍后查看',
      welcome_get_started: '开始体验',
      empty_no_pinned: '暂无置顶',
      empty_pinned_hint: '将提示词置顶后显示在这里',

      // Modal titles
      modal_new_prompt: '新建提示词',
      modal_edit_prompt: '编辑提示词',
      modal_new_folder: '新建文件夹',
      modal_edit_folder: '编辑文件夹',
      modal_settings: '设置',
      modal_confirm: '确认',

      // Confirm dialogs
      confirm_delete_prompt: '删除提示词',
      confirm_delete_prompt_msg: '确定要删除这个提示词吗？此操作不可撤销。',
      confirm_delete_folder: '删除文件夹',
      confirm_delete_folder_msg: '确定要删除这个文件夹吗？其中的提示词将移至"默认"。',
      confirm_clear_data: '清除所有数据',
      confirm_clear_data_msg: '确定要删除所有数据吗？此操作不可撤销。',
      confirm_delete_tag: '删除标签',
      confirm_delete_tag_msg: '确定要从所有提示词中删除标签“{0}”吗？',
      prompt_new_tag: '新增标签',
      prompt_rename_tag: '重命名标签',

      // Toast messages
      toast_saved: '保存成功！',
      toast_updated: '更新成功！',
      toast_deleted: '已删除',
      toast_created: '创建成功',
      toast_folder_created: '文件夹已创建',
      toast_folder_updated: '文件夹已更新',
      toast_copied: '已复制到剪贴板！',
      toast_inserted: '已插入页面！',
      toast_exported: '数据已导出！',
      toast_imported: '数据已导入！',
      toast_cleared: '所有数据已清除',
      toast_error_folder_name: '请输入文件夹名称',
      toast_error_invalid_json: '无效的 JSON 文件',
      toast_error_no_input: '未找到输入框',
      toast_error_cannot_insert: '无法插入到此页面',
      toast_paypal_coming_soon: 'PayPal 支持入口即将开放',
      toast_error_empty_fields: '标题和内容不能为空',
      editor_char_count: '{0} 字',
      editor_save_hint: 'Ctrl + Enter 保存',
      confirm_discard_title: '放弃编辑？',
      confirm_discard_msg: '有未保存的修改，关闭后将丢失。确定要放弃吗？',
      label_enable_trash: '启用回收站',
      settings_enable_trash_hint: '删除的提示词先进入回收站，可随时还原；关闭后删除即永久删除',
      btn_open_trash: '回收站',
      trash_title: '回收站',
      trash_empty: '回收站是空的',
      trash_empty_hint: '删除的提示词会出现在这里，可随时还原',
      btn_restore: '还原',
      btn_hide: '隐藏',
      empty_no_hidden: '还没有隐藏的提示词',
      btn_undo: '撤销',
      btn_batch_hide: '隐藏',
      toast_prompt_hidden: '已隐藏，可在「已隐藏」里找回',
      toast_prompt_restored: '已恢复显示',
      toast_batch_hidden: '已隐藏 {0} 条',
      hidden_chip: '已隐藏的提示词',
      btn_delete_forever: '彻底删除',
      btn_empty_trash: '清空回收站',
      confirm_delete_prompt_msg_trash: '确定要删除这个提示词吗？删除后会进入回收站，可随时还原。',
      confirm_disable_trash_title: '关闭回收站？',
      confirm_disable_trash_msg: '回收站里还有 {0} 个提示词，关闭将永久删除它们，且无法恢复。确定要关闭吗？',
      confirm_empty_trash_title: '清空回收站？',
      confirm_empty_trash_msg: '将永久删除回收站里的 {0} 个提示词，无法恢复。确定要清空吗？',
      toast_moved_to_trash: '已移入回收站',
      toast_moved_to_folder: '已移动到该文件夹',
      toast_restored: '已还原',
      toast_deleted_forever: '已彻底删除',
      toast_trash_emptied: '回收站已清空',
      toast_error_tag_name: '请输入标签名称',
      toast_tag_created: '标签已新增',
      toast_tag_renamed: '标签已重命名',
      toast_tag_deleted: '标签已删除',

      // Notification
      notif_no_active_input: '未找到活动输入框',
      notif_no_input_found: '此页面上未找到文本输入框',
      notif_prompt_saved: '提示词已保存！',

      // Context menu
      ctx_save_as_prompt: '保存为提示词',

      // Folder default
      folder_uncategorized: '默认',

      // Language options
      lang_zh: '中文',
      lang_en: 'English',

      // Data management
      data_management: '数据管理',
      settings_preferences: '偏好设置',
      settings_data_management_hint: '导入会合并数据；清除会删除所有提示词和文件夹',
      settings_support: '感谢支持',
      settings_support_intro_short: '❤️ 如果 PromptVault 对你有帮助，欢迎支持开发者继续维护优化。',
      settings_support_contact_hint: '联系开发者：',
      settings_wechat_reward: '微信赞赏码',
      settings_wechat_reward_hint: '国内用户可以使用微信扫码支持。',
      settings_paypal_support: 'PayPal 支持',
      btn_import: '导入',
      btn_export: '导出',

      // Toast messages (used by insert / copy flows)
      toast_copied: '已复制到剪贴板！',
      toast_inserted: '已插入提示词',
      toast_no_input: '未找到输入框，请先点击输入框',
      toast_insert_failed: '插入失败，请手动复制',
      toast_fallback_copied: '无法插入，已复制到剪贴板',

      // Batch operations
      btn_batch: '批量',
      btn_batch_done: '完成',
      btn_batch_manage: '批量管理',
      btn_batch_move: '移动',
      btn_batch_cancel: '取消',
      batch_selected_count: '{0} 已选',
      batch_move_to_folder: '移动到...',
      batch_moved: '{0} 个提示词已移动',

      // Context menu
      ctx_save_as_prompt: '保存为提示词',
      ctx_pin: '置顶',
      default_prompt_title: '网页提示词',

      // Pinned tab heading
      heading_pinned_prompts: '置顶提示词',

      // Batch mode - select all
      btn_select_all: '全选',
      btn_deselect_all: '取消全选',

      // Settings
      label_show_badge: '显示角标',
      settings_show_badge_hint: '在扩展图标上显示提示词数量',
      back_to_all: '返回全部',
      btn_apply: '应用',
      toast_settings_applied: '设置已应用',
      // Recent usage
      recent_used: '最近使用',
      recent_used_empty: '暂无最近使用',
      recent_used_empty_hint: '使用提示词后会显示在这里',
      // Usage stats
      usage_stats: '使用 {0} 次 · {1}',
      // Relative time
      time_just_now: '刚刚',
      time_minutes_ago: '{0} 分钟前',
      time_hours_ago: '{0} 小时前',
      time_days_ago: '{0} 天前',
      time_weeks_ago: '{0} 周前',
      time_months_ago: '{0} 个月前',
      time_years_ago: '{0} 年前',
      // Sort options
      sort_smart: '智能',
      sort_updated: '更新',
      sort_created: '创建',
      sort_title: '标题 A-Z',
      sort_usage: '使用',
      sort_group_folder: '文件夹名称',
      sort_group_recent: '最近使用',
      sort_group_updated: '最近更新',
      sort_group_usage: '使用次数',
      sort_list_tooltip: '调整提示词排序',
      sort_group_tooltip: '调整文件夹和组内提示词排序',
      // Recent usage
      recent_clear: '清空',
      confirm_clear_recent: '清空最近使用',
      confirm_clear_recent_msg: '确定要清空所有最近使用记录吗？提示词本身不会被删除。',
      toast_cleared: '已清空',
      // View mode
      view_mode_list: '列表模式',
      view_mode_grouped: '分组模式',
      // Settings - display mode
      label_display_mode: '显示模式',
      display_mode_list: '列表',
      display_mode_grouped: '按文件夹分组',
      // Settings - show recent
      label_show_recent: '显示最近使用',
      settings_show_recent_hint: '在首页显示最近使用的提示词',
      // Settings - auto top after use
      settings_auto_top: '复制后置顶',
      settings_auto_top_hint: '复制提示词后自动置顶（任意排序模式下生效）',
      settings_insert_top: '插入后置顶',
      settings_insert_top_hint: '插入提示词后自动置顶（任意排序模式下生效）',
      // Settings - auto send after insert (ChatGPT)
      settings_auto_send: '插入后自动发送',
      settings_auto_send_hint: '插入提示词后自动点击发送按钮（ChatGPT 和 Gemini 生效）',
      // Settings - drag to reorder
      settings_drag_sort: '拖拽排序',
      settings_drag_sort_hint: '开启后所有排序模式都可拖拽调整顺序；关闭后仅「智能」可拖拽',
      // Undo (Ctrl/Cmd+Z and the delete toast button)
      toast_undo: '撤销',
      toast_undone: '已撤销',
      toast_nothing_to_undo: '没有可撤销的操作',
      toast_undo_failed: '撤销失败',
      undo_op_delete: '删除',
      undo_op_edit: '编辑',
      undo_op_move: '移动到文件夹',
      // Empty state onboarding
      empty_action_import: '导入数据',
      empty_action_shortcut: '在任意网页点插入按钮，就能把提示词送进输入框',
    },
    en: {
      // Header
      app_title: 'PromptVault',
      settings_title: 'Settings',
      toggle_theme: 'Toggle Theme',
      toggle_theme_dark: 'Switch to Dark Mode',
      toggle_theme_light: 'Switch to Light Mode',

      // Tabs
      tab_prompts: 'Prompts',
      tab_folders: 'Folders',
      tab_tags: 'Tags',
      tab_pinned: 'Pinned',
      tab_series: 'Series',

      // Series (ordered prompt chains)
      series_new: 'New series',
      series_edit_title: 'Edit series',
      series_name: 'Series name',
      series_steps_title: 'Steps (used in order, drag to reorder)',
      series_available_title: 'Add prompts',
      series_empty_title: 'No series yet',
      series_empty_hint: 'Chain the prompts you use in order — use them one at a time',
      series_steps_unit: 'steps',
      series_play: 'Use',
      series_edit: 'Edit',
      series_delete: 'Delete',
      series_delete_confirm: 'Click again',
      series_add_step: 'Add',
      series_remove_step: 'Remove from series',
      series_no_prompts: 'No more prompts to add',
      series_no_steps: 'No steps yet — pick a few prompts below',
      series_play_progress: 'Step {0} of {1}',
      series_play_prev: 'Back',
      series_play_insert: 'Insert',
      series_play_next: 'Next',
      series_play_done: 'Done',
      series_play_note_inserted: 'Inserted into the page — send it, then hit Next',
      series_play_finished: 'Series finished',
      label_series: 'Series',
      series_none: 'Not in a series',
      series_step_hidden: 'That prompt is hidden by the current search or folder filter',
      toast_series_saved: 'Series saved',
      toast_series_deleted: 'Series deleted',
      toast_series_need_name: 'Give the series a name first',
      toast_series_empty: 'This series has no steps yet',
      toast_series_step_inserted: 'Step {0} inserted',
      series_rename_hint: 'Click to rename',
      series_step_label: 'Step {0}',
      series_drag_hint: 'Drop on a card\'s top/bottom edge to add a separate step, drop in the middle to merge (pick one of them)',
      series_search_placeholder: 'Search prompts…',
      series_create_prompt: '+ New',
      series_no_match: 'No matching prompts',
      series_available_meta: '{0} available · {1} already in the series',
      series_run_add: '+ Run list',
      series_run_added: '✓ Run list',
      series_run_hint: 'Only series in the run list show up in the in-page panel',
      scratch_btn: 'Scratch',
      scratch_title: 'Scratch run',
      scratch_list_label: 'List',
      scratch_hint: 'Inserted and sent in order — nothing is saved, cleared when done',
      scratch_add_row: '+ Add a line',
      scratch_pick: 'Pick from library',
      scratch_picker_title: 'Add from library',
      scratch_picker_done: 'Done',
      scratch_search_placeholder: 'Search prompts…',
      scratch_row_placeholder: 'What this line should send… (variables are not parsed)',
      scratch_lib_tag: 'library',
      scratch_picked: 'Added',
      scratch_add_item: 'Add',
      scratch_empty_new: 'Nothing yet — press "+ Add a line", or "Pick from library"',
      scratch_move_up: 'Move up',
      scratch_duplicate: 'Duplicate this line',
      scratch_move_down: 'Move down',
      scratch_missing_prompt: '(prompt deleted)',
      scratch_nothing: 'Add something first',
      scratch_started: 'Started on this page',
      scratch_unreachable: 'Cannot run here — reload the page and try again',
      scratch_panel_off: 'The in-page panel is off — turn it on in Settings → Automation',
      scratch_busy: 'Something is already running on this page — stop it first',
      series_choose_one: 'Pick 1 of {0}',
      series_count_with_alts: '{0} steps · {1} prompts',
      series_play_choose: 'This step has {0} versions — pick one',
      series_cross_folders: 'Spans {0} folders',
      undo_op_delete_series: 'Delete series',
      btn_batch_series: 'Add to series',
      batch_add_to_series: 'Add to series',
      batch_series_hint: 'Pick a series — the selected prompts are appended as its next steps',
      batch_series_added: '{0} prompts added to the series',

      // Section headings
      heading_all_prompts: 'All Prompts',
      heading_folders: 'Folders',
      heading_tags: 'Tags',
      heading_pinned: 'Pinned',

      // Search
      search_placeholder: 'Search prompts...',
      tag_search_placeholder: 'Search tags...',
      tag_usage_count: '{0} prompts',

      // Buttons
      btn_new_prompt: 'New Prompt',
      btn_new_folder: 'New Folder',
      btn_new_tag: 'New Tag',
      btn_import: 'Import',
      btn_export: 'Export',
      btn_save: 'Save',
      btn_cancel: 'Cancel',
      btn_confirm: 'Confirm',
      btn_copy: 'Copy to Clipboard',
      btn_insert: 'Insert into Page',
      btn_clear_data: 'Clear All Data',
      btn_use: 'Use',
      btn_edit: 'Edit',
      btn_pin: 'Pin',
      btn_delete: 'Delete',
      btn_rename_tag: 'Rename',
      btn_close: 'Close',
      card_click_to_copy: 'Click to copy',
      card_copied: 'Copied',
      card_has_variables: 'Variables',
      variable_fill_title: 'Fill in Variables',
      variable_fill_hint: 'Fill in the values, blank ones will be removed',
      variable_input_placeholder: 'Type here...',
      variable_confirm: 'Insert',
      variable_fill_hint_copy: 'Fill in the values, then copy to clipboard; blank ones will be removed',
      variable_confirm_copy: 'Copy',
      variable_presets_hint: 'Click a keyword to fill it in, drag to reorder — keywords belong to this prompt',
      variable_preset_fill: 'Fill in with one click',
      variable_preset_add: '+ Add keyword',
      variable_preset_blank: '(blank)',
      variable_preset_blank_tip: 'Blank: filling this removes the variable',
      variable_preset_update: 'Update',
      variable_preset_update_tip: 'Save the input back to this keyword',
      variable_preset_delete: 'Delete keyword',
      toast_preset_added: 'Keyword added',
      toast_preset_updated: 'Keyword updated',
      toast_preset_deleted: 'Keyword deleted',
      toast_preset_exists: 'That keyword already exists',
      toast_preset_invalid: 'Type something first',
      toast_preset_missing: 'Keyword no longer exists',
      toast_preset_failed: 'Keyword action failed',
      editor_variables_detected: '{0} variables: {1}',
      settings_variables: 'Variable Settings',
      settings_variables_desc: 'Turn prompts into reusable templates with {{variables}}',
      settings_automation: 'Automation',
      settings_auto_panel: 'Show the run panel in the page',
      settings_auto_panel_hint: 'Turn off to stop injecting the ball; Alt+Shift+S no longer opens it',
      settings_auto_send_panel: 'Send automatically',
      settings_auto_wait_panel: 'Wait for the reply, then continue',
      settings_auto_send_panel_hint: 'ChatGPT and Gemini press send for you; elsewhere you press it',
      settings_auto_wait_panel_hint: 'Works on every site',
      settings_auto_clear: 'Clear the scratch list when it finishes',
      settings_auto_inc: 'Bump the number when duplicating with +',
      settings_scratch_count: 'Show the line count in the panel',
      settings_scratch_autosave: 'Save the scratch list automatically',
      settings_remove_after_insert: 'Remove a line after inserting it',
      settings_remove_after_insert_hint: 'The line disappears from the list once you insert it',
      settings_scratch_autosave_hint: 'On: saves as you type, Back keeps it. Off: only Save writes, Back discards',
      settings_scratch_count_hint: 'Off shows just the name — "Collage" instead of "Collage · 3"',
      settings_auto_inc_hint: '"give me 255" → "give me 256"; no number means a plain copy',
      settings_auto_clear_hint: 'Turn off to keep the list, so you can run it again',
      settings_step_timeout: 'Step timeout',
      settings_inject_mode: 'Where the panel appears',
      settings_inject_all: 'All sites',
      settings_inject_chatgpt: 'ChatGPT only',
      settings_inject_gemini: 'Gemini only',
      settings_inject_supported: 'ChatGPT and Gemini only',
      settings_inject_hint: 'With a site-only option, the panel appears only there; insert and copy still work elsewhere',
      settings_step_3: '3 minutes',
      settings_step_5: '5 minutes',
      settings_step_10: '10 minutes',
      settings_context_hint: 'If the panel stops responding, reload the page (needed after an extension update)',
      settings_automation_note: 'On ChatGPT and Gemini the whole series runs unattended. Elsewhere you press send once per step, and the next line is placed in the box when the reply ends.',
      series_new_btn: 'New',
      btn_variable_guide: 'Guide',
      btn_variable_sample: 'Create Sample',
      btn_copy_short: 'Copy',
      btn_got_it: 'Got it',
      variable_guide_title: 'Variable Guide',
      variable_guide_intro: 'Variables turn your prompt into a reusable template: fixed structure, only a few words change.',
      variable_guide_syntax_title: 'Syntax',
      variable_guide_syntax_desc: 'Wrap the variable name in double curly braces. Names can be in any language.',
      variable_guide_syntax_code: '{{variable}}',
      variable_guide_example_code: 'Please write an article about {{topic}}.\nAround {{length}} words,\nwith a {{tone}} tone.',
      variable_guide_example_title: 'Full Example',
      variable_guide_steps_title: 'How to Use',
      variable_guide_step1: 'Create a prompt and write placeholders like {{topic}} in the content',
      variable_guide_step2: 'After saving, the card shows a "Variables" badge',
      variable_guide_step3: 'Click copy or insert — a dialog appears, values replace the placeholders',
      variable_guide_notes_title: 'Notes',
      variable_guide_note1: 'Blank variables are removed — the {{}} will not be inserted as-is',
      variable_guide_note2: 'Values you enter are remembered and prefilled next time',
      variable_guide_note3: 'Works in the popup and the context menu',
      variable_guide_note4: 'Save frequent values as keywords and fill them with one click',
      variable_sample_title: 'Article Template (Sample)',
      variable_sample_content: 'Please write an article about {{topic}}.\nAround {{length}} words,\nwith a {{tone}} tone.',
      toast_sample_created: 'Sample prompt created',

      // Labels
      label_title: 'Prompt Name',
      label_content: 'Prompt Content',
      label_folder: 'Folder',
      label_tags: 'Tags',
      untitled: 'Untitled',
      export_generated_at: 'Exported at',
      export_format_json: 'JSON',
      export_format_json_desc: 'Full backup',
      export_format_md: 'Markdown',
      export_format_md_desc: 'For Notion',
      export_format_csv: 'CSV',
      export_format_csv_desc: 'For Excel',
      export_format_txt: 'Text',
      export_format_txt_desc: 'Plain and readable',
      label_tag_name: 'Tag name',
      label_name: 'Name',
      label_color: 'Color',
      custom_color: 'Custom color',
      label_dark_mode: 'Dark Mode',
      label_default_folder: 'Default Folder',
      label_language: 'Language',

      // Placeholders
      placeholder_title: 'Enter prompt name...',
      placeholder_content: 'Enter your prompt content...',
      placeholder_folder_name: 'Enter folder name...',
      placeholder_tag_name: 'Enter tag name...',

      // Empty states
      empty_no_prompts: 'No prompts yet',
      empty_prompts_hint: 'Create your first prompt to get started',
      empty_no_search_results: 'No matching prompts found',
      empty_search_hint: 'Try a shorter keyword, or use folder: filter',
      empty_no_filtered_prompts: 'No prompts in this filter',
      empty_filter_hint: 'Go back to all prompts or choose another folder',
      empty_no_tags: 'No tags yet',
      empty_tags_hint: 'Create a tag here, or add tags while editing prompts',
      empty_action_new_prompt: 'New Prompt',
      empty_action_clear_search: 'Clear Search',
      empty_action_view_all: 'View All Prompts',
      search_results_count: '{0} results found',
      filter_search: 'Search',
      filter_folder: 'Folder',
      clear_filter: 'Clear filter',
      search_syntax_tip: 'Search by keyword or folder',
      empty_shortcut_hint: 'Tip',

      // Shortcut
      shortcut_label: 'Shortcut',
      shortcut_title: 'Shortcut',
      shortcut_windows: 'Windows',
      shortcut_mac: 'Mac',
      shortcut_copy: 'Copy',
      shortcut_copy_tooltip: 'Copy shortcut',
      shortcut_toast_title: 'Shortcut enabled',
      shortcut_toast_body: 'Press on any page to open PromptVault: ',

      // Welcome
      welcome_title: 'Welcome to PromptVault',
      welcome_subtitle: 'Save, organize and reuse your AI prompts',
      welcome_hint: 'Click the toolbar icon, or press Alt+Shift+P',
      welcome_features: 'One-click variables · Step-by-step series · Everything stays local',
      welcome_any_page: 'Any webpage input',
      welcome_later: 'Maybe Later',
      welcome_get_started: 'Get Started',
      empty_no_pinned: 'No pinned prompts',
      empty_pinned_hint: 'Pin prompts for quick access',

      // Modal titles
      modal_new_prompt: 'New Prompt',
      modal_edit_prompt: 'Edit Prompt',
      modal_new_folder: 'New Folder',
      modal_edit_folder: 'Edit Folder',
      modal_settings: 'Settings',
      modal_confirm: 'Confirm',

      // Confirm dialogs
      confirm_delete_prompt: 'Delete Prompt',
      confirm_delete_prompt_msg: 'Are you sure you want to delete this prompt? This action cannot be undone.',
      confirm_delete_folder: 'Delete Folder',
      confirm_delete_folder_msg: 'Are you sure you want to delete this folder? Prompts will be moved to Default.',
      confirm_clear_data: 'Clear All Data',
      confirm_clear_data_msg: 'Are you sure you want to delete ALL data? This cannot be undone.',
      confirm_delete_tag: 'Delete Tag',
      confirm_delete_tag_msg: 'Remove tag "{0}" from every prompt?',
      prompt_new_tag: 'New tag',
      prompt_rename_tag: 'Rename tag',

      // Toast messages
      toast_saved: 'Prompt saved!',
      toast_updated: 'Prompt updated!',
      toast_deleted: 'Deleted',
      toast_created: 'Prompt created!',
      toast_folder_created: 'Folder created',
      toast_folder_updated: 'Folder updated',
      toast_copied: 'Copied to clipboard!',
      toast_inserted: 'Inserted into page!',
      toast_exported: 'Data exported!',
      toast_imported: 'Data imported!',
      toast_cleared: 'All data cleared',
      toast_error_folder_name: 'Please enter a folder name',
      toast_error_invalid_json: 'Invalid JSON file',
      toast_error_no_input: 'No active input found',
      toast_error_cannot_insert: 'Cannot insert into this page',
      toast_paypal_coming_soon: 'PayPal support is coming soon',
      toast_error_empty_fields: 'Title and content cannot be empty',
      editor_char_count: '{0} chars',
      editor_save_hint: 'Ctrl + Enter to save',
      confirm_discard_title: 'Discard changes?',
      confirm_discard_msg: 'You have unsaved edits. Closing will lose them. Discard anyway?',
      label_enable_trash: 'Enable Trash',
      settings_enable_trash_hint: 'Deleted prompts go to the trash and can be restored; when off, deleting is permanent',
      btn_open_trash: 'Trash',
      trash_title: 'Trash',
      trash_empty: 'Trash is empty',
      trash_empty_hint: 'Deleted prompts will appear here and can be restored anytime',
      btn_restore: 'Restore',
      btn_hide: 'Hide',
      empty_no_hidden: 'No hidden prompts yet',
      btn_undo: 'Undo',
      btn_batch_hide: 'Hide',
      toast_prompt_hidden: 'Hidden — find it under "Hidden"',
      toast_prompt_restored: 'Shown again',
      toast_batch_hidden: 'Hid {0} prompts',
      hidden_chip: 'Hidden prompts',
      btn_delete_forever: 'Delete Forever',
      btn_empty_trash: 'Empty Trash',
      confirm_delete_prompt_msg_trash: 'Delete this prompt? It will move to the trash and can be restored anytime.',
      confirm_disable_trash_title: 'Turn off trash?',
      confirm_disable_trash_msg: 'There are {0} prompts in the trash. Turning this off deletes them permanently and they cannot be recovered. Continue?',
      confirm_empty_trash_title: 'Empty trash?',
      confirm_empty_trash_msg: 'This permanently deletes {0} prompts in the trash. This cannot be undone. Continue?',
      toast_moved_to_trash: 'Moved to trash',
      toast_moved_to_folder: 'Moved to that folder',
      toast_restored: 'Restored',
      toast_deleted_forever: 'Permanently deleted',
      toast_trash_emptied: 'Trash emptied',
      toast_error_tag_name: 'Please enter a tag name',
      toast_tag_created: 'Tag created',
      toast_tag_renamed: 'Tag renamed',
      toast_tag_deleted: 'Tag deleted',

      // Notification
      notif_no_active_input: 'No active input found',
      notif_no_input_found: 'No text input found on this page',
      notif_prompt_saved: 'Prompt saved!',

      // Context menu
      ctx_save_as_prompt: 'Save as Prompt',

      // Folder default
      folder_uncategorized: 'Default',

      // Language options
      lang_zh: '中文',
      lang_en: 'English',

      // Data management
      data_management: 'Data Management',
      settings_preferences: 'Preferences',
      settings_data_management_hint: 'Import merges data; clear deletes all prompts and folders',
      settings_support: 'Thanks for Your Support',
      settings_support_intro_short: '❤️ If PromptVault helps you, consider supporting the developer to keep it maintained.',
      settings_support_contact_hint: 'Contact the developer:',
      settings_wechat_reward: 'WeChat Reward Code',
      settings_wechat_reward_hint: 'Users in China can scan with WeChat to support development.',
      settings_paypal_support: 'Support via PayPal',
      btn_import: 'Import',
      btn_export: 'Export',

      // Toast messages (used by insert / copy flows)
      toast_copied: 'Copied to clipboard!',
      toast_inserted: 'Prompt inserted',
      toast_no_input: 'No input found. Click the input box first.',
      toast_insert_failed: 'Insert failed. Please copy manually.',
      toast_fallback_copied: 'Cannot insert, copied to clipboard instead.',

      // Batch operations
      btn_batch: 'Batch',
      btn_batch_done: 'Done',
      btn_batch_manage: 'Batch Manage',
      btn_batch_move: 'Move',
      btn_batch_cancel: 'Cancel',
      batch_selected_count: '{0} selected',
      batch_move_to_folder: 'Move to...',
      batch_moved: '{0} prompts moved',

      // Context menu
      ctx_save_as_prompt: 'Save as Prompt',
      ctx_pin: 'Pin',
      default_prompt_title: 'Web Prompt',

      // Pinned tab heading
      heading_pinned_prompts: 'Pinned Prompts',

      // Batch mode - select all
      btn_select_all: 'Select All',
      btn_deselect_all: 'Deselect All',

      // Settings
      label_show_badge: 'Show Badge',
      settings_show_badge_hint: 'Show prompt count on extension icon',
      back_to_all: 'Back to all',
      btn_apply: 'Apply',
      toast_settings_applied: 'Settings applied',
      // Recent usage
      recent_used: 'Recent',
      recent_used_empty: 'No recent usage',
      recent_used_empty_hint: 'Prompts you use will appear here',
      // Usage stats
      usage_stats: 'Used {0} times · {1}',
      // Relative time
      time_just_now: 'Just now',
      time_minutes_ago: '{0} minutes ago',
      time_hours_ago: '{0} hours ago',
      time_days_ago: '{0} days ago',
      time_weeks_ago: '{0} weeks ago',
      time_months_ago: '{0} months ago',
      time_years_ago: '{0} years ago',
      // Sort options
      sort_smart: 'Smart',
      sort_updated: 'Updated',
      sort_created: 'Created',
      sort_title: 'Title A-Z',
      sort_usage: 'Usage',
      sort_group_folder: 'Folder Name',
      sort_group_recent: 'Recently Used',
      sort_group_updated: 'Recently Updated',
      sort_group_usage: 'Usage Count',
      sort_list_tooltip: 'Sort prompts',
      sort_group_tooltip: 'Sort folders and prompts inside each group',
      // Recent usage
      recent_clear: 'Clear',
      confirm_clear_recent: 'Clear recent usage',
      confirm_clear_recent_msg: 'Are you sure you want to clear all recent usage records? Prompts themselves will not be deleted.',
      toast_cleared: 'Cleared',
      // View mode
      view_mode_list: 'List mode',
      view_mode_grouped: 'Grouped mode',
      // Settings - display mode
      label_display_mode: 'Display Mode',
      display_mode_list: 'List',
      display_mode_grouped: 'Group by Folder',
      // Settings - show recent
      label_show_recent: 'Show Recent Usage',
      settings_show_recent_hint: 'Show recently used prompts on home page',
      // Settings - auto top after use
      settings_auto_top: 'Auto Top After Copy',
      settings_auto_top_hint: 'Automatically pin to top after copying (works in smart sort mode)',
      settings_insert_top: 'Auto Top After Insert',
      settings_insert_top_hint: 'Automatically pin to top after inserting (works in every sort mode)',
      // Settings - auto send after insert (ChatGPT)
      settings_auto_send: 'Auto Send After Insert',
      settings_auto_send_hint: 'Automatically click send after inserting (ChatGPT and Gemini)',
      // Settings - drag to reorder
      settings_drag_sort: 'Drag to Reorder',
      settings_drag_sort_hint: 'Let every sort mode be reordered by dragging. When off, only Smart allows dragging.',
      // Undo (Ctrl/Cmd+Z and the delete toast button)
      toast_undo: 'Undo',
      toast_undone: 'Undone',
      toast_nothing_to_undo: 'Nothing to undo',
      toast_undo_failed: 'Undo failed',
      undo_op_delete: 'Delete',
      undo_op_edit: 'Edit',
      undo_op_move: 'Move to folder',
      // Empty state onboarding
      empty_action_import: 'Import',
      empty_action_shortcut: 'Hit insert on any page to drop a prompt into the input',
    },
  };

  let currentLocale = 'zh'; // default

  /**
   * Detect browser/system language
   */
  function detectLocale() {
    try {
      const lang = (navigator.language || navigator.userLanguage || 'zh').toLowerCase();
      if (lang.startsWith('zh')) return 'zh';
      return 'en';
    } catch (e) {
      return 'zh';
    }
  }

  /**
   * Get translation by key (supports {0}, {1}... placeholders)
   */
  function t(key, ...args) {
    let text = (translations[currentLocale] && translations[currentLocale][key]) || key;
    if (args.length > 0) {
      args.forEach((arg, i) => {
        text = text.replace(new RegExp('\\{' + i + '\\}', 'g'), arg);
      });
    }
    return text;
  }

  /**
   * Set current locale and persist to storage
   */
  async function setLocale(locale) {
    currentLocale = locale;
    try {
      const data = await chrome.storage.local.get('promptvault_data');
      const store = data.promptvault_data || {};
      if (!store.settings) store.settings = {};
      store.settings.locale = locale;
      await chrome.storage.local.set({ promptvault_data: store });
    } catch (e) {
      console.warn('i18n: failed to persist locale', e);
    }
  }

  /**
   * Load locale from storage, fallback to auto-detect
   */
  async function loadLocale() {
    try {
      const data = await chrome.storage.local.get('promptvault_data');
      const store = data.promptvault_data;
      if (store && store.settings && store.settings.locale) {
        currentLocale = store.settings.locale;
      } else {
        currentLocale = detectLocale();
      }
    } catch (e) {
      currentLocale = detectLocale();
    }
  }

  /**
   * Get current locale
   */
  function getLocale() {
    return currentLocale;
  }

  return {
    t,
    setLocale,
    loadLocale,
    getLocale,
    detectLocale,
  };
})();
} // end idempotency guard

// Ensure `i18n` is available as a global variable in the isolated world
// Using `var` so it survives re-injection and is accessible to other scripts
var i18n = window.PromptVaultI18n;
