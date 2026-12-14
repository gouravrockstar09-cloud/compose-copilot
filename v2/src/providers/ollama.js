import { ProviderError, networkError } from "./errors.js";

function joinUrl(baseUrl, path) {
  return `${String(baseUrl || "").replace(/\/+$/, "")}${path}`;
}

async function readError(res) {
  const body = await res.text().catch(() => "");
  return new ProviderError(`Ollama HTTP ${res.status}`, {
    status: res.status,
    body,
    code: "http",
  });
}

function statsFromFinal(j) {
  return {
    promptTokens: j?.prompt_eval_count ?? null,
    completionTokens: j?.eval_count ?? null,
    promptEvalCachedCount: j?.prompt_eval_cached_count ?? null,
    loadMs: j?.load_duration ? Math.round(j.load_duration / 1e6) : null,
    tokPerSec:
      j?.eval_count && j?.eval_duration
        ? j.eval_count / (j.eval_duration / 1e9)
        : null,
  };
}

function requestBody({
  model,
  messages,
  stream,
  numCtx,
  numPredict,
  think,
  keepAlive,
  numGpu,
}) {
  return {
    model,
    stream,
    think: think === "off" ? false : think,
    keep_alive: keepAlive,
    options: {
      num_ctx: numCtx,
      temperature: 0.3,
      top_p: 0.9,
      num_predict: numPredict,
      ...(numGpu !== null && numGpu !== undefined ? { num_gpu: numGpu } : {}),
    },
    messages,
  };
}

export async function listModels({ baseUrl, signal }) {
  if (!baseUrl) throw new ProviderError("Ollama URL is missing.", { code: "config" });
  let res;
  try {
    res = await fetch(joinUrl(baseUrl, "/api/tags"), { signal });
  } catch (err) {
    throw networkError(err, "Ollama");
  }
  if (!res.ok) throw await readError(res);
  const json = await res.json().catch(() => null);
  const models = Array.isArray(json?.models) ? json.models : [];
  return models
    .map((m) => ({
      id: m.name,
      name: m.name,
      context: null,
      size: m.size ?? null,
    }))
    .filter((m) => m.id)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function streamChat({
  baseUrl,
  model,
  messages,
  signal,
  onChunk,
  onFirstToken,
  numCtx = 4096,
  numPredict = 350,
  think = false,
  keepAlive = "30m",
  numGpu = 0,
}) {
  if (!baseUrl) throw new ProviderError("Ollama URL is missing.", { code: "config" });
  if (!model) throw new ProviderError("No local model selected.", { code: "config" });

  const started = Date.now();
  let res;
  try {
    res = await fetch(joinUrl(baseUrl, "/api/chat"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        requestBody({
          model,
          messages,
          stream: true,
          numCtx,
          numPredict,
          think,
          keepAlive,
          numGpu,
        })
      ),
      signal,
    });
  } catch (err) {
    throw networkError(err, "Ollama");
  }
  if (!res.ok) throw await readError(res);

  let text = "";
  let stats = {};
  let ttftMs = null;
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() || "";
      for (const line of lines) {
        if (!line.trim()) continue;
        let json;
        try {
          json = JSON.parse(line);
        } catch {
          continue;
        }
        if (json.error) throw new ProviderError(json.error, { code: "provider" });
        const delta = json.message?.content;
        if (delta) {
          if (ttftMs === null) {
            ttftMs = Date.now() - started;
            onFirstToken?.();
          }
          text += delta;
          onChunk(delta);
        }
        if (json.done) stats = statsFromFinal(json);
      }
    }
  } finally {
    reader.releaseLock?.();
  }

  return {
    text,
    ttftMs,
    totalMs: Date.now() - started,
    stats,
  };
}

export async function testChat({ baseUrl, model, signal }) {
  if (!baseUrl) throw new ProviderError("Ollama URL is missing.", { code: "config" });
  if (!model) throw new ProviderError("No local model selected.", { code: "config" });
  const started = Date.now();
  let res;
  try {
    res = await fetch(joinUrl(baseUrl, "/api/chat"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model,
        stream: false,
        think: false,
        keep_alive: "10m",
        options: { num_ctx: 4096, num_predict: 4, num_gpu: 0 },
        messages: [{ role: "user", content: "Reply with exactly: OK" }],
      }),
      signal,
    });
  } catch (err) {
    throw networkError(err, "Ollama");
  }
  if (!res.ok) throw await readError(res);
  const json = await res.json().catch(() => null);
  return {
    text: json?.message?.content || "",
    ms: Date.now() - started,
  };
}

export async function warmup({
  baseUrl,
  model,
  messages,
  signal,
  numCtx = 4096,
  numGpu = 0,
}) {
  let res;
  try {
    res = await fetch(joinUrl(baseUrl, "/api/chat"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        requestBody({
          model,
          messages,
          stream: false,
          numCtx,
          numPredict: 1,
          think: false,
          keepAlive: "30m",
          numGpu,
        })
      ),
      signal,
    });
  } catch (err) {
    throw networkError(err, "Ollama");
  }
  if (!res.ok) throw await readError(res);
  const json = await res.json().catch(() => null);
  return { stats: statsFromFinal(json) };
}

export async function running({ baseUrl, signal }) {
  if (!baseUrl) return [];
  try {
    const res = await fetch(joinUrl(baseUrl, "/api/ps"), { signal });
    if (!res.ok) return [];
    const json = await res.json().catch(() => null);
    return Array.isArray(json?.models)
      ? json.models.map((m) => ({
          name: m.name,
          size: m.size,
          sizeVram: m.size_vram,
        }))
      : [];
  } catch {
    return [];
  }
}
