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
      hint: '多模态，文字和截图都能处理。账号里可用的是 deepseek-flash 和 deepseek-v4-pro；两者都会先“思考”，所以单次响应偏慢。',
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

  async function request(cfg, body) {
    const base = trimBase(cfg.base);
    if (!base) throw new Error('还没有填写 API 地址');
    if (!cfg.model) throw new Error('还没有填写模型名');
    const target = `${base}/chat/completions`;
    const useProxy = !!cfg.useProxy && cfg.proxyBase;
    const url = useProxy ? `${cfg.proxyBase}/proxy` : target;
    const payload = useProxy ? { url: target, body } : body;
    const headers = { 'Content-Type': 'application/json' };
    if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;

    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(payload) });
    const raw = await res.text();
    if (!res.ok) {
      let msg = raw.slice(0, 300);
      try { const j = JSON.parse(raw); msg = j.error?.message || j.message || msg; } catch (e) {}
      throw new Error(`HTTP ${res.status}：${msg}`);
    }
    let data;
    try { data = JSON.parse(raw); } catch (e) { throw new Error('返回内容不是 JSON'); }
    const msg = data.choices?.[0]?.message || {};
    const content = msg.content;
    if (typeof content === 'string' && content.trim()) return content;
    if (Array.isArray(content) && content.length) return content.map((c) => c.text || '').join('');
    if (data.choices?.[0]?.finish_reason === 'length') throw new Error('模型把 token 都花在思考上，没输出正文；把 max_tokens 调大或换非推理模型');
    throw new Error('返回里没有正文（message.content 为空）');
  }

  AI.test = async function (cfg) {
    const out = await request(cfg, {
      model: cfg.model,
      messages: [{ role: 'user', content: '只回复两个字：可用' }],
      temperature: 0,
      max_tokens: 64,
    });
    return String(out).trim().slice(0, 40);
  };

  const OCR_PROMPT = `你是健身记录整理助手。请读取这张截图里的训练数据，只输出 JSON，不要任何解释。
JSON 结构：
{"date":"YYYY-MM-DD 或空","strength":[{"exercise":"动作中文名","sets":[{"weight":数字或0,"reps":数字,"sets":数字}]}],"cardio":[{"kind":"户外跑|跑步机|单车|划船机|椭圆机|跳绳","distanceKm":数字或null,"sec":秒数或null,"hrAvg":数字或null,"hrMax":数字或null,"kcal":数字或null}],"body":{"weight":数字或null,"bodyfat":数字或null},"note":"截图里其它值得记录的信息"}
规则：
1. 只写截图里明确出现的数字，看不清或没有的填 null，不要猜测、不要补算。
2. 自重动作 weight 填 0。
3. 力量训练的“重量×次数×组数”分别对应 weight/reps/sets。
4. 时间是手表或设备截图上的总时长，换算成秒。
5. 如果整张图没有任何训练数据，返回 {"empty":true}。`;

  AI.extractFromImage = async function (cfg, dataUrl) {
    const text = await request(cfg, {
      model: cfg.model,
      temperature: 0,
      max_tokens: 3000,
      messages: [
        { role: 'system', content: '你只输出合法 JSON。' },
        {
          role: 'user',
          content: [
            { type: 'text', text: OCR_PROMPT },
            { type: 'image_url', image_url: { url: dataUrl } },
          ],
        },
      ],
    });
    const json = safeJSON(text);
    if (!json) throw new Error('模型没有返回可解析的 JSON');
    return json;
  };

  AI.extractFromShot = async function (cfg, dataUrls, text) {
    const content = [{ type: 'text', text: OCR_PROMPT + (text ? `\n\n用户补充的文字：${text}` : '') }];
    (dataUrls || []).forEach((u) => content.push({ type: 'image_url', image_url: { url: u } }));
    const out = await request(cfg, {
      model: cfg.model,
      temperature: 0,
      max_tokens: 3000,
      messages: [
        { role: 'system', content: '你只输出合法 JSON。多张图是同一场训练的不同截图，合并成一条记录；数字冲突时以更清晰的那张为准。' },
        { role: 'user', content },
      ],
    });
    const json = safeJSON(out);
    if (!json) throw new Error('模型没有返回可解析的 JSON');
    return json;
  };

  AI.extractFromText = async function (cfg, text) {
    const out = await request(cfg, {
      model: cfg.model,
      temperature: 0,
      max_tokens: 3000,
      messages: [
        { role: 'system', content: '你只输出合法 JSON，不要解释。' },
        {
          role: 'user',
          content: `把下面这段训练记录整理成 JSON，结构同：{"date":"YYYY-MM-DD 或空","strength":[{"exercise":"动作","sets":[{"weight":0,"reps":8,"sets":4}]}],"cardio":[{"kind":"户外跑|跑步机|单车|划船机|椭圆机","distanceKm":null,"sec":null,"hrAvg":null,"hrMax":null,"kcal":null}],"body":{},"note":""}。只写原文出现的数字，缺失填 null。\n\n${text}`,
        },
      ],
    });
    const json = safeJSON(out);
    if (!json) throw new Error('模型没有返回可解析的 JSON');
    return json;
  };

  AI.analyze = async function (cfg, context, question) {
    const sys = `你是一位有 10 年经验的力量与耐力教练，同时懂运动生理学。用户在做长期力量+有氧训练记录（硬拉、卧推、深蹲、引体、跑步、单车）。
要求：
1. 先看数据再下结论，引用具体数字（重量、次数、周容量、配速、心率）。
2. 输出 3～5 条建议，每条一句话结论 + 一至两句依据与具体做法（组次、重量、频率）。
3. 指出 1 个最需要修正的问题，并给出本周就能执行的调整。
4. 中文、口语化、不要客套话、不要重复题目、不要编造数据中没有的指标。
5. 用 Markdown 小标题与短列表，总长度控制在 500 字以内。`;
    const user = `我的训练数据结构化摘要如下（JSON）：\n${JSON.stringify(context, null, 1)}\n\n${question ? `我的问题：${question}` : '请分析短期（近 4 周）与长期（近 3 个月）趋势，给出下一阶段的训练建议。'}`;
    return request(cfg, {
      model: cfg.model,
      temperature: 0.4,
      max_tokens: 3000,
      messages: [
        { role: 'system', content: sys },
        { role: 'user', content: user },
      ],
    });
  };

  AI.safeJSON = safeJSON;
  global.CFAI = AI;
})(typeof window !== 'undefined' ? window : globalThis);