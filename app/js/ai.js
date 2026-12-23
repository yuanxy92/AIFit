/* AI 接口：OpenAI 兼容协议，可选本地代理转发 */
(function (global) {
  'use strict';

  const AI = {};

  AI.presets = {
    deepseek: {
      label: 'DeepSeek',
      base: 'https://api.deepseek.com',
      model: 'deepseek-flash',
      canVision: true,
      hint: 'deepseek-flash 当前对应 DeepSeek-V4.1-Flash；也可切换为 deepseek-v4-pro。训练记录整理会关闭思考以提高结构化速度，教练对话可选择思考强度。',
    },
    ark: {
      label: '火山方舟（豆包）',
      base: 'https://ark.cn-beijing.volces.com/api/v3',
      model: 'doubao-seed-1-6-vision-250815',
      canVision: true,
      hint: '多模态，文字和截图都能处理；模型名需与账号里开通的推理接入点一致。',
    },
    zhipu: {
      label: '智谱 GLM',
      base: 'https://open.bigmodel.cn/api/paas/v4',
      model: 'glm-4.6v',
      canVision: true,
      hint: 'GLM-4V 系列可读手表/跑步机截图，也能做文字解析。',
    },
    dashscope: {
      label: '通义千问',
      base: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      model: 'qwen-vl-max',
      canVision: true,
      hint: '百炼的 OpenAI 兼容模式，qwen-vl 支持图片输入。',
    },
    openai: {
      label: 'OpenAI',
      base: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      canVision: true,
      hint: '多模态；国内网络通常需要代理。',
    },
    gemini: {
      label: 'Google Gemini',
      base: 'https://generativelanguage.googleapis.com/v1beta/openai',
      model: 'gemini-2.0-flash',
      canVision: true,
      hint: '官方提供 OpenAI 兼容端点，支持图片输入。',
    },
    custom: {
      label: '自定义（OpenAI 兼容）',
      base: '',
      model: '',
      canVision: true,
      hint: '任何兼容 /chat/completions 的服务，例如本地 Ollama、vLLM、公司内网网关。',
    },
  };

  function trimBase(base) {
    return String(base || '').trim().replace(/\/+$/, '');
  }

  function safeJSON(text) {
    if (!text) return null;
    let t = String(text).trim();
    t = t.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    const start = t.indexOf('{');
    const end = t.lastIndexOf('}');
    if (start >= 0 && end > start) t = t.slice(start, end + 1);
    try { return JSON.parse(t); } catch (e) { return null; }
  }

  function endpoint(cfg) {
    const base = trimBase(cfg.base);
    if (!base) throw new Error('还没有填写 API 地址');
    if (!cfg.model) throw new Error('还没有填写模型名');
    const target = `${base}/chat/completions`;
    const useProxy = !!cfg.useProxy && cfg.proxyBase;
    return {
      url: useProxy ? `${cfg.proxyBase}/proxy` : target,
      payload: useProxy ? { url: target } : {},
      useProxy,
    };
  }

  function authHeaders(cfg) {
    const headers = { 'Content-Type': 'application/json' };
    if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
    return headers;
  }

  function messageText(msg) {
    const content = msg && msg.content;
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) return content.map((c) => (typeof c === 'string' ? c : c.text || '')).join('');
    return '';
  }

  function isDeepSeek(cfg) {
    return cfg?.preset === 'deepseek' || /deepseek\.com/i.test(cfg?.base || '');
  }

  function applyDeepSeekOptions(body, cfg, options = {}) {
    if (!isDeepSeek(cfg)) return body;
    if (options.structured) {
      body.thinking = { type: 'disabled' };
      delete body.reasoning_effort;
      return body;
    }
    const effort = options.effort === 'max' ? 'max' : (options.effort === 'fast' ? 'fast' : 'high');
    if (effort === 'fast') {
      body.thinking = { type: 'disabled' };
      delete body.reasoning_effort;
    } else {
      body.thinking = { type: 'enabled' };
      body.reasoning_effort = effort;
      // 思考模式下 temperature 等参数不生效，显式删除避免误导。
      delete body.temperature;
      delete body.top_p;
      delete body.presence_penalty;
      delete body.frequency_penalty;
    }
    if (body.stream) body.stream_options = { include_usage: true };
    return body;
  }

  async function readError(res) {
    const raw = await res.text().catch(() => '');
    let msg = raw.slice(0, 500);
    try {
      const j = JSON.parse(raw);
      msg = j.error?.message || j.message || msg;
    } catch (_) { /* 保留原始错误文本 */ }
    return new Error(`HTTP ${res.status}：${msg || res.statusText}`);
  }

  async function request(cfg, body, signal) {
    const ep = endpoint(cfg);
    const payload = ep.useProxy ? { ...ep.payload, body } : body;
    const res = await fetch(ep.url, {
      method: 'POST',
      headers: authHeaders(cfg),
      body: JSON.stringify(payload),
      signal,
    });
    if (!res.ok) throw await readError(res);
    const data = await res.json();
    const text = messageText(data.choices?.[0]?.message);
    if (text.trim()) return text;
    if (data.choices?.[0]?.finish_reason === 'length') {
      throw new Error('模型把 token 都花在思考上，没输出正文；请重试或换响应更快的模型。');
    }
    throw new Error('返回里没有正文（message.content 为空）');
  }

  async function* streamRequest(cfg, body, signal) {
    const ep = endpoint(cfg);
    const payload = ep.useProxy ? { ...ep.payload, body } : body;
    const res = await fetch(ep.url, {
      method: 'POST',
      headers: authHeaders(cfg),
      body: JSON.stringify(payload),
      signal,
    });
    if (!res.ok) throw await readError(res);

    const contentType = res.headers.get('Content-Type') || '';
    if (!res.body || contentType.includes('application/json')) {
      const data = await res.json();
      const text = messageText(data.choices?.[0]?.message);
      if (text) yield { type: 'content', text };
      yield { type: 'done', finishReason: data.choices?.[0]?.finish_reason || null };
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let finishReason = null;

    const handleLine = (line) => {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith('data:')) return null;
      const dataText = trimmed.slice(5).trim();
      if (!dataText || dataText === '[DONE]') return dataText === '[DONE]' ? { done: true } : null;
      let data;
      try { data = JSON.parse(dataText); } catch (_) { return null; }
      const choice = data.choices?.[0] || {};
      const delta = choice.delta || choice.message || {};
      const events = [];
      if (data.usage) events.push({ type: 'usage', usage: data.usage });
      const reasoning = delta.reasoning_content || delta.reasoning;
      if (reasoning) events.push({ type: 'reasoning', text: reasoning });
      const text = messageText(delta);
      if (text) events.push({ type: 'content', text });
      if (choice.finish_reason) {
        finishReason = choice.finish_reason;
        events.push({ type: 'done', finishReason });
      }
      return events.length ? events : null;
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline;
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);
        const result = handleLine(line);
        if (Array.isArray(result)) yield* result;
        else if (result?.done) return;
      }
    }
    if (buffer.trim()) {
      const result = handleLine(buffer);
      if (Array.isArray(result)) yield* result;
    }
    yield { type: 'done', finishReason };
  }

  AI.test = async function (cfg) {
    const out = await request(cfg, applyDeepSeekOptions({
      model: cfg.model,
      messages: [{ role: 'user', content: '只回复两个字：可用' }],
      temperature: 0,
      max_tokens: 64,
    }, cfg, { structured: true }));
    return String(out).trim().slice(0, 40);
  };

  const TRAINING_PROMPT = `你是健身记录整理助手。请结合用户给出的文字（可能是语音转写）和一张或多张训练截图，整理成标准训练记录，只输出 JSON，不要解释。
JSON 结构：
{
  "date":"YYYY-MM-DD 或空",
  "dateReason":"日期来自截图标题、设备时间、用户文字还是日期选择器；没有明确依据时说明使用选择器日期",
  "strengthMinutes":数字或null,
  "strength":[{"exercise":"动作中文名","group":"胸|背|腿|肩|臂|核心|其他","perSide":false,"sets":[{"weight":数字或0,"reps":数字,"sets":数字,"note":"该组备注或空字符串"}],"note":"动作备注或空字符串"}],
  "cardio":[{"kind":"户外跑|跑步机|单车|划船机|椭圆机|跳绳|其他有氧","distanceKm":数字或null,"sec":秒数或null,"paceSec":平均配速，每公里秒数或null,"bestPaceSec":最快/最佳实际配速，每公里秒数或null,"hrAvg":平均心率或null,"hrMax":最大心率或null,"hrMin":最小心率或null,"cadenceSpm":平均步频/踏频或null,"elevationGainM":累计爬升米数或null,"powerAvgW":平均功率瓦数或null,"kcal":千卡或null,"extraMetrics":[{"label":"指标中文名","value":数字,"unit":"单位"}],"splits":[{"label":"第 1 公里|第 1 圈|分段 1","distanceKm":每段距离公里数或null,"sec":该段用时秒数或null,"paceSec":该段配速每公里秒数或null,"hrAvg":该段平均心率或null,"elevationGainM":该段爬升米数或null}],"note":"备注或空字符串"}],
  "body":{"weight":数字或null,"bodyfat":数字或null,"waist":数字或null},
  "notes":["需要保留的主观感受、伤痛、天气、路线、器械等信息"],
  "empty":false
}
规则：
1. 文字和截图互为补充；冲突时优先采用更清晰、更接近训练设备原始记录的数字，并在 notes 说明不确定项。
2. 只写明确出现或用户明确表达的数据；看不清、没有的数字填 null，不要猜测、不要根据配速反推缺失距离之外的指标。例外：用户没有提供训练总时长，但截图的心率、配速、步频或桨频等图表横轴能看出训练持续范围，或配速/心率区间给出了累计时长时，请根据图表横轴终点或区间累计估算本次总时长并填入对应时长字段（有氧训练填 sec，力量训练填 strengthMinutes；可四舍五入到最近的 10 秒或整分钟），同时在 notes 中注明“时长按截图图表估算约 X 分钟”；完全看不到时间轴时才填 null。此规则适用于力量、跑步、单车、划船等所有训练类型。需要仔细查看所有截图的顶部汇总、“详情”页和各图表页：心率、步频、配速、功率等都要区分平均、最大、最小/最快；图表纵轴刻度、曲线起点、心率区间平均值、单公里或单圈数据不能当作整场训练的最大/最小值。例如只有“平均心率 150、最大心率 160”时，hrMin 必须为 null，不能把纵轴最低刻度或热身起点当成最小心率。
3. 可自重动作（引体向上、负重引体、对握引体、双杠臂屈伸、俯卧撑、平板支撑、卷腹等）用户未提负重时按自重处理，weight 填 0；若用户明确说加负重/挂片/腰带负重，weight 填“额外负重”的 kg 数，不要填总体重，exercise 保留原动作名。“重量×次数×组数”分别对应 weight/reps/sets。若用户说“5x5”且没有重量，sets 为 5、reps 为 5、weight 为 0。
4. 时间统一换算成秒；paceSec 是平均配速、bestPaceSec 是最快/最佳实际配速，均为每公里秒数，形如 8'13" 换算为 493。步频使用“步/分钟”，踏频使用设备原值并在 extraMetrics 中注明；爬升统一为米，功率统一为瓦。所有运动类型（力量、跑步、单车、划船等）的总时长都优先采用截图或文字明确给出的数值；若未直接给出但截图中有时长横轴或累计区间，按第 2 条估算，力量填入 strengthMinutes、有氧填入 sec，并在 notes 中注明；只有既没有明确时长也没有可用时间轴时才填 null，不要只按组数、距离或配速推算。
5. 多张截图属于同一次训练时合并为一条记录，不要重复计算同一组数据。若同一长截图被切成按顺序排列的多个分段，相邻分段存在重叠，重叠区域、相同汇总数字和重复出现的分段表头只能计算一次。
6. 用户的口语化描述要提炼成短句训练备注，不要整段照抄原文；每条 notes 尽量不超过 80 个汉字，cardio.note 只放该有氧项目的简短补充。疼痛、疲劳、辅助、距离修正等关键信息不能丢失，完整原文由 App 单独保存。
7. 如果文字和图片都没有可记录的训练内容，返回 {"empty":true}。
8. 日期必须以系统给出的“日期基准”为准；“今天、昨天、前天”等相对日期按该基准换算。只有文字或截图明确显示日期时才能改年份/日期，不要根据历史训练内容猜测年份；没有明确日期时返回日期选择器中的日期。
9. strength[].exercise 保留用户原文和截图中的具体动作名（如“双杠臂屈伸”“俯身哑铃飞鸟”），不要替换成器械不同、部位不同或更宽泛的动作；只有明确是同一动作的常见简称才可规范化。
10. 逐公里、单圈或分段表只放入 splits：仅当截图明确列出逐公里/逐圈/逐分段的独立用时、配速或心率时填写，label 使用截图中的序号或名称；只有总距离、总时长、配速曲线或心率/配速区间分布时 splits 填 []，不要按总数据拆分推算，最多保留 60 段。未单列但明确属于整场汇总的重要运动参数放入 extraMetrics，例如最大步频、平均步幅、平均/最短触地时间、垂直振幅、累计步数、训练负荷、恢复时间等；label 使用截图中的中文名称，value 只放数字，unit 放短单位。不要重复已经单列的字段，最多保留 12 项；无法确定单位或归属的数字放入 notes，不要硬填。`;

  function localDateISO(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  AI.extractTraining = async function (cfg, input) {
    const text = String((input && input.text) || '').trim();
    const images = ((input && input.images) || []).map((image) => {
      if (typeof image === 'string') return { url: image, label: '' };
      return { url: image && image.url, label: String((image && image.label) || '') };
    }).filter((image) => !!image.url);
    if (!text && !images.length) throw new Error('请先填写训练描述或选择截图');

    const now = input && input.now ? new Date(input.now) : new Date();
    const dayAnchor = Number.isNaN(now.getTime()) ? new Date() : new Date(now.getTime());
    // 与训练记录一致：每天 04:00 才切换到新的一天。
    dayAnchor.setHours(dayAnchor.getHours() - 4);
    const today = localDateISO(dayAnchor);
    const yesterdayDate = new Date(dayAnchor.getTime());
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterday = localDateISO(yesterdayDate);
    const selectedDate = /^\d{4}-\d{2}-\d{2}$/.test(input && input.selectedDate)
      ? input.selectedDate
      : today;
    const dateContext = `\n\n日期基准：今天是 ${today}，昨天是 ${yesterday}；用户在日期选择器中选择的日期是 ${selectedDate}。只有文字或截图明确给出其他日期时才覆盖这些基准，不得自行使用其他年份。`;
    const instruction = String((input && input.instruction) || '').trim();

    const userContent = [{
      type: 'text',
      text: TRAINING_PROMPT
        + dateContext
        + (instruction ? `\n\n本次任务补充要求：\n${instruction}` : '')
        + (text ? `\n\n用户本次输入：\n${text}` : '\n\n本次只有截图，请按截图识别。'),
    }];
    images.forEach((image) => {
      if (image.label) userContent.push({ type: 'text', text: image.label });
      userContent.push({ type: 'image_url', image_url: { url: image.url } });
    });

    const out = await request(cfg, applyDeepSeekOptions({
      model: cfg.model,
      temperature: 0,
      max_tokens: 8000,
      messages: [
        { role: 'system', content: '你只输出合法 JSON。多张图是同一场训练的不同截图或同一长截图的连续分段，必须合并成一条记录，并去除重叠重复内容。' },
        { role: 'user', content: userContent },
      ],
    }, cfg, { structured: true }));
    const json = safeJSON(out);
    if (!json) throw new Error('模型没有返回可解析的 JSON');
    return json;
  };

  AI.extractFromImage = async function (cfg, dataUrl) {
    return AI.extractTraining(cfg, { images: [dataUrl] });
  };

  AI.extractFromShot = async function (cfg, dataUrls, text) {
    return AI.extractTraining(cfg, { images: dataUrls || [], text: text || '' });
  };

  AI.extractFromText = async function (cfg, text) {
    return AI.extractTraining(cfg, { text });
  };

  AI.titleConversation = async function (cfg, userMessage, assistantMessage, signal) {
    const userText = String(userMessage || '').trim().slice(0, 1200);
    if (!userText) throw new Error('对话内容为空');
    const assistantText = String(assistantMessage || '').trim().slice(0, 600);
    const out = await request(cfg, applyDeepSeekOptions({
      model: cfg.model,
      temperature: 0.3,
      max_tokens: 48,
      messages: [
        {
          role: 'system',
          content: '你是对话标题生成器。根据健身教练对话内容，输出一个简短中文标题，4 到 8 个汉字，只输出标题本身，不要引号、标点或解释。例如：硬拉进步检查、本周负荷评估、半马配速建议。',
        },
        {
          role: 'user',
          content: `用户：${userText}${assistantText ? `\n教练：${assistantText}` : ''}`,
        },
      ],
    }, cfg, { structured: true }), signal);
    return String(out || '').trim();
  };

  AI.chatStream = async function (cfg, options = {}) {
    const messages = Array.isArray(options.messages) ? options.messages.slice(-40) : [];
    if (options.system) messages.unshift({ role: 'system', content: options.system });
    if (!messages.some((m) => m.role === 'user')) throw new Error('请先输入问题');

    const body = applyDeepSeekOptions({
      model: cfg.model,
      temperature: 0.4,
      max_tokens: options.maxTokens || 12000,
      stream: true,
      messages,
    }, cfg, { effort: options.effort || 'high' });

    let content = '';
    let reasoning = '';
    let finishReason = null;
    for await (const ev of streamRequest(cfg, body, options.signal)) {
      if (ev.type === 'reasoning') {
        reasoning += ev.text;
        options.onReasoning?.(reasoning);
      } else if (ev.type === 'content') {
        content += ev.text;
        options.onDelta?.(content, ev.text);
      } else if (ev.type === 'usage') {
        options.onUsage?.(ev.usage);
      } else if (ev.type === 'done') {
        finishReason = ev.finishReason;
      }
    }

    if (!content.trim()) {
      if (reasoning.trim()) {
        const err = new Error('模型只返回了思考过程、没有最终回答，请重试或切换为快速模式。');
        err.reasoning = reasoning;
        throw err;
      }
      throw new Error('返回里没有正文，请重试。');
    }
    if (finishReason === 'length') {
      options.onWarning?.('输出达到长度上限，后半部分可能被截断；可以让教练继续展开。');
    }
    return content;
  };

  AI.analyze = async function (cfg, context, question, signal) {
    let text = '';
    await AI.analyzeStream(cfg, context, question, {
      signal,
      onDelta: (full) => { text = full; },
    });
    return text;
  };

  AI.analyzeStream = async function (cfg, context, question, handlers = {}) {
    const system = `你是一位有 10 年经验的力量与耐力教练，同时懂运动生理学。用户在做长期力量+有氧训练记录（硬拉、卧推、深蹲、引体、跑步、单车）。
要求：
1. 先看数据再下结论，引用具体数字（重量、次数、周容量、配速、心率）。
2. 输出 3～5 条建议，每条一句话结论 + 一至两句依据与具体做法（组次、重量、频率）。
3. 指出 1 个最需要修正的问题，并给出本周就能执行的调整。
4. 中文、口语化、不要客套话、不要重复题目、不要编造数据中没有的指标。
5. 用 Markdown 小标题与短列表；如果数据不足，明确说缺什么。

当前训练数据 JSON：
${JSON.stringify(context, null, 1)}`;
    return AI.chatStream(cfg, {
      ...handlers,
      system,
      effort: handlers.effort || 'high',
      messages: [{
        role: 'user',
        content: question || '请分析短期（近 4 周）与长期（近 3 个月）趋势，给出下一阶段的训练建议。',
      }],
    });
  };

  AI.safeJSON = safeJSON;
  global.CFAI = AI;
})(typeof window !== 'undefined' ? window : globalThis);