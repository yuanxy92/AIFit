/*! Generated from nanoharness@2.1.0 by scripts/build-agent.mjs. Do not edit by hand; run "npm run agent:build".
 * MIT License
 * 
 * Copyright (c) 2026 buildwithnikhil
 * 
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 * 
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 * 
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
(() => {
  var __defProp = Object.defineProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // node_modules/nanoharness/dist/chunk-SFSSQY7M.js
  function defineTool(tool) {
    return tool;
  }

  // node_modules/nanoharness/dist/chunk-VXKVESFR.js
  function appendUser(history, text) {
    const last = history.at(-1);
    if (last?.role === "user") {
      const blocks = typeof last.content === "string" ? [{ type: "text", text: last.content }] : last.content;
      return [...history.slice(0, -1), { role: "user", content: [...blocks, { type: "text", text }] }];
    }
    return [...history, { role: "user", content: text }];
  }
  function appendUserInPlace(messages, text) {
    const next = appendUser(messages, text);
    messages.splice(0, messages.length, ...next);
  }
  var has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  var MAX_DEPTH = 256;
  var TooDeep = class extends Error {
  };
  var MAX_PATTERN_INPUT = 1e5;
  function regex(pattern) {
    try {
      return new RegExp(pattern, "u");
    } catch {
      return new RegExp(pattern);
    }
  }
  function typeOf(v) {
    if (v === null) return "null";
    if (Array.isArray(v)) return "array";
    return typeof v;
  }
  function matchesType(v, t) {
    if (t === "integer") return Number.isInteger(v);
    return typeOf(v) === t;
  }
  function deepEqual(a, b, depth = 0) {
    if (depth > MAX_DEPTH) throw new TooDeep("value is nested too deeply");
    if (a === b) return true;
    if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a)) {
      const other = b;
      return a.length === other.length && a.every((v, i) => deepEqual(v, other[i], depth + 1));
    }
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => has(b, k) && deepEqual(a[k], b[k], depth + 1));
  }
  function canonical(v, depth = 0) {
    if (depth > MAX_DEPTH) throw new TooDeep("value is nested too deeply");
    if (v === null || typeof v !== "object") return JSON.stringify(v) ?? "undefined";
    if (Array.isArray(v)) return `[${v.map((x) => canonical(x, depth + 1)).join(",")}]`;
    const o = v;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k], depth + 1)}`).join(",")}}`;
  }
  var list = (v) => Array.isArray(v) ? v : [];
  function validate(value, schema, path = "input") {
    try {
      return check(value, schema, path, 0);
    } catch (e) {
      if (e instanceof TooDeep) return `${path}: nested too deeply to check`;
      throw e;
    }
  }
  function check(value, schema, path, depth) {
    if (depth > MAX_DEPTH) throw new TooDeep("schema or value is nested too deeply");
    if (schema.type !== void 0) {
      const types = Array.isArray(schema.type) ? schema.type : [schema.type];
      if (!types.some((t) => matchesType(value, t))) {
        return `${path}: expected ${types.join("|")}, got ${typeOf(value)}`;
      }
    }
    if (Array.isArray(schema.enum) && !schema.enum.some((e) => deepEqual(e, value))) {
      return `${path}: must be one of ${schema.enum.map((e) => JSON.stringify(e)).join(", ")}`;
    }
    if (has(schema, "const") && !deepEqual(value, schema.const)) {
      return `${path}: must equal ${JSON.stringify(schema.const)}`;
    }
    if (typeof value === "number") {
      if (typeof schema.minimum === "number" && value < schema.minimum) return `${path}: must be >= ${schema.minimum}`;
      if (typeof schema.maximum === "number" && value > schema.maximum) return `${path}: must be <= ${schema.maximum}`;
      if (typeof schema.exclusiveMinimum === "number" && value <= schema.exclusiveMinimum) return `${path}: must be > ${schema.exclusiveMinimum}`;
      if (typeof schema.exclusiveMaximum === "number" && value >= schema.exclusiveMaximum) return `${path}: must be < ${schema.exclusiveMaximum}`;
      if (typeof schema.multipleOf === "number" && schema.multipleOf > 0) {
        const q = value / schema.multipleOf;
        if (Math.abs(q - Math.round(q)) > 1e-9 * Math.max(1, Math.abs(q))) return `${path}: must be a multiple of ${schema.multipleOf}`;
      }
    }
    if (typeof value === "string") {
      const length = [...value].length;
      if (typeof schema.minLength === "number" && length < schema.minLength) return `${path}: must be at least ${schema.minLength} characters`;
      if (typeof schema.maxLength === "number" && length > schema.maxLength) return `${path}: must be at most ${schema.maxLength} characters`;
      if (typeof schema.pattern === "string") {
        if (value.length > MAX_PATTERN_INPUT) return `${path}: too long to check against its pattern`;
        let re;
        try {
          re = regex(schema.pattern);
        } catch {
          return `${path}: the schema has an invalid pattern`;
        }
        if (!re.test(value)) return `${path}: must match ${schema.pattern}`;
      }
    }
    if (typeOf(value) === "object") {
      const obj = value;
      const props = schema.properties ?? {};
      for (const key of schema.required ?? []) {
        if (!has(obj, key)) return `${path}.${key}: required`;
      }
      for (const [key, sub] of Object.entries(props)) {
        if (has(obj, key)) {
          const err = check(obj[key], sub, `${path}.${key}`, depth + 1);
          if (err) return err;
        }
      }
      const extra = schema.additionalProperties;
      if (extra === false) {
        const k = Object.keys(obj).find((key) => !has(props, key));
        if (k !== void 0) return `${path}.${k}: not allowed`;
      } else if (extra && typeof extra === "object") {
        for (const key of Object.keys(obj)) {
          if (has(props, key)) continue;
          const err = check(obj[key], extra, `${path}.${key}`, depth + 1);
          if (err) return err;
        }
      }
    }
    if (Array.isArray(value)) {
      if (typeof schema.minItems === "number" && value.length < schema.minItems) return `${path}: needs at least ${schema.minItems} items`;
      if (typeof schema.maxItems === "number" && value.length > schema.maxItems) return `${path}: allows at most ${schema.maxItems} items`;
      if (schema.uniqueItems === true && new Set(value.map((v) => canonical(v))).size !== value.length) return `${path}: items must be unique`;
      if (schema.items && typeof schema.items === "object" && !Array.isArray(schema.items)) {
        for (let i = 0; i < value.length; i++) {
          const err = check(value[i], schema.items, `${path}[${i}]`, depth + 1);
          if (err) return err;
        }
      }
    }
    for (const sub of list(schema.allOf)) {
      const err = check(value, sub, path, depth + 1);
      if (err) return err;
    }
    const anyOf = list(schema.anyOf);
    if (anyOf.length > 0 && !anyOf.some((sub) => check(value, sub, path, depth + 1) === null)) return `${path}: does not match any allowed schema`;
    const oneOf = list(schema.oneOf);
    if (oneOf.length > 0) {
      const n = oneOf.filter((sub) => check(value, sub, path, depth + 1) === null).length;
      if (n !== 1) return `${path}: must match exactly one allowed schema (matched ${n})`;
    }
    return null;
  }
  function stringify(v) {
    if (typeof v === "string") return v;
    if (v === void 0) return "";
    return JSON.stringify(v) ?? "";
  }
  async function runTool(tool, input, opts, base) {
    const { signal } = opts;
    const ms = opts.toolTimeoutMs;
    if (!signal && !ms) return tool.run(input, { ...base });
    const ctl = new AbortController();
    const cleanups = [];
    const guards = [];
    if (signal) {
      guards.push(
        new Promise((_, reject) => {
          const onAbort = () => {
            ctl.abort();
            reject(new Error("Aborted"));
          };
          if (signal.aborted) return onAbort();
          signal.addEventListener("abort", onAbort, { once: true });
          cleanups.push(() => signal.removeEventListener("abort", onAbort));
        })
      );
    }
    if (ms) {
      guards.push(
        new Promise((_, reject) => {
          const timer = setTimeout(() => {
            ctl.abort();
            reject(new Error(`Tool timed out after ${ms}ms`));
          }, ms);
          cleanups.push(() => clearTimeout(timer));
        })
      );
    }
    try {
      const running = Promise.resolve().then(() => tool.run(input, { ...base, signal: ctl.signal }));
      running.catch(() => {
      });
      return await Promise.race([running, ...guards]);
    } finally {
      for (const cleanup of cleanups) cleanup();
    }
  }
  function truncate(content, max) {
    if (content.length <= max) return content;
    const reserve = `
[truncated ${content.length} characters]`.length;
    let keep = max - reserve;
    const cut = (n) => n > 0 && /[\uD800-\uDBFF]/.test(content[n - 1]) ? n - 1 : n;
    if (keep <= 0) return content.slice(0, cut(max));
    keep = cut(keep);
    return `${content.slice(0, keep)}
[truncated ${content.length - keep} characters]`;
  }
  async function execute(call, tools, opts, seen, base) {
    let isError = false;
    let content;
    if (opts.signal?.aborted) {
      isError = true;
      content = "Aborted before the tool could run.";
    } else {
      try {
        content = await dispatch(call, tools, opts, seen, base);
      } catch (e) {
        isError = true;
        content = e instanceof Error ? e.message : String(e);
      }
    }
    if (opts.onToolResult) {
      try {
        const out = await opts.onToolResult({ call, content, isError });
        if (typeof out !== "string") throw new TypeError("onToolResult must return a string");
        content = out;
      } catch {
        isError = true;
        content = "The tool result could not be processed.";
      }
    }
    if (opts.maxToolResultChars !== void 0) content = truncate(content, opts.maxToolResultChars);
    return { type: "tool_result", tool_use_id: call.id, content, ...isError && { is_error: true } };
  }
  async function dispatch(call, tools, opts, seen, base) {
    if (call.error) throw new Error(`Invalid tool call: ${call.error}`);
    const tool = tools.get(call.name);
    if (!tool) throw new Error(`Unknown tool: ${call.name}`);
    if (opts.maxRepeatedCalls !== void 0) {
      const key = `${call.name}:${canonical(call.input)}`;
      const n = (seen.get(key) ?? 0) + 1;
      seen.set(key, n);
      if (n > opts.maxRepeatedCalls) {
        throw new Error(`Repeated identical call to ${call.name} blocked; try a different approach`);
      }
    }
    if (opts.onToolCall) {
      const decision = await opts.onToolCall(call);
      if (decision !== "allow") {
        throw new Error(typeof decision === "object" ? `Denied: ${decision.deny}` : "Denied by policy");
      }
    }
    if (opts.signal?.aborted) throw new Error("Aborted before the tool could run.");
    let input = call.input;
    if (tool.parse) {
      const parsed = tool.parse(input);
      if (!parsed.ok) throw new Error(`Invalid input: ${parsed.error}`);
      input = parsed.value;
    } else {
      const err = validate(input, tool.schema);
      if (err) throw new Error(`Invalid input: ${err}`);
    }
    return stringify(await runTool(tool, input, opts, base));
  }
  async function* stream(opts) {
    const { adapter, signal, maxTurns = 20 } = opts;
    const tools = /* @__PURE__ */ new Map();
    for (const t of opts.tools ?? []) {
      if (tools.has(t.name)) throw new Error(`Duplicate tool name: ${t.name}`);
      tools.set(t.name, t);
    }
    const specs = [...tools.values()].map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.schema
    }));
    const messages = typeof opts.prompt === "string" ? [{ role: "user", content: opts.prompt }] : [...opts.prompt];
    const usage = { inputTokens: 0, outputTokens: 0 };
    const budget = opts.budget ?? (opts.maxModelCalls !== void 0 ? { used: 0, max: opts.maxModelCalls } : void 0);
    const credit = (u) => {
      usage.inputTokens += u.inputTokens;
      usage.outputTokens += u.outputTokens;
      opts.onUsage?.(u);
    };
    const base = { depth: opts.depth ?? 0, budget, addUsage: credit };
    const concurrency = Math.max(1, Math.floor(opts.toolConcurrency ?? 1));
    let finalText = "";
    let stopReason = "max_turns";
    const seen = /* @__PURE__ */ new Map();
    const maxEvalRetries = opts.maxEvalRetries ?? 2;
    let evalRetries = 0;
    for (let turn = 0; turn < maxTurns; turn++) {
      stopReason = "max_turns";
      if (signal?.aborted) {
        stopReason = "aborted";
        break;
      }
      if (budget && budget.used >= budget.max) {
        stopReason = "budget_exceeded";
        break;
      }
      if (budget) budget.used++;
      let res;
      const started = Date.now();
      try {
        const req = { system: opts.system, messages: [...messages], tools: specs, signal };
        if (opts.streaming && adapter.stream) {
          for await (const ev of adapter.stream(req)) {
            if (ev.type === "text_delta") yield { type: "text_delta", text: ev.text };
            else res = ev.response;
          }
          if (!res) throw new Error("The adapter's stream ended without a response");
        } else {
          res = await adapter.complete(req);
        }
      } catch (e) {
        yield { type: "model_call", durationMs: Date.now() - started, error: signal?.aborted ? "aborted" : e instanceof Error ? e.message : String(e) };
        if (signal?.aborted) {
          stopReason = "aborted";
          break;
        }
        throw e;
      }
      if (res.usage) credit(res.usage);
      yield { type: "model_call", durationMs: Date.now() - started, stopReason: res.stopReason, ...res.usage ? { usage: res.usage } : {} };
      if (res.stopReason === "max_tokens" && res.content.some((b) => b.type === "tool_use")) {
        finalText = res.content.map((b) => b.type === "text" ? b.text : "").join("");
        stopReason = "max_tokens";
        break;
      }
      if (res.content.length > 0) messages.push({ role: "assistant", content: res.content });
      const calls = [];
      finalText = "";
      for (const block of res.content) {
        if (block.type === "text") {
          finalText += block.text;
          yield { type: "text", text: block.text };
        } else if (block.type === "tool_use") {
          calls.push(block);
          yield { type: "tool_call", call: block };
        }
      }
      if (res.stopReason === "refusal") {
        stopReason = "refusal";
        break;
      }
      if (calls.length === 0) {
        if (res.stopReason === "max_tokens") {
          stopReason = "max_tokens";
          break;
        }
        stopReason = "end_turn";
        if (opts.evaluate) {
          const verdict = await opts.evaluate({ finalText, messages });
          if (verdict !== true) {
            const feedback = typeof verdict === "object" && typeof verdict.feedback === "string" && verdict.feedback.trim() ? verdict.feedback : "Your answer was rejected. Please try again.";
            yield { type: "eval_rejected", feedback };
            stopReason = "eval_failed";
            if (evalRetries >= maxEvalRetries) break;
            evalRetries++;
            appendUserInPlace(messages, feedback);
            continue;
          }
        }
        break;
      }
      const results = [];
      if (concurrency === 1) {
        for (const call of calls) {
          const t = Date.now();
          const result2 = await execute(call, tools, opts, seen, base);
          results.push(result2);
          yield { type: "tool_result", result: result2, durationMs: Date.now() - t };
        }
      } else {
        let next = 0;
        const out = new Array(calls.length);
        const took = new Array(calls.length);
        const worker = async () => {
          while (next < calls.length) {
            const i = next++;
            const t = Date.now();
            out[i] = await execute(calls[i], tools, opts, seen, base);
            took[i] = Date.now() - t;
          }
        };
        await Promise.all(Array.from({ length: Math.min(concurrency, calls.length) }, worker));
        for (const [i, result2] of out.entries()) {
          results.push(result2);
          yield { type: "tool_result", result: result2, durationMs: took[i] };
        }
      }
      messages.push({ role: "user", content: results });
    }
    const result = { messages, finalText, stopReason, usage };
    yield { type: "done", result };
    return result;
  }
  async function run(opts) {
    const onEvent = opts.onEvent;
    return drain(stream(opts), onEvent && ((event) => onEvent(event)));
  }
  async function drain(it, onEvent) {
    for (; ; ) {
      const next = await it.next();
      if (next.done) return next.value;
      if (!onEvent) continue;
      try {
        await onEvent(next.value);
      } catch (e) {
        await it.return(void 0).catch(() => {
        });
        throw e;
      }
    }
  }

  // node_modules/nanoharness/dist/index.js
  function allowTools(names) {
    const allowed = new Set(names);
    return (call) => allowed.has(call.name) ? "allow" : { deny: `tool "${call.name}" is not allowed` };
  }
  function markUntrusted(tag = "untrusted_tool_output") {
    if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(tag)) throw new Error(`markUntrusted(): invalid tag "${tag}" (use letters, digits, _ and -)`);
    const close = new RegExp(`</${tag}>`, "gi");
    return ({ content }) => `<${tag}>
${content.replace(close, `<\\/${tag}>`)}
</${tag}>`;
  }
  var RETRYABLE_STATUS = /* @__PURE__ */ new Set([408, 429, 500, 502, 503, 504, 529]);
  var BRAND = /* @__PURE__ */ Symbol.for("nanoharness.AdapterError");
  var AdapterError = class _AdapterError extends Error {
    constructor(message, opts = {}) {
      super(message, opts.cause === void 0 ? void 0 : { cause: opts.cause });
      __publicField(this, "status");
      __publicField(this, "retryAfterMs");
      __publicField(this, "retryable");
      this.name = "AdapterError";
      this.status = opts.status;
      this.retryAfterMs = opts.retryAfterMs;
      this.retryable = opts.retryable ?? (opts.status !== void 0 && RETRYABLE_STATUS.has(opts.status));
      Object.defineProperty(this, BRAND, { value: true });
    }
    static [Symbol.hasInstance](value) {
      if (this !== _AdapterError) return Function.prototype[Symbol.hasInstance].call(this, value);
      return typeof value === "object" && value !== null && value[BRAND] === true;
    }
  };
  function sleep(ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(signal.reason);
      const onAbort = () => {
        clearTimeout(timer);
        reject(signal.reason);
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      }, ms);
      signal?.addEventListener("abort", onAbort, { once: true });
    });
  }
  async function* readSSE(body) {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let partial = [];
    let partialLength = 0;
    let skipLF = false;
    let event;
    let data = [];
    const dispatch2 = function* () {
      if (data.length > 0) yield { event, data: data.join("\n") };
      event = void 0;
      data = [];
    };
    const handle = function* (line) {
      if (line === "") return yield* dispatch2();
      if (line.startsWith(":")) return;
      const colon = line.indexOf(":");
      const field = colon === -1 ? line : line.slice(0, colon);
      let val = colon === -1 ? "" : line.slice(colon + 1);
      if (val.startsWith(" ")) val = val.slice(1);
      if (field === "event") event = val;
      else if (field === "data") data.push(val);
    };
    try {
      for (; ; ) {
        const { done, value } = await reader.read();
        let chunk = done ? decoder.decode() : decoder.decode(value, { stream: true });
        if (skipLF && chunk !== "") {
          if (chunk.startsWith("\n")) chunk = chunk.slice(1);
          skipLF = false;
        }
        let start = 0;
        for (let i = 0; i < chunk.length; i++) {
          const c = chunk.charCodeAt(i);
          if (c !== 10 && c !== 13) continue;
          const line = partial.length ? partial.join("") + chunk.slice(start, i) : chunk.slice(start, i);
          partial = [];
          partialLength = 0;
          yield* handle(line);
          if (c === 13) {
            if (i + 1 === chunk.length) skipLF = true;
            else if (chunk.charCodeAt(i + 1) === 10) i++;
          }
          start = i + 1;
        }
        if (start < chunk.length) {
          partial.push(chunk.slice(start));
          partialLength += chunk.length - start;
          if (partialLength > MAX_SSE_LINE) throw new AdapterError("The stream sent a line longer than 16 MB", { retryable: false });
        }
        if (done) {
          if (partial.length) yield* handle(partial.join(""));
          yield* dispatch2();
          return;
        }
      }
    } finally {
      reader.cancel().catch(() => {
      });
    }
  }
  var MAX_SSE_LINE = 16 * 1024 * 1024;
  function retryDelayMs(header, attempt) {
    if (header) {
      const seconds = Number(header);
      if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1e3;
      const at = Date.parse(header);
      if (!Number.isNaN(at)) return Math.max(0, at - Date.now());
    }
    return 500 * 2 ** attempt * (0.5 + Math.random() * 0.5);
  }
  var RETRYABLE = /* @__PURE__ */ new Set([408, 429, 500, 502, 503, 504, 529]);
  var ERROR_BODY_LIMIT = 1e3;
  async function errorBody(res) {
    if (!res.body) return "";
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let text = "";
    try {
      while (text.length <= ERROR_BODY_LIMIT) {
        const { done, value } = await reader.read();
        if (done) return text + decoder.decode();
        text += decoder.decode(value, { stream: true });
      }
    } catch {
      return text;
    } finally {
      reader.cancel().catch(() => {
      });
    }
    return `${text.slice(0, ERROR_BODY_LIMIT)}... [truncated]`;
  }
  function endpoint(name, baseUrl, path, allowInsecureHttp) {
    let u;
    try {
      u = new URL(baseUrl);
    } catch {
      throw new Error(`${name}: invalid baseUrl "${baseUrl}"`);
    }
    const local = u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "[::1]";
    if (u.protocol !== "https:" && !(u.protocol === "http:" && (local || allowInsecureHttp))) {
      throw new Error(`${name}: baseUrl must use https (http is only allowed for localhost, or with allowInsecureHttp), so the API key is never sent in clear text`);
    }
    if (u.username || u.password) throw new Error(`${name}: baseUrl must not contain credentials`);
    return `${u.origin}${u.pathname.replace(/\/+$/, "")}${path}`;
  }
  function mergeHeaders(defaults, extra = {}) {
    const out = {};
    for (const [k, v] of Object.entries(defaults)) out[k.toLowerCase()] = v;
    for (const [k, v] of Object.entries(extra)) out[k.toLowerCase()] = v;
    return out;
  }
  var MAX_BODY = 64 * 1024 * 1024;
  async function readText(name, res) {
    if (!res.body) return "";
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    const parts = [];
    let size = 0;
    try {
      for (; ; ) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BODY) throw new AdapterError(`${name} sent a reply larger than 64 MB`, { retryable: false });
        parts.push(decoder.decode(value, { stream: true }));
      }
    } finally {
      reader.cancel().catch(() => {
      });
    }
    parts.push(decoder.decode());
    return parts.join("");
  }
  async function readJson(name, res) {
    const text = await readText(name, res);
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      throw new AdapterError(`${name} returned invalid JSON: ${text.slice(0, 200)}`, { cause: e });
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new AdapterError(`${name} returned an unexpected body: ${text.slice(0, 200)}`);
    return data;
  }
  function requester(name, opts, url, headers, retryable) {
    if (typeof opts.fetch !== "function") throw new Error(`${name}: fetch is required (pass the global fetch, or your own)`);
    const send = opts.fetch;
    const maxRetries = opts.maxRetries ?? 2;
    return async function request(payload, signal) {
      for (let attempt = 0; ; attempt++) {
        let res;
        try {
          res = await send(url, {
            method: "POST",
            signal,
            // Never follow a redirect: the request carries your API key and the whole conversation.
            redirect: "error",
            headers: mergeHeaders({ "content-type": "application/json", ...headers }, opts.headers),
            body: payload
          });
        } catch (e) {
          const cause = e.cause?.message ?? "";
          if (!signal?.aborted && /redirect/i.test(cause)) {
            throw new AdapterError(`${name}: the server answered with a redirect, which is never followed so your API key and conversation stay with baseUrl`, { cause: e, retryable: false });
          }
          throw e;
        }
        if (res.ok) return res;
        const retryAfterMs = Math.min(retryDelayMs(res.headers.get("retry-after"), attempt), 3e4);
        if (!retryable.has(res.status) || attempt >= maxRetries) {
          throw new AdapterError(`${name} error ${res.status}: ${await errorBody(res)}`, {
            status: res.status,
            ...res.headers.has("retry-after") ? { retryAfterMs } : {}
          });
        }
        await res.body?.cancel().catch(() => {
        });
        await sleep(retryAfterMs, signal);
      }
    };
  }
  function toolBlock(id, name, json) {
    try {
      const parsed = JSON.parse(json || "{}");
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return { type: "tool_use", id, name, input: parsed };
      return { type: "tool_use", id, name, input: {}, error: "arguments must be a JSON object" };
    } catch {
      return { type: "tool_use", id, name, input: {}, error: "arguments were not valid JSON" };
    }
  }
  var OPENAI_STOP = {
    stop: "end_turn",
    tool_calls: "tool_use",
    function_call: "tool_use",
    length: "max_tokens",
    content_filter: "refusal"
  };
  function toOpenAIMessages(system, messages) {
    const out = [];
    if (system) out.push({ role: "system", content: system });
    for (const m of messages) {
      if (typeof m.content === "string") {
        out.push({ role: m.role, content: m.content });
        continue;
      }
      const blocks = m.content;
      const text = blocks.filter((b) => b.type === "text").map((b) => b.text).join("");
      if (m.role === "assistant") {
        const toolCalls = blocks.filter((b) => b.type === "tool_use").map((b) => ({ id: b.id, type: "function", function: { name: b.name, arguments: JSON.stringify(b.input) } }));
        if (!text && toolCalls.length === 0) continue;
        out.push({ role: "assistant", content: text || null, ...toolCalls.length ? { tool_calls: toolCalls } : {} });
      } else {
        for (const b of blocks) {
          if (b.type === "tool_result") {
            out.push({ role: "tool", tool_call_id: b.tool_use_id, content: b.is_error ? `Error: ${b.content}` : b.content });
          }
        }
        if (text) out.push({ role: "user", content: text });
      }
    }
    return out;
  }
  function assemble(text, calls, finish, usage, refusal = "") {
    if (refusal) return { content: [{ type: "text", text: refusal }], stopReason: "refusal", ...usage ? { usage } : {} };
    const content = [];
    if (text) content.push({ type: "text", text });
    for (const tc of calls) content.push(toolBlock(tc.id, tc.name, tc.args));
    return {
      content,
      // "length" wins over tool calls: arguments cut off by the token limit are incomplete and must not run.
      stopReason: finish === "length" ? "max_tokens" : content.some((b) => b.type === "tool_use") ? "tool_use" : OPENAI_STOP[finish ?? ""] ?? "other",
      ...usage ? { usage } : {}
    };
  }
  function openaiCompatible(opts) {
    const name = opts.name ?? "OpenAI-compatible API";
    if (!opts.model) throw new Error(`${name}: model is required`);
    const url = endpoint(name, opts.baseUrl, "/chat/completions", opts.allowInsecureHttp ?? false);
    const request = requester(name, opts, url, opts.apiKey ? { authorization: `Bearer ${opts.apiKey}` } : {}, RETRYABLE);
    const body = (req, stream2) => JSON.stringify({
      model: opts.model,
      messages: toOpenAIMessages(req.system, req.messages),
      ...opts.maxTokens !== void 0 ? { [opts.maxTokensParam ?? "max_tokens"]: opts.maxTokens } : {},
      ...opts.temperature !== void 0 ? { temperature: opts.temperature } : {},
      ...req.tools.length ? { tools: req.tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.input_schema } })) } : {},
      ...stream2 ? { stream: true, ...opts.streamUsage !== false ? { stream_options: { include_usage: true } } : {} } : {}
    });
    return {
      async complete(req) {
        const res = await request(body(req, false), req.signal);
        const data = await readJson(name, res);
        const choice = Array.isArray(data.choices) ? data.choices[0] : void 0;
        if (!choice?.message) throw new AdapterError(`${name} returned no choices${data.error?.message ? `: ${data.error.message}` : ""}`);
        const toolCalls = Array.isArray(choice.message.tool_calls) ? choice.message.tool_calls : [];
        const calls = toolCalls.map((tc) => ({ id: tc?.id ?? "", name: tc?.function?.name ?? "", args: tc?.function?.arguments ?? "" }));
        return assemble(
          typeof choice.message.content === "string" ? choice.message.content : "",
          calls,
          choice.finish_reason,
          data.usage && { inputTokens: data.usage.prompt_tokens, outputTokens: data.usage.completion_tokens },
          typeof choice.message.refusal === "string" ? choice.message.refusal : ""
        );
      },
      async *stream(req) {
        const res = await request(body(req, true), req.signal);
        if (!res.body) throw new AdapterError(`${name} returned an empty stream`);
        let text = "";
        let refusal = "";
        let finish;
        let usage;
        let done = false;
        const calls = [];
        for await (const { data } of readSSE(res.body)) {
          if (data === "[DONE]") {
            done = true;
            break;
          }
          let chunk;
          try {
            chunk = JSON.parse(data);
          } catch {
            throw new AdapterError(`${name} sent an invalid stream chunk`);
          }
          if (chunk.error) throw new AdapterError(`${name} stream error: ${chunk.error.message ?? "unknown"}`);
          if (chunk.usage) usage = { inputTokens: chunk.usage.prompt_tokens, outputTokens: chunk.usage.completion_tokens };
          const choice = chunk.choices?.[0];
          if (!choice) continue;
          if (choice.delta?.content) {
            text += choice.delta.content;
            yield { type: "text_delta", text: choice.delta.content };
          }
          if (choice.delta?.refusal) refusal += choice.delta.refusal;
          for (const tc of choice.delta?.tool_calls ?? []) {
            let slot = tc.index;
            if (slot === void 0) {
              const last = calls.length - 1;
              slot = last >= 0 && (!tc.id || tc.id === calls[last]?.id) ? last : calls.length;
            }
            const c = calls[slot] ?? (calls[slot] = { id: "", name: "", args: "" });
            if (tc.id) c.id = tc.id;
            if (tc.function?.name && !c.name) c.name = tc.function.name;
            c.args += tc.function?.arguments ?? "";
          }
          if (choice.finish_reason) finish = choice.finish_reason;
        }
        if (!done && finish === void 0) throw new AdapterError(`${name} stream ended early`, { retryable: false });
        yield { type: "response", response: assemble(text, calls.filter(Boolean), finish, usage, refusal) };
      }
    };
  }

  // app/js/agent-entry.js
  globalThis.CFHarness = {
    run,
    stream,
    defineTool,
    openaiCompatible,
    allowTools,
    markUntrusted
  };
})();
