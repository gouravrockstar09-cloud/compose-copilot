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

function normalizeThink(values) {
  const out = [];
  for (const value of Array.isArray(values) ? values : []) {
    if (value === false) out.push("off");
    else if (value === true) out.push("on");
    else if (value !== null && value !== undefined) out.push(String(value));
  }
  return out;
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
  const body = {
    model,
    stream,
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
  if (think !== null && think !== undefined && think !== "auto") {
    body.think =
      think === "off" ? false : think === "on" ? true : think;
  }
  return body;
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
      parameterSize: m.details?.parameter_size ?? null,
      quantization: m.details?.quantization_level ?? null,
      family: m.details?.family ?? null,
    }))
    .filter((m) => m.id)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function show({ baseUrl, model, signal }) {
  if (!baseUrl) throw new ProviderError("Ollama URL is missing.", { code: "config" });
  if (!model) throw new ProviderError("No model selected.", { code: "config" });
  let res;
  try {
    res = await fetch(joinUrl(baseUrl, "/api/show"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model }),
      signal,
    });
  } catch (err) {
    throw networkError(err, "Ollama");
  }
  if (!res.ok) throw await readError(res);
  const json = await res.json().catch(() => null);
  const details = json?.details || {};
  const info = json?.model_info || {};
  const capabilities = Array.isArray(json?.capabilities) ? json.capabilities : [];
  const rawThinking = json?.thinking;
  const values = normalizeThink(rawThinking?.values);
  const defaultThink =
    rawThinking?.default === false
      ? "off"
      : rawThinking?.default === null || rawThinking?.default === undefined
        ? null
        : String(rawThinking.default);
  let context = null;
  for (const key of Object.keys(info)) {
    if (key.endsWith(".context_length")) {
      const value = Number(info[key]);
      if (Number.isFinite(value) && value > 0) {
        context = value;
        break;
      }
    }
  }
  if (!context && json?.serving_context_length) {
    const value = Number(json.serving_context_length);
    if (Number.isFinite(value) && value > 0) context = value;
  }
  return {
    model,
    capabilities,
    thinking: values.length
      ? { values, default: defaultThink || values[0] }
      : null,
    context,
    servingContext: Number(json?.serving_context_length) || null,
    parameterSize: details.parameter_size || null,
    quantization: details.quantization_level || null,
    family: details.family || null,
    families: Array.isArray(details.families) ? details.families : [],
    architecture: info["general.architecture"] || null,
  };
}

export async function ps({ baseUrl, signal }) {
  if (!baseUrl) throw new ProviderError("Ollama URL is missing.", { code: "config" });
  let res;
  try {
    res = await fetch(joinUrl(baseUrl, "/api/ps"), { signal });
  } catch (err) {
    throw networkError(err, "Ollama");
  }
  if (!res.ok) throw await readError(res);
  const json = await res.json().catch(() => null);
  const models = Array.isArray(json?.models) ? json.models : [];
  return models.map((m) => {
    const size = Number(m.size) || 0;
    const sizeVram = Number(m.size_vram) || 0;
    return {
      id: m.name || m.model || "",
      name: m.name || m.model || "",
      size,
      sizeVram,
      percent: size ? Math.round((sizeVram / size) * 100) : null,
      context: m.context_length ?? m.context ?? null,
      expiresAt: m.expires_at ?? null,
    };
  });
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
          onChunk?.(delta);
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

export async function testChat({
  baseUrl,
  model,
  signal,
  numCtx = 4096,
  numPredict = 4,
  think = false,
  numGpu = 0,
  prompt = "Reply with exactly: OK",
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
          messages: [{ role: "user", content: prompt }],
          stream: false,
          numCtx,
          numPredict,
          think,
          keepAlive: "10m",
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
  return {
    text: json?.message?.content || "",
    thinking: json?.message?.thinking || "",
    ms: Date.now() - started,
    stats: statsFromFinal(json),
  };
}

export async function warmup({
  baseUrl,
  model,
  messages,
  signal,
  numCtx = 4096,
  think = false,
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
          think,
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
    const list = await ps({ baseUrl, signal });
    return list.map((m) => ({
      name: m.name,
      size: m.size,
      sizeVram: m.sizeVram,
      percent: m.percent,
      context: m.context,
    }));
  } catch {
    return [];
  }
}
