import assert from "node:assert/strict";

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
  if (u.includes("127.0.0.1:11434/api/chat")) {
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

console.log("v2 background smoke ok");
