export class ProviderError extends Error {
  constructor(message, { status = null, body = "", code = "provider", provider = "" } = {}) {
    super(message);
    this.name = "ProviderError";
    this.status = status;
    this.body = body;
    this.code = code;
    this.provider = provider;
  }
}

export function networkError(err, provider = "") {
  const error = new ProviderError(
    `Can't reach ${provider || "the provider"}. Check your connection.`,
    { code: "network", provider }
  );
  error.cause = err;
  return error;
}

export function isNetworkError(err) {
  if (!err) return false;
  if (err.code === "network") return true;
  if (err.name === "TypeError") return true;
  return /failed to fetch|fetch failed|networkerror|econnrefused|enotfound|eai_again|etimedout/i.test(
    String(err.message || "")
  );
}

function redactSecrets(text) {
  return String(text || "")
    .replace(/oc_sk_[A-Za-z0-9_-]{8,}/g, "[redacted]")
    .replace(/sk-or-v1-[A-Za-z0-9_-]{8,}/g, "[redacted]")
    .replace(/\bsk-[A-Za-z0-9_-]{16,}/g, "[redacted]")
    .replace(/(gho_|ghp_|ghu_|ghs_|ghr_|github_pat_)[A-Za-z0-9_]{8,}/g, "[redacted]")
    .replace(/Bearer\s+[A-Za-z0-9._-]{12,}/gi, "Bearer [redacted]");
}

export function friendlyError(err, providerLabel) {
  const label = providerLabel || "the provider";
  const isOllama = label === "Ollama" || label === "Local GPU" || label === "Local CPU";
  if (err?.code === "network") {
    if (isOllama) {
      const setup = label === "Local GPU" ? "setup-gpu.cmd" : "setup-local.cmd";
      return `Can't reach Ollama at 127.0.0.1:11434. Start Ollama or run ${setup}.`;
    }
    return `Can't reach ${label}. Check your connection, or switch to Local GPU or Local CPU.`;
  }
  if (err?.code === "config") return redactSecrets(err.message);
  if (isOllama) {
    if (err?.status === 403) {
      return "Ollama blocked the extension. Run setup-local.cmd or setup-gpu.cmd, or set OLLAMA_ORIGINS=chrome-extension://* and restart Ollama.";
    }
    if (err?.status === 404) {
      return "Ollama could not find the model. Pull it with `ollama pull <model>` or run setup-gpu.cmd / setup-local.cmd.";
    }
    if (err?.status === 500) {
      return "Ollama could not load the model. Free memory, lower the GPU context, or retry.";
    }
  }
  if (err?.status === 401) {
    return `${label} rejected the API key (401). Open Setup and check the key.`;
  }
  if (err?.status === 402) {
    return `${label} says the account has no credit or quota (402).`;
  }
  if (err?.status === 403) {
    if (label === "OpenCode Go") {
      return "OpenCode Go refused the request (403). Check the Go subscription and set Regions to Global for DeepSeek.";
    }
    return `${label} refused the request (403). Check the key's permissions.`;
  }
  if (err?.status === 404) {
    return `${label} could not find that model or endpoint (404). Pick another model.`;
  }
  if (err?.status === 429) {
    return `${label} is rate limiting requests (429). Wait a moment and retry.`;
  }
  if (err?.status >= 500) {
    return `${label} had a server error (${err.status}). Try again.`;
  }
  if (err?.status) {
    return `${label} returned HTTP ${err.status}${err.body ? `: ${redactSecrets(String(err.body).slice(0, 160))}` : ""}`;
  }
  return redactSecrets(err?.message || `${label} request failed.`);
}
