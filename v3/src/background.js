import {
  LIMITS,
  PROVIDER_DEFS,
  reasoningEffortFor,
  defaultThinkFor,
} from "./config.js";
import {
  activeProviderId,
  isConfigured,
  isProfileConfigured,
  loadSettings,
  publicStatus,
} from "./settings.js";
import {
  buildDraftMessages,
  buildExpandMessages,
  buildGroundMessages,
  buildRefineMessages,
  buildSubjectMessages,
  REFINE_INSTRUCTIONS,
} from "./prompt.js";
import { ensureSignoff, sanitizeDraft, sanitizeSubject } from "./sanitize.js";
import * as openai from "./providers/openai-compatible.js";
import * as ollama from "./providers/ollama.js";
import { friendlyError, isNetworkError, ProviderError } from "./providers/errors.js";
import {
  buildIssueDraft,
  buildIssueUrl,
  FULL_LAYOUT,
  sanitizeReport,
} from "./report.js";

function wordCount(text) {
  return (String(text || "").match(/\S+/g) || []).length;
}

function sourceText(payload) {
  return [
    ...(payload?.messages || []).map((m) => m.text),
    payload?.intent || "",
    payload?.draftSoFar || "",
  ].join("\n");
}

function localUrl(url) {
  try {
    const u = new URL(url);
    return (
      u.hostname === "localhost" ||
      u.hostname === "127.0.0.1" ||
      u.hostname === "[::1]" ||
      u.hostname === "::1"
    );
  } catch {
    return false;
  }
}

function normalizeProfile(def, raw) {
  const out = {
    baseUrl: String(raw?.baseUrl || def.baseUrl || "").trim().replace(/\/+$/, ""),
    apiKey: String(raw?.apiKey || "").trim(),
    model: String(raw?.model || "").trim(),
  };
  if (def.id === "ollamaGpu") {
    const ctx = Number(raw?.context);
    out.context = Number.isFinite(ctx)
      ? Math.min(65536, Math.max(4096, Math.round(ctx)))
      : LIMITS.gpuNumCtx;
    out.think = ["auto", "off", "on", "low", "medium", "high", "xhigh", "max"].includes(raw?.think)
      ? raw.think
      : "auto";
  }
  return out;
}

function validateBaseUrl(def, profile) {
  if (!profile.baseUrl) {
    throw new ProviderError("Base URL is missing.", { code: "config" });
  }
  if (def.kind === "ollama" && !localUrl(profile.baseUrl)) {
    throw new ProviderError(
      "Local GPU and Local CPU must use localhost or 127.0.0.1. Use Custom endpoint for a remote server.",
      { code: "config" }
    );
  }
  if (def.cloud && !/^https:\/\//i.test(profile.baseUrl) && !localUrl(profile.baseUrl)) {
    throw new ProviderError(
      "Cloud endpoints must use HTTPS. Use a localhost URL only for a local server.",
      { code: "config" }
    );
  }
}

function validateProfile(providerId, profile) {
  const def = PROVIDER_DEFS[providerId];
  if (!def) throw new ProviderError("Unknown provider.", { code: "config" });
  validateBaseUrl(def, profile);
  if (!profile.model) {
    throw new ProviderError("No model selected.", { code: "config" });
  }
  if (def.requiresKey && !profile.apiKey) {
    throw new ProviderError(`${def.label} needs an API key. Open Setup to add it.`, {
      code: "config",
    });
  }
}

function activeProfile(settings, providerId) {
  const def = PROVIDER_DEFS[providerId];
  return normalizeProfile(def, settings.profiles[providerId]);
}

const modelInfoCache = new Map();

async function gpuModelInfo(baseUrl, model, { fresh = false } = {}) {
  const key = `${baseUrl}|${model}`;
  if (!fresh && modelInfoCache.has(key)) return modelInfoCache.get(key);
  const pending = ollama
    .show({ baseUrl, model })
    .then((info) => {
      modelInfoCache.set(key, Promise.resolve(info));
      return info;
    })
    .catch((err) => {
      modelInfoCache.delete(key);
      throw err;
    });
  modelInfoCache.set(key, pending);
  return pending;
}

async function resolveGpuThink(profile, model) {
  let info = null;
  try {
    info = await gpuModelInfo(profile.baseUrl, model);
  } catch {
    info = null;
  }
  if (!info?.thinking?.values?.length) return null;
  const values = info.thinking.values;
  let mode = profile.think || "auto";
  if (mode === "auto") {
    const wanted = defaultThinkFor(model);
    mode = wanted && values.includes(wanted) ? wanted : info.thinking.default || values[0];
  }
  if (!values.includes(mode)) {
    mode = info.thinking.default || values[0];
  }
  return mode;
}

function maxContextFor(providerId) {
  if (providerId === "ollamaGpu") return LIMITS.gpuMaxContextTokens;
  if (providerId === "ollama") return LIMITS.cpuMaxContextTokens;
  return LIMITS.cloudMaxContextTokens;
}

function meta(providerId, profile, fallback = false) {
  const def = PROVIDER_DEFS[providerId];
  return {
    t: "meta",
    provider: def.label,
    model: profile.model,
    fallback,
  };
}

function sessionValue(value) {
  const text = String(value || "").trim();
  if (text) return text;
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `cc2-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function goHeaders(providerId, sessionId) {
  if (!PROVIDER_DEFS[providerId]?.go) return {};
  return { "x-opencode-session": sessionValue(sessionId) };
}

function reasoningBody(providerId, model) {
  if (providerId !== "opencode" && providerId !== "opencodeGo") return {};
  const effort = reasoningEffortFor(model);
  return effort ? { reasoning_effort: effort } : {};
}

async function streamViaProvider({
  providerId,
  profile,
  messages,
  signal,
  onChunk,
  onFirstToken,
  sessionId,
  maxTokensOverride = null,
  numPredictOverride = null,
}) {
  const def = PROVIDER_DEFS[providerId];
  if (def.kind === "ollama") {
    const gpu = providerId === "ollamaGpu";
    const think = gpu ? await resolveGpuThink(profile, profile.model) : false;
    return ollama.streamChat({
      baseUrl: profile.baseUrl,
      model: profile.model,
      messages,
      signal,
      onChunk,
      onFirstToken,
      numCtx: gpu ? profile.context || LIMITS.gpuNumCtx : LIMITS.cpuNumCtx,
      numPredict: numPredictOverride ?? (gpu ? LIMITS.gpuNumPredict : LIMITS.cpuNumPredict),
      think,
      numGpu: gpu ? null : LIMITS.cpuNumGpu,
    });
  }
  return openai.streamChat({
    baseUrl: profile.baseUrl,
    apiKey: profile.apiKey,
    model: profile.model,
    messages,
    signal,
    onChunk,
    onFirstToken,
    maxTokens: maxTokensOverride ?? LIMITS.cloudNumPredict,
    temperature: LIMITS.temperature,
    topP: LIMITS.topP,
    extraHeaders: goHeaders(providerId, sessionId),
    extraBody: reasoningBody(providerId, profile.model),
  });
}

function ownerFields(settings, payload) {
  const pageOwner = payload?.owner || payload?.context?.owner || {};
  return {
    ownerName: String(settings?.ownerName || pageOwner?.name || "").trim(),
    ownerEmail: String(settings?.ownerEmail || pageOwner?.email || "").trim(),
  };
}

function draftMessagesFor(settings, providerId, payload) {
  const cpu = providerId === "ollama";
  const variant = Math.min(
    LIMITS.maxVariants,
    Math.max(1, Number(payload?.variant) || 1)
  );
  return buildDraftMessages({
    kind: payload.kind,
    subject: payload.subject,
    messages: payload.messages,
    intent: payload.intent,
    draftSoFar: payload.draftSoFar,
    maxContextTokens: maxContextFor(providerId),
    replyShape: cpu ? "cpu" : "cloud",
    customInstructions: settings.customInstructions || "",
    signoff: settings.signoff || "",
    variant,
    ...ownerFields(settings, payload),
  });
}

function expandMessagesFor(settings, providerId, payload) {
  const cpu = providerId === "ollama";
  const ctx = payload.context || {};
  return buildExpandMessages({
    kind: ctx.kind,
    subject: ctx.subject,
    messages: ctx.messages,
    intent: ctx.intent,
    draftSoFar: ctx.draftSoFar,
    maxContextTokens: maxContextFor(providerId),
    draft: payload.draft,
    customInstructions: settings.customInstructions || "",
    signoff: settings.signoff || "",
    ...ownerFields(settings, payload),
  });
}

function subjectMessagesFor(settings, providerId, payload) {
  return buildSubjectMessages({
    kind: payload.kind,
    subject: payload.subject,
    messages: payload.messages,
    intent: payload.intent,
    draft: payload.draft,
    maxContextTokens: maxContextFor(providerId),
    ...ownerFields(settings, payload),
  });
}

function cleanText(raw, payload, signoff = "") {
  const clean = sanitizeDraft(raw, {
    sourceText: sourceText(payload),
    intent: payload?.intent || payload?.context?.intent || "",
    maxWords: LIMITS.maxDraftWords,
  });
  if (!clean.text) throw new Error("The model returned nothing. Try again.");
  const text = ensureSignoff(clean.text, signoff);
  return { text, words: wordCount(text), warnings: clean.warnings };
}

function isFlag(value) {
  return typeof value === "function" ? Boolean(value()) : Boolean(value);
}

function fallbackCandidates(settings, failedProvider, err, { clientClosed, timedOut }) {
  if (!settings.fallbackEnabled || isFlag(clientClosed)) return [];
  const def = PROVIDER_DEFS[failedProvider];
  if (def?.cloud) {
    const network = isNetworkError(err);
    const timeout =
      isFlag(timedOut) && (err?.name === "AbortError" || err?.code === "timeout");
    if (!network && !timeout) return [];
    const list = [];
    if (isProfileConfigured("ollamaGpu", settings.profiles.ollamaGpu)) {
      list.push("ollamaGpu");
    }
    if (isProfileConfigured("ollama", settings.profiles.ollama)) {
      list.push("ollama");
    }
    return list;
  }
  if (failedProvider === "ollamaGpu") {
    if (err?.name === "AbortError" && !isFlag(timedOut)) return [];
    return isProfileConfigured("ollama", settings.profiles.ollama) ? ["ollama"] : [];
  }
  return [];
}

async function produceDraft({
  settings,
  providerId,
  payload,
  signal,
  post,
  onFirstToken,
  fallback = false,
}) {
  const def = PROVIDER_DEFS[providerId];
  const profile = activeProfile(settings, providerId);
  validateProfile(providerId, profile);
  post(meta(providerId, profile, fallback));
  const messages = draftMessagesFor(settings, providerId, payload);
  return streamViaProvider({
    providerId,
    profile,
    messages,
    signal,
    onChunk: (v) => post({ t: "chunk", v }),
    onFirstToken,
    sessionId: payload.sessionId,
  });
}

async function runWithFallback({
  settings,
  providerId,
  payload,
  mode,
  signal,
  post,
  onFirstToken,
  clientClosed,
  timedOut,
}) {
  let usedProvider = providerId;
  let fallbackUsed = false;

  const produce = async (id, sig, tokenCb) => {
    if (mode === "draft") {
      return produceDraft({
        settings,
        providerId: id,
        payload,
        signal: sig,
        post,
        onFirstToken: tokenCb,
        fallback: fallbackUsed,
      });
    }
    if (mode === "subject") {
      const def = PROVIDER_DEFS[id];
      const profile = activeProfile(settings, id);
      validateProfile(id, profile);
      const messages = subjectMessagesFor(settings, id, payload);
      return streamViaProvider({
        providerId: id,
        profile,
        messages,
        signal: sig,
        onChunk: () => {},
        onFirstToken: () => {},
        sessionId: payload.sessionId,
        maxTokensOverride:
          def.kind === "ollama" ? null : LIMITS.subjectCloudNumPredict,
        numPredictOverride:
          def.kind === "ollama"
            ? id === "ollamaGpu"
              ? LIMITS.subjectGpuNumPredict
              : LIMITS.subjectCpuNumPredict
            : null,
      });
    }
    const profile = activeProfile(settings, id);
    validateProfile(id, profile);
    post(meta(id, profile, fallbackUsed));
    const detailed = payload.action === "detailed";
    const messages = detailed
      ? expandMessagesFor(settings, id, payload)
      : buildRefineMessages({
          draft: payload.draft,
          instruction:
            payload.instruction || REFINE_INSTRUCTIONS[payload.action],
        });
    return streamViaProvider({
      providerId: id,
      profile,
      messages,
      signal: sig,
      onChunk: (v) => post({ t: "chunk", v }),
      onFirstToken: tokenCb,
      sessionId: payload.sessionId,
    });
  };

  try {
    const result = await produce(providerId, signal, onFirstToken);
    return { result, usedProvider, fallbackUsed };
  } catch (err) {
    const candidates = fallbackCandidates(settings, providerId, err, {
      clientClosed: isFlag(clientClosed),
      timedOut: isFlag(timedOut),
    });
    if (!candidates.length) throw err;
    let lastErr = err;
    for (const candidate of candidates) {
      const def = PROVIDER_DEFS[candidate];
      post({
      t: "fallback",
      provider: def.label,
      from: PROVIDER_DEFS[providerId]?.label || "",
      to: def.label,
    });
      fallbackUsed = true;
      usedProvider = candidate;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), LIMITS.totalTimeoutMs);
      try {
        const result = await produce(candidate, ctrl.signal, null);
        clearTimeout(timer);
        return { result, usedProvider, fallbackUsed };
      } catch (nextErr) {
        lastErr = nextErr;
        clearTimeout(timer);
      }
    }
    const firstMsg = err?.message || "The first provider failed.";
    const lastMsg = lastErr?.message || "The local fallback failed.";
    const error = new ProviderError(
      `Primary request failed (${firstMsg}). Local fallback failed (${lastMsg}).`,
      { code: "fallback" }
    );
    error.cause = lastErr;
    throw error;
  }
}

async function groundDraft({
  settings,
  providerId,
  payload,
  draft,
  signal,
  post,
}) {
  if (!settings.groundDrafts) return null;
  if (providerId === "ollama") return null;
  const def = PROVIDER_DEFS[providerId];
  const profile = activeProfile(settings, providerId);
  const messages = buildGroundMessages({
    kind: payload.kind,
    subject: payload.subject,
    messages: payload.messages,
    intent: payload.intent,
    draftSoFar: payload.draftSoFar,
    maxContextTokens: maxContextFor(providerId),
    replyShape: "cloud",
    draft,
    ...ownerFields(settings, payload),
  });
  post({ t: "phase", phase: "grounding" });
  const res = await streamViaProvider({
    providerId,
    profile,
    messages,
    signal,
    onChunk: () => {},
    onFirstToken: () => {},
    sessionId: payload.sessionId,
  });
  const clean = sanitizeDraft(res.text, {
    sourceText: sourceText(payload),
    intent: payload.intent,
    maxWords: LIMITS.maxDraftWords,
  });
  const text = ensureSignoff(clean.text, settings.signoff || "");
  if (!text || wordCount(text) < Math.max(20, wordCount(draft) * 0.5)) {
    return null;
  }
  return {
    text,
    words: wordCount(text),
    warnings: clean.warnings,
    stats: res.stats,
    ms: res.totalMs,
  };
}

async function handleDraft({ settings, payload, signal, post, onFirstToken, clientClosed, timedOut }) {
  const providerId = activeProviderId(settings);
  const { result, usedProvider, fallbackUsed } = await runWithFallback({
    settings,
    providerId,
    payload,
    mode: "draft",
    signal,
    post,
    onFirstToken,
    clientClosed,
    timedOut,
  });

  const first = cleanText(result.text, payload, settings.signoff || "");
  let finalText = first.text;
  let finalWords = first.words;
  let finalWarnings = [...first.warnings];
  let finalStats = result.stats;
  let groundMs = null;
  let grounded = false;

  if (first.warnings.length) {
    try {
      const checked = await groundDraft({
        settings,
        providerId: usedProvider,
        payload,
        draft: first.text,
        signal,
        post,
      });
      if (checked) {
        finalText = checked.text;
        finalWords = checked.words;
        finalWarnings = [...checked.warnings];
        finalStats = checked.stats;
        groundMs = checked.ms;
        grounded = true;
      } else {
        finalWarnings.push("Fact-check pass returned too little; using the first draft.");
      }
    } catch (err) {
      if (isFlag(clientClosed)) return;
      finalWarnings.push("Fact-check pass failed; using the first draft.");
    }
  }

  const usedProfile = activeProfile(settings, usedProvider);
  post({
    t: "done",
    text: finalText,
    warnings: finalWarnings,
    words: finalWords,
    stats: finalStats,
    ttftMs: result.ttftMs,
    totalMs: result.totalMs + (groundMs || 0),
    grounded,
    groundMs,
    provider: PROVIDER_DEFS[usedProvider].label,
    model: usedProfile.model,
    fallback: fallbackUsed,
    variant: Math.min(LIMITS.maxVariants, Math.max(1, Number(payload?.variant) || 1)),
  });
}

async function handleRefine({
  settings,
  payload,
  signal,
  post,
  onFirstToken,
  clientClosed,
  timedOut,
}) {
  const providerId = activeProviderId(settings);
  const detailed = payload.action === "detailed";
  const { result, usedProvider, fallbackUsed } = await runWithFallback({
    settings,
    providerId,
    payload,
    mode: "refine",
    signal,
    post,
    onFirstToken,
    clientClosed,
    timedOut,
  });

  const first = cleanText(
    result.text,
    {
      intent: payload.context?.intent || "",
      messages: payload.context?.messages || [],
      draftSoFar: payload.draft || "",
    },
    settings.signoff || ""
  );

  if (detailed) {
    const originalWords = wordCount(payload.draft);
    if (first.words < originalWords * 1.1) {
      post({
        t: "done",
        text: payload.draft,
        warnings: [...first.warnings, "Expansion didn't add detail; kept the original."],
        words: originalWords,
        stats: result.stats,
        ttftMs: result.ttftMs,
        totalMs: result.totalMs,
      });
      return;
    }

    let finalText = first.text;
    let finalWarnings = [...first.warnings];
    let finalWords = first.words;
    let finalStats = result.stats;
    let groundMs = null;

    if (first.warnings.length) {
      try {
        const checked = await groundDraft({
          settings,
          providerId: usedProvider,
          payload: {
            ...(payload.context || {}),
            intent: payload.context?.intent || "",
            draftSoFar: payload.context?.draftSoFar || "",
          },
          draft: first.text,
          signal,
          post,
        });
        if (checked && checked.words >= originalWords * 1.1) {
          finalText = checked.text;
          finalWarnings = [...checked.warnings];
          finalWords = checked.words;
          finalStats = checked.stats;
          groundMs = checked.ms;
        } else {
          finalWarnings.push(
            "Fact-check pass returned too little; kept the expanded draft."
          );
        }
      } catch {
        if (!isFlag(clientClosed)) {
          finalWarnings.push("Fact-check pass failed; kept the expanded draft.");
        }
      }
    }

    post({
      t: "done",
      text: finalText,
      warnings: finalWarnings,
      words: finalWords,
      stats: finalStats,
      ttftMs: result.ttftMs,
      totalMs: result.totalMs + (groundMs || 0),
      fallback: fallbackUsed,
    });
    return;
  }

  post({
    t: "done",
    text: first.text,
    warnings: first.warnings,
    words: first.words,
    stats: result.stats,
    ttftMs: result.ttftMs,
    totalMs: result.totalMs,
    fallback: fallbackUsed,
  });
}

async function handleSubjectRequest({ settings, payload }) {
  const providerId = activeProviderId(settings);
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, LIMITS.totalTimeoutMs);
  try {
    const { result, usedProvider } = await runWithFallback({
      settings,
      providerId,
      payload,
      mode: "subject",
      signal: controller.signal,
      post: () => {},
      onFirstToken: null,
      clientClosed: () => false,
      timedOut: () => timedOut,
    });
    const subject = sanitizeSubject(result.text);
    if (!subject) throw new Error("The model returned no subject. Try again.");
    const usedProfile = activeProfile(settings, usedProvider);
    return {
      ok: true,
      subject,
      provider: PROVIDER_DEFS[usedProvider].label,
      model: usedProfile.model,
      fallback: usedProvider !== providerId,
    };
  } finally {
    clearTimeout(timer);
  }
}

const ROUNDCUBE_SITES_KEY = "cc3_roundcube_sites";

function normalizeOrigin(value) {
  try {
    const url = new URL(String(value || "").trim());
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (!url.hostname) return null;
    return `https://${url.hostname.toLowerCase()}`;
  } catch {
    return null;
  }
}

function hashString(value) {
  let hash = 5381;
  const text = String(value || "");
  for (let i = 0; i < text.length; i += 1) {
    hash = ((hash << 5) + hash + text.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36);
}

function roundcubeScriptIds(origin) {
  const host = new URL(origin).hostname.replace(/[^a-zA-Z0-9_-]/g, "_");
  const suffix = `${host}-${hashString(origin)}`;
  return {
    main: `cc3-rc-main-${suffix}`,
    shell: `cc3-rc-shell-${suffix}`,
  };
}

async function getStoredRoundcubeSites() {
  const got = await chrome.storage.local.get(ROUNDCUBE_SITES_KEY);
  const raw = got?.[ROUNDCUBE_SITES_KEY];
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.map(normalizeOrigin).filter(Boolean))];
}

async function setStoredRoundcubeSites(sites) {
  await chrome.storage.local.set({ [ROUNDCUBE_SITES_KEY]: sites });
}

async function hasOriginPermission(origin) {
  try {
    return await chrome.permissions.contains({ origins: [`${origin}/*`] });
  } catch {
    return false;
  }
}

async function registerRoundcubeSite(origin) {
  if (!chrome.scripting?.registerContentScripts) {
    throw new Error("This Chrome version cannot register site adapters.");
  }
  const host = new URL(origin).hostname;
  const ids = roundcubeScriptIds(origin);
  const matches = [`https://${host}/*_task=mail*`];
  if (chrome.scripting.getRegisteredContentScripts) {
    try {
      const existing = await chrome.scripting.getRegisteredContentScripts({
        ids: [ids.main, ids.shell],
      });
      const main = existing?.find((s) => s.id === ids.main);
      const shell = existing?.find((s) => s.id === ids.shell);
      const sameMatch = (s) =>
        Array.isArray(s?.matches) &&
        s.matches.length === 1 &&
        s.matches[0] === matches[0];
      if (
        main &&
        shell &&
        sameMatch(main) &&
        sameMatch(shell) &&
        main.world === "MAIN" &&
        main.js?.[0] === "src/roundcube-main.js" &&
        shell.js?.[0] === "src/diag.js" &&
        shell.js?.[1] === "src/roundcube.js"
      ) {
        return;
      }
    } catch {
      /* fall through to re-register */
    }
  }
  try {
    await chrome.scripting.unregisterContentScripts({ ids: [ids.main, ids.shell] });
  } catch {
    /* no previous registration */
  }
  await chrome.scripting.registerContentScripts([
    {
      id: ids.main,
      matches,
      js: ["src/roundcube-main.js"],
      runAt: "document_idle",
      world: "MAIN",
      allFrames: true,
      persistAcrossSessions: true,
    },
    {
      id: ids.shell,
      matches,
      js: ["src/diag.js", "src/roundcube.js"],
      runAt: "document_idle",
      allFrames: true,
      persistAcrossSessions: true,
    },
  ]);
}

async function unregisterRoundcubeSite(origin) {
  if (!chrome.scripting?.unregisterContentScripts) return;
  const ids = roundcubeScriptIds(origin);
  try {
    await chrome.scripting.unregisterContentScripts({ ids: [ids.main, ids.shell] });
  } catch {
    /* not registered */
  }
}

async function injectRoundcubeIntoTab(tabId) {
  if (!Number.isInteger(tabId) || !chrome.scripting?.executeScript) return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      files: ["src/roundcube-main.js"],
      world: "MAIN",
    });
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      files: ["src/diag.js", "src/roundcube.js"],
    });
  } catch {
    /* User can reload the tab if immediate injection is not possible. */
  }
}

async function ensureRoundcubeSites() {
  const sites = await getStoredRoundcubeSites();
  const kept = [];
  for (const origin of sites) {
    if (!(await hasOriginPermission(origin))) continue;
    try {
      await registerRoundcubeSite(origin);
      kept.push(origin);
    } catch {
      /* skip sites that cannot be registered on this Chrome */
    }
  }
  if (kept.length !== sites.length) await setStoredRoundcubeSites(kept);
  return kept;
}

async function handleSitesAdd({ origin, tabId }) {
  const clean = normalizeOrigin(origin);
  if (!clean) {
    throw new ProviderError("Roundcube requires an https:// webmail site.", { code: "config" });
  }
  if (!(await hasOriginPermission(clean))) {
    throw new ProviderError("Site permission was not granted.", { code: "config" });
  }
  const sites = await getStoredRoundcubeSites();
  if (!sites.includes(clean)) {
    sites.push(clean);
    await setStoredRoundcubeSites(sites);
  }
  try {
    await registerRoundcubeSite(clean);
  } catch (err) {
    await setStoredRoundcubeSites((await getStoredRoundcubeSites()).filter((x) => x !== clean));
    throw err;
  }
  if (Number.isInteger(tabId)) await injectRoundcubeIntoTab(tabId);
  return { ok: true, origin: clean, roundcubeSites: await getStoredRoundcubeSites() };
}

async function handleSitesRemove({ origin }) {
  const clean = normalizeOrigin(origin);
  if (!clean) {
    throw new ProviderError("Invalid site origin.", { code: "config" });
  }
  await unregisterRoundcubeSite(clean);
  const sites = (await getStoredRoundcubeSites()).filter((x) => x !== clean);
  await setStoredRoundcubeSites(sites);
  try {
    await chrome.permissions.remove({ origins: [`${clean}/*`] });
  } catch {
    /* permission may already be gone */
  }
  return { ok: true, origin: clean, roundcubeSites: sites };
}

async function buildDiagnostics(settings, { checkOllama = false } = {}) {
  const providerId = activeProviderId(settings);
  const def = PROVIDER_DEFS[providerId];
  const profile = activeProfile(settings, providerId);
  const sites = await getStoredRoundcubeSites();
  const report = {
    version: chrome.runtime.getManifest?.().version || "",
    provider: def.label,
    providerId,
    mode: def.cloud ? "cloud" : "local",
    model: profile.model || "",
    fallbackEnabled: Boolean(settings.fallbackEnabled),
    groundDrafts: Boolean(settings.groundDrafts),
    customInstructionsSet: Boolean(String(settings.customInstructions || "").trim()),
    signoffSet: Boolean(String(settings.signoff || "").trim()),
    ownerIdentitySet: Boolean(
      String(settings.ownerName || "").trim() || String(settings.ownerEmail || "").trim()
    ),
    roundcubeSiteCount: sites.length,
    ollama: null,
  };
  if (checkOllama) {
    const baseUrl =
      settings.profiles?.ollamaGpu?.baseUrl ||
      settings.profiles?.ollama?.baseUrl ||
      PROVIDER_DEFS.ollamaGpu.baseUrl;
    try {
      const models = await ollama.listModels({
        baseUrl,
        signal: AbortSignal.timeout(3000),
      });
      let loaded = [];
      try {
        const running = await ollama.ps({
          baseUrl,
          signal: AbortSignal.timeout(3000),
        });
        loaded = running.map((m) => ({
          name: m.name,
          percent: m.percent,
          context: m.context,
        }));
      } catch {
        loaded = [];
      }
      report.ollama = { reachable: true, modelCount: models.length, loaded };
    } catch {
      report.ollama = { reachable: false, modelCount: 0, loaded: [] };
    }
  }
  return report;
}

function reportProviderSummary(settings) {
  const status = publicStatus(settings);
  return {
    id: status.provider,
    label: status.providerLabel,
    mode: status.local ? "local" : "cloud",
    model: status.model,
    configured: status.configured,
    fallbackEnabled: status.fallbackEnabled,
    groundDrafts: Boolean(settings?.groundDrafts),
    supportsVariants: status.supportsVariants,
  };
}

async function handleWarmup({ settings, payload, signal, post }) {
  const providerId = activeProviderId(settings);
  const def = PROVIDER_DEFS[providerId];
  if (def.kind !== "ollama") {
    post({ t: "warmupDone", skipped: true });
    return;
  }
  const gpu = providerId === "ollamaGpu";
  const profile = activeProfile(settings, providerId);
  validateProfile(providerId, profile);
  const messages = buildDraftMessages({
    kind: payload.kind,
    subject: payload.subject,
    messages: payload.messages,
    intent: "__warmup__",
    draftSoFar: payload.draftSoFar,
    maxContextTokens: maxContextFor(providerId),
    replyShape: gpu ? "cloud" : "cpu",
    ...ownerFields(settings, payload),
  });
  const think = gpu ? await resolveGpuThink(profile, profile.model) : false;
  const result = await ollama.warmup({
    baseUrl: profile.baseUrl,
    model: profile.model,
    messages,
    signal,
    numCtx: gpu ? profile.context || LIMITS.gpuNumCtx : LIMITS.cpuNumCtx,
    think,
    numGpu: gpu ? null : LIMITS.cpuNumGpu,
  });
  post({ t: "warmupDone", stats: result.stats });
}

function timedRequest(ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return {
    signal: controller.signal,
    clear: () => clearTimeout(timer),
  };
}

chrome.runtime.onInstalled.addListener((details) => {
  ensureRoundcubeSites().catch(() => {});
  if (details.reason === "install") {
    const opened = chrome.runtime.openOptionsPage?.();
    opened?.catch?.(() => {});
  }
});

chrome.runtime.onStartup?.addListener(() => {
  ensureRoundcubeSites().catch(() => {});
});

function trustedSender(sender) {
  return !sender?.id || sender.id === chrome.runtime.id;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!trustedSender(sender)) return false;
  if (msg?.type === "status") {
    (async () => {
      const settings = await loadSettings();
      sendResponse(publicStatus(settings));
    })().catch((err) => sendResponse({ error: err?.message || "Status failed." }));
    return true;
  }

  if (msg?.type === "sitesList") {
    (async () => {
      const sites = await ensureRoundcubeSites();
      sendResponse({
        ok: true,
        roundcubeSites: sites,
        builtIn: { gmail: true, roundcube: true },
      });
    })().catch((err) =>
      sendResponse({ ok: false, error: friendlyError(err, "Sites") })
    );
    return true;
  }

  if (msg?.type === "sitesAddRoundcube") {
    (async () => {
      const res = await handleSitesAdd({
        origin: msg.origin,
        tabId: msg.tabId,
      });
      sendResponse(res);
    })().catch((err) => sendResponse({ ok: false, error: err?.message || "Could not add site." }));
    return true;
  }

  if (msg?.type === "sitesRemoveRoundcube") {
    (async () => {
      const res = await handleSitesRemove({ origin: msg.origin });
      sendResponse(res);
    })().catch((err) => sendResponse({ ok: false, error: err?.message || "Could not remove site." }));
    return true;
  }

  if (msg?.type === "subject") {
    (async () => {
      let settings = null;
      try {
        settings = await loadSettings();
        if (!isConfigured(settings)) {
          sendResponse({
            ok: false,
            setup: true,
            error: "Set up Compose Copilot first: add a provider, key and model.",
          });
          return;
        }
        const res = await handleSubjectRequest({
          settings,
          payload: msg.payload || {},
        });
        sendResponse(res);
      } catch (err) {
        sendResponse({
          ok: false,
          setup: err?.code === "config",
          error: friendlyError(
            err,
            settings ? PROVIDER_DEFS[activeProviderId(settings)]?.label : "Provider"
          ),
        });
      }
    })();
    return true;
  }

  if (msg?.type === "diagnostics") {
    (async () => {
      const settings = await loadSettings();
      const report = await buildDiagnostics(settings, {
        checkOllama: Boolean(msg.checkOllama),
      });
      sendResponse({ ok: true, report });
    })().catch((err) =>
      sendResponse({ ok: false, error: err?.message || "Diagnostics failed." })
    );
    return true;
  }

  if (msg?.type === "openIssue") {
    (async () => {
      const settings = await loadSettings();
      const manifest = chrome.runtime.getManifest?.() || {};
      const report = sanitizeReport(msg.report || {}, {
        version: manifest.version || "",
        permissions: manifest.permissions || [],
        provider: reportProviderSummary(settings),
      });
      const issue = buildIssueUrl(report);
      const full = buildIssueDraft(report, FULL_LAYOUT);
      try {
        if (chrome.storage?.session?.set) {
          await chrome.storage.session.set({
            cc3_last_report: report,
            cc3_last_issue: full,
          });
        }
      } catch {
        /* session storage unavailable: still open the tab */
      }
      let url = issue.url;
      let mode = "issue";
      if (!url) {
        url = chrome.runtime.getURL("report/report.html");
        mode = "report";
      }
      try {
        await chrome.tabs.create({ url });
      } catch {
        sendResponse({ ok: false, error: "Could not open a tab for the report." });
        return;
      }
      sendResponse({ ok: true, mode, truncated: Boolean(issue.truncated) });
    })().catch(() =>
      sendResponse({ ok: false, error: "Could not prepare the issue report." })
    );
    return true;
  }

  if (msg?.type === "modelInfo") {
    (async () => {
      const def = PROVIDER_DEFS.ollamaGpu;
      const profile = normalizeProfile(def, msg.profile || {});
      validateBaseUrl(def, profile);
      if (!profile.model) throw new Error("Choose a model first.");
      const info = await gpuModelInfo(profile.baseUrl, profile.model, { fresh: true });
      sendResponse({ ok: true, info });
    })().catch((err) =>
      sendResponse({ ok: false, error: friendlyError(err, "Ollama") })
    );
    return true;
  }

  if (msg?.type === "listModels" || msg?.type === "test") {
    (async () => {
      const def = PROVIDER_DEFS[msg.provider];
      if (!def) throw new Error("Unknown provider.");
      const profile = normalizeProfile(def, msg.profile);
      validateBaseUrl(def, profile);
      if (msg.type === "test") validateProfile(msg.provider, profile);

      const gpuTest = def.kind === "ollama" && msg.provider === "ollamaGpu" && msg.type === "test";
      const timeoutMs = gpuTest
        ? LIMITS.gpuTestTimeoutMs
        : msg.type === "test"
          ? Math.max(LIMITS.modelsTimeoutMs, LIMITS.testTimeoutMs)
          : LIMITS.modelsTimeoutMs;
      const req = timedRequest(timeoutMs);
      try {
        if (msg.type === "listModels") {
          const models =
            def.kind === "ollama"
              ? await ollama.listModels({ baseUrl: profile.baseUrl, signal: req.signal })
              : await openai.listModels({
                  baseUrl: profile.baseUrl,
                  apiKey: profile.apiKey,
                  signal: req.signal,
                });
          sendResponse({ ok: true, models });
        } else if (gpuTest) {
          const think = await resolveGpuThink(profile, profile.model);
          const result = await ollama.testChat({
            baseUrl: profile.baseUrl,
            model: profile.model,
            signal: req.signal,
            numCtx: profile.context || LIMITS.gpuNumCtx,
            numPredict: LIMITS.gpuTestNumPredict,
            think,
            numGpu: null,
            prompt: "Reply with one short sentence saying you are ready.",
          });
          let gpu = null;
          try {
            const running = await ollama.ps({ baseUrl: profile.baseUrl, signal: req.signal });
            gpu =
              running.find(
                (m) =>
                  m.name === profile.model ||
                  m.id === profile.model ||
                  m.name.startsWith(`${profile.model}-`)
              ) || null;
          } catch {
            gpu = null;
          }
          sendResponse({
            ok: true,
            ...result,
            gpu,
            context: profile.context || LIMITS.gpuNumCtx,
          });
        } else {
          const result =
            def.kind === "ollama"
              ? await ollama.testChat({
                  baseUrl: profile.baseUrl,
                  model: profile.model,
                  signal: req.signal,
                })
              : await openai.testChat({
                  baseUrl: profile.baseUrl,
                  apiKey: profile.apiKey,
                  model: profile.model,
                  signal: req.signal,
                  maxTokens: 128,
                  extraHeaders: goHeaders(msg.provider, msg.sessionId),
                  extraBody: reasoningBody(msg.provider, profile.model),
                });
          sendResponse({ ok: true, ...result });
        }
      } finally {
        req.clear();
      }
    })().catch((err) =>
      sendResponse({ ok: false, error: friendlyError(err, PROVIDER_DEFS[msg.provider]?.label) })
    );
    return true;
  }

  return false;
});

chrome.runtime.onConnect.addListener((port) => {
  if (!trustedSender(port?.sender)) return;
  let closed = false;
  let clientClosed = false;
  let handled = false;
  let controller = null;
  let timedOut = false;
  let heartbeat = null;

  const post = (msg) => {
    if (closed) return;
    try {
      port.postMessage(msg);
    } catch {
      closed = true;
    }
  };

  heartbeat = setInterval(() => post({ t: "heartbeat" }), 5000);

  port.onDisconnect.addListener(() => {
    clientClosed = true;
    closed = true;
    controller?.abort();
    if (heartbeat) clearInterval(heartbeat);
    heartbeat = null;
  });

  port.onMessage.addListener(async (msg) => {
    if (handled) return;
    handled = true;
    controller = new AbortController();
    const signal = controller.signal;
    const firstTimer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, LIMITS.firstTokenTimeoutMs);
    const totalTimer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, LIMITS.totalTimeoutMs);
    const clearTimers = () => {
      clearTimeout(firstTimer);
      clearTimeout(totalTimer);
    };
    const onFirstToken = () => {
      clearTimeout(firstTimer);
      post({ t: "firstToken" });
    };

    let settings = null;
    try {
      settings = await loadSettings();
      if (!isConfigured(settings)) {
        post({
          t: "error",
          setup: true,
          message: "Set up Compose Copilot first: add a provider, key and model.",
        });
        return;
      }

      if (msg?.type === "warmup") {
        await handleWarmup({
          settings,
          payload: msg.payload || {},
          signal,
          post,
        });
        return;
      }

      if (msg?.type === "draft") {
        await handleDraft({
          settings,
          payload: msg.payload || {},
          signal,
          post,
          onFirstToken,
          clientClosed: () => clientClosed,
          timedOut: () => timedOut,
        });
        return;
      }

      if (msg?.type === "refine") {
        await handleRefine({
          settings,
          payload: msg.payload || {},
          signal,
          post,
          onFirstToken,
          clientClosed: () => clientClosed,
          timedOut: () => timedOut,
        });
        return;
      }

      post({ t: "error", message: "Unknown request." });
    } catch (err) {
      if (closed || clientClosed) return;
      if (timedOut) {
        post({
          t: "error",
          message:
            "The model took too long. Try again, or switch to Local GPU or Local CPU.",
        });
        return;
      }
      if (err?.name === "AbortError") {
        post({ t: "error", message: "Stopped." });
        return;
      }
      post({
        t: "error",
        setup: err?.code === "config",
        message: friendlyError(
          err,
          settings ? PROVIDER_DEFS[activeProviderId(settings)]?.label : "Provider"
        ),
      });
    } finally {
      clearTimers();
      if (heartbeat) clearInterval(heartbeat);
      heartbeat = null;
    }
  });
});
