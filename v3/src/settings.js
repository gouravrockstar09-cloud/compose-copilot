import {
  DEFAULT_SETTINGS,
  LIMITS,
  PROVIDER_DEFS,
  SETTINGS_KEY,
} from "./config.js";

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function normalizeProfileFields(profile, id) {
  const out = {
    ...profile,
    baseUrl: String(profile?.baseUrl || "").trim().replace(/\/+$/, ""),
    apiKey: String(profile?.apiKey || "").trim(),
    model: String(profile?.model || "").trim(),
  };
  if (id === "ollamaGpu") {
    const ctx = Number(profile?.context);
    out.context = Number.isFinite(ctx)
      ? Math.min(65536, Math.max(4096, Math.round(ctx)))
      : 65536;
    out.think = ["auto", "off", "on", "low", "medium", "high", "xhigh", "max"].includes(profile?.think)
      ? profile.think
      : "auto";
  }
  return out;
}

function normalizeTextSetting(value, max) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

function mergeSettings(stored) {
  const base = clone(DEFAULT_SETTINGS);
  const src = stored && typeof stored === "object" ? stored : {};
  const merged = {
    ...base,
    ...src,
    customInstructions: String(src.customInstructions ?? base.customInstructions)
      .trim()
      .slice(0, LIMITS.customInstructionsMax),
    signoff: normalizeTextSetting(src.signoff, LIMITS.signoffMax),
    ownerName: normalizeTextSetting(src.ownerName, LIMITS.ownerNameMax),
    ownerEmail: normalizeTextSetting(src.ownerEmail, LIMITS.ownerEmailMax),
    profiles: {},
  };
  for (const id of Object.keys(base.profiles)) {
    merged.profiles[id] = normalizeProfileFields(
      {
        ...base.profiles[id],
        ...(src.profiles?.[id] || {}),
      },
      id
    );
  }
  return merged;
}

export async function loadSettings() {
  const got = await chrome.storage.local.get(SETTINGS_KEY);
  return mergeSettings(got?.[SETTINGS_KEY]);
}

export async function saveSettings(settings) {
  const merged = mergeSettings(settings);
  await chrome.storage.local.set({ [SETTINGS_KEY]: merged });
  return merged;
}

function isLocalEndpoint(url) {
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

function validateImportedBaseUrl(providerId, baseUrl) {
  const def = PROVIDER_DEFS[providerId];
  if (!def) return;
  const value = String(baseUrl || "").trim();
  if (!value) return;
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`Base URL for ${def.label} is not a valid URL.`);
  }
  if (url.username || url.password) {
    throw new Error(`Base URL for ${def.label} must not contain credentials.`);
  }
  if (def.kind === "ollama") {
    if (!isLocalEndpoint(value)) {
      throw new Error(`${def.label} must use localhost or 127.0.0.1.`);
    }
    return;
  }
  if (def.cloud && url.protocol !== "https:" && !isLocalEndpoint(value)) {
    throw new Error(`Base URL for ${def.label} must use HTTPS or localhost.`);
  }
}

export function exportSettings(settings) {
  const clean = clone(mergeSettings(settings));
  for (const id of Object.keys(clean.profiles)) {
    delete clean.profiles[id].apiKey;
  }
  return clean;
}

export function importSettings(current, incoming) {
  if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) {
    throw new Error("Import file must be a JSON settings object.");
  }
  const next = clone(mergeSettings(current));
  if (incoming.activeProvider !== undefined) {
    if (
      typeof incoming.activeProvider !== "string" ||
      !PROVIDER_DEFS[incoming.activeProvider]
    ) {
      throw new Error("Unknown active provider in import file.");
    }
    next.activeProvider = incoming.activeProvider;
  }
  for (const key of ["fallbackEnabled", "groundDrafts"]) {
    if (incoming[key] !== undefined && typeof incoming[key] !== "boolean") {
      throw new Error(`Import field ${key} must be true or false.`);
    }
  }
  if (typeof incoming.fallbackEnabled === "boolean") {
    next.fallbackEnabled = incoming.fallbackEnabled;
  }
  if (typeof incoming.groundDrafts === "boolean") {
    next.groundDrafts = incoming.groundDrafts;
  }
  for (const key of ["customInstructions", "signoff", "ownerName", "ownerEmail"]) {
    if (incoming[key] !== undefined && typeof incoming[key] !== "string") {
      throw new Error(`Import field ${key} must be text.`);
    }
  }
  if (typeof incoming.customInstructions === "string") {
    next.customInstructions = incoming.customInstructions
      .trim()
      .slice(0, LIMITS.customInstructionsMax);
  }
  if (typeof incoming.signoff === "string") {
    next.signoff = incoming.signoff
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, LIMITS.signoffMax);
  }
  if (typeof incoming.ownerName === "string") {
    next.ownerName = incoming.ownerName
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, LIMITS.ownerNameMax);
  }
  if (typeof incoming.ownerEmail === "string") {
    next.ownerEmail = incoming.ownerEmail
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, LIMITS.ownerEmailMax);
  }
  if (incoming.profiles !== undefined) {
    if (
      !incoming.profiles ||
      typeof incoming.profiles !== "object" ||
      Array.isArray(incoming.profiles)
    ) {
      throw new Error("Import field profiles must be an object.");
    }
    for (const id of Object.keys(PROVIDER_DEFS)) {
      const src = incoming.profiles[id];
      if (src === undefined) continue;
      if (!src || typeof src !== "object" || Array.isArray(src)) {
        throw new Error(`Import profile ${id} must be an object.`);
      }
      if (src.baseUrl !== undefined) {
        if (typeof src.baseUrl !== "string") {
          throw new Error(`Base URL for ${PROVIDER_DEFS[id].label} must be text.`);
        }
        validateImportedBaseUrl(id, src.baseUrl);
        next.profiles[id].baseUrl = String(src.baseUrl || "").trim().replace(/\/+$/, "");
      }
      if (src.model !== undefined) {
        if (typeof src.model !== "string") {
          throw new Error(`Model for ${PROVIDER_DEFS[id].label} must be text.`);
        }
        next.profiles[id].model = src.model.trim().slice(0, 200);
      }
      if (id === "ollamaGpu") {
        if (src.context !== undefined) {
          const ctx = Number(src.context);
          if (Number.isFinite(ctx)) {
            next.profiles[id].context = Math.min(65536, Math.max(4096, Math.round(ctx)));
          }
        }
        if (
          typeof src.think === "string" &&
          ["auto", "off", "on", "low", "medium", "high", "xhigh", "max"].includes(src.think)
        ) {
          next.profiles[id].think = src.think;
        }
      }
      // src.apiKey is intentionally ignored; existing keys stay in storage.
    }
  }
  // API keys are never imported; current keys remain untouched.
  for (const id of Object.keys(PROVIDER_DEFS)) {
    next.profiles[id].apiKey = String(current?.profiles?.[id]?.apiKey || "");
  }
  return mergeSettings(next);
}

export function activeProviderId(settings) {
  const id = settings?.activeProvider;
  return PROVIDER_DEFS[id] ? id : "opencode";
}

export function profileFor(settings, providerId) {
  return settings?.profiles?.[providerId] || {};
}

export function isProfileConfigured(providerId, profile) {
  const def = PROVIDER_DEFS[providerId];
  if (!def || !profile) return false;
  if (!profile.model) return false;
  if (!profile.baseUrl) return false;
  if (def.requiresKey && !profile.apiKey) return false;
  return true;
}

export function isConfigured(settings) {
  const id = activeProviderId(settings);
  return isProfileConfigured(id, profileFor(settings, id));
}

export function modelLabel(model) {
  const text = String(model || "").trim();
  return text || "no model selected";
}

export function publicStatus(settings) {
  const id = activeProviderId(settings);
  const def = PROVIDER_DEFS[id];
  const profile = profileFor(settings, id);
  return {
    provider: id,
    providerLabel: def.label,
    model: modelLabel(profile.model),
    configured: isProfileConfigured(id, profile),
    fallbackEnabled: Boolean(settings?.fallbackEnabled),
    localModel: modelLabel(settings?.profiles?.ollama?.model),
    localGpuModel: modelLabel(settings?.profiles?.ollamaGpu?.model),
    cloud: Boolean(def.cloud),
    local: !def.cloud,
    supportsVariants: id !== "ollama",
    customInstructions: Boolean(String(settings?.customInstructions || "").trim()),
    signoffSet: Boolean(String(settings?.signoff || "").trim()),
  };
}
