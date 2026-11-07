# Generate Chrome Web Store screenshots (1280x800) for PromptVault.
# Produces one independent set per language: store-assets/screenshots/zh-CN/ and /en/.

Add-Type -AssemblyName System.Drawing

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$shotsRoot = Join-Path $root "store-assets\screenshots"
$W = 1280
$H = 800

# ---------------------------------------------------------------- translations

$Translations = @{
  zh = @{
    Search = "搜索提示词..."
    TabPrompts = "提示词"; TabFolders = "文件夹"; TabTags = "标签"
    Sort = "智能⌄"
    PopupCards = @(
      @("Plan 模式", "请给我优化方案 我说行了再执行", "vibe coding", "使用 44 次 · 刚刚"),
      @("修改方案", "请给我修改方案 我说行了再执行", "vibe coding", "使用 25 次 · 1 小时前"),
      @("修复错误", "请排查一下 统一修复", "vibe coding", "使用 7 次 · 3 小时前")
    )
    VarTitle = "变量 + 关键词，填值只要点一下"
    VarSubtitle = "把提示词变成能反复用的模板"
    VarDesc = "复制或插入时弹出填空框，常用值点一下就填好。"
    VarDialogTitle = "填写变量"
    VarDialogHint = "填入内容后插入，留空的变量会被移除"
    VarDialogPresetHint = "点击关键词即可一键填入，可添加、更新或删除"
    VarName1 = "主题"; VarValue1 = "写一篇产品文案"
    VarChips1 = @("产品文案", "SEO 标题", "用户反馈", "+ 添加关键词")
    VarName2 = "语气"; VarValue2 = "在此输入..."
    VarChips2 = @("正式", "轻松", "专业", "+ 添加关键词")
    VarCancel = "取消"; VarInsert = "插入"
    VarCards = @(
      @("doc", "变量模板", "用 {{主题}} 这样的占位符代替每次要换的内容。", "变量名支持中文。"),
      @("tag", "关键词一键填入", "常用值存成关键词，填变量时点一下即填入。", "数量不限，可随时增删改。"),
      @("folder", "每条提示词独立", "关键词跟着提示词走，同名变量互不影响。", "导出、回收站还原都会带上。")
    )
  }
  en = @{
    Search = "Search prompts..."
    TabPrompts = "Prompts"; TabFolders = "Folders"; TabTags = "Tags"
    Sort = "Smart ⌄"
    PopupCards = @(
      @("Plan mode", "Optimize my plan, wait for my go", "vibe coding", "Used 44 times · just now"),
      @("Revise plan", "Apply my feedback and update it", "vibe coding", "Used 25 times · 1h ago"),
      @("Fix this bug", "Find the root cause and fix it", "vibe coding", "Used 7 times · 3h ago")
    )
    VarTitle = "Variables with one-click keywords"
    VarSubtitle = "Turn prompts into reusable templates"
    VarDesc = "A fill-in dialog appears on copy or insert; frequent values are one tap away."
    VarDialogTitle = "Fill in Variables"
    VarDialogHint = "Fill in the values; blank ones will be removed"
    VarDialogPresetHint = "Click a keyword to fill it in; add, update or delete anytime"
    VarName1 = "Topic"; VarValue1 = "Write product launch copy"
    VarChips1 = @("Launch copy", "SEO titles", "+ Add keyword")
    VarName2 = "Tone"; VarValue2 = "Type here..."
    VarChips2 = @("Formal", "Casual", "Expert", "+ Add keyword")
    VarCancel = "Cancel"; VarInsert = "Insert"
    VarCards = @(
      @("doc", "Variable templates", "Use {{topic}} for the parts that change.", "Variable names can be Chinese."),
      @("tag", "One-click keywords", "Save frequent values as keywords.", "Fill them in with one tap, as many as you like."),
      @("folder", "Per-prompt keywords", "Keywords belong to their own prompt.", "Exported and restored with it.")
    )
  }
}

# ---------------------------------------------------------------- helpers

function New-Font($size, $style = "Regular") {
  $fontStyle = [System.Drawing.FontStyle]::$style
  return [System.Drawing.Font]::new("Microsoft YaHei UI", $size, $fontStyle, [System.Drawing.GraphicsUnit]::Pixel)
}

function New-Brush($hex) {
  return [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml($hex))
}

function New-Pen($hex, $width = 1) {
  return [System.Drawing.Pen]::new([System.Drawing.ColorTranslator]::FromHtml($hex), $width)
}

function Fill-RoundRect($g, $brush, $x, $y, $w, $h, $r) {
  if ($r -le 0) {
    $g.FillRectangle($brush, $x, $y, $w, $h)
    return
  }
  $path = [System.Drawing.Drawing2D.GraphicsPath]::new()
  $d = $r * 2
  $path.AddArc($x, $y, $d, $d, 180, 90)
  $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  $g.FillPath($brush, $path)
  $path.Dispose()
}

function Draw-RoundRect($g, $pen, $x, $y, $w, $h, $r) {
  if ($r -le 0) {
    $g.DrawRectangle($pen, $x, $y, $w, $h)
    return
  }
  $path = [System.Drawing.Drawing2D.GraphicsPath]::new()
  $d = $r * 2
  $path.AddArc($x, $y, $d, $d, 180, 90)
  $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  $g.DrawPath($pen, $path)
  $path.Dispose()
}

function Draw-Text($g, $text, $x, $y, $size, $color = "#111111", $style = "Regular", $w = 900, $h = 80) {
  $font = New-Font $size $style
  $brush = New-Brush $color
  $format = [System.Drawing.StringFormat]::new()
  $format.Trimming = [System.Drawing.StringTrimming]::EllipsisCharacter
  $format.FormatFlags = [System.Drawing.StringFormatFlags]::LineLimit
  $rect = [System.Drawing.RectangleF]::new($x, $y, $w, $h)
  $g.DrawString($text, $font, $brush, $rect, $format)
  $format.Dispose()
  $font.Dispose()
  $brush.Dispose()
}

function Draw-Icon($g, $kind, $x, $y, $size, $color = "#111111") {
  $pen = New-Pen $color 3
  $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  if ($kind -eq "search") {
    $g.DrawEllipse($pen, $x, $y, $size * 0.62, $size * 0.62)
    $g.DrawLine($pen, $x + $size * 0.55, $y + $size * 0.55, $x + $size, $y + $size)
  } elseif ($kind -eq "doc") {
    $g.DrawRectangle($pen, $x + 4, $y + 2, $size - 8, $size - 4)
    $g.DrawLine($pen, $x + 10, $y + 13, $x + $size - 10, $y + 13)
  } elseif ($kind -eq "folder") {
    $g.DrawRectangle($pen, $x + 2, $y + 9, $size - 4, $size - 11)
    $g.DrawLine($pen, $x + 2, $y + 9, $x + 13, $y + 9)
    $g.DrawLine($pen, $x + 13, $y + 9, $x + 18, $y + 4)
    $g.DrawLine($pen, $x + 18, $y + 4, $x + $size - 4, $y + 4)
  } elseif ($kind -eq "tag") {
    $g.DrawLine($pen, $x + 4, $y + 4, $x + $size - 6, $y + 4)
    $g.DrawLine($pen, $x + $size - 6, $y + 4, $x + $size - 2, $y + 12)
    $g.DrawLine($pen, $x + $size - 2, $y + 12, $x + 12, $y + $size - 2)
    $g.DrawLine($pen, $x + 12, $y + $size - 2, $x + 4, $y + $size - 10)
    $g.DrawLine($pen, $x + 4, $y + $size - 10, $x + 4, $y + 4)
  } elseif ($kind -eq "pin") {
    $g.DrawLine($pen, $x + $size / 2, $y + $size * 0.65, $x + $size / 2, $y + $size)
    $g.DrawLine($pen, $x + 7, $y + $size * 0.62, $x + $size - 7, $y + $size * 0.62)
    $g.DrawLine($pen, $x + 12, $y + 4, $x + $size - 12, $y + 4)
    $g.DrawLine($pen, $x + 12, $y + 4, $x + 12, $y + $size * 0.35)
    $g.DrawLine($pen, $x + $size - 12, $y + 4, $x + $size - 12, $y + $size * 0.35)
  } elseif ($kind -eq "copy") {
    $g.DrawRectangle($pen, $x + 8, $y + 8, $size - 10, $size - 10)
    $g.DrawRectangle($pen, $x + 2, $y + 2, $size - 10, $size - 10)
  } elseif ($kind -eq "insert") {
    $g.DrawLine($pen, $x + $size - 2, $y + 4, $x + $size - 2, $y + $size - 4)
    $g.DrawLine($pen, $x + 4, $y + $size / 2, $x + $size - 8, $y + $size / 2)
    $g.DrawLine($pen, $x + 11, $y + 8, $x + 4, $y + $size / 2)
    $g.DrawLine($pen, $x + 11, $y + $size - 8, $x + 4, $y + $size / 2)
  } elseif ($kind -eq "send") {
    # paper plane
    $g.DrawLine($pen, $x + 2, $y + $size * 0.55, $x + $size - 2, $y + 2)
    $g.DrawLine($pen, $x + $size - 2, $y + 2, $x + $size * 0.45, $y + $size - 2)
    $g.DrawLine($pen, $x + $size * 0.45, $y + $size - 2, $x + $size * 0.42, $y + $size * 0.58)
    $g.DrawLine($pen, $x + $size * 0.42, $y + $size * 0.58, $x + 2, $y + $size * 0.55)
    $g.DrawLine($pen, $x + $size * 0.42, $y + $size * 0.58, $x + $size - 2, $y + 2)
  }
  $pen.Dispose()
}

function Draw-Popup($g, $x, $y, $dark = $false) {
  $T = $script:T
  $bg = if ($dark) { "#121212" } else { "#ffffff" }
  $card = if ($dark) { "#181818" } else { "#f7f7f7" }
  $border = if ($dark) { "#353535" } else { "#dedede" }
  $text = if ($dark) { "#f5f5f5" } else { "#111111" }
  $muted = if ($dark) { "#bdbdbd" } else { "#666666" }
  $shadow = New-Brush "#16000000"
  Fill-RoundRect $g $shadow ($x + 12) ($y + 18) 430 610 16
  $shadow.Dispose()
  Fill-RoundRect $g (New-Brush $bg) $x $y 430 610 14
  Draw-RoundRect $g (New-Pen $border 1) $x $y 430 610 14
  Draw-Text $g "PromptVault" ($x + 28) ($y + 24) 30 $text "Bold" 260 42
  Draw-Icon $g "search" ($x + 36) ($y + 104) 24 $muted
  Fill-RoundRect $g (New-Brush $card) ($x + 24) ($y + 88) 382 58 12
  Draw-RoundRect $g (New-Pen $border 1) ($x + 24) ($y + 88) 382 58 12
  Draw-Text $g $T.Search ($x + 78) ($y + 104) 20 $muted "Regular" 250 30
  # Text-only tabs (no icons): three labels share the panel width equally and
  # sit on one baseline, with the underline exactly as wide as the active label.
  $tabLabels = @($T.TabPrompts, $T.TabFolders, $T.TabTags)
  $slotW = 382 / 3
  $ti = 0
  foreach ($label in $tabLabels) {
    $labelW = [Math]::Ceiling((Measure-TextWidth $g $label 20 "Bold"))
    $slotLeft = $x + 24 + ($slotW * $ti)
    $lx = [Math]::Round($slotLeft + (($slotW - $labelW) / 2))
    Draw-Text $g $label $lx ($y + 174) 20 $(if ($ti -eq 0) { $text } else { $muted }) "Bold" ($labelW + 8) 30
    if ($ti -eq 0) {
      Fill-RoundRect $g (New-Brush $text) $lx ($y + 214) $labelW 3 1
    }
    $ti += 1
  }
  Fill-RoundRect $g (New-Brush $card) ($x + 24) ($y + 246) 92 46 7
  Draw-Text $g $T.Sort ($x + 30) ($y + 258) 18 $muted "Regular" 80 28
  Fill-RoundRect $g (New-Brush $text) ($x + 352) ($y + 246) 42 46 7
  Draw-Text $g "+" ($x + 365) ($y + 249) 32 $(if ($dark) { "#111111" } else { "#ffffff" }) "Bold" 34 40
  # Only two cards fit inside the 610px panel — a third one would poke out of
  # the bottom edge (the mock is a static picture, not a scrollable list).
  $cy = $y + 318
  foreach ($it in @($T.PopupCards)[0..1]) {
    Fill-RoundRect $g (New-Brush $card) ($x + 24) $cy 382 112 10
    Draw-RoundRect $g (New-Pen $border 1) ($x + 24) $cy 382 112 10
    Draw-Text $g $it[0] ($x + 42) ($cy + 22) 21 $text "Bold" 230 30
    Draw-Text $g $it[1] ($x + 42) ($cy + 56) 16 $muted "Regular" 310 24
    Fill-RoundRect $g (New-Brush $(if ($dark) { "#242424" } else { "#eeeeee" })) ($x + 42) ($cy + 84) 92 24 12
    Draw-Text $g $it[2] ($x + 54) ($cy + 86) 14 $muted "Regular" 100 20
    Draw-Text $g $it[3] ($x + 154) ($cy + 86) 14 $muted "Regular" 190 20
    $cy += 128
  }
}

# Chips are measured, not guessed: English labels are much wider than the CJK
# ones at the same pixel size, so a hard-coded width always truncates one of
# the two languages.
function Measure-TextWidth($g, $text, $size, $style = "Regular") {
  $font = New-Font $size $style
  $w = $g.MeasureString($text, $font).Width
  $font.Dispose()
  return $w
}

# Draws one row of keyword chips (last item = the dashed "add" chip) and
# returns the y coordinate just below the row.
function Draw-ChipRow($g, $x, $y, $maxW, $items, $activeIndex = -1) {
  $cx = $x
  $cy = $y
  $i = 0
  foreach ($item in $items) {
    $isAdd = ($i -eq ($items.Count - 1))
    $chipW = [Math]::Round((Measure-TextWidth $g $item 15 "Bold")) + 34
    if (($cx + $chipW) -gt ($x + $maxW)) { $cx = $x; $cy += 44 }
    $isActive = (-not $isAdd) -and ($i -eq $activeIndex)
    $fill = if ($isAdd) { "#1b1b1b" } elseif ($isActive) { "#f5f5f5" } else { "#262626" }
    $stroke = if ($isAdd) { "#4a4a4a" } else { "#3a3a3a" }
    $fg = if ($isActive) { "#111111" } else { "#e6e6e6" }
    Fill-RoundRect $g (New-Brush $fill) $cx $cy $chipW 34 17
    Draw-RoundRect $g (New-Pen $stroke 1) $cx $cy $chipW 34 17
    Draw-Text $g $item ($cx + 17) ($cy + 8) 15 $fg "Bold" ($chipW - 24) 22
    $cx += $chipW + 10
    $i += 1
  }
  return $cy + 34
}

# The {{variable}} fill-in dialog — the feature this screenshot exists for.
function Draw-VariableDialog($g, $x, $y, $w = 600) {
  $T = $script:T
  $bg = "#161616"
  $card = "#1e1e1e"
  $border = "#333333"
  $text = "#f5f5f5"
  $muted = "#a8a8a8"
  $accent = "#8ab4f8"
  $h = 500
  $shadow = New-Brush "#20000000"
  Fill-RoundRect $g $shadow ($x + 12) ($y + 16) $w $h 18
  $shadow.Dispose()
  Fill-RoundRect $g (New-Brush $bg) $x $y $w $h 18
  Draw-RoundRect $g (New-Pen $border 1) $x $y $w $h 18

  Draw-Text $g $T.VarDialogTitle ($x + 28) ($y + 22) 24 $text "Bold" ($w - 120) 34
  Draw-Text $g $T.VarDialogHint ($x + 28) ($y + 62) 15 $muted "Regular" ($w - 56) 24
  Draw-Text $g $T.VarDialogPresetHint ($x + 28) ($y + 88) 15 $accent "Regular" ($w - 56) 24

  $fx = $x + 28
  $fw = $w - 56

  Draw-Text $g $T.VarName1 $fx ($y + 130) 16 $text "Bold" 220 24
  Fill-RoundRect $g (New-Brush $card) $fx ($y + 156) $fw 46 10
  Draw-RoundRect $g (New-Pen $border 1) $fx ($y + 156) $fw 46 10
  Draw-Text $g $T.VarValue1 ($fx + 16) ($y + 168) 17 $text "Regular" ($fw - 32) 26
  $after = Draw-ChipRow $g $fx ($y + 212) $fw $T.VarChips1 0

  Draw-Text $g $T.VarName2 $fx ($after + 26) 16 $text "Bold" 220 24
  Fill-RoundRect $g (New-Brush $card) $fx ($after + 52) $fw 46 10
  Draw-RoundRect $g (New-Pen $border 1) $fx ($after + 52) $fw 46 10
  Draw-Text $g $T.VarValue2 ($fx + 16) ($after + 64) 17 $muted "Regular" ($fw - 32) 26
  $after2 = Draw-ChipRow $g $fx ($after + 108) $fw $T.VarChips2 -1

  $by = $after2 + 34
  $cancelW = [Math]::Round((Measure-TextWidth $g $T.VarCancel 16 "Bold")) + 48
  $okW = [Math]::Round((Measure-TextWidth $g $T.VarInsert 16 "Bold")) + 56
  $okX = $x + $w - 28 - $okW
  $cancelX = $okX - 12 - $cancelW
  Fill-RoundRect $g (New-Brush "#1b1b1b") $cancelX $by $cancelW 44 10
  Draw-RoundRect $g (New-Pen $border 1) $cancelX $by $cancelW 44 10
  Draw-Text $g $T.VarCancel ($cancelX + 24) ($by + 11) 16 $text "Bold" ($cancelW - 32) 24
  Fill-RoundRect $g (New-Brush "#f5f5f5") $okX $by $okW 44 10
  Draw-Text $g $T.VarInsert ($okX + 28) ($by + 11) 16 "#111111" "Bold" ($okW - 40) 24
}

function New-Canvas($path, $dark = $false) {
  $dir = Split-Path -Parent $path
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  $bmp = [System.Drawing.Bitmap]::new($W, $H, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit
  $g.Clear([System.Drawing.ColorTranslator]::FromHtml($(if ($dark) { "#0d0d0d" } else { "#f4f4f4" })))
  return @{ Bitmap = $bmp; Graphics = $g; Path = $path }
}

function Save-Canvas($canvas) {
  $canvas.Graphics.Dispose()
  $canvas.Bitmap.Save($canvas.Path, [System.Drawing.Imaging.ImageFormat]::Png)
  $canvas.Bitmap.Dispose()
}

function Draw-BrowserMock($g, $x, $y, $w, $h, $dark = $false) {
  $bg = if ($dark) { "#050505" } else { "#ffffff" }
  $bar = if ($dark) { "#151515" } else { "#f2f2f2" }
  $border = if ($dark) { "#303030" } else { "#d8d8d8" }
  Fill-RoundRect $g (New-Brush $bg) $x $y $w $h 16
  Draw-RoundRect $g (New-Pen $border 1) $x $y $w $h 16
  Fill-RoundRect $g (New-Brush $bar) $x $y $w 52 16
  Fill-RoundRect $g (New-Brush "#ff5f57") ($x + 22) ($y + 20) 12 12 6
  Fill-RoundRect $g (New-Brush "#ffbd2e") ($x + 44) ($y + 20) 12 12 6
  Fill-RoundRect $g (New-Brush "#28c840") ($x + 66) ($y + 20) 12 12 6
  Fill-RoundRect $g (New-Brush $(if ($dark) { "#222222" } else { "#ffffff" })) ($x + 110) ($y + 14) ($w - 150) 24 12
}

# ---------------------------------------------------------------- screenshots

function Screenshot-01($lang) {
  $key = if ($lang -like "zh*") { "zh" } else { "en" }
  $script:T = $Translations[$key]
  $zh = ($key -eq "zh")
  $c = New-Canvas (Join-Path (Join-Path $shotsRoot $lang) "01-main-interface.png")
  $g = $c.Graphics
  Draw-Text $g "PromptVault" 72 76 56 "#111111" "Bold" 420 70
  if ($zh) {
    Draw-Text $g "保存、搜索、复用你的 AI 提示词" 76 148 29 "#333333" "Regular" 640 42
    Draw-Text $g "一个轻量、安静、隐私友好的提示词管理器。" 78 202 20 "#666666" "Regular" 600 30
    Draw-Text $g "支持文件夹、标签、变量模板和关键词一键填入。" 78 238 17 "#777777" "Regular" 620 28
  } else {
    Draw-Text $g "Save, search, and reuse your AI prompts" 76 148 29 "#333333" "Regular" 640 42
    Draw-Text $g "A lightweight, quiet, privacy-friendly prompt manager." 78 202 20 "#666666" "Regular" 620 30
    Draw-Text $g "Folders, tags, variables, and keyword presets." 78 238 17 "#777777" "Regular" 620 28
  }
  Draw-Popup $g 744 86 $false
  # feature chips
  Fill-RoundRect $g (New-Brush "#111111") 78 334 320 70 10
  if ($zh) {
    Draw-Text $g "点击卡片即可复制" 104 344 19 "#ffffff" "Bold" 270 28
    Draw-Text $g "复制或插入后自动置顶（可关闭）" 104 372 15 "#d6d6d6" "Regular" 290 22
  } else {
    Draw-Text $g "Click a card to copy" 104 344 19 "#ffffff" "Bold" 280 28
    Draw-Text $g "Auto-top after use (optional)" 104 372 15 "#d6d6d6" "Regular" 290 22
  }
  Fill-RoundRect $g (New-Brush "#ffffff") 78 430 330 72 10
  Draw-RoundRect $g (New-Pen "#d8d8d8" 1) 78 430 330 72 10
  if ($zh) {
    Draw-Text $g "插入后自动发送" 104 440 19 "#111111" "Bold" 290 28
    Draw-Text $g "在 ChatGPT 上自动点击发送按钮" 104 468 15 "#666666" "Regular" 290 22
  } else {
    Draw-Text $g "Auto send after insert" 104 440 19 "#111111" "Bold" 290 28
    Draw-Text $g "Auto-clicks Send on ChatGPT (opt-in)" 104 468 15 "#666666" "Regular" 300 22
  }
  Fill-RoundRect $g (New-Brush "#ffffff") 78 526 320 72 10
  Draw-RoundRect $g (New-Pen "#d8d8d8" 1) 78 526 320 72 10
  if ($zh) {
    Draw-Text $g "本地保存，不上传" 104 536 19 "#111111" "Bold" 280 28
    Draw-Text $g "数据只存在你的浏览器里" 104 564 15 "#666666" "Regular" 280 22
  } else {
    Draw-Text $g "Local-first storage" 104 536 19 "#111111" "Bold" 280 28
    Draw-Text $g "Data never leaves your browser" 104 564 15 "#666666" "Regular" 290 22
  }
  Save-Canvas $c
}

function Screenshot-02($lang) {
  $key = if ($lang -like "zh*") { "zh" } else { "en" }
  $script:T = $Translations[$key]
  $zh = ($key -eq "zh")
  $c = New-Canvas (Join-Path (Join-Path $shotsRoot $lang) "02-variables-keywords.png") $true
  $g = $c.Graphics
  Draw-Text $g $script:T.VarTitle 72 62 42 "#f5f5f5" "Bold" 940 56
  Draw-Text $g $script:T.VarSubtitle 76 116 28 "#d0d0d0" "Regular" 940 42
  Draw-Text $g $script:T.VarDesc 76 162 19 "#a8a8a8" "Regular" 940 30
  Draw-VariableDialog $g 72 224 600
  # right column: what keywords buy you
  $x = 700
  $y = 224
  foreach ($card in $script:T.VarCards) {
    Fill-RoundRect $g (New-Brush "#161616") $x $y 480 110 16
    Draw-RoundRect $g (New-Pen "#333333" 1) $x $y 480 110 16
    Draw-Icon $g $card[0] ($x + 26) ($y + 34) 28 "#f5f5f5"
    Draw-Text $g $card[1] ($x + 74) ($y + 20) 21 "#f5f5f5" "Bold" 380 30
    Draw-Text $g $card[2] ($x + 74) ($y + 54) 15 "#bdbdbd" "Regular" 380 24
    Draw-Text $g $card[3] ($x + 74) ($y + 78) 14 "#8f8f8f" "Regular" 380 22
    $y += 126
  }
  Save-Canvas $c
}

function Screenshot-03($lang) {
  $key = if ($lang -like "zh*") { "zh" } else { "en" }
  $script:T = $Translations[$key]
  $zh = ($key -eq "zh")
  $c = New-Canvas (Join-Path (Join-Path $shotsRoot $lang) "03-series.png")
  $g = $c.Graphics

  # labels
  $lblSteps = if ($zh) { "4 步" } else { "4 steps" }
  $lblVars = if ($zh) { "含变量" } else { "Vars" }
  $lblUse = if ($zh) { "使用" } else { "Use" }
  $lblEdit = if ($zh) { "编辑" } else { "Edit" }
  $lblDel = if ($zh) { "删除系列" } else { "Delete" }
  $lblProgress = if ($zh) { "步骤 2/4" } else { "Step 2 of 4" }
  $lblPreview = if ($zh) { "根据第{{数字}}种风格给我生成…" } else { "Generate in style {{n}}…" }
  $lblNote = if ($zh) { "已插入当前页面，发送后点「下一步」" } else { "Inserted - send it, then hit Next" }
  $lblCopy = if ($zh) { "复制" } else { "Copy" }
  $lblInsert = if ($zh) { "插入" } else { "Insert" }
  $lblPrev = if ($zh) { "上一步" } else { "Back" }
  $lblNext = if ($zh) { "下一步" } else { "Next" }

  if ($zh) {
    Draw-Text $g "把按顺序用的提示词串成系列" 72 70 42 "#111111" "Bold" 900 56
    Draw-Text $g "一步步复制或插入，发完一条再走下一步" 76 128 28 "#444444" "Regular" 900 42
    Draw-Text $g "系列在列表里是一整块；用了其中任意一条，整组一起置顶。" 76 182 19 "#666666" "Regular" 900 30
  } else {
    Draw-Text $g "Chain prompts into a series" 72 70 42 "#111111" "Bold" 900 56
    Draw-Text $g "Copy or insert one step at a time" 76 128 28 "#444444" "Regular" 900 42
    Draw-Text $g "The block stays together; using any step promotes the whole series." 76 182 19 "#666666" "Regular" 900 30
  }

  # ---- series card mock (left) ----
  $sx = 72
  $sy = 216
  Fill-RoundRect $g (New-Brush "#ffffff") $sx $sy 560 420 18
  Draw-RoundRect $g (New-Pen "#dedede" 1) $sx $sy 560 420 18
  Draw-Text $g "homedecor 出图" ($sx + 24) ($sy + 20) 24 "#111111" "Bold" 320 34
  Draw-Text $g $lblSteps ($sx + 468) ($sy + 26) 15 "#777777" "Regular" 68 26
  Fill-RoundRect $g (New-Brush "#f2f2f2") ($sx + 24) ($sy + 62) 96 24 12
  Draw-Text $g "homedecor" ($sx + 38) ($sy + 68) 12 "#666666" "Regular" 74 18

  $steps = if ($zh) {
    @(
      @("询问 homedecor 风格", "这个商品适合什么 homedecor 风格", $false),
      @("根据风格 生成 homedecor", "根据第{{数字}}种风格给我生成", $true),
      @("直接生成 homedecor 图", "按上面的描述直接出图", $false),
      @("生成 home decor pin", "生成一张 Pinterest 尺寸的图", $true)
    )
  } else {
    @(
      @("Ask for the style", "What homedecor style fits this product?", $false),
      @("Generate by style", "Generate in style {{n}}", $true),
      @("Render the image", "Render from that description", $false),
      @("Make a pin", "Export a Pinterest-size image", $true)
    )
  }

  $cy = $sy + 104
  $i = 0
  foreach ($step in $steps) {
    Fill-RoundRect $g (New-Brush "#f2f2f2") ($sx + 24) ($cy + 4) 26 26 13
    Draw-Text $g ([string]($i + 1)) ($sx + 33) ($cy + 8) 13 "#555555" "Bold" 18 18
    Draw-Text $g $step[0] ($sx + 62) ($cy + 2) 18 "#111111" "Bold" 380 26
    Draw-Text $g $step[1] ($sx + 62) ($cy + 30) 14 "#777777" "Regular" 430 22
    if ($step[2]) {
      Fill-RoundRect $g (New-Brush "#fff3e0") ($sx + 470) ($cy + 4) 66 24 12
      Draw-Text $g $lblVars ($sx + 482) ($cy + 8) 12 "#b26a00" "Bold" 56 18
    }
    $cy += 62
    $i += 1
  }

  $by = $sy + 356
  Fill-RoundRect $g (New-Brush "#111111") ($sx + 24) $by 96 40 10
  Draw-Text $g $lblUse ($sx + 46) ($by + 10) 16 "#ffffff" "Bold" 60 22
  Fill-RoundRect $g (New-Brush "#ffffff") ($sx + 132) $by 76 40 10
  Draw-RoundRect $g (New-Pen "#dedede" 1) ($sx + 132) $by 76 40 10
  Draw-Text $g $lblEdit ($sx + 150) ($by + 10) 16 "#111111" "Bold" 60 22
  Fill-RoundRect $g (New-Brush "#ffffff") ($sx + 220) $by 110 40 10
  Draw-RoundRect $g (New-Pen "#dedede" 1) ($sx + 220) $by 110 40 10
  Draw-Text $g $lblDel ($sx + 238) ($by + 10) 16 "#111111" "Bold" 90 22

  # ---- playback dialog mock (right) ----
  $px = 668
  $py = 216
  Fill-RoundRect $g (New-Brush "#ffffff") $px $py 540 300 18
  Draw-RoundRect $g (New-Pen "#dedede" 1) $px $py 540 300 18
  Draw-Text $g "homedecor 出图" ($px + 28) ($py + 22) 22 "#111111" "Bold" 320 30
  Draw-Text $g $lblProgress ($px + 28) ($py + 66) 14 "#888888" "Regular" 200 22
  Draw-Text $g $steps[1][0] ($px + 28) ($py + 94) 24 "#111111" "Bold" 440 32
  Draw-Text $g $lblPreview ($px + 28) ($py + 140) 15 "#666666" "Regular" 480 24
  Draw-Text $g $lblNote ($px + 28) ($py + 178) 13 "#4a90e2" "Regular" 480 22

  $fy2 = $py + 232
  Fill-RoundRect $g (New-Brush "#ffffff") ($px + 28) $fy2 76 40 10
  Draw-RoundRect $g (New-Pen "#dedede" 1) ($px + 28) $fy2 76 40 10
  Draw-Text $g $lblCopy ($px + 44) ($fy2 + 10) 15 "#111111" "Bold" 60 22
  Fill-RoundRect $g (New-Brush "#ffffff") ($px + 114) $fy2 76 40 10
  Draw-RoundRect $g (New-Pen "#dedede" 1) ($px + 114) $fy2 76 40 10
  Draw-Text $g $lblInsert ($px + 130) ($fy2 + 10) 15 "#111111" "Bold" 60 22
  Fill-RoundRect $g (New-Brush "#ffffff") ($px + 356) $fy2 76 40 10
  Draw-RoundRect $g (New-Pen "#dedede" 1) ($px + 356) $fy2 76 40 10
  Draw-Text $g $lblPrev ($px + 372) ($fy2 + 10) 15 "#111111" "Bold" 70 22
  Fill-RoundRect $g (New-Brush "#111111") ($px + 440) $fy2 76 40 10
  Draw-Text $g $lblNext ($px + 456) ($fy2 + 10) 15 "#ffffff" "Bold" 70 22

  # closing caption, keeps the lower third from feeling empty
  if ($zh) {
    Draw-Text $g "系列与文件夹、标签互不影响；一条提示词只属于一个系列。" 72 690 17 "#777777" "Regular" 1100 26
    Draw-Text $g "复制或插入任意一步，整个系列会一起置顶，顺序始终按系列走。" 72 720 17 "#777777" "Regular" 1100 26
  } else {
    Draw-Text $g "Series are independent of folders and tags; a prompt belongs to one series." 72 690 17 "#777777" "Regular" 1100 26
    Draw-Text $g "Copy or insert any step and the whole series moves up, keeping its order." 72 720 17 "#777777" "Regular" 1100 26
  }

  Save-Canvas $c
}

function Screenshot-04($lang) {
  $key = if ($lang -like "zh*") { "zh" } else { "en" }
  $script:T = $Translations[$key]
  $zh = ($key -eq "zh")
  $c = New-Canvas (Join-Path (Join-Path $shotsRoot $lang) "04-auto-run-panel.png")
  $g = $c.Graphics

  if ($zh) {
    Draw-Text $g "页面里点开面板，系列自动跑完" 72 62 42 "#111111" "Bold" 980 56
    Draw-Text $g "插入 → 发送 → 等回复 → 下一条，不用来回切窗口" 76 116 28 "#444444" "Regular" 1000 42
    Draw-Text $g "任意网页右下角有一个圆球，点开选一个系列，按「开始执行」即可。" 76 162 20 "#666666" "Regular" 1040 30
  } else {
    Draw-Text $g "Open the panel, let the series run" 72 62 42 "#111111" "Bold" 980 56
    Draw-Text $g "Insert, send, wait for the reply, then the next one" 76 116 28 "#444444" "Regular" 1040 42
    Draw-Text $g "A small ball sits in the corner of every page - pick a series and press start." 76 162 19 "#666666" "Regular" 1080 30
  }

  # ---------- the page (left) ----------
  Draw-BrowserMock $g 60 210 660 512 $false

  # user bubble (right aligned)
  Fill-RoundRect $g (New-Brush "#f2f2f2") 322 288 342 56 14
  if ($zh) { Draw-Text $g "帮我做一张 2025 穿搭拼图" 342 302 19 "#111111" "Regular" 300 30 }
  else { Draw-Text $g "Make a 2025 outfit collage" 342 302 19 "#111111" "Regular" 300 30 }

  # assistant bubble
  Fill-RoundRect $g (New-Brush "#ffffff") 96 366 470 112 14
  Draw-RoundRect $g (New-Pen "#e2e2e2" 1) 96 366 470 112 14
  if ($zh) {
    Draw-Text $g "好的，正在生成 4 种风格的拼图…" 120 384 18 "#333333" "Regular" 420 28
    Draw-Text $g "生成结束后会自动进入下一步。" 120 414 15 "#777777" "Regular" 420 24
  } else {
    Draw-Text $g "Sure - generating four collage styles…" 120 384 18 "#333333" "Regular" 420 28
    Draw-Text $g "The next step is sent when this finishes." 120 414 15 "#777777" "Regular" 420 24
  }

  # image placeholders
  Fill-RoundRect $g (New-Brush "#f6f6f6") 96 496 112 76 10
  Draw-RoundRect $g (New-Pen "#e6e6e6" 1) 96 496 112 76 10
  Fill-RoundRect $g (New-Brush "#f6f6f6") 222 496 112 76 10
  Draw-RoundRect $g (New-Pen "#e6e6e6" 1) 222 496 112 76 10

  # ---------- floating panel (bottom right of the page) ----------
  $px = 384
  $py = 540
  Fill-RoundRect $g (New-Brush "#ffffff") $px $py 316 152 16
  Draw-RoundRect $g (New-Pen "#d8d8d8" 1) $px $py 316 152 16
  Draw-Text $g $(if ($zh) { "homedecor 出图" } else { "homedecor set" }) ($px + 20) ($py + 16) 17 "#111111" "Bold" 220 26
  Draw-Text $g $(if ($zh) { "3 步" } else { "3 steps" }) ($px + 244) ($py + 19) 13 "#888888" "Regular" 60 22
  Draw-Text $g $(if ($zh) { "步骤 2/3 · 等待回复完成" } else { "Step 2 of 3 - waiting" }) ($px + 20) ($py + 46) 14 "#4a90e2" "Regular" 280 22
  Fill-RoundRect $g (New-Brush "#ececec") ($px + 20) ($py + 74) 276 6 3
  Fill-RoundRect $g (New-Brush "#4a90e2") ($px + 20) ($py + 74) 150 6 3
  Fill-RoundRect $g (New-Brush "#ffffff") ($px + 20) ($py + 96) 124 36 9
  Draw-RoundRect $g (New-Pen "#d8d8d8" 1) ($px + 20) ($py + 96) 124 36 9
  Draw-Text $g $(if ($zh) { "暂停" } else { "Pause" }) ($px + 60) ($py + 105) 14 "#111111" "Bold" 70 22
  Fill-RoundRect $g (New-Brush "#ffffff") ($px + 156) ($py + 96) 124 36 9
  Draw-RoundRect $g (New-Pen "#d8d8d8" 1) ($px + 156) ($py + 96) 124 36 9
  Draw-Text $g $(if ($zh) { "停止" } else { "Stop" }) ($px + 196) ($py + 105) 14 "#111111" "Bold" 70 22

  # the draggable ball in the corner
  Fill-RoundRect $g (New-Brush "#111111") 646 470 46 46 23
  Draw-Text $g "PV" 655 484 13 "#ffffff" "Bold" 40 20

  # ---------- right column: the loop ----------
  $x = 756
  $cards = if ($zh) {
    @(
      @("insert", "插入这一条", "变量按这条提示词记好的值填好，直接写进输入框。"),
      @("send", "自动点发送", "ChatGPT 默认开启；别处手动发送也照走。"),
      @("doc", "回复完成就发下一条", "盯输入框按钮：从「停止」变回原样即结束。")
    )
  } else {
    @(
      @("insert", "Insert the step", "Values come from what this prompt remembers."),
      @("send", "Press send for you", "ChatGPT sends for you; elsewhere you press send."),
      @("doc", "Next one when it finishes", "Watches the composer button; when it ends, next.")
    )
  }
  $y = 222
  foreach ($card in $cards) {
    Fill-RoundRect $g (New-Brush "#ffffff") $x $y 464 110 16
    Draw-RoundRect $g (New-Pen "#dedede" 1) $x $y 464 110 16
    Draw-Icon $g $card[0] ($x + 26) ($y + 26) 24 "#111111"
    Draw-Text $g $card[1] ($x + 66) ($y + 20) 20 "#111111" "Bold" 370 28
    Draw-Text $g $card[2] ($x + 66) ($y + 54) 14 "#666666" "Regular" 384 22
    $y += 126
  }
  if ($zh) {
    Draw-Text $g "每步最多等 3 分钟，可随时暂停或停止；关掉面板也不会中断。" $x 606 15 "#777777" "Regular" 470 24
  } else {
    Draw-Text $g "Up to 3 minutes per step — pause or stop anytime." $x 606 15 "#777777" "Regular" 470 24
  }

  Save-Canvas $c
}

function Screenshot-05($lang) {
  $key = if ($lang -like "zh*") { "zh" } else { "en" }
  $script:T = $Translations[$key]
  $zh = ($key -eq "zh")
  $c = New-Canvas (Join-Path (Join-Path $shotsRoot $lang) "05-privacy-backup.png")
  $g = $c.Graphics
  if ($zh) {
    Draw-Text $g "本地保存，导入导出更安心" 72 62 42 "#111111" "Bold" 760 56
    Draw-Text $g "4 种格式备份，随时迁移" 76 116 28 "#444444" "Regular" 760 42
    Draw-Text $g "提示词默认保存在浏览器本地，不上传任何服务器，无需注册账号。" 76 162 20 "#666666" "Regular" 800 30
    Draw-Text $g "支持 JSON / Markdown / CSV / TXT 导出，JSON 导入。" 76 190 17 "#777777" "Regular" 800 28
  } else {
    Draw-Text $g "Local-first, with easy backup" 72 62 42 "#111111" "Bold" 760 56
    Draw-Text $g "Back up and move your library anytime" 76 116 28 "#444444" "Regular" 760 42
    Draw-Text $g "Prompts stay in your browser by default - no servers, no account." 76 162 20 "#666666" "Regular" 800 30
    Draw-Text $g "Export as JSON / Markdown / CSV / TXT, import from JSON." 76 190 17 "#777777" "Regular" 800 28
  }
  Draw-Popup $g 76 224 $false
  $x = 620
  $cards = if ($zh) {
    @(
      @("本地存储", "默认开启", "提示词内容只保存在 Chrome 本地存储中。", "不收集、不上传，也没有账号体系。"),
      @("多格式导入导出", "4 种格式", "导出 JSON / Markdown / CSV / TXT，导入 JSON。", "随时备份、迁移你的提示词库。"),
      @("回收站", "可还原", "删除的提示词先进入回收站，随时还原。", "默认关闭，可在设置中开启。")
    )
  } else {
    @(
      @("Local storage", "Default", "Prompt content lives in Chrome's local storage.", "Nothing collected, nothing uploaded."),
      @("Import/Export", "4 formats", "Export JSON / Markdown / CSV / TXT, import JSON.", "Back up or move your library anytime."),
      @("Trash", "Restorable", "Deleted prompts go to the trash first.", "Restore anytime; off by default.")
    )
  }
  $y = 226
  foreach ($card in $cards) {
    Fill-RoundRect $g (New-Brush "#ffffff") $x $y 560 124 18
    Draw-RoundRect $g (New-Pen "#dedede" 1) $x $y 560 124 18
    Draw-Text $g $card[0] ($x + 36) ($y + 18) 26 "#111111" "Bold" 210 34
    Draw-Text $g $card[1] ($x + 266) ($y + 22) 20 "#555555" "Regular" 240 30
    Draw-Text $g $card[2] ($x + 36) ($y + 60) 17 "#666666" "Regular" 480 26
    Draw-Text $g $card[3] ($x + 36) ($y + 88) 15 "#777777" "Regular" 490 24
    $y += 150
  }
  Save-Canvas $c
}

# ---------------------------------------------------------------- run

Screenshot-01 "zh-CN"; Screenshot-02 "zh-CN"; Screenshot-03 "zh-CN"; Screenshot-04 "zh-CN"; Screenshot-05 "zh-CN"
Screenshot-01 "en";    Screenshot-02 "en";    Screenshot-03 "en";    Screenshot-04 "en";    Screenshot-05 "en"

Write-Host "Generated screenshots in $shotsRoot (zh-CN + en)"
