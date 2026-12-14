import assert from "node:assert/strict";
import { friendlyError } from "../src/providers/errors.js";

const settings = {
  version: 2,
  activeProvider: "opencode",
  fallbackEnabled: true,
  groundDrafts: true,
  profiles: {
    opencode: {
      baseUrl: "https://opencode.ai/inference/openai/v1",
      apiKey: "oc_sk_test",
      model: "test/model",
    },
    opencodeGo: {
      baseUrl: "https://opencode.ai/inference/go/openai/v1",
      apiKey: "oc_sk_test",
      model: "deepseek-v4.1-flash",
    },
    openrouter: {
      baseUrl: "https://openrouter.ai/api/v1",
      apiKey: "sk-or-v1-test",
      model: "test/model",
    },
    custom: { baseUrl: "", apiKey: "", model: "" },
    ollama: { baseUrl: "http://127.0.0.1:11434", model: "gemma3:4b" },
  },
};

let stored = JSON.parse(JSON.stringify(settings));
const runtimeMessageHandlers = [];
let connectHandler = null;

globalThis.chrome = {
  storage: {
    local: {
      get: async (key) => ({ [key]: stored }),
      set: async (obj) => {
        stored = obj.cc2_settings;
      },
    },
  },
  runtime: {
    id: "test-extension",
    lastError: null,
    onInstalled: { addListener: () => {} },
    onMessage: {
      addListener: (fn) => runtimeMessageHandlers.push(fn),
    },
    onConnect: {
      addListener: (fn) => {
        connectHandler = fn;
      },
    },
    openOptionsPage: async () => {},
  },
};

function sse(chunks) {
  const enc = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(enc.encode(chunk));
        controller.close();
      },
    }),
    { status: 200, headers: { "content-type": "text/event-stream" } }
  );
}

function ndjson(lines) {
  const enc = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const line of lines) controller.enqueue(enc.encode(`${line}\n`));
        controller.close();
      },
    }),
    { status: 200, headers: { "content-type": "application/x-ndjson" } }
  );
}

function json(value) {
  return new Response(JSON.stringify(value), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

let cloudMode = "ok";
let gpuMode = "ok";
let loadedGpuModel = null;
let lastOllamaBody = null;
let goHeaderSeen = null;
let goReasoningSeen = null;
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.includes("opencode.ai") && u.endsWith("/chat/completions")) {
    if (u.includes("/inference/go/")) {
      goHeaderSeen = opts.headers?.["x-opencode-session"] || null;
      try {
        goReasoningSeen = JSON.parse(opts.body || "{}").reasoning_effort || null;
      } catch {
        goReasoningSeen = null;
      }
    }
    if (cloudMode === "network") throw new TypeError("Failed to fetch");
    return sse([
      'data: {"choices":[{"delta":{"content":"Hi Priya,\\n\\n"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"The reel is final.\\n\\nBest,"}}]}\n\n',
      'data: {"choices":[],"usage":{"prompt_tokens":20,"completion_tokens":12}}\n\n',
      "data: [DONE]\n\n",
    ]);
  }
  if (u.includes("127.0.0.1:11434/api/show")) {
    const model = JSON.parse(opts.body || "{}").model || "";
    const gpt = /gpt-oss/i.test(model);
    return json({
      capabilities: ["completion", "tools", "thinking"],
      thinking: gpt
        ? { values: ["low", "medium", "high"], default: "medium" }
        : { values: [false, true], default: true },
      details: { parameter_size: gpt ? "20.9B" : "11.9B", quantization_level: "Q4_0", family: gpt ? "gpt-oss" : "gemma4" },
      model_info: { "test.context_length": gpt ? 131072 : 262144 },
    });
  }
  if (u.includes("127.0.0.1:11434/api/tags")) {
    return json({
      models: [
        { name: "gpt-oss:20b", size: 12.8e9, details: { parameter_size: "20.9B", quantization_level: "MXFP4", family: "gpt-oss" } },
        { name: "gemma3:4b", size: 3.4e9, details: { parameter_size: "3.9B", quantization_level: "Q4_K_M", family: "gemma3" } },
      ],
    });
  }
  if (u.includes("127.0.0.1:11434/api/ps")) {
    return json({
      models: loadedGpuModel
        ? [{ name: loadedGpuModel, size: 12.8e9, size_vram: 12.8e9, context_length: 32768 }]
        : [],
    });
  }
  if (u.includes("127.0.0.1:11434/api/chat")) {
    const body = JSON.parse(opts.body || "{}");
    lastOllamaBody = body;
    const gpu = body.options?.num_gpu === undefined;
    if (gpu) {
      if (gpuMode === "fail") throw new TypeError("Failed to fetch");
      const model = body.model || "";
      loadedGpuModel = model;
      if (body.stream === false) {
        return json({
          message: { content: "Ready." },
          eval_count: 10,
          eval_duration: 2000000000,
          prompt_eval_count: 5,
        });
      }
      return ndjson([
        '{"message":{"content":"Hi Priya,\\n\\nGPU draft.\\n\\nBest,"},"done":false}',
        '{"done":true,"eval_count":8,"eval_duration":1000000000}',
      ]);
    }
    if (body.stream === false) {
      return json({
        message: { content: "OK" },
        eval_count: 2,
        eval_duration: 500000000,
        prompt_eval_count: 3,
      });
    }
    return ndjson([
      '{"message":{"content":"Hi Priya,\\n\\nLocal fallback draft.\\n\\nBest,"},"done":false}',
      '{"done":true,"eval_count":8,"eval_duration":1000000000}',
    ]);
  }
  if (u.includes("openrouter.ai") && u.endsWith("/models")) {
    return json({
      data: [
        {
          id: "test/model",
          name: "Test Model",
          context_length: 128000,
          pricing: { prompt: "0.000003", completion: "0.000015" },
        },
      ],
    });
  }
  if (u.includes("opencode.ai") && u.endsWith("/models")) {
    return json({ data: [{ id: "test/model", name: "Test Model", type: "chat" }] });
  }
  throw new Error(`Unexpected fetch: ${u}`);
};

await import(new URL("../src/background.js", import.meta.url).href);
assert.ok(connectHandler, "background registered onConnect");
assert.ok(runtimeMessageHandlers.length, "background registered onMessage");

function makePort() {
  const out = [];
  const listeners = {};
  const port = {
    onMessage: {
      addListener: (fn) => {
        listeners.message = fn;
      },
    },
    onDisconnect: {
      addListener: (fn) => {
        listeners.disconnect = fn;
      },
    },
    postMessage: (msg) => out.push(msg),
    disconnect: () => listeners.disconnect?.(),
  };
  return { port, out, listeners };
}

async function runPort(message) {
  const { port, out, listeners } = makePort();
  connectHandler(port);
  await listeners.message(message);
  listeners.disconnect?.();
  return out;
}

function sendRuntime(message) {
  return new Promise((resolve) => {
    const ret = runtimeMessageHandlers[0](message, {}, resolve);
    assert.equal(ret, true, "async runtime message returns true");
  });
}

const status = await sendRuntime({ type: "status" });
assert.equal(status.provider, "opencode");
assert.equal(status.configured, true);

const cloud = await runPort({
  type: "draft",
  payload: { kind: "new", subject: "", messages: [], intent: "Say hello." },
});
assert.ok(cloud.some((m) => m.t === "meta" && m.provider === "OpenCode"));
const cloudDone = cloud.find((m) => m.t === "done");
assert.ok(cloudDone, "cloud draft finished");
assert.match(cloudDone.text, /Hi Priya/);
assert.equal(cloudDone.words > 0, true);
assert.equal(cloudDone.fallback, false);

stored.activeProvider = "opencodeGo";
const go = await runPort({
  type: "draft",
  payload: {
    kind: "new",
    subject: "",
    messages: [],
    intent: "Say hello.",
    sessionId: "session-go-test",
  },
});
assert.ok(go.some((m) => m.t === "meta" && m.provider === "OpenCode Go"));
assert.equal(goHeaderSeen, "session-go-test");
assert.equal(goReasoningSeen, "low");
const goDone = go.find((m) => m.t === "done");
assert.ok(goDone, "Go draft finished");
assert.equal(goDone.words > 0, true);

stored.profiles.opencodeGo.baseUrl = "http://example.com/v1";
const badGo = await runPort({
  type: "draft",
  payload: { kind: "new", subject: "", messages: [], intent: "Say hello." },
});
const badError = badGo.find((m) => m.t === "error");
assert.ok(badError, "invalid Go endpoint returns an error");
assert.equal(badError.setup, true);
assert.match(badError.message, /HTTPS/);
stored.profiles.opencodeGo.baseUrl = "https://opencode.ai/inference/go/openai/v1";
stored.activeProvider = "opencode";

cloudMode = "network";
const fallback = await runPort({
  type: "draft",
  payload: { kind: "new", subject: "", messages: [], intent: "Say hello." },
});
assert.ok(fallback.some((m) => m.t === "fallback" && m.provider === "Local CPU"));
const fallbackDone = fallback.find((m) => m.t === "done");
assert.ok(fallbackDone, "fallback draft finished");
assert.match(fallbackDone.text, /Local fallback draft/);
assert.equal(fallbackDone.fallback, true);
assert.equal(fallbackDone.provider, "Local CPU");

cloudMode = "ok";
const models = await sendRuntime({
  type: "listModels",
  provider: "openrouter",
  profile: {
    baseUrl: "https://openrouter.ai/api/v1",
    apiKey: "sk-or-v1-test",
    model: "",
  },
});
assert.equal(models.ok, true);
assert.equal(models.models[0].id, "test/model");
assert.equal(models.models[0].context, 128000);
assert.equal(models.models[0].promptPrice, 0.000003);

// v3: cloud -> Local GPU fallback when GPU is configured.
stored.profiles.ollamaGpu = {
  baseUrl: "http://127.0.0.1:11434",
  model: "gpt-oss:20b",
  context: 32768,
  think: "auto",
};
stored.activeProvider = "opencode";
cloudMode = "network";
const gpuFallback = await runPort({
  type: "draft",
  payload: { kind: "new", subject: "", messages: [], intent: "Say hello." },
});
assert.ok(gpuFallback.some((m) => m.t === "fallback" && m.provider === "Local GPU"));
const gpuFallbackDone = gpuFallback.find((m) => m.t === "done");
assert.ok(gpuFallbackDone, "GPU fallback draft finished");
assert.match(gpuFallbackDone.text, /GPU draft/);
assert.equal(gpuFallbackDone.fallback, true);
assert.equal(gpuFallbackDone.provider, "Local GPU");
assert.equal(lastOllamaBody.options.num_gpu, undefined);
assert.equal(lastOllamaBody.options.num_ctx, 32768);
assert.equal(lastOllamaBody.options.num_predict, 1500);
assert.equal(lastOllamaBody.think, "low");

// v3: Local GPU direct draft uses cloud-sized prompt profile and auto thinking.
cloudMode = "ok";
gpuMode = "ok";
stored.activeProvider = "ollamaGpu";
const gpuDirect = await runPort({
  type: "draft",
  payload: { kind: "new", subject: "", messages: [], intent: "Say hello." },
});
const gpuDirectDone = gpuDirect.find((m) => m.t === "done");
assert.ok(gpuDirectDone, "GPU draft finished");
assert.match(gpuDirectDone.text, /GPU draft/);
assert.equal(gpuDirectDone.provider, "Local GPU");
assert.equal(gpuDirectDone.fallback, false);

const info = await sendRuntime({ type: "modelInfo", profile: stored.profiles.ollamaGpu });
assert.equal(info.ok, true);
assert.deepEqual(info.info.thinking.values, ["low", "medium", "high"]);

const gpuTest = await sendRuntime({
  type: "test",
  provider: "ollamaGpu",
  profile: stored.profiles.ollamaGpu,
});
assert.equal(gpuTest.ok, true);
assert.equal(gpuTest.gpu.percent, 100);
assert.equal(gpuTest.context, 32768);
assert.ok(gpuTest.stats.tokPerSec > 0);

// v3: Local GPU failure falls back to Local CPU.
gpuMode = "fail";
const cpuFallback = await runPort({
  type: "draft",
  payload: { kind: "new", subject: "", messages: [], intent: "Say hello." },
});
assert.ok(cpuFallback.some((m) => m.t === "fallback" && m.provider === "Local CPU"));
const cpuFallbackDone = cpuFallback.find((m) => m.t === "done");
assert.ok(cpuFallbackDone, "GPU -> CPU fallback finished");
assert.equal(cpuFallbackDone.provider, "Local CPU");
assert.equal(cpuFallbackDone.fallback, true);
assert.match(cpuFallbackDone.text, /Local fallback draft/);
gpuMode = "ok";
stored.activeProvider = "opencode";

const tags = await sendRuntime({
  type: "listModels",
  provider: "ollamaGpu",
  profile: stored.profiles.ollamaGpu,
});
assert.equal(tags.ok, true);
const gptTag = tags.models.find((m) => m.id === "gpt-oss:20b");
assert.equal(gptTag.parameterSize, "20.9B");

// Security hardening: local providers must stay local.
const remoteLocal = await sendRuntime({
  type: "test",
  provider: "ollamaGpu",
  profile: {
    baseUrl: "https://example.com/v1",
    model: "gpt-4o-mini",
    context: 32768,
    think: "off",
  },
});
assert.equal(remoteLocal.ok, false);
assert.match(remoteLocal.error, /localhost|127\.0\.0\.1/);

const remoteCpu = await sendRuntime({
  type: "listModels",
  provider: "ollama",
  profile: { baseUrl: "https://example.com", model: "gemma3:4b" },
});
assert.equal(remoteCpu.ok, false);
assert.match(remoteCpu.error, /localhost|127\.0\.0\.1/);
const remoteCpuTest = await sendRuntime({
  type: "test",
  provider: "ollama",
  profile: { baseUrl: "https://example.com", model: "gemma3:4b" },
});
assert.equal(remoteCpuTest.ok, false);
assert.match(remoteCpuTest.error, /localhost|127\.0\.0\.1/);

// Security hardening: foreign senders are ignored.
let foreignCalled = false;
const foreignRet = runtimeMessageHandlers[0](
  { type: "status" },
  { id: "some-other-extension" },
  () => {
    foreignCalled = true;
  }
);
assert.equal(foreignRet, false);
assert.equal(foreignCalled, false);

// Security hardening: provider errors redact key-like strings.
const fakeKey = "oc_sk_" + "a".repeat(24);
const redacted = friendlyError({ status: 400, body: `bad key ${fakeKey}` }, "OpenCode Go");
assert.equal(redacted.includes(fakeKey), false);
assert.match(redacted, /redacted/);

console.log("v3 background smoke ok");
