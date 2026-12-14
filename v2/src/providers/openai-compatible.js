import { ProviderError, networkError } from "./errors.js";

function joinUrl(baseUrl, path) {
  return `${String(baseUrl || "").replace(/\/+$/, "")}${path}`;
}

function authHeaders(apiKey) {
  return apiKey ? { authorization: `Bearer ${apiKey}` } : {};
}

function priceValue(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function normalizeModel(raw) {
  const id = String(raw?.id || raw?.name || raw?.slug || "").trim();
  if (!id) return null;
  if (id.endsWith(":batch")) return null;

  const outputs = raw?.architecture?.output_modalities;
  if (Array.isArray(outputs) && outputs.length && !outputs.includes("text")) {
    return null;
  }

  const apis = raw?.api && typeof raw.api === "object" ? Object.keys(raw.api) : null;
  const chatCompletions = apis
    ? Boolean(raw.api["chat-completions"])
    : true;

  const context =
    raw?.context_length ??
    raw?.context_window ??
    raw?.limit?.context ??
    raw?.limits?.context ??
    raw?.top_provider?.context_length ??
    raw?.context ??
    null;
  const openCodePrompt = raw?.cost?.text?.input?.price;
  const openCodeCompletion = raw?.cost?.text?.output?.price;
  const promptPrice =
    openCodePrompt !== null && openCodePrompt !== undefined
      ? priceValue(Number(openCodePrompt) / 1e6)
      : priceValue(raw?.pricing?.prompt ?? raw?.cost?.input ?? raw?.price?.input);
  const completionPrice =
    openCodeCompletion !== null && openCodeCompletion !== undefined
      ? priceValue(Number(openCodeCompletion) / 1e6)
      : priceValue(
          raw?.pricing?.completion ?? raw?.cost?.output ?? raw?.price?.output
        );
  const type = String(raw?.type || raw?.capabilities?.type || "").toLowerCase();
  const recommended =
    typeof raw?.recommended_api === "string" ? raw.recommended_api : null;
  return {
    id,
    name: String(raw?.name || raw?.display_name || id),
    context:
      context !== null &&
      context !== undefined &&
      context !== "" &&
      Number.isFinite(Number(context))
        ? Number(context)
        : null,
    promptPrice,
    completionPrice,
    recommended,
    chatCompletions,
    type,
  };
}

async function readError(res) {
  const body = await res.text().catch(() => "");
  return new ProviderError(`HTTP ${res.status}`, {
    status: res.status,
    body,
    code: "http",
  });
}

export async function listModels({ baseUrl, apiKey, signal }) {
  if (!baseUrl) {
    throw new ProviderError("Base URL is missing.", { code: "config" });
  }
  let res;
  try {
    res = await fetch(joinUrl(baseUrl, "/models"), {
      headers: { accept: "application/json", ...authHeaders(apiKey) },
      signal,
    });
  } catch (err) {
    throw networkError(err);
  }
  if (!res.ok) throw await readError(res);
  const json = await res.json().catch(() => null);
  const data = Array.isArray(json?.data)
    ? json.data
    : Array.isArray(json?.models)
      ? json.models
      : [];
  return data
    .map(normalizeModel)
    .filter(Boolean)
    .filter((m) => !m.type || /chat|text|language/.test(m.type))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function textFromContent(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        return part?.text || part?.content || "";
      })
      .join("");
  }
  return "";
}

function addUsage(usage, current) {
  if (!usage) return current;
  return {
    promptTokens: usage.prompt_tokens ?? usage.input_tokens ?? current.promptTokens,
    completionTokens:
      usage.completion_tokens ?? usage.output_tokens ?? current.completionTokens,
  };
}

export async function streamChat({
  baseUrl,
  apiKey,
  model,
  messages,
  signal,
  onChunk,
  onFirstToken,
  maxTokens = 1000,
  temperature = 0.3,
  topP = 0.9,
  extraHeaders = {},
  extraBody = {},
}) {
  if (!baseUrl) throw new ProviderError("Base URL is missing.", { code: "config" });
  if (!model) throw new ProviderError("No model selected.", { code: "config" });

  const started = Date.now();
  let res;
  try {
    res = await fetch(joinUrl(baseUrl, "/chat/completions"), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "text/event-stream",
        ...authHeaders(apiKey),
        ...extraHeaders,
      },
      body: JSON.stringify({
        model,
        messages,
        stream: true,
        temperature,
        top_p: topP,
        max_tokens: maxTokens,
        ...extraBody,
      }),
      signal,
    });
  } catch (err) {
    throw networkError(err);
  }
  if (!res.ok) throw await readError(res);

  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let text = "";
  let buf = "";
  let ttftMs = null;
  let usage = { promptTokens: null, completionTokens: null };

  const emit = (delta) => {
    if (!delta) return;
    if (ttftMs === null) {
      ttftMs = Date.now() - started;
      onFirstToken?.();
    }
    text += delta;
    onChunk(delta);
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() || "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload) continue;
        if (payload === "[DONE]") continue;
        let json;
        try {
          json = JSON.parse(payload);
        } catch {
          continue;
        }
        if (json?.error) {
          throw new ProviderError(
            json.error.message || "The provider returned an error.",
            { code: "provider", body: JSON.stringify(json.error) }
          );
        }
        usage = addUsage(json?.usage, usage);
        const choice = json?.choices?.[0];
        const delta = choice?.delta?.content ?? choice?.message?.content;
        emit(textFromContent(delta));
      }
    }
  } finally {
    reader.releaseLock?.();
  }

  const totalMs = Date.now() - started;
  const genMs = ttftMs === null ? totalMs : Math.max(1, totalMs - ttftMs);
  return {
    text,
    ttftMs,
    totalMs,
    stats: {
      promptTokens: usage.promptTokens,
      completionTokens: usage.completionTokens,
      tokPerSec: usage.completionTokens
        ? usage.completionTokens / (genMs / 1000)
        : null,
    },
  };
}

export async function testChat({
  baseUrl,
  apiKey,
  model,
  signal,
  maxTokens = 8,
  extraHeaders = {},
  extraBody = {},
}) {
  if (!baseUrl) throw new ProviderError("Base URL is missing.", { code: "config" });
  if (!model) throw new ProviderError("No model selected.", { code: "config" });
  const started = Date.now();
  let res;
  try {
    res = await fetch(joinUrl(baseUrl, "/chat/completions"), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        ...authHeaders(apiKey),
        ...extraHeaders,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: "Reply with exactly: OK" }],
        stream: false,
        temperature: 0,
        max_tokens: maxTokens,
        ...extraBody,
      }),
      signal,
    });
  } catch (err) {
    throw networkError(err);
  }
  if (!res.ok) throw await readError(res);
  const json = await res.json().catch(() => null);
  return {
    text: textFromContent(json?.choices?.[0]?.message?.content),
    ms: Date.now() - started,
  };
}
