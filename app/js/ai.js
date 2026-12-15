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

  const TRAINING_PROMPT = `你是健身记录整理助手。请结合用户给出的文字（可能是语音转写）和一张或多张训练截图，整理成标准训练记录，只输出 JSON，不要解释。
JSON 结构：
{
  "date":"YYYY-MM-DD 或空",
  "strength":[{"exercise":"动作中文名","group":"胸|背|腿|肩|手臂|核心|其他","perSide":false,"sets":[{"weight":数字或0,"reps":数字,"sets":数字,"note":"该组备注或空字符串"}],"note":"动作备注或空字符串"}],
  "cardio":[{"kind":"户外跑|跑步机|单车|划船机|椭圆机|跳绳|其他有氧","distanceKm":数字或null,"sec":秒数或null,"paceSec":每公里秒数或null,"hrAvg":数字或null,"hrMax":数字或null,"kcal":数字或null,"note":"备注或空字符串"}],
  "body":{"weight":数字或null,"bodyfat":数字或null,"waist":数字或null},
  "notes":["需要保留的主观感受、伤痛、天气、路线、器械等信息"],
  "empty":false
}
规则：
1. 文字和截图互为补充；冲突时优先采用更清晰、更接近训练设备原始记录的数字，并在 notes 说明不确定项。
2. 只写明确出现或用户明确表达的数据；看不清、没有的数字填 null，不要猜测、不要根据配速反推缺失距离之外的指标。
3. 自重动作 weight 填 0；“重量×次数×组数”分别对应 weight/reps/sets。若用户说“5x5”且没有重量，sets 为 5、reps 为 5、weight 为 0。
4. 时间统一换算成秒；配速 paceSec 是每公里秒数。
5. 多张截图属于同一次训练时合并为一条记录，不要重复计算同一组数据。
6. 用户的口语化描述要转成简洁训练备注，但不要丢失疼痛、疲劳、辅助、距离修正等关键信息。
7. 如果文字和图片都没有可记录的训练内容，返回 {"empty":true}。`;

  AI.extractTraining = async function (cfg, input) {
    const text = String((input && input.text) || '').trim();
    const dataUrls = (input && input.images) || [];
    if (!text && !dataUrls.length) throw new Error('请先填写训练描述或选择截图');

    const userContent = [{
      type: 'text',
      text: TRAINING_PROMPT + (text ? `\n\n用户本次输入：\n${text}` : '\n\n本次只有截图，请按截图识别。'),
    }];
    dataUrls.forEach((u) => userContent.push({ type: 'image_url', image_url: { url: u } }));

    const out = await request(cfg, {
      model: cfg.model,
      temperature: 0,
      max_tokens: 4000,
      messages: [
        { role: 'system', content: '你只输出合法 JSON。多张图是同一场训练的不同截图，必须合并成一条记录。' },
        { role: 'user', content: userContent },
      ],
    });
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