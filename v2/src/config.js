export const SETTINGS_KEY = "cc2_settings";

export const PROVIDER_DEFS = {
  opencode: {
    id: "opencode",
    label: "OpenCode",
    kind: "openai",
    baseUrl: "https://opencode.ai/inference/openai/v1",
    keyPrefix: "oc_sk_",
    requiresKey: true,
    cloud: true,
    hint: "Uses an OpenCode Zen/Console key with pay-as-you-go billing.",
  },
  opencodeGo: {
    id: "opencodeGo",
    label: "OpenCode Go",
    kind: "openai",
    baseUrl: "https://opencode.ai/inference/go/openai/v1",
    keyPrefix: "oc_sk_",
    requiresKey: true,
    cloud: true,
    go: true,
    hint: "Uses your OpenCode Go subscription. The extension sends the Go session header.",
  },
  openrouter: {
    id: "openrouter",
    label: "OpenRouter",
    kind: "openai",
    baseUrl: "https://openrouter.ai/api/v1",
    keyPrefix: "sk-or-v1-",
    requiresKey: true,
    cloud: true,
    hint: "One key for many models. Pick a model with enough context for long threads.",
  },
  custom: {
    id: "custom",
    label: "Custom endpoint",
    kind: "openai",
    baseUrl: "",
    keyPrefix: "",
    requiresKey: false,
    cloud: true,
    hint: "Any OpenAI-compatible endpoint. HTTPS for cloud, localhost for local servers.",
  },
  ollama: {
    id: "ollama",
    label: "Local CPU",
    kind: "ollama",
    baseUrl: "http://127.0.0.1:11434",
    keyPrefix: "",
    requiresKey: false,
    cloud: false,
    hint: "Offline fallback. Gemma 3 4B is the tested profile.",
  },
};

export const RECOMMENDED_MODELS = {
  opencode: ["deepseek-v4.1-flash", "hy4-flash-free"],
  opencodeGo: ["hy4-flash", "deepseek-v4.1-flash"],
};

// Reasoning models spend output tokens before writing the email. These are the
// tested OpenCode Go/Zen models; "none" is ideal for drafting, "low" keeps some
// reasoning while leaving room for the body.
export const MODEL_REASONING_EFFORT = {
  "hy4": "none",
  "hy4-flash": "none",
  "hy4-flash-free": "none",
  "deepseek-v4.1-flash": "low",
  "deepseek-v4.1-flash-free": "low",
  "deepseek-v4.1-flash-ultra-fast": "low",
  "deepseek-v4-pro": "low",
};

export function reasoningEffortFor(model) {
  return MODEL_REASONING_EFFORT[String(model || "").trim()] || null;
}

export const LIMITS = {
  cloudMaxContextTokens: 8000,
  cpuMaxContextTokens: 3000,
  cloudNumPredict: 2000,
  cpuNumPredict: 350,
  cpuNumCtx: 4096,
  cpuNumGpu: 0,
  temperature: 0.3,
  topP: 0.9,
  maxDraftWords: 400,
  firstTokenTimeoutMs: 90000,
  totalTimeoutMs: 180000,
  testTimeoutMs: 25000,
  modelsTimeoutMs: 25000,
};

// The CPU profile needs a direct shape instruction. Without it, 3-4B models
// consistently read the thread but omit the explicit date confirmation.
export const CPU_REPLY_SHAPE = `REPLY SHAPE:
Start by directly answering the latest message's main request; if it asks to confirm a date or deadline, state that day and date explicitly. Then cover each remaining point in the intent. Use only facts present in the thread and intent. Write in prose, no markdown or bullet lists. Keep it under 160 words.`;

export const DEFAULT_SETTINGS = {
  version: 2,
  activeProvider: "opencodeGo",
  fallbackEnabled: true,
  groundDrafts: true,
  profiles: {
    opencode: {
      baseUrl: PROVIDER_DEFS.opencode.baseUrl,
      apiKey: "",
      model: "",
    },
    opencodeGo: {
      baseUrl: PROVIDER_DEFS.opencodeGo.baseUrl,
      apiKey: "",
      model: "hy4-flash",
    },
    openrouter: {
      baseUrl: PROVIDER_DEFS.openrouter.baseUrl,
      apiKey: "",
      model: "",
    },
    custom: {
      baseUrl: "",
      apiKey: "",
      model: "",
    },
    ollama: {
      baseUrl: PROVIDER_DEFS.ollama.baseUrl,
      model: "gemma3:4b",
    },
  },
};
