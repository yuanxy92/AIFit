(function () {
  'use strict';
  var STORAGE_KEY = 'crossfit.app.data.v1';
  var lang = 'zh';
  try {
    var saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    lang = (saved.settings && saved.settings.language) === 'en' ? 'en' : 'zh';
  } catch (e) {}

  var EN = {
    '配置 AI 模型后，会结合当天训练生成一句今日重点。': 'Configure an AI model to generate today’s focus from the day’s training.',
    '配置 AI 模型后，会结合最近 7 天训练生成今日重点。': 'Configure an AI model to generate today’s focus from the last 7 days of training.',
    '次': 'sessions', '周': 'wk', '共': 'Total', '目标': 'Goal', '组': 'sets', '分钟': 'min', '天': 'days', '近': 'Last',
    '本周力量容量': 'Strength volume this week', '近 7 天有氧': 'Cardio in 7 days', '连续休息': 'Rest streak',
    '回归先做适应课': 'Start back with an easy session', '次有氧': 'cardio sessions',
    '写一段训练描述或选择截图后直接保存': 'Write a training note or pick screenshots and save',
    '会自动整理': 'will organize it', '结果会在这里展示并可继续修改': 'Results appear here and remain editable',
    '保存记录': 'Save entry', '还没有记录': 'No records yet', '暂无训练记录': 'No training records yet',
    '教练': 'Coach', '本地速览': 'Local snapshot', '当前周期还没有训练记录': 'No training in this period yet',
    '先保存一次训练或截图': 'Save a workout or screenshot first', '统计会自动汇总': 'Stats will summarize automatically',
    '如何开始记录': 'How to start', '训练次数': 'Sessions', '总时长': 'Total time', '分': 'min', '力量时长': 'Strength time',
    '有氧时长': 'Cardio time', '力量容量': 'Strength volume', '可在身体页记录': 'Log on the Body tab',
    '数据不足': 'Not enough data', '还没有足够的训练记录': 'Not enough training yet', '保存几次训练后这里会计算负荷与恢复': 'Load and recovery appear after a few sessions',
    '按需添加专项挂件': 'Optional widgets', '例如半马跑步': 'e.g. Half-Marathon Running', '不添加就不占页面': 'Disabled widgets take no space',
    '去设置添加': 'Add in Settings', '生成后先在页面预览': 'Preview before applying',
    '可以直接追问': 'You can follow up directly', '例如': 'Examples', '把刚才的跑步安排细化到每天': 'Break that running plan into daily sessions',
    '我这周硬拉后疲劳': 'I feel fatigued after deadlifts this week', '训练怎么调': 'How should I adjust training?',
    '教练会保留本轮上下文': 'The coach keeps this conversation’s context', '并结合你的训练记录回答': 'and answers using your training records',
    '已启用': 'Enabled', '半马跑步': 'Half-Marathon Running', '半马等价预测': 'Half-marathon equivalent', '备赛计划': 'Race plan', '趋势': 'Trend',
    '目标配速和心率区间': 'Target pace and heart-rate zones', '适合半马备赛期按需添加': 'Add during half-marathon preparation',
    '支持读图': 'Vision', '火山方舟': 'Volcano Ark', '豆包': 'Doubao', '智谱': 'Zhipu', '通义千问': 'Qwen', '自定义': 'Custom', '兼容': 'Compatible',
    '当前对应': 'Currently mapped to', '也可切换为': 'You can also switch to', '训练记录整理会关闭思考以提高结构化速度': 'Log cleanup disables thinking for faster structured output',
    '教练对话可选择思考强度': 'Choose thinking depth in coach chats', '报告脚本读的是同一套文件': 'Report scripts read the same files',
    '每次保存自动': 'Auto-commits on every save', '数据目录保持默认即可': 'Keep the default data path', '无需在仓库中手动新建文件夹': 'No need to create folders manually',
    '首次提交会自动创建路径': 'Paths are created on first commit', '建议使用私有仓库': 'Private repository recommended',
    '训练记录按天写入 YYYY/MM/YYYY-MM-DD.json，截图存 images/YYYY/MM/。脚本、报表和 AI 读的是同一套文件。': 'Daily records are stored in YYYY/MM/YYYY-MM-DD.json and screenshots in images/YYYY/MM/. Scripts, reports and AI read the same files.',
    '每次保存自动提交，首次提交会自动创建路径；建议使用私有仓库。': 'Auto-commits on every save and creates paths on first commit; a private repository is recommended.',
    '历史大图可在本机重新压缩并生成列表缩略图；已同步图片会在下次提交时更新。': 'Old large images can be recompressed locally with list thumbnails; synced images update on the next commit.',
    '「释放本机图片空间」只删除当前设备上已经同步的原图副本，不会删除记录或 GitHub 上的图片；以后需要查看时可重新下载。': '“Free local image space” removes synced original image copies from this device only; records and GitHub images stay intact and can be downloaded again.',
    '导入的 Markdown 与仓库里 TRAINING_LOG.md 的写法一致，可以直接贴回仓库继续用原来的流程。': 'Imported Markdown matches TRAINING_LOG.md in the repository and can be pasted back into the existing workflow.',
    '回收站为空。删除的日期会先保留在这里，提交同步后其他设备也会按删除标记处理。': 'Trash is empty. Deleted dates stay here first; after sync, other devices apply the deletion.',
    '还没有可恢复的删除副本。': 'No deleted copies to restore.',
    '暂无自动快照。保存、删除、清空、导入或恢复记录时会自动生成。': 'No automatic snapshots yet. They are created before saving, deleting, clearing, importing or restoring records.',
    '还没有可恢复的快照。': 'No snapshots to restore.',
    'AIFit 把数据存在本机，配置 GitHub 同步后每次保存自动提交、识别截图、整理文字、给建议全部走你的 API，不内置本地模型。统计只算写下来的数字，缺的项不推算。': 'AIFit stores data locally. With GitHub sync, each save auto-commits; screenshot recognition, text cleanup and suggestions all use your API with no built-in local model. Stats only use logged numbers and do not infer missing fields.',
    '尚未同步的提交': 'Unsynced commits', '准备中…': 'Preparing…',
    '去配置': 'Configure', '取消全选': 'Deselect all',
    '写一段训练描述或选择截图后直接保存，AI 会自动整理；结果会在这里展示并可继续修改。': 'Write a note or pick screenshots and save; AI organizes it, and results appear here for editing.',
    '还没有记录。': 'No records yet.',
    '当前周期还没有训练记录，先保存一次训练或截图，统计会自动汇总。': 'No training in this period yet. Save a workout or screenshot and stats will summarize it.',
    '当前周期还没有训练记录，先补记一次训练，分析才会逐步准确。': 'No training in this period yet. Log a session for analysis to improve.',
    '还没有足够的训练记录，保存几次训练后这里会计算负荷与恢复。': 'Not enough training yet. Load and recovery appear after a few sessions.',
    '按需添加专项挂件（例如半马跑步）；不添加就不占页面。': 'Add optional widgets (e.g. Half-Marathon Running); disabled widgets take no space.',
    'AI 生成后先在页面预览；配置 GitHub 同步和 Access Token 后会写入 data/reports/2026-W52.md。': 'Preview after AI generation; with GitHub sync and an access token configured, it writes to data/reports/2026-W52.md.',
    '近 7 天 / 前 4 周周均容量': 'Last 7 days / prior 4-week average volume',
    '距上次训练休息天数（连续 0 天）': 'Rest days since last session (0 days)',
    '正常': 'Normal', '暂无明显平台期': 'No clear plateau', '周起': 'Week', '容量': 'Volume', '有氧分': 'Cardio pts', '体重/体脂': 'Weight / body fat',
    '区间内至少记录两次体重后显示变化': 'Log weight at least twice in the period to see change',
    '最近已约 30 天没有训练记录，恢复时优先降低首组重量或缩短有氧距离。': 'No training logged for about 30 days; on return, lower the first set weight or shorten cardio.',
    '近 7 天训练': 'Last 7 days', '负荷比（基线不足）': 'Load ratio (baseline low)', '距上次训练': 'Since last session', '0 分': '0 pts',
    '配置 AI 模型后，可按今天可用时间生成训练安排。': 'Configure an AI model to generate a plan for today’s available time.',
    '还没有配置 AI 模型。配置后，每次保存训练或修改目标都会生成针对性建议。': 'AI is not configured. Once set up, every save or goal change produces tailored insights.',
    '可以直接追问，例如“把刚才的跑步安排细化到每天”“我这周硬拉后疲劳，训练怎么调”。': 'Follow up directly, e.g. “Break that running plan into daily sessions” or “I feel fatigued after deadlifts this week.”',
    '教练会保留本轮上下文，并结合你的训练记录回答。': 'The coach keeps this conversation’s context and answers using your training records.',
    '🏃 半马跑步': '🏃 Half-Marathon Running',
    '半马等价预测、备赛计划、趋势、目标配速和心率区间，适合半马备赛期按需添加。': 'Half-marathon equivalent, race plan, trend, target pace and heart-rate zones; add during race preparation.',
    'deepseek-flash 当前对应 DeepSeek-V4.1-Flash；也可切换为 deepseek-v4-pro。训练记录整理会关闭思考以提高结构化速度，教练对话可选择思考强度。': 'deepseek-flash currently maps to DeepSeek-V4.1-Flash; you can switch to deepseek-v4-pro. Log cleanup disables thinking for faster structured output; coach chats support thinking depth.',
    '、报告脚本读的是同一套文件；每次保存自动 commit。数据目录保持默认即可，无需在仓库中手动新建文件夹，首次提交会自动创建路径。建议使用私有仓库，截图和训练记录不会公开。截图未超过约 900KB 时保留原文件；超过后会转成 JPG，并逐步调整质量和尺寸。': '; report scripts read the same files. Auto-commit on every save. Keep the default data path; no manual folders needed, paths are created on first commit. A private repository is recommended so screenshots and records stay private. Images under about 900 KB keep their original format; larger ones convert to JPG with adjusted quality and size.',
    '可在 GitHub → Settings → Developer settings → Fine-grained tokens 中创建 Token，按自己的安全策略选择可访问仓库、权限范围和有效期；通常只需': 'Create a token in GitHub → Settings → Developer settings → Fine-grained tokens. Choose repository access, scope and expiry for your security policy; usually only',
    '。Token 只存在本机浏览器，不会发给别人。': '. The token stays in this browser and is never sent anywhere else.',
    '暂无需要处理的同步问题': 'No sync issues to resolve', '可以正常记录；需要排查时再展开详细检查结果。': 'Logging works normally; expand diagnostics if you need to investigate.',
    '仓库配置': 'Repository config', '还没有填写 GitHub owner 和仓库名。': 'GitHub owner and repository name are not set.',
    '访问 Token': 'Access token', '未填写 Token：可拉取公开仓库，但不能提交或访问私有仓库。': 'No token: public repositories can be pulled, but commits and private repositories are unavailable.',
    '合并规则：一天一个文件，按': 'Merge rules: one file per day, aligned by', '对齐，同一天取后改的那版（': '. For the same day, the later edit wins (',
    '较新）；删除会删掉远端那个天文件，仓库历史里仍可找回。提交时会顺带刷新当月的': ' is newer); deleting removes that remote day file, still recoverable from repository history. Commits also refresh the current month’s',
    '和根': ' and root', '0 天记录 · 0 个力量动作 · 0 条有氧': '0 days · 0 strength exercises · 0 cardio entries',
    '“释放本机图片空间”只删除当前设备上已经同步的原图副本，不会删除训练记录或 GitHub 上的图片；以后需要查看时可重新下载。': '“Free local image space” removes synced original image copies from this device only; records and GitHub images stay intact and can be downloaded again.',
    '导出的 Markdown 与仓库里 TRAINING_LOG.md 的写法一致，可以直接贴回仓库继续沿用原来的流程。': 'Exported Markdown matches TRAINING_LOG.md in the repository and can be pasted back into the existing workflow.',
    '没有可恢复的快照。': 'No snapshots to restore.', '没有可恢复的删除副本。': 'No deleted copies to restore.',
    'AIFit 把数据存在本机，配置 GitHub 同步后每次保存自动提交；识别截图、整理文字、给建议全部走你选的 API，不内置本地模型。统计只算写下来的数字，缺的项不推算。': 'AIFit stores data locally. With GitHub sync, each save auto-commits; screenshot recognition, text cleanup and suggestions all use your API with no built-in local model. Stats use only logged numbers and do not infer missing fields.',
    '火山方舟（豆包）': 'Volcano Ark (Doubao)', '智谱 GLM': 'Zhipu GLM', '自定义（OpenAI 兼容）': 'Custom (OpenAI-compatible)',
    '多模态，文字和截图都能处理；模型名需与账号里开通的推理接入点一致。': 'Multimodal: handles text and screenshots. Model name must match an enabled inference endpoint in your account.',
    'GLM-4V 系列可读手表/跑步机截图，也能做文字解析。': 'GLM-4V models read watch/treadmill screenshots and parse text.',
    '百炼的 OpenAI 兼容模式，qwen-vl 支持图片输入。': 'Bailian OpenAI-compatible mode; qwen-vl supports image input.',
    '多模态；国内网络通常需要代理。': 'Multimodal; a proxy is often needed in mainland China.',
    '官方提供 OpenAI 兼容端点，支持图片输入。': 'Official OpenAI-compatible endpoint with image input.',
    '次/周 · 共 0 次': '/wk · 0 total', '其中力量': 'strength', '训练次数较上一周期减少': 'Sessions decreased vs previous period',
    '急慢性负荷比': 'Acute:chronic load ratio', '提交时会先检查远端版本': 'Checks the remote version before committing',
    '周六': 'Sat', '周日': 'Sun', '周一': 'Mon', '周二': 'Tue', '周三': 'Wed', '周四': 'Thu', '周五': 'Fri',
    '个动作': 'exercises', '次训练': 'sessions', '小时': 'h',
    'AIFit · 智能健身': 'AIFit · Smart Fitness',
    '跳过': 'Skip',
    '曾经，我也很焦虑。': 'I used to feel anxious.',
    '怕跟不上 AI 的发展速度，': 'Afraid of falling behind AI,',
    '怕自己被时代淘汰。': 'afraid of being left behind.',
    '后来，我想明白了：': 'Then it clicked:',
    '练起来': 'Train',
    '模型可以不断迭代，': 'Models keep iterating,',
    '身体也要跟上版本更新。': 'your body deserves upgrades too.',
    '把更好的身体留给更强的模型。': 'Build a stronger body for an even stronger model.',
    '智能健身': 'Smart Fitness',
    '记录': 'Log', '统计': 'Stats', '建议': 'Insights', 'AI 教练': 'AI Coach', '设置': 'Settings',
    '发现新版本': 'New version available',
    '下载安装后即可使用新版本': 'Download and install to use the new version',
    '更新': 'Update',
    '记一笔': 'New entry', '今天': 'Today',
    '📷 上传截图': '📷 Upload screenshots',
    'AI 解析并保存': 'AI parse & save', '清空': 'Clear',
    '保存时会先交给 AI 整理成标准训练数据，原始描述和截图仍会保留；AI 不可用时可重试，或显式选择暂时原样保存。': 'On save, AI formats it into standard training data while preserving your text and screenshots. If AI is unavailable, retry or explicitly save as-is.',
    '累计下降': 'Total descent', '有氧训练压力': 'Cardio training load', '最大摄氧量': 'VO2 max', '恢复心率': 'Recovery HR',
    '偏低': 'Low', '偏高': 'High', '正常': 'Normal', '适中': 'Moderate', '训练记录': 'Training log', '选择问 AI': 'Select for AI', '日期': 'Date',
    '全部': 'All', '力量': 'Strength', '有氧': 'Cardio', '身体': 'Body', '有图': 'With images',
    '从': 'From', '到': 'To', '重置': 'Reset', '清除筛选': 'Clear filters', '继续 AI 整理': 'Continue AI cleanup',
    '逐条分析': 'Analyze one by one', '已选 0 天': '0 days selected', '全选当前列表': 'Select all', '问 AI': 'Ask AI', '取消': 'Cancel',
    '周': 'Week', '月': 'Month', '90 天': '90 days', '年': 'Year', '总览': 'Overview', 'AI 教练解读': 'AI coach summary',
    '近 30 天': 'Last 30 days', '自定义问题': 'Custom question', '恢复与负荷': 'Recovery & load', '近 7 / 28 天': 'Last 7 / 28 days',
    '基于本地记录估算：力量无时长时按 2.5 分钟/组折算；比值仅作趋势参考，不替代身体感受。': 'Estimated from local records: 2.5 min per set when duration is missing. Ratios are trend references only, not a substitute for how you feel.',
    'AI 训练复盘': 'AI training review', '周报 / 月报': 'Weekly / monthly report', '本周': 'This week', '本月': 'This month',
    '生成并推送 GitHub': 'Generate & push to GitHub', '训练日历': 'Training calendar', '近 12 周': 'Last 12 weeks', '点日期看摘要': 'Tap a date for summary',
    '少': 'Less', '多': 'More', '阶段分析': 'Phase analysis', '7 天': '7 days', '28 天': '28 days', '近 28 天': 'Last 28 days',
    '训练次数分布': 'Session distribution', '30 天': '30 days', '半年': '6 months', '跑步趋势': 'Running trends',
    '配速': 'Pace', '心率': 'Heart rate', '时长': 'Duration', '每搏距离': 'Distance per beat',
    '柱为距离，线为所选指标；点按数据点可看单次明细。': 'Bars show distance; the line shows the selected metric. Tap a point for details.',
    '有氧分布': 'Cardio distribution', '力量容量分布': 'Strength volume distribution', '肌群动作分布': 'Muscle-group distribution', '按动作项次': 'By exercise count',
    '力量最好成绩': 'Strength bests', '点击成绩行可查看动作趋势；估算 1RM 由 Epley 公式计算，仅用于观察趋势。': 'Tap a row to view exercise trends. Estimated 1RM uses the Epley formula and is for trend observation only.',
    '动作趋势': 'Exercise trends', '重量': 'Weight', '次数': 'Reps', '纯自重动作显示当次完成总次数；估算值不等于实测极限。': 'Bodyweight exercises show total reps for that session; estimates are not tested maxes.',
    '体重与体脂': 'Weight & body fat', 'AI 今日重点': "Today's AI focus", '刷新': 'Refresh',
    '配置 AI 模型后，会结合最近 7 天训练生成今日重点。': 'Configure an AI model to generate today’s focus from the last 7 days of training.',
    '目标与计划': 'Goals & plan', '自然语言': 'Natural language', '半马备赛': 'Half-marathon', '力量增肌': 'Strength gain', '减脂保肌': 'Fat loss',
    '教练长期备忘': 'Long-term coach notes', '轻量记忆，会随每次问答一起带给 AI，并同步到其他设备': 'Lightweight memory passed to AI with every question and synced across devices',
    '保存目标与备忘并更新建议': 'Save goals & notes and update suggestions',
    '训练目标、教练备忘和其他训练偏好会自动保存，并随 GitHub 同步到其他设备。': 'Goals, coach notes and training preferences save automatically and sync through GitHub.',
    '近期训练数据': 'Recent training data', '仅汇总已记录的训练次数、时长、容量、距离和体重；疲劳判断与训练安排由 AI 生成。': 'Summarizes logged sessions, duration, volume, distance and weight only; fatigue and scheduling come from AI.',
    '练前处方': 'Pre-workout plan', '手动生成': 'Generate manually',
    '按今天可用时间，结合目标、近期负荷和上次训练生成可执行安排。': 'Generate an actionable plan from today’s available time, goals, recent load and last session.',
    '30 分钟': '30 min', '45 分钟': '45 min', '60 分钟': '60 min', '90 分钟': '90 min', '生成今日训练': 'Generate today’s workout',
    '练后分析': 'Post-workout review', '手动更新': 'Update manually', '今日建议还没更新，点击“手动更新”生成。': 'Today’s suggestions are not updated yet. Tap “Update manually” to generate.',
    '思考': 'Thinking', '快速': 'Fast', '标准': 'Standard', '深度': 'Deep', '对话': 'Chats', '新对话': 'New chat', '删除': 'Delete',
    '最近跑步': 'Recent runs', '本周负荷': 'This week’s load', '硬拉进步': 'Deadlift progress', '明天练什么': 'What to train tomorrow',
    '发送': 'Send', 'Enter 发送 · Shift+Enter 换行': 'Enter to send · Shift+Enter for a new line',
    '外观': 'Appearance', '主题': 'Theme', '跟随系统': 'System', '浅色': 'Light', '深色': 'Dark',
    '深色主题': 'Dark themes', '选择后自动切到深色': 'Switches to dark automatically', '默认': 'Default', '基础配色': 'Base palette',
    '东京夜': 'Tokyo Night', '猫布奇诺': 'Catppuccin', '北极圈': 'Nord', '德古拉': 'Dracula', '暮光玫瑰': 'Rosé Pine', '神奈川': 'Kanagawa',
    '默认跟随基础配色；选择精选主题会自动切到深色。': 'Default follows the base palette; selecting a featured theme switches to dark.',
    '浅色主题': 'Light themes', '选择后自动切到浅色': 'Switches to light automatically',
    '东京晨': 'Tokyo Day', '拿铁猫': 'Catppuccin Latte', '极昼': 'Nord Light', '暖纸': 'Gruvbox Light', '晨雾玫瑰': 'Rosé Pine Dawn', '晨林': 'Everforest Light',
    '默认跟随基础配色；选择精选主题会自动切到浅色。': 'Default follows the base palette; selecting a featured theme switches to light.',
    '暖沙': 'Warm Sand', '雾蓝': 'Mist Blue', '薄荷': 'Mint', '薰衣': 'Lavender', '蔷薇': 'Rose',
    '强调色': 'Accent color', '鼠尾草': 'Sage', '杏橙': 'Apricot', '薰衣紫': 'Lavender', '蜜桃粉': 'Peach',
    '每套基础配色会一起调整背景、卡片和强调色；也可以在下方单独改强调色。选择会保存在本机。': 'Each base palette adjusts background, cards and accent together; you can also override the accent below. Saved on this device.',
    '语言': 'Language', '切换后页面会自动刷新。': 'The page reloads automatically after switching.',
    '挂件': 'Widgets', '按需添加': 'Add as needed',
    '把专项能力做成独立挂件，需要时再显示在统计页总览；不启用的挂件不会占用页面，也不会影响已有功能。': 'Focused widgets can be enabled for the Stats overview. Disabled widgets take no space and do not affect existing features.',
    '模型': 'Model', '未配置': 'Not configured',
    '一个模型干两件事：解析文字、读截图、给建议都用它。选一个多模态服务商即可，不用分别配文本和视觉。': 'One model handles parsing text, reading screenshots and suggestions. Pick one multimodal provider; no separate text and vision setup.',
    '服务商': 'Provider', 'API 地址': 'API base URL', '教练对话保留上限': 'Max saved chats',
    'AI 教练可保留多个对话；超出上限时自动移除最久未更新的对话。': 'The AI coach keeps multiple chats; the least recently updated is removed past the limit.',
    '通过本地代理转发（解决浏览器跨域限制）': 'Forward through local proxy (avoids browser CORS)',
    '测试连接': 'Test connection', 'Key 只存在这台设备的浏览器本地存储里，不会上传到别处；导出备份时请自行决定是否分享。': 'The key stays in this device’s browser storage and is not uploaded anywhere. Decide carefully whether to share exported backups.',
    'GitHub 同步': 'GitHub sync',
    '训练数据按天写成': 'Daily training files are written to', '，截图传到': '; screenshots go to', '，和': '; compatible with',
    '仓库 owner': 'Repository owner', '仓库名': 'Repository name', '分支': 'Branch', '数据目录': 'Data path',
    '通过本地代理访问 GitHub（推荐，免跨域问题）': 'Access GitHub through local proxy (recommended, avoids CORS)',
    '打开 app 时自动拉取': 'Auto-pull when opening the app', '保存记录后自动提交': 'Auto-commit after saving',
    '拉取': 'Pull', '提交': 'Commit', '准备中…': 'Preparing…', '同步助手': 'Sync assistant', '正在检查本机状态…': 'Checking local status…',
    '查看详细检查结果': 'View detailed diagnostics', '查看自动检查项': 'View automatic checks', '检查远端更新': 'Check remote updates',
    '重新扫描图片': 'Rescan images', '数据': 'Data', '导出配置': 'Export config', '导入配置': 'Import config',
    '配置包含模型 Key 和 GitHub Token，换手机/重装时用它恢复；文件别随便发人。': 'Config contains your model key and GitHub token. Use it to restore on a new phone or reinstall; do not share it.',
    '导出备份 JSON': 'Export JSON backup', '导出 Markdown': 'Export Markdown', '导出 CSV': 'Export CSV', '导入备份': 'Import backup',
    '压缩修复历史图片': 'Compress & repair old images', '释放本机图片空间': 'Free local image space',
    '重新导入 TRAINING_LOG.md 解析结果': 'Re-import parsed TRAINING_LOG.md', '清空全部记录': 'Clear all records',
    '自动快照': 'Auto snapshots', '最近 5 份': 'Last 5', '保存、删除、清空、导入和恢复前会自动保留记录快照。': 'Snapshots are kept automatically before saving, deleting, clearing, importing and restoring.',
    '回收站与删除记录': 'Trash & deleted records', '本机保留': 'Kept locally',
    '关于': 'About', 'Android 可直接安装 APK；Mac / Windows 可使用 Tauri 桌面版；网页版也可添加到手机主屏幕。': 'Install the APK on Android, use the Tauri desktop app on Mac / Windows, or add the web app to your phone’s home screen.',
    '应用更新': 'App updates', '启动后每天自动检查一次': 'Checks once per day after launch', '检查更新': 'Check for updates',
    '最新版本': 'Latest version', '下载并安装': 'Download & install', '确认操作': 'Confirm action', '确认删除': 'Confirm delete',
    '复位': 'Reset', '撤销': 'Undo', '保存': 'Save', '关闭': 'Close', '编辑': 'Edit', '完成': 'Done', '打开': 'Open', '确定': 'OK',
    '暂无记录': 'No records yet', '还没有训练记录': 'No training records yet', '添加第一条记录': 'Add your first entry',
    '搜索动作、有氧、备注、重量或日期': 'Search exercises, cardio, notes, weight or date',
    '搜索训练记录': 'Search training records', '按记录类型筛选': 'Filter by record type', '开始日期': 'Start date', '结束日期': 'End date',
    '还未选择记录': 'No records selected', '已选择': 'Selected', '选择': 'Select', '已全部加载': 'All loaded', '加载更多': 'Load more',
    '保存成功': 'Saved', '保存失败': 'Save failed', '已复制': 'Copied', '已删除': 'Deleted', '已恢复': 'Restored', '请稍候': 'Please wait',
    '力量训练': 'Strength training', '有氧记录': 'Cardio log', '体重体脂': 'Weight & body fat', '备注': 'Notes',
    '本周训练': 'This week', '目标': 'Goal', '体重': 'Weight', '体脂率': 'Body fat', '训练天数': 'Training days',
    '总容量': 'Total volume', '总距离': 'Total distance', '跑步': 'Running', '骑行': 'Cycling', '其他有氧': 'Other cardio',
    '训练分布': 'Training distribution', '训练容量': 'Training volume', '周频率': 'Weekly frequency', '步频': 'Cadence',
    '估算 1RM': 'Estimated 1RM', '最好成绩': 'Personal bests', '身体': 'Body', '体重变化': 'Weight change', '平均': 'Average',
    '开始分析': 'Start analysis', '重新解析': 'Re-parse', '删除待同步': 'Delete pending sync', '整理中…': 'Organizing…',
    '检查远端': 'Check remote', '提交同步': 'Commit sync', '立即提交': 'Commit now', '提交完成': 'Committed', '提交中…': 'Committing…',
    '正在同步': 'Syncing', '同步完成': 'Sync complete', '同步失败': 'Sync failed', '拉取中…': 'Pulling…', '正在拉取…': 'Pulling…',
    '拉取完成': 'Pull complete', '拉取失败': 'Pull failed', '正在检查更新…': 'Checking for updates…', '已是最新版本': 'Up to date',
    '下载中…': 'Downloading…', '正在下载…': 'Downloading…', '正在安装…': 'Installing…', '更新失败': 'Update failed',
    '正在保存…': 'Saving…', '正在分析…': 'Analyzing…', '分析失败': 'Analysis failed', '还没有配置 AI': 'AI is not configured',
    '去配置 AI': 'Configure AI', '先配置 AI': 'Configure AI first', 'AI 整理': 'AI cleanup', '重新解析并替换草稿？': 'Re-parse and replace draft?',
    '保存中…': 'Saving…', '正在读取本机图片…': 'Reading local images…', '扫描中…': 'Scanning…', '正在扫描图片…': 'Scanning images…',
    '记录已保存': 'Entry saved', '暂无数据': 'No data yet', '还没有数据': 'No data yet', '无法加载': 'Unable to load',
    '当前模型不支持图片': 'Current model does not support images', '当前模型不支持图片，请切换视觉模型。': 'Current model does not support images. Switch to a vision model.',
    '还没有可显示的训练': 'No training to display yet', '还没有可显示的统计': 'No stats to display yet',
    '选择日期': 'Select date', '每日': 'Daily', '每周': 'Weekly', '每月': 'Monthly', '全部时间': 'All time',
    '训练目标': 'Training goal', '当前目标': 'Current goal', '例如：半马跑进 1:50': 'e.g. Half marathon under 1:50',
    '例如：膝盖偶尔不适，深蹲先不加重量': 'e.g. Knee feels off; keep squat weight steady',
    '比赛日期': 'Race date', '填写比赛日期后，会按距离比赛的时间调整阶段和跑量。': 'Set a race date to adjust phases and mileage by time to race.',
    '通用周': 'General week', '基础期': 'Base phase', '强化期': 'Build phase', '专项期': 'Peak phase', '减量期': 'Taper', '比赛周': 'Race week',
    '半马跑步': 'Half-Marathon Running', '半马等价预测': 'Half-marathon equivalent', '半马预测趋势': 'Half-marathon trend',
    '半马备赛计划': 'Half-marathon race plan', '本周完成': 'This week', '跑量': 'Mileage', '参考记录': 'Reference runs',
    '质量跑': 'Quality run', '轻松跑': 'Easy run', '长距离': 'Long run', '力量训练': 'Strength',
    '心率区间': 'Heart-rate zones', '马拉松': 'Marathon', '节奏': 'Threshold', '间歇': 'Intervals',
    '问 AI 训练建议': 'Ask AI for training advice', '较': 'vs', '周前快': 'weeks ago, faster by', '周前慢': 'weeks ago, slower by',
    '动作': 'Exercise', '组次': 'Sets × reps', '项目': 'Type', '距离': 'Distance', '配速': 'Pace', '最快': 'Best',
    '步频': 'Cadence', '步/分钟': 'spm', '踏频': 'Cadence', '爬升': 'Elevation', '功率': 'Power', '热量': 'Calories',
    '详细指标': 'Detailed metrics', '最大步频': 'Max cadence', '平均步频': 'Avg cadence',
    '平均触地时间': 'Avg ground contact', '最短触地时间': 'Min ground contact',
    '平均垂直振幅': 'Avg vertical oscillation', '最大垂直振幅': 'Max vertical oscillation',
    '左侧触地平衡': 'Left contact balance', '右侧触地平衡': 'Right contact balance',
    '平均步幅': 'Avg stride length', '累计步数': 'Total steps', '训练负荷': 'Training load', '恢复时间': 'Recovery time',
    '平均速度': 'Avg speed', '最高速度': 'Max speed', '坡度': 'Incline', '阻力': 'Resistance', '步数': 'Steps',
    '分段明细': 'Splits', '分段': 'Split', '用时': 'Time', '心率': 'Heart rate',
    '户外跑': 'Outdoor Run', '跑步机': 'Treadmill', '单车': 'Cycling', '划船机': 'Rowing', '椭圆机': 'Elliptical',
    '跳绳': 'Jump Rope', '其他有氧': 'Other Cardio', '徒步': 'Hiking',
    '胸': 'Chest', '背': 'Back', '腿': 'Legs', '肩': 'Shoulders', '臂': 'Arms', '核心': 'Core', '其他': 'Other',
    '负荷合理吗': 'Is load reasonable?', '有氧变化': 'Cardio changes', '力量进展': 'Strength progress',
    '体重变化': 'Weight changes', '下周安排': 'Next week plan', '如何开始记录': 'How to start',
    '消耗热量': 'Calories burned', '有氧记录汇总 kcal': 'From logged cardio (kcal)', '有氧记录汇总': 'From logged cardio',
    '累计爬升': 'Total elevation', '按近 28 天记录': 'Based on last 28 days', '数据不足 7 天': 'Less than 7 days of data',
    '含力量时长估算': 'Includes estimated strength time', '按记录时长': 'Logged time only',
    '连续训练': 'Training streak', '近 7 天': 'Last 7 days', '周均': 'Weekly average', '急慢性负荷比': 'Acute:chronic load ratio',
    '数据不足': 'Not enough data', '近两天肌群组数': 'Muscle-group sets (last 2 days)',
    '近两天没有力量训练记录。': 'No strength training in the last two days.',
    '最近跑步分段漂移（正值为后段变慢或心率上升）': 'Recent run drift (positive = slower or higher HR late in run)',
    '近 28 天': 'Last 28 days', '手动生成': 'Manual', 'AI 生成中': 'AI generating',
    '正在生成…': 'Generating…', '正在生成 AI 建议…': 'Generating AI advice…',
    '正在生成 AI 处方…': 'Generating AI plan…', '正在结合近期训练安排今日处方…': 'Building today’s plan from recent training…',
    '正在结合最近训练生成今日重点…': 'Generating today’s focus from recent training…',
    '今天还没生成今日重点，点击刷新结合最近训练生成。': 'No focus yet today. Refresh to generate one from recent training.',
    '更新中…': 'Updating…', '刷新': 'Refresh', '生成中…': 'Generating…',
    '还没有生成练后分析。需要时点击“手动更新”，由 AI 结合最新训练记录生成。': 'No post-workout analysis yet. Tap “Update now” to generate one from the latest training.',
    '点击右上角“手动更新”': 'tap “Update now” in the top right',
    '提交时会先检查远端版本。': 'Remote versions are checked before committing.',
    '提交时会先检查远端版本，并自动上传待传图片。': 'Remote versions are checked before committing, and pending images upload automatically.',
    '图片会在提交时自动压缩并上传。': 'Images are compressed and uploaded automatically on commit.',
    '这些日期还没有远端版本；首次提交会在 GitHub 上创建对应文件。': 'These dates have no remote version yet; the first commit creates the files on GitHub.',
    '本机待同步': 'Local changes pending', '尚未同步的日期': 'Dates not synced yet',
    '不再显示': 'Hide', '加载更多': 'Load more', '收起': 'Collapse', '展开': 'Expand',
    '累计下降': 'Total descent', '有氧训练压力': 'Cardio training load', '最大摄氧量': 'VO2 max', '恢复心率': 'Recovery HR',
    '偏低': 'Low', '偏高': 'High', '正常': 'Normal', '适中': 'Moderate', '训练记录': 'Training log', '统计': 'Stats', '建议': 'Insights', '设置': 'Settings', '教练对话': 'Coach chat',
    '我': 'Me', 'AI 教练': 'AI Coach', '重试': 'Retry', '有用': 'Helpful', '不准': 'Not helpful', '编辑后重发': 'Edit & resend',
    '这份分析是用另一种语言生成的。点击下方按钮按当前语言重新生成。': 'This analysis was generated in another language. Tap below to regenerate it in the current language.',
    '这份处方是用另一种语言生成的。点击下方按钮按当前语言重新生成。': 'This plan was generated in another language. Tap below to regenerate it in the current language.',
    '重新生成处方': 'Regenerate plan', '重新生成': 'Regenerate', '重新尝试': 'Try again',
    '还没有今日处方。选择可用时长后点击生成，AI 会给出热身、主训练和调整方案。': 'No plan for today yet. Pick your available time and generate; AI will outline warm-up, main work and adjustments.'
  };

  var ATTR_EN = {
    '搜索训练记录': 'Search training records', '应用版本': 'App version', '关闭更新提示': 'Close update notice',
    '主题模式': 'Theme mode', '深色主题': 'Dark themes', '浅色主题': 'Light themes', '基础配色': 'Base palette', '强调色': 'Accent color',
    '跳过启动动画': 'Skip splash', '主导航': 'Main navigation', '语言': 'Language',
    '想说点什么就写在这里，比如哪里不舒服、最后一组有没有辅助（可留空）': 'Add a note, e.g. how you feel or whether the last set used assistance (optional)',
    '搜索动作、有氧、备注、重量或日期': 'Search exercises, cardio, notes, weight or date'
  };

  var TERM = {
    '户外跑': 'Outdoor Run', '跑步机': 'Treadmill', '单车': 'Cycling', '划船机': 'Rowing', '椭圆机': 'Elliptical',
    '跳绳': 'Jump Rope', '其他有氧': 'Other Cardio', '徒步': 'Hiking',
    '胸': 'Chest', '背': 'Back', '腿': 'Legs', '肩': 'Shoulders', '臂': 'Arms', '核心': 'Core', '其他': 'Other',
    '最大步频': 'Max cadence', '平均步频': 'Avg cadence', '平均触地时间': 'Avg ground contact',
    '最短触地时间': 'Min ground contact', '平均垂直振幅': 'Avg vertical oscillation',
    '最大垂直振幅': 'Max vertical oscillation', '左侧触地平衡': 'Left contact balance',
    '右侧触地平衡': 'Right contact balance', '平均步幅': 'Avg stride length', '累计步数': 'Total steps',
    '训练负荷': 'Training load', '恢复时间': 'Recovery time', '平均速度': 'Avg speed', '最高速度': 'Max speed',
    '坡度': 'Incline', '阻力': 'Resistance', '步数': 'Steps', '踏频': 'Cadence', '功率': 'Power'
  };

  var RULES = [
    [/^近 (\d+) 天$/, 'Last $1 days'], [/^(\d+) 天$/, '$1 days'], [/^(\d+) 周$/, '$1 weeks'],
    [/^力量 (\d+) 个动作 · (.+)$/, 'Strength · $1 exercises · $2'],
    [/^有氧 (.+)$/, function (_, s) { return 'Cardio ' + s.replace(/户外跑|跑步机|单车|划船机|椭圆机|跳绳|其他有氧|徒步/g, function (k) { return TERM[k] || k; }); }],
    [/^均 (\d+)$/, 'Avg $1'], [/^高 (\d+)$/, 'Max $1'], [/^低 (\d+)$/, 'Min $1'],
    [/^(\d+) 分$/, '$1 min'], [/^(\d+) 项$/, '$1 items'], [/^(\d+) 段$/, '$1 splits'],
    [/^力量 (\d+)分 · 有氧 (\d+)分$/, 'Strength $1m · Cardio $2m'],
    [/^(\d+) 天记录等待提交$/, '$1 days pending commit'],
    [/^(\d+) 天记录$/, '$1 days'],
    [/^(\d+) 张图片$/, '$1 images'],
    [/^(\d+) 天尚未首次提交，或在最近同步后有修改；下次提交前会先合并远端。$/, '$1 days not committed yet or changed since the last sync; remote changes merge before the next commit.'],
    [/^(\d+) 天记录 · (\d+) 个力量动作 · (\d+) 条有氧$/, '$1 days · $2 strength exercises · $3 cardio entries'],
    [/^展开其余 (\d+) 天$/, 'Show remaining $1 days'],
    [/^展开其余 (\d+) 项$/, 'Show remaining $1 items'],
    [/^含估算 · (\d+) 组$/, 'Includes estimates · $1 sets'],
    [/^已选 (\d+) 天$/, '$1 days selected'], [/^已选 (\d+) 条$/, '$1 selected'], [/^共 (\d+) 条$/, '$1 entries'],
    [/^第 (\d+) 周$/, 'Week $1'], [/^第 (\d+) 天$/, 'Day $1'], [/^(\d+) 次$/, '$1 sessions'],
    [/^(\d+) 分钟$/, '$1 min'], [/^(\d+) 小时$/, '$1 h'], [/^(\d+) 秒$/, '$1 s'],
    [/^较 (\d+) 周前快 (.+)$/, '$2 faster than $1 weeks ago'], [/^较 (\d+) 周前慢 (.+)$/, '$2 slower than $1 weeks ago'],
    [/^综合近 90 天 (\d+) 次跑步 · (.+)$/, '$1 runs in 90 days · $2'],
    [/^距离比赛 (\d+) 天$/, '$1 days to race'], [/^距比赛 (\d+) 天$/, '$1 days to race'],
    [/^(\d+) 月$/, 'Month $1'], [/^(\d+) 年$/, 'Year $1'],
    [/^目标 (\d+) 次$/, 'Goal $1 sessions'], [/^(\d+) 组$/, '$1 sets'], [/^(\d+) 组 \/ (\d+) 次$/, '$1 sets / $2 reps'],
    [/^(\d+)分$/, '$1m'], [/^力量 (\d+) · 有氧 (\d+)$/, 'Strength $1 · Cardio $2'], [/^力量 (\d+)分 · 有氧 (\d+)分$/, 'Strength $1m · Cardio $2m'],
    [/^数据不足 (\d+) 天$/, 'Not enough data ($1 days)'], [/^近 12 周 · (\d+) 天$/, 'Last 12 weeks · $1 days'],
    [/^(\d+)月$/, '$1'], [/^(\d+) 次\/周 · 共 (\d+) 次$/, '$1 / week · $2 total'],
    [/^力量容量 · (\d+) 组$/, 'Strength volume · $1 sets'], [/^有氧分钟 · (\d+) km$/, 'Cardio minutes · $1 km'],
    [/^力量 (.+) · 有氧 (.+)$/, 'Strength $1 · Cardio $2'],
    [/^次\/周 · 共 (\d+) 次$/, 'per week · $1 total'],
    [/^有氧分钟 · ([\d.]+) km$/, 'Cardio minutes · $1 km'],
    [/^今日 · (\d+) 分钟$/, 'Today · $1 min'],
    [/^(\d{2})\/(\d{2}) · (\d+) 分钟$/, '$1/$2 · $3 min'],
    [/^(\d+) 分 (\d+) 秒$/, '$1m $2s'],
    [/^(\d+(?:\.\d+)?) 步\/分钟$/, '$1 spm'],
    [/^(\d+(?:\.\d+)?) 毫秒$/, '$1 ms'],
    [/^(\d+(?:\.\d+)?) 厘米$/, '$1 cm'],
    [/^(\d+(?:\.\d+)?) 米$/, '$1 m'],
    [/^(\d+) 步$/, '$1 steps'],
    [/^(\d+(?:\.\d+)?) 公里\/小时$/, '$1 km/h'],
    [/^(\d+) 毫升\/公斤\/分钟$/, '$1 mL/kg/min'],
    [/^(\d+)分 (\d+)秒$/, '$1m $2s'],
    [/^已休息 (\d+) 天$/, '$1 rest days'], [/^分段明细 · (\d+) 段$/, 'Splits · $1'], [/^最高 (\d+) · 最低 — bpm$/, 'Max $1 · Min — bpm'], [/^对话 (\d+)$/, 'Chat $1'], [/^0 \/ 1 已启用$/, '0 / 1 enabled']
  ];

  function dirty(node) {
    var p = node && node.parentNode;
    if (!p || p.nodeType !== 1) return false;
    if (p.closest && p.closest('script,style,textarea,code,pre,.no-i18n,[data-no-i18n],.entry-note,.entry-original,.chat-bubble')) return true;
    if (p.closest && p.closest('.coach-bubble') && !p.closest('button,.btn,.mini-btn,.coach-actions,.coach-citations,.proposal-actions,.proposal-batch-actions')) return true;
    return false;
  }

  function translateText(text) {
    if (lang !== 'en') return text;
    var m = String(text).match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (!m) return text;
    var core = m[2];
    if (!/[\u4e00-\u9fff]/.test(core)) return text;
    if (Object.prototype.hasOwnProperty.call(EN, core)) return m[1] + EN[core] + m[3];
    if (Object.prototype.hasOwnProperty.call(TERM, core)) return m[1] + TERM[core] + m[3];
    for (var i = 0; i < RULES.length; i++) {
      if (RULES[i][0].test(core)) return m[1] + core.replace(RULES[i][0], RULES[i][1]) + m[3];
    }
    // Local stats summaries are multi-sentence text nodes; translate known sentence templates in place.
    var out = core;
    var subs = [
      [/共 (\d+) 次训练、(.+?)，其中力量 (\d+) 次、有氧 (\d+) 次。/g, 'Total: $1 sessions, $2 (strength $3, cardio $4).'],
      [/训练次数较上一周期增加 (\d+)%。/g, 'Sessions increased $1% vs previous period.'],
      [/训练次数较上一周期减少 (\d+)%。/g, 'Sessions decreased $1% vs previous period.'],
      [/力量容量上升 (\d+)%。/g, 'Strength volume increased $1%.'],
      [/力量容量下降 (\d+)%。/g, 'Strength volume decreased $1%.'],
      [/最新体重 ([\d.]+) kg。/g, 'Latest weight $1 kg.'],
      [/体重增加 ([\d.]+) kg。/g, 'Weight increased $1 kg.'],
      [/体重下降 ([\d.]+) kg。/g, 'Weight decreased $1 kg.'],
      [/体重持平 ([\d.]+) kg。/g, 'Weight unchanged ($1 kg).'],
      [/最近 7 天力量容量约为前 4 周周均的 ([\d.]+) 倍，注意睡眠和疲劳，避免连续大幅加量。/g, 'Strength volume over the last 7 days is about $1× the prior 4-week weekly average; watch sleep and fatigue and avoid repeated large jumps.'],
      [/最近已约 (\d+) 天没有训练记录，恢复时优先降低首组重量或缩短有氧距离。/g, 'No training logged for about $1 days; on return, lower the first set weight or shorten cardio.'],
      [/(.+?) 近期估算 1RM 变化不大，可检查组次安排、恢复和动作质量。/g, '$1: estimated 1RM has changed little recently; check set/rep setup, recovery and technique.'],
      [/自重/g, 'BW'],
      [/(\d+)分 (\d+)秒/g, '$1m $2s'],
      [/(\d+)小时(\d+)分/g, '$1h $2m'],
      [/(\d+) 组 \/ (\d+) 次 · 含估算/g, '$1 sets / $2 reps · incl. estimates'],
      [/(\d+) 组 \/ (\d+) 次/g, '$1 sets / $2 reps'],
      [/最高 (\d+) · 最低 — bpm/g, 'Max $1 · Min — bpm'],
      [/分段明细 · (\d+) 段/g, 'Splits · $1'],
      [/已休息 (\d+) 天/g, '$1 rest days'],
      [/次训练/g, 'sessions'],
      [/按近 (\d+) 天记录/g, 'Based on last $1 days']
    ];
    for (var j = 0; j < subs.length; j++) out = out.replace(subs[j][0], subs[j][1]);
    if (out !== core) return m[1] + out + m[3];
    return text;
  }

  function translateAttr(el, name) {
    if (lang !== 'en' || !el || el.nodeType !== 1) return;
    var val = el.getAttribute(name);
    if (!val || !/[\u4e00-\u9fff]/.test(val)) return;
    var out = ATTR_EN[val] || EN[val];
    if (out) el.setAttribute(name, out);
  }

  function walk(root) {
    if (!root || lang !== 'en') return;
    if (root.nodeType === 3) {
      if (!dirty(root)) {
        var next = translateText(root.nodeValue);
        if (next !== root.nodeValue) root.nodeValue = next;
      }
      return;
    }
    if (root.nodeType !== 1 && root.nodeType !== 11) return;
    if (root.nodeType === 1) {
      if (root.matches && root.matches('script,style,textarea,code,pre,.no-i18n,[data-no-i18n]')) return;
      ['placeholder', 'title', 'aria-label', 'alt'].forEach(function (a) { translateAttr(root, a); });
      if (root.tagName === 'OPTION' && !dirty(root)) {
        var ot = translateText(root.textContent);
        if (ot !== root.textContent) root.textContent = ot;
      }
    }
    var child = root.firstChild;
    while (child) { walk(child); child = child.nextSibling; }
  }

  function syncButtons() {
    var box = document.getElementById('languageMode');
    if (!box) return;
    Array.prototype.forEach.call(box.querySelectorAll('[data-lang]'), function (btn) {
      var active = btn.dataset.lang === lang;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function setLang(next) {
    try {
      var saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      saved.settings = saved.settings || {};
      saved.settings.language = next === 'en' ? 'en' : 'zh';
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch (e) {}
    location.reload();
  }

  var observer = null;
  function start() {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    if (lang === 'en') {
      document.title = 'AIFit · Smart Fitness';
      walk(document.body);
    }
    observer = new MutationObserver(function (mutations) {
      if (lang !== 'en') return;
      for (var i = 0; i < mutations.length; i++) {
        var m = mutations[i];
        if (m.type === 'childList') {
          for (var j = 0; j < m.addedNodes.length; j++) walk(m.addedNodes[j]);
        } else if (m.type === 'characterData') {
          if (!dirty(m.target)) {
            var next = translateText(m.target.nodeValue);
            if (next !== m.target.nodeValue) m.target.nodeValue = next;
          }
        } else if (m.type === 'attributes' && m.target.nodeType === 1) {
          translateAttr(m.target, m.attributeName);
        }
      }
      syncButtons();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'title', 'aria-label', 'alt'] });
    document.addEventListener('click', function (e) {
      var btn = e.target.closest && e.target.closest('#languageMode [data-lang]');
      if (!btn) return;
      if (btn.dataset.lang !== lang) setLang(btn.dataset.lang);
    });
    window.addEventListener('storage', function (e) {
      if (e.key === STORAGE_KEY) location.reload();
    });
    syncButtons();
  }

  window.CFI18n = {
    get lang() { return lang; },
    get isEnglish() { return lang === 'en'; },
    term: function (text) { return lang === 'en' ? (TERM[text] || EN[text] || text) : text; },
    t: function (text) { return translateText(text); },
    setLang: setLang,
    apply: walk,
    start: start
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
