import {
  DEFAULT_SETTINGS,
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

function mergeSettings(stored) {
  const base = clone(DEFAULT_SETTINGS);
  const src = stored && typeof stored === "object" ? stored : {};
  const merged = {
    ...base,
    ...src,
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
  };
}
