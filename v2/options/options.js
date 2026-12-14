import { PROVIDER_DEFS, RECOMMENDED_MODELS } from "../src/config.js";
import {
  activeProviderId,
  isProfileConfigured,
  loadSettings,
  saveSettings,
} from "../src/settings.js";

const els = {
  providers: document.getElementById("providers"),
  activeLine: document.getElementById("active-line"),
  version: document.getElementById("version"),
  save: document.getElementById("save"),
  banner: document.getElementById("banner"),
  fallback: document.getElementById("fallback"),
  ground: document.getElementById("ground"),
  openGmail: document.getElementById("open-gmail"),
  toast: document.getElementById("toast"),
};

let settings = null;
let draft = null;
let dirty = false;
let models = new Map();
let toastTimer = null;

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function newSessionId() {
  try {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  } catch {
    /* fall through */
  }
  return `cc2-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function cardFor(id) {
  return els.providers.querySelector(`[data-provider="${id}"]`);
}

function setCardStatus(id, text, kind = "") {
  const card = cardFor(id);
  if (!card) return;
  const el = card.querySelector("[data-status]");
  el.textContent = text || "";
  el.className = `status${kind ? ` ${kind}` : ""}`;
}

function markDirty() {
  dirty = true;
  els.save.disabled = false;
  renderActive();
}

function showToast(text) {
  if (!els.toast) return;
  els.toast.textContent = text;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 2600);
}

function send(message) {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(message, (res) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(res || { ok: false, error: "No response from the extension." });
      });
    } catch (err) {
      resolve({ ok: false, error: err?.message || "Could not reach the extension." });
    }
  });
}

async function ensureHostPermission(baseUrl) {
  if (!baseUrl || !chrome.permissions) return true;
  let origin;
  try {
    const url = new URL(baseUrl);
    origin = `${url.protocol}//${url.host}/*`;
  } catch {
    return true;
  }
  try {
    if (await chrome.permissions.contains({ origins: [origin] })) return true;
    return await chrome.permissions.request({ origins: [origin] });
  } catch {
    return false;
  }
}

function formatContext(value) {
  if (!value) return "";
  if (value >= 1000000) return `${(value / 1000000).toFixed(value % 1000000 ? 1 : 0)}M ctx`;
  if (value >= 1000) return `${Math.round(value / 1000)}k ctx`;
  return `${value} ctx`;
}

function formatPrice(value) {
  if (value === null || value === undefined) return "";
  if (value < 0) return "?";
  if (value === 0) return "free";
  const perM = value * 1e6;
  if (perM < 0.01) return `$${perM.toFixed(4)}/M`;
  if (perM < 1) return `$${perM.toFixed(2)}/M`;
  if (perM < 10) return `$${perM.toFixed(2)}/M`;
  return `$${Math.round(perM)}/M`;
}

function modelMeta(model) {
  const parts = [];
  if (model.context) parts.push(formatContext(model.context));
  if (model.promptPrice != null || model.completionPrice != null) {
    parts.push(
      `${formatPrice(model.promptPrice) || "?"} in · ${formatPrice(model.completionPrice) || "?"} out`
    );
  }
  if (model.size) parts.push(`${(model.size / 1e9).toFixed(1)} GB`);
  if (model.recommended) parts.push(`API: ${model.recommended}`);
  if (model.chatCompletions === false) parts.push("no chat-completions");
  return parts.join(" · ");
}

function renderModels(id) {
  const card = cardFor(id);
  if (!card) return;
  const box = card.querySelector("[data-models]");
  box.textContent = "";
  const list = models.get(id) || [];
  if (!list.length) {
    const empty = document.createElement("div");
    empty.className = "model-empty";
    empty.textContent = "No models loaded. Click Load models, or type a model ID above.";
    box.appendChild(empty);
    return;
  }

  const search = document.createElement("input");
  search.type = "search";
  search.className = "model-search";
  search.placeholder = `Search ${list.length} models…`;
  search.spellcheck = false;

  const listEl = document.createElement("div");
  listEl.className = "model-list";

  const draw = () => {
    listEl.textContent = "";
    const q = search.value.trim().toLowerCase();
    const suggested = new Set(RECOMMENDED_MODELS[id] || []);
    const filtered = list
      .filter((m) => !q || `${m.id} ${m.name}`.toLowerCase().includes(q))
      .sort((a, b) => {
        const sa = suggested.has(a.id) ? 0 : 1;
        const sb = suggested.has(b.id) ? 0 : 1;
        return sa - sb || (a.name || a.id).localeCompare(b.name || b.id);
      })
      .slice(0, 80);
    if (!filtered.length) {
      const empty = document.createElement("div");
      empty.className = "model-empty";
      empty.textContent = "No matching model. Type the exact ID above.";
      listEl.appendChild(empty);
      return;
    }
    for (const model of filtered) {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "model";
      const name = document.createElement("span");
      name.className = "model-name";
      name.textContent = model.name || model.id;
      const meta = document.createElement("span");
      meta.className = "model-meta";
      meta.textContent = [
        suggested.has(model.id) ? "Suggested for email" : "",
        modelMeta(model),
        model.name !== model.id ? model.id : "",
      ]
        .filter(Boolean)
        .join(" · ");
      item.append(name, meta);
      item.addEventListener("click", () => {
        const input = card.querySelector('[data-field="model"]');
        input.value = model.id;
        draft.profiles[id].model = model.id;
        markDirty();
        if (model.chatCompletions === false) {
          setCardStatus(
            id,
            `Selected ${model.id}. Heads up: this model recommends ${model.recommended || "another API"}; v2 uses chat-completions and may fail.`,
            "err"
          );
        } else {
          setCardStatus(id, `Selected ${model.id}. Click Use this provider.`);
        }
      });
      listEl.appendChild(item);
    }
  };

  search.addEventListener("input", draw);
  box.append(search, listEl);
  draw();
}

function buildCard(id) {
  const def = PROVIDER_DEFS[id];
  const profile = draft.profiles[id] || {};
  const card = document.createElement("article");
  card.className = "card";
  card.dataset.provider = id;

  const keyField = def.requiresKey
    ? `<label class="field">
        <span>API key${id === "custom" ? " (optional)" : ""}</span>
        <input type="password" data-field="apiKey" autocomplete="off" spellcheck="false"
          placeholder="${def.keyPrefix ? `${def.keyPrefix}…` : "optional"}">
      </label>`
    : id === "custom"
      ? `<label class="field">
          <span>API key (optional)</span>
          <input type="password" data-field="apiKey" autocomplete="off" spellcheck="false" placeholder="optional">
        </label>`
      : "";

  const advanced =
    id === "opencode" || id === "opencodeGo" || id === "openrouter"
      ? `<details class="advanced">
          <summary>Advanced: base URL</summary>
          <label class="field">
            <span>Base URL</span>
            <input type="url" data-field="baseUrl" spellcheck="false">
          </label>
        </details>`
      : `<label class="field">
          <span>${def.kind === "ollama" ? "Ollama URL" : "Base URL"}</span>
          <input type="url" data-field="baseUrl" spellcheck="false"
            placeholder="${def.kind === "ollama" ? "http://127.0.0.1:11434" : "https://…"}">
        </label>`;

  const customHint =
    id === "custom"
      ? `<p class="hint">Use HTTPS for a cloud endpoint. localhost / 127.0.0.1 is allowed for a local OpenAI-compatible server.</p>`
      : "";

  const localHint =
    id === "ollama"
      ? `<p class="hint">Windows 11 first time: double-click <code>setup-local.cmd</code> in the extension folder. It installs Ollama, downloads gemma3:4b and allows this extension. Then click Check Ollama.</p>`
      : "";

  card.innerHTML = `
    <div class="card-head">
      <div>
        <h2>${def.label}</h2>
        <p class="hint">${def.hint}</p>
      </div>
      <span class="pill ${def.cloud ? "cloud" : ""}" data-role="kind">${def.cloud ? "Cloud" : "Offline"}</span>
    </div>
    ${keyField}
    ${advanced}
    ${customHint}
    ${localHint}
    <div class="model-row">
      <label class="field">
        <span>Model</span>
        <input type="text" data-field="model" spellcheck="false"
          placeholder="${def.kind === "ollama" ? "gemma3:4b" : "Load models or type an ID"}">
      </label>
      <button class="btn small" type="button" data-act="load">
        ${def.kind === "ollama" ? "Check Ollama" : "Load models"}
      </button>
    </div>
    <div class="models" data-models></div>
    <div class="actions">
      <button class="btn small" type="button" data-act="test">Test</button>
      <button class="btn small primary" type="button" data-act="use">Use this provider</button>
    </div>
    <div class="status" data-status></div>`;

  const keyInput = card.querySelector('[data-field="apiKey"]');
  if (keyInput) keyInput.value = profile.apiKey || "";
  card.querySelector('[data-field="baseUrl"]').value = profile.baseUrl || def.baseUrl || "";
  card.querySelector('[data-field="model"]').value = profile.model || "";

  card.addEventListener("input", (event) => {
    const field = event.target?.dataset?.field;
    if (!field) return;
    draft.profiles[id][field] = event.target.value;
    markDirty();
  });

  card.querySelector('[data-act="load"]').addEventListener("click", () => loadModels(id));
  card.querySelector('[data-act="test"]').addEventListener("click", () => testProvider(id));
  card.querySelector('[data-act="use"]').addEventListener("click", () => useProvider(id));

  els.providers.appendChild(card);
}

function renderProviders() {
  els.providers.textContent = "";
  for (const id of Object.keys(PROVIDER_DEFS)) buildCard(id);
}

function renderActive() {
  const active = activeProviderId(draft);
  const def = PROVIDER_DEFS[active];
  const profile = draft.profiles[active] || {};
  const ready = isProfileConfigured(active, profile);
  const model = profile.model || "no model";

  els.activeLine.textContent = `Active: ${def.label} · ${ready ? model : "setup needed"}${dirty ? " · unsaved changes" : ""}`;
  els.activeLine.title = ready
    ? `Active provider: ${def.label} · ${model}`
    : `Set up ${def.label} below`;

  if (!ready) {
    const missing = [];
    if (!profile.baseUrl) missing.push("a base URL");
    if (def.requiresKey && !profile.apiKey) missing.push("an API key");
    if (!profile.model) missing.push("a model");
    els.banner.hidden = false;
    els.banner.textContent = missing.length
      ? `Start with ${def.label}: add ${missing.join(" and ")}, then click “Save & use”.`
      : `Start with ${def.label}: finish the card, then click “Save & use”.`;
  } else {
    els.banner.hidden = true;
  }

  const savedReady = isProfileConfigured(active, settings.profiles[active]);
  for (const id of Object.keys(PROVIDER_DEFS)) {
    const card = cardFor(id);
    if (!card) continue;
    const isActive = id === active;
    const cardReady = isProfileConfigured(id, draft.profiles[id]);
    card.classList.toggle("active", isActive);
    const use = card.querySelector('[data-act="use"]');
    if (use) {
      use.textContent = isActive
        ? cardReady
          ? dirty
            ? savedReady
              ? "Save changes"
              : "Save & use"
            : "Active"
          : "Save & use"
        : "Use this provider";
      use.disabled = isActive && cardReady && !dirty;
    }
  }

  els.fallback.checked = Boolean(draft.fallbackEnabled);
  els.ground.checked = Boolean(draft.groundDrafts);
}

async function save() {
  try {
    const saved = await saveSettings(draft);
    settings = saved;
    draft = clone(saved);
    dirty = false;
    els.save.disabled = true;
    renderActive();
    showToast("Saved.");
  } catch (err) {
    showToast(err?.message || "Could not save settings.");
  }
}

async function useProvider(id) {
  const def = PROVIDER_DEFS[id];
  const profile = draft.profiles[id];
  if (!isProfileConfigured(id, profile)) {
    setCardStatus(
      id,
      `Add ${def.requiresKey && !profile.apiKey ? "an API key, " : ""}a model, then try again.`,
      "err"
    );
    return;
  }
  if (!(await ensureHostPermission(profile.baseUrl))) {
    setCardStatus(id, "Permission for this endpoint was not granted.", "err");
    return;
  }
  draft.activeProvider = id;
  await save();
  setCardStatus(id, `${def.label} is active.`, "ok");
  showToast(`${def.label} is now active.`);
}

async function checkLocal() {
  const profile = draft.profiles.ollama;
  if (!profile?.baseUrl) return;
  const res = await send({ type: "listModels", provider: "ollama", profile });
  if (!res?.ok) {
    setCardStatus(
      "ollama",
      "Local model not set up. Double-click setup-local.cmd in the extension folder, then click Check Ollama.",
      "err"
    );
    return;
  }
  const found = (res.models || []).some((m) => m.id === profile.model);
  if (found) {
    setCardStatus(
      "ollama",
      `Local model ready: ${profile.model}. Click Test. Keep Cloud active for automatic fallback, or use this provider for offline-only drafting.`,
      "ok"
    );
  } else {
    setCardStatus(
      "ollama",
      `Ollama is running, but ${profile.model} is not installed. Run setup-local.cmd in the extension folder.`,
      "err"
    );
  }
}

async function loadModels(id) {
  const def = PROVIDER_DEFS[id];
  const profile = draft.profiles[id];
  if (!profile.baseUrl) {
    setCardStatus(id, "Add a base URL first.", "err");
    return;
  }
  if (!(await ensureHostPermission(profile.baseUrl))) {
    setCardStatus(id, "Permission for this endpoint was not granted.", "err");
    return;
  }
  setCardStatus(id, def.kind === "ollama" ? "Checking Ollama…" : "Loading models…");
  const res = await send({ type: "listModels", provider: id, profile });
  if (!res?.ok) {
    setCardStatus(
      id,
      id === "ollama"
        ? "Local model not set up. Double-click setup-local.cmd in the extension folder, then click Check Ollama."
        : res?.error || "Could not load models.",
      "err"
    );
    return;
  }
  models.set(id, res.models || []);
  renderModels(id);
  if (!res.models?.length) {
    setCardStatus(id, "No models returned. Check the endpoint and key.", "err");
    return;
  }
  if (id === "ollama" && profile.model) {
    const found = res.models.some((m) => m.id === profile.model);
    setCardStatus(
      id,
      found
        ? `${res.models.length} local model(s). ${profile.model} is installed.`
        : `Ollama is running, but ${profile.model} is not installed. Double-click setup-local.cmd in the extension folder to download it.`,
      found ? "ok" : "err"
    );
  } else {
    setCardStatus(id, `${res.models.length} model(s) loaded.`, "ok");
  }
}

async function testProvider(id) {
  const def = PROVIDER_DEFS[id];
  const profile = draft.profiles[id];
  if (!isProfileConfigured(id, profile)) {
    setCardStatus(
      id,
      `Add ${def.requiresKey && !profile.apiKey ? "a key, " : ""}a model, then test.`,
      "err"
    );
    return;
  }
  if (!(await ensureHostPermission(profile.baseUrl))) {
    setCardStatus(id, "Permission for this endpoint was not granted.", "err");
    return;
  }
  setCardStatus(id, "Testing…");
  const res = await send({
    type: "test",
    provider: id,
    profile,
    sessionId: newSessionId(),
  });
  if (!res?.ok) {
    setCardStatus(id, res?.error || "Test failed.", "err");
    return;
  }
  const preview = String(res.text || "").replace(/\s+/g, " ").trim().slice(0, 60);
  setCardStatus(
    id,
    `OK${preview ? ` · “${preview}”` : ""} · ${res.ms} ms`,
    "ok"
  );
}

function bindBehavior() {
  els.fallback.addEventListener("change", () => {
    draft.fallbackEnabled = els.fallback.checked;
    markDirty();
  });
  els.ground.addEventListener("change", () => {
    draft.groundDrafts = els.ground.checked;
    markDirty();
  });
  els.save.addEventListener("click", save);
  els.openGmail.addEventListener("click", () => {
    window.open("https://mail.google.com/", "_blank", "noopener");
  });
  document.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      if (dirty) save();
    }
  });
  window.addEventListener("beforeunload", (event) => {
    if (!dirty) return;
    event.preventDefault();
    event.returnValue = "";
  });
}

async function init() {
  try {
    if (els.version) {
      const manifestVersion = chrome.runtime.getManifest?.().version;
      if (manifestVersion) els.version.textContent = `v${manifestVersion}`;
    }
    settings = await loadSettings();
    draft = clone(settings);
    renderProviders();
    bindBehavior();
    renderActive();
    checkLocal();
  } catch (err) {
    els.banner.hidden = false;
    els.banner.textContent = `Setup could not load: ${err?.message || "unknown error"}`;
  }
}

init();
