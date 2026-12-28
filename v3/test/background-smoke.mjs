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
const kv = { cc2_settings: stored, cc3_roundcube_sites: [] };
const sessionKv = {};
const openedTabs = [];
const runtimeMessageHandlers = [];
let connectHandler = null;
const grantedOrigins = new Set();
const registeredScripts = new Map();

globalThis.chrome = {
  storage: {
    session: {
      get: async (key) => {
        if (typeof key === "string") {
          return { [key]: JSON.parse(JSON.stringify(sessionKv[key])) };
        }
        if (Array.isArray(key)) {
          const out = {};
          for (const k of key) out[k] = JSON.parse(JSON.stringify(sessionKv[k]));
          return out;
        }
        return {};
      },
      set: async (obj) => {
        for (const [k, v] of Object.entries(obj || {})) {
          sessionKv[k] = JSON.parse(JSON.stringify(v));
        }
      },
    },
    local: {
      get: async (key) => {
        if (typeof key === "string") {
          return { [key]: JSON.parse(JSON.stringify(kv[key])) };
        }
        if (Array.isArray(key)) {
          const out = {};
          for (const k of key) out[k] = JSON.parse(JSON.stringify(kv[k]));
          return out;
        }
        return {};
      },
      set: async (obj) => {
        for (const [k, v] of Object.entries(obj || {})) {
          kv[k] = JSON.parse(JSON.stringify(v));
        }
      },
    },
  },
  permissions: {
    contains: async ({ origins = [] } = {}) =>
      origins.every((o) => grantedOrigins.has(o)),
    remove: async ({ origins = [] } = {}) => {
      for (const o of origins) grantedOrigins.delete(o);
      return true;
    },
  },
  scripting: {
    registerContentScripts: async (list) => {
      for (const item of list) {
        if (registeredScripts.has(item.id)) {
          throw new Error(`duplicate script id ${item.id}`);
        }
        registeredScripts.set(item.id, JSON.parse(JSON.stringify(item)));
      }
    },
    unregisterContentScripts: async ({ ids = [] } = {}) => {
      for (const id of ids) registeredScripts.delete(id);
    },
    getRegisteredContentScripts: async ({ ids = [] } = {}) => {
      if (!ids.length) return [...registeredScripts.values()];
      return ids
        .map((id) => registeredScripts.get(id))
        .filter(Boolean)
        .map((s) => JSON.parse(JSON.stringify(s)));
    },
    executeScript: async () => [],
  },
  tabs: {
    create: async ({ url }) => {
      openedTabs.push(String(url));
      return { id: openedTabs.length };
    },
  },
  runtime: {
    id: "test-extension",
    lastError: null,
    getManifest: () => ({ version: "3.2.1" }),
    getURL: (path) => `chrome-extension://test-extension/${path}`,
    onInstalled: { addListener: () => {} },
    onStartup: { addListener: () => {} },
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
let lastCloudBody = null;
let goHeaderSeen = null;
let goReasoningSeen = null;
let cloudReply = "Hi Priya,\n\nThe reel is final.\n\nBest,";
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.includes("opencode.ai") && u.endsWith("/chat/completions")) {
    let body = {};
    try {
      body = JSON.parse(opts.body || "{}");
    } catch {
      body = {};
    }
    lastCloudBody = body;
    if (u.includes("/inference/go/")) {
      goHeaderSeen = opts.headers?.["x-opencode-session"] || null;
      goReasoningSeen = body.reasoning_effort || null;
    }
    if (cloudMode === "network") throw new TypeError("Failed to fetch");
    if (cloudMode === "unauthorized") {
      return new Response(JSON.stringify({ error: { message: "bad key" } }), {
        status: 401,
        headers: { "content-type": "application/json" },
      });
    }
    const system = String(body.messages?.[0]?.content || "");
    const content = system.includes("concise email subject lines")
      ? 'Subject: "Q4 deck review."'
      : cloudReply;
    const mid = Math.min(14, content.length);
    const chunks = [
      `data: ${JSON.stringify({ choices: [{ delta: { content: content.slice(0, mid) } }] })}\n\n`,
      `data: ${JSON.stringify({ choices: [{ delta: { content: content.slice(mid) } }] })}\n\n`,
      'data: {"choices":[],"usage":{"prompt_tokens":20,"completion_tokens":12}}\n\n',
      "data: [DONE]\n\n",
    ];
    return sse(chunks);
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
    const subjectReq = String(body.messages?.[0]?.content || "").includes(
      "concise email subject lines"
    );
    if (subjectReq) {
      if (gpu && gpuMode === "fail") throw new TypeError("Failed to fetch");
      return ndjson([
        `{"message":{"content":"${gpu ? "GPU" : "Local"} subject line."},"done":false}`,
        '{"done":true,"eval_count":4,"eval_duration":500000000}',
      ]);
    }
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

// ---------- v3.1 ----------

// Status exposes local/supportsVariants flags.
stored.activeProvider = "opencode";
cloudMode = "ok";
const cloudStatus = await sendRuntime({ type: "status" });
assert.equal(cloudStatus.cloud, true);
assert.equal(cloudStatus.local, false);
assert.equal(cloudStatus.supportsVariants, true);
stored.activeProvider = "ollama";
const cpuStatus = await sendRuntime({ type: "status" });
assert.equal(cpuStatus.local, true);
assert.equal(cpuStatus.cloud, false);
assert.equal(cpuStatus.supportsVariants, false);
stored.activeProvider = "opencode";

// Custom instructions + preferred sign-off flow through draft generation.
stored.customInstructions = "Keep replies under 50 words; never promise discounts.";
stored.signoff = "Cheers,";
cloudReply = "Hi Priya,\n\nShort reply.";
const styled = await runPort({
  type: "draft",
  payload: { kind: "new", subject: "", messages: [], intent: "Reply briefly." },
});
const styledDone = styled.find((m) => m.t === "done");
assert.ok(styledDone, "styled draft finished");
assert.match(styledDone.text, /Short reply\.\n\nCheers,$/);
const styledSystem = lastCloudBody.messages[0].content;
assert.match(styledSystem, /never promise discounts/);
assert.match(styledSystem, /PREFERRED SIGN-OFF:.*Cheers,/);
assert.doesNotMatch(lastCloudBody.messages[1].content, /never promise discounts/);

// Variant payload adds the alternative-version instruction.
const variantRes = await runPort({
  type: "draft",
  payload: {
    kind: "new",
    subject: "",
    messages: [],
    intent: "Reply briefly.",
    variant: 2,
  },
});
const variantDone = variantRes.find((m) => m.t === "done");
assert.ok(variantDone, "variant draft finished");
assert.equal(variantDone.variant, 2);
assert.match(lastCloudBody.messages[0].content, /VARIANT 2:/);
cloudReply = "Hi Priya,\n\nThe reel is final.\n\nBest,";
stored.customInstructions = "";
stored.signoff = "";

// Owner identity flows through draft prompts and self-sent follow-ups switch modes.
stored.ownerName = "Gourav";
stored.ownerEmail = "gourav@example.com";
cloudReply = "Hi Priya,\n\nJust following up on my earlier note.\n\nBest,";
const followUpRes = await runPort({
  type: "draft",
  payload: {
    kind: "reply",
    subject: "Re: Atlas launch",
    messages: [
      { from: "Priya", date: "Dec 7", text: "Can you share the final deck?" },
      { from: "Gourav", date: "Dec 8", text: "Following up on the deck.", self: true },
    ],
    intent: "Follow up again politely.",
  },
});
const followUpDone = followUpRes.find((m) => m.t === "done");
assert.ok(followUpDone, "follow-up draft finished");
assert.match(lastCloudBody.messages[0].content, /FOLLOW-UP MODE/);
assert.match(
  lastCloudBody.messages[1].content,
  /ACCOUNT OWNER.*Gourav <gourav@example\.com>/
);
assert.match(lastCloudBody.messages[1].content, /SENT BY ACCOUNT OWNER/);
stored.ownerName = "";
stored.ownerEmail = "";

// Subject suggestion on cloud, sanitized and output-capped.
const subjectRes = await sendRuntime({
  type: "subject",
  payload: {
    kind: "new",
    subject: "",
    messages: [],
    intent: "Plan the Q4 deck review with Priya.",
    draft: "Hi Priya, can we plan the Q4 deck review?",
  },
});
assert.equal(subjectRes.ok, true);
assert.equal(subjectRes.subject, "Q4 deck review");
assert.equal(subjectRes.provider, "OpenCode");
assert.equal(lastCloudBody.max_tokens, 128);
assert.match(lastCloudBody.messages[0].content, /subject line/i);

// Subject fallback: cloud network failure falls back to Local GPU.
stored.profiles.ollamaGpu = {
  baseUrl: "http://127.0.0.1:11434",
  model: "gpt-oss:20b",
  context: 32768,
  think: "auto",
};
cloudMode = "network";
gpuMode = "ok";
const subjectFallback = await sendRuntime({
  type: "subject",
  payload: {
    kind: "new",
    subject: "",
    messages: [],
    intent: "Plan the Q4 deck review.",
    draft: "Can we plan the Q4 deck review?",
  },
});
assert.equal(subjectFallback.ok, true);
assert.equal(subjectFallback.provider, "Local GPU");
assert.equal(subjectFallback.subject, "GPU subject line");
assert.equal(subjectFallback.fallback, true);
assert.equal(lastOllamaBody.options.num_predict, 512);

// No cloud fallback on an auth error.
cloudMode = "unauthorized";
const subjectDenied = await sendRuntime({
  type: "subject",
  payload: { kind: "new", subject: "", messages: [], intent: "Hello", draft: "Hello" },
});
assert.equal(subjectDenied.ok, false);
assert.equal(typeof subjectDenied.error, "string");
cloudMode = "ok";

// Any-host Roundcube sites: validation, permission checks, registration.
const badSite = await sendRuntime({
  type: "sitesAddRoundcube",
  origin: "http://mail.example.org",
});
assert.equal(badSite.ok, false);
assert.match(badSite.error, /https/i);
const noPerm = await sendRuntime({
  type: "sitesAddRoundcube",
  origin: "https://mail.example.org",
});
assert.equal(noPerm.ok, false);
assert.match(noPerm.error, /permission/i);
assert.equal(registeredScripts.size, 0);
assert.deepEqual(kv.cc3_roundcube_sites, []);

grantedOrigins.add("https://mail.example.org/*");
const added = await sendRuntime({
  type: "sitesAddRoundcube",
  origin: "https://mail.example.org/",
  tabId: 5,
});
assert.equal(added.ok, true);
assert.equal(added.origin, "https://mail.example.org");
assert.deepEqual(added.roundcubeSites, ["https://mail.example.org"]);
assert.deepEqual(kv.cc3_roundcube_sites, ["https://mail.example.org"]);
assert.equal(registeredScripts.size, 2);
for (const script of registeredScripts.values()) {
  assert.deepEqual(script.matches, ["https://mail.example.org/*_task=mail*"]);
  assert.equal(script.allFrames, true);
  assert.equal(script.runAt, "document_idle");
}
const reg = [...registeredScripts.values()];
assert.ok(reg.some((s) => s.world === "MAIN" && s.js[0] === "src/roundcube-main.js"));
assert.ok(reg.some((s) => !s.world && s.js[0] === "src/diag.js" && s.js[1] === "src/roundcube.js"));

const listed = await sendRuntime({ type: "sitesList" });
assert.equal(listed.ok, true);
assert.deepEqual(listed.roundcubeSites, ["https://mail.example.org"]);
assert.deepEqual(listed.builtIn, { gmail: true, roundcube: true });
assert.equal(registeredScripts.size, 2, "ensure keeps existing registration");

// Stale entries (permission revoked externally) are pruned.
grantedOrigins.delete("https://mail.example.org/*");
registeredScripts.clear();
const pruned = await sendRuntime({ type: "sitesList" });
assert.equal(pruned.ok, true);
assert.deepEqual(pruned.roundcubeSites, []);
assert.deepEqual(kv.cc3_roundcube_sites, []);

grantedOrigins.add("https://webmail.example.net/*");
const added2 = await sendRuntime({
  type: "sitesAddRoundcube",
  origin: "https://webmail.example.net",
});
assert.equal(added2.ok, true);
assert.equal(registeredScripts.size, 2);
const removed = await sendRuntime({
  type: "sitesRemoveRoundcube",
  origin: "https://webmail.example.net",
});
assert.equal(removed.ok, true);
assert.deepEqual(removed.roundcubeSites, []);
assert.equal(registeredScripts.size, 0);
assert.equal(grantedOrigins.has("https://webmail.example.net/*"), false);

// Diagnostics contains no keys, instructions or mail text.
stored.customInstructions = "Secret style instruction XYZ";
stored.signoff = "Confidential Signoff";
const diag = await sendRuntime({ type: "diagnostics", checkOllama: false });
assert.equal(diag.ok, true);
assert.equal(diag.report.version, "3.2.1");
assert.equal(diag.report.customInstructionsSet, true);
assert.equal(diag.report.signoffSet, true);
assert.equal(diag.report.mode, "cloud");
const diagText = JSON.stringify(diag.report);
assert.equal(diagText.includes("oc_sk_test"), false);
assert.equal(diagText.includes("Secret style instruction XYZ"), false);
assert.equal(diagText.includes("Confidential Signoff"), false);
assert.equal(diagText.includes("mail.example"), false);
stored.customInstructions = "";
stored.signoff = "";

// Trusted sender check applies to new message types too.
for (const message of [
  { type: "sitesList" },
  { type: "subject", payload: {} },
  { type: "diagnostics" },
  { type: "openIssue", report: { symptom: "manual_report" } },
]) {
  let called = false;
  const ret = runtimeMessageHandlers[0](
    message,
    { id: "some-other-extension" },
    () => {
      called = true;
    }
  );
  assert.equal(ret, false);
  assert.equal(called, false);
}

// ---------- v3.2 issue report flow ----------

stored.activeProvider = "opencode";
stored.profiles.opencode.apiKey = "oc_sk_test";
stored.profiles.opencode.model = "test/model";
const issueKey = "oc_sk_" + "z".repeat(24);
const issueReport = {
  schema: 1,
  source: "panel",
  symptom: "compose_not_found",
  adapter: "outlook",
  profile: "outlook",
  extension: {
    browser: { name: "Chrome", major: "159", os: "Windows" },
  },
  site: {
    host: "outlook.cloud.microsoft",
    lang: "en",
    routeFlags: { taskMail: false, composeDeeplink: false },
  },
  provider: { apiKey: issueKey },
  user: {
    whatHappened: `The adapter did not appear. Contact priya@example.com ${issueKey}`,
    expected: "A sparkle on the compose box.",
  },
  detection: {
    composeRootMatched: "div#docking_InitVisiblePart_0",
    subject: { found: true, blank: false, selector: 'input[aria-label="Subject"]' },
    sendButtonFound: true,
    thread: {
      source: "messages",
      messageCount: 2,
      chars: 500,
      draftSoFarChars: 0,
      quoteBoundary: "appendonsend",
    },
    candidates: [
      {
        selector: 'div[role="textbox"][aria-label="Message body"]',
        tag: "div",
        role: "textbox",
        ariaLabel: "Message body",
        contenteditable: true,
        score: 90,
        accepted: true,
        reasons: ["profile_outlook", "near_subject"],
        rect: { w: 800, h: 240 },
      },
      {
        selector: 'div[aria-label="To"]',
        tag: "div",
        ariaLabel: "To",
        contenteditable: true,
        score: 0,
        accepted: false,
        reasons: ["recipient_field"],
      },
    ],
  },
  session: {
    state: "idle",
    messageCount: 2,
    insertAttempted: false,
  },
  dom: {
    root: {
      tag: "div",
      id: "docking_InitVisiblePart_0",
      ariaLabel: "Compose",
      children: [
        {
          tag: "div",
          role: "textbox",
          ariaLabel: "Message body",
          contenteditable: true,
          rect: { w: 800, h: 240 },
        },
      ],
    },
  },
  trace: [{ t: 25, event: "boot.no_compose", candidates: 2 }],
};
const openedIssue = await sendRuntime({ type: "openIssue", report: issueReport });
assert.equal(openedIssue.ok, true);
assert.equal(openedIssue.mode, "issue");
assert.ok(openedTabs.length >= 1);
const issueUrl = openedTabs[openedTabs.length - 1];
assert.match(issueUrl, /^https:\/\/github\.com\/gouravrockstar09-cloud\/compose-copilot\/issues\/new\?/);
const decodedIssue = decodeURIComponent(issueUrl);
assert.match(decodedIssue, /\[Outlook Web\] Compose box not found/);
assert.match(decodedIssue, /outlook\.cloud\.microsoft/);
assert.match(decodedIssue, /recipient_field/);
assert.match(decodedIssue, /### DOM outline/);
assert.doesNotMatch(decodedIssue, new RegExp(issueKey));
assert.doesNotMatch(decodedIssue, /priya@example\.com/);
assert.ok(sessionKv.cc3_last_report);
assert.ok(sessionKv.cc3_last_issue?.body);
assert.doesNotMatch(JSON.stringify(sessionKv.cc3_last_report), new RegExp(issueKey));
assert.doesNotMatch(JSON.stringify(sessionKv.cc3_last_report), /priya@example\.com/);

// Long reports fall back to the local report page instead of a giant URL.
const hugeReport = JSON.parse(JSON.stringify(issueReport));
hugeReport.detection.candidates = Array.from({ length: 24 }, (_, i) => ({
  selector: `div[role="textbox"][aria-label="Message body ${i} ${"x".repeat(120)}"]`,
  tag: "div",
  role: "textbox",
  ariaLabel: `Message body ${i} ${"x".repeat(120)}`,
  contenteditable: true,
  score: 50,
  accepted: false,
  reasons: ["hidden", "below_threshold"],
}));
hugeReport.user = {
  whatHappened: "x".repeat(1000),
  expected: "y".repeat(1000),
};
const openedHuge = await sendRuntime({ type: "openIssue", report: hugeReport });
assert.equal(openedHuge.ok, true);
assert.ok(["issue", "report"].includes(openedHuge.mode));
const hugeUrl = openedTabs[openedTabs.length - 1];
if (openedHuge.mode === "report") {
  assert.match(hugeUrl, /report\/report\.html$/);
} else {
  assert.ok(hugeUrl.length <= 7000);
}

console.log("v3 background smoke ok");
