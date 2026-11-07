# PromptVault - AI 提示词管理助手

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/hofmefncklehaakcdolknkddodnklckc?label=Chrome%20Web%20Store&logo=google-chrome&logoColor=white)](https://chromewebstore.google.com/detail/promptvault-ai%E6%8F%90%E7%A4%BA%E8%AF%8D%E7%AE%A1%E7%90%86%E5%8A%A9%E6%89%8B/hofmefncklehaakcdolknkddodnklckc)
[![License: CC BY-NC-SA 4.0](https://img.shields.io/badge/License-CC%20BY--NC--SA%204.0-lightgrey.svg)](https://creativecommons.org/licenses/by-nc-sa/4.0/)

> 保存、整理和快速访问你的 AI 提示词 | Save, organize, and quickly access your AI prompts

**PromptVault** 是一款轻量级的 Chrome 扩展，帮助你高效管理 AI 提示词（Prompts）。支持文件夹/标签分类、搜索筛选、一键复制/插入到网页、导入导出等功能。兼容 ChatGPT、Claude、Gemini 等主流 AI 平台。

---

## 📦 安装

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-4285F4?style=for-the-badge&logo=google-chrome&logoColor=white)](https://chromewebstore.google.com/detail/promptvault-ai%E6%8F%90%E7%A4%BA%E8%AF%8D%E7%AE%A1%E7%90%86%E5%8A%A9%E6%89%8B/hofmefncklehaakcdolknkddodnklckc)

从 Chrome 网上应用商店安装（推荐），或下载源码以开发者模式加载。

---

## ✨ 功能特色

### 📝 提示词管理
| 功能 | 说明 |
|------|------|
| **创建/编辑/删除** | 完整的 CRUD，支持标题、内容、文件夹、标签 |
| **复制** | 点击卡片一键复制到剪贴板 |
| **插入网页** | 将提示词直接插入到 ChatGPT、Claude 等页面的输入框（弹窗里点插入按钮） |
| **插入后自动发送** | 在 ChatGPT 插入提示词后自动点击发送按钮（默认关闭，可在设置开启） |
| **变量模板** | 内容中写 `{{变量}}`，插入时按提示填值，固定结构一键复用 |
| **关键词一键填入** | 把常用值存成关键词，填变量时点一下即填入；关键词属于该条提示词，可随时添加、更新、删除 |
| **系列使用** | 把按顺序使用的提示词串成系列，一步一步插入，发完一条再走下一步 |
| **置顶** | 常用提示词置顶，优先展示 |

### 🧩 变量与关键词
- 在内容里写 `{{主题}}` 这样的占位符，保存后卡片会显示「含变量」
- 复制或插入时弹出填空框，填完自动替换；留空的变量会被移除
- 填过的值会按提示词分别记住，下次自动预填；同名变量在不同提示词里互不影响
- **常用值可存成关键词**：点关键词一键填入，也可随时添加 / 更新 / 删除，数量不限（多了弹窗内滚动）
- **关键词存在提示词上**：每条提示词各有一套，同名变量在不同提示词里互不影响

### 🔗 系列（连续使用）
- 把几条按顺序使用的提示词串成一个系列，顺序就是使用顺序，可拖拽调整
- **同一步可以有多个版本（分支）**：比如第 2 步既可以用「批量生成 pin」也可以用「生成拼图」，连播到这一步时选一个即可；在编辑弹窗里把一条提示词拖到某一步上，它就变成那一步的替代版本
- **列表里会自动连成一块**（左侧一条竖线 + 首卡标「系列名 1/4」），一眼看出这是一个流程
- **整组一起置顶**：复制或插入系列里的任意一条，整个系列会整体排到最前，组内顺序始终按系列走；图钉置顶、拖拽排序同样按整组处理
- 点「使用」开始：当前这一步可以**复制**或**插入**到网页，处理完点「下一步」；需要回去改就用「上一步」
- 每一步照常支持变量填空、关键词一键填入；使用次数与自动置顶同样生效
- **搜索系列名**（含拼音首字母）会把整个系列拉进结果里，不看文件夹筛选
- 卡片上的系列徽标点一下跳到系列页，系列里的步骤点一下跳回卡片
- **批量加入**：批量管理里勾选多条 → 「加入系列」，可直接追加到已有系列或当场新建
- **改名 / 撤销**：系列页里点系列名即可就地改名；删除系列可按 `Ctrl+Z` 撤销
- 系列卡片会标出所属文件夹，跨文件夹时提示「跨 N 个文件夹」（这种系列在分组列表里不会相连）
- 一条提示词只属于一个系列（可在编辑提示词的「所属系列」里切换）；系列与文件夹、标签互不影响

### 📂 文件夹管理
- 创建/编辑/删除文件夹，支持 8 种预设颜色 + 自定义颜色
- 按文件夹筛选提示词
- 支持批量移动提示词到指定文件夹

### 🏷️ 标签管理
- 在提示词中添加多个标签，灵活分类
- 标签管理器：搜索、重命名、删除标签
- 点击标签快速筛选该标签下的所有提示词

### 🔍 搜索与筛选
- **实时搜索**（300ms 防抖）
- **高级搜索语法**：
  - `folder:xxx` — 按文件夹搜索
  - `tag:xxx` — 按标签搜索
  - `title:xxx` — 仅搜索标题
  - `is:pinned` / `is:unpinned` — 按置顶状态筛选
- 搜索结果关键词高亮
- 多种排序方式：智能排序、更新时间、创建时间、名称 A-Z、使用次数

### 📊 数据管理
- **导出**：JSON / Markdown / CSV / TXT 四种格式
- **导入**：从 JSON 文件导入（合并策略）
- **回收站**：可选开启，删除的提示词可随时还原
- **最近使用**：显示最近使用的提示词
- **使用统计**：记录每条提示词的使用次数和最后使用时间

### ⚡ 页面内插入面板（自动跑完整个系列）
- 任意网页右下角有一个圆球（可拖动），点开就是**执行列表**；也可以按 `Alt+Shift+S`
- 只有**加入执行列表**的系列才会出现在面板里：在扩展「系列」页的卡片上点「＋ 执行列表」（再点一次移出）
- 选一个系列 → 「开始执行」：自动插入第 1 步 → 发送 → **等回复生成完** → 自动插入第 2 步 … 直到走完
- 面板里可以随时 **暂停 / 继续 / 停止**；关掉面板不会中断执行
- **暂停**后再继续 = 从暂停处接着跑；**停止** = 结束本次，再点开始会从头重跑
- 等回复时可以点「**立即下一步**」跳过等待；结束后面板出现「返回」，能回到列表再跑一次
- 面板里点临时清单的某一条 → 查看完整内容（手写的可以直接改）
- 自动发送只在 ChatGPT 上默认开启；其它站点是「插入后你自己点发送，回复完自动进入下一步」
- **判定「回复完成」看 ChatGPT 输入框那个按钮**：生成中它会变成「停止」，变回「发送」就立刻发下一条（比猜文字安静更准）
- 每步最多等 3 分钟（生成图片这类慢任务也够用），超时会停下并提示

### 🧪 临时执行（只用一次，不保存）
- 扩展「系列」页右上角点「**临时**」：`＋ 添加一条` 直接写这一条要发的内容，`↑ ↓` 调顺序
- 想复用已有提示词就点「**从库里挑**」：另开一个带搜索的弹窗，挑中的会以「库里」标记加入
- 网页圆球面板里同样有「**＋ 临时**」，可以就地写/改每一条，不用回弹窗
- 这个名字都没有的清单**不会保存成系列**，跑完自动清空；停止或失败则保留，方便重跑
- 手写的内容**原样发送**，不解析 `{{变量}}`
- 列表变长时自动滚动，滚动条是自绘的细条：平时隐藏，滚动时出现，1.2 秒后淡出

### 🖱️ 右键菜单
- **保存为提示词**：选中网页文本，右键保存

### ⚙️ 设置
| 设置项 | 说明 |
|--------|------|
| 默认文件夹 | 新建提示词的默认文件夹 |
| 语言 | 中文 / English（自动检测） |
| 显示角标 | 扩展图标上显示提示词数量 |
| 显示最近使用 | 首页显示最近使用的提示词 |
| 复制/插入后置顶 | 使用过的提示词自动排到最前（全部排序模式生效） |
| 插入后自动发送 | 在 ChatGPT 插入提示词后自动点击发送按钮（默认关闭） |
| 回收站 | 删除的提示词先进入回收站，可还原（默认关闭） |
| 显示模式 | 列表 / 按文件夹分组 |
| 深浅主题 | 全局独立切换 |

### 🔄 兼容的 AI 平台
- **ChatGPT** — chatgpt.com / chat.openai.com
- **Claude** — claude.ai
- **Gemini** — gemini.google.com
- **Grok** — grok.x.ai / x.com
- 通用网页文本输入框也支持

### 🌙 主题
- 深色模式 / 浅色模式

### 🌐 国际化
- 中文（简体）
- English

---

## 🚀 快速上手

1. 安装扩展后，点击工具栏的 PromptVault 图标（也可以按 `Alt+Shift+P` 打开）
2. 点击 **「新建提示词」**，填入名称和内容
3. 可选择文件夹和标签分类
4. 保存后，点击卡片即可**复制**到剪贴板
5. 在任意网页点击**插入按钮**（↗），将提示词直接插入输入框
6. 在 ChatGPT 上可开启「插入后自动发送」，插入后自动点击发送按钮

---

## 🗂️ 项目结构

```
promptvault/
├── manifest.json            # 扩展清单 (Manifest V3)
├── popup.html               # 弹出窗口 UI
├── popup.js                 # 弹出窗口逻辑
├── styles.css               # 主样式（深色/浅色主题）
├── content.js               # 内容脚本（消息路由）
├── universal-insert.js      # 通用文本插入引擎
├── background.js            # 后台 Service Worker
├── storage.js               # 存储管理模块
├── i18n.js                  # 国际化模块 (zh/en)
├── welcome.html             # 欢迎页面
├── welcome.js               # 欢迎页逻辑
├── welcome.css              # 欢迎页样式
├── icons/                   # 扩展图标
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── assets/support/          # 支持相关资源
```

---

## 🛠️ 开发

### 调试
- **弹出窗口**：右键扩展图标 → "审查弹出内容"
- **后台**：`chrome://extensions/` → 点击 "Service Worker"
- **内容脚本**：在目标页面打开 Chrome DevTools

### 加载未打包的扩展
1. 打开 `chrome://extensions/`
2. 开启「开发者模式」
3. 点击「加载已解压的扩展程序」
4. 选择项目文件夹

---

## 🔐 隐私

- 所有数据存储在本地（Chrome Storage Local API）
- 不会收集或上传任何用户数据
- 调用 AI API 时仅通过用户自己配置的 API Key 发送请求
- 完整隐私政策：[Privacy Policy](https://vaxicy.github.io/PromptVault-privacy/privacy-policy.html)

---

## 📄 许可证

[![License: CC BY-NC-SA 4.0](https://licensebuttons.net/l/by-nc-sa/4.0/88x31.png)](https://creativecommons.org/licenses/by-nc-sa/4.0/)

本作品采用 **Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International License (CC BY-NC-SA 4.0)**。

**您可以**：
- ✅ **共享** — 在任何媒介以任何形式复制、发行本作品
- ✅ **演绎** — 修改、转换或以本作品为基础进行创作

**但必须遵守以下条件**：
- **署名** — 必须给出适当的署名，提供指向本许可证的链接
- **非商业性使用** — 不得将本作品用于商业目的
- **相同方式共享** — 如果修改了本作品，必须以相同的许可证发布

---

## 💬 联系与支持

- Chrome 网上应用店：[PromptVault](https://chromewebstore.google.com/detail/promptvault-ai%E6%8F%90%E7%A4%BA%E8%AF%8D%E7%AE%A1%E7%90%86%E5%8A%A9%E6%89%8B/hofmefncklehaakcdolknkddodnklckc)
- 反馈与建议：[huangzero2004@gmail.com](mailto:huangzero2004@gmail.com)
- GitHub Issues：[提交问题](https://github.com/vaxicy/PromptVault/issues)

---

<p align="center">
  Made with ❤️ for the AI prompt community
</p>
